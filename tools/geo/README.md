# Van open data naar kaart

Deze scripts maken `src/data/land.json` en `src/data/net.json`. U hebt ze alleen nodig om de geodata te vernieuwen; de uitkomst staat in de repo.

```
pip install pyarrow s3fs shapely numpy
python tools/geo/1-ophalen.py /tmp/werk     # Overture Maps ophalen (S3, zonder account)
python tools/geo/2-land.py /tmp/werk        # gemeenten, water, buurcellen, plaatsen, postcodes
python tools/geo/3-net.py /tmp/werk         # stations en lijnen
npm test && npm run build
```

- **Bron.** [Overture Maps](https://overturemaps.org), uitgave 2026-12-16.0. Het net en het water komen daarin uit OpenStreetMap (ODbL), de adressen uit de BAG.
- **Buurcellen.** Zeshoeken van ongeveer 3 km². Elke cel krijgt een gemeente, een plaats, het aantal adressen en een onderstation.
- **Stations.** Koppelstations hebben 380 of 220 kV en ook 150 of 110 kV. Onderstations hebben 110 of 150 kV en voeden de regio. Stations van één grote klant, zoals een fabriek of het spoor, vallen weg.
- **Route.** Elk onderstation volgt de kortste weg over echte lijnen naar een koppelstation. Alleen Zuidplaspolder heeft geen lijn in de bron en krijgt een rechte lijn.
- **Netbeheerder.** Eén per gemeente: de standaard van de provincie, aangevuld met wat stations in OpenStreetMap als beheerder noemen. Dat is een benadering.
