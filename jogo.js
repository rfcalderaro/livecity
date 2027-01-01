// "Onde fica?": um lugar por dia, igual para todos, com foto e 3 chances de tocar no mapa. Funciona sem conta.
// Cada dia é um arquivo (jogo/1.json e jogo/1.jpg, feitos com dados da Wikipédia e do Wikidata), para o de amanhã não vir junto.
import * as L from './vendor/leaflet.js';
import { T } from './idioma.js?v=115';
import { NATIVO } from './nativo.js?v=115';
const DIA0 = 20819, TOTAL = 365, CHANCES = 3, CERTO = 5, MOSCA = .1, LINK = 'https://rfcalderaro.github.io/livecity/#jogo'; // dia 1: 01/01/2027; km
const BASE = NATIVO ? 'https://rfcalderaro.github.io/livecity/' : ''; // no app, os lugares vêm do site, para não pesar na atualização
const REG = { N: T('Norte'), NE: T('Nordeste'), CO: T('Centro-Oeste'), SE: T('Sudeste'), S: T('Sul') };
const dia = () => Math.floor((Date.now() - 108e5) / 864e5), numero = d => d - DIA0 + 1, arquivo = d => ((numero(d) - 1) % TOTAL + TOTAL) % TOTAL + 1;
const el = (t, x = {}, ...f) => { const e = Object.assign(document.createElement(t), x); e.append(...f); return e };
const ler = () => { try { const x = JSON.parse(localStorage.getItem('lc_jogo')); return x?.dia == dia() ? x : null } catch { return null } }, grava = x => { try { localStorage.setItem('lc_jogo', JSON.stringify(x)) } catch { } };
const km = (a, b) => { const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)) };
const mostra = d => d < 1 ? Math.round(d * 1000) + ' m' : (d < 10 ? Math.round(d * 10) / 10 : Math.round(d)).toLocaleString(document.documentElement.lang || 'pt-BR') + ' km';
const SETAS = ['⬆️', '↗️', '➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️'], seta = (a, b) => SETAS[Math.round((Math.atan2((b.lng - a.lng) * Math.cos(a.lat * Math.PI / 180), b.lat - a.lat) * 180 / Math.PI + 360) / 45) % 8];
const cor = d => d <= MOSCA ? '🎯' : d <= CERTO ? '🟩' : d <= 100 ? '🟨' : d <= 500 ? '🟧' : '🟥';
const melhor = x => Math.min(...x.t.map(t => t.d)), pontos = x => melhor(x) <= CERTO ? [100, 80, 60][x.t.length - 1] : Math.round(50 * Math.exp(-melhor(x) / 500));
// O resultado de hoje, quando a partida acabou
export const jogoHoje = () => { const x = ler(); return x?.fim ? { dia: x.dia, pts: pontos(x), km: Math.round(melhor(x) * 1000) / 1000, t: x.t.length, mosca: melhor(x) <= MOSCA } : null };
let cx = null, mp = null, alvo = null, mira = null, conf = null, camadas = [], relogio = 0, grande = false, copiou = false, falhou = false, entrou = null;
export const jogoAberto = () => !!cx;
export function fecharJogo() { clearInterval(relogio); mp?.remove(); entrou?.remove(); cx?.remove(); cx = mp = alvo = mira = entrou = null; camadas = []; grande = copiou = falhou = false; conf?.aoFechar?.() }
const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7 17 17M17 7 7 17"/></svg>';
// c: { placar: () => elementos, aoAcabar, aoFechar }
export async function abrirJogo(c) {
  if (cx) return; conf = c; const d = dia(), n = arquivo(d), eu = cx = el('section', { id: 'jogo', role: 'dialog', ariaLabel: T('Onde fica?') }); document.getElementById('app').append(cx);
  cx.append(el('div', { id: 'jmapa' }), el('header', {}, el('b', { textContent: T('Onde fica?') }), el('span', { id: 'jch' }), el('button', { id: 'jx', ariaLabel: T('Fechar'), innerHTML: X, onclick: fecharJogo })), el('button', { id: 'jfoto', ariaLabel: T('Ampliar a foto'), onclick: () => { grande = !grande; pinta() } }), el('div', { id: 'jbaixo', ariaLive: 'polite' }));
  mp = L.map('jmapa', { zoomControl: false, doubleClickZoom: false, attributionControl: true, worldCopyJump: false }); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mp); brasil();
  mp.on('click', e => { const x = ler(); if (!alvo || x?.fim) return; if (grande) { grande = false; return pinta() } mira = e.latlng; desenhaMira(); pinta() });
  pinta();
  try { const r = await fetch(`${BASE}jogo/${n}.json`, { signal: AbortSignal.timeout?.(20000) }); if (!r.ok) throw new Error('jogo ' + r.status); const a = await r.json(); if (cx != eu) return; alvo = { ...a, dia: d, foto: `${BASE}jogo/${n}.jpg` } } catch (e) { console.warn(e); if (cx != eu) return; falhou = true; return pinta() }
  document.getElementById('jfoto').replaceChildren(el('img', { src: alvo.foto, alt: T('Foto do lugar de hoje') })); if (ler()?.fim) mostraFim(); else for (const t of ler()?.t || []) marca(t); pinta();
}
export const redesenhaJogo = () => { if (cx && ler()?.fim) pinta() };
const brasil = () => mp.fitBounds([[5.3, -74], [-33.8, -34.7]], { animate: false, paddingTopLeft: [10, innerWidth < 900 ? innerHeight * .3 : 70], paddingBottomRight: [10, 110] });
const ponto = (c, classe, html = '') => L.marker(c, { interactive: false, icon: L.divIcon({ className: 'jpino ' + classe, html, iconSize: [30, 30], iconAnchor: [15, 30] }) });
function desenhaMira() { entrou?.remove(); entrou = mira && ponto(mira, 'tiro', '<svg viewBox="40 0 140 172"><path d="M110 168C67 124 43 97 43 63a67 67 0 0 1 134 0c0 34-24 61-67 105Z"/><circle cx="110" cy="63" r="26" fill="#fff"/></svg>').addTo(mp) }
function marca(t) { camadas.push(L.circleMarker([t.lat, t.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#f0283c', fillOpacity: 1, interactive: false }).addTo(mp).bindTooltip(mostra(t.d), { permanent: true, direction: 'top', className: 'jdist', offset: [0, -6] })) }
function chuta() {
  if (!mira || !alvo) return; const d = Math.max(0, km(mira, alvo) - (alvo.raio || 0)), x = ler() || { dia: alvo.dia, t: [] }; if (x.fim || x.dia != alvo.dia) return; const t = { lat: +mira.lat.toFixed(5), lng: +mira.lng.toFixed(5), d, s: seta(mira, alvo) };
  x.t.push(t); x.fim = d <= CERTO || x.t.length >= CHANCES; grava(x); mira = null; desenhaMira(); if (x.fim) { mostraFim(); conf.aoAcabar?.() } else marca(t); pinta();
}
function mostraFim() {
  for (const c of camadas) c.remove(); camadas = []; const x = ler(); for (const t of x.t) { marca(t); camadas.push(L.polyline([[t.lat, t.lng], [alvo.lat, alvo.lng]], { color: '#f0283c', weight: 2, dashArray: '4 6', interactive: false }).addTo(mp)) }
  camadas.push(ponto([alvo.lat, alvo.lng], 'certo', '<svg viewBox="40 0 140 172"><path d="M110 168C67 124 43 97 43 63a67 67 0 0 1 134 0c0 34-24 61-67 105Z"/><path d="M84 64l18 18 34-36" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></svg>').addTo(mp));
  const pc = innerWidth >= 900; mp.fitBounds([...x.t.map(t => [t.lat, t.lng]), [alvo.lat, alvo.lng]], { animate: false, maxZoom: 15, paddingTopLeft: pc ? [60, 90] : [40, 90], paddingBottomRight: pc ? [440, 60] : [40, innerHeight * .62] });
}
const texto = x => { const m = melhor(x); return `${T('Onde fica?')} #${numero(x.dia)} ${x.t.map(t => cor(t.d)).join('')}\n${m <= MOSCA ? T('Na mosca!') : T`Cheguei a ${mostra(m)}.`} ${T('E você?')}` };
async function manda() { const text = texto(ler()); if (navigator.share) return navigator.share({ title: T('Onde fica?'), text, url: LINK }).catch(() => { }); try { await navigator.clipboard.writeText(text + '\n' + LINK); copiou = true; pinta(); setTimeout(() => { copiou = false; if (cx) pinta() }, 4000) } catch { } }
const falta = () => { const s = Math.max(0, Math.round(((dia() + 1) * 864e5 + 108e5 - Date.now()) / 6e4)); return T`Próximo em ${Math.floor(s / 60)} h ${s % 60} min` };
function pinta() {
  const x = ler(), fim = !!x?.fim, n = x?.t.length || 0, b = document.getElementById('jbaixo'); cx.classList.toggle('fim', fim); cx.classList.toggle('grande', grande); document.getElementById('jfoto').hidden = !alvo || fim;
  document.getElementById('jch').replaceChildren(...fim ? [] : Array.from({ length: CHANCES }, (_, i) => el('i', { className: i < n ? 'foi' : '' }))); document.getElementById('jch').ariaLabel = T`Chances: ${CHANCES - n}`;
  if (falhou) return b.replaceChildren(el('p', { textContent: T('O jogo de hoje não abriu. Tente de novo daqui a pouco.') })); if (!alvo) return b.replaceChildren(el('p', { textContent: T('Carregando…') }));
  if (!fim) {
    const u = x?.t.at(-1); return b.replaceChildren(...u ? [el('p', { className: 'jdica' }, el('b', { textContent: `${u.s} ${mostra(u.d)}` }), ' ' + (n == 1 ? T`Fica na região ${REG[alvo.reg]}.` : T`Fica em: ${alvo.uf}.`))] : [el('p', { className: 'jdica', textContent: T('Veja a foto e toque no mapa.') })],
      el('button', { id: 'jok', className: 'bt', disabled: !mira, textContent: T('É aqui'), onclick: chuta }));
  }
  const m = melhor(x), rol = b.scrollTop;
  b.replaceChildren(el('img', { className: 'jcapa', src: alvo.foto, alt: alvo.nome }), el('h2', { textContent: alvo.nome }), el('p', { textContent: alvo.onde }),
    el('div', { className: 'jres' }, el('span', { textContent: x.t.map(t => cor(t.d)).join(' ') }), el('b', { textContent: m <= MOSCA ? T('Na mosca!') : m <= CERTO ? T`Acertou! ${mostra(m)}` : mostra(m) }), el('b', { textContent: T`${pontos(x)} pontos` })),
    el('button', { id: 'jmanda', className: 'bt', textContent: copiou ? T('Copiado') : T('Desafiar amigos'), onclick: manda }), ...conf.placar?.() || [], el('p', { className: 'jprox', textContent: falta() }),
    el('small', {}, T('Foto: '), el('a', { href: alvo.credito.url, target: '_blank', rel: 'noopener', textContent: alvo.credito.autor + ', ' + alvo.credito.lic }), ' · ', el('a', { href: alvo.wiki, target: '_blank', rel: 'noopener', textContent: 'Wikipédia' }), T(' · Mapa © OpenStreetMap')));
  b.scrollTop = rol; clearInterval(relogio); relogio = setInterval(() => { const p = document.querySelector('.jprox'); if (p) p.textContent = falta() }, 30000);
}
