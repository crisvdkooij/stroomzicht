// wachtrij.js — de rijen met aanvragen die op ruimte wachten.
// Het vermogen en het aantal aanvragen per gebied komen van de netbeheerders. Zij melden niet wie er wachten, sinds wanneer en in
// welke buurt, en soms ontbreekt het getal zelf. Daar vult dit bestand verzonnen cijfers in, met een vast zaadje. Alles wat
// verzonnen is, telt op tot het officiële getal en komt nooit in een officieel totaal terecht.
import { YEARS } from './grid.js';

// verzonnen: aandeel in de aanvragen, en hoe groot zo'n aanvraag is vergeleken met de andere
export const SOORTEN = [
  { A: [['Batterijen', 0.45, 1], ['Industrie', 0.25, 0.8], ['Datacenters', 0.18, 0.7], ['Waterstof', 0.12, 1.2]], I: [['Batterijen', 0.5, 1], ['Zonneparken', 0.3, 0.6], ['Windparken', 0.2, 1.2]] },
  { A: [['Bedrijven', 0.52, 0.35], ['Laadpunten en vervoer', 0.24, 0.3], ['Woningbouw', 0.17, 0.3], ['Batterijen', 0.05, 1.6], ['Datacenters', 0.02, 2.5]], I: [['Zon op grote daken', 0.58, 0.25], ['Zonneparken', 0.22, 1.5], ['Batterijen', 0.13, 1.6], ['Windmolens', 0.07, 2]] },
];
export const SINDS = [[2022, 0.06], [2023, 0.12], [2024, 0.2], [2025, 0.28], [2026, 0.34]];

