// Busca de filmes e séries no Wikidata (grátis, sem chave). Dali vêm o nome em português, o ano e o código do IMDb.
import { LOC } from './idioma.js?v=118';
const LINGUAS = /^pt/i.test(LOC) ? 'pt-br,pt,mul,en' : 'en,mul,pt';
const FIM = /(?:^| )(?:🎬 (.+?)(?: \((\d{4})\))?(?: (tt\d{7,9}))?|🎵 (.+?) spotify:(track|album|playlist|artist|episode|show):([A-Za-z0-9]{22}))$/u;
// O filme ou a música vai no fim do texto do Drop: "comentário 🎬 Nome (2004) tt0304141" ou "comentário 🎵 Nome spotify:track:…"
export const juntarFilme = (texto, f) => `${texto ? texto + ' ' : ''}${f.sp ? `🎵 ${f.n} spotify:${f.sp.replace('/', ':')}` : `🎬 ${f.n}${f.a ? ` (${f.a})` : ''}${f.id ? ' ' + f.id : ''}`}`;
export function separarFilme(texto) { const m = FIM.exec(texto); return m ? { texto: texto.slice(0, m.index).trim(), filme: m[4] ? { n: m[4], sp: m[5] + '/' + m[6] } : { n: m[1], a: m[2] || '', id: m[3] || '' } } : { texto, filme: null } }
export const nomeFilme = n => n.replace(/[\n\r🎬🎵]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
export const tituloFilme = f => { const t = (f.sp ? '🎵 ' : '🎬 ') + f.n, l = [...t]; return l.length > 29 ? l.slice(0, 27).join('').trim() + '…' : t };
let parar = null;
export async function buscarFilmes(t) {
  parar?.abort(); const c = parar = new AbortController(), tempo = setTimeout(() => c.abort(), 9000);
  const q = `SELECT ?i ?iLabel ?imdb (MIN(YEAR(?d)) AS ?ano) (MIN(?o) AS ?ord) (MAX(?s) AS ?serie) WHERE { SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search ${JSON.stringify(t)}; mwapi:language "${LINGUAS.startsWith('pt') ? 'pt' : 'en'}"; mwapi:limit "50". ?i wikibase:apiOutputItem mwapi:item. ?o wikibase:apiOrdinal true. } ?i wdt:P345 ?imdb. FILTER(STRSTARTS(?imdb,"tt")) FILTER EXISTS { VALUES ?c { wd:Q11424 wd:Q5398426 wd:Q15416 } ?i wdt:P31/wdt:P279* ?c } OPTIONAL { ?i wdt:P577 ?d1 } OPTIONAL { ?i wdt:P580 ?d2 } BIND(COALESCE(?d1,?d2) AS ?d) BIND(EXISTS { ?i wdt:P31/wdt:P279* wd:Q5398426 } AS ?s) SERVICE wikibase:label { bd:serviceParam wikibase:language "${LINGUAS}". } } GROUP BY ?i ?iLabel ?imdb ORDER BY ?ord LIMIT 8`;
  try {
    const r = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { signal: c.signal, referrerPolicy: 'no-referrer' }); if (!r.ok) throw Error('filmes ' + r.status);
    return (await r.json()).results.bindings.map(x => ({ n: nomeFilme(x.iLabel?.value || ''), a: x.ano?.value || '', id: /^tt\d{7,9}$/.test(x.imdb.value) ? x.imdb.value : '', serie: x.serie?.value == 'true' })).filter(f => f.n && !/^Q\d+$/.test(f.n));
  } finally { clearTimeout(tempo) }
}

// Link copiado do Spotify: música, álbum, playlist, artista ou podcast
export const lerSpotify = t => { const m = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{22})/.exec(t) || /spotify:(track|album|playlist|artist|episode|show):([A-Za-z0-9]{22})/.exec(t); return m ? m[1] + '/' + m[2] : '' };
export async function nomeSpotify(sp) { try { const r = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/' + sp), { referrerPolicy: 'no-referrer' }); return r.ok ? nomeFilme(String((await r.json()).title || '')) : '' } catch { return '' } }
