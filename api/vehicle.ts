import { fail, getJson, json } from './_lib.js';

// Voertuiggegevens op kenteken via RDW open data (geen key nodig).
//   m9d7-ebf2: gekentekende voertuigen (merk, handelsbenaming)
//   8ys7-d773: brandstof (soort, verbruik WLTP of oudere NEDC-waarde)

type RdwVoertuig = { merk?: string; handelsbenaming?: string; voertuigsoort?: string; datum_eerste_toelating?: string };
type RdwBrandstof = {
  brandstof_volgnummer?: string;
  brandstof_omschrijving?: string;
  brandstof_verbruik_gecombineerd_wltp?: string;
  brandstofverbruik_gecombineerd?: string;
  elektrisch_verbruik_enkel_elektrisch_wltp?: string;
  emissie_co2_gecombineerd_wltp?: string;
  co2_uitstoot_gecombineerd?: string;
};

// Zonder verbruiksopgave: afleiden uit CO2 (g/km). 1 L benzine ≈ 2370 g CO2, diesel ≈ 2650 g, LPG ≈ 1660 g.
const CO2_PER_LITER: Partial<Record<Fuel, number>> = { benzine: 23.7, diesel: 26.5, lpg: 16.6 };

export type Fuel = 'benzine' | 'diesel' | 'lpg' | 'elektrisch';

const FUEL_MAP: Record<string, Fuel> = {
  Benzine: 'benzine',
  Diesel: 'diesel',
  LPG: 'lpg',
  Elektriciteit: 'elektrisch',
};

const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());

export async function GET(request: Request): Promise<Response> {
  const raw = new URL(request.url).searchParams.get('kenteken') ?? '';
  const kenteken = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{6}$/.test(kenteken)) return fail('Een kenteken heeft 6 letters en cijfers, bijv. AB-123-C');

  const base = 'https://opendata.rdw.nl/resource';
  try {
    const [voertuigen, brandstoffen] = await Promise.all([
      getJson<RdwVoertuig[]>(`${base}/m9d7-ebf2.json?kenteken=${kenteken}`),
      getJson<RdwBrandstof[]>(`${base}/8ys7-d773.json?kenteken=${kenteken}`),
    ]);
    const v = voertuigen[0];
    if (!v) return fail(`Kenteken ${kenteken} niet gevonden bij de RDW`, 404);

    const merk = v.merk ? titleCase(v.merk) : '';
    let model = v.handelsbenaming ? titleCase(v.handelsbenaming) : '';
    // RDW herhaalt het merk soms in de handelsbenaming ("TOYOTA YARIS").
    if (merk && model.toLowerCase().startsWith(merk.toLowerCase() + ' ')) model = model.slice(merk.length + 1);

    const fuels = brandstoffen
      .sort((a, b) => Number(a.brandstof_volgnummer) - Number(b.brandstof_volgnummer))
      .map((b) => {
        const fuel = FUEL_MAP[b.brandstof_omschrijving ?? ''];
        const wltp = Number(b.brandstof_verbruik_gecombineerd_wltp);
        const nedc = Number(b.brandstofverbruik_gecombineerd);
        const kwh = Number(b.elektrisch_verbruik_enkel_elektrisch_wltp); // Wh/km
        let usage: number | null = null;
        const co2 = Number(b.emissie_co2_gecombineerd_wltp) || Number(b.co2_uitstoot_gecombineerd);
        let source: 'wltp' | 'nedc' | 'co2' | null = null;
        if (fuel === 'elektrisch' && kwh > 0) {
          usage = kwh / 10; // Wh/km → kWh/100 km
          source = 'wltp';
        } else if (wltp > 0) {
          usage = wltp;
          source = 'wltp';
        } else if (nedc > 0) {
          usage = nedc;
          source = 'nedc';
        } else if (fuel && CO2_PER_LITER[fuel] && co2 > 0) {
          usage = Math.round((co2 / CO2_PER_LITER[fuel]!) * 10) / 10;
          source = 'co2';
        }
        // Onwaarschijnlijke waardes (bijv. vrachtwagens met verbruik per km) negeren.
        if (usage !== null && (usage < 1 || usage > 40)) {
          usage = null;
          source = null;
        }
        return { fuel, label: b.brandstof_omschrijving ?? 'Onbekend', usage, source };
      });

    // Hybride (benzine + stroom): reken met de brandstofmotor, die bepaalt de pompkosten.
    const primary =
      fuels.find((f) => f.fuel && f.fuel !== 'elektrisch') ?? fuels.find((f) => f.fuel) ?? null;

    return json(
      {
        kenteken,
        merk,
        model,
        voertuigsoort: v.voertuigsoort ?? null,
        bouwjaar: v.datum_eerste_toelating ? Number(v.datum_eerste_toelating.slice(0, 4)) : null,
        fuel: primary?.fuel ?? null,
        fuelLabel: primary?.label ?? null,
        usage: primary?.usage ?? null,
        usageSource: primary?.source ?? null,
        hybrid: fuels.some((f) => f.fuel === 'elektrisch') && fuels.some((f) => f.fuel && f.fuel !== 'elektrisch'),
      },
      { maxAge: 86400 },
    );
  } catch (err) {
    return fail(`RDW-gegevens ophalen mislukt: ${(err as Error).message}`, 502);
  }
}