const kans = (...z) => { let h = 2166136261; for (const v of z) h = Math.imul(h ^ (v + 1), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const LEEG = { mw: 0, n: 0, fm: false, fn: false };
const som = l => l.reduce((a, v) => a + v, 0);
// hele aantallen naar gewicht, die samen precies n zijn
function verdeel(n, w) { const t = som(w) || 1, r = w.map(v => v / t * n), o = r.map(Math.floor); r.map((v, i) => [v - o[i], i]).sort((a, b) => b[0] - a[0]).slice(0, n - som(o)).forEach(([, i]) => { o[i]++; }); return o; }

export function buildWachtrij(geo, grid) {
  const { gebied, tennet, vg, hex } = geo, NY = YEARS.length, S = [grid.S.tn, grid.S.rn], DI = { A: 1, I: 2 };
  const idVan = (k, i, d) => k ? gebied[i].vg : d === 'A' ? tennet[i].a : tennet[i].i;

  // Ontbreekt een getal terwijl er wel een rij is, dan komt er een verzonnen getal: fm bij het vermogen, fn bij het aantal
  function aanvul(k, d, id, mw, n, tekort) {
    const per = k ? 0.45 : 150, uit = { mw: mw || 0, n: n || 0, fm: false, fn: false };
    if (mw == null && (n > 0 || tekort)) { const r = kans(k, DI[d], id); uit.mw = n > 0 ? Math.round(n * per * 10) / 10 : k ? Math.round(30 + 250 * r * r) / 10 : Math.round(200 + 800 * r); uit.fm = true; }
    if (n == null && uit.mw > 0) { uit.n = Math.max(1, Math.round(uit.mw / per)); uit.fn = true; }
    return uit;
  }
  // de rij in één gebied en één richting
  function cel(k, i, d, yi = 0) {
    const o = S[k][d], r = o.rec[i], s = o.code[i * NY + yi], uit = { k, i, d, id: idVan(k, i, d), s, zw: k ? Math.max(s, S[0][d].code[gebied[i].tennet * NY + yi]) : s };      // s is de status van dit net, zw die van het zwakste net tot en met TenneT
    return Object.assign(uit, grid.nogInRij(k, i, d, yi) ? aanvul(k, d, uit.id, r[2], r[3], o.nu[i] >= 2) : LEEG);
  }
  // alle gebieden, elk één keer, langste rij eerst
  function lijst(k, d, yi = 0) {
    const m = new Map(), lijf = i => (k ? gebied : tennet)[i].hexes.length;
    for (let i = 0; i < S[k].n; i++) { const c = cel(k, i, d, yi), o = m.get(c.id); if (!o || c.mw > o.mw || (c.mw === o.mw && lijf(i) > lijf(o.i))) m.set(c.id, c); }
    // een paar voedingsgebieden hebben geen eigen postcodes en staan dus niet op de kaart
    if (k) for (const v of vg) if (!m.has(v.id)) { const [, , mw, n, jaar] = v[d]; m.set(v.id, { k, i: -1, d, id: v.id, s: -1, zw: -1, jaar, ...(!yi || !jaar || YEARS[yi] < jaar ? aanvul(k, d, v.id, mw, n, false) : LEEG) }); }
    return [...m.values()].map(c => ({ ...c, naam: k ? vg[c.id].name : geo.congestie.tn[c.id][0], bron: k ? vg[c.id].rnb : 'TenneT' })).sort((a, b) => b.mw - a.mw || b.n - a.n);
  }
  // officieel totaal: verzonnen getallen tellen niet mee
  function totaal(l) { const t = { mw: 0, n: 0, met: 0, gebieden: l.length, open: 0, per: 0 }; let beide = 0; for (const c of l) { if (!c.fm) { t.mw += c.mw; if (c.mw > 0) t.met++; } if (!c.fn) t.n += c.n; if (c.fm || c.fn) t.open++; else beide += c.mw; } t.per = t.n ? beide / t.n : 0; return t; }

  /* ---------- verzonnen uitsplitsing ---------- */
  function splits(c, zaad, delen) {
    const n = verdeel(c.n, delen.map(([, w], j) => w * (0.55 + 0.9 * kans(zaad, c.k, DI[c.d], c.id, j)))), g = n.map((v, j) => v * (delen[j][2] || 1) * (0.7 + 0.6 * kans(zaad + 1, c.k, DI[c.d], c.id, j))), t = som(g);
    return delen.map(([label], j) => ({ label, n: n[j], mw: t ? c.mw * g[j] / t : 0 }));
  }
  const tel = (l, f) => { let uit = null; for (const c of l) { const r = f(c); if (!uit) uit = r; else r.forEach((x, j) => { uit[j].mw += x.mw; uit[j].n += x.n; }); } return uit || []; };
  const soorten = l => tel(l, c => splits(c, 11, SOORTEN[c.k][c.d])), sinds = l => tel(l, c => splits(c, 23, SINDS));

  // de rij van een voedingsgebied verdeeld over zijn buurten: meer adressen of meer ruimte geeft meer kans op aanvragen
  const buurten = {};
  function buurt(d) {
    if (buurten[d]) return buurten[d]; const b = buurten[d] = { mw: new Float32Array(hex.n), n: new Uint16Array(hex.n) };
    for (const c of lijst(1, d)) {
      const h = vg[c.id].hexes; if (!h.length || !c.n) continue;
      const n = verdeel(c.n, h.map(i => (d === 'A' ? hex.adr[i] + 40 : hex.adr[i] * 0.15 + hex.opp[i] * 400) * (0.1 + kans(37, DI[d], i) ** 2))), g = n.map((v, j) => v * (0.35 + 1.3 * kans(38, DI[d], h[j]))), t = som(g);
      h.forEach((i, j) => { b.n[i] = n[j]; b.mw[i] = t ? c.mw * g[j] / t : 0; });
    }
    return b;
  }
  function celBuurt(h, d, yi = 0) { const c = cel(1, hex.gebied[h], d, yi), b = buurt(d); return { ...c, id: h, ouder: c, mw: c.mw > 0 ? b.mw[h] : 0, n: c.mw > 0 ? b.n[h] : 0, fm: true, fn: true }; }

  // waarde per eenheid voor de kaart; -1 waar de netbeheerder een tekort meldt maar geen getal
  function units(d, veld) {
    const n = grid.countOf[d.gran], val = new Float32Array(n), k = d.els.includes(1) ? 1 : 0;
    for (let u = 0; u < n; u++) for (const r of d.req.dirs) { if (d.buurt) { val[u] += celBuurt(u, r, d.yi)[veld]; continue; } const c = cel(k, u, r, d.yi); if (veld === 'mw' ? c.fm : c.fn) { if (!(val[u] > 0)) val[u] = -1; } else if (c[veld] > 0) val[u] = Math.max(0, val[u]) + c[veld]; }
    return val;
  }
  // het jaar waarin het regionale net én TenneT weer ruimte hebben, en wie dat bepaalt; 0 is nu al, 9999 is onbekend
  function klaar(k, i, d) {
    const t = grid.info(0, k ? gebied[i].tennet : i, d); if (!k) return { jaar: t.vanaf, bron: 'TenneT', k: 0 };
    const r = grid.info(1, i, d); return t.vanaf > r.vanaf ? { jaar: t.vanaf, bron: 'TenneT', k: 0 } : { jaar: r.vanaf, bron: r.bron, k: 1 };
  }
  return { klaar, cel, lijst, totaal, soorten, sinds, buurt, celBuurt, units };
}
