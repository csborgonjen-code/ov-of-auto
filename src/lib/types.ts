export type Place = { label: string; sub?: string; lat: number; lon: number; kind?: 'station' | 'adres' | 'plaats' };

export type Fuel = 'benzine' | 'diesel' | 'lpg' | 'elektrisch';

export type Vehicle = {
  kenteken: string;
  merk: string;
  model: string;
  bouwjaar: number | null;
  fuel: Fuel | null;
  fuelLabel: string | null;
  usage: number | null;
  usageSource: 'wltp' | 'nedc' | 'co2' | null;
  hybrid: boolean;
};

export type RouteInfo = {
  km: number;
  /** Rijtijd, inclusief het verkeer van dit moment als dat bekend is */
  minutes: number;
  roads: string[];
  /** Extra minuten door verkeer; null als er geen verkeersinformatie is */
  delayMinutes: number | null;
  /** Bronvermelding van de routedienst */
  credit: string | null;
};

export type FuelPrices = { date: string; benzine: number; diesel: number | null; lpg: number | null };

export type CardType = 'dal-voordeel' | 'altijd-voordeel' | 'dal-vrij' | 'weekend-vrij';

export const CARD_OPTIONS: { value: CardType; label: string; short: string }[] = [
  { value: 'dal-voordeel', label: 'NS Dal Voordeel · 40% in de daluren', short: 'Dal Voordeel' },
  { value: 'altijd-voordeel', label: 'NS Altijd Voordeel · 20–40%', short: 'Altijd Voordeel' },
  { value: 'dal-vrij', label: 'NS Dal Vrij · gratis in de daluren', short: 'Dal Vrij' },
  { value: 'weekend-vrij', label: 'NS Weekend Vrij · gratis in het weekend', short: 'Weekend Vrij' },
];

export type CarResult = {
  from: Place;
  to: Place;
  route: RouteInfo;
  vehicle: Vehicle | null;
  /** Verbruik per 100 km (liter, of kWh bij elektrisch) */
  usage: number;
  usageNote: string;
  /** Prijs per liter (of kWh) */
  price: number;
  priceNote: string;
  unit: 'L' | 'kWh';
};

export type Access = { mode: 'lopen' | 'bus/tram'; km: number; minutes: number; cost: number };

export type OvLeg = {
  kind: string;
  name: string;
  from: string;
  to: string;
  departure: string | null;
  arrival: string | null;
  track: string | null;
  minutes: number;
  km: number;
};

export type OvTrip = {
  fromStation: { code: string; name: string };
  toStation: { code: string; name: string };
  firstMile: Access;
  lastMile: Access;
  train: {
    departure: string | null;
    arrival: string | null;
    minutes: number;
    transfers: number;
    legs: OvLeg[];
    shareUrl: string | null;
  };
  /** Enkele reis 2e klas in euro's */
  fares: { full: number; discount20: number; discount40: number } | null;
};

export type Comparison = { car: CarResult; ov: OvTrip | null; ovError: string | null };
