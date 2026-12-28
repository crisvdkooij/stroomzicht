// map.js — de kaart in vier lagen: de gekleurde vlakken, water met grenzen en lijnen, stations met namen, en bovenop de selectie.
// Elke laag wordt alleen opnieuw getekend als er iets in verandert. Schuiven door de jaren raakt zo alleen de vlakken en de namen.
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import 'd3-transition';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const TAU = Math.PI * 2, MARGE = 0.14;             // het onderste canvas steekt aan elke kant iets uit, zodat slepen geen gaten geeft

export function createMap(stage, geo, grid, hooks) {
  const cvs = ['vlak', 'lijn', 'punt'].map(n => stage.querySelector('#kaart-' + n)), topCv = stage.querySelector('#kaart');
  const [vc, lc, pc] = cvs.map((c, i) => c.getContext('2d', { alpha: i > 0 })), tc = topCv.getContext('2d'), vuil = { vlak: true, lijn: true, punt: true };
  const { hex, os, koppel } = geo, R = hex.R;

  /* ---------- vaste paden, in kaarteenheden ---------- */
  const CX = [], CY = []; for (let a = 0; a < 6; a++) { const t = Math.PI / 6 + a * Math.PI / 3; CX.push(Math.cos(t) * R); CY.push(Math.sin(t) * R); }
  const addHex = (p, i) => { const x = hex.x[i], y = hex.y[i]; p.moveTo(x + CX[0], y + CY[0]); for (let k = 1; k < 6; k++) p.lineTo(x + CX[k], y + CY[k]); p.closePath(); };
  const addPts = (p, a) => { p.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]); };
  const addRing = (p, a) => { addPts(p, a); p.closePath(); };
  const lines = (l, f) => { const p = new Path2D(); for (const e of l) if (f(e)) addPts(p, e.pts); return p; };
  const landPath = new Path2D(), waterPath = new Path2D(), nbPath = new Path2D();
  for (const g of geo.gemeenten) for (const poly of g.polys) for (const r of poly) addRing(landPath, r);
  for (const poly of geo.water) for (const r of poly) addRing(waterPath, r);
  for (const poly of geo.nb) for (const r of poly) addRing(nbPath, r);
  const gemPath = lines(geo.borders, b => !b.coast), provPath = lines(geo.borders, b => b.prov), rijkPath = lines(geo.borders, b => b.coast);
  const L = geo.lines, net = {
    ehs380: lines(L.ehs, e => e.kv === 380), ehs220: lines(L.ehs, e => e.kv === 220),
    hs: lines(L.hs, e => !e.cable), hsk: lines(L.hs, e => e.cable), ms: lines(L.ms, e => !e.cable), msk: lines(L.ms, e => e.cable),
  };
  // grenzen tussen gebieden lopen langs de randen van de buurcellen
  const SIDES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]];
  const nbs = Array.from({ length: hex.n }, (_, i) => geo.sides(i));
  /* Langs kust en grens steekt het land soms buiten de cellen uit; daar loopt de kleur van de buurcel door in een extra cel.
     Cellen met dezelfde kleur worden één omtrek: dat tekent veel sneller dan duizenden losse zeshoeken. */
  const STEP = Array.from({ length: 6 }, (_, k) => [Math.cos((k + 1) * Math.PI / 3) * R * Math.sqrt(3), Math.sin((k + 1) * Math.PI / 3) * R * Math.sqrt(3)]);
  const key = (x, y) => Math.round(x) * 4096 + Math.round(y), cellen = Array.from({ length: hex.n }, (_, i) => ({ x: hex.x[i], y: hex.y[i], van: i })), opPlek = new Map(cellen.map((c, i) => [key(c.x, c.y), i]));
  for (let i = 0; i < hex.n; i++) nbs[i].forEach((j, k) => { if (j >= 0) return; const x = hex.x[i] + STEP[k][0], y = hex.y[i] + STEP[k][1], q = key(x, y); if (!opPlek.has(q)) { opPlek.set(q, cellen.length); cellen.push({ x, y, van: i }); } });
  const buur = new Int32Array(cellen.length * 6).fill(-1), hoek = new Int32Array(cellen.length * 6), HX = [], HY = [], hoekNr = new Map();
  cellen.forEach((c, i) => { for (let k = 0; k < 6; k++) {
    const j = opPlek.get(key(c.x + STEP[k][0], c.y + STEP[k][1])); if (j != null) buur[i * 6 + k] = j;
    const x = c.x + CX[k], y = c.y + CY[k], q = Math.round(x * 2) * 8192 + Math.round(y * 2); let h = hoekNr.get(q); if (h == null) { hoekNr.set(q, h = HX.length); HX.push(x); HY.push(y); } hoek[i * 6 + k] = h;
  } });
  const volgende = new Int32Array(HX.length).fill(-1), groep = new Int16Array(cellen.length);
  function omtrekken(groepVan, n) {
    for (let i = 0; i < cellen.length; i++) groep[i] = groepVan(cellen[i].van);
    const leden = Array.from({ length: n }, () => []); for (let i = 0; i < cellen.length; i++) if (groep[i] >= 0) leden[groep[i]].push(i);
    return leden.map((l, g) => {
      if (!l.length) return null; const p = new Path2D(), start = [];
      for (const i of l) for (let k = 0; k < 6; k++) { const j = buur[i * 6 + k]; if (j >= 0 && groep[j] === g) continue; const a = hoek[i * 6 + SIDES[k][0]]; volgende[a] = hoek[i * 6 + SIDES[k][1]]; start.push(a); }
      for (const a of start) { if (volgende[a] < 0) continue; p.moveTo(HX[a], HY[a]); let h = volgende[a]; volgende[a] = -1; while (h !== a && h >= 0) { p.lineTo(HX[h], HY[h]); const w = volgende[h]; volgende[h] = -1; h = w; } p.closePath(); }
      return p;
    });
  }
  // twee gebieden van dezelfde naam die alleen in kleur verschillen, krijgen geen grens
  const edgePath = {}, opPath = new Path2D(), rnb = i => geo.gebied[hex.gebied[i]].rnb, grensOm = { gebied: i => geo.gebied[hex.gebied[i]].vg, tennet: grid.unitOfHex.tennet };
  const rand = (p, i, s) => { const [a, b] = SIDES[s]; p.moveTo(hex.x[i] + CX[a], hex.y[i] + CY[a]); p.lineTo(hex.x[i] + CX[b], hex.y[i] + CY[b]); };
  for (const gran of ['gebied', 'tennet']) {
    const p = edgePath[gran] = new Path2D(), u = grensOm[gran];
    for (let i = 0; i < hex.n; i++) nbs[i].forEach((j, s) => { if (j > i && u(i) !== u(j)) rand(p, i, s); });
  }
  for (let i = 0; i < hex.n; i++) nbs[i].forEach((j, s) => { if (j > i && rnb(i) !== rnb(j)) rand(opPath, i, s); });
  function unitPath(gran, unit) {
    const p = new Path2D(), u = grid.unitOfHex[gran];
    if (gran === 'hex') { addHex(p, unit); return p; }
    for (let i = 0; i < hex.n; i++) if (u(i) === unit) nbs[i].forEach((j, s) => { if (j < 0 || u(j) !== unit) rand(p, i, s); });
    return p;
  }
  const gemOutline = g => { const p = new Path2D(); for (const poly of g.polys) for (const r of poly) addRing(p, r); return p; };
  const WIJD = [['Noordzee', 3.75, 52.75], ['Waddenzee', 5.42, 53.27], ['IJsselmeer', 5.32, 52.83], ['België', 4.75, 51.08], ['Duitsland', 7.02, 51.75]].map(([n, lon, lat]) => [n, ...geo.project(lon, lat)]);
  const DENS = 3, dens = Uint8Array.from(hex.adr, a => a < 60 ? 0 : a < 500 ? 1 : 2), DALPHA = [0.42, 0.72, 1];

  /* ---------- toestand ---------- */
  let cw = 100, ch = 100, dpr = 1, pad = { l: 0, r: 0, t: 0, b: 0 }, base = { k: 1, x: 0, y: 0 }, T = zoomIdentity, K = 1, OX = 0, OY = 0;
  let drawn = { K: 1, OX: 0, OY: 0 }, theme = null, view = null, bins = [], sel = null, gem = null, pins = [], hover = -1, hoverPath = null, selPath = null, raf = 0, idle = 0, dirty = true, oud = {}, pats = {}, flow = 0, focus = false;
  const LB = { x0: 26, y0: 36, x1: 990, y1: 1172 };

  const V = ['sea', 'land', 'land-out', 'coast', 'grens', 'cel', 'net', 'halo', 'accent', 'ink', 'ink2', 'panel', 'water-ink'];
  function setTheme() {
    const cs = getComputedStyle(document.documentElement); theme = {};
    for (const k of V) theme[k.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = cs.getPropertyValue('--' + k).trim();
    theme.font = cs.getPropertyValue('--f-disp').trim() || 'sans-serif'; pats = {}; redraw();
  }
  function pattern(kind) {
    if (pats[kind]) return pats[kind];
    const n = Math.round(7 * dpr), t = document.createElement('canvas'); t.width = t.height = n;
    const c = t.getContext('2d'); c.strokeStyle = c.fillStyle = theme.ink; c.globalAlpha = 0.6; c.lineWidth = Math.max(1, dpr * 0.9); c.beginPath();
    if (kind === 'hatch') { c.moveTo(-1, n + 1); c.lineTo(n + 1, -1); c.moveTo(-1, 1); c.lineTo(1, -1); c.moveTo(n - 1, n + 1); c.lineTo(n + 1, n - 1); c.stroke(); }
    else { c.arc(n / 2, n / 2, dpr * 0.95, 0, TAU); c.fill(); }
    return (pats[kind] = vc.createPattern(t, 'repeat'));
  }
  function setView(v) {
    const old = view; view = v;
    if (!old || old.bin !== v.bin || old.gran !== v.gran) {
      const u = grid.unitOfHex[v.gran], split = v.gran === 'hex', p = omtrekken(i => { const b = v.bin[u(i)]; return b === 255 ? -1 : b * DENS + (split ? dens[i] : 2); }, v.colors.length * DENS);
      bins = v.colors.map((_, b) => p.slice(b * DENS, (b + 1) * DENS));
      if (!old || old.gran !== v.gran) { hoverPath = null; selPath = null; } vuil.vlak = true;
    }
    const kleur = v.colors.join() + JSON.stringify(v.patterns), lijn = JSON.stringify([v.gran, v.net, v.layers.gemeenten, v.layers.operators]);
    if (kleur !== oud.kleur) vuil.vlak = true; if (lijn !== oud.lijn) vuil.lijn = true; oud = { kleur, lijn }; vuil.punt = dirty = true; schedule();
  }
  function redraw() { vuil.vlak = vuil.lijn = vuil.punt = dirty = true; schedule(); }

  /* ---------- basislaag ---------- */
  const sx = x => OX + K * x, sy = y => OY + K * y;
  function renderBase() {
    let c = vc; const v = view, mx = cw * MARGE, my = ch * MARGE, W = cw + 2 * mx, H = ch + 2 * my;
    if (drawn.K !== K || drawn.OX !== OX || drawn.OY !== OY) vuil.vlak = vuil.lijn = vuil.punt = true;
    drawn = { K, OX, OY }; for (const cv of cvs) cv.style.transform = '';
    const leeg = () => { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cvs[0].width, cvs[0].height); };
    const world = () => c.setTransform(dpr * K, 0, 0, dpr * K, dpr * (OX + mx), dpr * (OY + my)), screen = () => c.setTransform(dpr, 0, 0, dpr, dpr * mx, dpr * my);
    const vis = (x, y, m) => { const a = sx(x), b = sy(y); return a > -mx - m && a < cw + mx + m && b > -my - m && b < ch + my + m; };
    const stroke = (p, px, col, alpha = 1, dash) => { c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = px / K; c.setLineDash(dash ? dash.map(d => d / K) : []); c.stroke(p); c.setLineDash([]); c.globalAlpha = 1; };
    const N = v.net;
    if (vuil.vlak) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = theme.sea; c.fillRect(0, 0, W, H); world(); c.lineJoin = 'round'; c.lineCap = 'butt';
      c.fillStyle = theme.landOut; c.fill(nbPath);
      c.save(); c.clip(landPath);
      c.fillStyle = theme.land; c.fillRect(-100, -100, 1300, 1500);
      bins.forEach((ds, b) => ds.forEach((p, d) => {
        if (!p) return; c.fillStyle = v.colors[b]; c.globalAlpha = v.gran === 'hex' ? DALPHA[d] : 1; c.fill(p); c.globalAlpha = 1;
        if (v.patterns && v.patterns[b]) { const q = pattern(v.patterns[b]); q.setTransform(new DOMMatrix([1 / (dpr * K), 0, 0, 1 / (dpr * K), 0, 0])); c.fillStyle = q; c.fill(p); }
      }));
      c.restore();
    }

    if (vuil.lijn) {
      c = lc; leeg(); world(); c.lineJoin = 'round'; c.lineCap = 'butt'; c.save(); c.clip(landPath);
      if (v.gran !== 'hex') stroke(edgePath[v.gran], v.gran === 'gebied' ? clamp(0.7 * Math.sqrt(K), 0.7, 1.6) : 1.7, theme.cel, 0.9);
      else if (K > 2.6) stroke(edgePath.gebied, 1, theme.cel, 0.75);
      c.fillStyle = theme.sea; c.fill(waterPath);
      if (K > 1.5) stroke(waterPath, 0.6, theme.coast, 0.7);
      if (K > 1.7 || v.layers.gemeenten) stroke(gemPath, v.layers.gemeenten ? 0.9 : 0.6, theme.grens, v.layers.gemeenten ? 0.75 : 0.4);
      stroke(provPath, v.layers.gemeenten ? 1.8 : 0.9, theme.grens, 0.8, v.layers.gemeenten ? null : [4, 3]);
      if (v.layers.operators) { stroke(opPath, 4.6, theme.halo, 0.9); stroke(opPath, 2.2, theme.accent, 1, [7, 4]); }
      c.restore();
      stroke(waterPath, 0.8, theme.coast, K > 1.5 ? 0 : 0.55); stroke(rijkPath, 0.7, theme.coast, 0.5);

      /* het net */
      const zf = clamp(0.85 + 0.24 * Math.log2(K / 0.6), 0.8, 2), f = n => n === 2 ? 1 : 0.4;
      if (N.ms && K >= 1.5) { stroke(net.ms, 0.8 * zf, theme.net, 0.6 * f(N.ms)); stroke(net.msk, 0.8 * zf, theme.net, 0.6 * f(N.ms), [3, 3]); }
      if (N.hs) { if (N.hs === 2 && K > 1.1) { stroke(net.hs, 1.3 * zf + 2, theme.halo, 0.7); stroke(net.hsk, 1.3 * zf + 2, theme.halo, 0.7); } stroke(net.hs, 1.25 * zf, theme.net, f(N.hs)); stroke(net.hsk, 1.25 * zf, theme.net, f(N.hs), [5, 3]); }
      if (N.ehs) for (const [p, w, col] of [[net.ehs220, 2.3, theme.net], [net.ehs380, 2.8, theme.net]]) { stroke(p, w * zf + 2.4, theme.halo, 0.85 * f(N.ehs)); stroke(p, w * zf, col, f(N.ehs)); }
    }
    if (!vuil.punt) return;

    /* op schermmaat: bollen, stations, namen */
    c = pc; leeg(); screen(); const boxes = [];
    const gezet = new Set();
    const label = (txt, x, y, size, weight, align, col, force) => {
      c.font = `${weight} ${size}px ${theme.font}`; const w = c.measureText(txt).width, x0 = align === 'center' ? x - w / 2 : x, b = [x0 - 3, y - size * 0.7 - 2, x0 + w + 3, y + size * 0.35 + 2];
      if (!force && boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return false;
      boxes.push(b); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.strokeStyle = theme.halo; c.lineWidth = 3.4; c.globalAlpha = 0.88; c.strokeText(txt, x0, y); c.globalAlpha = 1; c.fillStyle = col; c.fillText(txt, x0, y); return true;
    };
    if (v.queue) for (const q of v.queue) {
      if (!vis(q.x, q.y, 40)) continue; c.beginPath(); c.arc(sx(q.x), sy(q.y), q.r, 0, TAU);
      c.globalAlpha = 0.13; c.fillStyle = theme.ink; c.fill(); c.globalAlpha = 0.85; c.strokeStyle = theme.ink; c.lineWidth = 1.2; c.stroke(); c.globalAlpha = 1;
    }
    const St = v.st;
    if (St.os && (K >= 0.62 || St.os === 2)) {
      const r = K >= 2.4 ? 5 : K >= 1.1 ? 3.8 : 2.6;
      os.forEach(s => { if (!vis(s.x, s.y, 8)) return; c.beginPath(); c.arc(sx(s.x), sy(s.y), r, 0, TAU); c.fillStyle = theme.panel; c.fill(); c.strokeStyle = theme.net; c.lineWidth = r > 3 ? 1.4 : 1; c.stroke(); });
    }
    if (St.ks) {
      const r = clamp(3.2 + K, 3.8, 7.5);
      koppel.forEach(s => { if (!vis(s.x, s.y, 10)) return; const x = sx(s.x), y = sy(s.y); c.fillStyle = theme.halo; c.fillRect(x - r - 1.5, y - r - 1.5, 2 * r + 3, 2 * r + 3); c.fillStyle = theme.panel; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.strokeStyle = theme.net; c.lineWidth = 1.8; c.strokeRect(x - r, y - r, 2 * r, 2 * r); });
    }
    if (v.projects) for (const p of v.projects) {
      if ((p.big === 0 && K < 4) || (p.big === 1 && K < 1.05) || !vis(p.x, p.y, 12)) continue;
      const x = sx(p.x), y = sy(p.y) - (p.big ? 10 : 0), r = [3.4, 4.6, 5.6, 6.6][p.big], done = p.year <= v.year;
      c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.strokeStyle = theme.halo; c.lineWidth = 3.4; c.stroke();
      c.fillStyle = done ? theme.panel : theme.accent; c.fill(); c.strokeStyle = theme.accent; c.lineWidth = 1.6; c.stroke();
      if (!done && (p.big >= 2 || K >= 2.4)) label('’' + String(p.year).slice(2), x + r + 3, y + 4, 11.5, 700, 'left', theme.accent, false);
    }
    if (sel) boxes.push([sx(sel.x) - 16, sy(sel.y) - 34, sx(sel.x) + 16, sy(sel.y) + 4]);
    if (v.layers.labels) {
      const min = K >= 7 ? 0 : K >= 4 ? 900 : K >= 2.4 ? 4000 : K >= 1.5 ? 12000 : K >= 0.95 ? 30000 : K >= 0.55 ? 62000 : 100000;
      for (const p of geo.places) {
        if (p.adr < min) break; if (!vis(p.x, p.y, 40)) continue; const big = p.adr > 70000;
        if (label(p.name, sx(p.x), sy(p.y) + 4, (big ? 14 : 12.5) + (K > 3 ? 1 : 0), big ? 700 : 600, 'center', theme.ink, false)) gezet.add(p.name);
      }
    }
    if (v.layers.labels && K < 2.2) for (const [naam, x, y] of WIJD) { c.save(); c.globalAlpha = 1; if (vis(x, y, 60)) label(naam, sx(x), sy(y), 13, 600, 'center', theme.waterInk, false); c.restore(); }
    if (St.ks && (K >= 1.3 || N.ehs === 2 && K >= 0.95)) for (const s of koppel) if (vis(s.x, s.y, 30)) label(s.name, sx(s.x) + 11, sy(s.y) - 7, 11.5, 600, 'left', theme.ink2, false);
    if (St.os && K >= 2.6) for (const s of os) if (!gezet.has(s.name) && vis(s.x, s.y, 30)) label(s.name, sx(s.x) + 8, sy(s.y) + 16, 11, 500, 'left', theme.ink2, false);
  }

  /* ---------- bovenlaag ---------- */
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pin(c, x, y, col, txt) {
    c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x - 3, y - 9, x - 12, y - 13, x - 12, y - 22); c.arc(x, y - 22, 12, Math.PI, 0); c.bezierCurveTo(x + 12, y - 13, x + 3, y - 9, x, y); c.closePath();
    c.fillStyle = col; c.strokeStyle = theme.halo; c.lineWidth = 2; c.stroke(); c.fill();
    if (txt) { c.fillStyle = theme.halo; c.font = `700 13px ${theme.font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x, y - 21.5); } else { c.beginPath(); c.arc(x, y - 22, 4.2, 0, TAU); c.fillStyle = theme.halo; c.fill(); }
  }
  function renderTop(time) {
    const c = tc; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, topCv.width, topCv.height);
    const world = () => c.setTransform(dpr * K, 0, 0, dpr * K, dpr * OX, dpr * OY), screen = () => c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const outline = (p, w, col) => { world(); c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = theme.halo; c.lineWidth = (w + 2.6) / K; c.stroke(p); c.strokeStyle = col; c.lineWidth = w / K; c.stroke(p); };
    if (gem) outline(gem.path, 2.6, theme.ink);
    if (hover >= 0 && view) { hoverPath = hoverPath || unitPath(view.gran, grid.unitOfHex[view.gran](hover)); outline(hoverPath, 1.4, theme.ink); }
    if (sel && view) {
      selPath = selPath || unitPath(view.gran, grid.unitOfHex[view.gran](sel.hex)); outline(selPath, 2.4, theme.ink);
      world(); const s = sel.st || (sel.st = geo.stationVan(geo.gebied[sel.geb ?? hex.gebied[sel.hex]], sel.hex)), rt = sel.route || (sel.route = geo.route(s.id)), P = sel.rp || (sel.rp = (() => { const p = new Path2D(); addPts(p, rt.pts); return p; })());
      c.lineJoin = c.lineCap = 'round'; c.strokeStyle = theme.halo; c.lineWidth = 7 / K; c.stroke(P); c.strokeStyle = theme.accent; c.lineWidth = 3.6 / K; c.stroke(P);
      c.lineWidth = 2.4 / K; c.setLineDash([1 / K, 5 / K]); c.beginPath(); c.moveTo(sel.x, sel.y); c.lineTo(s.x, s.y); c.stroke();
      if (!reduce()) { c.strokeStyle = theme.halo; c.lineWidth = 1.7 / K; c.setLineDash([5 / K, 13 / K]); c.lineDashOffset = (flow * (view.dir === 'I' ? -1 : 1)) / K; c.stroke(P); }
      c.setLineDash([]); screen();
      c.beginPath(); c.arc(sx(s.x), sy(s.y), 5, 0, TAU); c.fillStyle = theme.panel; c.fill(); c.strokeStyle = theme.accent; c.lineWidth = 2.4; c.stroke();
      const k = koppel[s.ks]; c.fillStyle = theme.panel; c.fillRect(sx(k.x) - 6, sy(k.y) - 6, 12, 12); c.strokeRect(sx(k.x) - 6, sy(k.y) - 6, 12, 12);
    }
    screen();
    for (const p of pins) pin(c, sx(p.x), sy(p.y), p.color || theme.ink, p.label);
    if (sel) pin(c, sx(sel.x), sy(sel.y), theme.accent);
    if (focus) { const [x, y] = center(); c.strokeStyle = theme.halo; c.lineWidth = 4; const cross = () => { c.beginPath(); c.moveTo(x - 12, y); c.lineTo(x + 12, y); c.moveTo(x, y - 12); c.lineTo(x, y + 12); c.stroke(); }; cross(); c.strokeStyle = theme.ink; c.lineWidth = 1.6; cross(); }
    if (sel && !reduce() && !document.hidden) { flow = (time || 0) / 38 % 1800; if (!frozen) schedule(); }
  }
  let frozen = false;
  function frame(t) {
    raf = 0; if (!view || !theme) return;
    if (dirty) { renderBase(); dirty = vuil.vlak = vuil.lijn = vuil.punt = false; }
    renderTop(t);
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function update() {
    K = T.k * base.k; OX = T.x + T.k * base.x; OY = T.y + T.k * base.y;
    // tijdens het slepen schuift het getekende beeld mee; kort daarna wordt het scherp opnieuw getekend
    const s = K / drawn.K; for (const cv of cvs) cv.style.transform = `translate(${OX - drawn.OX * s}px, ${OY - drawn.OY * s}px) scale(${s})`;
    const far = s > 1.7 || s < 0.6 || Math.abs(OX - drawn.OX * s + (s - 1) * cw / 2) > cw * MARGE || Math.abs(OY - drawn.OY * s + (s - 1) * ch / 2) > ch * MARGE;
    clearTimeout(idle); if (far) vuil.vlak = vuil.lijn = vuil.punt = dirty = true; else idle = setTimeout(redraw, 90);
    schedule(); hooks.onZoom && hooks.onZoom(K);
  }

  /* ---------- zoomen, slepen, aanwijzen ---------- */
  const zoom = d3zoom().scaleExtent([0.8, 60]).clickDistance(5).on('zoom', e => { T = e.transform; update(); });
  const node = select(topCv).call(zoom).on('dblclick.zoom', null);
  const go = (t, ms) => (reduce() || !ms ? node : node.transition().duration(ms)).call(zoom.transform, t);
  const center = () => [(pad.l + cw - pad.r) / 2, (pad.t + ch - pad.b) / 2];
  function resize(p) {
    if (p) pad = { l: 0, r: 0, t: 0, b: 0, ...p };
    const keep = K && cw > 100 && T !== zoomIdentity ? { x: (center()[0] - OX) / K, y: (center()[1] - OY) / K, k: K } : null;
    cw = Math.max(60, stage.clientWidth); ch = Math.max(60, stage.clientHeight); dpr = Math.min(2, window.devicePixelRatio || 1);
    topCv.width = Math.round(cw * dpr); topCv.height = Math.round(ch * dpr);
    const m = 1 + 2 * MARGE; for (const cv of cvs) { cv.width = Math.round(cw * m * dpr); cv.height = Math.round(ch * m * dpr);
    Object.assign(cv.style, { width: cw * m + 'px', height: ch * m + 'px', left: -cw * MARGE + 'px', top: -ch * MARGE + 'px', transformOrigin: `${cw * MARGE}px ${ch * MARGE}px` }); }
    const g = 14, w = Math.max(50, cw - pad.l - pad.r - 2 * g), h = Math.max(50, ch - pad.t - pad.b - 2 * g);
    base.k = Math.min(w / (LB.x1 - LB.x0), h / (LB.y1 - LB.y0));
    const [mx, my] = center(); base.x = mx - base.k * (LB.x0 + LB.x1) / 2; base.y = my - base.k * (LB.y0 + LB.y1) / 2;
    zoom.extent([[0, 0], [cw, ch]]).translateExtent([[-cw * 0.8, -ch * 0.8], [cw * 1.8, ch * 1.8]]); pats = {};
    if (keep) flyTo(keep.x, keep.y, keep.k, 0); else update();
    redraw();
  }
  function flyTo(x, y, k, ms = 700) { const t = clamp(k / base.k, 0.8, 60), [mx, my] = center(); go(zoomIdentity.translate(mx - t * (base.x + base.k * x), my - t * (base.y + base.k * y)).scale(t), ms); }
  function fit([x0, y0, x1, y1], ms, max = 7) { flyTo((x0 + x1) / 2, (y0 + y1) / 2, Math.min((cw - pad.l - pad.r - 70) / Math.max(4, x1 - x0), (ch - pad.t - pad.b - 70) / Math.max(4, y1 - y0), max), ms); }
  const pick = (cx, cy) => { const r = topCv.getBoundingClientRect(), x = (cx - r.left - OX) / K, y = (cy - r.top - OY) / K, h = geo.hexAt(x, y); return h < 0 ? null : { x, y, hex: h }; };
  topCv.addEventListener('click', e => hooks.onClick(pick(e.clientX, e.clientY)));
  topCv.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return; const p = pick(e.clientX, e.clientY), h = p ? p.hex : -1;
    const u = view && grid.unitOfHex[view.gran], changed = !view || (h < 0 ? hover >= 0 : hover < 0 || u(h) !== u(hover));
    hover = h; topCv.style.cursor = p ? 'pointer' : 'grab'; if (changed) { hoverPath = null; schedule(); } hooks.onHover(p, e.clientX, e.clientY);
  });
  topCv.addEventListener('pointerleave', () => { if (hover >= 0) { hover = -1; hoverPath = null; schedule(); } hooks.onHover(null); });
  topCv.addEventListener('keydown', e => {
    const d = { ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 70], ArrowDown: [0, -70] }[e.key];
    if (d) node.call(zoom.translateBy, d[0] / T.k, d[1] / T.k);
    else if (e.key === '+' || e.key === '=') node.call(zoom.scaleBy, 1.5, center()); else if (e.key === '-') node.call(zoom.scaleBy, 1 / 1.5, center());
    else if (e.key === 'Enter' || e.key === ' ') { const r = topCv.getBoundingClientRect(), [x, y] = center(); hooks.onClick(pick(r.left + x, r.top + y)); }
    else return; e.preventDefault();
  });
  topCv.addEventListener('focus', () => { focus = topCv.matches(':focus-visible'); schedule(); }); topCv.addEventListener('blur', () => { focus = false; schedule(); });
  document.addEventListener('visibilitychange', schedule);

  return {
    setTheme, setView, resize, flyTo, fit, redraw,
    setSelection: s => { sel = s ? { ...s } : null; selPath = null; redraw(); },
    setGemeente: g => { gem = g ? { path: gemOutline(g) } : null; schedule(); },
    setPins: p => { pins = p; schedule(); },
    zoomBy: f => (reduce() ? node : node.transition().duration(220)).call(zoom.scaleBy, f, center()),
    reset: () => go(zoomIdentity, 550), scale: () => K, toScreen: (x, y) => [sx(x), sy(y)],
    freeze: v => { frozen = v; schedule(); }, timing: laag => { for (const k in vuil) vuil[k] = !laag || k === laag; const t = performance.now(); renderBase(); for (const c of [vc, lc, pc]) c.getImageData(0, 0, 1, 1); return performance.now() - t; },
  };
}
