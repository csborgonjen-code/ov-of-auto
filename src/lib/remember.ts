import { CARD_OPTIONS, type CardType, type Place } from './types';

// Wat je de vorige keer invulde blijft alleen in deze browser bewaard (localStorage), niet op een server.
const PLATE = 'ov-of-auto:kenteken';
const CARDS = 'ov-of-auto:kaarten';
const ROUTE = 'ov-of-auto:route';

export type SavedRoute = { van: Place; vanText: string; naar: Place; naarText: string };

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* bv. privémodus: dan onthouden we het gewoon niet */
  }
}

function readJson(key: string): unknown {
  try {
    return JSON.parse(read(key) ?? 'null');
  } catch {
    return null;
  }
}

const isPlace = (p: unknown): p is Place => {
  const x = p as Place | null;
  return typeof x?.label === 'string' && Number.isFinite(x.lat) && Number.isFinite(x.lon);
};

export const loadPlate = () => read(PLATE) ?? '';
export const savePlate = (plate: string) => write(PLATE, plate);

export function loadCards(): CardType[] {
  const saved = readJson(CARDS);
  return Array.isArray(saved) ? saved.filter((c) => CARD_OPTIONS.some((o) => o.value === c)) : [];
}
export const saveCards = (cards: CardType[]) => write(CARDS, cards.length ? JSON.stringify(cards) : null);

export function loadRoute(): SavedRoute | null {
  const r = readJson(ROUTE) as SavedRoute | null;
  const ok = isPlace(r?.van) && isPlace(r?.naar) && typeof r?.vanText === 'string' && typeof r?.naarText === 'string';
  return ok ? r : null;
}
export const saveRoute = (route: SavedRoute) => write(ROUTE, JSON.stringify(route));
