// grid.js — alle rekenregels: past een aansluiting, waar knelt het, en vanaf welk jaar is er ruimte.
// Hoogspanning en het regionale net: officiële cijfers van de netbeheerders (src/data/congestie.json).
// Wijkstation en laagspanning: daarover bestaan geen open cijfers. Die schakels zijn een verzonnen voorbeeld met een vast zaadje.
export const YEARS = Array.from({ length: 11 }, (_, i) => 2026 + i);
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
  { key: 'tn', group: 'hs', echt: true,  short: 'Hoogspanning',   long: 'Hoogspanningsnet van TenneT' },
  { key: 'rn', group: 'ms', echt: true,  short: 'Regionaal net',  long: 'Regionaal net' },
  { key: 'ws', group: 'ls', echt: false, short: 'Wijkstation',    long: 'Wijkstation' },
  { key: 'ls', group: 'ls', echt: false, short: 'Net in de straat', long: 'Laagspanningsnet' },
];
export const LEVELS = { hs: { els: [0], gran: 'tennet' }, ms: { els: [1], gran: 'gebied' }, ls: { els: [2, 3], gran: 'hex' } };
// Aansluitcategorie volgt uit het gevraagde vermogen (MW)
export const CATS = [
  { key: 'ls',  min: 0,     max: 0.055,    conn: 'het laagspanningsnet',       punt: 'LS-net',        els: [2, 3], gran: 'hex',    at: 3 },
  { key: 'ws',  min: 0.055, max: 0.25,     conn: 'een wijkstation',            punt: 'Wijkstation',   els: [0, 1], gran: 'gebied', at: 1 },
  { key: 'ms',  min: 0.25,  max: 3,        conn: 'het middenspanningsnet',     punt: 'MS-net',        els: [0, 1], gran: 'gebied', at: 1 },
  { key: 'os',  min: 3,     max: 20,       conn: 'een onderstation',           punt: 'Onderstation',  els: [0, 1], gran: 'gebied', at: 1 },
  { key: 'hs',  min: 20,    max: 150,      conn: 'het hoogspanningsnet',       punt: 'HS-net',        els: [0],    gran: 'tennet', at: 0 },
  { key: 'ehs', min: 150,   max: Infinity, conn: 'het extra-hoogspanningsnet', punt: 'EHS-net',       els: [0],    gran: 'tennet', at: 0 },
];
// Nieuwe of zwaardere kleine aansluiting: sinds 1 juli 2026 telt ook krapte hogerop mee
// Over de straat zelf bestaan geen cijfers; voor de wachtlijst tellen dus alleen de officiële schakels.
export const CAT_ZWAAR = { ...CATS[0], els: [0, 1], gran: 'gebied' };
export const catFor = mw => CATS.find(c => mw <= c.max);
export const REGIO_MAX = 20;    // tot hier sluit u aan bij de regionale netbeheerder

/* ---------- drempels ---------- */
export const RUIM = 0.85;       // tot hier: ruimte
export const VOL = 1;           // tot hier: het past nog, maar krap
export const FLEX_UREN = 10;    // hooguit zoveel uur per dag knellen: dan helpt een tijdgebonden contract
export const ACTIEF = 0.2;     // een uur telt mee als u dan meer dan dit deel van uw vermogen gebruikt
export const FLEX_MAX = 1.15;   // zit een schakel zonder u al hierboven, dan moet er eerst verzwaard worden
export const FASE = ['', 'gepland', 'besluit genomen', 'in uitvoering'];

