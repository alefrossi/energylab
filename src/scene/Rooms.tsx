// Nivo stana: temperaturno polje u tlocrtu, prostorije (selekcija) i jednostavan namještaj.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Apartment, GEO, MODEL } from '../engine/building';
import { NX, NZ, aptField } from '../engine/field';
import { roomStates } from '../engine/rooms';
import { useSim } from '../store/useSim';
import { clipPlanes } from './clipping';
import { FloorGroup } from './FloorGroup';
import { C, roomColor } from './theme';

const tmp = new THREE.Color();

export function activeApt(): string | null {
  const s = useSim.getState().sel;
  if (!s) return null;
  if (s.kind === 'apt') return s.id;
  if (s.kind === 'room') return s.apt;
  if (s.kind === 'rad' || s.kind === 'trv') return MODEL.radiators[s.idx].aptId;
  if (s.kind === 'seg') return MODEL.segs[s.idx].aptId ?? null;
  return null;
}

const FLOORS = Array.from({ length: GEO.NF }, (_, f) => f);

export function Rooms() {
  return (
    <>
      {FLOORS.map((f) => (
        <FloorGroup key={f} f={f}>
          {MODEL.apartments.filter((a) => a.floor === f).map((a) => (
            <group key={a.id}>
              <FieldPlane a={a} />
              {a.rooms.map((_, i) => <RoomBox key={i} a={a} i={i} />)}
            </group>
          ))}
          <Furniture f={f} />
        </FloorGroup>
      ))}
    </>
  );
}

/** glatko temperaturno polje na podu stana */
function FieldPlane({ a }: { a: Apartment }) {
  const ref = useRef<THREE.Mesh>(null);
  const cur = useSim((s) => s.cur);
  const tSet = useSim((s) => s.inputs.tSet);
  const on = useSim((s) => s.view.mode === 'termalna' && s.view.thermal === 'unutra' && (s.view.floor === null || s.view.floor === a.floor));
  const tex = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(NX * NZ * 4), NX, NZ, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const geo = useMemo(() => {
    const P = (u: number, w: number) => [a.sx * (GEO.CORE + u), a.floor * GEO.FH + 0.03, a.sz * (GEO.W / 2 - w)];
    const u1 = GEO.AU - GEO.WT, w0 = GEO.WT;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...P(0.12, w0), ...P(u1, w0), ...P(u1, 5.9), ...P(0.12, 5.9)], 3));
    const U = (u: number) => u / GEO.AU, V = (w: number) => w / GEO.AW;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([U(0.12), V(w0), U(u1), V(w0), U(u1), V(5.9), U(0.12), V(5.9)], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  }, [a]);
  const mat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false });
    m.clippingPlanes = clipPlanes;
    return m;
  }, [tex]);
  useEffect(() => {
    if (!on) return;
    const T = aptField(a, roomStates(cur, tSet)[a.num - 1], a.radiators.map((r) => cur.rads[r].q), cur.te);
    const d = tex.image.data as Uint8Array;
    for (let k = 0; k < T.length; k++) {
      roomColor(T[k], tmp).convertLinearToSRGB();
      d[k * 4] = tmp.r * 255; d[k * 4 + 1] = tmp.g * 255; d[k * 4 + 2] = tmp.b * 255; d[k * 4 + 3] = 255;
    }
    tex.needsUpdate = true;
  }, [on, cur, tSet, a, tex]);
  useFrame((_, dt) => {
    mat.opacity += ((on ? 0.95 : 0) - mat.opacity) * Math.min(1, dt * 6);
    if (ref.current) ref.current.visible = mat.opacity > 0.01;
  });
  return <mesh ref={ref} geometry={geo} material={mat} raycast={() => null} />;
}

