import { Suspense, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, Grid, PerformanceMonitor } from '@react-three/drei';
import { EffectComposer, Bloom, N8AO, Vignette } from '@react-three/postprocessing';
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
import { capU } from './capShader';
import { Site } from './Site';
import { useCompact } from '../ui/useCompact';
import { C } from './theme';

const SIDE_N: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]]; // vanjske normale J, S, I, Z (x, z)
const OFF = 1000, dir = new THREE.Vector3();

/** ravan kreće od ruba zgrade i spušta se do cilja; `OFF` znači bez reza */
function glide(now: number, target: number, edge: number, k: number) {
  if (target === OFF) return now > 200 ? OFF : now > edge - 0.05 ? OFF : now + (edge + 0.5 - now) * k;
  const from = now > 200 ? edge : now;
  return from + (target - from) * k;
}

function ClipDriver() {
  useFrame(({ camera }, dt) => {
    const v = useSim.getState().view;
    stepOffs(v.gaps, Math.min(dt, 0.05));
    const top = GEO.NF * GEO.FH + 3 + offs[5], k = Math.min(1, dt * 6);
    // nivo sprata: otvorena maketa presječena iznad radijatora i razvoda (+1,30 m od poda)
    const model = v.floor !== null && !skinKind(v) && v.mode !== 'zicani' && v.mode !== 'puni';
    const base = !model ? 0 : v.floor! < 0 ? GEO.BASE : v.floor! * GEO.FH + offs[v.floor!];
    const target = model ? (v.floor! < 0 ? -0.3 : base + 1.3) : v.cut >= 0.999 ? OFF : GEO.BASE + v.cut * (top - GEO.BASE);
    cutPlane.constant = glide(cutPlane.constant, target, top, k);
    const sec = v.section, sg = sec.flip ? 1 : -1;
    sectionPlane.normal.set(sec.axis === 'x' ? sg : 0, sec.axis === 'y' ? sg : 0, sec.axis === 'z' ? sg : 0);
    sectionPlane.constant = glide(sectionPlane.constant, sec.on ? -sg * sec.pos : OFF, sec.axis === 'x' ? 13 : sec.axis === 'y' ? top : 8, k);
    capU.uCutY.value = cutPlane.constant;
    capU.uSec.value.set(sectionPlane.normal.x, sectionPlane.normal.y, sectionPlane.normal.z, sectionPlane.constant);
    // zidovi prema kameri spuštaju se na trag u podu, da radijatori ostanu vidljivi
    camera.getWorldDirection(dir);
    const flat = Math.hypot(dir.x, dir.z) || 1, S = capU.uSide.value;
    SIDE_N.forEach(([nx, nz], i) => {
      const near = model && -(dir.x * nx + dir.z * nz) / flat > 0.25;
      const want = near ? base + 0.1 : OFF, cur = S.getComponent(i);
      S.setComponent(i, want === OFF ? (cur > cutPlane.constant ? OFF : cur + (cutPlane.constant + 0.2 - cur) * k) : Math.min(cur, cutPlane.constant) + (want - Math.min(cur, cutPlane.constant)) * k);
    });
  });
  return null;
}

/** mreža tla za providne prikaze, 1 m i 6 m */
function Ground() {
  const on = useSim((s) => !s.journey && s.view.mode !== 'puni' && s.view.floor === null && !skinKind(s.view));
  // iz podruma se mreža vidi s ruba, kao crte preko opreme, pa se tada ne crta
  const g = useRef<THREE.Group>(null);
  useFrame(({ camera }) => { if (g.current) g.current.visible = camera.position.y > GEO.GROUND + 4; });
  if (!on) return null;
  return <group ref={g}><Grid position={[0, GEO.GROUND - 0.02, 0]} args={[200, 200]} cellSize={1} cellThickness={0.4} cellColor="#2B3337" sectionSize={6} sectionThickness={0.7} sectionColor="#3A444A" fadeDistance={80} fadeStrength={2.2} infiniteGrid /></group>;
}

/**
 * Svjetlo. U punom prikazu sunce stoji tamo gdje jeste u izabranom satu (Sarajevo, 43,85° N, zimska deklinacija −15°),
 * a noću ostaje samo slaba hladna svjetlost. U ostalim prikazima svjetlo je stalno, da boje podataka ostanu iste.
 */
