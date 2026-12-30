"""Maakt src/data/land.json: gemeenten, water, buurcellen, plaatsen en postcodes.

    python tools/geo/2-land.py werkmap
"""
import collections, json, math, os, sys, time
import numpy as np, pyarrow.parquet as pq, shapely
from shapely import STRtree
sys.path.insert(0, os.path.dirname(__file__))
from gemeen import *

work = sys.argv[1]; root = os.path.join(os.path.dirname(__file__), '..', '..')
t0 = time.time(); log = lambda *a: print(f'{time.time() - t0:5.1f}s', *a)
rows = lambda n: pq.read_table(f'{work}/{n}.parquet').to_pylist()
naam = lambda r: (r['names'] or {}).get('primary')
PROV = {'NL-DR': 'Drenthe', 'NL-FL': 'Flevoland', 'NL-FR': 'Friesland', 'NL-GE': 'Gelderland', 'NL-GR': 'Groningen', 'NL-LI': 'Limburg',
        'NL-NB': 'Noord-Brabant', 'NL-NH': 'Noord-Holland', 'NL-OV': 'Overijssel', 'NL-UT': 'Utrecht', 'NL-ZE': 'Zeeland', 'NL-ZH': 'Zuid-Holland'}
provs = sorted(PROV.values())

# Netbeheerder per gemeente. Basis is de provincie; de uitzonderingen volgen de operator-tags van
# stations in OpenStreetMap. Een benadering: grenzen lopen soms dwars door een gemeente.
OPS = ['Liander', 'Enexis', 'Stedin', 'Westland Infra', 'Coteq', 'Rendo']
OP_PROV = {'Friesland': 0, 'Noord-Holland': 0, 'Flevoland': 0, 'Gelderland': 0, 'Groningen': 1, 'Drenthe': 1, 'Overijssel': 1,
           'Noord-Brabant': 1, 'Limburg': 1, 'Utrecht': 2, 'Zuid-Holland': 2, 'Zeeland': 2}
OP_GEM = {'Heemstede': 2, 'Westland': 3, 'Midden-Delfland': 3, 'Almelo': 4, 'Oldenzaal': 4, 'Hoogeveen': 5,
          **{g: 0 for g in ['Alphen aan den Rijn', 'Hillegom', 'Kaag en Braassem', 'Katwijk', 'Leiden', 'Leiderdorp', 'Lisse', 'Nieuwkoop', 'Noordwijk',
                            'Oegstgeest', 'Teylingen', 'Voorschoten', 'Waddinxveen', 'Wassenaar', 'Zoeterwoude', 'Zuidplas']}}

# ---------- gemeenten: één dekking met gedeelde grenzen ----------
D = rows('grenzen')
gem = sorted(((naam(r), PROV[r['region']], shapely.from_wkb(r['geometry'])) for r in D if r['subtype'] == 'county'), key=lambda g: g[0])
G = np.array([proj(g[2]) for g in gem], dtype=object)
G = shapely.coverage_clean(shapely.set_precision(G, 0.01), gap_width=0.3)
G = np.array(G.geoms) if hasattr(G, 'geoms') else np.asarray(G)
Gs = shapely.coverage_simplify(G, 0.6)
log(len(gem), 'gemeenten,', shapely.get_num_coordinates(G).sum(), '->', shapely.get_num_coordinates(Gs).sum(), 'punten')

rings = []                                   # (gemeente, polygoon, ring) in rasterstappen
for gi, g in enumerate(Gs):
    for pi, p in enumerate(polys(g)):
        if p.area < 0.6: continue
        for ri, r in enumerate([p.exterior, *p.interiors]):
            pts = raster(r.coords)[:-1]
            pts = [a for k, a in enumerate(pts) if a != pts[k - 1]]
            if len(pts) >= 3: rings.append((gi, pi, ri, pts))
nb = collections.defaultdict(set)
for *_, pts in rings:
    for a, b in zip(pts, pts[1:] + pts[:1]): nb[a].add(b); nb[b].add(a)
users = collections.defaultdict(set)         # randen langs een andere gemeente beginnen op een knoop
for gi, *_, pts in rings:
    for a, b in zip(pts, pts[1:] + pts[:1]): users[frozenset((a, b))].add(gi)
node = {p for p, n in nb.items() if len(n) != 2}
for p, n in nb.items():
    if len(n) == 2 and len({frozenset(users[frozenset((p, q))]) for q in n}) > 1: node.add(p)
