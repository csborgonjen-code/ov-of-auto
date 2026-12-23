import { useEffect, useId, useRef, useState } from 'react';
import { suggest } from '../lib/api';
import type { Place } from '../lib/types';

type Props = {
  id: string;
  label: string;
  text: string;
  onTextChange: (text: string) => void;
  onSelect: (place: Place) => void;
  invalid?: string;
};

/**
 * Combobox met autocomplete (ARIA 1.2-patroon). Wacht 350 ms na de laatste
 * toetsaanslag en pas vanaf 3 tekens, en breekt lopende verzoeken af.
 */
export function PlaceInput({ id, label, text, onTextChange, onSelect, invalid }: Props) {
  const listId = useId();
  const hintId = useId();
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const typed = useRef(false);
  const dismissed = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Alleen zoeken na typen, niet als de tekst van buiten komt (keuze, wisselknop, vorige keer).
    if (!typed.current) {
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }
    typed.current = false;
    const q = text.trim();
    if (q.length < 3) {
      setResults([]);
      setOpen(false);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await suggest(q, ctrl.signal);
        setResults(r);
        // Alleen openen als je nog in dit veld zit en de lijst niet net wegklikte.
        setOpen(r.length > 0 && !dismissed.current && document.activeElement === inputRef.current);
        setActive(-1);
      } catch {
        /* suggesties zijn een extraatje; bij een fout typ je gewoon door */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [text]);

  function choose(p: Place) {
    onSelect(p);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') dismissed.current = true;
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? results.length - 1 : a - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === 'Escape') {
      dismissed.current = true;
      setOpen(false);
    }
  }

  return (
    <div className="field-group">
      <label htmlFor={id}>{label}</label>
      <div className="combo">
        <input
          id={id}
          className="field"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? hintId : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Adres, plaats of station"
          value={text}
          ref={inputRef}
          onChange={(e) => {
            dismissed.current = false;
            typed.current = true;
            onTextChange(e.target.value);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onFocus={() => results.length > 0 && setOpen(true)}
        />
        {loading && <span className="combo-spinner" aria-hidden="true" />}
        <ul id={listId} role="listbox" aria-label={`Suggesties voor ${label.toLowerCase()}`} className="combo-list" hidden={!open}>
          {results.map((p, i) => (
            <li
              key={`${p.label}-${p.lat}-${p.lon}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className="combo-option"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
            >
              <span className="combo-kind" aria-hidden="true">
                {p.kind === 'station' ? <TrainIcon /> : <PinIcon />}
              </span>
              <span>
                <span className="combo-label">{p.label}</span>
                {p.sub && <span className="combo-sub">{p.sub}</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {invalid && (
        <span id={hintId} className="field-error">
          {invalid}
        </span>
      )}
    </div>
  );
}

const TrainIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="5" y="3" width="14" height="14" rx="3" />
    <path d="M5 11h14M8 21l2-4M16 21l-2-4" />
  </svg>
);

const PinIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </svg>
);
