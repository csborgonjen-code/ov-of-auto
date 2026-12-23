import { PlaceInput } from './PlaceInput';
import { ArrowRight, CloseIcon, PlusIcon, SwapIcon } from './Icons';
import { formatPlate } from '../lib/format';
import { CARD_OPTIONS, type CardType, type Place } from '../lib/types';

export type FormState = {
  vanText: string;
  van: Place | null;
  naarText: string;
  naar: Place | null;
  kenteken: string;
  cards: { id: number; type: CardType }[];
};

export type FormErrors = Partial<Record<'van' | 'naar' | 'kenteken' | 'form', string>>;

type Props = {
  value: FormState;
  onChange: (next: FormState) => void;
  onSubmit: () => void;
  busy: boolean;
  errors: FormErrors;
};

export function SearchForm({ value, onChange, onSubmit, busy, errors }: Props) {
  const set = (patch: Partial<FormState>) => onChange({ ...value, ...patch });
  const nextId = value.cards.reduce((m, c) => Math.max(m, c.id), 0) + 1;

  return (
    <main className="stack-32">
      <div className="stack-12">
        <h1 className="hero" tabIndex={-1}>
          Met de auto{' '}
          <br />
          of met het OV?
        </h1>
        <p className="lede">
          Vergelijk auto en OV op tijd, kosten en CO₂. Wat het zwaarst weegt, bepaal je zelf.
        </p>
      </div>

      <form
        className="card form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) onSubmit();
        }}
      >
        <div className="stack-16">
          <PlaceInput
            id="van"
            label="Van"
            text={value.vanText}
            onTextChange={(t) => set({ vanText: t, van: null })}
            onSelect={(p) => set({ van: p, vanText: p.sub ? `${p.label}, ${p.sub.split(',').pop()?.trim()}` : p.label })}
            invalid={errors.van}
          />
          <div className="swap-wrap">
            <button
              type="button"
              className="btn-swap"
              aria-label="Wissel van en naar"
              title="Wissel van en naar"
              onClick={() => set({ van: value.naar, vanText: value.naarText, naar: value.van, naarText: value.vanText })}
            >
              <SwapIcon />
            </button>
            <PlaceInput
              id="naar"
              label="Naar"
              text={value.naarText}
              onTextChange={(t) => set({ naarText: t, naar: null })}
              onSelect={(p) => set({ naar: p, naarText: p.sub ? `${p.label}, ${p.sub.split(',').pop()?.trim()}` : p.label })}
              invalid={errors.naar}
            />
          </div>

          <div className="field-group">
            <label htmlFor="kenteken">Kenteken</label>
            <div className={`plate${errors.kenteken ? ' plate-invalid' : ''}`}>
              <span className="plate-nl" aria-hidden="true">
                NL
              </span>
              <input
                id="kenteken"
                className="plate-input"
                type="text"
                inputMode="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={8}
                placeholder="AB-123-C"
                value={value.kenteken}
                aria-invalid={errors.kenteken ? true : undefined}
                aria-describedby="kenteken-hint"
                onChange={(e) => set({ kenteken: e.target.value.toUpperCase() })}
                onBlur={() => value.kenteken && set({ kenteken: formatPlate(value.kenteken) })}
              />
            </div>
            <span id="kenteken-hint" className={errors.kenteken ? 'field-error' : 'hint'}>
              {errors.kenteken ?? 'We halen merk, brandstof en verbruik op bij de RDW. Leeg? Dan rekenen we met een gemiddelde auto.'}
            </span>
          </div>
        </div>

        {value.cards.length > 0 && (
          <div className="cards" role="group" aria-labelledby="kaarten-titel">
            <span id="kaarten-titel" className="cards-title">Kortingskaarten</span>
            {value.cards.map((c, i) => (
              <div key={c.id} className="card-row">
                <label htmlFor={`kaart-${c.id}`} className="visually-hidden">
                  Kortingskaart {i + 1}
                </label>
                <select
                  id={`kaart-${c.id}`}
                  className="field select"
                  value={c.type}
                  onChange={(e) =>
                    set({
                      cards: value.cards.map((x) => (x.id === c.id ? { ...x, type: e.target.value as CardType } : x)),
                    })
                  }
                >
                  {CARD_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-icon"
                  aria-label={`Verwijder kortingskaart ${i + 1}`}
                  onClick={() => set({ cards: value.cards.filter((x) => x.id !== c.id) })}
                >
                  <CloseIcon />
                </button>
              </div>
            ))}
          </div>
        )}

        {errors.form && (
          <p className="form-error" role="alert">
            {errors.form}
          </p>
        )}

        <div className="form-actions">
          <button
            type="button"
            className="btn-tertiary"
            onClick={() => set({ cards: [...value.cards, { id: nextId, type: 'dal-voordeel' }] })}
          >
            <PlusIcon />
            Voeg kortingskaart toe
          </button>
          <button type="submit" className="btn-primary" aria-busy={busy}>
            {busy ? 'Even rekenen…' : 'Vergelijk'}
            {!busy && <ArrowRight />}
          </button>
        </div>
        <span className="hint">We onthouden je route, kenteken en kortingskaarten alleen op dit apparaat.</span>
      </form>
    </main>
  );
}
