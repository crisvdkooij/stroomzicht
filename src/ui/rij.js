// rij.js — de weergave Wachtrij, en het blokje met de rijen bij een gekozen plek in de andere weergaven.
import { YEARS } from '../model/grid.js';
import * as T from './text.js';
import { facts, hbar, blk, columns } from './charts.js';
const { esc, nf, fmtMW, cap1, icon, lijst: opsom, DIRW, BRON } = T;

export const GW = mw => mw >= 1000 ? nf(mw / 1000, 1) + '\u00a0GW' : fmtMW(mw);
const VB = '<span class="vbl">Voorbeeld</span>', NET = ['TenneT', 'het regionale net'], NIV = ['hs', 'ms'];
const aanv = n => `${nf(n)}\u00a0${n === 1 ? 'aanvraag' : 'aanvragen'}`, sober = s => s.replace(', ', ' en ');

export function createRij({ geo, grid, state, wr, P }) {
  const { gebied, hex, vg } = geo, jaarTxt = j => j === 0 ? 'nu' : j === 9999 ? 'onbekend' : String(j);
  const kVan = d => d.els.includes(1) ? 1 : 0, richt = d => d.req.dirs[0];

  /* ---------- vier rijen naast elkaar: regionaal en TenneT, afname en invoeding ---------- */
  function vak(d, k, r, c, klein) {
    const aan = d.view === 'wachtrij' && !d.buurt && kVan(d) === k && richt(d) === r;
    return `<button type="button" class="rc" data-act="rij" data-v="${NIV[k]}|${r}" data-fk="rij-${k}${r}" aria-pressed="${aan}"><span>${cap1(DIRW[r])}</span><b>${c.mw > 0 ? GW(c.mw) : 'Geen'}</b><small>${c.mw > 0 ? aanv(c.n) : 'geen aanvragen'}${c.fm || c.fn ? ` ${VB}` : ''}</small><small>${klein}</small></button>`;
  }
  function blok(d, a) {
    const cel = (k, r) => { const c = wr.cel(k, a.ix[k], r, d.yi), v = grid.info(k, a.ix[k], r).vanaf; return vak(d, k, r, c, c.s < 2 ? 'geen tekort op dit net' : v === 9999 ? 'tekort, jaar onbekend' : `tekort tot ${v}`); };
    const c = ['A', 'I'].flatMap(r => [0, 1].map(k => wr.cel(k, a.ix[k], r, d.yi))), gat = c.some(x => x.fm), wachtT = ['A', 'I'].filter(r => { const x = wr.cel(1, a.ix[1], r, d.yi); return x.mw > 0 && x.s < 2 && wr.cel(0, a.ix[0], r, d.yi).s >= 2; });
    const noot = [wachtT.length && d.view !== 'wachtrij' ? `Voor ${wachtT.map(r => DIRW[r]).join(' en ')} heeft het regionale net geen tekort. Die aanvragen wachten waarschijnlijk op TenneT.` : '', gat ? 'Voorbeeld: de netbeheerder meldt hier geen vermogen. Dat cijfer is verzonnen.' : '', c.some(x => x.fn && !x.fm) ? 'Voorbeeld: TenneT meldt het vermogen, maar niet hoeveel aanvragen het zijn. Dat aantal is verzonnen.' : '', d.yi ? `Dit is de rij van nu, voor zover die er in ${state.year} nog staat.` : '', `<a href="${BRON.prio}" target="_blank" rel="noopener">Wie krijgt voorrang?</a>`].filter(Boolean).join(' ');
    return blk('Wachtrijen op deze plek', `<div class="rijen"><h4>Regionaal net ${esc(a.g.name)}</h4>${cel(1, 'A')}${cel(1, 'I')}<h4>TenneT, ${esc(geo.tennet[a.ix[0]].name === geo.tennet[a.ix[0]].nameI ? geo.tennet[a.ix[0]].name : `${geo.tennet[a.ix[0]].name} (afname) en ${geo.tennet[a.ix[0]].nameI} (invoeding)`)}</h4>${cel(0, 'A')}${cel(0, 'I')}</div>`, noot);
  }

  /* ---------- verzonnen uitsplitsing, altijd met het woord Voorbeeld erbij ---------- */
  function wie(l, titel, waarvan) {
    const s = wr.soorten(l).filter(x => x.n > 0).sort((a, b) => b.mw - a.mw), t = wr.sinds(l), tot = s.reduce((a, x) => a + x.mw, 0), mx = s.length ? s[0].mw / tot : 1; if (!(tot > 0)) return '';
    return blk(`${titel} ${VB}`, `<div class="breed">${s.map(x => hbar(`<b>${x.label}</b><small>${aanv(x.n)}</small>`, x.mw / tot, mx, GW(x.mw))).join('')}</div>`, `Verzonnen. De netbeheerders melden alleen het totaal, niet wie er wachten. De delen tellen op tot ${waarvan}.`)
      + blk(`Sinds wanneer wachten ze? ${VB}`, columns(t.map(x => ({ label: String(x.label), v: x.n, val: nf(x.n), tip: `Aangevraagd in ${x.label}|${aanv(x.n)}, ${GW(x.mw)}` }))), 'Aantal aanvragen per jaar van aanvraag. Ook verzonnen: de netbeheerders melden geen datums.');
  }

  /* ---------- één plek ---------- */
  const celVan = (d, a, yi = d.yi) => d.buurt ? wr.celBuurt(state.sel.hex, richt(d), yi) : wr.cel(kVan(d), a.ix[kVan(d)], richt(d), yi);
  // wacht er iets, dan bepaalt het zwakste net de kleur; is de rij leeg, dan het net zelf
  const teken = c => c.mw > 0 || c.s >= 2 ? c.zw : Math.min(c.zw, 1);
  function oordeel(d, a) {
    const c = celVan(d, a), r = richt(d), k = c.k, b = grid.info(k, a.ix[k], r), kl = wr.klaar(k, a.ix[k], r), nu = celVan(d, a, 0), net = k ? `het regionale net van ${b.naam}` : `het hoogspanningsnet van ${b.naam}`;
    const T0 = k ? grid.evaluate(a.ix, [0], { mw: 0, dirs: [r] }, d.yi).s : 0, ruimte = k && kl.k === 0 && c.s >= 2 && kl.jaar < 9999 ? `Daarna is het wachten op TenneT: dat verwacht weer ruimte in ${kl.jaar}.` : kl.jaar === 9999 ? `${sober(kl.bron)} noemt nog geen jaar waarin er weer ruimte is.` : `${sober(kl.bron)} verwacht weer ruimte in ${kl.jaar}.`;
    if (d.buurt) return [c.mw > 0 ? `${GW(c.mw)} in deze buurt` : 'Geen aanvragen in deze buurt', c.ouder.mw > 0 ? `In heel voedingsgebied ${b.naam} ${c.ouder.fm ? 'staat als voorbeeld' : 'staat'} ${GW(c.ouder.mw)} in de rij voor ${DIRW[r]}${c.mw > 0 ? `. Bij wijze van voorbeeld ${c.n === 1 ? 'komt er daarvan 1 aanvraag' : `komen er daarvan ${nf(c.n)} aanvragen`} uit deze buurt.` : ', in dit voorbeeld niet uit deze buurt.'}` : `In voedingsgebied ${b.naam} staat er geen rij voor ${DIRW[r]}.`];
    if (d.yi && !(c.mw > 0) && nu.mw > 0) return ['De rij is dan weg', `Nu wacht er ${GW(nu.mw)} op ${net}. In ${state.year} is er naar verwachting ruimte voor die aanvragen.`];
    if (c.fm && !c.fn) return ['Wel aanvragen, geen vermogen gemeld', `${sober(b.bron)} meldt ${aanv(c.n)} voor ${DIRW[r]}, maar niet hoeveel vermogen dat is. Als voorbeeld staat hier ${GW(c.mw)}. Dat getal is verzonnen.${kl.jaar ? ' ' + ruimte : ''}`];
    if (c.fm) return ['Tekort, maar geen cijfer', `${sober(b.bron)} meldt een tekort voor ${DIRW[r]}, maar niet hoeveel er wacht. Als voorbeeld staat hier ${GW(c.mw)}. Dat getal is verzonnen. ${ruimte}`];
    if (!(c.mw > 0)) return ['Geen wachtrij', c.s >= 2 ? `Er staan geen aanvragen in de rij, maar er is wel een tekort. Nieuwe aanvragen voor ${DIRW[r]} komen op de wachtlijst. ${ruimte}` : T0 >= 2 ? `Op ${net} staan geen aanvragen voor ${DIRW[r]} in de rij. TenneT heeft wel een tekort, dus nieuwe aanvragen kunnen daar moeten wachten.` : `Op ${net} is geen tekort en staan geen aanvragen voor ${DIRW[r]} in de rij.`];
    const waarom = c.s >= 2 ? `${b.nu === 2 ? `${sober(b.bron)} onderzoekt hoeveel er nog bij kan.` : 'Er is een tekort op dit net.'} ${ruimte}` : T0 >= 2 ? `Dit net heeft zelf geen tekort, maar TenneT wel. De aanvragen wachten daar waarschijnlijk op. ${ruimte}` : d.yi ? '' : 'De netbeheerder meldt geen tekort. Waarom deze aanvragen nog openstaan, staat niet in de cijfers.';
    return [`${GW(c.mw)} in de wachtrij`, `${d.yi ? `In ${state.year} staat de rij van nu hier naar verwachting nog. ` : ''}Het gaat om ${c.fn ? 'een onbekend aantal aanvragen' : aanv(c.n)} voor ${DIRW[r]} op ${net}. ${waarom}`];
  }
  // past de rij op het net dat er ligt?
  function past(d, a) {
    const k = kVan(d), c = celVan(d, a), b = grid.info(k, a.ix[k], richt(d)); if (d.buurt || d.yi || !b.C || !(c.mw > 0) || c.fm) return '';
    const vol = b.B + c.mw, mx = Math.max(vol, b.C) * 1.04, p = v => (v / mx * 100).toFixed(1) + '%', kort = vol - b.C, krap = c.s >= 2;
    return blk('Past de hele rij op het net?', `<div class="stapel" role="img" aria-label="${esc(`Bestaande klanten ${GW(b.B)}, wachtrij ${GW(c.mw)}, het net kan ${GW(b.C)}`)}"><i class="k-b0" style="width:${p(b.B)}" data-tip="Bestaande klanten|${GW(b.B)} op het drukste moment"></i><i class="k-b1" style="width:${p(c.mw)}" data-tip="Wachtrij|${GW(c.mw)}"></i><em style="left:${p(b.C)}"></em></div>
      <div class="keys"><span><i class="k-b0"></i>klanten ${GW(b.B)}</span><span><i class="k-b1"></i>wachtrij ${GW(c.mw)}</span><span><i class="k-streep"></i>net kan ${GW(b.C)}</span></div>`,
      kort > 0.05 ? `Voor de hele rij komt er ${GW(kort)} tekort.` : krap ? 'Opgeteld past het, maar de netbeheerder meldt toch een tekort. Die melding gaat voor.' : 'Opgeteld past de hele rij op dit net.');
  }
  function detail(d, a) {
    const c = celVan(d, a), k = c.k, r = richt(d), kl = wr.klaar(k, a.ix[k], r), [h, p] = oordeel(d, a), l = wr.lijst(k, r, d.yi).filter(x => x.mw > 0 && !x.fm), plek = l.findIndex(x => x.id === (c.ouder || c).id) + 1, f = [];
    f.push(['Aanvragen', c.mw > 0 ? nf(c.n) : 'Geen', c.fn && c.mw > 0 ? 'voorbeeld, niet gemeld' : c.fm && c.mw > 0 ? 'gemeld, zonder vermogen' : c.n > 0 ? `gemiddeld ${fmtMW(c.mw / c.n)}` : 'voor ' + DIRW[r]]);
    f.push(d.buurt ? ['Hele gebied', c.ouder.mw > 0 ? GW(c.ouder.mw) : 'Geen', c.ouder.fm ? 'voorbeeld, niet gemeld' : 'officieel cijfer'] : ['Plek op de lijst', plek ? `${nf(plek)}e` : '–', plek ? `van ${nf(l.length)}, langste eerst` : 'geen gemelde rij']);
    f.push(['Weer ruimte', kl.jaar === 0 || kl.jaar <= state.year ? (d.yi ? 'Dan al' : 'Nu') : cap1(jaarTxt(kl.jaar)), kl.jaar === 0 ? 'geen tekort gemeld' : `volgens ${kl.bron}`]);
    const eigen = c.mw > 0 ? wie([c], 'Wie staan er in de rij?', d.buurt ? 'het getal voor deze buurt' : c.fm ? 'het verzonnen getal' : 'het officiële getal') : '';
    const s = teken(c); return `<div class="verdict v${s}"><i class="ico">${icon('s' + s, '')}</i><div><h3>${esc(h)}</h3><p>${esc(p)}</p></div></div>${d.buurt ? uitleg : ''}${facts(f)}${blok(d, a)}${past(d, a)}${eigen}${P.forecast(d, a)}
      <div class="acts"><button type="button" class="btn" data-act="copy" data-fk="copy">${icon('copy')}Kopieer samenvatting</button></div>`;
  }
  function samenvatting(d, a) {
    const [h, p] = oordeel(d, a), c = celVan(d, a), r = (k, x) => { const y = wr.cel(k, a.ix[k], x, d.yi); return `${k ? 'Regionaal net ' + a.g.name : 'TenneT'}, ${DIRW[x]}: ${y.mw > 0 ? `${GW(y.mw)}, ${aanv(y.n)}${y.fm ? ' (voorbeeld, verzonnen)' : y.fn ? ' (aantal is een voorbeeld)' : ''}` : 'geen'}`; };
    return [`Stroomzicht, wachtrij bij ${a.naam} (${a.gem.name}), peiljaar ${state.year}`, `${h}. ${p}`, r(1, 'A'), r(1, 'I'), r(0, 'A'), r(0, 'I'), c.fm ? 'Let op: hier staan voorbeeldcijfers bij.' : '', `Bron: ${T.ATTRIB} Indicatief.`].filter(Boolean).join('\n').replace(/\u00a0/g, ' ');
  }
  const uitleg = '<p class="vb"><b>Voorbeeld</b> Per buurt melden de netbeheerders geen wachtrij. Deze kaart verdeelt het cijfer van het hele voedingsgebied over de buurten. Die verdeling is verzonnen en zegt dus niets over een echte buurt.</p>';

  /* ---------- het hele land ---------- */
  function overzicht(d) {
    const k = kVan(d), r = richt(d), l = wr.lijst(k, r, d.yi), t = wr.totaal(l), per = YEARS.map((_, y) => wr.totaal(wr.lijst(k, r, y)).mw), mx = Math.max(...per), top = l.find(c => c.mw > 0 && !c.fm), over = per.findIndex(v => v < per[0] / 2);
    let h = `<header class="phead"><div><h2>${t.mw > 0 ? `${GW(t.mw)} ${d.yi ? 'wacht dan nog' : 'wacht op ruimte'} voor ${DIRW[r]}` : `De rij van nu is dan weg`}</h2><p>${k ? 'Regionaal net' : 'Hoogspanningsnet van TenneT'}, ${d.yi ? `de rij van nu in ${state.year}` : 'stand december 2026'}</p></div></header>${d.buurt ? uitleg : ''}${P.zoekblok(d)}`;
    h += facts([['Aanvragen', nf(t.n), t.per ? `gemiddeld ${fmtMW(t.per)}` : ''], ['Gebieden met een rij', nf(t.met), `van ${nf(t.gebieden)}`], top ? ['Langste rij', GW(top.mw), top.naam] : ['Langste rij', '–', '']]);
    const tot = (x, y) => { const s = wr.totaal(wr.lijst(x, y, d.yi)); return vak(d, x, y, { mw: s.mw, n: s.n }, `in ${nf(s.met)} gebieden`); };
    h += blk('Vier rijen', `<div class="rijen"><h4>Regionaal net</h4>${tot(1, 'A')}${tot(1, 'I')}<h4>TenneT</h4>${tot(0, 'A')}${tot(0, 'I')}</div>`, 'Tel ze niet zomaar bij elkaar op: of een plan in meer dan één rij staat, is niet bekend. Klik op een rij om die op de kaart te zien.');
    h += tabel(d, l);
    h += blk('Hoe lang blijft de rij staan?', columns(YEARS.map((y, i) => ({ label: '’' + String(y).slice(2), v: per[i], val: i === d.yi || i === 0 || i === YEARS.length - 1 ? (mx >= 1000 && per[i] > 0 ? nf(per[i] / 1000, 1) : nf(per[i])) : '', cur: i === d.yi, act: ['year', y], tip: `${y}|${GW(per[i])} van de rij van nu wacht dan nog` }))), `In ${mx >= 1000 ? 'GW' : 'MW'}. De rij van nu, in gebieden waar ${k ? 'de netbeheerder of TenneT' : 'TenneT'} dat jaar nog geen ruimte verwacht${over > 0 ? `. Vanaf ${YEARS[over]} is dat minder dan de helft` : ''}. Nieuwe aanvragen komen daar nog bij.`);
    if (k) { const b = {}; for (const c of l) if (!c.fm) { const e = b[c.bron] = b[c.bron] || { mw: 0, n: 0 }; e.mw += c.mw; if (!c.fn) e.n += c.n; } const e = Object.entries(b).filter(([, v]) => v.mw > 0).sort((x, y) => y[1].mw - x[1].mw); if (e.length > 1) h += blk('Per netbeheerder', `<div class="breed">${e.map(([n, v]) => hbar(`<b>${esc(sober(n))}</b><small>${aanv(v.n)}</small>`, v.mw / t.mw, e[0][1].mw / t.mw, GW(v.mw))).join('')}</div>`); }
    h += wie(l.filter(c => !c.fm), 'Wie wachten er?', 'het officiële totaal');
    return h + `<div class="acts"><button type="button" class="btn" data-act="copyrij" data-fk="copyrij">${icon('copy')}Kopieer alle rijen</button></div><p class="note bronr">Vermogen en aantallen van de gezamenlijke netbeheerders, stand december 2026. Wat verzonnen is, staat als voorbeeld aangegeven. <button type="button" class="link" data-act="over" data-fk="bron-over">Over de data</button></p>`;
  }
  const rijJaar = c => c.i < 0 ? c.jaar || 9999 : wr.klaar(c.k, c.i, c.d).jaar;
  function tabel(d, l) {
    const s = state.rijSort, k = kVan(d), q = state.rijQ.toLowerCase(); let rows;
    if (d.buurt) { const b = wr.buurt(richt(d)), o = []; for (let i = 0; i < hex.n; i++) if (b.mw[i] > 0.5) { const c = wr.celBuurt(i, richt(d), d.yi); if (c.mw > 0) o.push({ ...c, i, hex: i }); } rows = o.sort((a, b2) => b2.mw - a.mw).slice(0, 400).map(c => ({ ...c, naam: P.plaatsnaam(c.hex), onder: vg[c.ouder.id].name, jaar: wr.klaar(1, hex.gebied[c.hex], richt(d)).jaar })); }
    else rows = l.filter(c => c.mw > 0).map(c => ({ ...c, jaar: rijJaar(c), onder: k ? sober(c.bron) + (c.i < 0 || !vg[c.id].hexes.length ? ', te klein voor de kaart' : '') : '' }));
    const aantal = rows.length; if (!aantal) return ''; if (q) rows = rows.filter(c => c.naam.toLowerCase().includes(q));
    rows.sort((a, b) => s.k === 'naam' ? s.d * a.naam.localeCompare(b.naam, 'nl') : s.d * (a[s.k] - b[s.k]) || b.mw - a.mw);
    const th = (key, t, c = '') => `<th class="${c}"${s.k === key ? ` aria-sort="${s.d > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-act="rijsort" data-v="${key}" data-fk="rs-${key}">${t}</button></th>`;
    const rij = c => { const p = c.hex != null ? [hex.x[c.hex], hex.y[c.hex]] : c.i < 0 ? null : grid.posOf[k ? 'gebied' : 'tennet'](c.i), naam = `${esc(c.naam)}${c.fm && !d.buurt ? ` ${VB}` : ''}`; return `<tr${p && p[0] ? ` data-act="goto" data-x="${p[0].toFixed(1)}" data-y="${p[1].toFixed(1)}"${c.hex == null && k ? ` data-geb="${c.i}"` : ''} tabindex="0" data-fk="rr-${c.id}"` : ''}><td>${c.s < 0 ? naam : P.stChip(c.zw, `<span>${naam}</span>`)}${c.onder ? `<small>${esc(c.onder)}</small>` : ''}</td><td class="r">${GW(c.mw)}</td><td class="r">${nf(c.n)}${c.fn && !c.fm ? '*' : ''}</td><td class="r">${c.jaar === 0 || c.jaar <= state.year ? 'nu' : c.jaar === 9999 ? '?' : c.jaar}</td></tr>`; };
    return `<section class="blk"><div class="blkh"><h3>Langste rijen${d.buurt ? ' ' + VB : ''}</h3><small>${nf(aantal)} ${d.buurt ? 'buurten' : 'gebieden'}</small></div>${k ? `<input type="search" id="rijq" class="inp" placeholder="Filter op ${d.buurt ? 'plaats' : 'gebied'}" aria-label="Filter op ${d.buurt ? 'plaats' : 'gebied'}" value="${esc(state.rijQ)}" autocomplete="off">` : ''}
      <div class="scrollx"><table class="tbl rt"><thead><tr>${th('naam', d.buurt ? 'Buurt' : 'Gebied')}${th('mw', 'Vermogen', 'r')}${th('n', 'Aanvragen', 'r')}${th('jaar', 'Ruimte', 'r')}</tr></thead><tbody>${rows.slice(0, state.listN).map(rij).join('')}</tbody></table></div>
      <p class="note">${rows.length > state.listN ? '<button type="button" class="link" data-act="more" data-fk="more">Toon er 20 meer</button>. ' : ''}${rows.length ? '' : `Geen ${d.buurt ? 'buurt' : 'gebied'} met die naam. `}Ruimte is het jaar waarin ${k ? 'het regionale net en TenneT' : 'TenneT'} weer ruimte ${k ? 'verwachten' : 'verwacht'}. Een vraagteken: nog geen jaar genoemd.${k && !d.buurt ? ' Het teken voor de naam is de status van het zwakste net: het regionale net of dat van TenneT.' : ''}${rows.some(c => c.fn && !c.fm) ? ' Een sterretje: het aantal is niet gemeld en dus een voorbeeld.' : ''}${!d.buurt && rows.some(c => c.fm) ? ' Voorbeeld: de netbeheerder meldt geen vermogen. Dat getal is verzonnen en telt niet mee in het totaal.' : ''}</p></section>`;
  }
  // alleen wat gemeld is, zonder voorbeelden, om in een spreadsheet te plakken
  function kopie() {
    const rows = [['Net', 'Gebied', 'Netbeheerder', 'Richting', 'Wachtrij (MW)', 'Aanvragen', 'Status van dit net', 'Weer ruimte (regionaal net en TenneT)']];
    for (const k of [1, 0]) for (const r of ['A', 'I']) for (const c of wr.lijst(k, r)) if (c.mw > 0 || c.s >= 2) { const j = rijJaar(c); rows.push([k ? 'Regionaal' : 'TenneT', c.naam, c.bron, DIRW[r], c.fm ? 'niet gemeld' : nf(c.mw, 1), c.fn ? 'niet gemeld' : c.n, c.s < 0 ? '' : T.ST_SHORT.echt[c.s], j === 0 ? 'nu' : j === 9999 ? 'onbekend' : j]); }
    rows.push([], ['Bron', T.ATTRIB], ['Stand', opsom(Object.entries(geo.congestie.stand).map(([n, s]) => `${n} ${T.datum(s)}`))]); return rows.map(r => r.join('\t')).join('\n');
  }

  /* ---------- op de kaart en op de telefoon ---------- */
  function zweef(d, u) {
    if (d.req.dirs.length > 1) { const l = d.req.dirs.map(r => wr.cel(kVan(d), u, r, d.yi)); return l.map(c => `${cap1(DIRW[c.d])}: ${c.fm ? 'niet gemeld' : c.mw > 0 ? `${GW(c.mw)}, ${c.fn ? 'aantal niet gemeld' : aanv(c.n)}` : 'geen wachtrij'}`).join('<br>'); }
    const c = d.buurt ? wr.celBuurt(u, richt(d), d.yi) : wr.cel(kVan(d), u, richt(d), d.yi); if (!(c.mw > 0)) return `Geen wachtrij voor ${DIRW[c.d]}${d.buurt ? '<br>Voorbeeld, verzonnen' : ''}`;
    if (d.buurt) return `${GW(c.mw)} in de rij, ${aanv(c.n)}<br>Voorbeeld, verzonnen`; if (c.fm) return `Geen vermogen gemeld<br>Voorbeeld: ${GW(c.mw)}, ${aanv(c.n)}`;
    return `${GW(c.mw)} in de rij voor ${DIRW[c.d]}<br>${c.fn ? 'Aantal aanvragen niet gemeld' : aanv(c.n)}`;
  }
  function kop(d, a) {
    if (a) { const c = celVan(d, a); const s = teken(c); return `<div class="kt s${s}"><i class="ico">${icon('s' + s, '')}</i><span><b>${esc(a.naam)}</b><small>${c.mw > 0 ? `${GW(c.mw)} in de rij, ${aanv(c.n)}${c.fm || c.fn ? ' (voorbeeld)' : ''}` : `Geen wachtrij${d.buurt ? ' (voorbeeld)' : ''}`}</small></span></div>`; }
    const t = wr.totaal(wr.lijst(kVan(d), richt(d), d.yi)); return `<b>${GW(t.mw)} in de wachtrij</b><small>${cap1(DIRW[richt(d)])} ${kVan(d) ? 'op ' + NET[1] : 'bij ' + NET[0]}, ${aanv(t.n)}</small>`;
  }
  return { blok, detail, overzicht, samenvatting, kopie, zweef, kop };
}
