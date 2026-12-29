# Gera moradores-ruas.js. Precisa de pyarrow e shapely. Uso: python3 ferramentas/ruas.py
# Baixa as ruas do Overture Maps (dados © OpenStreetMap, licença ODbL) e calcula os caminhos a pé entre os lugares.
import heapq, json, math, os, subprocess, pickle, collections
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely.wkb, shapely.geometry as sg
AQUI = os.path.dirname(os.path.abspath(__file__)); W, S, E, N = -43.600, -22.935, -43.535, -22.880
# Casas são inventadas. Os outros pontos são lugares reais (Overture Maps, places); os nomes ficam em REAIS, no moradores.js
LUGARES = dict(casaT=(-22.8975, -43.5505), casaC=(-22.9140, -43.5665), casaL=(-22.9125, -43.5510), casaB=(-22.8930, -43.5680), padaria=(-22.89958, -43.57309), academia=(-22.90723, -43.56209),
  escola=(-22.90126, -43.55656), biblioteca=(-22.90548, -43.56145), cafe=(-22.90355, -43.55757), faculdade=(-22.90497, -43.55712), praca=(-22.90186, -43.54905), teatro=(-22.8984, -43.5634), bar=(-22.89959, -43.56632), mercado=(-22.9035, -43.55621), campo=(-22.90156, -43.54582),
  casaR=(-22.8965, -43.5455), casaS=(-22.9040, -43.5710), casaD=(-22.9200, -43.5650), casaI=(-22.9210, -43.5520), casaO=(-22.8950, -43.5740), clinica=(-22.9081, -43.55912), vet=(-22.91186, -43.55501), calcadao=(-22.9033, -43.5597), lanchonete=(-22.90244, -43.54861), estudio=(-22.89874, -43.56744),
  casaV=(-22.9075, -43.5475), casaK=(-22.8905, -43.5600), casaN=(-22.9175, -43.5480), casaQ=(-22.9110, -43.5760), casaM=(-22.8900, -43.5530), casaH=(-22.9055, -43.5430), casaE=(-22.9180, -43.5620), casaY=(-22.8880, -43.5720),
  salao=(-22.90643, -43.5572), oficina=(-22.91322, -43.55565), farmacia=(-22.90197, -43.55993), loja=(-22.90351, -43.55768), petiscaria=(-22.90506, -43.55655), predio=(-22.90404, -43.55956), feira=(-22.90131, -43.567), parque=(-22.9009, -43.56935), obra=(-22.9100, -43.5700), danca=(-22.88825, -43.56161))
cache = '/tmp/ov/r.pkl'
if os.path.exists(cache): R = pickle.load(open(cache, 'rb'))
else:
  d = ds.dataset('overturemaps-us-west-2/release/2026-12-16.0/theme=transportation/type=segment/', filesystem=fs.S3FileSystem(anonymous=True, region='us-west-2'), format='parquet')
  R = d.to_table(columns=['id', 'geometry', 'class', 'subtype'], filter=(pc.field('bbox', 'xmin') < E) & (pc.field('bbox', 'xmax') > W) & (pc.field('bbox', 'ymin') < N) & (pc.field('bbox', 'ymax') > S)).to_pylist()
metros = lambda a, b: math.hypot((a[0] - b[0]) * 111195, (a[1] - b[1]) * 111195 * math.cos(math.radians(a[0])))
G = collections.defaultdict(dict); CASA = set()
for r in R:
  if r['subtype'] != 'road' or r['class'] in ('service', 'track', 'motorway', 'unknown', 'cycleway'): continue
  c = [(round(y, 7), round(x, 7)) for x, y, *_ in shapely.wkb.loads(r['geometry']).coords]
  for a, b in zip(c, c[1:]):
    if a != b: G[a][b] = G[b][a] = metros(a, b)
# maior parte conectada
visto, maior = set(), set()
for n in G:
  if n in visto: continue
  p, g = [n], {n}
  while p:
    for v in G[p.pop()]:
      if v not in g: g.add(v); p.append(v)
  visto |= g; maior = max(maior, g, key=len)
no = {k: min(maior, key=lambda n: metros(n, q)) for k, q in LUGARES.items()}
def caminho(a, b):
  D, V, H = {a: 0}, {}, [(0, a)]
  while H:
    d, n = heapq.heappop(H)
    if n == b: break
    if d > D[n]: continue
    for v, w in G[n].items():
      if d + w < D.get(v, 9e9): D[v] = d + w; V[v] = n; heapq.heappush(H, (d + w, v))
  l = [b]
  while l[-1] != a: l.append(V[l[-1]])
  return l[::-1]
node = "import('./moradores.js').then(({ MORADORES, agenda }) => { const s = new Set(); for (const m of MORADORES) for (let d = 20000; d < 20008; d++) { const l = [agenda(m, d - 1).at(-1), ...agenda(m, d)]; for (let i = 1; i < l.length; i++) if (l[i].onde != l[i - 1].onde) s.add([l[i].onde, l[i - 1].onde].sort().join('>')) } console.log([...s].join('\\n')) })"
pares = [tuple(x.split('>')) for x in subprocess.run(['node', '-e', node], cwd=os.path.join(AQUI, '..'), capture_output=True, text=True, check=True).stdout.split()]
RUAS = {}
for a, b in sorted(pares):
  l = caminho(no[a], no[b]); s = [(y, x) for x, y in sg.LineString([(y, x) for x, y in l]).simplify(0.00002).coords]
  RUAS[f'{a}>{b}'] = dict(m=round(sum(map(metros, s, s[1:]))), p=[[round(v, 5) for v in q] for q in s])
json_ = lambda o: json.dumps(o, separators=(',', ':'))
open(os.path.join(AQUI, '..', 'moradores-ruas.js'), 'w').write('// Gerado por ferramentas/ruas.py. Dados © OpenStreetMap (ODbL), via Overture Maps.\nexport const LUGARES = ' + json_({k: [round(v, 5) for v in q] for k, q in no.items()}) + ';\nexport const RUAS = {\n' + ',\n'.join(f'"{k}":{json_(v)}' for k, v in RUAS.items()) + '\n};\n')
print(len(RUAS), 'caminhos', {k: v['m'] for k, v in RUAS.items()}); print({k: round(metros(no[k], LUGARES[k])) for k in no})
