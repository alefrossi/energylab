import { ReactNode, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { offs } from './explode';

/** Grupa koja prati vertikalni pomak etaže (0..4) ili krova (5). */
export function FloorGroup({ f, children }: { f: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => { if (ref.current) ref.current.position.y = offs[f]; });
  return <group ref={ref}>{children}</group>;
}
