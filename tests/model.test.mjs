// Controleert de geodata, de officiële cijfers en alle rekenregels, zonder browser. Gebruik: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildGeo } from '../src/model/geo.js';
import { buildGrid, CATS, CAT_ZWAAR, CHAIN, LEVELS, NY, OWN, REGIO_MAX, YEARS, catFor } from '../src/model/grid.js';
const rd = f => JSON.parse(fs.readFileSync(new URL('../src/data/' + f, import.meta.url), 'utf8'));
const CONG = rd('congestie.json'), geo = buildGeo(rd('land.json'), rd('net.json'), CONG), grid = buildGrid(geo), { hex, os, koppel, gebied, tennet, vg } = geo;
const vraag = (mw, own = 'dag', dirs = ['A']) => ({ mw, dirs, own: { A: OWN[own], I: OWN.sun } }), kaal = (...dirs) => ({ mw: 0, dirs });
// letterlijk uit congestie_pc6.csv van december 2026: status afname, status opwek, naam van het voedingsgebied (zonder code), netbeheerder
const PC6 = [['3811AB', 1, 1, 'Amersfoort 1', 'Stedin'], ['1012 ab', 3, 0, 'Westzaanstraat', 'Liander'], ['9711AA', 0, 0, 'Groningen Bornholmstraat', 'Enexis'], ['8011AA', 3, 0, 'Zwolle Weteringkade', 'Enexis'],
  ['6211AA', 0, 0, 'Limmel', 'Enexis'], ['4531AA', 1, 0, 'Terneuzen Zuid', 'Stedin'], ['7551AA', 3, 0, 'Hengelo Weideweg', 'Enexis']];
const som = a => a.reduce((x, y) => x + y, 0), basis = () => grid.setScenario({ groei: 1, vertraging: 0, flex: 0 }), G = f => gebied.forEach((g, i) => f(g, i, grid.chain('gebied', i)));

test('geodata is compleet', () => {
  assert.equal(geo.gemeenten.length, 342); assert.equal(geo.provs.length, 12); assert.equal(koppel.length, 33); assert.equal(os.length, 280);
  assert.ok(som(hex.adr) > 9.9e6 && som(hex.adr) < 10.2e6); assert.ok(geo.pc4.size > 4000);
  for (let i = 0; i < hex.n; i++) { assert.ok(gebied[hex.gebied[i]] && geo.gemeenten[hex.gem[i]] && geo.places[hex.place[i]]); assert.equal(geo.hexAt(hex.x[i], hex.y[i]), i); }
  for (const g of geo.gemeenten) assert.ok(g.hexes.length && g.op, g.name + ' heeft cellen en een netbeheerder');
  assert.ok(!geo.places.some(p => /[;/]/.test(p.name)), 'geen dubbele namen');
});
test('bekende plekken liggen goed', () => {
  const op = (lon, lat) => geo.gemeenten[hex.gem[geo.hexAt(...geo.project(lon, lat))]].name;
  assert.equal(op(5.3878, 52.1561), 'Amersfoort'); assert.equal(op(6.0919, 52.5125), 'Zwolle'); assert.equal(op(5.6909, 50.8514), 'Maastricht'); assert.equal(op(6.5665, 53.2194), 'Groningen');
  assert.equal(geo.gemeenten[hex.gem[geo.pc4.get(1012)]].name, 'Amsterdam'); assert.equal(geo.gemeenten[hex.gem[geo.pc4.get(9711)]].name, 'Groningen');
  const nb = n => geo.gemeenten.find(g => g.name === n).op; assert.equal(nb('Rotterdam'), 'Stedin'); assert.equal(nb('Amsterdam'), 'Liander'); assert.equal(nb('Eindhoven'), 'Enexis');
});
test('elk onderstation heeft een route naar zijn koppelstation, elk gebied een onderstation', () => {
  for (const s of os) { const r = geo.route(s.id), k = koppel[s.ks], n = r.pts.length; assert.ok(n >= 4 && Number.isFinite(r.km) && r.km < 180, s.name + ' ' + r.km); assert.deepEqual([r.pts[0], r.pts[1], r.pts[n - 2], r.pts[n - 1]], [s.x, s.y, k.x, k.y]); }
  for (let h = 0; h < hex.n; h += 7) assert.ok(geo.stationVan(gebied[hex.gebied[h]], h).name);
});

