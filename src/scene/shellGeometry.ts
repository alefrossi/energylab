import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GEO, MODEL, Apartment } from '../engine/building';

type BG = THREE.BufferGeometry;
type Rect = [number, number, number, number]; // a0 a1 y0 y1

/** kutija; uz svaki vrh nosi i svoje granice (aLo, aHi), da presjek zna da li ravan reza stvarno prolazi kroz nju */
const box = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): BG => {
  const s = [Math.max(sx, 1e-3), Math.max(sy, 1e-3), Math.max(sz, 1e-3)], c = [cx, cy, cz];
  const g = new THREE.BoxGeometry(s[0], s[1], s[2]).translate(cx, cy, cz), n = g.attributes.position.count;
  for (const [k, q] of [['aLo', -0.5], ['aHi', 0.5]] as const) g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => c[i % 3] + q * s[i % 3]), 3));
  return g;
};

/** box zadat granicama */
const bb = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));

const merge = (g: BG[]): BG => (g.length ? mergeGeometries(g, false)! : new THREE.BufferGeometry());

/** dijeli pravougaonik zida oko otvora */
export function piecesAround(a0: number, a1: number, y0: number, y1: number, holes: Rect[]): Rect[] {
  const hs = holes.slice().sort((p, q) => p[0] - q[0]);
  const out: Rect[] = [];
  let c = a0;
  for (const [h0, h1, hy0, hy1] of hs) {
    if (h0 > c) out.push([c, h0, y0, y1]);
    if (hy0 > y0) out.push([h0, h1, y0, hy0]);
    if (hy1 < y1) out.push([h0, h1, hy1, y1]);
    c = h1;
  }
  if (c < a1) out.push([c, a1, y0, y1]);
  return out;
}

const { L, W, FH, NF, CORE, WT } = GEO;
const HL = L / 2, HW = W / 2;

export interface WinOpening { face: 'z' | 'x'; s: 1 | -1; a0: number; a1: number; y0: number; y1: number; door: boolean }

/** svi otvori etaže f u svjetskim koordinatama */
export function floorOpenings(f: number): WinOpening[] {
  const out: WinOpening[] = [];
  const fy = f * FH;
  for (const a of MODEL.apartments.filter((x: Apartment) => x.floor === f)) {
    for (const o of a.openings) {
      if (o.face === 'facade') {
        const xa = a.sx * (CORE + o.a0), xb = a.sx * (CORE + o.a1);
        out.push({ face: 'z', s: a.sz, a0: Math.min(xa, xb), a1: Math.max(xa, xb), y0: fy + o.y0, y1: fy + o.y1, door: o.kind === 'door' });
      } else {
        const za = a.sz * (HW - o.a0), zb = a.sz * (HW - o.a1);
        out.push({ face: 'x', s: a.sx, a0: Math.min(za, zb), a1: Math.max(za, zb), y0: fy + o.y0, y1: fy + o.y1, door: false });
      }
    }
  }
  // stubište: ulaz (sjever, prizemlje) i prozori podesta
  if (f === 0) out.push({ face: 'z', s: -1, a0: -0.95, a1: 0.95, y0: fy, y1: fy + 2.5, door: true });
  else out.push({ face: 'z', s: -1, a0: -0.7, a1: 0.7, y0: fy + 1.2, y1: fy + 2.4, door: false });
  out.push({ face: 'z', s: 1, a0: -0.6, a1: 0.6, y0: fy + 1.0, y1: fy + 2.2, door: false });
  return out;
}

export interface FloorGeoms {
  wall: BG; ins: BG | null; slab: BG; frames: BG; glass: BG; sills: BG;
  balcony: BG; balconyGlass: BG; partitions: BG; stairs: BG;
}

export interface ShellGeoms { floors: FloorGeoms[]; roof: BG; roofIns: BG | null; basement: BG; canopy: BG }

