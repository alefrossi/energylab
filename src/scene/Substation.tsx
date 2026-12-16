import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { MODEL } from '../engine/building';
import { useSim } from '../store/useSim';
import { clipPlanes } from './clipping';
import { C } from './theme';

/** Toplotna podstanica: pločasti izmjenjivač, pumpa, ekspanzioni sud, regulator, Kamstrup mjerač. */
export function Substation() {
  const [px, , pz] = MODEL.substation.pos;
  const B = -2.6;
  const group = useRef<THREE.Group>(null);
  const mats = useMemo(() => {
    const mk = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.55, ...extra });
      m.clippingPlanes = clipPlanes;
      return m;
    };
    return {
      steel: mk('#9AA3AD'),
      dark: mk('#2B3036', { metalness: 0.3 }),
      pump: mk('#2F6FB5', { metalness: 0.3 }),
      red: mk('#C8372D', { metalness: 0.2 }),
      cab: mk('#D9D6CF', { metalness: 0.1, roughness: 0.7 }),
      screen: mk('#0B0F12', { emissive: new THREE.Color(C.amber), emissiveIntensity: 1.2, metalness: 0 }),
      meter: mk('#E8E6E0', { metalness: 0.05, roughness: 0.6 }),
      meterScreen: mk('#0D1A12', { emissive: new THREE.Color('#62E39A'), emissiveIntensity: 1.1, metalness: 0 }),
      skid: mk('#3B4048', { metalness: 0.4 }),
    };
  }, []);
  const outline = useRef<THREE.LineSegments>(null);

  useFrame(() => {
    const st = useSim.getState();
    if (outline.current) outline.current.visible = st.sel?.kind === 'substation';
    const pulse = 0.9 + 0.3 * Math.sin(performance.now() / 380);
    mats.screen.emissiveIntensity = pulse;
    const hasCrit = st.alarms.some((a) => a.target?.kind === 'substation');
    mats.screen.emissive.set(hasCrit ? C.crit : C.amber);
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return;
    e.stopPropagation();
    useSim.getState().select({ kind: 'substation' });
  };
  const plates = Array.from({ length: 16 }, (_, i) => i);

  return (
    <group
      ref={group}
      onClick={onClick}
      onPointerOver={(e) => { e.stopPropagation(); useSim.getState().setHover('Toplotna podstanica · izmjenjivač, pumpa, MULTICAL 403'); }}
      onPointerOut={() => useSim.getState().setHover(null)}
      userData={{ pick: 'sub' }}
    >
      {/* postolje */}
      <mesh material={mats.skid} position={[px, B + 0.05, pz]} userData={{ pick: 'sub' }}>
        <boxGeometry args={[3.0, 0.1, 1.5]} />
      </mesh>
      {/* pločasti izmjenjivač */}
      <group position={[px - 0.3, B + 0.65, pz - 0.15]}>
        <mesh material={mats.dark} position={[-0.32, 0, 0]} userData={{ pick: 'sub' }}><boxGeometry args={[0.06, 1.0, 0.62]} /></mesh>
        <mesh material={mats.dark} position={[0.32, 0, 0]} userData={{ pick: 'sub' }}><boxGeometry args={[0.06, 1.0, 0.62]} /></mesh>
        {plates.map((i) => (
          <mesh key={i} material={mats.steel} position={[-0.27 + i * 0.036, 0, 0]} userData={{ pick: 'sub' }}><boxGeometry args={[0.022, 0.92, 0.56]} /></mesh>
        ))}
        {[[-0.18, 0.38], [0.18, 0.38], [-0.18, -0.38], [0.18, -0.38]].map(([y, z], i) => (
          <mesh key={i} material={mats.steel} position={[-0.38, y, z * 0.5]} rotation={[0, 0, Math.PI / 2]} userData={{ pick: 'sub' }}><cylinderGeometry args={[0.05, 0.05, 0.12, 16]} /></mesh>
        ))}
      </group>
      {/* cirkulaciona pumpa */}
      <group position={[0.35, -1.55, -2.6]}
        onClick={(e) => { if (e.delta > 4) return; e.stopPropagation(); useSim.getState().select({ kind: 'pump' }); }}
        onPointerOver={(e) => { e.stopPropagation(); useSim.getState().setHover('Cirkulaciona pumpa'); }} onPointerOut={() => useSim.getState().setHover(null)}>
        <mesh material={mats.pump} userData={{ pick: 'sub' }}><cylinderGeometry args={[0.12, 0.12, 0.22, 24]} /></mesh>
        <mesh material={mats.dark} position={[0.18, 0, 0]} rotation={[0, 0, Math.PI / 2]} userData={{ pick: 'sub' }}><cylinderGeometry args={[0.09, 0.09, 0.2, 24]} /></mesh>
        <mesh material={mats.screen} position={[0.29, 0, 0]} rotation={[0, 0, Math.PI / 2]} userData={{ pick: 'sub' }}><cylinderGeometry args={[0.05, 0.05, 0.02, 24]} /></mesh>
      </group>
      {/* ekspanzioni sud */}
      <group position={[px + 1.15, B + 0.55, pz + 0.2]}>
        <mesh material={mats.red} userData={{ pick: 'sub' }}><capsuleGeometry args={[0.2, 0.45, 8, 20]} /></mesh>
      </group>
      {/* regulator / ormar */}
      <group position={[px - 1.15, B + 0.95, pz - 0.55]}>
        <mesh material={mats.cab} userData={{ pick: 'sub' }}><boxGeometry args={[0.55, 0.75, 0.22]} /></mesh>
        <mesh material={mats.screen} position={[0, 0.12, 0.115]} userData={{ pick: 'sub' }}><boxGeometry args={[0.32, 0.18, 0.01]} /></mesh>
      </group>
      {/* Kamstrup MULTICAL 403 na povratu */}
      <group position={[-0.35, -1.45, -2.45]}>
        <mesh material={mats.meter} userData={{ pick: 'sub' }}><boxGeometry args={[0.16, 0.2, 0.07]} /></mesh>
        <mesh material={mats.meterScreen} position={[0, 0.04, 0.036]} userData={{ pick: 'sub' }}><boxGeometry args={[0.1, 0.04, 0.005]} /></mesh>
      </group>
      {/* veze primar → izmjenjivač */}
      <mesh material={mats.red} position={[0.55, -2.15, -3.25]} userData={{ pick: 'sub' }}><sphereGeometry args={[0.06, 12, 12]} /></mesh>
      <mesh material={mats.pump} position={[-0.55, -2.15, -3.25]} userData={{ pick: 'sub' }}><sphereGeometry args={[0.06, 12, 12]} /></mesh>
      <lineSegments ref={outline} position={[px, B + 0.7, pz]} visible={false} raycast={() => null}>
        <edgesGeometry args={[new THREE.BoxGeometry(3.2, 1.5, 1.7)]} /><lineBasicMaterial color={C.sel} toneMapped={false} />
      </lineSegments>
    </group>
  );
}
