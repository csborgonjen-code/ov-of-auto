// Gedeelde helpers voor de serverfuncties. Bestanden met een _ worden door Vercel
// niet als losse function gepubliceerd.

export const USER_AGENT = 'ov-of-auto/0.1 (+https://github.com/csborgonjen-code/Portfolio)';

export function json(data: unknown, init: { status?: number; maxAge?: number; noStore?: boolean } = {}): Response {
  const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8' };
  if (init.noStore) headers['cache-control'] = 'no-store';
  else if (init.maxAge && (init.status ?? 200) < 400) {
    // CDN-cache op Vercel; scheelt verzoeken aan de gratis open-data-diensten.
    headers['cache-control'] = `public, s-maxage=${init.maxAge}, stale-while-revalidate=${init.maxAge}`;
  }
  return new Response(JSON.stringify(data), { status: init.status ?? 200, headers });
}

export function fail(message: string, status = 400): Response {
  return json({ error: message }, { status });
}

export async function getJson<T>(url: string, timeoutMs = 8000, retries = 1): Promise<T> {
  const host = new URL(url).host;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json', 'accept-language': 'nl' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    // Open-data-diensten haperen soms even: één keer opnieuw proberen.
    if (retries > 0) return getJson<T>(url, timeoutMs, retries - 1);
    const timeout = (err as Error).name === 'TimeoutError';
    throw new Error(timeout ? `${host} reageert niet op tijd, probeer het zo nog eens` : `${host} is niet bereikbaar`);
  }
  if (res.status >= 500 && retries > 0) return getJson<T>(url, timeoutMs, retries - 1);
  if (!res.ok) throw new Error(`${host} gaf status ${res.status}`);
  return (await res.json()) as T;
}

/** Simpele throttle per serverinstantie: minstens `gapMs` tussen twee aanroepen. */
export function throttle(gapMs: number) {
  let next = 0;
  return async () => {
    const now = Date.now();
    const wait = Math.max(0, next - now);
    next = Math.max(now, next) + gapMs;
    if (wait) await new Promise((r) => setTimeout(r, wait));
  };
}

export function parseLatLon(value: string | null): [number, number] | null {
  if (!value) return null;
  const [lat, lon] = value.split(',').map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return [lat, lon];
}
