// LiveCity: login Google, pessoas no mapa e amizades.
// Todos veem só a área aproximada de quem escolheu "Todos"; amigos veem o ponto exato.
// Celular em "site para computador": a página abre com ~980 px de largura; amplia até o tamanho real da tela.
import cfg from './firebase-config.js';
import * as F from './vendor/firebase.js?v=6';
import * as L from './vendor/leaflet.js';
import { improprio, temLink } from './moderacao.js?v=6';
import { TIPOS_LUGAR, cela, buscar, perto } from './lugares.js?v=6';
import { REDES, OK, usuario } from './redes.js?v=6';
import { TIPOS, PERGUNTAS, DESEMPATE, apurar } from './disc.js?v=6';

const $ = i => document.getElementById(i);
const ajusta = () => { const tela = innerWidth < innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height), r = innerWidth / tela; $('app').style.zoom = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600 && r > 1.3 ? r : ''; $('app').classList.toggle('z', !!$('app').style.zoom) };
ajusta(); addEventListener('resize', ajusta);
const CORES = ['#e0315b', '#6b46c9', '#d9660f', '#1769d2', '#0d8a5f'];
const FOTO = /^https:\/\/lh3\.googleusercontent\.com\/[\w\-./=]+$/;
const FRESCO = 10 * 60000, AMIGO_ATE = 12 * 3600000, GRADE = 200;
const guarda = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { } } };

let auth, db, user = null, carregando = !!cfg, erro = '', minha = null, watch = null, trava = null, mapa = null, pinos = {}, enquadrado = '', livre = false;
let disc = null, discLido = false, prova = null, redes = null, rascR = null, carteira = null, placas = new Map(), falas = [], ouvFalas = null, aberta = null, rascA = null, rascF = '', convida = false, enviando = false, dela = null, ouvDela = null; // disc: resultado salvo; prova: respostas em andamento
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
addEventListener('input', () => { const e = $('folha').querySelector('.erro'); if (e) { erro = ''; pintado = pintado.replace(e.outerHTML, ''); e.remove() } });
const falha = e => { console.warn(e); erro = MSG[e.code] ?? 'Não deu certo. Confira a internet e tente de novo.' };
const tentar = fn => async () => { erro = ''; try { await fn() } catch (e) { falha(e) } pintar() };

