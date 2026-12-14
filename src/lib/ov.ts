import type { CardType, OvTrip } from './types';

/**
 * Spits volgens NS: werkdagen 06:30–09:00 en 16:00–18:30 (incheckmoment).
 * Weekend is altijd dal. Feestdagen laten we voor nu buiten beschouwing.
 * We lezen datum en tijd rechtstreeks uit de NS-tijdstring (al in NL-tijd).
 */
export function isPeak(nsDateTime: string | null): boolean {
  if (!nsDateTime) return false;
  const [date, time] = nsDateTime.split('T');
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = zondag
  if (day === 0 || day === 6) return false;
  const [hh, mm] = time.split(':').map(Number);
  const t = hh * 60 + mm;
  return (t >= 390 && t < 540) || (t >= 960 && t < 1110);
}

export function isWeekend(nsDateTime: string | null): boolean {
  if (!nsDateTime) return false;
  const [y, m, d] = nsDateTime.split('T')[0].split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 || day === 6;
}

type Discount = 'vol' | '20' | '40' | 'gratis';

/**
 * Wat een kaart oplevert op dit moment. Gebaseerd op de NS-voorwaarden zoals wij
 * ze kennen; controleer bij twijfel op ns.nl/abonnementen.
 */
function cardDiscount(card: CardType, peak: boolean, weekend: boolean): Discount {
  switch (card) {
    case 'dal-voordeel':
      return peak ? 'vol' : '40';
    case 'altijd-voordeel':
      return peak ? '20' : '40';
    case 'dal-vrij':
      return peak ? '20' : 'gratis';
    case 'weekend-vrij':
      return weekend ? 'gratis' : peak ? 'vol' : '40';
  }
}

const LABEL: Record<Discount, string> = { vol: 'vol tarief', '20': '−20%', '40': '−40%', gratis: 'gratis' };

export function trainPrice(trip: OvTrip, cards: CardType[]) {
  const fares = trip.fares;
  if (!fares) return null;
  const peak = isPeak(trip.train.departure);
  const weekend = isWeekend(trip.train.departure);
  const price = (d: Discount) =>
    d === 'gratis' ? 0 : d === '40' ? fares.discount40 : d === '20' ? fares.discount20 : fares.full;

  let best: { card: CardType | null; discount: Discount; price: number } = {
    card: null,
    discount: 'vol',
    price: fares.full,
  };
  for (const card of cards) {
    const d = cardDiscount(card, peak, weekend);
    if (price(d) < best.price) best = { card, discount: d, price: price(d) };
  }
  return { ...best, label: LABEL[best.discount], peak, full: fares.full };
}
