// Termalna "koža" zgrade: svaka površina obojena izračunatom vrijednošću (nije termografski snimak).
// Toplotni mostovi (ΔU_TB iz proračuna) raspoređeni su uz ploče, uglove i rubove otvora tako da im
// zbir ostaje jednak vrijednosti iz bilansa zgrade; sam oblik raspodjele je ilustrativan.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GEO, MODEL } from '../engine/building';
import { SURF } from '../engine/constants';
import { calcAssembly } from '../engine/envelope';
import { roomStates } from '../engine/rooms';
import { useSim, ThermalKind } from '../store/useSim';
import { clipPlanes } from './clipping';
import { FloorGroup } from './FloorGroup';
import { insulationRamp, thermoRamp } from './theme';

const WALL = 0, FRAME = 1, GLASS = 2, ROOF = 3;
interface Skin { geo: THREE.BufferGeometry; type: Uint8Array; apt: Uint8Array; room: Uint8Array; room2: Uint8Array; mix: Float32Array; e: Float32Array }
type Quad = (pts: number[][], type: number, apt: number, room: number, e: number[], room2?: number, mix?: number[]) => void;

const { FH, CORE, AU, AW, L, W, NF } = GEO;
const D0 = 0.26; // m, karakteristična širina uticaja mosta

function cuts(a0: number, a1: number, extra: number[], step: number) {
  const base = [a0, a1, ...extra.filter((x) => x > a0 && x < a1)].sort((p, q) => p - q);
  const out: number[] = [];
  for (let i = 1; i < base.length; i++) {
    const d = base[i] - base[i - 1];
    if (d < 1e-4) continue;
    const n = Math.max(1, Math.ceil(d / step));
    for (let k = 0; k < n; k++) out.push(base[i - 1] + (d * k) / n);
  }
  out.push(a1);
  return out;
}

function makeSkin(fill: (quad: Quad) => void): Skin {
  const pos: number[] = [], idx: number[] = [], type: number[] = [], apt: number[] = [], room: number[] = [], e: number[] = [], room2: number[] = [], mix: number[] = [];
  fill((pts, t, a, r, es, r2 = r, mx = [0, 0, 0, 0]) => {
    const b = pos.length / 3;
    pts.forEach((p, i) => { pos.push(p[0], p[1], p[2]); type.push(t); apt.push(a); room.push(r); e.push(es[i]); room2.push(r2); mix.push(mx[i]); });
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  geo.setIndex(idx);
  return { geo, type: Uint8Array.from(type), apt: Uint8Array.from(apt), room: Uint8Array.from(room), room2: Uint8Array.from(room2), mix: Float32Array.from(mix), e: Float32Array.from(e) };
}

function buildSkins(dIns: number, dRoof: number): { floors: Skin[]; roof: Skin; meanE: number } {
  let sumE = 0, sumA = 0;
  const floors = Array.from({ length: NF }, (_, f) => makeSkin((quad) => {
    MODEL.apartments.forEach((a, ai) => {
      if (a.floor !== f) return;
      for (const face of ['facade', 'gable'] as const) {
        const len = face === 'facade' ? AU : AW;
        const ops = a.openings.filter((o) => o.face === face);
        const at = (s: number, y: number, out: number): number[] => face === 'facade'
          ? [a.sx * (CORE + s), f * FH + y, a.sz * (W / 2 + out)]
          : [a.sx * (L / 2 + out), f * FH + y, a.sz * (W / 2 - s)];
        const T = 0.075;
        const us = cuts(0, len, [...ops.flatMap((o) => [o.a0, o.a1, o.a0 + T, o.a1 - T]), ...(face === 'facade' ? [2.6, 6] : [])], 0.22);
        const ys = cuts(0, FH, ops.flatMap((o) => [o.y0, o.y1, o.y0 + T, o.y1 - T]), 0.2);
        const eAt = (s: number, y: number) => {
          let d = Math.min(y, FH - y); // međuspratna ploča
          d = Math.min(d, face === 'facade' ? AU - s : s); // ugao zgrade
          for (const o of ops) d = Math.min(d, Math.hypot(Math.max(o.a0 - s, 0, s - o.a1), Math.max(o.y0 - y, 0, y - o.y1)));
          return Math.exp(-d / D0);
        };
        for (let i = 1; i < us.length; i++) for (let j = 1; j < ys.length; j++) {
          const s0 = us[i - 1], s1 = us[i], y0 = ys[j - 1], y1 = ys[j], cs = (s0 + s1) / 2, cy = (y0 + y1) / 2;
          const o = ops.find((x) => cs > x.a0 && cs < x.a1 && cy > x.y0 && cy < x.y1);
          const r = a.rooms.findIndex((x) => (face === 'gable' ? x.u1 === AU : x.w0 === 0 && cs > x.u0 && cs < x.u1));
          const t = !o ? WALL : cs < o.a0 + T || cs > o.a1 - T || cy < o.y0 + T || cy > o.y1 - T ? FRAME : GLASS;
          const out = t === WALL ? dIns + 0.012 : t === FRAME ? -0.06 : -0.066;
          const c = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]];
          const e = t === WALL ? c.map(([p, q]) => eAt(p, q)) : [0, 0, 0, 0];
          if (t === WALL) { const A = (s1 - s0) * (y1 - y0); sumE += ((e[0] + e[1] + e[2] + e[3]) / 4) * A; sumA += A; }
          // zid provodi i uzduž: mekan prelaz između susjednih prostorija
          const b = face === 'facade' && t === WALL ? (Math.abs(cs - 2.6) < Math.abs(cs - 6) ? 2.6 : 6) : -1;
          const r2 = b < 0 ? r : a.rooms.findIndex((x) => x.w0 === 0 && (cs < b ? x.u0 === b : x.u1 === b));
          quad(c.map(([p, q]) => at(p, q, out)), t, ai, r, e, r2, b < 0 ? undefined : c.map(([p]) => 0.5 * Math.exp(-Math.abs(p - b) / 0.45)));
        }
      }
    });
  }));
  const roof = makeSkin((quad) => {
    MODEL.apartments.forEach((a, ai) => {
      if (!a.aRoof) return;
      const y = NF * FH + dRoof + 0.015;
      const us = cuts(0, AU - 0.25, a.rooms.flatMap((r) => [r.u0, r.u1]), 0.5), ws = cuts(0.25, AW, a.rooms.flatMap((r) => [r.w0, r.w1]), 0.5);
      for (let i = 1; i < us.length; i++) for (let j = 1; j < ws.length; j++) {
        const cu = (us[i - 1] + us[i]) / 2, cw = (ws[j - 1] + ws[j]) / 2;
        const r = a.rooms.findIndex((x) => cu > x.u0 && cu < x.u1 && cw > x.w0 && cw < x.w1);
        quad([[us[i - 1], ws[j - 1]], [us[i], ws[j - 1]], [us[i], ws[j]], [us[i - 1], ws[j]]].map(([u, w]) => [a.sx * (CORE + u), y, a.sz * (W / 2 - w)]), ROOF, ai, r, [0, 0, 0, 0]);
      }
    });
  });
  return { floors, roof, meanE: sumE / sumA };
}

