"""Maakt src/data/congestie.json: de officiële cijfers van de capaciteitskaart, gekoppeld aan de buurcellen.

    python tools/geo/4-congestie.py werkmap        (na 3-net.py)

Bron: de open exports van de capaciteitskaart elektriciteitsnet (gezamenlijke netbeheerders). De bestanden
worden één keer opgehaald en daarna uit de werkmap gelezen. Gooi werkmap/congestie weg om te verversen.
"""
import collections, csv, difflib, json, math, os, re, statistics, sys, time, unicodedata, urllib.request
import numpy as np, pyarrow.parquet as pq
sys.path.insert(0, os.path.dirname(__file__))
from gemeen import *

work = sys.argv[1]; root = os.path.join(os.path.dirname(__file__), '..', '..'); csvs = f'{work}/congestie'
t0 = time.time(); log = lambda *a: print(f'{time.time() - t0:5.1f}s', *a)
SITE = 'https://capaciteitskaart.netbeheernederland.nl'
os.makedirs(csvs, exist_ok=True)
for f in ('congestie_pc6', 'voedingsgebieden', 'voedingsgebieden_year_granularity', 'tennetgebieden', 'tennetcongestie', 'projecten'):
    if not os.path.exists(f'{csvs}/{f}.csv'): urllib.request.urlretrieve(f'{SITE}/api/download/{f}.csv', f'{csvs}/{f}.csv')
if not os.path.exists(f'{csvs}/stand.html'): urllib.request.urlretrieve(f'{SITE}/info/laatst-vernieuwd', f'{csvs}/stand.html')

lees = lambda f: list(csv.DictReader(open(f'{csvs}/{f}.csv', encoding='utf-8-sig'), delimiter=';'))
getal = lambda s: float(s.replace(',', '.')) if s and s.strip() else None
rond = lambda v: 0 if v is None else int(round(v)) if v >= 200 or abs(v - round(v)) < 0.05 else round(v, 1)
JAREN = list(range(2026, 2037)); RICHTING = ('afname', 'invoeding')


def reeks(rijen, d, pre='aanwezige_transportcapaciteit_', ben='benodigde_transportcapaciteit_'):
    """Capaciteit en behoefte per jaar, alleen als de netbeheerder echt een ontwikkeling geeft."""
    p = sorted({int(getal(r['jaar'])): (getal(r[pre + d]), getal(r[ben + d])) for r in rijen if r['jaar'] and r[pre + d]}.items())
    p = [(y, c, b or 0) for y, (c, b) in p if c]
    if not p or p[0][0] != 2026 or len(p) < 2 or all(q[1:] == p[0][1:] for q in p): return 0, 0
    C, B = [], []
    for y in JAREN:
        voor = [q for q in p if q[0] <= y][-1]; na = next((q for q in p if q[0] > y), None)
        C.append(rond(voor[1])); B.append(rond(voor[2] if not na or na[0] == voor[0] else voor[2] + (na[2] - voor[2]) * (y - voor[0]) / (na[0] - voor[0])))
    return C, B


def cijfers(rijen, d):
    nu = next((r for r in rijen if r['jaar'] and int(getal(r['jaar'])) == 2026 and (r['aanwezige_transportcapaciteit_' + d] or r['wachtrij_' + d])), rijen[0])
    C, B, W, n = (getal(nu[k + d]) for k in ('aanwezige_transportcapaciteit_', 'benodigde_transportcapaciteit_', 'wachtrij_', 'unieke_verzoeken_'))
    jaar = next((int(getal(r['jaartal_opgelost_' + d])) for r in [nu] + rijen if r['jaartal_opgelost_' + d]), 0); Cs, Bs = reeks(rijen, d)
    # een lege wachtrij in de export is iets anders dan nul: dan meldt de netbeheerder niets
    return [rond(C) if B is not None else 0, rond(B) if C else 0, None if W is None else rond(W), None if n is None else int(n), jaar] + ([Cs, Bs] if Cs else [])