/* ---------- officiële cijfers ---------- */
test('volledige postcodes geven het gebied en de status uit de bron', () => {
  for (const [pc, A, I, naam, rnb] of PC6) { const p = geo.pc6(pc); assert.ok(p, pc); const g = gebied[p.gebied], t = tennet[g.tennet]; assert.deepEqual([Math.max(g.kA, 0), Math.max(g.kI, 0), g.name, g.rnb], [A, I, naam, rnb], pc); assert.ok(t.name && t.nameI); }
  for (const x of ['0000AA', '1012', 'abc', '9999ZZ1', '']) assert.equal(geo.pc6(x), null, x);
});
test('de officiële cijfers staan onveranderd in het model', () => {
  G((g, i) => { for (const d of ['A', 'I']) { const [C, B, W, n, jaar] = vg[g.vg][d], x = grid.info(1, i, d); assert.deepEqual([x.C, x.B, x.W, x.n, x.jaar], [C, B, W, n, jaar]); assert.equal(x.nu, d === 'A' ? g.kA : g.kI); assert.equal(grid.evaluate(grid.chain('gebied', i), [1], kaal(d), 0).s, x.nu); } });
  tennet.forEach((t, i) => { for (const d of ['A', 'I']) { const x = grid.info(0, i, d); assert.equal(x.C, CONG.tn[d === 'A' ? t.a : t.i][d === 'A' ? 1 : 2][0]); assert.equal(grid.evaluate(grid.chain('tennet', i), [0], kaal(d), 0).s, x.nu); } });
  for (const v of Object.values(CONG.stand)) assert.match(v, /^2026-1[12]-\d\d$/);
});
test('de landelijke wachtrij telt elk gebied één keer', () => {
  for (const [k, l] of [[1, CONG.vg], [0, CONG.tn]]) for (const [d, j] of [['A', 1], ['I', 2]]) { const t = grid.landelijk(k, [d], 0); assert.ok(Math.abs(t.mw - som(l.map(r => r[j][2]))) < 0.5, `${k}${d} ${t.mw}`); }
});
test('een tekort duurt tot het jaar dat de netbeheerder noemt, niet korter en niet langer', () => {
  G((g, i, ix) => { for (const d of ['A', 'I']) { const x = grid.info(1, i, d); if (x.nu < 2) continue; YEARS.forEach((y, yi) => { const s = grid.evaluate(ix, [1], kaal(d), yi).s; assert.equal(s, x.jaar && y >= Math.max(2027, x.jaar) ? 1 : x.nu, `${g.name} ${d} ${y}`); }); } });
});
test('met een tekort past er niets bij, behalve naar schatting buiten de piek', () => {
  G((g, i, ix) => { const c = catFor(2), r = vraag(2), kaalS = grid.evaluate(ix, c.els, kaal('A'), 0).s, s = grid.evaluate(ix, c.els, r, 0).s; if (kaalS >= 2) { assert.ok(s >= 2); assert.equal(grid.maxVan(ix, r, 0, c), 0); } else assert.ok(s >= kaalS); });
});

