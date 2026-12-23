// Stacionarna simulacija zgrade za zadati sat dana + dnevni profil.
// Model: hidraulička mreža (paralelne grane na 4 vertikale) + toplotni bilans svakog stana.
import { CP, DESIGN, GAINS, HX, PUMP, RHO, valveK } from './constants';
import { MODEL, BuildingModel, Apartment, aptH, lmtd, UValues, HParts, GEO } from './building';
import { Assembly, ElementKey, calcAssembly } from './envelope';
import { WindowSpec, calcUw } from './windows';
import { CurveParams, curveSupply, expectedReturn, kOf, pipeLoss, primarySupply, radiatorOutput } from './physics';

export type Mode = 'kompenzacija' | 'konstantno';

export interface Faults {
  airlockRad: number | null; // indeks radijatora sa zračnim čepom
  closedRiser: number | null; // 0..3 – zatvoren ventil vertikale
  hxFouling: boolean; // zaprljan izmjenjivač
  sensorOffset: number; // K greška vanjskog osjetnika
  pumpWeak: boolean; // degradirana pumpa
  commLoss: boolean; // gubitak komunikacije mjerača
}

export const NO_FAULTS: Faults = { airlockRad: null, closedRiser: null, hxFouling: false, sensorOffset: 0, pumpWeak: false, commLoss: false };

export interface SimInputs {
  teMean: number;
  teAmp: number;
  solar: number; // 0..1 oblačnost→vedro
  mode: Mode;
  tConst: number;
  curve: CurveParams;
  tSet: number;
  nightSetback: boolean;
  trv: boolean;
  balanced: boolean;
  /** položaji balansnih ventila po stanu [okreti]; null = idealno podešeno na projektni protok */
  valvePos: number[] | null;
  pumpSpeed: number; // relativna brzina pumpe 0.4..1
  envelope: Record<ElementKey, Assembly>;
  win: WindowSpec;
  faults: Faults;
}

export interface RadState { m: number; tIn: number; tOut: number; q: number; tMean: number; flowRatio: number }
export interface AptState {
  id: string; ti: number; q: number; m: number; mDes: number; mAvail: number; tRet: number;
  H: number; parts: HParts; gains: number; demand: number; throttled: boolean; valve: number; dpBranch: number;
}
export interface SegState { m: number; v: number; t0: number; t1: number; dp: number; Re: number; lambda: number }

export interface SimState {
  hour: number;
  te: number;
  teSensor: number;
  tTarget: number;
  tSup: number;
  tRet: number;
  tRetExpected: number;
  M: number; // kg/s
  V: number; // m³/h
  P: number; // W
  Pexpected: number; // W potreba zgrade pri T_zad
  dpPump: number; // Pa
  dpPumpDesign: number;
  dpPumpRef: number; // ispravna pumpa pri istom protoku i brzini
  pumpEl: number; // W električna snaga pumpe
  hx: { UA: number; UAref: number; lmtd: number; eps: number }; // izmjenjivač
  tPrim: number;
  tPrimRet: number;
  mPrim: number;
  riserFlow: number[]; // kg/s
  riserDesign: number[];
  apts: AptState[];
  rads: RadState[];
  segs: SegState[];
  U: UValues;
}

// ---------------- Hidraulička priprema (jednom) ----------------
interface Hyd {
  Kb0: number[]; // otpor grane stana, ventili potpuno otvoreni
  Kbv: number[]; // dodatni otpor balansnog ventila (balansirano)
  Krs: number[][]; // [riser][floor] vertikala (polaz+povrat)
  Kh: number[]; // razvod do vertikale
  Kc: number[]; // razvod strane
  Km: number; // glavni vodovi + izmjenjivač
  mDesApt: number[];
  Mdes: number;
  Hdes: number; // projektna visina dobave [Pa]
  dp0: number;
}

const aptIdx = (r: number, f: number) => f * 4 + r;

