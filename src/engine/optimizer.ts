// Optimizator sanacije.
// 1) Sezonska simulacija na nekoliko nivoa omotača za svaki paket regulacije.
// 2) Pretraga svih kombinacija interpolacijom između tih tačaka.
// 3) Najbolji prijedlozi se ponovo računaju punom simulacijom; u rezultat idu samo ti brojevi.
import { ECON, PUMP } from './constants';
import { annual, investment, npv } from './annual';
import { MODEL } from './building';
import { Assembly, ElementKey } from './envelope';
import { makeEtics, makeLayer } from './materials';
import { SimInputs } from './simulate';
import { Season, simulateSeason, tuneCurve } from './season';
import { WINDOW_TYPES } from './windows';

export type Goal = 'npv' | 'usteda' | 'povrat';
/** Cijene mjera na instalaciji, KM za cijelu zgradu (DEMO) */
export const CONTROL_PRICE = { trv: 70 * MODEL.radiators.length, balanced: 180 * MODEL.apartments.length + 1500, curve: 400 };

interface Env { el: ElementKey; mat: string; cm: number; label: string }
const env = (el: ElementKey, name: string, mat: string, matName: string, cms: number[]): Env[] => cms.map((cm) => ({ el, mat, cm, label: `${name}: ${cm} cm ${matName}` }));
const WALL = [null, ...env('wall', 'Fasada', 'eps', 'EPS', [8, 12, 16, 20]), ...env('wall', 'Fasada', 'mw_rock', 'kamene vune', [12, 16])];
const ROOF = [null, ...env('roof', 'Krov', 'eps', 'EPS', [10, 15, 20, 25])];
const FLOOR = [null, ...env('floor', 'Strop podruma', 'eps', 'EPS', [6, 10, 14])];
const WIN = [null, ...WINDOW_TYPES.slice(1)];

interface Controls { trv: boolean; balanced: boolean; curve: boolean }
interface Combo { envelope: Record<ElementKey, Assembly>; win: SimInputs['win']; labels: string[]; keys: string; Q: number; cost: number }
interface Pack { c: Controls; cost: number; labels: string[]; keys: string; pts: { Q: number; E: number }[] }
export interface Search { base: Season; combos: Combo[]; packs: Pack[]; inp: SimInputs }
export interface Proposal {
  labels: string[]; keys: string; invest: number; season: Season; savedKWh: number; savedPct: number; savedKM: number;
  payback: number; npv: number; co2: number; patch: Partial<SimInputs>; curveOk: boolean;
}

const pause = () => new Promise<void>((r) => setTimeout(r, 0));

function withControls(inp: SimInputs, c: Controls): { inp: SimInputs; ok: boolean } {
  const x: SimInputs = { ...inp, trv: inp.trv || c.trv, balanced: inp.balanced || c.balanced, valvePos: c.balanced ? null : inp.valvePos, mode: c.curve ? 'kompenzacija' : inp.mode };
  if (!c.curve) return { inp: x, ok: true };
  const t = tuneCurve(x);
  return { inp: { ...x, curve: { ...x.curve, slope: t.slope } }, ok: t.ok };
}

