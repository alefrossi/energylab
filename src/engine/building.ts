// Topologija demo zgrade: etaže, stanovi, prostorije, otvori, radijatori, mreža cijevi.
// Geometrija je proceduralna i služi i 3D sceni i proračunu (iste površine!).
import { CP, DESIGN, RAD, GAINS } from './constants';
import { calcAssembly, defaultAssemblies } from './envelope';
import { ORIGINAL_WINDOW, calcUw } from './windows';

export const GEO = {
  L: 24, // dužina zgrade (x)
  W: 12, // dubina (z)
  FH: 3.0, // spratna visina
  NF: 5, // broj etaža
  CORE: 1.6, // polovina širine stubišta
  WT: 0.3, // debljina nosivog zida sa malterima
  BASE: -2.6, // pod podruma
  GROUND: -0.6, // kota terena
  AU: 10.4, // širina stana (uz fasadu)
  AW: 6, // dubina stana
  CLEAR: 2.75, // svijetla visina
};

export type V3 = [number, number, number];
export type RiserId = 'A' | 'B' | 'C' | 'D';
export type RoomKind = 'boravak' | 'spavaca' | 'kuhinja' | 'kupatilo' | 'hodnik';

export const ROOM_NAMES: Record<RoomKind, string> = {
  boravak: 'Dnevni boravak', spavaca: 'Spavaća soba', kuhinja: 'Kuhinja', kupatilo: 'Kupatilo', hodnik: 'Hodnik',
};

export interface Room { kind: RoomKind; u0: number; u1: number; w0: number; w1: number }
export interface Opening { face: 'facade' | 'gable'; a0: number; a1: number; y0: number; y1: number; kind: 'window' | 'door' }

export interface Apartment {
  id: string;
  num: number;
  floor: number;
  slot: number;
  riser: RiserId;
  sx: 1 | -1; // +1 istok
  sz: 1 | -1; // +1 jug
  orient: string;
  area: number;
  volume: number;
  rooms: Room[];
  openings: Opening[];
  radiators: number[];
  aFacadeGross: number;
  aGableGross: number;
  aWinFacade: number;
  aWinGable: number;
  aRoof: number;
  aFloor: number;
  center: V3;
  size: V3;
}

export interface Radiator {
  idx: number;
  id: string;
  aptId: string;
  room: RoomKind;
  label: string;
  face: 'facade' | 'gable';
  pos: V3; // centar
  along: 'x' | 'z';
  length: number;
  qNom: number; // W pri ΔT=50 K
  qDes: number; // W projektno opterećenje (bez rezerve)
  mDes: number; // kg/s projektni protok
  share: number; // udio u protoku stana
  inlet: V3;
  outlet: V3;
}

export type SegKind = 'supply' | 'return' | 'primS' | 'primR';
export interface PipeSeg {
  idx: number;
  kind: SegKind;
  role: 'grana' | 'prikljucak' | 'vertikala' | 'razvod' | 'glavni' | 'primar';
  pts: V3[];
  D: number; // unutrašnji prečnik, m
  dn: string;
  floor: number; // -1 = zajedničko
  aptId?: string;
  riser?: RiserId;
  rads: number[]; // radijatori koje snabdijeva / skuplja
  parent: number; // uzvodni segment (za kontinuitet animacije)
  length: number;
  label: string;
  zeta: number; // lokalni otpori
}

export interface BuildingModel {
  apartments: Apartment[];
  radiators: Radiator[];
  segs: PipeSeg[];
  aptById: Record<string, Apartment>;
  floorArea: number;
  substation: { pos: V3; size: V3 };
}

const DN: Record<string, number> = { DN15: 0.016, DN20: 0.0216, DN25: 0.0273, DN32: 0.0359, DN40: 0.0419, DN50: 0.0531, DN65: 0.0689 };
const RISERS: RiserId[] = ['A', 'B', 'C', 'D'];
const SHARES = [0.17, 0.25, 0.3, 0.28];
const RAD_ROOMS: RoomKind[] = ['kuhinja', 'spavaca', 'boravak', 'boravak'];

export interface UValues { wall: number; roof: number; floor: number; win: number; tb: number; nInf: number; bFloor: number }

export interface HParts { zidovi: number; prozori: number; krov: number; pod: number; mostovi: number; stubiste: number; ventilacija: number }

