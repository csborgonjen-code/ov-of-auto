import { fail, json, parseLatLon, USER_AGENT } from './_lib.js';

// OV-reis via de NS Reisinformatie API. De gratis key mag geen deur-tot-deur plannen,
// dus: dichtstbijzijnde stations zoeken, station→station plannen, en het stukje naar en
// van het station (lopen of bus/tram) zelf schatten.

const NS = 'https://gateway.apiportal.ns.nl/reisinformatie-api/api';

// --- Schatting voor het lokale stuk (aannames, bewust simpel en zichtbaar in de UI) ---
const WALK_MAX_KM = 1.2; // hemelsbreed; verder weg nemen we bus of tram
const WALK_DETOUR = 1.3; // looproute is langer dan hemelsbreed
const WALK_KMH = 5;
const BTM_DETOUR = 1.4;
const BTM_KMH = 22; // gemiddeld incl. haltes
const BTM_WAIT_MIN = 6; // gemiddelde wachttijd bij de halte
const BTM_BASE_EUR = 1.08; // instaptarief OV-chipkaart (schatting)
const BTM_PER_KM_EUR = 0.22; // kilometertarief bus/tram (schatting, verschilt per vervoerder)

type NsStation = {
  code: string;
  UICCode: string;
  namen: { lang: string; middel: string };
  lat: number;
  lng: number;
  distance: number; // meters
};

type NsLeg = {
  travelType: string;
  cancelled?: boolean;
  product?: { displayName?: string; categoryCode?: string; type?: string; shortCategoryName?: string };
  direction?: string;
  origin: { name: string; plannedDateTime?: string; plannedTrack?: string };
  destination: { name: string; plannedDateTime?: string };
  plannedDurationInMinutes?: number;
  distanceInMeters?: number;
};

type NsTrip = {
  status: string;
  optimal?: boolean;
  plannedDurationInMinutes: number;
  transfers: number;
  legs: NsLeg[];
  fares?: { priceInCents: number; product: string; travelClass: string; discountType: string }[];
  shareUrl?: { uri: string };
};

export type Access = { mode: 'lopen' | 'bus/tram'; km: number; minutes: number; cost: number };

