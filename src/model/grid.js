// grid.js — het verzonnen deel: capaciteit, belasting, groei en uitbreidingen, plus alle rekenregels.
// Ligging en namen komen uit open data (geo.js). De cijfers hier zijn gegenereerd met een vast zaadje,
// dus elke keer gelijk. Alleen de landelijke som van de wachtrij is geijkt op een gepubliceerd getal.
export const YEARS = Array.from({ length: 10 }, (_, i) => 2026 + i);
export const NY = YEARS.length;

/* ---------- dagprofielen, elk met piek = 1 ---------- */
export const PROFILE = {
  res:  [0.42,0.38,0.36,0.35,0.36,0.42,0.58,0.74,0.72,0.64,0.60,0.60,0.62,0.60,0.60,0.66,0.80,0.96,1.00,0.97,0.88,0.76,0.62,0.50],
  biz:  [0.40,0.38,0.37,0.37,0.38,0.44,0.60,0.82,0.96,1.00,1.00,0.98,0.94,0.98,1.00,0.97,0.90,0.76,0.62,0.54,0.50,0.46,0.43,0.41],
  ind:  [0.86,0.85,0.84,0.84,0.85,0.88,0.93,0.97,1.00,1.00,0.99,0.98,0.97,0.99,1.00,0.99,0.97,0.95,0.93,0.91,0.90,0.89,0.88,0.87],
  sun:  [0,0,0,0,0,0.02,0.08,0.22,0.42,0.62,0.80,0.93,1.00,0.99,0.92,0.78,0.60,0.40,0.20,0.07,0.01,0,0,0],
  wind: [0.80,0.82,0.83,0.82,0.80,0.78,0.76,0.75,0.76,0.78,0.80,0.83,0.86,0.88,0.90,0.90,0.88,0.86,0.84,0.83,0.82,0.81,0.80,0.80],
};
// Hoe een klant zelf over de dag stroom vraagt of levert
const uren = (...r) => Float32Array.from({ length: 24 }, (_, h) => { for (const [a, b, v] of r) if (a <= b ? h >= a && h < b : h >= a || h < b) return v; return 0.05; });
export const OWN = {
  vlak:    Float32Array.from({ length: 24 }, () => 1),
  dag:     uren([7, 8, 0.6], [8, 17, 1], [17, 19, 0.5], [19, 7, 0.12]),
  winkel:  uren([6, 8, 0.7], [8, 21, 1], [21, 6, 0.45]),
  nacht:   uren([21, 6, 1], [6, 7, 0.5], [19, 21, 0.4], [7, 19, 0.08]),
  flex:    uren([7, 10, 0.1], [16, 21, 0], [21, 7, 1], [10, 16, 1]),
  sun:     Float32Array.from(PROFILE.sun),
  wind:    Float32Array.from({ length: 24 }, () => 1),
  pomp:    uren([6, 9, 1], [9, 16, 0.6], [16, 22, 1], [22, 6, 0.5]),
  auto:    uren([17, 23, 1], [23, 2, 0.5], [2, 17, 0.05]),
  laden:   uren([1, 6, 1], [11, 15, 1], [15, 1, 0], [6, 11, 0]),         // batterij die met het net meebeweegt
  ontladen: uren([17, 21, 1], [21, 17, 0]),
};

