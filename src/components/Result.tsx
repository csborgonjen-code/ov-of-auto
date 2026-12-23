import { useState } from 'react';
import { ArrowLeft, CarIcon, ChevronDown, ExternalIcon, TrainIcon } from './Icons';
import { carCost, fuelName } from '../lib/car';
import { trainPrice } from '../lib/ov';
import { carCo2Kg, ovCo2Kg } from '../lib/co2';
import { clock, duration, euro, formatPlate, one, today, whole } from '../lib/format';
import { CARD_OPTIONS, type Access, type CardType, type CarResult, type OvTrip } from '../lib/types';

type Props = { result: CarResult; ov: OvTrip | null; ovError: string | null; cards: CardType[]; onBack: () => void };

const cardName = (c: CardType | null) => CARD_OPTIONS.find((o) => o.value === c)?.short ?? '';

export function Result({ result, ov, ovError, cards, onBack }: Props) {
  const [usage, setUsage] = useState(result.usage);
  const [price, setPrice] = useState(result.price);
  const [adjusting, setAdjusting] = useState(false);
  const { amount, cost: carCostN } = carCost({ route: result.route, usage, price });
  const { vehicle, route, unit } = result;
  const fuel = vehicle?.fuel ?? 'benzine';
  const cardNames = cards.map(cardName).filter(Boolean);

  const vehicleLabel = vehicle
    ? [vehicle.merk, vehicle.model].filter(Boolean).join(' ') + (vehicle.bouwjaar ? ` (${vehicle.bouwjaar})` : '')
    : 'Gemiddelde benzineauto';

  // OV-totalen
  const train = ov ? trainPrice(ov, cards) : null;
  const localCost = ov ? ov.firstMile.cost + ov.lastMile.cost : 0;
  const ovCostN = ov && train ? train.price + localCost : null;
  const ovMin = ov ? ov.firstMile.minutes + ov.train.minutes + ov.lastMile.minutes : null;
  const carMin = route.minutes;
  const delay = Math.round(route.delayMinutes ?? 0);

  const compare = ov !== null && ovCostN !== null && ovMin !== null;
  const carCo2 = carCo2Kg(fuel, amount);
  const ovCo2 = ov ? ovCo2Kg(ov, route.km) : null;
  const carFastest = compare ? carMin <= ovMin : false;
  const carCheapest = compare ? carCostN <= ovCostN : false;

  return (
    <main className="stack-24">
      <div className="stack-10">
        <button type="button" className="btn-tertiary back" onClick={onBack}>
          <ArrowLeft />
          Route aanpassen
        </button>
        <h1 className="route-title">
          <span>{result.from.label}</span>
          <span className="arrow" aria-label="naar">
            →
          </span>
          <span>{result.to.label}</span>
        </h1>
        <div className="meta">
          <span>
            Vandaag, {today()}
            {ov?.train.departure ? ` · trein om ${clock(ov.train.departure)}` : ''} · enkele reis
          </span>
          {vehicle && (
            <span className="plate-chip" aria-label={`Kenteken ${vehicle.kenteken}`}>
              {formatPlate(vehicle.kenteken)}
            </span>
          )}
          <span>{cardNames.length ? `Met ${cardNames.join(' + ')}` : 'Zonder kortingskaart'}</span>
        </div>
      </div>

      <div className="results">
        <section className="card mode mode-car" aria-labelledby="auto-title">
          <div className="mode-head">
            <h2 id="auto-title">
              <CarIcon />
              Auto
            </h2>
            <Badges fastest={carFastest} cheapest={carCheapest} />
          </div>
          <Figures time={duration(carMin)} cost={euro(carCostN)} />
          <ul className="legs">
            <li>
              <span>{route.roads.length ? `Route via ${joinNl(route.roads)}` : 'Route'}</span>
              <strong>{whole(route.km)} km</strong>
            </li>
            {route.delayMinutes !== null && (
              <li>
                <span>
                  Verkeer nu
                  <small>{delay > 0 ? 'Extra tijd door drukte, zit in de reistijd' : 'Geen vertraging'}</small>
                </span>
                <strong className={delay > 0 ? 'delay' : undefined}>+{delay} min</strong>
              </li>
            )}
            <li>
              <span>
                {vehicleLabel}
                <small>{result.usageNote}</small>
              </span>
              <strong>
                {one(usage)} {unit}/100 km
              </strong>
            </li>
            <li>
              <span>{unit === 'kWh' ? 'Stroom' : 'Brandstof'}</span>
              <strong>
                {one(amount)} {unit}
              </strong>
            </li>
            <li>
              <span>
                {fuelName(fuel)}
                <small>{result.priceNote}</small>
              </span>
              <strong>
                {euro(price)}/{unit}
              </strong>
            </li>
          </ul>

          <span className="retour">Retour: {euro(carCostN * 2)}</span>

          <div className="card-foot">
            <button
              type="button"
              className="link-action"
              aria-expanded={adjusting}
              aria-controls="adjust-fields"
              onClick={() => setAdjusting((a) => !a)}
            >
              {adjusting ? 'Klaar met aanpassen' : 'Verbruik of prijs aanpassen'}
              <ChevronDown className={adjusting ? 'chevron chevron-open' : 'chevron'} />
            </button>
            {adjusting && (
              <div id="adjust-fields" className="adjust-fields">
                <NumberField id="verbruik" label={`Verbruik (${unit}/100 km)`} value={usage} step={0.1} onChange={setUsage} />
                <NumberField id="prijs" label={`Prijs (€/${unit})`} value={price} step={0.01} onChange={setPrice} />
              </div>
            )}
          </div>
          {ovCo2 && <CardCo2 mode="car" kg={carCo2} other={ovCo2.kg} otherLabel="OV" />}
        </section>

        {ov && train && ovCostN !== null && ovMin !== null ? (
          <section className="card mode mode-ov" aria-labelledby="ov-title">
            <div className="mode-head">
              <h2 id="ov-title">
                <TrainIcon />
                OV
              </h2>
              <Badges fastest={compare && !carFastest} cheapest={compare && !carCheapest} />
            </div>
            <Figures time={duration(ovMin)} cost={euro(ovCostN)} />
            <ul className="legs">
              <AccessLeg access={ov.firstMile} to={ov.fromStation.name} />
              {ov.train.legs.map((l, i) => (
                <li key={i}>
                  <span>
                    {l.kind === 'lopen' ? l.name : `${l.name} naar ${l.to}`}
                    {l.departure && l.arrival && l.kind !== 'lopen' && (
                      <small>
                        {clock(l.departure)}–{clock(l.arrival)}
                        {l.track ? ` · spoor ${l.track}` : ''}
                      </small>
                    )}
                  </span>
                  <strong>{duration(l.minutes)}</strong>
                </li>
              ))}
              <AccessLeg access={ov.lastMile} to={result.to.label} />
              <li>
                <span>
                  {train.card ? `Trein (${cardName(train.card)}, ${train.label})` : 'Trein (vol tarief)'}
                  <small>
                    {train.peak ? 'Spits' : 'Daluren'}
                    {train.card && train.price < train.full ? ` · normaal ${euro(train.full)}` : ''}
                  </small>
                </span>
                <strong>{euro(train.price)}</strong>
              </li>
              {localCost > 0 && (
                <li>
                  <span>
                    Bus en tram
                    <small>Schatting met OV-chipkaarttarief</small>
                  </span>
                  <strong>{euro(localCost)}</strong>
                </li>
              )}
            </ul>
            <span className="retour">Retour: ca. {euro(ovCostN * 2)}</span>

            <div className="card-foot">
              {ov.train.shareUrl && (
                <a className="link-action" href={ov.train.shareUrl} target="_blank" rel="noreferrer">
                  Bekijk in de NS-reisplanner
                  <ExternalIcon />
                  <span className="visually-hidden"> (opent ns.nl in een nieuw tabblad)</span>
                </a>
              )}
            </div>
            {ovCo2 && <CardCo2 mode="ov" kg={ovCo2.kg} other={carCo2} otherLabel="auto" />}
          </section>
        ) : (
          <section className="card mode mode-ov pending" aria-labelledby="ov-title">
            <div className="mode-head">
              <h2 id="ov-title">
                <TrainIcon />
                OV
              </h2>
            </div>
            <p className="pending-text">{ovError ?? 'Geen prijsinformatie beschikbaar voor deze treinreis.'}</p>
          </section>
        )}
      </div>

      <p className="footnote">
        Treinreis en treinprijs via de NS API (2e klas, OV-chipkaart/OVpay, eerstvolgende trein). Het stuk naar en van
        het station is een schatting: lopen tot ca. 1,2 km, anders bus of tram. Wachttijd op het station telt niet mee.
        Auto:{' '}
        {route.delayMinutes !== null
          ? `rijtijd met het verkeer van dit moment (${route.credit ?? '©TomTom'})`
          : 'rijtijd via OpenStreetMap zonder actuele files'}
        , voertuiggegevens via de RDW, pompprijs via het CBS.
        Autokosten zijn alleen brandstof. CO₂ is een schatting voor een enkele reis: auto op basis van het verbruik
        hierboven en uitstoot uit de uitlaat (1 persoon), OV per reiziger (trein op windstroom, gemiddelde voor bus en
        tram).
      </p>
    </main>
  );
}

