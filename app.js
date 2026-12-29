// LiveCity: login Google, pessoas no mapa e amizades.
// Todos veem só a área aproximada de quem escolheu "Todos"; amigos veem o ponto exato.
// Celular em "site para computador": a página abre com ~980 px de largura; amplia até o tamanho real da tela.
import cfg from './firebase-config.js';
import * as F from './vendor/firebase.js?v=2';
import * as L from './vendor/leaflet.js';

const $ = i => document.getElementById(i);
const ajusta = () => { const tela = innerWidth < innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height), r = innerWidth / tela; $('app').style.zoom = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600 && r > 1.3 ? r : ''; $('app').classList.toggle('z', !!$('app').style.zoom) };
ajusta(); addEventListener('resize', ajusta);
const CORES = ['#e0315b', '#6b46c9', '#d9660f', '#1769d2', '#0d8a5f'];
const FOTO = /^https:\/\/lh3\.googleusercontent\.com\/[\w\-./=]+$/;
const FRESCO = 10 * 60000, AMIGO_ATE = 12 * 3600000, GRADE = 200;
const guarda = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { } } };

let auth, db, user = null, carregando = !!cfg, erro = '', minha = null, watch = null, trava = null, mapa = null, pinos = {}, enquadrado = '', livre = false;
let modo = 'nada', tela = 'entrar', sel = null, certeza = null, rasc = null, ultExato = null, ultArea = null, pintado = '';
let publico = new Map(), exatos = new Map(), amizades = new Map(), ouvintes = [], ouvExato = new Map();
if (location.hash) history.replaceState(null, '', location.pathname);
let perfil = { nome: '', cor: CORES[3], foto: true };
try { perfil = { ...perfil, ...JSON.parse(guarda.get('lc_perfil') || '{}') } } catch { }

function el(tag, props = {}, ...filhos) { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e }
const botao = (id, txt, fn, cls = 'pri') => el('button', { id, textContent: txt, className: cls, onclick: fn });
const p = (t, c = '') => el('p', { textContent: t, className: c }), h = t => el('h2', { textContent: t });
const MSG = {
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Permita pop-ups e tente de novo.',
  'auth/unauthorized-domain': 'Falta autorizar este endereço no Firebase.',
  'permission-denied': 'O servidor não permitiu. Se acabou de atualizar o LiveCity, falta publicar as regras novas no Firebase.'
};
const falha = e => { console.warn(e); erro = MSG[e.code] ?? 'Não deu certo. Confira a internet e tente de novo.' };
const tentar = fn => async () => { erro = ''; try { await fn() } catch (e) { falha(e) } pintar() };

