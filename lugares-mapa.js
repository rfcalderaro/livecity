// Modo Maps: lojas, mercados, restaurantes e outros lugares da área que está na tela.
// Campo Grande (Rio) vem de dados/lugares (Overture Maps Foundation, overturemaps.org). Fora dali, busca no OpenStreetMap a área da tela.
import { T } from './idioma.js?v=121';
const C = .01, REGIAO = { a: [-2297, -2286], b: [-4363, -4351] }, guardados = new Map();
export const TIPOS_MAPA = {
  comida: [T('Restaurante ou bar'), '#e8710a', 'M7 3v8M4.500 3v5a2.500 2.500 0 0 0 5 0V3M7 11v10M17 3c-2 1-3 3.500-3 6.500V13h3M17 3v18'], cafe: [T('Café ou padaria'), '#a4561c', 'M4 9h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4ZM16 10.500h2a2.500 2.500 0 0 1 0 5h-2M8 3v3M12 3v3'],
  mercado: [T('Mercado'), '#1a73e8', 'M3 4h2.500l2.500 11h10l2-8H6.500M9.500 19.500h.01M16.500 19.500h.01'], loja: [T('Loja'), '#1a73e8', 'M5 8h14l1 12H4ZM8.500 10V7a3.500 3.500 0 0 1 7 0v3'],
  farmacia: [T('Farmácia'), '#0f9d58', 'M12 5v14M5 12h14'], saude: [T('Saúde'), '#d93025', 'M6 4v16M18 4v16M6 12h12'], beleza: [T('Beleza'), '#c2399a', 'M6 8.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM6 20.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM8 7.500 20 18M8 16.500 20 6'],
  academia: [T('Academia ou esporte'), '#00838f', 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12'], pet: [T('Pet shop ou veterinário'), '#8d5a34', 'M12 12c-3 0-5 3-5 5s2 2.500 5 2.500 5-.5 5-2.500-2-5-5-5ZM6 10.500h.01M10 6.500h.01M14 6.500h.01M18 10.500h.01'], posto: [T('Posto'), '#5f6368', 'M5 20V5h9v15M4 20h11M8 9h3M14 11h2.500v6a1.500 1.500 0 0 0 3 0V9l-3-3'],
  carro: [T('Carros'), '#5f6368', 'M4 16v-4l2-5h12l2 5v4ZM4 12h16M7 16v2.500M17 16v2.500'], banco: [T('Banco'), '#5f6368', 'M3 9l9-5 9 5ZM6 12v5M12 12v5M18 12v5M3 20h18'], escola: [T('Escola ou curso'), '#5f6368', 'M2 9l10-5 10 5-10 5ZM6 11.500V17c3 2.500 9 2.500 12 0v-5.500'],
  hotel: [T('Hotel'), '#c2399a', 'M3 6v13M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-7v5M7 12h.01'], igreja: [T('Igreja ou templo'), '#5f6368', 'M12 3v18M7 8.500h10'], parque: [T('Lazer'), '#188038', 'M12 21v-7M12 3 6 14h12Z'],
  roupa: [T('Moda e roupas'), '#1a73e8', 'M8.500 4 3.500 7l2 4 2-1v10h9V10l2 1 2-4-5-3a3.500 3.500 0 0 1-7 0Z'], calcado: [T('Calçados'), '#d93025', 'M3 7.500V17h18v-1.500c0-2-2-2.800-4-3.300L11.500 8 9.500 10H6.500ZM3 14h17'], doce: [T('Sorvete ou doces'), '#c2399a', 'M7 10a5 5 0 0 1 10 0ZM6 10h12M7.500 10 12 21l4.500-11'],
  eletronico: [T('Celulares e eletrônicos'), '#5e35b1', 'M7.500 3h9v18h-9ZM11 18h2'], joia: [T('Ótica e joias'), '#00838f', 'M7 15a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM17 15a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM10.500 11h3'],
  empresa: [T('Empresa'), '#455a64', 'M3 20V9l6 4V9l6 4V4h6v16ZM7 16.500h2M13 16.500h2'],
};
function tipoOsm(t) {
  const s = t.shop, a = t.amenity || '', l = t.leisure || '', r = t.tourism || '';
  if (/^(restaurant|fast_food|bar|pub|food_court|ice_cream|nightclub)$/.test(a)) return 'comida'; if (a == 'cafe' || s == 'bakery') return 'cafe'; if (a == 'pharmacy' || s == 'chemist') return 'farmacia';
  if (/^(supermarket|convenience|greengrocer|butcher|wholesale)$/.test(s)) return 'mercado'; if (/^(hairdresser|beauty|cosmetics)$/.test(s)) return 'beleza'; if (s == 'pet' || a == 'veterinary') return 'pet'; if (/^(car|car_repair|car_parts|tyres|motorcycle)$/.test(s)) return 'carro'; if (s) return 'loja';
  if (/^(hospital|clinic|doctors|dentist)$/.test(a)) return 'saude'; if (a == 'fuel') return 'posto'; if (a == 'bank') return 'banco'; if (/^(school|college|university|kindergarten|library)$/.test(a)) return 'escola'; if (a == 'place_of_worship') return 'igreja';
  if (t.landuse == 'industrial' || t.man_made == 'works') return 'empresa'; if (/^(fitness_centre|sports_centre|stadium)$/.test(l)) return 'academia'; if (/^(hotel|hostel|guest_house|motel)$/.test(r)) return 'hotel'; return l || r || /^(theatre|cinema|arts_centre)$/.test(a) ? 'parque' : null;
}
const nosDados = ([a, b]) => a >= REGIAO.a[0] && a <= REGIAO.a[1] && b >= REGIAO.b[0] && b <= REGIAO.b[1];
const pronto = l => l.map(([nome, tipo, lat, lng, raio = 0]) => ({ nome, tipo, lat, lng, raio, // raio: só em áreas grandes, como fábricas e shoppings
    id: nome + lat + lng }));
export async function lugaresEm(s, o, n, l) {
  const q = []; for (let a = Math.floor(s / C); a <= Math.floor(n / C); a++) for (let b = Math.floor(o / C); b <= Math.floor(l / C); b++) q.push([a, b]);
  if (q.length > 24) return []; const falta = q.filter(c => !guardados.has(c.join('_')));
  await Promise.all(falta.filter(nosDados).map(async c => { const r = await fetch(`dados/lugares/${c.join('_')}.json`); if (!r.ok && r.status != 404) throw new Error('Lugares: ' + r.status); guardados.set(c.join('_'), r.ok ? pronto(await r.json()) : []) }));
  const fora = falta.filter(c => !nosDados(c));
  if (fora.length) {
    const as = fora.map(c => c[0]), bs = fora.map(c => c[1]), cx = [Math.min(...as) * C, Math.min(...bs) * C, (Math.max(...as) + 1) * C, (Math.max(...bs) + 1) * C].map(x => x.toFixed(2)).join();
    const r = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(`[out:json][timeout:20];(${['shop', 'amenity~"^(restaurant|fast_food|bar|pub|food_court|ice_cream|nightclub|cafe|pharmacy|veterinary|hospital|clinic|doctors|dentist|fuel|bank|school|college|university|kindergarten|library|place_of_worship|theatre|cinema|arts_centre)$"', 'leisure~"^(fitness_centre|sports_centre|stadium|park)$"', 'tourism~"^(hotel|hostel|guest_house|motel|museum|attraction)$"', 'landuse=industrial', 'man_made=works'].map(f => `nwr(${cx})[name][${f}];`).join('')});out center 1500;`), { signal: AbortSignal.timeout?.(25000) });
    if (!r.ok) throw new Error('Lugares: ' + r.status); for (const c of fora) guardados.set(c.join('_'), []);
    for (const e of (await r.json()).elements) { const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon, t = e.tags?.name && tipoOsm(e.tags); if (t && lat != null) guardados.get([Math.floor(lat / C), Math.floor(lng / C)].join('_'))?.push({ nome: String(e.tags.name).slice(0, 40), tipo: t, lat, lng, raio: t == 'empresa' ? 300 : 0, id: e.type[0] + e.id }) }
  }
  return q.flatMap(c => guardados.get(c.join('_')) || []).filter(x => x.lat >= s && x.lat <= n && x.lng >= o && x.lng <= l).sort((x, y) => y.raio - x.raio);
}