arcs, index = [], {}


def arc(pts):
    key = tuple(pts); rev = key[::-1]
    if key in index: return index[key]
    if rev in index: return ~index[rev]
    index[key] = len(arcs); arcs.append(pts); return index[key]


shapes = [collections.defaultdict(list) for _ in gem]
for gi, pi, ri, pts in rings:
    st = [k for k, p in enumerate(pts) if p in node]
    if not st:
        k = pts.index(min(pts)); pts = pts[k:] + pts[:k]; ids = [arc(pts + pts[:1])]
        if len(pts) > 2 and pts[1] > pts[-1]: pass
    else:
        pts = pts[st[0]:] + pts[:st[0]]; st = [k - st[0] for k in st] + [len(pts)]; pts = pts + pts[:1]
        ids = [arc(pts[a:b + 1]) for a, b in zip(st, st[1:])]
    shapes[gi][pi].append(ids)
log(len(arcs), 'bogen', sum(map(len, arcs)), 'punten')

# ---------- water ----------
land = shapely.coverage_union_all(shapely.coverage_simplify(G, 0.15))
W = []
for r in rows('water'):
    if r['subtype'] in ('physical', 'human_made', 'stream') or r['class'] in ('fairway', 'ditch', 'drain', 'moat', 'swimming_pool'): continue
    g = shapely.from_wkb(r['geometry'])
    if 'Polygon' not in g.geom_type: continue
    g = proj(g)
    if g.area < (0.4 if r['subtype'] in ('river', 'canal') else 1.4) * 1.0 or (r['class'] != 'ocean' and g.area < 1): continue
    W.append(shapely.buffer(shapely.simplify(g, 0.06), 0))
water = shapely.intersection(shapely.union_all(W), land.buffer(1.5, quad_segs=1))
log('water', round(water.area / KM**2), 'km2')
ws = shapely.simplify(water, 0.3)
wpoly = []
for p in polys(ws):
    if p.area < 3: continue
    rs = [delta(raster(p.exterior.coords))] + [delta(raster(i.coords)) for i in p.interiors if shapely.Polygon(i).area > 1.5]
    if len(rs[0]) >= 8: wpoly.append([r for r in rs if len(r) >= 8])
