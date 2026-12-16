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
import { ThermalSkin, skinKind } from './ThermalSkin';
import { Rooms } from './Rooms';
import { FlowParticles } from './FlowParticles';
import { HighlightLayer } from './Highlight';
import { offs, stepOffs } from './explode';
import { Valves } from './Valves';
import { LeaderDriver } from './Leader';
import { cutPlane, sectionPlane } from './clipping';
import { C } from './theme';

function ClipDriver() {
  useFrame((_, dt) => {
    const v = useSim.getState().view;
    stepOffs(v.gaps, Math.min(dt, 0.05));
    const top = GEO.NF * GEO.FH + 3 + offs[5];
    const targetCut = v.cut >= 0.999 ? 1000 : GEO.BASE + v.cut * (top - GEO.BASE);
    const k = Math.min(1, dt * 6);
    cutPlane.constant += (targetCut - cutPlane.constant) * (Math.abs(targetCut - cutPlane.constant) > 200 ? 1 : k);
    const sec = v.section, sg = sec.flip ? 1 : -1;
    sectionPlane.normal.set(sec.axis === 'x' ? sg : 0, sec.axis === 'y' ? sg : 0, sec.axis === 'z' ? sg : 0);
    const targetSec = sec.on ? -sg * sec.pos : 1000;
    sectionPlane.constant += (targetSec - sectionPlane.constant) * (Math.abs(targetSec - sectionPlane.constant) > 200 ? 1 : k);
  });
  return null;
}

function Ground() {
  const mode = useSim((s) => (skinKind(s.view) ? 'koza' : s.view.mode));
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#34393D', roughness: 1, transparent: true }), []);
  useFrame((_, dt) => {
    const t = mode === 'puni' || mode === 'koza' ? 1 : 0;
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
        <meshStandardMaterial color="#2A2E31" roughness={1} transparent opacity={mode === 'puni' || mode === 'koza' ? 0.8 : 0.15} depthWrite={false} />
      </mesh>
      <Grid
        position={[0, GEO.GROUND, 0]}
        args={[200, 200]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#363B3F"
        sectionSize={6}
        sectionThickness={0.9}
        sectionColor="#454B50"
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
          <lineBasicMaterial color="#596066" transparent opacity={0.5} />
        </lineSegments>
      ))}
    </group>
  );
}

/** obris pomične ravni presjeka */
function SectionFrame() {
  const { section, gaps } = useSim((s) => s.view);
  const geo = useMemo(() => {
    const H = 19 + gaps.reduce((a, b) => a + b, 0);
    const b = section.axis === 'z' ? new THREE.PlaneGeometry(28, H) : section.axis === 'x' ? new THREE.PlaneGeometry(16, H).rotateY(Math.PI / 2) : new THREE.PlaneGeometry(28, 16).rotateX(-Math.PI / 2);
    if (section.axis !== 'y') b.translate(0, H / 2 - 2.8, 0);
    return new THREE.EdgesGeometry(b);
  }, [section.axis, gaps]);
  if (!section.on) return null;
  const at = (k: string) => (section.axis === k ? section.pos : 0);
  return <lineSegments geometry={geo} position={[at('x'), at('y'), at('z')]} raycast={() => null}><lineBasicMaterial color={C.sel} transparent opacity={0.7} toneMapped={false} /></lineSegments>;
}

/** blagi vertikalni prelaz pozadine: zgrada dobija volumen, crtež ostaje čitljiv */
let bgTex: THREE.CanvasTexture | null = null;
function backdrop() {
  if (bgTex) return bgTex;
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#24282B'); g.addColorStop(0.55, '#3A4045'); g.addColorStop(1, '#2A2E31');
  x.fillStyle = g; x.fillRect(0, 0, 4, 512);
  bgTex = new THREE.CanvasTexture(c); bgTex.colorSpace = THREE.SRGBColorSpace;
  return bgTex;
}

export function Viewport() {
  const lab = useSim((s) => s.lab);
  const select = useSim((s) => s.select);
  return (
    <Canvas
      shadows
      frameloop={lab ? 'never' : 'always'}
      dpr={[1, 2]}
      gl={{ antialias: false, localClippingEnabled: true, powerPreference: 'high-performance' } as THREE.WebGLRendererParameters & { localClippingEnabled: boolean }}
      camera={{ position: [36, 21, 34], fov: 32, near: 0.1, far: 600 }}
      onCreated={({ gl }) => { gl.localClippingEnabled = true; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.0; }}
      onPointerMissed={(e) => { if (e.type === 'click') select(null, false); }}
    >
      <primitive attach="background" object={backdrop()} />
      <fog attach="fog" args={['#32373B', 110, 260]} />
      <ambientLight intensity={0.4} />
      <hemisphereLight args={['#BFD3E6', '#3A3833', 0.55]} />
      <directionalLight
        position={[28, 40, 22]}
        intensity={2.3}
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
      <Rooms />
      <ThermalSkin />
      <FlowParticles />
      <HighlightLayer />
      <SectionFrame />
      <PipeNetwork />
      <Radiators />
      <Substation />
      <Valves />
      <LeaderDriver />
      <Labels />
      <CameraRig />
      <EffectComposer multisampling={4} enableNormalPass={false}>
        <Bloom mipmapBlur intensity={0.5} luminanceThreshold={0.9} luminanceSmoothing={0.2} radius={0.7} />
        <Vignette offset={0.35} darkness={0.35} eskil={false} />
      </EffectComposer>
    </Canvas>
  );
}
