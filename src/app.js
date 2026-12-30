// app.js — houdt de keuzes bij en laat kaart, tijdbalk en panelen daarop reageren.
import LAND from './data/land.json';
import NET from './data/net.json';
import CONG from './data/congestie.json';
import { buildGeo } from './model/geo.js';
import { buildGrid, YEARS, OWN, CATS, CHAIN, LEVELS, CAT_ZWAAR, REGIO_MAX, catFor } from './model/grid.js';
import { buildWachtrij } from './model/wachtrij.js';
import { createMap } from './map.js';
import * as T from './ui/text.js';
import { createPanels } from './ui/panels.js';
import { statusBar, chip, chips, seg, field } from './ui/charts.js';
import { createSearch } from './ui/search.js';
import { createSheet } from './ui/sheet.js';
import { toHash, fromHash, plek, plekCode, goedePlek } from './ui/hash.js';
const { $, $$, esc, nf, fmtMW, pct, cap1, uur, icon, VIEWS, HOME, OWNS, PRESETS, TECH, AUD, PW, RUNGS, METRICS, VIEW_METRICS, LAYERS, GRANW, DIRW, GROEI, statusLabels } = T;

const geo = buildGeo(LAND, NET, CONG), grid = buildGrid(geo), wr = buildWachtrij(geo, grid), { hex, gemeenten, gebied, tennet, vg } = geo;
const BASIS = { groei: 1, vertraging: 0, flex: 0 };
const state = {
  view: 'bedrijf', year: 2026, level: 'keten', metric: 'status', hour: -1, hide: new Set(), layers: { ...VIEWS.bedrijf.layers }, patterns: false,
  home: 'warmtepomp', zwaar: false, dir: 'A', power: 2, own: 'dag', tech: 'zon', gen: 15, batt: 'vrij', aud: 'woningen', cat: 'ms',
  sel: null, gem: null, saved: [], sc: { ...BASIS }, gemBy: 'gem', gemQ: '', gemSort: 's', listN: 20, sort: { k: 'r', d: -1 }, rijSort: { k: 'mw', d: -1 }, rijQ: '', tab: 'vraag', lad: null, wat: null,
};
const cur = { d: null, units: null, bins: null, cache: new Map(), statusUnits: () => cur.unitsAt(cur.d.yi),
  unitsAt: yi => { let u = cur.cache.get(yi); if (!u) { const d = cur.d; cur.cache.set(yi, u = grid.computeUnits({ gran: d.gran, els: d.els, req: d.req, yi, metric: 'status' })); } return u; } };
const panels = createPanels({ geo, grid, state, cur, wr });
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const small = matchMedia('(max-width: 1099px)');
const store = { get() { try { return JSON.parse(localStorage.getItem('stroomzicht2')) || {}; } catch { return {}; } }, set() { try { localStorage.setItem('stroomzicht2', JSON.stringify({ saved: state.saved, patterns: state.patterns })); } catch { /* zonder opslag werkt alles gewoon */ } } };

/* ---------- van keuzes naar een rekenvraag ---------- */
const kan = (m, els, keten, echt) => m === 'knelpunt' ? els.length > 1 : m === 'max' ? keten && echt : m === 'wachtrij' || m === 'aantal' ? echt : true;
function derive() {
  const v = state.view, own = { A: OWN.vlak, I: OWN.sun }; let mw = 0, dir = state.dir, klein = false, zwaar = false, cat;
  if (v === 'thuis') { const o = HOME[state.home]; mw = o.mw; dir = o.dir; own[dir] = OWN[o.own]; klein = true; zwaar = state.zwaar; }
  else if (v === 'bedrijf') { mw = state.power; own.A = OWN[state.own]; }
  else if (v === 'opwek') { mw = state.gen; dir = state.tech === 'batterij' ? 'B' : 'I'; own.I = OWN[state.tech === 'wind' ? 'wind' : 'sun']; if (dir === 'B') { const n = state.batt === 'net'; own.A = n ? OWN.laden : OWN.vlak; own.I = n ? OWN.ontladen : OWN.vlak; } }
  else if (v === 'regio') { const a = AUD[state.aud]; mw = a.mw; own.A = OWN[a.own]; }
  cat = zwaar ? CAT_ZWAAR : v === 'expert' ? T.catByKey(state.cat) : v === 'wachtrij' ? T.catByKey(state.level === 'hs' ? 'hs' : 'os') : catFor(mw);
  // per buurt bestaat er geen gemelde wachtrij: de kaart verdeelt dan het cijfer van het voedingsgebied, als voorbeeld
  const buurt = v === 'wachtrij' && state.level === 'ls', keten = state.level === 'keten', lv = keten ? cat : buurt ? { els: [1], gran: 'hex' } : LEVELS[state.level], dirs = dir === 'B' ? ['A', 'I'] : [dir];
  if (!keten) { klein = false; zwaar = false; }
  const wil = keten && v !== 'expert' ? mw : 0, req = { mw: zwaar ? 0 : wil, dirs, own };      // thuis zwaarder: de status van de netbeheerder beslist, niet de paar kilowatt
  const echt = !buurt && lv.els.some(k => CHAIN[k].echt), metric = VIEW_METRICS[v].includes(state.metric) && kan(state.metric, lv.els, keten, echt || buurt) ? state.metric : 'status';
  return { view: v, buurt, mw, wil, dir, cat, keten, klein, zwaar, echt, bron: echt ? 'Officiële cijfers' : 'Voorbeeldcijfers', els: lv.els, gran: lv.gran, yi: state.year - YEARS[0], req, metric, hour: metric === 'belasting' && state.hour >= 0 ? state.hour : null,
    weight: klein || state.level === 'ls' && !buurt || (v === 'regio' && state.aud === 'woningen' && keten) ? 'adr' : 'opp',
    withOwn: w => ({ ...req, own: { ...own, A: OWN[w] } }), battNet: () => ({ ...req, own: { A: OWN.laden, I: OWN.ontladen } }) };
}

