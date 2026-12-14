import { useEffect, useRef, useState } from 'react';
import { SearchForm, type FormErrors, type FormState } from './components/SearchForm';
import { Result } from './components/Result';
import * as api from './lib/api';
import { buildCarResult } from './lib/car';
import { formatPlate } from './lib/format';
import type { Comparison, Place } from './lib/types';

const EMPTY: FormState = { vanText: '', van: null, naarText: '', naar: null, kenteken: '', cards: [] };

// Het laatst gebruikte kenteken blijft alleen in deze browser bewaard (localStorage), niet op een server.
const PLATE_KEY = 'ov-of-auto:kenteken';
const loadPlate = () => {
  try {
    return localStorage.getItem(PLATE_KEY) ?? '';
  } catch {
    return '';
  }
};
const savePlate = (plate: string) => {
  try {
    if (plate) localStorage.setItem(PLATE_KEY, plate);
    else localStorage.removeItem(PLATE_KEY);
  } catch {
    /* bv. privémodus: dan onthouden we het gewoon niet */
  }
};

export default function App() {
  const [form, setForm] = useState<FormState>(() => ({ ...EMPTY, kenteken: loadPlate() }));
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Comparison | null>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  // Na schermwissel: focus naar de bovenkant zodat schermlezers de nieuwe inhoud oppakken.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    mainRef.current?.querySelector<HTMLElement>(result ? '.back' : 'h1')?.focus();
  }, [result]);

  async function compare() {
    const next: FormErrors = {};
    if (!form.vanText.trim()) next.van = 'Vul in waar je vertrekt';
    if (!form.naarText.trim()) next.naar = 'Vul in waar je naartoe gaat';
    const plate = form.kenteken.replace(/[^A-Za-z0-9]/g, '');
    if (plate && plate.length !== 6) next.kenteken = 'Een kenteken heeft 6 letters en cijfers, bijv. AB-123-C';
    setErrors(next);
    if (Object.keys(next).length) {
      document.getElementById(next.van ? 'van' : next.naar ? 'naar' : 'kenteken')?.focus();
      return;
    }

    setBusy(true);
    try {
      const resolve = async (place: Place | null, text: string, field: 'van' | 'naar') => {
        if (place) return place;
        try {
          return await api.geocode(text);
        } catch (e) {
          throw Object.assign(e as Error, { field });
        }
      };
      const vehiclePromise = plate
        ? api.vehicle(plate).catch((e: Error) => {
            throw Object.assign(e, { field: 'kenteken' });
          })
        : Promise.resolve(null);
      const pricesPromise = api.fuelPrices();
      // Fouten komen pas bij Promise.all binnen; markeer ze nu alvast als afgehandeld.
      vehiclePromise.catch(() => {});
      pricesPromise.catch(() => {});
      // Achter elkaar: Nominatim wil max. 1 verzoek per seconde.
      const from = await resolve(form.van, form.vanText, 'van');
      const to = await resolve(form.naar, form.naarText, 'naar');
      // OV mag mislukken zonder dat de auto-vergelijking verdwijnt.
      const ovPromise = api.ov(from, to).then(
        (trip) => ({ trip, error: null }),
        (e: Error) => ({ trip: null, error: e.message }),
      );
      const [route, vehicle, prices, ov] = await Promise.all([api.route(from, to), vehiclePromise, pricesPromise, ovPromise]);
      setResult({ car: buildCarResult(from, to, route, vehicle, prices), ov: ov.trip, ovError: ov.error });
      // Pas onthouden na een geslaagde vergelijking, dus alleen een kenteken dat de RDW kent. Leeg = vergeten.
      savePlate(vehicle ? formatPlate(vehicle.kenteken) : '');
    } catch (e) {
      const err = e as Error & { field?: keyof FormErrors };
      setErrors({ [err.field ?? 'form']: err.message });
      if (err.field) document.getElementById(err.field)?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <div className="container" ref={mainRef}>
        <header className="topbar">
          <a href="/" className="brand" onClick={(e) => { e.preventDefault(); setResult(null); }}>
            <span className="brand-dots" aria-hidden="true">
              <span className="dot-ov" />
              <span className="dot-car" />
            </span>
            OV of auto
          </a>
          <span className="topbar-note">Live: auto + NS</span>
        </header>

        {result ? (
          <Result result={result.car} ov={result.ov} ovError={result.ovError} cards={form.cards.map((c) => c.type)} onBack={() => setResult(null)} />
        ) : (
          <SearchForm value={form} onChange={setForm} onSubmit={compare} busy={busy} errors={errors} />
        )}
      </div>
    </div>
  );
}