/** Gubitak pritiska [Pa] od pumpe do čvora svakog stana za zadate protoke grana */
export function nodeLoss(h: Pick<Hyd, 'Km' | 'Kc' | 'Kh' | 'Krs'>, m: number[]): number[] {
  const from = (r: number, f: number) => { let s = 0; for (let k = f; k < GEO.NF; k++) s += m[aptIdx(r, k)]; return s; };
  const M = m.reduce((s, v) => s + v, 0);
  const out: number[] = new Array(m.length).fill(0);
  for (let r = 0; r < 4; r++) {
    const side = r < 2 ? 0 : 1;
    const Fs = from(side * 2, 0) + from(side * 2 + 1, 0);
    let loss = h.Km * M * M + h.Kc[side] * Fs * Fs + h.Kh[r] * from(r, 0) ** 2;
    for (let f = 0; f < GEO.NF; f++) { loss += h.Krs[r][f] * from(r, f) ** 2; out[aptIdx(r, f)] = loss; }
  }
  return out;
}

function buildHyd(model: BuildingModel): Hyd {
  const { apartments, radiators, segs } = model;
  const mDesApt = apartments.map((a) => a.radiators.reduce((s, i) => s + radiators[i].mDes, 0));
  const Mdes = mDesApt.reduce((s, v) => s + v, 0);
  const Kb0 = apartments.map((a, i) => {
    const br = segs.filter((s) => s.aptId === a.id && s.role === 'grana');
    const L = br.reduce((s, x) => s + x.length, 0) + 1.4;
    return kOf(mDesApt[i], 0.0216, L, 12, 400); // +0.4 kPa ventili potpuno otvoreni (bez predpodešenja)
  });
  const flowFrom = (r: number, f: number) => { let s = 0; for (let k = f; k < GEO.NF; k++) s += mDesApt[aptIdx(r, k)]; return s; };
  const Krs: number[][] = [];
  const Kh: number[] = [];
  for (let r = 0; r < 4; r++) {
    Krs[r] = [];
    const rid = 'ABCD'[r];
    for (let f = 0; f < GEO.NF; f++) {
      const ss = segs.filter((s) => s.role === 'vertikala' && s.riser === rid && s.label.endsWith(`dionica ${f + 1}`));
      const L = ss.reduce((s, x) => s + x.length, 0);
      Krs[r][f] = kOf(flowFrom(r, f), ss[0].D, L, 2.4);
    }
    const hs = segs.filter((s) => s.role === 'razvod' && s.riser === rid);
    Kh[r] = kOf(flowFrom(r, 0), 0.0359, hs.reduce((s, x) => s + x.length, 0), 3);
  }
  const Kc = [0, 1].map((side) => {
    const F = flowFrom(side * 2, 0) + flowFrom(side * 2 + 1, 0);
    return kOf(F, 0.0419, 2 * 2.2, 3);
  });
  const Km = kOf(Mdes, 0.0531, 2 * 4.2, 6, 10000); // + 10 kPa izmjenjivač
  // projektni pritisci
  const pNode = nodeLoss({ Km, Kc, Kh, Krs }, mDesApt);
  const need = Math.max(...pNode.map((p, i) => p + Kb0[i] * mDesApt[i] ** 2));
  const Hdes = need * 1.08;
  const Kbv = apartments.map((_, i) => Math.max(0, (Hdes - pNode[i]) / mDesApt[i] ** 2 - Kb0[i]));
  return { Kb0, Kbv, Krs, Kh, Kc, Km, mDesApt, Mdes, Hdes, dp0: Hdes / 0.7 };
}

const HYD = buildHyd(MODEL);
export const HYDRAULICS = HYD;

/** Karakteristika pumpe; brzina po zakonima sličnosti: H(M, s) = H0·(s² − 0,3·(M/M_proj)²) */
export const pumpCurve = (M: number, weak: boolean, speed = 1) => HYD.dp0 * (weak ? 0.5 : 1) * Math.max(0, speed * speed - 0.3 * (M / HYD.Mdes) ** 2);