/* ---------- waarden naar kleuren ---------- */
const NSTEP = { hex: [2, 3, 5, 10], gebied: [10, 25, 50, 100], tennet: [2, 5, 10, 20] }, QSTEP = { hex: [0.25, 0.5, 1, 3], gebied: [10, 25, 50, 100], tennet: [250, 500, 1000, 2000] }, MSTEP = { gebied: [1, 3, 8, 15], tennet: [50, 100, 250, 500] };
const GEEN = { label: 'Geen cijfer', v: '--geen' };          // de netbeheerder geeft voor dit gebied geen getal
const ranges = t => t.map((v, i) => i ? `${fmtMW(t[i - 1])} – ${fmtMW(v)}` : `tot ${fmtMW(v)}`).concat(`meer dan ${fmtMW(t[t.length - 1])}`);
function binning(d) {
  const st = cur.statusUnits(), rij = d.metric === 'wachtrij' || d.metric === 'aantal', u = d.metric === 'status' ? st : rij ? { n: st.n, val: wr.units(d, d.metric === 'aantal' ? 'n' : 'mw') } : grid.computeUnits({ gran: d.gran, els: d.els, req: d.req, yi: d.yi, metric: d.metric, hour: d.hour, cat: d.cat }), n = u.n, bin = new Uint8Array(n); let items, title = METRICS[d.metric], pats = null;
  const step = (t, zero) => { for (let i = 0; i < n; i++) { const v = u.val[i]; bin[i] = v < 0 ? t.length + 1 + (zero ? 1 : 0) : zero && v <= 0 ? 0 : t.filter(x => v >= x).length + (zero ? 1 : 0); } };
  if (d.metric === 'status') { bin.set(st.status); items = statusLabels(d).map((label, i) => ({ label, v: '--s' + i, icon: 's' + i })); pats = [null, null, 'dots', 'hatch']; }
  else if (d.metric === 'knelpunt') {
    const G = { hs: 1, ms: 2, ls: 3 }, col = ['--q0', '--q5', '--q3', '--q1'];
    for (let i = 0; i < n; i++) bin[i] = st.status[i] < 2 ? 0 : G[CHAIN[st.bott[i]].group];
    items = ['Geen knelpunt', ...RUNGS.map(r => r.name)].map((label, i) => ({ label, v: col[i] })).filter((_, i) => !i || d.els.some(k => G[CHAIN[k].group] === i)); title = 'Knelpunt zit in';
    const idx = items.map(it => col.indexOf(it.v)); for (let i = 0; i < n; i++) bin[i] = idx.indexOf(bin[i]);
  } else if (d.metric === 'jaar') {
    for (let i = 0; i < n; i++) { const y = u.val[i]; bin[i] = y < 0 ? 5 : y === d.yi ? 0 : y <= 3 ? 1 : y <= 6 ? 2 : y <= 8 ? 3 : 4; }
    items = [d.yi ? `Ruimte in ${state.year}` : 'Nu al ruimte', '2027–2029', '2030–2032', '2033–2034', '2035–2036', 'Later of onbekend'].map((label, i) => ({ label, v: '--q' + i })); title = 'Ruimte vanaf';
  } else if (rij) {
    const mw = d.metric === 'wachtrij', t = (mw ? QSTEP : NSTEP)[d.gran]; step(t, true); title = mw ? 'Wachtrij' : 'Aanvragen in de wachtrij';
    items = ['Geen wachtrij', ...(mw ? ranges(t) : t.map((v, i) => { const a = i ? t[i - 1] : 1; return a === v - 1 ? String(a) : `${a} – ${v - 1}`; }).concat(`${t[3]} of meer`))].map((label, i) => ({ label, v: '--q' + i })); if (bin.includes(6)) items.push({ label: 'Niet gemeld', v: '--geen' });
  }
  else if (d.metric === 'max') { const t = MSTEP[d.gran], rs = ranges(t); if (d.gran === 'gebied') rs[4] = '15 – 20\u00a0MW of meer'; step(t, true); items = [...['Niets', ...rs].map((label, i) => ({ label, v: '--q' + i })), GEEN]; title = 'Past hooguit'; }
  else { step([0.5, 0.7, 0.85, 1.0001]); items = [...['tot 50%', '50 – 70%', '70 – 85%', '85 – 100%', 'boven 100%'].map((label, i) => ({ label, v: '--q' + (i + 1) })), ...(d.echt ? [GEEN] : [])]; title = d.hour == null ? 'Bezet op de piek' : `Bezet om ${uur(d.hour)}`; }
  const share = new Float64Array(items.length), map = grid.unitOfHex[d.gran], w = d.weight === 'adr' ? hex.adr : hex.opp; let tot = 0;
  for (let i = 0; i < hex.n; i++) { share[bin[map(i)]] += w[i]; tot += w[i]; }
  items.forEach((it, i) => { it.share = share[i] / tot; });
  return { u, bin, items, title, pats };
}

/* ---------- kaart ---------- */
const map = createMap($('#stage'), geo, grid, { onClick: p => { if (p) pick(p); else unselect(); }, onHover: hover, onZoom: zoomed });
function titel(d) {
  if (d.view === 'wachtrij') return `Wachtrij voor ${DIRW[d.dir]}`;
  if (!d.keten) return `${RUNGS.find(r => r.k === state.level).name}, ${DIRW[d.dir]}`;
  if (d.view === 'thuis') return `Kan ${HOME[state.home].een}${d.zwaar ? ' met zwaardere aansluiting' : ''}?`.replace('Kan zonnepanelen', 'Kunnen zonnepanelen');
  if (d.view === 'opwek') return `${TECH[state.tech][0]} van ${fmtMW(d.mw)}`;
  if (d.view === 'regio') return cap1(AUD[state.aud].een) + (d.dir === 'I' ? ', invoeding' : '');
  if (d.view === 'expert') return `Keten tot ${d.cat.punt}, ${DIRW[d.dir]}`;
  return `${fmtMW(d.mw)} ${DIRW[d.dir]}`;
}
const legSub = d => `${state.year}, ${d.view === 'wachtrij' && d.echt ? `${d.els[0] ? 'regionaal net' : 'TenneT'}, ` : ''}${GRANW[d.gran]}${d.echt ? '' : ', voorbeeld'}`;
// één bol per voedingsgebied, of per gebied van TenneT als alleen de hoogspanning telt
const bollen = (() => {
  const perVg = vg.filter(v => v.hexes.length).map(v => ({ x: v.x, y: v.y, k: 1, i: gebied.findIndex(g => g.vg === v.id) })), perT = {};
  for (const d of ['a', 'i']) { const m = new Map(); for (const t of tennet) { const l = m.get(t[d]); if (!l || l.hexes.length < t.hexes.length) m.set(t[d], t); } perT[d] = [...m.values()].filter(t => t.hexes.length).map(t => { const [x, y] = grid.posOf.tennet(t.id); return { x, y, k: 0, i: t.id }; }); }
  return d => { const fijn = d.els.includes(1), l = (fijn ? perVg : perT[d.req.dirs[0] === 'I' ? 'i' : 'a']).map(p => ({ ...p, q: grid.queue(p.k, p.i, d.req.dirs, d.yi) })).filter(p => p.q > 0); return l.map(p => ({ x: p.x, y: p.y, r: (small.matches ? 0.75 : 1) * Math.min(26, 1.5 + Math.sqrt(p.q) * (fijn ? 1.05 : 0.5)) })); };
})();
// per plek op de kaart telt de eerstvolgende uitbreiding; is alles klaar, dan de laatste
function uitbreidingen(d) {
  const m = new Map(); for (const p of grid.projects) { if (!d.els.includes(p.k) || p.x == null) continue; const q = `${Math.round(p.x)}|${Math.round(p.y)}`, o = m.get(q); if (!o || (o.year <= state.year ? p.year > o.year : p.year > state.year && p.year < o.year)) m.set(q, p); }
  return [...m.values()];
}
function drawMap() {
  const d = cur.d, b = cur.bins, L = state.layers, lvl = state.level, key = d.zwaar ? 'ms' : d.cat.key;
  const want = d.keten ? { ls: [0, 0, 1], ws: [2, 2, 2], ms: [2, 2, 2], os: [2, 2, 2], hs: [2, 2, 0], ehs: [2, 1, 0] }[key] : { hs: [2, 2, 0], ms: [0, 1, 2], ls: [0, 0, 1] }[lvl];
  map.setView({ gran: d.gran, colors: b.items.map(i => css(i.v)), bin: state.hide.size ? b.bin.map(v => state.hide.has(v) ? 255 : v) : b.bin, patterns: state.patterns ? b.pats : null,
    net: L.lines ? { ehs: want[0], hs: want[1], ms: want[2] } : { ehs: 0, hs: 0, ms: 0 }, st: L.stations ? { ks: want[0] ? 1 : 0, os: want[1] || want[2] ? (lvl === 'ms' || lvl === 'hs' ? 2 : 1) : 0 } : { ks: 0, os: 0 },
    layers: L, year: state.year, projects: L.projects ? uitbreidingen(d) : null, queue: L.queue && d.echt ? bollen(d) : null, dir: d.dir });
}
function drawMarks() {
  map.setPins(state.saved.map((c, i) => ({ h: plek(c).hex, i })).filter(p => !state.sel || state.sel.hex !== p.h).map(p => ({ x: hex.x[p.h], y: hex.y[p.h], label: String(p.i + 1), color: css('--ink') })));
  map.setGemeente(state.view === 'regio' && state.gem != null ? gemeenten[state.gem] : null); map.setSelection(state.sel);
}
function zoomed(k) {
  const el = $('#schaal'), km = [1, 2, 5, 10, 20, 50, 100].find(v => v * geo.KM * k > 44) || 100;
  if (el.dataset.km !== String(km)) { el.dataset.km = km; el.firstElementChild.textContent = km + ' km'; } el.lastElementChild.style.width = (km * geo.KM * k).toFixed(0) + 'px';
}

