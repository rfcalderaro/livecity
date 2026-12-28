// Mapa ao vivo: login Google, convite para uma pessoa e posição compartilhada só com ela.
import cfg from './firebase-config.js';
import * as F from './vendor/firebase.js';
import * as L from './vendor/leaflet.js';

const $ = i => document.getElementById(i);
const { av, eu } = window.LiveCity;
const CORES = ['#e3165f', '#6a3fc4', '#f27a1a', '#1769d2'];
const guarda = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { } } };

let auth, db, user = null, dupla = null, dele = null, minha = null, carregando = true, erro = '', aviso = '';
let ligado = false, watch = null, trava = null, ultimo = null, mapa = null, pinos = {}, enquadrado = false, sair = false;
let paraDupla = null, paraPos = null;

const lerConvite = t => (String(t).match(/(?:convite=|^\s*)([a-f0-9]{32})\s*$/) || [])[1] || null;
let convite = lerConvite(location.hash) || guarda.get('lc_convite');
if (convite) { guarda.set('lc_convite', convite); if (location.hash) history.replaceState(null, '', location.pathname) }
const linkConvite = () => `${location.origin}${location.pathname}#convite=${dupla.id}`;

function el(tag, props = {}, ...filhos) { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e }
const botao = (id, txt, fn, cls = 'go') => el('button', { id, textContent: txt, className: cls, onclick: fn });
const tentar = fn => async () => { erro = ''; try { await fn() } catch (e) { console.warn(e); erro = MSG[e.code] ?? 'Não deu certo. Confira a internet e tente de novo.' } pintar() };
const MSG = {
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Permita pop-ups e tente de novo.',
  'auth/unauthorized-domain': 'Falta autorizar este endereço no Firebase.',
  'auth/operation-not-allowed': 'Falta ativar o login Google no Firebase.',
  'permission-denied': 'Sem permissão. O convite pode já ter sido usado ou desfeito.', 'not-found': 'Este convite não existe mais.'
};

