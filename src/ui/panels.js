// panels.js — bouwt de inhoud van het antwoordpaneel: één plek, één gemeente of het hele land.
import { YEARS, CHAIN, FASE, FLEX_UREN, FLEX_MAX, REGIO_MAX, RUIM } from '../model/grid.js';
import * as T from './text.js';
import { plek, plekCode } from './hash.js';
import { createRij, GW } from './rij.js';
import { statusBar, runs, dayChart, seriesChart, yearRow, facts, hbar, blk, chip, chips } from './charts.js';
const { esc, nf, fmtMW, fmtMWh, pct, cap1, uur, icon, lijst, HOME, RUNGS, DIRW, GRANW, ST_SHORT, statusLabels, BRON } = T;
const link = (url, txt) => `<a href="${url}" target="_blank" rel="noopener">${txt}</a>`;

export function createPanels({ geo, grid, state, cur, wr }) {
  const { hex, koppel, gemeenten, places, gebied, tennet, vg } = geo;
  const stChip = (s, label) => `<span class="st s${s}"><i class="ico">${icon('s' + s, '')}</i>${label}</span>`;

  const plaatsnaam = i => {
    const p = places[hex.place[i]], dx = hex.x[i] - p.x, dy = hex.y[i] - p.y, d = Math.hypot(dx, dy) / geo.KM; if (d < 1.4) return p.name;
    const dirs = ['oost', 'zuidoost', 'zuid', 'zuidwest', 'west', 'noordwest', 'noord', 'noordoost'], w = Math.round((((Math.atan2(dy, dx) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4)) % 8;
    return `${p.name} ${dirs[w]}`;
  };

  const officieel = d => d.echt, voorbeeld = d => !d.echt, sober = s => s.replace(', ', ' en ');

  /* ---------- alles over één plek, ook voor vergelijken en de samenvatting ---------- */
  function analyse(sel, d) {
    const ix = grid.chain('hex', sel.hex, sel.geb), g = gebied[ix[1]], s = geo.stationVan(g, sel.hex), k = koppel[s.ks], ev = grid.evaluate(ix, d.els, d.req, d.yi), fy = grid.firstYear(ix, d.els, d.req, d.yi);
    // past het in het peiljaar, dan is ook van belang hoe lang al, en of de ruimte later weer opraakt
    const past = YEARS.map((_, y) => grid.evaluate(ix, d.els, d.req, y).s <= 1); let van = d.yi, tot = d.yi; if (past[d.yi]) { while (van > 0 && past[van - 1]) van--; while (tot < past.length - 1 && past[tot + 1]) tot++; }
    const b = grid.info(ev.b, ix[ev.b], ev.dir), H = grid.hours(ev.b, ix[ev.b], ev.dir, d.yi, d.req.mw && !d.klein ? d.req : null);
    const max = d.req.mw && !d.klein ? grid.maxVan(ix, d.req, d.yi, d.cat) : undefined, over = d.req.mw && !d.klein ? grid.overflow(ix, d.els, d.req, d.yi) : null;
    // wat het langst op slot zit, bepaalt het jaar; dat hoeft niet het knelpunt van nu te zijn
    const laatst = fy === d.yi ? ev : grid.evaluate(ix, d.els, d.req, fy < 0 ? YEARS.length - 1 : fy - 1), na = fy < 0 ? laatst.na : 0, slot = grid.info(laatst.b, ix[laatst.b], laatst.dir);
    return { ix, g, st: s, ks: k, ev, fy, b, slot, H, max, over, q: grid.queue(ev.b, ix[ev.b], [ev.dir], d.yi), n: grid.aantal(ev.b, ix[ev.b], [ev.dir], d.yi), naam: sel.pc || plaatsnaam(sel.hex), gem: gemeenten[hex.gem[sel.hex]], labels: statusLabels(d),
      van, tot, op: past[d.yi] && tot < past.length - 1, fyTxt: fy < 0 ? (na > 2036 && na < 9999 ? String(na) : 'onbekend') : fy > d.yi ? String(YEARS[fy]) : van === 0 ? (d.yi ? 'nu al' : 'nu') : String(YEARS[van]) };
  }
  const ruimteZin = a => (a.slot.k !== a.ev.b ? `Langer nog knelt ${a.slot.het}. ` : '') + (a.fyTxt === 'onbekend' ? `${sober(a.slot.bron)} noemt nog geen jaar waarin er weer ruimte is.` : `Verwachte ruimte: ${a.fyTxt}.`);
  const bezet = b => b.B > b.C ? `${nf(b.B)} MW nodig, ${nf(b.C)} MW kan` : `${nf(b.B)} van ${nf(b.C)} MW bezet`;
  const mis = b => b.nu === 2 ? `${sober(b.bron)} onderzoekt hoeveel er nog bij kan op ${b.het}. Nieuwe aanvragen komen op de wachtrij.` : `Op ${b.het} is een tekort.`;

  function verdict(d, a) {
    const { ev, b, over } = a, s = ev.s, het = cap1(b.het), klem = over && runs(over.over.map(v => v > 0)), piek = klem && !klem.all ? `tussen ${uur(klem.start)} en ${uur(klem.end)}` : 'op piekuren';
    if (d.klein) {
      const een = HOME[state.home].een, later = b.vanaf > state.year && b.vanaf < 9999, plan = b.echt ? ruimteZin(a) : later ? `De verzwaring staat gepland voor ${b.vanaf}.` : 'Er is nog geen verzwaring gepland.';
      if (d.zwaar) return [['Ja, een zwaardere aansluiting kan', 'Ja, maar het net is krap', 'Reken op wachttijd', 'U komt op de wachtlijst'][s],
        [`De netbeheerders melden ruimte op het regionale net en het hoogspanningsnet. Of de kabel in uw straat het aankan, bekijkt ${esc(sober(a.g.rnb))} bij uw aanvraag.`, `Op ${b.het} is de ruimte beperkt, maar er is nog geen wachtlijst. Wacht niet te lang met aanvragen.`,
          `${mis(b)} Sinds 1 juli 2026 geldt dat ook voor huishoudens. ${plan}`, `${mis(b)} ${plan} Kijk eerst of ${een} binnen uw huidige aansluiting ${state.home === 'zon' ? 'passen' : 'past'}.`][s]];
      if (d.dir === 'I') return [['Ja, terugleveren kan', 'Ja, het kan nog net', 'Ja, maar reken op uitval', 'Voorlopig beperkt'][s],
        ['Het net in deze buurt kan uw zonnestroom aan, ook op zonnige middagen.', 'Op zonnige dagen is het net in deze buurt bijna vol, maar het past.', 'Op zonnige middagen zit het net hier vol. Uw omvormer schakelt dan soms af.', 'Het net in deze buurt kan geen extra teruglevering aan. ' + plan][s]];
      return [['Ja, dat kan', 'Ja, het kan nog net', 'Ja, met slim sturen', 'Eerst moet het net zwaarder'][s],
        [`Er is ruimte in deze buurt voor ${een}.`, `Het net in deze buurt is krap, maar ${een} past nog.`, `Het net zit hier op piekuren vol. Met slimme sturing past ${een} wel.`, `Het net in deze buurt is overbelast. ${plan}`][s]];
    }
    const rij = a.q > 0 ? s >= 2 ? ` In de wachtrij: ${GW(a.q)}.` : ` Er lopen al aanvragen voor ${GW(a.q)}.` : '';
    if (!d.req.mw) return [statusLabels(d)[s], b.echt ? [`${b.bron} meldt hier ruimte voor ${DIRW[d.dir]}.${rij}`, `${b.bron} meldt hier beperkte ruimte voor ${DIRW[d.dir]}.${rij}`, `${mis(b)}${rij} ${ruimteZin(a)}`, `${mis(b)}${rij} ${ruimteZin(a)}`][s]
      : [`Hier is ruimte voor ${DIRW[d.dir]}.`, `${het} is bijna vol.`, `${het} zit op piekuren vol.`, `${het} zit vol.`][s]];
    const tePlus = s >= 2 && b.nu < 2 && ev.na === 9999 && a.max > 0;
    return [[`Ja, ${fmtMW(d.mw)} past`, `Ja, ${fmtMW(d.mw)} past nog net`, d.dir === 'B' ? 'Kan met afspraken over tijden' : 'Alleen buiten de piek', tePlus ? `Nee, ${fmtMW(d.mw)} is te veel` : 'Nee, u komt op de wachtlijst'][s],
      [`De netbeheerders melden hier ruimte.${rij}`, d.yi && a.van > 0 ? `Sinds ${YEARS[a.van]} verwacht ${b.bron} hier weer ruimte. De wachtrij gaat voor.` : `Op ${b.het} is de ruimte beperkt, maar er is nog geen tekort.${rij}`,
        tePlus ? `Er is nog geen tekort, maar voor uw vraag is er ${piek} te weinig ruimte.` : `${mis(b)} Naar schatting knelt het ${piek}. Buiten die uren kan een flexibel contract uitkomst bieden.`,
        tePlus ? `Er is nog geen tekort, maar meer dan ${fmtMW(a.max)} past hier niet.` : `${mis(b)} ${ruimteZin(a)}`][s]];
  }

  function factList(d, a) {
    const { ev, b, max } = a, f = [];
    if (d.klein) {
      const H = a.H, peak = H && runs(H.base.map(v => v >= Math.max(...H.base) * 0.9));
      f.push([d.zwaar ? 'Op de wachtlijst' : 'Wat telt', d.zwaar ? (ev.s < 2 ? 'Nee' : 'Ja') : 'Uw buurt', d.zwaar ? 'volgens de regels van juli 2026' : 'straat en wijkstation']);
      if (b.echt) f.push(['Ruimte vanaf', cap1(a.fyTxt), a.fyTxt === 'onbekend' ? 'geen jaar genoemd' : a.fyTxt.startsWith('nu') ? 'er is geen tekort' : 'volgens ' + a.slot.bron]); else f.push(['Drukste uren', peak && !peak.all ? `${String(peak.start).padStart(2, '0')}–${String(peak.end || 24).padStart(2, '0')} uur` : 'hele dag', d.dir === 'I' ? 'op een zonnige dag' : 'op een winterdag']);
      f.push([ev.s < 2 ? 'Krapste schakel' : 'Knelpunt', CHAIN[ev.b].short, b.echt ? 'officiële cijfers' : pct(ev.r) + ' op de piek']);
      return facts(f);
    }
    if (max !== undefined) f.push([`Past ${d.yi ? 'dan' : 'nu'} hooguit`, max === null ? 'Onbekend' : max > 0 ? fmtMW(max) + (d.cat.gran === 'gebied' && max >= REGIO_MAX ? ' of meer' : '') : 'Niets', max === null ? a.q > 0 || d.yi && b.nu >= 2 ? 'hangt af van de aanvragen' : 'de netbeheerder geeft geen getal' : max > 0 ? `u vraagt ${fmtMW(d.mw)}` : 'nieuwe aanvragen wachten']);
    f.push([ev.s >= 2 ? 'Knelpunt' : 'Krapste schakel', CHAIN[ev.b].short, b.echt ? (b.C && !d.yi ? bezet(b) : 'van ' + b.bron) : `${pct(ev.r)} op de piek`]);
    if (a.op) f.push(['Ruimte tot', String(YEARS[a.tot + 1]), 'dan raakt de ruimte op']);
    else f.push(['Ruimte vanaf', cap1(a.fyTxt), a.fyTxt === 'onbekend' ? 'geen jaar genoemd' : a.fyTxt.startsWith('nu') ? 'er is geen tekort' : 'volgens ' + (a.slot.bron || 'het voorbeeld')]);
    if (max === undefined) f.push([ev.s >= 2 || !(a.q > 0) ? 'Wachtrij' : 'Al aangevraagd', a.q > 0 ? fmtMW(a.q) : b.echt && b.W === null && ev.s >= 2 ? 'niet gemeld' : 'geen', a.n > 0 ? nf(a.n) + ' aanvragen' : a.q > 0 ? 'aantal niet gemeld' : 'gemeld voor dit gebied']);
    return facts(f);
  }

  function dayBlock(d, a) {
    const { H, b, over, ev } = a, mine = !!d.req.mw && !d.klein, kop = mine ? 'Uw dag op de krapste schakel' : 'De dag op de krapste schakel';
    if (!H) return b.echt ? blk(kop, `<p class="leeg">${d.yi && b.C ? `Hoeveel ruimte er in ${state.year} bij komt, geeft ${esc(b.bron)} nog niet op.` : `${esc(b.bron)} geeft voor dit gebied wel een status, maar geen capaciteit.`}</p>`) : '';
    const ks = over ? runs(over.over.map(v => v > 0)) : null, lucht = runs(H.base.map(v => v < 0.85)), hoogst = Math.max(...H.sum); let note;
    if (mine && ev.s >= 2 && b.nu >= 2 && hoogst <= 1) note = a.q > 0 ? `Er lijkt plek, maar die is al vergeven: in de wachtrij staat nog <b>${fmtMW(a.q)}</b>.` : 'De netbeheerder meldt toch een tekort. De status gaat voor.';
    else if (mine && over && over.mw > 0) note = ks.all ? `Er is de hele dag te weinig ruimte, tot ${fmtMW(over.mw)} tegelijk.` : `Tussen <b>${uur(ks.start)}</b> en <b>${uur(ks.end)}</b> komt u tot <b>${fmtMW(over.mw)}</b> tekort${ks.n > ks.len ? ', en op enkele losse uren ook' : ''}.`;
    else if (mine) note = hoogst <= 1 ? 'Uw vraag blijft op elk uur onder de lijn.' : 'Op de drukste uren gaat het over de lijn heen.';
    else note = !lucht ? 'Op geen enkel uur is hier lucht.' : lucht.all ? 'De belasting blijft de hele dag onder 85%.' : `Lucht tussen ${uur(lucht.start)} en ${uur(lucht.end)}.`;
    return blk(kop, dayChart(H, { mine, dir: ev.dir, name: b.name }), `${note} ${b.echt ? 'De piek komt van de netbeheerder, de verdeling over de dag is een schatting.' : 'Voorbeeldcijfers.'}`);
  }

  function chainBlock(d, a) {
    const kv = [`${a.ks.kvE}–${a.st.kv} kV`, '50–10 kV', '10/0,4 kV', '0,4 kV'], rt = geo.route(a.st.id);
    const via = [`EHS-net, koppelstation ${a.ks.name} en HS-net${rt.km > 1 ? `, ${nf(Math.round(rt.km))} km lijn` : ''}`, `Onderstation ${a.g.station} en de middenspanningskabels`, '', ''];
    const you = d.keten ? `<li class="cr you"><span class="cg">${icon(d.view === 'thuis' ? 'thuis' : d.view === 'opwek' ? 'opwek' : 'bedrijf')}</span><div class="cb"><b>${d.klein ? 'Uw woning' : d.view === 'regio' ? cap1(T.AUD[state.aud].een) : 'U'}</b>${d.wil ? ` · ${fmtMW(d.mw)} ${DIRW[d.dir]}` : ''}</div></li>` : '';
    let h = '';
    CHAIN.forEach((m, k) => {
      const on = d.els.includes(k), e = grid.evaluate(a.ix, [k], { mw: 0, dirs: d.req.dirs }, d.yi), el = grid.info(k, a.ix[k], e.dir), g = k === 2 ? '<span class="tfs"></span>' : `<span class="cbus c${m.group}"></span>`;
      if (!on) h += `<li class="cr off"><span class="cg">${g}</span><div class="cb"><b>${m.short}</b><span class="kv">${kv[k]}</span>${m.echt ? stChip(e.s, ST_SHORT.echt[e.s]) : '<span class="geen">geen open cijfers</span>'}</div></li>`;
      else {
        const x = [], q = grid.queue(k, a.ix[k], d.req.dirs, d.yi), n = grid.aantal(k, a.ix[k], d.req.dirs, d.yi), r = e.r, pl = grid.plannen(k, a.ix[k], d.req.dirs).filter(p => p.year >= state.year);
        if (via[k]) x.push(via[k]); if (q > 0) x.push(`${e.s >= 2 ? 'wachtrij' : 'al aangevraagd'} ${fmtMW(q)}${n ? `, ${nf(n)} aanvragen` : ''}`);
        if (el.C && !d.yi) x.push(bezet(el));
        if (pl.length) x.push(pl.length === 1 ? `uitbreiding klaar in ${pl[0].year}` : `${pl.length} uitbreidingen, de eerste in ${pl[0].year}`); else if (e.s >= 2) x.push('nog geen uitbreiding gemeld');
        h += `<li class="cr s${e.s}" style="--c:var(--s${e.s})"><span class="cg">${g}</span><div class="cb"><div class="ct"><b>${esc(el.name)}</b><span class="kv">${kv[k]}</span>${k === a.ev.b && a.ev.s >= 2 ? '<span class="flag">Knelpunt</span>' : ''}</div>
          <div class="cm">${stChip(e.s, cap1((m.echt ? ST_SHORT.echt : ST_SHORT.voorbeeld)[e.s]))}${r >= 0 ? `<span class="meter" data-tip="Bezet op het drukste moment|${pct(r)} van de capaciteit. Het streepje is 100%."><i style="width:${(Math.min(r, 1.3) / 1.3 * 100).toFixed(1)}%"></i><em></em></span><span class="pct">${pct(r)}</span>` : ''}</div>${x.length ? `<p>${esc(cap1(x.join(' · ')))}</p>` : ''}</div></li>`;
      }
      if (d.keten && k === d.cat.at) h += you;
    });
    const bron = [d.els.includes(0) ? `TenneT (${T.datum(geo.congestie.stand.TenneT)})` : '', d.els.includes(1) ? lijst(a.g.rnb.split(', ')) + (geo.congestie.stand[a.g.rnb] ? ` (${T.datum(geo.congestie.stand[a.g.rnb])})` : '') : ''].filter(Boolean);
    return blk('De keten tot het landelijke net', `<ol class="chain">${h}</ol>`, bron.length ? `Cijfers van ${lijst(bron.map(esc))}.` : 'Deze twee schakels zijn een voorbeeld: er bestaan geen open cijfers over.');
  }

  // de prognose van de netbeheerder zelf, waar die er is
  function reeksBlock(d, a) {
    if (d.klein && !d.zwaar) return ''; const k = [a.ev.b, ...d.els].find(k => CHAIN[k].echt && grid.info(k, a.ix[k], a.ev.dir).reeks); if (k == null) return '';
    const b = grid.info(k, a.ix[k], a.ev.dir);
    return blk('Ruimte en vraag tot 2036', seriesChart(b, d.yi), `Prognose van ${esc(b.bron)} voor ${esc(b.het)}. De lijn is wat het net aankan.`);
  }

  function forecast(d, a) {
    const cells = YEARS.map((y, yi) => {
      const e = grid.evaluate(a.ix, d.els, d.req, yi), pr = d.els.flatMap(k => grid.plannen(k, a.ix[k], d.req.dirs)).filter(p => p.year === y);
      return { s: e.s, proj: pr.length, tip: `${y}: ${a.labels[e.s].toLowerCase()}|` + (pr.length ? 'Klaar: ' + pr.slice(0, 3).map(p => p.naam).join(' · ') + (pr.length > 3 ? ` en ${pr.length - 3} meer` : '') : e.s ? 'Krapste schakel: ' + CHAIN[e.b].long.toLowerCase().replace('tennet', 'TenneT') : 'Alle schakels hebben ruimte') };
    });
    const pl = d.els.filter(k => CHAIN[k].echt).flatMap(k => grid.plannen(k, a.ix[k], d.req.dirs)).filter(p => p.year >= state.year), eerst = [...pl.filter(p => p.k === 1), ...pl.filter(p => p.k === 0)].sort((x, y) => x.year - y.year).slice(0, 5);
    return blk('Vooruitblik op deze plek', yearRow(cells, d.yi) + (eerst.length ? `<ul class="plan">${eerst.map(p => `<li><b>${p.year}</b><span>${esc(p.naam)}<small>${p.k ? esc(a.g.name) : 'TenneT'}${p.fase ? ', ' + FASE[p.fase] : ''}</small></span></li>`).join('')}</ul>` : ''), `Een ruit is een uitbreiding die dat jaar klaar is.${pl.length > eerst.length ? ` Hier staan er ${pl.length} gepland, dit zijn de eerste.` : ''} Klik op een jaar om de kaart mee te nemen.`);
  }

  /* ---------- wat kunt u doen ---------- */
  function options(d, a) {
    const o = [], { ev, over, b } = a, s = ev.s, v = d.view, dso = d.cat.gran !== 'tennet', rnb = a.g.rnb.replace(', ', ' en ');
    if (d.klein) {
      if (d.zwaar) {
        if (s >= 2) o.push(['Blijf binnen uw huidige aansluiting', `Dan is er geen wachtlijst. ${state.home === 'zon' ? '' : `Volgens ${link(BRON.fase, 'CE Delft')} past ${HOME[state.home].een} in de meeste huizen op één fase, als die slim stuurt. `}<button type="button" class="link" data-act="zwaar" data-v="0" data-fk="naar-huidig">Bekijk of dat past</button>`], ['Vraag de verzwaring wel vast aan', `De volgorde hangt af van de datum van uw aanvraag. ${link(BRON.juli, 'Zo werkt de wachtlijst')}`]);
        else o.push(['Vraag de verzwaring aan bij ' + esc(rnb), 'U hebt hier nu geen wachtlijst.']);
      } else if (d.dir === 'I') {
        o.push(['Meld uw panelen aan', `Dat is wettelijk verplicht en kan op ${link('https://www.energieleveren.nl/', 'energieleveren.nl')}. Ook een thuisbatterij meldt u daar aan.`]);
        if (s >= 1) o.push(['Gebruik uw stroom zelf', 'Zet de wasmachine, boiler of auto aan op zonnige uren.']);
        if (s >= 2) o.push(['Kijk naar een thuisbatterij', 'Die slaat de middagpiek op, zodat uw omvormer minder vaak afschakelt.']);
      } else {
        const l = runs(a.H.base.map(x => x < 0.85));
        o.push([`Geef uw ${HOME[state.home].label.toLowerCase()} door aan ${esc(rnb)}`, 'Dat hoeft nog niet, maar zo weet de netbeheerder waar het net zwaarder moet.']);
        if (s >= 1) o.push([state.home === 'laadpaal' ? 'Laad buiten de avondpiek' : 'Spreid uw verbruik over de dag', l && !l.all ? `In uw buurt is lucht tussen ${uur(l.start)} en ${uur(l.end)}.` : 'Dat houdt de piek in uw straat laag.']);
        if (s >= 2) o.push([state.home === 'laadpaal' ? 'Kies een lader die meebeweegt met het net' : 'Kies een warmtepomp met slimme sturing', 'Die schakelt terug als het net vol zit. U merkt er weinig van.']);
        if (s === 3) o.push([state.home === 'laadpaal' ? 'Laad op één fase' : 'Kijk naar een hybride warmtepomp', state.home === 'laadpaal' ? 'Dat vraagt 3,6 kW in plaats van 11 kW. Laden duurt langer, maar een nacht is meestal genoeg.' : 'Die vraagt minder vermogen en past vaker.']);
      }
      return o;
    }
    if (v === 'regio' || v === 'expert' || !d.keten) return o;
    if (s === 0) o.push(['Vraag een offerte aan', `${a.op ? `Vanaf ${YEARS[a.tot + 1]} is hier geen ruimte meer voor nieuwe aanvragen. ` : ''}Ruimte ligt pas vast bij een getekende offerte van ${esc(dso ? rnb : 'TenneT')}.`]);
    if (s === 1) o.push(['Wacht niet te lang', a.op ? `Vanaf ${YEARS[a.tot + 1]} is hier geen ruimte meer voor nieuwe aanvragen. Wie eerst aanvraagt, gaat voor.` : `Vraag een offerte aan bij ${esc(dso ? rnb : 'TenneT')}. De laatste ruimte gaat op volgorde van aanvraag.`]);
    if (s >= 2) {
      const k = over && runs(over.over.map(x => x > 0));
      if (dso && s === 2) o.push(['Vraag blokstroom aan', `Transport in vaste tijdsblokken, tegen een lager tarief.${k && !k.all ? ` Hier werkt dat buiten ${uur(k.start)}–${uur(k.end)}.` : ''} ${link(BRON.rvo, 'Over flexibele contracten')}`]);
      if (!dso) o.push(['Vraag een tijdsduurgebonden contract aan', `U hebt minstens 85% van de uren transport, voor ongeveer de helft van het tarief. TenneT meldt uiterlijk een dag vooraf wanneer het niet kan. ${link(BRON.acm, 'Overzicht van de ACM')}`]);
      if (s === 3) o.push(['Schrijf u in voor de wachtrij', `${a.q > 0 ? `Op ${esc(b.het)} wacht nu ${fmtMW(a.q)}${a.n ? `, verdeeld over ${nf(a.n)} aanvragen` : ''}.` : 'U houdt uw plek op datum van aanvraag.'} ${link(BRON.prio, 'Wie krijgt voorrang?')}`]);
      if (over && over.mw > 0 && over.deel < 0.6 && d.dir !== 'B') o.push([d.dir === 'I' ? `Sla de piek op: ${fmtMWh(over.mwh)} opslag` : `Vang uw piek op: ${fmtMWh(over.mwh)} opslag`, d.dir === 'I' ? `Met een batterij van ${fmtMW(over.mw)} en ${fmtMWh(over.mwh)} hoeft u op een zonnige dag niets af te schakelen.` : `Een batterij achter de meter van ${fmtMW(over.mw)} en ${fmtMWh(over.mwh)} dekt naar schatting het tekort op een winterse werkdag.`]);
      if (v === 'bedrijf' && state.own !== 'flex' && state.own !== 'nacht') {
        const alt = ['nacht', 'flex'].find(w => grid.evaluate(a.ix, d.els, d.withOwn(w), d.yi).s <= 1);
        if (alt) o.push(['Verschuif uw verbruik', `Met hetzelfde vermogen ${alt === 'nacht' ? "'s nachts" : 'buiten de piek'} past het wel. <button type="button" class="link" data-act="own" data-v="${alt}" data-fk="alt-own">Reken daarmee</button>`]);
      }
      if (v === 'bedrijf') o.push(['Deel ruimte met de buren', 'Sinds 1 januari 2026 kunnen bedrijven samen één groepscontract sluiten en de ruimte onderling verdelen.']);
      if (v === 'opwek' && d.dir === 'I') o.push(['Deel de aansluiting', 'Zon en wind pieken zelden tegelijk. Met cable pooling passen ze samen op één kabel.']);
      if (d.dir === 'B' && state.batt === 'vrij') { const e = grid.evaluate(a.ix, d.els, d.battNet(), d.yi); if (e.s < s) o.push(['Laat de batterij meebewegen met het net', `Laden in de dalen en leveren op de piek geeft hier: ${statusLabels(d)[e.s].toLowerCase()}. <button type="button" class="link" data-act="batt" data-v="net" data-fk="alt-batt">Reken daarmee</button>`]); }
    }
    return o;
  }
  const optBlock = o => o.length ? blk('Wat kunt u doen?', `<ul class="opts">${o.map(([t, p]) => `<li><b>${t}</b><span>${p}</span></li>`).join('')}</ul>`) : '';

  function nearBlock(d, sel, s) {
    if (!d.keten || !s || d.klein || d.view === 'expert' || !d.req.mw) return '';
    const l = grid.nearby(d, sel, cur.statusUnits(), 5).filter(p => p.km > 0.8 || s > 1).slice(0, 4); if (!l.length) return '';
    const nm = p => d.gran === 'tennet' ? naamVan('tennet', p.u, d) : plaatsnaam(p.hex);
    return blk(s > 1 ? 'Dichtstbijzijnde plekken waar het past' : 'Andere plekken waar het past', `<div class="near">${l.map(p => `<button type="button" data-act="goto" data-x="${p.x.toFixed(1)}" data-y="${p.y.toFixed(1)}" data-fk="near-${p.u}">${stChip(p.s, '')}<b>${esc(nm(p))}</b><span>${p.max > 0 ? 'tot ' + fmtMW(p.max) : p.max === null ? 'geen getal' : ''}</span><span>${nf(Math.max(1, Math.round(p.km)))} km</span></button>`).join('')}</div>`);
  }

  function summary(d, a) {
    if (d.view === 'wachtrij') return rij.samenvatting(d, a);
    const [h, p] = verdict(d, a), naam = `${a.naam} (${a.gem.name})`;
    return [`Stroomzicht, ${naam}, peiljaar ${state.year}`, `Vraag: ${vraag(d)}`, `${h}. ${p}`, a.max !== undefined ? `Past hooguit: ${a.max === null ? 'geen getal bekend' : a.max > 0 ? fmtMW(a.max) : 'niets'}` : '', `${a.ev.s >= 2 ? 'Knelpunt' : 'Krapste schakel'}: ${a.b.name}`, `Ruimte vanaf: ${a.fyTxt}${a.op ? `, tot ${YEARS[a.tot + 1]}` : ''}`, a.q > 0 ? `Wachtrij: ${fmtMW(a.q)}${a.n ? `, ${nf(a.n)} aanvragen` : ''}` : '', `Voedingsgebied ${a.g.name}, station ${a.g.station}, netbeheerder ${a.g.rnb}`,
      officieel(d) ? `Bron: ${T.ATTRIB} Indicatief, vraag altijd een offerte aan.` : '', voorbeeld(d) ? 'Let op: wijkstation en straat zijn voorbeeldcijfers.' : ''].filter(Boolean).join('\n').replace(/\u00a0/g, ' ');
  }
  function vraag(d) {
    if (d.view === 'wachtrij') return `wachtrij voor ${DIRW[d.dir]} ${d.els[0] ? 'op het regionale net' : 'bij TenneT'}`;
    if (!d.keten) return `${RUNGS.find(r => r.k === state.level).name}, ${DIRW[d.dir]}`;
    if (d.klein) return HOME[state.home].een + (d.zwaar ? ' met een zwaardere of nieuwe aansluiting' : ' binnen de huidige aansluiting');
    if (d.view === 'opwek') return `${T.TECH[state.tech][1]} van ${fmtMW(d.mw)}`;
    if (d.view === 'regio') return `${T.AUD[state.aud].een}, ${DIRW[d.dir]}`;
    if (d.view === 'expert') return `keten tot ${d.cat.punt}, ${DIRW[d.dir]}`;
    return `${fmtMW(d.mw)} ${DIRW[d.dir]}${d.dir === 'A' ? `, ${T.OWNS[state.own][0].toLowerCase()}` : ''}`;
  }

  const voorbeeldNote = d => !voorbeeld(d) ? '' : `<p class="vb"><b>Voorbeeld</b> Over het net in uw straat bestaan geen open cijfers. Deze kleuren zijn verzonnen en zeggen dus niets over uw adres.</p>`;

  function detail(d) {
    const sel = state.sel, a = analyse(sel, d), [h, p] = verdict(d, a), s = a.ev.s, saved = state.saved.includes(plekCode(sel));
    const kop = `<header class="phead"><div><h2>${esc(a.naam)}</h2><p>${a.gem.name === a.naam ? '' : esc(a.gem.name) + ' · '}voedingsgebied ${esc(a.g.name)} · ${esc(a.g.rnb)}</p></div>
        <button type="button" class="iconbtn" data-act="save" data-fk="save" aria-pressed="${saved}" data-tip="${saved ? 'Uit de vergelijking halen' : 'Bewaren om te vergelijken'}" aria-label="${saved ? 'Uit de vergelijking halen' : 'Bewaren om te vergelijken'}">${icon('pin')}</button>
        <button type="button" class="iconbtn" data-act="unsel" data-fk="unsel" aria-label="Sluit deze plek">${icon('close')}</button></header>`;
    return d.view === 'wachtrij' ? kop + rij.detail(d, a) : `${kop}
      <div class="verdict v${s}"><i class="ico">${icon('s' + s, '')}</i><div><h3>${esc(h)}</h3><p>${esc(p)}</p></div></div>
      ${voorbeeldNote(d)}${factList(d, a)}${optBlock(options(d, a))}${officieel(d) ? rij.blok(d, a) : ''}${chainBlock(d, a)}${forecast(d, a)}${reeksBlock(d, a)}${dayBlock(d, a)}${nearBlock(d, sel, s)}
      <div class="acts"><button type="button" class="btn" data-act="copy" data-fk="copy">${icon('copy')}Kopieer samenvatting</button>${d.view === 'regio' ? `<button type="button" class="btn" data-act="gem" data-v="${a.gem.id}" data-fk="naar-gem">${icon('regio')}Gemeente ${esc(a.gem.name)}</button>` : ''}</div>`;
  }

  /* ---------- een gemeente ---------- */
  // de wachtrij van een voedingsgebied telt mee naar het deel van de adressen dat in de gemeente ligt
  function gemStats(g, d, yi = d.yi) {
    const u = yi === d.yi ? cur.statusUnits() : cur.unitsAt(yi), w = d.weight, sh = grid.distribution(u, w, g.hexes), byVg = new Map();
    for (const i of g.hexes) { const v = gebied[hex.gebied[i]].vg, e = byVg.get(v); if (e) { e.adr += hex.adr[i]; if (hex.adr[i] > e.top) { e.top = hex.adr[i]; e.hex = i; } } else byVg.set(v, { adr: hex.adr[i], top: hex.adr[i], hex: i }); }
    let q = 0; for (const [v, e] of byVg) q += grid.unitQueue('gebied', hex.gebied[e.hex], d.req.dirs, yi) * (vg[v].adr ? e.adr / vg[v].adr : 0);
    return { sh, q, byVg };
  }
  function gemeente(d) {
    const g = gemeenten[state.gem], labels = statusLabels(d), { sh, q, byVg } = gemStats(g, d), per = YEARS.map((_, y) => gemStats(g, d, y).sh);
    const vrij = per.findIndex((p, y) => y >= d.yi && p[0] + p[1] >= 0.75), delen = [...byVg].filter(([, e]) => e.adr > g.adr * 0.01).sort((a, b) => b[1].adr - a[1].adr), perT = new Map(), tn = [];
    for (const i of g.hexes) { const t = gebied[hex.gebied[i]].tennet, nm = naamVan('tennet', t, d), e = perT.get(nm); if (e) e.adr += hex.adr[i]; else perT.set(nm, { t, adr: hex.adr[i] }); }
    for (const e of [...perT.values()].sort((a, b) => b.adr - a.adr)) if (e.adr > g.adr * 0.03) tn.push(e.t);
    const proj = [...delen.flatMap(([, e]) => grid.plannen(1, hex.gebied[e.hex], d.req.dirs)), ...tn.flatMap(t => grid.plannen(0, t, d.req.dirs))].filter((p, i, l) => p.year >= state.year && l.indexOf(p) === i).sort((a, b) => a.year - b.year || a.k - b.k);
    const worst = sh[2] + sh[3], ew = T.AUD[state.aud].een;
    const rij = ([v, e]) => { const i = hex.gebied[e.hex], x = grid.evaluate(grid.chain('gebied', i), [1], { mw: 0, dirs: d.req.dirs }, d.yi), n = grid.info(1, i, d.req.dirs[0]), w = grid.unitQueue('gebied', i, d.req.dirs, d.yi); return `<tr data-act="goto" data-x="${hex.x[e.hex]}" data-y="${hex.y[e.hex]}" tabindex="0" data-fk="gs-${v}"><td>${stChip(x.s, esc(vg[v].name))}</td><td class="r">${pct(e.adr / g.adr)}</td><td class="r">${w > 0 ? fmtMW(w) : '–'}</td><td class="r">${n.vanaf === 0 ? 'nu' : n.vanaf === 9999 ? '?' : n.vanaf <= state.year ? 'nu' : n.vanaf}</td></tr>`; };
    return `<header class="phead"><div><h2>${esc(g.name)}</h2><p>${esc(g.prov)} · ${esc(g.op)} · ${nf(Math.round(g.adr / 100) * 100)} adressen</p></div><button type="button" class="iconbtn" data-act="ungem" data-fk="ungem" aria-label="Sluit deze gemeente">${icon('close')}</button></header>
      <p class="lead">${worst < 0.02 ? `Er is overal in ${esc(g.name)} ruimte voor ${ew}.` : `Op ${pct(worst)} van ${d.weight === 'adr' ? 'de adressen' : 'het grondgebied'} ${/^\d+ nieuwe/.test(ew) ? 'komen' : 'komt'} ${ew} ${d.yi ? `in ${state.year}` : 'nu'} op de wachtlijst.`}</p>
      ${statusBar(sh, labels, 'big')}<ul class="rows">${labels.map((l, i) => `<li>${stChip(i, l)}<b>${pct(sh[i])}</b></li>`).join('')}</ul>
      ${facts([['Wachtrij', q > 0.05 ? fmtMW(q) : 'Geen', 'bij de netbeheerder, naar adressen'], ['Ruimte vanaf', vrij < 0 ? 'Na 2036' : vrij ? String(YEARS[vrij]) : 'Nu', 'op driekwart van de plekken'], ['Voedingsgebieden', nf(delen.length), 'in de gemeente']])}
      ${blk('Hoogspanning', tn.map(t => { const n = grid.info(0, t, d.req.dirs[0]), w = grid.queue(0, t, d.req.dirs, d.yi); return `<div class="hsr">${stChip(grid.evaluate(grid.chain('tennet', t), [0], { mw: 0, dirs: d.req.dirs }, d.yi).s, esc(naamVan('tennet', t, d)))}<small>${w > 0 ? 'wachtrij bij TenneT ' + fmtMW(w) + ', ' : ''}${n.vanaf === 0 || n.vanaf <= state.year ? 'geen tekort' : n.vanaf === 9999 ? 'ruimte onbekend' : 'ruimte vanaf ' + n.vanaf}</small></div>`; }).join(''))}
      ${blk('Van jaar tot jaar', `<div class="years">${per.map((p, y) => `<button type="button" data-act="year" data-v="${YEARS[y]}" data-fk="gy-${y}" class="${y === d.yi ? 'cur' : ''}" aria-label="${YEARS[y]}: ${pct(p[0] + p[1])} heeft ruimte" data-tip="${YEARS[y]}|${p.map((v, i) => `${labels[i]} ${pct(v)}`).join(' · ')}"><span>${[3, 2, 1, 0].map(i => `<i style="flex:${p[i].toFixed(3)} 1 0;background:var(--s${i})"></i>`).join('')}</span><small>’${String(YEARS[y]).slice(2)}</small></button>`).join('')}</div>`)}
      ${blk('Regionaal net', `<div class="scrollx"><table class="tbl"><thead><tr><th>Voedingsgebied</th><th class="r">Adressen</th><th class="r">Wachtrij</th><th class="r">Ruimte</th></tr></thead><tbody>${delen.map(rij).join('')}</tbody></table></div>`, 'Wachtrij van het hele voedingsgebied, ook buiten de gemeente. Heeft het regionale net ruimte, dan wachten aanvragen vaak nog op TenneT. Een vraagteken: de netbeheerder noemt nog geen jaar.')}
      ${proj.length ? blk('Geplande uitbreidingen', `<ul class="plan">${proj.slice(0, 12).map(p => `<li><b>${p.year}</b><span>${esc(p.naam)}<small>${p.k ? esc(vg[p.doel].name) : 'TenneT, hoogspanning'}${p.fase ? ', ' + FASE[p.fase] : ''}</small></span></li>`).join('')}</ul>`, proj.length > 12 ? `De eerste 12 van ${proj.length}.` : '') : ''}
      <div class="acts"><button type="button" class="btn" data-act="copygem" data-fk="copygem">${icon('copy')}Kopieer cijfers</button></div>`;
  }
  function gemText(d) {
    const g = gemeenten[state.gem], labels = statusLabels(d), rows = [['Gemeente', g.name], ['Provincie', g.prov], ['Netbeheerder', g.op], ['Adressen', Math.round(g.adr)], ['Vraag', vraag(d)], [], ['Jaar', ...labels, 'Wachtrij bij de netbeheerder (MW)']];
    YEARS.forEach((y, i) => { const s = gemStats(g, d, i); rows.push([y, ...s.sh.map(pct), nf(s.q, 1)]); }); rows.push([], ['Bron', T.ATTRIB]);
    return rows.map(r => r.join('\t')).join('\n');
  }

  /* ---------- het hele land ---------- */
  const naamVan = (gran, u, d) => gran === 'hex' ? plaatsnaam(u) : gran === 'gebied' ? gebied[u].name : d.req.dirs[0] === 'I' ? tennet[u].nameI : tennet[u].name;
  const zoekblok = d => `<div class="cta"><b>Waar gaat het om?</b><span>Zoek een postcode, plaats of ${d.view === 'regio' ? 'gemeente' : 'station'}, of klik op de kaart.</span><div class="ctab"><button type="button" class="btn prim" data-act="zoek" data-fk="zoek">${icon('search')}Zoek een plek</button>${navigator.geolocation && window.self === window.top ? `<button type="button" class="btn" data-act="hier" data-fk="hier">${icon('hier')}Mijn locatie</button>` : ''}</div></div>`;
  const rij = createRij({ geo, grid, state, wr, P: { forecast, zoekblok, plaatsnaam, stChip } });
  function overview(d) {
    if (d.view === 'wachtrij') return rij.overzicht(d);
    const v = d.view, labels = statusLabels(d), sh = grid.distribution(cur.statusUnits(), d.weight), ok = sh[0] + sh[1]; let h = '';
    const wat = d.klein ? HOME[state.home].een + (d.zwaar ? ' met zwaardere aansluiting' : '') : d.req.mw ? vraag(d).replace(/, .*/, '') : DIRW[d.dir];
    h += `<header class="phead"><div><h2>${d.wil ? `${cap1(wat)} ${/^(zonnepanelen|\d+ nieuwe)/.test(wat) ? 'passen' : 'past'} op ${pct(ok)} van ${d.weight === 'adr' ? 'de adressen' : 'het land'}` : `${pct(ok)} van het land heeft ruimte voor ${wat}`}</h2><p>${state.year === 2026 ? 'De stand van nu' : 'Prognose voor ' + state.year}, ${GRANW[d.gran]}</p></div></header>${voorbeeldNote(d)}`;
    h += zoekblok(d);
    h += `<div class="alleen-m">${statusBar(sh, labels, 'big')}<ul class="rows">${labels.map((l, i) => `<li>${stChip(i, l)}<b>${pct(sh[i])}</b></li>`).join('')}</ul></div>`;
    if (d.klein) h += blk('Twee verschillende vragen', '<ol class="how"><li><b>Past het binnen uw huidige aansluiting?</b> Dan tellen alleen de straat en het wijkstation. Daarover bestaan geen open cijfers.</li><li><b>Hebt u een zwaardere of nieuwe aansluiting nodig?</b> Dan telt sinds 1 juli 2026 de hele keten, en komt u bij een vol net op de wachtlijst. Daarover geven de netbeheerders cijfers per postcode.</li></ol>', link(BRON.juli, 'De nieuwe werkwijze bij Netbeheer Nederland'));
    if (officieel(d)) {
      const k = d.els.includes(1) ? 1 : 0, w = grid.landelijk(k, d.req.dirs, d.yi), pr = grid.projects.filter(p => d.els.includes(p.k)), half = YEARS.findIndex((_, y) => { const x = grid.distribution(cur.unitsAt(y), d.weight); return y >= d.yi && x[0] + x[1] >= 0.5; });
      h += facts([[`Wachtrij ${k ? 'regionaal' : 'bij TenneT'}`, GW(w.mw), d.yi ? 'waar dan nog geen ruimte is' : d.req.dirs.length > 1 ? 'afname plus invoeding' : nf(w.n) + ' aanvragen'], ['Past op de helft', half < 0 ? 'Na 2036' : half === d.yi ? (d.yi ? 'In ' + state.year : 'Nu') : String(YEARS[half]), 'van ' + (d.weight === 'adr' ? 'de adressen' : 'het land')], ['Uitbreidingen', `${nf(pr.filter(p => p.year <= state.year).length)} / ${nf(pr.length)}`, 'klaar in ' + state.year]]) + `<p class="note"><button type="button" class="link" data-act="rij" data-v="${k ? 'ms' : 'hs'}|${d.req.dirs[0]}" data-fk="naar-rij">Bekijk alle wachtrijcijfers</button></p>`;
    }
    if (v === 'regio') h += gemTable(d);
    if (v === 'expert') h += assetTable(d);
    if (officieel(d) && d.els.length > 1 && v !== 'expert') {
      const c = {}, map = grid.unitOfHex[d.gran], u = cur.statusUnits(), w = d.weight === 'adr' ? hex.adr : hex.opp; let n = 0; for (let i = 0; i < hex.n; i++) { n += w[i]; if (u.status[map(i)] >= 2) { const g = CHAIN[u.bott[map(i)]].group; c[g] = (c[g] || 0) + w[i]; } }
      const G = RUNGS.filter(r => d.els.some(k => CHAIN[k].group === r.k)), mx = Math.max(...G.map(r => (c[r.k] || 0) / n));
      h += blk('Waar zit het knelpunt?', G.map(r => hbar(`<b>${r.name}</b>`, (c[r.k] || 0) / n, mx, pct((c[r.k] || 0) / n))).join(''), `Aandeel van ${d.weight === 'adr' ? 'de adressen' : 'het land'} waar dit deel van het net het langst op slot zit.`);
      const namen = new Set(), up = grid.projects.filter(p => p.k === 0 && p.year > state.year && p.x != null && !namen.has(p.naam) && namen.add(p.naam)), eerst = up.slice(0, 6);
      if (eerst.length) h += blk('Eerstvolgende uitbreidingen van TenneT', `<div class="scrollx"><table class="tbl"><tbody>${eerst.map((p, i) => `<tr data-act="goto" data-x="${p.x.toFixed(1)}" data-y="${p.y.toFixed(1)}" tabindex="0" data-fk="up-${i}"><td class="yr">${p.year}</td><td>${esc(p.naam)}${p.fase ? `<small>${cap1(FASE[p.fase])}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`, up.length > 6 ? `De eerste 6 van ${up.length}. Zet Uitbreidingen aan bij de kaartlagen om ze allemaal te zien.` : '');
    }
    if (officieel(d)) h += `<p class="note bronr">Cijfers van de gezamenlijke netbeheerders, stand december 2026. Indicatief. <button type="button" class="link" data-act="over" data-fk="bron-over">Over de data</button></p>`;
    return h;
  }
  function gemTable(d) {
    const labels = statusLabels(d), prov = state.gemBy === 'prov', q = state.gemQ.toLowerCase();
    const src = prov ? geo.provs.map(p => { const gs = gemeenten.filter(g => g.prov === p); return { id: p, name: p, hexes: gs.flatMap(g => g.hexes), adr: gs.reduce((a, g) => a + g.adr, 0) }; }) : gemeenten.filter(g => !q || g.name.toLowerCase().includes(q));
    const jaar = g => { for (let y = d.yi; y < YEARS.length; y++) { const s = grid.distribution(cur.unitsAt(y), d.weight, g.hexes); if (s[0] + s[1] >= 0.75) return y; } return 99; };
    const rows = src.map(g => ({ g, j: jaar(g), ...gemStats(g, d) })).sort((a, b) => state.gemSort === 'q' ? b.q - a.q : state.gemSort === 'j' ? b.j - a.j || b.g.adr - a.g.adr : state.gemSort === 'n' ? a.g.name.localeCompare(b.g.name, 'nl') : (b.sh[3] + b.sh[2] * 0.5) - (a.sh[3] + a.sh[2] * 0.5) || b.g.adr - a.g.adr);
    const th = (k, l, c = '') => `<th class="${c}"${state.gemSort === k ? ' aria-sort="descending"' : ''}><button type="button" data-act="gemsort" data-v="${k}" data-fk="gsort-${k}">${l}</button></th>`;
    return `<section class="blk"><div class="blkh"><h3>Per ${prov ? 'provincie' : 'gemeente'}</h3>${chips('Indeling', chip('gemby', 'gem', 'Gemeenten', !prov) + chip('gemby', 'prov', 'Provincies', prov), 'sm')}</div>
      ${prov ? '' : `<input type="search" id="gemq" class="inp" placeholder="Filter op gemeente" aria-label="Filter op gemeente" value="${esc(state.gemQ)}" autocomplete="off">`}
      <div class="scrollx"><table class="tbl"><thead><tr>${th('n', prov ? 'Provincie' : 'Gemeente')}${th('s', 'Verdeling')}${th('j', 'Ruimte', 'r')}${th('q', 'Wachtrij', 'r')}</tr></thead><tbody>${rows.slice(0, prov ? 12 : state.listN).map(r => `<tr data-act="${prov ? 'prov' : 'gem'}" data-v="${esc(r.g.id)}" tabindex="0" data-fk="g-${esc(r.g.id)}"><td>${esc(r.g.name)}</td><td>${statusBar(r.sh, labels)}</td><td class="r">${r.j === 99 ? 'na 2036' : r.j === d.yi ? (d.yi ? 'in ' + state.year : 'nu') : YEARS[r.j]}</td><td class="r">${r.q > 0.05 ? GW(r.q) : '–'}</td></tr>`).join('')}</tbody></table></div>
      ${!prov && rows.length > state.listN ? `<p class="note"><button type="button" class="link" data-act="more" data-fk="more">Toon er 20 meer</button> van ${rows.length}. Ruimte is het jaar waarin het op driekwart past.</p>` : rows.length ? '<p class="note">Ruimte is het jaar waarin het op driekwart past.</p>' : '<p class="note">Geen gemeente met die naam.</p>'}</section>`;
  }
  function assetTable(d) {
    const u = cur.statusUnits(), rows = [], k = state.sort.k, dir = state.sort.d, gezien = new Set(), rij = officieel(d);
    for (let i = 0; i < u.n; i++) {
      if (d.gran === 'hex' ? hex.adr[i] < 100 : !(d.gran === 'gebied' ? gebied : tennet)[i].hexes.length) continue;
      const ix = grid.chain(d.gran, i), q = rij ? grid.unitQueue(d.gran, i, d.req.dirs, d.yi, d.els) : 0, py = grid.firstYear(ix, d.els, d.req, d.yi); let r = -1; for (const e of d.els) for (const x of d.req.dirs) { const w = grid.load(e, ix[e], x, d.yi, d.hour); if (w > r) r = w; }
      const nm = d.gran === 'hex' ? '' : naamVan(d.gran, i, d), id = `${nm}|${u.status[i]}|${r}|${q}|${py}`; if (nm) { if (gezien.has(id)) continue; gezien.add(id); }
      rows.push({ i, s: u.status[i], r, q, py: py < 0 ? null : py, nm });
    }
    if (k === 'n') { for (const r of rows) r.nm = r.nm || plaatsnaam(r.i); rows.sort((a, b) => dir * a.nm.localeCompare(b.nm, 'nl')); } else rows.sort((a, b) => dir * ((a[k] ?? 9999) - (b[k] ?? 9999)) || b.r - a.r);
    const th = (key, l, c = '') => `<th class="${c}"${k === key ? ` aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-act="sort" data-v="${key}" data-fk="sort-${key}">${l}</button></th>`;
    return `<section class="blk"><div class="blkh"><h3>Lijst ${GRANW[d.gran]}</h3><small>${nf(rows.length)} stuks</small></div><div class="scrollx"><table class="tbl"><thead><tr>${th('n', { hex: 'Buurt', gebied: 'Voedingsgebied', tennet: 'TenneT-gebied' }[d.gran])}${th('r', d.hour == null ? 'Bezet' : 'Om ' + uur(d.hour), 'r')}${rij ? th('q', 'Wachtrij', 'r') : ''}${th('py', 'Ruimte', 'r')}</tr></thead><tbody>
      ${rows.slice(0, state.listN).map(r => { const [x, y] = grid.posOf[d.gran](r.i); return `<tr data-act="goto" data-x="${x.toFixed(1)}" data-y="${y.toFixed(1)}" tabindex="0" data-fk="row-${r.i}"><td>${stChip(r.s, esc(r.nm || plaatsnaam(r.i)))}</td><td class="r">${r.r < 0 ? '–' : pct(r.r)}</td>${rij ? `<td class="r">${r.q > 0 ? GW(r.q) : '–'}</td>` : ''}<td class="r">${r.py == null ? '?' : r.py === d.yi ? (d.yi ? 'in ' + state.year : 'nu') : YEARS[r.py]}</td></tr>`; }).join('')}</tbody></table></div><p class="note">${rows.length > state.listN ? '<button type="button" class="link" data-act="more" data-fk="more">Toon er 20 meer</button>. ' : ''}${rij ? 'Een streepje bij bezet: de netbeheerder geeft geen cijfer. ' : ''}Een vraagteken bij ruimte: na 2036 of onbekend.</p></section>`;
  }

  /* ---------- vergelijken ---------- */
  function compare(d) {
    const l = state.saved.map(h => ({ h, a: analyse(plek(h), d) })), labels = statusLabels(d);
    if (!l.length) return '<p>U hebt nog geen plekken bewaard. Kies een plek op de kaart en klik op de speld in het paneel.</p>';
    const rang = a => a.ev.s <= 1 ? a.ev.s : 100 + (a.fy < 0 ? 90 : a.fy), best = Math.min(...l.map(p => rang(p.a)));
    const row = (t, f) => `<tr><th scope="row">${t}</th>${l.map(p => `<td>${f(p.a, p)}</td>`).join('')}</tr>`;
    return `<p class="note">${esc(cap1(vraag(d)))}, peiljaar ${state.year}. Verander de vraag en de vergelijking rekent mee.</p><div class="scrollx"><table class="cmp"><thead><tr><td></td>${l.map((p, i) => `<th scope="col"><span class="ch"><i class="pinnr">${i + 1}</i><button type="button" class="link" data-act="cmpgo" data-v="${p.h}">${esc(p.a.naam)}</button><button type="button" class="x" data-act="cmpdel" data-v="${p.h}" aria-label="${esc(p.a.naam)} verwijderen">${icon('close')}</button></span></th>`).join('')}</tr></thead><tbody>
      ${row('Oordeel', p => stChip(p.ev.s, labels[p.ev.s]) + (l.length > 1 && rang(p) === best && (p.ev.s <= 1 || p.fy >= 0) ? `<em>${p.ev.s <= 1 ? 'beste keus' : 'hier het eerst ruimte'}</em>` : ''))}
      ${d.req.mw && !d.klein ? row('Past hooguit', p => p.max === null ? 'Geen cijfer' : `<b>${p.max > 0 ? fmtMW(p.max) + (d.cat.gran === 'gebied' && p.max >= REGIO_MAX ? ' of meer' : '') : 'Niets'}</b>`) : ''}
      ${row('Krapste schakel', p => `${esc(p.b.name)}${p.ev.r >= 0 ? `<small>${pct(p.ev.r)} bezet</small>` : ''}`)}
      ${row('Ruimte vanaf', p => cap1(p.fyTxt) + (p.op ? `<small>tot ${YEARS[p.tot + 1]}</small>` : ''))}
      ${officieel(d) ? row('Wachtrij', p => p.q > 0 ? `${fmtMW(p.q)}${p.n ? `<small>${nf(p.n)} aanvragen</small>` : ''}` : p.b.W === null && p.ev.s >= 2 ? 'niet gemeld' : 'geen') : ''}
      ${row('Voedingsgebied', p => esc(p.g.name))}
      ${row('Netbeheerder', p => esc(p.g.rnb))}</tbody></table></div>`;
  }

  /* ---------- over de data ---------- */
  const about = () => { const st = geo.congestie.stand; return `
    <p class="lead"><b>De ruimte op het regionale net en het hoogspanningsnet is officieel. De cijfers over uw eigen straat zijn een voorbeeld.</b> Alles is indicatief en verandert regelmatig. Alleen een offerte van de netbeheerder geeft zekerheid. De nieuwste cijfers staan op de ${link(BRON.kaart, 'capaciteitskaart van Netbeheer Nederland')}.</p>
    <div class="cols"><section><h3>Officieel</h3><ul><li>Per gebied: is er ruimte, hoeveel staat er in de wachtrij en in welk jaar verwacht de netbeheerder weer ruimte. ${nf(vg.length)} voedingsgebieden van de regionale netbeheerders en ${geo.congestie.tn.length} gebieden van TenneT.</li><li>Capaciteit en belasting, waar de netbeheerder die geeft.</li><li>${nf(grid.projects.length)} geplande uitbreidingen, met jaar en fase.</li><li>Welk gebied bij een volledige postcode hoort.</li><li>Stations en lijnen, gemeenten, plaatsen, postcodes en adressen.</li><li>De regels voor contracten en wachtlijsten, stand december 2026.</li></ul></section>
    <section><h3>Geschat</h3><ul><li>Hoe de piek over de dag verdeeld is, en dus ook of iets buiten de piek past. Daarvoor dient een standaardprofiel.</li><li>De groei waar de netbeheerder geen prognose geeft: ${nf(geo.congestie.groei[0] * 100, 1)}% per jaar voor afname en ${nf(geo.congestie.groei[1] * 100, 1)}% voor invoeding, de middelste waarde van de gebieden met een prognose.</li><li>Het jaar waarin vrije ruimte weer opraakt, uit de prognose van de netbeheerder en de aanvragen van nu.</li><li>De kleur per buurt op de kaart: het gebied waar de meeste postcodes van die buurt onder vallen. Zoek op volledige postcode voor het precieze gebied.</li><li>De route naar het landelijke net: de kortste weg over echte lijnen.</li></ul></section>
    <section><h3>Voorbeeld</h3><ul><li>De belasting van wijkstations en kabels in de straat. Daarover bestaan geen open cijfers, dus die zijn verzonnen.</li><li>Wie er in de wachtrij staan, sinds wanneer en in welke buurt. De netbeheerders melden alleen een totaal per gebied. Melden ze een tekort zonder getal, dan staat er ook een verzonnen cijfer. Dat telt niet mee in de totalen.</li><li>De belasting in de straat raakt alleen de vraag of iets thuis binnen uw huidige aansluiting past, en het netvlak Laagspanning. Voor een zwaardere aansluiting thuis zijn de cijfers officieel. Overal waar het meetelt, staat dat erbij.</li></ul></section></div>
    <h3>Zo rekent de kaart</h3><p>De status van de netbeheerder is leidend. Meldt die een tekort of een onderzoek met wachtrij, dan past een nieuwe aanvraag niet, tot het jaar dat de netbeheerder noemt. Is er geen tekort en is de capaciteit bekend, dan telt de kaart uw vraag op bij de belasting en de aanvragen die al lopen: tot ${pct(RUIM)} is er ruimte, tot 100% past het krap. Gaat het naar schatting hooguit ${FLEX_UREN} uur per dag mis, en zit het net zonder u onder ${pct(FLEX_MAX)}, dan staat er dat het buiten de piek kan. Past uw vraag alleen als een deel van de lopende aanvragen niet doorgaat, dan staat er krap. De zwakste schakel bepaalt het oordeel. Een later jaar is een prognose: wat nu gepland staat, kan uitlopen.</p>
    <h3>Stand van de cijfers</h3><p>${Object.entries(st).map(([k, v]) => `${esc(k)}: ${T.datum(v)}`).join('. ')}. De kaart haalt zelf geen nieuwe cijfers op.</p>
    <h3>Bronnen</h3><p>Ruimte, wachtrij en uitbreidingen: ${T.ATTRIB} Aan deze gegevens kunnen geen rechten worden ontleend.</p><p>Net en water: © OpenStreetMap-bijdragers (ODbL), via Overture Maps. Gemeenten en plaatsen: Overture Maps. Adressen: BAG, via Overture Maps. Code: GPL-3.0, op ${link('https://github.com/crisvdkooij/stroomzicht', 'GitHub')}.</p>`; };

  return { rij, GW, analyse, detail, gemeente, gemText, overview, compare, about, summary, vraag, plaatsnaam, naamVan, stChip };
}