/* ---------- aanwijzen ---------- */
const tip = $('#tip');
function showTip(html, x, y) {
  tip.innerHTML = html; tip.hidden = false; const r = tip.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  tip.style.left = Math.max(6, Math.min(W - r.width - 6, x + 14)) + 'px'; tip.style.top = (y + 18 + r.height > H - 6 ? y - r.height - 12 : y + 18) + 'px';
}
const hideTip = () => { tip.hidden = true; };
function hover(p, x, y) {
  if (!p || !cur.d) return hideTip();
  const d = cur.d, u = grid.unitOfHex[d.gran](p.hex), st = cur.statusUnits(), s = st.status[u], b = cur.bins, it = b.items[b.bin[u]];
  const naam = (d.gran === 'tennet' ? 'TenneT-gebied ' : '') + (d.gran === 'hex' ? panels.plaatsnaam(p.hex) : panels.naamVan(d.gran, u, d)), v = b.u.val[u];
  let extra = '';
  if (d.metric === 'belasting') extra = v < 0 ? 'De netbeheerder geeft geen cijfer' : `${pct(v)} bezet`; else if (d.metric === 'max') extra = v > 0 ? `Past hooguit ${fmtMW(v)}${d.gran === 'gebied' && v >= REGIO_MAX ? ' of meer' : ''}` : v < 0 ? 'Er is ruimte, maar de netbeheerder geeft geen getal' : 'Er past nu niets bij'; else if (d.metric === 'wachtrij' || d.metric === 'aantal' || d.view === 'wachtrij') extra = panels.rij.zweef(d, u);
  else if (d.metric === 'jaar') extra = v < 0 ? 'Ruimte na 2036 of onbekend' : v === d.yi ? b.items[0].label : `Ruimte vanaf ${YEARS[v]}`; else extra = `${s >= 2 ? 'Knelpunt' : 'Krapste schakel'}: ${CHAIN[st.bott[u]].short}${st.val[u] >= 0 ? `, ${pct(st.val[u])} bezet` : ''}`;
  const kop = d.view === 'regio' && d.metric !== 'wachtrij' && d.metric !== 'aantal' ? gemeenten[hex.gem[p.hex]].name : naam;
  showTip(`<b>${esc(kop)}</b>${d.metric === 'status' || d.metric === 'knelpunt' ? `<span class="st s${s}"><i class="ico">${icon('s' + s, '')}</i>${esc(statusLabels(d)[s])}</span><br>` : `<span>${esc(b.title === 'Knelpunt zit in' ? it.label : '')}</span>`}${extra}`, x, y);
}

/* ---------- kiezen ---------- */
function select(h, o = {}) {
  state.sel = { hex: h, x: o.x ?? hex.x[h], y: o.y ?? hex.y[h], geb: o.geb, pc: o.pc }; state.tab = 'antw'; render({ marks: 1, panel: 1, top: 1 }); sheet.open('half', true);
  if (o.fly !== false) map.flyTo(state.sel.x, state.sel.y, o.k || Math.max(map.scale(), cur.d.gran === 'hex' ? 5 : 2.6));
  else if (small.matches) map.flyTo(state.sel.x, state.sel.y, map.scale(), 350);
}
function pick(p) {
  const g = hex.gem[p.hex];
  if (state.view === 'regio' && (state.gem !== g || state.sel)) { if (state.gem !== g) return openGem(g, { fly: false }); state.sel = null; return render({ marks: 1, panel: 1, top: 1 }); }
  select(p.hex, { x: p.x, y: p.y, fly: false });
}
function openGem(id, o = {}) { state.gem = id; state.sel = null; state.tab = 'antw'; render({ marks: 1, panel: 1, top: 1 }); sheet.open('half', true); if (o.fly !== false) map.fit(gemeenten[id].box); }
function unselect() { if (!state.sel && state.gem == null) return; if (state.sel) state.sel = null; else state.gem = null; render({ marks: 1, panel: 1, top: 1 }); }
const goto = (x, y) => select(geo.nearestHex(x, y), { x, y });

