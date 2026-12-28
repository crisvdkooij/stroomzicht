# Stroomzicht

Stroomzicht laat zien waar ruimte is op het Nederlandse stroomnet, en wat u kunt doen als die er niet is. U kiest wat u wilt aansluiten, de kaart kleurt waar dat past, van 2026 tot en met 2035.

**Waar het net ligt, is echt. Hoe vol het is, is verzonnen.** Het is een prototype: gebruik het niet om te beslissen over een echte aansluiting.

- Het prototype: https://crisvdkooij.github.io/stroomzicht/
- De film over versie 1: https://crisvdkooij.github.io/stroomzicht/film.html

`index.html` is één bestand zonder externe verzoeken. Het opent ook zonder server en zonder internet.

## Vijf weergaven

| Weergave | Vraag | Bijzonder |
|---|---|---|
| Thuis | Kan mijn warmtepomp, laadpaal of zonnedak erbij? | Binnen de huidige aansluiting, of zwaarder en nieuw met de wachtlijst van juli 2026 |
| Bedrijf | Is er ruimte voor X MW? | Vermogen en gebruikstijd tellen echt mee |
| Opwek & opslag | Waar kan ik invoeden of opslaan? | Zon, wind, en batterijen die vrij handelen of meebewegen met het net |
| Regio & beleid | Waar knelt het, en tot wanneer? | Rapport per gemeente, met wachtrij, stations en plannen |
| Netexpert | Hoe staat elk netvlak ervoor? | Elk netvlak apart, belasting per uur, sorteerbare lijst |

In elke weergave kunt u zoeken op postcode, plaats, gemeente of station, het jaar verschuiven, een scenario kiezen, tot vier plekken vergelijken en een link delen.

## Zo rekent de kaart

Tussen een aansluiting en het landelijke net zitten zeven schakels: EHS-net, koppelstation, HS-net, onderstation, MS-net, wijkstation en LS-net. Het vermogen bepaalt waar u aansluit, en dus welke schakels meetellen.

Voor elk uur van de dag telt het model uw vraag op bij de belasting die er al is. De zwakste schakel bepaalt het oordeel:

| Oordeel | Regel |
|---|---|
| Past | Alle uren onder 85% van de capaciteit |
| Past, maar krap | Alle uren tot 100% |
| Alleen buiten de piek | Hooguit 10 uur per dag te vol, en zonder u niet boven 115% |
| Past niet, wachtrij | Al het andere |

## Wat echt is en wat niet

- **Echt:** 33 koppelstations, 280 onderstations en de lijnen ertussen; 342 gemeenten, 2.547 plaatsen, 4.075 postcodegebieden en 10 miljoen adressen; de landelijke wachtrij van medio 2026 (Netbeheer Nederland); de regels voor contracten en wachtlijsten.
- **Benaderd:** welk onderstation een buurt voedt, de route naar het koppelstation, en de netbeheerder per gemeente.
- **Verzonnen:** de belasting, capaciteit en groei van elk station en elke kabel, alle uitbreidingen, en hoe de wachtrij over het land verdeeld is. Een vast zaadje zorgt dat dit elke keer gelijk is.

## Opbouw

```
src/data/          gemeenten, water, buurcellen en het net, uit open data
src/model/geo.js   pakt de geodata uit, met zoeken op plek en routes over het net
src/model/grid.js  belasting, uitbreidingen, scenario's en alle rekenregels
src/map.js         de kaart, in vier canvaslagen
src/app.js         keuzes, kaart, tijdbalk en knoppen
src/ui/            panelen, grafieken, zoeken, adres, en het blad op de telefoon
tests/             tests van model, zoeken en adressen
tools/             kliktest, schermafbeeldingen en de herkomst van de geodata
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

Geodata: © OpenStreetMap-bijdragers (ODbL) en Overture Maps Foundation; adressen uit de BAG van het Kadaster. Voor `src/data/` gelden de voorwaarden van die bronnen.
