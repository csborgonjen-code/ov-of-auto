import type { FuelPrices, OvTrip, Place, RouteInfo, Vehicle } from './types';

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'Er ging iets mis. Probeer het opnieuw.');
  return body as T;
}

export const suggest = (q: string, signal?: AbortSignal) =>
  get<{ results: Place[] }>(`/api/suggest?q=${encodeURIComponent(q)}`, signal).then((r) => r.results);

export const geocode = (q: string) => get<Place>(`/api/geocode?q=${encodeURIComponent(q)}`);

export const route = (from: Place, to: Place) =>
  get<RouteInfo>(`/api/route?from=${from.lat},${from.lon}&to=${to.lat},${to.lon}`);

export const vehicle = (kenteken: string) => get<Vehicle>(`/api/vehicle?kenteken=${encodeURIComponent(kenteken)}`);

export const fuelPrices = () => get<FuelPrices>('/api/fuel');

export const ov = (from: Place, to: Place) => get<OvTrip>(`/api/ov?from=${from.lat},${from.lon}&to=${to.lat},${to.lon}`);
