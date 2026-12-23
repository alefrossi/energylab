import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { LINKS, PipeMesh, joint, sweep } from './pipeGeometry';
import { MODEL, V3 } from '../engine/building';
import { RHO } from '../engine/constants';
import { useSim } from '../store/useSim';
import { flowUniforms, makeFlowMaterial } from './flowShader';
import { clipPlanes, cutPlane } from './clipping';
import { explodeState, offY } from './explode';
import { activeSegs } from './flowPaths';
import { skinKind } from './ThermalSkin';

const KIND: Record<string, number> = { supply: 0, return: 1, primS: 2, primR: 3 };

const polyLen = (p: V3[]) => p.slice(1).reduce((L, q, i) => L + Math.hypot(q[0] - p[i][0], q[1] - p[i][1], q[2] - p[i][2]), 0);

function buildGeometry() {
  const m: PipeMesh = { pos: [], nor: [], u: [], idx: [] };
  const seg: number[] = [], kind: number[] = [], floor: number[] = [];
  for (const s of MODEL.segs) {
    const r = Math.max(0.022, (s.D / 2) * 2.3);
    sweep(m, s.pts, r);
    joint(m, s.pts[0], r * 0.96, 0);
    if (s.role === 'vertikala' || s.role === 'grana' || s.role === 'razvod') joint(m, s.pts[s.pts.length - 1], r * 0.96, 1);
    for (const l of LINKS) if (l.label === s.label) {
      const k = polyLen(l.pts) / s.length;
      joint(m, l.pts[l.at === 'start' ? l.pts.length - 1 : 0], r * 0.96, l.at === 'start' ? 0 : 1);
      if (l.at === 'start') sweep(m, l.pts, r, -k, 0); else sweep(m, l.pts, r, 1, 1 + k);
    }
    while (seg.length < m.u.length) { seg.push(s.idx); kind.push(KIND[s.kind]); floor.push(s.floor); }
  }
  const geo = new THREE.BufferGeometry(), n = m.u.length;
  const f = (a: ArrayLike<number>, k = 1) => new THREE.BufferAttribute(Float32Array.from(a), k);
  geo.setIndex(m.idx);
  geo.setAttribute('position', f(m.pos, 3));
  geo.setAttribute('normal', f(m.nor, 3));
  geo.setAttribute('aU', f(m.u)); geo.setAttribute('aSeg', f(seg)); geo.setAttribute('aKind', f(kind)); geo.setAttribute('aFloor', f(floor));
  for (const k of ['aTau', 'aInv', 'aTemp', 'aFlow']) geo.setAttribute(k, f(new Float32Array(n)));
  geo.setAttribute('aHi', f(new Float32Array(n).fill(1)));
  return geo;
}