/** Koeficijent toplotnih gubitaka stana H [W/K] po elementima */
export function aptH(a: Apartment, u: UValues): { parts: HParts; H: number } {
  const wallNet = a.aFacadeGross + a.aGableGross - a.aWinFacade - a.aWinGable;
  const parts: HParts = {
    zidovi: u.wall * wallNet,
    prozori: u.win * (a.aWinFacade + a.aWinGable),
    krov: u.roof * a.aRoof,
    pod: u.floor * a.aFloor * u.bFloor,
    mostovi: u.tb * (a.aFacadeGross + a.aGableGross + a.aRoof + a.aFloor),
    stubiste: 1.6 * GEO.AW * GEO.FH * 0.35, // zid prema stubištu, b = 0.35
    ventilacija: 0.34 * u.nInf * a.volume,
  };
  const H = Object.values(parts).reduce((s, v) => s + v, 0);
  return { parts, H };
}

export function originalUValues(): UValues {
  const a = defaultAssemblies();
  return {
    wall: calcAssembly(a.wall).U,
    roof: calcAssembly(a.roof).U,
    floor: calcAssembly(a.floor).U,
    win: calcUw(ORIGINAL_WINDOW),
    tb: 0.1,
    nInf: ORIGINAL_WINDOW.nInf,
    bFloor: a.floor.b,
  };
}

export const lmtd = (ts: number, tr: number, ti: number) => {
  const a = ts - ti, b = tr - ti;
  if (a <= 0 || b <= 0) return 0;
  if (Math.abs(a - b) < 1e-6) return a;
  return (a - b) / Math.log(a / b);
};

function polyLength(p: V3[]) {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]);
  return L;
}

