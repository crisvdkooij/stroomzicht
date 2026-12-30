// geo.js — pakt de open data uit: gemeenten, water, buurcellen, plaatsen, het hoogspanningsnet en de gebieden van de netbeheerders.
// Coördinaten zijn kaarteenheden in een Mercatorprojectie; KM kaarteenheden is een kilometer.
export const KM = 3.665;

const unrle = a => { const o = []; for (let i = 0; i < a.length; i += 2) for (let k = 0; k < a[i + 1]; k++) o.push(a[i]); return o; };

export function buildGeo(LAND, NET, CONG) {
  const decode = (a, q) => {
    const o = new Float32Array(a.length); let x = 0, y = 0;
    for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o[i] = x / q; o[i + 1] = y / q; }
    return o;
  };

  /* gemeenten: ringen van gedeelde bogen */
  const arcs = LAND.arcs.map(a => decode(a, LAND.q));
  const ring = ids => {
    const o = [];
    for (const id of ids) {
      const a = arcs[id < 0 ? ~id : id], n = a.length / 2;
      for (let k = 0; k < n - 1; k++) { const j = id < 0 ? n - 1 - k : k; o.push(a[2 * j], a[2 * j + 1]); }
    }
    return Float32Array.from(o);
  };
  const uses = arcs.map(() => []);
  const gemeenten = LAND.gem.map(([name, prov, op, polys], id) => {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    const p = polys.map(rings => rings.map(ids => {
      for (const i of ids) uses[i < 0 ? ~i : i].push(id);
      const r = ring(ids);
      for (let i = 0; i < r.length; i += 2) { box[0] = Math.min(box[0], r[i]); box[1] = Math.min(box[1], r[i + 1]); box[2] = Math.max(box[2], r[i]); box[3] = Math.max(box[3], r[i + 1]); }
      return r;
    }));
    return { id, name, prov: LAND.provs[prov], op: LAND.ops[op], polys: p, box, adr: 0, hexes: [] };
  });
  // elke boog weet of hij kust, gemeentegrens, provinciegrens of grens tussen netbeheerders is
  const borders = arcs.map((pts, i) => {
    const [a, b] = uses[i].map(g => gemeenten[g]);
    return { pts, coast: !b, prov: !!b && a.prov !== b.prov, op: !!b && a.op !== b.op };
  });

  // van lengte- en breedtegraad naar kaarteenheden, zelfde projectie als tools/geo/gemeen.py
  const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI;
  const project = (lon, lat) => [(lon - 3.25) * 250, (merc(53.62) - merc(lat)) * 250];

  /* zeshoekige buurcellen */
  const H = LAND.hex, R = H.R, HW = Math.sqrt(3) * R, VS = 1.5 * R, n = H.adr.length;
  const hex = { n, R, x: new Float32Array(n), y: new Float32Array(n), row: new Int16Array(n), col: new Int16Array(n),
    adr: Float32Array.from(H.adr), opp: Float32Array.from(H.opp, c => +c / 9), gem: Int16Array.from(unrle(H.gem)), place: Int16Array.from(unrle(H.pl)), gebied: Int16Array.from(unrle(CONG.hex)) };
  const grid = new Int32Array(H.nc * H.nr).fill(-1);
  for (let k = 0, i = 0; k < H.runs.length; k += 3) for (let c = 0; c < H.runs[k + 2]; c++, i++) {
    const r = H.runs[k], col = H.runs[k + 1] + c;
    hex.row[i] = r; hex.col[i] = col; hex.x[i] = (col + 0.5 * (r & 1)) * HW; hex.y[i] = r * VS; grid[r * H.nc + col] = i;
  }
  const at = (r, c) => r < 0 || c < 0 || r >= H.nr || c >= H.nc ? -1 : grid[r * H.nc + c];
  const hexAt = (x, y) => {
    const r0 = Math.round(y / VS); let best = -1, bd = R * R * 1.02;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      const c0 = Math.round(x / HW - 0.5 * (r & 1));
      for (let c = c0 - 1; c <= c0 + 1; c++) { const d = (x - (c + 0.5 * (r & 1)) * HW) ** 2 + (y - r * VS) ** 2; if (d < bd) { bd = d; best = at(r, c); } }
    }
    return best;
  };
  const nearestHex = (x, y) => { const h = hexAt(x, y); if (h >= 0) return h; let b = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = (hex.x[i] - x) ** 2 + (hex.y[i] - y) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
  // buur aan elke zijde, in de volgorde van de hoekpunten (rechtsonder beginnen, met de klok mee)
  const sides = i => { const r = hex.row[i], c = hex.col[i], o = r & 1; return [at(r + 1, c + o), at(r + 1, c - 1 + o), at(r, c - 1), at(r - 1, c - 1 + o), at(r - 1, c + o), at(r, c + 1)]; };

  const places = LAND.pl.map(([name, x, y, adr, g]) => ({ name, x, y, adr, gem: g }));
  const pc4 = new Map(); for (let i = 0, k = 0; i < LAND.pc4.length; i += 2) { k += LAND.pc4[i]; pc4.set(k, LAND.pc4[i + 1]); }
  for (let i = 0; i < n; i++) { const g = gemeenten[hex.gem[i]]; g.hexes.push(i); g.adr += hex.adr[i]; }

  /* het net: koppelstations, onderstations en de lijnen ertussen */
  const line = a => decode(a, NET.q);
  const koppel = NET.kop.map(([name, x, y, kvE, kvH], id) => ({ id, name, x, y, kvE, kvH }));
  const os = NET.os.map(([name, x, y, kv, ks], id) => {
    const h = nearestHex(x, y); return { id, name, x, y, kv, ks, gem: hex.gem[h] };
  });

  /* gebieden van de netbeheerders. Een gebied is een stuk net met één antwoord: hetzelfde voedingsgebied, dezelfde status en
     hetzelfde TenneT-gebied. Kleine gebieden zonder eigen buurcel staan niet op de kaart, maar zijn wel te vinden op postcode. */
  const vg = CONG.vg.map(([name, A, I, rnb], id) => ({ id, name, A, I, rnb, adr: 0, x: 0, y: 0, hexes: [] }));
  const gebied = CONG.geb.map(([v, kA, kI, par, rnb, st], id) => ({ id, vg: v, kA, kI, tennet: par, rnb: CONG.rnb[rnb], station: CONG.st[st][0], os: CONG.st[st][1], name: vg[v].name, hexes: [], adr: 0 }));
  for (let i = 0; i < n; i++) { const g = gebied[hex.gebied[i]], v = vg[g.vg]; g.hexes.push(i); v.hexes.push(i); g.adr += hex.adr[i]; v.adr += hex.adr[i]; }
  for (const v of vg) { if (!v.hexes.length) continue; let x = 0, y = 0, w = 0; for (const i of v.hexes) { const a = hex.adr[i] + 1; x += hex.x[i] * a; y += hex.y[i] * a; w += a; } v.x = x / w; v.y = y / w; }
  const tennet = CONG.par.map(([a, i, kA, kI], id) => ({ id, a, i, kA, kI, name: CONG.tn[a][0], nameI: CONG.tn[i][0], hexes: [] }));
  for (let i = 0; i < n; i++) tennet[gebied[hex.gebied[i]].tennet].hexes.push(i);
  for (const g of gemeenten) { const t = {}; for (const i of g.hexes) { const r = gebied[hex.gebied[i]].rnb; t[r] = (t[r] || 0) + hex.adr[i] + 0.01; } g.op = Object.keys(t).sort((a, b) => t[b] - t[a])[0]; }
  const stationVan = (geb, h) => { if (geb.os >= 0) return os[geb.os]; let b = os[0], bd = Infinity; for (const s of os) { const d = (s.x - hex.x[h]) ** 2 + (s.y - hex.y[h]) ** 2; if (d < bd) { bd = d; b = s; } } return b; };

  /* volledige postcode naar gebied: rijtjes met hetzelfde gebied, zie tools/geo/4-congestie.py */
  let rij = null;
  const uitpakken = () => {
    const T = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter(c => !'"\\<&'.includes(c)), nr = new Map(T.map((c, i) => [c, i])), s = CONG.pc6, van = [], geb = []; let p = 0, k = 0;
    const lees = m => { let v = 0; for (let i = 0; i < m; i++) v = v * 90 + nr.get(s[p++]); return v; };
    while (p < s.length) { const d = lees(1); k += d === 89 ? lees(4) : d; van.push(k); geb.push(lees(2)); }
    return { van, geb };
  };
  function pc6(code) {
    const m = code.toUpperCase().match(/^(\d{4})\s?([A-Z])([A-Z])$/); if (!m || !pc4.has(+m[1])) return null; rij = rij || uitpakken();
    const q = (+m[1] - 1000) * 676 + (m[2].charCodeAt(0) - 65) * 26 + m[3].charCodeAt(0) - 65; let lo = 0, hi = rij.van.length - 1; if (q < rij.van[0]) return null;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (rij.van[mid] <= q) lo = mid; else hi = mid - 1; }
    // de plek op de kaart: de dichtstbijzijnde buurcel van dit gebied bij het hart van de postcode
    const g = rij.geb[lo], h0 = pc4.get(+m[1]); let h = h0, bd = (6 * KM) ** 2; for (const i of gebied[g].hexes) { const d = (hex.x[i] - hex.x[h0]) ** 2 + (hex.y[i] - hex.y[h0]) ** 2; if (d < bd) { bd = d; h = i; } }
    return { gebied: g, hex: h };
  }
  const hsArcs = NET.hs.map(([kv, cable, a, b, pts]) => ({ kv, cable: !!cable, a, b, pts: line(pts) }));
  // van een onderstation over de lijnen omhoog naar zijn koppelstation
  const nk = koppel.length;
  const route = id => {
    const s = os[id], k = koppel[s.ks], pts = [s.x, s.y]; let node = nk + id, km = 0, guard = 0;
    while (node >= nk && NET.up[node] >= 0 && guard++ < 200) {
      const e = hsArcs[NET.up[node]], fwd = e.a === node, m = e.pts.length / 2;
      for (let i = 0; i < m; i++) { const j = fwd ? i : m - 1 - i; pts.push(e.pts[2 * j], e.pts[2 * j + 1]); }
      node = fwd ? e.b : e.a;
    }
    pts.push(k.x, k.y);
    for (let i = 2; i < pts.length; i += 2) km += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]) / KM;
    return { pts, km };
  };

  return {
    KM, project, gemeenten, borders, provs: LAND.provs, ops: LAND.ops, water: LAND.water.map(p => p.map(r => decode(r, LAND.q))), nb: LAND.nb.map(p => p.map(r => decode(r, LAND.q))),
    hex, hexAt, nearestHex, sides, places, pc4, pc6, koppel, os, vg, gebied, tennet, stationVan, congestie: CONG,
    schakel: NET.sch.map(([name, x, y, kv]) => ({ name, x, y, kv })),
    lines: { hs: hsArcs, ehs: NET.ehs.map(([kv, cable, , , pts]) => ({ kv, cable: !!cable, pts: line(pts) })), ms: NET.ms50.map(([cable, pts]) => ({ kv: 50, cable: !!cable, pts: line(pts) })) },
    route,
  };
}
