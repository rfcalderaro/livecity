// Busca de filmes e séries no Wikidata (grátis, sem chave). Dali vêm o nome em português, o ano e o código do IMDb.
import { LOC } from './idioma.js?v=120';
const LINGUAS = /^pt/i.test(LOC) ? 'pt-br,pt,mul,en' : 'en,mul,pt';
const FIM = /(?:^| )(?:🎬 (.+?)(?: \((\d{4})\))?(?: (tt\d{7,9}))?|🎵 (.+?)(?: spotify:(track|album|playlist|artist|episode|show):([A-Za-z0-9]{22}))?)$/u;
// O filme ou a música vai no fim do texto do Drop: "comentário 🎬 Nome (2004) tt0304141" ou "comentário 🎵 Nome spotify:track:…"
export const juntarFilme = (texto, f) => `${texto ? texto + ' ' : ''}${f.som ? `🎵 ${f.n}${f.art ? ' · ' + f.art : ''}${f.sp ? ` spotify:${f.sp.replace('/', ':')}` : ''}` : `🎬 ${f.n}${f.a ? ` (${f.a})` : ''}${f.id ? ' ' + f.id : ''}`}`;
const partes = t => { const i = t.lastIndexOf(' · '); return i > 0 ? { n: t.slice(0, i), art: t.slice(i + 3) } : { n: t, art: '' } };
export function separarFilme(texto) { const m = FIM.exec(texto); return m ? { texto: texto.slice(0, m.index).trim(), filme: m[4] ? { som: true, ...partes(m[4]), sp: m[5] ? m[5] + '/' + m[6] : '' } : { n: m[1], a: m[2] || '', id: m[3] || '' } } : { texto, filme: null } }
export const nomeFilme = n => n.replace(/[\n\r🎬🎵]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
export const tituloFilme = f => { const t = (f.som ? '🎵 ' : '🎬 ') + f.n + (f.art ? ' · ' + f.art : ''), l = [...t]; return l.length > 29 ? l.slice(0, 27).join('').trim() + '…' : t };
let parar = null;
async function consultar(q) {
  parar?.abort(); const c = parar = new AbortController(), tempo = setTimeout(() => c.abort(), 9000);
  try { const r = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { signal: c.signal, referrerPolicy: 'no-referrer' }); if (!r.ok) throw Error('wikidata ' + r.status); return (await r.json()).results.bindings } finally { clearTimeout(tempo) }
}
const procura = t => `SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search ${JSON.stringify(t)}; mwapi:language "${LINGUAS.startsWith('pt') ? 'pt' : 'en'}"; mwapi:limit "50". ?i wikibase:apiOutputItem mwapi:item. ?o wikibase:apiOrdinal true. }`, nomes = `SERVICE wikibase:label { bd:serviceParam wikibase:language "${LINGUAS}". }`, bom = f => f.n && !/^Q\d+$/.test(f.n);
export const buscarFilmes = async t => (await consultar(`SELECT ?i ?iLabel ?imdb (MIN(YEAR(?d)) AS ?ano) (MIN(?o) AS ?ord) (MAX(?s) AS ?serie) WHERE { ${procura(t)} ?i wdt:P345 ?imdb. FILTER(STRSTARTS(?imdb,"tt")) FILTER EXISTS { VALUES ?c { wd:Q11424 wd:Q5398426 wd:Q15416 } ?i wdt:P31/wdt:P279* ?c } OPTIONAL { ?i wdt:P577 ?d1 } OPTIONAL { ?i wdt:P580 ?d2 } BIND(COALESCE(?d1,?d2) AS ?d) BIND(EXISTS { ?i wdt:P31/wdt:P279* wd:Q5398426 } AS ?s) ${nomes} } GROUP BY ?i ?iLabel ?imdb ORDER BY ?ord LIMIT 8`))
  .map(x => ({ n: nomeFilme(x.iLabel?.value || ''), a: x.ano?.value || '', id: /^tt\d{7,9}$/.test(x.imdb.value) ? x.imdb.value : '', serie: x.serie?.value == 'true' })).filter(bom);
// Músicas: o mesmo nome e artista aparece uma vez só, de preferência com o código do Spotify
export async function buscarMusicas(t) {
  const m = new Map(), l = await consultar(`SELECT ?i ?iLabel (SAMPLE(?s) AS ?sp) (SAMPLE(?aL) AS ?art) (MIN(?o) AS ?ord) WHERE { ${procura(t)} ?i wdt:P175 ?a. FILTER EXISTS { VALUES ?c { wd:Q7366 wd:Q134556 wd:Q105543609 wd:Q55850593 } ?i wdt:P31/wdt:P279* ?c } OPTIONAL { ?i wdt:P2207 ?s } ?a rdfs:label ?aL. FILTER(LANG(?aL) IN ("pt","mul","en")) ${nomes} } GROUP BY ?i ?iLabel ORDER BY ?ord LIMIT 20`);
  for (const x of l) { const f = { som: true, n: nomeFilme(x.iLabel?.value || ''), art: nomeFilme(x.art?.value || '').slice(0, 40), sp: /^[A-Za-z0-9]{22}$/.test(x.sp?.value || '') ? 'track/' + x.sp.value : '' }, k = (f.n + '|' + f.art).toLowerCase(); if (bom(f) && !f.n.includes(' / ') && !m.get(k)?.sp) m.set(k, f) }
  return [...m.values()].slice(0, 6);
}
// Com o código, o link abre a música; sem ele, a busca do Spotify com o nome e o artista
export const linkMusica = f => 'https://open.spotify.com/' + (f.sp || 'search/' + encodeURIComponent(f.n + (f.art ? ' ' + f.art : '')));
// Link copiado do Spotify. Só serve o de uma música
export const lerSpotify = t => { const m = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{22})/.exec(t) || /spotify:(track|album|playlist|artist|episode|show):([A-Za-z0-9]{22})/.exec(t); return m ? m[1] + '/' + m[2] : '' };
export async function nomeSpotify(sp) { try { const r = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/' + sp), { referrerPolicy: 'no-referrer' }); return r.ok ? nomeFilme(String((await r.json()).title || '')) : '' } catch { return '' } }
