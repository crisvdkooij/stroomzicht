// Controleert de geodata en alle rekenregels, zonder browser. Gebruik: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildGeo } from '../src/model/geo.js';
import { buildGrid, CATS, CAT_ZWAAR, CHAIN, LEVELS, NY, OWN, WACHTRIJ, YEARS, catFor } from '../src/model/grid.js';
const rd = f => JSON.parse(fs.readFileSync(new URL('../src/data/' + f, import.meta.url), 'utf8'));
const geo = buildGeo(rd('land.json'), rd('net.json')), grid = buildGrid(geo), { hex, os, koppel } = geo;
const vraag = (mw, own = 'dag', dirs = ['A']) => ({ mw, dirs, own: { A: OWN[own], I: OWN.sun } });
const som = a => a.reduce((x, y) => x + y, 0), basis = () => grid.setScenario({ groei: 1, vertraging: 0, flex: 0 });

test('geodata is compleet', () => {
  assert.equal(geo.gemeenten.length, 342); assert.equal(geo.provs.length, 12); assert.equal(koppel.length, 33); assert.equal(os.length, 280);
  assert.ok(som(hex.adr) > 9.9e6 && som(hex.adr) < 10.2e6); assert.ok(geo.pc4.size > 4000);
  for (let i = 0; i < hex.n; i++) { assert.ok(os[hex.os[i]] && geo.gemeenten[hex.gem[i]] && geo.places[hex.place[i]]); assert.equal(geo.hexAt(hex.x[i], hex.y[i]), i); }
  for (const g of geo.gemeenten) assert.ok(g.hexes.length, g.name + ' heeft cellen');
  assert.ok(!geo.places.some(p => /[;/]/.test(p.name)), 'geen dubbele namen');
});
test('bekende plekken liggen goed', () => {
  const op = (lon, lat) => geo.gemeenten[hex.gem[geo.hexAt(...geo.project(lon, lat))]].name;
  assert.equal(op(5.3878, 52.1561), 'Amersfoort'); assert.equal(op(6.0919, 52.5125), 'Zwolle'); assert.equal(op(5.6909, 50.8514), 'Maastricht'); assert.equal(op(6.5665, 53.2194), 'Groningen');
  assert.equal(geo.gemeenten[hex.gem[geo.pc4.get(1012)]].name, 'Amsterdam'); assert.equal(geo.gemeenten[hex.gem[geo.pc4.get(9711)]].name, 'Groningen');
});
test('elk onderstation heeft een route naar zijn koppelstation', () => {
  for (const s of os) { const r = geo.route(s.id), k = koppel[s.ks], n = r.pts.length; assert.ok(n >= 4 && Number.isFinite(r.km) && r.km < 180, s.name + ' ' + r.km); assert.deepEqual([r.pts[0], r.pts[1], r.pts[n - 2], r.pts[n - 1]], [s.x, s.y, k.x, k.y]); }
});
test('de cijfers zijn elke keer gelijk', () => { const b = buildGrid(geo); for (const k in grid.S) assert.deepEqual(b.S[k].A.r, grid.S[k].A.r); });
test('de wachtrij in 2026 telt op tot het landelijke cijfer', () => {
  for (const d of ['A', 'I']) { const t = som(os.map((_, i) => grid.unitQueue('os', i, [d], 0))); assert.ok(Math.abs(t - WACHTRIJ[d].mw) < 2, d + ' ' + t); assert.ok(Math.abs(som(geo.regions.map((_, i) => grid.queue(0, i, [d], 0))) - t) < 2); assert.ok(Math.abs(som(koppel.map((_, i) => grid.unitQueue('ks', i, [d], 0))) - t) < 2); }
});
test('wie niet past, staat ergens in de rij', () => {
  const c = catFor(2), u = grid.computeUnits({ gran: 'os', els: c.els, req: { mw: 0, dirs: ['A'] }, yi: 0, metric: 'status' });
  for (let i = 0; i < u.n; i++) if (u.status[i] === 3) assert.ok(grid.unitQueue('os', i, ['A'], 0) > 0, os[i].name);
});
test('meer vermogen past nooit beter', () => {
  for (let i = 0; i < os.length; i += 3) for (const own of ['dag', 'vlak', 'nacht']) { const ix = grid.chain('os', i); let v = 0; for (const mw of [0.3, 1, 2, 3]) { const s = grid.evaluate(ix, CATS[2].els, vraag(mw, own), 0).s; assert.ok(s >= v, `${os[i].name} ${own} ${mw}`); v = s; } }
});
test('buiten de piek past het minstens zo vaak als dag en nacht', () => {
  const ok = own => som([...grid.computeUnits({ gran: 'os', els: CATS[2].els, req: vraag(2, own), yi: 0, metric: 'status' }).status].map(s => s <= 1));
  assert.ok(ok('flex') >= ok('vlak')); assert.ok(ok('nacht') > ok('dag'));
});
test('wat hooguit past, past ook echt, en iets meer niet', () => {
  let n = 0;
  for (let h = 0; h < hex.n; h += 97) for (const mw of [0.15, 2, 8]) {
    const c = catFor(mw), r = vraag(mw), max = grid.maxFor('hex', h, r, 0, c); if (!max) continue; const cc = catFor(max * 0.9999); if (cc.els.some(k => k === undefined)) continue;
    assert.ok(grid.evaluate(grid.chain('hex', h), cc.els, vraag(max * 0.999), 0).s <= 1, `cel ${h}: ${max}`); if (max < cc.max * 0.99) assert.ok(grid.evaluate(grid.chain('hex', h), cc.els, vraag(max * 1.01), 0).s > 1, `cel ${h}: ${max} kan meer`); n++;
  }
  assert.ok(n > 100);
});
test('past de vraag, dan is het maximum niet kleiner dan de vraag', () => { for (let h = 0; h < hex.n; h += 53) for (const mw of [0.1, 0.6, 5, 40]) { const c = catFor(mw), r = vraag(mw); if (grid.evaluate(grid.chain('hex', h), c.els, r, 0).s <= 1) assert.ok(grid.maxFor('hex', h, r, 0, c) >= mw * 0.999); } });
test('een batterij ter grootte van het tekort lost het tekort op', () => {
  for (let h = 0; h < hex.n; h += 211) { const ix = grid.chain('hex', h), r = vraag(2), o = grid.overflow(ix, CATS[2].els, r, 0), s = grid.evaluate(ix, CATS[2].els, r, 0).s; if (s <= 1) assert.ok(o.mw < 1e-6); else assert.ok(o.mw > 0 && o.mw <= 2.0001 && o.mwh <= 48); }
});
test('het jaar met ruimte klopt met het oordeel van dat jaar', () => { for (let i = 0; i < os.length; i++) { const ix = grid.chain('os', i), r = vraag(2), y = grid.firstYear(ix, CATS[2].els, r); for (let k = 0; k < (y < 0 ? NY : y); k++) assert.ok(grid.evaluate(ix, CATS[2].els, r, k).s > 1); if (y >= 0) assert.ok(grid.evaluate(ix, CATS[2].els, r, y).s <= 1); } });
test('zwaarder thuis telt ook het net hogerop', () => { const r = { mw: 0.004, dirs: ['A'], own: { A: OWN.pomp } }; for (let h = 0; h < hex.n; h += 61) assert.ok(grid.evaluate(grid.chain('hex', h), CAT_ZWAAR.els, r, 0).s >= grid.evaluate(grid.chain('hex', h), CATS[0].els, r, 0).s); });
test('scenario: groei en uitstel maken het krapper, flexibiliteit ruimer', () => {
  const vol = () => { const s = grid.distribution(grid.computeUnits({ gran: 'os', els: CATS[2].els, req: vraag(2), yi: 6, metric: 'status' }), 'opp'); return s[2] + s[3]; }; basis(); const b = vol();
  grid.setScenario({ groei: 1.8 }); assert.ok(vol() > b); basis(); grid.setScenario({ vertraging: 2 }); assert.ok(vol() > b); basis(); grid.setScenario({ flex: 0.1 }); assert.ok(vol() < b); basis(); assert.equal(vol(), b);
});
test('aandelen tellen op tot een', () => { for (const [k, l] of Object.entries(LEVELS)) for (const w of ['adr', 'opp']) assert.ok(Math.abs(som(grid.distribution(grid.computeUnits({ gran: l.gran, els: l.els, req: { mw: 0, dirs: ['I'] }, yi: 3, metric: 'status' }), w)) - 1) < 1e-6, k); });
test('plekken in de buurt hebben ruimte en staan op afstand', () => { const c = catFor(2), d = { gran: 'os', els: c.els, req: vraag(2), yi: 0, cat: c }, u = grid.computeUnits({ ...d, metric: 'status' }), l = grid.nearby(d, { hex: 5000, x: hex.x[5000], y: hex.y[5000] }, u, 5); assert.equal(l.length, 5); l.forEach((p, i) => { assert.ok(p.s <= 1 && p.max >= 2 && p.u !== hex.os[5000]); if (i) assert.ok(p.km >= l[i - 1].km); }); });
test('uitbreidingen hebben een jaar en een plek', () => { assert.ok(grid.projects.length > 400); for (const p of grid.projects) assert.ok(p.year >= YEARS[0] && p.year <= 2035 && Number.isFinite(p.x + p.y) && grid.info(p.k, p.i).name && CHAIN[p.k]); });