export function buildModel(): BuildingModel {
  const { FH, NF, CORE, W, AU, AW, CLEAR } = GEO;
  const apartments: Apartment[] = [];
  const radiators: Radiator[] = [];
  const segs: PipeSeg[] = [];
  const u0 = originalUValues();
  const dLm = lmtd(DESIGN.tSup, DESIGN.tRet, DESIGN.tIn);
  const nomFactor = Math.pow(dLm / RAD.dTnom, RAD.n);

  const addSeg = (s: Omit<PipeSeg, 'idx' | 'length'>) => {
    const seg: PipeSeg = { ...s, idx: segs.length, length: polyLength(s.pts) };
    segs.push(seg);
    return seg.idx;
  };

  // ---------- Stanovi ----------
  for (let f = 0; f < NF; f++) {
    for (let slot = 0; slot < 4; slot++) {
      const sx = (slot < 2 ? -1 : 1) as 1 | -1;
      const sz = (slot % 2 === 0 ? 1 : -1) as 1 | -1;
      const south = sz === 1;
      const num = f * 4 + slot + 1;
      const id = `S${String(num).padStart(2, '0')}`;
      const orient = (south ? 'J' : 'S') + (sx === 1 ? 'I' : 'Z');
      const rooms: Room[] = [
        { kind: 'kuhinja', u0: 0, u1: 2.6, w0: 0, w1: 4.8 },
        { kind: 'spavaca', u0: 2.6, u1: 6.0, w0: 0, w1: 3.0 },
        { kind: 'kupatilo', u0: 2.6, u1: 6.0, w0: 3.0, w1: 4.8 },
        { kind: 'hodnik', u0: 0, u1: 6.0, w0: 4.8, w1: 6 },
        { kind: 'boravak', u0: 6.0, u1: 10.4, w0: 0, w1: 6 },
      ];
      const openings: Opening[] = [
        { face: 'facade', a0: 0.8, a1: 1.8, y0: 1.0, y1: 2.2, kind: 'window' },
        { face: 'facade', a0: 3.6, a1: 5.0, y0: 0.9, y1: 2.4, kind: 'window' },
        south
          ? { face: 'facade', a0: 6.6, a1: 8.4, y0: 0.9, y1: 2.4, kind: 'window' }
          : { face: 'facade', a0: 7.0, a1: 9.0, y0: 0.9, y1: 2.4, kind: 'window' },
        { face: 'gable', a0: 2.3, a1: 3.7, y0: 0.9, y1: 2.4, kind: 'window' },
      ];
      if (south) openings.push({ face: 'facade', a0: 8.9, a1: 9.8, y0: 0, y1: 2.3, kind: 'door' });
      const ar = (o: Opening) => (o.a1 - o.a0) * (o.y1 - o.y0);
      const apt: Apartment = {
        id, num, floor: f, slot, riser: RISERS[slot], sx, sz, orient,
        area: AU * AW, volume: AU * AW * CLEAR, rooms, openings, radiators: [],
        aFacadeGross: AU * FH, aGableGross: AW * FH,
        aWinFacade: openings.filter((o) => o.face === 'facade').reduce((s, o) => s + ar(o), 0),
        aWinGable: openings.filter((o) => o.face === 'gable').reduce((s, o) => s + ar(o), 0),
        aRoof: f === NF - 1 ? AU * AW : 0,
        aFloor: f === 0 ? AU * AW : 0,
        center: [sx * (CORE + AU / 2), f * FH + FH / 2, sz * (AW / 2)],
        size: [AU, FH, AW],
      };
      apartments.push(apt);

      // ---------- Radijatori (dimenzionisani za originalni omotač) ----------
      const { H } = aptH(apt, u0);
      const phi = H * (DESIGN.tIn - DESIGN.tOut);
      const fy = f * FH;
      const P = (u: number, y: number, w: number): V3 => [sx * (CORE + u), fy + y, sz * (W / 2 - w)];
      const centers = [1.3, 4.3, south ? 7.5 : 8.0, 3.0];
      for (let r = 0; r < 4; r++) {
        const qDes = phi * SHARES[r];
        const qNom = (qDes * DESIGN.oversize) / nomFactor;
        const length = Math.min(1.8, Math.max(0.5, qNom / RAD.wPerM));
        const face = r === 3 ? 'gable' : 'facade';
        const c = centers[r];
        const idx = radiators.length;
        let pos: V3, inlet: V3, outlet: V3;
        if (face === 'facade') {
          pos = P(c, 0.5, 0.38);
          inlet = P(c - length / 2 + 0.05, 0.74, 0.38);
          outlet = P(c + length / 2 - 0.05, 0.26, 0.38);
        } else {
          pos = P(10.02, 0.5, c);
          inlet = P(10.02, 0.74, c - length / 2 + 0.05);
          outlet = P(10.02, 0.26, c + length / 2 - 0.05);
        }
        radiators.push({
          idx, id: `${id}-R${r + 1}`, aptId: id, room: RAD_ROOMS[r],
          label: `R${r + 1} · ${r === 3 ? 'Boravak (zabat)' : r === 2 ? 'Boravak' : RAD_ROOMS[r] === 'kuhinja' ? 'Kuhinja' : 'Spavaća'}`,
          face, pos, along: face === 'facade' ? 'x' : 'z', length, qNom, qDes, mDes: qDes / (CP * (DESIGN.tSup - DESIGN.tRet)),
          share: 0, inlet, outlet,
        });
        apt.radiators.push(idx);
      }
      const mSum = apt.radiators.reduce((s, i) => s + radiators[i].mDes, 0);
      apt.radiators.forEach((i) => (radiators[i].share = radiators[i].mDes / mSum));
    }
  }

  // ---------- Mreža cijevi ----------
  const radsOfRiser = (r: number, fromFloor = 0) =>
    apartments.filter((a) => a.slot === r && a.floor >= fromFloor).flatMap((a) => a.radiators);
  const allRads = radiators.map((r) => r.idx);

  // primar (Toplane) i glavni vodovi
  const subPos: V3 = [0, GEO.BASE + 0.7, -3.0];
  const primS = addSeg({ kind: 'primS', role: 'primar', pts: [[0.55, -2.15, -14], [0.55, -2.15, -3.4]], D: DN.DN65, dn: 'DN65', floor: -1, rads: allRads, parent: -1, label: 'Primarni polaz (mreža Toplana)', zeta: 2 });
  addSeg({ kind: 'primR', role: 'primar', pts: [[-0.55, -2.15, -3.4], [-0.55, -2.15, -14]], D: DN.DN65, dn: 'DN65', floor: -1, rads: allRads, parent: primS, label: 'Primarni povrat (mreža Toplana)', zeta: 2 });
  const mainS = addSeg({ kind: 'supply', role: 'glavni', pts: [[0.35, -1.25, -2.6], [0.35, -0.45, -2.6], [0.35, -0.45, 0]], D: DN.DN50, dn: 'DN50', floor: -1, rads: allRads, parent: primS, label: 'Glavni polaz iz podstanice', zeta: 3 });

  const riserTopRet: number[] = [];
  const crossS: number[] = [];
  for (let side = 0; side < 2; side++) {
    const sx = side === 0 ? -1 : 1;
    const sideRads = side === 0 ? [...radsOfRiser(0), ...radsOfRiser(1)] : [...radsOfRiser(2), ...radsOfRiser(3)];
    crossS[side] = addSeg({ kind: 'supply', role: 'razvod', pts: [[0.35, -0.45, 0], [sx * 2.0, -0.45, 0]], D: DN.DN40, dn: 'DN40', floor: -1, rads: sideRads, parent: mainS, label: `Razvod polaza – ${side === 0 ? 'zapad' : 'istok'}`, zeta: 1.5 });
  }

  const branchEnds: Record<string, { supTake: V3; retTake: V3 }> = {};
  // vertikale polaza + etažni razvod polaza
  for (let r = 0; r < 4; r++) {
    const sx = r < 2 ? -1 : 1;
    const sz = r % 2 === 0 ? 1 : -1;
    const side = r < 2 ? 0 : 1;
    const rx = sx * 2.0, rz = sz * 5.5;
    let parent = addSeg({ kind: 'supply', role: 'razvod', pts: [[rx, -0.45, 0], [rx, -0.45, rz]], D: DN.DN32, dn: 'DN32', floor: -1, riser: RISERS[r], rads: radsOfRiser(r), parent: crossS[side], label: `Razvod do vertikale ${RISERS[r]}`, zeta: 1.5 });
    for (let f = 0; f < NF; f++) {
      const y0 = f === 0 ? -0.45 : (f - 1) * FH + 0.95;
      const y1 = f * FH + 0.95;
      parent = addSeg({ kind: 'supply', role: 'vertikala', pts: [[rx, y0, rz], [rx, y1, rz]], D: f < 2 ? DN.DN25 : DN.DN20, dn: f < 2 ? 'DN25' : 'DN20', floor: -1, riser: RISERS[r], rads: radsOfRiser(r, f), parent, label: `Vertikala ${RISERS[r]} – polaz, dionica ${f + 1}`, zeta: 1.2 });
      const apt = apartments.find((a) => a.slot === r && a.floor === f)!;
      branchEnds[apt.id] = { supTake: [rx, y1, rz], retTake: [sx * 1.75, f * FH + 0.12, sz * 5.3] };
      // etažni razvod polaza
      const fy = f * FH;
      const P = (u: number, y: number, w: number): V3 => [sx * (CORE + u), fy + y, sz * (W / 2 - w)];
      const rads = apt.radiators.map((i) => radiators[i]);
      let prev: V3 = [rx, y1, rz];
      let bParent = parent;
      rads.forEach((rad, k) => {
        const downstream = rads.slice(k).map((x) => x.idx);
        let junction: V3;
        let pts: V3[];
        if (rad.face === 'facade') {
          const uIn = Math.abs(rad.inlet[0]) - CORE;
          junction = P(uIn, 0.95, 0.5);
          pts = [prev, junction];
        } else {
          const wIn = W / 2 - Math.abs(rad.inlet[2]);
          const corner = P(9.9, 0.95, 0.5);
          junction = P(9.9, 0.95, wIn);
          pts = [prev, corner, junction];
        }
        bParent = addSeg({ kind: 'supply', role: 'grana', pts, D: DN.DN20, dn: 'DN20', floor: f, aptId: apt.id, riser: RISERS[r], rads: downstream, parent: bParent, label: `${apt.id} – etažni razvod polaza`, zeta: 1 + (rad.face === 'gable' ? 1.5 : 0) });
        // priključak radijatora (polaz)
        const stub: V3[] = rad.face === 'facade'
          ? [junction, [junction[0], fy + 0.74, junction[2]], rad.inlet]
          : [junction, [junction[0], fy + 0.74, junction[2]], rad.inlet];
        addSeg({ kind: 'supply', role: 'prikljucak', pts: stub, D: DN.DN15, dn: 'DN15', floor: f, aptId: apt.id, riser: RISERS[r], rads: [rad.idx], parent: bParent, label: `${rad.id} – priključak polaza (TRV)`, zeta: 4 });
        prev = junction;
      });
    }
  }

  // priključci povrata, etažni razvod povrata, vertikale povrata
  const supStubOf = (radIdx: number) => segs.find((s) => s.role === 'prikljucak' && s.kind === 'supply' && s.rads[0] === radIdx)!.idx;
  const retRiserBottom: number[] = [];
  for (let r = 0; r < 4; r++) {
    const sx = r < 2 ? -1 : 1;
    const sz = r % 2 === 0 ? 1 : -1;
    const rx = sx * 1.75, rz = sz * 5.3;
    let riserParent = -1;
    for (let f = NF - 1; f >= 0; f--) {
      const apt = apartments.find((a) => a.slot === r && a.floor === f)!;
      const fy = f * FH;
      const P = (u: number, y: number, w: number): V3 => [sx * (CORE + u), fy + y, sz * (W / 2 - w)];
      const rads = apt.radiators.map((i) => radiators[i]);
      const stubEnd: V3[] = [];
      rads.forEach((rad) => {
        let pts: V3[];
        if (rad.face === 'facade') {
          const end = P(Math.abs(rad.outlet[0]) - CORE, 0.12, 0.7);
          pts = [rad.outlet, [rad.outlet[0], fy + 0.26, end[2]], end];
          stubEnd.push(end);
        } else {
          const end = P(9.7, 0.12, W / 2 - Math.abs(rad.outlet[2]));
          pts = [rad.outlet, [end[0], fy + 0.26, rad.outlet[2]], end];
          stubEnd.push(end);
        }
        addSeg({ kind: 'return', role: 'prikljucak', pts, D: DN.DN15, dn: 'DN15', floor: f, aptId: apt.id, riser: RISERS[r], rads: [rad.idx], parent: supStubOf(rad.idx), label: `${rad.id} – priključak povrata (navijak)`, zeta: 3 });
      });
      // razvod povrata od zabata prema vertikali
      const stubIdx = (radIdx: number) => segs.find((s) => s.role === 'prikljucak' && s.kind === 'return' && s.rads[0] === radIdx)!.idx;
      let bParent = stubIdx(rads[3].idx);
      // r4 (zabat) -> r3
      const order = [3, 2, 1, 0];
      for (let k = 0; k < 4; k++) {
        const from = stubEnd[order[k]];
        const upstream = order.slice(0, k + 1).map((i) => rads[i].idx);
        let pts: V3[];
        if (k === 0) pts = [from, P(9.7, 0.12, 0.7), stubEnd[2]];
        else if (k < 3) pts = [from, stubEnd[order[k + 1]]];
        else pts = [from, [rx, fy + 0.12, rz]];
        if (k === 0) {
          bParent = addSeg({ kind: 'return', role: 'grana', pts, D: DN.DN20, dn: 'DN20', floor: f, aptId: apt.id, riser: RISERS[r], rads: upstream, parent: bParent, label: `${apt.id} – etažni razvod povrata`, zeta: 2.5 });
        } else {
          bParent = addSeg({ kind: 'return', role: 'grana', pts, D: DN.DN20, dn: 'DN20', floor: f, aptId: apt.id, riser: RISERS[r], rads: upstream, parent: bParent, label: `${apt.id} – etažni razvod povrata`, zeta: 1 });
        }
      }
      // vertikala povrata (dionica ispod etaže f)
      const y0 = f * FH + 0.12;
      const y1 = f === 0 ? -0.85 : (f - 1) * FH + 0.12;
      const rIdx = radsOfRiser(r, f);
      riserParent = addSeg({ kind: 'return', role: 'vertikala', pts: [[rx, y0, rz], [rx, y1, rz]], D: f < 2 ? DN.DN25 : DN.DN20, dn: f < 2 ? 'DN25' : 'DN20', floor: -1, riser: RISERS[r], rads: rIdx, parent: riserParent === -1 ? bParent : bParent, label: `Vertikala ${RISERS[r]} – povrat, dionica ${f + 1}`, zeta: 1.2 });
      if (f === NF - 1) riserTopRet[r] = riserParent;
    }
    retRiserBottom[r] = addSeg({ kind: 'return', role: 'razvod', pts: [[rx, -0.85, rz], [rx, -0.85, 0]], D: DN.DN32, dn: 'DN32', floor: -1, riser: RISERS[r], rads: radsOfRiser(r), parent: riserParent, label: `Razvod povrata od vertikale ${RISERS[r]}`, zeta: 1.5 });
  }
  const crossR: number[] = [];
  for (let side = 0; side < 2; side++) {
    const sx = side === 0 ? -1 : 1;
    const sideRads = side === 0 ? [...radsOfRiser(0), ...radsOfRiser(1)] : [...radsOfRiser(2), ...radsOfRiser(3)];
    crossR[side] = addSeg({ kind: 'return', role: 'razvod', pts: [[sx * 1.75, -0.85, 0], [-0.35, -0.85, 0]], D: DN.DN40, dn: 'DN40', floor: -1, rads: sideRads, parent: retRiserBottom[side * 2], label: `Razvod povrata – ${side === 0 ? 'zapad' : 'istok'}`, zeta: 1.5 });
  }
  addSeg({ kind: 'return', role: 'glavni', pts: [[-0.35, -0.85, 0], [-0.35, -0.85, -2.6], [-0.35, -1.25, -2.6]], D: DN.DN50, dn: 'DN50', floor: -1, rads: allRads, parent: crossR[0], label: 'Glavni povrat u podstanicu', zeta: 3 });

  const aptById = Object.fromEntries(apartments.map((a) => [a.id, a]));
  void GAINS;
  return { apartments, radiators, segs, aptById, floorArea: apartments.reduce((s, a) => s + a.area, 0), substation: { pos: subPos, size: [2.4, 1.4, 1.1] } };
}

export const MODEL = buildModel();
