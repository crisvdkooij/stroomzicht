"""Gedeelde hulpmiddelen: projectie, afronding en het compact opschrijven van lijnen."""
import numpy as np, shapely

LON0, LAT1, S = 3.25, 53.62, 250            # zelfde projectie als src/model.js
KM = 3.665                                  # kaarteenheden per kilometer (rond 52° NB)
Q = 20                                      # rasterstappen per kaarteenheid (ruim 13 meter)
mercy = lambda lat: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(lat) / 2)))
Y1 = mercy(LAT1)


def proj(g):
    return shapely.transform(g, lambda a: np.column_stack([(a[:, 0] - LON0) * S, (Y1 - mercy(a[:, 1])) * S]))


def proj_xy(lon, lat):
    return (np.asarray(lon, float) - LON0) * S, (Y1 - mercy(np.asarray(lat, float))) * S


def delta(pts):
    """[(x, y), ...] in rasterstappen naar [x0, y0, dx, dy, ...] zonder dubbele punten."""
    o, px, py = [], 0, 0
    for x, y in pts:
        x, y = int(x), int(y)
        if o and x == px and y == py: continue
        o += [x - px, y - py]; px, py = x, y
    return o


def raster(coords):
    return [(int(round(x * Q)), int(round(y * Q))) for x, y in coords]


def polys(g):
    if g.is_empty: return []
    return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon']
