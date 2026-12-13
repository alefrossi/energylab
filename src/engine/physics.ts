// Radijator (EN 442), hidraulika (Darcy-Weisbach / Swamee-Jain), kriva grijanja.
import { CP, RHO, MU, EPS_PIPE, RAD } from './constants';
import { lmtd } from './building';

/** Rješava povratnu temperaturu radijatora za zadati protok. Vraća {tOut, q}. */
export function radiatorOutput(m: number, ts: number, ti: number, qNom: number, n = RAD.n): { tOut: number; q: number } {
  if (m <= 1e-7 || ts <= ti + 0.05) return { tOut: Math.min(ts, ti), q: 0 };
  let lo = ti + 1e-4, hi = ts - 1e-6;
  for (let i = 0; i < 24; i++) {
    const tr = 0.5 * (lo + hi);
    const f = m * CP * (ts - tr) - qNom * Math.pow(lmtd(ts, tr, ti) / RAD.dTnom, n);
    if (f > 0) lo = tr; else hi = tr;
  }
  const tOut = 0.5 * (lo + hi);
  return { tOut, q: m * CP * (ts - tOut) };
}

/** Faktor trenja – Swamee-Jain (turbulentno), 64/Re (laminarno) */
export function frictionFactor(Re: number, D: number): number {
  if (Re < 1) return 0;
  if (Re < 2300) return 64 / Re;
  const t = Math.log10(EPS_PIPE / (3.7 * D) + 5.74 / Math.pow(Re, 0.9));
  return 0.25 / (t * t);
}

export interface PipeFlow { v: number; Re: number; lambda: number; dpFric: number; dpLocal: number; dp: number; R: number }

/** Pad pritiska u cijevi [Pa] za maseni protok m [kg/s] */
export function pipeLoss(m: number, D: number, L: number, zeta: number): PipeFlow {
  const A = (Math.PI * D * D) / 4;
  const v = Math.abs(m) / (RHO * A);
  const Re = (RHO * v * D) / MU;
  const lambda = frictionFactor(Re, D);
  const dyn = (RHO * v * v) / 2;
  const dpFric = lambda * (L / D) * dyn;
  const dpLocal = zeta * dyn;
  return { v, Re, lambda, dpFric, dpLocal, dp: dpFric + dpLocal, R: L > 0 ? dpFric / L : 0 };
}

/** Koeficijent otpora K = Δp/ṁ² (kvadratni zakon, izračunat pri referentnom protoku) */
export function kOf(mRef: number, D: number, L: number, zeta: number, extraDp = 0): number {
  const pl = pipeLoss(mRef, D, L, zeta);
  return (pl.dp + extraDp) / (mRef * mRef);
}

export interface CurveParams { slope: number; shift: number; tMin: number; tMax: number }

/** Kriva grijanja: T_polaz = T_zad + pomak + nagib·(T_zad − T_e), ograničeno na [T_min, T_max] */
export function curveSupply(te: number, tSet: number, c: CurveParams): number {
  const t = tSet + c.shift + c.slope * (tSet - te);
  return Math.min(c.tMax, Math.max(c.tMin, t));
}

/** Očekivani povrat za ciljni polaz (projektni odnos 90/70/20) */
export function expectedReturn(tSup: number, tSet: number): number {
  return tSet + (tSup - tSet) * ((70 - 20) / (90 - 20));
}

/** Primarni polaz mreže Toplana (DEMO kriva) */
export function primarySupply(te: number): number {
  return Math.min(120, Math.max(70, 70 + 1.43 * (15 - te)));
}