function Lights({ map }: { map: number }) {
  const sun = useRef<THREE.DirectionalLight>(null), hemi = useRef<THREE.HemisphereLight>(null), fill = useRef<THREE.DirectionalLight>(null);
  const t = useMemo(() => ({ p: new THREE.Vector3(), c: new THREE.Color() }), []);
  useFrame((_, dt) => {
    if (!sun.current || !hemi.current || !fill.current) return;
    const s = useSim.getState(), k = Math.min(1, dt * 4), real = s.view.mode === 'puni' && s.view.floor === null;
    let I = 2.2, H = 0.75;
    t.p.set(22, 36, 24); t.c.set('#FFF4E4');
    if (real) {
      const h = ((s.hour - 12) * Math.PI) / 12, la = 0.7653, de = -0.2618;
      const el = Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(h);
      const east = -Math.cos(de) * Math.sin(h), south = Math.cos(h) * Math.cos(de) * Math.sin(la) - Math.sin(de) * Math.cos(la);
      const day = THREE.MathUtils.smoothstep(el, -0.08, 0.2), low = 1 - THREE.MathUtils.smoothstep(el, 0.05, 0.45);
      // noću „mjesec“ sa juga, da se fasada i dalje čita
      if (el > -0.03) t.p.set(east, Math.max(0.12, el), south).multiplyScalar(48); else t.p.set(14, 34, 30);
      I = el > -0.03 ? 0.5 + 2.5 * day : 0.5; H = 0.5 + 0.55 * day;
      if (el > -0.03) t.c.set('#FFF6E9').lerp(new THREE.Color('#FFC08A'), low * 0.45); else t.c.set('#8FB2DE');
    }
    sun.current.position.lerp(t.p, k); sun.current.color.lerp(t.c, k);
    sun.current.intensity += (I - sun.current.intensity) * k;
    hemi.current.intensity += (H - hemi.current.intensity) * k;
  });
  return (
    <>
      <ambientLight intensity={0.28} />
      <hemisphereLight ref={hemi} args={['#CFE0F0', '#4A463F', 0.75]} />
      <directionalLight ref={sun} position={[22, 36, 24]} intensity={2.2} castShadow shadow-mapSize={[map, map]} shadow-camera-left={-26} shadow-camera-right={26} shadow-camera-top={26} shadow-camera-bottom={-26} shadow-camera-far={120} shadow-bias={-0.0003} shadow-normalBias={0.03} shadow-radius={3} />
      <directionalLight ref={fill} position={[-26, 16, -18]} intensity={0.55} color="#A9C8EE" />
    </>
  );
}

/** javlja kompasu smjer kamere, bez React osvježavanja */
function Heading() {
  useFrame(({ camera }) => {
    const el = document.getElementById('compass-dial');
    if (!el) return;
    camera.getWorldDirection(dir);
    el.setAttribute('transform', `rotate(${(Math.atan2(dir.x, -dir.z) * -180) / Math.PI})`);
  });
  return null;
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
  g.addColorStop(0, '#171B1E'); g.addColorStop(0.5, '#2A3237'); g.addColorStop(1, '#1B2023');
  x.fillStyle = g; x.fillRect(0, 0, 4, 512);
  bgTex = new THREE.CanvasTexture(c); bgTex.colorSpace = THREE.SRGBColorSpace;
  return bgTex;
}

/** javlja da je prva slika nacrtana (priprema šejdera traje nekoliko sekundi) */
function FirstFrame({ done }: { done: () => void }) {
  const n = useRef(0);
  useFrame(() => { if (++n.current === 3) done(); });
  return null;
}

export function Viewport() {
  const [ready, setReady] = useState(false);
  const lab = useSim((s) => s.lab), select = useSim((s) => s.select), compact = useCompact();
  // zasjenjenje uglova radi samo tamo gdje postoje pune površine
  const solid = useSim((s) => (s.view.mode === 'puni' || s.view.floor !== null) && s.view.mode !== 'zicani' && !skinKind(s.view));
  // kvalitet prati mjerenu brzinu crtanja: 2 = puno, 1 = bez zasjenjenja uglova, 0 = i niža rezolucija
  const [q, setQ] = useState(compact ? 1 : 2);
  return (<>
    {!ready && <div role="status" className="absolute inset-0 grid place-items-center text-ink-2 pointer-events-none z-[5]">Priprema 3D modela</div>}
    <Canvas
      shadows="soft"
      frameloop={lab ? 'never' : 'always'}
      dpr={q === 0 ? 1 : [1, compact ? 1.5 : 2]}
      gl={{ antialias: false, localClippingEnabled: true, powerPreference: 'high-performance' } as THREE.WebGLRendererParameters & { localClippingEnabled: boolean }}
      camera={{ position: [36, 21, 34], fov: 32, near: 0.2, far: 400 }}
      onCreated={({ gl }) => { gl.localClippingEnabled = true; }}
      onPointerMissed={(e) => { if (e.type === 'click') select(null, false); }}
    >
      <PerformanceMonitor bounds={() => [38, 57]} flipflops={3} onDecline={() => setQ((x) => Math.max(0, x - 1))} onIncline={() => setQ((x) => Math.min(compact ? 1 : 2, x + 1))} onFallback={() => setQ(0)} />
      <primitive attach="background" object={backdrop()} />
      <Lights map={compact ? 1024 : 2048} />
      <Suspense fallback={null}>
        <Environment resolution={128} frames={1}>
          <Lightformer intensity={1.6} position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[24, 24, 1]} color="#E8EEF4" />
          <Lightformer intensity={1.1} position={[0, 6, -12]} scale={[30, 6, 1]} color="#DCE6F0" />
          <Lightformer intensity={0.6} position={[-12, 4, 10]} scale={[10, 10, 1]} color="#F2C79A" />
          <Lightformer intensity={0.5} position={[12, 2, 6]} rotation-y={-Math.PI / 2} scale={[10, 4, 1]} color="#9DB8D6" />
        </Environment>
      </Suspense>
      <FirstFrame done={() => setReady(true)} />
      <ClipDriver />
      <Heading />
      <Ground />
      <Site />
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
      <EffectComposer key={q === 2 && solid ? 'ao' : 'x'} multisampling={compact || q === 0 ? 2 : 4} enableNormalPass={false}>
        {q === 2 && solid ? <N8AO aoRadius={1.1} distanceFalloff={0.6} intensity={2.4} quality="performance" aoSamples={8} denoiseSamples={4} halfRes color="#0E1418" /> : <></>}
        <Bloom mipmapBlur intensity={0.28} luminanceThreshold={1} luminanceSmoothing={0.15} radius={0.6} />
        <Vignette offset={0.35} darkness={0.35} eskil={false} />
      </EffectComposer>
    </Canvas>
  </>);
}