/** raspon skale za trenutni režim – ista formula za legendu i boje */
export function thermalScale(kind: ThermalKind, te: number, tSet: number) {
  const dT = Math.max(5, tSet - te);
  if (kind === 'povrsina') return { min: te, max: te + 3.4 * dT * SURF.wall.rse, unit: '°C', title: 'TEMPERATURA VANJSKE POVRŠINE' };
  if (kind === 'gubici') return { min: 0, max: 3.4 * dT, unit: 'W/m²', title: 'GUSTOĆA TOPLOTNOG GUBITKA' };
  if (kind === 'izolacija') return { min: 0.15, max: 2.8, unit: 'W/m²K', title: 'U-VRIJEDNOST (NIŽE = BOLJE)' };
  return { min: 14, max: 26, unit: '°C', title: 'TEMPERATURA PROSTORIJA' };
}

export const skinKind = (v: { mode: string; thermal: ThermalKind }): ThermalKind | null =>
  v.mode === 'gubici' ? 'gubici' : v.mode === 'termalna' && v.thermal !== 'unutra' ? v.thermal : null;

const col = new THREE.Color();

export function ThermalSkin() {
  const view = useSim((s) => s.view);
  const cur = useSim((s) => s.cur);
  const env = useSim((s) => (s.view.before ? s.base.envelope : s.inputs.envelope));
  const win = useSim((s) => (s.view.before ? s.base.win : s.inputs.win));
  const tSet = useSim((s) => s.inputs.tSet);
  const kind = skinKind(view);
  const dIns = Math.round(calcAssembly(env.wall).dNew * 1000) / 1000;
  const dRoof = Math.round(calcAssembly(env.roof).dNew * 1000) / 1000;
  const skins = useMemo(() => buildSkins(dIns, dRoof), [dIns, dRoof]);

  useEffect(() => {
    if (!kind) return;
    const rooms = roomStates(cur, tSet);
    const sc = thermalScale(kind, cur.te, tSet);
    const U = cur.U;
    const amp = U.tb / skins.meanE;
    const ramp = kind === 'izolacija' ? insulationRamp : thermoRamp;
    for (const sk of [...skins.floors, skins.roof]) {
      const c = sk.geo.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < sk.type.length; i++) {
        const t = sk.type[i];
        const u = t === WALL ? U.wall + amp * sk.e[i] : t === FRAME ? win.Uf : t === GLASS ? win.Ug : U.roof;
        const ra = rooms[sk.apt[i]];
        const q = u * (ra[sk.room[i]].t * (1 - sk.mix[i]) + ra[sk.room2[i]].t * sk.mix[i] - cur.te);
        const v = kind === 'izolacija' ? u : kind === 'gubici' ? q : cur.te + q * SURF.wall.rse;
        ramp((v - sc.min) / (sc.max - sc.min), col);
        c.setXYZ(i, col.r, col.g, col.b);
      }
      c.needsUpdate = true;
    }
  }, [kind, cur, skins, win, tSet]);

  return (
    <>
      {skins.floors.map((s, f) => (
        <FloorGroup key={f} f={f}><SkinMesh geo={s.geo} on={!!kind && (view.floor === null || view.floor === f)} /></FloorGroup>
      ))}
      <FloorGroup f={5}><SkinMesh geo={skins.roof.geo} on={!!kind && view.floor === null} /></FloorGroup>
    </>
  );
}

function SkinMesh({ geo, on }: { geo: THREE.BufferGeometry; on: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false });
    m.clippingPlanes = clipPlanes;
    return m;
  }, []);
  useFrame((_, dt) => {
    mat.opacity += ((on ? 1 : 0) - mat.opacity) * Math.min(1, dt * 7);
    mat.depthWrite = mat.opacity > 0.6;
    if (ref.current) ref.current.visible = mat.opacity > 0.01;
  });
  return <mesh ref={ref} geometry={geo} material={mat} raycast={() => null} />;
}
