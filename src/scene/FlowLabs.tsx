// Laboratorija cijevi i izmjenjivača. Kretanje slijedi analitičke profile, ovo nije CFD.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { counterflow, velocityProfile } from '../engine/profiles';
import { thermoRamp, waterColor } from './theme';

const rnd = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function Lights() {
  return (
    <>
      <color attach="background" args={['#0D0F12']} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[3, 5, 4]} intensity={1.8} color="#FFF1DC" />
      <directionalLight position={[-4, 1, -2]} intensity={0.5} color="#9EC3FF" />
      <Environment resolution={64} frames={1}><Lightformer intensity={2} position={[0, 4, 3]} scale={[10, 2, 1]} /><Lightformer intensity={0.7} position={[-5, 0, 2]} scale={[2, 5, 1]} color="#BFD3E6" /></Environment>
    </>
  );
}

const L = 4.2, R = 0.8, RO = 0.93;

/** presječena cijev: čestice vode po profilu brzine */
function Pipe({ v, Re, lambda, T, D, slow }: { v: number; Re: number; lambda: number; T: number; D: number; slow: number }) {
  const N = 900;
  const ref = useRef<THREE.InstancedMesh>(null);
  const p = useMemo(() => velocityProfile(Re, lambda), [Re, lambda]);
  const seeds = useMemo(() => Array.from({ length: N }, (_, i) => ({ r: Math.sqrt(rnd(i)) * 0.975, a: rnd(i * 3.1) * Math.PI * 2, x: rnd(i * 5.7) * L, w: rnd(i * 9.3) * 6.28 })), []);
  const o = useMemo(() => new THREE.Object3D(), []), c = useMemo(() => new THREE.Color(), []);
  const t = useRef(0);
  // razmjera: unutrašnji prečnik cijevi = 2R jedinica
  const scale = (2 * R) / D;
  useFrame((_, dt0) => {
    const m = ref.current;
    if (!m) return;
    const dt = Math.min(dt0, 0.05);
    t.current += dt;
    for (let i = 0; i < N; i++) {
      const s = seeds[i], u = Re < 1 ? 0 : p.u(s.r) * v;
      s.x = (s.x + (u * scale * dt) / slow) % L;
      // blago poprečno treperenje u turbulentnom režimu (ilustrativno)
      const j = Re > 2300 ? 0.018 * Math.sin(t.current * 5 + s.w) : 0;
      const rr = Math.min(0.97, s.r + j) * R;
      const y = Math.cos(s.a) * rr, z = Math.sin(s.a) * rr;
      o.position.set(s.x - L / 2, y, z);
      o.rotation.set(0, 0, 0);
      // dužina traga ∝ lokalnoj brzini
      o.scale.set(0.025 + (Re < 1 ? 0 : (p.u(s.r) / p.max) * 0.17), 0.011, 0.011);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, thermoRamp(Re < 1 ? 0 : (p.u(s.r) / p.max) * 0.92, c).multiplyScalar(1.25));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  const shell = useMemo(() => {
    // omotač bez gornje-prednje četvrtine
    const s = new THREE.Shape();
    const a0 = THREE.MathUtils.degToRad(100), a1 = THREE.MathUtils.degToRad(360 - 25);
    s.absarc(0, 0, RO, a0, a1, false); s.absarc(0, 0, R, a1, a0, true); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false, curveSegments: 64 }).translate(0, 0, -L / 2).rotateY(-Math.PI / 2);
  }, []);
  const w = useMemo(() => '#' + waterColor(T).getHexString(), [T]);
  const ring = (x: number) => Array.from({ length: 9 }, (_, i) => { const y = -0.96 + i * 0.24; return { y: y * R, l: Re < 1 ? 0.02 : (p.u(Math.abs(y)) / p.max) * 0.95, x }; });
  return (
    <group>
      <mesh geometry={shell}><meshStandardMaterial color="#8E979F" metalness={0.75} roughness={0.34} side={THREE.DoubleSide} /></mesh>
      <mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[R * 0.995, R * 0.995, L, 64, 1, true]} /><meshStandardMaterial color={w} transparent opacity={0.13} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}><sphereGeometry args={[1, 8, 6]} /><meshBasicMaterial toneMapped={false} /></instancedMesh>
      {/* vektori brzine u osi cijevi */}
      {ring(L / 2 - 0.1).map((a, i) => (
        <group key={i} position={[a.x, a.y, 0]}>
          <mesh position={[a.l / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.012, 0.012, a.l, 8]} /><meshBasicMaterial color="#F2A93B" toneMapped={false} /></mesh>
          <mesh position={[a.l + 0.04, 0, 0]} rotation={[0, 0, -Math.PI / 2]}><coneGeometry args={[0.035, 0.1, 12]} /><meshBasicMaterial color="#F2A93B" toneMapped={false} /></mesh>
        </group>
      ))}
    </group>
  );
}