/* ---------- de vraag ---------- */
const toSlider = (mw, p) => Math.round(1000 * Math.log(mw / p.min) / Math.log(p.max / p.min));
const fromSlider = (v, p) => { const mw = p.min * Math.pow(p.max / p.min, v / 1000); return mw < 1 ? Math.round(mw * 100) / 100 : mw < 10 ? Math.round(mw * 10) / 10 : Math.round(mw); };
const ZONE = { ls: 'LS', ws: 'Wijkst.', ms: 'MS-net', os: 'Onderst.', hs: 'HS-net', ehs: 'EHS' };
function power(p) {
  let lo = p.min; const z = CATS.filter(c => c.max > p.min).map(c => { const hi = Math.min(c.max, p.max), w = Math.log(hi / lo); lo = hi; return `<span data-cat="${c.key}" style="flex:${w.toFixed(3)} 1 0">${ZONE[c.key]}</span>`; }).join('');
  return field('Vermogen', `<div class="pw"><input type="text" id="pwt" inputmode="decimal" autocomplete="off" aria-label="Vermogen"><select id="pwu" aria-label="Eenheid"><option value="1">MW</option><option value="0.001">kW</option></select></div>
    <input type="range" id="pw" min="0" max="1000" step="1" aria-label="Vermogen, schuif"><div class="zones" id="zones" aria-hidden="true">${z}</div><p class="conn" id="conn"></p>`);
}
function askLive() {
  const d = cur.d, sl = $('#pw'); if (!sl) return; const p = PW[state.view], t = $('#pwt'), u = $('#pwu');
  if (document.activeElement !== t) { const kw = d.mw < 1; u.value = kw ? '0.001' : '1'; t.value = nf(kw ? d.mw * 1000 : d.mw, !kw && d.mw % 1 ? 1 : 0); t.removeAttribute('aria-invalid'); }
  if (document.activeElement !== sl) sl.value = toSlider(d.mw, p); sl.style.setProperty('--v', sl.value / 10 + '%'); sl.setAttribute('aria-valuetext', fmtMW(d.mw));
  const c = catFor(d.mw); for (const el of $$('#zones span')) el.classList.toggle('on', el.dataset.cat === c.key);
  $('#conn').innerHTML = `U sluit aan op <b>${c.conn}</b>. ${c.els.length === 1 ? 'Alleen de ruimte bij TenneT telt dan mee' : 'De ruimte op het regionale net en bij TenneT telt mee'}.`;
}
function renderAsk() {
  const v = state.view, V = VIEWS[v]; let h = `<h1>${V.h}</h1><p class="lede">${V.lede}</p>`;
  const keus = (act, o, val, cls = '') => `<div class="keus ${cls}" role="group">${o.map(([k, ic, b, s]) => `<button type="button" data-act="${act}" data-v="${k}" data-fk="${act}-${k}" aria-pressed="${String(k) === String(val)}">${ic ? icon(ic) : ''}<b>${b}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
  const dir = field('Richting', seg('dir', 'Richting', [['A', 'Afname'], ['I', 'Invoeding']], state.dir));
  if (v === 'thuis') {
    h += field('Wat wilt u aansluiten?', keus('home', [['warmtepomp', 'pomp', 'Warmtepomp'], ['laadpaal', 'laad', 'Laadpaal'], ['zon', 'opwek', 'Zonnepanelen']], state.home, 'k3'));
    h += field('Uw aansluiting', keus('zwaar', [[0, '', 'Ik houd mijn aansluiting', 'Alleen het net in uw buurt telt. Voorbeeldcijfers'], [1, '', 'Zwaarder of nieuw', 'Sinds juli 2026 telt het hele net, met wachtlijst. Officiële cijfers']], state.zwaar ? 1 : 0, 'k1'));
  } else if (v === 'bedrijf') {
    h += power(PW.bedrijf) + `<div class="field">${chips('Voorbeelden', PRESETS.map(([l, mw, w]) => chip('preset', `${mw}|${w}`, l, state.dir === 'A' && Math.abs(state.power - mw) < 1e-9 && state.own === w, ` data-tip="${l}|${fmtMW(mw)}, ${OWNS[w][0].toLowerCase()}"`)).join(''), 'sm')}</div>`;
    h += dir; if (state.dir === 'A') h += field('Wanneer gebruikt u het?', `<select id="own" aria-label="Wanneer gebruikt u het?">${Object.entries(OWNS).map(([k, [a, b]]) => `<option value="${k}"${k === state.own ? ' selected' : ''}>${a} (${b})</option>`).join('')}</select>`);
  } else if (v === 'opwek') {
    h += field('Wat wilt u aansluiten?', keus('tech', [['zon', 'opwek', 'Zonnepark'], ['wind', 'wind', 'Windpark'], ['batterij', 'batt', 'Batterij']], state.tech, 'k3')) + power(PW.opwek);
    if (state.tech === 'batterij') h += field('Hoe draait de batterij?', keus('batt', [['vrij', '', 'Vrij handelen', 'Op elk uur laden en ontladen'], ['net', '', 'Meebewegen met het net', 'Laden in de dalen, leveren op de piek']], state.batt));
  } else if (v === 'regio') {
    h += field('Voor wie zoekt u ruimte?', keus('aud', Object.entries(AUD).map(([k, a]) => [k, { woningen: 'thuis', bedrijven: 'bedrijf', industrie: 'expert' }[k], a.label, cap1(a.een)]), state.aud)) + dir;
  } else if (v === 'wachtrij') {
    h += dir + field('Welk net?', keus('level', [['ms', '', 'Regionaal net', 'Per voedingsgebied. Officiële cijfers van Enexis, Liander, Stedin en andere netbeheerders'], ['hs', '', 'Hoogspanning', 'De grootste aanvragen, bij TenneT. Officiële cijfers'], ['ls', '', 'Per buurt', 'Het regionale cijfer verdeeld over buurten. Voorbeeldcijfers']], state.level, 'k1'));
    h += field('Wat kleurt de kaart?', seg('kleur', 'Wat kleurt de kaart?', [['wachtrij', 'Vermogen'], ['aantal', 'Aanvragen'], ['status', 'Status']], cur.d.metric));
    h += field('Zo leest u de cijfers', '<ul class="lees"><li><b>Vermogen</b> is wat alle aanvragen samen vragen. Niet elke aanvraag gaat uiteindelijk door.</li><li><b>Aanvragen</b> zijn unieke aanvragen. Eén groot project telt even zwaar als een klein bedrijf.</li><li>De rij is een momentopname van december 2026. Een later jaar laat zien waar die rij dan nog staat.</li></ul>');
  } else {
    h += dir + field('Aansluitpunt voor de hele keten', `<select id="cat" aria-label="Aansluitpunt">${CATS.map(c => `<option value="${c.key}"${c.key === state.cat ? ' selected' : ''}>${c.punt}, ${c.max === Infinity ? 'vanaf ' + fmtMW(c.min) : 'tot ' + fmtMW(c.max)}</option>`).join('')}</select>`);
  }
  $('#ask').innerHTML = h; askLive();
}
function renderLadder() {
  const los = state.view === 'wachtrij'; $('#ladder').hidden = los; $('#wat').hidden = los && !changed(); if (los) return;
  const d = cur.d, rel = new Set(d.cat.els.map(k => CHAIN[k].group)), at = CHAIN[d.cat.at].group, open = state.lad ?? state.view !== 'thuis';
  const mini = k => { const lv = LEVELS[k], u = grid.computeUnits({ gran: lv.gran, els: lv.els, req: { mw: 0, dirs: d.req.dirs }, yi: d.yi, metric: 'status' }), sh = grid.distribution(u, k === 'ls' ? 'adr' : 'opp'); return statusBar(sh, T.ST_SHORT[k === 'ls' ? 'voorbeeld' : 'echt'].map(s => `${RUNGS.find(r => r.k === k).name} in ${state.year}: ${s}`)); };
  $('#ladder').innerHTML = `<details class="wat lad" data-det="lad"${open ? ' open' : ''}><summary><h2>Netvlakken</h2>${icon('down')}</summary><p class="note">Kies één netvlak, of laat de zwakste schakel de kleur bepalen.</p>
    <button type="button" class="rung" data-act="level" data-v="keten" data-fk="lv-keten" aria-pressed="${d.keten}">${icon('keten')}<span><b>Hele keten</b><small>Zwakste schakel tot en met ${d.cat.punt}</small></span></button>
    ${RUNGS.map(r => `<button type="button" class="rung${d.keten && !rel.has(r.k) ? ' dim' : ''}" data-act="level" data-v="${r.k}" data-fk="lv-${r.k}" aria-pressed="${state.level === r.k}"><span class="bus bus-${r.k}"></span><span><b>${r.name}</b><span class="kv">${r.kv}</span><small>${r.sub}</small>${open ? mini(r.k) : ''}</span>${d.keten && at === r.k ? `<span class="tag">${d.view === 'thuis' ? 'uw woning' : 'aansluitpunt'}</span>` : ''}</button>${r.tf ? `<div class="tf"><span class="tfs"></span>${r.tf}</div>` : ''}`).join('')}</details>`;
}
const changed = () => Object.keys(BASIS).some(k => state.sc[k] !== BASIS[k]);
function renderWat() {
  const d = cur.d, S = state.sc, on = changed(), open = state.wat ?? (state.view === 'regio' || on); let eff = 'Verander een knop om te zien wat het uitmaakt.';
  if (on) {
    const ok = u => { const s = grid.distribution(u, d.weight); return s[0] + s[1]; }, nu = ok(cur.statusUnits());
    grid.setScenario(BASIS); const was = ok(grid.computeUnits({ gran: d.gran, els: d.els, req: d.req, yi: d.yi, metric: 'status' })); grid.setScenario(S);
    const v = Math.round(nu * 100) - Math.round(was * 100);
    eff = `In ${state.year} is er dan ruimte op <b>${pct(nu)}</b> van ${d.weight === 'adr' ? 'de adressen' : 'het land'}${v ? `, <b>${Math.abs(v)} ${Math.abs(v) === 1 ? 'procentpunt' : 'procentpunten'} ${v > 0 ? 'meer' : 'minder'}</b> dan in het basisscenario` : ', net als in het basisscenario'}.${d.yi === 0 && S.groei !== 1 ? ' Groei en uitstel werken pas door in latere jaren.' : ''} <button type="button" class="link" data-act="basis" data-fk="basis">Terug naar basis</button>`;
  }
  $('#wat').innerHTML = `<details class="wat" data-det="wat"${open ? ' open' : ''}><summary><h2>Wat als?</h2>${on ? '<span class="aan">aan</span>' : ''}${icon('down')}</summary>
    ${field('Groei van de vraag', seg('groei', 'Groei van de vraag', GROEI, S.groei))}${field('Uitbreidingen', seg('uitstel', 'Uitbreidingen', [[0, 'Op tijd'], [1, '1 jaar later'], [2, '2 jaar later']], S.vertraging))}
    ${field('Minder verbruik op de piek', seg('flex', 'Minder verbruik op de piek', [[0, 'Geen'], [0.05, '5%'], [0.1, '10%'], [0.15, '15%']], S.flex))}<p class="effect">${eff}</p></details>`;
}