/** Izmjenjivač: UA u projektnoj tački (primar 112,9/75 °C, sekundar 70/90 °C); s protokom pada kao M^0,7 */
const UA0 = (HYD.Mdes * CP * (DESIGN.tSup - DESIGN.tRet)) / lmtd(primarySupply(DESIGN.tOut) - DESIGN.tSup, HX.approach, 0);
/** Srednja logaritamska razlika protivstrujnog izmjenjivača */
export const hxLmtd = (pIn: number, pOut: number, sIn: number, sOut: number) => {
  const a = Math.max(0.1, pIn - sOut), b = Math.max(0.1, pOut - sIn);
  return Math.abs(a - b) < 1e-3 ? a : (a - b) / Math.log(a / b);
};

function solveHydraulics(Kb: number[], weak: boolean, closedRiser: number | null, speed: number) {
  const m = HYD.mDesApt.slice();
  const p = new Array(20).fill(0);
  if (closedRiser !== null) for (let f = 0; f < GEO.NF; f++) m[aptIdx(closedRiser, f)] = 0;
  let dpPump = 0;
  // korak se smanjuje kad greška prestane opadati: van projektne tačke fiksni korak osciluje
  let rel = 0.3, prev = Infinity;
  for (let it = 0; it < 400; it++) {
    let err = 0;
    const M = m.reduce((s, v) => s + v, 0);
    dpPump = pumpCurve(M, weak, speed);
    const pA = dpPump - HYD.Km * M * M;
    for (let side = 0; side < 2; side++) {
      let Fs = 0;
      for (let r = side * 2; r < side * 2 + 2; r++) for (let f = 0; f < GEO.NF; f++) Fs += m[aptIdx(r, f)];
      const pS = pA - HYD.Kc[side] * Fs * Fs;
      for (let r = side * 2; r < side * 2 + 2; r++) {
        if (r === closedRiser) continue;
        let Fr = 0;
        for (let f = 0; f < GEO.NF; f++) Fr += m[aptIdx(r, f)];
        let pr = pS - HYD.Kh[r] * Fr * Fr;
        let above = Fr;
        for (let f = 0; f < GEO.NF; f++) {
          pr -= HYD.Krs[r][f] * above * above;
          const i = aptIdx(r, f);
          p[i] = pr;
          above -= m[i];
          const mn = Math.sqrt(Math.max(pr, 0) / Kb[i]);
          err = Math.max(err, Math.abs(mn - m[i]) / HYD.mDesApt[i]);
          m[i] += rel * (mn - m[i]);
        }
      }
    }
    if (err < 1e-5) break;
    if (err > 0.97 * prev && rel > 0.02) rel *= 0.8;
    prev = err;
  }
  return { m, p, dpPump };
}

// ---------------- Pomoćne funkcije ----------------
export function uValues(inp: Pick<SimInputs, 'envelope' | 'win'>): UValues {
  const wall = calcAssembly(inp.envelope.wall).U;
  return {
    wall,
    roof: calcAssembly(inp.envelope.roof).U,
    floor: calcAssembly(inp.envelope.floor).U,
    win: calcUw(inp.win),
    tb: wall < 0.6 ? 0.05 : 0.1,
    nInf: inp.win.nInf,
    bFloor: inp.envelope.floor.b,
  };
}

export function outdoorTemp(inp: Pick<SimInputs, 'teMean' | 'teAmp'>, hour: number) {
  return inp.teMean + inp.teAmp * Math.cos((2 * Math.PI * (hour - 15)) / 24);
}

