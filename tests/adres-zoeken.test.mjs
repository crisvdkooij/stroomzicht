import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildGeo } from '../src/model/geo.js';
import { toHash, fromHash } from '../src/ui/hash.js';
import { buildIndex, zoek } from '../src/ui/search.js';
import { fmtMW, fmtMWh } from '../src/ui/text.js';
const rd = f => JSON.parse(fs.readFileSync(new URL('../src/data/' + f, import.meta.url), 'utf8'));
const geo = buildGeo(rd('land.json'), rd('net.json')), ix = buildIndex(geo), nb = s => s.replace(/\u00a0/g, ' ');
const std = { view: 'bedrijf', year: 2026, level: 'keten', metric: 'status', hour: -1, home: 'warmtepomp', zwaar: false, dir: 'A', power: 2, own: 'dag', tech: 'zon', gen: 15, batt: 'vrij', aud: 'woningen', cat: 'ms', sel: null, gem: null, saved: [], sc: { groei: 1, vertraging: 0, flex: 0 } };

test('adres heen en terug', () => {
  for (const o of [{}, { power: 0.15, own: 'winkel', dir: 'I', year: 2031, sel: { hex: 4821 } }, { view: 'thuis', home: 'zon', zwaar: true }, { view: 'opwek', tech: 'batterij', gen: 37, batt: 'net', metric: 'max' }, { view: 'regio', aud: 'industrie', gem: 12, metric: 'wachtrij' }, { view: 'expert', level: 'ls', cat: 'ehs', metric: 'belasting', hour: 0 }, { sc: { groei: 1.8, vertraging: 2, flex: 0.15 }, saved: [3, 99] }]) {
    const s = { ...std, ...(o.view === 'expert' ? { level: 'hs' } : {}), ...o }, h = toHash(s), r = fromHash(h, { geo }); assert.match(h, /^[a-z0-9-]+$/i); assert.equal(toHash({ ...std, ...r, sc: { ...std.sc, ...r.sc } }), h);
    for (const k of Object.keys(o)) if (k === 'sel') assert.equal(r.sel.hex, o.sel.hex); else if (k !== 'sc') assert.deepEqual(r[k], o[k], k);
  }
});
test('een kaal adres werkt, onzin valt weg', () => {
  assert.equal(fromHash('regio', { geo }).view, 'regio'); assert.equal(fromHash('', { geo }).view, 'bedrijf'); assert.equal(fromHash('constructor', { geo }), null); assert.equal(fromHash('<script>', { geo }), null);
  const r = fromHash('bedrijf-h999999-y1999-ohack-w0-mconstructor-s9x9x9-p99999999-g3', { geo }); assert.equal(r.sel, null); assert.equal(r.year, 2026); assert.equal(r.own, 'dag'); assert.equal(r.power, 2); assert.equal(r.metric, 'status'); assert.deepEqual(r.saved, []); assert.equal(r.gem, null);
});
test('zoeken', () => {
  const een = q => (zoek(ix, geo, q)[0] || {}).naam;
  assert.equal(een('zwolle'), 'Zwolle'); assert.equal(een('Den Haag'), 'Den Haag'); assert.equal(een('den bosch'), 'Den Bosch'); assert.equal(een('súdwest'), 'Súdwest-Fryslân'); assert.equal(een("'s-hertogenbosch"), "'s-Hertogenbosch"); assert.ok(een('sgraven').startsWith("'s-Graven")); assert.equal(een('1012ab'), '1012'); assert.equal(een('0000'), undefined); assert.equal(een('zz'), undefined);
  assert.ok(zoek(ix, geo, 'dodewaard').some(r => r.soort === 'station'));
});
test('getallen', () => { assert.equal(nb(fmtMW(0.15)), '150 kW'); assert.equal(nb(fmtMW(2)), '2,0 MW'); assert.equal(nb(fmtMW(1234)), '1.234 MW'); assert.equal(nb(fmtMWh(0.4)), '400 kWh'); });
