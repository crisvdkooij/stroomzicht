// panels.js — bouwt de inhoud van het antwoordpaneel: één plek, één gemeente of het hele land.
import { YEARS, CHAIN, WACHTRIJ, FLEX_UREN, FLEX_MAX } from '../model/grid.js';
import * as T from './text.js';
import { statusBar, runs, dayChart, yearRow, facts, hbar, blk, chip, chips } from './charts.js';
const { esc, nf, fmtMW, fmtMWh, fmtCap, pct, cap1, uur, icon, lijst, HOME, RUNGS, DIRW, GRANW, ST_SHORT, statusLabels, BRON } = T;
const link = (url, txt) => `<a href="${url}" target="_blank" rel="noopener">${txt}</a>`;

export function createPanels({ geo, grid, state, cur }) {
  const { hex, os, koppel, gemeenten, places } = geo;
  const stChip = (s, label) => `<span class="st s${s}"><i class="ico">${icon('s' + s, '')}</i>${label}</span>`;

  const plaatsnaam = i => {
    const p = places[hex.place[i]], dx = hex.x[i] - p.x, dy = hex.y[i] - p.y, d = Math.hypot(dx, dy) / geo.KM; if (d < 1.4) return p.name;
    const dirs = ['oost', 'zuidoost', 'zuid', 'zuidwest', 'west', 'noordwest', 'noord', 'noordoost'], w = Math.round((((Math.atan2(dy, dx) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4)) % 8;
    return `${p.name} ${dirs[w]}`;
  };

  /* ---------- alles over één plek, ook voor vergelijken en de samenvatting ---------- */
  function analyse(sel, d) {
    const ix = grid.chain('hex', sel.hex), s = os[hex.os[sel.hex]], k = koppel[s.ks], ev = grid.evaluate(ix, d.els, d.req, d.yi), fy = grid.firstYear(ix, d.els, d.req, d.yi);
    // past het in het peiljaar, dan is ook van belang hoe lang al, en of de ruimte later weer opraakt
    const past = YEARS.map((_, y) => grid.evaluate(ix, d.els, d.req, y).s <= 1); let van = d.yi, tot = d.yi; if (past[d.yi]) { while (van > 0 && past[van - 1]) van--; while (tot < past.length - 1 && past[tot + 1]) tot++; }
    const b = grid.info(ev.b, ix[ev.b]), H = grid.hours(ev.b, ix[ev.b], ev.dir, d.yi, d.req.mw && !d.klein ? d.req : null);
    const max = d.req.mw && !d.klein ? grid.maxFor('hex', sel.hex, d.req, d.yi, d.cat) : null;
    const over = d.req.mw ? grid.overflow(ix, d.els, d.req, d.yi) : null, q = grid.queue(ev.b, ix[ev.b], [ev.dir], d.yi);
    return { ix, st: s, ks: k, ev, fy, b, H, max, over, q, n: grid.aantal(q, [ev.dir]), naam: plaatsnaam(sel.hex), gem: gemeenten[hex.gem[sel.hex]], labels: statusLabels(d),
      van, tot, op: past[d.yi] && tot < past.length - 1, fyTxt: fy < 0 ? 'na 2035' : fy > d.yi ? String(YEARS[fy]) : van === 0 ? (d.yi ? 'nu al' : 'nu') : String(YEARS[van]) };
  }

  function verdict(d, a) {
    const { ev, b, over } = a, s = ev.s, later = b.proj && b.proj.year > state.year, plan = later ? `De verzwaring staat gepland voor ${b.proj.year}.` : 'Er is nog geen verzwaring gepland.';
    const bn = b.k >= 5 ? (b.k === 5 ? 'het wijkstation' : 'de kabel in de straat') : b.name, klem = over && runs(over.over.map(v => v > 0)), piek = klem && !klem.all ? `tussen ${uur(klem.start)} en ${uur(klem.end)}` : 'op piekuren';
    if (d.klein) {
      const een = HOME[state.home].een;
      if (d.zwaar) return [['Ja, een zwaardere aansluiting kan', 'Ja, maar het net is krap', 'Reken op wachttijd', 'U komt op de wachtlijst'][s],
        [`Er is ruimte op alle zeven schakels tussen uw woning en het landelijke net.`, `Het past nog, maar ${bn} is bijna vol. Wacht niet te lang met aanvragen.`,
          `${cap1(bn)} zit vol op piekuren. Sinds 1 juli 2026 wachten ook huishoudens dan op ruimte.`, `${cap1(bn)} zit vol. ${plan} Kijk eerst of ${een} binnen uw huidige aansluiting past.`][s]];
      if (d.dir === 'I') return [['Ja, terugleveren kan', 'Ja, het kan nog net', 'Ja, maar reken op uitval', 'Voorlopig beperkt'][s],
        ['Het net in uw buurt kan uw zonnestroom aan, ook op zonnige middagen.', 'Op zonnige dagen is het net in uw buurt bijna vol, maar het past.', 'Op zonnige middagen zit het net hier vol. Uw omvormer schakelt dan soms af.', 'Het net in uw buurt kan geen extra teruglevering aan. ' + plan][s]];
      return [['Ja, dat kan', 'Ja, het kan nog net', 'Ja, met slim sturen', 'Eerst moet het net zwaarder'][s],
        [`Er is ruimte in uw buurt voor ${een}.`, `Het net in uw buurt is krap, maar ${een} past nog.`, `Het net zit hier ${piek} vol. Met slimme sturing past ${een} wel.`, `Het net in uw buurt is overbelast. ${plan}`][s]];
    }
    if (!d.req.mw) return [statusLabels(d)[s], [`Hier is ruimte voor ${DIRW[d.dir]}.`, `${b.name} zit op ${pct(ev.r)}. De ruimte raakt op.`, `${b.name} zit ${ev.uren} uur per dag vol. Daarbuiten is lucht.`, `${b.name} zit vol. Verwachte ruimte: ${a.fyTxt}.`][s]];
    return [[`Ja, ${fmtMW(d.mw)} past`, `Ja, ${fmtMW(d.mw)} past nog net`, d.dir === 'B' ? 'Kan met afspraken over tijden' : 'Alleen buiten de piek', 'Nee, u komt op de wachtlijst'][s],
      [`Er is ruimte op alle ${d.els.length === 1 ? '' : d.els.length + ' '}schakels tussen u en het landelijke net.`.replace('alle schakels', 'de schakel'), `Met uw vraag erbij komt ${b.name} op ${pct(ev.r)}.`,
        `${b.name} zit ${piek} vol. Buiten die uren past uw vraag wel.`, `${b.name} zit vol. Verwachte ruimte: ${a.fyTxt}.`][s]];
  }

  function factList(d, a) {
    const { ev, b, max } = a, f = [];
    if (d.klein) {
      const H = a.H, peak = runs(H.base.map(v => v >= Math.max(...H.base) * 0.9));
      f.push([d.zwaar ? 'Op de wachtlijst' : 'Schakels die tellen', d.zwaar ? (ev.s < 2 ? 'Nee' : 'Ja') : '2 van 7', d.zwaar ? 'volgens de regels van juli 2026' : 'straat en wijkstation']);
      f.push(['Drukste uren', peak && !peak.all ? `${String(peak.start).padStart(2, '0')}–${String(peak.end || 24).padStart(2, '0')} uur` : 'hele dag', d.dir === 'I' ? 'op een zonnige dag' : 'op een winterdag']);
      f.push([ev.s < 2 ? 'Krapste schakel' : 'Knelpunt', CHAIN[ev.b].short, pct(ev.r) + ' op de piek']);
      return facts(f);
    }
    if (max != null) f.push([`Past ${d.yi ? 'dan' : 'nu'} hooguit`, max > 0 ? fmtMW(max) : 'Niets', max >= d.mw * 0.999 ? 'zonder wachtrij' : max > 0 ? `u vraagt ${fmtMW(d.mw)}` : 'op de gekozen uren']);
    f.push([ev.s >= 2 ? 'Knelpunt' : 'Krapste schakel', CHAIN[ev.b].short, `${pct(ev.r)}${d.req.mw ? ' met u erbij' : ' op de piek'}`]);
    if (a.op) f.push(['Ruimte tot', String(YEARS[a.tot + 1]), 'daarna vol voor nieuwe aanvragen']);
    else f.push(['Ruimte vanaf', cap1(a.fyTxt), a.fy < 0 ? 'geen plan dat genoeg geeft' : a.fy > d.yi ? 'na een uitbreiding' : a.van === 0 ? 'geen uitbreiding nodig' : 'dankzij een uitbreiding']);
    if (max == null) f.push(['Wachtrij', a.q > 0 && ev.b <= 4 ? fmtMW(a.q) : 'geen', a.q > 0 && ev.b <= 4 ? nf(a.n) + ' aanvragen' : 'bij deze schakel']);
    return facts(f);
  }

  function dayBlock(d, a) {
    const { H, b, over, ev } = a, mine = !!d.req.mw && !d.klein, ks = over ? runs(over.over.map(v => v > 0)) : null; let note;
    const lucht = runs(H.base.map(v => v < 0.85));
    if (mine && over && over.mw > 0) note = ks.all ? `Er is de hele dag te weinig ruimte, tot ${fmtMW(over.mw)} tegelijk.` : `Tussen <b>${uur(ks.start)}</b> en <b>${uur(ks.end)}</b> komt u tot <b>${fmtMW(over.mw)}</b> tekort${ks.n > ks.len ? ', en op enkele losse uren ook' : ''}.`;
    else if (mine) note = 'Uw vraag blijft op elk uur onder de lijn.';
    else note = !lucht ? 'Op geen enkel uur is hier lucht.' : lucht.all ? 'De belasting blijft de hele dag onder 85%.' : `Lucht tussen ${uur(lucht.start)} en ${uur(lucht.end)}.`;
    return blk(mine ? 'Uw dag op de krapste schakel' : 'De dag op de krapste schakel', dayChart(H, { mine, dir: ev.dir, name: b.name }), `${esc(b.name)}, ${ev.dir === 'I' ? 'zonnige zomerdag' : 'winterse werkdag'}. ${note}`);
  }

  function chainBlock(d, a) {
    const kv = [a.ks.kvE + ' kV', `${a.ks.kvE}/${a.ks.kvH} kV`, a.ks.kvH + ' kV', `${a.st.kv}/10 kV`, '10–20 kV', '10/0,4 kV', '0,4 kV'], rt = geo.route(a.st.id);
    const you = d.keten ? `<li class="cr you"><span class="cg">${icon(d.view === 'thuis' ? 'thuis' : d.view === 'opwek' ? 'opwek' : 'bedrijf')}</span><div class="cb"><b>${d.klein ? 'Uw woning' : d.view === 'regio' ? cap1(T.AUD[state.aud].een) : 'U'}</b>${d.req.mw ? ` · ${fmtMW(d.mw)} ${DIRW[d.dir]}` : ''}</div></li>` : '';
    let h = '';
    CHAIN.forEach((m, k) => {
      const el = grid.info(k, a.ix[k]), on = d.els.includes(k), e = grid.evaluate(a.ix, [k], { mw: 0, dirs: d.req.dirs }, d.yi), g = m.type === 'net' ? `<span class="cbus c${m.group}"></span>` : '<span class="tfs"></span>';
      if (!on) h += `<li class="cr off"><span class="cg">${g}</span><div class="cb"><b>${m.short}</b><span class="kv">${kv[k]}</span>${stChip(e.s, ST_SHORT[e.s])}</div></li>`;
      else {
        const x = [], q = k <= 4 ? grid.queue(k, a.ix[k], d.req.dirs, d.yi) : 0;
        if (q > 0) x.push(`wachtrij ${fmtMW(q)}${k <= 2 ? ' in dit gebied' : e.s < 2 ? ', wacht op het net hogerop' : ''}`);
        if (el.proj) x.push(el.proj.year <= state.year ? `uitgebreid in ${el.proj.year}` : `${el.proj.type.replace(/^./, c => c.toLowerCase())} klaar in ${el.proj.year}`); else if (e.s >= 2) x.push('nog geen uitbreiding gepland');
        if (k === 2 && rt.km > 1) x.push(`${nf(Math.round(rt.km))} km lijn tot het onderstation`);
        if (d.view === 'expert') x.push('capaciteit ' + fmtCap(grid.capAt(grid.S[CHAIN[k].key], a.ix[k], d.yi)));
        h += `<li class="cr s${e.s}" style="--c:var(--s${e.s})"><span class="cg">${g}</span><div class="cb"><div class="ct"><b>${esc(el.name)}</b><span class="kv">${kv[k]}</span>${k === a.ev.b && a.ev.s >= 2 ? '<span class="flag">Knelpunt</span>' : ''}</div>
          <div class="cm"><span class="meter" data-tip="Belasting op het drukste moment|${pct(e.r)} van de capaciteit. Het streepje is 100%."><i style="width:${(Math.min(e.r, 1.3) / 1.3 * 100).toFixed(1)}%"></i><em></em></span><span class="pct">${pct(e.r)}</span></div>${x.length ? `<p>${esc(cap1(x.join(' · ')))}</p>` : ''}</div></li>`;
      }
      if (d.keten && k === d.cat.at) h += you;
    });
    const who = d.els.some(k => k <= 2) ? `TenneT (hoogspanning) en ${a.gem.op}` : a.gem.op;
    return blk('De keten tot het landelijke net', `<ol class="chain">${h}</ol>`, `${d.els.length} van de 7 schakels ${d.els.length === 1 ? 'telt' : 'tellen'} mee${d.keten ? ' voor deze vraag' : ' in dit netvlak'}. Beheer: ${esc(who)}. Percentages zijn zonder uw vraag.`);
  }

  function forecast(d, a) {
    const cells = YEARS.map((y, yi) => {
      const e = grid.evaluate(a.ix, d.els, d.req, yi), pr = d.els.map(k => grid.info(k, a.ix[k])).filter(i => i.proj && i.proj.year === y);
      return { s: e.s, proj: pr.length, tip: `${y}: ${a.labels[e.s].toLowerCase()}|` + (pr.length ? 'Klaar: ' + pr.map(p => `${p.proj.type}, ${p.name}`).join(' · ') : e.s ? 'Krapste schakel: ' + CHAIN[e.b].long.toLowerCase() : 'Alle schakels hebben ruimte') };
    });
    return blk('Vooruitblik op deze plek', yearRow(cells, d.yi), 'Een ruit is een uitbreiding die dat jaar klaar is. Klik op een jaar om de kaart mee te nemen.');
  }

  /* ---------- wat kunt u doen ---------- */
  function options(d, a) {
    const o = [], { ev, over, b } = a, s = ev.s, v = d.view, dso = d.cat.at >= 3;
    if (d.klein) {
      if (d.zwaar) {
        if (s >= 2) o.push(['Blijf binnen uw huidige aansluiting', `Dan is er geen wachtlijst. ${state.home === 'zon' ? '' : `Volgens ${link(BRON.fase, 'CE Delft')} past ${HOME[state.home].een} in de meeste huizen op één fase, als die slim stuurt. `}<button type="button" class="link" data-act="zwaar" data-v="0" data-fk="naar-huidig">Bekijk of dat past</button>`], ['Vraag de verzwaring wel vast aan', `De volgorde hangt af van de datum van uw aanvraag. ${link(BRON.juli, 'Zo werkt de wachtlijst')}`]);
        else o.push(['Vraag de verzwaring aan bij ' + esc(a.gem.op), 'U hebt hier nu geen wachtlijst.']);
      } else if (d.dir === 'I') {
        o.push(['Meld uw panelen aan', `Dat is wettelijk verplicht en kan op ${link('https://www.energieleveren.nl/', 'energieleveren.nl')}. Ook een thuisbatterij meldt u daar aan.`]);
        if (s >= 1) o.push(['Gebruik uw stroom zelf', 'Zet de wasmachine, boiler of auto aan op zonnige uren.']);
        if (s >= 2) o.push(['Kijk naar een thuisbatterij', 'Die slaat de middagpiek op, zodat uw omvormer minder vaak afschakelt.']);
      } else {
        const l = runs(a.H.base.map(x => x < 0.85));
        o.push([`Geef uw ${HOME[state.home].label.toLowerCase()} door aan ${esc(a.gem.op)}`, 'Dat hoeft nog niet, maar zo weet de netbeheerder waar het net zwaarder moet.']);
        if (s >= 1) o.push([state.home === 'laadpaal' ? 'Laad buiten de avondpiek' : 'Spreid uw verbruik over de dag', l && !l.all ? `In uw buurt is lucht tussen ${uur(l.start)} en ${uur(l.end)}.` : 'Dat houdt de piek in uw straat laag.']);
        if (s >= 2) o.push([state.home === 'laadpaal' ? 'Kies een lader die meebeweegt met het net' : 'Kies een warmtepomp met slimme sturing', 'Die schakelt terug als het net vol zit. U merkt er weinig van.']);
        if (s === 3) o.push([state.home === 'laadpaal' ? 'Laad op één fase' : 'Kijk naar een hybride warmtepomp', state.home === 'laadpaal' ? 'Dat vraagt 3,6 kW in plaats van 11 kW. Laden duurt langer, maar een nacht is meestal genoeg.' : 'Die vraagt minder vermogen en past vaker.']);
      }
      return o;
    }
    if (v === 'regio' || v === 'expert' || !d.keten) return o;
    if (s === 0) o.push(['Vraag een offerte aan', `${a.op ? `Vanaf ${YEARS[a.tot + 1]} is hier geen ruimte meer voor nieuwe aanvragen. ` : ''}Ruimte ligt pas vast bij een getekende offerte van ${esc(d.cat.at <= 2 ? 'TenneT' : a.gem.op)}.`]);
    if (s === 1) o.push(['Wacht niet te lang', a.op ? `Vanaf ${YEARS[a.tot + 1]} is hier geen ruimte meer voor nieuwe aanvragen. Wie eerst aanvraagt, gaat voor.` : 'De laatste ruimte gaat op volgorde van aanvraag.']);
    if (s >= 2) {
      const k = over && runs(over.over.map(x => x > 0));
      if (dso && s === 2) o.push(['Vraag blokstroom aan', `Transport in vaste tijdsblokken, tegen een lager tarief.${k && !k.all ? ` Hier werkt dat buiten ${uur(k.start)}–${uur(k.end)}.` : ''} ${link(BRON.rvo, 'Over flexibele contracten')}`]);
      if (!dso) o.push(['Vraag een tijdsduurgebonden contract aan', `U hebt minstens 85% van de uren transport, voor ongeveer de helft van het tarief. TenneT meldt uiterlijk een dag vooraf wanneer het niet kan. ${link(BRON.acm, 'Overzicht van de ACM')}`]);
      if (s === 3) o.push(['Schrijf u in voor de wachtrij', `${ev.b <= 4 && a.q > 0 ? `${ev.b <= 2 ? 'In dit deel van het net' : 'Bij ' + esc(b.name)} staan ${d.yi ? 'dan' : 'nu'} ${nf(a.n)} aanvragen, samen ${fmtMW(a.q)}.` : 'U houdt uw plek op datum van aanvraag.'} ${link(BRON.prio, 'Wie krijgt voorrang?')}`]);
      if (over && over.mw > 0 && over.deel < 0.6 && d.dir !== 'B') o.push([d.dir === 'I' ? `Sla de piek op: ${fmtMWh(over.mwh)} opslag` : `Vang uw piek op: ${fmtMWh(over.mwh)} opslag`, d.dir === 'I' ? `Met een batterij van ${fmtMW(over.mw)} en ${fmtMWh(over.mwh)} hoeft u op een zonnige dag niets af te schakelen.` : `Een batterij achter de meter van ${fmtMW(over.mw)} en ${fmtMWh(over.mwh)} dekt het tekort op een winterse werkdag.`]);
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
    if (!d.keten || !s || d.klein && !d.zwaar || d.view === 'expert' || !d.req.mw) return '';
    const l = grid.nearby(d, sel, cur.statusUnits(), 5).filter(p => p.km > 0.8 || s > 1).slice(0, 4); if (!l.length) return '';
    const nm = p => d.gran === 'hex' ? plaatsnaam(p.u) : d.gran === 'os' ? os[p.u].name : d.gran === 'ks' ? 'Rond ' + koppel[p.u].name : geo.regions[p.u].name;
    return blk(s > 1 ? 'Dichtstbijzijnde plekken waar het past' : 'Andere plekken waar het past', `<div class="near">${l.map(p => `<button type="button" data-act="goto" data-x="${p.x.toFixed(1)}" data-y="${p.y.toFixed(1)}" data-fk="near-${p.u}">${stChip(p.s, '')}<b>${esc(nm(p))}</b><span>${p.max > 0 && !d.klein ? 'tot ' + fmtMW(p.max) : ''}</span><span>${nf(Math.max(1, Math.round(p.km)))} km</span></button>`).join('')}</div>`);
  }

  function summary(d, a) {
    const [h, p] = verdict(d, a), naam = `${a.naam} (${a.gem.name})`;
    return [`Stroomzicht, ${naam}, peiljaar ${state.year}`, `Vraag: ${vraag(d)}`, `${h}. ${p}`, a.max != null ? `Past hooguit: ${a.max > 0 ? fmtMW(a.max) : 'niets'}` : '', `Knelpunt of krapste schakel: ${a.b.name}, ${pct(a.ev.r)}`, `Ruimte vanaf: ${a.fyTxt}${a.op ? `, tot ${YEARS[a.tot + 1]}` : ''}`, `Onderstation ${a.st.name}, koppelstation ${a.ks.name}, netbeheerder ${a.gem.op}`, 'Let op: belasting, wachtrij en uitbreidingen zijn verzonnen.'].filter(Boolean).join('\n').replace(/\u00a0/g, ' ');
  }
  function vraag(d) {
    if (!d.keten) return `${RUNGS.find(r => r.k === state.level).name}-net, ${DIRW[d.dir]}`;
    if (d.klein) return HOME[state.home].een + (d.zwaar ? ' met een zwaardere of nieuwe aansluiting' : ' binnen de huidige aansluiting');
    if (d.view === 'opwek') return `${T.TECH[state.tech][1]} van ${fmtMW(d.mw)}`;
    if (d.view === 'regio') return `${T.AUD[state.aud].een}, ${DIRW[d.dir]}`;
    if (d.view === 'expert') return `keten tot ${d.cat.punt}, ${DIRW[d.dir]}`;
    return `${fmtMW(d.mw)} ${DIRW[d.dir]}${d.dir === 'A' ? `, ${T.OWNS[state.own][0].toLowerCase()}` : ''}`;
  }

  function detail(d) {
    const sel = state.sel, a = analyse(sel, d), [h, p] = verdict(d, a), s = a.ev.s, saved = state.saved.includes(sel.hex);
    return `<header class="phead"><div><h2>${esc(a.naam)}</h2><p>${a.gem.name === a.naam ? '' : esc(a.gem.name) + ' · '}onderstation ${esc(a.st.name)} · ${esc(a.gem.op)}</p></div>
        <button type="button" class="iconbtn" data-act="save" data-fk="save" aria-pressed="${saved}" data-tip="${saved ? 'Uit de vergelijking halen' : 'Bewaren om te vergelijken'}" aria-label="${saved ? 'Uit de vergelijking halen' : 'Bewaren om te vergelijken'}">${icon('pin')}</button>
        <button type="button" class="iconbtn" data-act="unsel" data-fk="unsel" aria-label="Sluit deze plek">${icon('close')}</button></header>
      <div class="verdict v${s}"><i class="ico">${icon('s' + s, '')}</i><div><h3>${esc(h)}</h3><p>${esc(p)}</p></div></div>
      ${factList(d, a)}${dayBlock(d, a)}${optBlock(options(d, a))}${nearBlock(d, sel, s)}${chainBlock(d, a)}${forecast(d, a)}
      <div class="acts"><button type="button" class="btn" data-act="copy" data-fk="copy">${icon('copy')}Kopieer samenvatting</button>${d.view === 'regio' ? `<button type="button" class="btn" data-act="gem" data-v="${a.gem.id}" data-fk="naar-gem">${icon('regio')}Gemeente ${esc(a.gem.name)}</button>` : ''}</div>`;
  }

  /* ---------- een gemeente ---------- */
  function gemStats(g, d, yi = d.yi) {
    const u = yi === d.yi ? cur.statusUnits() : cur.unitsAt(yi), w = d.weight, sh = grid.distribution(u, w, g.hexes), byOs = new Map();
    for (const i of g.hexes) byOs.set(hex.os[i], (byOs.get(hex.os[i]) || 0) + hex.adr[i]);
    let q = 0; for (const [o, a] of byOs) q += grid.unitQueue('os', o, d.req.dirs, yi) * (os[o].adr ? a / os[o].adr : 0);
    return { sh, q, byOs };
  }
  function gemeente(d) {
    const g = gemeenten[state.gem], labels = statusLabels(d), { sh, q, byOs } = gemStats(g, d), per = YEARS.map((_, y) => gemStats(g, d, y).sh);
    const vrij = per.findIndex(p => p[0] + p[1] >= 0.75), stations = [...byOs].filter(([, a]) => a > g.adr * 0.02).sort((a, b) => b[1] - a[1]);
    const proj = grid.projects.filter(p => p.big && ((p.k >= 3 && byOs.has(p.i) && byOs.get(p.i) > g.adr * 0.02) || (p.k < 3 && stations.some(([o]) => p.k === 0 ? koppel[os[o].ks].region === p.i : os[o].ks === p.i)))).sort((a, b) => a.year - b.year);
    const worst = sh[2] + sh[3];
    return `<header class="phead"><div><h2>${esc(g.name)}</h2><p>${esc(g.prov)} · ${esc(g.op)} · ${nf(Math.round(g.adr / 100) * 100)} adressen</p></div><button type="button" class="iconbtn" data-act="ungem" data-fk="ungem" aria-label="Sluit deze gemeente">${icon('close')}</button></header>
      <p class="lead">${worst < 0.02 ? `Er is overal in ${esc(g.name)} ruimte voor ${T.AUD[state.aud].een}.` : `Op ${pct(worst)} van ${d.weight === 'adr' ? 'de adressen' : 'het grondgebied'} is ${d.yi ? `in ${state.year}` : 'nu'} geen vaste ruimte voor ${T.AUD[state.aud].een}.`}</p>
      ${statusBar(sh, labels, 'big')}<ul class="rows">${labels.map((l, i) => `<li>${stChip(i, l)}<b>${pct(sh[i])}</b></li>`).join('')}</ul>
      ${facts([['Wachtrij', q > 0.05 ? fmtMW(q) : 'Geen', q > 0.05 ? `circa ${nf(grid.aantal(q, d.req.dirs))} aanvragen` : 'geen aanvragen'], ['Ruimte vanaf', vrij < 0 ? 'Na 2035' : vrij ? String(YEARS[vrij]) : 'Nu', 'op driekwart van de plekken'], ['Onderstations', nf(stations.length), 'voeden de gemeente']])}
      ${blk('Van jaar tot jaar', `<div class="years">${per.map((p, y) => `<button type="button" data-act="year" data-v="${YEARS[y]}" data-fk="gy-${y}" class="${y === d.yi ? 'cur' : ''}" aria-label="${YEARS[y]}: ${pct(p[0] + p[1])} heeft ruimte" data-tip="${YEARS[y]}|${p.map((v, i) => `${labels[i]} ${pct(v)}`).join(' · ')}"><span>${[3, 2, 1, 0].map(i => `<i style="flex:${p[i].toFixed(3)} 1 0;background:var(--s${i})"></i>`).join('')}</span><small>’${String(YEARS[y]).slice(2)}</small></button>`).join('')}</div>`)}
      ${blk('Onderstations', `<div class="scrollx"><table class="tbl"><thead><tr><th>Station</th><th class="r">Adressen hier</th><th class="r">Belast</th><th class="r">Uitbreiding</th></tr></thead><tbody>${stations.map(([o, a]) => { const e = grid.evaluate(grid.chain('os', o), [3], { mw: 0, dirs: d.req.dirs }, d.yi), i = grid.info(3, o); return `<tr data-act="goto" data-x="${os[o].x}" data-y="${os[o].y}" tabindex="0" data-fk="gs-${o}"><td>${stChip(e.s, esc(os[o].name))}</td><td class="r">${pct(a / g.adr)}</td><td class="r">${pct(e.r)}</td><td class="r">${i.proj ? i.proj.year : '–'}</td></tr>`; }).join('')}</tbody></table></div>`)}
      ${proj.length ? blk('Plannen die hier helpen', `<div class="scrollx"><table class="tbl"><tbody>${proj.slice(0, 10).map(p => { const i = grid.info(p.k, p.i); return `<tr><td class="yr">${p.year}</td><td>${esc(i.proj.type)}<small>${esc(i.name)}</small></td><td class="r">+${fmtCap(i.proj.add)}</td></tr>`; }).join('')}</tbody></table></div>`) : ''}
      <div class="acts"><button type="button" class="btn" data-act="copygem" data-fk="copygem">${icon('copy')}Kopieer cijfers</button></div>`;
  }
  function gemText(d) {
    const g = gemeenten[state.gem], labels = statusLabels(d), rows = [['Gemeente', g.name], ['Provincie', g.prov], ['Netbeheerder', g.op], ['Adressen', Math.round(g.adr)], ['Vraag', vraag(d)], [], ['Jaar', ...labels, 'Wachtrij (MW)']];
    YEARS.forEach((y, i) => { const s = gemStats(g, d, i); rows.push([y, ...s.sh.map(pct), nf(s.q, 1)]); }); rows.push([], ['Let op', 'belasting, wachtrij en uitbreidingen zijn verzonnen']);
    return rows.map(r => r.join('\t')).join('\n');
  }

  /* ---------- het hele land ---------- */
  const tot = d => { let mw = 0; for (let i = 0; i < os.length; i++) mw += grid.unitQueue('os', i, d.req.dirs, d.yi); const pr = grid.projects.filter(p => p.big); return { mw, n: grid.aantal(mw, d.req.dirs), done: pr.filter(p => p.year <= state.year).length, all: pr.length }; };
  function overview(d) {
    const v = d.view, labels = statusLabels(d), sh = grid.distribution(cur.statusUnits(), d.weight), t = tot(d), ok = sh[0] + sh[1]; let h = '';
    const wat = d.klein ? HOME[state.home].een + (d.zwaar ? ' met zwaardere aansluiting' : '') : d.req.mw ? vraag(d).replace(/, .*/, '') : DIRW[d.dir];
    h += `<header class="phead"><div><h2>${d.req.mw ? `${cap1(wat)} ${/^(zonnepanelen|\d+ nieuwe)/.test(wat) ? 'passen' : 'past'} op ${pct(ok)} van ${d.weight === 'adr' ? 'de adressen' : 'het land'}` : `${pct(ok)} van het land heeft ruimte voor ${wat}`}</h2><p>${state.year === 2026 ? 'De stand van nu' : 'Prognose voor ' + state.year}, ${GRANW[d.gran]}</p></div></header>`;
    h += `<div class="cta"><b>Waar gaat het om?</b><span>Zoek een postcode, plaats of ${v === 'regio' ? 'gemeente' : 'station'}, of klik op de kaart.</span><div class="ctab"><button type="button" class="btn prim" data-act="zoek" data-fk="zoek">${icon('search')}Zoek een plek</button>${navigator.geolocation && window.self === window.top ? `<button type="button" class="btn" data-act="hier" data-fk="hier">${icon('hier')}Mijn locatie</button>` : ''}</div></div>`;
    h += `<div class="alleen-m">${statusBar(sh, labels, 'big')}<ul class="rows">${labels.map((l, i) => `<li>${stChip(i, l)}<b>${pct(sh[i])}</b></li>`).join('')}</ul></div>`;
    if (d.klein) {
      const adr = hex.adr.reduce((a, b) => a + b, 0) / 1e6;
      h += facts([[labels[0], nf(sh[0] * adr, 1) + ' mln', 'adressen'], ['Krap of wachten', nf((sh[1] + sh[2]) * adr, 1) + ' mln', 'adressen'], [labels[3], sh[3] * adr < 1 ? nf(Math.round(sh[3] * adr * 100) * 10) + ' dzd' : nf(sh[3] * adr, 1) + ' mln', 'adressen']]);
      h += blk('Twee verschillende vragen', '<ol class="how"><li><b>Past het binnen uw huidige aansluiting?</b> Dan tellen alleen de straat en het wijkstation.</li><li><b>Hebt u een zwaardere of nieuwe aansluiting nodig?</b> Dan telt sinds 1 juli 2026 de hele keten, en komt u bij een vol net op de wachtlijst.</li></ol>', link(BRON.juli, 'De nieuwe werkwijze bij Netbeheer Nederland'));
    } else h += facts([['In de wachtrij', t.mw >= 1000 ? nf(t.mw / 1000, 1) + ' GW' : fmtMW(t.mw), nf(t.n) + ' aanvragen'], ['Uitbreidingen', `${nf(t.done)} / ${nf(t.all)}`, 'klaar in ' + state.year], ['Schakels', d.els.length + ' van 7', d.els.length === 1 ? 'telt mee' : 'tellen mee']]);
    if (v === 'regio') h += gemTable(d);
    if (v === 'expert') h += assetTable(d);
    if (!d.klein && d.els.length > 1 && v !== 'expert') {
      const c = {}, map = grid.unitOfHex[d.gran], u = cur.statusUnits(); let n = 0; for (let i = 0; i < hex.n; i++) { n += hex.opp[i]; if (u.status[map(i)] >= 2) { const g = CHAIN[u.bott[map(i)]].group; c[g] = (c[g] || 0) + hex.opp[i]; } }
      const G = RUNGS.filter(r => d.els.some(k => CHAIN[k].group === r.k)), mx = Math.max(...G.map(r => (c[r.k] || 0) / n));
      h += blk('Waar zit het knelpunt?', G.map(r => hbar(`<b>${r.name}</b> ${r.kv}`, (c[r.k] || 0) / n, mx, pct((c[r.k] || 0) / n))).join(''), 'Aandeel van het land waar dit netvlak het knelpunt is.');
      const up = grid.projects.filter(p => p.big >= 2 && d.els.includes(p.k) && p.year > state.year).sort((a, b) => a.year - b.year).slice(0, 6);
      if (up.length) h += blk('Eerstvolgende grote uitbreidingen', `<div class="scrollx"><table class="tbl"><tbody>${up.map((p, i) => { const e = grid.info(p.k, p.i); return `<tr data-act="goto" data-x="${p.x.toFixed(1)}" data-y="${p.y.toFixed(1)}" tabindex="0" data-fk="up-${i}"><td class="yr">${p.year}</td><td>${esc(e.proj.type)}<small>${esc(e.name)}</small></td><td class="r">+${fmtCap(e.proj.add)}</td></tr>`; }).join('')}</tbody></table></div>`);
    }
    return h;
  }
  function gemTable(d) {
    const labels = statusLabels(d), prov = state.gemBy === 'prov', q = state.gemQ.toLowerCase();
    const src = prov ? geo.provs.map(p => { const gs = gemeenten.filter(g => g.prov === p); return { id: p, name: p, hexes: gs.flatMap(g => g.hexes), adr: gs.reduce((a, g) => a + g.adr, 0) }; }) : gemeenten.filter(g => !q || g.name.toLowerCase().includes(q));
    const jaar = g => { for (let y = 0; y < YEARS.length; y++) { const s = grid.distribution(cur.unitsAt(y), d.weight, g.hexes); if (s[0] + s[1] >= 0.75) return y; } return 99; };
    const rows = src.map(g => ({ g, j: jaar(g), ...gemStats(g, d) })).sort((a, b) => state.gemSort === 'q' ? b.q - a.q : state.gemSort === 'j' ? b.j - a.j || b.g.adr - a.g.adr : state.gemSort === 'n' ? a.g.name.localeCompare(b.g.name, 'nl') : (b.sh[3] + b.sh[2] * 0.5) - (a.sh[3] + a.sh[2] * 0.5) || b.g.adr - a.g.adr);
    const th = (k, l, c = '') => `<th class="${c}"${state.gemSort === k ? ' aria-sort="descending"' : ''}><button type="button" data-act="gemsort" data-v="${k}" data-fk="gsort-${k}">${l}</button></th>`;
    return `<section class="blk"><div class="blkh"><h3>Per ${prov ? 'provincie' : 'gemeente'}</h3>${chips('Indeling', chip('gemby', 'gem', 'Gemeenten', !prov) + chip('gemby', 'prov', 'Provincies', prov), 'sm')}</div>
      ${prov ? '' : `<input type="search" id="gemq" class="inp" placeholder="Filter op gemeente" aria-label="Filter op gemeente" value="${esc(state.gemQ)}" autocomplete="off">`}
      <div class="scrollx"><table class="tbl"><thead><tr>${th('n', prov ? 'Provincie' : 'Gemeente')}${th('s', 'Verdeling')}${th('j', 'Ruimte', 'r')}${th('q', 'Wachtrij', 'r')}</tr></thead><tbody>${rows.slice(0, prov ? 12 : state.listN).map(r => `<tr data-act="${prov ? 'prov' : 'gem'}" data-v="${esc(r.g.id)}" tabindex="0" data-fk="g-${esc(r.g.id)}"><td>${esc(r.g.name)}</td><td>${statusBar(r.sh, labels)}</td><td class="r">${r.j === 99 ? 'na 2035' : r.j ? YEARS[r.j] : 'nu'}</td><td class="r">${r.q > 0.05 ? fmtMW(r.q) : '–'}</td></tr>`).join('')}</tbody></table></div>
      ${!prov && rows.length > state.listN ? `<p class="note"><button type="button" class="link" data-act="more" data-fk="more">Toon er 20 meer</button> van ${rows.length}. Ruimte is het jaar waarin het op driekwart past.</p>` : rows.length ? '' : '<p class="note">Geen gemeente met die naam.</p>'}</section>`;
  }
  function assetTable(d) {
    const u = cur.statusUnits(), rows = [], k = state.sort.k, dir = state.sort.d;
    const name = i => d.gran === 'hex' ? plaatsnaam(i) : d.gran === 'os' ? os[i].name : d.gran === 'ks' ? koppel[i].name : geo.regions[i].name;
    for (let i = 0; i < u.n; i++) { if (d.gran === 'hex' && hex.adr[i] < 100) continue; const ix = grid.chain(d.gran, i); const q = state.level === 'ls' ? 0 : grid.unitQueue(d.gran, i, d.req.dirs, d.yi); let py = null, r = 0; for (const e of d.els) { for (const x of d.req.dirs) r = Math.max(r, grid.load(e, ix[e], x, d.yi, d.hour)); const p = grid.info(e, ix[e]).proj; if (p && p.year > state.year && (py == null || p.year < py)) py = p.year; } rows.push({ i, s: u.status[i], r, q, py }); }
    if (k === 'n') { for (const r of rows) r.nm = name(r.i); rows.sort((a, b) => dir * a.nm.localeCompare(b.nm, 'nl')); } else rows.sort((a, b) => dir * ((a[k] ?? 9999) - (b[k] ?? 9999)) || b.r - a.r);
    const th = (key, l, c = '') => `<th class="${c}"${k === key ? ` aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-act="sort" data-v="${key}" data-fk="sort-${key}">${l}</button></th>`;
    return `<section class="blk"><div class="blkh"><h3>Lijst ${GRANW[d.gran]}</h3><small>${nf(rows.length)} stuks</small></div><div class="scrollx"><table class="tbl"><thead><tr>${th('n', { hex: 'Buurt', os: 'Onderstation', ks: 'Koppelstation', region: 'EHS-regio' }[d.gran])}${th('r', d.hour == null ? 'Belast' : 'Om ' + uur(d.hour), 'r')}${th('q', 'Wachtrij', 'r')}${th('py', 'Uitbr.', 'r')}</tr></thead><tbody>
      ${rows.slice(0, state.listN).map(r => { const [x, y] = grid.posOf[d.gran](r.i); return `<tr data-act="goto" data-x="${x.toFixed(1)}" data-y="${y.toFixed(1)}" tabindex="0" data-fk="row-${r.i}"><td>${stChip(r.s, esc(name(r.i)))}</td><td class="r">${pct(r.r)}</td><td class="r">${r.q > 0 ? fmtMW(r.q) : '–'}</td><td class="r">${r.py || '–'}</td></tr>`; }).join('')}</tbody></table></div>${rows.length > state.listN ? '<p class="note"><button type="button" class="link" data-act="more" data-fk="more">Toon er 20 meer</button></p>' : ''}</section>`;
  }

  /* ---------- vergelijken ---------- */
  function compare(d) {
    const l = state.saved.map(h => ({ h, a: analyse({ hex: h }, d) })), labels = statusLabels(d);
    if (!l.length) return '<p>U hebt nog geen plekken bewaard. Kies een plek op de kaart en klik op de speld in het paneel.</p>';
    const best = Math.min(...l.map(p => p.a.ev.s * 10 + (p.a.fy < 0 ? 9 : p.a.fy)));
    const row = (t, f) => `<tr><th scope="row">${t}</th>${l.map(p => `<td>${f(p.a, p)}</td>`).join('')}</tr>`;
    return `<p class="note">${esc(cap1(vraag(d)))}, peiljaar ${state.year}. Verander de vraag en de vergelijking rekent mee.</p><div class="scrollx"><table class="cmp"><thead><tr><td></td>${l.map((p, i) => `<th scope="col"><span class="ch"><i class="pinnr">${i + 1}</i><button type="button" class="link" data-act="cmpgo" data-v="${p.h}">${esc(p.a.naam)}</button><button type="button" class="x" data-act="cmpdel" data-v="${p.h}" aria-label="${esc(p.a.naam)} verwijderen">${icon('close')}</button></span></th>`).join('')}</tr></thead><tbody>
      ${row('Oordeel', p => stChip(p.ev.s, labels[p.ev.s]) + (l.length > 1 && p.ev.s * 10 + (p.fy < 0 ? 9 : p.fy) === best ? `<em>${p.ev.s <= 1 ? 'beste keus' : 'hier het eerst ruimte'}</em>` : ''))}
      ${d.req.mw && !d.klein ? row('Past hooguit', p => `<b>${p.max > 0 ? fmtMW(p.max) : 'Niets'}</b>`) : ''}
      ${row('Krapste schakel', p => `${esc(p.b.name)}<small>${pct(p.ev.r)}</small>`)}
      ${row('Ruimte vanaf', p => cap1(p.fyTxt) + (p.op ? `<small>tot ${YEARS[p.tot + 1]}</small>` : ''))}
      ${d.req.mw && !d.klein ? row('Uren per dag tekort', p => p.over ? String(p.over.over.filter(v => v > 0).length) : '0') : ''}
      ${row('Wachtrij', p => p.q > 0 && p.ev.b <= 4 ? `${fmtMW(p.q)}<small>${nf(p.n)} aanvragen</small>` : 'geen')}
      ${row('Afstand onderstation', (p, r) => `${nf(Math.hypot(hex.x[r.h] - p.st.x, hex.y[r.h] - p.st.y) / geo.KM, 1)} km<small>${esc(p.st.name)}</small>`)}
      ${row('Netbeheerder', p => esc(p.gem.op))}</tbody></table></div>`;
  }

  /* ---------- over de data ---------- */
  const about = () => `
    <p class="lead">Stroomzicht is een prototype. <b>Waar het net ligt, is echt. Hoe vol het is, is verzonnen.</b> Gebruik de kaart dus niet om te beslissen over een echte aansluiting. Kijk daarvoor op de ${link(BRON.kaart, 'capaciteitskaart van Netbeheer Nederland')}.</p>
    <div class="cols"><section><h3>Echt</h3><ul><li>${koppel.length} koppelstations, ${os.length} onderstations en de hoogspanningslijnen en -kabels ertussen, uit OpenStreetMap. Stations van één grote klant zijn weggelaten.</li><li>${gemeenten.length} gemeenten, ${nf(places.length)} woonplaatsen, ${nf(geo.pc4.size)} postcodegebieden en 10 miljoen adressen.</li><li>De landelijke wachtrij in 2026: ${nf(WACHTRIJ.A.mw)} MW voor afname en ${nf(WACHTRIJ.I.mw)} MW voor invoeding, medio 2026 volgens ${link(BRON.cijfers, 'Netbeheer Nederland')}.</li><li>De regels voor contracten en wachtlijsten, stand december 2026.</li></ul></section>
    <section><h3>Benaderd</h3><ul><li>Welk onderstation een buurt voedt: het dichtstbijzijnde van dezelfde netbeheerder.</li><li>De route: de kortste weg over echte lijnen.</li><li>De netbeheerder: één per gemeente, terwijl de grens er soms doorheen loopt.</li></ul></section>
    <section><h3>Verzonnen</h3><ul><li>De belasting, capaciteit en groei van elk station en elke kabel.</li><li>Alle uitbreidingen en jaartallen.</li><li>Hoe de wachtrij over het land verdeeld is.</li></ul></section></div>
    <h3>Zo rekent de kaart</h3><p>Voor elk uur van de dag telt de kaart uw vraag op bij wat er al is, op elke schakel tussen u en het landelijke net. Blijft alles onder 85%, dan is er ruimte. Tot 100% past het krap. Gaat het hooguit ${FLEX_UREN} uur per dag mis, en zit de schakel zonder u onder ${pct(FLEX_MAX)}, dan kan het buiten de piek. Anders komt u op de wachtrij. De zwakste schakel bepaalt het oordeel.</p>
    <h3>Bronnen</h3><p>Net en water: © OpenStreetMap-bijdragers (ODbL), via Overture Maps. Gemeenten en plaatsen: Overture Maps. Adressen: BAG, via Overture Maps. Code: GPL-3.0, op ${link('https://github.com/crisvdkooij/stroomzicht', 'GitHub')}.</p>`;

  return { analyse, detail, gemeente, gemText, overview, compare, about, summary, vraag, plaatsnaam, stChip };
}