log(len(wpoly), 'waters', sum(len(r) // 2 for p in wpoly for r in p), 'punten')
nbs = []
RUIM = shapely.box(-420, -260, 1750, 1750)                          # ruim om het land heen, zodat uitzoomen geen rand laat zien
zuid = proj(shapely.box(1.6, 47, 12, 50.65))                        # Noord-Frankrijk ontbreekt in de selectie; hier volstaat een vlak
B = shapely.union_all([shapely.simplify(shapely.make_valid(proj(shapely.from_wkb(r['geometry']))), 0.5) for r in rows('buren')] + [zuid]).buffer(0.6, quad_segs=1)
B = shapely.simplify(shapely.difference(shapely.intersection(B, RUIM), land.buffer(0.05, quad_segs=1)), 0.7)
for p in polys(B):
    if p.area > 4: nbs.append([delta(raster(p.exterior.coords))])

# ---------- buurcellen ----------
R = 4.0; HW = math.sqrt(3) * R; VS = 1.5 * R
NC, NR = math.ceil(1015 / HW) + 2, math.ceil(1205 / VS) + 2
cx = np.array([(c + 0.5 * (r & 1)) * HW for r in range(NR) for c in range(NC)]); cy = np.array([r * VS for r in range(NR) for c in range(NC)])
log(len(nbs), 'buurlandvlakken')
dry = shapely.difference(land, water); shapely.prepare(dry); shapely.prepare(land)
off = [(0, 0)] + [(math.cos(a) * R * f, math.sin(a) * R * f) for f in (0.45, 0.85) for a in np.arange(6) * math.pi / 3 + math.pi / 6]
frac = sum(shapely.contains_xy(dry, cx + dx, cy + dy).astype(int) for dx, dy in off) / len(off)
A = pq.read_table(f'{work}/adressen.parquet')
ax, ay = proj_xy(A['x'].to_numpy(), A['y'].to_numpy())


def cel(x, y):
    """Dichtstbijzijnde cel op het zeshoekraster."""
    best = np.full(len(x), np.inf); idx = np.zeros(len(x), int); r0 = np.round(y / VS).astype(int)
    for dr in (-1, 0, 1):
        r = np.clip(r0 + dr, 0, NR - 1); c = np.clip(np.round(x / HW - 0.5 * (r & 1)).astype(int), 0, NC - 1)
        d = (x - (c + 0.5 * (r & 1)) * HW)**2 + (y - r * VS)**2; m = d < best
        best[m] = d[m]; idx[m] = (r * NC + c)[m]
    return idx


ah = cel(ax, ay); cnt = np.bincount(ah, minlength=NC * NR)
keep = np.flatnonzero((frac >= 0.3) | (cnt >= 25)); hid = np.full(NC * NR, -1); hid[keep] = np.arange(len(keep))
log(len(keep), 'cellen;', int(cnt[keep].sum()), 'van', len(ax), 'adressen')
T = STRtree(G); hx, hy = cx[keep], cy[keep]
near = lambda tree, x, y: tree.query_nearest(shapely.points(x, y), all_matches=False)[1]
hg = near(T, hx, hy)

# ---------- plaatsen en postcodes ----------
L = [(naam(r).split(';')[0], proj(shapely.from_wkb(r['geometry']))) for r in D if r['subtype'] == 'locality']
LT = STRtree([l[1] for l in L]); sub = np.arange(0, len(ax), 8)
q = LT.query(shapely.points(ax[sub], ay[sub]), 'intersects'); per = collections.defaultdict(list)
for a, l in zip(sub[q[0]], q[1]): per[l].append(a)
pl = []
for l, (n, g) in enumerate(L):
    a = per.get(l, []); c = g.representative_point()
    x, y = (np.median(ax[a]), np.median(ay[a])) if len(a) >= 5 else (c.x, c.y)
    pl.append((n, x, y, len(a) * 8, l))
pl.sort(key=lambda p: -p[3]); at = {p[4]: k for k, p in enumerate(pl)}
hp = np.array([at[l] for l in near(LT, hx, hy)])
pg = near(T, np.array([p[1] for p in pl]), np.array([p[2] for p in pl]))
log(len(pl), 'plaatsen, grootste:', [(p[0], p[3]) for p in pl[:6]])
pc = A['pc'].to_numpy(zero_copy_only=False).astype(str); p4 = np.array([s[:4] for s in pc]); ok = np.char.isdigit(p4)
o = np.argsort(p4[ok], kind='stable'); k4, first = np.unique(p4[ok][o], return_index=True); X, Y = ax[ok][o], ay[ok][o]; first = np.append(first, len(X))
mx = np.array([np.median(X[a:b]) for a, b in zip(first, first[1:])]); my = np.array([np.median(Y[a:b]) for a, b in zip(first, first[1:])])
HT = STRtree(shapely.points(hx, hy)); ph = near(HT, mx, my)
log(len(k4), 'postcodes')

# ---------- wegschrijven ----------
row, col = keep // NC, keep % NC; runs = []   # aaneengesloten cellen per rij: [rij, eerste kolom, aantal]
for r, c in zip(row.tolist(), col.tolist()):
    if runs and runs[-1][0] == r and runs[-1][1] + runs[-1][2] == c: runs[-1][2] += 1
    else: runs.append([r, c, 1])
def rle(a):
    o = []
    for v in a.tolist():
        if o and o[-2] == v: o[-1] += 1
        else: o += [v, 1]
    return o
out = {
    'q': Q, 'hex': {'R': R, 'nc': NC, 'nr': NR, 'runs': [v for r in runs for v in r], 'adr': cnt[keep].tolist(),
                    'opp': ''.join(str(min(9, round(f * 9))) for f in frac[keep]), 'gem': rle(hg), 'pl': rle(hp)},
    'provs': provs, 'ops': OPS,
    'gem': [[n, provs.index(p), OP_GEM.get(n, OP_PROV[p]), list(s.values())] for (n, p, _), s in zip(gem, shapes)],
    'arcs': [delta(a) for a in arcs], 'water': wpoly, 'nb': nbs,
    'pl': [[n, round(x), round(y), a, int(g)] for (n, x, y, a, _), g in zip(pl, pg)],
    'pc4': [v for k, h in zip(np.diff(k4.astype(int), prepend=0).tolist(), ph.tolist()) for v in (k, h)],
}
s = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
open(f'{root}/src/data/land.json', 'w').write(s)
log({k: len(json.dumps(v, ensure_ascii=False, separators=(',', ':'))) // 1024 for k, v in out.items()}, 'kB;', len(s) // 1024, 'kB totaal')