# ---------- TenneT: congestiegebieden en stations ----------
tn_rijen = collections.defaultdict(list)
for r in lees('tennetgebieden'): tn_rijen[r['congestiegebied'].strip()].append(r)
tn_namen = sorted(tn_rijen); tn_id = {n: i for i, n in enumerate(tn_namen)}
tn = [[n] + [cijfers([r for r in tn_rijen[n] if r['aanwezige_transportcapaciteit_' + d]] or tn_rijen[n], d) for d in RICHTING] for n in tn_namen]
station = {r['tennet_id']: (tn_id[r['congestiegebied_afname'].strip()], tn_id[r['congestiegebied_opwek'].strip()], int(r['afname']), int(r['opwek'])) for r in lees('tennetcongestie')}
log(len(tn), 'congestiegebieden,', len(station), 'stations')

# ---------- postcodes: gebied, kleur en station ----------
pc6, naam = {}, {}
for r in lees('congestie_pc6'):
    if r['tennet_id'] not in station: continue
    pc6[r['postcode']] = (r['voedingsgebied_id'], int(r['afname']), int(r['opwek']), station[r['tennet_id']], r['RNB_postcode'], r['tennet_id']); naam[r['voedingsgebied_id']] = r['voedingsgebied_naam']
paren = sorted({v[3] for v in pc6.values()}); par_id = {p: i for i, p in enumerate(paren)}

# ---------- voedingsgebieden ----------
vg_rijen = collections.defaultdict(list)
for f in ('voedingsgebieden', 'voedingsgebieden_year_granularity'):
    for r in lees(f): vg_rijen[r['voedingsgebied_id']].append(r)
KLEIN = {'aan', 'den', 'de', 'der', 'van', 'het', 'op', 'en', 'ten', 'ter'}


def netjes(vid):
    n = (naam.get(vid) or vid).strip()
    if n.upper().startswith(vid.upper() + ' '): n = re.sub(r'^\S+\s*(- )?', '', n)      # Enexis: 'WSMR Winsum Ranum'
    m = re.match(r'^OS (.*?)(?: \d+KV)? (\d+)-(\d+)i$', n)                               # Liander: 'OS NOORDWIJK 10-1i'
    kv = None
    if m: n = ' '.join(w.lower() if w.lower() in KLEIN and i else '-'.join(p.capitalize() for p in w.split('-')) for i, w in enumerate(m[1].split())); n = re.sub(r'\bIj', 'IJ', n); kv = (int(m[2]), int(m[3]))
    return re.sub(r'\s+', ' ', n), kv


ruw = {v: netjes(v) for v in vg_rijen}; tel = collections.Counter(n for n, _ in ruw.values()); telkv = collections.Counter((n, kv and kv[0]) for n, kv in ruw.values())
vg_naam = {v: n if tel[n] == 1 or not kv else f'{n} {kv[0]} kV' + (f' ({kv[1]})' if telkv[(n, kv[0])] > 1 else '') for v, (n, kv) in ruw.items()}
vg_ids = sorted(vg_rijen); vg_id = {v: i for i, v in enumerate(vg_ids)}
vg = [[vg_naam[v]] + [cijfers(vg_rijen[v], d) for d in RICHTING] + [vg_rijen[v][0]['RNB'].strip()] for v in vg_ids]
log(len(vg), 'voedingsgebieden, met cijfers voor afname', sum(v[1][0] > 0 for v in vg), 'invoeding', sum(v[2][0] > 0 for v in vg), 'met verloop', sum(len(v[1]) > 5 for v in vg))

# ---------- adressen naar buurcellen ----------
land = json.load(open(f'{root}/src/data/land.json')); net = json.load(open(f'{root}/src/data/net.json')); h = land['hex']; HW = math.sqrt(3) * h['R']; VS = 1.5 * h['R']; hx, hy = [], []
rooster = np.full((h['nr'] + 3, h['nc'] + 3), -1)
for r, c, n in zip(*[iter(h['runs'])] * 3):
    for k in range(n): rooster[r, c + k] = len(hx); hx.append((c + k + 0.5 * (r & 1)) * HW); hy.append(r * VS)