/* ---------- rekenregels ---------- */
test('de cijfers zijn elke keer gelijk', () => { const b = buildGrid(geo); for (const k of ['ws', 'ls']) assert.deepEqual(b.S[k].A.r, grid.S[k].A.r); });
test('meer vermogen past nooit beter', () => {
  G((g, i, ix) => { for (const own of ['dag', 'vlak', 'nacht']) for (const y of [0, 5]) { let v = 0; for (const mw of [0.3, 1, 2, 3, 8, 20]) { const s = grid.evaluate(ix, [0, 1], vraag(mw, own), y).s; assert.ok(s >= v, `${g.name} ${own} ${mw}`); v = s; } } });
});
test('buiten de piek past het minstens zo vaak als dag en nacht', () => {
  const ok = own => { let n = 0; G((g, i, ix) => { if (grid.evaluate(ix, [0, 1], vraag(15, own), 0).s <= 2) n++; }); return n; };
  assert.ok(ok('flex') >= ok('vlak')); assert.ok(ok('nacht') >= ok('dag')); assert.ok(ok('flex') > ok('dag'));
});
test('het maximum en het oordeel spreken elkaar niet tegen', () => {
  let n = 0; G((g, i, ix) => { for (const mw of [0.15, 2, 8, 20]) for (const y of [0, 4, 10]) for (const dirs of [['A'], ['I'], ['A', 'I']]) {
    const c = catFor(mw), r = vraag(mw, 'dag', dirs), max = grid.maxVan(ix, r, y, c), s = grid.evaluate(ix, c.els, r, y).s; if (max === null) { assert.ok(s <= 1); continue; } assert.ok(max <= REGIO_MAX); assert.equal(max >= mw * 0.999, s <= 1, `${g.name} ${mw} ${YEARS[y]} ${dirs}: ${max}`); n++;
  } }); assert.ok(n > 10000);
});
test('een batterij ter grootte van het tekort lost het tekort op', () => {
  let n = 0; G((g, i, ix) => { const r = vraag(2), o = grid.overflow(ix, [0, 1], r, 0), s = grid.evaluate(ix, [0, 1], r, 0).s; if (s <= 1) assert.ok(o.mw < 1e-6); else if (o) { assert.ok(o.mw > 0 && o.mw <= 2.0001 && o.mwh <= 48, g.name); n++; } else assert.equal(s, 3); }); assert.ok(n > 50);
});
test('het jaar met ruimte klopt met het oordeel van dat jaar', () => { G((g, i, ix) => { const r = vraag(2), y = grid.firstYear(ix, [0, 1], r); for (let k = 0; k < (y < 0 ? NY : y); k++) assert.ok(grid.evaluate(ix, [0, 1], r, k).s > 1); if (y >= 0) assert.ok(grid.evaluate(ix, [0, 1], r, y).s <= 1); }); });
test('een vraag mengt nooit officiële cijfers met het voorbeeld', () => { for (const l of [...CATS, CAT_ZWAAR, ...Object.values(LEVELS)]) assert.equal(new Set(l.els.map(k => CHAIN[k].echt)).size, 1); assert.ok(CAT_ZWAAR.els.every(k => CHAIN[k].echt)); });
test('scenario: uitstel maakt het krapper, flexibiliteit ruimer, en basis is weer basis', () => {
  const vol = () => { const s = grid.distribution(grid.computeUnits({ gran: 'gebied', els: CATS[2].els, req: vraag(2), yi: 6, metric: 'status' }), 'opp'); return s[2] + s[3]; }; basis(); const b = vol();
  grid.setScenario({ groei: 1.8 }); assert.ok(vol() >= b); basis(); grid.setScenario({ vertraging: 2 }); assert.ok(vol() > b); basis(); grid.setScenario({ flex: 0.15 }); assert.ok(vol() < b); basis(); assert.equal(vol(), b);
});
test('aandelen tellen op tot een', () => { for (const [k, l] of Object.entries(LEVELS)) for (const w of ['adr', 'opp']) assert.ok(Math.abs(som(grid.distribution(grid.computeUnits({ gran: l.gran, els: l.els, req: kaal('I'), yi: 3, metric: 'status' }), w)) - 1) < 1e-6, k); });
test('plekken in de buurt hebben ruimte en staan op afstand', () => {
  const c = catFor(2), d = { gran: 'gebied', els: c.els, req: vraag(2), yi: 0, cat: c }, u = grid.computeUnits({ ...d, metric: 'status' }), l = grid.nearby(d, { hex: 5000, x: hex.x[5000], y: hex.y[5000] }, u, 5); assert.equal(l.length, 5);
  l.forEach((p, i) => { assert.ok(p.s <= 1 && (p.max === null || p.max >= 1.998) && p.u !== hex.gebied[5000]); if (i) assert.ok(p.km >= l[i - 1].km); });
});
test('uitbreidingen hebben een naam, een jaar en meestal een plek', () => {
  assert.equal(grid.projects.length, CONG.pl.length); let zonder = 0; for (const p of grid.projects) { assert.ok(p.naam && p.year >= YEARS[0] && p.year < 2060 && CHAIN[p.k].echt); if (!Number.isFinite(p.x + p.y)) zonder++; } assert.ok(zonder < 25, String(zonder));
});