/** Sunčevo zračenje na fasadu [W/m²] – pojednostavljen vedar zimski dan */
function irradiance(face: 'J' | 'S' | 'I' | 'Z', hour: number) {
  const day = (a: number, b: number, peak: number) => (hour > a && hour < b ? peak * Math.sin((Math.PI * (hour - a)) / (b - a)) : 0);
  switch (face) {
    case 'J': return day(7.5, 16.5, 320);
    case 'S': return day(7.5, 16.5, 45);
    case 'I': return day(7.5, 12.5, 210);
    case 'Z': return day(11.5, 16.5, 210);
  }
}

export function aptGains(a: Apartment, g: number, solar: number, hour: number) {
  const internal = GAINS.internalWm2 * a.area;
  const fac = irradiance(a.sz === 1 ? 'J' : 'S', hour) * a.aWinFacade;
  const gab = irradiance(a.sx === 1 ? 'I' : 'Z', hour) * a.aWinGable;
  return internal + g * 0.5 * solar * (fac + gab);
}

export function targetSupply(inp: SimInputs, teSensor: number, hour: number) {
  let t = inp.mode === 'konstantno' ? inp.tConst : curveSupply(teSensor, inp.tSet, inp.curve);
  if (inp.nightSetback && (hour >= 22 || hour < 5)) t -= 10;
  return Math.max(25, t);
}