/* ---------- legenda, lagen, tijd ---------- */
function renderLegend() {
  const d = cur.d, b = cur.bins, L = state.layers, M = VIEW_METRICS[d.view].filter(m => kan(m, d.els, d.keten, d.echt || d.buurt)), open = $('#leg').classList.contains('open');
  const sw = (it, i) => `<span class="sw ${it.icon || ''} ${state.patterns && b.pats && b.pats[i] || ''}" style="background-color:var(${it.v})">${it.icon ? icon(it.icon, '') : ''}</span>`;
  const keys = [];
  if (L.queue && d.echt) keys.push('bol: wachtrij'); if (L.projects && d.echt) keys.push('ruit: eerstvolgende uitbreiding'); if (L.operators) keys.push('streeplijn: grens netbeheerder'); if (L.stations) keys.push('vierkant: koppelstation', 'rondje: onderstation'); if (state.sel) keys.push('blauwe lijn: route naar het landelijke net');
  $('#leg').innerHTML = `<button type="button" class="toe" data-act="leg" data-fk="leg" aria-expanded="${open}"><span><b>${esc(titel(d))}</b><small>${d.metric === 'status' || d.view === 'wachtrij' ? legSub(d) : esc(b.title) + ', ' + state.year}</small><span class="mk">${b.items.map((it, i) => sw(it, i) + (it.icon ? `<em>${pct(it.share)}</em>` : '')).join('')}</span></span>${icon('down')}</button>
    <h2>${esc(titel(d))}</h2><p class="sub">${legSub(d)}</p><div class="in">
    ${M.length > 1 ? `<label class="kleur">Kleur <select id="metric" aria-label="Wat de kaart kleurt">${M.map(m => `<option value="${m}"${m === d.metric ? ' selected' : ''}>${METRICS[m]}</option>`).join('')}</select></label>` : ''}
    <ul>${b.items.map((it, i) => `<li><button type="button" class="lg" data-act="hide" data-v="${i}" data-fk="lg-${i}" aria-pressed="${!state.hide.has(i)}">${sw(it, i)}<span>${esc(it.label)}</span><span class="pc">${pct(it.share)}</span></button></li>`).join('')}</ul>
    <p class="foot">Deel van ${d.weight === 'adr' ? 'de adressen' : 'het land'}. Klik om een kleur te verbergen.${keys.length ? ' ' + cap1(keys.join(', ')) + '.' : ''}</p></div>`;
}
const KD = { lines: '<path d="M1 7h20" stroke-width="2.4"/>', stations: '<rect x="2" y="3.5" width="7" height="7"/><circle cx="17" cy="7" r="3"/>', projects: '<path d="m11 1.5 5.5 5.5-5.5 5.5L5.5 7z" stroke="var(--accent)"/>', queue: '<circle cx="11" cy="7" r="5.5" fill="var(--ink)" fill-opacity=".2"/>', gemeenten: '<path d="M1 10 7 4l6 5 8-6" stroke="var(--grens)" stroke-width="1.2"/>', operators: '<path d="M1 7h20" stroke="var(--accent)" stroke-dasharray="5 3" stroke-width="2.2"/>', labels: '<path d="M7 11.5 11 2l4 9.5M8.5 8h5" stroke-width="1.5"/>' };
const renderLagen = () => { $('#lagen').innerHTML = `<h3>Op de kaart</h3>${Object.entries(LAYERS).map(([k, l]) => `<label><input type="checkbox" id="l-${k}" data-layer="${k}"${state.layers[k] ? ' checked' : ''}>${l}<span class="kd"><svg viewBox="0 0 22 14">${KD[k]}</svg></span></label>`).join('')}<hr><label><input type="checkbox" id="patronen"${state.patterns ? ' checked' : ''}>Patronen bij de kleuren</label>`; };
let yearToken = 0;
function renderTijd(alles) {
  const d = cur.d, klaar = grid.projects.filter(p => p.year <= state.year && d.els.includes(p.k)).length, el = $('#jaren');
  $('#jaar').textContent = state.year; $('#jaarhint').textContent = d.yi === 0 ? 'De stand van nu' : d.view === 'wachtrij' ? 'Wat er van de rij dan nog staat' : !d.echt ? 'Prognose, voorbeeld' : `Prognose. ${nf(klaar)} ${klaar === 1 ? 'uitbreiding' : 'uitbreidingen'} klaar`;
  el.setAttribute('aria-valuenow', state.year);
  if (!el.children.length) el.innerHTML = YEARS.map(y => `<div class="jr" data-y="${y}"><span></span><small><i style="display:inline;font-style:normal">20</i>${String(y).slice(2)}</small></div>`).join('');
  $$('.jr', el).forEach((c, i) => c.classList.toggle('cur', i === d.yi));
  if (alles) {                                   // eerst het gekozen jaar, de rest zodra er tijd is
    const rij = d.view === 'wachtrij' && d.metric !== 'status' ? YEARS.map((_, y) => wr.totaal(wr.lijst(d.els[0], d.dir, y))) : null, veld = d.metric === 'aantal' ? 'n' : 'mw';
    const labels = statusLabels(d), my = ++yearToken, vul = y => {
      if (rij) { const c = el.children[y], v = rij[y][veld], deel = v / (rij[0][veld] || 1); c.firstElementChild.innerHTML = `<i style="flex:${(1 - deel).toFixed(4)} 1 0"></i><i style="flex:${deel.toFixed(4)} 1 0;background:var(--q4)"></i>`; c.dataset.tip = `${YEARS[y]}|${y ? 'Van de rij van nu wacht dan nog ' : 'In de rij: '}${veld === 'n' ? `${nf(v)} aanvragen` : panels.GW(v)}`; if (y === cur.d.yi) el.setAttribute('aria-valuetext', c.dataset.tip.replace('|', ': ')); return; }
      const sh = grid.distribution(cur.unitsAt(y), d.weight), c = el.children[y]; c.firstElementChild.innerHTML = [3, 2, 1, 0].map(i => `<i style="flex:${sh[i].toFixed(4)} 1 0;background:var(--s${i})"></i>`).join(''); c.dataset.tip = `${YEARS[y]}|${sh.map((v, i) => `${labels[i]} ${pct(v)}`).join(' · ')}`; if (y === cur.d.yi) el.setAttribute('aria-valuetext', c.dataset.tip.replace('|', ': ')); };
    vul(d.yi); let y = 0; const verder = () => { if (my !== yearToken) return; const t = performance.now(); while (y < YEARS.length && performance.now() - t < 12) { if (y !== d.yi) vul(y); y++; } if (y < YEARS.length) setTimeout(verder, 8); }; setTimeout(verder, 30);
  }
  const uur24 = d.metric === 'belasting'; $('#urenblok').hidden = !uur24; if (!uur24) return;
  const n = grid.countOf[d.gran], gem = h => { let s = 0, w = 0; for (let u = 0; u < n; u++) { const ix = grid.chain(d.gran, u); for (const k of d.els) for (const r of d.req.dirs) { const v = grid.load(k, ix[k], r, d.yi, h); if (v >= 0) { s += v; w++; } } } return w ? s / w : 0; };
  const v = Array.from({ length: 24 }, (_, h) => gem(h)), piek = gem(null), mx = Math.max(piek, ...v), ub = $('#uren');
  ub.innerHTML = [-1, ...v.keys()].map(h => { const val = h < 0 ? piek : v[h]; return `<div class="ur${h < 0 ? ' piek' : ''}${h === state.hour ? ' cur' : ''}" data-h="${h}" data-tip="${h < 0 ? 'Drukste moment' : uur(h)}|gemiddeld ${pct(val)} bezet"><i style="height:${(val / mx * 100).toFixed(1)}%"></i><small>${h < 0 ? 'piek' : h % 6 ? '' : String(h).padStart(2, '0')}</small></div>`; }).join('');
  $('#uur').textContent = state.hour < 0 ? 'Piek' : uur(state.hour); $('#uurhint').textContent = state.hour < 0 ? 'Het drukste moment' : `Gemiddeld ${pct(v[state.hour])} bezet`; ub.setAttribute('aria-valuenow', state.hour); ub.setAttribute('aria-valuetext', state.hour < 0 ? 'piek' : uur(state.hour));
}
function renderKop() {
  const d = cur.d, el = $('#kop');
  if (state.view === 'wachtrij') { el.innerHTML = panels.rij.kop(d, state.sel ? panels.analyse(state.sel, d) : null); return; }
  if (state.sel) { const a = panels.analyse(state.sel, d), l = a.labels[a.ev.s]; el.innerHTML = `<div class="kt s${a.ev.s}"><i class="ico">${icon('s' + a.ev.s, '')}</i><span><b>${esc(a.naam)}</b><small>${esc(l)}${a.fy !== d.yi ? `, ruimte ${a.fyTxt === 'onbekend' ? 'onbekend' : 'vanaf ' + a.fyTxt}` : a.op ? ` tot ${YEARS[a.tot + 1]}` : ''}</small></span></div>`; return; }
  const sh = grid.distribution(cur.statusUnits(), d.weight, state.view === 'regio' && state.gem != null ? gemeenten[state.gem].hexes : null);
  el.innerHTML = `<b>${state.view === 'regio' && state.gem != null ? esc(gemeenten[state.gem].name) + ': ruimte' : 'Ruimte'} op ${pct(sh[0] + sh[1])} van ${d.weight === 'adr' ? 'de adressen' : 'het land'}</b><small>${state.view !== 'regio' ? 'Tik op de kaart of zoek een plek' : state.gem != null ? `${cap1(AUD[state.aud].een)}, ${state.year}` : 'Tik op een gemeente voor de cijfers'}</small>`;
}
function renderPanel() {
  const d = cur.d, el = $('#panel'), key = `${state.view}|${state.sel ? plekCode(state.sel) : ''}|${state.gem}`;
  el.innerHTML = state.sel ? panels.detail(d) : state.view === 'regio' && state.gem != null ? panels.gemeente(d) : panels.overview(d);
  if (el.dataset.key !== key) { el.dataset.key = key; $('#antw').scrollTop = 0; }
}