export function PipeNetwork() {
  const geo = useMemo(buildGeometry, []);
  const mat = useMemo(makeFlowMaterial, []);
  const cur = useSim((s) => s.cur);
  const view = useSim((s) => s.view);
  const sel = useSim((s) => s.sel);
  const select = useSim((s) => s.select);
  const setHover = useSim((s) => s.setHover);
  const step = useSim((s) => s.journey?.step ?? null);
  const hoverSeg = useRef(-1);
  const baseY = useMemo(() => Float32Array.from({ length: geo.attributes.position.count }, (_, i) => geo.attributes.position.getY(i)), [geo]);
  const ver = useRef(-1);

  // fokus: krug odabranog stana / radijatora ili korak putovanja toplote
  useEffect(() => {
    const act = activeSegs(sel, step);
    const hi = geo.attributes.aHi as THREE.BufferAttribute, sg = geo.attributes.aSeg as THREE.BufferAttribute;
    for (let i = 0; i < hi.count; i++) hi.setX(i, !act || act.has(sg.getX(i)) ? 1 : 0);
    hi.needsUpdate = true;
  }, [sel, step, geo]);

  const whole = view.section.on && view.section.pipes;
  useEffect(() => { mat.clippingPlanes = whole ? [cutPlane] : clipPlanes; mat.needsUpdate = true; }, [mat, whole]);

  // dinamički atributi iz simulacije
  useEffect(() => {
    const segs = MODEL.segs;
    const tau0 = new Float32Array(segs.length);
    const dur = new Float32Array(segs.length);
    const vis = new Float32Array(segs.length);
    for (const s of segs) {
      const st = cur.segs[s.idx];
      const v = Math.max(0.02, st.v);
      dur[s.idx] = s.length / v;
      let t0 = 0;
      if (s.parent >= 0) {
        t0 = tau0[s.parent] + dur[s.parent];
        if (s.kind === 'return' && s.role === 'prikljucak') {
          const rad = MODEL.radiators[s.rads[0]];
          t0 += rad.length / 0.05;
        }
      }
      tau0[s.idx] = t0 % 4096;
      // relativni protok za vidljivost pulsa
      let mDes = 0;
      for (const ri of s.rads) mDes += MODEL.radiators[ri].mDes;
      vis[s.idx] = s.kind === 'primS' || s.kind === 'primR' ? (st.m > 0.01 ? 0.9 : 0) : mDes > 0 ? st.m / mDes : 0;
    }
    const aU = geo.attributes.aU as THREE.BufferAttribute;
    const aSeg = geo.attributes.aSeg as THREE.BufferAttribute;
    const aTau = geo.attributes.aTau as THREE.BufferAttribute;
    const aInv = geo.attributes.aInv as THREE.BufferAttribute;
    const aTemp = geo.attributes.aTemp as THREE.BufferAttribute;
    const aFlow = geo.attributes.aFlow as THREE.BufferAttribute;
    for (let i = 0; i < aU.count; i++) {
      const si = aSeg.getX(i);
      const u = aU.getX(i);
      aTau.setX(i, tau0[si] + u * dur[si]);
      aInv.setX(i, dur[si] / segs[si].length);
      const g = cur.segs[si];
      aTemp.setX(i, view.pipeColor === 'brzina' ? g.v / 0.6 : view.pipeColor === 'pad' ? g.dp / Math.max(0.1, segs[si].length) / 250 : (g.t0 - 25) / 65);
      aFlow.setX(i, vis[si]);
    }
    aTau.needsUpdate = aInv.needsUpdate = aTemp.needsUpdate = aFlow.needsUpdate = true;
  }, [cur, geo, view.pipeColor]);

  useFrame(({ camera, size, viewport }, dt) => {
    flowUniforms.uPx.value = (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2))) / (size.height * viewport.dpr);
    // vrijeme vode teče brzinom prikaza; 4096 s je višekratnik svih perioda pulsa, pa nema skoka
    flowUniforms.uTime.value = (flowUniforms.uTime.value + Math.min(dt, 0.1) * view.flowSpeed) % 4096;
    flowUniforms.uShowFlow.value = view.flow ? 1 : 0;
    flowUniforms.uThermal.value = view.pipeColor !== 'vod' || view.mode === 'termalna' ? 1 : 0;
    const ex = view.gaps.some((g) => g > 0.4);
    const fat = view.floor === null && !sel && step === null ? (ex ? 0.05 : 0.03) : 0;
    flowUniforms.uFat.value += (fat - flowUniforms.uFat.value) * Math.min(1, dt * 4);
    flowUniforms.uSel.value = sel?.kind === 'seg' ? sel.idx : -1;
    flowUniforms.uHover.value = hoverSeg.current;
    flowUniforms.uFloor.value = view.floor === null ? -9 : view.floor;
    const ghostTarget = (view.mode === 'puni' && !view.section.on) || (view.mode === 'termalna' && view.floor === null) ? 1 : 0;
    if (ver.current !== explodeState.version) {
      ver.current = explodeState.version;
      const p = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < baseY.length; i++) p.setY(i, baseY[i] + offY(baseY[i]));
      p.needsUpdate = true;
      geo.computeBoundingSphere();
    }
    flowUniforms.uGhost.value += (ghostTarget - flowUniforms.uGhost.value) * Math.min(1, dt * 6);
  });

  const segOf = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    const face = e.face;
    if (!face) return -1;
    return (geo.attributes.aSeg as THREE.BufferAttribute).getX(face.a);
  };

  return (
    <mesh
      geometry={geo}
      material={mat}
      renderOrder={2}
      userData={{ pick: 'seg' }}
      onPointerMove={(e) => {
        const s = segOf(e);
        if (s !== hoverSeg.current) { hoverSeg.current = s; setHover(s >= 0 ? MODEL.segs[s].label : null); }
      }}
      onPointerOut={() => { hoverSeg.current = -1; setHover(null); }}
      onClick={(e) => {
        const s = segOf(e);
        if (e.delta > 4 || blocked() || !segOnFloor(s)) return;
        e.stopPropagation();
        if (s >= 0) select({ kind: 'seg', idx: s });
      }}
    />
  );
}

/** cijevi drugih spratova ne hvataju klik kad je sprat izdvojen */
export const segOnFloor = (i: number) => { const f = useSim.getState().view.floor, g = MODEL.segs[i]; return !!g && (f === null || g.floor === f || (g.floor < 0 && g.role === 'vertikala')); };

/** na nivou cijele zgrade klik bira sprat, a ne sitnu cijev iza njega (osim u prikazu instalacije i presjeku) */
export const blocked = () => {
  const v = useSim.getState().view;
  return !!skinKind(v) || (v.floor === null && v.mode !== 'instalacija' && !v.section.on);
};

export const segVelocity = (m: number, D: number) => m / (RHO * Math.PI * D * D * 0.25);