/* ---------- de keten ---------- */
export const CHAIN = [
  { key: 'ehs', group: 'ehs', type: 'net',     short: 'EHS-net',       long: 'Extra-hoogspanningsnet' },
  { key: 'ks',  group: 'hs',  type: 'station', short: 'Koppelstation', long: 'Koppelstation' },
  { key: 'hs',  group: 'hs',  type: 'net',     short: 'HS-net',        long: 'Hoogspanningsnet' },
  { key: 'os',  group: 'ms',  type: 'station', short: 'Onderstation',  long: 'Onderstation' },
  { key: 'ms',  group: 'ms',  type: 'net',     short: 'MS-net',        long: 'Middenspanningsnet' },
  { key: 'ws',  group: 'ls',  type: 'station', short: 'Wijkstation',   long: 'Wijkstation' },
  { key: 'ls',  group: 'ls',  type: 'net',     short: 'LS-net',        long: 'Laagspanningsnet' },
];
export const LEVELS = { ehs: { els: [0], gran: 'region' }, hs: { els: [1, 2], gran: 'ks' }, ms: { els: [3, 4], gran: 'os' }, ls: { els: [5, 6], gran: 'hex' } };
// Aansluitcategorie volgt uit het gevraagde vermogen (MW)
export const CATS = [
  { key: 'ls',  min: 0,     max: 0.055,    conn: 'het laagspanningsnet',       punt: 'LS-net',        els: [5, 6],             gran: 'hex',    at: 6 },
  { key: 'ws',  min: 0.055, max: 0.25,     conn: 'een wijkstation',            punt: 'Wijkstation',   els: [0, 1, 2, 3, 4, 5], gran: 'hex',    at: 5 },
  { key: 'ms',  min: 0.25,  max: 3,        conn: 'het middenspanningsnet',     punt: 'MS-net',        els: [0, 1, 2, 3, 4],    gran: 'os',     at: 4 },
  { key: 'os',  min: 3,     max: 20,       conn: 'een onderstation',           punt: 'Onderstation',  els: [0, 1, 2, 3],       gran: 'os',     at: 3 },
  { key: 'hs',  min: 20,    max: 150,      conn: 'het hoogspanningsnet',       punt: 'HS-net',        els: [0, 1, 2],          gran: 'ks',     at: 2 },
  { key: 'ehs', min: 150,   max: Infinity, conn: 'het extra-hoogspanningsnet', punt: 'EHS-net',       els: [0],                gran: 'region', at: 0 },
];
// Nieuwe of zwaardere kleine aansluiting: sinds 1 juli 2026 telt ook krapte hogerop mee
export const CAT_ZWAAR = { ...CATS[0], els: [0, 1, 2, 3, 4, 5, 6] };
export const catFor = mw => CATS.find(c => mw <= c.max);

/* ---------- drempels ---------- */
export const RUIM = 0.85;       // tot hier: ruimte
export const VOL = 1;           // tot hier: het past nog, maar krap
export const FLEX_UREN = 10;    // hooguit zoveel uur per dag knellen: dan helpt een tijdgebonden contract
export const ACTIEF = 0.2;     // een uur telt mee als u dan meer dan dit deel van uw vermogen gebruikt
export const FLEX_MAX = 1.15;   // zit een schakel zonder u al hierboven, dan moet er eerst verzwaard worden

// Landelijke wachtrij bij de regionale netbeheerders, medio 2026 (Netbeheer Nederland, Feiten en cijfers)
export const WACHTRIJ = { A: { mw: 9986, n: 15498 }, I: { mw: 5693, n: 8558 } };

