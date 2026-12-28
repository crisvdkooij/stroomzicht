"""Maakt src/data/net.json: het echte hoogspanningsnet uit OpenStreetMap als doorzoekbaar netwerk.

    python tools/geo/3-net.py werkmap        (na 2-land.py)

Stations worden knopen, lijnen en kabels worden bogen. Elk onderstation krijgt een route over echte
lijnen naar het dichtstbijzijnde koppelstation, en elke buurcel een onderstation.
"""
import collections, heapq, json, math, os, re, sys, time
import numpy as np, pyarrow.parquet as pq, shapely
from shapely import STRtree
sys.path.insert(0, os.path.dirname(__file__))
from gemeen import *

work = sys.argv[1]; root = os.path.join(os.path.dirname(__file__), '..', '..')
t0 = time.time(); log = lambda *a: print(f'{time.time() - t0:5.1f}s', *a)
land = json.load(open(f'{root}/src/data/land.json'))
NL = shapely.union_all([proj(shapely.from_wkb(r['geometry'])).simplify(0.2) for r in pq.read_table(f'{work}/grenzen.parquet').to_pylist() if r['subtype'] == 'region'])
near = NL.buffer(6, quad_segs=2); shapely.prepare(near); shapely.prepare(NL)

def volts(t): return sorted({int(x) // 1000 for x in re.split(r'[;/ ]+', t.get('voltage') or '') if x.isdigit() and int(x) >= 1000}, reverse=True)

subs, ways = [], []
for r in pq.read_table(f'{work}/stroom.parquet').to_pylist():
    t = dict(r['source_tags'] or []); v = volts(t)
    if not v or v[0] < 50: continue
    g = shapely.from_wkb(r['geometry']); b = g.bounds
    if b[2] < 3.2 or b[0] > 7.4 or b[3] < 50.7 or b[1] > 53.8: continue
    g = proj(g)
    if not near.intersects(g): continue
    if r['class'] == 'substation': subs.append(((r['names'] or {}).get('primary'), t, v, g))
    elif g.geom_type == 'LineString': ways.append((v, r['class'] == 'cable', g))
log(len(subs), 'stationsvlakken,', len(ways), 'lijnstukken')

# ---------- stations ----------
schoon = lambda n: re.sub(r'\s*\b\d+(/\d+)*\s*kV\b[ -]*', ' ', n or '').strip().replace('a/d ', 'aan den ').replace("'s Graveland", "'s-Graveland").replace("'s Hertogenbosch", "'s-Hertogenbosch").replace('Breukelen Kortrijk', 'Breukelen')
SKIP = re.compile(r'opstijgpunt|tractie|hoogspanningsverbinding|onderdoorgang|convert|compensatie|vernieuwing|landstation|LC-10|scheelkampen|windpark|gemini'
                  # stations van één klant of installatie, niet voor aansluitingen in de omgeving
                  r'|centrale diemen|akzo|^avi$|delesto|exxon|shell|wkc|philips|urenco|salinco|stikstof|zonnepark|noordzeewind|windplan|westermeerdijk|kernenergie'
                  r'|slochteren|spitsbergen|de eeker|scheemderzwaag|zuidwending|^norg$|avermieden|enecogen|saturn|hydrogen|doekegat|oostpolder|onyx|power plant', re.I)
st = []                                      # naam, spanningen, soort, vlak
for n, t, v, g in subs:
    if not n or not shapely.contains_xy(near, *g.centroid.coords[0]) or not NL.intersects(g): continue
    if t.get('substation') in ('traction', 'transition', 'compensation', 'converter', 'generation', 'industrial') or SKIP.search(n): continue
    v = [k for k in v if k in (380, 220, 150, 110)] 
    if v: st.append([schoon(n), v, g, t.get('ref')])
ehs = [s for s in st if s[1][0] >= 220]; hs = [s for s in st if s[1][0] < 220]
# delen met dezelfde naam op dezelfde plek horen bij één station
def voeg(lst, d):
    o = []
    for s in sorted(lst, key=lambda s: -s[2].area):
        m = next((q for q in o if q[2].distance(s[2]) < d and (q[0] == s[0] or q[2].distance(s[2]) < 0.35 * KM)), None)
        if m: m[1] = sorted(set(m[1]) | set(s[1]), reverse=True); m[2] = shapely.union(m[2], s[2])
        else: o.append(list(s))
    return o
# koppelstations waarvan het 150/110 kV-deel in de open data geen eigen naam heeft
KOPPEL = {'Crayestein': [150], 'Simonshaven': [150], 'Tilburg': [150], 'Eemshaven': [110]}
ehs, hs = voeg(ehs, 2 * KM), voeg(hs, 1.2 * KM)
kop = []                                     # koppelstation: 380/220 kV met 150/110 kV ernaast
for e in ehs:
    lv = [k for k in e[1] if k < 220]; buur = [h for h in hs if h[2].distance(e[2]) < 1.6 * KM]
    kop.append((e, sorted(set(lv) | {h[1][0] for h in buur}, reverse=True) or KOPPEL.get(e[0], []), buur) if e[0] != 'Amaliahaven' else (e, [], []))
log(len(ehs), 'EHS-stations,', sum(1 for k in kop if k[1]), 'koppelstations,', len(hs), 'HS-stations')


# ---------- netwerk van knopen en bogen ----------
class Net:
    """Lijnstukken van één spanningsgroep als graaf, met stations als verzamelknopen."""
    def __init__(self, kvs, stations, grens=False):
        self.grens = grens                       # lijnen over de landsgrens heel laten
        self.xy, self.id, self.adj = [], {}, collections.defaultdict(dict)
        for s in stations: self.xy.append(s[2].centroid.coords[0])
        self.ns = len(stations); runs = []
        for v, cable, g in ways:
            k = [x for x in v if x in kvs]
            if not k: continue
            run = []
            for c in g.coords:
                key = (round(c[0], 3), round(c[1], 3))
                if key not in self.id: self.id[key] = len(self.xy); self.xy.append(c)
                run.append(self.id[key])
            runs.append((run, k[0], cable))
        pts = shapely.points(np.array(self.xy)); first = self.ns; tree = STRtree(pts[first:]); lid = {}
        for i, s in enumerate(stations):         # alles binnen het hek van een station is het station
            for j in tree.query(s[2].buffer(0.3), 'intersects'): lid.setdefault(int(j) + first, i)
        for n, t, v, g in subs:                  # opstijgpunten en naamloze veldjes: één punt
            if v[0] not in kvs or g.area > 4: continue
            q = [int(j) + first for j in tree.query(g.buffer(0.12), 'intersects')]
            q = [j for j in q if j not in lid]
            for j in q: lid[j] = q[0]
        for run, kv, cable in runs:
            run = [lid.get(n, n) for n in run]
            for a, b in zip(run, run[1:]): self.link(a, b, kv, cable)
        # losse eindjes die net niet op elkaar aansluiten
        loose = [n for n in list(self.adj) if n >= first and len(self.adj[n]) == 1]
        for n in loose:
            c = [(math.dist(self.xy[n], self.xy[m]), m) for m in {lid.get(int(j) + first, int(j) + first) for j in tree.query(pts[n].buffer(1.1), 'intersects')}]
            c = sorted((d, m) for d, m in c if m != n and m not in self.adj[n] and not self.close(n, m))
            if c: self.link(n, c[0][1], 0, False)

    def link(self, a, b, kv, cable):
        if a == b: return
        d = math.dist(self.xy[a], self.xy[b])
        if b not in self.adj[a] or self.adj[a][b][1] == 0: self.adj[a][b] = self.adj[b][a] = (d, kv, cable)

    def close(self, a, b, depth=12):
        seen, front = {a}, [a]
        for _ in range(depth):
            front = [m for n in front for m in self.adj[n] if m not in seen]; seen.update(front)
            if b in seen: return True
        return False

    def contract(self):
        """Rijgt punten tussen twee knopen aaneen tot één boog."""
        kind = lambda e: (e[1], e[2]) if e[1] else None
        def key(n):
            if n < self.ns or len(self.adj[n]) != 2: return True
            a, b = (kind(e) for e in self.adj[n].values()); return a is not None and b is not None and a != b
        keys = [n for n in self.adj if key(n)]; num = {n: n for n in range(self.ns)}; arcs, seen = [], set()
        for n in keys:
            for m in list(self.adj[n]):
                if (n, m) in seen: continue
                path, k, L = [n], None, 0; a, b = n, m
                while True:
                    e = self.adj[a][b]; L += e[0]; k = k or kind(e); path.append(b)
                    if b < self.ns or b in num or key(b): break
                    nx = [q for q in self.adj[b] if q != a]
                    if not nx: break
                    a, b = b, nx[0]
                seen.add((path[0], path[1])); seen.add((path[-1], path[-2]))
                arcs.append([path[0], path[-1], k or (0, False), L, [self.xy[p] for p in path]])
        return arcs


def tidy(net):
    """Voegt dubbele circuits samen, snoeit losse stompjes en rijgt bogen opnieuw aaneen."""
    arcs = net.contract(); buiten = lambda n: not shapely.contains_xy(NL, *net.xy[n])
    while True:
        best = {}
        for a in arcs:
            if a[0] == a[1]: continue
            k = (min(a[0], a[1]), max(a[0], a[1]))
            if k not in best or (best[k][2][0] == 0, best[k][3]) > (a[2][0] == 0, a[3]): best[k] = a
        arcs = list(best.values()); deg = collections.Counter(n for a in arcs for n in a[:2])
        keep = [a for a in arcs if not any(n >= net.ns and deg[n] == 1 and not (net.grens and buiten(n)) for n in a[:2])]
        at = collections.defaultdict(list)
        for a in keep:
            for n in a[:2]: at[n].append(a)
        merged, dead = 0, set()
        for n, l in list(at.items()):
            if n < net.ns or len(l) != 2 or id(l[0]) in dead or id(l[1]) in dead: continue
            p, q = l
            if p[2][0] and q[2][0] and p[2] != q[2]: continue
            A = p if p[1] == n else [p[1], p[0], p[2], p[3], p[4][::-1]]; B = q if q[0] == n else [q[1], q[0], q[2], q[3], q[4][::-1]]
            if A[1] != n or B[0] != n or A[0] == B[1]: continue
            c = [A[0], B[1], A[2] if A[2][0] else B[2], A[3] + B[3], A[4] + B[4][1:]]
            dead.update((id(p), id(q))); keep.append(c); merged += 1
            for m, old in ((A[0], p), (B[1], q)): at[m] = [c if z is old else z for z in at[m]]
        keep = [a for a in keep if id(a) not in dead]
        if len(keep) == len(arcs) and not merged: return keep
        arcs = keep


koppel = [k for k in kop if k[1]]; schakel = [k for k in kop if not k[1]]
E = Net({380, 220}, [k[0] for k in koppel + schakel], True); ea = tidy(E)
# een koppelstation is op het 150/110 kV-net het vlak van zijn buurstations plus zichzelf
own = {id(h): i for i, k in enumerate(koppel) for h in k[2]}
hsn = [[k[0][0], k[1], shapely.union_all([k[0][2]] + [h[2] for h in k[2] if h[2].distance(k[0][2]) < 1.2 * KM]).buffer(0.2), None] for k in koppel]
H = Net({150, 110}, hsn + hs); ha = tidy(H); nk = len(koppel)
log('EHS-bogen', len(ea), ' HS-bogen', len(ha), 'lengte', round(sum(a[3] for a in ha) / KM), 'km')

# ---------- kortste route naar een koppelstation ----------
g = collections.defaultdict(list)
for i, a in enumerate(ha): g[a[0]].append((a[1], a[3], i)); g[a[1]].append((a[0], a[3], i))
D, up, src = {i: 0 for i in range(nk)}, {}, {i: i for i in range(nk)}; pq_ = [(0, i) for i in range(nk)]
while pq_:
    d, n = heapq.heappop(pq_)
    if d > D[n]: continue
    for m, l, i in g[n]:
        if d + l < D.get(m, 1e9): D[m] = d + l; up[m] = i; src[m] = src[n]; heapq.heappush(pq_, (d + l, m))
for i, h in enumerate(hs):                   # onderstation op hetzelfde terrein als het koppelstation
    if nk + i not in src:
        k = min(range(nk), key=lambda k: koppel[k][0][2].distance(h[2]) + (0 if h[1][0] in koppel[k][1] else 1e3))
        src[nk + i] = k; D[nk + i] = h[2].distance(koppel[k][0][2])
        if D[nk + i] > 3 * KM: log('geen lijn gevonden voor', h[0], 'naar', koppel[k][0][0], round(D[nk + i] / KM, 1), 'km')

# ---------- onderstation per buurcel ----------
def unrle(a): return [v for v, n in zip(a[::2], a[1::2]) for _ in range(n)]
h = land['hex']; HW = math.sqrt(3) * h['R']; VS = 1.5 * h['R']; hx, hy = [], []
for r, c, n in zip(*[iter(h['runs'])] * 3):
    for k in range(n): hx.append((c + k + 0.5 * (r & 1)) * HW); hy.append(r * VS)
hx, hy = np.array(hx), np.array(hy); gem = np.array(unrle(h['gem'])); gop = np.array([g[2] for g in land['gem']])
pos = np.array([x[2].centroid.coords[0] for x in hs])
cel = np.argmin((hx[:, None] - pos[:, 0])**2 + (hy[:, None] - pos[:, 1])**2, axis=0); sop = gop[gem[cel]]
hop = gop[gem]; hop = np.where(hop > 2, 1 - (hop == 3) + (hop == 3) * 1, hop)     # kleine netbeheerders hangen onder een buur
hop = np.where(gop[gem] == 3, 2, hop); so = np.where(sop == 3, 2, np.where(sop > 3, 1, sop))
dist = np.hypot(hx[:, None] - pos[:, 0], hy[:, None] - pos[:, 1]) * np.where(hop[:, None] != so[None, :], 1.8, 1)
hos = np.argmin(dist, axis=1); adr = np.array(h['adr']); per = np.bincount(hos, weights=adr, minlength=len(hs))
log('adressen per onderstation: mediaan', int(np.median(per)), 'grootste', [(hs[i][0], int(per[i])) for i in np.argsort(-per)[:5]], 'leeg', [hs[i][0] for i in np.flatnonzero(np.bincount(hos, minlength=len(hs)) == 0)])

# ---------- wegschrijven ----------
REGIO = {'Groningen–Drenthe': ['Eemshaven', 'Weiwerd', 'Meeden', 'Vierverlaten', 'Zeijerveen'], 'Friesland': ['Bergum', 'Louwsmeer', 'Oudehaske'],
         'Overijssel–Noordoostpolder': ['Ens', 'Zwolle', 'Hengelo'], 'Flevopolder–Gelderland–Utrecht': ['Lelystad', 'Dodewaard', 'Doetinchem', 'Breukelen'],
         'Noord-Holland': ['Diemen', 'Oostzaan', 'Beverwijk', 'Vijfhuizen'],
         'Zuid-Holland': ['Bleiswijk', 'Wateringen', 'Westerlee', 'Maasvlakte', 'Simonshaven', 'Crayestein', 'Krimpen aan den IJssel'],
         'Zeeland–West-Brabant': ['Borssele', 'Rilland', 'Geertruidenberg'], 'Midden- en Oost-Brabant': ['Tilburg', 'Eindhoven', 'Boxmeer'], 'Limburg': ['Maasbracht']}
regs = list(REGIO); reg = {n: i for i, r in enumerate(REGIO.values()) for n in r}
P = lambda c: [round(c[0], 1), round(c[1], 1)]
line = lambda pts, tol: delta(raster(shapely.LineString(pts).simplify(tol).coords)) if len(pts) > 1 else []
num = {n: n for n in range(H.ns)}
for a in ha:
    for n in a[:2]: num.setdefault(n, len(num))
ups = [-1] * len(num)
for n, i in up.items():
    if n in num: ups[num[n]] = i
from shapely.ops import linemerge
t50 = [shapely.unary_union([g for v, c, g in ways if v[0] == 50 and c == cable]) for cable in (False, True)]
m50 = [linemerge(g) if g.geom_type == 'MultiLineString' else g for g in t50]
l50 = [[int(c), line(l.coords, 0.35)] for c, m in enumerate(m50) for l in (m.geoms if hasattr(m, 'geoms') else [m]) if l.length > 1.2 and NL.intersects(l)]
grens = []
for a in ea:
    for n in a[:2]:
        if n >= E.ns and not shapely.contains_xy(NL, *E.xy[n]): grens.append(P(E.xy[n]))
out = {'q': Q, 'reg': regs,
       'kop': [[k[0][0], *P(k[0][2].centroid.coords[0]), k[0][1][0], k[1][0], reg[k[0][0]]] for k in koppel],
       'sch': [[k[0][0], *P(k[0][2].centroid.coords[0]), k[0][1][0]] for k in schakel],
       'os': [[x[0], *P(x[2].centroid.coords[0]), x[1][0], int(src[nk + i])] for i, x in enumerate(hs)],
       'hs': [[a[2][0] or 150, int(a[2][1]), num[a[0]], num[a[1]], line(a[4], 0.25)] for a in ha], 'up': ups,
       'ehs': [[a[2][0] or 380, int(a[2][1]), a[0] if a[0] < E.ns else -1, a[1] if a[1] < E.ns else -1, line(a[4], 0.25)] for a in ea],
       'ms50': l50, 'grens': grens, 'hexos': [v for p in [(int(a), len(list(b))) for a, b in __import__('itertools').groupby(hos.tolist())] for v in p]}
s = json.dumps(out, ensure_ascii=False, separators=(',', ':')); open(f'{root}/src/data/net.json', 'w').write(s)
log({k: len(json.dumps(v, separators=(',', ':'))) // 1024 for k, v in out.items()}, 'kB;', len(s) // 1024, 'kB totaal;', len(koppel), 'koppel', len(hs), 'onderstations')
print(sorted(out['grens']))
