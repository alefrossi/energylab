// Hidrauličko balansiranje: potrebni protoci → višak pritiska po grani → Kv i položaj ventila → provjera simulacijom.
import { CP, DESIGN, RAD, RHO, VALVE, valveKv, valvePosFor } from './constants';
import { MODEL, aptH, lmtd } from './building';
import { HYDRAULICS as HYD, NO_FAULTS, SimInputs, SimState, nodeLoss, simulateHour, targetSupply, uValues } from './simulate';

export type FlowBasis = 'projekat' | 'potreba';
const toLh = (m: number) => (m / RHO) * 3.6e6;
/** najveće hlađenje vode koje se računa kao ostvarivo na radijatoru [K] */
const MAX_DT = 35;

/** Protok radijatora [kg/s] koji pri polazu ts daje snagu q: karakteristika EN 442 → povrat → ṁ = Q/(c_p·ΔT). */
export function requiredFlow(q: number, ts: number, ti: number, qNom: number): { m: number; tr: number; ok: boolean } {
  const need = RAD.dTnom * Math.pow(q / qNom, 1 / RAD.n);
  const least = { m: q / (CP * 5), tr: ts - 5, ok: false }; // radijator je premalen za ovaj polaz
  if (need >= lmtd(ts, ts - 5, ti)) return least;
  let lo = ti + 0.01, hi = ts - 5;
  for (let i = 0; i < 40; i++) { const x = 0.5 * (lo + hi); if (lmtd(ts, x, ti) < need) lo = x; else hi = x; }
  const tr = Math.max(ts - MAX_DT, lo);
  return { m: q / (CP * (ts - tr)), tr, ok: true };
}

export interface BalanceRow {
  id: string; target: number; before: number; after: number; // l/h
  kv: number; pos: number; tiBefore: number; tiAfter: number; inRange: boolean;
}
export interface Balance {
  rows: BalanceRow[];
  rads: { idx: number; target: number; before: number; after: number }[]; // l/h
  risers: { target: number; before: number; after: number }[]; // l/h
  valvePos: number[];
  speed: number; // predložena brzina pumpe
  spreadBefore: number; spreadAfter: number; // K, najtopliji − najhladniji stan
  errBefore: number; errAfter: number; // najveće odstupanje od cilja
  pumpBefore: number; pumpAfter: number; // W
  small: number; // radijatori koji ne mogu dati traženu snagu
}

/** Projektni dan, bez sunca i bez termostata: vidi se samo hidraulika. */
const test = (inp: SimInputs, p: Partial<SimInputs>): SimState =>
  simulateHour({ ...inp, ...p, trv: false, nightSetback: false, teMean: DESIGN.tOut, teAmp: 0, solar: 0, faults: NO_FAULTS }, 12);

export function balance(inp: SimInputs, basis: FlowBasis): Balance {
  const U = uValues(inp);
  const ts = targetSupply({ ...inp, nightSetback: false }, DESIGN.tOut, 12);
  let small = 0;
  const target = MODEL.apartments.map((a, i) => {
    if (basis === 'projekat') return HYD.mDesApt[i];
    const phi = aptH(a, U).H * (inp.tSet - DESIGN.tOut);
    return a.radiators.reduce((s, ri) => {
      const r = MODEL.radiators[ri], f = requiredFlow(phi * r.share, ts, inp.tSet, r.qNom);
      if (!f.ok) small++;
      return s + f.m;
    }, 0);
  });
  // pumpa: najnepovoljnija grana radi s potpuno otvorenim ventilom i 8 % rezerve pritiska
  const loss = nodeLoss(HYD, target);
  const M = target.reduce((s, v) => s + v, 0);
  const need = 1.08 * Math.max(...loss.map((p, i) => p + HYD.Kb0[i] * target[i] ** 2));
  const speed = Math.min(1, Math.max(0.4, Math.ceil(Math.sqrt(need / HYD.dp0 + 0.3 * (M / HYD.Mdes) ** 2) * 100 - 1e-6) / 100));
  const head = HYD.dp0 * (speed * speed - 0.3 * (M / HYD.Mdes) ** 2);

  const inRange: boolean[] = [];
  const valvePos = target.map((m, i) => {
    const raw = valvePosFor(Math.max(0, (head - loss[i]) / (m * m) - HYD.Kb0[i]));
    inRange[i] = raw >= VALVE.nMin;
    return Math.round(Math.min(VALVE.nMax, Math.max(VALVE.nMin, raw)) / VALVE.step) / (1 / VALVE.step);
  });
  const b = test(inp, { balanced: false, pumpSpeed: 1 });
  const a = test(inp, { balanced: true, valvePos, pumpSpeed: speed });
  const spread = (s: SimState) => Math.max(...s.apts.map((x) => x.ti)) - Math.min(...s.apts.map((x) => x.ti));
  const err = (s: SimState) => Math.max(...s.apts.map((x, i) => Math.abs(x.m / target[i] - 1)));
  const sumR = (v: number[], r: number) => v.reduce((s, x, i) => (i % 4 === r ? s + x : s), 0);
  return {
    rows: MODEL.apartments.map((x, i) => ({
      id: x.id, target: toLh(target[i]), before: toLh(b.apts[i].m), after: toLh(a.apts[i].m),
      kv: valveKv(valvePos[i]), pos: valvePos[i], tiBefore: b.apts[i].ti, tiAfter: a.apts[i].ti, inRange: inRange[i],
    })),
    rads: MODEL.radiators.map((r) => {
      const i = MODEL.apartments.findIndex((x) => x.id === r.aptId);
      return { idx: r.idx, target: toLh(target[i] * r.share), before: toLh(b.rads[r.idx].m), after: toLh(a.rads[r.idx].m) };
    }),
    risers: [0, 1, 2, 3].map((r) => ({ target: toLh(sumR(target, r)), before: toLh(b.riserFlow[r]), after: toLh(a.riserFlow[r]) })),
    valvePos, speed, spreadBefore: spread(b), spreadAfter: spread(a), errBefore: err(b), errAfter: err(a),
    pumpBefore: b.pumpEl, pumpAfter: a.pumpEl, small,
  };
}