hx, hy = np.array(hx), np.array(hy)
adr = pq.read_table(f'{work}/adressen.parquet'); codes = adr['pc'].to_pylist(); x, y = proj_xy(adr['x'].to_numpy(), adr['y'].to_numpy())
beste, afst = np.full(len(x), -1), np.full(len(x), 1e9); r0 = np.rint(y / VS).astype(int)
for dr in (-1, 0, 1):
    r = np.clip(r0 + dr, 0, h['nr'] + 2); o = 0.5 * (r & 1); c0 = np.rint(x / HW - o).astype(int)
    for dc in (-1, 0, 1):
        c = np.clip(c0 + dc, 0, h['nc'] + 2); j = rooster[r, c]; a = np.where(j >= 0, np.hypot(x - (c + o) * HW, y - r * VS), 1e9); m = a < afst; afst = np.where(m, a, afst); beste = np.where(m, j, beste)

# een gebied is een stuk net met één antwoord: zelfde voedingsgebied, kleuren, TenneT-gebied en netbeheerder
sleutel = lambda v: (vg_id[v[0]], v[1], v[2], par_id[v[3]], v[4])
per_cel, st_van, plek = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter), collections.defaultdict(lambda: [0, 0, 0])
for (code, i), n in collections.Counter(zip(codes, beste.tolist())).items():
    v = pc6.get(code)
    if v and i >= 0: per_cel[i][sleutel(v)] += n; p = plek[v[5]]; p[0] += hx[i] * n; p[1] += hy[i] * n; p[2] += n
for v in pc6.values(): st_van[sleutel(v)][v[5]] += 1
geb = sorted(st_van); geb_id = {g: i for i, g in enumerate(geb)}; cel = np.full(len(hx), -1)
for i, c in per_cel.items(): cel[i] = geb_id[c.most_common(1)[0][0]]
leeg = np.flatnonzero(cel < 0); vol = np.flatnonzero(cel >= 0)
for i in leeg: cel[i] = cel[vol[np.argmin((hx[vol] - hx[i])**2 + (hy[vol] - hy[i])**2)]]
log(len(geb), 'gebieden, op de kaart', len(set(cel.tolist())), '; cellen zonder adres', len(leeg))

# ---------- TenneT-station bij het echte station uit OpenStreetMap ----------
glad = lambda s: re.sub(r'[^a-z]', '', unicodedata.normalize('NFD', re.sub(r"\b(station|kv|cbl|gis|ais)\b|\d+", ' ', s.lower().replace('a/d', 'aan den').replace("'s ", 's').replace('s gravenhage', 'den haag'))))
osn = [(glad(o[0]), o[1], o[2]) for o in net['os']]; st_ids = sorted({c.most_common(1)[0][0] for c in st_van.values()}); st_os, mis = {}, []
for s in st_ids:
    p = plek[s]
    if not p[2]: st_os[s] = -1; continue
    px, py, g = p[0] / p[2], p[1] / p[2], glad(s); best = None
    for i, (n, ox, oy) in enumerate(osn):
        km = math.hypot(ox - px, oy - py) / KM
        if km > 30: continue
        lijkt = difflib.SequenceMatcher(None, g, n).ratio() if n != g else 1.2; sc = lijkt - km / 60 if lijkt > 0.72 or g.startswith(n) or n.startswith(g) else -1 - km / 30
        if best is None or sc > best[0]: best = (sc, i, km)
    st_os[s] = best[1]
    if best[0] < 0: mis.append((s, net['os'][best[1]][0], round(best[2], 1)))
log('stations zonder naamgenoot (dichtstbijzijnde gekozen):', len(mis), mis)
st_id = {s: i for i, s in enumerate(st_ids)}; st_net = lambda s: re.sub(r'\s+', ' ', re.sub(r'\s*\d*\s*kV\b.*|\s*\d{3}(\s*\(CBL\)|/.*)?$|\s*\d{3}(?= )', '', re.sub(r'^Station ', '', s))).strip().replace("'s Graveland", "'s-Graveland").replace('s Gravenhage', "'s-Gravenhage").replace('s Hertogenbosch', "'s-Hertogenbosch")

