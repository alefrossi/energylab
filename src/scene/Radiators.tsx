import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MODEL } from '../engine/building';
import { useSim } from '../store/useSim';
import { clipPlanes } from './clipping';
import { C, waterColor } from './theme';
import { FloorGroup } from './FloorGroup';
import { activeApt } from './Rooms';
import { blocked } from './PipeNetwork';
import { skinKind } from './ThermalSkin';

/** Pločasti radijator tip 22 – jedinična dužina 1 m, skalira se po x */
function radiatorGeometry() {
  const g: THREE.BufferGeometry[] = [];
  const b = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
  g.push(b(1, 0.56, 0.016, 0, 0, 0.028));
  g.push(b(1, 0.56, 0.016, 0, 0, -0.028));
  const ribs = 28;
  for (let i = 0; i < ribs; i++) {
    const x = -0.5 + (i + 0.5) / ribs;
    g.push(b(0.014, 0.53, 0.01, x, 0, 0.041));
  }
  g.push(b(1, 0.012, 0.07, 0, 0.285, 0));
  g.push(b(0.012, 0.58, 0.075, -0.5, 0, 0), b(0.012, 0.58, 0.075, 0.5, 0, 0));
  // konzole
  g.push(b(0.03, 0.05, 0.06, -0.35, -0.2, -0.05), b(0.03, 0.05, 0.06, 0.35, -0.2, -0.05));
  return mergeGeometries(g, false)!;
}

export function Radiators() {
  const geo = useMemo(radiatorGeometry, []);
  return (
    <group>
      {[0, 1, 2, 3, 4].map((f) => <FloorGroup key={f} f={f}>{MODEL.radiators.filter((r) => MODEL.aptById[r.aptId].floor === f).map((r) => <Rad key={r.idx} idx={r.idx} geo={geo} />)}</FloorGroup>)}
    </group>
  );
}

const tmp = new THREE.Color();

function Rad({ idx, geo }: { idx: number; geo: THREE.BufferGeometry }) {
  const r = MODEL.radiators[idx];
  const apt = MODEL.aptById[r.aptId];
  const mesh = useRef<THREE.Mesh>(null);
  const sel = useRef<THREE.LineSegments>(null);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#cccccc', roughness: 0.42, metalness: 0.15, transparent: true });
    m.clippingPlanes = clipPlanes;
    return m;
  }, []);
  const selMat = useMemo(() => new THREE.LineBasicMaterial({ color: C.sel, toneMapped: false }), []);
  const selGeo = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), []);

  const rotY = r.along === 'x' ? (apt.sz === 1 ? Math.PI : 0) : -apt.sx * (Math.PI / 2);

  useFrame((_, dt) => {
    const st = useSim.getState();
    const rs = st.cur.rads[idx];
    const k = Math.min(1, dt * 5);
    waterColor(rs.tMean, tmp);
    mat.color.lerp(tmp, k);
    mat.emissive.lerp(tmp, k);
    mat.emissiveIntensity = 0.1 + 0.55 * Math.min(1, Math.max(0, (rs.tMean - 28) / 50));
    const focus = st.view.floor;
    let op = (st.view.mode === 'puni' && !st.view.section.on) || skinKind(st.view) ? 0.25 : 1;
    if (focus !== null && focus !== apt.floor) op = focus > apt.floor ? 0.1 : 0;
    const act = activeApt();
    if (act && act !== r.aptId) op *= 0.2;
    mat.opacity += (op - mat.opacity) * k;
    mat.depthWrite = mat.opacity > 0.5;
    const isSel = st.sel?.kind === 'rad' && st.sel.idx === idx;
    if (sel.current) sel.current.visible = isSel;
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4 || blocked()) return;
    const st = useSim.getState();
    if (st.view.floor !== null && st.view.floor !== apt.floor) return;
    e.stopPropagation();
    st.select({ kind: 'rad', idx });
  };

  return (
    <group position={r.pos} rotation={[0, rotY, 0]}>
      <mesh
        ref={mesh}
        geometry={geo}
        material={mat}
        scale={[r.length, 1, 1]}
        userData={{ pick: 'rad', floor: apt.floor }}
        onClick={onClick}
        onPointerOver={(e) => { e.stopPropagation(); useSim.getState().setHover(`${r.id} · ${r.label}`); }}
        onPointerOut={() => useSim.getState().setHover(null)}
      />
      <lineSegments ref={sel} geometry={selGeo} scale={[r.length + 0.08, 0.68, 0.16]} material={selMat} visible={false} raycast={() => null} />
    </group>
  );
}
