// Toplotna zaštita omotača: R, U, profil temperature, rosište, Glaser provjera kondenzacije.
import { SURF } from './constants';
import { Layer, makeLayer, layerPriceM2 } from './materials';

export type ElementKey = 'wall' | 'roof' | 'floor';

export interface Assembly {
  key: ElementKey;
  name: string;
  rsi: number;
  rse: number;
  /** faktor korekcije temperature (1 = vanjski zrak, 0.5 = negrijani podrum) */
  b: number;
  /** slojevi od unutra prema van */
  layers: Layer[];
}

export const ELEMENT_NAMES: Record<ElementKey, string> = {
  wall: 'Vanjski zid',
  roof: 'Ravni krov',
  floor: 'Pod prema podrumu',
};

export function defaultAssemblies(): Record<ElementKey, Assembly> {
  return {
    wall: {
      key: 'wall', name: ELEMENT_NAMES.wall, ...SURF.wall, b: 1,
      layers: [makeLayer('plaster_in', 0.02), makeLayer('brick_h', 0.25), makeLayer('plaster_out', 0.025)],
    },
    roof: {
      key: 'roof', name: ELEMENT_NAMES.roof, ...SURF.roof, b: 1,
      layers: [makeLayer('plaster_in', 0.015), makeLayer('rc', 0.16), makeLayer('eps', 0.03), makeLayer('lwc', 0.08), makeLayer('bitumen', 0.01)],
    },
    floor: {
      key: 'floor', name: ELEMENT_NAMES.floor, ...SURF.floor, b: 0.5,
      layers: [makeLayer('parquet', 0.022), makeLayer('screed', 0.04), makeLayer('rc', 0.16), makeLayer('plaster_in', 0.015)],
    },
  };
}

export interface AssemblyCalc {
  R: number[];
  Rtot: number;
  U: number;
  dTot: number;
  dNew: number;
  priceM2: number;
}

export function calcAssembly(a: Assembly): AssemblyCalc {
  const R = a.layers.map((l) => (l.lambda > 0 ? l.d / l.lambda : 0));
  const Rtot = a.rsi + R.reduce((s, r) => s + r, 0) + a.rse;
  const dTot = a.layers.reduce((s, l) => s + l.d, 0);
  const dNew = a.layers.filter((l) => l.isNew).reduce((s, l) => s + l.d, 0);
  const priceM2 = a.layers.reduce((s, l) => s + layerPriceM2(l), 0);
  return { R, Rtot, U: 1 / Rtot, dTot, dNew, priceM2 };
}

/** Pritisak zasićenja vodene pare [Pa] (Magnus, EN ISO 13788) */
export function psat(T: number): number {
  return T >= 0 ? 610.5 * Math.exp((17.269 * T) / (237.3 + T)) : 610.5 * Math.exp((21.875 * T) / (265.5 + T));
}

/** Temperatura rosišta [°C] */
export function dewPoint(T: number, rh: number): number {
  const a = 17.62, b = 243.12;
  const g = Math.log(Math.max(rh, 0.01)) + (a * T) / (b + T);
  return (b * g) / (a - g);
}

export interface ProfilePoint {
  x: number; // m od unutrašnje površine
  T: number; // °C
  p: number; // Pa parcijalni pritisak pare
  ps: number; // Pa pritisak zasićenja
}

export interface ProfileResult {
  points: ProfilePoint[];
  tsi: number; // unutrašnja površinska temp.
  tse: number;
  dew: number; // rosište unutrašnjeg zraka
  fRsi: number; // faktor temperature površine
  surfaceRisk: boolean;
  condensation: boolean; // Glaser: p > ps na nekoj granici
  condensationAt: number | null; // indeks granice
}

/** Stacionarni profil temperature i pare kroz konstrukciju (Glaser metoda, pojednostavljeno) */
export function profile(a: Assembly, Ti: number, Te: number, rhi = 0.5, rhe = 0.85): ProfileResult {
  const { R, Rtot } = calcAssembly(a);
  const q = (Ti - Te) / Rtot;
  const sd = a.layers.map((l) => l.mu * l.d);
  const sdTot = sd.reduce((s, v) => s + v, 0) || 1;
  const pi = rhi * psat(Ti);
  const pe = rhe * psat(Te);
  const pts: ProfilePoint[] = [];
  let x = 0, Rc = a.rsi, sdc = 0;
  const T0 = Ti - q * a.rsi;
  pts.push({ x: 0, T: T0, p: pi, ps: psat(T0) });
  a.layers.forEach((l, i) => {
    x += l.d; Rc += R[i]; sdc += sd[i];
    const T = Ti - q * Rc;
    const p = pi - (pi - pe) * (sdc / sdTot);
    pts.push({ x, T, p, ps: psat(T) });
  });
  const dew = dewPoint(Ti, rhi);
  const tsi = T0;
  const tse = pts[pts.length - 1].T;
  const fRsi = (tsi - Te) / (Ti - Te);
  let condensationAt: number | null = null;
  pts.forEach((p, i) => { if (i > 0 && i < pts.length - 1 && p.p > p.ps && condensationAt === null) condensationAt = i; });
  return { points: pts, tsi, tse, dew, fRsi, surfaceRisk: tsi < dew + 1, condensation: condensationAt !== null, condensationAt };
}