export function buildShell(dIns: number, dRoofIns: number, panes: number): ShellGeoms {
  const floors: FloorGeoms[] = [];
  const d = dIns;
  for (let f = 0; f < NF; f++) {
    const fy = f * FH;
    const ops = floorOpenings(f);
    const wall: BG[] = [], ins: BG[] = [], frames: BG[] = [], glass: BG[] = [], sills: BG[] = [];
    // fasade (z = ±HW)
    for (const s of [1, -1] as const) {
      const holes = ops.filter((o) => o.face === 'z' && o.s === s).map((o) => [o.a0, o.a1, o.y0, o.y1] as Rect);
      for (const [a0, a1, y0, y1] of piecesAround(-HL, HL, fy, fy + FH - 0.2, holes.map((h) => [h[0], h[1], Math.max(h[2], fy), Math.min(h[3], fy + FH - 0.2)] as Rect))) {
        wall.push(bb(a0, a1, y0, y1, s * (HW - WT), s * HW));
      }
      if (d > 0.001) {
        for (const [a0, a1, y0, y1] of piecesAround(-HL - d, HL + d, fy - (f === 0 ? 0.6 : 0), fy + FH, holes)) {
          ins.push(bb(a0, a1, y0, y1, s * HW, s * (HW + d)));
        }
      }
    }
    // zabati (x = ±HL)
    for (const s of [1, -1] as const) {
      const holes = ops.filter((o) => o.face === 'x' && o.s === s).map((o) => [o.a0, o.a1, o.y0, o.y1] as Rect);
      for (const [a0, a1, y0, y1] of piecesAround(-HW + WT, HW - WT, fy, fy + FH - 0.2, holes)) {
        wall.push(bb(s * (HL - WT), s * HL, y0, y1, a0, a1));
      }
      if (d > 0.001) {
        for (const [a0, a1, y0, y1] of piecesAround(-HW, HW, fy - (f === 0 ? 0.6 : 0), fy + FH, holes)) {
          ins.push(bb(s * HL, s * (HL + d), y0, y1, a0, a1));
        }
      }
    }
    // prozori: okvir, staklo, klupica
    for (const o of ops) {
      const w = o.a1 - o.a0, h = o.y1 - o.y0, t = 0.065, dep = 0.09;
      const n = o.s * (o.face === 'z' ? HW : HL) - o.s * 0.12; // ravan prozora (malo uvučena)
      const place = (a0: number, a1: number, y0: number, y1: number, c0: number, c1: number) =>
        o.face === 'z' ? bb(a0, a1, y0, y1, c0, c1) : bb(c0, c1, y0, y1, a0, a1);
      const c0 = n - dep / 2, c1 = n + dep / 2;
      frames.push(place(o.a0, o.a1, o.y1 - t, o.y1, c0, c1));
      if (!o.door) frames.push(place(o.a0, o.a1, o.y0, o.y0 + t, c0, c1));
      frames.push(place(o.a0, o.a0 + t, o.y0, o.y1, c0, c1));
      frames.push(place(o.a1 - t, o.a1, o.y0, o.y1, c0, c1));
      if (w > 1.2) frames.push(place((o.a0 + o.a1) / 2 - t / 2, (o.a0 + o.a1) / 2 + t / 2, o.y0, o.y1, c0, c1));
      if (o.door) frames.push(place(o.a0, o.a1, o.y0 + h * 0.42, o.y0 + h * 0.42 + t * 0.7, c0, c1));
      for (let p = 0; p < panes; p++) {
        const off = (p - (panes - 1) / 2) * 0.022;
        glass.push(place(o.a0 + t, o.a1 - t, o.y0 + (o.door ? 0.02 : t), o.y1 - t, n + off - 0.004, n + off + 0.004));
      }
      if (!o.door) {
        const out = o.s * (o.face === 'z' ? HW : HL) + o.s * (d + 0.05);
        sills.push(place(o.a0 - 0.04, o.a1 + 0.04, o.y0 - 0.04, o.y0, Math.min(n, out), Math.max(n, out)));
      }
    }
    // ploča ispod etaže (sa otvorom stubišta za f ≥ 1)
    const slab: BG[] = [];
    if (f === 0) slab.push(bb(-HL, HL, fy - 0.2, fy, -HW, HW));
    else {
      slab.push(bb(-HL, -1.5, fy - 0.2, fy, -HW, HW), bb(1.5, HL, fy - 0.2, fy, -HW, HW));
      slab.push(bb(-1.5, 1.5, fy - 0.2, fy, -HW, -4.6), bb(-1.5, 1.5, fy - 0.2, fy, -1.6, HW));
    }
    // balkoni (jug, dnevni boravak)
    const balcony: BG[] = [], balconyGlass: BG[] = [];
    for (const sx of [1, -1]) {
      const xa = sx * (CORE + 6.4), xb = sx * (CORE + 10.2);
      const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
      const z0 = HW + d, z1 = HW + d + 1.45;
      balcony.push(bb(x0, x1, fy - 0.18, fy, z0, z1));
      balcony.push(bb(x0, x1, fy + 1.02, fy + 1.06, z1 - 0.05, z1)); // rukohvat
      balcony.push(bb(x0, x0 + 0.04, fy + 1.02, fy + 1.06, z0, z1), bb(x1 - 0.04, x1, fy + 1.02, fy + 1.06, z0, z1));
      balconyGlass.push(bb(x0, x1, fy + 0.05, fy + 1.0, z1 - 0.035, z1 - 0.02));
      balconyGlass.push(bb(x0, x0 + 0.015, fy + 0.05, fy + 1.0, z0, z1), bb(x1 - 0.015, x1, fy + 0.05, fy + 1.0, z0, z1));
    }
    // pregradni zidovi
    const parts: BG[] = [];
    const ph0 = fy, ph1 = fy + FH - 0.2;
    for (const a of MODEL.apartments.filter((x) => x.floor === f)) {
      const X = (u: number) => a.sx * (CORE + u);
      const Z = (w: number) => a.sz * (HW - w);
      const alongU = (u0: number, u1: number, w: number, t: number, gap?: [number, number]) => {
        const segs: [number, number][] = gap ? [[u0, gap[0]], [gap[1], u1]] : [[u0, u1]];
        for (const [p, q] of segs) parts.push(bb(Math.min(X(p), X(q)), Math.max(X(p), X(q)), ph0, ph1, Z(w) - t / 2, Z(w) + t / 2));
      };
      const alongW = (w0: number, w1: number, u: number, t: number, gap?: [number, number]) => {
        const segs: [number, number][] = gap ? [[w0, gap[0]], [gap[1], w1]] : [[w0, w1]];
        for (const [p, q] of segs) parts.push(bb(X(u) - t / 2, X(u) + t / 2, ph0, ph1, Math.min(Z(p), Z(q)), Math.max(Z(p), Z(q))));
      };
      alongW(WT, 4.8, 2.6, 0.12);
      alongU(2.6, 6.0, 3.0, 0.12);
      alongU(0.12, 2.6, 4.8, 0.12, [0.9, 1.75]);
      alongU(2.6, 6.0, 4.8, 0.12, [3.8, 4.6]);
      alongW(WT, 4.8, 6.0, 0.12, [1.7, 2.55]);
      alongW(4.8, 6, 6.0, 0.12, [4.98, 5.82]);
      if (a.sz === 1) alongU(0, 10.4 - WT, 6, 0.2);
    }
    // zid stubišta sa ulaznim vratima stanova
    for (const sx of [1, -1]) for (const [z0, z1] of [[-HW + WT, -1.05], [-0.15, 0.15], [1.05, HW - WT]])
      parts.push(bb(sx * CORE - 0.125, sx * CORE + 0.125, ph0, ph1, z0, z1));
    // stubište
    const stairs: BG[] = [];
    const rise = FH / 18;
    for (let i = 0; i < 9; i++) {
      stairs.push(bb(-1.45, -0.05, fy + i * rise - 0.12, fy + (i + 1) * rise, -1.6 - (i + 1) * 0.333, -1.6 - i * 0.333));
      stairs.push(bb(0.05, 1.45, fy + 1.5 + i * rise - 0.12, fy + 1.5 + (i + 1) * rise, -4.6 + i * 0.333, -4.6 + (i + 1) * 0.333));
    }
    stairs.push(bb(-1.45, 1.45, fy + 1.35, fy + 1.5, -HW + WT, -4.6));
    stairs.push(bb(-0.04, 0.04, fy, fy + 3, -4.6, -1.6));

    floors.push({
      wall: merge(wall), ins: ins.length ? merge(ins) : null, slab: merge(slab), frames: merge(frames), glass: merge(glass), sills: merge(sills),
      balcony: merge(balcony), balconyGlass: merge(balconyGlass), partitions: merge(parts), stairs: merge(stairs),
    });
  }

  // krov
  const top = NF * FH;
  const ro = d; // atika prati izolaciju fasade
  const roof: BG[] = [
    bb(-HL, HL, top - 0.2, top, -HW, HW),
    // atika
    bb(-HL - ro, HL + ro, top, top + 0.75, HW - 0.25, HW + ro),
    bb(-HL - ro, HL + ro, top, top + 0.75, -HW - ro, -HW + 0.25),
    bb(-HL - ro, -HL + 0.25, top, top + 0.75, -HW, HW),
    bb(HL - 0.25, HL + ro, top, top + 0.75, -HW, HW),
    // izlaz na krov (stubište)
    bb(-1.75, 1.75, top, top + 2.6, -HW + 0.3, -HW + 0.55),
    bb(-1.75, 1.75, top, top + 2.6, -1.3, -1.05),
    bb(-1.75, -1.5, top, top + 2.6, -HW + 0.3, -1.05),
    bb(1.5, 1.75, top, top + 2.6, -HW + 0.3, -1.05),
    bb(-1.9, 1.9, top + 2.6, top + 2.8, -HW + 0.15, -0.9),
    // oprema na krovu
    bb(5, 6.4, top + dRoofIns, top + dRoofIns + 0.9, 1, 2.2),
    bb(-7.5, -6.6, top + dRoofIns, top + dRoofIns + 0.6, -2, -1.1),
    bb(8.5, 8.8, top + dRoofIns, top + dRoofIns + 1.4, -3.8, -3.5),
  ];
  const roofIns = dRoofIns > 0.001 ? bb(-HL + 0.25, HL - 0.25, top, top + dRoofIns, -HW + 0.25, HW - 0.25) : null;

  // podrum
  const B = GEO.BASE;
  const basement: BG[] = [
    bb(-HL, HL, B - 0.2, B, -HW, HW),
    bb(-HL, HL, B, -0.2, HW - 0.3, HW),
    bb(-HL, HL, B, -0.2, -HW, -HW + 0.3),
    bb(-HL, -HL + 0.3, B, -0.2, -HW + 0.3, HW - 0.3),
    bb(HL - 0.3, HL, B, -0.2, -HW + 0.3, HW - 0.3),
    bb(-0.15, 0.15, B, -0.2, -HW + 0.3, -4.2),
  ];
  // nadstrešnica ulaza
  const canopy = merge([bb(-1.6, 1.6, 2.55, 2.7, -HW - d - 1.6, -HW - d), bb(-1.45, -1.35, -0.6, 2.55, -HW - d - 1.5, -HW - d - 1.4), bb(1.35, 1.45, -0.6, 2.55, -HW - d - 1.5, -HW - d - 1.4)]);

  return { floors, roof: merge(roof), roofIns, basement: merge(basement), canopy };
}

