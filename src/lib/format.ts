const euroFmt = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
const dec1 = new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const int = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 });

export const euro = (n: number) => euroFmt.format(n);
export const one = (n: number) => dec1.format(n);
export const whole = (n: number) => int.format(n);

export function duration(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return `${h}u ${String(r).padStart(2, '0')}m`;
}

export function today(): string {
  return new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());
}

export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short' }).format(new Date(iso));
}

/** Kenteken weergeven met streepjes volgens de NL-sidecodes (best effort). */
export function formatPlate(raw: string): string {
  const k = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (k.length !== 6) return raw.toUpperCase();
  // Splits op overgangen tussen letters en cijfers, bijv. AB123C → AB-123-C
  const parts = k.match(/[A-Z]+|[0-9]+/g) ?? [k];
  if (parts.length === 3) return parts.join('-');
  if (parts.length === 2) {
    // 4+2 of 2+4: knip het lange deel van 4 in tweeën (bijv. 12-AB-34 is al 3 delen)
    const [a, b] = parts;
    if (a.length === 4) return `${a.slice(0, 2)}-${a.slice(2)}-${b}`;
    if (b.length === 4) return `${a}-${b.slice(0, 2)}-${b.slice(2)}`;
  }
  if (parts.length === 1) return `${k.slice(0, 2)}-${k.slice(2, 4)}-${k.slice(4)}`;
  return parts.join('-');
}

/** "2026-12-14T10:15:00+0100" → "10:15" (NS-tijden staan al in NL-tijd) */
export function clock(nsDateTime: string): string {
  return nsDateTime.split('T')[1]?.slice(0, 5) ?? '';
}
