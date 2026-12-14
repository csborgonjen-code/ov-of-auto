import { fail, getJson, json } from './_lib.js';

// Gemiddelde landelijke pompprijzen per dag via CBS open data (tabel 80416ned).

type CbsRow = { Perioden: string; BenzineEuro95_1: number | null; Diesel_2: number | null; Lpg_3: number | null };

export async function GET(): Promise<Response> {
  const since = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
  const url =
    'https://opendata.cbs.nl/ODataApi/odata/80416ned/TypedDataSet' +
    `?$filter=${encodeURIComponent(`Perioden ge '${since}'`)}` +
    '&$select=Perioden,BenzineEuro95_1,Diesel_2,Lpg_3';
  try {
    const data = await getJson<{ value: CbsRow[] }>(url, 10000);
    const latest = (key: keyof CbsRow) => {
      const row = [...data.value].reverse().find((r) => typeof r[key] === 'number');
      return row ? { price: row[key] as number, date: row.Perioden } : null;
    };
    const euro95 = latest('BenzineEuro95_1');
    if (!euro95) return fail('Geen recente pompprijs gevonden bij het CBS', 502);
    const toIso = (p: string) => `${p.slice(0, 4)}-${p.slice(4, 6)}-${p.slice(6, 8)}`;
    return json(
      {
        date: toIso(euro95.date),
        benzine: euro95.price,
        diesel: latest('Diesel_2')?.price ?? null,
        lpg: latest('Lpg_3')?.price ?? null,
        source: 'CBS',
      },
      { maxAge: 21600 },
    );
  } catch (err) {
    return fail(`Pompprijs ophalen mislukt: ${(err as Error).message}`, 502);
  }
}