// Hoe de officiële piek over de dag verdeeld is, staat niet in de cijfers. Daarvoor dient een standaardprofiel.
const MIX = { A: [['res', 0.35], ['biz', 0.45], ['ind', 0.2]], I: [['sun', 0.6], ['wind', 0.4]] };
const KIND = {
  ws: { bA: 0.28, sA: 1.06, bI: 0.28, sI: 1.10, p: 0.80, y0: 2027, y1: 2029, min: 1.0, t: ['Zwaarder wijkstation', 'Extra transformatorhuisje'] },
  ls: { bA: 0.26, sA: 0.96, bI: 0.26, sI: 1.06, p: 0.72, y0: 2027, y1: 2031, min: 0.4, t: ['Dikkere kabels in de straat', 'Extra laagspanningskabel'] },
};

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
  const { hex, gebied, tennet, vg, congestie: CONG } = geo, NH = hex.n, KEYS = CHAIN.map(c => c.key), DIRS = ['A', 'I'];
  const profiel = {}; for (const d of DIRS) { const x = { p: new Float32Array(24) }; setProfile(x, 0, MIX[d]); profiel[d] = x.p; }

  /* ---------- officiële schakels ----------
     Per gebied en richting: status van nu (0 ruimte, 1 beperkt, 2 in onderzoek met wachtrij, 3 tekort met wachtrij), capaciteit,
     behoefte van bestaande klanten op de piek, wachtrij en het jaar waarin de netbeheerder weer ruimte verwacht. Nul is onbekend. */
  const echt = (n, rec, kleur) => {
    const s = { n, echt: true };
    for (const d of DIRS) {
      const o = s[d] = { nu: new Uint8Array(n), code: new Uint8Array(n * NY), C: new Float32Array(n * NY), B: new Float32Array(n * NY), W: new Float32Array(n), num: new Uint16Array(n), jaar: new Int16Array(n), rec: [] };
      for (let i = 0; i < n; i++) { const r = rec(i, d); o.rec.push(r); o.nu[i] = kleur(i, d); o.W[i] = r[2]; o.num[i] = r[3]; o.jaar[i] = r[4]; }
    }
    return s;
  };
  const S = {
    tn: echt(tennet.length, (i, d) => CONG.tn[d === 'A' ? tennet[i].a : tennet[i].i][d === 'A' ? 1 : 2], (i, d) => d === 'A' ? tennet[i].kA : tennet[i].kI),
    rn: echt(gebied.length, (i, d) => vg[gebied[i].vg][d], (i, d) => d === 'A' ? gebied[i].kA : gebied[i].kI),
    ws: makeStore('ws', NH), ls: makeStore('ls', NH),
  };

  /* ---------- voorbeeldschakels: wijkstation en straat ---------- */
  const R = mulberry32(20261228), urb = Float32Array.from(hex.adr, a => clamp(Math.log10(1 + a / 200) / Math.log10(1 + 9000 / 200), 0, 1));
  const put = (kind, i, load, sA, sI, mA, wind) => {
    const s = S[kind], K = KIND[kind];
    s.A.r0[i] = K.bA + K.sA * sA; s.I.r0[i] = K.bI + K.sI * sI; s.A.g[i] = 0.008 + 0.018 * R(); s.I.g[i] = 0.010 + 0.022 * R(); s.cap[i] = Math.max(K.min, load / s.A.r0[i]);
    setProfile(s.A, i, [['res', mA[0]], ['biz', mA[1]], ['ind', mA[2]]]); setProfile(s.I, i, [['sun', 1 - wind], ['wind', wind]]);
    const need = Math.max(s.A.r0[i] * (1 + s.A.g[i]) ** 9, s.I.r0[i] * (1 + s.I.g[i]) ** 9), pr = R(), py = R(), pl = R(), pt = R();
    if (need > 0.86 && pr < K.p) { s.year[i] = K.y0 + Math.floor(py * (K.y1 - K.y0 + 1)); s.relief[i] = 0.48 + 0.2 * pl; s.type[i] = Math.floor(pt * K.t.length); }
  };
  for (let i = 0; i < NH; i++) {
    const x = hex.x[i], y = hex.y[i], u = urb[i], n1 = smooth(x, y, 46, 17, 11), n2 = smooth(x, y, 52, 19, 21);
    const biz = clamp(noise(x, y, 30, 31) * 0.7 * (0.4 + u), 0, 0.7), suburb = clamp(1 - Math.abs(u - 0.5) * 2, 0, 1);      // zon op dak vooral in dorpen en buitenwijken
    const sA = 0.09 + 0.44 * n1 + 0.20 * u + 0.20 * R(), sI = 0.07 + 0.44 * n2 + 0.24 * suburb + 0.20 * R(), m = [0.86 - biz, 0.12 + biz, 0.02], load = hex.adr[i] * 0.0015;
    put('ws', i, load, sA, sI, m, 0.03); put('ls', i, load * 0.9, 0.5 * sA + 0.3 * n1 + 0.2 * R(), 0.5 * sI + 0.3 * n2 + 0.2 * R(), m, 0.03);
  }

  /* ---------- scenario: groei, vertraging en flexibiliteit ---------- */
  const scenario = { groei: 1, vertraging: 0, flex: 0 };
  const doneAt = (s, i) => s.year[i] ? s.year[i] + scenario.vertraging : 0;
  // het jaar waarin een gebied met wachtrij weer ruimte krijgt; wat voor dit jaar gemeld is maar nog vol staat, telt vanaf volgend jaar
  const vanaf = (o, i) => o.nu[i] < 2 ? 0 : o.jaar[i] ? Math.max(2027, o.jaar[i] + scenario.vertraging) : 9999;
  function rekenEcht(s) {
    const { groei, vertraging, flex } = scenario;
    DIRS.forEach((d, di) => {
      const o = s[d], g = 1 + CONG.groei[di] * groei;
      for (let i = 0; i < s.n; i++) {
        const [C0, B0, W, , , Cs, Bs] = o.rec[i], van = vanaf(o, i), nu = o.nu[i], tekort = C0 && B0 + W > C0;
        for (let y = 0, b = B0; y < NY; y++, b *= g) {
          const p = i * NY + y, weer = nu >= 2 && YEARS[y] >= van;
          const B = (Cs ? B0 + (Bs[y] - B0) * groei : b) * (1 - flex), C = Cs ? Cs[Math.max(0, y - vertraging)] : weer ? 0 : C0;
          o.C[p] = C; o.B[p] = C ? B : 0;
          let k = nu; if (weer) k = 1;
          else if (nu >= 2 && flex && tekort && B + W <= C) k = 1;                       // door minder piekverbruik is er wel plek
          else if (nu < 2 && Cs && !tekort && y && B + W > C) k = 3;                      // eigen prognose van de netbeheerder: de ruimte raakt op
          o.code[p] = k;
        }
      }
    });
  }
  function setScenario(o) {
    Object.assign(scenario, o); rekenEcht(S.tn); rekenEcht(S.rn);
    for (const s of [S.ws, S.ls]) for (const k of DIRS) {
      const d = s[k];
      for (let i = 0; i < s.n; i++) {
        let v = d.r0[i] * (1 - scenario.flex); const g = 1 + d.g[i] * scenario.groei, dy = doneAt(s, i);
        for (let y = 0; y < NY; y++, v *= g) d.r[i * NY + y] = dy && YEARS[y] >= dy ? v * s.relief[i] : v;
      }
    }
  }
  setScenario({});

  /* ---------- keten van een eenheid ---------- */
  const countOf = { hex: NH, gebied: gebied.length, tennet: tennet.length };
  // ix: TenneT-gebied, gebied van de netbeheerder, wijkstation, straat. Bij een volledige postcode kan het gebied anders zijn dan dat van de buurcel.
  const chainIdx = (gran, u, out, geb) => {
    let h = -1, g = -1, t = -1; if (gran === 'hex') { h = u; g = geb ?? hex.gebied[u]; } else if (gran === 'gebied') g = u; else t = u;
    if (g >= 0) t = gebied[g].tennet; out[0] = t; out[1] = g; out[2] = out[3] = h; return out;
  };
  const chain = (gran, u, geb) => chainIdx(gran, u, new Int32Array(4), geb);
  const unitOfHex = { hex: i => i, gebied: i => hex.gebied[i], tennet: i => gebied[hex.gebied[i]].tennet };
  const capAt = (k, i, d, yi) => { const s = S[KEYS[k]]; if (s.echt) return s[d].C[i * NY + yi]; const dy = doneAt(s, i); return dy && YEARS[yi] >= dy ? s.cap[i] / s.relief[i] : s.cap[i]; };

  /* ---------- past het? Eén schakel, één richting ----------
     mw is het gevraagde vermogen, own het eigen dagprofiel. Zonder verzoek telt alleen de status zelf.
     r is hoe vol de schakel zit (NaN als de netbeheerder geen cijfer geeft), na het jaar waarin er weer ruimte is. */
  const res = { s: 0, r: 0, uren: 0, na: 0 }, top = { v: 0, n: 0 };
  function dag(r, prof, o, own, a) { top.v = top.n = 0; for (let h = 0; h < 24; h++) { if (a && own[h] <= ACTIEF) continue; const v = r * prof[o + h] + (a ? own[h] * a : 0); if (v > top.v) top.v = v; if (v > VOL) top.n++; } }
  function link(k, i, d, yi, mw, own) {
    const s = S[KEYS[k]], q = s[d]; res.uren = 0; res.na = 0;
    if (!s.echt) {
      const r = q.r[i * NY + yi], a = mw ? mw / capAt(k, i, d, yi) : 0; res.r = r;
      if (r + a <= RUIM) { res.s = 0; if (!a) return; }
      dag(r, q.p, i * 24, own, a); res.r = top.v; res.uren = top.n; res.s = top.v <= RUIM ? 0 : top.v <= VOL ? 1 : top.n <= FLEX_UREN && r <= FLEX_MAX ? 2 : 3; if (res.s > 1) res.na = doneAt(s, i) || 9999; return;
    }
    const p = i * NY + yi, code = q.code[p], C = q.C[p], B = q.B[p], W = q.W[i], r = C ? B / C : NaN; res.r = r; res.s = code;
    if (code >= 2) {                                        // wachtrij: hooguit nog plek buiten de drukste uren
      res.na = vanaf(q, i) || 9999; if (!mw) return; res.s = 3;
      const e = krap(q, i); if (e && e <= FLEX_MAX) { dag(e, profiel[d], 0, own, mw / q.C[i * NY]); if (top.n <= FLEX_UREN) { res.s = 2; res.uren = top.n; } }
      return;
    }
    if (!mw) return;
    if (C && B < C) {                                       // past het naast de klanten en aanvragen die er al zijn? Zo niet: past het dan naast de klanten alleen?
      dag((B + W) / C, profiel[d], 0, own, mw / C); res.r = top.v; if (top.v <= VOL) { res.s = Math.max(code, top.v <= RUIM ? 0 : 1); return; }
      dag(B / C, profiel[d], 0, own, mw / C); res.r = top.v; res.uren = top.n; res.s = top.v <= VOL ? 1 : top.n <= FLEX_UREN ? 2 : 3; if (res.s > 1) res.na = 9999;
    } else if (C || mw >= 3) res.s = 1;                     // geen getal, of een getal dat de status tegenspreekt: de status telt, maar niet als ruim
  }
  // Hoe vol een net met tekort nu op de piek zit. Dat geldt tot er weer ruimte is, zodat het oordeel tussendoor niet heen en weer springt.
  // Nul: niet te schatten, want de capaciteit is onbekend of de officiële belasting is zo laag dat het tekort een andere oorzaak heeft.
  const krap = (q, i) => { const C = q.C[i * NY], r = C ? q.B[i * NY] / C : 0; return r >= RUIM ? Math.max(r, 1.02) : 0; };
  // req: { mw, dirs: ['A'] | ['I'] | ['A', 'I'], own: { A, I } }
  const idx = new Int32Array(4);
  function evaluate(ix, els, req, yi) {
    let s = 0, b = -1, r = NaN, uren = 0, dir = req.dirs[0], na = 0;
    for (const k of els) for (const d of req.dirs) {
      if (ix[k] < 0) continue; link(k, ix[k], d, yi, req.mw, req.own && req.own[d]);
      // de zwakste schakel: de slechtste status, dan wat het langst duurt, dan wat het volst zit
      if (b < 0 || res.s > s || (res.s === s && (s > 1 ? res.na > na || (res.na === na && res.r > r) : (res.r || 0) > (r || 0)))) { s = res.s; b = k; r = res.r; uren = res.uren; dir = d; na = res.na; }
    }
    return { s, b: b < 0 ? els[0] : b, r, uren, dir, na };
  }
  const firstYear = (ix, els, req, van = 0) => { for (let y = van; y < NY; y++) if (evaluate(ix, els, req, y).s <= 1) return y; return -1; };

  // Grootste vermogen dat nog past, naast de klanten en de aanvragen die er al zijn. Oneindig betekent: niet te zeggen, want de
  // netbeheerder geeft geen getal, of het hangt af van hoeveel van de aanvragen doorgaan.
  function room(ix, els, req, yi) {
    let P = Infinity;
    for (const k of els) for (const dir of req.dirs) {
      if (ix[k] < 0) continue; const s = S[KEYS[k]], i = ix[k], q = s[dir], p = i * NY + yi, own = req.own ? req.own[dir] : OWN.vlak; let bezet, cap, prof = profiel[dir], o = 0;
      if (s.echt) { if (q.code[p] >= 2) return 0; cap = q.C[p]; if (!cap || q.B[p] >= cap) continue; const vrij = b => { let v = Infinity; for (let h = 0; h < 24; h++) if (own[h] > ACTIEF) v = Math.min(v, (VOL * cap - b * prof[h]) / own[h]); return v; }; if (vrij(q.B[p] + q.W[i]) >= req.mw) bezet = q.B[p] + q.W[i]; else if (vrij(q.B[p]) >= req.mw) continue; else bezet = q.B[p]; } else { cap = capAt(k, i, dir, yi); bezet = q.r[p] * cap; prof = q.p; o = i * 24; }
      for (let h = 0; h < 24; h++) if (own[h] > ACTIEF) { const v = (VOL * cap - bezet * prof[o + h]) / own[h]; if (v < P) P = v; }
    }
    return Math.max(0, P);
  }
  // Gezien vanuit een aanvraag: een kleinere aansluiting van dezelfde soort mag, een grotere bij een andere netbeheerder niet.
  const maxVan = (ix, req, yi, cat) => { const p = room(ix, cat.els, req, yi); return p === Infinity ? null : cat.gran === 'gebied' ? Math.min(p, REGIO_MAX) : p; };

  /* ---------- alle eenheden voor de kaart ---------- */
  function computeUnits({ gran, els, req, yi, metric, hour, cat }) {
    const n = countOf[gran], status = new Uint8Array(n), bott = new Int8Array(n), val = new Float32Array(n);
    for (let u = 0; u < n; u++) {
      const ix = chainIdx(gran, u, idx), ev = evaluate(ix, els, req, yi); status[u] = ev.s; bott[u] = ev.b;
      if (metric === 'jaar') val[u] = firstYear(ix, els, req, yi);
      else if (metric === 'max') val[u] = maxVan(ix, req, yi, cat) ?? -1;
      else if (metric === 'wachtrij') val[u] = unitQueue(gran, u, req.dirs, yi, els);
      else if (metric === 'belasting') { let r = -1; for (const k of els) for (const d of req.dirs) { const v = load(k, ix[k], d, yi, hour); if (v > r) r = v; } val[u] = r; }
      else val[u] = ev.r;
    }
    return { gran, n, status, bott, val };
  }
  // Wachtrij bij een schakel, zoals gemeld. Een aanvraag komt pas aan de beurt als het regionale net én TenneT weer ruimte hebben;
  // tot die tijd blijft de rij van nu staan. Hoe de rij groeit, meldt niemand.
  const dicht = (o, i, yi) => { const v = vanaf(o, i); return v > 0 && YEARS[yi] < v; };
  const nogInRij = (k, i, d, yi) => yi === 0 || dicht(S[KEYS[k]][d], i, yi) || (k === 1 && dicht(S.tn[d], gebied[i].tennet, yi));
  const wacht = (k, i, dirs, yi, veld) => { const s = S[KEYS[k]]; if (!s.echt || i < 0) return 0; let q = 0; for (const d of dirs) if (nogInRij(k, i, d, yi)) q += s[d][veld][i]; return q; };
  const queue = (k, i, dirs, yi) => wacht(k, i, dirs, yi, 'W'), aantal = (k, i, dirs, yi) => wacht(k, i, dirs, yi, 'num');
  const unitQueue = (gran, u, dirs, yi, els = [1]) => { const ix = chainIdx(gran, u, idx); return els.includes(1) ? queue(1, ix[1], dirs, yi) : queue(0, ix[0], dirs, yi); };
  // landelijk telt elk voedingsgebied of TenneT-gebied één keer
  function landelijk(k, dirs, yi) {
    const gezien = new Set(), uit = { mw: 0, n: 0 };
    for (const d of dirs) for (let i = 0; i < S[KEYS[k]].n; i++) { const id = d + (k ? gebied[i].vg : d === 'A' ? tennet[i].a : tennet[i].i); const mw = queue(k, i, [d], yi); if (gezien.has(id) || !mw && yi) continue; gezien.add(id); uit.mw += mw; uit.n += aantal(k, i, [d], yi); }
    if (k) for (const v of zonder) for (const d of dirs) if (!yi || !v[d][4] || YEARS[yi] < v[d][4]) { uit.mw += v[d][2]; uit.n += v[d][3]; }
    return uit;
  }
  const zonder = (() => { const m = new Set(gebied.map(g => g.vg)); return vg.filter(v => !m.has(v.id)); })();
  const load = (k, i, d, yi, hour) => { const s = S[KEYS[k]], q = s[d], p = i * NY + yi, r = s.echt ? (q.C[p] ? q.B[p] / q.C[p] : NaN) : q.r[p]; return hour == null ? r : r * (s.echt ? profiel[d][hour] : q.p[i * 24 + hour]); };
  // aandeel per status, gewogen naar adressen of landoppervlak
  function distribution(units, weight, hexes) {
    const out = [0, 0, 0, 0], map = unitOfHex[units.gran], w = weight === 'adr' ? hex.adr : hex.opp; let tot = 0;
    const add = i => { out[units.status[map(i)]] += w[i]; tot += w[i]; };
    if (hexes) hexes.forEach(add); else for (let i = 0; i < NH; i++) add(i);
    return out.map(v => tot ? v / tot : 0);
  }

  /* ---------- uitbreidingen, met een plek op de kaart ---------- */
  const zoekplek = (() => {
    const m = new Map(), kaal = s => s.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
    for (const l of [geo.places, geo.os, geo.schakel, geo.koppel]) for (const p of l) if (!(l === geo.places && m.has(kaal(p.name)))) m.set(kaal(p.name), p);
    return naam => { const r = []; for (const d of naam.split(/ \d{2,3}(?:\/\d+)? ?kV/)[0].replace(/^Netversterking /, '').split('-')) { const p = m.get(kaal(d)); if (p) r.push(p); } return r.slice(0, 2); };
  })();
  const hart = l => { let x = 0, y = 0; for (const i of l) { x += hex.x[i]; y += hex.y[i]; } return [x / l.length, y / l.length]; };
  const projects = CONG.pl.map(([soort, doel, naam, jaar, van, fase], id) => {
    let x, y; if (soort) { const v = vg[doel]; if (v.hexes.length) [x, y] = [v.x, v.y]; } else { const p = zoekplek(naam); if (p.length) { x = p.reduce((a, q) => a + q.x, 0) / p.length; y = p.reduce((a, q) => a + q.y, 0) / p.length; } else { const l = tennet.filter(t => t.a === doel || t.i === doel).flatMap(t => t.hexes); if (l.length) [x, y] = hart(l); } }
    return { id, k: soort, doel, naam, jaar, van, fase, x, y, big: soort ? 1 : 2, get year() { return jaar + scenario.vertraging; }, get vanaf() { return van ? van + scenario.vertraging : 0; } };
  }).sort((a, b) => a.jaar - b.jaar);
  const bij = [new Map(), new Map()]; for (const p of projects) { const m = bij[p.k]; if (!m.has(p.doel)) m.set(p.doel, []); m.get(p.doel).push(p); }
  // uitbreidingen die bij een schakel horen
  function plannen(k, i, dirs) {
    if (k === 1) return bij[1].get(gebied[i].vg) || []; if (k) { const y = doneAt(S[KEYS[k]], i); return y ? [{ k, naam: KIND[KEYS[k]].t[S[KEYS[k]].type[i]], year: y, vanaf: 0, fase: 0 }] : []; }
    const t = tennet[i], ids = new Set(dirs.map(d => d === 'A' ? t.a : t.i)); return [...ids].flatMap(a => bij[0].get(a) || []).sort((a, b) => a.year - b.year);
  }

  /* ---------- één schakel voor het paneel ---------- */
  function info(k, i, d = 'A') {
    const s = S[KEYS[k]], naam = k === 0 ? (d === 'I' ? tennet[i].nameI : tennet[i].name) : k === 1 ? gebied[i].name : '', uit = { k, i, d, kind: KEYS[k], echt: !!s.echt, naam };
    uit.name = ['Hoogspanningsnet ' + naam, 'Regionaal net ' + naam, 'Wijkstations in deze buurt', 'Kabels in de straat'][k]; uit.het = ['het hoogspanningsnet van ' + naam, 'het regionale net van ' + naam, 'het wijkstation', 'de kabel in de straat'][k];
    if (s.echt) { const [C, B, W, n, jaar, Cs, Bs] = s[d].rec[i]; Object.assign(uit, { C, B, W, n, jaar, nu: s[d].nu[i], vanaf: vanaf(s[d], i), reeks: Cs ? { C: Cs, B: Bs } : null, bron: k ? gebied[i].rnb : 'TenneT' }); }
    else { const y = doneAt(s, i); uit.vanaf = y; uit.jaar = y; uit.nu = 0; }
    return uit;
  }
  // uurverloop van een schakel met het eigen verzoek erbovenop, als deel van de capaciteit; null als er geen capaciteit bekend is
  function hours(k, i, d, yi, req) {
    const cap = capAt(k, i, d, yi); if (!cap) return null; const a = req && req.mw ? req.mw / cap : 0, own = req && req.own && req.own[d];
    const base = Array.from({ length: 24 }, (_, h) => load(k, i, d, yi, h)), mine = base.map((_, h) => a ? own[h] * a : 0);
    return { cap, base, mine, sum: base.map((v, h) => v + mine[h]) };
  }
  // wat een batterij achter de meter moet opvangen om van de drukste uren weg te blijven; null als dat niet te schatten is
  function overflow(ix, els, req, yi) {
    let mw = 0, mwh = 0; const over = new Array(24).fill(0);
    for (const k of els) for (const d of req.dirs) {
      if (ix[k] < 0) continue; link(k, ix[k], d, yi, req.mw, req.own[d]); if (res.s < 2) continue;
      const s = S[KEYS[k]], q = s[d], p = ix[k] * NY + yi, H = hours(k, ix[k], d, yi, req); if (!H) return null; let base = H.base;
      if (s.echt) { const e = q.code[p] >= 2 ? krap(q, ix[k]) : q.B[p] / q.C[p]; if (!e) return null; base = base.map((_, h) => e * profiel[d][h]); }
      base.forEach((v, h) => { const x = Math.min(H.mine[h], Math.max(0, v + H.mine[h] - VOL)) * H.cap; if (x > over[h]) over[h] = x; });
    }
    over.forEach(v => { mwh += v; if (v > mw) mw = v; });
    const totaal = req.mw * req.own[req.dirs[0]].reduce((a, v) => a + v, 0);
    return { mw, mwh, over, deel: totaal ? mwh / totaal : 0 };
  }

  const posOf = { hex: i => [hex.x[i], hex.y[i]], gebied: i => { const l = gebied[i].hexes; if (!l.length) return [vg[gebied[i].vg].x, vg[gebied[i].vg].y]; let b = l[0]; for (const h of l) if (hex.adr[h] > hex.adr[b]) b = h; return [hex.x[b], hex.y[b]]; }, tennet: i => { const [x, y] = hart(tennet[i].hexes), h = geo.nearestHex(x, y); return [hex.x[h], hex.y[h]]; } };
  // plekken met ruimte, dichtstbijzijnde eerst; per voedingsgebied hooguit één
  function nearby(d, sel, units, max) {
    const best = new Map(), eigen = chainIdx('hex', sel.hex, idx, sel.geb)[1], van = d.gran === 'tennet' ? gebied[eigen].tennet : gebied[eigen].vg, map = unitOfHex[d.gran];
    for (let i = 0; i < NH; i++) {
      const u = map(i); if (units.status[u] > 1 || hex.adr[i] < 60) continue; const g = gebied[hex.gebied[i]], key = d.gran === 'tennet' ? g.tennet : g.vg; if (key === van && d.gran !== 'hex') continue;
      const km = Math.hypot(hex.x[i] - sel.x, hex.y[i] - sel.y) / geo.KM, b = best.get(key); if (!b || km < b.km) best.set(key, { u, hex: i, x: hex.x[i], y: hex.y[i], s: units.status[u], km });
    }
    return [...best.values()].sort((a, b) => a.km - b.km).slice(0, max).map(p => ({ ...p, max: maxVan(chain(d.gran, p.u), d.req, d.yi, d.cat) }));
  }

  return { S, scenario, setScenario, countOf, chain, unitOfHex, capAt, evaluate, firstYear, maxVan, computeUnits, distribution, queue, aantal, nogInRij, unitQueue, landelijk, load, info, hours, overflow, projects, plannen, posOf, nearby, urb };
}
