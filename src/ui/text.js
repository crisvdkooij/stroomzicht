// text.js — vaste teksten, keuzes per weergave en opmaak van getallen.
import { CATS } from '../model/grid.js';

export const $ = (s, el) => (el || document).querySelector(s);
export const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nf = (v, d = 0) => v.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
const NB = '\u00a0';
export const fmtMW = mw => mw <= 0 ? '0' + NB + 'kW' : mw < 0.0995 ? nf(Math.round(mw * 1000)) + NB + 'kW' : mw < 0.9995 ? nf(Math.round(mw * 100) * 10) + NB + 'kW' : mw < 9.95 ? nf(mw, 1) + NB + 'MW' : nf(Math.round(mw)) + NB + 'MW';
export const fmtMWh = v => v < 0.95 ? nf(Math.max(10, Math.round(v * 100) * 10)) + NB + 'kWh' : v < 9.95 ? nf(v, 1) + NB + 'MWh' : nf(Math.round(v)) + NB + 'MWh';
export const pct = r => Math.round(r * 100) + '%';
export const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
export const uur = h => String(((h % 24) + 24) % 24).padStart(2, '0') + ':00';
export const icon = (id, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
export const lijst = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' en ' + a[a.length - 1];

export const VIEWS = {
  thuis:   { label: 'Thuis', h: 'Kan het bij mij thuis?', lede: 'Kies wat u wilt aansluiten, en of uw aansluiting daarvoor zwaarder moet.', level: 'keten', metric: 'status', layers: { lines: false, stations: false, projects: false, queue: false, operators: false, gemeenten: false, labels: true } },
  bedrijf: { label: 'Bedrijf', h: 'Is er ruimte voor mijn bedrijf?', lede: 'Stel in hoeveel vermogen u nodig hebt en wanneer. De kaart toont waar dat past, met de cijfers van de netbeheerders.', level: 'keten', metric: 'status', layers: { lines: true, stations: true, projects: false, queue: false, operators: false, gemeenten: false, labels: true } },
  opwek:   { label: 'Opwek & opslag', h: 'Waar kan ik invoeden of opslaan?', lede: 'Voor zonneparken, windparken en batterijen.', level: 'keten', metric: 'status', layers: { lines: true, stations: true, projects: false, queue: false, operators: false, gemeenten: false, labels: true } },
  wachtrij: { label: 'Wachtrij', h: 'Hoe lang is de wachtrij?', lede: 'Hoeveel vermogen en hoeveel aanvragen op ruimte wachten, per gebied. Zoek een plek of klik op de kaart.', level: 'ms', metric: 'wachtrij', layers: { lines: false, stations: false, projects: false, queue: false, operators: false, gemeenten: false, labels: true } },
  regio:   { label: 'Regio & beleid', h: 'Waar knelt het, en tot wanneer?', lede: 'Klik op een gemeente voor de stand, de wachtrij en de plannen. Verken daarna wat er verandert als het tempo anders wordt.', level: 'keten', metric: 'status', layers: { lines: false, stations: false, projects: false, queue: true, operators: false, gemeenten: true, labels: true } },
  expert:  { label: 'Netexpert', h: 'Elk netvlak, elk uur', lede: 'Bekijk elk netvlak apart, kies wat de kaart kleurt en schuif door de dag.', level: 'hs', metric: 'status', layers: { lines: true, stations: true, projects: false, queue: false, operators: false, gemeenten: false, labels: true } },
};
export const HOME = {
  warmtepomp: { label: 'Warmtepomp', een: 'een warmtepomp', mw: 0.004, own: 'pomp', dir: 'A' },
  laadpaal:   { label: 'Laadpaal', een: 'een laadpaal', mw: 0.011, own: 'auto', dir: 'A' },
  zon:        { label: 'Zonnepanelen', een: 'zonnepanelen', mw: 0.005, own: 'sun', dir: 'I' },
};
export const OWNS = { dag: ['Overdag', 'ma–vr, 8 tot 17 uur'], winkel: ['Winkeltijden', '8 tot 21 uur'], vlak: ['Dag en nacht', 'altijd vol vermogen'], nacht: ["'s Nachts", 'vooral 21 tot 6 uur'], flex: ['Buiten de piek', 'niet van 7 tot 10 en 16 tot 21 uur'] };
export const PRESETS = [['Supermarkt', 0.15, 'winkel'], ['Distributiecentrum', 2, 'dag'], ['Laadplein trucks', 8, 'nacht'], ['Datacenter', 60, 'vlak'], ['Elektrolyser', 200, 'flex']];
export const TECH = { zon: ['Zonnepark', 'een zonnepark'], wind: ['Windpark', 'een windpark'], batterij: ['Batterij', 'een batterij'] };
export const AUD = {
  woningen:  { label: 'Woningbouw', een: '100 nieuwe woningen', mw: 0.15, own: 'pomp', cat: 'zwaar' },
  bedrijven: { label: 'Bedrijventerrein', een: 'een bedrijf van 1 MW', mw: 1, own: 'dag' },
  industrie: { label: 'Industrie', een: 'industrie van 60 MW', mw: 60, own: 'vlak' },
};
export const PW = { bedrijf: { key: 'power', min: 0.06, max: 300 }, opwek: { key: 'gen', min: 0.1, max: 300 } };
export const RUNGS = [
  { k: 'hs',  name: 'Hoogspanning', kv: '380–110 kV', sub: 'TenneT · officiële cijfers', tf: 'onderstation' },
  { k: 'ms',  name: 'Regionaal net', kv: '50–10 kV',  sub: 'Netbeheerder · officiële cijfers', tf: 'wijkstation' },
  { k: 'ls',  name: 'Laagspanning', kv: '0,4 kV',       sub: 'Uw straat · voorbeeldcijfers', tf: null },
];
export const METRICS = { status: 'Status', max: 'Hoeveel past er', jaar: 'Jaar met ruimte', wachtrij: 'Wachtrij in MW', aantal: 'Aantal aanvragen', knelpunt: 'Knelpunt', belasting: 'Hoe vol het zit' };
export const VIEW_METRICS = { thuis: [], bedrijf: ['status', 'max', 'jaar', 'wachtrij'], opwek: ['status', 'max', 'jaar', 'wachtrij'], wachtrij: ['wachtrij', 'aantal', 'status'], regio: ['status', 'jaar', 'wachtrij', 'aantal', 'knelpunt'], expert: ['status', 'knelpunt', 'jaar', 'wachtrij', 'aantal', 'belasting'] };
export const LAYERS = { lines: 'Lijnen en kabels', stations: 'Stations', projects: 'Uitbreidingen', queue: 'Wachtrij als bollen', gemeenten: 'Gemeentegrenzen', operators: 'Grenzen netbeheerders', labels: 'Plaatsnamen' };
export const GRANW = { hex: 'per buurt', gebied: 'per voedingsgebied', tennet: 'per TenneT-gebied' };
export const ST_SHORT = { echt: ['ruimte', 'beperkte ruimte', 'in onderzoek, met wachtrij', 'tekort, met wachtrij'], voorbeeld: ['ruimte', 'krap', 'vol op de piek', 'vol'] };
export const DIRW = { A: 'afname', I: 'invoeding', B: 'laden en ontladen' };
export const GROEI = [[0.5, 'Laag'], [1, 'Midden'], [1.8, 'Hoog']];
export const catByKey = k => CATS.find(c => c.key === k);

export function statusLabels(d) {
  if (d.view === 'thuis' && d.keten) return d.dir === 'I' ? ['Terugleveren kan', 'Kan, net is krap', 'Soms afschakelen', 'Eerst netverzwaring']
    : d.zwaar ? ['Kan direct', 'Kan, net is krap', 'Reken op wachttijd', 'Op de wachtlijst'] : ['Kan direct', 'Kan, net is krap', 'Kan met slim sturen', 'Eerst netverzwaring'];
  if (!d.req.mw) return d.els.some(k => k < 2) ? ['Ruimte', 'Beperkte ruimte', 'In onderzoek, wachtrij', 'Tekort, wachtrij'] : ['Ruimte', 'Krap', 'Vol op piekuren', 'Vol'];
  return ['Past', 'Past, maar krap', d.dir === 'B' ? 'Past buiten de piek' : 'Alleen buiten de piek', 'Past niet, wachtrij'];
}

export const BRON = {
  rvo: 'https://www.rvo.nl/onderwerpen/netcongestie/flexibel-contract',
  juli: 'https://www.netbeheernederland.nl/artikelen/nieuws/nieuwe-werkwijze-voor-stroomaanvragen-vanaf-1-juli',
  prio: 'https://www.netbeheernederland.nl/artikelen/zo-werkt-het/prioriteren-en-reserveren-op-het-stroomnet-6-veelgestelde-vragen',
  cijfers: 'https://www.netbeheernederland.nl/feiten-en-cijfers',
  acm: 'https://www.acm.nl/system/files/documents/overzicht-netcongestiemaatregelen-update-11-november-2026.pdf',
  fase: 'https://solarmagazine.nl/nieuws-zonne-energie/i44756/ce-delft-laadpaal-thuisbatterij-en-warmtepomp-passen-bijna-altijd-binnen-eenfaseaansluiting',
  kaart: 'https://capaciteitskaart.netbeheernederland.nl/',
};
// zo schrijven de voorwaarden van het Energie Dataportaal het voor
export const ATTRIB = 'Gezamenlijke netbeheerders, 2026. De gezamenlijke regionale netbeheerders behouden hun intellectuele eigendomsrechten (zoals het databankenrecht).';
export const datum = s => { const [j, m, d] = s.split('-'); return `${+d} ${['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'][m - 1]} ${j}`; };
export const PAGES = 'https://crisvdkooij.github.io/stroomzicht/';
