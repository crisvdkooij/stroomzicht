"""Haalt de open data op waar de kaart op staat: Overture Maps (OpenStreetMap, BAG).

    pip install pyarrow s3fs shapely numpy
    python tools/geo/1-ophalen.py werkmap [onderdeel ...]

Onderdelen: stroom, grenzen, buren, water, adressen. Zonder keuze haalt het script alles op.
De adressen duren het langst (10 miljoen rijen, een paar minuten).
"""
import os, sys, time
import pyarrow as pa, pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.parquet as pq
import s3fs

RELEASE = '2026-12-16.0'
W, S, E, N = 3.0, 50.6, 7.6, 53.9          # Nederland met een rand eromheen

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
want = set(sys.argv[2:])
ca = os.environ.get('SSL_CERT_FILE')
proxy = os.environ.get('HTTPS_PROXY')
fs = s3fs.S3FileSystem(anon=True, default_block_size=2**20,
                       client_kwargs={'region_name': 'us-west-2', **({'verify': ca} if ca else {})},
                       config_kwargs={'proxies': {'https': proxy}} if proxy else {})
bb = lambda k: pc.field('bbox', k)
BOX = (bb('xmin') < E) & (bb('xmax') > W) & (bb('ymin') < N) & (bb('ymax') > S)


def haal(naam, theme, typ, filt, cols, na=None):
    if want and naam not in want: return
    t = time.time()
    d = ds.dataset(fs.ls(f'overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={typ}/'), filesystem=fs, format='parquet')
    tab = d.to_table(filter=filt, columns=cols)
    if na: tab = na(tab)
    pq.write_table(tab, f'{out}/{naam}.parquet')
    print(f'{naam}: {tab.num_rows} rijen, {time.time() - t:.0f} s')


def punten(t):
    b = t['bbox'].combine_chunks()
    return pa.table({'pc': t['postcode'], 'x': b.field('xmin'), 'y': b.field('ymin')})


GROOT = (bb('xmax') - bb('xmin') > 0.012) | (bb('ymax') - bb('ymin') > 0.008)
haal('stroom', 'base', 'infrastructure', BOX & (pc.field('subtype') == 'power') & pc.field('class').isin(['substation', 'power_line', 'cable']),
     ['names', 'class', 'source_tags', 'geometry'])
haal('grenzen', 'divisions', 'division_area', BOX & (pc.field('country') == 'NL') & (pc.field('class') == 'land'), ['names', 'subtype', 'region', 'geometry'])
haal('buren', 'divisions', 'division_area', BOX & pc.field('country').isin(['DE', 'BE']) & (pc.field('class') == 'land') & (pc.field('subtype') == 'region'), ['names', 'country', 'geometry'])
haal('water', 'base', 'water', BOX & GROOT, ['names', 'subtype', 'class', 'geometry'])
haal('adressen', 'addresses', 'address', pc.field('country') == 'NL', ['postcode', 'bbox'], punten)
