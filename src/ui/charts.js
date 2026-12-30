// charts.js — de grafieken in de panelen, als losse SVG of HTML.
import { YEARS, VOL } from '../model/grid.js';
import { esc, nf, pct, uur, cap1 } from './text.js';

export const statusBar = (shares, labels, cls = '') => `<span class="bar ${cls}" role="img" aria-label="${esc(shares.map((v, i) => `${labels[i]} ${pct(v)}`).join(', '))}">${shares.map((v, i) => v > 0.002 ? `<i style="flex:${v.toFixed(4)} 1 0;--c:var(--s${i})" data-tip="${esc(labels[i])}|${pct(v)}"></i>` : '').join('')}</span>`;

// aaneengesloten blok uren, ook over middernacht heen
export function runs(flags) {
  const n = flags.filter(Boolean).length; if (!n) return null; if (n === 24) return { all: true, n, start: 0, end: 0 };
  let best = { len: 0 };
  for (let s = 0; s < 24; s++) { if (!flags[s] || flags[(s + 23) % 24]) continue; let len = 0; while (flags[(s + len) % 24]) len++; if (len > best.len) best = { len, start: s }; }
  return { start: best.start, end: (best.start + best.len) % 24, len: best.len, n };
}

// de dag op de krapste schakel: wat er al is, met uw vraag erbovenop
export function dayChart(H, { mine, dir, name }) {
  const W = 368, x0 = 36, x1 = W - 2, y0 = 12, y1 = 122, bw = (x1 - x0) / 24, max = Math.max(1.2, ...H.sum) * 1.06, Y = v => y1 - v / max * (y1 - y0);
  let s = `<svg class="chart" viewBox="0 0 ${W} 146" role="img" aria-label="${esc(`Belasting per uur van ${name}. Hoogste punt ${pct(Math.max(...H.sum))} van de capaciteit.`)}">`;
  s += `<line class="grid" x1="${x0}" x2="${x1}" y1="${Y(0.5)}" y2="${Y(0.5)}"/><text x="${x0 - 5}" y="${Y(0.5) + 3.5}" text-anchor="end">50%</text>`;
  H.base.forEach((b, h) => {
    const x = (x0 + h * bw + 1).toFixed(1), w = (bw - 2).toFixed(1), t = H.sum[h], over = t > VOL && (!mine || H.mine[h] > 0);
    s += `<rect x="${x}" y="${Y(b).toFixed(1)}" width="${w}" height="${(y1 - Y(b)).toFixed(1)}" class="b0${!mine && b > VOL ? ' over' : ''}"/>`;
    if (H.mine[h] > 0.001) { const hh = Math.max(1.5, Y(b) - Y(t)); s += `<rect x="${x}" y="${(Y(b) - hh - 0.8).toFixed(1)}" width="${w}" height="${hh.toFixed(1)}" class="b1${over ? ' over' : ''}"/>`; }
    else if (over) s += `<rect x="${x}" y="${Y(t).toFixed(1)}" width="${w}" height="${Math.max(1.5, Y(VOL) - Y(t)).toFixed(1)}" class="b1 over"/>`;
  });
  s += `<line class="cap" x1="${x0}" x2="${x1}" y1="${Y(1)}" y2="${Y(1)}"/><text x="${x0 - 5}" y="${Y(1) + 3.5}" text-anchor="end" class="vol">100%</text><line class="axis" x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}"/>`;
  for (const h of [0, 6, 12, 18, 24]) s += `<text x="${(x0 + h * bw).toFixed(1)}" y="${y1 + 15}" text-anchor="${h === 24 ? 'end' : 'middle'}">${String(h).padStart(2, '0')}</text>`;
  H.sum.forEach((v, h) => { s += `<rect class="hit" x="${(x0 + h * bw).toFixed(1)}" y="${y0 - 8}" width="${bw.toFixed(1)}" height="${y1 - y0 + 8}" data-tip="${uur(h)} – ${uur(h + 1)}|${pct(v)} van de capaciteit${H.mine[h] > 0.0005 ? `, waarvan ${H.mine[h] < 0.01 ? 'minder dan 1%' : pct(H.mine[h])} van u` : ''}"/>`; });
  return s + '</svg>' + `<div class="keys"><span><i class="k-b0"></i>${dir === 'I' ? 'opwek die er al is' : 'verbruik dat er al is'}</span>${mine ? '<span><i class="k-b1"></i>uw vraag</span>' : ''}<span><i class="k-ov"></i>past niet</span></div>`;
}

