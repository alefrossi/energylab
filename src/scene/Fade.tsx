import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { clipPlanes } from './clipping';
import { Pattern, patchShell, setCap } from './capShader';

export interface FadeTarget {
  op: number;
  color: string;
  emissive?: string;
  ei?: number;
  rough?: number;
  metal?: number;
  cap?: string; // boja presječene površine
}

const tmp = new THREE.Color();

/** Mesh čiji se materijal glatko prelijeva između režima prikaza. */
export function FadeMesh({
  geometry, t, pickable = false, onClick, renderOrder = 0, castShadow = false, receiveShadow = false, side = THREE.FrontSide, userData, cap = false, pattern = 0, grain = 0,
}: {
  geometry: THREE.BufferGeometry | null;
  t: FadeTarget;
  pickable?: boolean;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  renderOrder?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  side?: THREE.Side;
  userData?: Record<string, unknown>;
  cap?: boolean;
  pattern?: Pattern;
  grain?: number;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const capCol = useMemo(() => new THREE.Color(t.cap ?? t.color), []); // eslint-disable-line react-hooks/exhaustive-deps
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: t.color, roughness: t.rough ?? 0.85, metalness: t.metal ?? 0, transparent: true, opacity: t.op, side });
    m.clippingPlanes = clipPlanes;
    m.clipShadows = true;
    patchShell(m, pattern, grain, capCol);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => mat.dispose(), [mat]);
  useEffect(() => setCap(mat, cap), [mat, cap]);
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 7);
    mat.opacity += (t.op - mat.opacity) * k;
    mat.color.lerp(tmp.set(t.color), k);
    capCol.lerp(tmp.set(t.cap ?? t.color), k);
    mat.emissive.lerp(tmp.set(t.emissive ?? '#000000'), k);
    mat.emissiveIntensity = t.ei ?? 1;
    mat.roughness = t.rough ?? 0.85;
    mat.metalness = t.metal ?? 0;
    const opaque = mat.opacity > 0.985;
    if (mat.transparent === opaque) { mat.transparent = !opaque; mat.needsUpdate = true; }
    mat.depthWrite = mat.opacity > 0.5;
    if (ref.current) ref.current.visible = mat.opacity > 0.004;
  });
  if (!geometry) return null;
  return (
    <mesh
      ref={ref}
      geometry={geometry}
      material={mat}
      renderOrder={renderOrder}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      userData={userData}
      raycast={pickable ? THREE.Mesh.prototype.raycast : () => null}
      onClick={onClick}
    />
  );
}

export function FadeLines({ geometry, op, color }: { geometry: THREE.BufferGeometry | null; op: number; color: string }) {
  const ref = useRef<THREE.LineSegments>(null);
  const mat = useMemo(() => {
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false });
    m.clippingPlanes = clipPlanes;
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 7);
    mat.opacity += (op - mat.opacity) * k;
    mat.color.lerp(tmp.set(color), k);
    if (ref.current) ref.current.visible = mat.opacity > 0.004;
  });
  if (!geometry) return null;
  return <lineSegments ref={ref} geometry={geometry} material={mat} raycast={() => null} renderOrder={1} />;
}
