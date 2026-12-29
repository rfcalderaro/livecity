"""Gera dados/lugares/<a>_<b>.json para o modo Maps em Campo Grande.
Entrada: listas da Overture Maps já recortadas, em pickle: lugares (places) e áreas (base/land_use), que têm fábricas e shoppings.
Uso: python3 lugares-mapa.py places.pkl uso.pkl
Fonte: Overture Maps Foundation, overturemaps.org (CDLA Permissive 2.0, Apache 2.0 e CC0). Fora daqui, o app usa o OpenStreetMap."""
import collections, json, math, os, pickle, re, sys
import shapely.wkb
TIPOS = [('mercado', 'food_and_beverage_store|convenience|grocery|supermarket'), ('cafe', 'cafe|coffee|bakery|smoothie|dessert|ice_cream'), ('comida', 'restaurant|eatery|^bar$|music_venue|nightlife'),
  ('farmacia', 'pharmacy'), ('beleza', 'beauty|barber|spa'), ('academia', 'gym|fitness|sport'), ('pet', 'animal|veterin'), ('posto', 'gas_station'), ('carro', 'automotive|auto_dealer|vehicle'), ('banco', 'bank|atm'),
  ('saude', 'hospital|clinic|dental|health|diagnostics|outpatient|physical_medicine'), ('escola', 'school|college|education|place_of_learning|library'), ('hotel', 'lodging|hotel'), ('igreja', 'worship|religious'),
  ('parque', 'park|plaza|beach|theatre|cultural|museum|cinema|historic'), ('loja', 'store|shopping|mall'), ('empresa', 'manufacturer|corporate|supplier|industrial')]
AREAS = {'industrial': 'empresa', 'retail': 'loja', 'commercial': 'loja'}
FORA = re.compile('parking|event_or_party')
def tipo(c):
    if not c or FORA.search(c): return None
    return next((t for t, r in TIPOS if re.search(r, c)), None)
cel = collections.defaultdict(list); vistos = set()
for r in sorted(pickle.load(open(sys.argv[1], 'rb')), key=lambda r: -r['confidence']):
    n, t = (r['names'] or {}).get('primary'), tipo(r['basic_category'])
    if not n or not t or r['confidence'] < .8 or r.get('operating_status') not in (None, 'open'): continue
    g = shapely.wkb.loads(r['geometry']); k = (re.sub(r'\W', '', n.lower())[:12], round(g.y, 3), round(g.x, 3))
    if k in vistos: continue
    vistos.add(k); cel[(math.floor(g.y / .01), math.floor(g.x / .01))].append([n[:40].strip(), t, round(g.y, 5), round(g.x, 5)])
# Áreas grandes: guarda também o raio, para o check-in valer em toda a empresa. Elas vêm primeiro no quadro
for r in pickle.load(open(sys.argv[2], 'rb')):
    n, t = (r['names'] or {}).get('primary'), AREAS.get(r['class'])
    if not n or not t: continue
    g = shapely.wkb.loads(r['geometry']); c = g.centroid if g.contains(g.centroid) else g.representative_point(); x0, y0, x1, y1 = g.bounds
    raio = round(max((x1 - x0) * 102400, (y1 - y0) * 111195) / 2)
    nome = lambda s: re.sub(r'\W', '', s.lower())
    for l in cel.values(): l[:] = [x for x in l if not (nome(x[0]) == nome(n) and abs(x[2] - c.y) < .005 and abs(x[3] - c.x) < .005)]
    cel[(math.floor(c.y / .01), math.floor(c.x / .01))].insert(0, [n[:40].strip(), t, round(c.y, 5), round(c.x, 5), raio])
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dados', 'lugares'); os.makedirs(d, exist_ok=True)
for (a, b), l in cel.items(): json.dump(l, open(f'{d}/{a}_{b}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(cel), 'quadros,', sum(map(len, cel.values())), 'lugares', collections.Counter(x[1] for l in cel.values() for x in l))
