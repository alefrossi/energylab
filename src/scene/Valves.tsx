// Ventili kao zasebni dijelovi: zaporno-balansni na dnu vertikala i termostatski na radijatorima.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MODEL } from '../engine/building';
import { useSim } from '../store/useSim';
import { riserValvePos, trvPos } from './anchor';
import { clipPlanes } from './clipping';
import { FloorGroup } from './FloorGroup';
import { activeApt } from './Rooms';
import { skinKind } from './ThermalSkin';

/** leptir-simbol ventila kao tijelo: dva konusa, vrat i točak */
function body() {
  const c1 = new THREE.CylinderGeometry(0.035, 0.085, 0.13, 20).rotateX(Math.PI / 2).translate(0, 0, 0.065);
  const c2 = new THREE.CylinderGeometry(0.085, 0.035, 0.13, 20).rotateX(Math.PI / 2).translate(0, 0, -0.065);
  return mergeGeometries([c1, c2, new THREE.CylinderGeometry(0.016, 0.016, 0.2, 10).translate(0, 0.1, 0), new THREE.TorusGeometry(0.085, 0.014, 8, 24).rotateX(Math.PI / 2).translate(0, 0.2, 0)], false)!;
}

export function Valves() {
  const riser = useMemo(body, []);
  const head = useMemo(() => mergeGeometries([new THREE.CylinderGeometry(0.03, 0.036, 0.1, 16), new THREE.CylinderGeometry(0.018, 0.018, 0.04, 12).translate(0, -0.06, 0)], false)!, []);
  return (
    <>
      {[0, 1, 2, 3].map((r) => <RiserValve key={r} r={r} geo={riser} />)}
      {[0, 1, 2, 3, 4].map((f) => (
        <FloorGroup key={f} f={f}>{MODEL.radiators.filter((r) => MODEL.aptById[r.aptId].floor === f).map((r) => <Trv key={r.idx} i={r.idx} geo={head} />)}</FloorGroup>
      ))}
    </>
  );
}

const mkMat = () => { const m = new THREE.MeshStandardMaterial({ color: '#C9CED1', roughness: 0.4, metalness: 0.35, transparent: true }); m.clippingPlanes = clipPlanes; return m; };

function RiserValve({ r, geo }: { r: number; geo: THREE.BufferGeometry }) {
  const mat = useMemo(mkMat, []);
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const s = useSim.getState(), closed = s.inputs.faults.closedRiser === r, sel = s.sel?.kind === 'rvalve' && s.sel.r === r;
    mat.color.set(closed ? '#F0524A' : '#C9CED1');
    mat.emissive.set(sel ? '#FFFFFF' : '#000000'); mat.emissiveIntensity = sel ? 0.22 : 0;
    const vis = s.view.mode !== 'puni' && !skinKind(s.view) && (s.view.floor === null || s.view.floor === -1);
    if (g.current) g.current.visible = vis;
  });
  return (
    <group ref={g} position={riserValvePos(r)}>
      <mesh geometry={geo} material={mat} userData={{ pick: 'sub' }}
        onClick={(e) => { if (e.delta > 4 || !g.current?.visible) return; e.stopPropagation(); useSim.getState().select({ kind: 'rvalve', r }); }}
        onPointerOver={(e) => { if (!g.current?.visible) return; e.stopPropagation(); useSim.getState().setHover(`Ventil vertikale ${'ABCD'[r]}`); }} onPointerOut={() => useSim.getState().setHover(null)} />
    </group>
  );
}

function Trv({ i, geo }: { i: number; geo: THREE.BufferGeometry }) {
  const mat = useMemo(mkMat, []);
  const ref = useRef<THREE.Mesh>(null);
  const pos = useMemo(() => trvPos(i), [i]);
  const apt = MODEL.radiators[i].aptId, floor = MODEL.aptById[apt].floor;
  useFrame(() => {
    const s = useSim.getState(), sel = s.sel?.kind === 'trv' && s.sel.idx === i;
    // detalj se vidi tek kad smo na nivou sprata ili stana
    if (ref.current) ref.current.visible = s.inputs.trv && s.view.floor === floor && s.view.mode !== 'puni' && (!activeApt() || activeApt() === apt);
    mat.emissive.set(sel ? '#FFFFFF' : '#000000'); mat.emissiveIntensity = sel ? 0.55 : 0;
  });
  return (
    <mesh ref={ref} geometry={geo} material={mat} position={pos} userData={{ pick: 'rad', floor }}
      onClick={(e) => { if (e.delta > 4 || !ref.current?.visible) return; e.stopPropagation(); useSim.getState().select({ kind: 'trv', idx: i }); }}
      onPointerOver={(e) => { if (!ref.current?.visible) return; e.stopPropagation(); useSim.getState().setHover('Termostatski ventil'); }} onPointerOut={() => useSim.getState().setHover(null)} />
  );
}
