import { fail, getJson, json, parseLatLon } from './_lib.js';

// Rijafstand en rijtijd. Eerst TomTom (met het verkeer van dit moment); lukt dat niet, of is er
// geen key, dan de publieke OSRM-demoserver (OSM-data, zonder verkeer).

type LatLon = [number, number];
type RouteInfo = {
  km: number;
  minutes: number;
  roads: string[];
  /** Extra minuten door verkeer; null als er geen verkeersinformatie is. */
  delayMinutes: number | null;
  credit: string | null;
};

type TomTomResponse = {
  routes?: {
    summary: { lengthInMeters: number; travelTimeInSeconds: number; noTrafficTravelTimeInSeconds: number };
    sections?: { sectionType: string; importantRoadStretchIndex?: number; roadNumbers?: { text: string }[] }[];
  }[];
};

type OsrmStep = { ref?: string; distance: number };
type OsrmResponse = {
  code: string;
  routes?: { distance: number; duration: number; legs: { steps: OsrmStep[] }[] }[];
};

const isRoad = (ref: string) => /^[AN]\d+$/.test(ref);

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const from = parseLatLon(params.get('from'));
  const to = parseLatLon(params.get('to'));
  if (!from || !to) return fail('Ongeldige coördinaten');

  const key = process.env.TOMTOM_API_KEY;
  if (key) {
    try {
      // Bewust geen cache: verkeer verandert, en TomTom staat opslaan voor meerdere gebruikers niet toe.
      return json(await viaTomTom(from, to, key), { noStore: true });
    } catch (err) {
      console.error(`TomTom mislukt, terugval op OSRM: ${(err as Error).message}`);
    }
  }

  try {
    const route = await viaOsrm(from, to);
    if (!route) return fail('Geen autoroute gevonden tussen deze punten', 404);
    // Met key is dit een tijdelijke terugval: niet bewaren, zodat de volgende keer weer verkeer meetelt.
    return json(route, key ? { noStore: true } : { maxAge: 86400 });
  } catch (err) {
    return fail(`Route berekenen mislukt: ${(err as Error).message}`, 502);
  }
}

async function viaTomTom(from: LatLon, to: LatLon, key: string): Promise<RouteInfo> {
  const query = new URLSearchParams({
    key,
    traffic: 'true',
    departAt: 'now',
    computeTravelTimeFor: 'all',
    sectionType: 'importantRoadStretch',
    routeRepresentation: 'summaryOnly',
  });
  const [data, credit] = await Promise.all([
    getJson<TomTomResponse>(
      `https://api.tomtom.com/routing/1/calculateRoute/${from.join(',')}:${to.join(',')}/json?${query}`,
      6000,
      0,
    ),
    // De voorwaarden vragen om de bronvermelding uit de Copyrights API.
    getJson<{ copyrightsCaption: string }>(`https://api.tomtom.com/map/2/copyrights/caption.json?key=${key}`, 3000, 0)
      .then((c) => c.copyrightsCaption)
      .catch(() => '©TomTom'),
  ]);
  const route = data.routes?.[0];
  if (!route) throw new Error('geen route in antwoord');

  // Secties staan op volgorde van de route; de index geeft aan hoe belangrijk de weg is (0 = belangrijkst).
  const roads = (route.sections ?? [])
    .filter((s) => s.sectionType === 'IMPORTANT_ROAD_STRETCH' && (s.importantRoadStretchIndex ?? 99) < 3)
    .map((s) => s.roadNumbers?.map((r) => r.text).find(isRoad))
    .filter((r): r is string => Boolean(r));

  const { lengthInMeters, travelTimeInSeconds, noTrafficTravelTimeInSeconds } = route.summary;
  return {
    km: lengthInMeters / 1000,
    minutes: travelTimeInSeconds / 60,
    roads: [...new Set(roads)],
    delayMinutes: Math.max(0, (travelTimeInSeconds - noTrafficTravelTimeInSeconds) / 60),
    credit,
  };
}

async function viaOsrm(from: LatLon, to: LatLon): Promise<RouteInfo | null> {
  const coords = `${from[1]},${from[0]};${to[1]},${to[0]}`;
  const data = await getJson<OsrmResponse>(
    `https://router.project-osrm.org/route/v1/driving/${coords}?overview=false&steps=true`,
    10000,
  );
  const route = data.routes?.[0];
  if (data.code !== 'Ok' || !route) return null;

  // Belangrijkste wegen (A- en N-wegen) op volgorde van de route, gewogen op afstand.
  const byRoad = new Map<string, number>();
  for (const step of route.legs.flatMap((l) => l.steps)) {
    const ref = step.ref?.split(';')[0]?.trim();
    if (ref && isRoad(ref)) byRoad.set(ref, (byRoad.get(ref) ?? 0) + step.distance);
  }
  const roads = [...byRoad.entries()]
    .filter(([, d]) => d > 3000)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([r]) => r)
    .sort((a, b) => [...byRoad.keys()].indexOf(a) - [...byRoad.keys()].indexOf(b));

  return { km: route.distance / 1000, minutes: route.duration / 60, roads, delayMinutes: null, credit: null };
}