function CardCo2({ mode, kg: value, other, otherLabel }: { mode: 'car' | 'ov'; kg: number; other: number; otherLabel: string }) {
  const max = Math.max(value, other, 0.001);
  const cleanest = value < other - 0.05;
  const extra = value - other;
  return (
    <div className={`card-co2 card-co2-${mode}`}>
      <div className="card-co2-row">
        <p className="card-co2-figure">
          <span className="card-co2-label">CO₂-uitstoot</span>
          <span className="card-co2-value">{kg(value)}</span>
        </p>
        {cleanest ? (
          <span className="badge badge-light">Schoonst</span>
        ) : (
          extra > 0.05 && (
            <span className="card-co2-extra">
              +{kg(extra)} t.o.v. {otherLabel}
            </span>
          )
        )}
      </div>
      <span className="card-co2-track" aria-hidden="true">
        <span className="card-co2-bar" style={{ width: `${Math.max((value / max) * 100, 2)}%` }} />
      </span>
    </div>
  );
}

function kg(n: number): string {
  return `${n < 10 ? one(n) : whole(n)} kg`;
}

function Badges({ fastest, cheapest }: { fastest: boolean; cheapest: boolean }) {
  if (!fastest && !cheapest) return null;
  return (
    <div className="badges">
      {fastest && <span className="badge">Snelst</span>}
      {cheapest && <span className="badge">Goedkoopst</span>}
    </div>
  );
}

function Figures({ time, cost }: { time: string; cost: string }) {
  return (
    <div className="figures">
      <div>
        <span className="figure-label">Reistijd</span>
        <span className="figure">{time}</span>
      </div>
      <div>
        <span className="figure-label">Kosten</span>
        <span className="figure">{cost}</span>
      </div>
    </div>
  );
}

function AccessLeg({ access, to }: { access: Access; to: string }) {
  if (access.minutes < 1) return null;
  return (
    <li>
      <span>
        {access.mode === 'lopen' ? 'Lopen' : 'Bus of tram'} naar {to}
        <small>Schatting, ca. {one(access.km)} km</small>
      </span>
      <strong>{duration(access.minutes)}</strong>
    </li>
  );
}

function NumberField(props: { id: string; label: string; value: number; step: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(props.value.toFixed(props.step < 0.1 ? 2 : 1).replace('.', ','));
  return (
    <div className="field-group">
      <label htmlFor={props.id}>{props.label}</label>
      <input
        id={props.id}
        className="field field-sm"
        type="text"
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value.replace(',', '.'));
          if (Number.isFinite(n) && n > 0) props.onChange(n);
        }}
      />
    </div>
  );
}

function joinNl(items: string[]) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} en ${items.at(-1)}`;
}