// ---------------- Glavna simulacija ----------------
export function simulateHour(inp: SimInputs, hour: number, model: BuildingModel = MODEL, gainsOf?: (a: Apartment) => number): SimState {
  const { apartments, radiators, segs } = model;
  const F = inp.faults;
  const te = outdoorTemp(inp, hour);
  const teSensor = te + F.sensorOffset;
  const tTarget = targetSupply(inp, teSensor, hour);
  const tPrim = primarySupply(te);
  const approach = F.hxFouling ? 26 : 4;
  const tSup = Math.min(tTarget, tPrim - approach);
  const U = uValues(inp);

  const hs = apartments.map((a) => aptH(a, U));
  const gains = apartments.map((a) => (gainsOf ? gainsOf(a) : aptGains(a, inp.win.g, inp.solar, hour)));

  // udjeli protoka radijatora (zračni čep smanjuje udio)
  const shareOf = (a: Apartment) => {
    const f = a.radiators.map((i) => (F.airlockRad === i ? 0.04 : 1) * radiators[i].share);
    const s = f.reduce((x, y) => x + y, 0);
    return f.map((v) => v / s);
  };
  const shares = apartments.map(shareOf);

  const aptQ = (ai: number, m: number, ti: number) => {
    const a = apartments[ai];
    let q = 0;
    a.radiators.forEach((ri, k) => { q += radiatorOutput(m * shares[ai][k], tSup, ti, radiators[ri].qNom).q; });
    return q;
  };
  // Termostatski ventil: P-regulator, P-opseg XP = 2 K (EN 215). Otvorenost x = (T_zad + XP − T_i)/XP ∈ [0,1].
  // Bez TRV: x = 1. Sprega sa susjednim stanovima: H_INT·(T_i − T_zad).
  const XP = 2, H_INT = 100;
  const opening = (ti: number) => (inp.trv ? Math.min(1, Math.max(0, (inp.tSet + XP - ti) / XP)) : 1);
  const solveApt = (ai: number, mAvail: number) => {
    const H = hs[ai].H, g = gains[ai];
    let lo = te - 5, hi = Math.max(tSup, inp.tSet + XP) + 1;
    for (let i = 0; i < 26; i++) {
      const ti = 0.5 * (lo + hi);
      const m = mAvail * opening(ti);
      if (aptQ(ai, m, ti) + g - H * (ti - te) - H_INT * (ti - inp.tSet) > 0) lo = ti; else hi = ti;
    }
    const ti = 0.5 * (lo + hi);
    return { ti, x: opening(ti) };
  };

  const KbBase = apartments.map((_, i) => HYD.Kb0[i] + (inp.balanced ? (inp.valvePos ? valveK(inp.valvePos[i]) : HYD.Kbv[i]) : 0));
  let Kb = KbBase.slice();
  let hyd = solveHydraulics(Kb, F.pumpWeak, F.closedRiser, inp.pumpSpeed);
  const mUse = new Array(20).fill(0);
  const throttled = new Array(20).fill(false);
  const tis = new Array(20).fill(inp.tSet);

  for (let outer = 0; outer < (inp.trv ? 2 : 1); outer++) {
    for (let ai = 0; ai < apartments.length; ai++) {
      const r = solveApt(ai, hyd.m[ai]);
      tis[ai] = r.ti;
      mUse[ai] = hyd.m[ai] * r.x;
      throttled[ai] = r.x < 0.98;
    }
    if (inp.trv && outer === 0) {
      // prigušeni ventili povećavaju otpor grane → ponovno rješenje mreže
      Kb = KbBase.map((k, i) => (throttled[i] && mUse[i] > 1e-6 ? Math.max(k, hyd.p[i] / mUse[i] ** 2) : throttled[i] ? 1e14 : k));
      const h2 = solveHydraulics(Kb, F.pumpWeak, F.closedRiser, inp.pumpSpeed);
      // raspoloživi protok pri otvorenom ventilu (za stanove koji nisu prigušeni)
      hyd = { ...h2, m: h2.m.map((m, i) => (throttled[i] ? hyd.m[i] : m)) };
    }
  }

  // rezultati po radijatoru i stanu
  const rads: RadState[] = radiators.map(() => ({ m: 0, tIn: tSup, tOut: tSup, q: 0, tMean: tSup, flowRatio: 0 }));
  const apts: AptState[] = apartments.map((a, ai) => {
    let q = 0, mt = 0;
    a.radiators.forEach((ri, k) => {
      const m = mUse[ai] * shares[ai][k];
      const r = radiatorOutput(m, tSup, tis[ai], radiators[ri].qNom);
      const tOut = m > 1e-6 ? r.tOut : tis[ai];
      rads[ri] = { m, tIn: m > 1e-6 ? tSup : tis[ai] + 1, tOut, q: r.q, tMean: m > 1e-6 ? (tSup + tOut) / 2 : tis[ai] + 0.5, flowRatio: m / radiators[ri].mDes };
      q += r.q; mt += m * tOut;
    });
    const H = hs[ai].H;
    return {
      id: a.id, ti: tis[ai], q, m: mUse[ai], mDes: HYD.mDesApt[ai], mAvail: hyd.m[ai],
      tRet: mUse[ai] > 1e-6 ? mt / mUse[ai] : tis[ai], H, parts: hs[ai].parts, gains: gains[ai],
      demand: Math.max(0, H * (inp.tSet - te) - gains[ai]), throttled: throttled[ai],
      valve: hyd.m[ai] > 0 ? mUse[ai] / hyd.m[ai] : 0, dpBranch: Math.max(0, hyd.p[ai]),
    };
  });

  const M = mUse.reduce((s, v) => s + v, 0);
  const P = apts.reduce((s, a) => s + a.q, 0);
  const tRet = M > 1e-6 ? tSup - P / (M * CP) : tSup;
  // povrat primara iz P = UA·ΔT_lm (protivstrujno); zaprljan izmjenjivač ima manji UA, pa topliji povrat
  const UAref = UA0 * Math.pow(Math.max(M / HYD.Mdes, 0.02), 0.7);
  const needLm = P / (UAref * (F.hxFouling ? HX.fouled : 1));
  let lo = tRet + 0.3, hi = Math.max(tRet + 0.4, tPrim - 5);
  for (let i = 0; i < 24; i++) { const x = 0.5 * (lo + hi); if (hxLmtd(tPrim, x, tRet, tSup) < needLm) lo = x; else hi = x; }
  const tPrimRet = 0.5 * (lo + hi);
  const dLm = hxLmtd(tPrim, tPrimRet, tRet, tSup);
  const mPrim = P > 0 ? P / (CP * Math.max(5, tPrim - tPrimRet)) : 0;

  const segStates: SegState[] = segs.map((s) => {
    let m = 0, mt = 0;
    for (const ri of s.rads) { m += rads[ri].m; mt += rads[ri].m * rads[ri].tOut; }
    let t: number;
    if (s.kind === 'primS') { m = mPrim; t = tPrim; }
    else if (s.kind === 'primR') { m = mPrim; t = tPrimRet; }
    else if (s.kind === 'supply') t = tSup;
    else t = m > 1e-6 ? mt / m : tis[0];
    const pl = pipeLoss(m, s.D, s.length, s.zeta);
    return { m, v: pl.v, t0: t, t1: t, dp: pl.dp, Re: pl.Re, lambda: pl.lambda };
  });

  const riserFlow = [0, 1, 2, 3].map((r) => { let s = 0; for (let f = 0; f < GEO.NF; f++) s += mUse[aptIdx(r, f)]; return s; });
  const riserDesign = [0, 1, 2, 3].map((r) => { let s = 0; for (let f = 0; f < GEO.NF; f++) s += HYD.mDesApt[aptIdx(r, f)]; return s; });

  return {
    hour, te, teSensor, tTarget, tSup, tRet,
    tRetExpected: expectedReturn(tTarget, inp.tSet),
    M, V: (M / RHO) * 3600, P,
    Pexpected: apts.reduce((s, a) => s + a.demand, 0),
    dpPump: pumpCurve(M, F.pumpWeak, inp.pumpSpeed), dpPumpDesign: HYD.Hdes, dpPumpRef: pumpCurve(M, false, inp.pumpSpeed),
    pumpEl: (pumpCurve(M, false, inp.pumpSpeed) * (M / RHO)) / PUMP.eta,
    hx: { UA: P / dLm, UAref, lmtd: dLm, eps: (tPrim - tPrimRet) / Math.max(1, tPrim - tRet) },
    tPrim, tPrimRet, mPrim, riserFlow, riserDesign, apts, rads, segs: segStates, U,
  };
}

