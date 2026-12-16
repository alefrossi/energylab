// Polje temperature zraka u tlocrtu stana (mreža 0,2 m).
// Pojednostavljena 2D difuzija: radijatori su izvori, prozori i vanjski zidovi ponori, pregrade slabo
// provode, vrata propuštaju. Srednja vrijednost svake prostorije dotjerana je na temperaturu iz
// rooms.ts, pa je polje uvijek usklađeno sa bilansom. Ovo NIJE CFD.
import { Apartment, GEO, MODEL } from './building';
import { RoomState } from './rooms';

export const NX = 52, NZ = 30, H = 0.2;

interface Plan { room: Int8Array; gx: Float32Array; gz: Float32Array; src: Float32Array[]; sink: Float32Array }
const plans = new Map<number, Plan>();

/** [u0, u1, w] i [w0, w1, u] – pregradni zidovi sa vratima (isto kao shellGeometry) */
const HW: [number, number, number, [number, number] | null][] = [[2.6, 6, 3, null], [0, 2.6, 4.8, [0.9, 1.75]], [2.6, 6, 4.8, [3.8, 4.6]]];
const VW: [number, number, number, [number, number] | null][] = [[0, 4.8, 2.6, null], [0, 4.8, 6, [1.7, 2.55]], [4.8, 6, 6, [4.98, 5.82]]];

function plan(a: Apartment): Plan {
  const key = a.sz;
  const hit = plans.get(key);
  if (hit) return hit;
  const n = NX * NZ;
  const room = new Int8Array(n), gx = new Float32Array(n).fill(1), gz = new Float32Array(n).fill(1), sink = new Float32Array(n);
  const G = 0.012;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const u = (i + 0.5) * H, w = (j + 0.5) * H, k = j * NX + i;
    room[k] = a.rooms.findIndex((r) => u > r.u0 && u < r.u1 && w > r.w0 && w < r.w1);
    for (const [w0, w1, x, d] of VW) if (Math.abs((i + 1) * H - x) < 0.101 && w > w0 && w < w1 && !(d && w > d[0] && w < d[1])) gx[k] = G;
    for (const [u0, u1, y, d] of HW) if (Math.abs((j + 1) * H - y) < 0.101 && u > u0 && u < u1 && !(d && u > d[0] && u < d[1])) gz[k] = G;
    const win = (f: string, s: number) => a.openings.some((o) => o.face === f && s > o.a0 && s < o.a1);
    if (j === 0) sink[k] += win('facade', u) ? 0.05 : 0.018;
    if (i === NX - 1) sink[k] += win('gable', w) ? 0.05 : 0.018;
  }
  const src = a.radiators.map((ri) => {
    const r = MODEL.radiators[ri], s = new Float32Array(n);
    const cu = Math.abs(r.pos[0]) - GEO.CORE, cw = GEO.W / 2 - Math.abs(r.pos[2]);
    let sum = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const u = (i + 0.5) * H, w = (j + 0.5) * H;
      const along = r.along === 'x' ? Math.abs(u - cu) : Math.abs(w - cw), off = r.along === 'x' ? Math.abs(w - 0.5) : Math.abs(u - 9.9);
      if (along <= r.length / 2 + 0.1 && off < 0.25) { s[j * NX + i] = 1; sum++; }
    }
    return s.map((v) => v / Math.max(1, sum));
  });
  const p = { room, gx, gz, src, sink };
  plans.set(key, p);
  return p;
}

const warm = new Map<string, { T: Float32Array; bias: Float32Array }>();

export function aptField(a: Apartment, rooms: RoomState[], qRad: number[], te: number): Float32Array {
  const p = plan(a), n = NX * NZ;
  let st = warm.get(a.id);
  const cold = !st;
  if (!st) { st = { T: Float32Array.from({ length: n }, (_, k) => rooms[p.room[k]].t), bias: new Float32Array(5) }; warm.set(a.id, st); }
  const { T, bias } = st;
  const S = new Float32Array(n);
  p.src.forEach((s, r) => { const q = qRad[r] * 0.0042; for (let k = 0; k < n; k++) S[k] += s[k] * q; });
  for (let outer = 0; outer < (cold ? 40 : 10); outer++) {
    for (let it = 0; it < 8; it++) for (let k = 0; k < n; k++) {
      const i = k % NX;
      let g = p.sink[k], v = p.sink[k] * te + S[k] + bias[p.room[k]];
      if (i > 0) { g += p.gx[k - 1]; v += p.gx[k - 1] * T[k - 1]; }
      if (i < NX - 1) { g += p.gx[k]; v += p.gx[k] * T[k + 1]; }
      if (k >= NX) { g += p.gz[k - NX]; v += p.gz[k - NX] * T[k - NX]; }
      if (k < n - NX) { g += p.gz[k]; v += p.gz[k] * T[k + NX]; }
      T[k] += 1.6 * (v / g - T[k]);
    }
    const m = new Float32Array(5), c = new Float32Array(5);
    for (let k = 0; k < n; k++) { m[p.room[k]] += T[k]; c[p.room[k]]++; }
    const d = rooms.map((r, i) => r.t - m[i] / c[i]);
    for (let i = 0; i < 5; i++) bias[i] += d[i] * 0.004;
    for (let k = 0; k < n; k++) T[k] += d[p.room[k]];
  }
  return T;
}
