import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { MODEL } from '../engine/building';
import { useSim } from '../store/useSim';
import { clipPlanes } from './clipping';
import { C } from './theme';
import { FloorGroup } from './FloorGroup';
import { activeApt } from './Rooms';
import { blocked, segOnFloor } from './PipeNetwork';
import { skinKind } from './ThermalSkin';
import { offs } from './explode';

const PRIORITY = new Set(['seg', 'rad', 'sub']);
const tmp = new THREE.Color();
const hoverFloor = { f: -9 };

/** Volumeni stanova: termalna mapa, selekcija, hover. */
export function Apartments() {
  return (
    <group>
      {[0, 1, 2, 3, 4].map((f) => <FloorGroup key={f} f={f}>{MODEL.apartments.filter((a) => a.floor === f).map((a) => <AptVolume key={a.id} id={a.id} />)}</FloorGroup>)}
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
    const m = new THREE.LineBasicMaterial({ color: C.sel, transparent: true, opacity: 0, depthWrite: false });
    m.clippingPlanes = clipPlanes;
    return m;
  }, []);
  const hovered = useRef(false);

  useFrame((_, dt) => {
    const st = useSim.getState();
    const mode = st.view.mode;
    const isSel = (st.sel?.kind === 'apt' && st.sel.id === id) || (st.sel?.kind !== 'apt' && activeApt() === id);
    const focus = st.view.floor;
    const visibleFloor = focus === null || focus === a.floor;
    let op = 0;
    if (isSel && mode !== 'puni') op = Math.max(op, 0.02);
    // na nivou zgrade hover označava cijeli sprat, na nivou sprata stan
    if ((focus === null ? hoverFloor.f === a.floor : hovered.current && !isSel) && mode !== 'puni' && !skinKind(st.view)) op = Math.max(op, 0.08);
    if (!visibleFloor) op *= 0.1;
    const k = Math.min(1, dt * 7);
    mat.opacity += (op - mat.opacity) * k;
    mat.color.lerp(tmp.set(C.sel), k);
    emat.opacity += ((isSel && mode !== 'puni' ? 0.95 : 0) - emat.opacity) * k;
    if (ref.current) ref.current.visible = true;
    if (edgeRef.current) edgeRef.current.visible = emat.opacity > 0.01;
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return;
    const st = useSim.getState();
    if ((st.view.mode === 'puni' && !st.view.section.on) || skinKind(st.view)) return;
    if (blocked()) { e.stopPropagation(); st.goFloor(a.floor); return; }
    if (st.view.floor !== null && st.view.floor !== a.floor) return;
    // specifičniji objekat (radijator, cijev, podstanica) ima prednost
    if (e.intersections.some((i) => {
      const u = i.object.userData ?? {};
      if (!PRIORITY.has(u.pick)) return false;
      if (u.pick === 'rad') return st.view.floor === null || u.floor === st.view.floor;
      if (u.pick === 'seg') return !!i.face && segOnFloor(((i.object as THREE.Mesh).geometry.attributes.aSeg as THREE.BufferAttribute).getX(i.face.a));
      return st.view.floor === null || st.view.floor === -1;
    })) return;
    e.stopPropagation();
    if (activeApt() === id) {
      // unutar stana: prostorija ispod kursora (presjek zraka i ravni poda)
      const t = (a.floor * 3 + offs[a.floor] + 0.4 - e.ray.origin.y) / e.ray.direction.y;
      const p = e.ray.at(t, new THREE.Vector3());
      const u = a.sx * p.x - 1.6, w = 6 - a.sz * p.z;
      const r = a.rooms.find((q) => u >= q.u0 && u <= q.u1 && w >= q.w0 && w <= q.w1);
      if (r) { st.select({ kind: 'room', apt: id, room: r.kind }); return; }
    }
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
          hovered.current = true; hoverFloor.f = a.floor;
          st.setHover(blocked() ? `Sprat E${a.floor + 1} · klik za ulaz` : `Stan ${a.num} · ${a.orient} · E${a.floor + 1}`);
        }}
        onPointerOut={() => { hovered.current = false; hoverFloor.f = -9; useSim.getState().setHover(null); }}
      />
      <lineSegments ref={edgeRef} geometry={egeo} material={emat} raycast={() => null} />
    </group>
  );
}
