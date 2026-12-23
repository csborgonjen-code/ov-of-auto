# OV of auto

Vergelijk een reis op reistijd en kosten: auto vs. OV.

**Status:** auto- en OV-kant werken end-to-end.

## Lokaal draaien

```bash
npm install
npm run dev
```

De bestanden in `api/` zijn Vercel serverless functions. Lokaal draait een kleine Vite-plugin
(`vite.config.ts`) ze op dezelfde `/api/...`-paden, dus je hebt de Vercel CLI niet nodig.

## Databronnen

| Route            | Bron                                   | Key? | Opmerking |
|------------------|----------------------------------------|------|-----------|
| `/api/suggest`   | Photon (komoot), OSM-data              | nee  | Autocomplete; Nominatim staat autocomplete niet toe |
| `/api/geocode`   | Nominatim (OSM)                        | nee  | Alleen bij vrije tekst; max 1 req/s, eigen User-Agent |
| `/api/route`     | TomTom Routing API, terugval OSRM      | ja   | `TOMTOM_API_KEY`; afstand + rijtijd met actueel verkeer. Zonder key of bij een fout: OSRM zonder verkeer |
| `/api/vehicle`   | RDW open data (`m9d7-ebf2`, `8ys7-d773`) | nee | Verbruik: WLTP → NEDC → afgeleid uit CO2 → gemiddelde |
| `/api/fuel`      | CBS open data (`80416ned`)             | nee  | Landelijke gemiddelde pompprijs per dag |
| `/api/ov`        | NS Reisinformatie API                  | ja   | `NS_API_KEY`; dichtstbijzijnde stations, trein + prijs (vol, −20%, −40%) |

### OV-berekening
- De gratis NS-key mag geen deur-tot-deur plannen. Daarom: max. 2 dichtstbijzijnde stations per kant,
  station→station plannen, en de snelste combinatie kiezen.
- Het stuk naar/van het station is een schatting: lopen tot 1,2 km hemelsbreed, anders bus/tram
  (instaptarief + kilometertarief). Constanten staan bovenin `api/ov.ts`.
- Kortingskaarten (`src/lib/ov.ts`): spits = werkdagen 06:30–09:00 en 16:00–18:30.
  Dal Voordeel 40% dal; Altijd Voordeel 40% dal / 20% spits; Dal Vrij gratis dal / 20% spits;
  Weekend Vrij gratis weekend / 40% doordeweeks dal. Feestdagen nog niet meegenomen.
- Ritten korter dan 5 km hemelsbreed krijgen geen treinadvies.
- CO₂ (`src/lib/co2.ts`): auto = liters × uitlaatfactor (benzine 2,37, diesel 2,65, LPG 1,66 kg/L;
  stroom 0,3 kg/kWh), 1 persoon. OV per reizigerskm: trein 5 g, bus/tram 50 g (schattingen).
- Limiet TomTom (gratis): 20.000 routes per maand, daarna geblokkeerd. Resultaten mogen niet worden gecachet.
- Limiet NS (gratis): 300 verzoeken per 5 minuten. Eén vergelijking kost 2–6 verzoeken.

Antwoorden (behalve TomTom) krijgen een CDN-cache-header, zodat de gratis diensten zo min mogelijk belast worden.

## Deploy (Vercel)

De repo is gekoppeld aan Vercel: elke push naar `main` gaat automatisch live op https://ov-of-auto.vercel.app.
Zet de keys als environment variables `NS_API_KEY` en `TOMTOM_API_KEY` (nooit in de browser). Lokaal: `.env.local`.
