import { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, Grid } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { useSim } from '../store/useSim';
import { GEO } from '../engine/building';
import { BuildingShell } from './BuildingShell';
import { PipeNetwork } from './PipeNetwork';
import { Radiators } from './Radiators';
import { Apartments } from './Apartments';
import { Substation } from './Substation';
import { CameraRig } from './CameraRig';
import { Labels } from './Labels';
import { cutPlane, sectionPlane } from './clipping';
import { C } from './theme';

function ClipDriver() {
  useFrame((_, dt) => {
    const v = useSim.getState().view;
    const top = GEO.NF * GEO.FH + 3;
    const targetCut = v.cut >= 0.999 ? 1000 : GEO.BASE + v.cut * (top - GEO.BASE);
    const k = Math.min(1, dt * 6);
    cutPlane.constant += (targetCut - cutPlane.constant) * (Math.abs(targetCut - cutPlane.constant) > 200 ? 1 : k);
    const targetSec = v.mode === 'presjek' ? 2.2 : 1000;
    sectionPlane.constant += (targetSec - sectionPlane.constant) * (Math.abs(targetSec - sectionPlane.constant) > 200 ? 1 : k);
  });
  return null;
}

function Ground() {
  const mode = useSim((s) => s.view.mode);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0D0F12', roughness: 1, transparent: true }), []);
  useFrame((_, dt) => {
    const t = mode === 'puni' || mode === 'gubici' ? 1 : mode === 'presjek' ? 0.9 : 0.0;
    mat.opacity += (t - mat.opacity) * Math.min(1, dt * 5);
    mat.depthWrite = mat.opacity > 0.5;
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, GEO.GROUND - 0.01, 0]} material={mat} receiveShadow raycast={() => null}>
        <planeGeometry args={[400, 400]} />
      </mesh>
      {/* staze i parking – kontekst naselja */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, GEO.GROUND + 0.005, -11]} raycast={() => null}>
        <planeGeometry args={[60, 5]} />
        <meshStandardMaterial color="#14171B" roughness={1} />
      </mesh>
      <Grid
        position={[0, GEO.GROUND, 0]}
        args={[200, 200]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#161A1F"
        sectionSize={6}
        sectionThickness={0.9}
        sectionColor="#232931"
        fadeDistance={110}
        fadeStrength={1.6}
        infiniteGrid
      />
    </group>
  );
}

/** susjedne zgrade naselja – samo obrisi (budući nivo "naselje") */
function Neighbours() {
  const blocks: [number, number, number, number, number][] = [
    [-42, 18, 24, 12, 18], [40, -6, 12, 30, 15], [-8, -40, 30, 12, 12], [44, 34, 20, 12, 21], [-44, -26, 14, 14, 9],
  ];
  return (
    <group>
      {blocks.map(([x, z, w, d, h], i) => (
        <lineSegments key={i} position={[x, GEO.GROUND + h / 2, z]} raycast={() => null}>
          <edgesGeometry args={[new THREE.BoxGeometry(w, h, d)]} />
          <lineBasicMaterial color="#2A3139" transparent opacity={0.55} />
        </lineSegments>
      ))}
    </group>
  );
}

export function Viewport() {
  const select = useSim((s) => s.select);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: false, localClippingEnabled: true, powerPreference: 'high-performance' } as THREE.WebGLRendererParameters & { localClippingEnabled: boolean }}
      camera={{ position: [36, 21, 34], fov: 32, near: 0.1, far: 600 }}
      onCreated={({ gl }) => { gl.localClippingEnabled = true; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.0; }}
      onPointerMissed={(e) => { if (e.type === 'click') select(null, false); }}
    >
      <color attach="background" args={[C.bg]} />
      <fog attach="fog" args={[C.bg, 90, 220]} />
      <ambientLight intensity={0.25} />
      <hemisphereLight args={['#BFD3E6', '#1A1510', 0.35]} />
      <directionalLight
        position={[28, 40, 22]}
        intensity={1.6}
        color="#FFF1DC"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-30, 18, -20]} intensity={0.35} color="#9EC3FF" />
      <Suspense fallback={null}>
        <Environment resolution={128} frames={1}>
          <Lightformer intensity={1.2} position={[0, 10, -10]} scale={[30, 8, 1]} color="#DCE6F0" />
          <Lightformer intensity={0.6} position={[-12, 4, 10]} scale={[10, 10, 1]} color="#F2C79A" />
          <Lightformer intensity={0.4} position={[12, 2, 6]} rotation-y={-Math.PI / 2} scale={[10, 4, 1]} color="#9DB8D6" />
        </Environment>
      </Suspense>
      <ClipDriver />
      <Ground />
      <Neighbours />
      <BuildingShell />
      <Apartments />
      <PipeNetwork />
      <Radiators />
      <Substation />
      <Labels />
      <CameraRig />
      <EffectComposer multisampling={4} enableNormalPass={false}>
        <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.78} luminanceSmoothing={0.2} radius={0.7} />
        <Vignette offset={0.28} darkness={0.62} eskil={false} />
      </EffectComposer>
    </Canvas>
  );
}
