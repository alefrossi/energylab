// Geometrija cjevovoda: ravne dionice, lukovi u koljenima i spojevi. Samo crtanje, trase i dužine za proračun su u engine/building.ts.
import * as THREE from 'three';
import type { V3 } from '../engine/building';

const N = 12; // stranica presjeka

export interface PipeMesh { pos: number[]; nor: number[]; u: number[]; idx: number[] }

/** tačke ose sa zaobljenim koljenima; `step` dijeli ravne dijelove da se vertikale mogu rastegnuti pri razdvajanju spratova */
function rounded(pts: V3[], bend: number, step: number): THREE.Vector3[] {
  const P = pts.map((p) => new THREE.Vector3(...p)).filter((p, i, a) => i === 0 || p.distanceTo(a[i - 1]) > 1e-4);
  const out: THREE.Vector3[] = [P[0]];
  const to = (b: THREE.Vector3) => {
    const a = out[out.length - 1], L = a.distanceTo(b), n = Math.max(1, Math.ceil(L / step));
    if (L > 1e-5) for (let i = 1; i <= n; i++) out.push(a.clone().lerp(b, i / n));
  };
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], c = P[i], b = P[i + 1];
    const r = Math.min(bend, c.distanceTo(a) * 0.49, c.distanceTo(b) * 0.49);
    const s = c.clone().add(a.clone().sub(c).setLength(r)), e = c.clone().add(b.clone().sub(c).setLength(r));
    to(s);
    for (let k = 1; k <= 7; k++) { const t = k / 7; out.push(s.clone().multiplyScalar((1 - t) ** 2).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(e, t * t)); }
  }
  to(P[P.length - 1]);
  return out;
}

/** cijev duž trase; u ide od u0 do u1 */
export function sweep(m: PipeMesh, pts: V3[], r: number, u0 = 0, u1 = 1, step = 0.3) {
  const c = rounded(pts, Math.max(r * 2.1, 0.05), step);
  const len = [0];
  for (let i = 1; i < c.length; i++) len.push(len[i - 1] + c[i].distanceTo(c[i - 1]));
  const L = len[len.length - 1];
  let nrm = new THREE.Vector3();
  const tan = (i: number) => c[Math.min(c.length - 1, i + 1)].clone().sub(c[Math.max(0, i - 1)]).normalize();
  const t0 = tan(0);
  nrm.crossVectors(t0, Math.abs(t0.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
  const base = m.pos.length / 3;
  for (let i = 0; i < c.length; i++) {
    const t = tan(i);
    nrm = nrm.clone().addScaledVector(t, -nrm.dot(t)).normalize();
    const bin = new THREE.Vector3().crossVectors(t, nrm);
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2, n = nrm.clone().multiplyScalar(Math.cos(a)).addScaledVector(bin, Math.sin(a));
      m.pos.push(c[i].x + n.x * r, c[i].y + n.y * r, c[i].z + n.z * r);
      m.nor.push(n.x, n.y, n.z);
      m.u.push(u0 + (u1 - u0) * (len[i] / L));
    }
    if (i) for (let k = 0; k < N; k++) {
      const p = base + (i - 1) * (N + 1) + k, q = p + N + 1;
      m.idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
  }
}

/** spoj: kugla koja zatvara čelo dionice i gradi T-komad; r je malo manji od cijevi, pa na ravnom spoju ne probija plašt */
export function joint(m: PipeMesh, p: V3, r: number, u: number) {
  const g = new THREE.SphereGeometry(r, 12, 8), a = g.attributes.position, b = m.pos.length / 3;
  for (let i = 0; i < a.count; i++) {
    m.pos.push(p[0] + a.getX(i), p[1] + a.getY(i), p[2] + a.getZ(i));
    m.nor.push(a.getX(i) / r, a.getY(i) / r, a.getZ(i) / r);
    m.u.push(u);
  }
  for (const i of g.index!.array) m.idx.push(b + i);
}

/** Priključci u podstanici: spajaju krajeve glavnih vodova s izmjenjivačem. Ne ulaze u proračun (nemaju dužinu ni otpor u modelu). */
export const LINKS: { label: string; at: 'start' | 'end'; pts: V3[] }[] = [
  { label: 'Primarni polaz (mreža Toplana)', at: 'end', pts: [[0.55, -2.15, -3.4], [0.55, -1.8, -3.4], [0.17, -1.8, -3.4], [0.17, -1.8, -3.12]] },
  { label: 'Primarni povrat (mreža Toplana)', at: 'start', pts: [[0.17, -2.34, -3.12], [0.17, -2.34, -3.4], [-0.55, -2.34, -3.4], [-0.55, -2.15, -3.4]] },
  { label: 'Glavni polaz iz podstanice', at: 'start', pts: [[-0.17, -1.8, -2.84], [-0.17, -1.8, -2.6], [0.35, -1.8, -2.6], [0.35, -1.25, -2.6]] },
  { label: 'Glavni povrat u podstanicu', at: 'end', pts: [[-0.35, -1.25, -2.6], [-0.35, -2.34, -2.6], [-0.17, -2.34, -2.6], [-0.17, -2.34, -2.84]] },
];
