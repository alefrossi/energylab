// Sezonska simulacija (bin metoda): stacionarni model zgrade kroz raspodjelu vanjskih temperatura.
// Za razliku od stepen-dana, vidi i pregrijavanje, regulaciju i raspodjelu protoka.
import { CLIMATE, GAINS } from './constants';
import { Apartment } from './building';
import { NO_FAULTS, SimInputs, simulateHour } from './simulate';

export interface Season {
  kWh: number;
  pumpKWh: number;
  tRet: number; // °C, ponderisano energijom
  tiAvg: number;
  tiMin: number; // najhladniji stan u cijeloj sezoni
  coldShare: number; // udio stan-sati ispod zadane − 1 K
  hotShare: number; // udio stan-sati iznad zadane + 2 K
}

/** Raspodjela sati sezone po vanjskoj temperaturi: normalna, srednja vrijednost iz stepen-dana, σ = 6 K (DEMO) */
export const BINS = (() => {
  const mean = 20 - CLIMATE.hdd / CLIMATE.seasonDays, sd = 6, H = CLIMATE.seasonDays * 24;
  const b = [-3, -2.25, -1.5, -0.75, 0, 0.75, 1.5, 2.25].map((z) => ({ te: mean + sd * z, w: Math.exp((-z * z) / 2) }));
  const W = b.reduce((s, x) => s + x.w, 0), shift = mean - b.reduce((s, x) => s + x.te * x.w, 0) / W;
  return b.map((x) => ({ te: x.te + shift, h: (H * x.w) / W }));
})();

/** Prosječni sezonski dobici stana [W], isti ulazi kao u godišnjem proračunu (iskorištenje 0,9) */
export const seasonGains = (g: number) => (a: Apartment) => {
  const s = CLIMATE.solarSeason, wm2 = 1000 / (CLIMATE.seasonDays * 24);
  const sol = (a.aWinFacade * (a.sz === 1 ? s.south : s.north) + a.aWinGable * (a.sx === 1 ? s.east : s.west)) * wm2;
  return 0.9 * (GAINS.internalWm2 * a.area + sol * g * 0.5);
};

export function simulateSeason(inp: SimInputs): Season {
  const g = seasonGains(inp.win.g);
  let E = 0, El = 0, ret = 0, ti = 0, tiMin = Infinity, cold = 0, hot = 0, H = 0;
  for (const b of BINS) {
    for (const [hour, part] of inp.nightSetback ? [[12, 17 / 24], [2, 7 / 24]] : [[12, 1]]) {
      const s = simulateHour({ ...inp, teMean: b.te, teAmp: 0, faults: NO_FAULTS }, hour, undefined, g);
      const h = b.h * part;
      E += (s.P * h) / 1000; El += (s.pumpEl * h) / 1000; ret += (s.tRet * s.P * h) / 1000; H += h;
      for (const a of s.apts) {
        ti += (a.ti * h) / 20; tiMin = Math.min(tiMin, a.ti);
        if (a.ti < inp.tSet - 1) cold += h / 20;
        if (a.ti > inp.tSet + 2) hot += h / 20;
      }
    }
  }
  return { kWh: E, pumpKWh: El, tRet: E > 0 ? ret / E : 0, tiAvg: ti / H, tiMin, coldShare: cold / H, hotShare: hot / H };
}

/** Najniži nagib krive pri kojem i najhladniji stan drži zadanu temperaturu (−0,5 K), noću i bez sunca. */
export function tuneCurve(inp: SimInputs): { slope: number; ok: boolean } {
  const ok = (slope: number) => [-15, 5].every((te) => {
    const s = simulateHour({ ...inp, mode: 'kompenzacija', nightSetback: false, curve: { ...inp.curve, slope }, teMean: te, teAmp: 0, faults: NO_FAULTS }, 12, undefined, (a) => GAINS.internalWm2 * a.area);
    return s.apts.every((a) => a.ti >= inp.tSet - 0.5);
  });
  let lo = 0.4, hi = 3.5;
  if (!ok(hi)) return { slope: hi, ok: false };
  for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
  return { slope: Math.ceil(hi * 20) / 20, ok: true };
}
