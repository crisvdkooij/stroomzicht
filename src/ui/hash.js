// hash.js — de keuzes in het adres, met alleen letters, cijfers en streepjes: #bedrijf-w2000-odag-y2031-h4821
import { VIEWS, HOME, OWNS, TECH, AUD, PW, METRICS, VIEW_METRICS } from './text.js';
import { CATS } from '../model/grid.js';

// een bewaarde plek is één getal: de buurcel, met daarboven het gebied als dat uit een volledige postcode komt
const M = 1e5;
export const plekCode = sel => sel.hex + (sel.geb != null ? (sel.geb + 1) * M : 0);
export const plek = c => c >= M ? { hex: c % M, geb: Math.floor(c / M) - 1 } : { hex: c };
export const goedePlek = (c, geo) => Number.isInteger(c) && c >= 0 && c % M < geo.hex.n && c / M < geo.gebied.length + 1;

export function toHash(s) {
  const o = [s.view], v = s.view, kw = mw => Math.round(mw * 1000), std = VIEWS[v];
  if (v === 'thuis') { if (s.home !== 'warmtepomp') o.push('k' + s.home); if (s.zwaar) o.push('z1'); }
  if (v === 'bedrijf') { if (s.power !== 2) o.push('w' + kw(s.power)); if (s.own !== 'dag') o.push('o' + s.own); }
  if (v === 'opwek') { if (s.tech !== 'zon') o.push('t' + s.tech); if (s.gen !== 15) o.push('w' + kw(s.gen)); if (s.batt === 'net') o.push('b1'); }
  if (v === 'regio') { if (s.aud !== 'woningen') o.push('a' + s.aud); if (s.gem != null) o.push('g' + s.gem); }
  if (v === 'expert' && s.cat !== 'ms') o.push('c' + s.cat);
  if (v !== 'thuis' && v !== 'opwek' && s.dir === 'I') o.push('ri');
  if (s.level !== std.level) o.push('n' + s.level); if (s.metric !== std.metric && VIEW_METRICS[v].includes(s.metric)) o.push('m' + s.metric); if (s.metric === 'belasting' && s.hour >= 0) o.push('u' + s.hour);
  if (s.year !== 2026) o.push('y' + s.year); if (s.sel) { o.push('h' + s.sel.hex); if (s.sel.geb != null) o.push('e' + s.sel.geb); }
  const c = s.sc; if (c.groei !== 1 || c.vertraging || c.flex) o.push(`s${Math.round(c.groei * 10)}x${c.vertraging}x${Math.round(c.flex * 100)}`);
  if (s.saved.length > 1) for (const h of s.saved) o.push('p' + h);
  return o.join('-');
}

// Alles wat van buiten komt wordt hier gecontroleerd; onbekende stukjes vallen weg.
export function fromHash(h, { geo }) {
  const [v, ...t] = String(h || '').split('-'); if (!v) return { view: 'bedrijf' }; if (!Object.hasOwn(VIEWS, v)) return null;
  const o = { view: v, level: VIEWS[v].level, metric: VIEWS[v].metric, hour: -1, year: 2026, sel: null, gem: null, sc: {}, dir: 'A', saved: [] }, has = (l, k) => Object.hasOwn(l, k);
  if (v === 'thuis') Object.assign(o, { home: 'warmtepomp', zwaar: false }); if (v === 'bedrijf') Object.assign(o, { power: 2, own: 'dag' }); if (v === 'opwek') Object.assign(o, { tech: 'zon', gen: 15, batt: 'vrij' }); if (v === 'regio') o.aud = 'woningen'; if (v === 'expert') o.cat = 'ms';
  for (const x of t) {
    const k = x[0], a = x.slice(1), n = /^\d+$/.test(a) ? +a : NaN;
    if (k === 'k' && has(HOME, a)) o.home = a; else if (k === 'z') o.zwaar = a === '1'; else if (k === 'o' && has(OWNS, a)) o.own = a; else if (k === 't' && has(TECH, a)) o.tech = a; else if (k === 'b') o.batt = a === '1' ? 'net' : 'vrij'; else if (k === 'a' && has(AUD, a)) o.aud = a;
    else if (k === 'w' && n > 0 && PW[v]) o[PW[v].key] = Math.max(PW[v].min, Math.min(PW[v].max, n / 1000));
    else if (k === 'c' && CATS.some(c => c.key === a)) o.cat = a; else if (k === 'r') o.dir = a === 'i' ? 'I' : 'A'; else if (k === 'n' && ['keten', 'hs', 'ms', 'ls'].includes(a) && !(v === 'wachtrij' && a === 'keten')) o.level = a; else if (k === 'm' && has(METRICS, a) && VIEW_METRICS[v].includes(a)) o.metric = a;
    else if (k === 'u' && n < 24) o.hour = n; else if (k === 'y' && n >= 2026 && n <= 2036) o.year = n; else if (k === 'e' && o.sel && n < geo.gebied.length) o.sel.geb = n; else if (k === 'h' && n < geo.hex.n) o.sel = { hex: n, x: geo.hex.x[n], y: geo.hex.y[n] }; else if (k === 'g' && v === 'regio' && n < geo.gemeenten.length) o.gem = n; else if (k === 'p' && goedePlek(n, geo) && o.saved.length < 4 && !o.saved.includes(n)) o.saved.push(n);
    else if (k === 's') { const m = a.match(/^(5|10|18)x([012])x(0|5|10|15)$/); if (m) o.sc = { groei: m[1] / 10, vertraging: +m[2], flex: m[3] / 100 }; }
  }
  return o;
}