export function dist(a, b) { const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(s)) }
const mostraDist = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
const ha = ms => { const m = Math.floor((Date.now() - ms) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)} h` };
const arred = x => Math.round(x * GRADE) / GRADE;
const temNome = () => !!perfil.nome;
const minhaFoto = p => p.foto && FOTO.test(user?.photoURL || '') ? user.photoURL : '';
const euPessoa = () => ({ nome: perfil.nome || 'Você', cor: perfil.cor, foto: minhaFoto(perfil), disc: disc?.cor || '' });
function foto(q, cls = '') { const f = el('div', { className: 'foto ' + cls, textContent: q.foto ? '' : (q.nome || '?').trim().charAt(0).toUpperCase() }); f.style.backgroundColor = q.cor || CORES[3]; if (q.foto) f.style.backgroundImage = `url("${q.foto}")`; if (TIPOS[q.disc]) { f.style.setProperty('--disc', TIPOS[q.disc].cor); f.classList.add('disc') } return f }

// ---- Pessoas e amizades
const idPar = u => [user.uid, u].sort().join('_');
const outro = a => a.membros.find(m => m != user.uid);
function limpa(d) {
  if (!d || !isFinite(d.lat) || !isFinite(d.lng)) return null;
  return { lat: +d.lat, lng: +d.lng, prec: +d.prec || 0, nome: String(d.nome || 'Alguém').slice(0, 16), cor: CORES.includes(d.cor) ? d.cor : CORES[3], foto: FOTO.test(d.foto || '') ? d.foto : '', disc: Object.hasOwn(TIPOS, d.disc) ? d.disc : '', em: d.em?.toMillis?.() ?? Date.now() };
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
  ouvintes = []; ouvExato.clear(); publico.clear(); exatos.clear(); amizades.clear(); sel = null; erro = ''; disc = null; discLido = false; prova = null; redes = null; ouvDela?.f(); ouvDela = null; carteira = null; placas.clear(); aberta = null; ouvirFalas(null); convida = false;
  tela = !user ? 'entrar' : temNome() ? '' : 'eu'; rasc = null; carregando = !!user; pintar(); if (!user) return;
  const ruim = e => { carregando = false; falha(e); pintar() };
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'publico'), F.orderBy('em', 'desc'), F.limit(100)), s => {
    publico = new Map(s.docs.map(d => [d.id, limpa(d.data({ serverTimestamps: 'estimate' }))]).filter(d => d[1])); carregando = false; pintar();
  }, ruim));
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'amizades'), F.where('membros', 'array-contains', user.uid)), { includeMetadataChanges: true }, s => {
    amizades = new Map(s.docs.map(d => [outro(d.data()), d.data()]));
    const noServidor = new Set(s.docs.filter(d => !d.metadata.hasPendingWrites).map(d => outro(d.data()))); // só ouve o ponto exato depois que o servidor confirma a amizade
    for (const [u, f] of ouvExato) if (amizades.get(u)?.status != 'aceita') { f(); ouvExato.delete(u); exatos.delete(u) }
    for (const [u, a] of amizades) if (a.status == 'aceita' && noServidor.has(u) && !ouvExato.has(u)) ouvExato.set(u, F.onSnapshot(F.doc(db, 'exato', u), d => {
      const x = limpa(d.data({ serverTimestamps: 'estimate' })); x ? exatos.set(u, x) : exatos.delete(u); pintar();
    }, e => { console.warn(e); exatos.delete(u); ouvExato.delete(u); pintar() }));
    pintar();
  }, ruim));
  ouvintes.push(F.onSnapshot(F.doc(db, 'disc', user.uid), { includeMetadataChanges: true }, d => {
    const primeira = !discLido; discLido = true; const x = d.data(); disc = x && Object.hasOwn(TIPOS, x.cor) && !d.metadata.hasPendingWrites ? x : null;
    if (disc) { prova = null; guarda.set('lc_prova', null); ultExato = ultArea = null; publicar() }
    if (primeira && !x && temNome() && !tela && guarda.get('lc_disc_visto') != user.uid) return convidar(); pintar();
  }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'placas'), F.where('em', '>', new Date(Date.now() - HORA)), F.orderBy('em', 'desc'), F.limit(80)), s => {
    placas = new Map(s.docs.map(d => [d.id, limpaPlaca(d)]).filter(d => d[1])); pintar();
  }, e => console.warn(e)));
  let criou = false; // uma tentativa só: se o servidor recusar, a escuta avisa de novo e viraria um laço
  ouvintes.push(F.onSnapshot(F.doc(db, 'carteiras', user.uid), d => {
    if (!d.exists()) { if (!d.metadata.fromCache && !criou) criou = true, F.setDoc(d.ref, { saldo: 0, feitas: [], dia: 0, op: 'inicio', ref: '' }).catch(e => console.warn(e)); return }
    carteira = d.data(); pintar();
  }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.doc(db, 'redes', user.uid), d => { redes = d.data() || null; pintar() }, e => console.warn(e)));
  limparAntigo();
}
// Redes da pessoa aberta na tela; se ela mostra só para amigos, o servidor recusa e nada aparece
function verRedes(u) {
  const chave = u && u + amizades.get(u)?.status; if (ouvDela?.chave == chave) return;
  ouvDela?.f(); ouvDela = null; dela = null; if (!u) return;
  const o = ouvDela = { chave, f: () => { } }; o.f = F.onSnapshot(F.doc(db, 'redes', u), d => { if (ouvDela == o) { dela = d.data() || null; pintar() } }, () => { });
}
const salvarRedes = tentar(async () => {
  const d = { para: rascR.para }; for (const k in REDES) { const v = usuario(k, rascR[k] || ''); if (v === null) { erro = `Confira o ${REDES[k][0]}: use o @ ou o link do perfil.`; return } if (v) d[k] = v }
  await (Object.keys(d).length > 1 ? F.setDoc(F.doc(db, 'redes', user.uid), d) : F.deleteDoc(F.doc(db, 'redes', user.uid))); ir('eu');
});
const links = r => Object.keys(REDES).filter(k => OK.test(r?.[k] || '')).map(k => el('a', { className: 'rede', href: REDES[k][1] + r[k], target: '_blank', rel: 'noopener noreferrer' }, el('b', { textContent: REDES[k][0] }), ' @' + r[k]));
// Apaga posições da versão com convite por link
function limparAntigo() {
  const fim = F.onSnapshot(F.query(F.collection(db, 'duplas'), F.where('membros', 'array-contains', user.uid)), async s => {
    fim(); for (const d of s.docs) try { for (const m of d.data().membros) await F.deleteDoc(F.doc(d.ref, 'pos', m)); await F.deleteDoc(d.ref) } catch (e) { console.warn(e) }
  }, () => { });
}

// ---- Rubis e alertas (o servidor confere cada ganho e cada gasto)
const hoje = () => Math.floor((Date.now() - 10800000) / 86400000);
const amigos = () => [...amizades].filter(([, a]) => a.status == 'aceita').map(([u]) => u);
const MISSOES = [['dia', 'Entrar hoje', 1, () => true], ['disc', 'Descobrir sua cor no teste DISC', 3, () => !!disc, 'disc'], ['amigo', 'Fazer o primeiro amigo', 2, () => amigos().length > 0, 'gente'], ['mapa', 'Aparecer no mapa', 1, () => modo != 'nada' && !!ultExato, 'ver'], ['redes', 'Adicionar uma rede social', 1, () => !!redes, 'redes']];
const feita = op => op == 'dia' ? carteira.dia >= hoje() : carteira.feitas.includes(op);
const resgatar = ([op, , valor]) => tentar(async () => {
  if (enviando) return; enviando = true; pintar();
  try { await F.setDoc(F.doc(db, 'carteiras', user.uid), { saldo: carteira.saldo + valor, feitas: op == 'dia' ? carteira.feitas : [...carteira.feitas, op], dia: op == 'dia' ? hoje() : carteira.dia, op, ref: op == 'amigo' ? amigos()[0] : '' }) } finally { enviando = false }
});
// ---- Plaquinhas no mapa: 1 hora, 1 rubi, com mensagem ou conversa em grupo
const HORA = 3600000, DENUNCIAS = 3;
function limpaPlaca(d) {
  const x = d.data({ serverTimestamps: 'estimate' }), q = limpa(x);
  return q && { ...q, id: d.id, de: String(x.de), tipo: x.tipo == 'chat' ? 'chat' : 'msg', titulo: String(x.titulo || '').slice(0, 30), texto: String(x.texto || '').slice(0, 200), denuncias: Array.isArray(x.denuncias) ? x.denuncias : [] };
}
const vale = a => a && Date.now() - a.em < HORA && a.denuncias.length < DENUNCIAS && !a.denuncias.includes(user?.uid) && amizades.get(a.de)?.status != 'bloqueada' && !improprio(a.titulo + ' ' + a.texto);
const visiveis = () => [...placas.values()].filter(vale);
const resta = a => `Some em ${Math.max(1, Math.ceil((a.em + HORA - Date.now()) / 60000))} min`;
const reprova = t => improprio(t) ? 'Esse texto tem palavra que não é permitida aqui.' : temLink(t) ? 'Links não são permitidos aqui.' : '';
const publicarPlaca = tentar(async () => {
  if (enviando) return; const { tipo } = rascA, titulo = rascA.titulo.trim().replace(/\s+/g, ' '), texto = rascA.texto.trim().replace(/\s+/g, ' ');
  erro = titulo.length < 2 ? 'Escreva a frase da plaquinha.' : reprova(titulo) || reprova(texto); if (erro) return;
  enviando = true; const r = F.doc(F.collection(db, 'placas')), b = F.writeBatch(db);
  try {
    b.set(r, { de: user.uid, tipo, titulo, texto, denuncias: [], ...euPessoa(), ...mira(), em: F.serverTimestamp() });
    b.set(F.doc(db, 'carteiras', user.uid), { ...carteira, saldo: carteira.saldo - 1, op: 'alerta', ref: r.id }); await b.commit();
  } finally { enviando = false }
  rascA = null; ir('');
});
const denunciar = id => tentar(async () => { const a = placas.get(id); await F.updateDoc(F.doc(db, 'placas', id), { denuncias: [...a.denuncias, user.uid] }); ir('') });
const apagarPlaca = id => tentar(async () => { await F.deleteDoc(F.doc(db, 'placas', id)); ir('') });
const falar = tentar(async () => {
  const texto = rascF.trim().replace(/\s+/g, ' '); if (!texto || !aberta) return; erro = reprova(texto); if (erro) return;
  rascF = ''; try { await F.addDoc(F.collection(db, 'placas', aberta, 'falas'), { de: user.uid, nome: perfil.nome, texto, em: F.serverTimestamp() }) } catch (e) { rascF = texto; throw e }
});
function ouvirFalas(id) {
  if (ouvFalas?.id == id) return; ouvFalas?.f(); ouvFalas = null; falas = []; if (!id) return;
  const o = ouvFalas = { id, f: () => { } }; o.f = F.onSnapshot(F.query(F.collection(db, 'placas', id, 'falas'), F.orderBy('em', 'desc'), F.limit(50)), s => { if (ouvFalas != o) return; falas = s.docs.map(d => ({ id: d.id, ...d.data() })).reverse(); pintar() }, e => console.warn(e));
}
const abrirPlaca = id => { livre = true; ir('placa'); aberta = id; const a = placas.get(id); pintar(); if (a) { mapa.setView([a.lat, a.lng], Math.max(mapa.getZoom(), 16), { animate: false }); mapa.panBy([0, $('folha').offsetHeight / 2 - 20], { animate: false }) } };
function novaPlaca() {
  ir('alerta'); if (!$('alvo').hidden) { livre = true; const c = minha || mapa.getCenter(); mapa.setView([c.lat, c.lng], 17, { animate: false }); mapa.panBy([0, $('folha').offsetHeight / 2], { animate: false }) }
}
function convidar() { convida = true; guarda.set('lc_disc_visto', user.uid); ir('disc') }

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
function chegou(c) { if (erro.startsWith('Procurando')) erro = ''; minha = { lat: c.latitude, lng: c.longitude, prec: c.accuracy || 0 }; publicar(); procurar(); pintar() }
function publicar() {
  if (!user || !minha || modo == 'nada' || !temNome()) return;
  const t = Date.now(), base = { ...euPessoa(), em: F.serverTimestamp() };
  const ruim = e => { falha(e); pintar() }; // tenta de novo no próximo intervalo, nunca em seguida
  if (!ultExato || t - ultExato.t > 30000 || t - ultExato.t > 8000 && dist(ultExato, minha) > 8) {
    ultExato = { ...minha, t }; F.setDoc(F.doc(db, 'exato', user.uid), { ...base, lat: minha.lat, lng: minha.lng, prec: Math.round(minha.prec) }).catch(ruim);
  }
  const a = { lat: arred(minha.lat), lng: arred(minha.lng) };
  if (modo == 'todos' && (!ultArea || t - ultArea.t > 120000 || t - ultArea.t > 8000 && (a.lat != ultArea.lat || a.lng != ultArea.lng))) {
    ultArea = { ...a, t }; F.setDoc(F.doc(db, 'publico', user.uid), { ...base, ...a }).catch(ruim);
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

// ---- Teste DISC (uma vez só; o servidor recusa a segunda)
const mistura = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
function comecar() {
  try { const g = JSON.parse(guarda.get('lc_prova')); if (g?.uid == user.uid && Array.isArray(g.r) && g.r.length <= 20 && g.r.every(t => Object.hasOwn(TIPOS, t))) prova = { r: g.r } } catch { }
  prova ??= { r: [] }; proxima();
}
function proxima() {
  const { lideres } = apurar(prova.r), n = prova.r.length;
  prova.atual = n < 20 ? PERGUNTAS[n] : n == 20 && lideres.length > 1 ? { q: DESEMPATE.q, r: DESEMPATE.r.filter(x => lideres.includes(x[0])) } : null;
  prova.ops = prova.atual ? mistura(prova.atual.r) : []; pintar(); if (!prova.atual) salvarDisc();
}
const guardarProva = () => guarda.set('lc_prova', JSON.stringify({ uid: user.uid, r: prova.r }));
function responder(t) { prova.r.push(t); if (prova.r.length <= 20) guardarProva(); proxima() }
const salvarDisc = tentar(async () => { const { pontos, lideres } = apurar(prova.r); await F.setDoc(F.doc(db, 'disc', user.uid), { cor: lideres[0], pontos, em: F.serverTimestamp() }) });

// ---- Lugares: visitas e trabalho ficam só neste aparelho, separados por conta
let lug = null, mapaLug = null, buscando = false, semBusca = 0;
const FIXOS = [['casa', 'Sua casa', 'Minha casa é aqui', 'Esquecer minha casa'], ['trabalho', 'Seu trabalho', 'Meu trabalho é aqui', 'Esquecer meu trabalho']];
const VAZIO = () => ({ ligado: false, casa: null, trabalho: null, visitas: [] });
function meus() { if (lug?.uid != user.uid) { lug = { ...VAZIO(), uid: user.uid }; try { Object.assign(lug, JSON.parse(guarda.get('lc_lugares_' + user.uid)) || {}) } catch { } } return lug }
const guardarLug = () => guarda.set('lc_lugares_' + user.uid, JSON.stringify(lug));
async function procurar() {
  if (!user || !minha || !meus().ligado || buscando) return;
  const c = cela(minha), k = c.join();
  if (mapaLug == null) try { mapaLug = JSON.parse(guarda.get('lc_mapa')) } catch { }
  if (mapaLug?.k == k && Date.now() - mapaLug.t < 7 * 864e5 || Date.now() < semBusca) return;
  buscando = true;
  try { const l = await buscar(c); if (lug?.ligado) { mapaLug = { k, t: Date.now(), l }; guarda.set('lc_mapa', JSON.stringify(mapaLug)) } } catch (e) { console.warn(e); semBusca = Date.now() + 60000 }
  buscando = false; pintar();
}
function proximos(max) {
  if (!user || !minha) return []; const l = mapaLug?.k == cela(minha).join() ? mapaLug.l : [];
  return perto([...FIXOS.flatMap(([id, nome]) => { const t = meus()[id]; return t ? [{ id, tipo: id, nome, c: [t.lat, t.lng, t.lat, t.lng] }] : [] }), ...l], minha, dist, max);
}
const jaFoi = l => meus().visitas.some(v => v.id == l.id && Date.now() - v.em < 4 * 3600000);
const palpite = () => {
  if (!user || !minha || !meus().ligado || minha.prec > 100) return null; const l = proximos(30 + Math.min(minha.prec, 30));
  return l.find(x => x.tipo == 'casa') || l.find(x => !jaFoi(x)); // em casa não sugere os vizinhos
};
const visitar = l => () => { const m = meus(); if (!jaFoi(l)) m.visitas = [{ id: l.id, tipo: l.tipo, nome: l.nome, em: Date.now() }, ...m.visitas].slice(0, 300); guardarLug(); pintar() };
const ligarLug = () => { meus().ligado = true; guardarLug(); semBusca = 0; if (watch == null) gps(); procurar(); pintar() };
const dia = ms => new Date(ms).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });

// ---- Desenho
const ir = t => {
  if (t != 'disc' && convida) { convida = false; if (!t && modo == 'nada') t = 'ver' }
  aberta = null; rascF = ''; tela = t; certeza = null; rasc = rascR = null; erro = ''; if (t != 'pessoa') sel = null; pintar() };
const abrir = u => { sel = u; livre = true; ir('pessoa'); const x = pessoa(u); if (x) { mapa.setView([x.lat, x.lng], Math.max(mapa.getZoom(), x.exato ? 16 : 15), { animate: false }); mapa.panBy([0, $('folha').offsetHeight / 2 - 40], { animate: false }) } };
function pino(k, q, nome, raio, classe) {
  const caixa = el('div', { className: classe }, foto(q), el('span', { textContent: nome }));
  const icon = L.divIcon({ className: 'pino', html: caixa, iconSize: [110, 72], iconAnchor: [55, 24] }), chave = [q.cor, q.foto, q.disc, nome, classe].join();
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
  desenharPlacas(); const quem = [...vivos].sort().join(); if (quem && !livre && quem != enquadrado) { enquadrar(); enquadrado = quem }
}

const BALAO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H10l-4 4v-4H4Z"/></svg>';
const marcas = {};
function desenharPlacas() {
  const vivas = new Map(visiveis().map(a => [a.id, a]));
  for (const [id, a] of vivas) if (!marcas[id]) {
    const e = el('div', { className: 'placa' + (a.de == user?.uid ? ' minha' : '') }); if (a.tipo == 'chat') e.innerHTML = BALAO; e.append(el('span', { textContent: a.titulo }));
    marcas[id] = L.marker([a.lat, a.lng], { icon: L.divIcon({ className: 'pplaca', html: e, iconSize: [0, 0] }), alt: a.titulo, zIndexOffset: 1000 }).addTo(mapa).on('click', () => abrirPlaca(id));
  }
  for (const id in marcas) if (!vivas.has(id)) { marcas[id].remove(); delete marcas[id] }
  $('mapa').classList.toggle('distante', mapa.getZoom() < 15);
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
    const q = { nome: rasc.nome, cor: rasc.cor, foto: minhaFoto(rasc), disc: disc?.cor }, temFoto = FOTO.test(user.photoURL || '');
    const chave = el('input', { type: 'checkbox', id: 'usafoto', checked: rasc.foto, onchange: e => { rasc.foto = e.target.checked; pintar() } });
    const it = [novo ? el('div', { className: 'cab' }, foto(q, 'g'), el('div', {}, h('Crie seu perfil'), p('É assim que as pessoas vão ver você.'))) : cab(perfil.nome, 'Seu perfil', foto(q, 'g')),
      el('label', {}, 'Nome ou apelido', el('input', { id: 'nome', maxLength: 16, autocomplete: 'off', value: rasc.nome, oninput: e => { rasc.nome = e.target.value } }))];
    if (temFoto) it.push(el('label', { className: 'chave' }, 'Usar minha foto do Google', chave));
    if (!q.foto) it.push(el('div', { className: 'cores', role: 'group', ariaLabel: 'Cor' }, ...CORES.map((c, i) => { const b = el('button', { id: 'cor' + i, ariaLabel: 'Cor ' + (i + 1), onclick: () => { rasc.cor = c; pintar() } }); b.style.background = c; b.setAttribute('aria-pressed', c == rasc.cor); return b })));
    it.push(botao('salvar', novo ? 'Continuar' : 'Salvar', () => {
      const n = rasc.nome.trim().slice(0, 16); erro = n ? reprova(n) : 'Escreva um nome ou apelido.'; if (erro) return pintar();
      perfil = { ...rasc, nome: n }; guarda.set('lc_perfil', JSON.stringify(perfil)); ultExato = ultArea = null; publicar(); novo && !disc ? convidar() : ir(novo ? 'ver' : '')
    }));
    if (!novo) it.push(botao('vredes', redes ? 'Editar redes sociais' : 'Adicionar redes sociais', () => ir('redes'), 'sec'));
    if (!novo) it.push(botao('vlug', 'Meus lugares', () => ir('lugares'), 'sec'));
    if (!novo && discLido) it.push(disc ? botao('vdisc', `Sua cor: ${TIPOS[disc.cor].nome}`, () => ir('disc'), 'sec') : botao('vdisc', 'Descobrir minha cor (teste DISC)', () => ir('disc'), 'sec'));
    for (const [u, a] of amizades) if (a.status == 'bloqueada' && a.por == user.uid) it.push(botao('de' + u, 'Desbloquear ' + nomeDe(u), apagar(u), 'sec'));
    it.push(botao('vsair', 'Sair da conta', deslogar, novo ? 'sec' : 'per')); return it;
  },
  lugares: () => {
    const m = meus(), it = [cab('Onde você está?', 'Suas visitas ficam só neste celular. Ninguém mais vê.')];
    if (!m.ligado) return [...it, p('O LiveCity procura mercados, academias, shoppings e outros lugares por perto no OpenStreetMap. Para isso, envia só a sua região, nunca o ponto exato.'), botao('lliga', 'Reconhecer lugares', ligarLug)];
    const l = proximos(150).slice(0, 5);
    if (!minha) it.push(p('Procurando sua localização…'), ...watch == null ? [botao('lgps', 'Ligar localização', ligarLug)] : []);
    else if (l.length) it.push(...l.map((x, i) => el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: x.nome }), el('small', { textContent: `${TIPOS_LUGAR[x.tipo]}, ${x.d < 10 ? 'aqui' : 'a ' + mostraDist(x.d)}` })), x.tipo == 'casa' ? el('small', { textContent: x.d < 60 ? 'Você está em casa' : '' }) : jaFoi(x) ? el('small', { textContent: 'Visitado' }) : botao('l' + i, 'Estou aqui', visitar(x), i ? 'sec' : 'pri'))));
    else it.push(p(buscando ? 'Procurando lugares por perto…' : Date.now() < semBusca ? 'A busca de lugares falhou. Tentamos de novo em 1 minuto.' : 'Nenhum mercado, academia ou shopping conhecido por perto.'));
    if (minha) for (const [k, , txt] of FIXOS) if (!m[k]) it.push(botao('l' + k, certeza == k ? 'Toque de novo para marcar aqui' : txt, confirmar(k, () => { m[k] = { lat: minha.lat, lng: minha.lng }; guardarLug(); pintar() }), 'sec'));
    const mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0); const n = {}; for (const v of m.visitas) if (v.em >= mes) n[v.tipo] = (n[v.tipo] || 0) + 1;
    if (Object.keys(n).length) it.push(el('h3', { textContent: 'Este mês' }), p(Object.entries(n).sort((a, b) => b[1] - a[1]).map(([t, q]) => `${TIPOS_LUGAR[t]}: ${q}`).join(' · ')));
    if (m.visitas.length) it.push(el('h3', { textContent: 'Últimas visitas' }), ...m.visitas.slice(0, 5).map(v => el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: v.nome })), el('small', { textContent: dia(v.em) }))));
    for (const [k, , , txt] of FIXOS) if (m[k]) it.push(botao('q' + k, txt, () => { m[k] = null; guardarLug(); pintar() }, 'sec'));
    it.push(botao('lapaga', certeza == 'l' ? 'Toque de novo para apagar' : 'Desligar e apagar tudo', confirmar('l', () => { guarda.set('lc_lugares_' + user.uid, null); guarda.set('lc_mapa', null); lug = mapaLug = null; ir('') }), 'per')); return it;
  },
  gente: () => {
    const it = [cab('Pessoas')], ped = pedidos(), am = [...amizades].filter(([, a]) => a.status == 'aceita').map(([u]) => u), perto = pessoas().filter(x => !am.includes(x.uid) && !ped.some(([u]) => u == x.uid));
    if (ped.length) it.push(el('h3', { textContent: 'Pedidos de amizade' }), ...ped.map(([u]) => el('div', { className: 'linha' }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) })), botao('ac' + u, 'Aceitar', aceitar(u)), botao('re' + u, 'Recusar', apagar(u), 'sec'))));
    const linha = u => el('button', { id: 'ab' + u, className: 'linha', onclick: () => abrir(u) }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) }), el('small', { textContent: maiusc(situacao(pessoa(u))) })));
    if (am.length) it.push(el('h3', { textContent: 'Amigos' }), ...am.map(linha));
    if (perto.length) it.push(el('h3', { textContent: 'No mapa agora' }), ...perto.map(x => linha(x.uid)));
    if (it.length == 1) it.push(p('Ninguém por aqui ainda. Quem escolher "Todos" aparece no mapa, e você pode pedir amizade com um toque.')); return it;
  },
  rubis: () => [cab(`${carteira?.saldo ?? 0} ${carteira?.saldo == 1 ? 'rubi' : 'rubis'}`, 'Cumpra missões para ganhar. Cada alerta no mapa gasta 1.', el('i', { className: 'gema' })), ...!carteira ? [p('Carregando seus rubis…')] : MISSOES.map(m => {
    const [op, t, v, ok, onde] = m, f = feita(op), pode = !f && ok();
    return el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: t }), el('small', { textContent: `+${v} ${v == 1 ? 'rubi' : 'rubis'}${op == 'dia' ? ', todo dia' : ''}` })), f ? el('small', { textContent: op == 'dia' ? 'Volte amanhã' : 'Feito' }) : pode ? botao('ms' + op, 'Resgatar', resgatar(m), enviando ? 'pri espera' : 'pri') : botao('ms' + op, 'Fazer', () => ir(onde), 'sec'));
  })],
  alerta: () => {
    const s = carteira?.saldo ?? 0, it = [cab('Deixar um alerta', `Fica 1 hora no mapa e gasta 1 rubi. Você tem ${s}.`)];
    if (s < 1) return [...it, p('Ganhe rubis cumprindo missões rápidas.'), botao('airr', 'Ganhar rubis', () => ir('rubis'))];
    rascA ??= { tipo: 'msg', titulo: '', texto: '' }; const campo = (id, k, max, dicaCampo) => el('input', { id, className: 'txt', maxLength: max, autocomplete: 'off', placeholder: dicaCampo, ariaLabel: dicaCampo, value: rascA[k], oninput: e => { rascA[k] = e.target.value } });
    return [...it, campo('atit', 'titulo', 30, 'Frase curta, até 30 letras'), el('div', { className: 'dois', role: 'group' }, ...[['msg', 'Mensagem'], ['chat', 'Chat em grupo']].map(([v, t]) => { const b = botao('t' + v, t, () => { rascA.tipo = v; pintar() }, 'esc'); b.setAttribute('aria-pressed', rascA.tipo == v); return b })),
      campo('atxt', 'texto', 200, rascA.tipo == 'chat' ? 'Sobre o que é a conversa? (opcional)' : 'Mensagem ao tocar (opcional)'), p('Arraste o mapa para escolher o ponto. Todos veem o lugar marcado, então evite sua casa.'), botao('apub', 'Publicar por 1 rubi', publicarPlaca)];
  },
  placa: () => {
    const a = placas.get(aberta); if (!vale(a)) return [cab('Este alerta já saiu do mapa')];
    const meu = a.de == user.uid, it = [cab(a.titulo, resta(a)), el('div', { className: 'linha' }, foto(a), el('span', {}, el('b', { textContent: meu ? 'Você' : a.nome })), ...!meu ? [botao('pver', 'Ver perfil', () => abrir(a.de), 'sec')] : [])];
    if (a.texto) it.push(el('p', { className: 'dito', textContent: a.texto }));
    if (a.tipo == 'chat') {
      const f = el('form', { className: 'fala' }, el('input', { id: 'ftxt', className: 'txt', maxLength: 200, autocomplete: 'off', placeholder: 'Escreva para o grupo', ariaLabel: 'Escreva para o grupo', value: rascF, oninput: e => { rascF = e.target.value } }), el('button', { className: 'pri', textContent: 'Enviar' }));
      f.onsubmit = e => { e.preventDefault(); falar() }; const vs = falas.filter(x => amizades.get(x.de)?.status != 'bloqueada' && !improprio(x.texto));
      it.push(el('div', { className: 'falas', id: 'falas' }, ...vs.length ? vs.map(x => el('div', { className: x.de == user.uid ? 'eu' : '' }, ...x.de == user.uid ? [] : [el('small', { textContent: String(x.nome) })], el('span', { textContent: String(x.texto) }))) : [p('Ninguém falou ainda. Comece a conversa.')]), f);
    }
    it.push(meu ? botao('papg', certeza == 'p' ? 'Toque de novo para apagar' : 'Apagar alerta', confirmar('p', apagarPlaca(a.id)), 'per') : botao('pden', certeza == 'p' ? 'Toque de novo para denunciar' : 'Denunciar', confirmar('p', denunciar(a.id)), 'per')); return it;
  },
  redes: () => {
    rascR ??= { para: 'amigos', ...redes };
    return [cab('Suas redes sociais', 'Cole o link do perfil ou escreva seu @.'), ...Object.keys(REDES).map(k => el('label', { className: 'campo' }, REDES[k][0], el('input', { id: 'r_' + k, className: 'txt', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, placeholder: '@', value: rascR[k] || '', oninput: e => { rascR[k] = e.target.value } }))),
      el('h3', { textContent: 'Quem pode ver' }), el('div', { className: 'dois', role: 'group' }, ...[['amigos', 'Só amigos'], ['todos', 'Todos']].map(([v, t]) => { const b = botao('p' + v, t, () => { rascR.para = v; pintar() }, 'esc'); b.setAttribute('aria-pressed', rascR.para == v); return b })), botao('rsalva', 'Salvar', salvarRedes)];
  },
  disc: () => {
    if (disc) {
      const t = TIPOS[disc.cor], total = Object.values(disc.pontos).reduce((a, b) => a + b, 0);
      return [cab(t.nome, t.perfil, foto(euPessoa(), 'g')), p(t.texto), ...Object.keys(TIPOS).map(k => { const v = Math.round(100 * disc.pontos[k] / total), b = el('i'); b.style.cssText = `width:${v}%;background:${TIPOS[k].cor}`; return el('div', { className: 'barra' }, el('span', { textContent: TIPOS[k].perfil }), el('b', { textContent: v + '%' }), el('div', {}, b)) }),
        p('Sua borda aparece para quem pode ver você. As porcentagens, só você vê. É um teste simplificado, não uma avaliação psicológica.'), ...convida ? [botao('dsegue', 'Continuar', () => ir(''))] : []];
    }
    if (!prova) return [cab('Descubra sua cor'), p('São 20 perguntas rápidas. Escolha sempre a resposta que mais parece com você.'), el('div', { className: 'quatro' }, ...Object.values(TIPOS).map(t => { const b = el('i'); b.style.background = t.cor; return el('div', {}, b, el('b', { textContent: t.nome }), el('small', { textContent: t.perfil })) })),
      p('A cor vencedora vira a borda da sua foto. Você só pode fazer uma vez.'), botao('dcomeca', guarda.get('lc_prova') ? 'Continuar o teste' : 'Começar', comecar), ...convida ? [botao('dnao', 'Agora não', () => ir(''), 'sec')] : [p('Vale 3 rubis.')]];
    if (!prova.atual) return erro ? [cab('Quase lá'), botao('dsalva', 'Tentar salvar de novo', salvarDisc)] : [cab('Calculando sua cor…')];
    const n = prova.r.length, b = el('i'); b.style.width = Math.min(n, 20) * 5 + '%';
    return [cab(prova.atual.q, n < 20 ? `Pergunta ${n + 1} de 20` : 'Desempate'), el('div', { className: 'prog' }, b), ...prova.ops.map(([t, txt], i) => botao('d' + n + '_' + i, txt, () => responder(t), 'resp')),
      ...n ? [botao('dvolta', 'Voltar uma pergunta', () => { prova.r.pop(); guardarProva(); proxima() }, 'per neutro')] : []];
  },
  pessoa: () => {
    const u = sel, x = pessoa(u), a = amizades.get(u), it = [cab(nomeDe(u), maiusc(situacao(x)), foto(quemE(u), 'g'))]; if (TIPOS[x?.disc]) it.push(p(`Perfil ${TIPOS[x.disc].nome.toLowerCase()}: ${TIPOS[x.disc].perfil}`));
    const lk = links(dela); if (lk.length) it.push(el('div', { className: 'redes' }, ...lk));
    if (!a) it.push(botao('vpedir', 'Pedir amizade', pedir(u)));
    else if (a.status == 'pendente') it.push(...a.de == user.uid ? [botao('vcanc', 'Pedido enviado. Cancelar?', apagar(u), 'sec')] : [el('div', { className: 'dois' }, botao('vac', 'Aceitar amizade', aceitar(u)), botao('vrec', 'Recusar', apagar(u), 'sec'))]);
    if (a?.status != 'aceita') it.push(p('O ponto exato aparece só entre amigos.'));
    it.push(el('div', { className: a?.status == 'aceita' ? 'dois' : '', style: 'display:grid' }, ...a?.status == 'aceita' ? [botao('vdesf', certeza == 'd' + u ? 'Toque de novo' : 'Desfazer amizade', confirmar('d' + u, apagar(u)), 'sec')] : [], botao('vbloq', certeza == 'b' + u ? 'Toque de novo para bloquear' : 'Bloquear', confirmar('b' + u, bloquear(u)), 'per')));
    return it;
  }
};
let anterior = '';
// Ponto do mapa sob o alvo, que fica no meio da área livre acima da folha
function mira() { const c = mapa.containerPointToLatLng([$('mapa').clientWidth / 2, ($('mapa').clientHeight - $('folha').offsetHeight) / 2]); return { lat: c.lat, lng: c.lng } }
function pintar() {
  if (tela == 'pessoa' && !sel) tela = '';
  ouvirFalas(user && tela == 'placa' && placas.get(aberta)?.tipo == 'chat' ? aberta : null);
  verRedes(user && tela == 'pessoa' ? sel : null);
  const pronto = !carregando || !user, f = $('folha'), it = pronto && TELAS[tela] ? TELAS[tela]() : [];
  if (erro) it.push(p(erro, 'erro'));
  // Só troca a folha quando algo mudou, para não perder toques a cada leitura do GPS
  const novo = tela + sel + '|' + it.map(e => e.outerHTML).join('') + (rasc ? rasc.foto + rasc.cor : '');
  if (novo != pintado) { const foco = document.activeElement?.id, topo = f.scrollTop; pintado = novo; f.replaceChildren(...it); f.hidden = !it.length; if (foco && $(foco)) $(foco).focus({ preventScroll: true }); f.scrollTop = anterior == tela ? topo : 0; anterior = tela; const fl = $('falas'); if (fl) fl.scrollTop = fl.scrollHeight; if (erro) f.scrollTop = f.scrollHeight }
  $('topo').hidden = !user || !temNome(); const pd = user ? pedidos().length : 0, n = pd; $('aviso').hidden = !n; $('aviso').textContent = n > 9 ? '9+' : n; $('bgente').ariaLabel = n ? `Pessoas, ${n} ${n == 1 ? 'novidade' : 'novidades'}` : 'Pessoas';
  const eu = foto(euPessoa()).outerHTML; if ($('beu').dataset.h != eu) { $('beu').innerHTML = eu; $('beu').dataset.h = eu }
  $('bver').className = modo == 'nada' ? '' : 'vis'; $('bver').lastElementChild.textContent = { nada: 'Invisível', amigos: 'Só amigos', todos: 'Visível para todos' }[modo];
  $('bcentro').className = watch != null ? 'on' : ''; $('bcentro').hidden = !f.hidden; $('acoes').hidden = !f.hidden || $('topo').hidden; $('brubi').lastElementChild.textContent = carteira?.saldo ?? 0; $('brubi').ariaLabel = `Rubis: ${carteira?.saldo ?? 0}`;
  const pal = palpite(), lg = $('blugar'); lg.hidden = $('acoes').hidden || !minha; if (!lg.hidden) lg.lastElementChild.textContent = pal ? pal.tipo == 'casa' ? 'Em casa' : pal.tipo == 'trabalho' ? 'Chegou ao trabalho?' : `Você está em ${pal.nome}?` : 'Onde você está?';
  const premio = !!carteira && MISSOES.some(([op, , , ok]) => !feita(op) && ok()); $('brubi').classList.toggle('premio', premio); if (premio) $('brubi').ariaLabel += ', tem prêmio para resgatar';
  $('alvo').hidden = tela != 'alerta' || !(carteira?.saldo >= 1); $('alvo').style.top = ($('mapa').clientHeight - f.offsetHeight) / 2 + 'px';
  desenhar();
}
mapa = L.map('mapa', { zoomControl: false }).setView([-22.903, -43.559], 15);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
mapa.on('dragstart', () => { livre = true });
mapa.on('click', () => { if (user && temNome() && tela && tela != 'alerta') ir('') });
$('beu').onclick = () => ir('eu'); $('bver').onclick = () => ir('ver'); $('bgente').onclick = () => ir('gente'); $('brubi').onclick = () => ir('rubis'); $('balerta').onclick = novaPlaca; $('blugar').onclick = () => ir('lugares'); mapa.on('zoomend', () => desenharPlacas());
$('bcentro').onclick = () => { if (watch == null) { erro = ''; livre = false; enquadrado = ''; gps(); pintar() } else if (minha) livre = true, mapa.setView([minha.lat, minha.lng], 17) };
setInterval(() => { if (user && !document.hidden) { publicar(); pintar() } }, 30000);
if (guarda.get('lc_gps')) gps();
pintar();
if (cfg) {
  const app = F.initializeApp(cfg); auth = F.getAuth(app); db = F.getFirestore(app);
  F.onAuthStateChanged(auth, u => { user = u; modo = 'nada'; ouvir(); const m = guarda.get('lc_modo'); if (u && temNome() && ['amigos', 'todos'].includes(m)) mudar(m)() });
}