export function dist(a, b) { const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(s)) }
const mostraDist = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
const ha = ms => { const m = Math.floor((Date.now() - ms) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)} h` };
const arred = x => Math.round(x * GRADE) / GRADE;
const temNome = () => !!perfil.nome;
const minhaFoto = p => p.foto && FOTO.test(user?.photoURL || '') ? user.photoURL : '';
const euPessoa = () => ({ nome: perfil.nome || 'Você', cor: perfil.cor, foto: minhaFoto(perfil) });
function foto(q, cls = '') { const f = el('div', { className: 'foto ' + cls, textContent: q.foto ? '' : (q.nome || '?').trim().charAt(0).toUpperCase() }); f.style.backgroundColor = q.cor || CORES[3]; if (q.foto) f.style.backgroundImage = `url("${q.foto}")`; return f }

// ---- Pessoas e amizades
const idPar = u => [user.uid, u].sort().join('_');
const outro = a => a.membros.find(m => m != user.uid);
function limpa(d) {
  if (!d || !isFinite(d.lat) || !isFinite(d.lng)) return null;
  return { lat: +d.lat, lng: +d.lng, prec: +d.prec || 0, nome: String(d.nome || 'Alguém').slice(0, 16), cor: CORES.includes(d.cor) ? d.cor : CORES[3], foto: FOTO.test(d.foto || '') ? d.foto : '', em: d.em?.toMillis?.() ?? Date.now() };
}
// Espalha dentro da área quem cai no mesmo quadrado
function espalha(uid) { let n = 7; for (const c of uid) n = (n * 31 + c.charCodeAt(0)) >>> 0; return [(n % 100 - 50) / 33000, ((n >> 8) % 100 - 50) / 33000] }
function pessoa(u) {
  const a = amizades.get(u), x = exatos.get(u), b = publico.get(u);
  if (a?.status == 'bloqueada') return null;
  if (a?.status == 'aceita' && x && Date.now() - x.em < AMIGO_ATE) return { ...x, uid: u, exato: true };
  if (b && Date.now() - b.em < FRESCO) { const [i, j] = espalha(u); return { ...b, lat: b.lat + i, lng: b.lng + j, uid: u, exato: false } }
  return null;
}
const pessoas = () => [...new Set([...publico.keys(), ...exatos.keys()])].filter(u => u != user?.uid).map(pessoa).filter(Boolean);
const nomeDe = u => pessoa(u)?.nome || String(amizades.get(u)?.nomes?.[u] || publico.get(u)?.nome || 'pessoa').slice(0, 16);

const pedir = u => tentar(async () => {
  if (!temNome()) return ir('eu')
  await F.setDoc(F.doc(db, 'amizades', idPar(u)), { membros: [user.uid, u].sort(), de: user.uid, status: 'pendente', nomes: { [user.uid]: perfil.nome }, em: F.serverTimestamp() });
});
const aceitar = u => tentar(() => F.updateDoc(F.doc(db, 'amizades', idPar(u)), { status: 'aceita', ['nomes.' + user.uid]: perfil.nome || 'Amizade' }));
const apagar = u => tentar(() => F.deleteDoc(F.doc(db, 'amizades', idPar(u))));
const confirmar = (chave, fn) => () => { if (certeza != chave) { certeza = chave; return pintar() } certeza = null; fn() };
const bloquear = u => tentar(async () => {
  const r = F.doc(db, 'amizades', idPar(u));
  if (amizades.has(u)) await F.updateDoc(r, { status: 'bloqueada', por: user.uid });
  else await F.setDoc(r, { membros: [user.uid, u].sort(), de: user.uid, status: 'bloqueada', por: user.uid, nomes: { [user.uid]: perfil.nome || 'Alguém' }, em: F.serverTimestamp() });
  sel = null; tela = '';
});

function ouvir() {
  for (const f of ouvintes) f(); for (const f of ouvExato.values()) f();
  ouvintes = []; ouvExato.clear(); publico.clear(); exatos.clear(); amizades.clear(); sel = null; erro = '';
  tela = !user ? 'entrar' : temNome() ? '' : 'eu'; rasc = null; carregando = !!user; pintar(); if (!user) return;
  const ruim = e => { carregando = false; falha(e); pintar() };
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'publico'), F.orderBy('em', 'desc'), F.limit(100)), s => {
    publico = new Map(s.docs.map(d => [d.id, limpa(d.data({ serverTimestamps: 'estimate' }))]).filter(d => d[1])); carregando = false; pintar();
  }, ruim));
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'amizades'), F.where('membros', 'array-contains', user.uid)), s => {
    amizades = new Map(s.docs.map(d => [outro(d.data()), d.data()]));
    for (const [u, f] of ouvExato) if (amizades.get(u)?.status != 'aceita') { f(); ouvExato.delete(u); exatos.delete(u) }
    for (const [u, a] of amizades) if (a.status == 'aceita' && !ouvExato.has(u)) ouvExato.set(u, F.onSnapshot(F.doc(db, 'exato', u), d => {
      const x = limpa(d.data({ serverTimestamps: 'estimate' })); x ? exatos.set(u, x) : exatos.delete(u); pintar();
    }, e => { console.warn(e); exatos.delete(u); ouvExato.delete(u); pintar() }));
    pintar();
  }, ruim));
  limparAntigo();
}
// Apaga posições da versão com convite por link
function limparAntigo() {
  const fim = F.onSnapshot(F.query(F.collection(db, 'duplas'), F.where('membros', 'array-contains', user.uid)), async s => {
    fim(); for (const d of s.docs) try { for (const m of d.data().membros) await F.deleteDoc(F.doc(d.ref, 'pos', m)); await F.deleteDoc(d.ref) } catch (e) { console.warn(e) }
  }, () => { });
}

// ---- GPS: nada sai do aparelho enquanto o modo for "nada"
function gps() {
  if (!navigator.geolocation) { erro = 'Este navegador não informa localização.'; return false }
  if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = navigator.geolocation.watchPosition(q => chegou(q.coords), e => {
    if (e.code == 1) { pararGps(); mudar('nada')(); erro = 'Localização bloqueada. Permita a localização para este site nos ajustes do navegador ou do celular.' } else if (!minha) erro = 'Procurando o sinal de localização.'; pintar();
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  guarda.set('lc_gps', '1'); return true;
}
function pararGps() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; minha = null; guarda.set('lc_gps', null) }
function chegou(c) { if (erro.startsWith('Procurando')) erro = ''; minha = { lat: c.latitude, lng: c.longitude, prec: c.accuracy || 0 }; publicar(); pintar() }
function publicar() {
  if (!user || !minha || modo == 'nada' || !temNome()) return;
  const t = Date.now(), base = { ...euPessoa(), em: F.serverTimestamp() };
  const ruim = zera => e => { zera(); falha(e); pintar() };
  if (!ultExato || t - ultExato.t > 30000 || t - ultExato.t > 8000 && dist(ultExato, minha) > 8) {
    ultExato = { ...minha, t }; F.setDoc(F.doc(db, 'exato', user.uid), { ...base, lat: minha.lat, lng: minha.lng, prec: Math.round(minha.prec) }).catch(ruim(() => { ultExato = null }));
  }
  const a = { lat: arred(minha.lat), lng: arred(minha.lng) };
  if (modo == 'todos' && (!ultArea || t - ultArea.t > 120000 || t - ultArea.t > 8000 && (a.lat != ultArea.lat || a.lng != ultArea.lng))) {
    ultArea = { ...a, t }; F.setDoc(F.doc(db, 'publico', user.uid), { ...base, ...a }).catch(ruim(() => { ultArea = null }));
  }
}
const mudar = m => tentar(async () => {
  if (m != 'nada' && !temNome()) return ir('eu');
  modo = m; guarda.set('lc_modo', m); ultExato = ultArea = null;
  if (m == 'nada') { trava?.release?.().catch(() => { }); trava = null } else { if (watch == null) gps(); publicar(); navigator.wakeLock?.request('screen').then(w => { trava = w }, () => { }) }
  if (!user) return;
  if (m != 'todos') await F.deleteDoc(F.doc(db, 'publico', user.uid));
  if (m == 'nada') await F.deleteDoc(F.doc(db, 'exato', user.uid));
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && watch != null) { gps(); if (modo != 'nada') navigator.wakeLock?.request('screen').then(w => { trava = w }, () => { }) } });

const entrar = tentar(() => F.signInWithPopup(auth, new F.GoogleAuthProvider()));
const deslogar = tentar(async () => { await mudar('nada')(); await F.signOut(auth) });

// ---- Desenho
const ir = t => { tela = t; certeza = null; rasc = null; erro = ''; if (t != 'pessoa') sel = null; pintar() };
const abrir = u => { sel = u; livre = true; ir('pessoa'); const x = pessoa(u); if (x) { mapa.setView([x.lat, x.lng], Math.max(mapa.getZoom(), x.exato ? 16 : 15), { animate: false }); mapa.panBy([0, $('folha').offsetHeight / 2 - 40], { animate: false }) } };
function pino(k, q, nome, raio, classe) {
  const caixa = el('div', { className: classe }, foto(q), el('span', { textContent: nome }));
  const icon = L.divIcon({ className: 'pino', html: caixa, iconSize: [110, 72], iconAnchor: [55, 24] }), chave = [q.cor, q.foto, nome, classe].join();
  let m = pinos[k];
  if (!m) {
    m = pinos[k] = L.marker([q.lat, q.lng], { icon, alt: nome, zIndexOffset: k == 'eu' ? -100 : 0 }).addTo(mapa); m.raio = L.circle([q.lat, q.lng], { interactive: false, weight: 1, opacity: .5, fillOpacity: .1 }).addTo(mapa);
    m.on('click', () => k == 'eu' ? ir('eu') : abrir(k));
  } else if (m.chave != chave) m.setIcon(icon);
  m.chave = chave; m.setLatLng([q.lat, q.lng]); m.raio.setLatLng([q.lat, q.lng]).setRadius(raio).setStyle({ color: q.cor });
}
function enquadrar() {
  const ps = [minha, ...pessoas().filter(x => !minha || dist(x, minha) < 20000)].filter(Boolean).map(q => [q.lat, q.lng]);
  if (ps.length) mapa.fitBounds(ps, { paddingTopLeft: [60, 110], paddingBottomRight: [60, 110], maxZoom: 17, animate: false });
}
function desenhar() {
  mapa.invalidateSize({ animate: false });
  const lista = pessoas(), vivos = new Set(lista.map(x => x.uid));
  if (minha) { pino('eu', { ...minha, ...euPessoa() }, 'Você', minha.prec, 'meu'); vivos.add('eu') }
  for (const x of lista) pino(x.uid, x, x.nome, x.exato ? x.prec : 300, (x.exato ? 'amigo' : 'longe') + (x.uid == sel ? ' sel' : ''));
  for (const k in pinos) if (!vivos.has(k)) { pinos[k].raio.remove(); pinos[k].remove(); delete pinos[k] }
  const quem = [...vivos].sort().join(); if (quem && !livre && quem != enquadrado) { enquadrar(); enquadrado = quem }
}

const pedidos = () => [...amizades].filter(([, a]) => a.status == 'pendente' && a.de != user.uid);
const quemE = u => pessoa(u) || { nome: nomeDe(u), cor: CORES[3] };
const cab = (titulo, sub, img) => el('div', { className: 'cab' }, ...img ? [img] : [], el('div', {}, h(titulo), ...sub ? [p(sub)] : []), el('button', { id: 'fechar', className: 'x', ariaLabel: 'Fechar', textContent: '×', onclick: () => ir('') }));
const situacao = x => { const d = x && minha ? mostraDist(dist(x, minha)) : ''; return !x ? 'Fora do mapa agora' : x.exato ? [d && 'a ' + d, 'atualizado ' + ha(x.em)].filter(Boolean).join(', ') : d ? `por perto, a cerca de ${d}` : 'área aproximada' };
const maiusc = t => t.charAt(0).toUpperCase() + t.slice(1);

const TELAS = {
  entrar: () => [h('Veja quem está por perto'), p('Entre para ver pessoas no mapa e fazer amigos com um toque. Você começa invisível e escolhe quem pode ver você.'), botao('ventrar', 'Entrar com Google', entrar)],
  ver: () => [cab('Quem pode ver você?'), ...[['nada', 'Invisível', 'Ninguém vê você no mapa.'], ['amigos', 'Só amigos', 'Amigos veem seu ponto exato.'], ['todos', 'Todos', 'Qualquer pessoa com login vê sua área aproximada. Amigos veem o ponto exato.']].map(([m, t, d]) => {
    const b = el('button', { id: 'm' + m, className: 'opc', onclick: async () => { await mudar(m)(); if (!erro) ir('') } }, el('b', { textContent: t }), el('small', { textContent: d }), el('i')); b.setAttribute('aria-pressed', modo == m); return b
  }), p('Sua posição só atualiza com o LiveCity aberto na tela.')],
  eu: () => {
    const novo = !temNome(); rasc ??= { ...perfil, nome: perfil.nome || (user.displayName || '').split(' ')[0].slice(0, 16) };
    const q = { nome: rasc.nome, cor: rasc.cor, foto: minhaFoto(rasc) }, temFoto = FOTO.test(user.photoURL || '');
    const chave = el('input', { type: 'checkbox', id: 'usafoto', checked: rasc.foto, onchange: e => { rasc.foto = e.target.checked; pintar() } });
    const it = [novo ? el('div', { className: 'cab' }, foto(q, 'g'), el('div', {}, h('Crie seu perfil'), p('É assim que as pessoas vão ver você.'))) : cab(perfil.nome, 'Seu perfil', foto(q, 'g')),
      el('label', {}, 'Nome ou apelido', el('input', { id: 'nome', maxLength: 16, autocomplete: 'off', value: rasc.nome, oninput: e => { rasc.nome = e.target.value } }))];
    if (temFoto) it.push(el('label', { className: 'chave' }, 'Usar minha foto do Google', chave));
    if (!q.foto) it.push(el('div', { className: 'cores', role: 'group', ariaLabel: 'Cor' }, ...CORES.map((c, i) => { const b = el('button', { id: 'cor' + i, ariaLabel: 'Cor ' + (i + 1), onclick: () => { rasc.cor = c; pintar() } }); b.style.background = c; b.setAttribute('aria-pressed', c == rasc.cor); return b })));
    it.push(botao('salvar', novo ? 'Continuar' : 'Salvar', () => {
      const n = rasc.nome.trim().slice(0, 16); if (!n) { erro = 'Escreva um nome ou apelido.'; return pintar() }
      perfil = { ...rasc, nome: n }; guarda.set('lc_perfil', JSON.stringify(perfil)); ultExato = ultArea = null; publicar(); ir(novo ? 'ver' : '')
    }));
    for (const [u, a] of amizades) if (a.status == 'bloqueada' && a.por == user.uid) it.push(botao('de' + u, 'Desbloquear ' + nomeDe(u), apagar(u), 'sec'));
    it.push(botao('vsair', 'Sair da conta', deslogar, novo ? 'sec' : 'per')); return it;
  },
  gente: () => {
    const it = [cab('Pessoas')], ped = pedidos(), am = [...amizades].filter(([, a]) => a.status == 'aceita').map(([u]) => u), perto = pessoas().filter(x => !am.includes(x.uid) && !ped.some(([u]) => u == x.uid));
    if (ped.length) it.push(el('h3', { textContent: 'Pedidos de amizade' }), ...ped.map(([u]) => el('div', { className: 'linha' }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) })), botao('ac' + u, 'Aceitar', aceitar(u)), botao('re' + u, 'Recusar', apagar(u), 'sec'))));
    const linha = u => el('button', { id: 'ab' + u, className: 'linha', onclick: () => abrir(u) }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) }), el('small', { textContent: maiusc(situacao(pessoa(u))) })));
    if (am.length) it.push(el('h3', { textContent: 'Amigos' }), ...am.map(linha));
    if (perto.length) it.push(el('h3', { textContent: 'No mapa agora' }), ...perto.map(x => linha(x.uid)));
    if (it.length == 1) it.push(p('Ninguém por aqui ainda. Quem escolher "Todos" aparece no mapa, e você pode pedir amizade com um toque.')); return it;
  },
  pessoa: () => {
    const u = sel, x = pessoa(u), a = amizades.get(u), it = [cab(nomeDe(u), maiusc(situacao(x)), foto(quemE(u), 'g'))];
    if (!a) it.push(botao('vpedir', 'Pedir amizade', pedir(u)));
    else if (a.status == 'pendente') it.push(...a.de == user.uid ? [botao('vcanc', 'Pedido enviado. Cancelar?', apagar(u), 'sec')] : [el('div', { className: 'dois' }, botao('vac', 'Aceitar amizade', aceitar(u)), botao('vrec', 'Recusar', apagar(u), 'sec'))]);
    if (a?.status != 'aceita') it.push(p('O ponto exato aparece só entre amigos.'));
    it.push(el('div', { className: a?.status == 'aceita' ? 'dois' : '', style: 'display:grid' }, ...a?.status == 'aceita' ? [botao('vdesf', certeza == 'd' + u ? 'Toque de novo' : 'Desfazer amizade', confirmar('d' + u, apagar(u)), 'sec')] : [], botao('vbloq', certeza == 'b' + u ? 'Toque de novo para bloquear' : 'Bloquear', confirmar('b' + u, bloquear(u)), 'per')));
    return it;
  }
};
let anterior = '';
function pintar() {
  if (tela == 'pessoa' && !sel) tela = '';
  const pronto = !carregando || !user, f = $('folha'), it = pronto && TELAS[tela] ? TELAS[tela]() : [];
  if (erro) it.push(p(erro, 'erro'));
  // Só troca a folha quando algo mudou, para não perder toques a cada leitura do GPS
  const novo = tela + sel + '|' + it.map(e => e.outerHTML).join('') + (rasc ? rasc.foto + rasc.cor : '');
  if (novo != pintado) { const foco = document.activeElement?.id, topo = f.scrollTop; pintado = novo; f.replaceChildren(...it); f.hidden = !it.length; if (foco && $(foco)) $(foco).focus({ preventScroll: true }); f.scrollTop = anterior == tela ? topo : 0; anterior = tela }
  $('topo').hidden = !user || !temNome(); const n = user ? pedidos().length : 0; $('aviso').hidden = !n; $('aviso').textContent = n > 9 ? '9+' : n; $('bgente').ariaLabel = n ? `Pessoas, ${n} ${n == 1 ? 'pedido' : 'pedidos'} de amizade` : 'Pessoas';
  const eu = foto(euPessoa()).outerHTML; if ($('beu').dataset.h != eu) { $('beu').innerHTML = eu; $('beu').dataset.h = eu }
  $('bver').className = modo == 'nada' ? '' : 'vis'; $('bver').lastElementChild.textContent = { nada: 'Invisível', amigos: 'Só amigos', todos: 'Visível para todos' }[modo];
  $('bcentro').className = watch != null ? 'on' : ''; $('bcentro').hidden = !f.hidden;
  desenhar();
}
mapa = L.map('mapa', { zoomControl: false }).setView([-22.903, -43.559], 15);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
mapa.on('dragstart', () => { livre = true });
mapa.on('click', () => { if (user && temNome() && tela) ir('') });
$('beu').onclick = () => ir('eu'); $('bver').onclick = () => ir('ver'); $('bgente').onclick = () => ir('gente');
$('bcentro').onclick = () => { if (watch == null) { erro = ''; livre = false; enquadrado = ''; gps(); pintar() } else if (minha) livre = true, mapa.setView([minha.lat, minha.lng], 17) };
setInterval(() => { if (user && !document.hidden) { publicar(); pintar() } }, 30000);
if (guarda.get('lc_gps')) gps();
pintar();
if (cfg) {
  const app = F.initializeApp(cfg); auth = F.getAuth(app); db = F.getFirestore(app);
  F.onAuthStateChanged(auth, u => { user = u; modo = 'nada'; ouvir(); const m = guarda.get('lc_modo'); if (u && temNome() && ['amigos', 'todos'].includes(m)) mudar(m)() });
}