// de prognose van de netbeheerder: vraag en wachtrij als balken, de capaciteit als lijn
export function seriesChart(b, yi) {
  const W = 368, x0 = 40, x1 = W - 2, y0 = 12, y1 = 122, { C, B } = b.reeks, n = YEARS.length, bw = (x1 - x0) / n, top = Math.max(...C, ...B.map(v => v + b.W)) * 1.06, Y = v => y1 - v / top * (y1 - y0);
  const stap = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000].find(v => top / v <= 3.2) || 10000, mw = v => nf(Math.round(v)) + ' MW';
  let s = `<svg class="chart" viewBox="0 0 ${W} 146" role="img" aria-label="${esc(`Capaciteit en vraag op ${b.het}. In 2026 is er ${mw(C[0])} capaciteit en ${mw(B[0] + b.W)} vraag met wachtrij, in 2036 ${mw(C[n - 1])} en ${mw(B[n - 1] + b.W)}.`)}">`;
  for (let v = stap; v < top; v += stap) s += `<line class="grid" x1="${x0}" x2="${x1}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${x0 - 5}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${nf(v)}</text>`;
  B.forEach((v, i) => {
    const x = (x0 + i * bw + 3).toFixed(1), w = (bw - 6).toFixed(1); s += `<rect x="${x}" y="${Y(v).toFixed(1)}" width="${w}" height="${(y1 - Y(v)).toFixed(1)}" class="b0"/>`;
    if (b.W > 0) { const h = Math.max(1.5, Y(v) - Y(v + b.W) - 1); s += `<rect x="${x}" y="${(Y(v) - h - 1).toFixed(1)}" width="${w}" height="${h.toFixed(1)}" class="b1"/>`; }
  });
  s += `<path class="caplijn" d="${C.map((v, i) => `${i ? 'V' + Y(v).toFixed(1) : `M${x0},${Y(v).toFixed(1)}`}H${(x0 + (i + 1) * bw).toFixed(1)}`).join('')}"/><line class="axis" x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}"/><text x="${x0 - 5}" y="${y1 + 15}" text-anchor="end">MW</text>`;
  YEARS.forEach((y, i) => { s += `<text x="${(x0 + (i + 0.5) * bw).toFixed(1)}" y="${y1 + 15}" text-anchor="middle"${i === yi ? ' class="vol"' : ''}>’${String(y).slice(2)}</text><rect class="hit" x="${(x0 + i * bw).toFixed(1)}" y="${y0 - 8}" width="${bw.toFixed(1)}" height="${y1 - y0 + 8}" data-tip="${y}|capaciteit ${mw(C[i])}, vraag ${mw(B[i])}${b.W > 0 ? `, wachtrij ${mw(b.W)}` : ''}"/>`; });
  return s + `</svg><div class="keys"><span><i class="k-cap"></i>capaciteit</span><span><i class="k-b0"></i>vraag van bestaande klanten</span>${b.W > 0 ? '<span><i class="k-b1"></i>wachtrij van nu</span>' : ''}</div>`;
}

// de jaren als knoppen, met een ruit in het jaar waarin een uitbreiding klaar is
export const yearRow = (cells, yi) => `<div class="tline">${cells.map((c, i) => `<button type="button" class="ty${i === yi ? ' cur' : ''}" style="--c:var(--s${c.s})" data-act="year" data-v="${YEARS[i]}" data-fk="ty-${i}" data-tip="${esc(c.tip)}" aria-label="${esc(c.tip.replace('|', '. '))}">${c.proj ? '<u></u>' : ''}<i></i><span>’${String(YEARS[i]).slice(2)}</span></button>`).join('')}</div>`;

// kolommen met een getal erboven waar dat helpt; met act erbij zijn het knoppen
export function columns(l) {
  const mx = Math.max(...l.map(c => c.v), 1e-9);
  return `<div class="kol">${l.map(c => { const tag = c.act ? 'button' : 'div'; return `<${tag}${c.act ? ` type="button" data-act="${c.act[0]}" data-v="${c.act[1]}" data-fk="kol-${c.act[1]}"` : ''} class="${c.cur ? 'cur' : ''}" data-tip="${esc(c.tip)}" aria-label="${esc(c.tip.replace('|', ': '))}"><b>${c.val}</b><i style="--h:${(c.v / mx).toFixed(4)}"></i><small>${c.label}</small></${tag}>`; }).join('')}</div>`;
}

export const facts = l => `<div class="facts">${l.map(([a, b, c]) => `<div class="fact"><span>${a}</span><b>${esc(b)}</b><small>${esc(c)}</small></div>`).join('')}</div>`;
export const hbar = (label, share, max, val) => `<div class="hbar"><span>${label}</span><span class="tr"><i style="width:${(share / Math.max(0.01, max) * 100).toFixed(1)}%"></i></span><span class="v">${val}</span></div>`;
export const chip = (act, v, label, on, extra = '') => `<button type="button" class="chip" data-act="${act}" data-v="${esc(v)}" data-fk="${act}-${esc(v)}" aria-pressed="${on}"${extra}>${label}</button>`;
export const chips = (label, body, cls = '') => `<div class="chips ${cls}" role="group" aria-label="${esc(label)}">${body}</div>`;
export const seg = (act, label, opts, val) => `<div class="seg" role="group" aria-label="${esc(label)}">${opts.map(([v, l]) => `<button type="button" data-act="${act}" data-v="${v}" data-fk="${act}-${v}" aria-pressed="${String(v) === String(val)}">${l}</button>`).join('')}</div>`;
export const field = (label, body) => `<div class="field"><h3>${label}</h3>${body}</div>`;
export const blk = (title, body, note = '') => `<section class="blk"><h3>${title}</h3>${body}${note ? `<p class="note">${note}</p>` : ''}</section>`;
export { cap1 };
