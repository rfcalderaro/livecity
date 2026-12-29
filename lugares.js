// Reconhece lugares por perto (mercado, academia, shopping...) com o OpenStreetMap.
// Só a região de ~1 km vai para a busca, nunca o ponto exato. Visitas, casa e trabalho ficam só no aparelho.
// Igrejas, hospitais e farmácias ficam fora da busca de propósito: revelam dados sensíveis. A pessoa pode marcar à mão (opcoes-lugar.js).
export const TIPOS_LUGAR = { mercado: 'Mercado', padaria: 'Padaria', academia: 'Academia', shopping: 'Shopping', comida: 'Restaurante ou bar', estudo: 'Escola ou faculdade', parque: 'Parque ou praça', casa: 'Casa', trabalho: 'Trabalho' };
const FILTROS = ['shop~"^(supermarket|convenience|greengrocer|butcher|bakery|mall)$"', 'leisure~"^(fitness_centre|sports_centre|park)$"', 'amenity~"^(restaurant|fast_food|cafe|bar|pub|school|college|university)$"', 'place=square'];
const tipo = t => t.shop == 'mall' ? 'shopping' : t.shop == 'bakery' ? 'padaria' : t.shop ? 'mercado' : /centre/.test(t.leisure) ? 'academia' : t.leisure || t.place ? 'parque' : /school|college|university/.test(t.amenity) ? 'estudo' : 'comida';
const CELA = .01, MARGEM = .002;
export const cela = q => [Math.floor(q.lat / CELA), Math.floor(q.lng / CELA)];
export function endereco([a, b]) {
  const c = [a * CELA - MARGEM, b * CELA - MARGEM, (a + 1) * CELA + MARGEM, (b + 1) * CELA + MARGEM].map(x => x.toFixed(3)).join();
  return 'https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(`[out:json][timeout:20];(${FILTROS.map(f => `nwr(${c})[name][${f}];`).join('')});out body bb 400;`);
}
export async function buscar(c) {
  const r = await fetch(endereco(c), { signal: AbortSignal.timeout?.(25000) }); if (!r.ok) throw new Error('Busca de lugares: ' + r.status);
  return (await r.json()).elements.filter(e => e.tags?.name && (e.lat != null || e.bounds)).map(e => {
    const b = e.bounds; return { id: e.type[0] + e.id, tipo: tipo(e.tags), nome: String(e.tags.name).slice(0, 40), c: b ? [b.minlat, b.minlon, b.maxlat, b.maxlon] : [e.lat, e.lon, e.lat, e.lon] };
  });
}
const entre = (x, a, b) => Math.min(Math.max(x, a), b);
// Distância até a borda do lugar (0 quando está dentro). Até 15 m conta como empate, e o menor vence: a loja antes do shopping.
export function perto(lugares, q, dist, max) {
  const area = l => (l.c[2] - l.c[0]) * (l.c[3] - l.c[1]);
  return lugares.map(l => ({ ...l, d: dist(q, { lat: entre(q.lat, l.c[0], l.c[2]), lng: entre(q.lng, l.c[1], l.c[3]) }) })).filter(l => l.d <= max).sort((a, b) => (a.d < 15 ? 0 : a.d) - (b.d < 15 ? 0 : b.d) || area(a) - area(b));
}