export function PipeLab(props: { v: number; Re: number; lambda: number; T: number; D: number; slow: number }) {
  return (
    <Canvas dpr={[1, 2]} camera={{ position: [3.1, 3.0, 7.0], fov: 34 }}>
      <Lights />
      <Pipe {...props} />
      <OrbitControls makeDefault enableDamping minDistance={2} maxDistance={12} target={[0.9, 0, 0]} />
    </Canvas>
  );
}

// ---------------- pločasti izmjenjivač ----------------
const CH = 8, PW = 1.15, PH = 2.5;

function Plates({ hIn, hOut, cIn, cOut, vh, vc, gap }: { hIn: number; hOut: number; cIn: number; cOut: number; vh: number; vc: number; gap: number }) {
  const N = 1400;
  const ref = useRef<THREE.InstancedMesh>(null);
  const cf = useMemo(() => counterflow(hIn, hOut, cIn, cOut), [hIn, hOut, cIn, cOut]);
  const o = useMemo(() => new THREE.Object3D(), []), c = useMemo(() => new THREE.Color(), []);
  const s = useMemo(() => Array.from({ length: N }, (_, i) => ({ ch: i % CH, z: rnd(i * 2.3) - 0.5, p: rnd(i * 4.9), off: rnd(i * 8.1) - 0.5 })), []);
  const vmax = Math.max(vh, vc, 1e-6);
  useFrame((_, dt0) => {
    const m = ref.current;
    if (!m) return;
    const dt = Math.min(dt0, 0.05);
    for (let i = 0; i < N; i++) {
      const q = s[i], hot = q.ch % 2 === 0;
      q.p = (q.p + dt * 0.3 * ((hot ? vh : vc) / vmax)) % 1;
      // primar teče odozgo nadolje, sekundar odozdo nagore (protivstrujno); rebra ploča vode tok cik-cak
      const y = hot ? PH / 2 - q.p * PH : -PH / 2 + q.p * PH;
      const x = hot ? q.p : 1 - q.p;
      const zig = Math.abs(((q.p * 9 + 0.25) % 1) - 0.5) * 0.14 - 0.035;
      o.position.set((q.ch - (CH - 1) / 2) * gap + q.off * gap * 0.3, y, THREE.MathUtils.clamp(q.z * PW * 0.9 + zig, -PW / 2, PW / 2));
      o.scale.set(0.011, 0.045, 0.011);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, waterColor(hot ? cf.hot(x) : cf.cold(x), c).multiplyScalar(1.35));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  const plate = useMemo(() => {
    // riblja kost: naborana ploča
    const g = new THREE.PlaneGeometry(PW, PH, 60, 130), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin((y + Math.abs(x) * 0.9) * 38) * 0.018); }
    g.computeVertexNormals();
    return g.rotateY(Math.PI / 2);
  }, []);
  const half = (CH / 2) * gap;
  const port = (x: number, y: number, z: number, col: string) => (
    <mesh position={[x, y, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.11, 0.11, 0.5, 32]} /><meshStandardMaterial color={col} metalness={0.3} roughness={0.4} emissive={col} emissiveIntensity={0.25} /></mesh>
  );
  const hx = (T: number) => '#' + waterColor(T).getHexString();
  return (
    <group>
      {Array.from({ length: CH + 1 }, (_, i) => (
        <mesh key={i} geometry={plate} position={[(i - CH / 2) * gap, 0, 0]}><meshStandardMaterial color="#AEB8C2" metalness={0.8} roughness={0.28} side={THREE.DoubleSide} transparent opacity={0.3} depthWrite={false} /></mesh>
      ))}
      <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}><sphereGeometry args={[1, 8, 6]} /><meshBasicMaterial toneMapped={false} /></instancedMesh>
      {[-1, 1].map((k) => <mesh key={k} position={[k * (half + 0.09), 0, 0]}><boxGeometry args={[0.07, PH + 0.3, PW + 0.2]} /><meshStandardMaterial color="#2F5E93" roughness={0.5} metalness={0.2} transparent opacity={k < 0 ? 1 : 0.25} /></mesh>)}
      {port(-half - 0.35, PH / 2 - 0.15, 0.35, hx(hIn))}
      {port(-half - 0.35, -PH / 2 + 0.15, 0.35, hx(hOut))}
      {port(-half - 0.35, -PH / 2 + 0.15, -0.35, hx(cIn))}
      {port(-half - 0.35, PH / 2 - 0.15, -0.35, hx(cOut))}
    </group>
  );
}

export function HxLab(props: { hIn: number; hOut: number; cIn: number; cOut: number; vh: number; vc: number; gap: number }) {
  return (
    <Canvas dpr={[1, 2]} camera={{ position: [3.4, 1.7, 5.2], fov: 34 }}>
      <Lights />
      <Plates {...props} />
      <OrbitControls makeDefault enableDamping minDistance={2} maxDistance={14} target={[0.45, 0, 0]} />
    </Canvas>
  );
}