// Distância em metros
export function dist(a, b) { const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(s)) }
const mostraDist = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
const ha = ms => { const m = Math.floor((Date.now() - ms) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${Math.floor(m / 1440)} d` };

const entrar = tentar(() => F.signInWithPopup(auth, new F.GoogleAuthProvider()));
const criar = tentar(async () => {
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  await F.setDoc(F.doc(db, 'duplas', id), { membros: [user.uid], em: F.serverTimestamp() });
});
const aceitar = tentar(async () => {
  const c = convite; if (!c) return;
  try { await F.updateDoc(F.doc(db, 'duplas', c), { membros: F.arrayUnion(user.uid) }) }
  finally { convite = null; guarda.set('lc_convite', null) }
});
const enviar = async () => {
  try { if (navigator.share) return await navigator.share({ title: 'LiveCity', text: 'Entre no meu mapa do LiveCity:', url: linkConvite() }) } catch (e) { if (e.name == 'AbortError') return }
  try { await navigator.clipboard.writeText(linkConvite()); aviso = 'Link copiado.' } catch { aviso = linkConvite() } pintar();
};
const desfazer = tentar(async () => {
  if (!sair) { sair = true; return }
  const d = dupla; sair = false; await parar();
  for (const m of d.membros) await F.deleteDoc(F.doc(db, 'duplas', d.id, 'pos', m));
  await F.deleteDoc(F.doc(db, 'duplas', d.id));
});
const deslogar = tentar(async () => { await parar(); await F.signOut(auth) });

function enviarPos(c, forca) {
  const agora = Date.now(), p = { lat: c.latitude, lng: c.longitude }; minha = { ...p, prec: c.accuracy || 0 }; erro = '';
  if (ligado && dupla && (forca || !ultimo || agora - ultimo.t > 30000 || agora - ultimo.t > 8000 && dist(ultimo, p) > 8)) {
    ultimo = { ...p, t: agora }; const s = eu();
    F.setDoc(F.doc(db, 'duplas', dupla.id, 'pos', user.uid), { ...p, prec: Math.round(c.accuracy || 0), nome: String(s.n == 'Você' && user.displayName?.split(' ')[0] || s.n).slice(0, 16), cor: CORES.includes(s.k) ? s.k : CORES[0], classe: s.c, em: F.serverTimestamp() })
      .then(() => { erro = '' }, e => { console.warn(e); ultimo = null; if (ligado) erro = 'Sua posição não foi enviada. Tentando de novo.' }).then(pintar);
  }
  pintar();
}
async function travar() { try { trava = await navigator.wakeLock?.request('screen') } catch { } }
// O GPS serve primeiro para o próprio mapa; nada sai do aparelho enquanto "ligado" for falso.
function gps() {
  if (!navigator.geolocation) { erro = 'Este navegador não informa localização.'; return false }
  if (watch != null) navigator.geolocation.clearWatch(watch); else erro = 'Procurando sua localização.';
  watch = navigator.geolocation.watchPosition(p => enviarPos(p.coords), e => {
    if (e.code == 1) { pararGps(); parar(); erro = 'Localização bloqueada. No iPhone: Ajustes, Privacidade e Segurança, Serviços de Localização, Sites do Safari. Deixe "Localização Precisa" ligada.' } else erro = 'Procurando o sinal de localização.'; pintar()
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  return true;
}
function pararGps() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; minha = null; enquadrado = false }
function ligar() {
  if (!gps()) return pintar();
  ligado = true; guarda.set('lc_ligado', dupla.id); ultimo = null; travar(); pintar();
}
async function parar() {
  const estava = ligado; ligado = false; guarda.set('lc_ligado', null);
  ultimo = null;
  try { await trava?.release() } catch { } trava = null;
  if (estava && dupla && user) await F.deleteDoc(F.doc(db, 'duplas', dupla.id, 'pos', user.uid)).catch(e => console.warn(e));
}
const alternar = tentar(async () => { ligado ? await parar() : ligar() });
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (ligado) ligar(); else if (watch != null) gps() });

function ouvir() {
  paraDupla?.(); paraDupla = null; ouvirPos(null); dupla = null;
  if (!user) { carregando = false; return pintar() }
  carregando = true; pintar();
  paraDupla = F.onSnapshot(F.query(F.collection(db, 'duplas'), F.where('membros', 'array-contains', user.uid)), s => {
    carregando = false;
    const todas = s.docs.map(d => ({ id: d.id, ...d.data() })), d = todas.find(x => x.membros.length == 2) || todas[0] || null;
    if (ligado && d?.id != dupla?.id) { ligado = false; guarda.set('lc_ligado', null) }
    const outro = d?.membros.find(m => m != user.uid) || null, antes = dupla?.membros.find(m => m != user.uid) || null;
    const mudou = d?.id != dupla?.id || outro != antes; dupla = d; if (mudou) ouvirPos(outro);
    if (d && outro && !ligado && guarda.get('lc_ligado') == d.id) ligar();
    pintar();
  }, e => { console.warn(e); carregando = false; erro = MSG[e.code] ?? 'Sem conexão com o mapa ao vivo.'; pintar() });
}
function ouvirPos(outro) {
  paraPos?.(); paraPos = null; dele = null;
  if (outro) paraPos = F.onSnapshot(F.doc(db, 'duplas', dupla.id, 'pos', outro), s => {
    const d = s.data({ serverTimestamps: 'estimate' });
    dele = d ? { lat: +d.lat, lng: +d.lng, prec: +d.prec || 0, nome: d.nome && d.nome != 'Você' ? String(d.nome) : 'Sua dupla', cor: CORES.includes(d.cor) ? d.cor : CORES[3], classe: [0, 1, 2, 3].includes(d.classe) ? d.classe : 0, em: d.em?.toMillis?.() ?? Date.now() } : null; pintar();
  }, e => console.warn(e));
}

function pino(k, p, cor, classe, nome) {
  if (!p) { pinos[k]?.remove(); pinos[k]?.raio.remove(); delete pinos[k]; return }
  const rot = el('span', { textContent: nome }), caixa = el('div'); caixa.innerHTML = `<svg viewBox="-20 -42 40 48" width="60" height="72">${av(classe, cor)}</svg>`; caixa.append(rot);
  const icon = L.divIcon({ className: 'pino', html: caixa, iconSize: [90, 94], iconAnchor: [45, 64] }), chave = [cor, classe, nome].join();
  if (!pinos[k]) pinos[k] = L.marker([p.lat, p.lng], { icon, alt: nome }).addTo(mapa); else { pinos[k].setLatLng([p.lat, p.lng]); if (pinos[k].chave != chave) pinos[k].setIcon(icon) }
  pinos[k].raio ??= L.circle([p.lat, p.lng], { interactive: false, weight: 2, fillOpacity: .15 }).addTo(mapa);
  pinos[k].raio.setLatLng([p.lat, p.lng]).setRadius(p.prec).setStyle({ color: cor });
  pinos[k].chave = chave;
}
function enquadrar() { const ps = [minha, dele].filter(Boolean).map(p => [p.lat, p.lng]); if (ps.length) mapa.fitBounds(ps, { paddingTopLeft: [50, 150], paddingBottomRight: [50, 50], maxZoom: 18, animate: false }) }

function desenhar() {
  if (!mapa) { mapa = L.map('vmapa', { zoomControl: false }).setView([-22.903, -43.559], 15); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa) }
  mapa.invalidateSize({ animate: false }); const s = eu(), quem = [minha && 'eu', dele && 'dele'].filter(Boolean).join();
  pino('dele', dele, dele?.cor, dele?.classe, dele?.nome); pino('eu', minha, CORES.includes(s.k) ? s.k : CORES[0], s.c, 'Você');
  if (quem && quem != enquadrado) { enquadrar(); enquadrado = quem }
}
function pintar() {
  if ($('vivo').hidden) return;
  const par = dupla?.membros.length == 2, alvo = $('vpainel'), foco = document.activeElement?.id, digitado = $('vcod')?.value;
  const itens = [];
  const p = (t, c = '') => el('p', { textContent: t, className: c }), h = t => el('h2', { textContent: t });
  if (!cfg) itens.push(h('Seu mapa'), p('Em breve você poderá convidar uma pessoa e se verem aqui.'));
  else if (carregando) itens.push(h('Mapa ao vivo'), p('Carregando…'));
  else if (!user) itens.push(h(convite ? 'Você recebeu um convite' : 'Vejam-se no mapa'), p('Entre com sua conta Google. Só você e a pessoa convidada veem as posições, e cada um liga e desliga a sua quando quiser.'), botao('ventrar', 'Entrar com Google', entrar));
  else if (!dupla) {
    if (convite) itens.push(h('Aceitar convite?'), p('Vocês dois poderão se ver no mapa. Sua posição só aparece quando você ligar.'), botao('vaceitar', 'Aceitar convite', aceitar), botao('vnao', 'Agora não', () => { convite = null; guarda.set('lc_convite', null); pintar() }, 'alt'));
    else {
      const f = el('form', {}, el('input', { id: 'vcod', placeholder: 'Cole o link do convite', ariaLabel: 'Link do convite', autocomplete: 'off', value: digitado || '' }), el('button', { className: 'alt', textContent: 'Usar' }));
      f.onsubmit = e => { e.preventDefault(); e.stopPropagation(); convite = lerConvite($('vcod').value); erro = convite ? '' : 'Este link não parece um convite.'; pintar() };
      itens.push(h('Convide uma pessoa'), p('Crie um convite e mande só para quem você quer ver no mapa. Ele vale para uma pessoa.'), botao('vcriar', 'Criar convite', criar), p('Já recebeu um convite?'), f);
    }
    itens.push(botao('vsair', 'Sair da conta', deslogar, 'alt'));
  } else if (!par) itens.push(h('Convite pronto'), p('Envie o link. Quando a pessoa entrar com a conta Google dela, o mapa abre para vocês dois.'), botao('venviar', 'Enviar convite', enviar), botao('vdesf', sair ? 'Toque de novo para cancelar' : 'Cancelar convite', desfazer, 'alt'));
  else {
    const nome = dele?.nome || 'Sua dupla';
    itens.push(el('h2', { textContent: dele ? nome + (minha ? `, a ${mostraDist(dist(minha, dele))}` : '') : nome }),
      p(dele ? `Atualizado ${ha(dele.em)}, com precisão de ${Math.round(dele.prec)} m.` : 'Ainda não está compartilhando a posição.'),
      botao('vlig', ligado ? 'Parar de compartilhar' : 'Compartilhar minha posição', alternar, ligado ? 'alt' : 'go'),
      p(ligado ? 'Compartilhando com a tela aberta. Se você sair do Safari, a posição para de atualizar.' : 'Só você vê onde está.', 'mini'),
      el('div', { className: 'acts' }, botao('vver', 'Centralizar', enquadrar, 'alt'), botao('vdesf', sair ? 'Toque de novo' : 'Desfazer dupla', desfazer, 'alt')));
  }
  if (!(par && ligado)) itens.push(watch != null ? p(minha ? `Você está no mapa, com precisão de ${Math.round(minha.prec)} m.` : 'Procurando você no mapa…', 'mini') : botao('vonde', 'Mostrar onde estou', () => { gps(); pintar() }, 'alt'));
  if (aviso) itens.push(p(aviso, 'mini')); if (erro) itens.push(p(erro, 'erro'));
  alvo.replaceChildren(...itens); if (foco) $(foco)?.focus({ preventScroll: true });
  desenhar();
}

for (const [b, vivo] of [['mjogo', false], ['mvivo', true]]) $(b).onclick = () => {
  $('vivo').hidden = !vivo; $('mjogo').setAttribute('aria-pressed', !vivo); $('mvivo').setAttribute('aria-pressed', vivo); aviso = ''; sair = false; pintar();
};
setInterval(() => { if (dupla?.membros.length == 2 && !document.hidden) pintar() }, 30000);
if (cfg) { const app = F.initializeApp(cfg); auth = F.getAuth(app); db = F.getFirestore(app); F.onAuthStateChanged(auth, u => { if (user && !u) parar(); user = u; ouvir() }) } else carregando = false;
if (convite) $('mvivo').click();
