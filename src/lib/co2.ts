import type { Fuel, OvTrip } from './types';

/**
 * CO2-schattingen. Bewust simpel en op één plek, zodat je ze makkelijk kunt bijstellen.
 *
 * Auto: uitstoot uit de uitlaat per liter (of per kWh bij elektrisch), voor de hele
 * auto. We gaan uit van 1 persoon in de auto.
 * OV: uitstoot per reizigerskilometer (gemiddelde bezetting).
 */
export const CO2_PER_UNIT_KG: Record<Fuel, number> = {
  benzine: 2.37, // kg CO2 per liter
  diesel: 2.65, // kg CO2 per liter
  lpg: 1.66, // kg CO2 per liter
  elektrisch: 0.3, // kg CO2 per kWh, schatting Nederlandse stroommix
};

export const CO2_PER_PKM_G = {
  trein: 5, // NS rijdt op windstroom; kleine schatting voor de rest
  busTram: 50, // gemiddelde van bus en tram
};

export function carCo2Kg(fuel: Fuel, amount: number): number {
  return amount * CO2_PER_UNIT_KG[fuel];
}

export function ovCo2Kg(ov: OvTrip, fallbackKm: number): { kg: number; trainKm: number; localKm: number } {
  const trainKm = ov.train.legs.filter((l) => l.kind !== 'lopen').reduce((sum, l) => sum + l.km, 0) || fallbackKm;
  const localKm = [ov.firstMile, ov.lastMile].filter((a) => a.mode === 'bus/tram').reduce((sum, a) => sum + a.km, 0);
  const kg = (trainKm * CO2_PER_PKM_G.trein + localKm * CO2_PER_PKM_G.busTram) / 1000;
  return { kg, trainKm, localKm };
}
