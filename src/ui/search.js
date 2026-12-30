// search.js — zoekveld met suggesties: postcodes, plaatsen, gemeenten en stations.
import { esc, nf, icon } from './text.js';

export const plat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^['’]s[- ]/, 's ').replace(/['’.]/g, '').replace(/[-/]/g, ' ').replace(/\s+/g, ' ').trim();

export function buildIndex(geo) {
  const l = [], gn = i => geo.gemeenten[i].name;
  for (const p of geo.places) l.push({ soort: 'plaats', naam: p.name, sub: p.name === gn(p.gem) ? geo.gemeenten[p.gem].prov : `gemeente ${gn(p.gem)}`, x: p.x, y: p.y, w: p.adr, k: p.adr > 40000 ? 4 : 6 });
  for (const g of geo.gemeenten) l.push({ soort: 'gemeente', naam: g.name, sub: `Gemeente in ${g.prov}`, gem: g.id, w: g.adr * 0.9 });
  for (const s of geo.os) l.push({ soort: 'station', naam: s.name, sub: `Onderstation ${s.kv} kV, ${gn(s.gem)}`, x: s.x, y: s.y, w: 900, k: 6 });
  for (const s of geo.koppel) l.push({ soort: 'station', naam: s.name, sub: `Koppelstation ${s.kvE} kV`, x: s.x, y: s.y, w: 1200, k: 5 });
  const den = geo.gemeenten.find(g => g.name === "'s-Hertogenbosch"); if (den) l.push({ soort: 'gemeente', naam: 'Den Bosch', sub: "'s-Hertogenbosch", gem: den.id, w: den.adr });
  for (const e of l) { e.z = plat(e.naam); e.zz = e.z.replace(/ /g, ''); }
  return l;
}
export function zoek(index, geo, q, max = 8) {
  const pc = q.trim().match(/^(\d{4})\s?[a-z]{0,2}$/i);
  const vol = q.trim().match(/^\d{4}\s?[a-z]{2}$/i) && geo.pc6(q.trim());
  if (vol) { const c = q.trim().toUpperCase().replace(/\s/g, ''), naam = `${c.slice(0, 4)} ${c.slice(4)}`, g = geo.gebied[vol.gebied]; return [{ soort: 'postcode', naam, pc: `${naam}, ${geo.places[geo.hex.place[vol.hex]].name}`, sub: `Voedingsgebied ${g.name}, ${g.rnb}`, hex: vol.hex, geb: vol.gebied, k: 6.5 }]; }
  if (pc) { const h = geo.pc4.get(+pc[1]); return h == null ? [] : [{ soort: 'postcode', naam: pc[1], sub: `${geo.places[geo.hex.place[h]].name}, gemeente ${geo.gemeenten[geo.hex.gem[h]].name}`, hex: h, k: 6.5 }]; }
  if (/^\d{1,3}$/.test(q.trim())) return [];
  const z = plat(q); if (z.length < 2) return [];
  const uit = [], zz = z.replace(/ /g, '');
  for (const e of index) { const i = e.z.indexOf(z); if (i < 0) { if (e.zz.startsWith(zz)) uit.push([1.5e7 + Math.min(9e6, e.w), e]); continue; } uit.push([(e.z === z ? 3 : i === 0 ? 2 : e.z[i - 1] === ' ' ? 1 : 0) * 1e7 + Math.min(9e6, e.w), e]); }
  return uit.sort((a, b) => b[0] - a[0]).slice(0, max).map(u => u[1]);
}

export function createSearch({ geo, input, list, onPick }) {
  let index = null, res = [], cur = -1;
  const sluit = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); cur = -1; };
  const kies = i => { const r = res[i]; if (!r) return; input.value = r.naam; sluit(); input.blur(); onPick(r.gem != null ? { gem: r.gem } : { hex: r.hex ?? geo.nearestHex(r.x, r.y), x: r.x, y: r.y, k: r.k, geb: r.geb, pc: r.pc }); };
  const mark = i => { cur = i; [...list.children].forEach((c, j) => { c.setAttribute('aria-selected', j === i); if (j === i) c.scrollIntoView({ block: 'nearest' }); }); if (i >= 0) input.setAttribute('aria-activedescendant', 'qr' + i); };
  function toon() {
    index = index || buildIndex(geo); const q = input.value; if (!q.trim()) return sluit(); res = zoek(index, geo, q);
    list.innerHTML = res.length ? res.map((r, i) => `<li role="option" id="qr${i}" aria-selected="false" data-i="${i}">${icon({ plaats: 'pin', gemeente: 'regio', station: 'expert', postcode: 'pin' }[r.soort])}<span><b>${esc(r.naam)}</b><small>${esc(r.sub)}</small></span></li>`).join('')
      : `<li class="leeg">${/^\d{1,3}$/.test(q.trim()) ? 'Typ vier cijfers van een postcode.' : plat(q).length < 2 ? 'Typ nog een letter.' : 'Niets gevonden. Probeer een plaats, gemeente, postcode of station.'}</li>`;
    list.hidden = false; input.setAttribute('aria-expanded', 'true'); if (res.length) mark(0);
  }
  input.addEventListener('input', toon); input.addEventListener('focus', () => { if (input.value) { input.select(); toon(); } });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (list.hidden) toon(); else if (res.length) mark((cur + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length); e.preventDefault(); }
    else if (e.key === 'Enter') { if (list.hidden) toon(); kies(Math.max(0, cur)); e.preventDefault(); } else if (e.key === 'Escape') { if (!list.hidden) sluit(); else input.blur(); e.preventDefault(); }
  });
  list.addEventListener('pointerdown', e => { const li = e.target.closest('[data-i]'); if (li) { e.preventDefault(); kies(+li.dataset.i); } });
  input.addEventListener('blur', () => setTimeout(sluit, 120));
}