/* ---------- alles bijwerken, één keer per beeld ---------- */
let want = null;
function render(what = { ask: 1, map: 1, panel: 1, rest: 1, marks: 1 }) { want = { ...want, ...what }; if (!want.q) { want.q = 1; requestAnimationFrame(flush); } }
let late = 0;
function flush() {
  const w = want; want = null; if (!w) return; const act = document.activeElement, fk = act && act.dataset ? act.dataset.fk : null, gq = act && (act.id === 'gemq' || act.id === 'rijq') ? act.selectionStart : null, id = act && act.tagName === 'SELECT' ? act.id : null;
  if (w.map || w.ask) { cur.d = derive(); const sig = JSON.stringify([cur.d.view, cur.d.els, cur.d.gran, cur.d.weight, cur.d.req.mw, cur.d.dir, cur.d.klein, cur.d.zwaar, cur.d.view === 'wachtrij' && [cur.d.metric, cur.d.buurt], state.own, state.tech, state.batt, state.home, state.aud, state.sc]); w.jaren = sig !== cur.sig; if (w.jaren) { cur.cache.clear(); cur.sig = sig; } cur.bins = binning(cur.d); for (const i of state.hide) if (i >= cur.bins.items.length) state.hide.delete(i); }
  else if (w.kleur) { cur.d = derive(); cur.bins = binning(cur.d); }
  if (w.view) { $$('#views button').forEach(b => { const aan = b.dataset.v === state.view; b.setAttribute('aria-pressed', aan); if (aan && small.matches) b.scrollIntoView({ inline: 'center', block: 'nearest' }); }); renderLagen(); }
  if (w.map || w.ask) $('#proto').textContent = cur.d.bron;
  if (w.ask) renderAsk(); else if (w.map) askLive();
  if (w.marks && !w.map && !w.ask && !w.lagen) renderLegend();
  if (w.map || w.ask || w.kleur || w.lagen) { drawMap(); renderLegend(); renderTijd(false); }
  if (w.marks) { drawMarks(); $('#cmpn').hidden = !state.saved.length; $('#cmpn').textContent = state.saved.length; }
  const zwaar = () => { renderTijd(w.jaren); renderLadder(); renderWat(); renderPanel(); renderKop(); refocus(); };
  clearTimeout(late); if (w.live) late = setTimeout(() => { zwaar(); save(); }, 90); else if (w.rest || w.map || w.ask) zwaar(); else if (w.panel || w.kleur) { renderPanel(); renderKop(); }
  if (state.sel && w.live) { renderPanel(); renderKop(); }
  $('#blad').dataset.tab = state.tab; for (const t of ['vraag', 'antw']) $('#tab-' + t).setAttribute('aria-selected', state.tab === t);
  function refocus() { const el = fk ? document.querySelector(`[data-fk="${CSS.escape(fk)}"]`) : gq != null ? $('#' + act.id) : id ? $('#' + id) : null; if (el && el !== document.activeElement) { el.focus({ preventScroll: true }); if (gq != null) el.setSelectionRange(gq, gq); } }
  refocus(); if (!w.live) save();
}
const beeld = () => ({ ...state, klaar: 1 });
const isDefaultHash = () => toHash(beeld());
let lastHash = '';
function save() { const h = isDefaultHash(); if (h !== lastHash) { lastHash = h; try { history.replaceState(null, '', '#' + h); } catch { /* in een ingesloten venster mag dit soms niet */ } } }
function setYear(y, o = {}) { y = Math.max(YEARS[0], Math.min(YEARS[YEARS.length - 1], y)); if (y === state.year) return; state.year = y; if (!o.play) stop(); render({ map: 1, rest: 1, panel: 1 }); }
function setView(v) { if (!VIEWS[v] || v === state.view) return; stop(); Object.assign(state, { view: v, level: VIEWS[v].level, metric: VIEWS[v].metric, hour: -1, layers: { ...VIEWS[v].layers }, listN: 20, lad: null, wat: null, tab: state.sel ? state.tab : 'vraag' }); state.hide.clear(); $('#vraag').scrollTop = 0; render({ view: 1, ask: 1, map: 1, panel: 1, rest: 1, marks: 1 }); }

