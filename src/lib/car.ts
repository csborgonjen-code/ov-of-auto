import { shortDate } from './format';
import type { CarResult, Fuel, FuelPrices, Place, RouteInfo, Vehicle } from './types';

/** Gemiddeld praktijkverbruik als de RDW geen waarde heeft (per 100 km). */
export const AVERAGE_USAGE: Record<Fuel, number> = {
  benzine: 6.5,
  diesel: 5.5,
  lpg: 8.5,
  elektrisch: 17,
};

/** CBS publiceert geen stroomprijs; dit is een schatting die je kunt aanpassen. */
export const DEFAULT_KWH_PRICE = 0.35;

export function buildCarResult(
  from: Place,
  to: Place,
  route: RouteInfo,
  vehicle: Vehicle | null,
  prices: FuelPrices,
): CarResult {
  const fuel: Fuel = vehicle?.fuel ?? 'benzine';
  const unit = fuel === 'elektrisch' ? 'kWh' : 'L';

  let usage = AVERAGE_USAGE[fuel];
  let usageNote = vehicle ? 'Geen opgave bij RDW, gemiddelde' : 'Geen kenteken ingevuld';
  if (vehicle?.usage) {
    usage = vehicle.usage;
    usageNote = {
      wltp: 'RDW-opgave (WLTP)',
      nedc: 'RDW-opgave (NEDC, vaak wat laag)',
      co2: 'Afgeleid van CO2-uitstoot (RDW)',
    }[vehicle.usageSource ?? 'wltp'];
    if (vehicle.hybrid) usageNote += ', plug-in incl. stroom';
  }

  const priceDate = prices.date;
  let price: number;
  let priceNote: string;
  if (fuel === 'elektrisch') {
    price = DEFAULT_KWH_PRICE;
    priceNote = 'Schatting stroomprijs';
  } else {
    const p = fuel === 'diesel' ? prices.diesel : fuel === 'lpg' ? prices.lpg : prices.benzine;
    price = p ?? prices.benzine;
    priceNote = `Landelijk gemiddelde, CBS ${shortDate(priceDate)}`;
  }

  return { from, to, route, vehicle, usage, usageNote, price, priceNote, unit };
}

export function fuelName(fuel: Fuel): string {
  return { benzine: 'Euro95', diesel: 'Diesel', lpg: 'LPG', elektrisch: 'Stroom' }[fuel];
}

export function carCost(r: Pick<CarResult, 'route' | 'usage' | 'price'>) {
  const amount = (r.route.km * r.usage) / 100;
  return { amount, cost: amount * r.price };
}
