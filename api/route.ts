import { fail, getJson, json, parseLatLon } from './_lib.js';

// Rijafstand en rijtijd via de publieke OSRM-demoserver (OSM-data, geen verkeersinfo).

type OsrmStep = { ref?: string; distance: number };
type OsrmResponse = {
  code: string;
  routes?: { distance: number; duration: number; legs: { steps: OsrmStep[] }[] }[];
};

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const from = parseLatLon(params.get('from'));
  const to = parseLatLon(params.get('to'));
  if (!from || !to) return fail('Ongeldige coördinaten');

  const coords = `${from[1]},${from[0]};${to[1]},${to[0]}`;
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=false&steps=true`;
  try {
    const data = await getJson<OsrmResponse>(url, 10000);
    const route = data.routes?.[0];
    if (data.code !== 'Ok' || !route) return fail('Geen autoroute gevonden tussen deze punten', 404);

    // Belangrijkste wegen (A- en N-wegen) op volgorde van de route, gewogen op afstand.
    const byRoad = new Map<string, number>();
    for (const step of route.legs.flatMap((l) => l.steps)) {
      const ref = step.ref?.split(';')[0]?.trim();
      if (ref && /^[AN]\d+$/.test(ref)) byRoad.set(ref, (byRoad.get(ref) ?? 0) + step.distance);
    }
    const roads = [...byRoad.entries()]
      .filter(([, d]) => d > 3000)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([r]) => r)
      .sort((a, b) => [...byRoad.keys()].indexOf(a) - [...byRoad.keys()].indexOf(b));

    return json(
      { km: route.distance / 1000, minutes: route.duration / 60, roads },
      { maxAge: 86400 },
    );
  } catch (err) {
    return fail(`Route berekenen mislukt: ${(err as Error).message}`, 502);
  }
}