const KIND = {
  ks: { bA: 0.40, sA: 0.74, bI: 0.38, sI: 0.76, p: 0.90, y0: 2029, y1: 2033, min: 250, t: ['Extra koppeltransformator', 'Nieuw koppelstation'] },
  hs: { bA: 0.42, sA: 0.82, bI: 0.40, sI: 0.84, p: 0.88, y0: 2028, y1: 2033, min: 200, t: ['Nieuwe hoogspanningsverbinding', 'Verzwaring bestaande lijn'] },
  os: { bA: 0.34, sA: 0.96, bI: 0.32, sI: 1.02, p: 0.85, y0: 2027, y1: 2031, min: 40, t: ['Extra transformator', 'Nieuw onderstation', 'Uitbreiding schakeltuin'] },
  ms: { bA: 0.32, sA: 0.92, bI: 0.32, sI: 1.00, p: 0.80, y0: 2027, y1: 2030, min: 30, t: ['Nieuwe middenspanningsring', 'Extra voedingskabel'] },
  ws: { bA: 0.28, sA: 1.06, bI: 0.28, sI: 1.10, p: 0.80, y0: 2027, y1: 2029, min: 1.0, t: ['Zwaarder wijkstation', 'Extra transformatorhuisje'] },
  ls: { bA: 0.26, sA: 0.96, bI: 0.26, sI: 1.06, p: 0.72, y0: 2027, y1: 2031, min: 0.4, t: ['Dikkere kabels in de straat', 'Extra laagspanningskabel'] },
  ehs: { t: ['Nieuwe 380 kV-verbinding', 'Opwaardering 380 kV-ring'] },
};
// Per EHS-regio met de hand gezet, zodat de kaart een herkenbaar verhaal vertelt. De cijfers zijn verzonnen.
const REGION = [
  { A: 0.66, I: 1.18, year: 2031, relief: 0.68, mixA: [0.35, 0.35, 0.30], wind: 0.55 },
  { A: 0.74, I: 1.05, year: 2030, relief: 0.70, mixA: [0.45, 0.40, 0.15], wind: 0.50 },
  { A: 0.83, I: 0.94, year: 2029, relief: 0.72, mixA: [0.40, 0.42, 0.18], wind: 0.40 },
  { A: 1.19, I: 0.90, year: 2032, relief: 0.64, mixA: [0.42, 0.43, 0.15], wind: 0.45 },
  { A: 1.05, I: 0.74, year: 2030, relief: 0.70, mixA: [0.42, 0.45, 0.13], wind: 0.40 },
  { A: 0.93, I: 0.68, year: 2029, relief: 0.75, mixA: [0.30, 0.30, 0.40], wind: 0.50 },
  { A: 0.79, I: 1.17, year: 2030, relief: 0.70, mixA: [0.25, 0.30, 0.45], wind: 0.88 },
  { A: 1.07, I: 1.01, year: 2031, relief: 0.70, mixA: [0.47, 0.45, 0.08], wind: 0.20 },
  { A: 0.97, I: 0.82, year: 2030, relief: 0.74, mixA: [0.38, 0.40, 0.22], wind: 0.20 },
];