function RoomBox({ a, i }: { a: Apartment; i: number }) {
  const r = a.rooms[i];
  const ref = useRef<THREE.Mesh>(null), eref = useRef<THREE.LineSegments>(null);
  const geo = useMemo(() => {
    const u0 = r.u0 + 0.08, u1 = r.u1 - (r.u1 === GEO.AU ? GEO.WT : 0.08), w0 = r.w0 === 0 ? GEO.WT : r.w0 + 0.08, w1 = r.w1 - 0.1;
    return new THREE.BoxGeometry(u1 - u0, 2.7, w1 - w0).translate(a.sx * (GEO.CORE + (u0 + u1) / 2), a.floor * GEO.FH + 1.37, a.sz * (GEO.W / 2 - (w0 + w1) / 2));
  }, [a, r]);
  const eg = useMemo(() => new THREE.EdgesGeometry(geo), [geo]);
  const mat = useMemo(() => { const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }); m.clippingPlanes = clipPlanes; return m; }, []);
  const em = useMemo(() => { const m = new THREE.LineBasicMaterial({ color: C.sel, transparent: true, opacity: 0, depthWrite: false }); m.clippingPlanes = clipPlanes; return m; }, []);
  useFrame((_, dt) => {
    const st = useSim.getState();
    const { mode, thermal, floor } = st.view;
    const inner = mode === 'termalna' && thermal === 'unutra';
    const sel = st.sel?.kind === 'room' && st.sel.apt === a.id && st.sel.room === r.kind;
    const vis = floor === null || floor === a.floor;
    const op = !vis ? 0 : inner ? (floor === null ? 0.34 : 0.1) : sel ? 0.07 : 0;
    const k = Math.min(1, dt * 7);
    mat.opacity += (op - mat.opacity) * k;
    if (inner) roomColor(roomStates(st.cur, st.inputs.tSet)[a.num - 1][i].t, tmp); else tmp.set(C.sel);
    mat.color.lerp(tmp, k);
    em.opacity += ((sel && vis ? 0.95 : 0) - em.opacity) * k;
    if (ref.current) ref.current.visible = mat.opacity > 0.01;
    if (eref.current) eref.current.visible = em.opacity > 0.01;
  });
  return (
    <>
      <mesh ref={ref} geometry={geo} material={mat} renderOrder={1} raycast={() => null} />
      <lineSegments ref={eref} geometry={eg} material={em} raycast={() => null} />
    </>
  );
}

// [u, w, dužina po u, dubina po w, od poda, visina]
const ITEMS: number[][] = [
  [0.45, 2.9, 0.6, 2.6, 0, 0.88], [0.45, 2.9, 0.64, 2.64, 0.88, 0.04], [1.85, 2.2, 0.8, 1.2, 0.7, 0.05], [1.85, 2.2, 0.1, 0.1, 0, 0.7],
  [3.85, 1.75, 1.6, 1.0, 0.1, 0.35], [3.85, 2.45, 1.6, 0.5, 0.1, 0.45], [3.85, 2.8, 1.7, 0.08, 0, 0.95],
  [5.2, 3.4, 1.3, 0.62, 0, 0.5], [2.95, 3.6, 0.45, 0.55, 0.45, 0.4], [2.98, 4.35, 0.6, 0.38, 0, 0.42],
  [6.75, 3.9, 0.85, 2.2, 0, 0.42], [6.42, 3.9, 0.2, 2.2, 0.42, 0.38], [7.9, 5.3, 1.4, 0.85, 0, 0.42], [8.0, 3.7, 0.9, 0.6, 0.3, 0.06], [9.75, 4.9, 0.4, 1.4, 0, 0.5],
  [8.4, 1.75, 1.4, 0.85, 0.7, 0.05], [8.4, 1.75, 0.12, 0.12, 0, 0.7],
];

function Furniture({ f }: { f: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => mergeGeometries(MODEL.apartments.filter((x) => x.floor === f).flatMap((a) => ITEMS.map(([u, w, lu, lw, y, h]) =>
    new THREE.BoxGeometry(lu, h, lw).translate(a.sx * (GEO.CORE + u), f * GEO.FH + y + h / 2, a.sz * (GEO.W / 2 - w)))), false)!, [f]);
  const mat = useMemo(() => { const m = new THREE.MeshStandardMaterial({ color: '#77818C', roughness: 0.9, transparent: true, opacity: 0 }); m.clippingPlanes = clipPlanes; return m; }, []);
  useFrame((_, dt) => {
    const v = useSim.getState().view;
    const inner = v.mode === 'termalna' && v.thermal === 'unutra';
    const op = v.mode === 'puni' && v.section.on ? 1 : v.floor === f && v.mode !== 'puni' ? (v.mode === 'instalacija' ? 0.18 : inner ? 0.35 : 0.75) : 0;
    mat.opacity += (op - mat.opacity) * Math.min(1, dt * 6);
    mat.depthWrite = mat.opacity > 0.4;
    if (ref.current) ref.current.visible = mat.opacity > 0.01;
  });
  return <mesh ref={ref} geometry={geo} material={mat} raycast={() => null} />;
}
