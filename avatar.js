// Avatar desenhado em SVG a partir de um código curto (uma letra por parte).
// O código viaja no campo "foto" com o prefixo AV, no formato que o firestore.rules já aceita. Nunca é buscado na internet.
import { T } from './idioma.js?v=112';
export const AV = 'https://lh3.googleusercontent.com/livecity-avatar/';
export const PELES = ['#ffe0cc', '#f6c9a5', '#e3a97c', '#c5865a', '#965c39', '#6a3f28'], CABELOS = ['#1d1a1c', '#4a2d20', '#7d4a2a', '#c98d45', '#eac77d', '#b5452c', '#a9a9ae', '#e8e6e3', '#d14d8b', '#3f6fd8'];
export const ROUPAS = ['#17181b', '#f4f4f2', '#d8364f', '#1f66d6', '#138a60', '#e2982b', '#7a4fc4', '#e58ab0'], FUNDOS = ['#cfe3ff', '#ffd9cf', '#d3f1dc', '#ffe9b8', '#e3d8fb', '#d9dde3', '#1f3a5f', '#3b2a4a'];
// [chave, título, opções]; cores são listas de #rrggbb
export const PARTES = [
  ['pele', T('Pele'), PELES], ['cabelo', T('Cabelo'), [T('Careca'), T('Raspado'), T('Curto'), T('Topete'), T('Cacheado'), T('Black'), T('Chanel'), T('Longo liso'), T('Longo cacheado'), T('Coque'), T('Rabo de cavalo'), T('Tranças'), T('Boné'), T('Véu')]], ['corc', T('Cor do cabelo'), CABELOS],
  ['barba', T('Barba'), [T('Sem barba'), T('Por fazer'), T('Bigode'), T('Cavanhaque'), T('Curta'), T('Cheia')]], ['oculos', T('Óculos'), [T('Sem óculos'), T('Redondo'), T('Quadrado'), T('De sol')]], ['rosto', T('Expressão'), [T('Sorriso'), T('Sorrisão'), T('Tranquilo'), T('Piscando'), T('Sério')]],
  ['roupa', T('Roupa'), [T('Camiseta'), T('Gola V'), T('Camisa'), T('Moletom'), T('Regata'), T('Blazer')]], ['corr', T('Cor da roupa'), ROUPAS], ['fundo', T('Fundo'), FUNDOS]];
