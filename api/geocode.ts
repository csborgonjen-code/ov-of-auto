import { fail, getJson, json, throttle } from './_lib.js';

// Vrije tekst → coördinaat via Nominatim. Alleen bij "Vergelijk" als iemand geen
// suggestie heeft gekozen, dus geen autocomplete-verkeer. Max 1 verzoek/s (usage policy).

type NominatimResult = { lat: string; lon: string; name: string; display_name: string };

const wait = throttle(1100);

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (q.length < 2) return fail('Vul een adres, plaats of station in');
  if (q.length > 200) return fail('Zoekterm is te lang');

  await wait();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=nl&limit=1&q=${encodeURIComponent(q)}`;
  try {
    const [hit] = await getJson<NominatimResult[]>(url);
    if (!hit) return fail(`We konden "${q}" niet vinden`, 404);
    return json(
      { label: hit.name || q, sub: hit.display_name, lat: Number(hit.lat), lon: Number(hit.lon) },
      { maxAge: 604800 },
    );
  } catch (err) {
    return fail(`Adres opzoeken mislukt: ${(err as Error).message}`, 502);
  }
}