# ---------- uitbreidingen ----------
FASE = {'': 0, 'scheduled': 1, 'approved': 2, 'inProgress': 3}; pl = {}
for r in lees('projecten'):
    j = re.findall(r'20\d\d', r['jaar'] or r['einddatum_string'] or '')
    if not j or not 2026 <= int(j[0]) <= 2045: continue
    tnp = r['netbeheerder'] == 'TenneT'; doel = tn_id[r['gebied_id'].strip()] if tnp else vg_id[r['gebied_id']]
    n = re.sub(r'\s+', ' ', r['projectnaam']).strip(); n = re.sub(r'^Extra capaciteit op (knooppunt )?.*', 'Extra capaciteit', n)
    k = (0 if tnp else 1, doel, n); e = pl.setdefault(k, [int(j[0]), int(j[0]), FASE.get(r['project_fase'], 0)]); e[0] = min(e[0], int(j[0])); e[1] = max(e[1], int(j[0])); e[2] = max(e[2], FASE.get(r['project_fase'], 0))
plannen = sorted([a, b, n, tot, van if van != tot else 0, f] for (a, b, n), (van, tot, f) in pl.items())
log(len(plannen), 'uitbreidingen, waarvan TenneT', sum(p[0] == 0 for p in plannen))

# groei van de behoefte waar de netbeheerder geen verloop geeft: de mediaan van de gebieden waar dat wel zo is
groei = [round(statistics.median([(v[k][6][-1] / v[k][6][0])**0.1 - 1 for v in vg if len(v[k]) > 5 and v[k][6][0] > 1 and v[k][6][-1] > 0]), 4) for k in (1, 2)]
tekst = re.sub(r'[|\s]*\|[|\s]*', '|', re.sub(r'<[^>]+>', '|', re.sub(r'<script.*?</script>', '', open(f'{csvs}/stand.html', encoding='utf-8').read(), flags=re.S))); stand = {}
for stuk in tekst.split('|Datapunt|')[1:]:       # de naam van de netbeheerder staat steeds vlak voor de tabel
    voor = tekst[:tekst.index(stuk)].split('|')[-3]; stand[voor] = max(f'{m[2]}-{m[1]}-{m[0]}' for m in re.findall(r'(\d\d)-(\d\d)-(20\d\d)', stuk))

# ---------- postcodes compact: rijtjes met hetzelfde gebied ----------
# per rijtje het verschil in volgnummer en het gebied, als getallen met grondtal 90
TEKENS = ''.join(chr(c) for c in range(33, 127) if chr(c) not in '"\\<&')
def schrijf(v, n):
    o = ''
    for _ in range(n): o = TEKENS[v % 90] + o; v //= 90
    assert v == 0; return o
num = lambda p: (int(p[:4]) - 1000) * 676 + (ord(p[4]) - 65) * 26 + ord(p[5]) - 65
s6, vorig, prev = [], 0, None
for p in sorted(pc6):
    g = geb_id[sleutel(pc6[p])]
    if g == prev: continue
    d = num(p) - vorig; vorig = num(p); prev = g; s6.append((schrijf(d, 1) if d < 89 else TEKENS[89] + schrijf(d, 4)) + schrijf(g, 2))
rnbs = sorted({g[4] for g in geb}); rle = [v for a, b in __import__('itertools').groupby(cel.tolist()) for v in (a, len(list(b)))]
uit = {'stand': stand, 'groei': groei, 'tn': tn, 'par': [list(p) for p in paren], 'st': [[st_net(s), st_os[s]] for s in st_ids], 'vg': vg, 'rnb': rnbs,
       'geb': [[g[0], g[1], g[2], g[3], rnbs.index(g[4]), st_id[st_van[g].most_common(1)[0][0]]] for g in geb], 'hex': rle, 'pl': plannen, 'pc6': ''.join(s6)}
s = json.dumps(uit, ensure_ascii=False, separators=(',', ':')); open(f'{root}/src/data/congestie.json', 'w').write(s)
log(stand, 'groei', groei, {k: len(json.dumps(v, separators=(',', ':'))) // 1024 for k, v in uit.items()}, len(s) // 1024, 'kB'); print(sorted(s[0] for s in uit['st'])); print([v[0] for v in vg][::9]); print([p[2] for p in plannen][::60])