export function edgesOf(g: BG | null, angle = 25): BG | null {
  if (!g || !g.attributes.position) return null;
  return new THREE.EdgesGeometry(g, angle);
}

/** Čist obris zgrade za providne prikaze: ivice ploča, uglovi i otvori, bez spojeva pojedinačnih kutija. */
export function outlineOf(f: number, d: number): { frame: BG; openings: BG } {
  const seg: number[] = [], win: number[] = [];
  const x = HL + d, z = HW + d, y0 = f * FH, y1 = y0 + FH;
  const line = (to: number[], ...p: number[]) => to.push(...p);
  const ring = (y: number) => { line(seg, -x, y, -z, x, y, -z, x, y, -z, x, y, z, x, y, z, -x, y, z, -x, y, z, -x, y, -z); };
  ring(y0);
  if (f === NF - 1) ring(y1);
  for (const sx of [-x, x]) for (const sz of [-z, z]) line(seg, sx, y0, sz, sx, y1, sz);
  for (const o of floorOpenings(f)) {
    const n = o.s * (o.face === 'z' ? z : x);
    const P = (a: number, y: number) => (o.face === 'z' ? [a, y, n] : [n, y, a]);
    const c = [P(o.a0, o.y0), P(o.a1, o.y0), P(o.a1, o.y1), P(o.a0, o.y1)];
    for (let i = 0; i < 4; i++) line(win, ...c[i], ...c[(i + 1) % 4]);
  }
  const g = (a: number[]) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
  return { frame: g(seg), openings: g(win) };
}

