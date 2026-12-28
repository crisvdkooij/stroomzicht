# Van open data naar kaart

Deze scripts maken `src/data/land.json`, `src/data/net.json` en `src/data/congestie.json`. U hebt ze alleen nodig om de data te vernieuwen; de uitkomst staat in de repo.

```
pip install pyarrow s3fs shapely numpy
python tools/geo/1-ophalen.py /tmp/werk     # Overture Maps ophalen (S3, zonder account)
python tools/geo/2-land.py /tmp/werk        # gemeenten, water, buurcellen, plaatsen, postcodes
python tools/geo/3-net.py /tmp/werk         # stations en lijnen
python tools/geo/4-congestie.py /tmp/werk   # officiële cijfers van de capaciteitskaart
npm test && npm run build
```

Alleen nieuwe congestiecijfers? Gooi `/tmp/werk/congestie` weg en draai stap 4 opnieuw. Die stap gebruikt de adressen uit stap 1. Begint er een nieuw kalenderjaar, schuif dan ook `JAREN` in stap 4 en `YEARS` in `src/model/grid.js` op.

- **Bron.** [Overture Maps](https://overturemaps.org), uitgave 2026-12-16.0. Het net en het water komen daarin uit OpenStreetMap (ODbL), de adressen uit de BAG.
- **Buurcellen.** Zeshoeken van ongeveer 3 km². Elke cel krijgt een gemeente, een plaats, het aantal adressen en het gebied van de netbeheerder waar de meeste postcodes van die cel onder vallen.
- **Stations.** Koppelstations hebben 380 of 220 kV en ook 150 of 110 kV. Onderstations hebben 110 of 150 kV en voeden de regio. Stations van één grote klant, zoals een fabriek of het spoor, vallen weg.
- **Route.** Elk onderstation volgt de kortste weg over echte lijnen naar een koppelstation. Alleen Zuidplaspolder heeft geen lijn in de bron en krijgt een rechte lijn.
- **Congestie.** De open exports van [capaciteitskaart.netbeheernederland.nl](https://capaciteitskaart.netbeheernederland.nl/): status per volledige postcode, cijfers per voedingsgebied en TenneT-gebied, en geplande uitbreidingen. Gebruik mag met bronvermelding: gezamenlijke netbeheerders, met het jaar. De voorwaarden staan geen links toe naar de eigen sites van de netbeheerders zonder toestemming, dus die staan er niet in.
- **Gebieden.** Een gebied op de kaart is een voedingsgebied met één status, één netbeheerder en één TenneT-gebied. Heeft een voedingsgebied meer kleuren, dan wordt het gesplitst. Vandaar 1.092 gebieden uit 606 voedingsgebieden, waarvan er 777 op minstens één buurcel de meeste postcodes hebben.
