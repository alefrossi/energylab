// Temperatura po prostorijama: bilans stana raščlanjen na 5 prostorija (stacionarno, 5×5 sistem).
// Ulaz su snage radijatora iz glavne simulacije; zbir H prostorija = H stana.
import { Apartment, GEO, MODEL, Room, RoomKind, UValues } from './building';
import { GAINS } from './constants';
import { SimState } from './simulate';

export interface RoomState { kind: RoomKind; t: number; q: number; H: number; area: number; loss: number; wallArea: number; winArea: number }

/** [a, b, dužina zajedničkog zida m, vrata] */
const ADJ: [RoomKind, RoomKind, number, boolean][] = [
  ['kuhinja', 'spavaca', 3.0, false], ['kuhinja', 'kupatilo', 1.8, false], ['kuhinja', 'hodnik', 2.6, true],
  ['spavaca', 'kupatilo', 3.4, false], ['spavaca', 'boravak', 3.0, true], ['kupatilo', 'boravak', 1.8, false],
  ['kupatilo', 'hodnik', 3.4, true], ['hodnik', 'boravak', 1.2, true],
];
const U_PART = 2.0; // W/m²K pregradni zid 12 cm
const H_DOOR = 15; // W/K razmjena zraka kroz vrata (pretpostavka)
const H_INT = 100; // ista sprega sa susjednim stanovima kao u simulate.ts

export function roomH(a: Apartment, r: Room, u: UValues) {
  const area = (r.u1 - r.u0) * (r.w1 - r.w0);
  const onFac = r.w0 === 0, onGab = r.u1 === GEO.AU;
  const gross = (onFac ? (r.u1 - r.u0) * GEO.FH : 0) + (onGab ? GEO.AW * GEO.FH : 0);
  let win = 0;
  for (const o of a.openings) {
    const c = (o.a0 + o.a1) / 2;
    if (o.face === 'facade' ? onFac && c > r.u0 && c < r.u1 : onGab) win += (o.a1 - o.a0) * (o.y1 - o.y0);
  }
  const roof = a.aRoof ? area : 0, floor = a.aFloor ? area : 0;
  const H = u.wall * (gross - win) + u.win * win + u.roof * roof + u.floor * floor * u.bFloor
    + u.tb * (gross + roof + floor) + 0.34 * u.nInf * area * GEO.CLEAR + (r.u0 === 0 ? 1.6 * (r.w1 - r.w0) * GEO.FH * 0.35 : 0);
  return { H, area, win, wall: gross - win };
}

const cache = new WeakMap<SimState, RoomState[][]>();

export function roomStates(s: SimState, tSet: number): RoomState[][] {
  const hit = cache.get(s);
  if (hit) return hit;
  const out = MODEL.apartments.map((a, ai) => {
    const st = s.apts[ai];
    const n = a.rooms.length;
    const h = a.rooms.map((r) => roomH(a, r, s.U));
    const winT = h.reduce((x, y) => x + y.win, 0) || 1;
    const internal = GAINS.internalWm2 * a.area;
    const q = a.rooms.map((r) => a.radiators.reduce((x, ri) => x + (MODEL.radiators[ri].room === r.kind ? s.rads[ri].q : 0), 0));
    const A = a.rooms.map(() => new Array(n + 1).fill(0));
    for (let i = 0; i < n; i++) {
      const hi = (H_INT * h[i].area) / a.area;
      A[i][i] += h[i].H + hi;
      A[i][n] = q[i] + (internal * h[i].area) / a.area + ((st.gains - internal) * h[i].win) / winT + h[i].H * s.te + hi * tSet;
    }
    const ix = (k: RoomKind) => a.rooms.findIndex((r) => r.kind === k);
    for (const [p, r, len, door] of ADJ) {
      const g = U_PART * len * GEO.CLEAR + (door ? H_DOOR : 0);
      const i = ix(p), j = ix(r);
      A[i][i] += g; A[j][j] += g; A[i][j] -= g; A[j][i] -= g;
    }
    for (let c = 0; c < n; c++) for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
    return a.rooms.map((r, i) => {
      const t = A[i][n] / A[i][i];
      return { kind: r.kind, t, q: q[i], H: h[i].H, area: h[i].area, loss: h[i].H * (t - s.te), wallArea: h[i].wall, winArea: h[i].win };
    });
  });
  cache.set(s, out);
  return out;
}

// ---------- gubici po stranama svijeta ----------
export type Side = 'J' | 'S' | 'I' | 'Z';
export const SIDE_NAMES: Record<Side, string> = { J: 'Južna', S: 'Sjeverna', I: 'Istočna', Z: 'Zapadna' };
export interface SideLoss { side: Side; wall: number; win: number; total: number; wallArea: number; winArea: number }

/** Transmisijski gubitak kroz zidove i prozore svake fasade [W] */
export function sideLosses(s: SimState): SideLoss[] {
  const m: Record<Side, SideLoss> = Object.fromEntries((['J', 'S', 'I', 'Z'] as Side[]).map((side) => [side, { side, wall: 0, win: 0, total: 0, wallArea: 0, winArea: 0 }])) as Record<Side, SideLoss>;
  MODEL.apartments.forEach((a, i) => {
    const dT = s.apts[i].ti - s.te;
    for (const [side, gross, win] of [[a.sz === 1 ? 'J' : 'S', a.aFacadeGross, a.aWinFacade], [a.sx === 1 ? 'I' : 'Z', a.aGableGross, a.aWinGable]] as [Side, number, number][]) {
      const x = m[side];
      x.wall += s.U.wall * (gross - win) * dT; x.win += s.U.win * win * dT;
      x.wallArea += gross - win; x.winArea += win; x.total = x.wall + x.win;
    }
  });
  return Object.values(m).sort((p, q) => q.total - p.total);
}
