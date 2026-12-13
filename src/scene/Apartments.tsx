import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { MODEL } from '../engine/building';
import { useSim } from '../store/useSim';
import { clipPlanes } from './clipping';
import { C, roomColor } from './theme';

const PRIORITY = new Set(['seg', 'rad', 'sub']);
const tmp = new THREE.Color();

/** Volumeni stanova: termalna mapa, selekcija, hover. */
export function Apartments() {
  return (
    <group>
      {MODEL.apartments.map((a) => <AptVolume key={a.id} id={a.id} />)}
    </group>
  );
}

function AptVolume({ id }: { id: string }) {
  const a = MODEL.aptById[id];
  const ref = useRef<THREE.Mesh>(null);
  const edgeRef = useRef<THREE.LineSegments>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(a.size[0] - 0.36, 2.72, a.size[2] - 0.36), [a]);
  const egeo = useMemo(() => new THREE.EdgesGeometry(geo), [geo]);
  const mat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    m.clippingPlanes = clipPlanes;
    return m;
  }, []);
  const emat = useMemo(() => {
    const m = new THREE.LineBasicMaterial({ color: C.amber, transparent: true, opacity: 0, depthWrite: false });
    m.clippingPlanes = clipPlanes;
    return m;
  }, []);
  const hovered = useRef(false);

  useFrame((_, dt) => {
    const st = useSim.getState();
    const ti = st.cur.apts[a.num - 1].ti;
    const mode = st.view.mode;
    const isSel = (st.sel?.kind === 'apt' && st.sel.id === id) || (st.sel?.kind === 'rad' && MODEL.radiators[st.sel.idx].aptId === id);
    const focus = st.view.floor;
    const visibleFloor = focus === null || focus === a.floor;
    let op = 0;
    if (mode === 'termalna') op = 0.36;
    if (isSel && mode !== 'puni') op = Math.max(op, mode === 'termalna' ? 0.5 : 0.035);
    if (hovered.current && mode !== 'puni' && mode !== 'gubici') op = Math.max(op, 0.08);
    if (!visibleFloor) op *= 0.1;
    const k = Math.min(1, dt * 7);
    mat.opacity += (op - mat.opacity) * k;
    mat.color.lerp(mode === 'termalna' ? roomColor(ti, tmp) : tmp.set(C.amber), k);
    emat.opacity += ((isSel && mode !== 'puni' ? 0.95 : 0) - emat.opacity) * k;
    if (ref.current) ref.current.visible = true;
    if (edgeRef.current) edgeRef.current.visible = emat.opacity > 0.01;
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return;
    const st = useSim.getState();
    if (st.view.mode === 'puni' || st.view.mode === 'gubici') return;
    if (st.view.floor !== null && st.view.floor !== a.floor) return;
    // specifičniji objekat (radijator, cijev, podstanica) ima prednost
    if (e.intersections.some((i) => PRIORITY.has(i.object.userData?.pick))) return;
    e.stopPropagation();
    st.select({ kind: 'apt', id });
  };

  return (
    <group position={[a.center[0], a.floor * 3 + 1.38, a.center[2]]}>
      <mesh
        ref={ref}
        geometry={geo}
        material={mat}
        renderOrder={1}
        userData={{ pick: 'apt' }}
        onClick={onClick}
        onPointerOver={(e) => {
          const st = useSim.getState();
          if (st.view.mode === 'puni' || (st.view.floor !== null && st.view.floor !== a.floor)) return;
          e.stopPropagation();
          hovered.current = true;
          st.setHover(`Stan ${a.num} · ${a.orient} · E${a.floor + 1}`);
        }}
        onPointerOut={() => { hovered.current = false; useSim.getState().setHover(null); }}
      />
      <lineSegments ref={edgeRef} geometry={egeo} material={emat} raycast={() => null} />
    </group>
  );
}