/* ---------- hulpjes ---------- */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function mulberry32(a) {
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hash2(x, y, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise(x, y, G, s) {
  const fx = x / G, fy = y / G, ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx - ix, ty = fy - iy;
  tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
  const a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s), c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
  return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
}
const smooth = (x, y, a, b, s) => clamp((noise(x, y, a, s) * 0.65 + noise(x, y, b, s + 1) * 0.35 - 0.5) * 1.7 + 0.5, 0, 1);

/* ---------- opslag per soort schakel ---------- */
function makeStore(kind, n) {
  const dir = () => ({ r0: new Float32Array(n), g: new Float32Array(n), qu: new Float32Array(n), p: new Float32Array(n * 24), r: new Float32Array(n * NY), q: new Float32Array(n * NY) });
  return { kind, n, cap: new Float32Array(n), year: new Int16Array(n), relief: new Float32Array(n).fill(1), type: new Uint8Array(n), A: dir(), I: dir() };
}
function setProfile(d, i, mix) {
  let mx = 0; const o = i * 24;
  for (let h = 0; h < 24; h++) { let v = 0; for (const [k, w] of mix) v += w * PROFILE[k][h]; d.p[o + h] = v; if (v > mx) mx = v; }
  for (let h = 0; h < 24; h++) d.p[o + h] = Math.max(0.02, d.p[o + h] / mx);
}

export function buildGrid(geo) {
  const R = mulberry32(20261228), { hex, os, koppel, regions } = geo, NH = hex.n;
  const S = { ehs: makeStore('ehs', regions.length), ks: makeStore('ks', koppel.length), hs: makeStore('hs', koppel.length), os: makeStore('os', os.length), ms: makeStore('ms', os.length), ws: makeStore('ws', NH), ls: makeStore('ls', NH) };
  const mixA = m => [['res', m[0]], ['biz', m[1]], ['ind', m[2]]], mixI = w => [['sun', 1 - w], ['wind', w]];
  const put = (kind, i, load, sA, sI, mA, wind, hand) => {
    const s = S[kind], K = KIND[kind];
    s.A.r0[i] = hand ? hand.A : K.bA + K.sA * sA; s.I.r0[i] = hand ? hand.I : K.bI + K.sI * sI;
    s.A.g[i] = 0.008 + 0.018 * R(); s.I.g[i] = 0.010 + 0.022 * R(); s.A.qu[i] = R(); s.I.qu[i] = R();
    s.cap[i] = Math.max(K.min || 0, load / s.A.r0[i]);
    setProfile(s.A, i, mixA(mA)); setProfile(s.I, i, mixI(wind));
    const need = Math.max(s.A.r0[i] * (1 + s.A.g[i]) ** 9, s.I.r0[i] * (1 + s.I.g[i]) ** 9), pr = R(), py = R(), pl = R(), pt = R();
    if (hand || (need > 0.86 && pr < K.p)) {
      s.year[i] = hand ? hand.year : K.y0 + Math.floor(py * (K.y1 - K.y0 + 1)); s.relief[i] = hand ? hand.relief : 0.48 + 0.2 * pl; s.type[i] = Math.floor(pt * K.t.length);
    }
  };

  const LOAD = 0.0021;                                       // MVA per adres, bedrijvigheid inbegrepen
  const urb = Float32Array.from(hex.adr, a => clamp(Math.log10(1 + a / 200) / Math.log10(1 + 9000 / 200), 0, 1));
  const osUrb = os.map(s => s.hexes.reduce((a, i) => a + urb[i] * hex.adr[i], 0) / Math.max(1, s.adr)), osInd = os.map(() => R() ** 2.2);
  const adrK = koppel.map(k => k.os.reduce((a, i) => a + os[i].adr, 0));
  const sev = REGION.map(h => ({ A: clamp((h.A - 0.62) / 0.6, 0, 1), I: clamp((h.I - 0.62) / 0.5, 0, 1) }));
  regions.forEach((r, i) => put('ehs', i, r.ks.reduce((a, k) => a + adrK[k], 0) * LOAD, 0, 0, REGION[i].mixA, REGION[i].wind, REGION[i]));
  const ksS = koppel.map((k, i) => {
    const g = sev[k.region], h = REGION[k.region], sA = 0.45 * g.A + 0.55 * R(), sI = 0.45 * g.I + 0.55 * R(), load = Math.max(140, adrK[i] * LOAD), wind = clamp(h.wind + (R() - 0.5) * 0.3, 0.05, 0.9);
    put('ks', i, load * 1.15, 0.6 * sA + 0.4 * R(), 0.6 * sI + 0.4 * R(), h.mixA, wind); put('hs', i, load, sA, sI, h.mixA, wind);
    return { sA, sI };
  });
  os.forEach((s, i) => {
    const d = ksS[s.ks], u = osUrb[i], m = [0.30 + 0.35 * u, 0.36, 0.06 + 0.9 * osInd[i]], wind = clamp(0.1 + 0.5 * (1 - u) * noise(s.x, s.y, 120, 7) + (R() - 0.5) * 0.2, 0.02, 0.7);
    const sA = 0.30 * d.sA + 0.22 * u + 0.48 * R(), sI = 0.30 * d.sI + 0.30 * (1 - u) + 0.44 * R(), load = Math.max(24, s.adr * LOAD);
    put('os', i, load, sA, sI, m, wind); put('ms', i, load * 0.85, 0.55 * sA + 0.45 * R(), 0.55 * sI + 0.45 * R(), m, wind);
  });
  for (let i = 0; i < NH; i++) {
    const x = hex.x[i], y = hex.y[i], st = hex.os[i], u = urb[i], n1 = smooth(x, y, 46, 17, 11), n2 = smooth(x, y, 52, 19, 21);
    const biz = clamp(noise(x, y, 30, 31) * 0.7 * (0.4 + u), 0, 0.7), suburb = clamp(1 - Math.abs(u - 0.5) * 2, 0, 1);      // zon op dak vooral in dorpen en buitenwijken
    const sA = 0.16 * S.ms.A.r0[st] + 0.44 * n1 + 0.20 * u + 0.20 * R(), sI = 0.12 * S.ms.I.r0[st] + 0.44 * n2 + 0.24 * suburb + 0.20 * R(), m = [0.86 - biz, 0.12 + biz, 0.02], load = hex.adr[i] * 0.0015;
    put('ws', i, load, sA, sI, m, 0.03); put('ls', i, load * 0.9, 0.5 * sA + 0.3 * n1 + 0.2 * R(), 0.5 * sI + 0.3 * n2 + 0.2 * R(), m, 0.03);
  }

  /* ---------- scenario: groei, vertraging en flexibiliteit ---------- */
  const scenario = { groei: 1, vertraging: 0, flex: 0 }; const ijk = { A: 1, I: 1 };
  const som = { ks: { A: new Float32Array(koppel.length * NY), I: new Float32Array(koppel.length * NY) }, region: { A: new Float32Array(regions.length * NY), I: new Float32Array(regions.length * NY) } };
  const doneAt = (s, i) => s.year[i] ? s.year[i] + scenario.vertraging : 0;
  function setScenario(o) {
    Object.assign(scenario, o);
    for (const kind in S) {
      const s = S[kind];
      for (const k of ['A', 'I']) {
        const d = s[k];
        for (let i = 0; i < s.n; i++) {
          let v = d.r0[i] * (1 - scenario.flex); const g = 1 + d.g[i] * scenario.groei, dy = doneAt(s, i);
          for (let y = 0; y < NY; y++, v *= g) d.r[i * NY + y] = dy && YEARS[y] >= dy ? v * s.relief[i] : v;
        }
      }
    }
    wachtrijen();
  }
  // Wie wacht, staat bij het onderstation in de rij: omdat dat zelf vol zit, het middenspanningsnet erachter, of het net hogerop.
  function wachtrijen() {
    for (const k of ['A', 'I']) {
      som.ks[k].fill(0); som.region[k].fill(0);
      for (let i = 0; i < os.length; i++) {
        const ks = os[i].ks, rg = koppel[ks].region;
        for (const [s, hoger] of [[S.os, true], [S.ms, false]]) {
          const d = s[k], qf = s.cap[i] * (0.03 + 0.07 * d.qu[i]) * ijk[k]; let first = -1;
          for (let y = 0; y < NY; y++) {
            const vol = d.r[i * NY + y] > VOL || (hoger && (S.ks[k].r[ks * NY + y] > VOL || S.hs[k].r[ks * NY + y] > VOL || S.ehs[k].r[rg * NY + y] > VOL));
            if (!vol) { first = -1; d.q[i * NY + y] = 0; continue; }
            if (first < 0) first = y;
            const q = d.q[i * NY + y] = qf * (y - first + (first === 0 ? 3 : 1)); som.ks[k][ks * NY + y] += q; som.region[k][rg * NY + y] += q;
          }
        }
      }
    }
  }
  setScenario({});
  for (const k of ['A', 'I']) { let t = 0; for (const s of [S.os, S.ms]) for (let i = 0; i < s.n; i++) t += s[k].q[i * NY]; ijk[k] = WACHTRIJ[k].mw / t; }
  setScenario({});

  /* ---------- keten van een eenheid ---------- */
  const KEYS = CHAIN.map(c => c.key);
  const countOf = { hex: NH, os: os.length, ks: koppel.length, region: regions.length };
  const chainIdx = (gran, u, out) => {
    let o = -1, k = -1, r = -1, h = -1;
    if (gran === 'hex') { h = u; o = hex.os[u]; } else if (gran === 'os') o = u; else if (gran === 'ks') k = u; else r = u;
    if (o >= 0) k = os[o].ks; if (k >= 0) r = koppel[k].region;
    out[0] = r; out[1] = out[2] = k; out[3] = out[4] = o; out[5] = out[6] = h; return out;
  };
  const chain = (gran, u) => chainIdx(gran, u, new Int32Array(7));
  const unitOfHex = { hex: i => i, os: i => hex.os[i], ks: i => os[hex.os[i]].ks, region: i => koppel[os[hex.os[i]].ks].region };
  const capAt = (s, i, yi) => { const dy = doneAt(s, i); return dy && YEARS[yi] >= dy ? s.cap[i] / s.relief[i] : s.cap[i]; };

  /* ---------- past het? Eén schakel, één richting ----------
     mw is het gevraagde vermogen, own het eigen dagprofiel. Zonder verzoek telt alleen de belasting zelf. */
  const res = { s: 0, r: 0, uren: 0 };
  function link(s, i, k, yi, mw, own) {
    const d = s[k], r = d.r[i * NY + yi], a = mw ? mw / capAt(s, i, yi) : 0;
    if (r + a <= RUIM) { res.s = 0; res.r = r; res.uren = 0; if (!a) return res; }
    let top = 0, n = 0; const o = i * 24;
    // uren waarop de klant zelf (bijna) niets vraagt, tellen niet mee: dan draagt hij niet bij aan de piek
    for (let h = 0; h < 24; h++) { if (a && own[h] <= ACTIEF) continue; const v = r * d.p[o + h] + (a ? own[h] * a : 0); if (v > top) top = v; if (v > VOL) n++; }
    res.r = top; res.uren = n;
    res.s = top <= RUIM ? 0 : top <= VOL ? 1 : n <= FLEX_UREN && r <= FLEX_MAX ? 2 : 3;
    return res;
  }
  // req: { mw, dirs: ['A'] | ['I'] | ['A', 'I'], own: { A, I } }
  const idx = new Int32Array(7);
  function evaluate(ix, els, req, yi) {
    let s = 0, b = els[0], r = -1, uren = 0, dir = req.dirs[0];
    for (const k of els) for (const d of req.dirs) {
      if (ix[k] < 0) continue;
      link(S[KEYS[k]], ix[k], d, yi, req.mw, req.own && req.own[d]);
      if (res.s > s || (res.s === s && res.r > r)) { s = res.s; b = k; r = res.r; uren = res.uren; dir = d; }
    }
    return { s, b, r, uren, dir };
  }
  const firstYear = (ix, els, req, van = 0) => { for (let y = van; y < NY; y++) if (evaluate(ix, els, req, y).s <= 1) return y; return -1; };

  // Grootste vermogen dat vandaag nog past, over alle aansluitcategorieën heen
  function room(ix, els, req, yi) {
    let P = Infinity;
    for (const k of els) for (const dir of req.dirs) {
      if (ix[k] < 0) continue;
      const s = S[KEYS[k]], i = ix[k], d = s[dir], r = d.r[i * NY + yi], cap = capAt(s, i, yi), own = req.own ? req.own[dir] : OWN.vlak;
      for (let h = 0; h < 24; h++) if (own[h] > ACTIEF) { const p = (VOL - r * d.p[i * 24 + h]) * cap / own[h]; if (p < P) P = p; }
    }
    return Math.max(0, P);
  }
  function maxFit(gran, u, req, yi, cats = CATS.filter(c => c.gran === gran)) {
    const ix = chainIdx(gran, u, idx); let best = 0;
    for (const c of cats) {
      if (c.els.some(k => ix[k] < 0)) continue;
      const p = Math.min(c.max, room(ix, c.els, req, yi)); if (p > c.min && p > best) best = p;
    }
    return Number.isFinite(best) ? best : 0;
  }

  // Hetzelfde, gezien vanuit een aanvraag. Past die niet, dan telt een grotere aansluiting niet als uitweg.
  // De kleinste categorie valt af: die gaat over een bestaande aansluiting, niet over een nieuwe.
  function maxFor(gran, u, req, yi, cat) {
    const ci = CATS.findIndex(c => c.key === cat.key), past = evaluate(chainIdx(gran, u, idx), cat.els, req, yi).s <= 1;
    return maxFit(gran, u, req, yi, CATS.slice(1, (past ? CATS.findLastIndex(c => c.gran === cat.gran) : ci) + 1));
  }

  /* ---------- alle eenheden voor de kaart ---------- */
  function computeUnits({ gran, els, req, yi, metric, hour, cat }) {
    const n = countOf[gran], status = new Uint8Array(n), bott = new Int8Array(n), val = new Float32Array(n);
    for (let u = 0; u < n; u++) {
      const ix = chainIdx(gran, u, idx), ev = evaluate(ix, els, req, yi); status[u] = ev.s; bott[u] = ev.b;
      if (metric === 'jaar') val[u] = firstYear(ix, els, req, yi);
      else if (metric === 'max') val[u] = maxFor(gran, u, req, yi, cat);
      else if (metric === 'wachtrij') val[u] = unitQueue(gran, u, req.dirs, yi);
      else if (metric === 'belasting') { let r = 0; for (const k of els) for (const d of req.dirs) r = Math.max(r, load(k, ix[k], d, yi, hour)); val[u] = r; }
      else val[u] = ev.r;
    }
    return { gran, n, status, bott, val };
  }
  // wachtrij bij een schakel: hogerop is dat de som van alle onderstations eronder
  const queue = (k, i, dirs, yi) => { if (k > 4) return 0; let q = 0; for (const d of dirs) q += (k === 0 ? som.region[d] : k <= 2 ? som.ks[d] : S[KEYS[k]][d].q)[i * NY + yi]; return q; };
  const unitQueue = (gran, u, dirs, yi) => gran === 'region' ? queue(0, u, dirs, yi) : gran === 'ks' ? queue(1, u, dirs, yi) : (u = gran === 'hex' ? hex.os[u] : u, queue(3, u, dirs, yi) + queue(4, u, dirs, yi));
  const aantal = (mw, dirs) => mw > 0 ? Math.max(1, Math.round(mw / (WACHTRIJ[dirs[0]].mw / WACHTRIJ[dirs[0]].n))) : 0;
  const load = (k, i, d, yi, hour) => { const s = S[KEYS[k]][d], r = s.r[i * NY + yi]; return hour == null ? r : r * s.p[i * 24 + hour]; };
  // aandeel per status, gewogen naar adressen of landoppervlak
  function distribution(units, weight, hexes) {
    const out = [0, 0, 0, 0], map = unitOfHex[units.gran], w = weight === 'adr' ? hex.adr : hex.opp; let tot = 0;
    const add = i => { out[units.status[map(i)]] += w[i]; tot += w[i]; };
    if (hexes) hexes.forEach(add); else for (let i = 0; i < NH; i++) add(i);
    return out.map(v => tot ? v / tot : 0);
  }

  /* ---------- één schakel voor het paneel ---------- */
  const NAMES = { ehs: i => 'EHS-net ' + regions[i].name, ks: i => 'Koppelstation ' + koppel[i].name, hs: i => 'HS-net rond ' + koppel[i].name, os: i => 'Onderstation ' + os[i].name, ms: i => 'MS-net ' + os[i].name, ws: () => 'Wijkstations in deze buurt', ls: () => 'Kabels in de straat' };
  function info(k, i) {
    const s = S[KEYS[k]], y = doneAt(s, i);
    return { k, i, kind: KEYS[k], name: NAMES[KEYS[k]](i), cap: s.cap[i], proj: y ? { year: y, type: KIND[KEYS[k]].t[s.type[i]], add: s.cap[i] * (1 / s.relief[i] - 1) } : null };
  }
  // uurverloop van een schakel met het eigen verzoek erbovenop, als deel van de capaciteit
  function hours(k, i, d, yi, req) {
    const s = S[KEYS[k]], cap = capAt(s, i, yi), a = req && req.mw ? req.mw / cap : 0, own = req && req.own && req.own[d];
    const base = Array.from({ length: 24 }, (_, h) => load(k, i, d, yi, h)), mine = base.map((_, h) => a ? own[h] * a : 0);
    return { cap, base, mine, sum: base.map((v, h) => v + mine[h]) };
  }
  // wat een batterij achter de meter moet opvangen om binnen de ruimte te blijven (hoogste over de keten)
  function overflow(ix, els, req, yi) {
    let mw = 0, mwh = 0; const over = new Array(24).fill(0);
    for (const k of els) for (const d of req.dirs) {
      if (ix[k] < 0) continue; const H = hours(k, ix[k], d, yi, req);
      H.sum.forEach((v, h) => { const x = Math.min(H.mine[h], Math.max(0, v - VOL)) * H.cap; if (x > over[h]) over[h] = x; });
    }
    over.forEach(v => { mwh += v; if (v > mw) mw = v; });
    const totaal = req.mw * req.own[req.dirs[0]].reduce((a, v) => a + v, 0);
    return { mw, mwh, over, deel: totaal ? mwh / totaal : 0 };
  }

  /* ---------- uitbreidingen met een plek op de kaart ---------- */
  const projects = [];
  const addP = (k, i, x, y, big) => { if (S[KEYS[k]].year[i]) projects.push({ k, i, x, y, big, get year() { return doneAt(S[KEYS[k]], i); } }); };
  regions.forEach((r, i) => { const a = r.ks.map(k => koppel[k]); addP(0, i, a.reduce((s, k) => s + k.x, 0) / a.length, a.reduce((s, k) => s + k.y, 0) / a.length, 3); });
  koppel.forEach((k, i) => { addP(1, i, k.x, k.y, 2); const s = k.os.map(o => os[o]).sort((a, b) => Math.hypot(b.x - k.x, b.y - k.y) - Math.hypot(a.x - k.x, a.y - k.y))[Math.floor(k.os.length / 2)]; if (s) addP(2, i, (k.x + s.x) / 2, (k.y + s.y) / 2, 2); });
  os.forEach((s, i) => { addP(3, i, s.x, s.y, 1); const h = s.hexes[Math.floor(s.hexes.length / 2)]; addP(4, i, (hex.x[h] + s.x) / 2, (hex.y[h] + s.y) / 2, 1); });
  for (let i = 0; i < NH; i++) if (hex.adr[i] > 40) { if (S.ws.year[i]) addP(5, i, hex.x[i], hex.y[i], 0); else addP(6, i, hex.x[i], hex.y[i], 0); }

  const posOf = { hex: i => [hex.x[i], hex.y[i]], os: i => [os[i].x, os[i].y], ks: i => [koppel[i].x, koppel[i].y], region: i => { const k = regions[i].ks.map(j => koppel[j]); return [k.reduce((a, q) => a + q.x, 0) / k.length, k.reduce((a, q) => a + q.y, 0) / k.length]; } };
  // plekken met ruimte, dichtstbijzijnde eerst; per onderstation hooguit één
  function nearby(d, sel, units, max) {
    const all = [], seen = new Set(), eigen = unitOfHex[d.gran](sel.hex); seen.add(d.gran === 'hex' ? hex.os[eigen] : eigen);
    for (let u = 0; u < units.n; u++) {
      if (units.status[u] > 1 || (d.gran === 'hex' && hex.adr[u] < 60)) continue;
      const [x, y] = posOf[d.gran](u); all.push({ u, x, y, s: units.status[u], km: Math.hypot(x - sel.x, y - sel.y) / geo.KM });
    }
    all.sort((a, b) => a.km - b.km); const out = [];
    for (const p of all) { const key = d.gran === 'hex' ? hex.os[p.u] : p.u; if (seen.has(key)) continue; seen.add(key); p.max = maxFor(d.gran, p.u, d.req, d.yi, d.cat); out.push(p); if (out.length >= max) break; }
    return out;
  }

  return { S, scenario, setScenario, countOf, chain, unitOfHex, capAt, evaluate, firstYear, maxFit, maxFor, computeUnits, distribution, queue, unitQueue, aantal, load, info, hours, overflow, projects, posOf, nearby, urb };
}