export interface DaySummary {
  hours: { h: number; te: number; tSup: number; tRet: number; tTarget: number; P: number; tiAvg: number; tiMin: number; tiMax: number }[];
  energy: number; // kWh
  tRetAvg: number;
  overheatH: number; // stan-sati > 24 °C
  underheatH: number; // stan-sati < 19 °C
  tiAvg: number;
  peak: number; // kW
}

export function simulateDay(inp: SimInputs): DaySummary {
  const hours: DaySummary['hours'] = [];
  let energy = 0, over = 0, under = 0, tiSum = 0, retW = 0, peak = 0;
  for (let h = 0; h < 24; h++) {
    const s = simulateHour(inp, h + 0.5);
    const tis = s.apts.map((a) => a.ti);
    const tiAvg = tis.reduce((a, b) => a + b, 0) / tis.length;
    hours.push({ h, te: s.te, tSup: s.tSup, tRet: s.tRet, tTarget: s.tTarget, P: s.P / 1000, tiAvg, tiMin: Math.min(...tis), tiMax: Math.max(...tis) });
    energy += s.P / 1000;
    peak = Math.max(peak, s.P / 1000);
    over += tis.filter((t) => t > 24).length;
    under += tis.filter((t) => t < 19).length;
    tiSum += tiAvg;
    retW += s.tRet * s.P;
  }
  const Psum = hours.reduce((s, h) => s + h.P * 1000, 0);
  return { hours, energy, tRetAvg: Psum > 0 ? retW / Psum : hours[0].tRet, overheatH: over, underheatH: under, tiAvg: tiSum / 24, peak };
}

export const designFlowTotal = () => HYD.Mdes;
export const designPower = () => HYD.Mdes * CP * (DESIGN.tSup - DESIGN.tRet);
