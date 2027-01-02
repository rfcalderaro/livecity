// LiveCity: login Google, pessoas no mapa e amizades.
// Quem escolhe "Todos" mostra o ponto exato a qualquer pessoa com login; antes de confirmar isso, só a área.
// Celular em "site para computador": a página abre com ~980 px de largura; amplia até o tamanho real da tela.
import cfg from './firebase-config.js?v=124';
import * as F from './vendor/firebase.js?v=124';
import * as L from './vendor/leaflet.js';
import { improprio, temLink } from './moderacao.js?v=124';
import { TIPOS_LUGAR, cela, buscar, perto } from './lugares.js?v=124';
import { TIPOS_MAPA, lugaresEm } from './lugares-mapa.js?v=124';
import { achar, existe } from './opcoes-lugar.js?v=124';
import { REAIS, LUGARES as PONTOS, MORADORES, morador, agora as iaAgora, agenda, publicacoes, aceitou, movimentos } from './moradores.js?v=124';
import { AV, PARTES, codigo, desenho, ler, sortear, item, preco } from './avatar.js?v=124';
import { miniatura, FOTO_OK, preparar, barrada, emUrl } from './fotos.js?v=124';
import { abrirVideo, comprimir, juntar, podeVideo, MAX_S } from './videos.js?v=124';
import { cena } from './cenas.js?v=124';
import { NATIVO, IOS, APPLE, tokenApple, soltarApple, tokenGoogle, sairGoogle, seguir, parar, ajustes, gravarFora, pedidoHttp, podeAvisar, aparelhoAvisos, temGota, esquecerAvisos, aoTocar, toqueGuardado, aoChegar, fecharAvisos, avisoLocal, celular, semAvisos, appPronto, montagem, buscarVersao, reabrir, baixarApp, LOJA, produtosLoja, comprarLoja, comprasAbertas, encerrarCompra } from './nativo.js?v=124';
import { EN, LINGUA, LOC, HL, T, TD, traduzPagina } from './idioma.js?v=124';
import { abrirJogo, jogoHoje, jogoAberto, redesenhaJogo } from './jogo.js?v=124';
import { buscarFilmes, buscarMusicas, linkMusica, juntarFilme, separarFilme, nomeFilme, tituloFilme, lerSpotify, nomeSpotify } from './filmes.js?v=124';
import { REDES, OK, usuario } from './redes.js?v=124';
import { TIPOS, PERGUNTAS, DESEMPATE, apurar } from './disc.js?v=124';

traduzPagina();
const $ = i => document.getElementById(i);
const ajusta = () => { const tela = innerWidth < innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height), r = innerWidth / tela; $('app').style.zoom = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600 && r > 1.3 ? r : ''; $('app').classList.toggle('z', !!$('app').style.zoom) };
ajusta(); addEventListener('resize', ajusta);
// No iPhone, ao fechar o teclado, a página pode ficar empurrada para cima ou mais baixa, com uma faixa preta embaixo. Aqui ela volta ao lugar
const altas = {}, escrevendoJa = () => !!document.activeElement?.matches?.('textarea,input:not([type=checkbox]):not([type=radio]):not([type=file])');
function endireita(fim) {
  const v = visualViewport, a = $('app'), rolos = [document.scrollingElement, document.documentElement, document.body, a]; if (escrevendoJa() || v?.scale > 1.01) return; altas[innerWidth] = Math.max(altas[innerWidth] || 0, innerHeight);
  if (scrollY || rolos.some(x => x.scrollTop)) { scrollTo(0, 0); for (const x of rolos) x.scrollTop = 0 }
  const torto = () => v?.offsetTop > 1 || altas[innerWidth] - innerHeight > 4 && matchMedia('(display-mode:standalone)').matches; if (!torto()) { a.style.top = ''; return } if (!fim || document.activeElement?.matches?.('select')) return;
  const f = $('folha'), t = f.scrollTop; a.style.display = 'none'; void a.offsetHeight; a.style.display = ''; f.scrollTop = t; scrollTo(0, 0); a.style.top = v?.offsetTop > 40 ? v.offsetTop + 'px' : ''; mapa.invalidateSize({ animate: false });
}
let endT = []; const endireitar = () => { if (!matchMedia('(pointer:coarse)').matches) return; endT.forEach(clearTimeout); endT = [setTimeout(endireita, 60), setTimeout(endireita, 350), setTimeout(endireita, 900, true)] };
for (const e of ['focusout', 'change']) document.addEventListener(e, endireitar); document.addEventListener('focusin', () => { if (escrevendoJa()) $('app').style.top = '' }); document.addEventListener('touchend', () => { if (scrollY || visualViewport?.offsetTop > 1) endireitar() }, { passive: true }); visualViewport?.addEventListener('resize', endireitar);
// Tela larga (computador): menu na lateral e painel ao lado do mapa. O resto está no fim do estilo.css
const larga = matchMedia('(min-width:900px)'), pc = () => larga.matches && !$('app').classList.contains('z');
const desviar = n => { const f = $('folha'); mapa.panBy(pc() ? [-(f.offsetWidth + 16) / 2, 0] : [0, f.offsetHeight / 2 - n], { animate: false }) }; // o ponto fica no meio da parte do mapa que sobra
const CORES = ['#e0315b', '#6b46c9', '#d9660f', '#1769d2', '#0d8a5f'];
const FOTO = /^https:\/\/lh3\.googleusercontent\.com\/[\w\-./=]+$/;
// Fase inicial, com pouca gente: o mapa mostra todo mundo, de qualquer distância e com a última posição. Com COMECO = false voltam o raio de 1 km e os prazos
const COMECO = true, FRESCO = 10 * 60000, AMIGO_ATE = COMECO ? Infinity : 12 * 3600000;
const AVISO_ULT = Date.UTC(2026, 11, 29, 19, 45); // posição parada desde antes deste aviso: a pessoa não sabia que ficaria no mapa, então só a área aparece
const guarda = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { } } };

let todosP = null, meP = null, meusP = null, coments = null, postA = null, rascP = null, convs = null, msgs = null, convA = null, perfis = new Map(), perfilPub = undefined, volta = null;
let rascC = null, rascT = null, busca = '', comA = null, topA = null, com = null, tops = null, resps = null, membros = null, coms = null, minhasC = null, delasC = null;
let auth, db, user = null, carregando = !!cfg, erro = '', minha = null, watch = null, trava = null, mapa = null, pinos = {}, enquadrado = '', livre = false;
const voltouS = /[?&](selfie|verificationSessionId)=/.test(location.search); if (voltouS) history.replaceState(null, '', location.pathname + location.hash);
let cadSalvo = '', ver, exige = false, depois = false, conferiu = false, selfieR = null, cad, rascCad = { nasc: '', cpf: '' }, lojas = new Map(), lojasEm = 0, lojaA = null, minhaL, rascL = null, rascO = '', numerosL = null, cuponsL = null, todasL = null, todasEm = 0; const marcasL = new Map(), cupons = new Map(), docsL = new Map();
let disc = null, discLido = false, prova = null, redes = null, rascR = null, carteira = null, placas = new Map(), falas = [], ouvFalas = null, aberta = null, rascA = null, rascF = '', enviando = false, dela = null, ouvDela = null; // disc: resultado salvo; prova: respostas em andamento
let modo = 'nada', tela = 'entrar', sel = null, certeza = null, rasc = null, ultExato = null, ultArea = null, pintado = '';
let publico = new Map(), exatos = new Map(), amizades = new Map(), ouvintes = [], ouvExato = new Map();
const codigoC = /^#criador=([a-f0-9-]{20,60})$/.exec(location.hash)?.[1]; try { if (codigoC) sessionStorage.setItem('lc_criador', codigoC) } catch { }
const convC = /^#com=([\w-]{3,80})$/.exec(location.hash)?.[1]; if (convC) guarda.set('lc_convite', convC);
const bairroC = /^#bairro=([a-z0-9_-]{3,90})$/.exec(location.hash)?.[1]; if (bairroC) guarda.set('lc_bairro', bairroC);
const amigoC = /^#amigo=([\w-]{5,128})$/.exec(location.hash)?.[1]; if (amigoC) { guarda.set('lc_amigo', amigoC); guarda.set('lc_chamou', amigoC) }
const dropC = /^#drop=([\w-]{10,40})$/.exec(location.hash)?.[1]; if (dropC) guarda.set('lc_drop', dropC);
const toqueC = /^#aviso=(msg|pedido|casa|sos|drop|perto|membro|status|mural)\.([\w-]{5,128})$/.exec(location.hash); // veio de uma notificação do navegador
const valeC = /^#cupom=([\w-]{8,160}\.[A-Z0-9]{6})$/.exec(location.hash)?.[1]; if (valeC) guarda.set('lc_vale', valeC); // QR de um cupom, lido pela câmera do celular da loja
if (/[?&]loja\b/.test(location.search) || location.hash == '#loja') guarda.set('lc_querloja', '1'); // veio de lojas.html; fica no endereço para sobreviver ao "Abrir no navegador" do Instagram
let querApagar = location.hash == '#conta'; // veio de apagar-conta.html
const compraV = /[?&]compra=([0-9a-f]{32})\b/.exec(location.search)?.[1]; if (compraV) { guarda.set('lc_compra', compraV); history.replaceState(null, '', location.pathname + location.hash) } // voltou do Mercado Pago
let voltouC = !!compraV; const verL = /^#ver=([\w-]{5,128})$/.exec(location.hash)?.[1]; if (verL) guarda.set('lc_verloja', verL); // página de uma loja, pelo link ou pelo QR do balcão
let querJogo = location.hash == '#jogo'; // desafio de um amigo
if (location.hash) history.replaceState(null, '', location.pathname);
let perfil = { nome: '', cor: CORES[3], foto: true };
try { perfil = { ...perfil, ...JSON.parse(guarda.get('lc_perfil') || '{}') } } catch { }

function el(tag, props = {}, ...filhos) { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e }
const botao = (id, txt, fn, cls = 'pri') => el('button', { id, textContent: txt, className: cls, onclick: fn });
const p = (t, c = '') => el('p', { textContent: t, className: c }), h = t => el('h2', { textContent: t });
const MSG = {
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
  'auth/popup-blocked': T('O navegador bloqueou a janela do Google. Permita pop-ups e tente de novo.'),
  'auth/unauthorized-domain': T('Falta autorizar este endereço no Firebase.'),
  'permission-denied': T('O servidor não permitiu. Se acabou de atualizar o LiveCity, falta publicar as regras novas no Firebase.')
};
addEventListener('input', () => { const e = $('folha').querySelector('.erro'); if (e) { erro = ''; pintado = pintado.replace(e.outerHTML, ''); e.remove() } });
const falha = e => { console.warn(e); erro = MSG[e.code] ?? T('Não deu certo. Confira a internet e tente de novo.') };
const tentar = fn => async () => { erro = ''; try { await fn() } catch (e) { falha(e) } pintar() };
const junta = t => t.trim().replace(/\s+/g, ' ');
const unica = fn => tentar(async () => { if (enviando) return; enviando = true; try { await fn() } finally { enviando = false } });

export function dist(a, b) { const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(s)) }
const mostraDist = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString(LOC, { maximumFractionDigits: 1 })} km`;
const ha = ms => { const m = Math.floor((Date.now() - ms) / 60000); return m < 1 ? T('agora') : m < 60 ? T`há ${m} min` : m < 1440 ? T`há ${Math.floor(m / 60)} h` : T`há ${Math.floor(m / 1440)} d` };
const arred = x => Math.round(x * 100) / 100; // quadrados de ~1,1 km: o centro fica a menos de 1 km da pessoa
const soArea = () => guarda.get('lc_area') == user?.uid; // quem não é amigo vê só uma área de ~1 km
const temNome = () => !!perfil.nome;
const minhaFoto = p => p.usaAv && ler(p.avatar) ? p.avatar : p.foto && FOTO.test(user?.photoURL || '') ? user.photoURL : '';
const euPessoa = () => ({ nome: perfil.nome || T('Você'), cor: perfil.cor, foto: minhaFoto(perfil), disc: disc?.cor || '' });
const imagem = u => !u ? '' : u.startsWith(AV) ? desenho(u) : u; // avatar é desenhado aqui; foto do Google vem da internet
function foto(q, cls = '') { const im = imagem(q.foto), f = el('div', { className: 'foto ' + cls, textContent: im ? '' : (q.nome || '?').trim().charAt(0).toUpperCase() }); f.style.backgroundColor = q.cor || CORES[3]; if (im) f.style.backgroundImage = `url("${im}")`; if (TIPOS[q.disc]) { f.style.setProperty('--disc', TIPOS[q.disc].cor); f.classList.add('disc') } const s = q.uid || q.de, e = s && user ? estrelaDe(s) : 0; if (e) f.append(selinho(e)); return f }
// ---- Estrelas: níveis pagos com rubis; a preta é única, do criador
const ESTRELAS = [null, [T('Azul'), T('Comum'), 110, '#1769ff'], [T('Verde'), T('Raro'), 280, '#12a150'], [T('Amarela'), T('Lendário'), 600, '#f5b72e'], [T('Roxa'), T('Mítico'), 1200, '#8b3ff0'], [T('Preta'), T('Criador'), 0, '#101113']], estrelas = new Map();
const selinho = n => { const i = el('i', { className: 'est', title: T`Estrela ${ESTRELAS[n][0].toLowerCase()}, ${ESTRELAS[n][1].toLowerCase()}` }); i.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.800l3.100 6.500 7.100.9-5.200 4.900 1.300 7.100L12 17.700l-6.300 3.500L7 14.100 1.800 9.200l7.100-.9Z" fill="${ESTRELAS[n][3]}" stroke="#fff" stroke-width="2.200" stroke-linejoin="round"/></svg>`; return i };
const estrelaEm = new Map();
function estrelaDe(u) { // relê a cada 15 minutos por pessoa
  if (!estrelas.has(u) || Date.now() - (estrelaEm.get(u) || 0) > 9e5) { estrelaEm.set(u, Date.now()); if (!estrelas.has(u)) estrelas.set(u, 0); F.getDoc(F.doc(db, 'estrelas', u)).then(d => { const t = d.data()?.t; if (ESTRELAS[t]) { estrelas.set(u, t); pintar() } }, () => { if (u == user?.uid) estrelaEm.set(u, Date.now() - 84e4) }) }
  return estrelas.get(u);
}
// Míticos são celebridades: em "Todos", aparecem de qualquer distância, mesmo para quem não é amigo
// Os 100 primeiros ganham a estrela azul e 10 rubis. cemN: quantos já pegaram (null: ainda não sei ou o servidor não liberou)
let cemN = null, cemLi = null, cemVi = false, cemMeu = 0;
const lerCem = async () => { const k = user?.uid || 'fora'; if (cemLi == k) return; cemLi = k; try { const [d, e] = await Promise.all([F.getDoc(F.doc(db, 'promo', 'cem')), user ? F.getDoc(F.doc(db, 'estrelas', user.uid)) : null]); if ((user?.uid || 'fora') != k) return; cemN = e?.data()?.t == 5 ? 100 : d.data()?.n || 0; pintar() } catch (e) { console.warn(e) } };
const faixaCem = () => !user && cemN != null && cemN < 100 ? [el('p', { className: 'faixa' }, selinho(1), el('span', { textContent: T`Os 100 primeiros ganham estrela azul e 10 rubis. Restam ${100 - cemN}.` }))] : [];
const temCem = () => !!carteira && !!user && cemLi == user.uid && cemN != null && cemN < 100 && !carteira.feitas.includes('cem');
const pegarCem = unica(async () => {
  for (let i = 0; i < 4; i++) {
    const r = F.doc(db, 'promo', 'cem'), n = ((await F.getDoc(r)).data()?.n || 0) + 1, meu = (await F.getDoc(F.doc(db, 'estrelas', user.uid))).data()?.t; if (n > 100) { cemN = 100; erro = T('Os 100 presentes já acabaram.'); return }
    const c = { ...carteira, saldo: carteira.saldo + 10, feitas: [...carteira.feitas, 'cem'], op: 'cem', ref: '' }, b = F.writeBatch(db); b.set(r, { n }); b.set(F.doc(db, 'carteiras', user.uid), c); if (!meu) b.set(F.doc(db, 'estrelas', user.uid), { t: 1 });
    try { await b.commit() } catch (e) { if (e.code != 'permission-denied' || i == 3) throw e; await new Promise(ok => setTimeout(ok, 300 + Math.random() * 900)); continue } // outra pessoa pegou no mesmo instante
    carteira = c; cemN = n; cemMeu = n; if (!meu) estrelas.set(user.uid, 1); return;
  }
});
// Estrelas de presente: só o criador entrega. A Lendária sai para até 10 influenciadores. lendN: quantas já saíram (null: ainda não sei ou as regras não foram coladas)
let lendN = null, lendLi = '', lendVi = '', darB = '', darU = null, deuE = 0;
const lerLend = () => { if (!souCriador() || lendLi == user.uid) return; lendLi = user.uid; F.getDoc(F.doc(db, 'promo', 'lend')).then(d => { lendN = d.data()?.n || 0; pintar() }, e => console.warn(e)) };
const darEstrela = (u, n) => unica(async () => {
  const r = F.doc(db, 'promo', 'lend'), c = ((await F.getDoc(r)).data()?.n || 0) + 1, t = (await F.getDoc(F.doc(db, 'estrelas', u))).data()?.t || 0; if (n == 3 && c > 10) { lendN = 10; erro = T('As 10 Lendárias já foram entregues.'); return } if (t >= n) { estrelas.set(u, t); return }
  const b = F.writeBatch(db); if (n == 3) b.set(r, { n: c }); b.set(F.doc(db, 'estrelas', u), { t: n }); b.set(F.doc(db, 'presentes', u), { t: n, em: F.serverTimestamp() }); await b.commit(); if (n == 3) lendN = c; estrelas.set(u, n); estrelaEm.set(u, Date.now()); deuE = n;
});
const irDar = u => { darU = u; darB = ''; deuE = 0; certeza = null; ir('darest') };
function telaDar() {
  const cabo = (t, s, v) => cab(t, s, voltar(v)); if (!souCriador()) return [cabo(T('Dar estrela'), '', () => ir('config'))]; lerLend();
  if (darU) {
    const u = darU, eu = estrelaDe(u), it = [cabo(nomeDe(u), eu ? T`Tem a estrela ${ESTRELAS[eu][0].toLowerCase()}, ${ESTRELAS[eu][1].toLowerCase()}.` : T('Ainda sem estrela.'), () => { darU = null; certeza = null; pintar() }), el('div', { className: 'palco' }, foto(quemE(u), 'g'))];
    if (deuE && eu == deuE) return [...it, p(T`Entregue! ${nomeDe(u)} vê o presente ao abrir o app.`), botao('deok', T('Dar outra estrela'), () => { darU = null; deuE = 0; pintar() }, 'sec')];
    if (lendN == null) return [...it, p(T('Para dar estrelas, cole as regras novas do Firebase.'), 'erro')];
    for (const n of [1, 2, 3, 4]) it.push(el('div', { className: 'linha nivel' }, selinho(n), el('span', {}, el('b', { textContent: ESTRELAS[n][1] }), ...n == 3 ? [el('small', { textContent: T`Influenciadores, restam ${10 - lendN}` })] : []), ...n == eu ? [el('small', { textContent: T('Já tem') })] : n < eu || n == 3 && lendN > 9 ? [] : [botao('de' + n, certeza == 'de' + n ? T('Confirmar?') : T('Dar'), confirmar('de' + n, darEstrela(u, n)), enviando ? 'pri espera' : 'pri')]));
    return [...it, p(T('Não dá para tirar depois. Confira se é a pessoa certa.'), 'dica')];
  }
  const b = semAcento(darB), l = b.length < 2 ? [] : [...new Set([...achadosN.get(b.slice(0, 16)) || [], ...(painel?.gente || []).map(g => g.id), ...amizades.keys(), ...publico.keys()])].filter(u => u != user.uid && semAcento(nomeDe(u)).includes(b)).slice(0, 20);
  return [cabo(T('Dar estrela'), T('Busque a pessoa pelo nome'), () => ir('painel')), el('input', { id: 'dbusca', className: 'txt', type: 'search', maxLength: 30, autocomplete: 'off', placeholder: T('Nome no LiveCity'), ariaLabel: T('Nome no LiveCity'), value: darB, oninput: e => { darB = e.target.value; procurarNome(darB); pintar() } }),
    ...l.map(u => el('button', { id: 'da' + u, className: 'linha', onclick: () => irDar(u) }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) })))), ...b.length > 1 && !l.length ? [p(procurandoN(darB) ? T('Procurando…') : T('Ninguém com esse nome.'))] : []];
}
// Quem ganhou vê a novidade uma vez; ao ver, o aviso some de todos os aparelhos. Cada estrela nova é conferida uma vez
function verPresente() { const t = estrelaDe(user.uid), u = user.uid, k = 'lc_lend_' + u; if (!t || t > 4 || lendVi == u + t || +guarda.get(k) == t) return; lendVi = u + t; F.getDoc(F.doc(db, 'presentes', u)).then(d => { if (user?.uid != u) return; if (d.data()?.t != t) return marca(k, t); if (!tela) ir('ganhou'); else lendVi = '' }, () => { }) }
const viPresente = () => { marca('lc_lend_' + user.uid, estrelaDe(user.uid)); F.deleteDoc(F.doc(db, 'presentes', user.uid)).catch(e => console.warn(e)); ir('') };
const famoso = u => estrelaDe(u) == 4;
const custoE = n => ESTRELAS[n][2] - (ESTRELAS[estrelaDe(user.uid)]?.[2] || 0);
const comprarE = n => unica(async () => {
  if (!carteira || carteira.saldo < custoE(n)) return; const c = { ...carteira, saldo: carteira.saldo - custoE(n), op: 'estrela', ref: '' }, b = F.writeBatch(db);
  b.set(F.doc(db, 'carteiras', user.uid), c); b.set(F.doc(db, 'estrelas', user.uid), { t: n }); await b.commit(); carteira = c; estrelas.set(user.uid, n);
});
const virarCriador = unica(async () => {
  const u = user.uid; try { await F.setDoc(F.doc(db, 'criador', 'unico'), { uid: u, codigo: sessionStorage.getItem('lc_criador') }) } catch (e) { if (e.code != 'permission-denied') throw e } // já criado numa tentativa anterior
  try { await F.setDoc(F.doc(db, 'estrelas', u), { t: 5 }) } catch (e) { if (e.code != 'permission-denied') throw e; erro = T('Ainda não deu. Confira se as regras novas já foram coladas e se o código é o certo.'); return }
  estrelas.set(u, 5); sessionStorage.removeItem('lc_criador'); ir('estrelas');
});

// ---- Pessoas e amizades
const idPar = u => [user.uid, u].sort().join('_');
const outro = a => a.membros.find(m => m != user.uid);
function limpa(d) {
  if (!d || !isFinite(d.lat) || !isFinite(d.lng)) return null;
  return { lat: +d.lat, lng: +d.lng, prec: +d.prec || 0, nome: String(d.nome || T('Alguém')).slice(0, 16), cor: CORES.includes(d.cor) ? d.cor : CORES[3], foto: FOTO.test(d.foto || '') ? d.foto : '', disc: Object.hasOwn(TIPOS, d.disc) ? d.disc : '', faz: improprio(d.faz || '') ? '' : String(d.faz || '').slice(0, 60), st: improprio(d.st || '') || temLink(d.st || '') ? '' : String(d.st || '').slice(0, 40), ate: d.ate?.toMillis?.() || 0, q: Number.isInteger(d.q) && d.q > 0 ? d.q : 0, em: d.em?.toMillis?.() ?? Date.now() };
}
const venceu = x => x.ate && x.ate < Date.now();
// Espalha dentro da área quem cai no mesmo quadrado
function espalha(uid) { let n = 7; for (const c of uid) n = (n * 31 + c.charCodeAt(0)) >>> 0; return [(n % 100 - 50) / 33000, ((n >> 8) % 100 - 50) / 33000] }
function pessoa(u) {
  const a = amizades.get(u), x0 = exatos.get(u), b0 = publico.get(u), x = x0 && !venceu(x0) ? x0 : null, b = b0 && !venceu(b0) ? b0 : null;
  if (a?.status == 'bloqueada') return null;
  if (a?.status == 'aceita' && x && Date.now() - x.em < AMIGO_ATE) return { ...x, uid: u, exato: true, amigo: true };
  if (b?.prec && Date.now() - b.em < FRESCO) return { ...b, uid: u, exato: true };
  if (b && Date.now() - b.em < FRESCO) { const [i, j] = espalha(u); return { ...b, lat: b.lat + i, lng: b.lng + j, uid: u, exato: false } }
  if (b && COMECO) { if (b.em >= AVISO_ULT) { if (b.prec) return { ...b, uid: u, exato: true } } const [i, j] = espalha(u); return { ...b, lat: arred(b.lat) + i, lng: arred(b.lng) + j, uid: u, exato: false } }
  return null;
}
const pessoas = () => [...new Set([...publico.keys(), ...exatos.keys()])].filter(u => u != user?.uid).map(pessoa).filter(Boolean);
// Visibilidade personalizada: 'Só amigos' com exceções. A lista fica num documento que só a própria pessoa lê, e quem barra é o servidor
let filtro, rascV = null; // filtro: undefined enquanto não leu (ou com regras antigas), null se nunca usou
const filtra = () => filtro ? filtro.on : guarda.get('lc_filtro') == user?.uid;
const deixaVer = u => !filtro || (filtro.novos ? !filtro.l.includes(u) : filtro.l.includes(u));
const irFiltro = () => { const tem = filtro?.l?.length || filtro?.novos === false; rascV = { novos: tem ? filtro.novos : true, ve: new Set(amigos().filter(u => !tem || deixaVer(u))) }; ir('quemve') };
const salvarFiltro = unica(async () => {
  const am = amigos(), v = rascV; if (!v) return; if (!am.some(u => v.ve.has(u))) { erro = T('Marque pelo menos uma pessoa, ou escolha Invisível.'); return }
  // Primeiro a lista e a posição antiga sai; só depois a nova vai, já com o filtro valendo
  const l = am.filter(u => v.ve.has(u) != v.novos).slice(0, 500); await F.setDoc(F.doc(db, 'quemve', user.uid), { on: true, novos: v.novos, l, em: F.serverTimestamp() }); guarda.set('lc_filtro', user.uid);
  filtro = { on: true, novos: v.novos, l }; await F.deleteDoc(F.doc(db, 'exato', user.uid)); await mudar('amigos')(); if (!erro) { rascV = null; ir('') }
});
const semFiltro = async () => { if (!filtra()) return; await F.updateDoc(F.doc(db, 'quemve', user.uid), { on: false, em: F.serverTimestamp() }); filtro &&= { ...filtro, on: false }; guarda.set('lc_filtro', null) };
// 'Visível para família': quem tem laço aceito, de qualquer tipo. Usa a mesma lista, com a marca 'fam' dentro dela; laço novo ou desfeito atualiza a lista
const comLaco = () => amigos().filter(u => lacoDe(u)?.ok).sort(), soFam = () => filtra() && !!filtro?.l.includes('fam'); let famIndo = false, amzLida = false;
const gravarFam = async () => { const l = ['fam', ...comLaco()].slice(0, 500); await F.setDoc(F.doc(db, 'quemve', user.uid), { on: true, novos: false, l, em: F.serverTimestamp() }); guarda.set('lc_filtro', user.uid); filtro = { on: true, novos: false, l } };
const visFamilia = unica(async () => { if (!comLaco().length) return ir('semlaco'); await gravarFam(); await F.deleteDoc(F.doc(db, 'exato', user.uid)); await mudar('amigos')(); if (!erro) ir('') });
const acertarFam = async () => { if (famIndo || !soFam() || ['fam', ...comLaco()].join() == filtro.l.join()) return; famIndo = true; const saiu = filtro.l.some(u => u != 'fam' && !lacoDe(u)?.ok); try { await gravarFam(); if (saiu) { await F.deleteDoc(F.doc(db, 'exato', user.uid)); republicar() } } catch (e) { console.warn(e) } famIndo = false };
const modoVe = () => modo == 'amigos' && filtra() ? soFam() ? 'familia' : 'custom' : modo, NOME_VE = { nada: T('Invisível'), familia: T('Família'), custom: T('Personalizado'), amigos: T('Família e amigos'), todos: T('Todos') };
const nomeDe = u => pessoa(u)?.nome || perfis.get(u)?.nome || String(amizades.get(u)?.nomes?.[u] || publico.get(u)?.nome || membros?.find(m => m.uid == u)?.nome || 'pessoa').slice(0, 16);

const pedir = u => tentar(async () => {
  if (!temNome()) return ir('eu')
  await F.setDoc(F.doc(db, 'amizades', idPar(u)), { membros: [user.uid, u].sort(), de: user.uid, status: 'pendente', nomes: { [user.uid]: perfil.nome }, em: F.serverTimestamp() }); avisar('pedido', u);
});
const aceitar = u => tentar(() => F.updateDoc(F.doc(db, 'amizades', idPar(u)), { status: 'aceita', ['nomes.' + user.uid]: perfil.nome || T('Amizade') }));
const tirarDoMural = async u => { for (const x of (await F.getDocs(F.query(F.collection(db, 'posts'), F.where('de', '==', user.uid)))).docs) if (x.data().ve.includes(u)) await F.updateDoc(x.ref, { ve: F.arrayRemove(u) }) };
const apagar = u => tentar(async () => { const era = amizades.get(u)?.status == 'aceita'; await F.deleteDoc(F.doc(db, 'amizades', idPar(u))); if (era) await tirarDoMural(u) });
const confirmar = (chave, fn) => () => { if (certeza != chave) { certeza = chave; return pintar() } certeza = null; fn() };
const bloquear = u => tentar(async () => {
  const r = F.doc(db, 'amizades', idPar(u));
  if (amizades.has(u)) { const era = amizades.get(u).status == 'aceita'; await F.updateDoc(r, { status: 'bloqueada', por: user.uid }); if (era) tirarDoMural(u).catch(e => console.warn(e)) }
  else await F.setDoc(r, { membros: [user.uid, u].sort(), de: user.uid, status: 'bloqueada', por: user.uid, nomes: { [user.uid]: perfil.nome || T('Alguém') }, em: F.serverTimestamp() });
  sel = null; tela = '';
});

// Com o app escondido há 2 minutos, as posições dos outros param de chegar; ao voltar, chegam as atuais. Mensagens e avisos não param
let ouvirPub, fimPub = null, voltaPub = null, pausado = false, pausaT = 0;
document.addEventListener('visibilitychange', () => {
  clearTimeout(pausaT); if (document.hidden) { pausaT = setTimeout(() => { if (!user || !fimPub || carregando) return; pausado = true; fimPub(); for (const f of ouvExato.values()) f(); ouvExato.clear() }, 120000); return }
  if (!pausado) return; pausado = false; if (user) { voltaPub(); ouvirExatos(confirmados) }
});
function ouvirExatos(noServidor) {
  if (pausado) return;
  for (const [u, a] of amizades) if (a.status == 'aceita' && noServidor.has(u) && !ouvExato.has(u)) ouvExato.set(u, F.onSnapshot(F.doc(db, 'exato', u), d => {
    const x = limpa(d.data({ serverTimestamps: 'estimate' })), era = exatos.get(u); x ? exatos.set(u, x) : exatos.delete(u); if (era && x?.st && x.st != era.st) { verPerfil(u); mostrarCartao([{ u, em: x.em, txt: T('Mudou o status: ') + TD(x.st), abre: () => abrir(u) }]) } pintar();
  }, e => { console.warn(e); exatos.delete(u); ouvExato.delete(u); pintar(); setTimeout(() => { if (user) ouvirExatos(confirmados) }, 60000) })); // prazo vencido: o servidor recusa, e a pessoa pode voltar
}
function ouvir() {
  for (const f of ouvintes) f(); for (const f of ouvExato.values()) f();
  ouvintes = []; ouvG = ''; ouvExato.clear(); pararPassos(); publico.clear(); exatos.clear(); amizades.clear(); sel = null; erro = ''; disc = null; discLido = false; prova = null; redes = null; sobre = undefined; sobreDela = rascSo = null; ouvDela?.f(); ouvDela = null; carteira = null; cham = undefined; chamLi = viuCh = false; chamadoOk = ''; minhasC = meusP = convs = rascP = volta = null; perfis.clear(); perfilPub = undefined; nomePub = undefined; nomeEnviado = ''; achadosN.clear(); intDe.clear(); assuntoB = ''; achadoQ = ''; avEd = null; for (const u of fotosP.values()) if (u) URL.revokeObjectURL(u); fotosP.clear(); for (const u of videosP.values()) URL.revokeObjectURL(u); videosP.clear(); placas.clear(); aberta = null; ouvirFalas(null);
  tela = !user ? 'entrar' : temNome() ? '' : 'eu'; rasc = null; carregando = !!user; pintar(); if (!user) return;
  lojas.clear(); lojasEm = 0; camps = new Map(); meusCup = minhasCamp = cupA = vale_ = null; cupons.clear(); docsL.clear(); todasL = null; todasEm = 0; minhaL = undefined; boas = undefined; criandoB = false; lerBoas(); bairros = null; bairrosEm = 0; lerMeuB(); ouvirCad();
  const ruim = e => { carregando = false; falha(e); pintar() };
  // A escolha de mostrar só a área vale em todos os aparelhos da conta. O contrário não: mostrar o ponto exato é sempre escolha feita no aparelho.
  areaLida = false; ouvintes.push(F.onSnapshot(F.doc(db, 'publico', user.uid), d => {
    if (d.metadata.hasPendingWrites) return; const nova = !areaLida, x = d.data(); areaLida = true;
    if (x && !('prec' in x) && !soArea() && Date.now() - trocouArea > 180000) { guarda.set('lc_area', user.uid); ultArea = null; pintar() }
    if (nova) publicar();
  }, () => { areaLida = true; publicar() }));
  ouvirPub = () => F.onSnapshot(F.query(F.collection(db, 'publico'), F.orderBy('em', 'desc'), F.limit(200)), s => {
    publico = new Map(s.docs.map(d => [d.id, limpa(d.data({ serverTimestamps: 'estimate' }))]).filter(d => d[1])); carregando = false; pintar();
  }, ruim);
  pausado = false; let pub = ouvirPub(); fimPub = () => { pub?.(); pub = null }; voltaPub = () => { pub ??= ouvirPub() }; ouvintes.push(fimPub);
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'amizades'), F.where('membros', 'array-contains', user.uid)), { includeMetadataChanges: true }, s => {
    amizades = new Map(s.docs.map(d => [outro(d.data()), d.data()]));
    const noServidor = new Set(s.docs.filter(d => !d.metadata.hasPendingWrites).map(d => outro(d.data()))); // só ouve o ponto exato depois que o servidor confirma a amizade
    for (const [u, f] of ouvExato) if (amizades.get(u)?.status != 'aceita') { f(); ouvExato.delete(u); exatos.delete(u) }
    ouvirPassos(noServidor);
    ouvirExatos(noServidor); if (!s.metadata.fromCache && !s.metadata.hasPendingWrites) { amzLida = true; acertarFam() }
    pintar();
  }, ruim));
  amzLida = false; filtro = undefined; rascV = null; ouvintes.push(F.onSnapshot(F.doc(db, 'quemve', user.uid), d => {
    if (d.metadata.hasPendingWrites || d.metadata.fromCache && !d.exists()) return; const x = d.data(); filtro = x ? { on: x.on === true, novos: x.novos !== false, l: Array.isArray(x.l) ? x.l : [] } : null; guarda.set('lc_filtro', filtro?.on ? user.uid : null);
    if (filtro?.on && modo == 'todos') return mudar('amigos')(); if (amzLida) acertarFam(); pintar(); // ligado em outro aparelho: aqui também deixa de aparecer para todos
  }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.doc(db, 'disc', user.uid), { includeMetadataChanges: true }, d => {
    discLido = true; const x = d.data();
    if (x && Object.hasOwn(TIPOS, x.cor) && !d.metadata.hasPendingWrites) recebeDisc(x); else salvarPerfil();
    pintar();
  }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'placas'), F.where('em', '>', new Date(Date.now() - 50 * 36e5)), F.orderBy('em', 'desc'), F.limit(150)), s => {
    for (const c of s.docChanges()) if (c.type == 'modified') avisarTopa(placas.get(c.doc.id), limpaPlaca(c.doc)), avisarRea(placas.get(c.doc.id), limpaPlaca(c.doc)); else if (c.type == 'added' && leuP) { const a = limpaPlaca(c.doc); avisarDrop(a); if (a?.loja && a.de != user.uid) atualizarLoja(a.de) } leuP = true;
    placas = new Map(s.docs.map(d => [d.id, limpaPlaca(d)]).filter(d => d[1])); pintar(); limparDrops();
  }, e => console.warn(e)));
  let criou = false; // uma tentativa só: se o servidor recusar, a escuta avisa de novo e viraria um laço
  ouvintes.push(F.onSnapshot(F.doc(db, 'carteiras', user.uid), d => {
    if (!d.exists()) { if (!d.metadata.fromCache && !criou && !apagando) criou = true, F.setDoc(d.ref, { saldo: 0, feitas: [], dia: 0, op: 'inicio', ref: '' }).then(() => { if (user && !carteira) { carteira = { saldo: 0, feitas: [], dia: 0, op: 'inicio', ref: '' }; pintar() } }, e => console.warn(e)); return }
    carteira = d.data(); pintar();
  }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'chamou'), F.where('por', '==', user.uid), F.limit(50)), s => { chamLi = true; cham = s.docs.map(d => ({ id: d.id, pago: d.data().pago, em: quando(d.data().em) })).sort((a, b) => b.em - a.em); pintar() }, e => { chamLi = true; console.warn(e); pintar() }));
  vistoOk = false; vistoR = null; ouvintes.push(F.onSnapshot(F.doc(db, 'vistos', user.uid), d => { if (d.metadata.hasPendingWrites || d.metadata.fromCache) return; vistoOk = true; vistoR = d.data()?.d || ''; if (vistoR) juntarMarcas(lerJ(vistoR)); mandarMarcas(); limparAvisos(); pintar() }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.doc(db, 'sobre', user.uid), d => { sobre = limpaSobre(d.data()); pintar() }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.doc(db, 'redes', user.uid), d => { redes = d.data() || null; pintar() }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'participa'), F.where('uid', '==', user.uid)), s => { minhasC = s.docs.map(d => d.data()); if (!s.metadata.fromCache) guardarNomes(); pintar() }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.doc(db, 'perfis', user.uid), d => { perfilPub = d.data() || null; if (!d.metadata.hasPendingWrites && !d.metadata.fromCache) daNuvem(); salvarPerfil(); pintar() }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.doc(db, 'nomes', user.uid), d => { if (d.metadata.fromCache && !d.exists()) return; nomePub = d.data() || null; salvarNome(); pintar() }, e => console.warn(e))); // regras antigas ainda não têm esta parte
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'posts'), F.where('de', '==', user.uid), F.limit(30)), s => { meusP = dados(s); pintar() }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'conversas'), F.where('membros', 'array-contains', user.uid)), s => { convs = dados(s).sort((a, b) => quando(b.ult) - quando(a.ult)); limparAvisos(); pintar() }, e => console.warn(e)));
  limparAntigo();
}
// Redes da pessoa aberta na tela; se ela mostra só para amigos, o servidor recusa e nada aparece
function verRedes(u) {
  const chave = u && u + amizades.get(u)?.status; if (ouvDela?.chave == chave) return;
  ouvDela?.f(); ouvDela = null; dela = null; sobreDela = null; if (!u) return;
  const o = ouvDela = { chave, f: () => { } }; o.f = F.onSnapshot(F.doc(db, 'redes', u), d => { if (ouvDela == o) { dela = d.data() || null; pintar() } }, () => { });
  F.getDoc(F.doc(db, 'sobre', u)).then(d => { if (ouvDela == o) { sobreDela = limpaSobre(d.data()); pintar() } }, () => { }); // só amigos: o servidor recusa
}
const salvarRedes = tentar(async () => {
  const d = { para: rascR.para }; for (const k in REDES) { const v = usuario(k, rascR[k] || ''); if (v === null) { erro = T`Confira o ${REDES[k][0]}: use o @ ou o link do perfil.`; return } if (v) d[k] = v }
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
const diaDe = ms => Math.floor((ms - 10800000) / 86400000), hoje = () => diaDe(Date.now());
const amigos = () => [...amizades].filter(([, a]) => a.status == 'aceita').map(([u]) => u);
const MISSOES = [['dia', T('Entrar hoje'), 1, () => true], ['disc', T('Descobrir sua cor no teste DISC'), 3, () => !!disc, 'disc'], ['amigo', T('Fazer o primeiro amigo'), 2, () => amigos().length > 0, 'gente'], ['mapa', T('Aparecer no mapa'), 1, () => modo != 'nada' && !!ultExato, 'ver'], ['redes', T('Adicionar uma rede social'), 1, () => !!redes, 'redes'], ['comunidade', T('Entrar em uma comunidade'), 1, () => !!minhasC?.length, 'comunidades'], ['visita', T('Visitar um lugar'), 1, () => meus().visitas.some(v => v.tipo != 'casa' && diaDe(v.em) == hoje()), 'lugares']];
// Missão da virada: check-in entre 23h e 1h (Brasília), em qualquer lugar, até em casa. Some sozinha às 3h
const VIR = Date.UTC(2027, 0, 1, 3), VIR_I = VIR - 36e5, VIR_F = VIR + 36e5, virAgora = () => Date.now() >= VIR_I && Date.now() < VIR_F;
const virada = () => Date.now() < VIR + 3 * HORA && !!carteira && !feita('virada27'), M_VIR = ['virada27', T('Check-in na virada do ano'), 5, () => Date.now() >= VIR_I && meus().visitas.some(v => v.em >= VIR_I && v.em < VIR_F), 'lugares'];
const linhaVir = () => { if (!virada()) return []; const pode = M_VIR[3](); return [el('div', { className: 'linha vir' }, el('i', { textContent: '🎆' }), el('span', {}, el('b', { textContent: M_VIR[1] }), el('small', { textContent: T('+5 rubis · das 23h à 1h, onde você estiver') })), ...pode ? [botao('msvir', T('Resgatar'), resgatar(M_VIR), enviando ? 'pri espera' : 'pri')] : virAgora() ? [botao('msvir', T('Fazer'), () => ir('lugares'))] : [])] };
// Primeiros passos: três tarefas para quem chega. O botão some quando termina ou quando a pessoa dispensa
const PRIMEIROS = [['foto', T('Pôr uma foto'), T('Ou crie um avatar'), () => !!euFoto().foto, () => ir('eu')], ['drop', T('Deixar um Drop'), T('Uma frase sua no mapa, por 1 rubi'), () => guarda.get('lc_pdrop') == user.uid || [...placas.values()].some(a => a.de == user.uid), () => novaPlaca()], ['amigo', T('Chamar um amigo'), T('Peça amizade ou mande o convite'), () => amizades.size > 0, () => ir('gente')]];
const feitosPP = () => PRIMEIROS.filter(x => x[3]()).length, fasePP = () => !!user && !carregando && leuP && temNome() && guarda.get('lc_pp') != user.uid && feitosPP() < 3;
const DIARIA = { dia: 'dia', visita: 'diav' };
// Itens do avatar: o básico é grátis, o resto se compra uma vez e fica
const tenho = (k, i) => !preco(k, i) || !!carteira?.itens?.includes(item(k, i));
const faltam = () => PARTES.filter(([k]) => !tenho(k, avEd[k])).map(([k]) => [k, avEd[k]]);
const comprarAvatar = async () => {
  if (enviando || !carteira) return; enviando = true;
  try { for (const [k, i] of faltam()) { const ref = item(k, i), c = { ...carteira, saldo: carteira.saldo - preco(k, i), itens: [...carteira.itens || [], ref], op: 'avatar', ref }; await F.setDoc(F.doc(db, 'carteiras', user.uid), c); carteira = c } erro = '' }
  catch (e) { console.warn(e); erro = T('Não deu para comprar agora. Tente de novo mais tarde.') } finally { enviando = false } pintar();
};
const feita = op => DIARIA[op] ? (carteira[DIARIA[op]] || 0) >= hoje() : carteira.feitas.includes(op);
const resgatar = ([op, , valor]) => tentar(async () => {
  if (enviando) return; enviando = true; pintar();
  try { await F.setDoc(F.doc(db, 'carteiras', user.uid), { ...carteira, saldo: carteira.saldo + valor, ...DIARIA[op] ? { [DIARIA[op]]: hoje() } : { feitas: [...carteira.feitas, op] }, op, ref: op == 'amigo' ? amigos()[0] : op == 'comunidade' ? minhasC[0].com : '' }) } finally { enviando = false }
});
// ---- Comprar rubis, só pelo rubi do mapa. No site, pelo Mercado Pago; nos apps, pela Apple e pelo Google, que não aceitam outro pagamento lá dentro
let compraR = false, pacotesR = null, compraA = null; // compraA: { r, n } da última compra
let contaLoja = '';
async function pedirRubis(rota, dados = {}) { if (NATIVO) { const r = await pedidoHttp(AVISOS + '/rubis' + rota, await user.getIdToken(), dados); if (r.status != 200) throw Error('rubis ' + r.status); return typeof r.data == 'string' ? JSON.parse(r.data) : r.data } const r = await fetch(AVISOS + '/rubis' + rota, { method: 'POST', headers: { authorization: 'Bearer ' + await user.getIdToken() }, body: JSON.stringify(dados) }); if (!r.ok) throw Error('rubis ' + r.status); return r.json() }
const irRubis = () => { ir('rubis'); if (NATIVO && !LOJA || !AVISOS || !cad?.nasc) return; compraR = true; pintar(); if (LOJA) comprasSoltas(); if (!pacotesR?.length) (LOJA ? pacotesLoja() : pedirRubis('').then(x => (x.pacotes || []).filter(p => p.n > 0 && p.v > 0))).then(l => { pacotesR = l; pintar() }).catch(e => console.warn(e)) };
// Nos apps, só aparece o que a loja do celular oferece, com o preço que ela cobra
async function pacotesLoja() {
  const x = await pedirRubis('', { loja: LOJA }); if (!x.loja || !x.conta) return []; contaLoja = x.conta;
  return (await produtosLoja([10, 50, 100, 500].map(n => 'rubis_' + n))).map(p => ({ id: 'r' + p.identifier.slice(6), pid: p.identifier, n: +p.identifier.slice(6), v: p.price, preco: p.priceString })).filter(p => p.n > 0 && p.v > 0).sort((a, b) => a.n - b.n);
}
// Leva a compra ao servidor e só depois a encerra na loja. Se algo falhar no meio, ela volta na próxima vez que o app abrir
async function entregarCompra(t) { const x = await pedirRubis('/' + LOJA, LOJA == 'apple' ? { jws: t.jwsRepresentation } : { token: t.purchaseToken }); if (['paga', 'ja', 'teste', 'devolvida'].includes(x.r)) await encerrarCompra(t).catch(e => console.warn(e)); return x }
let soltasR = false; async function comprasSoltas() { if (!LOJA || soltasR || enviando || !user) return null; soltasR = true; let u = null; try { for (const t of await comprasAbertas()) { const x = await entregarCompra(t); if (x.r == 'paga') u = u ? { r: 'paga', n: u.n + x.n } : x } } catch (e) { console.warn(e) } finally { soltasR = false } return u }
const comprarNaLoja = p => unica(async () => {
  let t; try { t = await comprarLoja(p.pid, contaLoja) } catch (e) { const m = `${e?.code} ${e?.message}`; if (/cancel/i.test(m)) return; if (/pending/i.test(m)) { compraA = { r: 'esperando' }; return ir('compra') } console.warn(e); erro = T('Não deu para abrir o pagamento. Tente de novo.'); return }
  compraA = null; vendoC = true; ir('compra'); try { compraA = await entregarCompra(t); if (compraA.r == 'ja') compraA.r = 'paga' } catch (e) { console.warn(e); compraA = { r: 'erro' } } finally { vendoC = false }
});
const precoR = v => 'R$ ' + (v / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
const comprarR = p => unica(async () => { let c; try { c = await pedirRubis('/comprar', { p: p.id }) } catch (e) { console.warn(e); erro = T('Não deu para abrir o pagamento. Tente de novo.'); return } if (!/^https:\/\/[\w.-]*mercadopago\.com(\.br)?\//.test(c.url)) return; guarda.set('lc_compra', c.id); location.href = c.url });
const menosR = p => Math.round(100 - p.v / p.n / (pacotesR[0].v / pacotesR[0].n) * 100); // desconto real sobre o preço do menor pacote
const lojinha = () => !compraR || !pacotesR?.length ? [] : [h3L(T('Comprar rubis')), el('div', { className: 'pacotes' }, ...pacotesR.map(p => el('button', { id: 'pk' + p.id, className: 'pacote', disabled: enviando, onclick: LOJA ? comprarNaLoja(p) : comprarR(p) }, el('i', { className: 'gema' }), el('b', { textContent: p.n }), el('span', { textContent: p.preco || precoR(p.v) }), ...menosR(p) > 4 ? [el('em', { textContent: `-${menosR(p)}%` })] : []))), p(LOJA == 'apple' ? T('Pagamento pela App Store.') : LOJA ? T('Pagamento pela Google Play.') : T('Pix ou cartão, pelo Mercado Pago. Você pode desistir em até 7 dias.'), 'dica'), h3L(T('Ganhar de graça'))];
let vendoC = false; const verCompra = async () => { if (LOJA) { if (vendoC) return; vendoC = true; pintar(); const x = await comprasSoltas(); vendoC = false; if (x) compraA = x; return pintar() } const id = guarda.get('lc_compra'); if (!id || vendoC || !user) return; vendoC = true; try { const x = await pedirRubis('/ver', { id }); compraA = x; if (x.r != 'esperando') guarda.set('lc_compra', null) } catch (e) { console.warn(e); compraA = { r: 'erro' }; if (/404/.test(e.message)) guarda.set('lc_compra', null) } finally { vendoC = false; pintar() } };
// Ao voltar do pagamento, mostra o resultado; se a pessoa fechou a página, confere sozinho na próxima vez que abrir
let viuCpr = false; function abrirCompra() { if (viuCpr || NATIVO && !LOJA || !AVISOS || !LOJA && !guarda.get('lc_compra') || !user || !temNome() || pede() || tela) return; viuCpr = true; if (LOJA) return void comprasSoltas().then(x => { if (x && !tela) { compraA = x; ir('compra') } }); const abre = voltouC; if (abre) { voltouC = false; ir('compra') } verCompra().then(() => { if (!abre && !tela && compraA?.r == 'paga') ir('compra') }) }
// ---- Plaquinhas no mapa: 6 horas, ou 12 para lojas, uma por pessoa, 1 rubi, com mensagem ou conversa em grupo
const HORA = 3600000, DENUNCIAS = 3, DESDE = 1798658129309; // Drop de antes de DESDE foi publicado com a promessa de 1 hora
function limpaPlaca(d) {
  const x = d.data({ serverTimestamps: 'estimate' }), q = limpa(x);
  return q && { ...q, id: d.id, de: String(x.de), tipo: ['chat', 'topa'].includes(x.tipo) ? x.tipo : 'msg', vagas: Math.min(20, Math.max(1, x.vagas | 0)), hora: x.hora?.toMillis?.() || 0, vao: Array.isArray(x.vao) ? x.vao.map(String) : [], img: Number(x.img) || 0, loja: x.loja === true, dur: [12, 24, 30, 48].includes(x.dur) ? x.dur : 0, titulo: String(x.titulo || '').slice(0, 30), ...separarFilme(String(x.texto || '').slice(0, 200)), rc: x.rc, n: Number(x.n) || 0, denuncias: Array.isArray(x.denuncias) ? x.denuncias : [] };
}
// "Quem topa?": um Drop com hora e vagas, que fica no mapa até uma hora depois do horário
const acaba = a => a.tipo == 'topa' ? a.hora + HORA : a.em + (a.em < DESDE ? 1 : a.dur || (a.loja ? 12 : 6)) * HORA;
// 1 rubi a cada 6 horas; loja tem 12 horas no primeiro. Chamar gente: 1 rubi até 24 horas antes, 2 se for mais (as regras conferem)
const TEMPOS = [6, 12, 24, 30, 48], daLoja = () => souLoja() && (rascA ? !!rascA.loja : true), tempoMin = () => daLoja() ? 12 : 6, tempoR = () => Math.max(rascA.dur || 0, tempoMin());
const custo = () => rascA.tipo == 'topa' ? quandoR() > Date.now() + 24 * HORA ? 2 : 1 : tempoR() / 6 - (daLoja() ? 1 : 0);
const quandoR = () => { const t = proximaHora(rascA.hora); if (!t || !rascA.amanha) return t; const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(new Date(t).getHours(), new Date(t).getMinutes(), 0, 0); return +d }, ehHoje = t => new Date(t).getDate() == new Date().getDate();
// Um Drop por pessoa: vale o mais novo, mesmo que uma versão antiga do app publique outro
const maisNovo = a => { for (const b of placas.values()) if (b.de == a.de && b.em > a.em) return false; return true };
const souLoja = () => minhaL?.status == 'ativa' && minhaL.ate > Date.now();
const meuDrop = () => [...placas.values()].find(a => a.de == user?.uid && Date.now() < acaba(a) && maisNovo(a));
const faltam_ = a => Math.max(0, a.vagas - a.vao.length);
const horaTopa = ms => { const d = new Date(ms); if (EN) return horaCurta(ms); return `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : ''}` };
const FOTO_D = '<svg class="fd" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4ZM12 16.500a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600Z"/></svg>';
const letreiro = a => a.tipo != 'topa' ? a.titulo : `${a.titulo} · ${ehHoje(a.hora) ? '' : T('amanhã') + ' '}${horaTopa(a.hora)} · ${faltam_(a) ? (faltam_(a) == 1 ? T('falta 1') : T('faltam ') + faltam_(a)) : T('fechou')}`;
function avisarTopa(era, a) { if (!era || a?.tipo != 'topa' || a.de != user.uid) return; const u = a.vao.find(v => !era.vao.includes(v)); if (u) { verPerfil(u); mostrarCartao([{ u, em: Date.now(), txt: T('Topou: ') + a.titulo }]) } }
// Drop novo de amigo: cartão no mapa, lista no sino e, com o app fechado, notificação
function avisarDrop(a) { if (!vale(a) || amizades.get(a.de)?.status != 'aceita' || Date.now() - a.em > 5 * 60000) return; verPerfil(a.de); mostrarCartao([{ u: a.de, em: a.em, txt: T('Fez um Drop: ') + a.titulo, drop: a.id }]) }
// Status e mural dos amigos: cartão no mapa quando acontece e lista no sino, com o que ainda não foi visto
// O que já foi visto vale em todos os aparelhos da conta: vistos/{uid}. Números ficam com o maior; status, com o visto por último
const NUM_V = { gente: 'lc_gente_', drop: 'lc_dropv_', mural: 'lc_murv_', mov: 'lc_movv_', nota: 'lc_nota_' }, UM_V = { boas: 'lc_boasv', pp: 'lc_pp' }, lerJ = t => { try { const x = JSON.parse(t); return x && typeof x == 'object' && !Array.isArray(x) ? x : {} } catch { return {} } };
let vistoR = null, vistoOk = false, vistoT = 0; // vistoR: última lista que o servidor confirmou
const ordena = (o, n) => Object.fromEntries(Object.keys(o).sort().slice(0, n).map(k => [k, o[k]]));
const marcasV = () => ({ ...Object.fromEntries(Object.entries(NUM_V).map(([k, c]) => [k, +guarda.get(c + user.uid) || 0])), ...Object.fromEntries(Object.entries(UM_V).map(([k, c]) => [k, guarda.get(c) == user.uid ? 1 : 0])), st: ordena(stVistos(), 150), posts: ordena(lerVistos(), 60) });
function juntarMarcas(d) {
  const m = marcasV(), num = (a, b) => Math.max(a, +b || 0); for (const [k, c] of Object.entries(NUM_V)) if (num(m[k], d[k]) > m[k]) guarda.set(c + user.uid, String(+d[k])); for (const [k, c] of Object.entries(UM_V)) if (d[k] && !m[k]) guarda.set(c, user.uid);
  const st = { ...m.st }; for (const [u, v] of Object.entries(d.st || {})) if (Array.isArray(v) && (!st[u] || v[1] > st[u][1] || v[1] == st[u][1] && v[0] > st[u][0])) st[u] = v; guarda.set('lc_stv_' + user.uid, JSON.stringify(st));
  const p = { ...m.posts }; for (const [i, v] of Object.entries(d.posts || {})) if (Array.isArray(v)) p[i] = [num(p[i]?.[0] || 0, v[0]), num(p[i]?.[1] || 0, v[1])]; guarda.set('lc_vistos_' + user.uid, JSON.stringify(p)); vistos = null;
}
const mandarMarcas = () => { clearTimeout(vistoT); const u = user?.uid; vistoT = setTimeout(() => { if (!vistoOk || user?.uid != u) return; const d = JSON.stringify(marcasV()); if (d == vistoR || d.length > 20000) return; vistoR = d; F.setDoc(F.doc(db, 'vistos', u), { d, em: F.serverTimestamp() }).catch(e => { vistoR = null; console.warn(e) }) }, 1200) };
const marca = (k, v) => { if (guarda.get(k) === String(v)) return; guarda.set(k, v); mandarMarcas(); limparAvisos() };
// Aviso do celular ou do PC sobre algo que já foi visto em outro aparelho: fecha sozinho
const jaVisto = d => d.tipo == 'membro' ? chegadasOk && !gentes() : d.tipo == 'msg' ? !!convDe(d.de) && !naoLida(convDe(d.de)) : d.tipo == 'pedido' ? !carregando && amizades.has(d.de) && amizades.get(d.de).status != 'pendente' : d.tipo == 'drop' ? leuP && !dropsNovos().some(a => a.de == d.de) : d.tipo == 'mural' ? !!todosP && !!meP && !muralNovos().some(x => x.de == d.de) : d.tipo == 'status' ? exatos.has(d.de) && !statusNovos().includes(d.de) : false;
let limpaT = 0; const limparAvisos = () => { clearTimeout(limpaT); limpaT = setTimeout(() => { if (user && !carregando) fecharAvisos(jaVisto).catch(e => console.warn(e)) }, 700) };
document.addEventListener('visibilitychange', () => { if (!document.hidden) { clearTimeout(limpaT); limpaT = setTimeout(limparAvisos, 4000) } });
const stVistos = () => { const o = lerJ(guarda.get('lc_stv_' + user.uid)); for (const u in o) if (!Array.isArray(o[u])) o[u] = [String(o[u]), 0]; return o };
const statusAmigos = () => amigos().filter(u => exatos.get(u)?.st), statusNovos = () => { const v = stVistos(); return statusAmigos().filter(u => v[u]?.[0] != exatos.get(u).st) };
const muralAmigos = () => reais().filter(x => amizades.get(x.de)?.status == 'aceita' && Date.now() - quando(x.em) < 7 * DIA24).sort((a, b) => quando(b.em) - quando(a.em)), muralNovos = () => { const v = +guarda.get('lc_murv_' + user.uid) || Date.now() - DIA24; return muralAmigos().filter(x => quando(x.em) > v) };
const verStatus = l => { if (l.length) marca('lc_stv_' + user.uid, JSON.stringify({ ...stVistos(), ...Object.fromEntries(l.map(u => [u, [exatos.get(u).st, Date.now()]])) })) };
const txtPost = x => x.texto ? T('Publicou no mural: ') + x.texto : T('Publicou uma foto no mural');
let muralMostrado = '';
function cartaoMural() { if (!user) return; const x = muralAmigos()[0]; if (!x || x.id == muralMostrado || Date.now() - quando(x.em) > 5 * 60000 || !muralNovos().includes(x)) return; muralMostrado = x.id; verPerfil(x.de); mostrarCartao([{ u: x.de, em: quando(x.em), txt: txtPost(x), abre: () => irPost(x.id) }]) }
const dropsAmigos = () => visiveis().filter(a => amizades.get(a.de)?.status == 'aceita').sort((a, b) => b.em - a.em), dropsNovos = () => { const v = +guarda.get('lc_dropv_' + user.uid) || 0; return dropsAmigos().filter(a => a.em > v) };
const topar = a => unica(() => F.updateDoc(F.doc(db, 'placas', a.id), { vao: a.vao.includes(user.uid) ? F.arrayRemove(user.uid) : F.arrayUnion(user.uid) }));
const proximaHora = t => { const m = /^(\d\d):(\d\d)$/.exec(t); if (!m) return 0; const d = new Date(); d.setHours(+m[1], +m[2], 0, 0); if (d <= Date.now()) d.setDate(d.getDate() + 1); return +d };
const apagarDrop = async a => { const r = F.doc(db, 'placas', a.id), b = F.writeBatch(db); if (a.img) b.delete(F.doc(r, 'midia', 'foto')); b.delete(r); await b.commit() };
// A foto de um Drop meu que já acabou sai do servidor
let limpouD = ''; const limparDrops = async () => { if (user && limpouD != user.uid && guarda.get('lc_limpad') != user.uid + hoje()) { limpouD = user.uid; guarda.set('lc_limpad', user.uid + hoje()); F.getDocs(F.query(F.collection(db, 'placas'), F.where('de', '==', user.uid), F.limit(50))).then(async s => { for (const d of s.docs) { const a = limpaPlaca(d); if (a?.img && Date.now() > acaba(a) + HORA) await apagarDrop(a) } }).catch(e => console.warn(e)) } for (const a of placas.values()) if (a.de == user?.uid && a.img && Date.now() > acaba(a) + HORA) await apagarDrop(a).catch(e => console.warn(e)) };
const vale = a => a && Date.now() < acaba(a) && maisNovo(a) && a.denuncias.length < DENUNCIAS && !a.denuncias.includes(user?.uid) && amizades.get(a.de)?.status != 'bloqueada' && !improprio(a.titulo + ' ' + a.texto + ' ' + (a.filme?.n || ''));
const visiveis = () => [...placas.values()].filter(vale);
const resta = a => { const m = Math.max(1, Math.ceil((acaba(a) - Date.now()) / 60000)); return m > 90 ? T`Some em ${Math.round(m / 60)} h` : T`Some em ${m} min` };
const reprova = t => improprio(t) ? T('Esse texto tem palavra que não é permitida aqui.') : temLink(t) ? T('Links não são permitidos aqui.') : '';
// O Drop (no código: placa) sai sempre de onde a pessoa está, nunca de outro ponto do mapa
const semLugar = () => !minha ? T('Ligue a localização para deixar um Drop.') : minha.prec > 300 ? T('Sua localização está pouco precisa agora. Tente pelo celular ou perto de uma janela.') : '';
// "Estou assistindo": a pessoa procura o filme ou a série e toca no resultado
let filmesT = 0, achadosF = [], procF = '';
const procurarFilme = t => { clearTimeout(filmesT); rascA.qf = t; t = nomeFilme(t); if (t.length < 2) { achadosF = []; procF = ''; return pintar() } procF = 'indo'; pintar(); filmesT = setTimeout(async () => { try { const l = await (rascA?.ver == 'ouvir' ? buscarMusicas : buscarFilmes)(t); if (nomeFilme(rascA?.qf || '') != t) return; achadosF = l; procF = l.length ? '' : 'nada' } catch (e) { if (nomeFilme(rascA?.qf || '') != t) return; console.warn(e); achadosF = []; procF = 'nada' } pintar() }, 450) };
const pegaFilme = f => () => { rascA.filme = f; achadosF = []; procF = ''; pintar() };
const linhaFilme = (f, id, ...fim) => el(id ? 'button' : 'div', { ...id ? { id, onclick: pegaFilme(f) } : {}, className: 'linha filme' }, icone(f.som ? 'nota' : f.serie ? 'tv' : 'claquete'), el('span', {}, el('b', { textContent: f.n }), el('small', { textContent: [f.serie ? T('Série') : '', f.a, f.art].filter(Boolean).join(' · ') })), ...fim);
const escolheFilme = () => { if (rascA.filme) return [linhaFilme(rascA.filme, '', redondo(SVG_X, 'afx', T('Trocar'), () => { rascA.filme = null; rascA.qf = ''; pintar() }))]; const t = nomeFilme(rascA.qf || ''); return [el('input', { id: 'afilme', className: 'txt', type: 'search', maxLength: 80, autocomplete: 'off', placeholder: T('Qual filme ou série?'), ariaLabel: T('Qual filme ou série?'), value: rascA.qf || '', oninput: e => procurarFilme(e.target.value) }), ...achadosF.map((f, i) => linhaFilme(f, 'af' + i)), ...procF == 'indo' && !achadosF.length ? [p(T('Procurando…'))] : [], ...procF == 'nada' ? [p(T('Não achei. Você pode usar o nome que escreveu.')), botao('afusar', T`Usar “${t}”`, () => { const r = reprova(t); if (r) { erro = r; return pintar() } pegaFilme({ n: t, a: '', id: '' })() }, 'sec')] : []] };
// "Estou ouvindo": uma música só. A pessoa escreve o nome e escolhe, ou cola o link que o Spotify copia
const trocaMusica = () => { rascA.filme = null; rascA.qf = ''; pintar() };
const colouMusica = t => { const sp = lerSpotify(t); if (!/spotify[.:]/.test(t)) return procurarFilme(t); clearTimeout(filmesT); rascA.qf = t; achadosF = []; procF = ''; if (!sp.startsWith('track/')) { procF = 'link'; return pintar() } const f = rascA.filme = { som: true, n: '', art: '', sp, colado: true }; pintar(); nomeSpotify(sp).then(n => { if (rascA?.filme == f && !f.n && n) { f.n = n; const c = $('amus'); if (c) c.value = n } }) };
const escolheMusica = () => {
  const f = rascA.filme, t = nomeFilme(rascA.qf || ''); if (f?.colado) return [el('input', { id: 'amus', className: 'txt', maxLength: 80, autocomplete: 'off', placeholder: T('Nome da música'), ariaLabel: T('Nome da música'), value: f.n, oninput: e => { f.n = e.target.value } }), botao('amx', T('Trocar'), trocaMusica, 'sec')]; if (f) return [linhaFilme(f, '', redondo(SVG_X, 'afx', T('Trocar'), trocaMusica))];
  return [el('input', { id: 'amusica', className: 'txt', type: 'search', maxLength: 300, autocomplete: 'off', placeholder: T('Qual música?'), ariaLabel: T('Qual música?'), value: rascA.qf || '', oninput: e => colouMusica(e.target.value) }), ...procF == 'link' ? [p(T('Use o link de uma música só.'), 'ruim')] : t.length < 2 ? [] : [...achadosF.map((x, i) => linhaFilme(x, 'af' + i)), ...procF == 'indo' && !achadosF.length ? [p(T('Procurando…'))] : [], ...procF == 'indo' ? [] : [botao('afusar', T`Usar “${t}”`, () => { const r = reprova(t); if (r) { erro = r; return pintar() } pegaFilme({ som: true, n: t, art: '', sp: '' })() }, 'sec')]]];
};
const publicarPlaca = tentar(async () => {
  if (enviando) return; if (rascA.vendo) { erro = T('Conferindo a foto…'); return } const { tipo, foto: f } = rascA, vendoF = rascA.tipo == 'msg' && !daLoja() && rascA.ver; if (vendoF && rascA.filme?.som) { rascA.filme.n = nomeFilme(rascA.filme.n); if (rascA.filme.n.length < 2) { erro = T('Escreva o nome da música.'); return } erro = reprova(rascA.filme.n); if (erro) return } if (vendoF && !rascA.filme) { erro = rascA.ver == 'ouvir' ? T('Escolha a música.') : T('Escolha o filme ou a série.'); return } const titulo = vendoF ? tituloFilme(rascA.filme) : rascA.titulo.trim().replace(/\s+/g, ' '), dito = rascA.texto.trim().replace(/\s+/g, ' ').slice(0, vendoF ? 90 : 200), texto = vendoF ? juntarFilme(dito, rascA.filme) : dito;
  erro = titulo.length < 2 ? T('Escreva a frase do Drop.') : reprova(titulo) || reprova(texto) || (daLoja() ? '' : semLugar()); const h = tipo == 'topa' && quandoR(), preco = custo(); if (h === 0) erro ||= T('Escolha o horário.'); if (carteira.saldo < preco) erro ||= T('Faltam rubis.'); const dl = daLoja() && minhaL, cp = dl && rascA.cp && montarCp(rascA.cp); if (cp?.ruim) erro ||= cp.ruim; if (erro) return;
  enviando = true; const r = F.doc(F.collection(db, 'placas')), b = F.writeBatch(db);
  try {
    b.set(r, { de: user.uid, tipo, titulo, texto, denuncias: [], ...dl ? { loja: true } : {}, ...!h && tempoR() > tempoMin() ? { dur: tempoR() } : {}, ...h ? { vagas: rascA.vagas, hora: new Date(h), vao: [] } : {}, ...f ? { img: f.r } : {}, ...euPessoa(), ...dl ? { nome: dl.nome.slice(0, 16).trim(), foto: '', lat: dl.lat, lng: dl.lng } : { lat: minha.lat, lng: minha.lng }, em: F.serverTimestamp() }); if (cp) b.set(F.doc(F.collection(db, 'campanhas')), cp.d); if (f) { b.set(F.doc(r, 'midia', 'foto'), { d: f.d }); fotosP.set(r.id, f.url) }
    b.set(F.doc(db, 'carteiras', user.uid), { ...carteira, saldo: carteira.saldo - preco, op: 'alerta', ref: r.id }); for (const a of placas.values()) if (a.de == user.uid && Date.now() < acaba(a)) { if (a.img) b.delete(F.doc(db, 'placas', a.id, 'midia', 'foto')); b.delete(F.doc(db, 'placas', a.id)) } await b.commit(); guarda.set('lc_pdrop', user.uid); avisar('drop', r.id);
  } finally { enviando = false }
  rascA = null; if (dl) { if (cp) { guarda.set('lc_lojas', null); await lerCamps(user.uid) } return irLoja(user.uid) } ir(''); miraEmMim(); if (tipo == 'topa') irChamar(r.id);
});
const apagarPlaca = id => tentar(async () => { await apagarDrop(placas.get(id) || { id }); ir('') });
const falar = tentar(async () => {
  const texto = rascF.trim().replace(/\s+/g, ' '); if (!texto || !aberta) return; erro = reprova(texto); if (erro) return;
  rascF = ''; const t = F.doc(db, 'placas', aberta), r = F.doc(F.collection(t, 'falas')), b = F.writeBatch(db); b.set(r, { de: user.uid, nome: perfil.nome, texto, em: F.serverTimestamp() }); if (temRea) b.update(t, { n: F.increment(1), ur: r.id }); try { await b.commit() } catch (e) { rascF = texto; throw e }
});
function ouvirFalas(id) {
  if (ouvFalas?.id == id) return; ouvFalas?.f(); ouvFalas = null; falas = []; if (!id) return;
  const o = ouvFalas = { id, f: () => { } }; o.f = F.onSnapshot(F.query(F.collection(db, 'placas', id, 'falas'), F.orderBy('em', 'desc'), F.limit(50)), s => { if (ouvFalas != o) return; falas = s.docs.map(d => ({ id: d.id, ...d.data() })).reverse(); pintar() }, e => console.warn(e));
}
// ---- Laços entre amigos: um propõe, o outro confirma
const LACOS = { namoro: T('Namoro'), casamento: T('Casamento'), familia: T('Família'), melhor: T('Melhor amizade') };
const lacoDe = u => { const a = amizades.get(u); return a?.status == 'aceita' && a.laco && Object.hasOwn(LACOS, a.laco.tipo) ? a.laco : null };
const propostas = () => [...amizades.keys()].filter(u => { const l = lacoDe(u); return l && !l.ok && l.de != user.uid });
const laco = (u, v) => tentar(() => F.updateDoc(F.doc(db, 'amizades', idPar(u)), { laco: v || F.deleteField() }));

// ---- Comunidades
// Uma escuta por assunto; troca só quando a chave muda e fecha quando a tela sai
const canais = {};
function canal(nome, chave, q, cb) {
  if ((canais[nome]?.chave || null) == (chave || null)) return; canais[nome]?.f(); delete canais[nome]; cb(null); if (!chave) return;
  const o = canais[nome] = { chave, f: () => { } }; o.f = F.onSnapshot(q(), s => { if (canais[nome] == o) { cb(s); pintar() } }, e => { if (canais[nome] == o) { falha(e); pintar() } });
}
const dados = s => s && s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
const quando = t => t?.toMillis?.() || Date.now();
const some = x => (x.denuncias || []).length >= DENUNCIAS || (x.denuncias || []).includes(user?.uid) || amizades.get(x.de || x.dono)?.status == 'bloqueada' || improprio([x.nome, x.titulo, x.sobre, x.texto].filter(Boolean).join(' '));
function ouvirTelas() {
  const u = user?.uid, t = tela, c = u && comA && ['com', 'membros', 'topico', 'novotopico', 'convidar'].includes(t) ? comA : null, col = (...k) => F.collection(db, 'comunidades', ...k);
  canal('lista', u && (['comunidades', 'novacom'].includes(t) || t == 'busca' && assuntoB) && u, () => F.query(col(), F.orderBy('total', 'desc'), F.limit(100)), s => { coms = dados(s) });
  canal('com', c, () => F.doc(db, 'comunidades', c), d => { com = d && (d.exists() ? { id: d.id, ...d.data() } : { sumiu: true }) });
  canal('tops', c, () => F.query(col(c, 'topicos'), F.orderBy('ult', 'desc'), F.limit(40)), s => { tops = dados(s) });
  canal('membros', c && ['membros', 'convidar'].includes(t) && c, () => F.query(F.collection(db, 'participa'), F.where('com', '==', c), F.limit(100)), s => { membros = dados(s) });
  canal('resps', c && t == 'topico' && topA, () => F.query(col(c, 'topicos', topA, 'respostas'), F.orderBy('em', 'desc'), F.limit(50)), s => { resps = dados(s)?.reverse() ?? null });
  const mural = u && temNome(); // sempre ligado: as fotos também aparecem no mapa
  canal('todosP', mural && u, () => F.query(F.collection(db, 'posts'), F.where('ve', 'array-contains', 'todos'), F.limit(40)), s => { todosP = dados(s); cartaoMural() });
  canal('meP', mural && u, () => F.query(F.collection(db, 'posts'), F.where('ve', 'array-contains', u), F.limit(40)), s => { meP = dados(s); cartaoMural() });
  canal('coments', u && t == 'post' && postA, () => F.query(F.collection(db, 'posts', postA, 'comentarios'), F.orderBy('em', 'desc'), F.limit(50)), s => { coments = dados(s)?.reverse() ?? null });
  canal('msgs', u && t == 'conversa' && convA && idPar(convA), () => F.query(F.collection(db, 'conversas', idPar(convA), 'msgs'), F.orderBy('em', 'desc'), F.limit(80)), s => { const pend = new Set(s?.docs.filter(d => d.metadata.hasPendingWrites).map(d => d.id)); msgs = dados(s)?.map(m => ({ ...m, pend: pend.has(m.id) })).reverse() ?? null });
  const p1 = u && (t == 'pessoa' ? sel : t == 'conversa' ? convA : null);
  canal('perfil', p1, () => F.doc(db, 'perfis', p1), d => { if (d) guardarPerfil(d.id, d.data()) });
  canal('meucup', u && t == 'cupom' && cupA && valeCup(cupA) && cupA.id, () => F.doc(db, 'resgates', cupA.id), d => { if (!d?.exists() || cupA?.id != d.id) return; const c = guardaCup(d); if (c.usado) { cupA = { ...cupA, ...c }; meusCup?.set(c.camp, c) } });
  if (u && (t == 'conversas' || t == 'arquivadas')) for (const a of comQuem()) verPerfil(a);
  canal('delas', u && t == 'pessoa' && sel, () => F.query(F.collection(db, 'participa'), F.where('uid', '==', sel), F.limit(30)), s => { delasC = dados(s) });
}
// ---- Perfil público (nome, foto, cor e frase)
const limpaPerfil = d => d && !d.saindo ? { nome: String(d.nome || T('Alguém')).slice(0, 16), cor: /^#[0-9a-f]{6}$/i.test(d.cor) ? d.cor : CORES[3], foto: FOTO.test(d.foto || '') ? d.foto : '', disc: Object.hasOwn(TIPOS, d.disc) ? d.disc : '', frase: improprio(d.frase || '') ? '' : String(d.frase || '').slice(0, 100) } : null;
const guardarPerfil = (u, d) => perfis.set(u, limpaPerfil(d));
const verPerfil = u => { if (perfis.has(u)) return; perfis.set(u, null); F.getDoc(F.doc(db, 'perfis', u)).then(d => { guardarPerfil(u, d.data()); pintar() }, e => console.warn(e)) };
let perfilEnviado = '', apagando = false;
// ---- Nome na busca: quem procura acha nome e foto em qualquer cidade, nunca a posição
let nomePub, nomeEnviado = '', achadoQ = '', achadoT = 0; const achadosN = new Map();
const partesNome = n => { const t = semAcento(junta(n)), l = new Set(); for (const x of [t, ...t.split(' ')]) for (let i = 2; i <= x.length; i++) l.add(x.slice(0, i)); return [...l].slice(0, 40) };
function salvarNome() {
  if (apagando || !user || !temNome() || nomePub === undefined || nomePub?.off || !perfilPub?.nome) return; const { cor, foto } = euPessoa(), nome = perfilPub.nome, d = { nome, cor, foto, p: partesNome(nome) }, k = user.uid + JSON.stringify(d);
  if (nomePub && ['nome', 'cor', 'foto'].every(c => nomePub[c] === d[c]) || nomeEnviado == k) return;
  nomeEnviado = k; F.setDoc(F.doc(db, 'nomes', user.uid), { ...d, em: F.serverTimestamp() }).catch(e => console.warn(e));
}
const mudarBusca = liga => tentar(async () => { const { cor, foto } = euPessoa(), nome = perfilPub?.nome || perfil.nome; nomeEnviado = ''; await F.setDoc(F.doc(db, 'nomes', user.uid), liga ? { nome, cor, foto, p: partesNome(nome), em: F.serverTimestamp() } : { off: true }) });
function procurarNome(b) { // espera a pessoa parar de digitar e guarda a resposta
  const q = semAcento(b).slice(0, 16); if (q == achadoQ) return; achadoQ = q; clearTimeout(achadoT); if (q.length < 2 || !user || achadosN.has(q)) return;
  achadoT = setTimeout(async () => {
    try { const s = await F.getDocs(F.query(F.collection(db, 'nomes'), F.where('p', 'array-contains', q), F.limit(20))); achadosN.set(q, s.docs.filter(d => !improprio(d.data().nome || '')).map(d => { if (!perfis.get(d.id)) guardarPerfil(d.id, d.data()); return d.id })) } catch (e) { console.warn(e); achadosN.set(q, []) }
    pintar();
  }, 350);
}
const procurandoN = b => { const q = semAcento(b).slice(0, 16); return q.length > 1 && !!user && !achadosN.has(q) };
function salvarPerfil() { salvarNome(); // grava só quando algo mudou; discLido evita apagar a cor antes de ela chegar
  if (apagando || !user || !temNome() || perfilPub === undefined || !discLido || perfilPub?.nomeEm === null) return; const d = { ...euPessoa(), frase: perfil.frase ?? perfilPub?.frase ?? '' }, k = user.uid + JSON.stringify(d);
  if (perfilPub && !perfilPub.saindo && Object.keys(d).every(c => perfilPub[c] === d[c]) || perfilEnviado == k) return;
  const troca = !!perfilPub?.nome && perfilPub.nome !== d.nome, env = x => F.setDoc(F.doc(db, 'perfis', user.uid), { ...d, ...x, em: F.serverTimestamp() });
  perfilEnviado = k; env(troca ? { nomeEm: F.serverTimestamp() } : perfilPub?.nomeEm ? { nomeEm: perfilPub.nomeEm } : {}).then(membroNovo).catch(e => { if (e.code != 'permission-denied' || !troca) throw e; return env({}) }) // regras antigas não têm nomeEm
    .catch(e => { console.warn(e); if (troca && e.code == 'permission-denied' && user) { delete perfil.sujo; daNuvem(); pintar() } }); // recusado: volta ao nome do servidor
}
// O nome muda uma vez; depois, só 30 dias após a última mudança. O servidor confere.
const nomePreso = () => { const a = perfilPub?.nome && 'nomeEm' in perfilPub ? (perfilPub.nomeEm?.toMillis?.() ?? Date.now()) + 30 * 864e5 : 0; return a > Date.now() && !(a - 30 * 864e5 < 1798560000000 && souCriador()) ? a : 0 }; // a data libera uma troca extra do criador, como nas regras
// O mesmo perfil em todos os aparelhos: vale o do servidor, menos quando há mudança feita aqui e ainda não enviada (sujo)
function daNuvem() {
  const x = perfilPub?.nome && limpaPerfil(perfilPub), eu = { ...euPessoa(), frase: minhaFrase() }; if (!x || apagando) return;
  const igual = ['nome', 'cor', 'foto', 'frase'].every(c => (perfilPub[c] || '') === eu[c]);
  if (perfil.sujo) { if (!igual) return; delete perfil.sujo } else if (igual) return;
  else {
    const novo = !temNome(), av = x.foto.startsWith(AV); perfil = { ...perfil, nome: x.nome, cor: x.cor, frase: x.frase, usaAv: av, ...av ? { avatar: x.foto } : { foto: !!x.foto } };
    ultExato = ultArea = null; publicar(); if (novo && tela == 'eu') { rasc = null; tela = '' }
  }
  guarda.set('lc_perfil', JSON.stringify(perfil));
}
const guardaPerfil = p => { perfil = { ...p, sujo: true }; guarda.set('lc_perfil', JSON.stringify(perfil)); ultExato = ultArea = null; publicar(); salvarPerfil() };
const minhaFrase = () => perfil.frase ?? perfilPub?.frase ?? '';

// ---- Sobre mim: interesses e detalhes, tudo opcional. Fica em sobre/{uid}
const INTERESSES = { praia: T('Praia'), churras: T('Churrasco'), samba: T('Samba'), pagode: T('Pagode'), funk: T('Funk'), rock: T('Rock'), sertanejo: T('Sertanejo'), shows: T('Shows'), danca: T('Dança'), futebol: T('Futebol'), volei: T('Vôlei'), corrida: T('Corrida'), musculacao: T('Musculação'), ciclismo: T('Ciclismo'), lutas: T('Lutas'), trilha: T('Trilhas'), yoga: T('Yoga'), viagem: T('Viagens'), cafe: T('Cafezinho'), cerveja: T('Cerveja'), cozinhar: T('Cozinhar'), comerfora: T('Comer fora'), cinema: T('Filmes'), series: T('Séries'), anime: T('Animes'), games: T('Games'), tabuleiro: T('Jogos de tabuleiro'), livros: T('Livros'), foto: T('Fotografia'), arte: T('Arte'), tatuagem: T('Tatuagens'), moda: T('Moda'), tecnologia: T('Tecnologia'), negocios: T('Negócios'), carros: T('Carros e motos'), natureza: T('Natureza'), animais: T('Animais'), plantas: T('Plantas'), voluntario: T('Voluntariado'), familia: T('Família') }, MAX_INT = 5;
const PROCURA = { amizade: T('Novas amizades'), treino: T('Companhia para treinar'), eventos: T('Gente para eventos'), bairro: T('Conhecer o bairro'), namoro: T('Namoro'), trabalho: T('Contatos de trabalho') }, MAX_PROC = 3;
const DETALHES = [['signo', T('Signo'), { aries: T('Áries'), touro: T('Touro'), gemeos: T('Gêmeos'), cancer: T('Câncer'), leao: T('Leão'), virgem: T('Virgem'), libra: T('Libra'), escorpiao: T('Escorpião'), sagitario: T('Sagitário'), capricornio: T('Capricórnio'), aquario: T('Aquário'), peixes: T('Peixes') }], ['pets', T('Pets'), { cao: T('Tenho cachorro'), gato: T('Tenho gato'), varios: T('Tenho vários'), quero: T('Quero ter'), nao: T('Não tenho') }], ['treino', T('Exercício'), { sempre: T('Quase todo dia'), vezes: T('Às vezes'), raro: T('Raramente') }], ['bebida', T('Bebida'), { social: T('Socialmente'), fds: T('Nos fins de semana'), nao: T('Não bebo') }], ['cigarro', T('Cigarro'), { nao: T('Não fumo'), vezes: T('Às vezes'), sim: T('Fumo') }]];
const ESCRITOS = [['sou', T('De onde eu sou'), T('Ex.: Recife')], ['faz', T('O que eu faço'), T('Ex.: Designer')], ['time', T('Time do coração'), T('Ex.: Flamengo')], ['musica', T('Música favorita'), T('Ex.: Tim Maia')]];
let sobre, sobreDela = null, rascSo = null; // sobre: undefined ainda não leu
const limpaSobre = d => !d ? null : { para: d.para == 'amigos' ? 'amigos' : 'todos', int: (Array.isArray(d.int) ? d.int : []).filter(k => Object.hasOwn(INTERESSES, k)).slice(0, MAX_INT), proc: (Array.isArray(d.proc) ? d.proc : []).filter(k => Object.hasOwn(PROCURA, k)).slice(0, MAX_PROC), ...Object.fromEntries(DETALHES.map(([k, , o]) => [k, Object.hasOwn(o, d[k]) ? d[k] : ''])), ...Object.fromEntries(ESCRITOS.map(([k]) => { const t = String(d[k] || '').slice(0, 40); return [k, reprova(t) ? '' : t] })) };
const feitosSo = s => s ? ['int', 'proc'].filter(k => s[k].length).length + [...DETALHES, ...ESCRITOS].filter(x => s[x[0]]).length : 0, TOTAL_SO = 2 + DETALHES.length + ESCRITOS.length;
const fichas = (l, meus) => el('div', { className: 'fichas' }, ...l.map(k => el('span', { className: meus?.includes(k) ? 'igual' : '', textContent: INTERESSES[k] })));
const gruda = t => el('h3', { className: 'gruda', textContent: t });
const blocoSobre = (s, meu) => { if (!feitosSo(s)) return []; const meus = meu ? [] : sobre?.int || [], l = [...s.int].sort((a, b) => meus.includes(b) - meus.includes(a)), n = l.filter(k => meus.includes(k)).length;
  const f = [...s.proc.length ? [[T('Procura'), s.proc.map(k => PROCURA[k]).join(', ')]] : [], ...ESCRITOS.filter(x => s[x[0]]).map(([k, t]) => [t, s[k]]), ...DETALHES.filter(x => s[x[0]]).map(([k, t, o]) => [t, o[s[k]]])];
  return [...l.length ? [h3L(n ? T`Interesses, ${n} em comum com você` : T('Interesses')), fichas(l, meus)] : [], ...f.length ? [el('dl', { className: 'dados' }, ...f.map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b }))))] : []] };
const salvarSobre = tentar(async () => {
  const d = { ...rascSo }; for (const [k] of ESCRITOS) { d[k] = junta(d[k]).slice(0, 40); erro = reprova(d[k]); if (erro) return }
  const r = F.doc(db, 'sobre', user.uid); await (feitosSo(d) ? F.setDoc(r, { ...d, em: F.serverTimestamp() }) : F.deleteDoc(r)); rascSo = null; ir('eu');
});

// ---- Mural
// Foto no mapa: some em 24 horas. Se a pessoa escondeu aquele lugar, a opção não aparece
const podeNoMapa = () => minha && minha.prec <= 300 && !escondido();
const noMapa = () => reais().filter(x => x.img > 0 && x.pt && Number.isFinite(x.pt.lat) && Number.isFinite(x.pt.lng) && Date.now() - quando(x.em) < DIA24);
const marcasF = {}, tirados = new Set();
function desenharFotos() {
  const lim = mapa.getBounds().pad(.2), z = mapa.getZoom(), l = user ? noMapa().filter(x => z >= 13 && lim.contains(x.pt)) : [], vivas = new Set(l.map(x => x.id));
  for (const x of l) {
    if (!fotosP.has(x.id)) baixarFoto(x.id); const url = fotosP.get(x.id) || ''; if (marcasF[x.id]?.url == url) continue; marcasF[x.id]?.m.remove();
    const e = el('div', { className: 'retrato' }, ...dicaOk(x) ? [el('i', { textContent: x.dica == 'sim' ? '👍' : '👎' })] : []); if (url) e.style.backgroundImage = `url("${url}")`;
    marcasF[x.id] = { url, m: L.marker(x.pt, { icon: L.divIcon({ className: 'pretrato', html: e, iconSize: [54, 62], iconAnchor: [27, 62] }), alt: T('Foto de ') + x.nome, zIndexOffset: -400 }).addTo(mapa).on('click', () => irPost(x.id)) };
  }
  for (const id in marcasF) if (!vivas.has(id)) { marcasF[id].m.remove(); delete marcasF[id] }
  for (const x of user && meusP || []) if (x.pt && Date.now() - quando(x.em) > DIA24 && !tirados.has(x.id)) { tirados.add(x.id); x.dica ? apagarPost(x.id)() : F.updateDoc(F.doc(db, 'posts', x.id), { pt: F.deleteField() }).catch(e => console.warn(e)) } // passou de um dia: apaga o lugar também no servidor
}
// Mural perto: publicações de até uns 3 km, pela região que a pessoa aceitou guardar
let muralPerto = false;
const doPerto = () => [...reais().filter(x => distCom(x) < 3000), ...iaLigada() ? publicacoes().filter(x => dist(iaAgora(morador(x.ia)), minha) < 3000) : []].sort((a, b) => a.id < b.id ? -1 : 1);
const topoId = () => String(9999999999999 - Date.now()) + F.doc(F.collection(db, 'posts')).id; // tempo invertido: os novos vêm primeiro
const doMural = () => [...reais(), ...iaLigada() ? publicacoes() : []].sort((a, b) => a.id < b.id ? -1 : 1);
const reais = () => {
  const m = new Map(); for (const x of [...todosP || [], ...meP || [], ...meusP || []]) if (x.dica && Date.now() - quando(x.em) >= DIA24) continue; else if (x.de == user.uid || !some(x) && (x.ve?.includes('todos') || amizades.get(x.de)?.status == 'aceita')) m.set(x.id, x);
  return [...m.values()];
};
// Dica com foto em um lugar: quem está lá diz se vale a pena. Vale 24 horas; depois o app de quem publicou apaga
let rascD = null;
const pertoG = x => minha && dist(x, minha) <= Math.max(150, x.raio || 0), dicaOk = x => ['sim', 'nao'].includes(x.dica) && typeof x.lug == 'string' && !improprio(x.lug), valeD = x => x.dica == 'sim' ? T('👍 Vale a pena') : T('👎 Não vale');
const dicasDe = l => noMapa().filter(x => dicaOk(x) && x.lug == l.nome.slice(0, 60) && dist(x.pt, l) < 300).sort((a, b) => quando(b.em) - quando(a.em));
const blocoDicas = l => { const ds = dicasDe(l); return [el('h3', { textContent: T('Dicas de hoje') }), ...ds.length ? ds.slice(0, 10).map(x => el('button', { id: 'vd' + x.id, className: 'linha', onclick: () => irPost(x.id) }, foto(autor(x)), el('span', {}, el('b', { textContent: valeD(x) }), el('small', { textContent: [x.texto, x.nome, ha(quando(x.em))].filter(Boolean).join(' · ') })))) : [p(T('Ninguém deu dica nas últimas 24 horas.'))], pertoG(l) ? botao('gdica', T('Dar uma dica com foto'), () => { const q = lugarG.q; ir('dica'); rascD = { ponto: l, q, vale: 'sim', texto: '' }; pintar() }, 'sec') : p(T('Quando estiver no lugar, você pode dar uma dica com foto.'))] };
const publicarDica = unica(async () => {
  const d = rascD; if (!d || d.vendo) return; const texto = junta(d.texto), f = d.foto, l = d.ponto; erro = !f ? T('Escolha uma foto do lugar.') : texto ? reprova(texto) : ''; if (!erro && !pertoG(l)) erro = T('Você precisa estar no lugar para dar a dica.'); if (erro) return;
  const r = F.doc(db, 'posts', topoId()), b = F.writeBatch(db);
  b.set(r, { ...regiao(l), pt: { lat: +l.lat.toFixed(5), lng: +l.lng.toFixed(5) }, dica: d.vale, lug: l.nome.slice(0, 60), de: user.uid, ...euPessoa(), texto, ve: ['todos'], em: F.serverTimestamp(), curtidas: [], n: 0, ur: '', denuncias: [], img: f.r });
  b.set(F.doc(r, 'midia', 'foto'), { d: f.d });
  try { await b.commit() } catch (e) { if (e.code != 'permission-denied') throw e; erro = T('As dicas ainda não foram liberadas. Tente mais tarde.'); return }
  avisar('mural', r.id); fotosP.set(r.id, f.url); rascD = null; irLugar(l.nome, d.q, l);
});
const publicarPost = unica(async () => {
  const texto = junta(rascP.texto), f = rascP.foto; if (rascP.vendo) return; erro = texto ? reprova(texto) : f ? '' : T('Escreva algo ou escolha uma foto.'); if (erro) return;
  const r = F.doc(db, 'posts', topoId()), b = F.writeBatch(db);
  const todos = rascP.para == 'todos', lugar = { ...todos && rascP.bairro !== false && minha ? regiao(minha) : {}, ...f && podeNoMapa() && rascP.mapa ? { pt: { lat: +minha.lat.toFixed(5), lng: +minha.lng.toFixed(5) } } : {} };
  b.set(r, { ...lugar, de: user.uid, ...euPessoa(), texto, ve: rascP.para == 'todos' ? ['todos'] : [user.uid, ...amigos()].slice(0, 500), em: F.serverTimestamp(), curtidas: [], n: 0, ur: '', denuncias: [], ...f ? { img: f.r } : {} });
  if (f) { b.set(F.doc(r, 'midia', 'foto'), { d: f.d }); fotosP.set(r.id, f.url) }
  await b.commit(); avisar('mural', r.id); rascP = { texto: '', para: rascP.para }; const c = $('ptxt'); if (c) c.value = '';
});
const escolherFoto = async (arq, eu = rascP) => {
  if (!arq || !eu) return; eu.foto = null; eu.vendo = true; erro = ''; pintar();
  try { const f = await preparar(arq, eu.inteira); if (await barrada(f.c)) erro = T('Essa foto parece imprópria e não pode ser publicada aqui.'); else eu.foto = { d: f.d, r: f.r, url: emUrl(f.d) } }
  catch (e) { console.warn(e); erro = e.message == 'imagem' ? T('Não consegui abrir essa imagem.') : T('Não consegui conferir a foto. Veja a internet e tente de novo.') }
  eu.vendo = false; pintar();
};
// Fotos do mural: cada uma é baixada só quando aparece na tela
const fotosP = new Map(), olhos = new IntersectionObserver(l => { for (const x of l) if (x.isIntersecting) { olhos.unobserve(x.target); baixarFoto(x.target.dataset.p, x.target.dataset.c) } }, { rootMargin: '300px' });
async function baixarFoto(id, conv) {
  if (fotosP.has(id)) return; fotosP.set(id, '');
  try { const d = (await F.getDoc(conv == 'placa' ? F.doc(db, 'placas', id, 'midia', 'foto') : conv ? F.doc(db, 'conversas', conv, 'fotos', id) : F.doc(db, 'posts', id, 'midia', 'foto'))).data()?.d; if (FOTO_OK.test(d || '')) fotosP.set(id, emUrl(d)) } catch (e) { console.warn(e); setTimeout(() => fotosP.delete(id), 30000) }
  pintar();
}
const quadro = (url, r, alt) => { const q = el('div', { className: 'quadro' }, ...url ? [el('img', { src: url, alt, decoding: 'sync' })] : []); q.style.aspectRatio = r; return q };
const fotoPost = x => { if (!(x.img > 0)) return []; const q = quadro(fotosP.get(x.id), Math.min(2, Math.max(.75, x.img)), T('Foto de ') + x.nome); if (!fotosP.has(x.id)) q.dataset.p = x.id; return [q] };
const apagarPost = (id, volta) => tentar(async () => { const r = F.doc(db, 'posts', id), b = F.writeBatch(db); b.delete(F.doc(r, 'midia', 'foto')); b.delete(r); await b.commit(); volta?.() });
const curtir = x => tentar(() => F.updateDoc(F.doc(db, 'posts', x.id), { curtidas: x.curtidas.includes(user.uid) ? F.arrayRemove(user.uid) : F.arrayUnion(user.uid) }));
// ---- Reações no mural e no Drop: um emoji por pessoa; a soma fica no próprio documento. As curtidas antigas contam como coração
const EMOJIS = { c: '❤️', f: '🔥', r: '😂', u: '😮', p: '👏', t: '😢' }, NOMES_E = { c: 'Amei', f: 'Fogo', r: 'Risada', u: 'Uau', p: 'Palmas', t: 'Triste' };
let temRea = false, provouR = '', pegaR = '', verR = '', quemR = null, minhasR = null, leuR = new Set();
const provaRea = () => { if (!temRea) F.getDoc(F.doc(db, 'versao', '20261231b')).then(() => { temRea = true; pintar() }, () => { }) }; // só aparecem quando as regras novas já valem
// 999, 1mil, 1.2mil, 100mil, 1.2mi: sempre para baixo, para nunca mostrar mais do que tem
const curto = n => { const f = (v, s) => (v < 100 ? Math.floor(v * 10 + 1e-6) / 10 : Math.floor(v)) + s; return n < 1000 ? String(n) : n < 1e6 ? f(n / 1000, EN ? 'K' : 'mil') : n < 1e9 ? f(n / 1e6, EN ? 'M' : 'mi') : f(n / 1e9, EN ? 'B' : 'bi') };
const somasR = x => Object.keys(EMOJIS).map(k => [k, Math.max(0, Math.floor(Number(x.rc?.[k])) || 0) + (k == 'c' ? x.curtidas?.length || 0 : 0)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
const totalR = x => somasR(x).reduce((s, [, n]) => s + n, 0);
const minhas = () => { if (minhasR?.uid != user.uid) { minhasR = { uid: user.uid, p: {} }; leuR = new Set(); try { minhasR.p = JSON.parse(guarda.get('lc_rea_' + user.uid)) || {} } catch { } } return minhasR.p };
const minhaR = x => x.curtidas?.includes(user.uid) ? 'c' : minhas()[x.id] || '';
const anotaR = (id, e) => { const p = minhas(); if ((p[id] || '') == e) return; delete p[id]; if (e) p[id] = e; const k = Object.keys(p); if (k.length > 300) delete p[k[0]]; marca('lc_rea_' + user.uid, JSON.stringify(p)) };
const lerMinhaR = async (onde, id) => { const e = (await F.getDoc(F.doc(db, onde, id, 'reacoes', user.uid))).data()?.e || ''; leuR.add(id); anotaR(id, e); return e };
const confereR = (onde, x) => { minhas(); if (temRea && !leuR.has(x.id)) { leuR.add(x.id); lerMinhaR(onde, x.id).then(pintar, e => console.warn(e)) } };
const reagir = (onde, x, e) => tentar(async () => {
  const mostrava = minhaR(x), t = F.doc(db, onde, x.id), r = F.doc(t, 'reacoes', user.uid), velho = x.curtidas?.includes(user.uid); pegaR = ''; reagiEm = Date.now();
  if (velho) await F.updateDoc(t, { curtidas: F.arrayRemove(user.uid) });
  const era = await lerMinhaR(onde, x.id), quer = mostrava == e ? '' : e; if (era == quer) return pintar();
  const b = F.writeBatch(db), muda = {}; if (era) muda['rc.' + era] = F.increment(-1); if (quer) muda['rc.' + quer] = F.increment(1);
  b.update(t, muda); quer ? b.set(r, { e: quer, em: F.serverTimestamp() }) : b.delete(r); anotaR(x.id, quer); try { await b.commit() } catch (z) { anotaR(x.id, era); throw z }
  if (verR == x.id) verQuemR(onde, x);
});
const verQuemR = async (onde, x) => { const id = x.id; verR = id; quemR = null; pintar(); try { const s = await F.getDocs(F.query(F.collection(db, onde, id, 'reacoes'), F.orderBy('em', 'desc'), F.limit(50))); if (verR != id) return; quemR = [...s.docs.map(d => [d.id, d.data().e]), ...(x.curtidas || []).slice(0, 50).map(u => [u, 'c'])]; pintar() } catch (e) { console.warn(e); if (verR == id) { verR = ''; pintar() } } };
const botaoR = (onde, x) => { const e = minhaR(x), b = botao('re' + x.id, '', () => { pegaR = pegaR == x.id ? '' : x.id; confereR(onde, x); pintar() }, 'acao' + (e ? ' reagi' : '')); if (e) b.textContent = EMOJIS[e]; else b.innerHTML = CORACAO; b.ariaLabel = T('Reagir'); b.setAttribute('aria-expanded', pegaR == x.id); return b };
const resumoR = (x, fn) => { const s = somasR(x), n = totalR(x); return !n ? [] : [Object.assign(botao('rs' + x.id, '', fn, 'acao somar'), { innerHTML: `<span>${s.slice(0, 3).map(([k]) => EMOJIS[k]).join('')}</span><b>${curto(n)}</b>`, ariaLabel: conta(curto(n), T('reação'), T('reações')) })] };
const pegarR = (onde, x) => pegaR != x.id ? [] : [el('div', { className: 'pega', role: 'group', ariaLabel: T('Reagir') }, ...Object.keys(EMOJIS).map(k => { const b = botao('e' + k + x.id, EMOJIS[k], reagir(onde, x, k), minhaR(x) == k ? 'meu' : ''); b.ariaLabel = T(NOMES_E[k]); b.setAttribute('aria-pressed', minhaR(x) == k); return b }))];
const listaR = x => { if (verR != x.id) return []; if (!quemR) return [p(T('Carregando…'))]; const s = somasR(x), g = quemR.filter(([u]) => amizades.get(u)?.status != 'bloqueada'); for (const [u] of g) if (u != user.uid) verPerfil(u);
  return [el('div', { className: 'quemr' }, el('div', { className: 'porr' }, ...s.map(([k, n]) => el('span', { textContent: `${EMOJIS[k]} ${curto(n)}` }))), ...g.map(([u, e]) => { const eu = u == user.uid; return el('button', { id: 'qr' + u, className: 'linha', onclick: () => eu ? ir('eu') : abrir(u) }, foto(eu ? euFoto() : quemE(u)), el('span', {}, el('b', { textContent: eu ? T('Você') : nomeDe(u) })), el('i', { className: 'er', textContent: EMOJIS[e] || '' })) }))] };
// Barra do Drop: reagir, quem reagiu e, na página da loja, as respostas
const barraDrop = a => { if (!temRea) return []; confereR('placas', a); const l = a.loja && tela == 'loja' ? [Object.assign(botao('rp' + a.id, '', () => { ir('placa'); aberta = a.id; pintar() }, 'acao'), { innerHTML: BALAO + `<b>${a.n ? curto(a.n) : ''}</b>`, ariaLabel: conta(curto(a.n), T('resposta'), T('respostas')) })] : []; return [...pegarR('placas', a), el('div', { className: 'acoes' }, botaoR('placas', a), ...resumoR(a, () => { if (verR == a.id) { verR = ''; pintar() } else verQuemR('placas', a) }), ...l), ...listaR(a)] };
function avisarRea(era, a) { if (!temRea || !era || !a || a.de != user.uid) return; const r = totalR(a) - totalR(era), n = a.n - era.n; if (r <= 0 && n <= 0 || cartaoM?.[0]?.drop) return; if (n <= 0 && minhaR(a) && r == 1 && Date.now() - reagiEm < 5000) return; mostrarCartao([{ rea: a.id, em: Date.now(), r, n }]) }
let reagiEm = 0;
const comentar = tentar(async () => {
  const texto = junta(rascF); if (!texto) return; erro = reprova(texto); if (erro) return;
  const t = F.doc(db, 'posts', postA), r = F.doc(F.collection(t, 'comentarios')), b = F.writeBatch(db); rascF = '';
  b.set(r, { de: user.uid, nome: perfil.nome, texto, em: F.serverTimestamp(), denuncias: [] }); b.update(t, { n: F.increment(1), ur: r.id });
  try { await b.commit() } catch (e) { rascF = texto; throw e }
});
let voltaM = null, postDe = ''; // de onde o mural da pessoa e a publicação foram abertos
const irMural = q => { voltaM = volta; ir('muralde'); muralA = q; pintar() };
const saiPost = () => ir(['muralde', ''].includes(postDe) ? postDe : 'mural');
const irPost = id => { postDe = tela; ir('post'); postA = id; pintar() };
const autor = x => ({ nome: x.nome, cor: /^#[0-9a-f]{6}$/i.test(x.cor) ? x.cor : CORES[3], foto: FOTO.test(x.foto || '') ? x.foto : '', disc: x.disc });
// Novidades nas minhas publicações: compara com o que já vi neste aparelho
let vistos = null;
const lerVistos = () => { if (vistos?.uid != user.uid) { vistos = { uid: user.uid, p: {} }; try { vistos.p = JSON.parse(guarda.get('lc_vistos_' + user.uid)) || {} } catch { } } return vistos.p };
const novasEm = x => { const [c, n] = lerVistos()[x.id] || [0, 0], cs = totalR(x) - (minhaR(x) ? 1 : 0); return [Math.max(0, cs - c), Math.max(0, x.n - n)] };
const novidades = () => (meusP || []).map(x => [x, ...novasEm(x)]).filter(([, a, b]) => a || b);
function verPost(x) { if (x?.de != user.uid) return; const v = lerVistos(), a = [totalR(x) - (minhaR(x) ? 1 : 0), x.n]; if (v[x.id]?.join() != a.join()) { v[x.id] = a; const vivos = new Set((meusP || []).map(p => p.id)); for (const k in v) if (!vivos.has(k)) delete v[k]; marca('lc_vistos_' + user.uid, JSON.stringify(v)) } }
const seloIA = () => el('i', { className: 'ia', textContent: T('IA') });
const camera = () => { const s = el('span'); s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4ZM12 16.500a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600Z"/></svg>'; return s };
const cartaoIA = x => { const m = morador(x.ia); return el('article', { className: 'post' }, el('button', { id: 'pa' + x.id, className: 'linha', onclick: () => irIA(m.id) }, foto(m), el('span', {}, el('b', {}, m.nome, seloIA()), el('small', { textContent: ha(x.em) + T(' · personagem de teste') }))), el('p', { className: 'dito', textContent: x.texto }), ...x.cena ? [quadro(cena(x.cena, m.foto), 1, T('Ilustração publicada por ') + m.nome)] : []) };
function cartao(x, inteiro) {
  if (x.ia) return cartaoIA(x);
  const meu = x.de == user.uid, curti = x.curtidas.includes(user.uid), so = !x.ve.includes('todos');
  const c = botao('cu' + x.id, '', curtir(x), 'acao' + (curti ? ' curti' : '')); c.innerHTML = CORACAO; c.append(x.curtidas.length ? curto(x.curtidas.length) : ''); c.ariaLabel = `${curti ? T('Descurtir') : T('Curtir')}, ${conta(x.curtidas.length, T('curtida'), T('curtidas'))}`; c.setAttribute('aria-pressed', curti);
  const m = botao('cm' + x.id, '', () => irPost(x.id), 'acao'); m.innerHTML = BALAO; m.append(x.n ? curto(x.n) : ''); if (inteiro) confereR('posts', x); m.ariaLabel = conta(x.n, T('comentário'), T('comentários'));
  return el('article', { className: 'post' }, el('button', { id: 'pa' + x.id, className: 'linha', onclick: () => meu ? ir('eu') : abrir(x.de) }, foto(autor(x)), el('span', {}, el('b', { textContent: meu ? T('Você') : x.nome }), el('small', { textContent: ha(quando(x.em)) + (so ? T(' · só amigos') : '') }))),
    ...dicaOk(x) ? [el('b', { className: 'vale', textContent: x.lug + ' · ' + valeD(x) })] : [], ...!x.texto ? [] : [inteiro ? el('p', { className: 'dito', textContent: x.texto }) : el('button', { id: 'pt' + x.id, className: 'dito', textContent: x.texto, onclick: () => irPost(x.id) })], ...fotoPost(x), ...temRea ? pegarR('posts', x) : [], el('div', { className: 'acoes' }, ...temRea ? [botaoR('posts', x), ...resumoR(x, () => { if (inteiro && verR == x.id) { verR = ''; return pintar() } if (!inteiro) irPost(x.id); verQuemR('posts', x) })] : [c], m, ...meu ? [] : [Object.assign(bandeira('dn' + x.id, { tipo: 'mural', cam: ['posts', x.id], chave: x.id, x, de: x.de, quem: x.nome, txt: x.texto, img: x.img, depois: tela == 'post' ? saiPost : null }), { className: 'acao den' })]), ...inteiro && temRea ? listaR(x) : []);
}

// ---- Moradores de IA: personagens calculados no aparelho, sempre com selo
const iaLigada = () => MORADORES.length > 0 && guarda.get('lc_ia') != 'nao', pinosIA = {}; let iaA = null, iaTxt = '';
// Amizade com os moradores: fica neste aparelho; o pedido é aceito quando o morador está acordado
let muralA = null, secP = ''; // mural aberto e botão escolhido no perfil
let iaPed = null, avEd = null, avParte = 'pele';
// Fase de teste: em aparelho novo, os 10 primeiros moradores já começam como amigos
const iaDeInicio = () => Object.fromEntries(MORADORES.slice(0, 10).map(m => [m.id, { t: 0, ok: true }]));
const iaPedidos = () => { if (iaPed?.uid != user.uid) { iaPed = { uid: user.uid, p: iaDeInicio() }; try { iaPed.p = JSON.parse(guarda.get('lc_iaamigos_' + user.uid)) || iaPed.p } catch { } } return iaPed.p };
const iaStatus = id => { const p = iaPedidos(), v = p[id]; if (!v) return ''; if (v.ok) return 'amigo'; if (aceitou(morador(id), v.t)) { v.ok = true; guarda.set('lc_iaamigos_' + user.uid, JSON.stringify(p)); return 'amigo' } return 'pedido' };
const iaPedir = (id, quero) => () => { const p = iaPedidos(); if (quero) p[id] = { t: Date.now() }; else delete p[id]; guarda.set('lc_iaamigos_' + user.uid, JSON.stringify(p)); certeza = null; moverIA(); pintar() };
const irIA = id => { const v = ABAS[tela] ? [tela, comA, topA, postA, convA] : tela == 'ia' ? volta : null; if (iaA != id) secP = ''; iaA = id; ir('ia'); volta = v; livre = true; pintar(); seguirIA(true) };
function seguirIA(perto) { const a = iaAgora(morador(iaA)); mapa.setView([a.lat, a.lng], perto ? Math.max(mapa.getZoom(), 17) : mapa.getZoom(), { animate: false }); desviar(20) }
function moverIA() {
  if (document.hidden) return; const liga = user && temNome() && iaLigada(); let txt = '';
  for (const m of MORADORES) {
    if (!liga) { pinosIA[m.id]?.remove(); delete pinosIA[m.id]; continue }
    const a = iaAgora(m), am = iaStatus(m.id) == 'amigo'; txt += am; if (!am && !noRaio(a) && !(tela == 'ia' && iaA == m.id)) { pinosIA[m.id]?.remove(); delete pinosIA[m.id]; txt += a.faz; continue }
    const dorme = a.faz.startsWith('Dormindo'); txt += a.faz; let k = pinosIA[m.id];
    if (!k) {
      const caixa = el('div', { className: 'morador' }, foto(m), el('span', {}, m.nome, seloIA()));
      k = pinosIA[m.id] = L.marker([a.lat, a.lng], { icon: L.divIcon({ className: 'pino', html: caixa, iconSize: [110, 72], iconAnchor: [55, 24] }), alt: m.nome + T(', personagem de IA'), zIndexOffset: -200 }).addTo(mapa).on('click', () => irIA(m.id));
    }
    k.setLatLng([a.lat, a.lng]); const c = k.getElement()?.firstChild; if (c) { c.classList.toggle('dorme', dorme); c.classList.toggle('on', !dorme); c.classList.toggle('anda', a.andando); c.classList.toggle('amigo', am) }
    if (tela == 'ia' && iaA == m.id && a.andando) seguirIA();
  }
  agrupar(); if (txt != iaTxt) { iaTxt = txt; if (['ia', 'gente'].includes(tela)) pintar() }
}
const horaDe = ms => new Date(ms - 10800000).toISOString().slice(11, 16);
const linhaIA = (id, sub) => { const m = morador(id); return el('button', { id: 'ia' + id, className: 'linha' + (iaStatus(id) == 'amigo' ? ' am' : ''), onclick: () => irIA(id) }, foto(m), el('span', {}, el('b', {}, m.nome, seloIA()), el('small', { textContent: sub || (iaStatus(id) == 'amigo' ? TD(iaAgora(m).faz) : iaStatus(id) == 'pedido' ? T('Pedido enviado') : m.oficio) }))) };

// ---- Notificações. Quem age pede ao servidor para avisar; o servidor confere e escolhe quem recebe. Se falhar, o app segue igual
const AVISOS = String(cfg?.avisos || '').replace(/\/$/, ''), TIPOS_N = [['msg', T('Mensagens')], ['pedido', T('Pedidos de amizade')], ['casa', T('Chegadas em casa')], ['drop', T('Drops dos amigos')], ['status', T('Status dos amigos')], ['mural', T('Publicações dos amigos no mural')], ['perto', T('Gente nova perto de mim')]], querK = k => k == 'perto' ? querN()[k] === true : querN()[k] !== false;
let ligandoN = false, permN = null, tokenN = '', toqueN = toqueC && { tipo: toqueC[1], de: toqueC[2], em: Date.now() }, pediuN = '', falhaN = '', perguntouN = false;
// No navegador só funciona depois que a pessoa liga, em cada aparelho
const ligadaN = () => NATIVO || !!user && guarda.get('lc_notif_web') == user.uid;
async function falarServidor(rota, dados, corpo) {
  if (!AVISOS || !user) return 0; const t = await user.getIdToken(), url = AVISOS + rota;
  const r = NATIVO ? await pedidoHttp(url, t, dados) : await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + t }, body: JSON.stringify(dados), keepalive: true });
  if (!corpo) return r.status; let c = {}; try { c = NATIVO ? typeof r.data == 'string' ? JSON.parse(r.data) : r.data : await r.json() } catch { } return [r.status, c?.erro || '', c];
}
const avisar = (tipo, para) => falarServidor('/avisar', { tipo, ...para ? { para } : {} }).catch(e => console.warn(e));
const querN = () => { try { return JSON.parse(guarda.get('lc_notif_' + user.uid)) || {} } catch { return {} } };
async function ligarNotif(pedir) {
  if (!AVISOS || !user || !temNome() || ligandoN || semAvisos() || !pedir && !ligadaN()) return; ligandoN = true; falhaN = ''; const u = user.uid; let q;
  try {
    permN = await podeAvisar(pedir); if (!permN || user?.uid != u) return; tokenN = await aparelhoAvisos(cfg, guarda.get('lc_som') == '1'); q = JSON.stringify(querN()); const k = [u, tokenN, LINGUA, q, temGota(), new Date().toDateString()].join();
    if (guarda.get('lc_notif_ok') != k) { if (!tokenN) throw Error('sem token'); const [r, , c] = await falarServidor('/ligar', { token: tokenN, lingua: LINGUA, quer: JSON.parse(q), ...temGota() ? { som: true } : {} }, true); if (r != 200) throw Error('servidor ' + r); guarda.set('lc_notif_ok', k); if (c?.som && temGota() && guarda.get('lc_som') != '1') { guarda.set('lc_som', '1'); await aparelhoAvisos(cfg, true) } }
    if (!NATIVO) guarda.set('lc_notif_web', u);
  } catch (e) { console.warn(e); falhaN = String(e?.code || e?.message || e || '?').slice(0, 90) } finally { ligandoN = false; pintar(); if (q && user?.uid == u && JSON.stringify(querN()) != q) ligarNotif() } // mudou uma chave no meio do envio
}
const mudarN = k => e => { const q = querN(); q[k] = e.target.checked; guarda.set('lc_notif_' + user.uid, JSON.stringify(q)); ligarNotif() };
async function desligarNotif(tudo) {
  if (!AVISOS || !ligadaN() && !tudo) return; await Promise.race([falarServidor('/desligar', tudo ? { tudo } : { token: tokenN }).catch(() => { }), new Promise(ok => setTimeout(ok, 4000))]);
  if (ligadaN()) { guarda.set('lc_notif_ok', null); tokenN = pediuN = ''; await esquecerAvisos() }
}
// Aviso de teste: mostra o motivo se o servidor ou o Google recusarem
let testeN = null;
async function testarN() {
  if (testeN == 'indo') return; testeN = 'indo'; pintar();
  try { if (!tokenN) await ligarNotif(true); if (!tokenN) throw Error(falhaN || 'sem token'); const [s, e] = await falarServidor('/teste', { token: tokenN }, true); testeN = s == 200 ? 'ok' : s == 404 ? T('O servidor ainda não tem o teste.') : s == 429 ? T('Espere 15 segundos e tente de novo.') : T('Código: ') + (e || s) } catch (e) { testeN = T('Código: ') + String(e?.message || e).slice(0, 90) } pintar();
}
const blocoTeste = () => [botao('nteste', testeN == 'indo' ? T('Enviando…') : T('Enviar um aviso de teste'), testarN, 'sec'), ...testeN && testeN != 'indo' ? [p(testeN == 'ok' ? T('O aviso chega em 8 segundos, com o LiveCity aberto ou fechado.') : testeN, testeN == 'ok' ? '' : 'erro')] : []];
const pararN = tentar(async () => { await desligarNotif(); pediuN = user.uid; guarda.set('lc_notif_web', null); pintar() });
const erroNotif = () => falhaN ? [p(T('Não deu para ligar agora. Confira a internet e tente de novo.'), 'erro'), p(T('Código: ') + falhaN)] : [];
// Ao abrir, pergunta uma vez se a pessoa quer os avisos. "Agora não" vale por 3 dias
const faltaN = () => AVISOS && !semAvisos() && !ligandoN && (NATIVO ? permN === false : Notification.permission != 'denied' && !!telaNotifWeb());
const aceitarN = async () => { const x = ligarNotif(true); pintar(); await x; if (tela == 'pedirnotif' && !falhaN) ir(faltaN() || !NATIVO && Notification.permission == 'denied' ? 'notif' : '') };
// No navegador: o que falta para ligar neste aparelho
function telaNotifWeb() {
  const s = semAvisos(), ap = /iPhone|iPad/.test(navigator.userAgent);
  if (s) return [p(s == 'instalar' ? T('No iPhone, as notificações funcionam no app do LiveCity. Baixe na App Store.') : T('Este navegador não recebe notificações. Tente pelo Chrome, Edge, Firefox ou Safari atualizado.'))];
  if (Notification.permission == 'denied') return [p(ap ? T('As notificações estão bloqueadas. Libere em Ajustes > Notificações > LiveCity.') : T('As notificações estão bloqueadas neste navegador. Clique no ícone ao lado do endereço do site, permita as notificações e recarregue a página.'))];
  if (ligadaN() && Notification.permission == 'granted') return null;
  return [p(T('Receba o SOS da família, mensagens, pedidos de amizade, chegadas em casa e Drops dos amigos neste aparelho.')), ...erroNotif(), Object.assign(botao('nligar', ligandoN ? T('Ligando…') : T('Ligar notificações'), () => { ligarNotif(true); pintar() }), { disabled: ligandoN })];
}
// Tocar na notificação abre o assunto, assim que os dados da conta chegam
const fimToque = () => { toqueN = null; guarda.set('lc_toque', null) }, tocou = d => { toqueN = { tipo: String(d.tipo), de: String(d.de || ''), em: Date.now() }; guarda.set('lc_toque', JSON.stringify(toqueN)); abrirToque() }; // guardado: se o app recarregar no meio, o toque não se perde
if (NATIVO && !toqueN) try { toqueN = JSON.parse(guarda.get('lc_toque') || 'null') } catch { }
function abrirToque() {
  const t = toqueN; if (!t || !user || !temNome() || pede() || Date.now() - t.em > 60000) return; const a = amizades.get(t.de); if (t.tipo == 'virada') { if (!cad?.nasc) return; fimToque(); return ir(virAgora() ? 'lugares' : 'rubis') } if (t.tipo == 'cupom') { if (lojas.has(t.de)) { fimToque(); irLoja(t.de) } return } if (t.tipo == 'pedido' ? !a : t.tipo == 'membro' ? !cad?.nasc : t.tipo == 'perto' ? !pessoa(t.de) : t.tipo == 'msg' ? !falaCom(t.de) : a?.status != 'aceita' || t.tipo == 'sos' && !sosDe(t.de) || t.tipo == 'drop' && !leuP || t.tipo == 'mural' && !(todosP && meP)) return;
  fimToque(); if (t.tipo == 'membro') return void (souCriador() ? abrirPainel() : 0); const dT = t.tipo == 'drop' && dropsNovos().find(a => a.de == t.de), mT = t.tipo == 'mural' && muralNovos().find(x => x.de == t.de); if (dT) marca('lc_dropv_' + user.uid, dT.em); if (mT) marca('lc_murv_' + user.uid, quando(mT.em)); if (t.tipo == 'status') verStatus(statusNovos().filter(u => u == t.de));
  t.tipo == 'msg' ? irConv(t.de) : t.tipo == 'pedido' ? ir('avisos') : t.tipo == 'sos' ? verSos(t.de) : t.tipo == 'drop' && dropsAmigos().some(a => a.de == t.de) ? abrirPlaca(dropsAmigos().find(a => a.de == t.de).id) : t.tipo == 'mural' && muralAmigos().some(x => x.de == t.de) ? irPost(muralAmigos().find(x => x.de == t.de).id) : abrir(t.de);
}

// ---- Ajustes que o Android exige para avisar com o app fechado. O app pede e abre a tela; quem confirma é a pessoa
let cel = null, perguntouC = false;
async function verCelular() { if (!NATIVO) return; try { cel = await celular('estado') } catch { cel = null } pintar() }
const inicioOk = () => !cel?.xiaomi || cel.inicio == 'sim' || !cel.inicio && guarda.get('lc_inicio') == 'sim', faltaC = () => !!cel && !(cel.bateria && inicioOk());
const blocoCelular = () => cel ? [el('div', { className: 'bloco' }, ...[['cbat', T('Funcionar com a tela apagada'), cel.bateria, T('Toque e escolha Permitir'), 'pedirBateria', 'celular'], ...cel.xiaomi ? [['cini', T('Início automático'), inicioOk(), T('Toque e ligue o LiveCity na lista'), 'abrirInicio', 'relogio']] : []].map(([id, t, ok, sub, m, ic]) => opcao(id, t, ok ? T('✓ Feito') : sub, () => { if (m == 'abrirInicio') guarda.set('lc_inicio', 'sim'); celular(m).catch(falha) }, ic)))] : [];
if (NATIVO) document.addEventListener('visibilitychange', () => { if (!document.hidden) verCelular() });

// ---- Atualização do app instalado: procura ao abrir e ao voltar, e troca sozinho quando a pessoa volta para o mapa
let versao = null, vendoV = false, viuV = 0, escondeuV = 0;
async function verVersao() {
  if (!NATIVO || vendoV || versao?.tipo == 'pronta') return; vendoV = true; viuV = Date.now(); pintar();
  try { versao = await buscarVersao(); if (versao.tipo != 'atual') mostrarCartao([{ versao: versao.v }]) } catch (e) { console.warn(e); versao = { tipo: 'erro', v: versao?.v || (await montagem().catch(() => 0))?.v } } finally { vendoV = false; pintar() }
}
const atualizar = () => versao?.tipo == 'pronta' ? reabrir().catch(falha) : versao?.tipo == 'apk' ? baixarApp() : verVersao();
if (NATIVO) document.addEventListener('visibilitychange', () => {
  if (document.hidden) { escondeuV = Date.now(); return } if (versao?.tipo == 'pronta' && !tela && Date.now() - escondeuV > 30000) return void setTimeout(() => { if (!tela && !toqueN && !document.hidden) atualizar() }, 2000); /* espera: quem voltou tocando em um aviso vai para o assunto dele */ if (Date.now() - viuV > 18e5) verVersao();
});

// ---- Conversas entre amigos
const convDe = u => convs?.find(c => c.id == idPar(u));
// Boas-vindas do criador: aparece em Conversas para quem chega. Só com o criador dá para conversar sem amizade
const BOAS = 'Oi! Eu criei o LiveCity e você é uma das primeiras pessoas aqui. Obrigado! O que você achou? Teve algo confuso? Pode me responder por aqui.';
let boas, criandoB = false, rascB = null; // undefined: não leu; null: ainda não existe
async function lerBoas() { const u = user.uid; try { const d = await F.getDoc(F.doc(db, 'boasvindas', 'unico')); if (user?.uid != u) return; const x = d.data(); boas = x ? { uid: String(x.uid), texto: String(x.texto).slice(0, 400) } : null; if (boas && boas.uid != u) verPerfil(boas.uid); pintar() } catch (e) { console.warn(e) } } // regras antigas recusam
const salvarBoas = async t => { await F.setDoc(F.doc(db, 'boasvindas', 'unico'), { uid: user.uid, texto: t, em: F.serverTimestamp() }); boas = { uid: user.uid, texto: t } };
const criarBoas = () => { if (boas !== null || criandoB) return; criandoB = true; salvarBoas(BOAS).catch(e => console.warn(e)) };
const falaCom = u => { const s = amizades.get(u)?.status; return s == 'aceita' || s != 'bloqueada' && !!boas && u != user?.uid && (u == boas.uid || user?.uid == boas.uid) };
function temBoas() {
  if (!boas || !user || !convs || carregando || boas.uid == user.uid || !falaCom(boas.uid)) return false; if (guarda.get('lc_boas') == user.uid) return true;
  if (convDe(boas.uid) || amizades.get(boas.uid)?.status == 'aceita') return false; guarda.set('lc_boas', user.uid); return true;
}
const boasNova = () => temBoas() && guarda.get('lc_boasv') != user.uid;
const comQuem = () => [...new Set([...amigos(), ...(convs || []).map(c => c.membros.find(m => m != user.uid)).filter(falaCom), ...temBoas() ? [boas.uid] : []])];
const naoLida = c => c && c.de != user.uid && quando(c.ult) > (c.lida?.[user.uid] ? quando(c.lida[user.uid]) : 0) && falaCom(c.membros.find(m => m != user.uid));
// Fixar e arquivar, como no WhatsApp. Fica junto do que já foi visto ('@' e a pessoa), porque isso já acompanha a conta em todos os aparelhos; vale a última mudança
const lugarC = u => (user && stVistos()['@' + u]?.[0]) || '', fixada = u => lugarC(u) == 'f', arquivada = u => lugarC(u) == 'a';
const porLugar = (u, x) => { menuV = ''; if (x == 'f' && comQuem().filter(fixada).length >= 3) { erro = T('Dá para fixar até 3 conversas.'); return pintar() } marca('lc_stv_' + user.uid, JSON.stringify({ ...stVistos(), ['@' + u]: [x, Date.now()] })); pintar() };
const acoesConv = u => [...arquivada(u) ? [] : [['cvfix', fixada(u) ? T('Desafixar') : T('Fixar'), fixada(u) ? '' : 'f', 'fixar']], ['cvarq', arquivada(u) ? T('Desarquivar') : T('Arquivar'), arquivada(u) ? '' : 'a', 'arquivar']].map(([id, t, x, ic]) => { const b = el('button', { id: id + u, className: 'acao ' + id }, icone(ic), el('span', { textContent: t })); b.onclick = () => porLugar(u, x); return b });
const TRES_P = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3.200"/></svg>';
// Como no WhatsApp: arrastar a conversa para o lado (ou segurar) puxa Fixar e Arquivar da direita; a foto e o nome continuam à vista. No computador, os três pontinhos
let menuV = '', seguraT = 0, segurou = false, puxa = null;
const abrirAcoes = u => { menuV = u; for (const d of document.querySelectorAll('.convl')) { d.classList.toggle('aberta', d.dataset.u == u); d.classList.remove('puxando'); d.children[1].style.transform = '' } };
const linhaConv = (u, b) => {
  const d = el('div', { className: 'convl' + (menuV == u ? ' aberta' : '') }, b, el('div', { className: 'acoes' }, ...acoesConv(u)), redondo(TRES_P, 'cvm' + u, T('Mais opções'), () => abrirAcoes(menuV == u ? '' : u))); d.dataset.u = u;
  b.addEventListener('pointerdown', e => { segurou = false; clearTimeout(seguraT); if (e.button) return; puxa = { d, u, x: e.clientX, y: e.clientY, de: menuV == u ? -d.children[1].offsetWidth : 0, v: 0 }; seguraT = setTimeout(() => { if (!puxa || puxa.v) return; segurou = true; puxa = null; navigator.vibrate?.(12); abrirAcoes(u) }, 450) });
  b.addEventListener('contextmenu', e => { e.preventDefault(); if (!segurou) { clearTimeout(seguraT); abrirAcoes(u) } }); return d;
};
addEventListener('pointermove', e => {
  if (!puxa) return; const dx = e.clientX - puxa.x, dy = e.clientY - puxa.y;
  if (!puxa.v) { if (Math.hypot(dx, dy) < 10) return; clearTimeout(seguraT); if (Math.abs(dx) < Math.abs(dy)) return void (puxa = null); segurou = true; puxa.d.classList.add('puxando') }
  const a = puxa.d.children[1]; puxa.v = Math.max(-a.offsetWidth, Math.min(0, puxa.de + dx)) || -.1; a.style.transform = `translateX(${a.offsetWidth + puxa.v}px)`;
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { clearTimeout(seguraT); const q = puxa; puxa = null; if (q?.v) abrirAcoes(q.v < (q.de ? -100 : -44) ? q.u : '') });
addEventListener('pointerdown', e => { if (!menuV || e.target.closest('.acao, .convl .x, #cmais')) return; const l = e.target.closest('.convl'); if (l?.dataset.u == menuV) return; tela == 'conversa' ? (menuV = '', $('cmenuv')?.remove()) : abrirAcoes('') });
const naoLidas = () => (convs || []).filter(c => naoLida(c) && !arquivada(c.membros.find(m => m != user.uid))).length + (boasNova() ? 1 : 0);
// Como no WhatsApp: relógio enquanto sai, um ✓ quando chegou ao servidor e dois ✓ azuis quando a pessoa abriu a conversa. Vale para todos, sem opção de esconder
const visto = k => { const s = el('i', { className: 'visto ' + k, title: { indo: T('Enviando'), enviada: T('Enviada'), lida: T('Lida') }[k] }); s.setAttribute('role', 'img'); s.ariaLabel = s.title; s.innerHTML = `<svg viewBox="0 0 22 16" aria-hidden="true"><path d="${{ indo: 'M11 2.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11ZM11 5v3.200l2 1.300', enviada: 'M5.500 8.500l3.500 3.500 7.500-8', lida: 'M1.500 8.500 5 12l7.500-8M9.500 11l1 1 8-8' }[k]}"/></svg>`; return s };
const irConv = u => { ir('conversa'); convA = u; pintar(); if (pc()) $('ftxt')?.focus({ preventScroll: true }) };
const enviarMsg = tentar(async () => {
  const texto = rascF.trim().slice(0, 500), eu = rascI, f = eu?.foto || eu?.capa, u = convA; if (eu?.vendo || eu?.indo || !texto && !f) return;
  if (eu?.video) {
    eu.indo = true; let v; const anda = comprimir(eu.video, x => { const s = $('vprog'); if (s) s.textContent = T`Preparando o vídeo… ${Math.round(x * 100)}%` }, () => rascI == eu); rascF = ''; pararDigita(); pintar(); // o toque precisa valer para o som: nada de espera antes de comprimir
    try { v = await anda; const s = $('vprog'); if (s) s.textContent = T('Enviando o vídeo…'); await mandarMsg(u, texto, f, v); eu.video.fecha(); if (rascI == eu) rascI = null }
    catch (e) { console.warn(e); if (rascI != eu) { eu.video.fecha(); return } eu.indo = false; rascF ||= texto; erro = e.code == 'permission-denied' ? T('Os vídeos ainda não foram liberados. Tente mais tarde.') : e.message == 'grande' ? T('Esse vídeo ficou grande demais. Tente um mais curto.') : T('Não consegui enviar o vídeo. Tente de novo.') }
    return;
  } rascF = ''; rascI = null; pararDigita(); if (f) pintar();
  try { await mandarMsg(convA, texto, f) } catch (e) { rascF = texto; rascI = eu; if (f && e.code == 'permission-denied') { erro = T('As fotos na conversa ainda não foram liberadas. Tente mais tarde.'); return } throw e }
});
// Foto na conversa: escolhida, tirada na hora, colada (Ctrl+V) ou arrastada no computador. Só os dois da conversa conseguem ler
let rascI = null;
const SO_VIDEO = '🎬', SO_FOTO = '📷'; // texto de uma foto sem legenda; é o que versões antigas do app mostram
const fotoConv = arq => { if (tela != 'conversa' || !falaCom(convA) || !arq) return; rascI = { inteira: true }; escolherFoto(arq, rascI); if (pc()) $('ftxt')?.focus({ preventScroll: true }) };
const pegador = (camera, aceita = 'image/*', id = camera ? 'cfcam' : 'cfgal') => { const i = el('input', { type: 'file', accept: aceita, hidden: true, id }); if (camera) i.setAttribute('capture', 'environment'); i.onchange = () => { const a = i.files[0]; (a?.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(a?.name) ? videoConv : fotoConv)(a); i.value = '' }; document.body.append(i); return i };
const daGaleria = pegador(false, 'image/*,video/*'), daFilmadora = pegador(true, 'video/*', 'cfvid'), daCamera = pegador(true), ANDROID = /Android/i.test(navigator.userAgent); // no iPhone a própria janela já oferece a câmera
const imagemDe = d => [...d?.files || []].find(a => /^(image|video)\//.test(a.type)), mandaArq = a => (a.type.startsWith('video/') ? videoConv : fotoConv)(a);
addEventListener('paste', e => { const a = tela == 'conversa' && imagemDe(e.clipboardData); if (!a || e.clipboardData.getData('text/plain')) return; e.preventDefault(); mandaArq(a) });
const arrasta = e => tela == 'conversa' && e.dataTransfer?.types.includes('Files');
addEventListener('dragover', e => { if (!arrasta(e)) return; e.preventDefault(); $('folha').classList.add('solta') });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('folha').classList.remove('solta') });
addEventListener('drop', e => { $('folha').classList.remove('solta'); if (!arrasta(e)) return; e.preventDefault(); const a = imagemDe(e.dataTransfer); if (a) mandaArq(a); else { erro = T('Aqui dá para enviar só fotos e vídeos.'); pintar() } });
const ampliar = url => { const d = el('dialog', { className: 'ampla', ariaLabel: T('Foto') }, el('img', { src: url, alt: T('Foto') }), redondo(SVG_X, 'afecha', T('Fechar'), () => {})); d.onclick = () => d.close(); d.onkeydown = e => e.stopPropagation(); d.onclose = () => d.remove(); document.body.append(d); d.showModal() };
const fotoClique = (id, chave, img, onde, larg, video) => { const r = Math.min(4, Math.max(.25, img)), url = fotosP.get(chave), b = el('button', { id, className: 'fotoc', ariaLabel: video ? T('Ver vídeo') : T('Ampliar foto'), onclick: video || (() => url && ampliar(url)) }, ...url ? [el('img', { src: url, alt: video ? T('Vídeo') : T('Foto'), decoding: 'sync' })] : []); b.style.aspectRatio = r; b.style.width = Math.round(Math.min(larg, 320 * r)) + 'px'; if (!fotosP.has(chave)) { b.dataset.p = chave; b.dataset.c = onde } return b };
const segundos = s => '0:' + String(Math.max(1, Math.round(s))).padStart(2, '0');
const fotoMsg = m => { if (!(m.img > 0)) return []; const b = fotoClique('fm' + m.id, m.id, m.img, idPar(convA), 260, m.vid && (() => verVideo(m))); if (m.vid) { b.classList.add('video'); b.append(el('i', {}), el('small', { textContent: segundos(m.dur) })) } return [b] };
// O vídeo só é baixado quando a pessoa toca
const videosP = new Map();
async function verVideo(m) {
  const id = idPar(convA), v = el('video', { controls: true, autoplay: true, loop: true, poster: fotosP.get(m.id) || '' }), aviso = p(T('Carregando o vídeo…')); v.setAttribute('playsinline', '');
  const d = el('dialog', { className: 'ampla filme', ariaLabel: T('Vídeo') }, v, aviso, redondo(SVG_X, 'afecha', T('Fechar'), () => d.close())); d.onkeydown = e => e.stopPropagation(); d.onclose = () => { v.pause(); d.remove() }; document.body.append(d); d.showModal();
  try {
    if (!videosP.has(m.id)) { const l = await Promise.all(Array.from({ length: m.vid }, (_, i) => F.getDoc(F.doc(db, 'conversas', id, 'videos', m.id + '_' + (i + 1))))); videosP.set(m.id, juntar(l.map(x => x.data().d), l[0].data().t)) }
    v.onerror = () => { aviso.textContent = T('Este aparelho não conseguiu abrir o vídeo.'); aviso.hidden = false }; v.onloadeddata = () => { aviso.hidden = true }; v.src = videosP.get(m.id); v.play().catch(() => { v.muted = true; v.play().catch(() => { }) });
  } catch (e) { console.warn(e); aviso.textContent = T('Não consegui baixar o vídeo. Veja a internet e tente de novo.') }
}
const videoConv = async arq => {
  if (tela != 'conversa' || !falaCom(convA) || !arq) return; if (!podeVideo()) { erro = T('Atualize o celular ou o navegador para enviar vídeos.'); return pintar() }
  const eu = rascI = { vendo: 'video' }; erro = ''; pintar(); let a;
  try { a = await abrirVideo(arq); for (const c of a.quadros) if (await barrada(c)) throw Error('barrado'); const c = a.quadros[0], b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .9)), f = await preparar(b, true); if (rascI != eu) return a.fecha(); eu.video = a; eu.capa = { d: f.d, r: f.r, url: emUrl(f.d) } }
  catch (e) { console.warn(e); a?.fecha(); if (rascI != eu) return; rascI = null; erro = e.message == 'barrado' ? T('Esse vídeo parece impróprio e não pode ser enviado aqui.') : e.message == 'video' ? T('Não consegui abrir esse vídeo.') : T('Não consegui conferir o vídeo. Veja a internet e tente de novo.') }
  eu.vendo = false; pintar();
};
const apagarMsg = m => m.img ? tentar(async () => { const c = F.doc(db, 'conversas', idPar(convA)), b = F.writeBatch(db); for (let i = 1; i <= (m.vid || 0); i++) b.delete(F.doc(c, 'videos', m.id + '_' + i)); b.delete(F.doc(c, 'fotos', m.id)); b.delete(F.doc(c, 'msgs', m.id)); await b.commit() }) : apagarEm(['conversas', idPar(convA), 'msgs', m.id]);
function escreverConversa() {
  const f = escrever(T('Mensagem'), 500, enviarMsg), i = rascI, b = botao('cfoto', '', () => { if (ANDROID) { rascI = i?.escolha ? null : { escolha: true }; pintar() } else daGaleria.click() }, 'camera'); b.type = 'button'; b.append(camera()); b.ariaLabel = b.title = T('Enviar foto ou vídeo'); f.classList.add('comfoto'); f.prepend(b);
  const linha = (...x) => f.prepend(el('div', { className: 'anexo' }, ...x)), op = (id, t, q) => { const o = botao(id, t, () => { rascI = null; q.click(); pintar() }, 'sec'); o.type = 'button'; return o };
  if (i?.escolha) linha(op('cftira', T('Foto'), daCamera), op('cfvideo', T('Vídeo'), daFilmadora), op('cfpega', T('Galeria'), daGaleria));
  else if (i?.indo) linha(el('p', { id: 'vprog', textContent: T('Preparando o vídeo…') }));
  else if (i?.video) { const x = redondo(SVG_X, 'cfx', T('Tirar o vídeo'), () => { i.video.fecha(); rascI = null; pintar() }); x.type = 'button'; const im = el('img', { src: i.capa.url, alt: T('Seu vídeo') }); im.style.aspectRatio = i.capa.r; im.style.width = Math.round(Math.max(64, Math.min(220, 160 * i.capa.r))) + 'px'; linha(el('div', { className: 'previa' }, im, x), p(i.video.corta ? T`Vão só os primeiros ${MAX_S} segundos.` : segundos(i.video.dur))) }
  else if (i?.vendo) linha(p(i.vendo == 'video' ? T('Conferindo o vídeo…') : T('Conferindo a foto…')));
  else if (i?.foto) { const x = redondo(SVG_X, 'cfx', T('Tirar a foto'), () => { rascI = null; pintar() }); x.type = 'button'; const im = el('img', { src: i.foto.url, alt: T('Sua foto') }); im.style.aspectRatio = i.foto.r; im.style.width = Math.round(Math.max(64, Math.min(220, 160 * i.foto.r))) + 'px'; linha(el('div', { className: 'previa' }, im, x)) }
  return f;
}
async function mandarMsg(u, texto, f, v) {
  const id = idPar(u), c = F.doc(db, 'conversas', id), m = F.doc(F.collection(c, 'msgs')), b = F.writeBatch(db), t = F.serverTimestamp(); b.set(m, { de: user.uid, texto: texto || (v ? SO_VIDEO : SO_FOTO), em: t, ...f ? { img: f.r } : {}, ...v ? { vid: v.partes.length, dur: v.dur } : {} }); if (v) { v.partes.forEach((d, i) => b.set(F.doc(c, 'videos', m.id + '_' + (i + 1)), { d, t: v.tipo })); videosP.set(m.id, v.url) } if (f) { b.set(F.doc(c, 'fotos', m.id), { d: f.d }); fotosP.set(m.id, f.url) }
  convDe(u) ? b.update(c, { de: user.uid, ult: t, ur: m.id, ['lida.' + user.uid]: t }) : b.set(c, { membros: id.split('_'), de: user.uid, ult: t, ur: m.id, lida: { [user.uid]: t } });
  await b.commit(); avisar('msg', u);
}
// "Escrevendo…": um sinal curto em conversas/{par}/digita/{pessoa}, renovado a cada 8 s enquanto a pessoa digita e apagado quando ela envia ou para
const PULSO = 8000, PAROU = 5000; let digitando = null, dela2 = null, semDigita = false;
const docDigita = (u, de) => F.doc(db, 'conversas', idPar(u), 'digita', de), escreve = u => !!dela2 && dela2.u == u && dela2.ate > Date.now();
function pararDigita() { const d = digitando; if (!d) return; digitando = null; clearTimeout(d.t); F.deleteDoc(docDigita(d.u, d.eu)).catch(e => console.warn(e)) }
document.addEventListener('input', e => {
  if (tela != 'conversa' || e.target.id != 'ftxt' || !user || semDigita || !falaCom(convA)) return; if (!e.target.value.trim()) return pararDigita();
  if (digitando?.u != convA) { pararDigita(); digitando = { u: convA, eu: user.uid, em: 0 } } const d = digitando; clearTimeout(d.t); d.t = setTimeout(pararDigita, PAROU);
  if (Date.now() - d.em < PULSO) return; d.em = Date.now(); F.setDoc(docDigita(d.u, d.eu), { em: F.serverTimestamp() }).catch(e => { if (e.code == 'permission-denied') semDigita = true; console.warn(e) });
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pararDigita() });
function ouvirDigita() {
  const u = user && tela == 'conversa' && convA && falaCom(convA) ? convA : null; if (digitando && digitando.u != u) pararDigita();
  if ((dela2?.u || null) == u) return; dela2?.f(); clearTimeout(dela2?.t); dela2 = null; if (!u) return;
  const o = dela2 = { u, ate: 0, f: () => { } }; let primeira = true;
  o.f = F.onSnapshot(docDigita(u, u), s => { // na primeira leitura, um sinal velho (app fechado no meio) não conta
    if (dela2 != o) return; const em = s.exists() ? quando(s.data().em) : 0, vale = em && !(primeira && Date.now() - em > PULSO + 4000); primeira = false; clearTimeout(o.t);
    o.ate = vale ? Date.now() + PULSO + 4000 : 0; if (vale) o.t = setTimeout(() => { o.ate = 0; pintar() }, PULSO + 4000); pintar();
  }, e => console.warn(e));
}
let marcando = '';
function marcarLida() { const c = tela == 'conversa' && !document.hidden && convDe(convA), k = c && c.id + c.ur; if (!c || !naoLida(c) || marcando == k) return; marcando = k; F.updateDoc(F.doc(db, 'conversas', c.id), { ['lida.' + user.uid]: F.serverTimestamp() }).catch(e => console.warn(e)) }

// ---- Apagar a conta e o que é da pessoa
const apagarConta = tentar(async () => {
  NATIVO ? await F.reauthenticateWithCredential(user, user.providerData.some(x => x.providerId == 'apple.com') ? await credApple() : F.GoogleAuthProvider.credential(await tokenGoogle())) : await F.reauthenticateWithPopup(user, new F.GoogleAuthProvider()); const u = user.uid, D = (...k) => F.doc(db, ...k), tira = r => F.deleteDoc(r), lista = async (col, campo, op) => (await F.getDocs(F.query(F.collection(db, col), F.where(campo, op, u)))).docs;
  if (IOS && user.providerData.some(x => x.providerId == 'apple.com')) await soltarApple(auth.app.options.apiKey, await user.getIdToken()).catch(e => console.warn(e));
  apagando = true; try {
  modo = 'nada'; guarda.set('lc_modo', null); pararGps(); await desligarNotif(true); ultExato = ultArea = null;
  for (const d of await lista('placas', 'de', '==')) { if (d.data().img) await tira(F.doc(d.ref, 'midia', 'foto')); await tira(d.ref) }
  for (const d of await lista('suporte', 'uid', '==').catch(() => [])) await tira(d.ref);
  for (const d of await lista('denuncias', 'por', '==').catch(() => [])) await tira(d.ref);
  for (const d of await lista('posts', 'de', '==')) { if (d.data().img) await tira(F.doc(d.ref, 'midia', 'foto')); await tira(d.ref) }
  for (const d of await lista('participa', 'uid', '==')) { const c = d.data().com; if (c.startsWith(u + '_')) await F.updateDoc(D('comunidades', c), { fechada: true }); const b = F.writeBatch(db); b.update(D('comunidades', c), { total: F.increment(-1) }); b.delete(d.ref); await b.commit() }
  for (const d of await lista('amizades', 'membros', 'array-contains')) if (d.data().status != 'bloqueada' || d.data().por == u) await tira(d.ref);
  for (const c of ['publico', 'exato', 'redes']) await tira(D(c, u)); for (const c of ['sobre', 'vistos']) await tira(D(c, u)).catch(() => { }); await tira(D('nomes', u)).catch(() => { }); await apagarLoja(u).catch(e => console.warn(e)); await tira(D('passos', u)).catch(() => { }); await tira(D('foi', u)).catch(() => { }); await apagarVisitas().catch(e => console.warn(e)); await tira(D('quemve', u)).catch(() => { }); for (const c of ['prefeitos', 'visitas', 'jogo']) for (const d of await lista(c, 'uid', '==').catch(() => [])) await tira(d.ref); for (const d of await lista('aparelhos', 'uid', '==').catch(() => [])) await tira(d.ref);
  await F.setDoc(D('perfis', u), { saindo: true }); await sairB(u).catch(e => console.warn(e)); for (const d of await lista('acessos', 'uid', '==').catch(() => [])) await tira(d.ref).catch(() => { }); await tira(D('estrelas', u)).catch(() => { }); await tira(D('presentes', u)).catch(() => { }); await tira(D('carteiras', u)); await tira(D('chamou', u)).catch(() => { }); for (const d of await lista('chamou', 'por', '==').catch(() => [])) await tira(d.ref).catch(() => { }); await tira(D('disc', u)); for (const k of ['cupons', 'resgates']) for (const d of await lista(k, 'uid', '==').catch(() => [])) await tira(d.ref); for (const c of ['cadastro', 'verificado', 'verificacoes']) await tira(D(c, u)).catch(() => { }); await tira(D('perfis', u));
  for (const k of ['lc_cad', 'lc_ver', 'lc_vl', 'lc_lojas', 'lc_perfil', 'lc_pos', 'lc_prova', 'lc_disc_visto', 'lc_mapa', 'lc_lugares_' + u, 'lc_vistos_' + u, 'lc_ncom_' + u, 'lc_nomescom_' + u, 'lc_iaamigos_' + u, 'lc_passos_' + u, 'lc_ida_' + u, 'lc_quemida_' + u, 'lc_rea_' + u, 'lc_rank', 'lc_dropv_' + u, 'lc_jogo', 'lc_jogoe', 'lc_stv_' + u, 'lc_murv_' + u, 'lc_nota_' + u, 'lc_boas', 'lc_boasv', 'lc_bvisto', 'lc_bairro', 'lc_chamou', 'lc_pp', 'lc_pdrop', 'lc_novo', 'lc_membro', 'lc_pref', 'lc_achar', 'lc_todos', 'lc_area', 'lc_filtro', 'lc_ult', 'lc_comeco', 'lc_cupom_on', 'lc_cupom_v', 'lc_nevoa', 'lc_agora_' + u, 'lc_desc_' + u, 'lc_med_' + u, 'lc_seq_' + u, 'lc_movv_' + u, 'lc_notif_dep', 'lc_cuid_dep', 'lc_notif_web']) guarda.set(k, null);
  perfil = { nome: '', cor: CORES[3], foto: true }; await F.deleteUser(user);
  } finally { apagando = false }
});
let menuC = '', copiou = '';
// Convite pelo app: vai como mensagem para o amigo e aparece na conversa com um botão
const CONVITE = /^Convite para a comunidade "([^"\n]{1,60})" \[com:([\w-]{3,80})\]$/, chamadosC = new Set(), lerConvite = t => { const m = CONVITE.exec(t); return m && !improprio(m[1]) ? { nome: m[1], id: m[2] } : null };
// Chamar gente para um encontro ("Quem topa?"): convite na conversa ou link. O app antigo mostra o mesmo texto, sem o botão
const CONVITE_P = /^Convite: (.{1,60}) \[drop:([\w-]{10,40})\]$/, lerConviteP = t => { const m = CONVITE_P.exec(t); return m && !improprio(m[1]) ? { nome: m[1], id: m[2] } : null };
const quandoTopa = a => `${a.titulo.replace(/[\n\[\]]/g, ' ')}${ehHoje(a.hora) ? '' : ', dia ' + diaMes(a.hora)}, às ${horaTopa(a.hora)}`;
const chamarTopa = (a, u) => tentar(async () => { const k = a.id + u; if (chamadosC.has(k)) return; chamadosC.add(k); pintar(); try { await mandarMsg(u, `Convite: ${quandoTopa(a)} [drop:${a.id}]`) } catch (e) { chamadosC.delete(k); throw e } });
const linkTopa = a => async () => {
  const url = `${NATIVO ? 'https://rfcalderaro.github.io/livecity/' : location.origin + location.pathname}#drop=${a.id}`;
  if (navigator.share) return navigator.share({ title: a.titulo, text: T`${a.titulo}${ehHoje(a.hora) ? '' : ', ' + diaMes(a.hora)}, às ${horaTopa(a.hora)}. Topa? Entre pelo LiveCity.`, url }).catch(() => { });
  try { await navigator.clipboard.writeText(url); copiou = a.id; pintar(); setTimeout(() => { copiou = ''; pintar() }, 5000) } catch { erro = T('Não consegui copiar o link.'); pintar() }
};
let leuP = false; // já recebeu os Drops do servidor
const irChamar = id => { const v = aberta; ir('chamar'); aberta = id || v; pintar() };
const criarTopa = () => { const h = new Date(Date.now() + 90 * 6e4); rascA = { tipo: 'topa', titulo: rascA?.titulo || '', texto: rascA?.texto || '', vagas: 4, hora: String(h.getHours()).padStart(2, '0') + ':00' }; if (tela != 'alerta') ir('alerta'); else pintar() };
function abrirDrop() { const d = guarda.get('lc_drop'); if (!d || !leuP || !user || !temNome() || pede() || tela) return; guarda.set('lc_drop', null); abrirPlaca(d) }
const chamarPara = (c, u) => tentar(async () => { const k = c.id + u; if (chamadosC.has(k)) return; chamadosC.add(k); pintar(); try { await mandarMsg(u, `Convite para a comunidade "${c.nome.replace(/["\n]/g, "'")}" [com:${c.id}]`) } catch (e) { chamadosC.delete(k); throw e } });
const convidarCom = c => async () => {
  const url = `${NATIVO ? 'https://rfcalderaro.github.io/livecity/' : location.origin + location.pathname}#com=${c.id}`;
  if (navigator.share) return navigator.share({ title: c.nome, text: T`Entre na comunidade "${c.nome}" no LiveCity.`, url }).catch(() => { });
  try { await navigator.clipboard.writeText(url); copiou = c.id; pintar(); setTimeout(() => { copiou = ''; pintar() }, 5000) } catch { erro = T('Não consegui copiar o link.'); pintar() }
};
// Link de convite: abre a comunidade depois que a pessoa entra e termina o cadastro
const linkAmigo = () => `${NATIVO ? 'https://rfcalderaro.github.io/livecity/' : location.origin + location.pathname}#amigo=${user.uid}`;
const textoCh = () => cham && chamN() < MAX_CH ? T`${perfil.nome} chamou você para o LiveCity. Entre por este link e vocês dois ganham 5 rubis.` : T`${perfil.nome} quer sua amizade no LiveCity. Toque no link e peça para se conectar.`;
const chamarAmigo = async () => {
  const url = linkAmigo();
  if (navigator.share) return navigator.share({ title: 'LiveCity', text: textoCh(), url }).catch(() => { });
  try { await navigator.clipboard.writeText(url); copiou = 'amigo'; pintar(); setTimeout(() => { copiou = ''; pintar() }, 5000) } catch { erro = T('Não consegui copiar o link.'); pintar() }
};
// Cartão QR: a câmera do outro celular abre o mesmo link do convite
let qrM = null; // { k: link, d: desenho }
async function fazerQr(k = linkAmigo()) {
  if (qrM?.k == k) return; qrM = { k, d: '' };
  try { const { qrcode } = await import('./vendor/qrcode.js'), q = qrcode(0, 'M'); q.addData(k); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; qrM = { k, n, d } }
  catch (e) { console.warn(e); qrM = null; erro = T('Não consegui montar o QR. Veja a internet e tente de novo.') } pintar();
}
// Chame amigos: cada um ganha 5 rubis quando alguém novo entra pelo link e termina o cadastro. cham: quem entrou pelo meu link (undefined = ainda não sei ou regras antigas)
let cham, chamLi = false, viuCh = false, chamadoOk = '';
const RUBI_CH = 5, MAX_CH = 10, chamN = () => carteira?.cham || 0, chamP = () => cham && carteira ? cham.filter(x => !x.pago).slice(0, MAX_CH - chamN()) : [];
const quemChamou = () => { const u = user && guarda.get('lc_chamou'); return u && u != user.uid && cad?.nasc && !carteira?.feitas.includes('chamado') && !(cad.em && Date.now() - quando(cad.em) > 864e5) ? u : null };
const esperaCh = () => !!quemChamou() && (!chamLi || !!cham && (!carteira || !cad.em)); // ainda carregando: segura o perfil do amigo para o presente vir antes
const chamado = () => cham && carteira && cad?.em ? quemChamou() : null;
const pegarChamado = unica(async () => {
  const u = chamado(); if (!u) return; const c = { ...carteira, saldo: carteira.saldo + RUBI_CH, feitas: [...carteira.feitas, 'chamado'], op: 'chamado', ref: '' }, b = F.writeBatch(db);
  b.set(F.doc(db, 'chamou', user.uid), { por: u, em: F.serverTimestamp(), pago: false }); b.set(F.doc(db, 'carteiras', user.uid), c);
  try { await b.commit() } catch (e) { if (e.code != 'permission-denied') throw e; console.warn(e); guarda.set('lc_chamou', null); erro = T('Esse presente é só para contas novas.'); return }
  carteira = c; chamadoOk = u; guarda.set('lc_chamou', null);
});
const pegarChamou = unica(async () => {
  for (const { id } of chamP()) { const c = { ...carteira, saldo: carteira.saldo + RUBI_CH, cham: chamN() + 1, op: 'chamou', ref: id }, b = F.writeBatch(db); b.update(F.doc(db, 'chamou', id), { pago: true }); b.set(F.doc(db, 'carteiras', user.uid), c); await b.commit(); carteira = c; cham = cham.map(x => x.id == id ? { ...x, pago: true } : x) }
});
function abrirChamado() { const u = chamado(); if (!u || viuCh || !temNome() || pede() || tela) return; viuCh = true; verPerfil(u); ir('chamado') }
const irQr = () => { ir('qr'); fazerQr() };
const botaoChamar = (cls = 'sec') => botao('gchama', copiou == 'amigo' ? T('Link copiado') : T('Convidar pelo WhatsApp ou link'), chamarAmigo, cls);
// ---- Disputa dos bairros: cada pessoa entra por um bairro e só o total aparece. O bairro de cada um fica em bairrode/{uid}, que só ela lê
let meuB, bairros = null, bairrosEm = 0, sugB, buscaB = '', outroB = false; // meuB: undefined = ainda não leu (ou regras antigas), null = não escolheu
const DIAS_B = 30, idB = (nome, cid) => semAcento(nome + '_' + cid).replace(/[^a-z0-9_]+/g, '-').replace(/^[-_]+|[-_]+$/g, '').slice(0, 90);
async function lerMeuB() { const u = user.uid; meuB = undefined; try { const d = await F.getDoc(F.doc(db, 'bairrode', u)); if (user?.uid != u) return; const x = d.data(); meuB = x ? { b: x.b, em: x.em?.toMillis?.() || Date.now() } : null; pintar() } catch (e) { console.warn(e) } }
const fichaB = d => ({ id: d.id, nome: String(d.data().nome).slice(0, 60), cid: String(d.data().cid).slice(0, 60), n: d.data().n });
async function lerBairros(forca) {
  if (!forca && Date.now() - bairrosEm < 6e4) return; bairrosEm = Date.now();
  try { const s = await F.getDocs(F.query(F.collection(db, 'bairros'), F.where('n', '>', 0), F.orderBy('n', 'desc'), F.limit(50))), l = s.docs.map(fichaB).filter(b => !improprio(b.nome + ' ' + b.cid)); if (meuB && !l.some(b => b.id == meuB.b)) { const d = await F.getDoc(F.doc(db, 'bairros', meuB.b)); if (d.exists()) l.push({ ...fichaB(d), fora: true }) } bairros = l } catch (e) { bairrosEm = 0; falha(e) } pintar();
}
// Nome do bairro pelo OpenStreetMap. Vai o ponto arredondado (cerca de 100 m), nunca o exato
const doMapa = a => { const nome = a && (a.suburb || a.city_district || a.quarter || a.neighbourhood || a.village || a.town || a.city), cid = a && (a.city || a.town || a.municipality || a.village || a.county || ''), uf = /^BR-(..)$/.exec(a?.['ISO3166-2-lvl4'] || '')?.[1] || a?.country || ''; if (!nome) return null; const c = [cid, uf].filter(Boolean).join(', ').slice(0, 60), n = nome.slice(0, 60), id = idB(n, c); return id.length > 2 && c ? { id, nome: n, cid: c } : null };
const pedirMapa = async q => { const r = await fetch('https://nominatim.openstreetmap.org/' + q + '&format=jsonv2&addressdetails=1&accept-language=pt-BR', { signal: AbortSignal.timeout?.(10000) }); if (!r.ok) throw Error('mapa ' + r.status); return r.json() };
async function sugerirB() {
  if (sugB !== undefined || meuB) return; const c = guarda.get('lc_bairro'); if (!c && !minha) return; sugB = null;
  try { if (c) { guarda.set('lc_bairro', null); const d = await F.getDoc(F.doc(db, 'bairros', c)); if (d.exists() && !improprio(d.data().nome)) sugB = fichaB(d) } if (!sugB && minha) sugB = doMapa((await pedirMapa(`reverse?zoom=14&lat=${minha.lat.toFixed(3)}&lon=${minha.lng.toFixed(3)}`)).address) } catch (e) { console.warn(e) } if (!sugB) outroB = true; pintar();
}
const buscarB = unica(async () => { const q = buscaB.trim(); if (q.length < 3) { erro = T('Escreva o bairro e a cidade.'); return } let l; try { l = await pedirMapa('search?limit=5&q=' + encodeURIComponent(q)) } catch (e) { console.warn(e); erro = T('Não deu para buscar agora. Tente de novo.'); return } const a = l.find(x => x.address?.suburb || x.address?.city_district || x.address?.quarter) || l[0], b = doMapa(a?.address); if (!b) { erro = T('Não achei esse bairro. Escreva também a cidade.'); return } sugB = b; outroB = false });
const podeTrocarB = () => !meuB || Date.now() - meuB.em > DIAS_B * 864e5;
const entrarB = b => unica(async () => {
  const u = user.uid, velho = meuB?.b, D = k => F.doc(db, 'bairros', k); if (velho == b.id) return; const ja = (await F.getDoc(D(b.id))).exists(), w = F.writeBatch(db);
  if (ja) w.update(D(b.id), { n: F.increment(1), em: F.serverTimestamp() }); else w.set(D(b.id), { nome: b.nome, cid: b.cid, n: 1, em: F.serverTimestamp() });
  if (velho) w.update(D(velho), { n: F.increment(-1), em: F.serverTimestamp() }); w.set(F.doc(db, 'bairrode', u), { b: b.id, em: F.serverTimestamp() }); await w.commit();
  meuB = { b: b.id, em: Date.now() }; sugB = undefined; outroB = false; buscaB = ''; await lerBairros(true);
});
const sairB = async u => { const r = F.doc(db, 'bairrode', u), d = await F.getDoc(r); if (!d.exists()) return; const w = F.writeBatch(db); w.update(F.doc(db, 'bairros', d.data().b), { n: F.increment(-1), em: F.serverTimestamp() }); w.delete(r); await w.commit() };
const irBairros = () => { guarda.set('lc_bvisto', user.uid); sugB = undefined; outroB = false; ir('bairros') };
const lugarB = b => 1 + bairros.filter(x => x.n > b.n).length;
const faltaB = b => { const c = bairros.filter(x => x.id != b.id && x.n >= b.n).sort((x, y) => x.n - y.n)[0]; return c ? { nome: c.nome, k: c.n - b.n + 1 } : null };
const chamarVizinhos = async () => {
  const b = bairros?.find(x => x.id == meuB?.b); if (!b) return; const url = `${NATIVO ? 'https://rfcalderaro.github.io/livecity/' : location.origin + location.pathname}#bairro=${b.id}`, f = faltaB(b);
  const text = f ? T`${b.nome} está na disputa dos bairros do LiveCity. Entre pelo nosso bairro e ajude a passar ${f.nome}!` : T`${b.nome} está na disputa dos bairros do LiveCity. Entre pelo nosso bairro e ajude a gente a ficar na frente!`;
  if (navigator.share) return navigator.share({ title: 'LiveCity', text, url }).catch(() => { });
  try { await navigator.clipboard.writeText(text + ' ' + url); copiou = 'bairro'; pintar(); setTimeout(() => { copiou = ''; pintar() }, 5000) } catch { erro = T('Não consegui copiar o link.'); pintar() }
};
function abrirBairro() { if (!guarda.get('lc_bairro') || !user || !temNome() || pede() || tela || meuB === undefined) return; if (meuB) guarda.set('lc_bairro', null); irBairros() }
function abrirAmigo() { const u = guarda.get('lc_amigo'); if (!u || !user || !temNome() || pede() || tela || esperaCh()) return; guarda.set('lc_amigo', null); if (u != user.uid) { verPerfil(u); abrir(u) } }
function abrirConvite() { const c = guarda.get('lc_convite'); if (!c || !user || !temNome() || pede() || tela) return; guarda.set('lc_convite', null); irCom('com', c) }
const irCom = (t, c, top) => { menuC = ''; ir(t); comA = c; topA = top || null; pintar() };
// Comunidade do bairro guarda só a região (~2 km), nunca o ponto de quem criou
const regiao = q => ({ lat: Math.round(q.lat * 50) / 50, lng: Math.round(q.lng * 50) / 50 });
const distCom = c => minha && Number.isFinite(c.lat) && Number.isFinite(c.lng) ? dist(minha, c) : Infinity;
const IDEIAS = [[T('Vizinhos daqui'), T('Novidades e ajuda entre quem mora perto'), 1], [T('Onde comer por aqui'), T('Dicas de lugares bons e baratos'), 1], [T('Cachorros do bairro'), T('Passeios, fotos e cães perdidos'), 1], [T('Futebol de fim de semana'), T('Para fechar o time'), 1], [T('Mães e pais do bairro'), T('Escola, passeio e desabafo'), 1], [T('Eu odeio acordar cedo'), T('Só mais cinco minutos')]];
const sou = c => !!minhasC?.some(m => m.com == c);
const ficha = (c, titulo, tom) => { const { nome, cor, foto } = euPessoa(); return { uid: user.uid, com: c, titulo, tom, nome, cor, foto, em: F.serverTimestamp() } };
// Duas comunidades não têm o mesmo nome. Maiúsculas, acentos, espaços e sinais não contam. A mesma conta está em firestore.rules (chaveCom)
const chaveCom = n => n.replace(/[áàâãäåÁÀÂÃÄÅ]/g, 'a').replace(/[éèêëÉÈÊË]/g, 'e').replace(/[íìîïÍÌÎÏ]/g, 'i').replace(/[óòôõöÓÒÔÕÖ]/g, 'o').replace(/[úùûüÚÙÛÜ]/g, 'u').replace(/[çÇ]/g, 'c').replace(/[ñÑ]/g, 'n').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
const refNome = n => F.doc(db, 'nomescom', chaveCom(n)), dadosCom = async id => (await F.getDoc(F.doc(db, 'comunidades', id))).data();
async function nomeLivre(nome) { // devolve se está livre e se as regras do servidor já guardam os nomes
  const k = chaveCom(nome), viva = c => c && !c.fechada; if ((coms || []).some(c => viva(c) && chaveCom(c.nome) == k)) return { livre: false };
  if ((await F.getDocs(F.query(F.collection(db, 'comunidades'), F.where('nome', '==', nome), F.limit(5)))).docs.some(d => viva(d.data()))) return { livre: false };
  try { const d = await F.getDoc(refNome(nome)); return { livre: !d.exists() || !viva(await dadosCom(d.data().com)), guarda: true } } catch (e) { if (e.code != 'permission-denied') throw e; return { livre: true } }
}
let guardouN = '';
async function guardarNomes() { // comunidades antigas: quem criou reserva o nome ao abrir o app
  const u = user.uid, chave = 'lc_nomescom_' + u; if (guardouN == u || guarda.get(chave) || !minhasC) return; guardouN = u;
  try { for (const m of minhasC.filter(m => m.com.startsWith(u + '_'))) { const c = await dadosCom(m.com); if (c && !c.fechada && chaveCom(c.nome).length > 1 && !(await F.getDoc(refNome(c.nome))).exists()) await F.setDoc(refNome(c.nome), { com: m.com }) } guarda.set(chave, '1') } catch (e) { console.warn(e) }
}
const criarCom = unica(async () => {
  const nome = junta(rascC.nome), sobre = junta(rascC.sobre); erro = nome.length < 3 ? T('O nome precisa de pelo menos 3 letras.') : chaveCom(nome).length < 2 ? T('Use letras ou números no nome.') : reprova(nome) || reprova(sobre); if (erro) return;
  const nl = await nomeLivre(nome); if (!nl.livre) { erro = T('Já existe uma comunidade com esse nome. Tente outro, por exemplo com o nome do bairro.'); return }
  const usados = new Set((minhasC || []).map(m => m.com)); let n = +guarda.get('lc_ncom_' + user.uid) || 0;
  for (; n < 20; n++) {
    const id = user.uid + '_' + n; if (usados.has(id) || (await F.getDoc(F.doc(db, 'comunidades', id))).exists()) continue;
    const b = F.writeBatch(db); b.set(F.doc(db, 'comunidades', id), { nome, sobre, cor: rascC.cor, dono: user.uid, total: 1, denuncias: [], fechada: false, em: F.serverTimestamp(), ...rascC.foto && nl.guarda ? { foto: rascC.foto } : {}, ...rascC.local && minha ? regiao(minha) : {} });
    b.set(F.doc(db, 'participa', id + '_' + user.uid), ficha(id, nome, rascC.cor)); if (nl.guarda) b.set(refNome(nome), { com: id }); await b.commit();
    guarda.set('lc_ncom_' + user.uid, n + 1); rascC = null; return irCom('com', id);
  }
  erro = T('Você já criou o máximo de 20 comunidades.');
});
const entrarSair = c => unica(async () => {
  const dentro = sou(c.id), b = F.writeBatch(db), m = F.doc(db, 'participa', c.id + '_' + user.uid);
  b.update(F.doc(db, 'comunidades', c.id), { total: F.increment(dentro ? -1 : 1) }); dentro ? b.delete(m) : b.set(m, ficha(c.id, c.nome, c.cor)); await b.commit();
});
const criarTop = unica(async () => {
  const titulo = junta(rascT.titulo), texto = junta(rascT.texto); erro = titulo.length < 3 ? T('Escreva o assunto do tópico.') : reprova(titulo) || reprova(texto); if (erro) return;
  const t = F.serverTimestamp(), r = await F.addDoc(F.collection(db, 'comunidades', comA, 'topicos'), { de: user.uid, nome: perfil.nome, titulo, texto, em: t, ult: t, n: 0, ur: '', denuncias: [] }); rascT = null; irCom('topico', comA, r.id);
});
const responderTop = tentar(async () => {
  const texto = junta(rascF); if (!texto) return; erro = reprova(texto); if (erro) return;
  const t = F.doc(db, 'comunidades', comA, 'topicos', topA), r = F.doc(F.collection(t, 'respostas')), b = F.writeBatch(db); rascF = '';
  b.set(r, { de: user.uid, nome: perfil.nome, texto, em: F.serverTimestamp(), denuncias: [] }); b.update(t, { ult: F.serverTimestamp(), n: F.increment(1), ur: r.id });
  try { await b.commit() } catch (e) { rascF = texto; throw e }
});
const apagarEm = (cam, volta) => tentar(async () => { await F.deleteDoc(F.doc(db, ...cam)); volta?.() });
// Foto da comunidade: pequena, conferida no aparelho como as do mural, e guardada junto da comunidade
let vendoF = false;
const lerFotoCom = async (arq, fn) => {
  if (!arq || vendoF) return; vendoF = true; erro = ''; pintar();
  try { const f = await preparar(arq); if (await barrada(f.c)) erro = T('Essa foto parece imprópria e não pode ser publicada aqui.'); else await fn(miniatura(f.c)) }
  catch (e) { console.warn(e); erro = e.message == 'imagem' ? T('Não consegui abrir essa imagem.') : T('Não consegui salvar a foto. Veja a internet e tente de novo.') }
  vendoF = false; pintar();
};
const mudarFotoCom = c => arq => lerFotoCom(arq, foto => F.updateDoc(F.doc(db, 'comunidades', c.id), { foto }));
const pegarFoto = (id, txt, fn) => el('label', { className: 'camera pega' + (vendoF ? ' espera' : '') }, camera(), el('span', { textContent: vendoF ? T('Conferindo a foto…') : txt }), el('input', { id, type: 'file', accept: 'image/*', ariaLabel: txt, onchange: e => fn(e.target.files[0]) }));
const encerrar = c => tentar(async () => { await F.updateDoc(F.doc(db, 'comunidades', c), { fechada: true }); ir('comunidades') });
const selo = (nome, cor, cls = '', img = '') => { const ok = FOTO_OK.test(img || ''), f = el('div', { className: 'foto selo ' + cls, textContent: ok ? '' : String(nome || '?').trim().charAt(0).toUpperCase() }); if (ok) f.style.backgroundImage = `url(${img})`; f.style.backgroundColor = /^#[0-9a-f]{6}$/i.test(cor) ? cor : CORES[3]; return f };
const SVG_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7 17 17M17 7 7 17"/></svg>', SVG_V = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.500 6 8.500 12l6 6"/></svg>';
const redondo = (svg, id, nome, fn) => { const b = el('button', { className: 'x', ariaLabel: nome, onclick: fn }); if (id) b.id = id; b.innerHTML = svg; return b };
const voltar = fn => redondo(SVG_V, 'volta', T('Voltar'), fn);
const conta = (n, um, varios) => `${n} ${n == 1 ? um : varios}`;
const linhaCom = (id, nome, cor, sub) => el('button', { id: 'co' + id, className: 'linha', onclick: () => irCom('com', id) }, selo(nome, cor, '', (coms || []).find(c => c.id == id)?.foto), el('span', {}, el('b', { textContent: nome }), ...sub ? [el('small', { textContent: sub })] : []));

const abrirPlaca = id => { const a = placas.get(id); if (a?.loja && vale(a) && (lojas.has(a.de) || a.de == user?.uid && minhaL)) return irLoja(a.de); livre = true; ir('placa'); aberta = id; pintar(); if (a) { mapa.setView([a.lat, a.lng], Math.max(mapa.getZoom(), 16), { animate: false }); desviar(20) } };
function novaPlaca() {
  ir('alerta'); miraEmMim();
}
function miraEmMim() { // mostra o ponto da pessoa na área livre acima da folha
  if (!minha) return; livre = true; mapa.setView([minha.lat, minha.lng], 17, { animate: false }); desviar(0);
}

// ---- GPS: nada sai do aparelho enquanto o modo for "nada"
function gps() {
  if (NATIVO) {
    if (!guarda.get('lc_gpsok')) { if (tela != 'gpsaviso') queueMicrotask(() => ir('gpsaviso')); return false }
    if (watch == null) { watch = 'nativo'; seguir(chegou, k => { if (k == 1) { pararGps(); mudar('nada')(); erro = T('O LiveCity está sem permissão de localização.'); ir('gpsnegado') } else if (!minha) erro = T('Procurando o sinal de localização.'); pintar() }) }
    guarda.set('lc_gps', '1'); return true;
  }
  if (!navigator.geolocation) { erro = T('Este navegador não informa localização.'); return false }
  if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = navigator.geolocation.watchPosition(q => chegou(q.coords), e => {
    if (e.code == 1) { const era = modo; pararGps(); mudar('nada')(); if (era != 'nada') modoAntes = era; semGps = 'bloqueada'; if (!['ver', 'todosexato', ''].includes(tela)) { erro = T('Localização bloqueada.'); return pintar() } avisouGps = pediuG = true; return ir('semgps') }
    if (!minha) { semGps = 'sinal'; if (tela && tela != 'semgps') erro = T('Procurando o sinal de localização.') } pintar();
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  guarda.set('lc_gps', '1'); return true;
}
function pararGps() { if (NATIVO) parar(); else if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; minha = null; guarda.set('lc_gps', null) }
// O mapa abre onde a pessoa está. Enquanto o GPS não responde, usa a última posição, guardada só neste aparelho
let posT = 0, pediuG = false, saiuEm = 0;
function lembrarPos() { if (Date.now() - posT > 30000) { posT = Date.now(); guarda.set('lc_pos', JSON.stringify([+minha.lat.toFixed(5), +minha.lng.toFixed(5)])) } }
const ultimaPos = () => { try { const l = JSON.parse(guarda.get('lc_pos')); return Array.isArray(l) && l.length == 2 && l.every(Number.isFinite) ? l : null } catch { return null } };
// Sem localização: o app explica como liberar, porque o navegador não deixa perguntar de novo depois de um "não"
let semGps = '', modoAntes = '', avisouGps = false;
const liguei = async () => { semGps = ''; erro = ''; ir(''); if (watch == null) { gps(); if (modoAntes) { const m = modoAntes; modoAntes = ''; await mudar(m)() } } pintar() };
async function acharMe() { // também para quem está Invisível: a posição não sai do aparelho
  if (pediuG || NATIVO || watch != null || !user || !temNome() || tela) return; pediuG = true;
  const q = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null); if (q) q.onchange = () => { if (q.state == 'granted' && !minha && user) liguei() };
  if (q?.state == 'denied') { semGps = 'bloqueada'; if (!tela && !avisouGps) { avisouGps = true; return ir('semgps') } return pintar() }
  if (watch == null) gps();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saiuEm = Date.now(); else if (saiuEm && Date.now() - saiuEm > 10 * 60000 && !tela && watch != null) { livre = false; enquadrado = ''; pintar() } });
// Cupom por perto: mostra no mapa quando a pessoa passa a até 200 m. Cada loja, uma vez a cada 7 dias. Aviso com o app fechado, só no Android e para quem ligar
const avisaCupom = () => guarda.get('lc_cupom_on') == user?.uid;
function cupomPerto() {
  if (!user || !temNome() || !minha || minha.prec > 150 || cartaoM || !document.hidden && tela || document.hidden && !(NATIVO && avisaCupom())) return;
  let v = {}; try { v = JSON.parse(guarda.get('lc_cupom_v')) || {} } catch { } const t = Date.now();
  const l = [...lojas.values()].filter(l => abertaL(l) && cupomDe(l) && l.id != user.uid && !(t - v[l.id] < NOVO_CUPOM) && dist(l, minha) <= 200).sort((a, b) => dist(a, minha) - dist(b, minha))[0]; if (!l) return;
  for (const k in v) if (t - v[k] > NOVO_CUPOM) delete v[k]; v[l.id] = t; guarda.set('lc_cupom_v', JSON.stringify(v));
  mostrarCartao([{ cupom: l }]); if (document.hidden) avisoLocal(l.nome, T('Cupom aqui perto: ') + cupomDe(l), { tipo: 'cupom', de: l.id });
}
function chegou(c) { const primeira = !minha; if (erro == T('Procurando o sinal de localização.')) erro = ''; minha = { lat: c.latitude, lng: c.longitude, prec: c.accuracy || 0 }; if (semGps) { semGps = ''; if (tela == 'semgps') tela = '' } lembrarPos(); descobrir(); publicar(); passar(); verIda(); procurar(); cupomPerto(); pintar(); if (primeira && tela == 'alerta') miraEmMim() }
// O que amigos leem quando a pessoa está no trabalho, só se ela ligou isso em Lugares
let semExtra = false, areaLida = false, trocouArea = 0; // areaLida: já sabe se outro aparelho desta conta escolheu a área
const fraseTrab = t => `Trabalhando ${t.prep} ${t.nome}`;
function fazendo() {
  const { trabalho: t, casa } = meus(); if (!t?.nome || !t.mostra || !minha || minha.prec > 300) return '';
  const d = dist(t, minha); return d < 400 && !(casa && dist(casa, minha) < d) ? fraseTrab(t) : '';
}
const ehAgora = v => !!v?.isEqual?.(F.serverTimestamp());
const grava = async (r, d) => NATIVO && document.hidden ? gravarFora(cfg.projectId, r.path, d, ehAgora, await user.getIdToken()) : F.setDoc(r, d);
// Parado, a posição só é renovada a cada 4 minutos: cada gravação é uma leitura para todo mundo que está com o mapa aberto. O tremor do GPS não conta como andar
// Conta nova com nome: avisa o criador do app, uma vez. O servidor confere
const membroNovo = () => { if (!cad?.em || Date.now() - quando(cad.em) > 30 * 60000 || guarda.get('lc_membro') == user?.uid) return; guarda.set('lc_membro', user.uid); avisar('membro') };
// Quem acabou de se cadastrar e apareceu para todos: avisa, uma vez, quem está perto e ligou esse aviso. O servidor confere tudo
const chegueiNovo = () => { if (!cad?.em || Date.now() - quando(cad.em) > 30 * 60000 || guarda.get('lc_novo') == user.uid) return; guarda.set('lc_novo', user.uid); avisar('perto') };
const RENOVA = 4 * 60000, ATIVO = 5 * 60000, andou = (de, min) => dist(de, minha) > Math.max(min, Math.min(40, (minha.prec || 0) / 2));
function publicar() {
  if (user && minha && modo == 'nada') aparelho(Date.now());
  if (!user || !minha || modo == 'nada' || !temNome()) return;
  const t = Date.now(), g = meuA(); if (venceu(g)) { g.ate = 0; guardarA(); mudar('nada')(); return }
  const some = escondido(), base = { ...euPessoa(), em: F.serverTimestamp() }, comum = semExtra ? {} : { ...statusAgora() ? { st: g.st } : {}, ...g.ate ? { ate: new Date(g.ate) } : {} };
  const ruim = e => { falha(e); pintar() }; // tenta de novo no próximo intervalo, nunca em seguida
  if (some != someAntes) { someAntes = some; if (some) { F.deleteDoc(F.doc(db, 'publico', user.uid)).catch(ruim); ultArea = null; if (some == 2) { F.deleteDoc(F.doc(db, 'exato', user.uid)).catch(ruim); ultExato = null } } }
  aparelho(t);
  const extra = (r, d, x) => Object.keys(x).length ? grava(r, { ...d, ...x }).catch(e => { if (e.code != 'permission-denied') throw e; semExtra = true; return grava(r, d) }) : grava(r, d); // regras antigas não aceitam os campos novos
  if (some < 2 && (!ultExato || t - ultExato.t > RENOVA || t - ultExato.t > 8000 && andou(ultExato, 10))) {
    ultExato = { ...minha, t }; const faz = semExtra ? '' : fazendo(), n = descobertos().size;
    extra(F.doc(db, 'exato', user.uid), { ...base, lat: minha.lat, lng: minha.lng, prec: Math.round(minha.prec) }, { ...comum, ...faz ? { faz } : {}, ...n && !semExtra ? { q: n } : {} }).then(() => { if (stNovo && stNovo == comum.st) { stNovo = ''; avisar('status') } }).catch(ruim);
  }
  const a = { lat: arred(minha.lat), lng: arred(minha.lng) }, ponto = !semExtra && !soArea() && guarda.get('lc_todos') == user.uid;
  if (!some && modo == 'todos' && areaLida && (!ultArea || t - ultArea.t > RENOVA || t - ultArea.t > 15000 && (ponto ? andou(ultArea, 15) : a.lat != ultArea.lat || a.lng != ultArea.lng))) {
    ultArea = { ...ponto ? minha : a, t };
    grava(F.doc(db, 'publico', user.uid), ponto ? { ...base, lat: minha.lat, lng: minha.lng, prec: Math.max(1, Math.round(minha.prec)), ...comum } : { ...base, ...a, ...comum }).catch(e => { if (e.code != 'permission-denied') throw e; semExtra = true; return grava(F.doc(db, 'publico', user.uid), { ...base, ...a }) }).then(chegueiNovo).catch(ruim); // regras antigas só aceitam a área
  }
}
// Status, prazo e lugares escondidos: ficam no aparelho; só o status e o prazo vão junto com a posição
let meuAg = null, someAntes = 0;
function meuA() { if (meuAg?.uid != user.uid) { meuAg = { st: '', stAte: 0, ate: 0, some: {} }; try { Object.assign(meuAg, JSON.parse(guarda.get('lc_agora_' + user.uid)) || {}) } catch { } meuAg.uid = user.uid } return meuAg }
const guardarA = () => guarda.set('lc_agora_' + user.uid, JSON.stringify(meuA()));
const statusAgora = () => { const g = meuA(); return g.st && g.stAte > Date.now() ? g.st : '' };
const republicar = () => { ultExato = ultArea = null; publicar(); pintar() };
function escondido() { const g = meuA(), m = meus(); return minha ? Math.max(0, ...['casa', 'trabalho'].map(k => m[k] && dist(m[k], minha) < 200 ? g.some[k] || 0 : 0)) : 0 } // 0 visível, 1 some para desconhecidos, 2 some para todos
const mudarArea = a => () => { trocouArea = Date.now(); guarda.set('lc_area', a ? user.uid : null); if (!a && modo == 'todos') guarda.set('lc_todos', user.uid); if (a && !minha && modo == 'todos') F.deleteDoc(F.doc(db, 'publico', user.uid)).catch(e => { falha(e); pintar() }); republicar() };
const mudarPrazo = h => () => { const g = meuA(), f = new Date(); f.setHours(23, 59, 59, 0); g.ate = h == 'dia' ? +f : h ? Date.now() + h * 36e5 : 0; g.prazo = h; guardarA(); republicar() };
const horaCurta = ms => new Date(ms).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
const chips = (l, atual, fn, pre) => el('div', { className: 'partes' }, ...l.map(([k, t]) => { const b = botao(pre + k, t, fn(k), 'esc'); b.setAttribute('aria-pressed', atual == k); return b }));
// ---- Prefeito do lugar: quem mais dias fez check-in ali. Só entra na disputa quem ligou; saúde, igreja, escola, casa e trabalho ficam fora
const SEM_PREF = ['casa', 'trabalho', 'saude', 'farmacia', 'igreja', 'escola', 'estudo'], disputo = () => guarda.get('lc_pref') == user.uid;
const chaveL = l => { const c = l.c ? [(l.c[0] + l.c[2]) / 2, (l.c[1] + l.c[3]) / 2] : [l.lat, l.lng]; return c.every(Number.isFinite) && !SEM_PREF.includes(l.tipo) && !/^m\d+$/.test(l.id) ? c.map(x => String(Math.round(x * 1e4)).replace('-', 'm')).join('-') : '' };
const prefs = new Map();
function prefeito(k) { if (!prefs.has(k)) { prefs.set(k, null); F.getDoc(F.doc(db, 'prefeitos', k)).then(d => { prefs.set(k, d.data() || 0); pintar() }, () => prefs.set(k, 0)) } return prefs.get(k) }
// Mais visitados: só entra quem deixou, e o servidor mostra apenas a contagem de cada lugar
const ranqueia = () => { const v = guarda.get('lc_rank'); return v ? v == user.uid : disputo() }, celaR = (a, b) => Math.round(a) + '_' + Math.round(b);
let ranking = null, rankEm = 0, rankDe = '', rankNao = false;
function lerRanking() {
  if (!minha) return; const a = Math.round(minha.lat * 50), b = Math.round(minha.lng * 50), de = celaR(a, b); if (de == rankDe && Date.now() - rankEm < 6e5) return; rankDe = de; rankEm = Date.now(); const cs = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => celaR(a + i, b + j)));
  F.getDocs(F.query(F.collection(db, 'ranking'), F.where('r', 'in', cs), F.limit(300))).then(s => { ranking = s.docs.map(d => { const x = d.data(), c = d.id.replace(/m/g, '~').split('-').map(t => +t.replace('~', '-') / 1e4); return { id: d.id, nome: String(x.lugar || '').slice(0, 40), tipo: String(x.tipo || ''), n: Number(x.n) || 0, lat: c[0], lng: c[1] } }).filter(x => x.n > 0 && Number.isFinite(x.lat) && Number.isFinite(x.lng) && !improprio(x.nome)).sort((x, y) => y.n - x.n || dist(x, minha) - dist(y, minha)); rankNao = false; pintar() }, e => { console.warn(e); rankEm = Date.now() - 54e4; if (!rankNao) { rankNao = true; pintar() } });
}
const ligarRank = v => { guarda.set('lc_rank', v ? user.uid : 'nao'); if (!v && !disputo()) tentar(apagarVisitas)(); pintar() };
const apagarVisitas = async () => { for (const d of (await F.getDocs(F.query(F.collection(db, 'visitas'), F.where('uid', '==', user.uid)))).docs) { if (d.data().t) try { const b = F.writeBatch(db); b.delete(d.ref); b.update(F.doc(db, 'topo', d.id.slice(user.uid.length + 1)), { ['h.' + faixaV(d.data().n)]: F.increment(-1) }); await b.commit(); continue } catch (e) { console.warn(e) } await F.deleteDoc(d.ref) } topoM.clear() };
// Top visitante: 'topo' guarda só quantas pessoas têm cada número de dias no lugar, sem dizer quem. A posição é calculada aqui e só a própria pessoa vê
const faixaV = n => String(Math.min(n, 30)), topoM = new Map();
function topo(k) {
  if (!topoM.has(k)) { topoM.set(k, null); Promise.all([F.getDoc(F.doc(db, 'visitas', user.uid + '_' + k)), F.getDoc(F.doc(db, 'topo', k))]).then(([v, t]) => { topoM.set(k, v.data()?.t && t.exists() ? posicaoV(v.data().n, t.data().h) : 0); pintar() }, () => topoM.set(k, 0)) }
  return topoM.get(k);
}
function posicaoV(n, h) { // precisa de 2 dias de visita e de 3 pessoas no lugar
  const e = Object.entries(h).map(([a, q]) => [+a, Math.max(0, q)]), eu = Math.min(n, 30), soma = f => e.reduce((t, [a, q]) => t + (f(a) ? q : 0), 0), todos = soma(() => 1), antes = soma(a => a > eu), ate = soma(a => a >= eu);
  if (n < 2 || todos < 3) return 0; if (!antes && ate == 1) return { um: 1 }; const pc = [1, 5, 10, 25].find(x => ate / todos <= x / 100); return pc ? { pc } : 0;
}
const blocoTopo = l => { const k = ranqueia() && chaveL(l), x = k && topo(k); return x ? [el('div', { id: 'gtopo', className: 'topov' }, icone('trofeu'), el('span', {}, el('b', { textContent: x.um ? T('Você é quem mais vem aqui') : T`Você está entre os ${x.pc}% que mais vêm aqui` }), el('small', { textContent: T('Só você vê isto') })))] : [] };
// Amigos que já foram: cada pessoa liga à parte; só amigos aceitos leem, e o Personalizado vale aqui também
let meuFoi, foiDe = '', foiAm = new Map(), foiEm = 0;
const lerMeuFoi = async () => { if (foiDe != user.uid) { foiDe = user.uid; meuFoi = undefined; foiAm = new Map(); foiEm = 0 } if (meuFoi === undefined) { const d = await F.getDoc(F.doc(db, 'foi', user.uid)); meuFoi = d.exists() ? d.data().l : null } return meuFoi };
const gravarFoi = async l => { await F.setDoc(F.doc(db, 'foi', user.uid), { l, em: F.serverTimestamp() }); meuFoi = l };
const contarFoi = async l => { const k = chaveL(l), m = await lerMeuFoi(); if (k && m && !m.includes(k) && !reprova(l.nome)) await gravarFoi([k, ...m].slice(0, 300)) };
const ligarFoi = v => tentar(async () => { if (v) { const d = new Date().setHours(0, 0, 0, 0); await gravarFoi([...new Set(meus().visitas.filter(x => x.k && x.em >= d).map(x => x.k))]) } else { await F.deleteDoc(F.doc(db, 'foi', user.uid)); meuFoi = null } pintar() });
function lerFoi() {
  const u = user.uid; if (foiDe != u || meuFoi === undefined) lerMeuFoi().then(() => pintar(), e => { console.warn(e); meuFoi = false });
  if (Date.now() - foiEm < 6e5) return; foiEm = Date.now(); const novo = new Map();
  Promise.all(amigos().slice(0, 100).map(a => F.getDoc(F.doc(db, 'foi', a)).then(d => d.exists() && novo.set(a, new Set(d.data().l)), () => 0))).then(() => { if (user?.uid == u) { foiAm = novo; pintar() } });
}
const chaveFoi = () => el('label', { className: 'chave' }, T('Mostrar aos amigos onde já fui'), el('input', { type: 'checkbox', id: 'lfoi', checked: !!meuFoi, onchange: e => ligarFoi(e.target.checked)() }));
const avisoFoi = () => p(T('Vale para os check-ins de hoje em diante. Casa, trabalho, saúde, igreja e escola nunca aparecem.'));
const temFoi = l => { const k = chaveL(l); return !!k && amigos().some(u => foiAm.get(u)?.has(k)) };
function blocoFoi(l) {
  const k = chaveL(l); if (!k) return []; lerFoi(); const q = amigos().filter(u => foiAm.get(u)?.has(k)), pede = meuFoi === null;
  return q.length || pede ? [el('h3', { textContent: T('Amigos que já foram') }), ...q.length ? [el('div', { id: 'gfoi', className: 'foram' }, ...q.slice(0, 12).map(u => el('button', { onclick: () => abrir(u), title: nomeDe(u) }, foto(quemE(u)), el('small', { textContent: nomeDe(u) }))), ...q.length > 12 ? [el('small', { textContent: '+' + (q.length - 12) })] : [])] : [p(T('Nenhum amigo ainda.'))], ...pede ? [chaveFoi(), avisoFoi()] : []] : [];
}
async function contarVisita(l) {
  const k = chaveL(l); if (!k || !disputo() && !ranqueia() || reprova(l.nome)) return; const r = F.doc(db, 'visitas', user.uid + '_' + k), d = (await F.getDoc(r)).data(), n = d ? d.dia < hoje() ? d.n + 1 : d.n : 1;
  if (!d || d.dia < hoje()) {
    const v = { uid: user.uid, n, dia: hoje() }, q = F.doc(db, 'ranking', k), c = k.replace(/m/g, '~').split('-').map(t => +t.replace('~', '-') / 200); let ok = false;
    if (ranqueia()) for (const comT of [true, false]) if (!ok) try { // sem as regras novas, conta só o total
      const tem = (await F.getDoc(q)).exists(), b = F.writeBatch(db); b.set(r, comT || d?.t ? { ...v, t: true } : v); if (comT) b.set(F.doc(db, 'topo', k), { h: { [faixaV(n)]: F.increment(1), ...d?.t && faixaV(n) != faixaV(d.n) ? { [faixaV(d.n)]: F.increment(-1) } : {} } }, { merge: true }); tem ? b.update(q, { n: F.increment(1), em: F.serverTimestamp() }) : b.set(q, { lugar: l.nome.slice(0, 40), tipo: String(l.tipo).slice(0, 40), r: celaR(...c), n: 1, em: F.serverTimestamp() }); await b.commit(); ok = true; rankEm = 0; topoM.delete(k) } catch (e) { console.warn(e) }
    if (!ok) await F.setDoc(r, d?.t ? { ...v, t: true } : v);
  }
  if (!disputo()) return;
  const q = (await F.getDoc(F.doc(db, 'prefeitos', k))).data(); if (n < 2 || q && (q.uid == user.uid ? q.n >= n : q.n >= n)) return;
  const x = { uid: user.uid, ...euPessoa(), n, lugar: l.nome.slice(0, 40), em: F.serverTimestamp() }; await F.setDoc(F.doc(db, 'prefeitos', k), x); prefs.set(k, x); minhasP = null; if (q?.uid != user.uid) mostrarCartao([{ prefeito: l.nome.slice(0, 40), em: Date.now() }]); pintar();
}
let minhasP = null, buscandoP = false;
function minhasPref() { if (!minhasP && !buscandoP) { buscandoP = true; F.getDocs(F.query(F.collection(db, 'prefeitos'), F.where('uid', '==', user.uid))).then(s => { minhasP = s.docs.map(d => d.data()) }, () => { minhasP = [] }).finally(() => { buscandoP = false; pintar() }) } return minhasP || [] }
const mudarDisputa = tentar(async () => {
  if (!disputo()) { guarda.set('lc_pref', user.uid); return }
  const rk = ranqueia(); for (const d of (await F.getDocs(F.query(F.collection(db, 'prefeitos'), F.where('uid', '==', user.uid)))).docs) await F.deleteDoc(d.ref);
  if (rk) guarda.set('lc_rank', user.uid); else await apagarVisitas();
  guarda.set('lc_pref', null); minhasP = null; prefs.clear();
});
const chaveDisputa = () => el('label', { className: 'chave' }, T('Disputar a prefeitura dos lugares'), el('input', { type: 'checkbox', id: 'lpref', checked: disputo(), onchange: mudarDisputa }));
function blocoPref(l) {
  const k = chaveL(l); if (!k) return []; const q = prefeito(k); if (q === null) return []; const eu = q && q.uid == user.uid;
  return [el('h3', { textContent: T('Prefeito do lugar') }), q && !improprio(String(q.nome)) ? el('button', { id: 'gpref', className: 'linha', onclick: () => eu ? ir('eu') : abrir(q.uid) }, foto({ ...limpaPerfil(q), uid: q.uid }), el('span', {}, el('b', { textContent: eu ? T('Você') : String(q.nome).slice(0, 16) }), el('small', { textContent: conta(q.n, T('dia'), T('dias')) + T(' de visita') }))) : p(T('Ninguém ainda. Faça check-in em 2 dias diferentes e o cargo é seu.')), ...disputo() ? [] : [chaveDisputa(), p(T('Todos veem seu nome e quantos dias você foi ao lugar.'))]];
}
// ---- Medalhas: calculadas dos check-ins e do uso, só neste aparelho. Depois de ganha, não se perde
const difer = f => new Set(meus().visitas.filter(f).map(v => v.id)).size, vis = f => meus().visitas.filter(f).length, horaV = v => new Date(v.em).getHours();
const MEDALHAS = [
  ['fogo7', T('Uma semana'), T('Abra o app 7 dias seguidos'), 7, () => seq().max, '#e8710a', 'M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1.500 2 2 2C11 8 11 5.500 12 3Z'],
  ['fogo30', T('Um mês inteiro'), T('Abra o app 30 dias seguidos'), 30, () => seq().max, '#d93025', 'M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1.500 2 2 2C11 8 11 5.500 12 3Z'],
  ['padaria', T('Pão quentinho'), T('Faça check-in em 10 padarias ou cafés'), 10, () => difer(v => ['padaria', 'cafe', 'Cafeteria', 'Café'].includes(v.tipo) || /padaria|panificadora/i.test(v.nome)), '#a4561c', 'M4 9h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4ZM16 10.500h2a2.500 2.500 0 0 1 0 5h-2M8 3v3M12 3v3'],
  ['praca', T('Rei da praça'), T('Faça check-in em 5 praças ou parques'), 5, () => difer(v => v.tipo == 'parque' || /pra[çc]a|parque/i.test(v.nome)), '#188038', 'M12 21v-7M12 3 6 14h12Z'],
  ['treino', T('Tá pago'), T('Faça 10 check-ins na academia'), 10, () => vis(v => v.tipo == 'academia' || /academia|crossfit/i.test(v.nome)), '#00838f', 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12'],
  ['garfo', T('Bom de garfo'), T('Conheça 10 restaurantes'), 10, () => difer(v => v.tipo == 'comida'), '#1a73e8', 'M7 3v8M4.500 3v5a2.500 2.500 0 0 0 5 0V3M7 11v10M17 3c-2 1-3 3.500-3 6.500V13h3M17 3v18'],
  ['mapa100', T('Desbravador'), T('Descubra 100 pedaços do mapa'), 100, () => descobertos().size, '#6b46c9', 'M9 4 3 6.500v13L9 17l6 3 6-2.500v-13L15 7ZM9 4v13M15 7v13'],
  ['cedo', T('Madrugador'), T('Rara: check-in entre 4h e 6h da manhã'), 1, () => vis(v => horaV(v) >= 4 && horaV(v) < 6), '#c2399a', 'M12 5v3M5 9l2 2M19 9l-2 2M4 17h16M7 17a5 5 0 0 1 10 0M8 21h8'],
  ['virada', T('Virada 2027'), T('Rara: abra o app na virada do ano'), 1, () => +(Date.now() >= new Date(2026, 11, 31, 22) && Date.now() < new Date(2027, 0, 1, 6)), '#f5b72e', 'M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3']];
let medG = null, seqG = null;
const lerG = k => { try { return JSON.parse(guarda.get(k + user.uid)) } catch { return null } };
function seq() { if (seqG?.uid != user.uid) seqG = { dia: 0, n: 0, max: 0, ...lerG('lc_seq_'), uid: user.uid }; const h = hoje(); if (seqG.dia != h) { seqG.n = seqG.dia == h - 1 ? seqG.n + 1 : 1; seqG.dia = h; seqG.max = Math.max(seqG.max, seqG.n); guarda.set('lc_seq_' + user.uid, JSON.stringify(seqG)) } return seqG }
const ganhas = () => { if (medG?.uid != user.uid) medG = { uid: user.uid, m: lerG('lc_med_') || {} }; return medG.m };
function conferirMedalhas() { const g = ganhas(); seq(); for (const [id, nome, , meta, f, cor, ic] of MEDALHAS) if (!g[id] && f() >= meta) { g[id] = Date.now(); guarda.set('lc_med_' + user.uid, JSON.stringify(g)); mostrarCartao([{ medalha: id, nome, cor, ic }]) } }
const broche = (cor, ic, tem) => { const i = el('i', { className: 'broche' + (tem ? '' : ' falta') }); i.style.setProperty('--cor', cor); i.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic}"/></svg>`; return i };
const STATUS = ['☕ Tomando café', '🍕 Comendo', '💪 Treinando', '⚽ Jogando bola', '🎬 Vendo filme', '🚗 Na estrada', '📚 Estudando', '🎉 Na festa', '😴 Descansando'];
let rascSt = null, stNovo = ''; // stNovo: status que os amigos ainda não souberam
const porStatus = t => () => { t = junta(t).slice(0, 40); erro = reprova(t); if (erro) return pintar(); const g = meuA(); g.st = t; g.stAte = t ? Date.now() + 4 * 36e5 : 0; guardarA(); rascSt = null; stNovo = t; const inv = modo == 'nada'; republicar(); ir(t && inv ? 'ver' : '') };
// Mapa descoberto: quadrados de uns 100 m por onde a pessoa passou. Fica só neste aparelho; amigos veem só a quantidade
let desc = null, nevoa = null;
function descobertos() { if (desc?.uid != user.uid) { let l = []; try { l = JSON.parse(guarda.get('lc_desc_' + user.uid)) || [] } catch { } desc = { uid: user.uid, s: new Set(l) } } return desc.s }
function descobrir() { if (!user || !minha || minha.prec > 80) return; const s = descobertos(), k = Math.round(minha.lat * 1000) + '_' + Math.round(minha.lng * 1000); if (s.has(k) || s.size >= 60000) return; s.add(k); guarda.set('lc_desc_' + user.uid, JSON.stringify([...s])); desenharNevoa() }
const nevoaLigada = () => user && guarda.get('lc_nevoa') == user.uid;
function desenharNevoa() {
  if (!nevoaLigada()) { nevoa?.remove(); nevoa = null; return }
  if (!nevoa) { if (!mapa.getPane('nevoa')) { const n = mapa.createPane('nevoa'); n.style.zIndex = 250; n.style.pointerEvents = 'none' } nevoa = el('canvas'); mapa.getPane('nevoa').append(nevoa) }
  const t = mapa.getSize(), e = Math.min(devicePixelRatio || 1, 2), g = nevoa.getContext('2d'); nevoa.width = t.x * e; nevoa.height = t.y * e; nevoa.style.cssText = `width:${t.x}px;height:${t.y}px`; L.DomUtil.setPosition(nevoa, mapa.containerPointToLayerPoint([0, 0]));
  g.scale(e, e); g.fillStyle = document.documentElement.dataset.tema == 'escuro' ? '#000b' : '#5a6070b0'; g.fillRect(0, 0, t.x, t.y); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  const b = mapa.getBounds().pad(.1); for (const k of descobertos()) { const [la, ln] = k.split('_').map(x => x / 1000); if (!b.contains([la, ln])) continue; const p0 = mapa.latLngToContainerPoint([la, ln]), r = Math.max(3, Math.abs(mapa.latLngToContainerPoint([la + .0009, ln]).y - p0.y)); g.beginPath(); g.arc(p0.x, p0.y, r, 0, 7); g.fill() }
}
// Achar meu celular: a última posição deste aparelho, visível só para a própria conta, mesmo no modo Invisível
let ultAp = 0, aparelhos = null, apA = null;
const idAp = () => { let i = guarda.get('lc_aparelho'); if (!/^[a-z0-9]{6,16}$/.test(i || '')) guarda.set('lc_aparelho', i = Math.random().toString(36).slice(2, 12).padEnd(6, '0')); return user.uid + '_' + i };
const apLigado = () => guarda.get('lc_achar') == user.uid;
const nomeAp = () => { const a = navigator.userAgent; return /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? T('Celular Android') : /Windows/.test(a) ? T('Computador Windows') : /Mac/.test(a) ? 'Mac' : T('Outro aparelho') };
const salvarAp = () => grava(F.doc(db, 'aparelhos', idAp()), { uid: user.uid, nome: nomeAp(), lat: minha.lat, lng: minha.lng, prec: Math.round(minha.prec), em: F.serverTimestamp(), ...bateria == null ? {} : { bat: bateria } });
function aparelho(t) { if (!apLigado() || t - ultAp < 60000) return; ultAp = t; salvarAp().catch(e => console.warn(e)) }
async function verAps() { try { const s = await F.getDocs(F.query(F.collection(db, 'aparelhos'), F.where('uid', '==', user.uid))); aparelhos = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => Number.isFinite(d.lat) && Number.isFinite(d.lng)).sort((a, b) => quando(b.em) - quando(a.em)) } catch (e) { falha(e); aparelhos = [] } pintar() }
const irAchar = () => { ir('achar'); aparelhos = null; if (watch == null && apLigado()) gps(); verAps() };
const ligarAp = tentar(async () => {
  if (apLigado()) { await F.deleteDoc(F.doc(db, 'aparelhos', idAp())); guarda.set('lc_achar', null) }
  else { if (!minha) { if (watch == null) gps(); erro = erro || T('Procurando sua localização. Toque de novo em alguns segundos.'); return } await salvarAp(); ultAp = Date.now(); guarda.set('lc_achar', user.uid) }
  await verAps();
});
const mudar = m => tentar(async () => {
  if (m != 'nada' && !temNome()) return ir('eu');
  if (user && m == 'todos') await semFiltro();
  modo = m; guarda.set('lc_modo', m); ultExato = ultArea = null; someAntes = 0; if (user && m == 'nada' && meuA().ate) { meuA().ate = 0; guardarA() }
  if (m == 'nada') { trava?.release?.().catch(() => { }); trava = null } else { if (watch == null) gps(); publicar(); if (!NATIVO) navigator.wakeLock?.request('screen').then(w => { trava = w }, () => { }) }
  if (!user) return;
  if (m != 'todos') await F.deleteDoc(F.doc(db, 'publico', user.uid));
  if (m == 'nada') await F.deleteDoc(F.doc(db, 'exato', user.uid));
  if (meuC().para != 'nada') { passar(); await mandarPassos() }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && NATIVO && pediuN) ligarNotif(); if (!document.hidden && watch != null) { gps(); if (modo != 'nada' && !NATIVO) navigator.wakeLock?.request('screen').then(w => { trava = w }, () => { }) } });

// Dentro do Instagram, Facebook, TikTok e parecidos o Google recusa o login: a pessoa precisa abrir no navegador do celular
const DENTRO = !NATIVO && /Instagram|FBAN|FBAV|FB_IAB|musical_ly|Bytedance|TikTok|LinkedInApp|Snapchat|Threads|Barcelona|; wv\)/i.test(navigator.userAgent), noAndroid = /Android/i.test(navigator.userAgent);
let copiouL = false;
const copiarL = async () => { try { await navigator.clipboard.writeText(location.href); copiouL = true } catch { const i = el('input', { value: location.href, readOnly: true }); document.body.append(i); i.select(); copiouL = document.execCommand('copy'); i.remove() } pintar() };
// Só na web: leva para baixar o app. No Android vai direto aos 2 passos da Play Store; nos outros, à página com QR code
const noIphone = !NATIVO && /iPhone/.test(navigator.userAgent), NA_APPLE = 'https://apps.apple.com/br/app/id6854197466', PAG_APP = noIphone ? NA_APPLE : noAndroid ? 'android.html' : 'links.html?app' , linkApp = () => { if (NATIVO) return []; const a = el('a', { id: 'eapp', className: 'bt clara capp', href: PAG_APP, target: '_blank', rel: 'noopener' }, icone('baixar'), el('span', { textContent: T('Baixar o app') })); return [a] };
const telaDentro = () => [h(T('Abra no navegador')), p(T('O Google não deixa entrar por dentro deste aplicativo. No navegador do celular funciona.')), ...faixaCem(),
  ...noAndroid ? [el('a', { id: 'dabre', className: 'bt', href: `intent://${location.host}${location.pathname}${location.search}${location.hash}#Intent;scheme=https;end`, textContent: T('Abrir no navegador') })] : [],
  el('ol', { className: 'passos' }, ...[T('Toque nos três pontinhos, no alto da tela.'), T('Escolha abrir no navegador.')].map(t => el('li', { textContent: t }))), botao('dcopia', copiouL ? T('Link copiado') : T('Copiar o link'), copiarL, 'sec')];
// Antes de entrar, a pessoa já mexe no mapa. Só aparecem exemplos inventados, com esse nome escrito: ninguém de verdade é mostrado a quem não entrou
let exemplos = [], tocouEx = false, saiuV = false, vendoB = '';
const vitrine = () => !user && !carregando && tela == 'entrar' && !voltouS && !saiuV;
const telaVitrine = () => [h(T('Veja quem está por perto')), p(vendoB == 'nao' ? T('Não consegui ver sua localização. Você pode mexer no mapa com o dedo.') : tocouEx ? T('Este é só um exemplo. Entre para ver as pessoas de verdade.') : T('Mexa no mapa à vontade. Ninguém vê você até entrar.')), ...faixaCem(),
  el('div', { className: IOS && APPLE ? 'uma' : 'duas' }, ...botaoApple(), DENTRO ? botao('ventra2', T('Entrar'), () => { saiuV = true; pintar() }) : botao('ventrar', T('Entrar com Google'), entrar), ...NATIVO || vendoB ? [] : [botao('vbairro', T('Ver meu bairro'), verBairro, 'sec')]), botao('vjogo', T('🌎 Jogar Onde fica?'), jogar, 'sec'), ...linkApp(), textos(T('Ao entrar, você aceita os '))];
// Uma leitura só, que não é guardada nem enviada ao LiveCity
const verBairro = () => { vendoB = 'sim'; pintar(); navigator.geolocation ? navigator.geolocation.getCurrentPosition(o => { if (user) return; mapa.setView([o.coords.latitude, o.coords.longitude], 16, { animate: false }); porExemplos(true) }, () => { vendoB = 'nao'; pintar() }, { timeout: 15000, maximumAge: 60000 }) : (vendoB = 'nao', pintar()) };
function porExemplos(denovo) {
  const quer = vitrine(); if (exemplos.length && (!quer || denovo)) { for (const m of exemplos) m.remove(); exemplos = [] } if (!quer || exemplos.length) return;
  const t = mapa.getSize(), alto = Math.max(200, t.y - $('folha').offsetHeight), toca = () => { tocouEx = true; pintar() };
  const poe = (x, y, html, nome, tam, meio) => exemplos.push(L.marker(mapa.containerPointToLatLng([t.x * x, alto * y]), { icon: L.divIcon({ className: tam ? 'pino' : 'pplaca', html, iconSize: tam || [0, 0], ...meio ? { iconAnchor: meio } : {} }), alt: nome }).addTo(mapa).on('click', toca));
  for (const [n, cor, x, y] of [['Ana', '#e3165f', .24, .26], ['Léo', '#1769d2', .74, .4], ['Bia', '#0a8f4f', .26, .68]]) { const c = el('div', { className: 'on' }, foto({ nome: n, cor, foto: '' }), el('span', { textContent: T`Exemplo: ${n}` })); poe(x, y, c, T`Exemplo: ${n}`, [110, 72], [55, 24]) }
  poe(.66, .72, el('div', { className: 'placa' }, el('span', { textContent: T('Exemplo: Vôlei às 19h') })), T('Exemplo: Vôlei às 19h'));
}
const credApple = async () => new F.OAuthProvider('apple.com').credential(await tokenApple()), entrarApple = tentar(async () => F.signInWithCredential(auth, await credApple())), botaoApple = () => { if (!IOS || !APPLE) return []; const b = botao('eapple', T('Entrar com a Apple'), entrarApple, 'pri maca'); b.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.040-2.040.027-3.910 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.090 1.013 1.454 2.208 3.090 3.792 3.039 1.520-.065 2.090-.987 3.935-.987 1.831 0 2.350.987 3.960.948 1.637-.026 2.676-1.480 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.220-4.857-.026-3.040 2.480-4.494 2.597-4.559-1.429-2.090-3.623-2.324-4.390-2.376-2-.156-3.675 1.090-4.610 1.090zM15.530 3.830c.843-1.012 1.400-2.427 1.245-3.830-1.207.052-2.662.805-3.532 1.818-.780.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>'); return [b] };
const entrar = tentar(async () => NATIVO ? F.signInWithCredential(auth, F.GoogleAuthProvider.credential(await tokenGoogle())) : F.signInWithPopup(auth, new F.GoogleAuthProvider()));
const deslogar = tentar(async () => { await mudar('nada')(); await desligarNotif(); guarda.set('lc_pos', null); await F.signOut(auth); if (NATIVO) sairGoogle() });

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
const salvarDisc = tentar(async () => { const { pontos, lideres } = apurar(prova.r); const u = user.uid; await F.setDoc(F.doc(db, 'disc', u), { cor: lideres[0], pontos, em: F.serverTimestamp() }); if (user?.uid == u && !disc) recebeDisc({ cor: lideres[0], pontos }) });
// O servidor já confirmou: mostra o resultado mesmo se a escuta atrasar
function recebeDisc(x) { disc = x; prova = null; guarda.set('lc_prova', null); ultExato = ultArea = null; salvarPerfil(); publicar() }

// ---- Lugares: visitas e trabalho ficam só neste aparelho, separados por conta
let lug = null, mapaLug = null, buscando = false, semBusca = 0;
const FIXOS = [['casa', 'Sua casa', T('Minha casa é aqui'), T('Esquecer minha casa')], ['trabalho', 'Seu trabalho', T('Meu trabalho é aqui'), T('Esquecer meu trabalho')]];
const VAZIO = () => ({ ligado: false, casa: null, trabalho: null, visitas: [], marcados: [] });
const nomeTipo = t => TD(Object.hasOwn(TIPOS_LUGAR, t) ? TIPOS_LUGAR[t] : TIPOS_MAPA[t]?.[0] || t); // lugar marcado à mão usa o próprio nome como tipo
let buscaLug = '';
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
  return perto([...FIXOS.flatMap(([id, nome]) => { const t = meus()[id]; return t ? [{ id, tipo: id, nome, c: [t.lat, t.lng, t.lat, t.lng] }] : [] }), ...meus().marcados.map(x => ({ ...x, c: [x.lat, x.lng, x.lat, x.lng] })), ...l], minha, dist, max);
}
// Conquista: a cada 100 lugares novos, 1 rubi. Cada lugar conta uma vez; marcados à mão a menos de 60 m um do outro contam como um só
const META = 100;
const novosLug = () => { const m = meus(); return Math.max(0, (m.unicos?.length || 0) - (m.pagos || 0) * META) };
function contarLugar(l) {
  const m = meus(); m.unicos ??= []; if (l.tipo == 'casa' || !minha || m.unicos.some(u => u[0] == l.id)) return;
  const mao = /^m\d+$/.test(l.id), c = [+minha.lat.toFixed(4), +minha.lng.toFixed(4)];
  if (mao && m.unicos.some(u => u[3] && dist({ lat: u[1], lng: u[2] }, minha) < 60)) return;
  m.unicos.push([l.id, ...c, mao ? 1 : 0]);
}
// ---- "Onde fica?": o jogo do dia fica em jogo.js. Aqui vão o resultado de quem tem conta, os placares e o rubi (3 dias seguidos a menos de 1 km)
let temJogo = false, mosca1 = false, provouJ = '', jogoEnv = '', placarJ = null, placarEm = 0, abaJ = 'amigos';
const provaJogo = () => F.getDoc(F.doc(db, 'versao', '20270101a')).then(async () => { mosca1 = await F.getDoc(F.doc(db, 'versao', '20270101b')).then(() => true, () => false); temJogo = true; enviarJogo() }, () => { }), semanaJ = d => Math.floor((d + 3) / 7); // semana de segunda a domingo
const moscas = () => carteira?.mqd >= hoje() - 1 ? carteira.mq || 0 : 0;
async function enviarJogo() {
  const j = jogoHoje(), u = user?.uid; if (!temJogo || !j || !u || !cad?.nasc || !temNome() || !carteira || meuB === undefined || enviando || jogoEnv == u + j.dia || guarda.get('lc_jogoe') == u + j.dia) return; jogoEnv = u + j.dia; // uma tentativa por vez
  const b = meuB?.b || '', w = F.writeBatch(db), sem = semanaJ(j.dia), rb = b && F.doc(db, 'jogob', sem + '_' + b); let c = null; enviando = true;
  try {
    if ((await F.getDoc(F.doc(db, 'jogo', u + '_' + j.dia))).exists()) { guarda.set('lc_jogoe', u + j.dia); return } // já jogou em outro aparelho: vale o primeiro
    w.set(F.doc(db, 'jogo', u + '_' + j.dia), { uid: u, dia: j.dia, pts: j.pts, km: j.km, t: j.t, b, em: F.serverTimestamp() });
    if (rb) (await F.getDoc(rb)).exists() ? w.update(rb, { n: F.increment(1), s: F.increment(j.pts) }) : w.set(rb, { b, sem, n: 1, s: j.pts });
    if (j.mosca && (mosca1 || j.km <= .1) && (carteira.mqd || 0) < j.dia) { const n = carteira.mqd == j.dia - 1 ? carteira.mq + 1 : 1; c = { ...carteira, saldo: carteira.saldo + (n % 3 ? 0 : 1), mq: n, mqd: j.dia, op: 'mosca', ref: '' }; w.set(F.doc(db, 'carteiras', u), c) }
    await w.commit(); if (user?.uid != u) return; if (c) carteira = c; guarda.set('lc_jogoe', u + j.dia); lerPlacarJ(true);
  } catch (e) { console.warn(e); if (e.code != 'permission-denied') setTimeout(() => { jogoEnv = '' }, 20000) } finally { enviando = false; pintar(); redesenhaJogo() }
}
async function lerPlacarJ(ja) {
  if (!temJogo || !user || !ja && Date.now() - placarEm < 6e4) return; placarEm = Date.now(); const d = hoje(), u = user.uid;
  const am = (await Promise.all([u, ...amigos().slice(0, 40)].map(x => F.getDoc(F.doc(db, 'jogo', x + '_' + d)).then(y => y.data(), () => null)))).filter(Boolean).sort((a, b) => b.pts - a.pts || a.km - b.km);
  let bs = []; try { bs = (await F.getDocs(F.query(F.collection(db, 'jogob'), F.where('sem', '==', semanaJ(d)), F.limit(200)))).docs.map(x => x.data()).sort((a, b) => b.s - a.s).slice(0, 10); bs = (await Promise.all(bs.map(async x => { const f = bairros?.find(y => y.id == x.b) || await F.getDoc(F.doc(db, 'bairros', x.b)).then(y => y.exists() ? fichaB(y) : null); return f && !improprio(f.nome + ' ' + f.cid) ? { ...x, nome: f.nome, cid: f.cid } : null }))).filter(Boolean) } catch (e) { console.warn(e) }
  if (user?.uid == u) { placarJ = { dia: d, am, bs }; redesenhaJogo() }
}
const sairJogo = fn => () => { document.getElementById('jx')?.click(); fn() };
function placarDoJogo() {
  if (!user) return [botao('jentra', T('Entrar e disputar com amigos'), sairJogo(() => pintar()), 'sec')]; if (!temJogo) return []; lerPlacarJ();
  const pl = placarJ?.dia == hoje() ? placarJ : null, aba = (k, t) => { const b = botao('ja' + k, t, () => { abaJ = k; redesenhaJogo() }, 'esc'); b.setAttribute('aria-pressed', abaJ == k); return b }, n = moscas(), hj = jogoHoje()?.mosca;
  const lin = (i, a, t, v, meu) => el('div', { className: 'jlin' + (meu ? ' eu' : '') }, el('i', { textContent: i + 1 }), ...a, el('span', { textContent: t }), el('b', { textContent: v }));
  return [...n ? [p(hj && n % 3 == 0 ? T('🎯 3 dias seguidos na mosca: você ganhou 1 rubi!') : T`🎯 ${n % 3} de 3 dias seguidos na mosca para ganhar 1 rubi`)] : [p(T('🎯 3 dias seguidos a menos de 1 km valem 1 rubi'), 'dica')], el('div', { className: 'dois', role: 'group' }, aba('amigos', T('Amigos')), aba('bairros', T('Bairros'))),
    ...!pl ? [p(T('Carregando…'))] : abaJ == 'amigos' ? [...pl.am.map((x, i) => lin(i, [foto(x.uid == user.uid ? euFoto() : quemE(x.uid))], x.uid == user.uid ? T('Você') : nomeDe(x.uid), x.pts, x.uid == user.uid)), ...pl.am.length < 2 ? [p(T('Nenhum amigo jogou hoje ainda.'))] : []]
      : [...pl.bs.map((x, i) => lin(i, [], x.nome + ' · ' + x.cid, x.s, x.b == meuB?.b)), ...pl.bs.length ? [] : [p(T('Nenhum bairro pontuou nesta semana.'))], ...meuB === null ? [botao('jbai', T('Escolher meu bairro'), sairJogo(irBairros), 'sec')] : [p(T('Pontos somados de segunda a domingo.'), 'dica')]]];
}
const jogar = () => { cartaoM = null; abrirJogo({ placar: placarDoJogo, aoAcabar: () => { jogoEnv = ''; enviarJogo(); pintar() }, aoFechar: pintar }) };
// Faísca: dias seguidos abrindo o app. A cada 3 dias seguidos, 1 rubi. Fica na carteira, então vale em qualquer aparelho
let faiscaN = 0, faiscaDia = 0; // o último dia em que este aparelho tentou
const fogo = () => carteira?.fqd >= hoje() - 1 ? carteira.fq || 0 : 0, faltaF = n => 3 - n % 3;
async function acender() {
  const h = hoje(); if (faiscaDia == h || !carteira || !cad?.nasc || enviando || document.hidden) return; faiscaDia = h; if (carteira.fqd >= h) return; const u = user.uid;
  try {
    const n = carteira.fqd == h - 1 ? (carteira.fq || 0) + 1 : 1, c = { ...carteira, saldo: carteira.saldo + (n % 3 ? 0 : 1), fq: n, fqd: h, op: 'faisca', ref: '' }; await F.setDoc(F.doc(db, 'carteiras', u), c);
    if (user?.uid != u) return; carteira = c; if (n > 1) faiscaN = n; pintar();
  } catch (e) { console.warn(e); if (e.code != 'permission-denied') faiscaDia = 0 }
}
const CHAMA = '<svg class="chama" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.500 2c.700 3.800 6 6 6 11.700A6.500 6.500 0 0 1 12 20.500a6.500 6.500 0 0 1-6.500-6.800c0-2.500 1.300-4.300 2.700-5.700.200 1.600.900 2.500 1.800 2.900C9.700 7.500 10.300 4.300 12.500 2Z" fill="#ff7a1a"/><path d="M12.200 11.500c.300 1.700 2.600 2.600 2.600 5a2.800 2.800 0 0 1-5.600 0c0-2 1.900-2.900 3-5Z" fill="#ffd23f"/></svg>';
const textoF = n => n % 3 ? faltaF(n) == 1 ? T('Falta 1 dia para ganhar 1 rubi') : T`Faltam ${faltaF(n)} dias para ganhar 1 rubi` : T('Você ganhou 1 rubi hoje');
const conquistar = tentar(async () => {
  if (enviando || !carteira || novosLug() < META) return; enviando = true; pintar();
  try {
    if ((carteira.diac || 0) >= hoje()) { erro = T('Só dá para resgatar uma conquista por dia. Volte amanhã.'); return }
    await F.setDoc(F.doc(db, 'carteiras', user.uid), { ...carteira, saldo: carteira.saldo + 1, conq: (carteira.conq || 0) + 1, diac: hoje(), op: 'lugares', ref: '' });
    meus().pagos = (meus().pagos || 0) + 1; guardarLug(); ir('conquista');
  } finally { enviando = false }
});
const explorador = () => { const n = Math.min(novosLug(), META), b = el('i'); b.style.width = n / META * 100 + '%'; return el('div', { className: 'meta' }, el('div', {}, el('b', { textContent: T('Conquista Explorador') + (carteira?.conq ? ' ' + (carteira.conq + 1) : '') }), el('small', { textContent: T`${n} de ${META} lugares novos` })), el('div', { className: 'prog' }, b), n < META ? el('small', { textContent: T('Vale 1 rubi. Cada lugar conta uma vez.') }) : botao('mconq', T('Resgatar 1 rubi'), conquistar, enviando ? 'pri espera' : 'pri')) };
const medalha = n => { const s = el('i', { className: 'medalha' }); s.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="#f5b72e"/><circle cx="60" cy="60" r="44" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><path d="M60 92C44 74 36 64 36 52a24 24 0 0 1 48 0c0 12-8 22-24 40Z" fill="#fff"/><path d="M60 40l3.700 7.600 8.300 1.200-6 5.900 1.400 8.300L60 59l-7.400 4 1.400-8.300-6-5.900 8.300-1.200Z" fill="#f5b72e"/></svg>'; return s };
// Nome do trabalho: a frase só vai para os amigos se a pessoa tocar em mostrar
let rascTr = null;
const guardarTrab = mostra => () => {
  const nome = junta(rascTr.nome).slice(0, 30); erro = nome.length < 2 ? T('Escreva o nome do trabalho.') : reprova(nome); if (erro) return pintar();
  Object.assign(meus().trabalho, { nome, prep: rascTr.prep, mostra }); rascTr = null; guardarLug(); ultExato = null; publicar(); pintar();
};
function blocoTrab(t) {
  if (t.nome && !rascTr) return [el('h3', { textContent: T('Seu trabalho') }), el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: TD(fraseTrab(t)) }), el('small', { textContent: t.mostra ? T('Amigos veem quando você está lá com o app aberto') : T('Só você vê') })), botao('tmuda', T('Mudar'), () => { rascTr = { nome: t.nome, prep: t.prep }; pintar() }, 'sec'))];
  rascTr ??= { nome: '', prep: EN ? 'em' : 'na' }; const v = () => EN ? `${perfil.nome} is working at ${junta(rascTr.nome) || '…'}` : `${perfil.nome} está ${fraseTrab({ nome: junta(rascTr.nome) || '…', prep: rascTr.prep }).toLowerCase().slice(0, 12)}${fraseTrab({ nome: junta(rascTr.nome) || '…', prep: rascTr.prep }).slice(12)}`;
  return [el('h3', { textContent: T('Onde você trabalha?') }), el('input', { id: 'tnome', className: 'txt', maxLength: 30, autocomplete: 'off', placeholder: T('Nome do trabalho'), ariaLabel: T('Nome do trabalho'), value: rascTr.nome, oninput: e => { rascTr.nome = e.target.value; const x = $('tfrase'); if (x) x.textContent = v() } }),
    ...EN ? [] : [el('div', { className: 'partes' }, ...['na', 'no', 'em'].map(k => { const b = botao('tp' + k, k, () => { rascTr.prep = k; pintar() }, 'esc'); b.setAttribute('aria-pressed', rascTr.prep == k); return b }))], el('p', { id: 'tfrase', textContent: v() }), botao('tmostra', T('Mostrar para amigos quando eu estiver lá'), guardarTrab(true)), botao('tso', T('Guardar só para mim'), guardarTrab(false), 'sec')];
}
const jaFoi = l => meus().visitas.some(v => v.id == l.id && Date.now() - v.em < 4 * 3600000 && !(virAgora() && v.em < VIR_I));
const palpite = () => {
  if (!user || !minha || minha.prec > 100) return null; const l = proximos(30 + Math.min(minha.prec, 30));
  return l.find(x => x.tipo == 'casa') || l.find(x => !jaFoi(x)); // em casa não sugere os vizinhos
};
const marcar = nome => {
  const m = meus(), aqui = { lat: minha.lat, lng: minha.lng }, fixo = { Casa: 'casa', Trabalho: 'trabalho' }[nome]; let l;
  if (fixo) { m[fixo] = aqui; l = { id: fixo, tipo: fixo, nome: FIXOS.find(f => f[0] == fixo)[1] } }
  else if (!(l = m.marcados.find(x => x.nome == nome && dist(x, minha) < 60))) { l = { id: 'm' + Date.now(), tipo: Object.keys(TIPOS_LUGAR).find(k => TIPOS_LUGAR[k] == nome) || nome, nome, ...aqui }; m.marcados = [l, ...m.marcados].slice(0, 100) }
  const soCasa = fixo == 'casa' && !virAgora(); if (!soCasa) visitar(l)(); guardarLug(); feito(l.nome, soCasa);
};
let feitoL = null, ultV = null; const feito = (nome, casa) => { feitoL = { nome, casa }; ir('feito') };
const visitar = l => () => { ultV = l; const m = meus(); if (!jaFoi(l)) m.visitas = [{ id: l.id, tipo: l.tipo, nome: l.nome, em: Date.now(), k: reprova(l.nome) ? '' : chaveL(l) }, ...m.visitas].slice(0, 300); contarLugar(l); guardarLug(); contarVisita(l).catch(e => console.warn(e)); contarFoi(l).then(() => pintar()).catch(e => console.warn(e)); if (!['casa', 'trabalho'].includes(l.tipo) && !reprova(l.nome)) anotar(`Fez check-in: ${l.nome}`); pintar() };
const ligarLug = () => { meus().ligado = true; guardarLug(); semBusca = 0; if (watch == null) gps(); procurar(); pintar() };
const dia = ms => new Date(ms).toLocaleDateString(LOC, { day: 'numeric', month: 'short' });

// ---- Últimos movimentos e SOS. O registro nasce neste aparelho, com o app aberto, e só vai para quem a pessoa escolher
const QUEM = { familia: T('sua família'), amigos: T('todos os seus amigos') }, DIA24 = 864e5;
let perguntouT = false, viuC = false, meuP = null, ouvPassos = new Map(), passosDe = new Map(), bateria = null, batEnv = null, sosA = null, sosT = 0, cartaoM = null, cartaoT = 0, abriu = false, confirmados = new Set();
function meuC() { if (meuP?.uid != user.uid) { meuP = { para: 'nada', l: [], onde: '', visto: 0, sos: null }; try { Object.assign(meuP, JSON.parse(guarda.get('lc_passos_' + user.uid)) || {}) } catch { } meuP.uid = user.uid } return meuP }
const guardarC = () => guarda.set('lc_passos_' + user.uid, JSON.stringify(meuC()));
const familia = () => amigos().filter(u => { const l = lacoDe(u); return l?.ok && l.tipo != 'melhor' });
const lerPassos = l => (Array.isArray(l) ? l : []).slice(0, 20).map(x => { const m = /^(\d{12,14})\|([^]{1,80})$/.exec(String(x)); return m && !improprio(m[2]) ? { em: Math.min(+m[1], Date.now()), txt: m[2] } : null }).filter(x => x && Date.now() - x.em < DIA24).sort((a, b) => b.em - a.em);
function pararPassos() { for (const o of ouvPassos.values()) o.f(); ouvPassos.clear(); passosDe.clear(); meuP = cartaoM = null; abriu = false; clearTimeout(cartaoT) }
function ouvirPassos(noServidor) {
  confirmados = noServidor;
  for (const [u, o] of ouvPassos) if (amizades.get(u)?.status != 'aceita') { o.f(); ouvPassos.delete(u); passosDe.delete(u) }
  for (const [u, a] of amizades) {
    const k = a.laco?.ok ? a.laco.tipo : ''; if (a.status != 'aceita' || !noServidor.has(u) || ouvPassos.get(u)?.k == k) continue; // laço novo pode abrir ou fechar o acesso
    ouvPassos.get(u)?.f(); const o = { k, f: () => { } }; ouvPassos.set(u, o);
    o.f = F.onSnapshot(F.doc(db, 'passos', u), d => {
      const x = d.data({ serverTimestamps: 'estimate' }), antes = passosDe.get(u); if (!x) passosDe.delete(u);
      else { const s = x.sos; passosDe.set(u, { l: lerPassos(x.l), em: quando(x.em), bat: Number.isInteger(x.bat) && x.bat >= 0 && x.bat <= 100 ? x.bat : null, sos: s && Number.isFinite(s.lat) && Number.isFinite(s.lng) ? { lat: s.lat, lng: s.lng, em: quando(s.em) } : null }) }
      const novo = passosDe.get(u)?.l[0]; if (abriu && novo && lacoDe(u)?.ok && novo.em > (antes?.l[0]?.em || 0) && Date.now() - novo.em < 6e5) mostrarCartao([{ u, ...novo }]); pintar();
    }, () => { passosDe.delete(u); pintar(); setTimeout(() => { if (ouvPassos.get(u) == o) { ouvPassos.delete(u); ouvirPassos(confirmados) } }, 120000) }); // ainda sem acesso: tenta de novo mais tarde
  }
}
const sosDe = u => { const s = passosDe.get(u)?.sos; return s && Date.now() - s.em < 12 * 36e5 ? s : null };
function movs() {
  const f = new Set(familia()), g = [...passosDe].flatMap(([u, x]) => x.l.map(y => ({ u, fam: f.has(u), ...y })));
  if (iaLigada()) for (const m of MORADORES) if (iaStatus(m.id) == 'amigo') g.push(...movimentos(m).slice(0, 2).map(y => ({ ia: m, ...y })));
  return g.sort((a, b) => b.em - a.em);
}
const quemMov = x => x.ia ? x.ia.nome : nomeDe(x.u);
const resumoMov = () => { const g = movs(), x = g.find(x => x.fam) || g.find(x => !x.ia) || g[0]; return x ? `${quemMov(x)}: ${TD(x.txt)}, ${ha(x.em)}` : T('Chegadas, saídas e check-ins') };
async function mandarPassos() {
  const c = meuC(), r = F.doc(db, 'passos', user.uid), vis = c.para != 'nada' && modo != 'nada', para = c.sos?.para || c.para;
  if (!vis && !c.sos) return F.deleteDoc(r);
  const d = { para, l: vis && para == c.para && !(c.sos && filtra()) ? c.l : [], em: F.serverTimestamp() }; if (bateria != null) d.bat = batEnv = bateria;
  if (c.sos) d.sos = { lat: c.sos.lat, lng: c.sos.lng, em: F.serverTimestamp() };
  await grava(r, d);
}
const mandarQuieto = () => mandarPassos().catch(e => console.warn(e));
function anotar(txt) {
  const c = meuC(); if (c.para == 'nada' || modo == 'nada') return;
  c.l = [Date.now() + '|' + txt.replaceAll('|', ' ').slice(0, 60), ...c.l].filter(x => Date.now() - parseInt(x) < DIA24).slice(0, 12); guardarC(); mandarPassos().then(() => { if (txt == 'Chegou em casa') avisar(filtra() ? 'casaf' : 'casa') }).catch(e => console.warn(e));
}
// Chegadas e saídas. Se o app ficou fechado, não inventa a hora: diz só onde a pessoa está
function passar() {
  if (!user || !minha) return; const c = meuC(), t = Date.now();
  if (c.sos && t - sosT > 30000) { sosT = t; Object.assign(c.sos, { lat: minha.lat, lng: minha.lng }); guardarC(); mandarQuieto() }
  if (c.para == 'nada' || modo == 'nada' || minha.prec > 150) return;
  const m = meus(), d = k => m[k] ? dist(m[k], minha) : Infinity, falta = t - (c.visto || 0), seguido = falta < 15 * 6e4, era = c.onde;
  const nome = m.trabalho?.nome && m.trabalho.mostra ? `${m.trabalho.prep} ${m.trabalho.nome}` : 'ao trabalho', em = nome == 'ao trabalho' ? 'no trabalho' : nome;
  if (c.onde && d(c.onde) > 250) { if (seguido && m[c.onde]) anotar(c.onde == 'casa' ? 'Saiu de casa' : 'Saiu do trabalho'); c.onde = '' }
  if (!c.onde) c.onde = d('casa') < 100 ? 'casa' : d('trabalho') < 150 ? 'trabalho' : '';
  c.visto = t; if (c.onde && (c.onde != era || falta > 3 * 36e5)) anotar(seguido ? c.onde == 'casa' ? 'Chegou em casa' : 'Chegou ' + nome : c.onde == 'casa' ? 'Está em casa' : 'Está ' + em); guardarC();
}
const escolherPassos = k => tentar(async () => {
  const c = meuC(), era = c.para; c.para = k; if (k == 'nada') { c.l = []; c.onde = '' }
  try { await mandarPassos(); if (k != 'nada' && watch == null) gps(); if (era == 'nada') { c.visto = 0; c.onde = '' } passar(); guardarC() } catch (e) { c.para = era; guardarC(); throw e }
});
// "Avisar que cheguei": a pessoa avisa que saiu e o app manda outra mensagem na chegada. O trajeto fica só no aparelho; vão apenas as duas mensagens
let ida = null, rascY = null, perguntouY = 0; // ida: { u, para, quem, ate, falta }
const indo = () => { if (ida?.u != user?.uid) { ida = null; try { const x = JSON.parse(guarda.get('lc_ida_' + user.uid)); if (x && Array.isArray(x.quem)) ida = { ...x, u: user.uid } } catch { } ida ??= { u: user.uid } } return ida.quem ? ida : null };
const guardarIda = t => { ida = t ? { ...t, u: user.uid } : { u: user.uid }; guarda.set('lc_ida_' + user.uid, t ? JSON.stringify(ida) : null) };
const pertoIda = k => { const d = meus()[k]; return !!d && !!minha && minha.prec <= 150 && dist(d, minha) < 120 };
const quemIda = () => { let l = null; try { l = JSON.parse(guarda.get('lc_quemida_' + user.uid)) } catch { } l = (Array.isArray(l) ? l : []).filter(u => amizades.get(u)?.status == 'aceita'); return (l.length ? l : familia()).slice(0, 5) };
const comecarIda = para => unica(async () => {
  const quem = rascY.quem.filter(falaCom), foi = []; if (!quem.length) { erro = T('Escolha quem vai receber o aviso.'); return } if (para == 'casa' && pertoIda('casa')) { erro = T('Você já está em casa.'); return }
  const txt = para == 'casa' ? T('🚶 Estou indo para casa. Aviso quando chegar.') : T('🚶 Estou a caminho. Aviso quando chegar.');
  try { for (const u of quem) { await mandarMsg(u, txt); foi.push(u) } } finally { if (foi.length) { guardarIda({ para, quem: foi, ate: Date.now() + 36e5 }); rascY = null } } if (watch == null) gps(); // depois de 1 hora, o app pergunta se a pessoa já chegou
});
// Se a internet cair no meio, quem ainda não recebeu fica em "falta" e o app tenta de novo
async function fecharIda(ok) {
  const t = indo(); if (!t) return; const l = { casa: T('em casa'), trabalho: T('no trabalho') }[t.para], txt = !ok ? T('Cancelei o aviso de chegada.') : l ? T`✅ Cheguei bem ${l}.` : T('✅ Cheguei bem.'); t.falta ??= [...t.quem];
  while (t.falta.length) { const u = t.falta[0]; if (falaCom(u)) await mandarMsg(u, txt); t.falta.shift(); guardarIda(t) } guardarIda(null); perguntouY = 0;
}
const terminarIda = ok => unica(async () => { await fecharIda(ok); ir(''); if (ok) mostrarCartao([{ chegou: 1 }]) });
let fechandoI = false;
function verIda() {
  const t = user && !carregando && temNome() && convs && indo(); if (!t || fechandoI || enviando) return;
  if (t.para != 'outro' && pertoIda(t.para)) { fechandoI = true; fecharIda(true).then(() => { if (tela == 'chegar') tela = ''; mostrarCartao([{ chegou: 1 }]) }, e => console.warn(e)).finally(() => { setTimeout(() => { fechandoI = false }, 5000); pintar() }) }
  else if (Date.now() > t.ate && perguntouY != t.ate && !tela && !document.hidden) { perguntouY = t.ate; ir('chegar') }
}
function irSos() { ir('sos'); if (watch == null) gps() }
const ligarSos = para => unica(async () => {
  const c = meuC(); if (!minha) return; c.sos = { lat: minha.lat, lng: minha.lng, para }; sosT = Date.now();
  try { await mandarPassos(); guardarC() } catch (e) { c.sos = null; throw e } avisar('sos');
});
const desligarSos = unica(async () => { const c = meuC(), s = c.sos; c.sos = null; try { await mandarPassos(); guardarC() } catch (e) { c.sos = s; throw e } });
function verSos(u) { const s = sosDe(u); if (!s) return; sosA = u; livre = true; ir('socorro'); pinoG?.remove(); pinoG = L.marker([s.lat, s.lng], { icon: L.divIcon({ className: 'alvo', iconSize: [22, 22] }), alt: 'SOS' }).addTo(mapa); mapa.setView([s.lat, s.lng], 17, { animate: false }); desviar(20) }
navigator.getBattery?.().then(b => { const v = () => { bateria = Math.round(b.level * 100); if (user && temNome() && batEnv != null && Math.abs(bateria - batEnv) >= 10) mandarQuieto() }; v(); b.addEventListener('levelchange', v) }, () => { });
// Aviso pequeno: a novidade mais recente de quem tem laço com a pessoa, ao abrir e quando alguém chega. Some sozinho
// ---- O que mudou: só a última atualização. A cada versão com novidade para as pessoas, trocar n, em e itens
const NOTAS = { n: noIphone ? 121 : 118, em: Date.UTC(2027, 0, noIphone ? 2 : 1, noIphone ? 12 : 23, 30), itens: [
  ...noIphone ? [[T('O app para iPhone chegou 🍎'), T('Baixe o LiveCity na App Store.'), () => { location.href = NA_APPLE }]] : [],
  [T('Assistindo 🎬 e ouvindo 🎵'), T('Mostre no Drop o filme, a série ou a música do momento.'), () => { rascA = { tipo: 'msg', ver: 'ver', titulo: '', texto: '', vagas: 2, hora: '', loja: false }; ir('alerta') }],
  [T('Onde fica? 🌎'), T('Todo dia, a foto de um lugar do Brasil. Ache no mapa em 3 chances.'), () => jogar()]] };
const vista = () => marca('lc_nota_' + user.uid, NOTAS.n);
function notaNova() { if (!cham || (+guarda.get('lc_nota_' + user.uid) || 0) >= NOTAS.n) return false; if (Date.parse(user.metadata?.creationTime) > NOTAS.em) { vista(); return false } return true } // quem acabou de chegar não precisa do que mudou
function mostrarCartao(l) { cartaoM = l; if (l[0].u && !l[0].drop && !l[0].abre) marca('lc_movv_' + user.uid, String(l[0].em)); clearTimeout(cartaoT); if (!l[0].versao) cartaoT = setTimeout(() => { cartaoM = null; pintar() }, l[0].u ? 8000 : 14000) }
function avisos() {
  const c = $('cartao'), s = $('faixasos'); if (!user || !temNome()) { c.hidden = s.hidden = true; return } if (!carregando) acender();
  const u = [...passosDe.keys()].find(sosDe), meuSos = meuC().sos; s.hidden = !u && !meuSos || ['sos', 'socorro'].includes(tela); s.textContent = u ? T`SOS de ${nomeDe(u)}. Toque para ver` : T('Seu SOS está ligado'); s.onclick = () => u ? verSos(u) : irSos();
  if (!abriu && !carregando && !tela) { abriu = true; setTimeout(() => { if (!user || cartaoM) return; if (!tela && !$('acoes').hidden && notaNova()) { vista(); mostrarCartao([{ nota: NOTAS.n }]); return pintar() } const x = movs().find(x => !x.ia && lacoDe(x.u)?.ok); if (x && x.em > (+guarda.get('lc_movv_' + user.uid) || 0)) { mostrarCartao([x]); pintar() } }, 1500) }
  if (!carregando) conferirMedalhas(); if (faiscaN && !tela && !cartaoM && !$('acoes').hidden) { mostrarCartao([{ faisca: faiscaN }]); faiscaN = 0 }
  c.hidden = !cartaoM || !!tela; $('longe').classList.toggle('sai', !c.hidden); if (c.hidden) return; c.classList.toggle('mini', !!cartaoM[0].u || !!cartaoM[0].versao || !!cartaoM[0].nota || !!cartaoM[0].rea || !!cartaoM[0].faisca); const k = cartaoM.map(x => x.chegou && 'chegou' || x.faisca && 'f' + x.faisca || x.ncup || x.rea && 'r' + x.rea + x.em || x.nota || x.versao || x.cupom?.id || x.medalha || x.prefeito || (x.u || x.ia.id) + x.em).join(); if (c.dataset.k == k) return; c.dataset.k = k;
  const x = redondo(SVG_X, '', T('Fechar'), () => { cartaoM = null; pintar() });
  if (cartaoM[0].versao) return c.replaceChildren(el('button', { className: 'mov', id: 'cversao', onclick: atualizar }, Object.assign(icone('baixar'), { className: 'ico' }), el('span', {}, el('b', { textContent: T('Nova versão pronta') })), el('b', { className: 'vai', textContent: versao?.tipo == 'apk' ? T('Baixar') : T('Atualizar agora') })));
  if (cartaoM[0].rea) { const q = cartaoM[0]; return c.replaceChildren(el('button', { className: 'mov', id: 'crea', onclick: () => { cartaoM = null; abrirPlaca(q.rea) } }, el('span', {}, el('b', { textContent: T('Seu Drop') + ': ' + [q.r > 0 && conta(curto(q.r), T('reação nova'), T('reações novas')), q.n > 0 && conta(curto(q.n), T('resposta nova'), T('respostas novas'))].filter(Boolean).join(T(' e ')) })), el('b', { className: 'vai', textContent: T('Ver') }))) }
  if (cartaoM[0].nota) return c.replaceChildren(el('button', { className: 'mov', id: 'cnota', onclick: () => { cartaoM = null; ir('notas') } }, el('span', {}, el('b', { textContent: T('O app foi atualizado') })), el('b', { className: 'vai', textContent: T('O que mudou') })));
  if (cartaoM[0].chegou) return c.replaceChildren(el('div', {}, el('b', { textContent: T('Avisei que você chegou bem') }), x));
  if (cartaoM[0].faisca) return c.replaceChildren(el('button', { className: 'mov', id: 'cfaisca', onclick: () => { cartaoM = null; ir('faisca') } }, el('i', { className: 'ico', innerHTML: CHAMA }), el('span', {}, el('b', { textContent: T`${cartaoM[0].faisca} dias seguidos` }), el('br'), el('small', { textContent: textoF(cartaoM[0].faisca) }))));
  if (cartaoM[0].ncup) return c.replaceChildren(el('div', {}, el('b', { textContent: T('Cupons por perto') }), x), el('button', { className: 'mov', id: 'cncup', onclick: () => { cartaoM = null; irCupons() } }, Object.assign(icone('loja'), { className: 'ico' }), el('span', {}, el('b', { textContent: cartaoM[0].ncup })), el('b', { className: 'vai', textContent: T('Ver') })));
  if (cartaoM[0].cupom) { const l = cartaoM[0].cupom; return c.replaceChildren(el('div', {}, el('b', { textContent: T('Cupom aqui perto') }), x), el('button', { className: 'mov', id: 'ccupom', onclick: () => { cartaoM = null; irLoja(l.id) } }, Object.assign(icone('loja'), { className: 'ico' }), el('span', {}, el('b', { textContent: cupomDe(l) }), el('br'), el('small', { textContent: l.nome + ' · ' + mostraDist(dist(l, minha)) })))) }
  if (cartaoM[0].prefeito) return c.replaceChildren(el('div', {}, el('b', { textContent: T('Você é o prefeito!') }), x), el('p', { textContent: cartaoM[0].prefeito }));
  if (cartaoM[0].medalha) return c.replaceChildren(el('div', {}, el('b', { textContent: T('Medalha nova') }), x), el('button', { className: 'mov', id: 'cmed', onclick: () => ir('medalhas') }, broche(cartaoM[0].cor, cartaoM[0].ic, 1), el('span', {}, el('b', { textContent: cartaoM[0].nome }))));
  const m = cartaoM[0]; c.replaceChildren(el('button', { className: 'mov', id: 'vermov', onclick: () => { cartaoM = null; m.abre ? m.abre() : m.drop ? abrirPlaca(m.drop) : ir('movimentos') } }, foto(quemE(m.u)), el('span', {}, el('b', {}, quemMov(m)), ' ' + (t => t.charAt(0).toLowerCase() + t.slice(1))(TD(m.txt))), el('small', { textContent: ha(m.em) })));
}

// ---- Desenho
const ABAS = { arquivadas: 'conversas', notas: 'config', bairros: 'amigos', chame: 'amigos', mural: 'mural', qr: 'amigos', muralde: 'mural', post: 'mural', comunidades: 'comunidades', novacom: 'comunidades', com: 'comunidades', membros: 'comunidades', convidar: 'comunidades', novotopico: 'comunidades', topico: 'comunidades', conversas: 'conversas', conversa: 'conversas', amigos: 'amigos', eu: 'eu', sobre: 'eu', previa: 'eu', avatar: 'eu', conta: 'config', config: 'config', ajuda: 'config', tutorial: 'config', idioma: 'config', notif: 'config', tema: 'config', suporte: 'config', painel: 'config', darest: 'config' }; // telas cheias e a aba de cada uma
const ir = t => {
  compraR = false;
  menuV = '';
  volta = null;
  aberta = null; rascF = ''; rascI = null; tela = t; certeza = null; rasc = rascR = null; erro = ''; if (t != 'pessoa') sel = null; pintar() };
const abrir = u => { const v = ABAS[tela] || tela == 'busca' && assuntoB ? [tela, comA, topA, postA, convA] : tela == 'pessoa' ? volta : null; if (sel != u) secP = ''; sel = u; livre = true; ir('pessoa'); volta = v; const x = pessoa(u); if (x) { mapa.setView([x.lat, x.lng], Math.max(mapa.getZoom(), x.exato ? 16 : 15), { animate: false }); desviar(40) } };
const ALTO = 2000; // cada estrela vale mais que a altura da tela: a maior fica sempre por cima, seja pessoa ou loja
function pino(k, q, nome, raio, classe) {
  const caixa = el('div', { className: classe }, foto(q), el('span', { textContent: nome }), ...q.st ? [el('em', { textContent: TD(q.st) })] : []);
  const icon = L.divIcon({ className: 'pino', html: caixa, iconSize: [110, 72], iconAnchor: [55, 24] }), chave = [q.cor, q.foto, q.disc, nome, classe, estrelas.get(q.uid), q.st].join();
  let m = pinos[k];
  if (!m) {
    m = pinos[k] = L.marker([q.lat, q.lng], { icon, alt: nome }).addTo(mapa); m.raio = L.circle([q.lat, q.lng], { interactive: false, weight: 1, opacity: .5, fillOpacity: .1 }).addTo(mapa);
    m.on('click', () => k == 'eu' ? ir('status') : abrir(k));
  } else if (m.chave != chave) m.setIcon(icon);
  m.chave = chave; m.setZIndexOffset(k == sel ? 18000 : ALTO * (user && q.uid ? estrelaDe(q.uid) : 0) - (k == 'eu' ? 100 : 0)); m.setLatLng([q.lat, q.lng]); m.raio.setLatLng([q.lat, q.lng]).setRadius(raio).setStyle({ color: q.cor });
}
// Fora da fase inicial, só aparece quem está a até 1 km do centro da tela, com o mapa aproximado. Amigos aparecem sempre.
const RAIO = 1000, ZOOM = 15;
const aproximado = () => mapa.getZoom() >= ZOOM;
const noRaio = q => COMECO || aproximado() && dist(mapa.getCenter(), q) <= RAIO;
function enquadrar() {
  const ps = (minha ? [minha] : pessoas().filter(x => x.exato)).map(q => [q.lat, q.lng]);
  if (ps.length) mapa.fitBounds(ps, { paddingTopLeft: [60, 110], paddingBottomRight: [60, 110], maxZoom: 16, animate: false });
}
function desenhar() {
  mapa.invalidateSize({ animate: false });
  const lista = pessoas().filter(x => x.amigo || famoso(x.uid) || x.uid == sel || noRaio(x)), vivos = new Set(lista.map(x => x.uid));
  if (minha) { pino('eu', { ...minha, ...euFoto(), st: user && statusAgora() }, T('Você'), minha.prec, 'meu'); vivos.add('eu') }
  for (const x of lista) pino(x.uid, x, x.nome, x.exato ? x.prec : 1000, (x.amigo ? 'amigo' : x.exato ? '' : 'longe') + (x.uid == sel ? ' sel' : '') + (Date.now() - x.em < ATIVO ? ' on' : ' dorme')); // ativo: atualizou há menos de 5 min
  for (const k in pinos) if (!vivos.has(k)) { pinos[k].raio.remove(); pinos[k].remove(); delete pinos[k] }
  agrupar(); desenharPlacas(); desenharFotos(); const quem = minha ? 'eu' : lista.filter(x => x.amigo).map(x => x.uid).sort().join(); if (quem && !livre && quem != enquadrado) { enquadrado = quem; enquadrar() }
  avisoMapa();
}

const CORACAO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.300S3.500 15.500 3.500 9.300A4.600 4.600 0 0 1 12 6.900a4.600 4.600 0 0 1 8.500 2.400c0 6.200-8.500 11-8.500 11Z"/></svg>';
const BALAO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H10l-4 4v-4H4Z"/></svg>';
const BOLA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M19 8v6M16 11h6"/></svg>';
const marcas = {};
const seloR = a => { const n = temRea ? totalR(a) : 0; return n ? EMOJIS[somasR(a)[0][0]] + ' ' + curto(n) : '' }; // o emoji mais usado e o total
function desenharPlacas() {
  desenharLojas(); const vivas = new Map(visiveis().filter(a => !(a.loja && (marcasL.has(a.de) || noShop.has(a.de)))).map(a => [a.id, a])); // o Drop da loja aparece na placa amarela dela
  for (const [id, a] of vivas) if (marcas[id]?.txt != letreiro(a) + seloR(a)) {
    marcas[id]?.remove();
    const e = el('div', { className: 'placa' + (a.de == user?.uid ? ' minha' : '') }); if (a.tipo != 'msg') e.innerHTML = a.tipo == 'topa' ? BOLA : BALAO; if (a.tipo == 'topa') e.classList.add('topa'); if (a.img) e.insertAdjacentHTML('beforeend', FOTO_D); e.append(el('span', { textContent: letreiro(a) })); if (seloR(a)) e.append(el('b', { className: 'rp', textContent: seloR(a) }));
    marcas[id] = L.marker([a.lat, a.lng], { icon: L.divIcon({ className: 'pplaca', html: e, iconSize: [0, 0] }), alt: a.titulo, zIndexOffset: 20000 }).addTo(mapa).on('click', () => abrirPlaca(id)); marcas[id].txt = letreiro(a) + seloR(a);
  }
  for (const id in marcas) if (!vivas.has(id)) { marcas[id].remove(); delete marcas[id] }
  $('mapa').classList.toggle('distante', mapa.getZoom() < 15); erguer();
}
// O Drop de quem está no mesmo ponto sobe para não cobrir a foto, a estrela nem o status
function erguer() {
  const longe = mapa.getZoom() < 15; // afastado, o Drop é só um ponto: fica colado na foto, para não parecer em outro bairro
  const px = m => mapa.latLngToLayerPoint(m.getLatLng()), gente = [...Object.values(pinos), ...Object.values(pinosIA), ...Object.values(grupos)].map(m => [px(m), m.getElement()]).filter(([, e]) => e && !e.classList.contains('junto'));
  for (const id in marcas) {
    const e = marcas[id].getElement()?.querySelector('.placa'); if (!e) continue; const a = px(marcas[id]); let sobe = 8;
    for (const [g, x] of gente) { const topo = longe ? 34 : x.classList.contains('alto') ? 98 : x.querySelector('em') ? 40 + x.querySelector('em').offsetHeight : 42, d = a.y - g.y; if (Math.abs(a.x - g.x) < 70 && d - 8 > -topo && d - 38 < 24) sobe = Math.max(sobe, d + topo) }
    e.style.marginTop = -sobe + 'px';
  }
}
// Quem está junto na tela vira um grupo só, em qualquer zoom; ninguém some por ficar atrás de outro
const grupos = {}; let grupoA = [];
const luz = k => k.startsWith('ia:') ? 0 : estrelaDe(k);
function agrupar() {
  const l = [...Object.entries(pinos).filter(([k]) => k != 'eu' && k != sel).map(([k, m]) => [k, m]), ...Object.entries(pinosIA).filter(([k]) => !(tela == 'ia' && iaA == k)).map(([k, m]) => ['ia:' + k, m])].sort(([a], [b]) => a.startsWith('ia:') - b.startsWith('ia:') || luz(b) - luz(a) || (a < b ? -1 : 1)), g = []; // gente de verdade na frente, depois a maior estrela
  for (const [k, m] of l) { const p = mapa.latLngToLayerPoint(m.getLatLng()), c = g.find(c => c.p.distanceTo(p) < 46); c ? c.q.push([k, m]) : g.push({ p, q: [[k, m]] }) }
  for (const m of [...Object.values(pinos), ...Object.values(pinosIA)]) m.getElement()?.classList.remove('junto');
  const vivos = new Set();
  for (const { q } of g) {
    if (q.length < 2) continue; const id = q.map(x => x[0]).join(), n = q.length, nome = q[0][0].startsWith('ia:') ? morador(q[0][0].slice(3)).nome : nomeDe(q[0][0]), ll = [q.reduce((s, [, m]) => s + m.getLatLng().lat, 0) / n, q.reduce((s, [, m]) => s + m.getLatLng().lng, 0) / n]; vivos.add(id);
    for (const [, m] of q) m.getElement()?.classList.add('junto');
    if (!grupos[id]) {
      const caixa = el('div', { className: 'bando' }, el('div', {}, ...q.slice(0, 3).map(([k]) => foto(k.startsWith('ia:') ? morador(k.slice(3)) : quemE(k)))), el('span', { textContent: `${nome} +${n - 1}` }));
      grupos[id] = L.marker(ll, { icon: L.divIcon({ className: 'pino', html: caixa, iconSize: [130, 72], iconAnchor: [65, 24] }), alt: T`Grupo com ${n} pessoas: ${nome} e mais ${n - 1}` }).addTo(mapa).on('click', () => {
        const b = L.latLngBounds(q.map(([, m]) => m.getLatLng())), z = Math.min(mapa.getBoundsZoom(b, false, L.point(140, 260)), 18);
        if (z > mapa.getZoom()) { livre = true; mapa.setView(b.getCenter(), z) } else { grupoA = q.map(x => x[0]); ir('grupo') }
      });
    }
    grupos[id].setLatLng(ll).setZIndexOffset(ALTO * luz(q[0][0]));
  }
  for (const id in grupos) if (!vivos.has(id)) { grupos[id].remove(); delete grupos[id] }
  abrirEspaco();
}
// Quem está no mesmo ponto que eu fica ao meu lado, para um não cobrir o outro. O ponto real não muda, só o desenho
function abrirEspaco() {
  const todos = [...Object.values(pinos), ...Object.values(pinosIA), ...Object.values(grupos)], eu = pinos.eu, e = eu?.getElement(), px = m => mapa.latLngToLayerPoint(m.getLatLng()), larg = x => (x.querySelector('span')?.offsetWidth || 48) / 2;
  const perto = !e ? [] : todos.filter(m => m != eu).map(m => [m, m.getElement(), px(m).subtract(px(eu))]).filter(([, x, d]) => x && !x.classList.contains('junto') && Math.abs(d.x) < Math.max(50, larg(x) + larg(e)) && Math.abs(d.y) < 62), passo = new Map();
  for (const [m, x, d] of perto) { const lado = d.x < 0 ? -1 : 1, falta = Math.max(56, larg(x) + larg(e) + 6) - Math.abs(d.x); if (falta <= 0) continue; const meu = perto.length == 1 ? Math.min(28, falta / 2) : 0; passo.set(m, lado * (falta - meu)); if (meu) passo.set(eu, -lado * meu) }
  for (const m of todos) { const x = m.getElement(); if (!x) continue; const v = passo.has(m) ? Math.round(passo.get(m)) + 'px' : ''; if (x.style.translate != v) x.style.translate = v; x.classList.toggle('alto', m != eu && passo.has(m) && !!e.querySelector('em') && !!x.querySelector('em')) }
}
const pedidos = () => [...amizades].filter(([, a]) => a.status == 'pendente' && a.de != user.uid);
const quemE = u => ({ ...pessoa(u) || perfis.get(u) || { nome: nomeDe(u), cor: CORES[3] }, uid: u }), euFoto = () => ({ ...euPessoa(), uid: user?.uid });
const cab = (titulo, sub, img, extra) => el('div', { className: 'cab' }, ...img ? [img] : [], el('div', {}, h(titulo), ...sub ? [p(sub)] : []), ...extra ? [extra] : [], redondo(SVG_X, 'fechar', T('Fechar'), () => { const v = volta || (tela == 'minhaloja' ? ['config', comA, topA, postA, convA] : null); ir(''); if (v) { [tela, comA, topA, postA, convA] = v; pintar() } }));
const situacao = (x, semSt) => { const d = x && minha ? mostraDist(dist(x, minha)) : ''; return !x ? T('Fora do mapa agora') : x.exato ? [!semSt && TD(x.st), TD(x.faz), d && T`a ${d}`, T('atualizado ') + ha(x.em)].filter(Boolean).join(', ') : d ? T`por perto, a cerca de ${d}` : T('área aproximada') };
const maiusc = t => t.charAt(0).toUpperCase() + t.slice(1);

const ICONES = { nota: 'M9 18V5.500l11-2.500v12.500M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 15.500a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z', claquete: 'M4 10h16v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19ZM4 10l-.7-3.300 15.700-3.300.7 3.300ZM8.500 5.600l2 3.100M13.500 4.500l2 3.100', tv: 'M4 7h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1ZM8 3l4 4 4-4', alerta18: 'M12 7.500a2.700 2.700 0 1 0 0-5.400 2.700 2.700 0 0 0 0 5.400ZM7.500 21v-7a4.500 4.500 0 0 1 9 0v7M12 16v5',denuncia: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.500v5.500M12 16.300v.1', fixar: 'M9 3.500h6M10 3.500v6l-3 4h10l-3-4v-6M12 13.500V21', arquivar: 'M3.500 5h17v4h-17ZM5 9v10h14V9M10 13h4', estrela: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8Z', invisivel: 'M4 4l16 16M9.500 6.500A9.500 9.500 0 0 1 21 12a12 12 0 0 1-2.800 3.400M6 8a12 12 0 0 0-3 4c2 4 5.500 6 9 6a9 9 0 0 0 3.700-.8M10 10.200a2.700 2.700 0 0 0 3.800 3.800', mundo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c5 5.500 5 12.500 0 18M12 3c-5 5.500-5 12.500 0 18', chama: 'M12.500 2.500c.700 3.800 6 6 6 11.500a6.500 6.500 0 0 1-13 0c0-2.500 1.300-4.300 2.700-5.700.200 1.600.900 2.500 1.800 2.900C9.700 7.800 10.300 4.800 12.500 2.500Z', pessoa: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 20.500c0-4 3.300-6.500 7.500-6.500s7.500 2.500 7.500 6.500', achar: 'M10 11a3.700 3.700 0 1 0 0-7.400 3.700 3.700 0 0 0 0 7.400ZM3 20.500c0-3.800 3-6.200 7-6.200s7 2.400 7 6.200M19 7v6M16 10h6', presente: 'M4 11h16v9H4ZM3 7.500h18V11H3ZM12 7.500V20M12 7.500C10 3 6 3.500 7 6c.4 1 2.500 1.500 5 1.500ZM12 7.500c2-4.500 6-4 5-1.500-.4 1-2.500 1.500-5 1.500Z', qr: 'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h2.500v2.500H14ZM20 14v2M17.500 20H20v-1.500', bola: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 8.200l3.600 2.600-1.400 4.300H9.800l-1.400-4.300ZM12 8.200V3.200M15.600 10.800l4.900-1.600M14.200 15.100l3 4.100M9.800 15.100l-3 4.100M8.400 10.800 3.500 9.200', trofeu: 'M7.500 4h9v6a4.500 4.500 0 0 1-9 0ZM7.500 5.500H4.500c0 3.500 1 5 3.300 5.300M16.500 5.500h3c0 3.500-1 5-3.300 5.300M12 14.500V18M8.500 20.500h7M10 18h4', medalha: 'M12 21a5.500 5.500 0 1 0 0-11 5.500 5.500 0 0 0 0 11ZM8.500 11 5.500 3.500h4L12 9l2.500-5.500h4l-3 7.500', paleta: 'M12 21a9 9 0 1 1 9-9c0 2.500-2 3.500-4 3.500h-2c-1.500 0-2 1-1.500 2.200.6 1.500 0 3.300-1.500 3.300ZM7.500 12v.1M10 7.800v.1M15 7.800v.1', rosto: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9 10v.6M15 10v.6M8.500 14.500c1.800 2.300 5.200 2.300 7 0', foto: 'M4 7.500h3.500L9 5h6l1.500 2.500H20V19H4ZM12 16a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400Z', envia: 'M20.500 3.500 3.500 10.700l7 2.800 2.800 7ZM20.500 3.500l-10 10', sino: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15ZM10 21h4', olho: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', passos: 'M5 19h5a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h9M14.500 4 17.500 7l-3 3', casa: 'M4 11 12 4l8 7v9h-5.500v-5.500h-5V20H4Z', celular: 'M8 3h8a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 16 21H8a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 8 3ZM11 18h2', escudo: 'M12 3.500 19 6v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6ZM12 8.500v4M12 15.500v.1', loja: 'M4.500 11v9h15v-9M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-5h4v5', certo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 12.500l2.800 2.800L16 9.500', tema: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10Z', idioma: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c3 3 3.500 6 3.500 9s-.5 6-3.500 9c-3-3-3.500-6-3.500-9S9 6 12 3Z', ia: 'M6 8h12v10H6ZM12 8V4.500M9.500 12.500v1M14.500 12.500v1M3.500 12v3M20.500 12v3', livro: 'M5 4.500h10.500A3.500 3.500 0 0 1 19 8v12H8a3 3 0 0 1-3-3ZM5 17a3 3 0 0 1 3-3h11', ajuda: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 16.500v.1', cadeado: 'M6 11h12v9H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3', papel: 'M6 3.500h8l4 4v13H6ZM14 3.500v4h4M9 12h6M9 16h6', bloqueio: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.700 5.700l12.600 12.600', conversa: 'M4 5h16v11H10l-4 4v-4H4Z', mural: 'M4 5h16v14H4ZM8 10h8M8 14h5', grupo: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.500c2.100.8 3.500 2.700 3.500 5.500', rede: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700L12 17', coracao: 'M12 20S4 15 4 9.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.500C20 15 12 20 12 20Z', mais: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20.500c0-4 3.500-6.500 8-6.500s8 2.500 8 6.500', mapa: 'M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21ZM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z', gota: 'M12 18.500C8.200 14.500 5.500 11.900 5.500 8.500a6.500 6.500 0 0 1 13 0c0 3.400-2.700 6-6.500 10ZM9 8.500a3 3 0 0 1 3-3M7.500 21.500h9', gema: 'M7 4h10l4 5.500L12 20 3 9.500ZM3 9.500h18M9 9.500 12 20l3-10.500', trabalho: 'M4 8h16v11H4ZM9 8V5h6v3M4 13h16', mercado: 'M3 4h2.500l2.300 11h10.200l2-8H6.500M9 20v.1M17 20v.1', academia: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12', comida: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-2 0-3-2-3-5.500S15 3 17 3Z', soma: 'M12 5v14M5 12h14', baixar: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14', lupa: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM15.500 15.500 20 20', relogio: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.500 2' };
const icone = k => { const s = el('i'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES[k]}"/></svg>`; return s };
// Botões do perfil: função abre outra tela; texto abre a parte aqui embaixo
const teclas = l => el('div', { className: 'teclas' }, ...l.map(([id, ic, t, v]) => { const b = el('button', { id, onclick: typeof v == 'function' ? v : () => { secP = secP == v ? '' : v; certeza = null; pintar() } }, icone(ic), t); if (typeof v == 'string') b.setAttribute('aria-expanded', secP == v); return b }));
const mudouEu = () => !!rasc && ((!nomePreso() && rasc.nome.trim() != perfil.nome) || (rasc.frase || '') != minhaFrase() || !!rasc.foto != !!perfil.foto || !!rasc.usaAv != !!perfil.usaAv || rasc.cor != perfil.cor || (rasc.avatar || '') != (perfil.avatar || '')), viuEu = () => { const f = $('fimeu'); if (f && f.hidden == mudouEu()) pintar() };
const comIcone = (b, ic) => { b.prepend(icone(ic)); b.classList.add('ici'); return b }, botaoEnviar = () => { const b = el('button', { className: 'pri envia', ariaLabel: T('Enviar'), title: T('Enviar') }); b.append(icone('envia')); return b };
const engrenagem = () => { const b = el('button', { id: 'econf', className: 'x', ariaLabel: T('Configurações'), onclick: () => ir('config') }); b.innerHTML = $('bconf').innerHTML; return b };
const linhaPessoa = u => el('button', { id: 'ab' + u, className: 'linha' + (amizades.get(u)?.status == 'aceita' ? ' am' : ''), onclick: () => abrir(u) }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) }), ...pessoa(u)?.exato && pessoa(u).st ? [el('small', { className: 'recado', textContent: TD(pessoa(u).st) })] : [], el('small', { textContent: (lacoDe(u)?.ok ? LACOS[lacoDe(u).tipo] + ' · ' : '') + maiusc(situacao(pessoa(u), true)) })));
let verIAs = false; // a lista de moradores de IA começa recolhida
const listaIA = l => l.length ? [el('button', { id: 'iaabre', className: 'linha opcao dobra', ariaExpanded: String(verIAs), onclick: () => { verIAs = !verIAs; pintar() } }, el('span', {}, el('b', { textContent: T('Moradores de IA (teste)') }), el('small', { textContent: conta(l.length, T('personagem'), T('personagens')) })), el('i', { textContent: '›' })), ...verIAs ? l.map(m => linhaIA(m.id)) : []] : [];
const avisoMural = ([x, c, n]) => el('button', { id: 'nv' + x.id, className: 'nova', textContent: T`${[c && conta(curto(c), T('reação nova'), T('reações novas')), n && conta(n, T('comentário novo'), T('comentários novos'))].filter(Boolean).join(T(' e '))} em ${x.texto ? `"${x.texto.slice(0, 30)}${x.texto.length > 30 ? '…' : ''}"` : T('sua foto')}`, onclick: () => irPost(x.id) });
function novosPedidos() {
  const it = [], ped = pedidos();
  if (ped.length) it.push(el('h3', { textContent: T('Pedidos de amizade') }), ...ped.map(([u]) => el('div', { className: 'linha' }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) })), botao('ac' + u, T('Aceitar'), aceitar(u)), botao('re' + u, T('Recusar'), apagar(u), 'sec'))));
  const pr = propostas(); if (pr.length) it.push(el('h3', { textContent: T('Pedidos de laço') }), ...pr.map(u => { const l = lacoDe(u); return el('div', { className: 'linha' }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) }), el('small', { textContent: LACOS[l.tipo] })), botao('la' + u, T('Aceitar'), laco(u, { ...l, ok: true })), botao('lr' + u, T('Recusar'), laco(u), 'sec')) }));
  return it;
}
const TUTORIAL = [['mapa', T('Este é o mapa'), T('Você aparece no centro. Afaste para ver todo mundo. Quem está mais apagado mostra a última posição.')], ['mais', T('Você decide quem vê você'), T('Toque em cima, no meio da tela, e escolha Invisível, Família, Família e amigos ou Todos. Em Todos, até desconhecidos veem seu ponto exato.')], ['grupo', T('Faça amigos'), T('Toque em alguém no mapa e peça amizade. Depois vocês podem conversar e definir um laço, como casal ou família.')], ['gota', T('Deixe um Drop'), T('É uma frase que fica 6 horas no lugar onde você está, e todos veem. Custa 1 rubi.')], ['gema', T('Ganhe rubis'), T('Cumpra missões no botão do rubi. Eles valem Drops e itens do avatar.')], ['mural', T('Mural e comunidades'), T('No mural você publica texto e fotos. Nas comunidades, conversa sobre o que curte com quem está perto.')]];
const PERGUNTAS_AJUDA = [[T('Por que não vejo ninguém?'), T('Afaste o mapa. Desconhecidos só aparecem se escolheram "Todos".')], [T('Quem vê onde estou?'), T('Em "Família", só quem tem laço com você. Em "Família e amigos", todos os seus amigos veem o ponto exato. Em "Todos", qualquer pessoa com login também vê. Em "Invisível", ninguém vê.')], [T('Por que minha posição parou?'), T('No navegador, a posição só atualiza com o LiveCity aberto na tela. Quando para, a última continua no mapa.')], [T('A localização não funciona'), T('Nos ajustes do celular, permita a localização para o navegador. Depois feche e abra o LiveCity.')], [T('Quem vê os lugares que marco?'), T('Só você. Eles ficam guardados neste aparelho. O nome do seu trabalho aparece para amigos apenas se você ligar isso em Lugares.')], [T('Como denuncio algo?'), T('Abra o Drop, a publicação, o comentário ou a comunidade e toque em Denunciar. Para uma pessoa, toque nela, depois em Mais ou Amizade, e em Bloquear.')], ...MORADORES.length ? [[T('O que são os moradores de IA?'), T('Personagens de teste, sempre com o selo IA. Não são pessoas. Dá para esconder em Configurações.')]] : []];
let passo = 0, rascS = '', enviado = false;
const mandarSuporte = unica(async () => {
  const texto = rascS.trim().slice(0, 1000); erro = texto.length < 5 ? T('Escreva um pouco mais.') : ''; if (erro) return;
  try { await F.setDoc(F.doc(db, 'suporte', user.uid + '_' + Math.floor(Date.now() / 36e5)), { uid: user.uid, nome: perfil.nome, texto, em: F.serverTimestamp() }) } catch (e) { if (e.code != 'permission-denied') throw e; console.warn(e); erro = T('Só dá para mandar uma mensagem por hora. Tente de novo mais tarde.'); return }
  rascS = ''; enviado = true;
});
// Testadores da Play Store: convite para quem usa Android e ainda não instalou pela loja. Mudou o pedido? Suba faseT, e cada pessoa vê mais uma vez. FALTAM_T = 0 desliga o convite
const TESTE = 'TESTADOR PLAY STORE: ', FALTAM_T = 2, podeTestar = () => FALTAM_T > 0 && ANDROID && !!user && !cad?.menor && !cel?.loja; // quem já instalou pela Play não precisa do convite
const faseT = '3', kFaseT = () => 'lc_testerf_' + user.uid, testeNovo = () => (guarda.get(kFaseT()) || '') < faseT;
let perguntouP = false, perguntouU = false, perguntouI = false;
const opcao = (id, t, sub, fn, ic) => el('button', { id, className: 'linha opcao', onclick: fn }, ...ic ? [Object.assign(icone(ic), { className: 'ico' })] : [], el('span', {}, el('b', { textContent: t }), ...sub ? [el('small', { textContent: sub })] : []), el('i', { textContent: '›' }));
// ---- Busca de pessoas e lugares. O lugar abre no painel do Google; o OpenStreetMap só ajuda a mover o nosso mapa
let buscaG = '', lugarG = null, pinoG = null;
const semAcento = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ehEndereco = t => /[,\d]/.test(t); // "padaria" busca na região da tela; endereço completo busca em qualquer lugar
const linkGoogle = (q, embutido, ll, z = 15) => embutido ? `https://www.google.com/maps?q=${encodeURIComponent(q)}${ll ? `&ll=${ll}&z=${z}` : ''}&hl=${HL}&output=embed` : ll ? `https://www.google.com/maps/search/${encodeURIComponent(q)}/@${ll},17z` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
const marcaG = c => { pinoG?.remove(); return L.circleMarker(c, { radius: 10, color: '#fff', weight: 3, fillColor: '#e0113c', fillOpacity: 1 }).addTo(mapa) };
const vaiG = c => { mapa.setView(c, Math.max(17, mapa.getZoom()), { animate: false }); desviar(40) };
// Modo Maps: mini ícones dos lugares da área na tela, só com o mapa bem perto
let modoMaps = false, vezM = 0, esperaM = 0, erroM = false; const marcasM = new Map(), ZOOMM = 16;
function alternarMaps() { modoMaps = !modoMaps; if (modoMaps && mapa.getZoom() < ZOOMM) { livre = true; mapa.setView(mapa.getCenter(), ZOOMM, { animate: false }) } verMaps(); if (modoMaps) { const n = abertas().filter(([l]) => minha && dist(l, minha) < 5000).length; if (n) { mostrarCartao([{ ncup: conta(n, T('campanha com desconto'), T('campanhas com desconto')) }]); pintar() } } }
async function verMaps() {
  $('bmaps').setAttribute('aria-pressed', modoMaps); const vez = ++vezM, perto = modoMaps && mapa.getZoom() >= ZOOMM; let l = [];
  if (perto) { const b = mapa.getBounds(); try { l = await lugaresEm(b.getSouth(), b.getWest(), b.getNorth(), b.getEast()); erroM = false } catch (e) { console.warn(e); erroM = true } if (vez != vezM) return }
  const z = mapa.getZoom(), pos = [], ficam = new Set(), longe = z >= 18 ? 40 : 46;
  for (const x of l) {
    if (ficam.size >= 60) break; const p = mapa.latLngToLayerPoint([x.lat, x.lng]); if (pos.some(q => q.distanceTo(p) < longe)) continue; pos.push(p); ficam.add(x.id);
    if (!marcasM.has(x.id)) {
      const [t, cor, d] = TIPOS_MAPA[x.tipo], e = el('div', { className: 'loja' + (x.raio > 80 ? ' comnome' : '') }), i = el('i'); i.style.background = cor; i.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; e.append(i, el('span', { textContent: x.nome }));
      marcasM.set(x.id, L.marker([x.lat, x.lng], { icon: L.divIcon({ className: 'ploja', html: e, iconSize: [28, 28], iconAnchor: [14, 14] }), alt: `${x.nome}, ${t}`, zIndexOffset: -600 }).addTo(mapa).on('click', () => irLugar(x.nome, x.nome, x)));
    }
  }
  for (const [id, m] of marcasM) if (!ficam.has(id)) { m.remove(); marcasM.delete(id) }
  $('mapa').classList.toggle('nomes', z >= 18); avisoMapa();
}
function avisoMapa() {
  const w = $('longe'), t = !modoMaps ? '' : mapa.getZoom() < ZOOMM ? T('Aproxime para ver os lugares') : erroM ? T('Não deu para buscar os lugares agora') : '';
  w.classList.toggle('fixo', !!t); if (COMECO && !t) { // ninguém nesta parte do mapa: um toque mostra todo mundo
    const l = user ? pessoas() : [], b = mapa.getBounds(), some = !l.length || l.some(x => b.contains([x.lat, x.lng])); w.hidden = some || !temNome() || !$('folha').hidden;
    w.classList.toggle('toca', !w.hidden); w.textContent = T`Ver todo mundo: ${conta(l.length, T('pessoa'), T('pessoas'))}`; w.onclick = w.hidden ? null : () => { livre = true; mapa.fitBounds([...l, ...minha ? [minha] : []].map(x => [x.lat, x.lng]), { paddingTopLeft: [70, 200], paddingBottomRight: [70, 290], maxZoom: 16, animate: false }); pintar() }; return;
  }
  w.classList.remove('toca'); w.onclick = null; w.textContent = t || T('Aproxime para ver desconhecidos'); w.hidden = !user || !temNome() || !$('folha').hidden || !t && aproximado();
}
async function irLugar(nome, q, ponto) {
  const m = mapa.getCenter(), eu = lugarG = { nome, q: q || nome, ponto, ll: ponto ? ponto.lat + ',' + ponto.lng : q || ehEndereco(nome) ? '' : m.lat.toFixed(2) + ',' + m.lng.toFixed(2) }; ir('lugar'); livre = true; if (ponto) { pinoG = marcaG([ponto.lat, ponto.lng]); return vaiG([ponto.lat, ponto.lng]) } if (q || !ehEndereco(nome)) return;
  try {
    const b = mapa.getBounds(), r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=' + HL + '&q=' + encodeURIComponent(nome) + '&viewbox=' + [b.getWest(), b.getNorth(), b.getEast(), b.getSouth()].map(x => x.toFixed(2)).join(), { signal: AbortSignal.timeout?.(10000) }), [a] = r.ok ? await r.json() : [];
    if (!a || lugarG != eu || tela != 'lugar' || !isFinite(a.lat) || !isFinite(a.lon)) return;
    const num = nome.match(/,\s*(\d+)/)?.[1]; if (num && String(a.address?.house_number || '').split(/[;,]/).every(x => x.trim() != num)) return; // sem o número certo, melhor não apontar o lugar errado
    const c = [+a.lat, +a.lon];
    pinoG = marcaG(c); vaiG(c);
  } catch (e) { console.warn(e) }
}
// Assuntos da busca: quem curte (pelos interesses do perfil), Drops, lojas e comunidades
const ASSUNTOS = {
  esportes: ['⚽', T('Esportes'), ['futebol', 'volei', 'corrida', 'musculacao', 'ciclismo', 'lutas', 'yoga'], ['academia'], /\b(esporte|futebol|futsal|pelada|racha\b|volei|basquete|tenis\b|corr(er|ida|e\b)|trein(o|ar)|academia|muscula|bike|pedal|cicl|luta|jiu|muay|boxe|yoga|nata[cd]|skate|surf)/, T('quadras e academias')],
  festas: ['🎉', T('Festas'), ['churras', 'cerveja', 'danca', 'shows'], [], /\b(festa|balada|aniversario|role\b|churras|cerveja|chopp?\b|barzinho|resenha|carnaval|bloco\b|dancar)/, T('bares e casas noturnas')],
  musica: ['🎵', T('Música'), ['samba', 'pagode', 'funk', 'rock', 'sertanejo', 'shows', 'danca'], [], /\b(music|shows?\b|samba|pagode|funk|rock|sertanejo|forro|rap\b|banda\b|karaoke|violao|dj\b)/, T('música ao vivo')],
  cinema: ['🎬', T('Cinema e séries'), ['cinema', 'series', 'anime'], [], /\b(cinema|filme|serie|anime|netflix|teatro)/, T('cinemas')],
  comida: ['🍔', T('Comida'), ['comerfora', 'cozinhar', 'cafe', 'churras'], ['comida', 'cafe', 'doce'], /\b(comida|comer|almoc|jant(a|ar)\b|lanch|pizza|hamburg|acai|sushi|restaurante|cafe\b|cafezinho|churras|sorvete|padaria|doces?\b|cozinh)/, T('restaurantes')],
  games: ['🎮', T('Games'), ['games', 'tabuleiro', 'tecnologia'], ['eletronico'], /\b(games?\b|gamer|jogos\b|video ?game|playstation|xbox|fifa\b|rpg\b|tabuleiro|xadrez|lan house)/, T('lojas de games')],
  passeios: ['🌳', T('Passeios'), ['praia', 'trilha', 'viagem', 'natureza', 'foto'], ['parque'], /\b(passei|praia|trilha|parque\b|praca\b|viag|viaj|cachoeira|piquenique|natureza|caminhada)/, T('parques e praças')],
  arte: ['🎨', T('Arte e livros'), ['livros', 'arte', 'foto', 'tatuagem', 'moda'], [], /\b(artes?\b|artesa|livro|leitura|fotogra|tatua|museu|desenh|pintura|exposicao|moda\b)/, T('livrarias e museus')],
  pets: ['🐶', T('Pets'), ['animais'], ['pet'], /\b(pets?\b|cachorr|cao\b|caes\b|gat(o|os|inho|inhos)\b|animais|adocao|veterinari)/, T('pet shops')],
};
let assuntoB = ''; const intDe = new Map(), LER_INT = 60; // intDe: interesses já lidos de cada pessoa; quem mostra só para amigos é recusado pelo servidor
const irAssunto = k => { ir('busca'); assuntoB = k; buscaG = ''; pintar(); $('folha').scrollTop = 0 };
const daBusca = fn => () => { fn(); volta = ['busca', comA, topA, postA, convA] }; // fechar volta para o assunto
function curtem(k) {
  const am = new Set(amigos()), longe = u => { const x = pessoa(u); return x && minha ? dist(x, minha) : Infinity };
  const l = [...new Set([...am, ...publico.keys()])].filter(u => u != user.uid && amizades.get(u)?.status != 'bloqueada' && (am.has(u) || pessoa(u))).map(u => [am.has(u) ? -1 : longe(u), u]).sort(([a], [b]) => a == b ? 0 : a - b).slice(0, LER_INT).map(x => x[1]);
  const falta = l.filter(u => !intDe.has(u)); for (const u of falta) intDe.set(u, null);
  if (falta.length) { const eu = user.uid; Promise.all(falta.map(u => F.getDoc(F.doc(db, 'sobre', u)).then(d => limpaSobre(d.data())?.int || [], () => []).then(v => { if (user?.uid == eu) intDe.set(u, v) }))).then(() => { if (tela == 'busca') pintar() }) }
  return { l: l.filter(u => intDe.get(u)?.some(i => ASSUNTOS[k][2].includes(i))), lendo: l.some(u => !intDe.get(u)) };
}
function telaAssunto(k) {
  const [ic, nome, ints, tipos, re, mapaQ] = ASSUNTOS[k], tem = (...t) => re.test(semAcento(t.join(' '))), d = x => minha ? dist(x, minha) : 0, perto = l => l.filter(x => d(x) < 5e4).sort((a, b) => d(a) - d(b)).slice(0, 15);
  const g = curtem(k), drops = perto(visiveis().filter(a => tem(a.titulo, a.texto, a.filme ? a.filme.som ? 'musica' : 'filme' : ''))), ls = perto([...lojas.values()].filter(l => abertaL(l) && (tipos.includes(l.tipo) || tem(l.nome, l.sobre, ofertaHoje(l))))), cs = (coms || []).filter(c => !c.fechada && !some(c) && tem(c.nome, c.sobre)).slice(0, 15);
  const sec = (t, l) => l.length ? [el('h3', { textContent: t }), ...l] : [], curto_ = sobre?.int.some(i => ints.includes(i));
  return [cab(ic + ' ' + nome, '', voltar(() => { assuntoB = ''; ir('busca') })),
    ...sec(T('Acontecendo agora'), drops.map(a => el('button', { id: 'as' + a.id, className: 'linha', onclick: daBusca(() => abrirPlaca(a.id)) }, foto(a), el('span', {}, el('b', { textContent: a.titulo }), el('small', { textContent: a.nome + ' · ' + resta(a) }))))),
    ...sec(T('Quem curte'), g.l.map(linhaAchada)), ...sec(T('Lojas'), ls.map(l => opcao('al' + l.id, l.nome, ofertaHoje(l) || tipoL(l.tipo), daBusca(() => irLoja(l.id)), 'loja'))),
    ...sec(T('Comunidades'), cs.map(c => linhaCom(c.id, c.nome, c.cor, conta(c.total, T('membro'), T('membros'))))),
    ...g.l.length + drops.length + ls.length + cs.length ? [] : [p(g.lendo ? T('Procurando…') : T('Nada por aqui ainda. Comece você.'))],
    el('div', { className: 'dois' }, botao('adrop', T('Criar Drop'), novaPlaca), ...curto_ || sobre === undefined ? [] : [botao('acurto', T('Também curto'), () => { rascSo = null; ir('sobre') }, 'sec')]),
    opcao('amapa', T('Ver lugares no mapa'), maiusc(mapaQ), daBusca(() => irLugar(mapaQ)), 'mapa')];
}
function acharGente(b) {
  const q = semAcento(b), tem = n => semAcento(n).split(' ').some(x => x.startsWith(q)) || semAcento(n).startsWith(q), am = amigos();
  const reais = [...new Set([...am, ...publico.keys(), ...achadosN.get(semAcento(b).slice(0, 16)) || []])].filter(u => u != user.uid && amizades.get(u)?.status != 'bloqueada' && tem(nomeDe(u)));
  const ias = iaLigada() ? MORADORES.filter(m => tem(m.nome)) : [];
  return [...reais.map(linhaAchada),
    ...ias.map(m => iaStatus(m.id) == 'amigo' || noRaio(iaAgora(m)) ? linhaIA(m.id) : linhaLonge('bi' + m.id, m, [m.nome, seloIA()], iaStatus(m.id), iaPedir(m.id, true)))].slice(0, 20);
}
const linhaLonge = (id, quem, nome, st, fn, sub = COMECO ? T('Está no LiveCity') : T('A mais de 1 km')) => el('div', { className: 'linha' }, foto(quem), el('span', {}, el('b', {}, ...nome), el('small', { textContent: sub })), st ? el('small', { textContent: T('Pedido enviado') }) : botao(id, T('Pedir amizade'), fn, 'sec'));
const linhaAchada = u => { const x = pessoa(u); return amigos().includes(u) || x && (famoso(u) || noRaio(x)) || pedidos().some(([v]) => v == u) ? linhaPessoa(u) : linhaLonge('bp' + u, quemE(u), [nomeDe(u)], amizades.has(u), pedir(u), x ? undefined : T('Está no LiveCity')) };
// Check-in direto no lugar tocado, só para quem está lá
const aquiG = x => { const l = { id: 'g' + x.id, tipo: x.tipo, nome: x.nome, lat: x.lat, lng: x.lng }; return !minha || dist(x, minha) > Math.max(100, x.raio || 0) ? p(T('Chegue mais perto para fazer check-in aqui.')) : jaFoi(l) ? p(T('Você já fez check-in aqui.')) : botao('gaqui', T('Estou aqui'), visitar(l), 'sec') };
// ---- Cadastro: só maiores de 18. A data é conferida pelo servidor (firestore.rules) e só a própria pessoa lê.
const so = t => String(t || '').replace(/\D/g, ''), pede = () => !user || cad === 'sem' ? '' : !cad?.nasc ? 'cadastro' : SERVIDOR && ver !== 'sem' && !ver && !depois ? 'selfie' : '';
const SERVIDOR = String(cfg?.servidor || '').replace(/\/$/, '');
function cpfOk(c) { if (!/^\d{11}$/.test(c) || /^(\d)\1+$/.test(c)) return false; const d = n => [...c.slice(0, n)].reduce((s, x, i) => s + x * (n + 1 - i), 0) * 10 % 11 % 10; return d(9) == c[9] && d(10) == c[10] }
// O CNPJ novo pode ter letras nas 12 primeiras posições; cada uma vale o código dela menos 48
function cnpjOk(c) { if (!/^[A-Z0-9]{12}\d{2}$/.test(c) || /^(.)\1+$/.test(c)) return false; const d = n => { const r = [...c.slice(0, n)].reduce((s, x, i) => s + (x.charCodeAt(0) - 48) * ((n - 1 - i) % 8 + 2), 0) % 11; return r < 2 ? 0 : 11 - r }; return d(12) == c[12] && d(13) == c[13] }
const mostraDoc = d => d.length == 11 ? d.replace(/(...)(...)(...)(..)/, '$1.$2.$3-$4') : d.replace(/(..)(...)(...)(....)(..)/, '$1.$2.$3/$4-$5');
const nasceu = t => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(t || ''); if (!m) return 0; const iso = `${m[3]}-${m[2]}-${m[1]}`, d = new Date(iso + 'T00:00Z'); return +m[3] >= 1900 && !isNaN(d) && d.toISOString().slice(0, 10) == iso && iso <= new Date(Date.now() - 108e5).toISOString().slice(0, 10) ? +iso.replace(/-/g, '') : 0 };
const mascData = t => { const i = /^(\d{4})-(\d\d)-(\d\d)$/.exec(t); return i ? `${i[3]}/${i[2]}/${i[1]}` : so(t).slice(0, 8).replace(/^(\d\d)(\d)/, '$1/$2').replace(/^(\d\d\/\d\d)(\d)/, '$1/$2') }; // o preenchimento automático manda ano-mês-dia
const textos = antes => el('p', { className: 'dica' }, antes, el('a', { href: EN ? 'terms.html' : 'termos.html', textContent: T('Termos de uso') }), T(' e a '), el('a', { href: EN ? 'privacy.html' : 'privacidade.html', textContent: T('Política de privacidade') }), '.');
const anos = n => Math.floor((+new Date(Date.now() - 108e5).toISOString().slice(0, 10).replaceAll('-', '') - n) / 10000);
let exigeCpf = false; // as regras antigas do banco ainda recusam o cadastro sem CPF; só nesse caso o campo aparece
const enviarCad = unica(async () => {
  const n = nasceu(rascCad.nasc), c = so(rascCad.cpf), u = user.uid; if (!n) { certeza = null; erro = T('Confira a data de nascimento.'); return } if (exigeCpf && !cpfOk(c)) { certeza = null; erro = T('Esse CPF não é válido. Confira os números.'); return }
  if (certeza != 'cad') { certeza = 'cad'; return } certeza = null;
  const menor = anos(n) < 18; try { await F.setDoc(F.doc(db, 'cadastro', u), menor ? { menor: true, em: F.serverTimestamp() } : { nasc: n, ...exigeCpf ? { cpf: c } : {}, em: F.serverTimestamp() }) } catch (e) { if (e.code != 'permission-denied' || menor || exigeCpf) throw e; exigeCpf = true; erro = T('Por enquanto, o servidor ainda pede o CPF.'); return }
  cadSalvo = u; rascCad = { nasc: '', cpf: '' }; cad = menor ? { menor: true } : { nasc: n }; if (menor) return; guarda.set('lc_cad', u); ir(temNome() ? '' : 'eu'); salvarPerfil(); publicar(); carregarLojas(true);
});
// ---- Selfie: o servidor abre a verificação na Didit e grava o resultado. Aqui só se lê se a pessoa já foi verificada.
async function servidor(rota) { const r = await fetch(SERVIDOR + rota, { method: 'POST', headers: { authorization: 'Bearer ' + await user.getIdToken() }, signal: AbortSignal.timeout?.(20000) }), d = await r.json(); if (!r.ok) throw Object.assign(new Error('servidor: ' + d.erro), { code: 'servidor', motivo: d.erro }); return d }
const conferirSelfie = async () => { const u = user?.uid; try { const d = await servidor('/conferir'); if (user?.uid != u) return; selfieR = d; if (d.r == 'ok') selfieOk() } catch (e) { console.warn(e) } pintar() };
const selfieOk = () => { ver = true; guarda.set('lc_ver', user.uid); salvarPerfil(); publicar() };
const fazerSelfie = unica(async () => { try { const d = await servidor('/iniciar'); selfieR = d; if (d.r == 'ok') selfieOk(); if (d.url) location.href = d.url } catch (e) { console.warn(e); erro = T('A verificação não abriu agora. Tente de novo em alguns minutos.') } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && user && pede() == 'selfie') conferirSelfie() });
function ouvirSelfie() {
  ver = guarda.get('lc_ver') == user.uid ? true : undefined; exige = depois = conferiu = false; selfieR = null; if (!SERVIDOR) return;
  ouvintes.push(F.onSnapshot(F.doc(db, 'verificado', user.uid), { includeMetadataChanges: true }, d => { if (!d.exists() && d.metadata.fromCache || apagando) return; ver = d.exists() || null; guarda.set('lc_ver', ver ? user.uid : null); pintar() }, e => { console.warn(e); if (e.code == 'permission-denied') ver = 'sem'; pintar() }));
  ouvintes.push(F.onSnapshot(F.doc(db, 'config', 'idade'), d => { exige = d.exists(); if (exige) depois = false; pintar() }, e => console.warn(e)));
}
function ouvirCad() {
  ouvirSelfie();
  cad = guarda.get('lc_cad') == user.uid ? { nasc: 1 } : undefined;
  ouvintes.push(F.onSnapshot(F.doc(db, 'cadastro', user.uid), { includeMetadataChanges: true }, d => {
    if (!d.exists() && d.metadata.fromCache || d.metadata.hasPendingWrites || apagando) return; if (!d.exists() && cadSalvo == user.uid) return; cad = d.data() || null; guarda.set('lc_cad', cad?.nasc ? user.uid : null);
    if (cad?.menor && modo != 'nada') mudar('nada')(); if (cad?.nasc) { carregarLojas(); contarEntrada() } pintar();
  }, e => { console.warn(e); if (e.code == 'permission-denied') cad = 'sem'; pintar() }));
  ouvintes.push(F.onSnapshot(F.doc(db, 'lojas', user.uid), d => { minhaL = d.exists() ? limpaLoja(d) : null; if (abertaL(minhaL)) lojas.set(d.id, minhaL); pintar() }, e => { console.warn(e); minhaL = undefined }));
}

// ---- Lojas do bairro: página, oferta do dia, cupom e números. Só aparecem depois da aprovação do criador.
const SEMPRE = Date.UTC(2099, 11, 31), PERTO_L = 150, NOVO_CUPOM = 7 * 864e5, tipoL = t => TIPOS_MAPA[t][0];
function limpaLoja(d) {
  const x = d.data({ serverTimestamps: 'estimate' }), t = (k, n) => String(x[k] || '').slice(0, n); if (!Number.isFinite(x.lat) || !Number.isFinite(x.lng)) return null;
  return { id: d.id, nome: t('nome', 40), tipo: Object.hasOwn(TIPOS_MAPA, x.tipo) ? x.tipo : 'loja', lat: x.lat, lng: x.lng, sobre: t('sobre', 200), horario: t('horario', 60), zap: so(x.zap), insta: /^[A-Za-z0-9._]{1,30}$/.test(x.insta) ? x.insta : '', oferta: t('oferta', 80), ofdia: +x.ofdia || 0, cupom: t('cupom', 60), shopping: t('shopping', 40), piso: t('piso', 20), status: x.status, ate: quando(x.ate) };
}
const abertaL = l => l && l.status == 'ativa' && l.ate > Date.now() && !improprio([l.nome, l.sobre, l.oferta, l.cupom, l.shopping, l.piso].join(' ')), ofertaHoje = l => l.ofdia == hoje() ? l.oferta : '', souCriador = () => !!user && estrelaDe(user.uid) == 5;
// A lista fica 4 minutos no aparelho, para gastar poucas leituras do banco
async function carregarLojas(ja) {
  if (!user || !cad?.nasc || !ja && Date.now() - lojasEm < 24e4) return; lojasEm = Date.now(); let c = null; if (!ja) try { c = JSON.parse(guarda.get('lc_lojas')) } catch { }
  if (c && Date.now() - c.t < 24e4) { lojas = new Map(c.l.map(l => [l.id, l])); camps = new Map((c.c || []).map(x => [x.id, x])); return desenharLojas() }
  try { const s = await F.getDocs(F.query(F.collection(db, 'lojas'), F.where('status', '==', 'ativa'), F.limit(200))); lojas = new Map(s.docs.map(d => [d.id, limpaLoja(d)]).filter(x => abertaL(x[1])));
    camps = new Map(); try { for (const d of (await F.getDocs(F.query(F.collection(db, 'campanhas'), F.where('fim', '>', new Date()), F.limit(300)))).docs) { const c = limpaCamp(d); if (c.ativa) camps.set(c.id, c) } } catch (e) { console.warn(e) } // regras antigas ainda não têm campanhas
    guarda.set('lc_lojas', JSON.stringify({ t: Date.now(), l: [...lojas.values()], c: [...camps.values()] })); desenharLojas(); pintar() } catch (e) { console.warn(e) }
  todasEm = 0;
}
// Estrela da loja: é a do dono, guardada 6 horas no aparelho, para gastar poucas leituras
let estL = null, vezL = 0;
function estrelaL(u) {
  if (u == user.uid || pinos[u]) return estrelaDe(u); if (!estL) try { estL = JSON.parse(guarda.get('lc_estl')) || {} } catch { estL = {} }
  const x = estL[u]; if (x && Date.now() - x[1] < 216e5) return x[0]; estL[u] = [x?.[0] || 0, Date.now()];
  F.getDoc(F.doc(db, 'estrelas', u)).then(d => { const t = d.data()?.t, n = ESTRELAS[t] ? t : 0, era = estL[u][0]; estL[u] = [n, Date.now()]; guarda.set('lc_estl', JSON.stringify(estL)); if (n != era) { clearTimeout(vezL); vezL = setTimeout(() => { desenharLojas(); if (tela == 'juntas') pintar() }, 200) } }, () => { delete estL[u] });
  return estL[u][0];
}
const pesoL = l => estrelaL(l.id) * 4 + (dropDe(l.id) ? 2 : 0) + (ofertaHoje(l) || campsDe(l).length ? 1 : 0), porEstrela = l => l.map(x => [pesoL(x), x]).sort(([a, x], [b, y]) => b - a || (x.nome < y.nome ? -1 : 1)).map(x => x[1]);
// Shopping: de longe é um ícone só; de perto (zoom 18), cada loja aparece no seu lugar
const PERTO_S = 18, noShop = new Set(), marcasS = new Map(), chaveS = t => semAcento(t).replace(/[^a-z0-9]/g, '').replace(/^shopping(?=.)/, ''); let juntas = null;
const comum = q => q.map(t => [q.filter(x => x == t).length, t]).sort(([a, x], [b, y]) => b - a || (x < y ? -1 : 1))[0][1]; // o jeito mais usado de escrever o nome
function shoppings() {
  const g = []; for (const l of lojas.values()) { const k = l.shopping && abertaL(l) && chaveS(l.shopping); if (!k) continue; const s = g.find(s => s.k == k && dist(s.l[0], l) < 600); s ? s.l.push(l) : g.push({ k, l: [l] }) }
  return g.filter(s => s.l.length > 1).map(s => { const l = porEstrela(s.l), m = k => l.reduce((t, x) => t + x[k], 0) / l.length; return { id: s.k + '_' + l.map(x => x.id).sort()[0], nome: comum(l.map(x => x.shopping)), l, lat: m('lat'), lng: m('lng') } });
}
const shopDe = l => l.shopping && lojas.has(l.id) ? shoppings().find(s => s.l.some(x => x.id == l.id)) : null;
const irJuntas = (nome, ids, s) => { ir('juntas'); juntas = { nome, ids, s, busca: '' }; pintar() }, irShop = s => { livre = true; irJuntas(s.nome, s.l.map(l => l.id), s) };
const bolaL = l => { const [, cor, d] = TIPOS_MAPA[l.tipo], i = el('i'); i.style.background = cor; i.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; const e = estrelaL(l.id); if (e) i.append(selinho(e)); return i };
const chamaL = l => dropDe(l.id)?.titulo || ofertaHoje(l) || campsDe(l)[0]?.titulo || '';
function tocarLoja(id) { // lojas no mesmo ponto: um toque mostra todas, para nenhuma ficar presa embaixo
  const px = m => mapa.latLngToLayerPoint(m.getLatLng()), p = px(marcasL.get(id)), ids = [...marcasL].filter(([, m]) => px(m).distanceTo(p) < 18).map(([k]) => k); ids.length > 1 ? irJuntas(T('Lojas aqui'), ids) : irLoja(id);
}
function desenharLojas() {
  if (!mapa) return; const z = mapa.getZoom(), b = mapa.getBounds().pad(.2), ficam = new Set(), ficamS = new Set(), ve = user && cad?.nasc && z >= 13; noShop.clear();
  if (ve && z < PERTO_S) for (const s of shoppings()) {
    for (const l of s.l) noShop.add(l.id); if (!b.contains([s.lat, s.lng])) continue; ficamS.add(s.id);
    const n = s.l.filter(chamaL).length, chave = [s.nome, s.l.map(l => l.id + estrelaL(l.id) + l.tipo), n, s.lat, s.lng, z >= 15].join('|'), velha = marcasS.get(s.id); if (velha?.chave == chave) continue; velha?.remove();
    const e = el('div', { className: 'loja parceira shop' + (z >= 15 ? ' comnome' : '') }, el('div', {}, ...s.l.slice(0, 3).map(bolaL)), el('span', { textContent: `${s.nome} · ${s.l.length}` }), ...n && z >= 15 ? [el('em', { textContent: conta(n, T('oferta'), T('ofertas')) })] : []);
    const m = L.marker([s.lat, s.lng], { icon: L.divIcon({ className: 'ploja', html: e, iconSize: [72, 36], iconAnchor: [36, 18] }), alt: `${s.nome}, ${conta(s.l.length, T('loja'), T('lojas'))}`, zIndexOffset: ALTO * estrelaL(s.l[0].id) - 200 }).addTo(mapa).on('click', () => irShop(shoppings().find(x => x.id == s.id) || s)); m.chave = chave; marcasS.set(s.id, m);
  }
  if (ve) for (const l of lojas.values()) if (abertaL(l) && !noShop.has(l.id) && b.contains([l.lat, l.lng])) {
    ficam.add(l.id); const dr = dropDe(l.id), of = dr ? dr.titulo : z >= 15 ? ofertaHoje(l) || campsDe(l)[0]?.titulo || '' : '', est = estrelaL(l.id), chave = [l.nome, l.tipo, of, dr ? seloR(dr) : '', !!dr, l.lat, l.lng, z >= 15, est].join('|'), velha = marcasL.get(l.id); if (velha?.chave == chave) continue; velha?.remove();
    const e = el('div', { className: 'loja parceira' + (z >= 15 ? ' comnome' : '') }, bolaL(l), el('span', { textContent: l.nome }), ...of ? [el('em', { className: dr ? 'dr' : '', textContent: of + (dr && z >= 15 && seloR(dr) ? '  ' + seloR(dr) : '') })] : []);
    const m = L.marker([l.lat, l.lng], { icon: L.divIcon({ className: 'ploja', html: e, iconSize: [36, 36], iconAnchor: [18, 18] }), alt: T`${l.nome}, ${tipoL(l.tipo)}, loja parceira`, zIndexOffset: ALTO * est + (dr ? 900 : -300) }).addTo(mapa).on('click', () => tocarLoja(l.id)); m.chave = chave; marcasL.set(l.id, m);
  }
  for (const [q, f] of [[marcasL, ficam], [marcasS, ficamS]]) for (const [id, m] of q) if (!f.has(id)) { m.remove(); q.delete(id) }
  // Todos os ícones aparecem, um por cima do outro; nome e oferta só de quem está na frente
  const frente = []; for (const l of porEstrela([...marcasL.keys()].map(id => lojas.get(id)).filter(Boolean))) { const m = marcasL.get(l.id), p = mapa.latLngToLayerPoint(m.getLatLng()), em = !!m.getElement()?.querySelector('em'), atras = frente.some(q => Math.abs(q.p.x - p.x) < 84 && Math.abs(q.p.y - p.y) < ((p.y < q.p.y ? q.em : em) ? 98 : 62)); m.getElement()?.classList.toggle('atras', atras); if (!atras) frente.push({ p, em }) }
}
const dropDe = u => visiveis().find(a => a.loja && a.de == u);
// Uma loja só, na hora: Drop novo, link ou QR do balcão
async function atualizarLoja(id) { try { const d = await F.getDoc(F.doc(db, 'lojas', id)), l = d.exists() && limpaLoja(d); if (abertaL(l)) lojas.set(id, l); else lojas.delete(id); await lerCamps(id) } catch (e) { console.warn(e) } }
const linkLoja = id => 'https://rfcalderaro.github.io/livecity/#ver=' + id;
const mandarLoja = l => async () => { const url = linkLoja(l.id), text = [dropDe(l.id)?.titulo || ofertaHoje(l) || cupomDe(l), T`${l.nome} no LiveCity`].filter(Boolean).join('. '); if (navigator.share) return navigator.share({ title: l.nome, text, url }).catch(() => { }); try { await navigator.clipboard.writeText(url); copiou = 'loja'; pintar(); setTimeout(() => { copiou = ''; pintar() }, 5000) } catch { erro = T('Não consegui copiar o link.'); pintar() } };
function abrirVerLoja() { const id = guarda.get('lc_verloja'); if (!id || !user || !temNome() || pede() || tela || minhaL === undefined) return; guarda.set('lc_verloja', null); id == user.uid || lojas.has(id) ? irLoja(id) : atualizarLoja(id).then(() => { if (!tela) irLoja(id) }) }
const somar = (l, k) => { if (l.id != user.uid) F.setDoc(F.doc(db, 'lojas', l.id, 'dias', String(hoje())), { [k]: F.increment(1) }, { merge: true }).catch(e => console.warn(e)) };
function irLoja(id) {
  ir('loja'); lojaA = id; livre = true; const l = lojas.get(id) || id == user.uid && minhaL; if (!l) { pintar(); return } pintar(); vaiG([l.lat, l.lng]); if (l.shopping && mapa.getZoom() < PERTO_S) { mapa.setView([l.lat, l.lng], PERTO_S, { animate: false }); desviar(40) }
  let v = {}; try { v = JSON.parse(guarda.get('lc_vl')) || {} } catch { } if (v.d != hoje()) v = { d: hoje(), l: [] }; if (!v.l.includes(id)) { v.l.push(id); guarda.set('lc_vl', JSON.stringify(v)); somar(l, 'v') }
  lerCamps(id); lerMeusCup();
  if (l.cupom && id != user.uid && !cupons.has(id)) F.getDoc(F.doc(db, 'cupons', id + '_' + user.uid)).then(d => { cupons.set(id, d.data() || null); pintar() }, e => console.warn(e));
}
const blocoShop = l => { const t = [l.shopping, l.piso].filter(Boolean).join(' · '), s = shopDe(l); return !t ? [] : s ? [opcao('lshop', t, T`Ver as ${s.l.length} lojas`, () => irShop(s), 'loja')] : [p(t)] };
const pertoL = l => minha && dist(l, minha) <= PERTO_L;
const pegarCupom = l => unica(async () => {
  if (!pertoL(l)) return; const c = { loja: l.id, uid: user.uid, nome: perfil.nome, lojan: l.nome, texto: l.cupom, cod: String(1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000), usado: false };
  await F.setDoc(F.doc(db, 'cupons', l.id + '_' + user.uid), { ...c, em: F.serverTimestamp() }); cupons.set(l.id, { ...c, em: new Date() });
});
function blocoCupom(l) {
  if (!l.cupom) return []; if (l.id == user.uid) return [p(T('Cupom: ') + l.cupom)]; if (!cupons.has(l.id)) return [p(T('Carregando o cupom…'))];
  const c = cupons.get(l.id), em = c ? quando(c.em) : 0, dia = t => new Date(t).toLocaleDateString(LOC, { day: '2-digit', month: '2-digit' });
  if (c && !c.usado && Date.now() - em < 864e5) return [el('div', { className: 'cupom' }, el('small', { textContent: T('Mostre este código no caixa') }), el('b', { textContent: c.cod }), el('span', { textContent: c.texto }), el('small', { textContent: T('Vale até ') + dia(em + 864e5) + ', ' + new Date(em + 864e5).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }) }))];
  if (c && Date.now() - em < NOVO_CUPOM) return [p(T`${c.usado ? T('Cupom usado') : T('Seu cupom venceu')}. Você pode pegar outro em ${dia(em + NOVO_CUPOM + 864e5)}.`)];
  return pertoL(l) ? [botao('lcupom', T('Pegar cupom: ') + l.cupom, pegarCupom(l), enviando ? 'pri espera' : 'pri'), p(T('A loja vê seu nome no cupom.'), 'dica')] : [p(T`Cupom: ${l.cupom}. Chegue à loja para pegar.`)];
}
const aquiL = l => { const x = { id: 'l' + l.id, tipo: l.tipo, nome: l.nome, lat: l.lat, lng: l.lng }; return l.id == user.uid || !pertoL(l) ? [] : [jaFoi(x) ? p(T('Você já fez check-in aqui.')) : botao('laqui', T('Estou aqui'), () => { visitar(x)(); somar(l, 'c'); pintar() }, 'sec')] };

// Campanhas de cupons: a loja cria uma quantidade, com validade; cada pessoa pega um por campanha e mostra o QR, que a loja valida uma vez só
let camps = new Map(), meusCup = null, lendoCup = false, minhasCamp = null, rascCp = null, cupA = null, vale_ = null; const MAX_CAMP = 3;
const TIPO_CP = { pct: T('% de desconto'), reais: T('R$ de desconto'), brinde: T('Brinde'), leve: T('Leve mais, pague menos'), outro: T('Outro') };
const limpaCamp = d => { const x = d.data({ serverTimestamps: 'estimate' }), t = (k, n) => String(x[k] || '').slice(0, n), i = k => Math.max(0, Math.floor(+x[k]) || 0); return { id: d.id, loja: t('loja', 128), titulo: t('titulo', 60), regra: t('regra', 120), total: i('total'), pegos: i('pegos'), usados: i('usados'), onde: x.onde == 'loja' ? 'loja' : 'longe', fim: quando(x.fim), ativa: x.ativa === true, em: quando(x.em) } };
const corre = c => c.ativa && c.fim > Date.now(), sobra = c => Math.max(0, c.total - c.pegos), campsDe = l => [...camps.values()].filter(c => c.loja == l.id && corre(c) && sobra(c) && !improprio(c.titulo + ' ' + c.regra)).sort((a, b) => b.em - a.em), cupomDe = l => l.cupom || campsDe(l)[0]?.titulo || '';
const abertas = () => [...lojas.values()].filter(l => abertaL(l) && l.id != user?.uid).flatMap(l => campsDe(l).map(c => [l, c]));
const lerCamps = async loja => { try { const s = await F.getDocs(F.query(F.collection(db, 'campanhas'), F.where('loja', '==', loja), F.limit(60))), l = s.docs.map(limpaCamp).sort((a, b) => b.em - a.em); for (const [k, c] of camps) if (c.loja == loja) camps.delete(k); for (const c of l) if (corre(c)) camps.set(c.id, c); if (loja == user?.uid) minhasCamp = l; pintar(); desenharLojas(); return l } catch (e) { console.warn(e); if (loja == user?.uid) { minhasCamp = 'sem'; pintar() } } };
const guardaCup = d => { const x = d.data({ serverTimestamps: 'estimate' }); return { ...x, id: d.id, em: quando(x.em), ate: quando(x.ate), usadoEm: x.usadoEm ? quando(x.usadoEm) : 0 } };
async function lerMeusCup() { if (meusCup || lendoCup || !user) return; lendoCup = true; const u = user.uid; try { const s = await F.getDocs(F.query(F.collection(db, 'resgates'), F.where('uid', '==', u), F.limit(200))); if (user?.uid == u) meusCup = new Map(s.docs.map(d => [d.data().camp, guardaCup(d)])) } catch (e) { console.warn(e) } finally { lendoCup = false; pintar() } }
const diaMes = t => new Date(t).toLocaleDateString(LOC, { day: '2-digit', month: '2-digit' }), valeCup = c => !c.usado && c.ate > Date.now();
const irCupons = () => { ir('cupons'); carregarLojas(); lerMeusCup() };
const linkCup = c => `https://rfcalderaro.github.io/livecity/#cupom=${c.id}.${c.cod}`;
const irCupom = (c, de) => { ir('cupom'); cupA = { ...c, de }; if (valeCup(c)) fazerQr(linkCup(c)); pintar() };
const SEM_AMB = 'BCDFGHJKMNPQRSTVWXYZ23456789', codigo6 = () => [...crypto.getRandomValues(new Uint32Array(6))].map(n => SEM_AMB[n % SEM_AMB.length]).join('');
const pegarCamp = (l, c) => unica(async () => {
  if (c.onde == 'loja' && !pertoL(l)) return; const id = c.id + '_' + user.uid, b = F.writeBatch(db), d = { camp: c.id, loja: l.id, uid: user.uid, nome: perfil.nome, lojan: l.nome, titulo: c.titulo, regra: c.regra, cod: codigo6(), ate: new Date(c.fim), usado: false };
  b.set(F.doc(db, 'resgates', id), { ...d, em: F.serverTimestamp() }); b.update(F.doc(db, 'campanhas', c.id), { pegos: F.increment(1) });
  try { await b.commit() } catch (e) { if (e.code != 'permission-denied') throw e; meusCup = null; lerMeusCup(); await lerCamps(l.id); erro = T('Esse cupom acabou ou a campanha terminou.'); return }
  c.pegos++; const m = { ...d, id, em: Date.now(), ate: c.fim }; (meusCup ??= new Map()).set(c.id, m); irCupom(m, 'loja');
});
function blocoCamps(l) {
  const minhaA = l.id == user.uid, meus = minhaA ? [] : [...meusCup?.values() || []].filter(c => c.loja == l.id && valeCup(c)), livres = campsDe(l).filter(c => !meusCup?.has(c.id));
  return [...meus.map(c => botao('vc' + c.camp, T('Ver meu cupom: ') + c.titulo, () => irCupom(c, 'loja'))), ...livres.map(c => el('div', { className: 'camp' }, el('b', { textContent: c.titulo }), ...c.regra ? [el('span', { textContent: c.regra })] : [], el('small', { textContent: T`Restam ${sobra(c)} de ${c.total} · até ${diaMes(c.fim)}` }),
    ...minhaA ? [] : c.onde == 'loja' && !pertoL(l) ? [el('small', { textContent: T('Chegue à loja para pegar.') })] : [botao('pc' + c.id, T('Pegar cupom'), pegarCamp(l, c), enviando ? 'pri espera' : 'pri')])), ...livres.length && !minhaA ? [p(T('A loja vê seu nome no cupom.'), 'dica')] : []];
}
// Lado da loja: criar, encerrar e validar
// O Drop leva os cupons abertos da loja; dá para criar um novo junto, na mesma publicação
const cupomNoDrop = () => { const l = campsDe({ id: user.uid }), cheio = Array.isArray(minhasCamp) && minhasCamp.filter(corre).length >= MAX_CAMP; return [h3L(T('Cupons no Drop')), ...l.map(c => el('div', { className: 'camp' }, el('b', { textContent: c.titulo }), el('small', { textContent: T`Restam ${sobra(c)} de ${c.total} · até ${diaMes(c.fim)}` }))), ...rascA.cp ? [...camposCp(rascA.cp, true), botao('acpx', T('Tirar cupom'), () => { rascA.cp = null; pintar() }, 'sec')] : cheio || minhasCamp == 'sem' ? [] : [botao('acp', T('+ Juntar um cupom'), () => { rascA.cp = cpNovo(); pintar() }, 'sec')]] };
const cpNovo = () => ({ tipo: 'pct', valor: '', em: '', leve: T('Leve 2, pague 1'), outro: '', regra: '', total: '50', dias: '7', onde: 'longe' }), novaCp = () => { ir('novacamp'); rascCp = cpNovo(); pintar() };
const tituloCp = r => { const v = parseInt(so(r.valor)) || 0, em = junta(r.em); return (r.tipo == 'pct' ? v && v + T('% de desconto') + (em && ' ' + em) : r.tipo == 'reais' ? v && T`R$ ${v} de desconto` + (em && ' ' + em) : r.tipo == 'brinde' ? em && T('Grátis: ') + em : junta(r[r.tipo])) || '' };
const montarCp = r => {
  const titulo = tituloCp(r), regra = junta(r.regra), total = parseInt(so(r.total)) || 0, v = parseInt(so(r.valor)) || 0;
  const ruim = ['pct', 'reais'].includes(r.tipo) && !v ? T('Escreva o valor do desconto.') : r.tipo == 'pct' && v > 100 ? T('O desconto vai até 100%.') : titulo.length < 3 ? T('Escreva o que a pessoa ganha.') : titulo.length > 60 ? T('A frase ficou longa. Encurte um pouco.') : reprova(titulo) || (regra ? reprova(regra) : '') || (total < 1 || total > 1000 ? T('Escolha de 1 a 1000 cupons.') : '');
  return ruim ? { ruim } : { d: { loja: user.uid, tipo: r.tipo, titulo, regra, total, pegos: 0, usados: 0, onde: r.onde, fim: new Date(Date.now() + r.dias * 864e5), ativa: true, em: F.serverTimestamp() } };
};
// Os mesmos campos servem para o cupom avulso e para o que sai junto com o Drop
function camposCp(r, curto) {
  const mostra = () => { const v = $('cpprev'); if (v) v.textContent = tituloCp(r) || '…' }, c = (id, t, k, o = {}) => el('label', {}, t, el('input', { id, className: 'txt', autocomplete: 'off', value: r[k], oninput: e => { r[k] = e.target.value; mostra() }, ...o })), num = { inputMode: 'numeric', maxLength: 4 };
  const esc = (t, k, ops, pre) => [h3L(t), chips(ops, r[k], v => () => { r[k] = v; pintar() }, pre)];
  return [...esc(T('O que a pessoa ganha'), 'tipo', [['pct', '%'], ['reais', 'R$'], ['brinde', T('Brinde')], ['leve', T('Leve mais')], ['outro', T('Outro')]], 'cpt'),
    ...['pct', 'reais'].includes(r.tipo) ? [el('div', { className: 'dois' }, c('cpval', r.tipo == 'pct' ? T('Desconto em %') : T('Desconto em R$'), 'valor', { ...num, placeholder: r.tipo == 'pct' ? '20' : '10' }), c('cpem', T('Em quê? (opcional)'), 'em', { maxLength: 35, placeholder: T('no açaí') }))] : r.tipo == 'brinde' ? [c('cpem', T('O que é grátis'), 'em', { maxLength: 45, placeholder: T('uma casquinha') })] : [c('cptxt', T('Escreva a promoção'), r.tipo, { maxLength: 60 })],
    ...esc(T('Quantos cupons'), 'total', [...new Set(['10', '50', '100', '500', r.total])].map(n => [n, n]), 'cpn'), ...esc(T('Vale por'), 'dias', ['1', '3', '7', '30'].map(n => [n, conta(+n, T('dia'), T('dias'))]), 'cpd'),
    ...r.mais ? [...esc(T('Quem pode pegar'), 'onde', [['longe', T('Todos')], ['loja', T('Só quem está na loja')]], 'cpo'), c('cpregra', T('Condições (opcional)'), 'regra', { maxLength: 120, placeholder: T('Ex.: de segunda a quinta') })] : [botao('cpmais', T('Mais opções'), () => { r.mais = true; pintar() }, 'sec')],
    el('div', { className: 'camp' }, el('small', { textContent: T('Vai aparecer assim') }), el('b', { id: 'cpprev', textContent: tituloCp(r) || '…' })), ...curto ? [] : [p(T('Um cupom por pessoa. Depois de criado, ele não muda, só encerra.'), 'dica')]];
}
const criarCp = unica(async () => { const c = montarCp(rascCp); erro = c.ruim || ''; if (erro) return; await F.addDoc(F.collection(db, 'campanhas'), c.d); guarda.set('lc_lojas', null); await lerCamps(user.uid); ir('minhaloja') });
const encerrarCp = c => confirmar('cp' + c.id, unica(async () => { await F.updateDoc(F.doc(db, 'campanhas', c.id), { ativa: false }); guarda.set('lc_lojas', null); await lerCamps(user.uid) }));
let camV = null, camS = null, camT = 0, camErro = '', lendoQ = false;
const irValidar = () => { ir('validar'); vale_ = null; camErro = ''; pintar(); ligarCam() };
function pararCam() { clearTimeout(camT); camS?.getTracks().forEach(t => t.stop()); camS = null; if (camV) camV.srcObject = null }
const videoQ = () => { if (!camV) { camV = el('video', { id: 'qrvid', muted: true, ariaLabel: T('Câmera') }); camV.setAttribute('playsinline', ''); camV.addEventListener('pause', () => { if (camS) camV.play().catch(() => { }) }) } return camV };
async function ligarCam() {
  pararCam(); try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('sem câmera'); const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (tela != 'validar' || vale_) return s.getTracks().forEach(t => t.stop()); pararCam(); camS = s; videoQ().srcObject = s; pintar(); await camV.play().catch(() => { }); const { jsQR } = await import('./vendor/jsqr.js'), q = el('canvas'), x = q.getContext('2d', { willReadFrequently: true });
    const olhar = () => { if (camS != s) return; const w = camV.videoWidth, h = camV.videoHeight; if (w) { const e = Math.min(1, 640 / Math.max(w, h)); q.width = w * e; q.height = h * e; x.drawImage(camV, 0, 0, q.width, q.height); const r = jsQR(x.getImageData(0, 0, q.width, q.height).data, q.width, q.height, { inversionAttempts: 'dontInvert' }); if (r?.data && leuQr(r.data)) return } camT = setTimeout(olhar, 180) }; olhar();
  } catch (e) { console.warn(e); if (tela == 'validar') { camErro = T('A câmera não abriu. Tire uma foto do QR ou digite o código.'); pintar() } }
}
const lerVale = t => /#cupom=([\w-]{8,160})\.([A-Z0-9]{6})$/.exec(t);
function leuQr(t) { const m = lerVale(t); if (!m) { if (t && camErro != T('Esse QR não é de um cupom do LiveCity.')) { camErro = T('Esse QR não é de um cupom do LiveCity.'); pintar() } return false } camErro = ''; pararCam(); navigator.vibrate?.(60); conferirVale(m[1], m[2]); return true }
const fotoQr = async a => { if (!a) return; try { const b = await createImageBitmap(a), e = Math.min(1, 1200 / Math.max(b.width, b.height)), q = el('canvas'); q.width = b.width * e; q.height = b.height * e; const x = q.getContext('2d'); x.drawImage(b, 0, 0, q.width, q.height); const { jsQR } = await import('./vendor/jsqr.js'), r = jsQR(x.getImageData(0, 0, q.width, q.height).data, q.width, q.height); if (!r?.data) { camErro = T('Não achei um QR nessa foto. Chegue mais perto.'); return pintar() } leuQr(r.data) } catch (e) { falha(e); pintar() } };
async function conferirVale(id, cod) {
  if (lendoQ) return; lendoQ = true; vale_ = { lendo: true }; pintar(); let v;
  try {
    let d; if (id) { const s = await F.getDoc(F.doc(db, 'resgates', id)); d = s.exists() && s } else d = (await F.getDocs(F.query(F.collection(db, 'resgates'), F.where('loja', '==', user.uid), F.where('cod', '==', cod), F.limit(1)))).docs[0];
    const c = d && guardaCup(d); v = !c || c.loja != user.uid || c.cod != cod ? { ruim: id ? T('Esse cupom não é da sua loja.') : T('Não achei esse código na sua loja.') } : c.usado ? { ruim: T`Esse cupom já foi usado em ${hora(c.usadoEm)}.`, c } : c.ate <= Date.now() ? { ruim: T('Esse cupom venceu.'), c } : { c };
  } catch (e) { console.warn(e); v = { ruim: e.code == 'permission-denied' ? T('Esse cupom não é da sua loja.') : T('Não deu certo. Confira a internet e tente de novo.') } }
  lendoQ = false; vale_ = v; pararCam(); pintar();
}
const usarVale = unica(async () => { const c = vale_?.c; if (!c) return; const b = F.writeBatch(db); b.update(F.doc(db, 'resgates', c.id), { usado: true, usadoEm: F.serverTimestamp() }); b.update(F.doc(db, 'campanhas', c.camp), { usados: F.increment(1) }); try { await b.commit() } catch (e) { if (e.code != 'permission-denied') throw e; return await conferirVale(c.id, c.cod) } vale_ = { ok: true, c } });
function abrirMinhaLoja() { if (!guarda.get('lc_querloja') || !user || !temNome() || pede() || tela || minhaL === undefined) return; guarda.set('lc_querloja', null); if (location.search) history.replaceState(null, '', location.pathname); irMinhaLoja() }
function abrirVale() { const v = guarda.get('lc_vale'); if (!v || !user || !temNome() || pede() || tela || minhaL === undefined) return; guarda.set('lc_vale', null); const [id, cod] = v.split('.'); ir('validar'); minhaL?.status == 'ativa' ? conferirVale(id, cod) : (vale_ = { ruim: T('Só a loja que fez a campanha valida este cupom.') }, pintar()) }

// Área do lojista
const novaL = () => ({ nome: '', tipo: 'loja', doc: '', zap: '', insta: '', sobre: '', horario: '', cupom: '', shopping: '', piso: '', fim: '', lat: null, lng: null });
let temShop = false, sugS = []; const provaShop = () => { if (!temShop) F.getDoc(F.doc(db, 'versao', '20261231a')).then(() => { temShop = true; pintar() }, () => { }) }; // só pede o shopping quando as regras novas já valem
const dropLoja = () => { rascA = { tipo: 'msg', titulo: '', texto: '', vagas: 2, hora: '', loja: true }; if (minhasCamp === null) lerCamps(user.uid); ir('alerta') };
const editarLoja = tentar(async () => { const l = minhaL, d = l && (await F.getDoc(F.doc(db, 'lojasdoc', user.uid))).data(); ir('lojaform'); provaShop(); sugS = []; rascL = l ? { ...novaL(), ...l, doc: d?.doc || '', docEra: d?.doc || '' } : novaL(); pintar(); if (l) marcarL([l.lat, l.lng]) });
function marcarL(c) { rascL.lat = c[0]; rascL.lng = c[1]; livre = true; pintar(); pinoG = marcaG(c); vaiG(c); acharShops(c) }
// Shoppings perto do ponto marcado: os que outras lojas já usam e os conhecidos do mapa. Escolher da lista evita nomes diferentes para o mesmo shopping
async function acharShops([lat, lng]) {
  const o = { lat, lng }, v = new Map(), poe = n => { n = String(n).slice(0, 40); if (chaveS(n) && !v.has(chaveS(n))) v.set(chaveS(n), n) }, mostra = () => { sugS = [...v.values()].slice(0, 4); if (tela == 'lojaform') pintar() };
  for (const l of lojas.values()) if (l.shopping && dist(l, o) < 500) poe(l.shopping); mostra();
  try { for (const x of await lugaresEm(lat - .003, lng - .003, lat + .003, lng + .003)) if (/shopping|\bmall\b|galeria|outlet/i.test(x.nome) && x.nome.length <= 40 && (x.raio || /^(shopping|galeria|outlet)/i.test(x.nome))) poe(x.nome); if (rascL?.lat == lat) mostra() } catch (e) { console.warn(e) }
}
const acharFim = unica(async () => {
  const q = junta(rascL.fim); if (q.length < 5) { erro = T('Escreva a rua, o número e a cidade.'); return }
  const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=' + HL + '&countrycodes=br&q=' + encodeURIComponent(q), { signal: AbortSignal.timeout?.(10000) }), [a] = r.ok ? await r.json() : [];
  if (tela != 'lojaform') return; if (!a || !isFinite(a.lat) || !isFinite(a.lon)) { erro = T('Não achei esse endereço. Tente com o bairro e a cidade.'); return } marcarL([+a.lat, +a.lon]);
});
const enviarLoja = unica(async () => {
  const r = rascL, nome = junta(r.nome), sobre = junta(r.sobre), horario = junta(r.horario), cupom = junta(r.cupom), shopping = junta(r.shopping), piso = junta(r.piso), doc = r.doc.toUpperCase().replace(/[^A-Z0-9]/g, ''); let zap = so(r.zap); const insta = r.insta.trim().replace(/^@/, ''); if (zap.length == 10 || zap.length == 11) zap = '55' + zap;
  erro = nome.length < 2 ? T('Escreva o nome da loja.') : [nome, sobre, horario, cupom, shopping, piso].map(reprova).find(Boolean) || (!(doc.length == 11 ? cpfOk(doc) : cnpjOk(doc)) ? T('Esse CNPJ ou CPF não é válido. Confira.') : zap && !/^55\d{10,11}$/.test(zap) ? T('Confira o WhatsApp, com DDD.') : insta && !/^[A-Za-z0-9._]{1,30}$/.test(insta) ? T('Confira o Instagram: só o nome de usuário.') : r.lat == null ? T('Marque onde fica a loja.') : ''); if (erro) return;
  const e = minhaL, muda = !e || e.status != 'ativa' || doc != r.docEra || e.nome != nome || e.tipo != r.tipo || e.lat != r.lat || e.lng != r.lng || e.shopping != shopping, d = { nome, tipo: r.tipo, lat: r.lat, lng: r.lng, sobre, horario, zap, insta, cupom, ...temShop ? { shopping, piso } : {}, em: F.serverTimestamp(), ...muda ? { status: 'pendente' } : {} }, ref = F.doc(db, 'lojas', user.uid), b = F.writeBatch(db);
  e ? b.update(ref, d) : b.set(ref, { ...d, oferta: '', ofdia: 0 }); if (doc != r.docEra) b.set(F.doc(db, 'lojasdoc', user.uid), { tipo: doc.length == 11 ? 'cpf' : 'cnpj', doc, em: F.serverTimestamp() }); await b.commit(); mudouL(muda ? null : { ...e, ...d }); ir('minhaloja');
});
// A lista guardada no aparelho acompanha o que o próprio dono mudou
function mudouL(l) { l ? lojas.set(user.uid, l) : lojas.delete(user.uid); guarda.set('lc_lojas', null); lojasEm = 0; desenharLojas() }
const publicarOferta = unica(async () => { const t = junta(rascO); erro = t ? reprova(t) : ''; if (erro) return; await F.updateDoc(F.doc(db, 'lojas', user.uid), { oferta: t.slice(0, 80), ofdia: hoje(), em: F.serverTimestamp() }); mudouL({ ...minhaL, oferta: t.slice(0, 80), ofdia: hoje() }) });
const irMinhaLoja = tentar(async () => {
  ir('minhaloja'); rascO = minhaL ? ofertaHoje(minhaL) : ''; numerosL = cuponsL = null; if (!minhaL || minhaL.status != 'ativa') return; pintar(); lerCamps(user.uid);
  const [n, c] = await Promise.all([F.getDocs(F.collection(db, 'lojas', user.uid, 'dias')), F.getDocs(F.query(F.collection(db, 'cupons'), F.where('loja', '==', user.uid)))]);
  numerosL = n.docs.map(d => ({ dia: +d.id, v: d.data().v || 0, c: d.data().c || 0 })); cuponsL = c.docs.map(d => ({ id: d.id, ...d.data(), em: quando(d.data().em) })).sort((a, b) => b.em - a.em);
});
const usarCupom = c => unica(async () => { await F.updateDoc(F.doc(db, 'cupons', c.id), { usado: true }); c.usado = true });
async function apagarLoja(u) { for (const k of ['resgates', 'campanhas']) for (const d of (await F.getDocs(F.query(F.collection(db, k), F.where('loja', '==', u))).catch(() => ({ docs: [] }))).docs) await F.deleteDoc(d.ref); for (const d of (await F.getDocs(F.collection(db, 'lojas', u, 'dias')).catch(() => ({ docs: [] }))).docs) await F.deleteDoc(d.ref); for (const d of (await F.getDocs(F.query(F.collection(db, 'cupons'), F.where('loja', '==', u))).catch(() => ({ docs: [] }))).docs) await F.deleteDoc(d.ref); const b = F.writeBatch(db); b.delete(F.doc(db, 'lojasdoc', u)); b.delete(F.doc(db, 'lojas', u)); await b.commit() }

// Uso por dia: conta uma entrada quando a pessoa abre o app ou volta depois de 30 minutos. Só o criador lê a soma
const dia8 = ms => +new Date(ms - 108e5).toISOString().slice(0, 10).replace(/-/g, '');
let contando = false, contaDep = 0;
async function contarEntrada() {
  if (!user || !cad?.nasc || document.hidden || contando || apagando || Date.now() < contaDep) return;
  const u = user.uid, k = 'lc_ent_' + u, t = Date.now(), d = dia8(t); let a = {}; try { a = JSON.parse(guarda.get(k)) || {} } catch { }
  if (a.d == d && t - a.t < 18e5) { guarda.set(k, JSON.stringify({ d, t })); return }
  contando = true;
  try {
    const r = F.doc(db, 'acessos', d + '_' + u), ja = (await F.getDoc(r)).exists(), b = F.writeBatch(db), um = F.increment(1);
    ja ? b.update(r, { n: um, em: F.serverTimestamp() }) : b.set(r, { uid: u, d, n: 1, em: F.serverTimestamp() }); b.set(F.doc(db, 'dias', String(d)), { d, e: um, ...ja ? {} : { u: um } }, { merge: true }); await b.commit();
    guarda.set(k, JSON.stringify({ d, t })); if (a.d && a.d != d) F.deleteDoc(F.doc(db, 'acessos', a.d + '_' + u)).catch(() => { }); // o registro do dia anterior não serve mais
  } catch (e) { console.warn(e); contaDep = Date.now() + 3e5 }
  contando = false;
}
document.addEventListener('visibilitychange', contarEntrada);
// ---- Denúncias: o "!" abre os motivos, e um toque no motivo já envia; vai para o painel do criador. Com 3 denúncias, o conteúdo some sozinho para todos
const MOTIVOS = { ofensa: [T('Ofensa ou ódio'), 'conversa'], sexo: [T('Nudez ou sexo'), 'invisivel'], ameaca: [T('Ameaça ou violência'), 'escudo'], golpe: [T('Golpe ou spam'), 'bloqueio'], menor: [T('Envolve menor de idade'), 'alerta18'], outro: [T('Outro motivo'), 'denuncia'] };
const TIPOSD = { mural: T('Publicação'), comentario: T('Comentário'), drop: 'Drop', fala: T('Mensagem no Drop'), topico: T('Tópico'), resposta: T('Resposta'), comunidade: T('Comunidade'), pessoa: T('Pessoa'), conversa: T('Conversa'), loja: T('Loja') };
let den = null, densC = [];
const denunciou = k => (guarda.get('lc_den_' + user?.uid) || '').split(',').includes(k);
const bandeira = (id, o) => redondo(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES.denuncia}"/></svg>`, id, T('Denunciar'), () => irDenunciar(o));
function irDenunciar(o) {
  const v = [tela, comA, topA, postA, convA], s = sel, a = aberta, vp = volta;
  const sai = () => { if (v[0] == 'pessoa') { abrir(s); volta = vp } else if (v[0] == 'placa') abrirPlaca(a); else { ir(''); [tela, comA, topA, postA, convA] = v; volta = vp; pintar() } };
  den = { ...o, sai, motivo: '', obs: '', feito: false }; ir('denunciar');
}
const enviarDen = unica(async () => {
  const o = den; if (!o?.motivo) return; let ok = false; const jun = [...o.x?.denuncias || []];
  if (o.x?.denuncias && !jun.includes(user.uid)) try { await F.updateDoc(F.doc(db, ...o.cam), { denuncias: [...jun, user.uid] }); ok = true } catch (e) { console.warn(e) }
  const d = { por: user.uid, nome: perfil.nome, de: o.de || '', quem: String(o.quem || '').slice(0, 60), tipo: o.tipo, cam: (o.cam || []).join('/'), motivo: o.motivo, obs: junta(o.obs).slice(0, 300), txt: String(o.txt || '').slice(0, 600), img: Number(o.img) || 0, em: F.serverTimestamp() };
  try { await F.setDoc(F.doc(db, 'denuncias', user.uid + '_' + o.chave), d); ok = true }
  catch (e) { console.warn(e); try { await F.setDoc(F.doc(db, 'suporte', user.uid + '_' + Math.floor(Date.now() / 36e5)), { uid: user.uid, nome: perfil.nome, texto: `Denúncia: ${o.motivo}. ${TIPOSD[o.tipo]} de ${d.quem}. ${d.txt} ${d.obs}`.trim().slice(0, 1000), em: F.serverTimestamp() }); ok = true } catch (e) { console.warn(e) } }
  if (!ok) { erro = T('Não deu para enviar a denúncia. Tente de novo mais tarde.'); return }
  guarda.set('lc_den_' + user.uid, [...(guarda.get('lc_den_' + user.uid) || '').split(',').filter(Boolean), o.chave].slice(-300).join()); o.feito = true; certeza = null;
});
// Criador: apagar o conteúdo denunciado tira junto as outras denúncias dele
const tirarDen = l => { const b = F.writeBatch(db); for (const d of l) b.delete(F.doc(db, 'denuncias', d.id)); return b.commit() };
const apagarDenunciado = d => unica(async () => {
  const c = d.cam.split('/'), r = F.doc(db, ...c); if (d.tipo == 'comunidade') await F.updateDoc(r, { fechada: true }); else { if (d.img > 0) await F.deleteDoc(F.doc(r, 'midia', 'foto')); await F.deleteDoc(r) }
  await tirarDen(densC.filter(x => x.cam == d.cam));
});
const blocoDen = () => !densC.length ? [] : [h3L(T('Denúncias')), ...densC.map(d => { const k = 'dd' + d.id, ch = d.cam.split('/')[1]; return el('div', { className: 'recsup' }, el('b', { textContent: `${MOTIVOS[d.motivo]?.[0] || ''} · ${TIPOSD[d.tipo] || ''}` }), el('small', { textContent: T`${ha(quando(d.em))}. Sobre ${d.quem || '?'}, por ${d.nome}` }), ...d.txt ? [el('p', { textContent: d.txt })] : [], ...d.obs ? [el('p', { textContent: T`Quem denunciou disse: ${d.obs}` })] : [], ...d.img > 0 && ch ? [fotoClique('fden' + d.id, ch, d.img, d.tipo == 'drop' ? 'placa' : undefined, 220)] : [],
  el('div', { className: 'partes' }, ...d.de && d.de != user.uid ? [botao(k + 'v', T('Ver perfil'), () => abrir(d.de), 'sec')] : [], ...d.cam ? [botao(k + 'a', certeza == k ? T('Toque de novo para apagar') : d.tipo == 'comunidade' ? T('Encerrar comunidade') : T('Apagar conteúdo'), confirmar(k, apagarDenunciado(d)), 'sec')] : [], botao(k + 'o', T('Está tudo bem'), unica(() => tirarDen([d])), 'sec'))) })];
// Painel do criador: quem entrou, uso por dia e mensagens do suporte. O servidor só entrega estes dados à conta dele
let painel = null, copiouT = false, painelQ = 20, painelD = 0, ouvG = '', chegadas = [], chegadasOk = false, vistoG = 0;
// Gente nova desde a última vez que o criador abriu o painel neste aparelho: vira número na engrenagem, na hora
const vistoAte = () => +guarda.get('lc_gente_' + user.uid) || 1798567200000, gentes = () => user && ouvG == user.uid ? chegadas.filter(t => t > vistoAte()).length : 0, noventa = n => n > 99 ? '99+' : n;
function ouvirGente() {
  if (cad?.nasc && souCriador()) criarBoas();
  if (!cad?.nasc || !souCriador() || ouvG == user.uid) return; const u = ouvG = user.uid; chegadas = []; chegadasOk = false;
  densC = []; ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'denuncias'), F.orderBy('em', 'desc'), F.limit(60)), s => { if (user?.uid != u) return; densC = s.docs.map(d => ({ ...d.data(), id: d.id })); pintar() }, e => console.warn(e)));
  ouvintes.push(F.onSnapshot(F.query(F.collection(db, 'cadastro'), F.where('em', '>', new Date(vistoAte())), F.orderBy('em', 'desc'), F.limit(120)), s => { if (user?.uid != u) return; chegadas = s.docs.filter(d => !d.data().menor && d.id != u).map(d => quando(d.data().em)); chegadasOk = true; pintar() }, e => { console.warn(e); setTimeout(() => { if (ouvG == u) ouvG = '' }, 6e4) }));
}
const abrirPainel = tentar(async () => {
  ir('painel'); copiouT = false; painelQ = 20; painelD = 0; const q = (c, campo, n) => F.getDocs(F.query(F.collection(db, c), F.orderBy(campo, 'desc'), F.limit(n)));
  try { const [g, s, m, c] = await Promise.all([q('cadastro', 'em', 300), q('dias', 'd', 14), q('suporte', 'em', 200), F.getDoc(F.doc(db, 'promo', 'cem')).catch(() => null)]); painel = { cem: c ? c.data()?.n || 0 : null, gente: g.docs.filter(d => !d.data().menor).map(d => ({ id: d.id, em: quando(d.data().em) })), dias: new Map(s.docs.map(d => [d.data().d, d.data()])), msgs: dados(m) }; vistoG = vistoAte(); marca('lc_gente_' + user.uid, Math.max(vistoG, painel.gente[0]?.em || 0)); limparAvisos() } // a data de nascimento não é guardada nem mostrada aqui
  catch (e) { if (e.code != 'permission-denied') throw e; erro = T('O painel precisa das regras novas do servidor.') }
});
const resolvido = m => tentar(async () => { await F.deleteDoc(F.doc(db, 'suporte', m.id)); painel.msgs = painel.msgs.filter(x => x != m) });
function telaPainel() {
  const it = [cab(T('Painel do criador'), T('Só você vê'), voltar(() => ir('config')))]; if (!souCriador()) return it; if (!painel) return erro ? it : [...it, p(T('Carregando…'))];
  const { gente } = painel, ehTeste = m => String(m.texto).startsWith(TESTE), msgs = painel.msgs.filter(m => !ehTeste(m)), testa = [...new Set(painel.msgs.filter(ehTeste).map(m => m.texto.slice(TESTE.length).trim().toLowerCase()).filter(x => /^[^\s,;<>]+@[^\s,;<>]+\.[^\s,;<>]+$/.test(x)))], novos = new Map(); for (const g of gente) { const d = dia8(g.em); novos.set(d, (novos.get(d) || 0) + 1) }
  const ds = [...Array(14)].map((_, i) => { const ms = Date.now() - (13 - i) * 864e5, d = dia8(ms), x = painel.dias.get(d); return { d, ms, e: x?.e || 0, u: x?.u || 0, n: novos.get(d) || 0 } }), at = ds.find(x => x.d == painelD) || ds[13], hj = ds[13];
  const curto = ms => new Date(ms - 108e5).toLocaleDateString(LOC, { day: 'numeric', month: 'short', timeZone: 'UTC' }), num = n => n.toLocaleString(LOC);
  const graf = (t, c) => { const max = Math.max(1, ...ds.map(x => x[c])); return el('div', { className: 'graf' }, el('div', { className: 'gtit' }, el('b', { textContent: t }), el('span', { textContent: `${at == hj ? T('Hoje') : curto(at.ms)}: ${num(at[c])}` })), el('div', { className: 'barras' }, ...ds.map(x => { const b = el('button', { id: 'g' + c + x.d, title: `${curto(x.ms)}: ${num(x[c])}`, ariaLabel: `${t}, ${curto(x.ms)}: ${num(x[c])}`, onclick: () => { painelD = x.d; pintar() } }, el('i')); b.setAttribute('aria-pressed', x == at); b.firstChild.style.height = x[c] ? Math.max(4, x[c] / max * 100) + '%' : '2px'; if (!x[c]) b.className = 'zero'; return b })), el('div', { className: 'geixo' }, el('small', { textContent: curto(ds[0].ms) }), el('small', { textContent: T`máximo ${num(max)}` }), el('small', { textContent: T('Hoje') }))) };
  const tot = gente.length + (gente.length >= 300 ? '+' : ''), cel = (tag, l) => el('tr', {}, ...l.map(x => el(tag, { textContent: x })));
  return [...it, el('div', { className: 'nums' }, ...[[tot, T('pessoas no total')], [hj.n, T('novas hoje')], [hj.u, T('usaram hoje')]].map(([n, t]) => el('div', {}, el('b', { textContent: n }), el('small', { textContent: t })))),
    opcao('pdar', T('Dar estrela'), T('De presente, para quem você escolher'), () => irDar(null), 'presente'), ...blocoDen(), graf(T('Entradas por dia'), 'e'), graf(T('Usuários únicos por dia'), 'u'), graf(T('Novos cadastros por dia'), 'n'),
    el('small', { textContent: T('Toque em uma barra para ver o dia. Uma entrada é abrir o app ou voltar depois de 30 minutos.') }),
    el('details', {}, el('summary', { textContent: T('Ver em tabela') }), el('table', { className: 'tab' }, cel('th', [T('Dia'), T('Entradas'), T('Únicos'), T('Novos')]), ...[...ds].reverse().map(x => cel('td', [curto(x.ms), num(x.e), num(x.u), num(x.n)])))),
    ...painel.cem == null ? [] : [p(T`Presente dos 100 primeiros: ${painel.cem} já pegaram, restam ${100 - painel.cem}.`)],
    h3L(T('Quem entrou')), ...gente.slice(0, painelQ).map(g => { verPerfil(g.id); const q = perfis.get(g.id); return el('button', { id: 'pq' + g.id, className: 'linha', onclick: () => { if (g.id == user.uid) return ir('eu'); abrir(g.id) } }, foto(q || { nome: '?' }), el('span', {}, el('b', { textContent: g.id == user.uid ? T('Você') : q?.nome || T('Ainda sem nome') }, ...g.em > vistoG && g.id != user.uid ? [el('i', { className: 'novo', textContent: T('novo') })] : []), el('small', { textContent: T('Entrou em ') + new Date(g.em).toLocaleString(LOC, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }))) }),
    ...gente.length > painelQ ? [botao('pmais', T('Ver mais'), () => { painelQ += 20; pintar() }, 'sec')] : [],
    ...testa.length ? [h3L(T('Testadores da Play Store')), p(T`${testa.length} de 12 pessoas`), el('textarea', { id: 'ptesta', className: 'txt', readOnly: true, rows: 4, ariaLabel: T('E-mails dos testadores'), value: testa.join(', '), onclick: e => e.target.select() }), botao('pcopia', copiouT ? T('Copiado') : T('Copiar e-mails'), async () => { try { await navigator.clipboard.writeText(testa.join(', ')) } catch { document.getElementById('ptesta').select(); document.execCommand('copy') } copiouT = true; pintar() }, 'sec')] : [],
    ...boas ? [h3L(T('Mensagem de boas-vindas')), p(T('Quem chega recebe em Conversas e pode responder para você, sem pedir amizade.'), 'dica'), el('textarea', { id: 'pboas', className: 'txt', rows: 4, maxLength: 400, ariaLabel: T('Mensagem de boas-vindas'), value: rascB ?? boas.texto, oninput: e => { rascB = e.target.value } }), botao('pboass', T('Salvar mensagem'), unica(async () => { const t = junta($('pboas').value); if (t.length < 2) { erro = T('Escreva a mensagem.'); return } await salvarBoas(t.slice(0, 400)); rascB = null }), 'sec')] : [],
    h3L(T('Mensagens do suporte')), ...msgs.length ? msgs.map(m => el('div', { className: 'recsup' }, el('b', { textContent: m.nome }), el('small', { textContent: ha(quando(m.em)) }), el('p', { textContent: m.texto }), botao('sr' + m.id, certeza == 'sr' + m.id ? T('Toque de novo para apagar') : T('Resolvido'), confirmar('sr' + m.id, resolvido(m)), 'sec'))) : [p(T('Nenhuma mensagem.'))], botao('patual', T('Atualizar'), abrirPainel, 'sec')];
}
// Área do criador: aprovar e pausar
async function lerTodas() { const s = await F.getDocs(F.query(F.collection(db, 'lojas'), F.limit(200))); todasL = s.docs.map(limpaLoja).filter(Boolean); pintar() }
const pendentes = () => (todasL || []).filter(l => l.status == 'pendente');
const irAprovar = tentar(async () => { ir('aprovar'); await lerTodas(); for (const l of pendentes()) if (!docsL.has(l.id)) docsL.set(l.id, (await F.getDoc(F.doc(db, 'lojasdoc', l.id))).data()?.doc || '') });
const decidir = (l, status, ate) => unica(async () => { await F.updateDoc(F.doc(db, 'lojas', l.id), { status, ate: new Date(ate) }); await lerTodas(); await carregarLojas(true) });
const h3L = t => el('h3', { textContent: t });
const TELAS = {
  denunciar: () => {
    const o = den; if (!o) return [cab(T('Denunciar'))];
    if (o.feito) return [cab(T('Denúncia enviada'), T('Obrigado. Vamos analisar.')), ...o.x?.denuncias ? [p(T('Você não verá mais isso.'))] : [], ...['ameaca', 'menor'].includes(o.motivo) ? [p(T('Perigo agora? Ligue 190. Criança em risco: Disque 100.'))] : [], ...o.de && o.de != user.uid && amizades.get(o.de)?.status != 'bloqueada' ? [botao('dnbl', certeza == 'dnbl' ? T('Toque de novo para bloquear') : T`Bloquear ${o.quem}`, confirmar('dnbl', bloquear(o.de)), 'per')] : [], botao('dnok', T('Pronto'), () => (o.depois || o.sai)())];
    return [cab(T('Denunciar'), `${TIPOSD[o.tipo]}${o.quem ? ' · ' + o.quem : ''}`, voltar(o.sai)), el('div', { className: 'bloco grade motivos' }, ...Object.entries(MOTIVOS).map(([k, [t, ic]]) => { const b = opcao('dm' + k, t, '', () => { o.motivo = k; k == 'outro' ? pintar() : enviarDen() }, ic); b.setAttribute('aria-pressed', o.motivo == k); return b })),
      ...o.motivo == 'outro' ? [el('textarea', { id: 'dobs', className: 'txt', rows: 2, maxLength: 300, placeholder: T('O que aconteceu?'), ariaLabel: T('O que aconteceu?'), value: o.obs, oninput: e => { o.obs = e.target.value } }), botao('denvia', T('Enviar denúncia'), enviarDen, enviando ? 'pri espera' : 'pri')] : [p(T('Quem você denuncia não fica sabendo.'), 'dica')]];
  },
  grupo: () => [cab(T('Aqui juntos'), conta(grupoA.length, T('pessoa'), T('pessoas'))), ...grupoA.map(k => k.startsWith('ia:') ? linhaIA(k.slice(3)) : linhaPessoa(k))],
  busca: () => {
    if (assuntoB) return telaAssunto(assuntoB); const temas = Object.entries(ASSUNTOS);
    const b = junta(buscaG); procurarNome(b); const g = b.length > 1 ? acharGente(b) : [], f = el('form', { onsubmit: e => { e.preventDefault(); if (junta(buscaG)) irLugar(junta(buscaG)) } }, el('input', { id: 'gbusca', className: 'txt', type: 'search', maxLength: 150, autocomplete: 'off', enterKeyHint: 'search', ariaLabel: T('Buscar pessoas ou lugares'), placeholder: T('Nome, lugar ou assunto'), value: buscaG, oninput: e => { buscaG = e.target.value; pintar() } }));
    return [cab(T('Buscar')), f, ...b.length > 2 ? temas.filter(([, a]) => semAcento(a[1]).startsWith(semAcento(b)) || a[4].test(semAcento(b))).map(([k, a]) => opcao('at' + k, a[0] + ' ' + a[1], T('Pessoas, Drops, lojas e comunidades'), () => irAssunto(k))) : [], ...b ? [opcao('blug', T`Buscar “${b}” no mapa`, T('Endereço, loja, restaurante…'), () => irLugar(b))] : [el('div', { className: 'bloco grade assuntos' }, ...temas.map(([k, a]) => el('button', { id: 'at' + k, className: 'linha opcao', onclick: () => irAssunto(k) }, el('i', { className: 'ico emo', textContent: a[0], ariaHidden: 'true' }), el('span', {}, el('b', { textContent: a[1] })))))], ...g.length ? [el('h3', { textContent: T('Pessoas') }), ...g] : b.length > 1 ? [p(procurandoN(b) ? T('Procurando pessoas…') : T('Ninguém com esse nome. Mande seu link para a pessoa e ela já abre no seu perfil.')), ...procurandoN(b) || !user ? [] : [botaoChamar()]] : []];
  },
  qr: () => [cab(T('Meu QR'), T('Peça para a pessoa apontar a câmera do celular.'), voltar(() => ir('amigos'))),
    el('div', { className: 'qr' }, foto(euFoto(), 'g'), el('b', { textContent: perfil.nome }), (q => { if (qrM?.d) q.innerHTML = `<svg viewBox="-3 -3 ${qrM.n + 6} ${qrM.n + 6}" role="img" shape-rendering="crispEdges"><path fill="#101113" d="${qrM.d}"/></svg>`; return q })(el('div', { id: 'qrimg', ariaLabel: T('QR do seu convite') }))),
    p(T('O código abre seu perfil, e a pessoa toca em "Pedir amizade".')), botaoChamar()],
  dica: () => {
    const d = rascD; if (!d) return [cab(T('Dica'))]; const v = voltar(() => { const x = d.ponto; rascD = null; irLugar(x.nome, d.q, x) });
    return [cab(T('Vale a pena?'), d.ponto.nome, v), el('div', { className: 'dois', role: 'group', ariaLabel: T('Vale a pena?') }, ...[['sim', T('👍 Vale a pena')], ['nao', T('👎 Não vale')]].map(([k, t]) => { const b = botao('di' + k, t, () => { d.vale = k; pintar() }, 'esc'); b.setAttribute('aria-pressed', d.vale == k); return b })),
      ...d.vendo ? [p(T('Conferindo a foto…'))] : d.foto ? [el('div', { className: 'previa' }, quadro(d.foto.url, d.foto.r, T('Sua foto')), redondo(SVG_X, 'dftira', T('Tirar a foto'), () => { d.foto = null; pintar() }))] : [el('label', { className: 'bt clara escolhe' }, camera(), T('Escolher foto'), el('input', { id: 'dfoto', type: 'file', accept: 'image/*', ariaLabel: T('Escolher foto'), onchange: e => escolherFoto(e.target.files[0], d) }))],
      el('textarea', { id: 'dtxt', className: 'txt', maxLength: 140, rows: 2, placeholder: T('Conte em uma frase (opcional)'), ariaLabel: T('Sua dica'), value: d.texto, oninput: e => { d.texto = e.target.value } }),
      botao('dpub', T('Publicar dica'), publicarDica, enviando ? 'pri espera' : 'pri'), p(T('Todos veem a dica no lugar, com seu nome. Ela some em 24 horas.'), 'dica')];
  },
  lugar: () => [cab(lugarG.nome, lugarG.ponto ? TIPOS_MAPA[lugarG.ponto.tipo][0] : ''), ...lugarG.ponto ? [...blocoTopo(lugarG.ponto), ...temFoi(lugarG.ponto) ? blocoFoi(lugarG.ponto) : []] : [], el('iframe', { className: 'google', src: linkGoogle(lugarG.q, true, lugarG.ll, lugarG.ponto ? 17 : 15), title: 'Google Maps: ' + lugarG.nome, loading: 'eager', allow: '', referrerPolicy: 'no-referrer-when-downgrade' }), el('a', { className: 'bt', href: linkGoogle(lugarG.q, false, lugarG.ll), target: '_blank', rel: 'noopener', textContent: lugarG.ponto ? T('Fotos, horários e avaliações') : T('Abrir no Google Maps') }), ...lugarG.ponto ? [aquiG(lugarG.ponto), ...temFoi(lugarG.ponto) ? [] : blocoFoi(lugarG.ponto), ...blocoDicas(lugarG.ponto), ...blocoPref(lugarG.ponto)] : [botao('gnova', T('Buscar outro'), () => ir('busca'), 'sec')]],
  entrar: () => vitrine() ? telaVitrine() : DENTRO ? telaDentro() : voltouS ? [h(T('Pronto')), p(T('Agora volte para o LiveCity no seu celular. O resultado aparece lá.')), botao('ventrar', T('Entrar por aqui'), entrar, 'sec')] : [h(T('Veja quem está por perto')), p(T('Entre para ver pessoas no mapa e fazer amigos com um toque. Na entrada você escolhe quem pode ver você.')), ...faixaCem(), botao('ventrar', T('Entrar com Google'), entrar), botao('vjogo', T('🌎 Jogar Onde fica?'), jogar, 'sec'), ...linkApp(), textos(T('Ao entrar, você aceita os '))],
  // no iPhone, a explicação leva sempre à pergunta do sistema: a Apple não aceita botão de adiar aqui
  gpsaviso: () => [IOS ? el('div', { className: 'cab' }, h(T('Sua localização no LiveCity'))) : cab(T('Sua localização no LiveCity')), p(T('O LiveCity usa sua localização para mostrar você às pessoas que você escolheu, avisar a família no SOS e achar seu celular, mesmo com o app fechado ou sem uso.')), p(IOS ? T('O iPhone mostra quando ela está em uso. Você desliga quando quiser, escolhendo Invisível.') : T('Um aviso fixo do celular mostra quando ela está ligada. Você desliga quando quiser, escolhendo Invisível.')), botao('gpsim', T('Continuar'), () => { guarda.set('lc_gpsok', '1'); gps(); ir('') }), ...IOS ? [] : [botao('gpnao', T('Agora não'), async () => { await mudar('nada')(); ir('') }, 'sec')]],
  semgps: () => {
    const a = navigator.userAgent, passos = semGps == 'sinal' ? [T('Ligue a localização do celular ou do computador.'), T('Se estiver em lugar fechado, chegue perto de uma janela.')]
      : /iPhone|iPad/.test(a) ? [T('Abra os Ajustes do iPhone.'), T('Entre em Privacidade e Segurança e depois em Serviços de Localização.'), T('Toque no navegador que você usa e escolha Durante o Uso.')]
      : /Android/.test(a) ? [T('Toque no ícone à esquerda do endereço do site, no alto da tela.'), T('Toque em Permissões e depois em Localização.'), T('Escolha Permitir. A localização do celular também precisa estar ligada.')]
      : [T('Clique no ícone à esquerda do endereço do site.'), T('Ligue a opção Localização.')];
    return [cab(semGps == 'sinal' ? T('Sem sinal de localização') : T('Localização bloqueada')), p(T('Sem ela, o mapa não abre onde você está e seus amigos não veem você.')), el('ol', { className: 'passos' }, ...passos.map(t => el('li', { textContent: t }))), botao('gpsde', T('Já liguei'), liguei), botao('gpsdepois', T('Agora não'), () => ir(''), 'sec')];
  },
  gpsnegado: () => [cab(T('Localização desligada')), p(T('Nos ajustes do celular, permita a localização para o LiveCity e volte para o app.')), botao('gpajuste', T('Abrir ajustes'), ajustes)],
  ver: () => [cab(T('Quem me vê?')), ...[['nada', T('Invisível'), T('Ninguém vê você'), 'invisivel'], ...filtro === undefined ? [] : [['familia', T('Visível para família'), comLaco().length ? T`Quem tem laço com você: ${comLaco().length}` : T('Quem tem laço com você'), 'coracao']], ['amigos', T('Visível para família e amigos'), T('Eles veem o ponto exato'), 'grupo'], ['todos', T('Visível para todos'), soArea() ? T('Amigos veem o ponto exato; os outros, cerca de 1 km') : T('Qualquer pessoa vê seu ponto exato, até em casa'), 'mundo']].map(([m, t, d, ic]) => {
    const b = el('button', { id: 'm' + m, className: 'opc', onclick: async () => { if (m == 'familia') return visFamilia(); if (m == 'todos') { guarda.set('lc_todos', user.uid); guarda.set('lc_ult', user.uid) } if (m == 'amigos') await tentar(semFiltro)(); if (erro) return; await mudar(m)(); if (!erro && tela == 'ver') ir('') } }, el('b', { className: 'icv' }, el('span', { innerHTML: icone(ic).innerHTML }), t), el('small', { textContent: d }), el('i')); b.setAttribute('aria-pressed', modoVe() == m); return b
  }), ...filtro === undefined || !amigos().length ? [] : [botao('mcustom', modoVe() == 'custom' ? T`Personalizado: ${amigos().filter(deixaVer).length} de ${amigos().length} amigos` : T('Escolher pessoa por pessoa'), irFiltro, 'sec')], el('h3', { textContent: T('Em "Todos", as outras pessoas veem') }), chips([[0, T('Ponto exato')], [1, T('Cerca de 1 km')]], soArea() ? 1 : 0, mudarArea, 'ar'),
    ...modo == 'nada' ? [] : [el('h3', { textContent: T('Por quanto tempo?') }), chips([[0, T('Sem prazo')], [1, T('1 hora')], ['dia', T('Até o fim do dia')]], meuA().ate ? meuA().prazo : 0, mudarPrazo, 'pz'), ...meuA().ate ? [p(T`Às ${horaCurta(meuA().ate)} você fica Invisível.`)] : []],
    ...FIXOS.flatMap(([k]) => meus()[k] ? [el('h3', { textContent: k == 'casa' ? T('Quando estou em casa') : T('Quando estou no trabalho') }), chips([[0, T('Mostrar')], [1, T('Só amigos veem')], [2, T('Esconder')]], meuA().some[k] || 0, v => () => { meuA().some[k] = v; guardarA(); republicar() }, 'sm' + k)] : []),
    ...meus().casa ? [] : [botao('vmarca', T('Marcar minha casa para poder esconder'), () => ir('lugares'), 'sec')], p(T('Quando sua posição para de atualizar, a última continua no mapa. Para sumir, escolha Invisível.'))],
  semlaco: () => [cab(T('Marque sua família'), T('Abra o perfil, toque em Laço e espere a pessoa aceitar.'), voltar(() => ir('ver'))), ...amigos().length ? amigos().map(linhaPessoa) : [p(T('Primeiro faça uma amizade. Depois vocês marcam o laço.'))]],
  quemve: () => {
    if (!rascV) return [cab(T('Personalizado'), '', voltar(() => ir('ver')))]; const v = rascV, am = amigos().sort((a, b) => nomeDe(a).localeCompare(nomeDe(b))), n = am.filter(u => v.ve.has(u)).length;
    if (!am.length) return [cab(T('Personalizado'), '', voltar(() => ir('ver'))), p(T('Quando você tiver amigos, escolhe aqui quem vê você.'))];
    return [cab(T('Personalizado'), T`${n} de ${am.length} amigos veem você`, voltar(() => ir('ver'))),
      ...am.map(u => el('label', { className: 'chave qv' }, foto(quemE(u)), el('span', { textContent: nomeDe(u) }), el('input', { type: 'checkbox', id: 'qv' + u, checked: v.ve.has(u), onchange: e => { e.target.checked ? v.ve.add(u) : v.ve.delete(u); erro = ''; pintar() } }))),
      ...am.length > 3 ? [botao('qvtodos', n == am.length ? T('Desmarcar todos') : T('Marcar todos'), () => { v.ve = new Set(n == am.length ? [] : am); pintar() }, 'sec')] : [],
      el('label', { className: 'chave' }, T('Novos amigos também me veem'), el('input', { type: 'checkbox', id: 'qvnovos', checked: v.novos, onchange: e => { v.novos = e.target.checked; pintar() } })),
      p(T('Quem fica de fora não vê sua posição nem seus movimentos, e não recebe aviso. Vocês continuam amigos.')), p(T('Se você ligar o SOS, ele chega mesmo a quem está de fora.')),
      botao('qvsalva', T('Salvar'), salvarFiltro, enviando ? 'pri espera' : 'pri')];
  },
  status: () => {
    rascSt ??= statusAgora(); const it = [cab(T('Seu status'), T('Aparece em cima da sua foto por 4 horas.')), el('input', { id: 'sttxt', className: 'txt', maxLength: 40, autocomplete: 'off', placeholder: T('O que você está fazendo?'), ariaLabel: T('Seu status'), value: rascSt, oninput: e => { rascSt = e.target.value } })];
    it.push(el('div', { className: 'partes' }, ...STATUS.map((t, i) => botao('st' + i, TD(t), porStatus(t), 'esc'))), botao('stok', T('Mostrar'), () => porStatus(rascSt)()));
    if (statusAgora()) it.push(botao('sttira', T('Tirar status'), porStatus(''), 'sec')); return it;
  },
  medalhas: () => {
    const g = ganhas(), n = Object.keys(g).length;
    return [cab(T('Medalhas'), T`${n} de ${MEDALHAS.length}`),
      el('div', { className: 'broches' }, ...MEDALHAS.map(([id, nome, como, meta, f, cor, ic]) => el('div', {}, broche(cor, ic, g[id]), el('b', { textContent: nome }), el('small', { textContent: g[id] ? T('Ganha em ') + dia(g[id]) : `${como}${meta > 1 ? T` (${Math.min(f(), meta)} de ${meta})` : ''}` })))), p(T('As medalhas ficam neste aparelho.'))];
  },
  ranking: () => {
    lerRanking(); const it = [cab(T('Mais visitados do bairro'), T('Pelos check-ins de quem mora e passa por aqui'))];
    if (!minha) it.push(p(T('Ligue a localização para ver os lugares perto de você.')), botao('kgps', T('Ligar localização'), () => { gps(); pintar() })); else if (rankNao) it.push(p(T('Não consegui carregar agora. Tente mais tarde.'))); else if (!ranking) it.push(p(T('Carregando…')));
    else if (!ranking.length) it.push(p(T('Nenhum lugar ainda. Faça check-in e comece a lista do seu bairro.')), botao('kcheck', T('Fazer check-in'), () => ir('lugares')));
    else it.push(...ranking.slice(0, 20).map((x, i) => el('button', { id: 'k' + x.id, className: 'linha', onclick: () => { ir(''); livre = true; mapa.setView([x.lat, x.lng], 18, { animate: false }); irLugar(x.nome, `${x.lat},${x.lng}`, x) } }, el('i', { className: 'npasso', textContent: i + 1 }), el('span', {}, el('b', { textContent: x.nome }), el('small', { textContent: `${nomeTipo(x.tipo)} · ${mostraDist(dist(x, minha))}` })), el('small', { textContent: conta(x.n, T('visita'), T('visitas')) }))));
    it.push(el('label', { className: 'chave' }, T('Contar meus check-ins'), el('input', { type: 'checkbox', id: 'kliga', checked: ranqueia(), onchange: e => ligarRank(e.target.checked) })), p(T('Só o número de visitas aparece, nunca quem foi. Casa, trabalho, saúde, igreja e escola não entram.'))); return it;
  },
  chegar: () => {
    const t = indo();
    if (t) {
      const tarde = Date.now() > t.ate, casa = t.para == 'casa', nomes = t.quem.map(nomeDe).join(', ');
      return [cab(tarde ? T('Você já chegou?') : casa ? T('Indo para casa') : T('A caminho')), p(casa && meus().casa ? NATIVO ? T`Quando você chegar, ${nomes} recebe o aviso sozinho.` : T`Quando você chegar com o LiveCity aberto, ${nomes} recebe o aviso.` : T`Ao chegar, toque no botão para avisar ${nomes}.`),
        botao('ycheguei', enviando ? T('Enviando…') : T('Já cheguei'), terminarIda(true)), ...tarde ? [botao('ymais', T('Ainda não'), () => { t.ate = Date.now() + 18e5; guardarIda(t); ir('') }, 'sec'), botao('ysos', T('Preciso de ajuda'), irSos, 'per')] : [botao('ycanc', T('Cancelar'), terminarIda(false), 'sec')]];
    }
    const it = [cab(T('Avisar que cheguei'), T('Toque ao sair. Quando você chegar, sua família fica sabendo.'))], am = [...new Set([...familia(), ...amigos()])];
    if (!am.length) return [...it, p(T('Primeiro, adicione um amigo ou alguém da família.')), botao('yg', T('Achar pessoas'), () => ir('gente'))];
    rascY ??= { quem: quemIda(), abre: false }; const y = rascY, vazio = !y.quem.length;
    if (y.abre || vazio) return [cab(T('Quem recebe o aviso?'), T('Até 5 pessoas')), ...am.slice(0, 30).map(u => el('label', { className: 'chave opcao' }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) })), el('input', { type: 'checkbox', id: 'yq' + u, checked: y.quem.includes(u), disabled: !y.quem.includes(u) && y.quem.length > 4, onchange: e => { y.abre = true; y.quem = e.target.checked ? [...y.quem, u] : y.quem.filter(x => x != u); pintar() } }))), el('div', { className: 'fim' }, botao('ypronto', T('Pronto'), () => { if (!y.quem.length) { erro = T('Escolha quem vai receber o aviso.'); return pintar() } y.abre = false; erro = ''; guarda.set('lc_quemida_' + user.uid, JSON.stringify(y.quem)); pintar() }))];
    return [...it, el('div', { className: 'bloco' }, opcao('yquem', y.quem.map(nomeDe).join(', '), T('Quem recebe. Toque para mudar'), () => { y.abre = true; pintar() }, 'grupo')),
      botao('yvai', enviando ? T('Enviando…') : T('Estou indo para casa'), comecarIda('casa')), botao('youtro', T('Vou para outro lugar'), comecarIda('outro'), 'sec')];
  },
  faisca: () => {
    const n = fogo(), feito = carteira?.fqd == hoje(), ate = Math.ceil(Math.max(n, 1) / 3) * 3;
    return [cab(T('Faísca')), el('div', { className: 'festa' }, el('i', { className: 'fogao', innerHTML: CHAMA }), h(n == 1 ? T('1 dia seguido') : T`${n} dias seguidos`), p(n ? textoF(n) : T('Abra o LiveCity todos os dias para acender.'))),
      el('div', { className: 'fdias' }, ...[ate - 2, ate - 1, ate].map(d => el('div', { className: d <= n ? 'ok' : '' }, d % 3 ? el('i', { innerHTML: CHAMA }) : el('i', { className: 'gema' }), el('small', { textContent: T`Dia ${d}` })))),
      p(feito ? T('Hoje já contou. Volte amanhã para não apagar.') : T('Se ficar um dia sem abrir, a faísca apaga e a contagem recomeça.'))];
  },
  descoberto: () => {
    const n = descobertos().size, am = amigos().map(u => [u, exatos.get(u)?.q || 0]).filter(([, q]) => q), l = [['', n], ...am].sort((a, b) => b[1] - a[1]);
    return [cab(T('Mapa descoberto'), T('Por onde você passa com o LiveCity aberto, o mapa ganha cor.')), el('p', { className: 'numerao' }, el('b', { textContent: n.toLocaleString(LOC) }), n == 1 ? T(' pedaço de 100 m descoberto') : T(' pedaços de 100 m descobertos')),
      el('label', { className: 'chave' }, T('Mostrar no mapa'), el('input', { type: 'checkbox', id: 'dnevoa', checked: !!nevoaLigada(), onchange: e => { guarda.set('lc_nevoa', e.target.checked ? user.uid : null); desenharNevoa(); pintar() } })),
      ...am.length ? [el('h3', { textContent: T('Você e seus amigos') }), ...l.map(([u, q], i) => el('div', { className: 'linha' }, el('b', { textContent: EN ? '#' + (i + 1) : i + 1 + 'º' }), foto(u ? quemE(u) : euFoto()), el('span', {}, el('b', { textContent: u ? nomeDe(u) : T('Você') })), el('small', { textContent: q.toLocaleString(LOC) })))] : [],
      p(T('Os lugares ficam só neste aparelho. Amigos veem apenas a quantidade.'))];
  },
  eu: () => {
    const novo = !temNome(), preso = !novo && nomePreso(); rasc ??= { ...perfil, frase: minhaFrase(), nome: perfil.nome || (user.displayName || '').split(' ')[0].slice(0, 16) };
    const q = { nome: rasc.nome, cor: rasc.cor, foto: minhaFoto(rasc), disc: disc?.cor, uid: user.uid }, temFoto = FOTO.test(user.photoURL || '');
    const it = [novo ? el('div', { className: 'cab' }, foto(q, 'g'), el('div', {}, h(T('Crie seu perfil')), p(T('É assim que as pessoas vão ver você.')))) : cab(perfil.nome, minhaFrase() || T('Seu perfil'), foto(q, 'g'), engrenagem()),
      el('label', {}, T('Nome ou apelido'), el('input', { id: 'nome', maxLength: 16, autocomplete: 'off', value: preso ? perfil.nome : rasc.nome, disabled: !!preso, oninput: e => { rasc.nome = e.target.value; if (certeza == 'nome') { certeza = null; pintar() } else viuEu() } }))];
    if (!novo && (preso || certeza == 'nome')) it.push(p(preso ? T`Muda de novo em ${new Date(preso).toLocaleDateString(LOC)}` : perfilPub?.nomeEm ? T('Se mudar o nome, só poderá mudar de novo depois de 30 dias.') : T('Você pode mudar o nome 1 vez. Depois, só a cada 30 dias.'), 'dica'));
    if (!novo) it.push(el('label', {}, T('Sua frase'), el('input', { id: 'frase', className: 'txt', maxLength: 100, autocomplete: 'off', placeholder: T('Ex.: Sempre por aí'), value: rasc.frase, oninput: e => { rasc.frase = e.target.value; viuEu() } })));
    const temAv = !!ler(rasc.avatar), avatar = () => { avEd ??= ler(rasc.avatar) || sortear(tenho); avParte = 'pele'; tela = 'avatar'; pintar() }, liga = (id, ic, t, on, fn) => el('label', { className: 'chave opcao' }, Object.assign(icone(ic), { className: 'ico' }), el('span', {}, el('b', { textContent: t })), el('input', { type: 'checkbox', id, checked: on, onchange: fn }));
    const cores = q.foto ? [] : [el('div', { className: 'cores', role: 'group', ariaLabel: T('Cor') }, ...CORES.map((c, i) => { const b = el('button', { id: 'cor' + i, ariaLabel: T('Cor ') + (i + 1), onclick: () => { rasc.cor = c; pintar() } }); b.style.background = c; b.setAttribute('aria-pressed', c == rasc.cor); return b }))];
    const usaF = e => { rasc.foto = e.target.checked; if (rasc.foto) rasc.usaAv = false; pintar() }, usaA = e => { rasc.usaAv = e.target.checked; pintar() }, bloco = (...l) => el('div', { className: 'bloco grade' }, ...l);
    const salva = botao('salvar', novo ? T('Continuar') : certeza == 'nome' ? T('Toque de novo para mudar o nome') : T('Salvar'), () => {
      const n = preso ? perfil.nome : rasc.nome.trim().slice(0, 16); const fr = junta(rasc.frase || ''); erro = n ? reprova(n) || reprova(fr) : T('Escreva um nome ou apelido.'); if (erro) return pintar();
      if (!novo && n != perfil.nome && certeza != 'nome') { certeza = 'nome'; return pintar() } certeza = null;
      guardaPerfil({ ...rasc, nome: n, frase: novo ? perfil.frase : fr }); ir(novo ? 'comeca' : '')
    });
    if (novo) it.push(botao('bavatar', temAv ? T('Mudar avatar') : T('Criar meu avatar'), avatar, 'sec'), ...temAv ? [el('label', { className: 'chave' }, T('Usar meu avatar'), el('input', { type: 'checkbox', id: 'usaav', checked: !!rasc.usaAv, onchange: usaA }))] : [], ...temFoto ? [el('label', { className: 'chave' }, T('Usar minha foto do Google'), el('input', { type: 'checkbox', id: 'usafoto', checked: rasc.foto && !rasc.usaAv, onchange: usaF }))] : [], ...cores, salva);
    else {
      it.push(el('div', { className: 'numeros' }, ...[['namigos', amigos().length, T('amigo'), T('amigos'), 'amigos'], ['ncoms', (minhasC || []).length, T('comunidade'), T('comunidades'), 'comunidades'], ['nposts', (meusP || []).length, T('publicação'), T('publicações'), 'mural']].map(([id, n, a, b, t]) => el('button', { id, onclick: () => ir(t) }, el('b', { textContent: n }), el('small', { textContent: n == 1 ? a : b })))));
      it.push(h3L(T('Seu perfil')), bloco(opcao('oprevia', T('Ver perfil'), T('Como os outros veem você'), () => ir('previa'), 'olho'), opcao('ostatus', T('Meu status'), statusAgora() || T('Diga o que está fazendo'), () => { rascSt = null; ir('status') }, 'conversa'), ...sobre !== undefined ? [opcao('osobre', T('Sobre mim'), feitosSo(sobre) ? T`${feitosSo(sobre)} de ${TOTAL_SO} preenchidos` : T('Interesses, signo, pets e mais'), () => { rascSo = null; ir('sobre') }, 'papel')] : [],
        opcao('vredes', T('Redes sociais'), redes ? T('Editar redes sociais') : T('Adicionar redes sociais'), () => ir('redes'), 'rede'), ...discLido ? [opcao('vdisc', T('Teste DISC'), disc ? T`Sua cor: ${TIPOS[disc.cor].nome}` : T('Descobrir minha cor'), () => ir('disc'), 'paleta')] : []));
      it.push(h3L(T('Sua foto')), bloco(opcao('bavatar', temAv ? T('Mudar avatar') : T('Criar meu avatar'), '', avatar, 'rosto'), ...temAv ? [liga('usaav', 'pessoa', T('Usar meu avatar'), !!rasc.usaAv, usaA)] : [], ...temFoto ? [liga('usafoto', 'foto', T('Usar minha foto do Google'), rasc.foto && !rasc.usaAv, usaF)] : []), ...cores);
      it.push(h3L(T('Conquistas e lugares')), bloco(...carteira?.fqd ? [opcao('ofaisca', T('Faísca'), conta(fogo(), T('dia seguido'), T('dias seguidos')), () => ir('faisca'), 'chama')] : [], opcao('omed', T('Medalhas'), T`${Object.keys(ganhas()).length} de ${MEDALHAS.length}`, () => ir('medalhas'), 'medalha'), opcao('odesc', T('Descobertas'), conta(descobertos().size, T('pedaço'), T('pedaços')), () => ir('descoberto'), 'mapa'), opcao('vlug', T('Meus lugares'), T('Guardados só neste aparelho'), () => ir('meuslug'), 'casa')));
      const fim = el('div', { className: 'fim', id: 'fimeu' }, salva); fim.hidden = !mudouEu(); it.push(fim); // Salvar só aparece quando há o que salvar
    }
    if (novo) it.push(botao('vsair', T('Sair da conta'), deslogar, 'sec')); return it;
  },
  // Check-in: primeiro o que está por perto, depois os tipos mais comuns. O resto fica em "Meus lugares"
  lugares: () => {
    const m = meus(), it = [cab(T('Onde você está?'))];
    if (!minha) { it.push(p(T('Procurando sua localização…')), ...watch == null ? [botao('lgps', T('Ligar localização'), ligarLug)] : []); return it }
    const l = proximos(150).filter(x => !['casa', 'trabalho'].includes(x.tipo)).slice(0, 5), ja = () => el('small', { className: 'jafoi', textContent: T('✓ Feito') });
    if (l.length) it.push(el('h3', { textContent: T('Perto de você') }), ...l.map((x, i) => el('div', { className: 'linha opcao' }, Object.assign(icone(ICONES[x.tipo] ? x.tipo : 'mapa'), { className: 'ico' }), el('span', {}, el('b', { textContent: TD(x.nome) }), el('small', { textContent: maiusc(`${nomeTipo(x.tipo) == TD(x.nome) ? '' : nomeTipo(x.tipo) + ', '}${x.d < 10 ? T('aqui') : T`a ${mostraDist(x.d)}`}`) })), jaFoi(x) ? ja() : botao('l' + i, 'Check-in', () => { visitar(x)(); feito(x.nome) }, i ? 'sec' : 'pri'))));
    else if (m.ligado) it.push(p(buscando ? T('Procurando lugares por perto…') : Date.now() < semBusca ? T('A busca de lugares falhou. Tentamos de novo em 1 minuto.') : T('Nenhum mercado, academia ou shopping conhecido por perto.')));
    const cartao = (id, ic, t, sub, fn, on) => { const b = el('button', { id, className: 'quadro', onclick: fn }, icone(ic), el('b', { textContent: t }), ...sub ? [el('small', { textContent: sub })] : []); if (on) b.setAttribute('aria-pressed', 'true'); return b };
    const fixo = (k, op) => { const aqui = m[k] && dist(m[k], minha) < 60, x = { id: k, tipo: k, nome: FIXOS.find(f => f[0] == k)[1] }; return cartao('l' + k, k, TD(op), certeza == k ? m[k] ? T('Mudar para cá?') : T('É aqui? Toque de novo') : aqui ? k == 'trabalho' && !jaFoi(x) ? T('Fazer check-in') : k == 'casa' && virAgora() && !jaFoi(x) ? T('Fazer check-in') : T('Você está aqui') : m[k] ? '' : T('Definir'), aqui ? () => { if (k == 'trabalho' || virAgora()) { visitar(x)(); feito(x.nome) } } : confirmar(k, () => marcar(op)), aqui) };
    it.push(...l.length ? [el('h3', { textContent: T('Ou escolha') })] : [], el('div', { className: 'quadros' }, fixo('casa', 'Casa'), fixo('trabalho', 'Trabalho'), ...[['mercado', 'Mercado'], ['academia', 'Academia'], ['comida', 'Restaurante ou bar']].map(([k, o]) => cartao('lt' + k, k, k == 'comida' ? T('Restaurante') : TD(o), '', () => marcar(o))), cartao('lmarca', 'soma', T('Outro lugar'), '', () => { ir('marcar'); buscaLug = ''; pintar() })));
    it.push(el('div', { className: 'bloco grade' }, ...m.ligado ? [] : [opcao('lliga', T('Achar lugares perto de mim'), T('Envia só a sua região, nunca o ponto exato'), ligarLug, 'lupa')],
      opcao('lrank', T('Mais visitados'), T('Pelos check-ins de verdade'), () => { ir('ranking'); volta = ['lugares', comA, topA, postA, convA] }, 'trofeu'), opcao('lquem', T('Quem vê'), meuC().para == 'nada' ? T('Só você') : maiusc(QUEM[meuC().para]), () => { ir('movimentos'); volta = ['lugares', comA, topA, postA, convA] }, 'olho'), opcao('lmeus', T('Meus lugares'), '', () => { ir('meuslug'); volta = ['lugares', comA, topA, postA, convA] }, 'relogio')));
    return it;
  },
  feito: () => { const c = feitoL?.casa; return [cab(''), el('div', { className: 'festa' }, broche('#12a150', 'M5 12.500l4.500 4.500L19 7.500', 1), h(c ? T('Casa marcada') : T('Check-in feito')), p(c ? T('Quando você estiver aqui, o LiveCity reconhece.') : TD(feitoL?.nome || '')), p(c ? T('Só você vê este ponto.') : meuC().para == 'nada' ? ultV && feitoL?.nome == ultV.nome && meuFoi?.includes(chaveL(ultV)) ? T('Seus amigos veem que você já foi.') : T('Só você vê.') : T`Aparece para ${QUEM[meuC().para]}.`)), ...virada() && M_VIR[3]() ? linhaVir() : [], ...c ? [] : [explorador(), ...ultV && feitoL?.nome == ultV.nome ? blocoTopo(ultV) : []], ...!c && ultV && feitoL?.nome == ultV.nome && chaveL(ultV) && !reprova(ultV.nome) ? ranqueia() ? [botao('frank', T('Ver os mais visitados'), () => ir('ranking'), 'sec')] : guarda.get('lc_rank') ? [] : [botao('fconta', T('Contar nos mais visitados do bairro'), () => { ligarRank(true); contarVisita(ultV).catch(e => console.warn(e)) }, 'sec'), p(T('Só o número de visitas aparece, nunca quem foi.'))] : [],
    ...feitoL?.nome == 'Seu trabalho' && !meus().trabalho?.nome ? [botao('ftrab', T('Dar um nome ao trabalho'), () => ir('meuslug'), 'sec')] : [], botao('fok', T('Voltar ao mapa'), () => ir(''))] },
  meuslug: () => {
    const m = meus(), it = [cab(T('Meus lugares'), T('Guardados só neste aparelho')), explorador()];
    it.push(el('div', { className: 'bloco' }, ...FIXOS.map(([k, , , txt]) => el('div', { className: 'linha opcao' }, Object.assign(icone(k), { className: 'ico' }), el('span', {}, el('b', { textContent: k == 'casa' ? T('Minha casa') : T('Meu trabalho') }), el('small', { textContent: m[k] ? T('Definido') : T('Não definido') })), m[k] ? Object.assign(botao('q' + k, T('Esquecer'), () => { m[k] = null; guardarLug(); pintar() }, 'sec'), { ariaLabel: txt }) : botao('def' + k, T('Definir'), () => ir('lugares'), 'sec')))));
    const mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0); const n = Object.create(null); for (const v of m.visitas) if (v.em >= mes) n[v.tipo] = (n[v.tipo] || 0) + 1;
    if (Object.keys(n).length) it.push(el('h3', { textContent: T('Este mês') }), p(Object.entries(n).sort((a, b) => b[1] - a[1]).map(([t, q]) => `${nomeTipo(t)}: ${q}`).join(' · ')));
    if (m.visitas.length) it.push(el('h3', { textContent: T('Últimas visitas') }), ...m.visitas.slice(0, 5).map(v => el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: TD(v.nome) })), el('small', { textContent: dia(v.em) }))));
    it.push(el('h3', { textContent: T('Prefeito do lugar') }), chaveDisputa(), p(T('Quem vai mais dias a um lugar vira prefeito. Todos veem seu nome e quantos dias você foi. Saúde, igreja, escola, casa e trabalho não entram.')));
    if (disputo()) it.push(...minhasPref().map(q => el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: T('Prefeito: ') + q.lugar }), el('small', { textContent: conta(q.n, T('dia'), T('dias')) + T(' de visita') })))));
    if (m.trabalho) it.push(...blocoTrab(m.trabalho));
    if (m.marcados.length) it.push(el('h3', { textContent: T('Lugares que você marcou') }), ...m.marcados.map(x => el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: TD(x.nome) })), botao('x' + x.id, certeza == x.id ? T('Toque de novo') : T('Esquecer'), confirmar(x.id, () => { m.marcados = m.marcados.filter(y => y != x); guardarLug(); pintar() }), 'sec'))));
    if (m.ligado || m.casa || m.trabalho || m.visitas.length || m.marcados.length) it.push(botao('lapaga', certeza == 'l' ? T('Toque de novo para apagar') : T('Desligar e apagar tudo'), confirmar('l', () => { guarda.set('lc_lugares_' + user.uid, null); guarda.set('lc_mapa', null); lug = mapaLug = null; ir('') }), 'per')); return it;
  },
  conquista: () => [el('div', { className: 'festa' }, medalha(carteira?.conq || 1), h(T('Explorador') + (carteira?.conq > 1 ? ' ' + carteira.conq : '')), p(T`Você conheceu ${META} lugares novos e ganhou 1 rubi.`)), botao('cok', T('Continuar explorando'), () => ir('lugares'))],
  marcar: () => {
    const v = voltar(() => ir('lugares')); if (!minha) return [cab(T('Marcar onde estou'), '', v), p(T('Procurando sua localização…'))];
    const m = meus(), b = junta(buscaLug), op = o => { const k = { Casa: 'casa', Trabalho: 'trabalho' }[o], muda = k && m[k] && dist(m[k], minha) > 60; return botao('mk' + o.replace(/\W/g, '_'), certeza == o ? (EN ? `Move ${k == 'casa' ? 'home' : 'work'} here?` : `Mudar ${k} para cá?`) : TD(o), muda ? confirmar(o, () => marcar(o)) : () => marcar(o), 'esc') };
    return [cab(T('Marcar onde estou'), meuC().para == 'nada' ? T('Fica só neste celular. Ninguém mais vê.') : T`O check-in aparece para ${QUEM[meuC().para]}.`, v), el('input', { id: 'mbusca', className: 'txt', maxLength: 40, autocomplete: 'off', ariaLabel: T('Procurar ou escrever o lugar'), placeholder: T('Procure ou escreva qualquer lugar'), value: buscaLug, oninput: e => { buscaLug = e.target.value; certeza = null; pintar() } }),
      ...b && !existe(b) ? [botao('mlivre', T`Marcar “${b}”`, () => marcar(b))] : [], ...achar(b).flatMap(([g, l]) => [el('h3', { textContent: TD(g) }), el('div', { className: 'partes' }, ...l.map(op))])];
  },
  mural: () => {
    rascP ??= { texto: '', para: 'amigos' }; const it = [cab(T('Mural'))], nv = novidades();
    it.push(el('div', { className: 'compor' + (rascP.aberto || rascP.texto || rascP.foto || rascP.vendo ? ' ab' : '') }, el('textarea', { id: 'ptxt', className: 'txt', maxLength: 300, rows: 2, onfocus: e => { rascP.aberto = true; e.target.parentNode.classList.add('ab') }, placeholder: T`O que está rolando, ${perfil.nome}?`, ariaLabel: T('Escrever publicação'), value: rascP.texto, oninput: e => { rascP.texto = e.target.value } }),
      ...rascP.vendo ? [p(T('Conferindo a foto…'))] : rascP.foto ? [el('div', { className: 'previa' }, quadro(rascP.foto.url, rascP.foto.r, T('Sua foto')), redondo(SVG_X, 'pftira', T('Tirar a foto'), () => { rascP.foto = null; pintar() }))] : [],
      el('div', { className: 'para' }, el('label', { className: 'camera', title: T('Escolher foto') }, camera(), el('input', { id: 'pfoto', type: 'file', accept: 'image/*', ariaLabel: T('Escolher foto'), onchange: e => escolherFoto(e.target.files[0]) })), el('div', { className: 'lados', role: 'group', ariaLabel: T('Quem vê a publicação') }, ...[['amigos', T('Amigos')], ['todos', T('Todos')]].map(([v, t]) => { const b = botao('pp' + v, t, () => { rascP.para = v; pintar() }, ''); b.setAttribute('aria-pressed', rascP.para == v); return b })), botao('ppub', T('Publicar'), publicarPost)),
      ...minha && rascP.para == 'todos' ? [el('label', { className: 'chave' }, T('Aparecer no mural do bairro'), el('input', { type: 'checkbox', id: 'pbairro', checked: rascP.bairro !== false, onchange: e => { rascP.bairro = e.target.checked; pintar() } }))] : [],
      ...rascP.foto && podeNoMapa() ? [el('label', { className: 'chave' }, T('Pôr a foto no mapa por 24 horas'), el('input', { type: 'checkbox', id: 'pmapa', checked: !!rascP.mapa, onchange: e => { rascP.mapa = e.target.checked; pintar() } })), ...rascP.mapa ? [p(meus().casa && dist(meus().casa, minha) < 200 ? T('Você está em casa. Quem vir a foto saberá onde você mora.') : T`Aparece no ponto exato onde você está, para ${rascP.para == 'todos' ? T('todos') : T('seus amigos')}.`)] : []] : []));
    it.push(el('div', { className: 'guias' }, ...[[false, T('Recentes')], [true, T('Perto de mim')]].map(([v, t]) => { const b = botao(v ? 'muperto' : 'mutodos', t, () => { muralPerto = v; if (v && !minha && watch == null) gps(); pintar() }, ''); b.setAttribute('aria-pressed', muralPerto == v); return b })));
    it.push(...nv.map(avisoMural));
    if (muralPerto && !minha) { it.push(p(T('Procurando sua localização…'))); return it }
    const l = muralPerto ? doPerto() : doMural(); if (muralPerto && !l.length && todosP && meP) it.push(p(T('Ninguém publicou por aqui ainda. Publique para Todos e apareça para os vizinhos.'))); else if (l.length) it.push(...l.map(x => cartao(x))); else if (todosP && meP) it.push(p(T('Nada por aqui ainda. Que tal publicar a primeira?'))); else if (!erro) it.push(p(T('Carregando…'))); return it;
  },
  muralde: () => {
    const ia = muralA?.startsWith('ia:') && morador(muralA.slice(3)), l = ia ? publicacoes(Date.now(), 7).filter(x => x.ia == ia.id).reverse() : reais().filter(x => x.de == muralA).sort((a, b) => a.id < b.id ? -1 : 1), nome = ia ? ia.nome : nomeDe(muralA);
    return [cab(T('Mural de ') + nome, ia ? T('Personagem de IA para teste') : '', voltar(() => { const v = voltaM; ia ? irIA(ia.id) : abrir(muralA); volta = v })), ...l.length ? l.map(x => cartao(x)) : [p(ia || todosP && meP ? T('Nenhuma publicação recente para você ver.') : T('Carregando…'))]];
  },
  post: () => {
    const v = voltar(saiPost), x = reais().find(q => q.id == postA); if (!x) return [cab(todosP && meP ? T('Esta publicação saiu do ar') : T('Publicação'), '', v)]; verPost(x);
    const meu = x.de == user.uid, it = [cab(T('Publicação'), '', v), cartao(x, true)], cs = (coments || []).filter(c => !some(c));
    it.push(el('div', { className: 'falas', id: 'falas' }, ...cs.map(c => recado(c, meu, ['posts', postA, 'comentarios', c.id]))));
    if (coments && !cs.length) it.push(p(T('Ninguém comentou ainda.'))); it.push(escrever(T('Comentar'), 300, comentar));
    if (meu) it.push(botao('pfim', certeza == 't' ? T('Toque de novo') : T('Apagar publicação'), confirmar('t', apagarPost(postA, saiPost)), 'per')); return it;
  },
  conversas: () => {
    const nb = boasNova() ? boas.uid : '', todas = comQuem().sort((a, b) => (b == nb) - (a == nb) || fixada(b) - fixada(a) || quandoConv(b) - quandoConv(a)), guardadas = todas.filter(arquivada), so = tela == 'arquivadas', am = so ? guardadas : todas.filter(u => !arquivada(u)), it = [so ? cab(T('Arquivadas'), '', voltar(() => ir('conversas'))) : cab(T('Conversas'))];
    if (so && !am.length) return [...it, p(T('Nenhuma conversa arquivada.'))];
    if (!so && guardadas.length) it.push(opcao('carqs', T('Arquivadas'), '', () => ir('arquivadas'), 'arquivar'));
    if (!todas.length) return [...it, p(T('Peça amizade a alguém para conversar.')), botao('vgente', T('Ver pessoas'), () => ir('gente'))];
    return [...it, ...am.map(u => { const c = convDe(u), nl = naoLida(c) || u == nb, b = el('button', { id: 'cv' + u, className: 'linha' + (nl ? ' nl' : ''), onclick: () => { if (segurou) segurou = false; else if (menuV) abrirAcoes(''); else irConv(u) } }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) }), el('small', { textContent: !c ? u == boas?.uid && temBoas() ? T('Mensagem de boas-vindas') : T('Diga oi') : nl ? T('Mensagem nova, ') + ha(quando(c.ult)) : (c.de == user.uid ? T('Você escreveu ') : T('Última mensagem ')) + ha(quando(c.ult)) })), ...fixada(u) ? [Object.assign(icone('fixar'), { className: 'ico', title: T('Fixada') })] : [], ...nl ? [el('i', { className: 'bola' })] : []); return linhaConv(u, b) })];
  },
  arquivadas: () => TELAS.conversas(),
  conversa: () => {
    const u = convA, c = convDe(u), viu = c?.lida?.[u] ? quando(c.lida[u]) : 0, it = [cab(nomeDe(u), escreve(u) ? T('escrevendo…') : LACOS[lacoDe(u)?.ok && lacoDe(u).tipo] || '', el('div', { className: 'topoc' }, voltar(() => ir(arquivada(u) ? 'arquivadas' : 'conversas')), el('button', { id: 'cper', ariaLabel: T`Ver o perfil de ${nomeDe(u)}`, onclick: () => abrir(u) }, foto(quemE(u)))), el('div', { className: 'maisc' }, redondo(TRES_P, 'cmais', T('Mais opções'), () => { menuV = menuV == u ? '' : u; pintar() }), ...menuV == u ? [el('div', { id: 'cmenuv', className: 'mconv' }, ...acoesConv(u), (() => { const b = el('button', { id: 'cvden', className: 'acao', onclick: () => irDenunciar({ tipo: 'conversa', chave: 'c' + u, de: u, quem: nomeDe(u) }) }, icone('denuncia'), el('span', { textContent: T('Denunciar') })); return b })())] : []))]; if (u) verPerfil(u); marcarLida();
    if (u == boas?.uid && temBoas() && boasNova()) marca('lc_boasv', user.uid);
    it.push(el('div', { className: 'falas', id: 'falas' }, ...u == boas?.uid && temBoas() ? [el('div', {}, el('span', { textContent: T(boas.texto) }), el('small', { textContent: T('Mensagem de boas-vindas') }))] : [], ...(msgs || []).map(m => { const meu = m.de == user.uid, k = 'm' + m.id, cv = lerConvite(m.texto), cp = lerConviteP(m.texto); return el('div', { className: meu ? 'eu' : '' }, ...cp ? [el('span', { textContent: T`Convite: ${cp.nome}` }), botao('cp' + m.id, vale(placas.get(cp.id)) ? T('Ver e topar') : T('Já terminou'), () => abrirPlaca(cp.id), 'sec')] : cv ? [el('span', { textContent: T`Convite para a comunidade “${cv.nome}”` }), botao('cc' + m.id, sou(cv.id) ? T('Abrir') : T('Ver e participar'), () => irCom('com', cv.id), 'sec')] : [...fotoMsg(m), ...m.img > 0 && [SO_FOTO, SO_VIDEO].includes(m.texto) ? [] : [el('span', { textContent: m.texto })]], el('small', { textContent: hora(quando(m.em)) }, ...meu ? [visto(m.pend ? 'indo' : viu >= quando(m.em) ? 'lida' : 'enviada')] : []), ...meu && certeza == k ? [el('button', { id: k + 'x', className: 'mini', textContent: T('Apagar mensagem'), onclick: apagarMsg(m) })] : []) }).map((d, i) => { const m = msgs[i]; if (m.de == user.uid) d.onclick = e => { if (!e.target.closest('button')) { certeza = certeza == 'm' + m.id ? null : 'm' + m.id; pintar() } }; return d })));
    if (escreve(u)) it.at(-1).append(el('div', { className: 'digita', title: T('escrevendo…') }, el('i'), el('i'), el('i')));
    if (msgs && !msgs.length && !escreve(u) && !(u == boas?.uid && temBoas())) it.push(p(T('Comece a conversa.'))); if (falaCom(u)) it.push(escreverConversa()); else it.push(p(T('Vocês não são mais amigos por aqui.'))); return it;
  },
  conta: () => [cab(T('Apagar minha conta'), '', voltar(() => ir('config'))), p(T('Apaga seu perfil, CPF, loja, posição, amizades, publicações, Drops, rubis, cor do DISC e participação em comunidades. Comunidades que você criou são encerradas.')), p(T('Comentários, tópicos e mensagens que você escreveu para outras pessoas continuam onde estão. Não dá para desfazer.')), botao('xconta', certeza == 'x' ? T('Toque de novo para apagar tudo') : T('Apagar minha conta'), confirmar('x', apagarConta), 'per')],
  comunidades: () => {
    const it = [cab(T('Comunidades'), '', null, comIcone(botao('cnova', T('Criar'), () => ir('novacom'), 'sec'), 'soma'))];
    if (!coms) return erro ? it : [...it, p(T('Carregando…'))];
    const vivas = coms.filter(c => !c.fechada && !some(c)), chave = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), q = chave(busca.trim());
    it.push(el('input', { id: 'cbusca', className: 'txt', type: 'search', autocomplete: 'off', placeholder: T('Buscar comunidade'), ariaLabel: T('Buscar comunidade'), value: busca, oninput: e => { busca = e.target.value; pintar() } }));
    const ln = c => { const d = distCom(c); return linhaCom(c.id, c.nome, c.cor, conta(c.total, T('membro'), T('membros')) + (d < 3000 ? T(' · perto de você') : d < 1e5 ? T(' · a cerca de ') + Math.round(d / 1000) + T(' km') : '')) }, secao = (t, l) => { if (l.length) it.push(el('h3', { textContent: t }), ...l.map(ln)) };
    if (q) { const l = vivas.filter(c => chave(c.nome + ' ' + c.sobre).includes(q)); secao(T('Resultados'), l); if (!l.length) it.push(p(T('Nenhuma comunidade com esse nome.')), botao('ccomo', T`Criar “${junta(busca)}”`, () => { const n = junta(busca).slice(0, 40); ir('novacom'); rascC = { nome: n, sobre: '', cor: CORES[3] }; pintar() }, 'sec')); return it }
    const fora = vivas.filter(c => !sou(c.id)), pertinho = fora.filter(c => distCom(c) < 15000).sort((a, b) => distCom(a) - distCom(b) || b.total - a.total).slice(0, 8);
    secao(T('Suas comunidades'), vivas.filter(c => sou(c.id))); secao(T('Sugeridas perto de você'), pertinho);
    if (!minha) it.push(p(T('Ligue a localização para ver comunidades perto de você.')), ...watch == null ? [botao('cgps', T('Ligar localização'), () => { gps(); pintar() }, 'sec')] : []);
    secao(T('Populares'), fora.filter(c => !pertinho.includes(c)).slice(0, 30));
    const ideias = IDEIAS.filter(([n]) => !vivas.some(c => chaveCom(c.nome) == chaveCom(n)));
    if (pertinho.length < 3 && ideias.length) it.push(el('h3', { textContent: T('Seja o primeiro a criar') }), ...ideias.map(([n, sb, local], i) => el('button', { id: 'id' + i, className: 'linha', onclick: () => { ir('novacom'); rascC = { nome: n, sobre: sb, cor: CORES[i % CORES.length], local: !!local && !!minha }; pintar() } }, selo(n, CORES[i % CORES.length]), el('span', {}, el('b', { textContent: n }), el('small', { textContent: sb })))));
    return it;
  },
  novacom: () => {
    rascC ??= { nome: '', sobre: '', cor: CORES[3], local: !!minha && modo == 'todos' }; const campo = (id, k, max, d) => el('input', { id, className: 'txt', maxLength: max, autocomplete: 'off', placeholder: d, ariaLabel: d, value: rascC[k], oninput: e => { rascC[k] = e.target.value } });
    return [cab(T('Criar comunidade'), T('Ex.: Eu odeio acordar cedo'), voltar(() => ir('comunidades'))), campo('cnome', 'nome', 40, T('Nome da comunidade')), campo('csobre', 'sobre', 200, T('Sobre o que é? (opcional)')),
      el('div', { className: 'linha' }, selo(rascC.nome, rascC.cor, '', rascC.foto), pegarFoto('cfoto', rascC.foto ? T('Mudar foto') : T('Colocar foto'), arq => { const x = rascC; lerFotoCom(arq, d => { x.foto = d }) })),
      ...rascC.foto ? [] : [el('div', { className: 'cores', role: 'group', ariaLabel: T('Cor') }, ...CORES.map((c, i) => { const b = el('button', { id: 'cc' + i, ariaLabel: T('Cor ') + (i + 1), onclick: () => { rascC.cor = c; pintar() } }); b.style.background = c; b.setAttribute('aria-pressed', c == rascC.cor); return b }))],
      ...minha ? [el('label', { className: 'chave' }, T('Sugerir para quem está perto'), el('input', { type: 'checkbox', id: 'clocal', checked: !!rascC.local, onchange: e => { rascC.local = e.target.checked; pintar() } })), p(T('Guarda só a região daqui, de uns 2 km, nunca seu ponto exato.'))] : [], botao('ccria', T('Criar'), criarCom)];
  },
  com: () => {
    const v = voltar(() => ir('comunidades')); if (!com) return [cab(T('Comunidade'), '', v), ...erro ? [] : [p(T('Carregando…'))]];
    if (com.sumiu || com.fechada || some(com)) return [cab(T('Esta comunidade foi encerrada'), '', v), ...sou(comA) && !com.sumiu ? [botao('csai', T('Sair da comunidade'), entrarSair(com), 'sec')] : []];
    const minhaC = com.dono == user.uid, acoes = minhaC ? [...com.foto ? [pegarFoto('cmuda', T('Mudar foto'), mudarFotoCom(com)), botao('ctira', T('Tirar foto'), tentar(() => F.updateDoc(F.doc(db, 'comunidades', com.id), { foto: '' })), 'per neutro')] : [], botao('cfim', certeza == 'c' ? T('Toque de novo para encerrar para todos') : T('Encerrar comunidade'), confirmar('c', encerrar(com.id)), 'per')]
      : [...sou(com.id) ? [botao('csai', certeza == 's' ? T('Toque de novo para sair') : T('Sair da comunidade'), confirmar('s', entrarSair(com)), 'per neutro')] : [], botao('cden', T('Denunciar'), () => irDenunciar({ tipo: 'comunidade', cam: ['comunidades', com.id], chave: com.id, x: com, de: com.dono, quem: com.nome, txt: com.sobre, depois: () => ir('comunidades') }), 'per')];
    const dentro = sou(com.id), it = [cab(com.nome, conta(com.total, T('membro'), T('membros')), v, redondo('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3.200"/></svg>', 'cmenu', T('Mais opções'), () => { menuC = menuC == com.id ? '' : com.id; certeza = null; pintar() }))]; it[0].children[0].after(selo(com.nome, com.cor, '', com.foto)); if (com.sobre) it.push(el('p', { className: 'dito', textContent: com.sobre })); if (minhaC && !com.foto) it.push(pegarFoto('cmuda', T('Colocar foto'), mudarFotoCom(com)));
    it.push(...menuC == com.id ? [el('div', { className: 'menu' }, ...acoes)] : [], el('div', { className: 'dois' }, ...dentro ? [botao('cconv', T('Convidar'), () => irCom('convidar', com.id)), botao('ctop', T('Novo tópico'), () => irCom('novotopico', com.id), 'sec')] : [botao('centra', T('Participar'), entrarSair(com)), botao('cconv', T('Convidar'), () => irCom('convidar', com.id), 'sec')]), opcao('cmemb', T('Membros'), conta(com.total, T('pessoa'), T('pessoas')), () => irCom('membros', com.id), 'grupo'));
    if (!dentro) it.push(p(T('Quem participa aparece na lista de membros, e a comunidade aparece no seu perfil.')));
    const l = (tops || []).filter(x => !some(x)); it.push(el('h3', { textContent: T('Tópicos') }), ...l.length ? l.map(x => el('button', { id: 'to' + x.id, className: 'linha', onclick: () => irCom('topico', com.id, x.id) }, el('span', {}, el('b', { textContent: x.titulo }), el('small', { textContent: `${x.nome}, ${conta(x.n, T('resposta'), T('respostas'))}, ${ha(quando(x.ult))}` })))) : [p(tops ? T('Nenhum tópico ainda.') : T('Carregando…'))]);
    return it;
  },
  convidar: () => {
    const am = amigos().sort((a, b) => nomeDe(a).localeCompare(nomeDe(b))), it = [cab(T('Convidar amigos'), com?.nome || '', voltar(() => irCom('com', comA)))]; if (!com || !membros) return erro ? it : [...it, p(T('Carregando…'))];
    if (!am.length) it.push(p(T('Você ainda não tem amigos por aqui. Mande o link.')));
    it.push(...am.map(u => { const ja = membros.some(m => m.uid == u), foi = chamadosC.has(com.id + u); return el('div', { className: 'linha' }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) }), ...ja ? [el('small', { textContent: T('Já participa') })] : foi ? [el('small', { className: 'jafoi', textContent: T('Convite enviado na conversa') })] : []), ...ja || foi ? [] : [botao('ch' + u, T('Convidar'), chamarPara(com, u))]) }));
    it.push(botao('clink', copiou == com.id ? T('Link copiado') : T('Convidar pelo WhatsApp ou link'), convidarCom(com), 'sec')); return it;
  },
  membros: () => [cab(T('Membros'), com?.nome || '', voltar(() => irCom('com', comA))), ...(membros || []).filter(m => amizades.get(m.uid)?.status != 'bloqueada' && !improprio(m.nome)).map(m => {
    const q = { nome: m.nome, cor: /^#[0-9a-f]{6}$/i.test(m.cor) ? m.cor : CORES[3], foto: FOTO.test(m.foto) ? m.foto : '' }, eu = m.uid == user.uid;
    return el('button', { id: 'me' + m.uid, className: 'linha', onclick: () => eu ? ir('eu') : abrir(m.uid) }, foto(q), el('span', {}, el('b', { textContent: eu ? T('Você') : m.nome }), ...com?.dono == m.uid ? [el('small', { textContent: T('Quem criou') })] : []));
  })],
  novotopico: () => {
    rascT ??= { titulo: '', texto: '' };
    return [cab(T('Novo tópico'), com?.nome || '', voltar(() => irCom('com', comA))), el('input', { id: 'ttit', className: 'txt', maxLength: 60, autocomplete: 'off', placeholder: T('Assunto'), ariaLabel: T('Assunto'), value: rascT.titulo, oninput: e => { rascT.titulo = e.target.value } }),
      el('textarea', { id: 'ttxt', className: 'txt', maxLength: 500, rows: 4, placeholder: T('Escreva aqui (opcional)'), ariaLabel: T('Texto do tópico'), value: rascT.texto, oninput: e => { rascT.texto = e.target.value } }), botao('tcria', T('Publicar'), criarTop)];
  },
  topico: () => {
    const cA = comA, v = voltar(() => irCom('com', comA)), x = (tops || []).find(t => t.id == topA); if (!x || some(x)) return [cab(tops ? T('Este tópico saiu do ar') : T('Tópico'), '', v)];
    const dono = com?.dono == user.uid, it = [cab(x.titulo, `${x.nome}, ${ha(quando(x.em))}`, v, x.de == user.uid ? null : bandeira('tden', { tipo: 'topico', cam: ['comunidades', comA, 'topicos', topA], chave: topA, x, de: x.de, quem: x.nome, txt: x.titulo + '. ' + (x.texto || ''), depois: () => irCom('com', cA) }))]; if (x.texto) it.push(el('p', { className: 'dito', textContent: x.texto }));
    it.push(el('div', { className: 'falas', id: 'falas' }, ...(resps || []).filter(r => !some(r)).map(r => recado(r, dono, ['comunidades', comA, 'topicos', topA, 'respostas', r.id]))));
    if (resps && !resps.length) it.push(p(T('Ninguém respondeu ainda.')));
    if (sou(comA)) it.push(escrever(T('Responder'), 300, responderTop));
    else if (com && !com.sumiu) it.push(botao('centra', T('Participar para responder'), entrarSair(com)));
    const ap = x.de == user.uid || dono, fim = () => irCom('com', comA);
    if (ap) it.push(botao('tapg', certeza == 't' ? T('Toque de novo') : T('Apagar tópico'), confirmar('t', apagarEm(['comunidades', comA, 'topicos', topA], fim)), 'per')); return it;
  },
  notas: () => [cab(T('O que mudou'), T('Na última atualização'), voltar(() => ir('config'))), ...NOTAS.itens.map(([t, s, fn], i) => fn ? opcao('nt' + i, t, s, fn) : el('div', { className: 'linha opcao' }, el('span', {}, el('b', { textContent: t }), el('small', { textContent: s }))))],
  bairros: () => {
    lerBairros(); if (!meuB) sugerirB(); const v = voltar(() => ir('amigos')), meu = meuB && bairros?.find(b => b.id == meuB.b), it = [cab(T('Disputa dos bairros'), T('Quem junta mais gente fica na frente'), v)];
    if (meu) { const f = faltaB(meu); it.push(el('div', { className: 'camp' }, el('small', { textContent: T('Seu bairro') }), el('b', { textContent: meu.nome }), el('strong', { textContent: meu.fora ? T('Fora dos 50 primeiros') : T`${lugarB(meu)}º lugar` }), p(f ? T`Faltam ${f.k} para passar ${f.nome}` : bairros.length > 1 ? T('Seu bairro está na frente. Chame mais gente para segurar.') : T('Seu bairro é o primeiro da disputa.')), botao('bchama', copiou == 'bairro' ? T('Link copiado') : T('Chamar vizinhos'), chamarVizinhos))) }
    if (!meuB || outroB || sugB) {
      if (sugB && !outroB) it.push(el('div', { className: 'camp' }, el('small', { textContent: sugB.cid }), el('b', { textContent: meuB ? T`Trocar para ${sugB.nome}?` : T`Seu bairro é ${sugB.nome}?` }), p(T('Depois, só dá para trocar daqui a 30 dias.')), botao('bentra', T`Entrar por ${sugB.nome}`, entrarB(sugB)), botao('boutro', T('É outro bairro'), () => { outroB = true; pintar() }, 'sec')));
      else if (outroB || !minha) it.push(el('form', { onsubmit: e => { e.preventDefault(); buscarB() } }, el('label', { className: 'campo' }, T('Qual é o seu bairro?'), el('input', { id: 'bbairro', className: 'txt', maxLength: 80, autocomplete: 'off', placeholder: T('Ex.: Bangu, Rio de Janeiro'), value: buscaB, oninput: e => { buscaB = e.target.value } })), el('button', { id: 'bacha', className: 'pri', textContent: T('Buscar') })));
      else it.push(p(T('Procurando o seu bairro…')));
    }
    if (bairros) { const l = bairros.filter(b => !b.fora); it.push(h3L(T('Placar')), ...l.length ? [el('ol', { className: 'placar' }, ...l.map(b => el('li', { className: b.id == meuB?.b ? 'meu' : '' }, el('i', { className: 'npasso', textContent: lugarB(b) }), el('span', {}, el('b', { textContent: b.nome }), el('small', { textContent: b.cid })), el('strong', { textContent: conta(b.n, T('pessoa'), T('pessoas')) }))))] : [p(T('Nenhum bairro ainda. O seu pode ser o primeiro.'))]) } else it.push(p(T('Carregando…')));
    if (meuB && !outroB && !sugB && podeTrocarB()) it.push(botao('btroca', T('Trocar de bairro'), () => { outroB = true; pintar() }, 'sec'));
    it.push(p(T('Ninguém vê qual é o seu bairro. Só o total de pessoas aparece.'), 'dica')); return it;
  },
  amigos: () => {
    const am = amigos().sort((a, b) => (pessoa(b)?.em || 0) - (pessoa(a)?.em || 0) || nomeDe(a).localeCompare(nomeDe(b))), ias = iaLigada() ? MORADORES.filter(m => iaStatus(m.id)) : [];
    const it = [cab(T('Amigos'), am.length ? conta(am.length, T('amigo'), T('amigos')) : ''), teclas([['gachar', 'achar', T('Achar pessoas'), () => ir('gente')], ...cham ? [['gconv', 'presente', chamP().length ? T('Pegar rubis') : T('Convidar'), () => ir('chame')]] : [], ['gqr', 'qr', T('Meu QR'), irQr], ['gcham', 'bola', T('Chamar gente'), criarTopa], ...meuB !== undefined ? [['gbai', 'trofeu', T('Bairros'), irBairros]] : [], ['gmov', 'passos', T('Movimentos'), () => ir('movimentos')]]), ...novosPedidos()];
    it.push(...am.map(u => el('div', { className: 'par' }, linhaPessoa(u), (b => { b.innerHTML = BALAO; b.ariaLabel = T('Conversar com ') + nomeDe(u); return b })(botao('dm' + u, '', () => irConv(u), 'x')))));
    if (!am.length) it.push(botaoChamar('pri'));
    it.push(...listaIA(ias));
    return it;
  },
  movimentos: () => {
    const c = meuC(), g = movs(), it = [cab(T('Últimos movimentos'), T('Das últimas 24 horas'))], lin = x => { const u = x.u, m = x.ia; return el('button', { className: 'linha' + (m ? '' : ' am'), onclick: () => m ? irIA(m.id) : abrir(u) }, foto(m || quemE(u)), el('span', {}, el('b', {}, m ? m.nome : nomeDe(u), ...m ? [seloIA()] : []), el('small', { textContent: TD(x.txt) })), el('small', { textContent: ha(x.em) })) };
    const fam = g.filter(x => x.fam), am = g.filter(x => !x.fam && !x.ia), ias = g.filter(x => x.ia).slice(0, 12);
    if (fam.length) it.push(el('h3', { textContent: T('Família') }), ...fam.slice(0, 20).map(lin)); if (am.length) it.push(el('h3', { textContent: T('Amigos') }), ...am.slice(0, 20).map(lin));
    if (!fam.length && !am.length) it.push(p(T('Quando um amigo ou alguém da família compartilhar movimentos, eles aparecem aqui.')));
    it.push(el('h3', { textContent: T('Quem vê os seus movimentos?') }), el('div', { className: 'partes' }, ...[['nada', T('Ninguém')], ['familia', T('Só família')], ['amigos', T('Todos os amigos')]].map(([k, t]) => { const b = botao('mv' + k, t, escolherPassos(k), 'esc'); b.setAttribute('aria-pressed', c.para == k); return b })));
    it.push(p(c.para == 'nada' ? IOS ? T('Se você ligar, eles leem quando você chega ou sai de casa e do trabalho e os seus check-ins.') : T('Se você ligar, eles leem quando você chega ou sai de casa e do trabalho, seus check-ins e, no Android, sua bateria.') : modo == 'nada' ? T('Você está Invisível, então ninguém vê seus movimentos agora.') : T('O LiveCity só percebe a chegada com o app aberto na tela.')));
    if (c.para == 'familia' && !familia().length) it.push(p(T('Você ainda não tem ninguém como família. Abra o perfil da pessoa e escolha o laço.')));
    if (c.para != 'nada' && !meus().casa) it.push(botao('mvcasa', T('Marcar minha casa'), () => ir('lugares'), 'sec'));
    lerFoi(); if (meuFoi !== undefined && meuFoi !== false) it.push(el('h3', { textContent: T('Lugares') }), chaveFoi(), avisoFoi());
    const l = c.para == 'nada' ? [] : lerPassos(c.l); if (l.length) it.push(el('h3', { textContent: T('O que eles leem de você') }), ...l.slice(0, 6).map(x => el('div', { className: 'linha' }, el('span', {}, TD(x.txt)), el('small', { textContent: ha(x.em) }))), botao('mvlimpa', certeza == 'mv' ? T('Toque de novo para apagar') : T('Apagar meus movimentos'), confirmar('mv', tentar(async () => { c.l = []; guardarC(); await mandarPassos() })), 'sec'));
    if (ias.length) it.push(el('h3', { textContent: T('Moradores de IA (teste)') }), ...ias.map(lin)); return it;
  },
  sos: () => {
    const c = meuC(), liga = el('div', { className: 'sosfones' }, ...[['190', T('Polícia')], ['192', 'SAMU'], ['193', T('Bombeiros')]].map(([n, t]) => el('a', { href: 'tel:' + n }, el('b', { textContent: n }), t))), it = [cab('SOS', T('Em emergência, ligue primeiro.')), liga];
    if (c.sos) return [...it, el('p', { className: 'erro', textContent: T`Seu SOS está ligado para ${QUEM[c.sos.para]}.` }), p(T('Sua localização continua sendo enviada enquanto o LiveCity estiver aberto na tela.')), botao('sosfim', T('Estou bem, desligar SOS'), desligarSos)];
    const f = familia(), n = f.length; if (!minha) it.push(p(T('Procurando sua localização…')));
    it.push(p(n ? T`Família: ${f.map(nomeDe).join(', ')}.` : T('Você ainda não tem ninguém como família. Abra o perfil da pessoa e escolha o laço.')));
    if (minha && n) it.push(botao('sosfam', certeza == 'sosf' ? T('Toque de novo para enviar') : T('Avisar minha família'), confirmar('sosf', ligarSos('familia')), 'pri vermelho'));
    if (minha && amigos().length) it.push(botao('sosam', certeza == 'sosa' ? T('Toque de novo para enviar') : T('Avisar todos os amigos'), confirmar('sosa', ligarSos('amigos')), n ? 'sec' : 'pri vermelho'));
    if (n || amigos().length) it.push(botao('soscheg', T('Avisar que cheguei'), () => ir('chegar'), 'sec'));
    it.push(p(T('Eles recebem seu ponto exato, mesmo se você estiver Invisível. Quem ligou as notificações é avisado na hora. Os outros veem ao abrir o LiveCity.'))); return it;
  },
  socorro: () => {
    const s = sosDe(sosA); if (!s) return [cab(nomeDe(sosA), T('O SOS foi desligado.'))];
    const ll = s.lat + ',' + s.lng; return [cab(T('SOS de ') + nomeDe(sosA), T('Localização atualizada ') + ha(s.em), foto(quemE(sosA), 'g')), el('a', { className: 'bt', href: 'https://www.google.com/maps/dir/?api=1&destination=' + ll, target: '_blank', rel: 'noopener', textContent: T('Traçar rota até lá') }), botao('soconv', T('Mandar mensagem'), () => irConv(sosA), 'sec'), p(T('Tente ligar para a pessoa. Se houver perigo, ligue 190, 192 ou 193.'))];
  },
  achar: () => {
    const it = [cab(T('Achar meu celular'), T('Só a sua conta vê.'))];
    if (!aparelhos) it.push(p(T('Procurando seus aparelhos…')));
    else if (!aparelhos.length) it.push(p(T('Nenhum aparelho ligado ainda. Ligue em cada celular que você quer achar depois.')));
    else for (const x of aparelhos) it.push(el('button', { id: 'ap' + x.id, className: 'linha', onclick: () => { livre = true; apA = x.id; pinoG?.remove(); pinoG = marcaG([x.lat, x.lng]); mapa.setView([x.lat, x.lng], 17, { animate: false }); pintar(); desviar(20) } }, el('span', {}, el('b', { textContent: x.nome + (x.id == idAp() ? T(' (este)') : '') }), el('small', { textContent: T`Visto ${ha(quando(x.em))}${Number.isInteger(x.bat) ? T`, bateria ${x.bat}%` : ''}` }))), ...apA == x.id ? [el('div', { className: 'dois' }, el('a', { className: 'bt', href: `https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}`, target: '_blank', rel: 'noopener', textContent: T('Traçar rota') }), botao('aptira', certeza == 'ap' ? T('Toque de novo') : T('Tirar da lista'), confirmar('ap', tentar(async () => { await F.deleteDoc(F.doc(db, 'aparelhos', x.id)); if (x.id == idAp()) guarda.set('lc_achar', null); await verAps() })), 'sec'))] : []);
    it.push(el('label', { className: 'chave' }, T('Achar este aparelho depois'), el('input', { type: 'checkbox', id: 'apliga', checked: apLigado(), onchange: ligarAp })));
    it.push(p(T('Mostra o último lugar em que o LiveCity ficou aberto. Com o app fechado, a posição não atualiza. Se perder o celular, entre com a sua conta em outro aparelho.'))); return it;
  },
  // Quem chega já começa aparecendo com um toque; ficar invisível é a segunda opção. Nada vai para o mapa antes do toque
  comeca: () => { const vai = (m, area) => async () => { guarda.set('lc_comeco', user.uid); if (m == 'todos') { guarda.set('lc_todos', user.uid); guarda.set('lc_ult', user.uid); trocouArea = Date.now(); guarda.set('lc_area', area ? user.uid : null) } await mudar(m)(); if (!erro && tela == 'comeca') ir('') };
    return [h(T('Apareça no mapa')), el('div', { className: 'palco' }, foto(euFoto(), 'g')), p(T('Qualquer pessoa com login vê seu ponto exato e sua última posição, inclusive na sua casa. Você muda isso quando quiser, no botão do alto.')), botao('mtodos', T('Aparecer no mapa'), vai('todos')), botao('marea', T('Mostrar só uma área de 1 km'), vai('todos', true), 'sec'), botao('mnada', T('Ficar invisível'), vai('nada'), 'sec')] },
  ultpos: () => [cab(T('Sua última posição fica no mapa')), p(T('Agora o mapa mostra a última posição de quem escolheu "Todos", mesmo com o app fechado. Se você fechar em casa, qualquer pessoa com login vê sua casa.')), botao('upsim', T('Continuar em Todos'), () => { guarda.set('lc_ult', user.uid); ir('') }), ...soArea() ? [] : [botao('upar', T('Mostrar só uma área de 1 km'), () => { guarda.set('lc_ult', user.uid); mudarArea(1)(); ir('') }, 'sec')], botao('upam', T('Mostrar só para amigos'), async () => { guarda.set('lc_ult', user.uid); await mudar('amigos')(); if (!erro && tela == 'ultpos') ir('') }, 'sec')],
  todosexato: () => [cab(T('"Todos" agora mostra o ponto exato')), p(T('Antes, desconhecidos viam só uma área. Agora, qualquer pessoa com login vê exatamente onde você está, inclusive na sua casa.')), botao('texsim', T('Mostrar meu ponto exato a todos'), async () => { trocouArea = Date.now(); guarda.set('lc_area', null); guarda.set('lc_todos', user.uid); await mudar('todos')(); if (!erro && tela == 'todosexato') ir('') }), botao('texar', T('Mostrar só uma área de 1 km'), async () => { guarda.set('lc_todos', user.uid); mudarArea(1)(); await mudar('todos')(); if (!erro && tela == 'todosexato') ir('') }, 'sec'), botao('texam', T('Mostrar só para amigos'), async () => { await mudar('amigos')(); if (!erro && tela == 'todosexato') ir('') }, 'sec'), p(T('Até você escolher, continua a área aproximada.'))],
  config: () => {
    const deC = fn => () => { fn(); volta = ['config', comA, topA, postA, convA] }; // fechar volta para cá
    const sec = (t, ...l) => l.length ? [el('h3', { textContent: t }), el('div', { className: 'bloco grade' }, ...l)] : [], bl = [...amizades].filter(([, a]) => a.status == 'bloqueada' && a.por == user.uid);
    const it = [cab(T('Configurações')), ...souCriador() ? sec(T('Criador'), opcao('opainel', T('Painel do criador'), densC.length ? T`Denúncias: ${noventa(densC.length)}` : gentes() ? T`Pessoas novas: ${noventa(gentes())}` : T('Quem entrou, uso por dia e mensagens'), abrirPainel, 'certo'), ...minhaL !== undefined ? [opcao('oaprovar', T('Lojas do bairro'), todasL ? T`${pendentes().length} para aprovar` : T('Aprovar e pausar'), irAprovar, 'loja')] : []).map(e => { for (const [q, n] of [['#opainel span', gentes() + densC.length], ['#oaprovar span', pendentes().length]]) if (n) e.querySelector?.(q)?.after(el('i', { className: 'cont', textContent: noventa(n) })); return e }) : [],
      ...sec(T('Privacidade'), opcao('over', T('Quem me vê'), NOME_VE[modoVe()], deC(() => ir('ver')), 'olho'), ...nomePub === undefined ? [] : [el('label', { className: 'chave opcao' }, Object.assign(icone('lupa'), { className: 'ico' }), el('span', {}, el('b', { textContent: T('Me achar pelo nome') }), el('small', { textContent: T('Mostra só nome e foto') })), el('input', { type: 'checkbox', id: 'obusca', checked: !nomePub?.off, onchange: e => mudarBusca(e.target.checked)() }))], opcao('omov', T('Movimentos'), meuC().para == 'nada' ? T('Ninguém vê') : T`Para ${QUEM[meuC().para]}`, deC(() => ir('movimentos')), 'passos')),
      ...sec(T('Segurança'), opcao('osos', 'SOS', T('Pedir ajuda à família'), deC(() => irSos()), 'escudo'), opcao('ochegar', T('Cheguei'), indo() ? T('Você está a caminho') : T('A família sabe quando você chega em casa'), deC(() => ir('chegar')), 'casa'), opcao('oachar', T('Achar celular'), apLigado() ? T('Ligado neste aparelho') : T('Desligado neste aparelho'), deC(irAchar), 'celular'),
        ...bl.map(([u]) => el('div', { className: 'linha opcao' }, Object.assign(icone('bloqueio'), { className: 'ico' }), el('span', {}, el('b', { textContent: nomeDe(u) }), el('small', { textContent: T('Pessoa bloqueada') })), botao('de' + u, T('Desbloquear'), apagar(u), 'sec')))),
      ...sec(T('Loja'), opcao('ocupons', T('Cupons'), T('Descontos das lojas e os seus'), irCupons, 'loja'), ...minhaL === undefined ? [] : [opcao('oloja', T('Minha loja'), minhaL ? minhaL.nome : T('Coloque seu comércio no mapa'), deC(irMinhaLoja), 'loja')]),
      ...sec(T('Aplicativo'), opcao('otema', T('Aparência'), { claro: T('Claro'), escuro: T('Escuro') }[guarda.get('lc_tema')] || T('Automático'), () => ir('tema'), 'tema'), ...AVISOS ? [opcao('onotif', T('Notificações'), NATIVO ? permN === false ? T('Desligadas no celular') : '' : ligadaN() && !telaNotifWeb() ? T('Ligadas neste aparelho') : T('Desligadas neste aparelho'), () => { ir('notif'); if (NATIVO) ligarNotif(true) }, 'sino')] : [], ...NATIVO ? [opcao('oversao', T('Atualizar o app'), vendoV ? T('Procurando…') : versao?.tipo == 'pronta' ? T('Versão nova pronta. Toque para usar') : versao?.tipo == 'apk' ? T('Versão nova. Toque para baixar') : versao?.tipo == 'atual' ? T`Versão ${versao.v}, a mais recente` : versao?.tipo == 'erro' ? T('Não deu para procurar agora') : '', atualizar, 'baixar')] : [], opcao('oidioma', T('Idioma'), EN ? 'English' : 'Português', () => ir('idioma'), 'idioma'),
        ...!MORADORES.length ? [] : [el('label', { className: 'chave opcao' }, Object.assign(icone('ia'), { className: 'ico' }), el('span', { textContent: T('Mostrar moradores de IA') }), el('input', { type: 'checkbox', id: 'oia', checked: iaLigada(), onchange: e => { guarda.set('lc_ia', e.target.checked ? null : 'nao'); moverIA(); pintar() } }))]),
      ...sec(T('Ajuda'), opcao('oajuda', T('Ajuda'), T('Tutorial, perguntas e contato'), () => ir('ajuda'), 'ajuda'), opcao('onotas', T('O que mudou'), T('Na última atualização'), () => ir('notas'), 'baixar'), ...podeTestar() ? [opcao('otester', T('Testar na Play Store'), T('Ajude o app a entrar na loja'), () => ir('tester'), 'baixar')] : [], opcao('opriv', T('Privacidade'), '', () => { location.href = EN ? 'privacy.html' : 'privacidade.html' }, 'cadeado'), opcao('oterm', T('Termos de uso'), '', () => { location.href = EN ? 'terms.html' : 'termos.html' }, 'papel'))];
    it.push(botao('vsair', T('Sair da conta'), deslogar, 'per'), botao('vconta', T('Apagar minha conta'), () => ir('conta'), 'per neutro')); return it;
  },
  tema: () => [cab(T('Aparência'), '', voltar(() => ir('config'))), ...[[null, T('Automático'), T('Segue o seu celular')], ['claro', T('Claro'), T('Melhor sob o sol')], ['escuro', T('Escuro'), T('Mais confortável à noite')]].map(([k, t, d]) => { const b = el('button', { id: 'tm_' + (k || 'auto'), className: 'opc', onclick: () => { guarda.set('lc_tema', k); tema(); desenharNevoa(); pintar() } }, el('b', { textContent: t }), el('small', { textContent: d }), el('i')); b.setAttribute('aria-pressed', guarda.get('lc_tema') == k); return b })],
  pedirnotif: () => [IOS && !falhaN ? el('div', { className: 'cab' }, h(T('Quer receber avisos?'))) : cab(T('Quer receber avisos?')), p(T('SOS da família, mensagens, pedidos de amizade, chegadas em casa e Drops dos amigos, mesmo com o LiveCity fechado.')), ...erroNotif(), Object.assign(botao('pnsim', ligandoN ? T('Ligando…') : IOS ? T('Continuar') : T('Ligar notificações'), aceitarN), { disabled: ligandoN }), ...IOS && !falhaN ? [] : [botao('pnnao', T('Agora não'), () => { guarda.set('lc_notif_dep', String(Date.now() + 3 * 864e5)); ir('') }, 'sec')]],
  cuidados: () => [cab(faltaC() ? T('Falta pouco para os avisos') : T('Tudo certo')), p(faltaC() ? T('Seu celular pode bloquear os avisos quando o LiveCity está fechado. Toque em cada item para liberar.') : T('Os avisos podem chegar com o LiveCity fechado.')), ...blocoCelular(), faltaC() ? botao('cdep', T('Agora não'), () => { guarda.set('lc_cuid_dep', String(Date.now() + 3 * 864e5)); ir('') }, 'sec') : botao('cok2', T('Voltar ao mapa'), () => ir(''))],
  notif: () => [cab(T('Notificações'), T('O SOS da família sempre avisa.'), voltar(() => ir('config'))), ...!NATIVO && telaNotifWeb() || (permN === false ? [p(T('As notificações estão desligadas nos ajustes do celular.')), p(T('Toque em "Abrir ajustes" e ligue "Mostrar notificações".')), botao('najuste', T('Abrir ajustes'), () => celular('abrirAvisos').catch(ajustes))] : [...NATIVO && falhaN ? [...erroNotif(), botao('nligar', T('Tentar de novo'), () => ligarNotif(true))] : [], ...[...souCriador() ? [['membro', T('Membros novos (só você, criador)')]] : [], ...TIPOS_N].map(([k, t]) => el('label', { className: 'chave' }, t, el('input', { type: 'checkbox', id: 'n_' + k, checked: querK(k), onchange: mudarN(k) }))), ...NATIVO ? [el('label', { className: 'chave' }, T('Cupom perto de mim'), el('input', { type: 'checkbox', id: 'n_cupom', checked: avisaCupom(), onchange: e => { guarda.set('lc_cupom_on', e.target.checked ? user.uid : null) } }))] : [],
    p(T('Das 22h às 7h, só o SOS e as mensagens tocam. O resto chega sem som.')), ...blocoTeste(), ...NATIVO ? [...cel ? [el('h3', { textContent: T('Com o LiveCity fechado') })] : [], ...blocoCelular()] : [p(T('No computador, o navegador precisa estar aberto.')), botao('nparar', T('Desligar neste aparelho'), pararN, 'sec')]])],
  idioma: () => [cab(T('Idioma'), '', voltar(() => ir('config'))), ...[['pt', 'Português', 'Textos do app em português'], ['en', 'English', 'App text in English']].map(([k, t, d]) => { const on = k == LINGUA, b = el('button', { id: 'id_' + k, className: 'opc', onclick: () => { if (!on) { guarda.set('lc_lingua', k); location.reload() } } }, el('b', { textContent: t }), el('small', { textContent: d }), el('i')); b.setAttribute('aria-pressed', on); return b })],
  tutorial: () => {
    const [ic, t, d] = TUTORIAL[passo], fim = passo == TUTORIAL.length - 1;
    return [cab('Tutorial', T`Passo ${passo + 1} de ${TUTORIAL.length}`, voltar(() => ir('config'))), el('div', { className: 'passo' }, icone(ic), h(t), p(d)), el('div', { className: 'dois' }, botao('tant', T('Anterior'), () => { passo = Math.max(0, passo - 1); pintar() }, 'sec'), botao('tprox', fim ? T('Ir para o mapa') : T('Próximo'), () => { if (fim) return ir(''); passo++; pintar() }))];
  },
  ajuda: () => [cab(T('Ajuda e suporte'), '', voltar(() => ir('config'))), el('div', { className: 'bloco' }, opcao('otuto', 'Tutorial', T('Como usar em 6 passos'), () => { passo = 0; ir('tutorial') }, 'livro'), opcao('osup', T('Falar com o suporte'), '', () => { enviado = false; ir('suporte') }, 'conversa')), el('h3', { textContent: T('Perguntas frequentes') }), ...PERGUNTAS_AJUDA.map(([q, a]) => el('details', {}, el('summary', { textContent: q }), p(a)))],
  suporte: () => [cab(T('Suporte'), '', voltar(() => ir('ajuda'))), ...enviado ? [p(T('Mensagem enviada. Obrigado por ajudar a melhorar o LiveCity!'))] : [p(T('Conte o que aconteceu ou o que você gostaria de ver. Vai junto só o nome do seu perfil.')), el('textarea', { id: 'stxt', className: 'txt', maxLength: 1000, rows: 6, ariaLabel: T('Mensagem para o suporte'), placeholder: T('Escreva aqui'), value: rascS, oninput: e => { rascS = e.target.value } }), botao('senvia', T('Enviar'), mandarSuporte)]],
  avisos: () => {
    const it = [cab(T('Avisos'))], ped = novosPedidos(), nv = novidades(), mov = movs().filter(x => !x.ia).slice(0, 8), dr = dropsAmigos().slice(0, 8);
    it.push(...ped); if (nv.length) it.push(el('h3', { textContent: T('No seu mural') }), ...nv.map(avisoMural));
    if (pendentes().length) it.push(opcao('avloja', T('Lojas para aprovar'), conta(pendentes().length, T('pedido'), T('pedidos')), irAprovar, 'loja'));
    if (dr.length) { if (dropsNovos().length) marca('lc_dropv_' + user.uid, Date.now()); it.push(el('h3', { textContent: T('Drops dos amigos') }), ...dr.map(a => el('button', { id: 'ad' + a.id, className: 'linha am', onclick: () => abrirPlaca(a.id) }, foto(quemE(a.de)), el('span', {}, el('b', { textContent: nomeDe(a.de) }), el('small', { textContent: letreiro(a) })), el('small', { textContent: ha(a.em) })))) }
    const sa = statusAmigos().slice(0, 12), ma = muralAmigos().slice(0, 8), linhaA = (id, u, txt, em, fn) => el('button', { id, className: 'linha am', onclick: fn }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) }), el('small', { textContent: txt })), ...em ? [el('small', { textContent: ha(em) })] : []);
    if (sa.length) { verStatus(statusNovos()); it.push(el('h3', { textContent: T('Status dos amigos') }), ...sa.map(u => linhaA('as' + u, u, TD(exatos.get(u).st), 0, () => abrir(u)))) }
    if (ma.length) { if (muralNovos().length) marca('lc_murv_' + user.uid, Date.now()); it.push(el('h3', { textContent: T('Mural dos amigos') }), ...ma.map(x => linhaA('am' + x.id, x.de, txtPost(x), quando(x.em), () => irPost(x.id)))) }
    if (mov.length) it.push(el('h3', { textContent: T('Seus amigos') }), ...mov.map(x => el('button', { className: 'linha am', onclick: () => abrir(x.u) }, foto(quemE(x.u)), el('span', {}, el('b', { textContent: nomeDe(x.u) }), el('small', { textContent: TD(x.txt) })), el('small', { textContent: ha(x.em) }))));
    if (it.length == 1) it.push(p(T('Nada novo por aqui. Pedidos de amizade, curtidas, comentários e chegadas dos seus amigos aparecem nesta tela.')));
    if (!NATIVO && AVISOS && !semAvisos() && Notification.permission != 'denied' && telaNotifWeb()) it.push(opcao('avnotif', T('Ligar notificações'), T('Para saber mesmo com o app fechado'), () => ir('notif'), 'sino')); return it;
  },
  gente: () => {
    const it = [cab(T('Pessoas')), el('div', { className: 'dois' }, botao('gnome', T('Buscar pelo nome'), () => { assuntoB = ''; ir('busca'); $('gbusca').focus() }), botaoChamar())], ped = pedidos(), am = [...amizades].filter(([, a]) => a.status == 'aceita').map(([u]) => u), perto = pessoas().filter(x => !am.includes(x.uid) && !ped.some(([u]) => u == x.uid));
    it.push(...novosPedidos());
    if (am.length) it.push(el('h3', { textContent: T('Amigos') }), ...am.map(linhaPessoa));
    if (perto.length) it.push(el('h3', { textContent: T('No mapa agora') }), ...perto.map(x => linhaPessoa(x.uid)));
    if (it.length == 2) it.push(p(T('Ninguém por aqui ainda. Quem escolher "Todos" aparece no mapa, e você pode pedir amizade com um toque.')));
    it.push(...iaLigada() ? listaIA(MORADORES.filter(m => !m.perto || iaStatus(m.id) || noRaio(iaAgora(m)))) : [], ...!MORADORES.length ? [] : [botao('iavale', iaLigada() ? T('Esconder moradores de IA') : T('Mostrar moradores de IA'), () => { guarda.set('lc_ia', iaLigada() ? 'nao' : null); moverIA(); pintar() }, 'sec')]);
    return it;
  },
  estrelas: () => {
    const eu = estrelaDe(user.uid), s = carteira?.saldo ?? 0, it = [cab(T('Estrelas'), eu == 5 ? '' : eu ? T`A sua é a ${ESTRELAS[eu][0].toLowerCase()}, ${ESTRELAS[eu][1].toLowerCase()}.` : T`Você tem ${conta(s, T('rubi'), T('rubis'))}.`, null)];
    for (const n of [1, 2, 3, 4]) { const [cor, nome, v] = ESTRELAS[n], falta = v - s - (ESTRELAS[eu]?.[2] || 0); it.push(el('div', { className: 'linha nivel' }, selinho(n), el('span', {}, el('b', { textContent: nome }), el('small', { textContent: T`Estrela ${cor.toLowerCase()}, ${v.toLocaleString(LOC)} rubis` })), ...n == eu ? [el('small', { textContent: T('Sua') })] : n < eu ? [] : falta > 0 ? [el('small', { textContent: T`Faltam ${falta.toLocaleString(LOC)}` })] : [botao('es' + n, certeza == 'es' + n ? T`Pagar ${custoE(n)}?` : T('Quero'), confirmar('es' + n, comprarE(n)), enviando ? 'pri espera' : 'pri')])) }
    if (eu < 5) it.push(p(T('A estrela aparece na sua foto para todos. Os rubis são gastos, e para subir de nível você paga só a diferença.')), p(T('Míticos são celebridades: enquanto estiverem em "Todos", qualquer pessoa vê onde estão, de qualquer distância.')), botao('esrub', T('Ganhar rubis'), () => ir('rubis'), 'sec')); return it;
  },
  cem: () => cemMeu ? [cab(T('Presente recebido!')), el('div', { className: 'palco' }, foto(euFoto(), 'g')), p(T`Você é o número ${cemMeu} dos 100 primeiros. A estrela azul já aparece na sua foto, e você ganhou 10 rubis.`), botao('cemok', T('Ver o mapa'), () => ir('')), ...podeTestar() ? [botao('cemtes', T('Ajudar no teste da Play Store'), () => ir('tester'), 'sec')] : []]
    : [cab(T('Você chegou entre os 100 primeiros!')), el('div', { className: 'presente' }, el('div', {}, selinho(1), el('b', { textContent: T('Estrela azul') }), el('small', { textContent: T('Aparece na sua foto') })), el('div', {}, el('i', { className: 'gema' }), el('b', { textContent: T('10 rubis') }), el('small', { textContent: T('Para Drops e avatar') }))), ...temCem() ? [p(T`Restam ${100 - cemN} presentes.`), botao('cempega', T('Pegar meu presente'), pegarCem, enviando ? 'pri espera' : 'pri')] : []],
  ganhou: () => { const n = estrelaDe(user.uid); return [cab(T`Você ganhou uma estrela: ${ESTRELAS[n]?.[1] || ''}!`), el('div', { className: 'palco' }, foto(euFoto(), 'g')), p(T('Presente do LiveCity. Ela já aparece na sua foto e deixa você em destaque no mapa.')), botao('lendok', T('Ver o mapa'), viPresente)] },
  darest: telaDar,
  tester: () => [cab(T`Faltam ${FALTAM_T} pessoas para o LiveCity chegar à Play Store`), p(T('Ajuda a gente? O Google exige que 12 pessoas com Android testem por 14 dias. É só instalar pela Play Store e continuar usando.')), p(T('É grátis, não é spam, e sua conta e seus amigos continuam salvos.')),
    el('a', { id: 'tsim', className: 'bt pri', href: 'https://rfcalderaro.github.io/livecity/android.html', target: '_blank', rel: 'noopener', textContent: T('Quero ajudar') }), botao('tnao', T('Agora não'), () => ir(''), 'sec')],
  chame: () => {
    const n = chamN(), q = chamP(), fim = n >= MAX_CH, it = [cab(T('Chame amigos e ganhe rubis'), fim ? T('Você já ganhou por 10 amigos. Obrigado!') : T('Seu amigo entra pelo seu link, termina o cadastro e vocês dois ganham 5 rubis.'))];
    if (q.length) it.push(botao('cvpega', T`Pegar ${q.length * RUBI_CH} rubis`, pegarChamou, enviando ? 'pri espera' : 'pri'));
    it.push(el('a', { id: 'cvzap', className: 'bt' + (q.length ? ' clara' : ''), href: 'https://wa.me/?text=' + encodeURIComponent(textoCh() + ' ' + linkAmigo()), target: '_blank', rel: 'noopener', textContent: T('Chamar no WhatsApp') }), botao('cvlink', copiou == 'amigo' ? T('Link copiado') : navigator.share ? T('Mandar por outro app') : T('Copiar link'), chamarAmigo, 'sec'), botao('cvqr', T('Mostrar meu QR'), irQr, 'sec'));
    if (cham?.length) it.push(h3L(T`Entraram pelo seu link: ${cham.length}`), ...cham.map(x => { verPerfil(x.id); return el('button', { id: 'cv' + x.id, className: 'linha', onclick: () => abrir(x.id) }, foto(quemE(x.id)), el('span', {}, el('b', { textContent: nomeDe(x.id) }), el('small', { textContent: x.pago ? T('+5 rubis recebidos') : q.some(y => y.id == x.id) ? T('+5 rubis para pegar') : T('Entrou no LiveCity') }))) }));
    if (!fim) it.push(p(T`Vale para até 10 amigos. Você já ganhou por ${n}.`)); return it;
  },
  chamado: () => { const u = chamadoOk || chamado(); return !u ? [cab(T('Presente de amigo')), p(erro ? '' : T('Esse presente não está mais disponível.')), botao('chok', T('Ver o mapa'), () => ir(''))] : chamadoOk ? [cab(T('Você ganhou 5 rubis!')), el('div', { className: 'palco' }, foto(quemE(u), 'g')), p(T`${nomeDe(u)} também ganha 5. Agora peça amizade para se verem no mapa.`), botao('chok', T`Ver ${nomeDe(u)}`, () => { guarda.set('lc_amigo', null); abrir(u) }), botao('chconv', T('Chamar meus amigos'), () => ir('chame'), 'sec')]
    : [cab(T`${nomeDe(u)} chamou você!`), el('div', { className: 'palco' }, foto(quemE(u), 'g')), p(T`Vocês dois ganham 5 rubis. ${nomeDe(u)} vai ver que você entrou.`), botao('chpega', T('Pegar 5 rubis'), pegarChamado, enviando ? 'pri espera' : 'pri'), botao('chnao', T('Agora não'), () => ir(''), 'sec')] },
  criador: () => [cab(T('Virar criador')), el('div', { className: 'palco' }, foto(euFoto(), 'g')), p(T`A estrela preta fica com esta conta, ${perfil.nome}, para sempre. Só existe uma.`), botao('vircria', T('Sou o criador do LiveCity'), virarCriador, enviando ? 'pri espera' : 'pri')],
  rubis: () => [cab(`${carteira?.saldo ?? 0} ${carteira?.saldo == 1 ? T('rubi') : T('rubis')}`, '', el('i', { className: 'gema' })), ...!carteira ? [p(T('Carregando seus rubis…'))] : [...lojinha(), el('div', { className: 'bloco grade' }, ...temCem() ? [opcao('rcem', T('Presente'), T('Estrela azul e 10 rubis'), () => { cemMeu = 0; ir('cem') }, 'presente')] : [], ...cham ? [opcao('rconv', chamP().length ? T('Pegar rubis') : T('Convidar'), T('5 rubis para você e 5 para quem entrar'), () => ir('chame'), 'achar')] : [], ...carteira.fqd ? [opcao('rfaisca', T('Faísca'), T('1 rubi a cada 3 dias seguidos no app'), () => ir('faisca'), 'chama')] : [], opcao('restr', T('Estrelas'), estrelaDe(user.uid) ? T('A sua: ') + ESTRELAS[estrelaDe(user.uid)][1].toLowerCase() : T('Azul, verde, amarela e roxa'), () => ir('estrelas'), 'estrela')), ...linhaVir(), explorador(), ...MISSOES.filter(m => DIARIA[m[0]] || !feita(m[0])).map(m => {
    const [op, t, v, ok, onde] = m, f = feita(op), pode = !f && ok();
    return el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: t }), el('small', { textContent: `+${v} ${v == 1 ? T('rubi') : T('rubis')}` })), f ? el('small', { textContent: DIARIA[op] ? T('Volte amanhã') : T('Feito') }) : pode ? botao('ms' + op, T('Resgatar'), resgatar(m), enviando ? 'pri espera' : 'pri') : botao('ms' + op, T('Fazer'), () => ir(onde), 'sec'));
  })]],
  compra: () => { const c = compraA; return !c || vendoC ? [cab(T('Seu pagamento')), p(T('Conferindo…'))] : c.r == 'paga' ? [cab(T('Pagamento recebido!')), el('div', { className: 'ganhou' }, el('i', { className: 'gema' }), el('b', { textContent: '+' + c.n })), p(T`Você tem ${conta(carteira?.saldo ?? 0, T('rubi'), T('rubis'))}.`), botao('cpok', T('Ver o mapa'), () => ir(''))]
    : c.r == 'esperando' ? [cab(T('Esperando o pagamento')), p(T('Pagou agora? Pode levar alguns segundos. Se fechar, os rubis entram sozinhos.')), botao('cpver', T('Já paguei, conferir'), verCompra), botao('cpdep', T('Depois'), () => ir(''), 'sec')]
    : c.r == 'teste' || c.r == 'outra' ? [cab(T('Seu pagamento')), p(c.r == 'teste' ? T('Foi uma compra de teste: nada foi cobrado e os rubis não entram.') : T('Esta compra é de outra conta do LiveCity. Entre com ela para receber os rubis.')), botao('cpok', T('Ver o mapa'), () => ir(''))]
    : c.r == 'erro' ? [cab(T('Seu pagamento')), p(T('Não deu para conferir agora. Se você pagou, os rubis entram sozinhos.')), botao('cpver', T('Tentar de novo'), verCompra)] : [cab(T('Pagamento não concluído')), p(c.r == 'devolvida' ? T('O valor foi devolvido.') : T('Nada foi cobrado. Você pode tentar de novo.')), botao('cpok', T('Ver o mapa'), () => ir(''))] },
  alerta: () => {
    const s = carteira?.saldo ?? 0, it = [cab(T('Deixar um Drop'), rascA?.tipo == 'topa' ? T('Fica no mapa até o encontro') : T`Fica ${rascA ? tempoR() : tempoMin()} horas no mapa`), ...meuDrop() ? [p(T`Este entra no lugar do seu Drop atual: “${meuDrop().titulo}”.`)] : []];
    if (s < 1) return [...it, p(T('Ganhe rubis cumprindo missões rápidas.')), botao('airr', T('Ganhar rubis'), () => ir('rubis'))];
    rascA ??= { tipo: 'msg', titulo: '', texto: '', vagas: 2, hora: '', loja: souLoja() }; const lj = daLoja(); if (souLoja()) it.push(chips([[true, minhaL.nome], [false, T('Pessoal')]], lj, v => () => { rascA.loja = v; if (v) rascA.tipo = 'msg'; pintar() }, 'alj'));
    if (!minha && !lj) return [...it, p(T('O Drop sai do lugar onde você está. Para isso, ligue a localização.')), ...watch == null ? [botao('algps', T('Ligar localização'), () => { gps(); pintar() })] : [p(T('Procurando sua localização…'))]];
    const campo = (id, k, max, dicaCampo) => el('input', { id, className: 'txt', maxLength: max, autocomplete: 'off', placeholder: dicaCampo, ariaLabel: dicaCampo, value: rascA[k], oninput: e => { rascA[k] = e.target.value } });
    const tit = campo('atit', 'titulo', 30, lj ? T('Oferta. Ex.: Pizza por R$ 39') : rascA.tipo == 'topa' ? T('O que vai ser? Ex.: Futebol na praça') : T('Frase curta, até 30 letras'));
    return [...it, ...lj ? [] : [el('div', { className: 'quadros', role: 'group' }, ...[['msg', T('Mensagem'), 'conversa'], ['topa', T('Chamar gente'), 'bola'], ['chat', T('Grupo'), 'grupo'], ['ver', T('Assistindo'), 'claquete'], ['ouvir', T('Ouvindo'), 'nota']].map(([v, t, ic]) => { const b = el('button', { id: 't' + v, className: 'quadro', onclick: () => { const q = ['ver', 'ouvir'].includes(v) ? v : ''; if (q != (rascA.ver || '')) { rascA.filme = null; rascA.qf = ''; achadosF = []; procF = '' } rascA.ver = q; erro = ''; if (v == 'topa' && !rascA.hora) return criarTopa(); rascA.tipo = q ? 'msg' : v; pintar() } }, icone(ic), el('b', { textContent: t })); b.setAttribute('aria-pressed', rascA.ver ? v == rascA.ver : rascA.tipo == v); return b }))], ...rascA.ver && !lj ? rascA.ver == 'ouvir' ? escolheMusica() : escolheFilme() : [tit], ...rascA.ver && !lj && !rascA.filme ? [] : [
      ...rascA.tipo != 'topa' ? [] : [el('label', {}, T('Que horas?'), el('input', { id: 'ahora', className: 'txt', type: 'time', value: rascA.hora, onchange: e => { rascA.hora = e.target.value; pintar() } })), ...proximaHora(rascA.hora) ? [chips([[false, T('Hoje')], [true, T('Amanhã')]], !ehHoje(quandoR()), v => () => { rascA.amanha = v; pintar() }, 'adia')] : [], ...custo() > 1 ? [p(T('Amanhã custa 2 rubis se faltarem mais de 24 horas.'))] : [],
        el('div', { className: 'conta' }, el('b', { textContent: rascA.vagas == 1 ? T('Falta 1 pessoa') : T`Faltam ${rascA.vagas} pessoas` }), botao('amenos', '−', () => { rascA.vagas = Math.max(1, rascA.vagas - 1); pintar() }, 'sec'), botao('amais', '+', () => { rascA.vagas = Math.min(20, rascA.vagas + 1); pintar() }, 'sec'))],
      campo('atxt', 'texto', rascA.ver && !lj ? 90 : 200, rascA.ver && !lj ? T('O que está achando? (opcional)') : rascA.tipo == 'topa' ? T('Detalhes (opcional)') : rascA.tipo == 'chat' ? T('Sobre o que é a conversa? (opcional)') : T('Detalhes (opcional)')), ...rascA.vendo ? [p(T('Conferindo a foto…'))] : rascA.foto ? [el('div', { className: 'previa' }, quadro(rascA.foto.url, rascA.foto.r, T('Sua foto')), redondo(SVG_X, 'aftira', T('Tirar a foto'), () => { rascA.foto = null; pintar() }))] : [el('label', { className: 'bt clara escolhe' }, camera(), T('Foto'), el('input', { id: 'afoto', type: 'file', accept: 'image/*', ariaLabel: T('Escolher foto'), onchange: e => { rascA.inteira = true; escolherFoto(e.target.files[0], rascA) } }))], ...lj ? cupomNoDrop() : [p(T('Todos veem o ponto exato. Em casa, mostra onde você mora.'))], ...rascA.tipo == 'topa' ? [] : [el('h3', { textContent: T('Quanto tempo no mapa?') }), chips(TEMPOS.filter(h => h >= tempoMin()).map(h => [h, h + ' h']), tempoR(), h => () => { rascA.dur = h; pintar() }, 'adur')],
      s < custo() ? p(T`Custa ${custo()} rubis e você tem ${s}.`) : '', s < custo() ? botao('airr', T('Ganhar rubis'), () => ir('rubis')) : botao('apub', custo() == 1 ? T('Publicar por 1 rubi') : T`Publicar por ${custo()} rubis`, publicarPlaca, enviando ? 'pri espera' : 'pri')]].filter(Boolean);
  },
  placa: () => {
    const a = placas.get(aberta); if (!vale(a)) return [cab(T('Este Drop já saiu do mapa'))];
    const meu = a.de == user.uid, denD = () => bandeira('pden', { tipo: 'drop', cam: ['placas', a.id], chave: a.id, x: a, de: a.de, quem: a.nome, txt: [a.titulo, a.texto].filter(Boolean).join('. '), img: a.img, depois: () => ir('') }), it = [cab(a.titulo, a.tipo == 'topa' ? T`${new Date(a.hora).getDate() == new Date().getDate() ? T('Hoje') : T('Amanhã')}, às ${horaTopa(a.hora)}. ${faltam_(a) ? T`${faltam_(a) == 1 ? T('Falta') : T('Faltam')} ${faltam_(a)} de ${a.vagas}` : T('Turma fechada')}` : resta(a), a.loja && lojas.has(a.de) ? voltar(() => irLoja(a.de)) : null, meu ? null : denD()), ...a.loja ? [] : [el('div', { className: 'linha' }, foto(a), el('span', {}, el('b', { textContent: meu ? T('Você') : a.nome })), ...!meu ? [botao('pver', T('Ver perfil'), () => abrir(a.de), 'sec')] : [])]];
    if (a.filme) it.push(linhaFilme(a.filme, '', ...a.filme.som ? [el('a', { id: 'pspot', className: 'bt clara', href: linkMusica(a.filme), target: '_blank', rel: 'noopener', textContent: T('Abrir no Spotify') })] : a.filme.id ? [el('a', { id: 'pimdb', className: 'bt clara', href: `https://www.imdb.com/title/${a.filme.id}/`, target: '_blank', rel: 'noopener', textContent: T('Ver no IMDb') })] : [])); if (a.texto) it.push(el('p', { className: 'dito', textContent: a.texto })); if (a.img > 0) it.push(fotoClique('fd' + a.id, a.id, a.img, 'placa', 320)); it.push(...barraDrop(a));
    const dentro = meu || a.vao.includes(user.uid);
    if (a.tipo == 'topa') {
      for (const u of a.vao) if (u != user.uid) verPerfil(u);
      if (a.vao.length) it.push(el('h3', { textContent: T('Quem vai') }), ...a.vao.map(u => u == user.uid ? el('div', { className: 'linha' }, foto(euFoto()), el('span', {}, el('b', { textContent: T('Você') }))) : linhaPessoa(u)));
      if (!meu && Date.now() < a.hora && (dentro || faltam_(a))) it.push(botao('ptopa', dentro ? T('Não vou mais') : T('Eu topo!'), topar(a), dentro ? 'sec' : 'pri'));
      if (!dentro) it.push(p(T('Encontre em lugar público e avise alguém. A conversa abre para quem topar.')));
    }
    if (a.tipo == 'topa' && dentro && Date.now() < a.hora && faltam_(a)) it.push(botao('pcham', T('Chamar gente'), () => irChamar(a.id), 'sec'));
    if (a.tipo == 'chat' || a.tipo == 'msg' && temRea || a.tipo == 'topa' && dentro) {
      const dica = a.tipo == 'msg' ? T('Responder') : T('Escreva para o grupo'), f = el('form', { className: 'fala' }, el('input', { id: 'ftxt', className: 'txt', maxLength: 200, autocomplete: 'off', placeholder: dica, ariaLabel: dica, value: rascF, oninput: e => { rascF = e.target.value } }), botaoEnviar());
      f.onsubmit = e => { e.preventDefault(); falar() }; const vs = falas.filter(x => !denunciou(x.id) && amizades.get(x.de)?.status != 'bloqueada' && !improprio(x.texto));
      it.push(el('div', { className: 'falas', id: 'falas' }, ...vs.length ? vs.map(x => el('div', { className: x.de == user.uid ? 'eu' : '' }, ...x.de == user.uid ? [] : [el('small', { textContent: String(x.nome) })], el('span', { textContent: String(x.texto) }), ...x.de == user.uid ? [] : [el('button', { id: 'fl' + x.id, className: 'mini exc', textContent: '!', ariaLabel: T('Denunciar'), title: T('Denunciar'), onclick: () => irDenunciar({ tipo: 'fala', cam: ['placas', a.id, 'falas', x.id], chave: x.id, de: x.de, quem: x.nome, txt: x.texto }) })])) : a.tipo == 'msg' ? [] : [p(T('Ninguém falou ainda. Comece a conversa.'))]), f);
    }
    if (meu) it.push(botao('papg', certeza == 'p' ? T('Toque de novo para apagar') : T('Apagar Drop'), confirmar('p', apagarPlaca(a.id)), 'per')); return it;
  },
  chamar: () => {
    const a = placas.get(aberta); if (!vale(a)) return [cab(T('Chamar gente')), p(leuP ? T('Este Drop já saiu do mapa') : T('Carregando…'))];
    const am = amigos().sort((x, y) => nomeDe(x).localeCompare(nomeDe(y)));
    return [cab(T('Chamar gente'), `${a.titulo}, ${horaTopa(a.hora)}`, voltar(() => abrirPlaca(a.id))), p(T('O convite já está no mapa para todos. Chame também quem você quer.')),
      botao('plink', copiou == a.id ? T('Link copiado') : T('Convidar pelo WhatsApp ou link'), linkTopa(a)),
      ...am.map(u => { const ja = a.vao.includes(u) || u == a.de, foi = chamadosC.has(a.id + u); return el('div', { className: 'linha' }, foto(quemE(u)), el('span', {}, el('b', { textContent: nomeDe(u) }), ...ja ? [el('small', { textContent: T('Já vai') })] : foi ? [el('small', { className: 'jafoi', textContent: T('Convite enviado na conversa') })] : []), ...ja || foi ? [] : [botao('ct' + u, T('Convidar'), chamarTopa(a, u), 'sec')]) })];
  },
  avatar: () => {
    avEd ??= sortear(tenho); const falta = faltam(), custa = falta.reduce((n, [k, i]) => n + preco(k, i), 0), saldo = carteira?.saldo ?? 0; const cod = o => AV + codigo({ ...avEd, ...o }), [k, tit, ops] = PARTES.find(x => x[0] == avParte), cor = ops[0][0] == '#', sai = () => { avEd = null; erro = ''; certeza = null; tela = 'eu'; pintar() }, gema = n => el('span', { className: 'preco' }, el('i', { className: 'gema' }), String(n));
    const op = (o, i) => { const b = el('button', { id: 'ao' + i, className: cor ? 'tinta' : 'cara', ariaLabel: (cor ? tit + ' ' + (i + 1) : o) + (tenho(k, i) ? '' : `, ${preco(k, i)} ${preco(k, i) == 1 ? T('rubi') : T('rubis')}`), onclick: () => { avEd[k] = i; certeza = null; erro = ''; pintar() } }, ...tenho(k, i) ? [] : [gema(preco(k, i))], ...cor ? [] : [foto({ foto: cod({ [k]: i }) }), el('small', { textContent: o })]); if (cor) b.style.background = o; b.setAttribute('aria-pressed', avEd[k] == i); return b };
    return [el('div', { className: 'cab' }, redondo(SVG_V, 'avolta', T('Voltar'), sai), el('div', {}, h(T('Seu avatar'))), botao('asorteia', T('Sortear'), () => { avEd = sortear(tenho); certeza = null; pintar() }, 'sec')),
      el('div', { className: 'palco' }, foto({ foto: cod(), disc: disc?.cor }, 'gg')),
      el('div', { className: 'partes' }, ...PARTES.map(([c, t]) => { const b = botao('ap' + c, t, () => { avParte = c; pintar() }, 'esc'); b.setAttribute('aria-pressed', c == k); return b })),
      el('div', { className: cor ? 'tintas' : 'caras', role: 'group', ariaLabel: tit }, ...ops.map(op)),
el('div', { className: 'fim' }, ...!custa ? [botao('asalva', T('Usar este avatar'), () => { const a = { avatar: cod(), usaAv: true }; rasc = { ...rasc, ...a }; if (temNome()) guardaPerfil({ ...perfil, ...a }); sai() })]
        : !temNome() ? [p(T`Itens com rubi: ${custa}. Você ganha rubis em missões depois de criar o perfil.`)]
        : saldo < custa ? [p(T`Esse visual custa ${custa} e você tem ${saldo}.`), botao('aganha', T('Ganhar rubis'), () => { ir('rubis') })]
        : [p(T`Você tem ${saldo}. O que comprar fica seu para sempre.`), botao('acompra', certeza == 'av' ? T('Toque de novo para comprar') : T`Comprar por ${custa} ${custa == 1 ? T('rubi') : T('rubis')}`, confirmar('av', comprarAvatar))])];
  },
  sobre: () => {
    const r = rascSo ??= sobre ? { ...sobre, int: [...sobre.int], proc: [...sobre.proc] } : limpaSobre({});
    const varias = (k, o, max) => el('div', { className: 'partes', role: 'group' }, ...Object.entries(o).map(([v, t]) => { const on = r[k].includes(v), b = botao('s_' + k + v, t, () => { r[k] = on ? r[k].filter(x => x != v) : [...r[k], v]; pintar() }, 'esc'); b.setAttribute('aria-pressed', on); b.disabled = !on && r[k].length >= max; return b }));
    return [cab(T('Sobre mim'), T('Tudo é opcional. Preencha só o que quiser.'), voltar(() => ir('eu'))), el('div', { className: 'grupo' }, gruda(T`Interesses (${r.int.length} de ${MAX_INT})`), varias('int', INTERESSES, MAX_INT)), el('div', { className: 'grupo' }, gruda(T`O que procuro aqui (${r.proc.length} de ${MAX_PROC})`), varias('proc', PROCURA, MAX_PROC)), h3L(T('Mais sobre você')),
      ...ESCRITOS.map(([k, t, ex]) => el('label', { className: 'campo' }, t, el('input', { id: 's_' + k, className: 'txt', maxLength: 40, autocomplete: 'off', placeholder: ex, value: r[k], oninput: e => { r[k] = e.target.value } }))),
      ...DETALHES.map(([k, t, o]) => { const s = el('select', { id: 's_' + k, className: 'txt', onchange: e => { r[k] = e.target.value } }, el('option', { value: '', textContent: T('Prefiro não dizer') }), ...Object.entries(o).map(([v, n]) => el('option', { value: v, textContent: n }))); s.value = r[k]; return el('label', { className: 'campo' }, t, s) }),
      h3L(T('Quem pode ver')), el('div', { className: 'dois', role: 'group' }, ...[['todos', T('Todos')], ['amigos', T('Só amigos')]].map(([v, t]) => { const b = botao('sp' + v, t, () => { r.para = v; pintar() }, 'esc'); b.setAttribute('aria-pressed', r.para == v); return b })), el('div', { className: 'fim' }, botao('ssalva', T('Salvar'), salvarSobre))];
  },
  previa: () => {
    const fr = minhaFrase(), b = blocoSobre(sobre, true), it = [cab(perfil.nome, T('É assim que os outros veem você'), voltar(() => ir('eu')), foto({ ...euPessoa(), uid: user.uid }, 'g'))]; if (disc && TIPOS[disc.cor]) it.push(p(T`Perfil ${TIPOS[disc.cor].nome.toLowerCase()}: ${TIPOS[disc.cor].perfil}`)); if (fr) it.push(el('p', { className: 'dito', textContent: fr }));
    it.push(...b); if (b.length && sobre.para == 'amigos') it.push(p(T('Só seus amigos veem os interesses e detalhes.'), 'dica')); if (!b.length && !fr) it.push(p(T('Seu perfil ainda está vazio. Conte um pouco sobre você.')));
    it.push(botao('pvsobre', T('Editar Sobre mim'), () => { rascSo = null; ir('sobre') }, 'sec')); return it;
  },
  redes: () => {
    rascR ??= { para: 'amigos', ...redes };
    return [cab(T('Suas redes sociais'), T('Cole o link do perfil ou escreva seu @.')), ...Object.keys(REDES).map(k => el('label', { className: 'campo' }, REDES[k][0], el('input', { id: 'r_' + k, className: 'txt', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, placeholder: '@', value: rascR[k] || '', oninput: e => { rascR[k] = e.target.value } }))),
      el('h3', { textContent: T('Quem pode ver') }), el('div', { className: 'dois', role: 'group' }, ...[['amigos', T('Só amigos')], ['todos', T('Todos')]].map(([v, t]) => { const b = botao('p' + v, t, () => { rascR.para = v; pintar() }, 'esc'); b.setAttribute('aria-pressed', rascR.para == v); return b })), botao('rsalva', T('Salvar'), salvarRedes)];
  },
  disc: () => {
    if (disc) {
      const t = TIPOS[disc.cor], total = Object.values(disc.pontos).reduce((a, b) => a + b, 0);
      return [cab(t.nome, t.perfil, foto(euPessoa(), 'g')), p(t.texto), ...Object.keys(TIPOS).map(k => { const v = Math.round(100 * disc.pontos[k] / total), b = el('i'); b.style.cssText = `width:${v}%;background:${TIPOS[k].cor}`; return el('div', { className: 'barra' }, el('span', { textContent: TIPOS[k].perfil }), el('b', { textContent: v + '%' }), el('div', {}, b)) }),
        p(T('Sua borda aparece para quem pode ver você. As porcentagens, só você vê. É um teste simplificado, não uma avaliação psicológica.'))];
    }
    if (!prova) return [cab(T('Descubra sua cor')), p(T('São 20 perguntas rápidas. Escolha sempre a resposta que mais parece com você.')), el('div', { className: 'quatro' }, ...Object.values(TIPOS).map(t => { const b = el('i'); b.style.background = t.cor; return el('div', {}, b, el('b', { textContent: t.nome }), el('small', { textContent: t.perfil })) })),
      p(T('A cor vencedora vira a borda da sua foto. Você só pode fazer uma vez.')), botao('dcomeca', guarda.get('lc_prova') ? T('Continuar o teste') : T('Começar'), comecar), p(T('Vale 3 rubis.'))];
    if (!prova.atual) return erro ? [cab(T('Quase lá')), botao('dsalva', T('Tentar salvar de novo'), salvarDisc)] : [cab(T('Calculando sua cor…'))];
    const n = prova.r.length, b = el('i'); b.style.width = Math.min(n, 20) * 5 + '%';
    return [cab(prova.atual.q, n < 20 ? T`Pergunta ${n + 1} de 20` : T('Desempate')), el('div', { className: 'prog' }, b), ...prova.ops.map(([t, txt], i) => botao('d' + n + '_' + i, txt, () => responder(t), 'resp')),
      ...n ? [botao('dvolta', T('Voltar uma pergunta'), () => { prova.r.pop(); guardarProva(); proxima() }, 'per neutro')] : []];
  },
  ia: () => {
    const m = morador(iaA), a = iaAgora(m), hj = agenda(m, hoje()), st = iaStatus(m.id), am = st == 'amigo', it = [cab(m.nome, am ? TD(a.faz) : minha ? T('Por perto, a cerca de ') + mostraDist(dist(a, minha)) : m.oficio, foto(m, 'g'))];
    it.push(el('p', { className: 'dito', textContent: m.bio }), p(T`Personagem de IA para teste, não é uma pessoa. ${m.oficio}, ${m.idade} anos. Perfil ${TIPOS[m.disc].nome.toLowerCase()}. Os lugares são reais, mas não têm ligação com o personagem.`));
    const lr = am && !a.andando && REAIS[a.onde]; if (lr?.[2]) { const [n, , tipo] = lr, [lat, lng] = PONTOS[a.onde]; it.push(botao('ialug', T('Ver ') + n, () => irLugar(n, n, { id: a.onde, nome: n, tipo, lat, lng }), 'sec')) }
    if (!am) it.push(st ? botao('iacanc', T('Pedido enviado. Cancelar?'), iaPedir(m.id), 'sec') : botao('iapedir', T('Pedir amizade'), iaPedir(m.id, true)), p(st && /^Dormindo/.test(a.faz) ? T`${m.nome} está dormindo e responde quando acordar.` : T('Amigos aparecem em qualquer lugar do mapa e mostram a rotina.')));
    it.push(teclas([['bmural', 'mural', T('Mural'), () => irMural('ia:' + m.id)], ...am ? [['irot', 'relogio', T('Rotina'), 'rotina'], ['isoc', 'grupo', T('Vida social'), 'social'], ['bmais', 'mais', T('Amizade'), 'mais']] : []]));
    if (am && secP == 'rotina') it.push(el('h3', { textContent: T('Rotina de hoje') }), el('div', { className: 'rotina' }, ...hj.flatMap((x, i) => { const at = Date.now() >= x.t && !(Date.now() >= hj[i + 1]?.t); return [el('small', { textContent: horaDe(x.t) }), el('span', { className: at ? 'ja' : '', textContent: TD(x.faz) })] })));
    if (am && secP == 'social') it.push(...Object.entries(m.laços).filter(([id]) => MORADORES.includes(morador(id))).map(([id, t]) => linhaIA(id, t)));
    if (am && secP == 'mais') it.push(botao('iadesf', certeza == 'i' ? T('Toque de novo') : T('Desfazer amizade'), confirmar('i', iaPedir(m.id)), 'sec'));
    return it;
  },
  pessoa: () => {
    const u = sel, x = pessoa(u), a = amizades.get(u), it = [cab(nomeDe(u), maiusc(situacao(x)), foto(quemE(u), 'g'), bandeira('vden', { tipo: 'pessoa', chave: 'p' + u, de: u, quem: nomeDe(u), txt: perfis.get(u)?.frase || '' }))]; const bt = a?.status == 'aceita' && passosDe.get(u); if (bt && bt.bat != null && Date.now() - bt.em < 36e5) it.push(p(T`Bateria do celular: ${bt.bat}%`, bt.bat <= 15 ? 'erro' : '')); if (sosDe(u)) it.push(botao('psos', T('SOS ligado. Ver onde está'), () => verSos(u), 'pri vermelho')); if (TIPOS[x?.disc]) it.push(p(T`Perfil ${TIPOS[x.disc].nome.toLowerCase()}: ${TIPOS[x.disc].perfil}`));
    const fr = perfis.get(u)?.frase; if (fr) it.push(el('p', { className: 'dito', textContent: fr }));
    const am = a?.status == 'aceita', l = lacoDe(u), lk = links(dela), cs = (delasC || []).filter(c => !improprio(c.titulo)), ps = reais().filter(q => q.de == u);
    if (l && !l.ok && l.de != user.uid) it.push(p(T`${nomeDe(u)} quer marcar vocês como: ${LACOS[l.tipo]}`), el('div', { className: 'dois' }, botao('lac', T('Aceitar'), laco(u, { ...l, ok: true })), botao('lrec', T('Recusar'), laco(u), 'sec')));
    if (!a) it.push(botao('vpedir', T('Pedir amizade'), pedir(u)));
    else if (a.status == 'pendente') it.push(...a.de == user.uid ? [botao('vcanc', T('Pedido enviado. Cancelar?'), apagar(u), 'sec')] : [el('div', { className: 'dois' }, botao('vac', T('Aceitar amizade'), aceitar(u)), botao('vrec', T('Recusar'), apagar(u), 'sec'))]);
    it.push(teclas([...falaCom(u) ? [['vmsg', 'conversa', T('Conversa'), () => irConv(u)]] : [], ['bmural', 'mural', T('Mural'), () => irMural(u)], ['bcoms', 'grupo', T('Comunidades'), 'com'], ['bredes', 'rede', T('Redes sociais'), 'redes'], ...am ? [['ldef', 'coracao', l?.ok ? LACOS[l.tipo] : T('Laço'), 'laco']] : [], ['bmais', 'mais', am ? T('Amizade') : T('Mais'), 'mais']]));
    if (!secP) it.push(...souCriador() ? [botao('vdar', T('Dar estrela'), () => irDar(u), 'sec')] : [], ...blocoSobre(sobreDela));
    if (secP == 'com') it.push(...cs.length ? cs.slice(0, 12).map(c => linhaCom(c.com, c.titulo, c.tom, sou(c.com) ? T('Você também participa') : '')) : [p(delasC ? T('Ainda não participa de comunidades.') : T('Carregando…'))]);
    if (secP == 'redes') it.push(lk.length ? el('div', { className: 'redes' }, ...lk) : p(T('Não mostrou redes sociais para você.')));
    if (secP == 'laco' && am) {
      if (l?.ok) it.push(el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: LACOS[l.tipo] }), el('small', { textContent: T('Só vocês dois veem.') })), botao('lsai', certeza == 'l' ? T('Toque de novo') : T('Desfazer'), confirmar('l', laco(u)), 'sec')));
      else if (l && l.de == user.uid) it.push(botao('lcanc', T`${LACOS[l.tipo]}: esperando aceitar. Cancelar?`, laco(u), 'sec'));
      else if (!l) it.push(p(T('O que vocês são? Só vale se a outra pessoa aceitar.')), el('div', { className: 'dois' }, ...Object.entries(LACOS).map(([k, t]) => botao('l_' + k, t, laco(u, { tipo: k, de: user.uid, ok: false }), 'esc'))));
    }
    if (secP == 'mais') it.push(...am ? [botao('vdesf', certeza == 'd' + u ? T('Toque de novo') : T('Desfazer amizade'), confirmar('d' + u, apagar(u)), 'sec')] : [], botao('vbloq', certeza == 'b' + u ? T('Toque de novo para bloquear') : T('Bloquear'), confirmar('b' + u, bloquear(u)), 'per'));
    if (!am && x && !x.exato) it.push(p(T('Esta pessoa mostra só uma área de cerca de 1 km.')));
    return it;
  }
};
Object.assign(TELAS, {
  cadastro: () => {
    if (cad === undefined) return [p(T('Carregando…'))];
    if (cad?.menor) return [h(T('O LiveCity é só para maiores de 18 anos')), p(T('Pela data informada, você ainda não pode usar o app. Sua posição não aparece para ninguém.')), botao('vsair', T('Sair da conta'), deslogar, 'sec'), botao('vconta', T('Apagar minha conta'), () => ir('conta'), 'per neutro')];
    const n = nasceu(rascCad.nasc), m = f => e => { f(e); if (certeza == 'cad') { certeza = null; pintar() } };
    return [h(T('Confirme que você tem 18 anos')), p(T('O LiveCity mostra pessoas no mapa, por isso é só para maiores de idade.')),
      el('label', {}, T('Data de nascimento'), el('input', { id: 'cnasc', className: 'txt', inputMode: 'numeric', autocomplete: 'bday', maxLength: 10, placeholder: T('dd/mm/aaaa'), value: rascCad.nasc, oninput: m(e => { rascCad.nasc = e.target.value = mascData(e.target.value) }) })),
      ...exigeCpf ? [el('label', {}, 'CPF', el('input', { id: 'ccpf', className: 'txt', inputMode: 'numeric', autocomplete: 'off', maxLength: 14, placeholder: '000.000.000-00', value: rascCad.cpf, oninput: m(e => { rascCad.cpf = e.target.value = so(e.target.value).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/(\d{3})(\d{1,2})$/, (t, a, b, i) => i == 8 ? a + '-' + b : t) }) }))] : [],
      p(T('Usamos só para confirmar sua idade. Outras pessoas não veem; só você e a administração do app têm acesso.'), 'dica'), textos(T('Ao continuar, você aceita os ')),
      botao('cadok', certeza == 'cad' ? T`Confirmar: nasci em ${rascCad.nasc}` : T('Continuar'), enviarCad, enviando ? 'pri espera' : 'pri'), botao('vsair', T('Sair da conta'), deslogar, 'sec')];
  },
  selfie: () => {
    if (ver === undefined) return [p(T('Carregando…'))]; const r = selfieR?.r, sair = botao('vsair', T('Sair da conta'), deslogar, 'sec');
    if (r == 'limite') return [h(T('Não deu para confirmar sua idade')), p(T('Você usou todas as tentativas. Peça ajuda ao suporte.')), botao('ssup', T('Falar com o suporte'), () => { enviado = false; ir('suporte') }), sair];
    return [h(r == 'analise' ? T('Sua verificação está em análise') : T('Falta uma selfie')), p(r == 'analise' ? T('Avisamos aqui assim que terminar.') : r == 'recusada' ? T`Essa selfie não foi aprovada. Você ainda tem ${conta(selfieR.restam, T('tentativa'), T('tentativas'))}. Procure um lugar claro e tire os óculos.` : T('Leva cerca de um minuto e confirma que você tem 18 anos. Em alguns casos, também pede um documento.')),
      p(T('Quem analisa é a Didit, empresa especializada. O LiveCity guarda só o resultado e pede que a imagem seja apagada em seguida.'), 'dica'),
      ...r == 'analise' ? [botao('sver', T('Atualizar'), conferirSelfie)] : [botao('sfazer', r == 'recusada' ? T('Tentar de novo') : T('Aceitar e fazer a selfie'), fazerSelfie, enviando ? 'pri espera' : 'pri')], ...exige ? [] : [botao('sdepois', T('Agora não'), () => { depois = true; ir('') }, 'sec')], sair];
  },
  loja: () => {
    const l = lojas.get(lojaA) || (lojaA == user.uid ? minhaL : null); if (!l) return [cab(T('Loja')), p(T('Esta loja saiu do mapa.'))]; const of = ofertaHoje(l), dr = dropDe(l.id), minhaA = l.id == user.uid;
    return [cab(l.nome, tipoL(l.tipo) + T(' · Loja parceira'), minhaA ? voltar(irMinhaLoja) : null, minhaA ? null : bandeira('lden', { tipo: 'loja', chave: 'loja' + l.id, de: l.id, quem: l.nome, txt: [l.nome, l.sobre, of].filter(Boolean).join('. ') })), ...dr ? [el('div', { className: 'oferta' }, el('small', { textContent: 'Drop · ' + resta(dr) }), el('b', { textContent: dr.titulo }), ...dr.texto ? [el('span', { textContent: dr.texto })] : []), ...dr.img > 0 ? [fotoClique('fd' + dr.id, dr.id, dr.img, 'placa', 320)] : [], ...barraDrop(dr)] : [], ...of ? [el('div', { className: 'oferta' }, el('small', { textContent: T('Oferta de hoje') }), el('b', { textContent: of }))] : [], ...blocoShop(l), ...l.sobre ? [p(l.sobre)] : [], ...l.horario ? [p(T('Horário: ') + l.horario)] : [], ...blocoCamps(l), ...blocoCupom(l), ...aquiL(l),
      ...l.zap ? [el('a', { className: 'bt', href: 'https://wa.me/' + l.zap, target: '_blank', rel: 'noopener', textContent: T('Chamar no WhatsApp') })] : [], ...l.insta ? [el('a', { className: 'bt clara', href: 'https://www.instagram.com/' + l.insta, target: '_blank', rel: 'noopener', textContent: 'Instagram' })] : [], el('a', { className: 'bt clara', href: `https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lng}`, target: '_blank', rel: 'noopener', textContent: T('Como chegar') }), botao('lmanda', copiou == 'loja' ? T('Link copiado') : T('Compartilhar'), mandarLoja(l), 'sec'), ...dr ? [minhaA ? botao('papg', certeza == 'p' ? T('Toque de novo para apagar') : T('Apagar Drop'), confirmar('p', apagarPlaca(dr.id)), 'per') : botao('pden', T('Denunciar Drop'), () => irDenunciar({ tipo: 'drop', cam: ['placas', dr.id], chave: dr.id, x: dr, de: dr.de, quem: dr.nome, txt: [dr.titulo, dr.texto].filter(Boolean).join('. '), img: dr.img }), 'per')] : []];
  },
  juntas: () => {
    const j = juntas, t = j ? porEstrela(j.ids.map(id => lojas.get(id)).filter(abertaL)) : [], q = semAcento(junta(j?.busca || '')), l = q ? t.filter(x => semAcento([x.nome, tipoL(x.tipo), x.piso, chamaL(x)].join(' ')).includes(q)) : t;
    return [cab(j?.nome || T('Lojas'), conta(t.length, T('loja'), T('lojas'))), ...t.length > 6 ? [el('input', { id: 'jbusca', className: 'txt', type: 'search', maxLength: 40, autocomplete: 'off', placeholder: T('Nome, tipo ou piso'), value: j.busca, oninput: e => { j.busca = e.target.value; pintar() } })] : [],
      ...l.map(x => { const of = chamaL(x); return el('button', { id: 'jl' + x.id, className: 'linha ljl', onclick: () => irLoja(x.id) }, bolaL(x), el('span', {}, el('b', { textContent: x.nome }), el('small', { textContent: x.piso || tipoL(x.tipo) }), ...of ? [el('small', { className: 'ofl', textContent: of })] : [])) }), ...l.length ? [] : [p(T('Nenhuma loja encontrada.'))],
      ...j?.s ? [botao('jmapa', T('Ver as lojas no mapa'), () => { const s = j.s; ir(''); livre = true; mapa.setView([s.lat, s.lng], PERTO_S, { animate: false }) }, 'sec')] : []];
  },
  minhaloja: () => {
    const v = voltar(() => ir('config')), l = minhaL; if (!l) return [cab(T('Minha loja'), '', v), p(T('Coloque sua loja no mapa, com oferta do dia e cupom. É grátis para sempre.')), botao('lnova', T('Cadastrar minha loja'), editarLoja)];
    if (l.status != 'ativa') return [cab(l.nome, { pendente: T('Em análise'), recusada: T('Não aprovada'), pausada: T('Pausada') }[l.status] || '', v), p({ pendente: T('Recebemos seu pedido. A loja aparece no mapa assim que for aprovada.'), recusada: T('Confira os dados e envie de novo.'), pausada: T('Sua loja está fora do mapa. Fale com o suporte para voltar.') }[l.status] || ''), ...l.status == 'pausada' ? [] : [botao('leditar', T('Editar dados'), editarLoja, 'sec')], botao('lapagar', certeza == 'loja' ? T('Toque de novo para apagar') : T('Apagar minha loja'), confirmar('loja', tentar(() => apagarLoja(user.uid))), 'per')];
    const vale = l.ate > Date.now(), sete = (numerosL || []).filter(n => n.dia > hoje() - 7), soma = k => sete.reduce((s, n) => s + n[k], 0), cs = cuponsL || [], valem = cs.filter(c => !c.usado && Date.now() - c.em < 864e5), novos = cs.filter(c => Date.now() - c.em < NOVO_CUPOM);
    const mc = Array.isArray(minhasCamp) ? minhasCamp : [], somaC = k => mc.reduce((t, c) => t + c[k], 0), dr = dropDe(user.uid), of = ofertaHoje(l);
    return [cab(l.nome, vale ? T('No mapa') : T('Fora do mapa'), v), ...vale ? [] : [p(T('Fale com o suporte para voltar ao mapa.'))],
      el('div', { className: 'bloco grade' }, opcao('ldrop', 'Drop', '', dropLoja, 'mapa'), opcao('cpnova', T('Novo cupom'), '', novaCp, 'presente'), opcao('cpvalidar', T('Validar QR'), '', irValidar, 'qr')),
      ...dr ? [el('button', { id: 'lvd', className: 'oferta', onclick: () => irLoja(user.uid) }, el('small', { textContent: 'Drop · ' + resta(dr) }), el('b', { textContent: dr.titulo }))] : [],
      el('label', {}, T('Oferta de hoje'), el('input', { id: 'loferta', className: 'txt', maxLength: 80, autocomplete: 'off', placeholder: T('Ex.: Pão quente às 17h'), value: rascO, oninput: e => { rascO = e.target.value } })), botao('lpubo', of ? T('Atualizar oferta') : T('Publicar oferta grátis'), publicarOferta, enviando ? 'pri espera' : 'pri'), p(dr ? T('Fica na página da loja até meia-noite. No mapa, aparece o Drop.') : T('Aparece no mapa até meia-noite.'), 'dica'),
      h3L(T('Cupons')), ...minhasCamp === null ? [p(T('Carregando…'))] : minhasCamp == 'sem' ? [p(T('Não deu para carregar os cupons. Tente de novo.'))] : mc.length ? mc.slice(0, 12).map(c => el('div', { className: 'linha cpl' }, el('span', {}, el('b', { textContent: c.titulo }), el('small', { textContent: T`${c.pegos} de ${c.total} pegos · ${c.usados} usados` }), el('small', { textContent: corre(c) ? sobra(c) ? T('Até ') + diaMes(c.fim) : T('Esgotado') : T('Encerrado') })), ...corre(c) ? [botao('ce' + c.id, certeza == 'cp' + c.id ? T('Toque de novo') : T('Encerrar'), encerrarCp(c), 'sec')] : [])) : [p(T('Nenhum cupom ainda.'))],
      ...l.cupom ? [h3L(T('Cupons para usar')), ...valem.length ? valem.map(c => el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: c.cod + ' · ' + c.nome }), el('small', { textContent: c.texto })), botao('cu' + c.id, T('Usar'), usarCupom(c), 'pri'))) : [p(T('Nenhum cupom esperando. Confira o código do cliente aqui.'))], botao('lreler', T('Atualizar lista'), irMinhaLoja, 'sec')] : [],
      h3L(T('Resultados')), numerosL ? el('div', { className: 'numeros numl' }, ...[[soma('v'), T('viram em 7 dias')], [somaC('pegos'), T('cupons pegos')], [somaC('usados'), T('cupons usados')], ...soma('c') ? [[soma('c'), 'check-ins']] : [], ...l.cupom && novos.length ? [[novos.filter(c => c.usado).length, T('usados')]] : []].map(([n, t]) => el('div', {}, el('b', { textContent: n }), el('small', { textContent: t })))) : p(T('Carregando…')),
      h3L(T('Divulgar')), el('div', { className: 'bloco grade' }, opcao('lqr', T('QR do balcão'), '', () => { ir('qrloja'); fazerQr(linkLoja(user.uid)); pintar() }, 'qr'), opcao('lmanda', copiou == 'loja' ? T('Link copiado') : T('Compartilhar'), '', mandarLoja(l), 'envia'), opcao('lver', T('Ver como cliente'), '', () => irLoja(user.uid), 'olho')),
      botao('leditar', T('Editar dados'), editarLoja, 'sec'), botao('lapagar', certeza == 'loja' ? T('Toque de novo para apagar') : T('Apagar minha loja'), confirmar('loja', tentar(async () => { await apagarLoja(user.uid); mudouL(null) })), 'per')];
  },
  qrloja: () => { const l = minhaL; if (!l) return [p(T('Carregando…'))]; const k = linkLoja(user.uid), q = el('div', { id: 'qrimg', ariaLabel: T('QR da loja') }); if (qrM?.k == k && qrM.d) q.innerHTML = `<svg viewBox="-3 -3 ${qrM.n + 6} ${qrM.n + 6}" role="img" shape-rendering="crispEdges"><path fill="#101113" d="${qrM.d}"/></svg>`; return [cab(T('QR do balcão'), T('O cliente aponta a câmera e vê suas ofertas e cupons.'), voltar(irMinhaLoja)), el('div', { className: 'qr' }, el('b', { textContent: l.nome }), q, p(T('Pegue seu cupom no LiveCity'), 'dica')), p(T('Tire um print para imprimir ou deixar no caixa.'), 'dica')] },
  primeiros: () => [cab(T('Primeiros passos'), feitosPP() == 3 ? T('Tudo pronto!') : T`${feitosPP()} de 3 feitos`), ...PRIMEIROS.map(([k, t, s, ok, fn], i) => ok() ? el('div', { className: 'linha feito' }, el('i', { className: 'npasso', textContent: '✓' }), el('span', {}, el('b', { textContent: t }))) : (b => { b.prepend(el('i', { className: 'npasso', textContent: i + 1 })); return b })(opcao('pp' + k, t, s, fn))),
    feitosPP() == 3 ? botao('ppok', T('Voltar ao mapa'), () => ir('')) : botao('ppnao', T('Não mostrar mais'), () => { marca('lc_pp', user.uid); ir('') }, 'sec')],
  novacamp: () => {
    const r = rascCp; if (!r) return [p(T('Carregando…'))]; return [cab(T('Novo cupom'), T('A pessoa pega no app e mostra o QR no caixa.'), voltar(irMinhaLoja)), ...camposCp(r), botao('cpcria', T('Criar cupom'), criarCp, enviando ? 'pri espera' : 'pri')];
  },
  validar: () => {
    const v = voltar(minhaL?.status == 'ativa' ? irMinhaLoja : () => ir('')), x = vale_, outro = (t = T('Validar outro')) => botao('voutro', t, irValidar, 'sec'); if (!x && minhaL?.status != 'ativa') return [cab(T('Validar cupom'), '', v), p(T('Só lojas aprovadas validam cupons.'))];
    if (x?.lendo) return [cab(T('Validar cupom'), '', v), p(T('Conferindo…'))];
    const dados = c => [el('b', { textContent: c.titulo }), ...c.regra ? [el('span', { textContent: c.regra })] : [], el('span', { textContent: c.nome + ' · ' + c.cod })];
    if (x?.ok) return [cab(T('Validar cupom'), '', v), el('div', { className: 'camp bom' }, el('strong', { textContent: T('✓ Cupom validado') }), ...dados(x.c)), outro()];
    if (x?.ruim) return [cab(T('Validar cupom'), '', v), el('div', { className: 'camp mau' }, el('strong', { textContent: x.ruim }), ...x.c ? dados(x.c) : []), ...minhaL?.status == 'ativa' ? [outro(T('Tentar outro'))] : []];
    if (x?.c) return [cab(T('Validar cupom'), '', v), el('div', { className: 'camp bom' }, el('strong', { textContent: T('Cupom válido') }), ...dados(x.c), el('small', { textContent: T('Vale até ') + diaMes(x.c.ate) })), botao('vusar', T('Confirmar uso'), usarVale, enviando ? 'pri espera' : 'pri'), outro(T('Cancelar'))];
    const f = el('form', { className: 'fala' }, el('input', { id: 'vcod', className: 'txt', maxLength: 6, autocomplete: 'off', autocapitalize: 'characters', placeholder: T('Código do cupom'), ariaLabel: T('Código do cupom') }), el('button', { className: 'pri', textContent: T('Conferir') })); f.onsubmit = e => { e.preventDefault(); const c = $('vcod').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length == 6) conferirVale('', c); else { camErro = T('O código tem 6 letras e números.'); pintar() } };
    const i = el('input', { type: 'file', accept: 'image/*', hidden: true, id: 'vfoto' }); i.setAttribute('capture', 'environment'); i.onchange = () => fotoQr(i.files[0]);
    return [cab(T('Validar cupom'), T('Aponte para o QR do cliente.'), v), ...camS ? [el('div', { className: 'mira' }, videoQ())] : [], ...camErro ? [p(camErro)] : [], f, el('label', { className: 'bt clara', tabIndex: 0 }, T('Tirar foto do QR'), i)];
  },
  cupom: () => {
    const c = cupA; if (!c) return [p(T('Carregando…'))]; const v = voltar(c.de == 'loja' && lojas.has(c.loja) ? () => irLoja(c.loja) : irCupons), k = linkCup(c);
    if (!valeCup(c)) return [cab(c.lojan, '', v), el('div', { className: 'camp ' + (c.usado ? 'bom' : 'mau') }, el('strong', { textContent: c.usado ? T('✓ Cupom usado') : T('Esse cupom venceu.') }), el('b', { textContent: c.titulo }))];
    const q = el('div', { id: 'qrimg', ariaLabel: T('QR do cupom') }); if (qrM?.k == k && qrM.d) q.innerHTML = `<svg viewBox="-3 -3 ${qrM.n + 6} ${qrM.n + 6}" role="img" shape-rendering="crispEdges"><path fill="#101113" d="${qrM.d}"/></svg>`;
    return [cab(c.lojan, T('Mostre este QR no caixa.'), v), el('div', { className: 'qr' }, el('b', { textContent: c.titulo }), q, el('b', { className: 'cod', textContent: c.cod }), ...c.regra ? [p(c.regra)] : [], p(T('Vale até ') + diaMes(c.ate) + ', ' + horaCurta(c.ate), 'dica'))];
  },
  cupons: () => {
    const v = voltar(() => ir('config')), meus = [...meusCup?.values() || []].sort((a, b) => valeCup(b) - valeCup(a) || b.em - a.em), l = abertas().filter(([, c]) => !meusCup?.has(c.id)).sort((a, b) => minha ? dist(a[0], minha) - dist(b[0], minha) : 0).slice(0, 40);
    return [cab(T('Cupons'), '', v), ...meus.length ? [h3L(T('Meus cupons')), ...meus.slice(0, 20).map(c => opcao('mc' + c.camp, c.titulo, c.lojan + ' · ' + (c.usado ? T('Usado') : valeCup(c) ? T('Vale até ') + diaMes(c.ate) : T('Venceu')), () => irCupom(c), 'loja'))] : [],
      h3L(T('Para pegar')), ...l.length ? l.map(([l, c]) => opcao('ac' + c.id, c.titulo, [l.nome, minha && mostraDist(dist(l, minha)), T('Restam ') + sobra(c)].filter(Boolean).join(' · '), () => irLoja(l.id), 'loja')) : [p(T('Nenhum cupom aberto agora. As lojas do bairro publicam aqui.'))]];
  },
  lojaform: () => {
    if (!rascL) return [p(T('Carregando…'))]; const c = (id, r, k, o = {}) => el('label', {}, r, el('input', { id, className: 'txt', autocomplete: 'off', value: rascL[k], oninput: e => { rascL[k] = e.target.value }, ...o }));
    const s = el('select', { id: 'ltipo', className: 'txt', onchange: e => { rascL.tipo = e.target.value } }, ...Object.entries(TIPOS_MAPA).filter(([k]) => k != 'empresa').map(([k, [t]]) => el('option', { value: k, textContent: t }))); s.value = rascL.tipo;
    return [cab(minhaL ? T('Editar loja') : T('Cadastrar loja'), T('Nome, tipo, documento e lugar passam por aprovação.'), voltar(irMinhaLoja)), c('lnome', T('Nome da loja'), 'nome', { maxLength: 40 }), el('label', {}, T('Tipo'), s), c('ldoc', T('CNPJ, ou CPF se for autônomo'), 'doc', { maxLength: 18, placeholder: T('Só a administração do app vê') }),
      h3L(T('Onde fica')), botao('laquilo', rascL.lat != null ? T('✓ Lugar marcado. Marcar onde estou') : T('Estou na loja agora'), () => { if (minha) return marcarL([minha.lat, minha.lng]); erro = T('Ligue sua localização ou digite o endereço.'); pintar() }, 'sec'), c('lfim', T('Ou digite o endereço'), 'fim', { maxLength: 150, placeholder: T('Rua, número, bairro, cidade') }), botao('lachar', T('Achar no mapa'), acharFim, 'sec'),
      ...temShop ? [c('lshopn', T('Shopping ou galeria (opcional)'), 'shopping', { maxLength: 40, placeholder: T('Deixe vazio se for loja de rua') }), ...sugS.filter(n => n != rascL.shopping).length && !rascL.shopping ? [el('div', { className: 'sugs' }, ...sugS.map((n, i) => botao('ls' + i, n, () => { rascL.shopping = n; pintar() }, 'sec')))] : [], c('lpiso', T('Piso e número'), 'piso', { maxLength: 20, placeholder: T('Ex.: 2º piso, loja 214') })] : [],
      h3L(T('Para os clientes')), ...minhaL?.cupom ? [c('lcup', T('Cupom de check-in (opcional)'), 'cupom', { maxLength: 60, placeholder: T('Ex.: 10% no café') })] : [], c('lzap', T('WhatsApp com DDD'), 'zap', { inputMode: 'tel', maxLength: 20 }), c('linsta', 'Instagram', 'insta', { maxLength: 31, autocapitalize: 'none', placeholder: '@sualoja' }), c('lhor', T('Horário'), 'horario', { maxLength: 60, placeholder: T('Seg a sáb, 8h às 18h') }), c('lsobre', T('Sobre'), 'sobre', { maxLength: 200 }),
      botao('lenviar', minhaL ? T('Salvar') : T('Enviar para aprovação'), enviarLoja, enviando ? 'pri espera' : 'pri')];
  },
  painel: telaPainel,
  aprovar: () => {
    const v = voltar(() => ir('config')), ps = pendentes(), outras = (todasL || []).filter(l => l.status != 'pendente');
    return [cab(T('Lojas do bairro'), todasL ? T`${ps.length} para aprovar` : T('Carregando…'), v), ...ps.flatMap(l => [h3L(l.nome), p([tipoL(l.tipo), docsL.get(l.id) && (docsL.get(l.id).length == 11 ? 'CPF ' : 'CNPJ ') + mostraDoc(docsL.get(l.id)), l.zap && 'WhatsApp ' + l.zap, l.insta && '@' + l.insta, l.cupom && T('Cupom: ') + l.cupom, l.shopping, l.piso, l.sobre].filter(Boolean).join(' · ')),
      ...docsL.get(l.id)?.length == 14 ? [el('a', { className: 'bt clara', href: 'https://solucoes.receita.fazenda.gov.br/servicos/cnpjreva/cnpjreva_solicitacao.asp', target: '_blank', rel: 'noopener', textContent: T('Conferir na Receita') })] : [], el('a', { className: 'bt clara', href: `https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`, target: '_blank', rel: 'noopener', textContent: T('Ver o lugar') }),
      botao('ap' + l.id, l.ate > Date.now() ? T('Aprovar mudança') : T('Aprovar'), decidir(l, 'ativa', SEMPRE)), botao('re' + l.id, T('Recusar'), decidir(l, 'recusada', l.ate || Date.now()), 'per')]),
      ...outras.length ? [h3L(T('Já vistas')), ...outras.map(l => el('div', { className: 'linha' }, el('span', {}, el('b', { textContent: l.nome }), el('small', { textContent: l.status == 'ativa' ? l.ate > Date.now() ? T('No mapa') : T('Fora do mapa') : l.status == 'pausada' ? T('Pausada') : T('Recusada') })), ...l.status == 'recusada' || l.status == 'ativa' && l.ate >= SEMPRE ? [] : [botao('ma' + l.id, l.status == 'pausada' ? T('Voltar ao mapa') : T('Sem prazo'), decidir(l, 'ativa', SEMPRE), 'sec')], ...l.status == 'ativa' ? [botao('pa' + l.id, T('Pausar'), decidir(l, 'pausada', l.ate), 'sec')] : []))] : []];
  },
});
const quandoConv = u => { const c = convDe(u); return c ? quando(c.ult) : 0 };
const hora = ms => { const d = new Date(ms), h = d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }); return d.toDateString() == new Date().toDateString() ? h : dia(ms) + ', ' + h };
const escrever = (dica, max, fn) => { const f = el('form', { className: 'fala' }, el('input', { id: 'ftxt', className: 'txt', maxLength: max, autocomplete: 'off', enterKeyHint: 'send', placeholder: dica, ariaLabel: dica, value: rascF, oninput: e => { rascF = e.target.value } }), botaoEnviar()); f.onsubmit = e => { e.preventDefault(); fn(); $('ftxt')?.focus({ preventScroll: true }) }; return f }; // o cursor continua no campo: Enter envia a próxima
function recado(r, dono, cam) {
  const meu = r.de == user.uid, k = 'r' + r.id, ap = meu || dono;
  return el('div', { className: meu ? 'eu' : '' }, ...meu ? [] : [el('small', { textContent: r.nome })], el('span', { textContent: r.texto }), el('button', { id: k, className: 'mini', textContent: certeza == k ? T('Toque de novo') : ap ? T('Apagar') : '!', ...ap ? {} : { className: 'mini exc', ariaLabel: T('Denunciar'), title: T('Denunciar') }, onclick: ap ? confirmar(k, apagarEm(cam)) : () => irDenunciar({ tipo: cam[0] == 'posts' ? 'comentario' : 'resposta', cam, chave: r.id, x: r, de: r.de, quem: r.nome, txt: r.texto }) }));
}
let anterior = '';
// Troca o conteúdo sem tirar do lugar o campo em que a pessoa está digitando (no iPhone isso fecharia o teclado)
function trocar(f, it) {
  const id = document.activeElement?.id, a = id && [...f.children].find(e => e.contains(document.activeElement)), n = a && it.find(e => e.id == id || e.querySelector('#' + CSS.escape(id)));
  if (!a || !n || !document.activeElement.matches('input,textarea') || a.outerHTML != n.outerHTML) { f.replaceChildren(...it); if (id && $(id)) $(id).focus({ preventScroll: true }); return }
  const campo = document.activeElement, novo = n.id == id ? n : n.querySelector('#' + CSS.escape(id)); if (campo.value != novo.value) campo.value = novo.value;
  for (const e of [...f.children]) if (e != a) e.remove(); const i = it.indexOf(n); a.before(...it.slice(0, i)); a.after(...it.slice(i + 1));
}
let comBarra = false;
// Voltar arrastando, como no iPhone: a tela acompanha o dedo, com a anterior aparecendo por baixo. "antes" guarda uma cópia das telas de onde a pessoa veio
const GESTO = IOS, antes = []; let telaS = '', passando = false;
const guardaAntes = f => {
  const s = [tela, sel, convA, postA, comA, topA].join(); if (!GESTO || s == telaS) return;
  const i = antes.findIndex(x => x.s == s); if (!tela || $('abas').querySelector(`[data-t="${tela}"]`)) antes.length = 0; else if (i >= 0) antes.length = i; else if (!f.hidden && !passando) { // a que mudou de novo na mesma hora é só passagem
    const c = f.cloneNode(true); c.removeAttribute('aria-live'); c.inert = true; antes.push({ s: telaS, c, y: f.scrollTop, fy: $('falas')?.scrollTop }); if (antes.length > 8) antes.shift() }
  telaS = s; passando = true; setTimeout(() => passando = false)
};
if (GESTO) {
  const f = $('folha'), app = $('app'), saida = () => f.querySelector('#volta') || f.querySelector('#fechar'); let g = null, indo = false;
  const solta = t => { for (let e = t; e && e != f; e = e.parentElement) { if (e.matches('input,textarea,select,canvas,video,.aberta')) return false; if (e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return false } return true };
  const poe = x => { const p = Math.min(1, Math.abs(x) / f.offsetWidth); f.style.transform = `translateX(${x}px)`; if (g.c) g.c.style.transform = `translateX(${-g.lado * (1 - p) * 25}%)` };
  const move = e => {
    if (!g) return; const t = e.touches[0]; if (e.touches.length > 1 && !g.lado) return void (g = null);
    const dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.lado) {
      if (Math.hypot(dx, dy) < 10) return; const lado = dx > 0 ? 1 : -1;
      if (Math.abs(dx) < Math.abs(dy) * 1.3 || !(lado > 0 ? g.esq : g.dir) || !saida() && !f.classList.contains('cheia')) return void (g = null);
      g.lado = lado; if (f.contains(document.activeElement)) document.activeElement.blur(); app.classList.add('voltando'); f.style.transition = 'none';
      const a = antes.at(-1); if (a) { g.c = a.c; g.c.style.cssText = 'z-index:2;transition:none'; f.after(g.c); g.c.scrollTop = a.y; const q = g.c.querySelector('#falas'); if (q) q.scrollTop = a.fy }
    }
    e.preventDefault(); g.dx = g.lado > 0 ? Math.max(0, dx) : Math.min(0, dx); poe(g.dx);
    const h = Date.now(); g.r = [...g.r, [h, g.dx]].filter(x => h - x[0] < 100);
  };
  const fim = e => {
    const q = g; for (const n of ['touchmove', 'touchend', 'touchcancel']) e.target.removeEventListener(n, n == 'touchmove' ? move : fim);
    if (!q?.lado) return void (g = null); const d = Math.abs(q.dx), h = Date.now(), k = q.r.find(x => h - x[0] < 100), v = k ? (q.dx - k[1]) * q.lado / Math.max(16, h - k[0]) : 0, vai = e.type == 'touchend' && v > -.2 && (d > f.offsetWidth * .35 || d > 30 && v > .3);
    indo = true; for (const x of [f, q.c]) if (x) x.style.transition = 'transform .24s cubic-bezier(.2,.8,.2,1)'; void f.offsetWidth; poe(vai ? q.lado * f.offsetWidth : 0); g = null;
    setTimeout(() => { if (vai) { const b = saida(); b ? b.click() : ir('') } q.c?.remove(); f.style.transition = f.style.transform = ''; app.classList.remove('voltando'); indo = false }, 250);
  };
  f.addEventListener('touchstart', e => {
    if (indo || e.touches.length > 1) return void (g?.lado || (g = null)); const t = e.touches[0], x = t.clientX;
    g = { x, y: t.clientY, dx: 0, r: [], esq: x < 30 || solta(e.target), dir: x > innerWidth - 30 && !e.target.closest('.convl') };
    // no próprio alvo: se a tela for redesenhada no meio do gesto, o fim ainda chega aqui
    e.target.addEventListener('touchmove', move, { passive: false }); e.target.addEventListener('touchend', fim); e.target.addEventListener('touchcancel', fim);
  }, { passive: true });
}
larga.addEventListener('change', () => pintar());
function pintar() {
  if (tela == 'pessoa' && !sel) tela = '';
  if (cad?.nasc && souCriador() && Date.now() - todasEm > 6e5) { todasEm = Date.now(); lerTodas().catch(e => console.warn(e)) } // pedidos de loja novos
  const falta = pede(); if (falta && tela != 'conta' && !(falta == 'selfie' && tela == 'suporte')) tela = falta; else if (!falta && ['cadastro', 'selfie'].includes(tela)) tela = temNome() ? '' : 'eu'; if (falta == 'selfie' && ver === null && !conferiu) { conferiu = true; conferirSelfie() }
  if (user && provouR != user.uid && temNome()) { provouR = user.uid; provaRea() }
  if (user && temNome() && !temJogo && provouJ != user.uid) { provouJ = user.uid; provaJogo() }
  ouvirFalas(user && tela == 'placa' && (q => q && (q.tipo == 'chat' || q.tipo == 'msg' && temRea || q.tipo == 'topa' && (q.de == user.uid || q.vao.includes(user.uid))))(placas.get(aberta)) ? aberta : null);
  verRedes(user && tela == 'pessoa' ? sel : null); ouvirTelas(); ouvirDigita();
  const pronto = !carregando, f = $('folha'), it = pronto && TELAS[tela] ? TELAS[tela]() : [];
  if (erro) it.push(p(erro, 'erro'));
  // Só troca a folha quando algo mudou, para não perder toques a cada leitura do GPS
  const novo = tela + sel + '|' + it.map(e => e.outerHTML).join('') + (rasc ? rasc.foto + rasc.cor + rasc.usaAv : '');
  if (novo != pintado) {
    const topo = f.scrollTop, fa = anterior == tela && $('falas'), lendo = fa && fa.scrollHeight - fa.scrollTop - fa.clientHeight > 120 ? fa.scrollTop : null; pintado = novo; guardaAntes(f); trocar(f, it); f.hidden = !it.length;
    f.scrollTop = anterior == tela ? topo : 0; anterior = tela; const fl = $('falas'); if (fl) fl.scrollTop = lendo ?? fl.scrollHeight; for (const q of f.querySelectorAll('[data-p]')) olhos.observe(q); if (erro) f.querySelector('.erro')?.scrollIntoView({ block: 'nearest' });
  }
  const aba = temNome() && ABAS[tela] || ''; f.classList.toggle('cheia', !!aba); f.classList.toggle('vitrine', vitrine()); porExemplos(); f.classList.toggle('conversa', tela == 'conversa'); $('abas').hidden = !user || !temNome() || falta; if ($('app').classList.toggle('combarra', !$('abas').hidden) != comBarra) { comBarra = !comBarra; mapa.invalidateSize({ animate: false }) }
  for (const b of $('abas').children) b.setAttribute('aria-current', b.dataset.t == (aba || 'mapa') ? 'page' : 'false');
  if (user) for (const [id, q] of [['namig', pedidos().length + propostas().length], ['nmural', novidades().length], ['nconv', naoLidas()]]) { $(id).hidden = !q; $(id).textContent = q > 9 ? '9+' : q }
  $('topo').hidden = !user || !temNome() || falta; ouvirGente(); const ng = gentes() + (user ? densC.length + pendentes().length : 0); $('bconf').classList.toggle('tem', ng > 0); $('bconf').dataset.n = ng ? noventa(ng) : ''; $('bconf').ariaLabel = T('Configurações') + (ng ? ', ' + conta(noventa(ng), T('novo'), T('novos')) : ''); const n = user ? pedidos().length + propostas().length + novidades().length + dropsNovos().length + statusNovos().length + muralNovos().length + pendentes().length : 0; $('aviso').hidden = !n; $('aviso').textContent = n > 9 ? '9+' : n; $('bsino').ariaLabel = n ? T`Avisos, ${conta(n, T('novo'), T('novos'))}` : T('Avisos');
  const nf = user ? fogo() : 0, eu = foto(user ? euFoto() : euPessoa()).outerHTML + (nf ? `<b class="fogo">${CHAMA}${nf}</b>` : ''); if ($('beu').dataset.h != eu) { $('beu').innerHTML = eu; $('beu').dataset.h = eu }
  $('bver').className = modo == 'nada' ? 'inv' : 'vis'; $('bver').lastElementChild.textContent = modo == 'todos' && soArea() ? T('Todos, 1 km') : NOME_VE[modoVe()]; if (user && temNome() && modo != 'nada') { const so = escondido(), g = meuA(); if (so == 2) { $('bver').className = ''; $('bver').lastElementChild.textContent = T('Escondido aqui') } else if (so && modo == 'todos') $('bver').lastElementChild.textContent = T('Só amigos aqui'); else if (g.ate) $('bver').lastElementChild.textContent = (modo == 'todos' ? T('Todos até ') : modoVe() == 'familia' ? T('Família até ') : T('Amigos até ')) + horaCurta(g.ate) }
  $('bcentro').className = watch != null ? 'on' : ''; const tapa = !f.hidden && !pc(); $('bcentro').hidden = tapa; $('acoes').hidden = tapa || $('topo').hidden; $('brubi').lastElementChild.textContent = carteira?.saldo ?? 0; $('brubi').ariaLabel = T`Rubis: ${carteira?.saldo ?? 0}`;
  if (!['lugar', 'socorro', 'achar', 'lojaform'].includes(tela) && pinoG) { pinoG.remove(); pinoG = null } $('bmaps').hidden = $('acoes').hidden; $('bapp').hidden = NATIVO || $('acoes').hidden; $('bbusca').hidden = $('acoes').hidden || !f.hidden;
  $('bjogo').hidden = $('bbusca').hidden; $('bjogo').classList.toggle('novo', !jogoHoje()); if (querJogo && !carregando) { querJogo = false; jogar() } enviarJogo();
  const pal = palpite(), lg = $('blugar'); lg.hidden = $('acoes').hidden; lg.classList.toggle('liga', !minha); if (!lg.hidden) lg.lastElementChild.textContent = indo() ? T('A caminho. Já chegou?') : !minha ? semGps == 'sinal' ? T('Sem sinal de localização') : watch != null ? T('Procurando você…') : T('Ligar localização') : pal ? pal.tipo == 'casa' ? T('Em casa') : pal.tipo == 'trabalho' ? T('Chegou ao trabalho?') : T`Você está em ${pal.nome}?` : 'Check-in';
  const pp = !$('acoes').hidden && f.hidden && fasePP(); $('bpri').hidden = !pp; if (pp) $('bpri').lastElementChild.textContent = `${feitosPP()}/3`;
  const vb = !pp && !$('acoes').hidden && f.hidden && meuB === null && guarda.get('lc_bvisto') != user?.uid; $('bbai').hidden = !vb;
  $('bdisc').hidden = pp || vb || $('acoes').hidden || !f.hidden || !discLido || !!disc; // o teste DISC é opcional: o botão some quando a pessoa termina
  const premio = !!carteira && (virada() || chamP().length > 0 || MISSOES.some(([op, , , ok]) => !feita(op) && ok()) || novosLug() >= META && (carteira.diac || 0) < hoje()); $('brubi').classList.toggle('premio', premio); if (premio) $('brubi').ariaLabel += T(', tem prêmio para resgatar');
  if (querApagar && user && !carregando) { querApagar = false; return ir('conta') }
  acharMe(); abrirConvite(); abrirChamado(); abrirAmigo(); abrirBairro(); abrirDrop(); abrirVale(); abrirMinhaLoja(); abrirVerLoja(); abrirCompra(); abrirToque(); if (tela != 'validar' && camS) pararCam(); if (user && !carregando && pediuN != user.uid && temNome() && ligadaN()) { pediuN = user.uid; ligarNotif() }
  if (!tela && !carregando && user && temNome() && !viuC) { viuC = true; try { if (sessionStorage.getItem('lc_criador')) return ir('criador') } catch { } }
  if (!tela && !carregando && user && temNome() && modo == 'todos' && !perguntouT && !soArea() && guarda.get('lc_todos') != user.uid) { perguntouT = true; return ir('todosexato') }
  if (!tela && !carregando && user && temNome() && !falta && modo == 'nada' && !perguntouI && !semGps && !['amigos', 'todos'].includes(guarda.get('lc_modo')) && guarda.get('lc_comeco') != user.uid) { perguntouI = true; return ir('comeca') }
  if (COMECO && !tela && !carregando && user && temNome() && modo == 'todos' && !perguntouU && guarda.get('lc_ult') != user.uid) { perguntouU = true; return ir('ultpos') }
  if (db && !carregando && (!user || carteira && temNome() && cad?.nasc && !carteira.feitas.includes('cem'))) lerCem();
  if (!tela && !carregando && user && temNome() && !falta && temCem() && !cemVi) { cemVi = true; cemMeu = 0; return ir('cem') }
  if (!tela && !carregando && user && temNome() && !falta) verPresente();
  if (!tela && !carregando && user && temNome() && modo != 'nada' && !perguntouN && !(+guarda.get('lc_notif_dep') > Date.now()) && faltaN()) { perguntouN = true; return ir('pedirnotif') }
  if (NATIVO && !tela && !carregando && user && temNome() && modo != 'nada' && permN && !perguntouC && !(+guarda.get('lc_cuid_dep') > Date.now()) && faltaC()) { perguntouC = true; return ir('cuidados') }
  if (!tela && !carregando && user && temNome() && !falta && podeTestar() && (!NATIVO || cel) && testeNovo() && !perguntouP && !perguntouN && !perguntouC && !cemVi) { perguntouP = true; guarda.set(kFaseT(), faseT); return ir('tester') }
  verIda(); avisos(); desenhar(); desenharLojas();
}
mapa = L.map('mapa', { zoomControl: false, doubleClickZoom: false }).setView(ultimaPos() || [-22.903, -43.559], ultimaPos() ? 16 : 15);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
L.control.zoom({ position: 'bottomright', zoomInTitle: T('Aproximar'), zoomOutTitle: T('Afastar') }).addTo(mapa);
addEventListener('keydown', e => { if (e.key == 'Escape' && user && temNome() && tela && !pede()) ir('') });
mapa.on('dragstart', () => { livre = true });
mapa.on('click', () => { if (user && temNome() && tela && tela != 'alerta') ir('') });
for (const b of $('abas').children) b.title = b.ariaLabel = b.querySelector('span').textContent; for (const k of ['bsino', 'bconf', 'bmaps', 'bcentro', 'bver']) $(k).title = $(k).getAttribute('aria-label') || '';
$('bjogo').onclick = jogar; $('bjogo').ariaLabel = T('Onde fica? O jogo do dia'); $('bjogo').title = T('Onde fica? O jogo do dia'); $('bapp').href = PAG_APP; $('bapp').lastElementChild.textContent = T('Baixar o app'); $('bbai').onclick = irBairros; $('beu').onclick = () => ir('eu'); $('bver').onclick = () => ir('ver'); $('bconf').onclick = () => ir('config'); $('bsino').onclick = () => ir('avisos'); $('bsos').onclick = irSos; mapa.on('moveend zoomend resize', desenharNevoa); mapa.on('moveend', desenharFotos); mapa.on('moveend', desenharLojas); mapa.on('zoomstart', () => { if (nevoa) nevoa.style.display = 'none' }); $('bmaps').onclick = alternarMaps; mapa.on('moveend', () => { if (!modoMaps) return; clearTimeout(esperaM); esperaM = setTimeout(verMaps, 300) }); $('bbusca').onclick = () => { buscaG = assuntoB = ''; ir('busca'); if (!matchMedia('(pointer:coarse)').matches) $('gbusca').focus() }; $('brubi').onclick = irRubis; $('bdisc').onclick = () => ir('disc'); $('bpri').onclick = () => ir('primeiros'); $('balerta').onclick = novaPlaca; for (const b of $('abas').children) b.onclick = () => { ir(b.dataset.t == 'mapa' ? '' : b.dataset.t); $('folha').scrollTop = 0 }; $('blugar').onclick = () => { if (indo()) return ir('chegar'); if (!minha) { if (semGps) return ir('semgps'); if (watch == null) { gps(); pintar() } return } ir('lugares'); procurar().then(pintar) }; mapa.on('zoomend', () => desenharPlacas()); let mexendo = false; mapa.on('moveend', () => { if (mexendo) return; mexendo = true; try { desenhar(); moverIA() } finally { mexendo = false } });
$('bcentro').onclick = () => { if (watch == null) { erro = ''; livre = false; enquadrado = ''; gps(); pintar() } else if (minha) livre = true, mapa.setView([minha.lat, minha.lng], 17) };
const fechaAbertura = () => setTimeout(() => $('abre').classList.add('foi'), Math.max(0, 1550 - performance.now())); // dá tempo de ver o logo, sem atrasar quem demorou a carregar
setInterval(moverIA, 1000);
setInterval(() => { if (user && !document.hidden) { publicar(); procurar(); carregarLojas(); contarEntrada(); pintar() } }, 30000);
if (guarda.get('lc_gps')) gps();
pintar();
if (NATIVO) { appPronto(); verCelular(); setTimeout(verVersao, 4000) }
// Na web, o navegador não deixa escolher o som do aviso: com o LiveCity aberto, quem toca a gota é a página
const vendoJa = d => d.tipo == 'msg' && arquivada(d.de) || !document.hidden && (d.tipo == 'msg' && tela == 'conversa' && convA == d.de || ['drop', 'status', 'mural'].includes(d.tipo) && !tela);
let gotaA; if (!NATIVO) navigator.serviceWorker?.addEventListener('message', async e => { const d = e.data?.gota; if (!d) return; let ok = vendoJa(d); if (!ok) try { gotaA ??= new Audio('gota.mp3'); gotaA.currentTime = 0; await gotaA.play(); ok = true } catch { } e.ports[0]?.postMessage(ok) });
try { aoTocar(tocou); toqueGuardado(tocou); if (IOS) document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => toqueGuardado(tocou), 400) }); if (NATIVO) aoChegar(vendoJa) } catch (e) { console.warn(e) }
if (cfg) {
  const app = F.initializeApp(cfg); auth = IOS ? F.initializeAuth(app, { persistence: F.indexedDBLocalPersistence }) : F.getAuth(app); // no iPhone o getAuth fica esperando uma janela que não existe dentro do app
  db = F.getFirestore(app);
  F.onAuthStateChanged(auth, u => { user = u; modo = 'nada'; ouvir(); fechaAbertura(); const m = guarda.get('lc_modo'); if (u && temNome() && ['amigos', 'todos'].includes(m)) mudar(m)() });
} else fechaAbertura();