/* ---------- afspelen ---------- */
let timer = null, playing = null;
function stop() { clearInterval(timer); timer = playing = null; for (const [i, l] of [['play', 'Speel de jaren af'], ['hplay', 'Speel de dag af']]) { $(`#${i} use`).setAttribute('href', '#i-play'); $('#' + i).setAttribute('aria-label', l); } }
function play(kind) {
  const was = playing; stop(); if (was === kind) return; playing = kind; const id = kind === 'jaar' ? 'play' : 'hplay'; $(`#${id} use`).setAttribute('href', '#i-pause'); $('#' + id).setAttribute('aria-label', 'Pauze');
  if (kind === 'jaar') { const eind = YEARS[YEARS.length - 1]; if (state.year === eind) setYear(YEARS[0], { play: 1 }); timer = setInterval(() => { if (state.year >= eind) return stop(); setYear(state.year + 1, { play: 1 }); }, 1100); }
  else timer = setInterval(() => { state.hour = (state.hour + 1) % 24; render({ map: 1, rest: 1 }); }, 650);
}

/* ---------- vensters ---------- */
const dlg = $('#dlg'); let dlgKind = '';
function openDlg(kind, titelTxt, html) { dlgKind = kind; $('#dlgt').textContent = titelTxt; $('#dlgb').innerHTML = html; if (!dlg.open) dlg.showModal(); $('#dlgb').scrollTop = 0; }
const openCmp = () => openDlg('cmp', 'Plekken vergelijken', panels.compare(cur.d));
function link() { const los = window.self === window.top && /^https?:/.test(location.protocol); return (los ? location.origin + location.pathname : T.PAGES) + '#' + isDefaultHash(); }
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('op'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('op'), 2200); }
async function copy(txt, ok) {
  try { await navigator.clipboard.writeText(txt); toast(ok); }
  catch { const a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;opacity:0'; (dlg.open ? dlg : document.body).append(a); a.select(); let g = false; try { g = document.execCommand('copy'); } catch { /* dan niet */ } a.remove(); toast(g ? ok : 'Kopiëren lukt hier niet'); }
}

/* ---------- knoppen ---------- */
const ACT = {
  view: v => setView(v), over: () => openDlg('over', 'Over de data', panels.about()), vergelijk: openCmp, dicht: () => dlg.close(),
  deel: () => { openDlg('deel', 'Deel deze kaart', `<p>Deze link opent dezelfde vraag, plek en hetzelfde jaar.</p><div class="linkveld"><input id="linkje" readonly aria-label="Link" value="${esc(link())}"><button type="button" class="btn prim" data-act="kopieer">${icon('copy')}Kopieer</button></div>`); $('#linkje').select(); },
  kopieer: () => copy($('#linkje').value, 'Link gekopieerd'),
  zoek: () => { $('.top').classList.add('zoekt'); sizes(); $('#q').focus(); }, hier: () => navigator.geolocation.getCurrentPosition(p => { const [x, y] = geo.project(p.coords.longitude, p.coords.latitude), h = geo.hexAt(x, y); if (h < 0) toast('U bent buiten Nederland'); else select(h, { x, y }); }, () => toast('Locatie is niet beschikbaar')),
  zoom: v => map.zoomBy(+v), heel: () => map.reset(), lagen: () => { const p = $('#lagen'); p.hidden = !p.hidden; $('#lagenbtn').setAttribute('aria-expanded', !p.hidden); },
  leg: () => { const l = $('#leg').classList.toggle('open'); $('#leg .toe').setAttribute('aria-expanded', l); },
  play: () => play('jaar'), hplay: () => play('uur'), year: v => setYear(+v), tab: v => { state.tab = v; render({ q0: 1 }); sheet.open('half', true); },
  home: v => { state.home = v; render(); }, zwaar: v => { state.zwaar = v === '1'; render(); }, dir: v => { state.dir = v; render(); }, tech: v => { state.tech = v; render(); }, batt: v => { state.batt = v; render(); }, aud: v => { state.aud = v; render(); },
  own: v => { state.own = v; render(); }, preset: v => { const [mw, w] = v.split('|'); state.power = +mw; state.own = w; state.dir = 'A'; render(); },
  level: v => { state.level = v; state.listN = 20; state.hide.clear(); render(); }, hide: v => { const i = +v; if (state.hide.has(i)) state.hide.delete(i); else state.hide.add(i); render({ lagen: 1 }); },
  groei: v => scen({ groei: +v }), uitstel: v => scen({ vertraging: +v }), flex: v => scen({ flex: +v }), basis: () => scen(BASIS),
  unsel: () => { state.sel = null; render({ marks: 1, panel: 1, top: 1 }); }, ungem: () => { state.gem = null; render({ marks: 1, panel: 1, top: 1 }); map.reset(); }, gem: v => openGem(+v), prov: v => { const b = [Infinity, Infinity, -Infinity, -Infinity]; gemeenten.filter(g => g.prov === v).forEach(g => { b[0] = Math.min(b[0], g.box[0]); b[1] = Math.min(b[1], g.box[1]); b[2] = Math.max(b[2], g.box[2]); b[3] = Math.max(b[3], g.box[3]); }); map.fit(b); },
  goto: (_, el) => { const x = +el.dataset.x, y = +el.dataset.y, h = geo.nearestHex(x, y), g = el.dataset.geb; select(h, { x, y, geb: g && +g !== hex.gebied[h] ? +g : undefined }); },
  // naar een van de vier wachtrijen: hoogspanning of regionaal, afname of invoeding
  rij: v => { const [level, dir] = v.split('|'); if (state.view !== 'wachtrij') setView('wachtrij'); Object.assign(state, { level, dir, listN: 20 }); state.hide.clear(); render(); },
  kleur: v => { state.metric = v; state.hide.clear(); render(); }, copyrij: () => copy(panels.rij.kopie(), 'Alle rijen gekopieerd, plak ze in een spreadsheet'), rijsort: v => { const s = state.rijSort; state.rijSort = { k: v, d: s.k === v ? -s.d : v === 'naam' || v === 'jaar' ? 1 : -1 }; render({ panel: 1 }); },
  save: () => { const h = plekCode(state.sel), i = state.saved.indexOf(h); if (i >= 0) { state.saved.splice(i, 1); toast('Uit de vergelijking gehaald'); } else if (state.saved.length >= 4) return toast('U kunt vier plekken bewaren'); else { state.saved.push(h); toast(state.saved.length > 1 ? 'Bewaard. Klik op Vergelijk' : 'Bewaard. Kies nog een plek om te vergelijken'); } store.set(); render({ marks: 1, panel: 1 }); },
  cmpdel: v => { state.saved = state.saved.filter(h => h !== +v); store.set(); render({ marks: 1, panel: 1 }); openCmp(); }, cmpgo: v => { dlg.close(); const p = plek(+v); select(p.hex, p); },
  copy: () => copy(panels.summary(cur.d, panels.analyse(state.sel, cur.d)) + '\n' + link(), 'Samenvatting gekopieerd'), copygem: () => copy(panels.gemText(cur.d), 'Cijfers gekopieerd, plak ze in een spreadsheet'),
  more: () => { state.listN += 20; render({ panel: 1 }); }, gemby: v => { state.gemBy = v; render({ panel: 1 }); }, gemsort: v => { state.gemSort = v; render({ panel: 1 }); }, sort: v => { state.sort = { k: v, d: state.sort.k === v ? -state.sort.d : v === 'n' || v === 'py' ? 1 : -1 }; render({ panel: 1 }); },
};
function scen(o) { Object.assign(state.sc, o); grid.setScenario(state.sc); render({ map: 1, rest: 1, panel: 1 }); }
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el.dataset.v, el); if (!e.target.closest('#lagen, #lagenbtn')) { $('#lagen').hidden = true; $('#lagenbtn').setAttribute('aria-expanded', 'false'); } if (e.target === dlg) dlg.close(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('tr[data-act]')) { e.preventDefault(); e.target.click(); }
  if (e.key === '/' && !e.target.matches('input, select, textarea') && !dlg.open) { e.preventDefault(); ACT.zoek(); }
  if (e.key === 'Escape' && !dlg.open && !e.defaultPrevented) { if (!$('#lagen').hidden) ACT.lagen(); else unselect(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'pw') { state[PW[state.view].key] = fromSlider(+t.value, PW[state.view]); render({ map: 1, live: 1 }); }
  else if (t.id === 'pwt') typed(false); else if (t.id === 'rijq') { state.rijQ = t.value; state.listN = 20; render({ panel: 1 }); } else if (t.id === 'gemq') { state.gemQ = t.value; state.listN = 20; render({ panel: 1 }); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'pw') { t.blur(); render(); } else if (t.id === 'pwt') typed(true); else if (t.id === 'pwu') { typed(true); }
  else if (t.id === 'own') ACT.own(t.value); else if (t.id === 'cat') { state.cat = t.value; state.level = 'keten'; render(); }
  else if (t.id === 'metric') { state.metric = t.value; state.hide.clear(); if (t.value !== 'belasting') state.hour = -1; render(state.view === 'wachtrij' ? undefined : { map: 1, rest: 1 }); }
  else if (t.dataset.layer) { state.layers[t.dataset.layer] = t.checked; render({ lagen: 1 }); } else if (t.id === 'patronen') { state.patterns = t.checked; store.set(); render({ lagen: 1 }); }
});
// getypt vermogen: "2,5" en "2.5" mogen allebei; buiten het bereik schuift het naar de rand
function typed(af) {
  const t = $('#pwt'), p = PW[state.view], v = parseFloat(t.value.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')) * +$('#pwu').value, ok = v >= p.min * 0.999 && v <= p.max * 1.001;
  t.setAttribute('aria-invalid', !ok); if (Number.isFinite(v) && v > 0 && (ok || af)) { state[p.key] = Math.max(p.min, Math.min(p.max, v)); render({ map: 1, live: 1 }); }
  if (af) { if (!ok) toast(`Kies een vermogen van ${fmtMW(p.min)} tot ${fmtMW(p.max)}`); t.blur(); render(); }
}
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.det; if (k && e.isTrusted) { const o = e.target.open; if (state[k] !== o) { const was = state[k]; state[k] = o; if (k === 'lad' && o && was !== o && !$('#ladder .bar')) renderLadder(); } } }, true);
document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const el = e.target.closest && e.target.closest('[data-tip]'); if (!el) { if (e.target.id !== 'kaart') hideTip(); return; } const [a, b] = el.dataset.tip.split('|'); showTip(`<b>${esc(a)}</b>${b ? esc(b) : ''}`, e.clientX, e.clientY); });