/** Isječak terena oko zgrade: tlo oko podruma, trotoar, prilaz i travnjak. Podrum u njemu stoji ukopan. */
export function buildSite() {
  const G = GEO.GROUND, B = GEO.BASE - 0.2, X = 20, Z0 = -15, Z1 = 13, D = -3.7;
  const soil = merge([
    bb(-X, X, D, G, HW, Z1), bb(-X, X, D, G, Z0, -HW), bb(-X, -HL, D, G, -HW, HW), bb(HL, X, D, G, -HW, HW), bb(-HL, HL, D, B, -HW, HW),
  ]);
  const T = 0.03, grass = merge([bb(-X, X, G, G + T, HW, Z1), bb(-X, X, G, G + T, -9.6, -HW), bb(-X, X, G, G + T, Z0, -14.2), bb(-X, -HL, G, G + T, -HW, HW), bb(HL, X, G, G + T, -HW, HW)]);
  const pave = merge([
    bb(-13.2, 13.2, G, G + 0.05, HW, 7.0), bb(-13.2, 13.2, G, G + 0.05, -7.2, -HW), bb(-13.2, -HL, G, G + 0.05, -HW, HW), bb(HL, 13.2, G, G + 0.05, -HW, HW),
    bb(-1.5, 1.5, G, G + 0.05, -9.6, -7.2),
  ]);
  const road = bb(-X, X, G, G + 0.03, -14.2, -9.6);
  const marks = merge(Array.from({ length: 9 }, (_, i) => bb(-15 + i * 2.5 - 0.04, -15 + i * 2.5 + 0.04, G + 0.03, G + 0.034, -14.0, -11.4)));
  // stepenice i podest ulaza (sjever)
  const steps = merge([bb(-1.5, 1.5, G, 0, -7.0, -HW), bb(-1.5, 1.5, G, -0.2, -7.3, -7.0), bb(-1.5, 1.5, G, -0.4, -7.6, -7.3)]);
  const rim = new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * X, G - D, Z1 - Z0).translate(0, (G + D) / 2, (Z0 + Z1) / 2));
  return { soil, grass, pave, road, marks, steps, rim };
}