/** Skup dio pretrage: ne zavisi od budžeta ni cilja. `alive` prekida rad kad se ulazi promijene. */
export async function prepare(now: SimInputs, baseInp: SimInputs, progress: (p: number) => void, alive: () => boolean): Promise<Search | null> {
  const inp: SimInputs = { ...now, envelope: baseInp.envelope, win: baseInp.win };
  const combos: Combo[] = [];
  for (const w of WALL) for (const r of ROOF) for (const f of FLOOR) for (const win of WIN) {
    const envelope = { ...inp.envelope }, labels: string[] = [], keys: string[] = [];
    for (const m of [w, r, f]) if (m) {
      const add = m.el === 'wall' ? makeEtics(m.mat, m.cm / 100) : [makeLayer(m.mat, m.cm / 100, true)];
      envelope[m.el] = { ...envelope[m.el], layers: [...envelope[m.el].layers, ...add] };
      labels.push(m.label); keys.push(m.el);
    }
    if (win) { labels.push(`Prozori: ${win.name}`); keys.push('win'); }
    const x = { envelope, win: win ? { ...win } : inp.win };
    combos.push({ ...x, labels, keys: keys.join('+'), Q: annual({ ...x, solar: inp.solar }).Q, cost: investment(x).total });
  }
  combos.sort((a, b) => a.Q - b.Q);
  const q0 = combos[0].Q, q1 = combos[combos.length - 1].Q;
  const at = [0, 0.33, 0.67, 1].map((t) => combos.reduce((a, b) => (Math.abs(b.Q - q0 - t * (q1 - q0)) < Math.abs(a.Q - q0 - t * (q1 - q0)) ? b : a)));

  const opts = (has: boolean) => (has ? [false] : [false, true]); // što je već ugrađeno, ne nudi se
  const list: Controls[] = [];
  for (const trv of opts(inp.trv)) for (const balanced of opts(inp.balanced)) for (const curve of [false, true]) list.push({ trv, balanced, curve });
  const base = simulateSeason(inp);
  const packs: Pack[] = [];
  for (const c of list) {
    const pts: Pack['pts'] = [];
    for (const e of at) {
      pts.push({ Q: e.Q, E: simulateSeason(withControls({ ...inp, envelope: e.envelope, win: e.win }, c).inp).kWh });
      progress((packs.length * at.length + pts.length) / (list.length * at.length));
      await pause();
      if (!alive()) return null;
    }
    const on: [boolean, string, string, number][] = [[c.trv, 'trv', 'Termostatski ventili', CONTROL_PRICE.trv], [c.balanced, 'bal', 'Hidrauličko balansiranje', CONTROL_PRICE.balanced], [c.curve, 'curve', 'Prilagodba krive grijanja', CONTROL_PRICE.curve]];
    const used = on.filter((x) => x[0]);
    packs.push({ c, pts, labels: used.map((x) => x[2]), keys: used.map((x) => x[1]).join('+'), cost: used.reduce((s, x) => s + x[3], 0) });
  }
  return { base, combos, packs, inp };
}

const interp = (p: Pack['pts'], q: number) => {
  let i = 1;
  while (i < p.length - 1 && p[i].Q < q) i++;
  const a = p[i - 1], b = p[i];
  return a.E + ((q - a.Q) / Math.max(1, b.Q - a.Q)) * (b.E - a.E);
};
const score = (goal: Goal, cost: number, km: number) => (goal === 'npv' ? npv(cost, km) : goal === 'usteda' ? km : -cost / km);

/** Najbolji prijedlozi u budžetu, najviše jedan po skupu mjera. */
export async function propose(s: Search, budget: number, goal: Goal, price: number, alive: () => boolean, count = 5): Promise<Proposal[] | null> {
  const best = new Map<string, { c: Combo; p: Pack; v: number }>();
  for (const p of s.packs) for (const c of s.combos) {
    const cost = c.cost + p.cost;
    if (cost <= 0 || cost > budget) continue;
    const km = (s.base.kWh - interp(p.pts, c.Q)) * price;
    if (km <= 1) continue;
    const k = `${c.keys}|${p.keys}`, v = score(goal, cost, km), o = best.get(k);
    if (!o || v > o.v) best.set(k, { c, p, v });
  }
  // nekoliko kandidata više: puna simulacija može promijeniti redoslijed
  const top = [...best.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, count + 3);
  const out: Proposal[] = [];
  for (const [keys, { c, p }] of top) {
    const r = withControls({ ...s.inp, envelope: c.envelope, win: c.win }, p.c);
    const season = simulateSeason(r.inp), invest = c.cost + p.cost;
    const savedKWh = s.base.kWh - season.kWh, el = s.base.pumpKWh - season.pumpKWh;
    const savedKM = savedKWh * price + el * PUMP.priceEl;
    const { trv, balanced, valvePos, mode, curve } = r.inp;
    out.push({
      labels: [...c.labels, ...p.labels], keys, invest, season, savedKWh, savedPct: savedKWh / s.base.kWh, savedKM,
      payback: savedKM > 1 ? invest / savedKM : Infinity, npv: npv(invest, savedKM), co2: (savedKWh * ECON.co2PerKWh + el * PUMP.co2El) / 1000,
      patch: { envelope: c.envelope, win: c.win, trv, balanced, valvePos, mode, curve }, curveOk: r.ok,
    });
    await pause();
    if (!alive()) return null;
  }
  return out.filter((x) => x.savedKM > 1).sort((a, b) => score(goal, b.invest, b.savedKM) - score(goal, a.invest, a.savedKM)).slice(0, count);
}
