// Označavanje dijela zgrade o kojem asistent govori (fasada, krov, svi zidovi, prozori).
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GEO } from '../engine/building';
import { useSim, Highlight as H } from '../store/useSim';
import { floorOpenings } from './shellGeometry';
import { C } from './theme';

const { L, W, FH, NF } = GEO;
const O = 0.32;
const T = NF * FH;
const side = (s: string) => (s === 'J' || s === 'S'
  ? new THREE.BoxGeometry(L, T, 0.02).translate(0, T / 2, (s === 'J' ? 1 : -1) * (W / 2 + O))
  : new THREE.BoxGeometry(0.02, T, W).translate((s === 'I' ? 1 : -1) * (L / 2 + O), T / 2, 0));

function planes(h: H): THREE.BufferGeometry[] {
  if (!h) return [];
  if (h.kind === 'side') return [side(h.side)];
  if (h.kind === 'walls') return ['J', 'S', 'I', 'Z'].map(side);
  if (h.kind === 'roof') return [new THREE.BoxGeometry(L, 0.02, W).translate(0, T + 0.9, 0)];
  return Array.from({ length: NF }, (_, f) => floorOpenings(f)).flat().map((o) => {
    const w = o.a1 - o.a0 + 0.1, hh = o.y1 - o.y0 + 0.1, c = (o.a0 + o.a1) / 2, y = (o.y0 + o.y1) / 2;
    return o.face === 'z' ? new THREE.BoxGeometry(w, hh, 0.02).translate(c, y, o.s * (W / 2 + O)) : new THREE.BoxGeometry(0.02, hh, w).translate(o.s * (L / 2 + O), y, c);
  });
}

export function HighlightLayer() {
  const h = useSim((s) => s.highlight);
  const gs = useMemo(() => planes(h).map((g) => ({ g, e: new THREE.EdgesGeometry(g) })), [h]);
  const m = useMemo(() => new THREE.MeshBasicMaterial({ color: C.amber, transparent: true, depthWrite: false, toneMapped: false }), []);
  const l = useMemo(() => new THREE.LineBasicMaterial({ color: C.amber, transparent: true, toneMapped: false }), []);
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current += dt;
    const p = 0.5 + 0.5 * Math.sin(t.current * 3.2);
    m.opacity = 0.03 + 0.1 * p; l.opacity = 0.55 + 0.45 * p;
  });
  return (
    <group>
      {gs.map(({ g, e }, i) => (
        <group key={i}>
          <mesh geometry={g} material={m} raycast={() => null} renderOrder={6} />
          <lineSegments geometry={e} material={l} raycast={() => null} renderOrder={7} />
        </group>
      ))}
    </group>
  );
}