const L = 'abcdefghijklmnopqrstuvwxyz';
export const codigo = a => PARTES.map(([k]) => L[a[k] || 0]).join('');
export function ler(foto) { // devolve as partes, ou null se não for um avatar válido
  if (typeof foto != 'string' || !foto.startsWith(AV)) return null; const c = foto.slice(AV.length); if (c.length != PARTES.length) return null;
  const a = {}; for (let i = 0; i < c.length; i++) { const n = L.indexOf(c[i]); if (n < 0 || n >= PARTES[i][2].length) return null; a[PARTES[i][0]] = n } return a;
}
// Básico grátis: aqui ficam só os itens pagos. Cor custa 1 rubi; o resto, 2 (o preço também está no firestore.rules).
const PAGOS = { cabelo: [3, 9, 10, 11, 12], corc: [8, 9], barba: [2, 3, 5], oculos: [2, 3], rosto: [1, 3], roupa: [2, 3, 4, 5], corr: [4, 5, 6, 7], fundo: [3, 4, 5, 6, 7] };
export const preco = (k, i) => PAGOS[k]?.includes(i) ? /^(pele|corc|corr|fundo)$/.test(k) ? 1 : 2 : 0;
export const item = (k, i) => L[PARTES.findIndex(x => x[0] == k)] + L[i]; // ex.: 'bd' = cabelo, quarta opção
export const sortear = (tenho = (k, i) => !preco(k, i)) => Object.fromEntries(PARTES.map(([k, , o]) => { // só com o que a pessoa pode usar
  const l = o.map((_, i) => i).filter(i => tenho(k, i)); return [k, /barba|oculos/.test(k) && Math.random() < .6 ? 0 : l[Math.floor(Math.random() * l.length)]];
}));
const tom = (h, k) => '#' + [1, 3, 5].map(i => Math.round(Math.min(255, Math.max(0, parseInt(h.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
const bolas = (l, c) => l.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
// Rosto: x de 31 a 69, y de 24 a 70
const ROSTO = 'M31 42C31 30 39 23.5 50 23.5S69 30 69 42v7c0 12-9 21.5-19 21.5S31 61 31 49Z';
function cabelo(n, c, e) { // [atrás, na frente]
  const p = d => `<path d="${d}" fill="${c}"/>`, s = d => `<path d="${d}" fill="none" stroke="${e}" stroke-width="1.3" stroke-linecap="round"/>`;
  return [
    ['', ''],
    ['', `<path d="M30.5 42C29.5 27 39 21.5 50 21.5S70.5 27 69.5 42c-1.5-7-3.5-9.5-6-11.5-8 2-19 2-27 0-2.5 2-4.5 4.5-6 11.5Z" fill="${c}" opacity=".72"/>`],
    ['', p('M29.5 44C27 25 37 17.5 51 17.5c14 0 22 8.5 19.5 26.5-1.3-4.5-2.5-8-4.5-11-9 1.5-19 .5-27-4-3.5 3.5-7.5 8-9.5 15Z') + s('M40 26c5 3 12 4.5 19 4.3')],
    ['', p('M29.8 43c-1.8-9 .7-14 4.7-17-2-9 9-14.5 20-13 11 1.5 17 9 15.5 17.5 1.2 4 1 8 .2 12.5-1.2-4.5-2.7-8.5-5-11.5-9 0-18-.5-26-3.5-4 3.5-7.4 8-9.4 15Z') + s('M38 25c6-6 15-7 23-3.5M41 28c6-3.5 12-4.5 19-3')],
    ['', bolas([[33, 35, 6], [35, 27, 7], [42, 21.5, 7.5], [51, 19.5, 8], [60, 22, 7.5], [66, 28, 6.5], [67.5, 36, 5.5], [44, 28, 5.5], [53, 27, 6], [60, 29, 5]], c) + s('M38 27a4 4 0 0 1 6-3M52 23a4 4 0 0 1 6 1M46 30a3.5 3.5 0 0 1 5-2')],
    [bolas([[50, 30, 27], [28, 40, 11], [72, 40, 11], [33, 24, 12], [67, 24, 12]], c), p('M30 43c0-11 4-17.5 9-20h22c5 2.5 9 9 9 20-2-6-4.5-10-8-12-7-2.5-17-2.5-24 0-3.5 2-6 6-8 12Z')],
    [p('M26 44C24 25 36 16 50 16s26 9 24 28l1.5 21c-4 4-10 4.5-14 3.5h-23c-4 1-10 .5-14-3.5Z'), p('M30 46c-1.5-15 4-25.5 20-25.5S71.5 31 70 46c-1.5-5-3-8.5-5-10.5-10 1-21-1-28-6-2.5 4-5.5 9-7 16.5Z') + s('M41 25c5 5 14 7.5 22 7')],
    [p('M27 45C24 25 36 15.5 50 15.5S76 25 73 45c0 14 2 28 5 41H22c3-13 5-27 5-41Z'), p('M30 48C28 30 36 20 50 20s22 10 20 28c-2-9-8-16-19.5-20.5C39 32 32 39 30 48Z') + s('M50.3 21v6')],
    [bolas([[29, 32, 10], [38, 22, 10], [50, 18, 10], [62, 22, 10], [71, 32, 10], [25, 45, 9.5], [75, 45, 9.5], [24, 58, 9.5], [76, 58, 9.5], [27, 71, 9], [73, 71, 9], [33, 79, 7], [67, 79, 7]], c), bolas([[34, 33, 5.5], [38, 27, 6], [45, 24, 6], [53, 23.5, 6], [60, 26, 6], [66, 32, 5.5]], c)],
    [bolas([[50, 12, 9.5]], c), p('M30 44c-2-15 6-24 20-24s22 9 20 24c-2-7-5-11-9-13.5-7-2-15-2-22 0-4 2.5-7 6.5-9 13.5Z') + s('M50 21v7M42 23l2 6M58 23l-2 6')],
    [p('M66 22c12 0 17 10 15 24-1 10-4 18-9 24 1-10-1-20-5-28Z'), p('M30 44c-2-15 6-24 20-24s22 9 20 24c-2-7-5-11-9-13.5-8 1-17-1-22-3.5-4 3.5-7 9-9 17Z') + s('M42 24c6 3 14 4 22 3')],
    [p('M29 40c-3 6-3 10-2 14h8V38ZM71 40c3 6 3 10 2 14h-8V38Z') + [0, 1, 2, 3].map(i => `<ellipse cx="${29 - i * .3}" cy="${56 + i * 8}" rx="5.5" ry="5" fill="${c}"/><ellipse cx="${71 + i * .3}" cy="${56 + i * 8}" rx="5.5" ry="5" fill="${c}"/>`).join(''), p('M30 46C28 29 36 20 50 20s22 9 20 26c-2-8-8-14-20-18.5C38 32 32 38 30 46Z') + s('M50 21v6.5')],
    [p('M31 40c-3 6-2 13 0 17h5V38ZM69 40c3 6 2 13 0 17h-5V38Z'), `<path d="M29.5 37C28 23 37 15.5 50 15.5S72 23 70.5 37c-12-3-29-3-41 0Z" fill="${c == '#1d1a1c' ? '#2f5fd0' : '#22252b'}"/><path d="M29 37c9-5 33-5 47-1 4 1.2 5 4 2 4.5-15-2-34-3-49 .5-2 .2-2.5-2.5 0-4Z" fill="${c == '#1d1a1c' ? '#244ba8' : '#111317'}"/><circle cx="50" cy="16" r="2" fill="#0003"/>`],
    [`<path d="M50 13C31 13 24 27 25 47c.5 13-3 24-8 33 10 8 56 8 66 0-5-9-8.5-20-8-33 1-20-6-34-25-34Z" fill="${c}"/>`, `<path fill-rule="evenodd" d="M50 14C32 14 26 28 27 46c.6 15 9 30 23 30s22.4-15 23-30c1-18-5-32-23-32Zm0 13c11 0 16 8 16 18 0 13-7 23-16 23s-16-10-16-23c0-10 5-18 16-18Z" fill="${tom(c, 1.12)}"/>` + s('M31 66c5 8 12 11 19 11s14-3 19-11')]
  ][n];
}
const cache = new Map();
export function desenho(foto) { // endereço da imagem (data:) pronto para usar
  if (cache.has(foto)) return cache.get(foto); const a = ler(foto); if (!a) return '';
  const u = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 4 96 96"><rect width="104" height="104" fill="${FUNDOS[a.fundo]}"/>${busto(foto)}</svg>`); cache.set(foto, u); return u;
}
export function busto(foto) { // só a pessoa, sem fundo, para desenhar em cenas
  const a = ler(foto);
  const pele = PELES[a.pele], som = tom(pele, .86), cc = a.cabelo == 13 ? ROUPAS[a.corr] : CABELOS[a.corc], [tras, frente] = cabelo(a.cabelo, cc, tom(cc, a.corc == 0 ? 2.2 : .75)), r = ROUPAS[a.corr], rs = tom(r, a.corr == 0 ? 2 : .82), olho = '#23201f', pelo = a.cabelo == 13 ? '#3a2a22' : CABELOS[Math.min(a.corc, 7)], so = pelo == '#e8e6e3' ? '#b9b6b1' : pelo;
  const t = (d, c = olho, w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const corpo = `<path d="M12 104c0-17 12-24 26-26h24c14 2 26 9 26 26Z" fill="${r}"/>`, pescoco = `<path d="M42 62h16v14c0 5-4 8.5-8 8.5S42 81 42 76Z" fill="${som}"/>`;
  const roupa = [
    corpo + `<path d="M38 78c1 8 6 11.5 12 11.5S61 86 62 78Z" fill="${rs}"/>` + pescoco,
    corpo + `<path d="M39 77.5 50 96l11-18.5Z" fill="${som}"/>` + pescoco + t('M38.5 78 50 97l11.5-19', rs, 2.4),
    corpo + pescoco + `<path d="M40 76 50 87l-9 8-8-15ZM60 76 50 87l9 8 8-15Z" fill="${tom(r, a.corr == 0 ? 1.7 : .92)}" stroke="${rs}" stroke-width=".8"/>` + t('M50 88v14', rs, 1.4),
    `<path d="M31 80c2-9 10-11 19-11s17 2 19 11c-4 9-34 9-38 0Z" fill="${rs}"/>` + corpo + `<path d="M36 78c1 8 7 13 14 13s13-5 14-13Z" fill="${rs}"/>` + pescoco + t('M44 90v9M56 90v9', a.corr == 1 ? '#c9c9c5' : '#ffffffcc', 1.6),
    `<path d="M14 104c0-17 11-23 26-26h20c15 3 26 9 26 26Z" fill="${pele}"/>` + pescoco + `<path d="M30 104V80l6-1.5c1 11 7 16 14 16s13-5 14-16l6 1.5v24Z" fill="${r}"/>`,
    corpo + `<path d="M39 77.5 50 104l11-26.5Z" fill="#f7f7f5"/>` + pescoco + `<path d="M38 77 50 103l-15-9 2-5-6-2ZM62 77 50 103l15-9-2-5 6-2Z" fill="${rs}"/>`][a.roupa];
  const barba = ['', `<path d="M31 48c0 13 8 22.5 19 22.5S69 61 69 48c-2 5-4 8-7 9-7-2.5-17-2.5-24 0-3-1-5-4-7-9Z" fill="${so}" opacity=".28"/>`,
    `<path d="M41 58c2-3.5 6-4 9-2.3 3-1.7 7-1.2 9 2.3-3 1-6 .8-9-.6-3 1.4-6 1.6-9 .6Z" fill="${so}"/>`,
    `<path d="M42.5 57.5c2-2.5 5-2.8 7.5-1.6 2.5-1.2 5.5-.9 7.5 1.6 1.5 6-.5 14-7.5 14.5-7-.5-9-8.5-7.5-14.5Zm3 1.8c0 4 9 4 9 0-3-1-6-1-9 0Z" fill="${so}" fill-rule="evenodd"/>`,
    `<path d="M30.8 45c0 16 8 26.5 19.2 26.5S69.2 61 69.2 45c-1.7 6-3.7 9.5-7.2 11-3-2-8-2.3-12-1-4-1.3-9-1-12 1-3.5-1.5-5.5-5-7.2-11Zm13.2 14c3-1.2 9-1.2 12 0 0 5.5-12 5.5-12 0Z" fill="${so}" fill-rule="evenodd"/>`,
    `<path d="M30.5 43c-1 20 5 36 19.5 36s20.5-16 19.5-36c-1.7 7-4 11-7.5 12.5-3-2-8-2.3-12-1-4-1.3-9-1-12 1-3.5-1.5-5.8-5.5-7.5-12.5Zm13.5 16c3-1.2 9-1.2 12 0 0 5.5-12 5.5-12 0Z" fill="${so}" fill-rule="evenodd"/>`][a.barba];
  const boca = [t('M44.5 59.5c3 3.2 8 3.2 11 0'), `<path d="M43.5 58.3h13c-.6 5-3.5 7-6.5 7s-5.9-2-6.5-7Z" fill="#7c2430"/><path d="M44.2 58.3h11.6l-.5 2.2H44.7Z" fill="#fff"/>`, t('M45.5 60.3c2.5 1.4 6.5 1.4 9 0'), t('M44.5 59.5c3 3.2 8 3.2 11 0'), t('M45.5 60.5h9')][a.rosto];
  const ab = x => `<circle cx="${x}" cy="46.5" r="2.3" fill="${olho}"/><circle cx="${x + .8}" cy="45.7" r=".7" fill="#fff"/>`;
  const olhos = a.rosto == 1 ? t('M39 47c1.5-2.5 5-2.5 6.5 0M54.5 47c1.5-2.5 5-2.5 6.5 0') : a.rosto == 3 ? ab(42) + t('M54.5 46.8c1.8 1.5 4.7 1.5 6.5 0') : ab(42) + ab(58);
  const sob = a.rosto == 4 ? 'M37.8 40.5l7.2 1M62.2 40.5l-7.2 1' : 'M37.8 41.2c2-1.7 5-1.9 7.2-.8M62.2 41.2c-2-1.7-5-1.9-7.2-.8';
  const oc = ['', '<g fill="#ffffff2e" stroke="#26272b" stroke-width="1.7"><circle cx="42" cy="47" r="6.3"/><circle cx="58" cy="47" r="6.3"/><path d="M48.3 46.5c1-.9 2.4-.9 3.4 0M35.7 46l-4.2-1M64.3 46l4.2-1" fill="none"/></g>', '<g fill="#ffffff2e" stroke="#26272b" stroke-width="2"><rect x="35" y="41.5" width="13" height="10.5" rx="2.5"/><rect x="52" y="41.5" width="13" height="10.5" rx="2.5"/><path d="M48 46h4M35 45l-3.5-.7M65 45l3.5-.7" fill="none"/></g>', '<path d="M34.5 42h13.5c.8 0 1.2.6 2 .6s1.2-.6 2-.6h13.5c.6 6-1.5 10.5-6.5 10.5-4.5 0-6.5-3-7.5-6.5h-3c-1 3.5-3 6.5-7.5 6.5-5 0-7.1-4.5-6.5-10.5Z" fill="#1b1c20"/><path d="M38 44.5l4 0M55.5 44.5l4 0" stroke="#ffffff66" stroke-width="1.4" stroke-linecap="round"/><path d="M34.5 43.5l-3-.7M65.5 43.5l3-.7" stroke="#1b1c20" stroke-width="2"/>'][a.oculos];
  const orelhas = a.cabelo == 13 ? '' : `<ellipse cx="30.8" cy="48" rx="3.6" ry="5" fill="${som}"/><ellipse cx="69.2" cy="48" rx="3.6" ry="5" fill="${som}"/>`;
  return `${tras}${roupa}${orelhas}<path d="${ROSTO}" fill="${pele}"/><circle cx="37" cy="54" r="3.5" fill="#e8505b" opacity=".16"/><circle cx="63" cy="54" r="3.5" fill="#e8505b" opacity=".16"/>${barba}${t('M50 47.5c-1 2.5-2 4.5-1.5 5.3.4.6 1.7.7 2.8.4', tom(pele, .72), 1.7)}${boca}${olhos}${t(sob, a.corc == 7 || a.corc == 4 ? tom(pele, .6) : so, 2)}${frente}${oc}`;
}
