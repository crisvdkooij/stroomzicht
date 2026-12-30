# Stroomzicht

Stroomzicht laat zien waar ruimte is op het Nederlandse stroomnet, en wat u kunt doen als die er niet is. U kiest wat u wilt aansluiten, de kaart kleurt waar dat past, van 2026 tot en met 2036.

**De ruimte op het regionale net en het hoogspanningsnet komt uit de officiële cijfers van de netbeheerders. De cijfers over uw eigen straat zijn een voorbeeld.** Het is een prototype: vraag voor een echte aansluiting altijd een offerte aan.

- Het prototype: https://crisvdkooij.github.io/stroomzicht/
- De film over versie 1: https://crisvdkooij.github.io/stroomzicht/film.html

`index.html` is één bestand zonder externe verzoeken. Het opent ook zonder server en zonder internet.

## Zes weergaven

| Weergave | Vraag | Bijzonder |
|---|---|---|
| Thuis | Kan mijn warmtepomp, laadpaal of zonnedak erbij? | Binnen de huidige aansluiting, of zwaarder en nieuw met de wachtlijst van juli 2026 |
| Bedrijf | Is er ruimte voor X MW? | Vermogen en gebruikstijd tellen echt mee |
| Opwek & opslag | Waar kan ik invoeden of opslaan? | Zon, wind, en batterijen die vrij handelen of meebewegen met het net |
| Wachtrij | Hoeveel wacht er, waar en tot wanneer? | Vermogen en aantal aanvragen per voedingsgebied en TenneT-gebied, voor afname en invoeding. Met een voorbeeld van wie er wachten en in welke buurt |
| Regio & beleid | Waar knelt het, en tot wanneer? | Rapport per gemeente, met wachtrij, voedingsgebieden en geplande uitbreidingen |
| Netexpert | Hoe staat elk netvlak ervoor? | Hoogspanning, regionaal net en laagspanning apart, hoe vol per uur, sorteerbare lijst |

In elke weergave kunt u zoeken op volledige postcode, plaats, gemeente of station, het jaar verschuiven, een scenario kiezen, tot vier plekken vergelijken en een link delen.

## Zo rekent de kaart

De status van de netbeheerder is leidend. Meldt die een tekort of een onderzoek met wachtrij, dan past een nieuwe aanvraag niet, tot het jaar waarin de netbeheerder weer ruimte verwacht. Is er geen tekort, dan telt het model uw vraag op bij de belasting en de aanvragen die al lopen.

Tot 20 MW tellen het regionale net en het hoogspanningsnet van TenneT mee, daarboven alleen TenneT. Thuis tellen de straat en het wijkstation, en bij een zwaardere of nieuwe aansluiting het regionale net en TenneT. De zwakste schakel bepaalt het oordeel:

| Oordeel | Regel |
|---|---|
| Past | Geen tekort, en alle uren onder 85% van de capaciteit |
| Past, maar krap | Beperkte ruimte, tot 100%, of alleen als een deel van de lopende aanvragen niet doorgaat |
| Alleen buiten de piek | Een schatting: hooguit 10 uur per dag te vol, en zonder u niet boven 115% |
| Past niet, wachtrij | Al het andere |

## Wat officieel is en wat niet

- **Officieel:** per voedingsgebied (606) en TenneT-gebied (23) de status, de wachtrij, het verwachte jaar met ruimte en, waar gegeven, capaciteit en belasting tot 2036; 577 geplande uitbreidingen; het gebied bij elke volledige postcode. Stand december 2026, uit de open exports van de capaciteitskaart. Ook echt: 33 koppelstations, 280 onderstations en de lijnen ertussen, 342 gemeenten, 2.547 plaatsen en 10 miljoen adressen.
- **Geschat:** de verdeling van de piek over de dag, de groei waar geen prognose is, het gebied per buurcel (de meeste postcodes tellen) en de route naar het koppelstation.
- **Voorbeeld:** de belasting van wijkstations en kabels in de straat. Daarover bestaan geen open cijfers. Ze zijn verzonnen, met een vast zaadje, en tellen alleen bij de vraag of iets thuis binnen de huidige aansluiting past, en op het netvlak Laagspanning. Ook verzonnen: wie er in de wachtrij staan, sinds wanneer en in welke buurt, en een getal waar de netbeheerder wel een tekort meldt maar geen wachtrij. Die uitsplitsing telt op tot het officiële getal; verzonnen getallen tellen nooit mee in een officieel totaal. De kaart zet er overal Voorbeeld bij.

De cijfers zijn indicatief en verversen niet vanzelf. Zie [tools/geo](tools/geo/README.md) om ze bij te werken. Alleen een offerte van de netbeheerder geeft zekerheid.

## Opbouw

```
src/data/          gemeenten, water, buurcellen, het net en de officiële congestiecijfers, uit open data
src/model/geo.js   pakt de geodata uit, met zoeken op plek en routes over het net
src/model/grid.js  status, uitbreidingen, scenario's en alle rekenregels
src/model/wachtrij.js  de wachtrij: wat gemeld is, en het verzonnen voorbeeld voor de rest
src/map.js         de kaart, in vier canvaslagen
src/app.js         keuzes, kaart, tijdbalk en knoppen
src/ui/            panelen, grafieken, zoeken, adres, en het blad op de telefoon
tests/             tests van model, zoeken en adressen
tools/             kliktest, schermafbeeldingen en de herkomst van de data
build.mjs          bundelt alles tot index.html en film.html
```

```
npm ci
npm test           # model, zoeken en adressen
npm run build      # schrijft index.html en film.html
npm run klik       # loopt alle knoppen na in een browser (Playwright nodig)
npm run beeld -- /tmp/beeld      # schermafbeeldingen van alle weergaven
```

## Online zetten

De workflow `.github/workflows/pages.yml` test elke push en zet `main` op GitHub Pages. Hetzelfde `index.html` staat als artifact op claude.ai. Werk die twee samen bij, zodat ze gelijk blijven.

## Promofilm

`promo/capaciteitskaart-promo.mp4` (102 seconden) toont versie 1, onder de oude naam Capaciteitskaart. Het opnamescript `promo/maak-film.sh` bedient de knoppen van versie 1 en werkt dus alleen vanaf commit `93847f3`.

## Licentie

De code valt onder de GPL-3.0, zie `LICENSE`. Gebundeld: d3 (ISC), Inter en Barlow Semi Condensed (OFL).

Geodata: © OpenStreetMap-bijdragers (ODbL) en Overture Maps Foundation; adressen uit de BAG van het Kadaster.

Congestiecijfers (`src/data/congestie.json`, en dezelfde gegevens in `index.html`): gezamenlijke netbeheerders, 2026. De gezamenlijke regionale netbeheerders behouden hun intellectuele eigendomsrechten (zoals het databankenrecht). Hergebruik mag met deze bronvermelding; aan de gegevens kunnen geen rechten worden ontleend. Ze vallen dus niet onder de GPL. Voor `src/data/` gelden de voorwaarden van die bronnen.
