// Godišnja potreba za toplotom (metoda stepen-dana), investicija, povrat, CO2.
import { CLIMATE, ECON, GAINS } from './constants';
import { MODEL, HParts, aptH } from './building';
import { calcAssembly } from './envelope';
import { ORIGINAL_WINDOW } from './windows';
import { SimInputs, uValues } from './simulate';

export interface Annual {
  H: number;
  parts: HParts;
  byElem: HParts; // kWh/god
  loss: number;
  gains: number;
  Q: number; // kWh/god
  perM2: number;
  cls: string;
}

const PART_KEYS: (keyof HParts)[] = ['zidovi', 'prozori', 'krov', 'pod', 'mostovi', 'stubiste', 'ventilacija'];
export const PART_NAMES: Record<keyof HParts, string> = {
  zidovi: 'Vanjski zidovi', prozori: 'Prozori i vrata', krov: 'Krov', pod: 'Pod prema podrumu',
  mostovi: 'Toplotni mostovi', stubiste: 'Zid prema stubištu', ventilacija: 'Ventilacija / infiltracija',
};

export function annual(inp: Pick<SimInputs, 'envelope' | 'win' | 'solar'>): Annual {
  const U = uValues(inp);
  const parts = Object.fromEntries(PART_KEYS.map((k) => [k, 0])) as unknown as HParts;
  let H = 0;
  let solar = 0;
  for (const a of MODEL.apartments) {
    const h = aptH(a, U);
    PART_KEYS.forEach((k) => (parts[k] += h.parts[k]));
    H += h.H;
    const s = CLIMATE.solarSeason;
    solar += a.aWinFacade * (a.sz === 1 ? s.south : s.north) + a.aWinGable * (a.sx === 1 ? s.east : s.west);
  }
  const k = (CLIMATE.hdd * 24) / 1000;
  const byElem = Object.fromEntries(PART_KEYS.map((p) => [p, parts[p] * k])) as unknown as HParts;
  const loss = H * k;
  const internal = (GAINS.internalWm2 * MODEL.floorArea * 24 * CLIMATE.seasonDays) / 1000;
  const sol = solar * inp.win.g * 0.5;
  const gains = Math.min(0.9 * (internal + sol), 0.6 * loss);
  const Q = loss - gains;
  const perM2 = Q / MODEL.floorArea;
  return { H, parts, byElem, loss, gains, Q, perM2, cls: energyClass(perM2) };
}

export function energyClass(q: number): string {
  if (q <= 15) return 'A+';
  if (q <= 25) return 'A';
  if (q <= 50) return 'B';
  if (q <= 100) return 'C';
  if (q <= 150) return 'D';
  if (q <= 200) return 'E';
  if (q <= 250) return 'F';
  return 'G';
}

export const CLASS_COLORS: Record<string, string> = {
  'A+': '#2FA66B', A: '#4DB36A', B: '#8BC25A', C: '#D2CB4A', D: '#E8B33E', E: '#E8893A', F: '#E2603A', G: '#D33B3B',
};

export interface AreaTotals { wall: number; roof: number; floor: number; win: number }
export function areaTotals(): AreaTotals {
  let wall = 0, roof = 0, floor = 0, win = 0;
  for (const a of MODEL.apartments) {
    wall += a.aFacadeGross + a.aGableGross - a.aWinFacade - a.aWinGable;
    roof += a.aRoof;
    floor += a.aFloor;
    win += a.aWinFacade + a.aWinGable;
  }
  return { wall, roof, floor, win };
}

export interface Investment { wall: number; roof: number; floor: number; windows: number; total: number }
export function investment(inp: Pick<SimInputs, 'envelope' | 'win'>): Investment {
  const A = areaTotals();
  const wall = calcAssembly(inp.envelope.wall).priceM2 * A.wall;
  const roof = calcAssembly(inp.envelope.roof).priceM2 * A.roof;
  const floor = calcAssembly(inp.envelope.floor).priceM2 * A.floor;
  const windows = inp.win.typeId === ORIGINAL_WINDOW.typeId ? 0 : inp.win.priceM2 * A.win;
  return { wall, roof, floor, windows, total: wall + roof + floor + windows };
}

export interface Economics {
  base: Annual;
  cur: Annual;
  savedKWh: number;
  savedPct: number;
  savedKM: number;
  invest: Investment;
  payback: number | null;
  co2: number; // t/god
  npv20: number;
}

/** Neto sadašnja vrijednost: 20 godina, diskont 4 %, rast cijene energije 3 %/god */
export function npv(invest: number, yearly: number, years = 20, escalation = 0.03, discount = 0.04): number {
  let v = -invest;
  for (let y = 1; y <= years; y++) v += (yearly * Math.pow(1 + escalation, y - 1)) / Math.pow(1 + discount, y);
  return v;
}

export function economics(inp: SimInputs, baseInp: SimInputs, price = ECON.priceKWh, escalation = 0.03): Economics {
  const base = annual(baseInp);
  const cur = annual(inp);
  const savedKWh = base.Q - cur.Q;
  const savedKM = savedKWh * price;
  const invest = investment(inp);
  return {
    base, cur, savedKWh, savedPct: base.Q > 0 ? savedKWh / base.Q : 0, savedKM, invest,
    payback: savedKM > 1 ? invest.total / savedKM : null,
    co2: (savedKWh * ECON.co2PerKWh) / 1000, npv20: npv(invest.total, savedKM, 20, escalation),
  };
}
