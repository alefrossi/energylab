import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MODEL } from '../engine/building';
import { RHO } from '../engine/constants';
import { useSim } from '../store/useSim';
import { flowUniforms, makeFlowMaterial } from './flowShader';
import { clipPlanes, cutPlane } from './clipping';
import { explodeState, offY } from './explode';
import { activeSegs } from './flowPaths';
import { skinKind } from './ThermalSkin';

const KIND: Record<string, number> = { supply: 0, return: 1, primS: 2, primR: 3 };

function buildGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of MODEL.segs) {
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < s.pts.length; i++) {
      path.add(new THREE.LineCurve3(new THREE.Vector3(...s.pts[i - 1]), new THREE.Vector3(...s.pts[i])));
    }
    const r = Math.max(0.022, (s.D / 2) * 2.3);
    // dovoljno segmenata da uglovi ostanu oštri
    const tub = Math.max(4, Math.ceil(s.length / 0.12));
    const g = new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, tub, r, 10, false);
    const n = g.attributes.position.count;
    const uv = g.attributes.uv;
    const aU = new Float32Array(n), aSeg = new Float32Array(n), aKind = new Float32Array(n), aFloor = new Float32Array(n);
    for (let i = 0; i < n; i++) { aU[i] = uv.getX(i); aSeg[i] = s.idx; aKind[i] = KIND[s.kind]; aFloor[i] = s.floor; }
    g.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
    g.setAttribute('aSeg', new THREE.BufferAttribute(aSeg, 1));
    g.setAttribute('aKind', new THREE.BufferAttribute(aKind, 1));
    g.setAttribute('aFloor', new THREE.BufferAttribute(aFloor, 1));
    g.deleteAttribute('uv');
    parts.push(g);
  }
  const geo = mergeGeometries(parts, false)!;
  const n = geo.attributes.position.count;
  geo.setAttribute('aTau', new THREE.BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('aTemp', new THREE.BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('aFlow', new THREE.BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('aHi', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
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

  const whole = view.mode === 'presjek' && view.section.pipes;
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
      tau0[s.idx] = t0 % 4000;
      // relativni protok za vidljivost pulsa
      let mDes = 0;
      for (const ri of s.rads) mDes += MODEL.radiators[ri].mDes;
      vis[s.idx] = s.kind === 'primS' || s.kind === 'primR' ? (st.m > 0.01 ? 0.9 : 0) : mDes > 0 ? st.m / mDes : 0;
    }
    const aU = geo.attributes.aU as THREE.BufferAttribute;
    const aSeg = geo.attributes.aSeg as THREE.BufferAttribute;
    const aTau = geo.attributes.aTau as THREE.BufferAttribute;
    const aTemp = geo.attributes.aTemp as THREE.BufferAttribute;
    const aFlow = geo.attributes.aFlow as THREE.BufferAttribute;
    for (let i = 0; i < aU.count; i++) {
      const si = aSeg.getX(i);
      const u = aU.getX(i);
      aTau.setX(i, tau0[si] + u * dur[si]);
      const g = cur.segs[si];
      aTemp.setX(i, view.pipeColor === 'brzina' ? g.v / 0.6 : view.pipeColor === 'pad' ? g.dp / Math.max(0.1, segs[si].length) / 250 : (g.t0 - 25) / 65);
      aFlow.setX(i, vis[si]);
    }
    aTau.needsUpdate = aTemp.needsUpdate = aFlow.needsUpdate = true;
  }, [cur, geo, view.pipeColor]);

  useFrame((_, dt) => {
    flowUniforms.uTime.value = (flowUniforms.uTime.value + dt) % 3600;
    flowUniforms.uSpeed.value = view.flowSpeed;
    flowUniforms.uShowFlow.value = view.flow ? 1 : 0;
    flowUniforms.uThermal.value = view.pipeColor !== 'vod' || view.mode === 'termalna' ? 1 : 0;
    const ex = view.gaps.some((g) => g > 0.4);
    const fat = view.floor === null && !sel && step === null ? (ex ? 0.06 : 0.028) : 0;
    flowUniforms.uFat.value += (fat - flowUniforms.uFat.value) * Math.min(1, dt * 4);
    flowUniforms.uSel.value = sel?.kind === 'seg' ? sel.idx : -1;
    flowUniforms.uHover.value = hoverSeg.current;
    flowUniforms.uFloor.value = view.floor === null ? -9 : view.floor;
    const ghostTarget = view.mode === 'puni' || view.mode === 'termalna' || view.mode === 'gubici' ? 1 : 0;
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
  return !!skinKind(v) || (v.floor === null && v.mode !== 'instalacija' && v.mode !== 'presjek');
};

export const segVelocity = (m: number, D: number) => m / (RHO * Math.PI * D * D * 0.25);