async function ns<T>(path: string): Promise<T> {
  const key = process.env.NS_API_KEY;
  if (!key) throw Object.assign(new Error('NS_API_KEY ontbreekt op de server'), { status: 500 });
  const res = await fetch(`${NS}${path}`, {
    headers: { 'Ocp-Apim-Subscription-Key': key, 'user-agent': USER_AGENT, accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 429) throw Object.assign(new Error('De NS API is even overbelast. Probeer het zo opnieuw.'), { status: 503 });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = body?.errors?.[0]?.message ?? body?.message ?? `status ${res.status}`;
    throw Object.assign(new Error(`NS: ${msg}`), { status: res.status === 404 ? 404 : 502 });
  }
  return (await res.json()) as T;
}

function access(distanceM: number): Access {
  const km = distanceM / 1000;
  if (km <= WALK_MAX_KM) {
    const walkKm = km * WALK_DETOUR;
    return { mode: 'lopen', km: walkKm, minutes: Math.round((walkKm / WALK_KMH) * 60), cost: 0 };
  }
  const rideKm = km * BTM_DETOUR;
  return {
    mode: 'bus/tram',
    km: rideKm,
    minutes: Math.round(BTM_WAIT_MIN + (rideKm / BTM_KMH) * 60),
    cost: Math.round((BTM_BASE_EUR + rideKm * BTM_PER_KM_EUR) * 100) / 100,
  };
}

/** Max. 2 kandidaat-stations: de dichtstbijzijnde, plus de volgende als die niet veel verder is. */
function candidates(stations: NsStation[]): NsStation[] {
  const [first, ...rest] = stations;
  if (!first) return [];
  const second = rest.find((s) => s.distance <= first.distance + 3000);
  return second ? [first, second] : [first];
}

const MIN_TRAIN_KM = 5; // korter dan dit (hemelsbreed): geen treinreis

function haversineKm([lat1, lon1]: [number, number], [lat2, lon2]: [number, number]) {
  const r = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

const minutesBetween = (a?: string, b?: string) =>
  a && b ? Math.round((Date.parse(b.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')) - Date.parse(a.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))) / 60000) : 0;

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const from = parseLatLon(params.get('from'));
  const to = parseLatLon(params.get('to'));
  if (!from || !to) return fail('Ongeldige coördinaten');
  if (haversineKm(from, to) < MIN_TRAIN_KM) {
    return fail('Deze rit is te kort voor de trein. Voor zo’n afstand vergelijkt deze app (nog) niet met bus, tram of fiets.', 422);
  }

  try {
    const near = (p: [number, number]) =>
      ns<{ payload: NsStation[] }>(`/v2/stations/nearest?lat=${p[0]}&lng=${p[1]}&limit=3`).then((r) => candidates(r.payload));
    const [fromStations, toStations] = await Promise.all([near(from), near(to)]);
    if (!fromStations.length || !toStations.length) return fail('Geen treinstation gevonden in de buurt', 404);

    const pairs = fromStations
      .flatMap((a) => toStations.map((b) => ({ a, b })))
      .filter(({ a, b }) => a.code !== b.code);
    if (!pairs.length) {
      return fail('Begin en eind liggen bij hetzelfde station: voor deze rit pak je geen trein.', 422);
    }

    const options = await Promise.all(
      pairs.map(async ({ a, b }) => {
        const first = access(a.distance);
        const last = access(b.distance);
        const depart = new Date(Date.now() + first.minutes * 60000).toISOString();
        const data = await ns<{ trips: NsTrip[] }>(
          `/v3/trips?fromStation=${a.code}&toStation=${b.code}&dateTime=${encodeURIComponent(depart)}`,
        ).catch(() => ({ trips: [] as NsTrip[] }));
        const trip =
          data.trips.find((t) => t.optimal && t.status !== 'CANCELLED') ?? data.trips.find((t) => t.status !== 'CANCELLED');
        if (!trip) return null;
        return { a, b, first, last, trip, total: first.minutes + trip.plannedDurationInMinutes + last.minutes };
      }),
    );
    const best = options.filter((o) => o !== null).sort((x, y) => x.total - y.total)[0];
    if (!best) return fail('Geen treinreis gevonden voor deze route', 404);

    const { a, b, first, last, trip } = best;
    const fare = (discount: string) =>
      trip.fares?.find(
        (f) => f.product === 'OVCHIPKAART_ENKELE_REIS' && f.travelClass === 'SECOND_CLASS' && f.discountType === discount,
      )?.priceInCents;
    const full = fare('NO_DISCOUNT');

    const legs = trip.legs
      .filter((l) => !l.cancelled)
      .map((l) => ({
        kind: l.travelType === 'WALK' ? 'lopen' : (l.product?.type ?? 'TRAIN').toLowerCase(),
        name:
          l.travelType === 'WALK'
            ? 'Overstap lopen'
            : (l.product?.displayName ?? l.product?.shortCategoryName ?? 'Trein').replace(/^NS /, ''),
        from: l.origin.name,
        to: l.destination.name,
        departure: l.origin.plannedDateTime ?? null,
        arrival: l.destination.plannedDateTime ?? null,
        track: l.origin.plannedTrack ?? null,
        minutes: l.plannedDurationInMinutes ?? minutesBetween(l.origin.plannedDateTime, l.destination.plannedDateTime),
        km: (l.distanceInMeters ?? 0) / 1000,
      }));
    const trainLegs = legs.filter((l) => l.kind !== 'lopen');

    return json({
      fromStation: { code: a.code, name: a.namen.lang },
      toStation: { code: b.code, name: b.namen.lang },
      firstMile: first,
      lastMile: last,
      train: {
        departure: trainLegs[0]?.departure ?? null,
        arrival: trainLegs.at(-1)?.arrival ?? null,
        minutes: trip.plannedDurationInMinutes,
        transfers: trip.transfers,
        legs,
        shareUrl: trip.shareUrl?.uri ?? null,
      },
      // Enkele reis, 2e klas, OV-chipkaart/OVpay, in euro's.
      fares:
        full === undefined
          ? null
          : {
              full: full / 100,
              discount20: (fare('DISCOUNT_20_PERCENT') ?? full * 0.8) / 100,
              discount40: (fare('DISCOUNT_40_PERCENT') ?? full * 0.6) / 100,
            },
    });
  } catch (err) {
    const e = err as Error & { status?: number };
    return fail(e.message.startsWith('NS') || e.status ? e.message : `OV-reis ophalen mislukt: ${e.message}`, e.status ?? 502);
  }
}
