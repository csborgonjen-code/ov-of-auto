import { fail, getJson, json } from './_lib.js';

// Autocomplete via Photon (komoot), gebouwd op OSM-data en wél bedoeld voor
// zoeken-terwijl-je-typt. Nominatim staat autocomplete niet toe in zijn usage policy.

type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    street?: string;
    housenumber?: string;
    postcode?: string;
    city?: string;
    district?: string;
    locality?: string;
    state?: string;
    osm_key?: string;
    osm_value?: string;
    type?: string;
  };
};

const NL_BBOX = '3.2,50.7,7.3,53.6';

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (q.length < 3) return json({ results: [] });
  if (q.length > 120) return fail('Zoekterm is te lang');

  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&bbox=${NL_BBOX}`;
  try {
    const data = await getJson<{ features: PhotonFeature[] }>(url, 5000);
    const seen = new Set<string>();
    const results = [];
    for (const f of data.features) {
      const p = f.properties;
      if (p.type === 'country') continue;
      const isStation = p.osm_key === 'railway' || p.osm_value === 'station';
      const street = p.street ? `${p.street}${p.housenumber ? ' ' + p.housenumber : ''}` : '';
      const label = p.name ?? street ?? p.city;
      if (!label) continue;
      const place = p.city && p.city !== label ? p.city : p.state !== label ? p.state : '';
      const sub =
        p.type === 'state'
          ? 'Provincie'
          : [p.name && street && street !== p.name ? street : '', place].filter(Boolean).join(', ');
      const key = `${label}|${sub}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const [lon, lat] = f.geometry.coordinates;
      results.push({ label, sub, lat, lon, kind: isStation ? 'station' : p.type === 'house' || p.housenumber ? 'adres' : 'plaats' });
      if (results.length === 6) break;
    }
    return json({ results }, { maxAge: 86400 });
  } catch (err) {
    return fail(`Suggesties ophalen mislukt: ${(err as Error).message}`, 502);
  }
}
