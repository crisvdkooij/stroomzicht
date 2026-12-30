// Controleert de wachtrij: wat gemeld is klopt met de bron, en wat verzonnen is blijft herkenbaar en buiten de totalen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildGeo } from '../src/model/geo.js';
import { buildGrid, NY } from '../src/model/grid.js';
import { buildWachtrij } from '../src/model/wachtrij.js';
const rd = f => JSON.parse(fs.readFileSync(new URL('../src/data/' + f, import.meta.url), 'utf8'));
const CONG = rd('congestie.json'), geo = buildGeo(rd('land.json'), rd('net.json'), CONG), grid = buildGrid(geo), wr = buildWachtrij(geo, grid), { hex, gebied, vg } = geo;
const som = a => a.reduce((x, y) => x + y, 0), RIJEN = [1, 0].flatMap(k => ['A', 'I'].map(d => [k, d])), bijna = (a, b, m, t = 0.05) => assert.ok(Math.abs(a - b) < t, `${m}: ${a} is geen ${b}`);
const bron = (k, d) => (k ? CONG.vg : CONG.tn).map(r => r[d === 'A' ? 1 : 2]);

test('totalen zijn precies wat de netbeheerders melden', () => {
  // letterlijk opgeteld uit voedingsgebieden.csv en tennetgebieden.csv van december 2026
  const V = { '1A': [8047.6, 22342], '1I': [6251.5, 8552], '0A': [16105, 99], '0I': [13246, 44] };
  for (const [k, d] of RIJEN) { const t = wr.totaal(wr.lijst(k, d)), b = bron(k, d); bijna(t.mw, som(b.map(r => r[2] || 0)), k + d); assert.equal(t.n, som(b.map(r => r[3] || 0))); bijna(t.mw, V[k + d][0], 'bron ' + k + d, 1); assert.equal(t.n, V[k + d][1]); bijna(t.mw, grid.landelijk(k, [d], 0).mw, 'grid ' + k + d, 0.5); }
});
test('een verzonnen getal staat alleen waar de netbeheerder niets meldt', () => {
  let open = 0;
  for (const [k, d] of RIJEN) { const b = bron(k, d); for (const c of wr.lijst(k, d)) { const [, , mw, n] = b[c.id]; if (c.fm) { assert.equal(mw, null); assert.ok(c.mw > 0 && c.n > 0); open++; } else assert.equal(c.mw, mw || 0); if (c.fn) assert.equal(n, null); else assert.equal(c.n, n || 0); } }
  assert.ok(open > 30 && open < 100, open);
  const tekort = gebied.findIndex((g, i) => grid.S.rn.I.nu[i] >= 2 && grid.S.rn.I.rec[i][2] === null), c = wr.cel(1, tekort, 'I'); assert.ok(c.fm && c.fn && c.mw > 0); assert.deepEqual(wr.cel(1, tekort, 'I'), c);
});
test('de uitsplitsing telt op tot het gemelde getal', () => {
  for (const [k, d] of RIJEN) { const l = wr.lijst(k, d); for (const c of l) for (const f of [wr.soorten, wr.sinds]) { const s = f([c]); bijna(som(s.map(x => x.mw)), c.mw, c.naam, 0.01); assert.equal(som(s.map(x => x.n)), c.n); assert.ok(s.every(x => x.mw >= 0 && (x.n > 0) === (x.mw > 0))); } bijna(som(wr.soorten(l).map(x => x.mw)), som(l.map(c => c.mw)), 'land', 0.5); }
});
test('de buurten samen zijn het voedingsgebied', () => {
  for (const d of ['A', 'I']) { const b = wr.buurt(d), l = new Map(wr.lijst(1, d).map(c => [c.id, c])); for (const v of vg) if (v.hexes.length) { bijna(som(v.hexes.map(i => b.mw[i])), l.get(v.id).mw, v.name); assert.equal(som(v.hexes.map(i => b.n[i])), l.get(v.id).n); } assert.ok(b.mw.length === hex.n && wr.celBuurt(4821, d).fm); }
});
test('de rij van nu wordt met de jaren alleen korter, en wacht op beide netten', () => {
  for (const [k, d] of RIJEN) { let was = Infinity; for (let y = 0; y < NY; y++) { const t = wr.totaal(wr.lijst(k, d, y)).mw; assert.ok(t <= was + 0.01, `${k}${d} ${y}`); was = t; bijna(t, grid.landelijk(k, [d], y).mw, `grid ${k}${d} ${y}`, 0.5); } }
  gebied.forEach((g, i) => { for (const d of ['A', 'I']) { const kl = wr.klaar(1, i, d).jaar, c = wr.cel(1, i, d); if (!(c.mw > 0)) return; for (let y = 1; y < NY; y++) assert.equal(wr.cel(1, i, d, y).mw > 0, 2026 + y < kl, `${g.name} ${d} ${2026 + y} ${kl}`); } });
});
test('kaartwaarden: niet gemeld is geen nul', () => {
  const val = wr.units({ gran: 'gebied', els: [1], req: { dirs: ['I'] }, yi: 0 }, 'mw'); assert.ok(val.includes(-1)); gebied.forEach((g, i) => { const c = wr.cel(1, i, 'I'); assert.equal(val[i], c.fm ? -1 : Math.fround(c.mw)); });
  const n = wr.units({ gran: 'tennet', els: [0], req: { dirs: ['A'] }, yi: 0 }, 'n'); assert.ok(n.includes(-1), 'Zeeland meldt wel vermogen, geen aantal');
});