/* ---------- balken waar u over schuift ---------- */
function balk(el, attr, set, min, max, get) {
  let aan = false; const at = e => { const r = el.getBoundingClientRect(), c = [...el.children].findLast(k => k.getBoundingClientRect().left <= Math.max(r.left, Math.min(r.right - 1, e.clientX))); if (c) set(+c.dataset[attr]); };
  el.addEventListener('pointerdown', e => { aan = true; el.setPointerCapture(e.pointerId); at(e); }); el.addEventListener('pointermove', e => { if (aan) at(e); }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { aan = false; });
  el.addEventListener('keydown', e => { const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key], v = e.key === 'Home' ? min : e.key === 'End' ? max : s ? Math.max(min, Math.min(max, get() + s)) : null; if (v == null) return; e.preventDefault(); set(v); });
}
balk($('#jaren'), 'y', y => setYear(y), YEARS[0], YEARS[YEARS.length - 1], () => state.year);
balk($('#uren'), 'h', h => { if (h === state.hour) return; stop(); state.hour = h; render({ map: 1, rest: 1 }); }, -1, 23, () => state.hour);

/* ---------- zoeken, blad, maten ---------- */
createSearch({ geo, input: $('#q'), list: $('#qres'), onPick: r => { $('.top').classList.remove('zoekt'); sizes(); if (r.gem != null) { if (state.view === 'regio') return openGem(r.gem); const g = gemeenten[r.gem], c = geo.places.find(p => p.gem === g.id) || { x: (g.box[0] + g.box[2]) / 2, y: (g.box[1] + g.box[3]) / 2 }; return select(geo.nearestHex(c.x, c.y), c); } select(r.hex, { x: r.x, y: r.y, k: r.k, geb: r.geb, pc: r.pc }); } });
const pad = zicht => small.matches ? innerWidth >= 700 ? { l: 432, t: 0, r: 0, b: 0 } : { l: 0, r: 0, t: 56, b: Math.min(zicht, $('#app').clientHeight * 0.62) } : { l: innerWidth > 1500 ? 60 : 40, r: 0, t: 0, b: 0 };
const sheet = createSheet({ blad: $('#blad'), grip: $('#grip'), kop: $('#kop'), app: $('#app'), small, onChange: z => map.resize(pad(z)) });
const sizes = () => requestAnimationFrame(() => { $('#leg').classList.toggle('klein', small.matches || $('#stage').clientWidth < 640); sheet.place(); map.resize(pad(sheet.zicht())); });
new ResizeObserver(sizes).observe($('#stage')); small.addEventListener('change', sizes);
const theme = () => { map.setTheme(); if (cur.d) { drawMap(); drawMarks(); } };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme); new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
if (document.fonts) document.fonts.ready.then(() => map.redraw());

/* ---------- begin ---------- */
function apply(h, first) {
  const o = fromHash(h, { geo, state }); if (!o) return false; const { saved, sc, ...r } = o; if (r.view && r.view !== state.view || first) Object.assign(state, { layers: { ...VIEWS[r.view || state.view].layers } }); state.hide.clear(); Object.assign(state, r); if (sc) { state.sc = { ...BASIS, ...sc }; grid.setScenario(state.sc); } if (saved && saved.length) state.saved = saved; if (state.sel || state.gem != null) state.tab = 'antw'; return true;
}
function toon() { if (state.sel) map.flyTo(state.sel.x, state.sel.y, cur.d.gran === 'hex' ? 5 : 2.6, 0); else if (state.view === 'regio' && state.gem != null) map.fit(gemeenten[state.gem].box, 0); }
function start(data) {
  const s = store.get(); state.patterns = !!s.patterns; if (Array.isArray(s.saved)) state.saved = s.saved.filter(c => goedePlek(c, geo)).slice(0, 4);
  $('#views').innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button type="button" data-act="view" data-v="${k}" data-fk="view-${k}">${icon(k)}${v.label}</button>`).join('');
  apply(location.hash.slice(1) || (data && data.h) || '', true); map.setTheme(); cur.d = derive(); render({ view: 1, ask: 1, map: 1, panel: 1, rest: 1, marks: 1 });
  $('#leg').classList.toggle('klein', small.matches || $('#stage').clientWidth < 640);
  requestAnimationFrame(() => { if (state.sel || state.gem != null) sheet.open('half'); sheet.place(); map.resize(pad(sheet.zicht())); toon(); document.documentElement.dataset.klaar = '1'; });
}
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h === lastHash) return; if (apply(h)) { render({ view: 1, ask: 1, map: 1, panel: 1, rest: 1, marks: 1 }); requestAnimationFrame(toon); } });
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ h: isDefaultHash() }));
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
window.stroomzicht = { state, cur, geo, grid, wr, map, render };      // voor de controles in tools/ en voor nieuwsgierigen in de console
