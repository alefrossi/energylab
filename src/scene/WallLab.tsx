// Laboratorija zida: stvarni sastav zida iz editora kao stepenasti 3D uzorak 1,6 × 1,5 m.
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Html, Lightformer, OrbitControls } from '@react-three/drei';
import { useSim } from '../store/useSim';
import { Layer, matById } from '../engine/materials';
import { profile } from '../engine/envelope';
import { waterColor } from './theme';

const W = 1.6, HT = 1.5, MIN = 0.013;
const texCache = new Map<string, THREE.Texture>();

function hash(n: number) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

function texture(l: Layer): THREE.Texture {
  const hit = texCache.get(l.matId);
  if (hit) return hit;
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S; // 0,5 × 0,5 m
  const x = c.getContext('2d')!;
  x.fillStyle = l.color; x.fillRect(0, 0, S, S);
  const dot = (n: number, r0: number, r1: number, a: number) => {
    for (let i = 0; i < n; i++) {
      x.fillStyle = hash(i + 3) > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      x.beginPath(); x.arc(hash(i) * S, hash(i * 1.7 + 9) * S, r0 + hash(i * 2.3) * (r1 - r0), 0, 7); x.fill();
    }
  };
  if (l.matId.startsWith('brick')) {
    x.fillStyle = '#B9B3A8'; x.fillRect(0, 0, S, S); dot(1500, 0.5, 1.5, 0.08);
    const bh = S / 7, bw = S / 2;
    for (let r = 0; r < 7; r++) for (let k = -1; k < 3; k++) {
      const h = hash(r * 9 + (k + 2) % 2 * 4 + (r % 2) * 31);
      x.fillStyle = `rgb(${150 + h * 45},${68 + h * 26},${44 + h * 18})`;
      const bx = k * bw + (r % 2 ? bw / 2 : 0) + 5, by = r * bh + 5;
      x.fillRect(bx, by, bw - 10, bh - 10);
      x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(bx, by + bh - 17, bw - 10, 7);
      x.fillStyle = 'rgba(255,220,190,.12)'; x.fillRect(bx, by, bw - 10, 5);
    }
    dot(900, 0.5, 2, 0.08);
  } else if (l.matId.startsWith('mw') || l.matId === 'cell') {
    x.lineWidth = 1.4;
    for (let i = 0; i < 4200; i++) {
      x.strokeStyle = hash(i) > 0.5 ? 'rgba(255,240,190,.22)' : 'rgba(70,45,0,.2)';
      const px = hash(i * 1.3) * S, py = hash(i * 2.1) * S, a = hash(i * 3.7) * 0.9 - 0.45;
      x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 14, py + a * 24, px + 30, py + a * 12); x.stroke();
    }
  } else if (l.matId === 'eps' || l.matId === 'eps_g' || l.matId === 'xps') {
    x.strokeStyle = l.matId === 'eps_g' ? 'rgba(0,0,0,.28)' : 'rgba(90,100,110,.2)';
    for (let r = 0; r < 34; r++) for (let k = 0; k < 34; k++) { x.beginPath(); x.arc(k * 15.5 + (r % 2) * 7 + hash(r * 40 + k) * 4, r * 15.5 + hash(k * 40 + r) * 4, 7.5, 0, 7); x.stroke(); }
  } else if (l.matId === 'basecoat') {
    dot(2500, 0.4, 1.4, 0.07);
    x.strokeStyle = '#4FB57B'; x.lineWidth = 2.4;
    for (let k = 0; k <= S; k += 16) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, S); x.moveTo(0, k); x.lineTo(S, k); x.stroke(); }
  } else if (l.matId === 'adhesive') {
    for (let k = 0; k < S; k += 12) { x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, k, S, 5); x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(0, k + 5, S, 2); }
    dot(1200, 0.5, 1.6, 0.08);
  } else dot(9000, 0.5, l.matId === 'topcoat' ? 2.6 : 1.8, 0.07);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(l.matId, t);
  return t;
}

/** stepenasti isječak: svaki vanjski sloj počinje dalje udesno i ima kosi gornji rub */
function shapeGeo(i: number, n: number) {
  const x0 = -W / 2 + (i / Math.max(1, n)) * W * 0.8, top = HT - i * 0.035, ch = i === 0 ? 0 : 0.3;
  const s = new THREE.Shape();
  s.moveTo(x0, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, top); s.lineTo(Math.min(W / 2 - 0.02, x0 + ch * 0.75), top); s.lineTo(x0, top - ch); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
}

function LayerMesh({ l, i, n, z, d, sel, heat, onPick }: { l: Layer; i: number; n: number; z: number; d: number; sel: boolean; heat: string | null; onPick: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const geo = useMemo(() => shapeGeo(i, n), [i, n]);
  const edge = useMemo(() => new THREE.EdgesGeometry(geo, 20), [geo]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.92, transparent: true, opacity: 0 }), []);
  const st = useRef({ z: z + (l.isNew ? 0.9 : 0), d: 0.002 });
  const tint = useMemo(() => new THREE.Color(), []);
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 5);
    st.current.z += (z - st.current.z) * k;
    st.current.d += (d - st.current.d) * k;
    mat.opacity += (1 - mat.opacity) * k;
    const map = heat ? null : texture(l);
    if (mat.map !== map) { mat.map = map; mat.needsUpdate = true; }
    mat.color.lerp(tint.set(heat ?? '#ffffff'), k);
    mat.emissive.set(sel ? '#F2A93B' : '#000000');
    mat.emissiveIntensity = 0.16;
    if (ref.current) { ref.current.position.z = st.current.z; ref.current.scale.z = Math.max(0.001, st.current.d); }
  });
  const ins = matById(l.matId).kind === 'insulation' && l.isNew;
  return (
    <>
      <group ref={ref}>
        <mesh geometry={geo} material={mat} castShadow receiveShadow onClick={(e) => { if (e.delta > 4) return; e.stopPropagation(); onPick(); }} />
        <lineSegments geometry={edge}><lineBasicMaterial color={sel ? '#F2A93B' : '#0A0B0D'} transparent opacity={sel ? 1 : 0.5} /></lineSegments>
      </group>
      {ins && [[0.32, 0.28], [0.32, 0.95], [0.62, 0.6]].map(([x, y], k) => (
        <mesh key={k} position={[-W / 2 + (i / n) * W * 0.8 + x * 0.42, y, z + d + 0.004]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.032, 0.032, 0.008, 24]} /><meshStandardMaterial color="#E9ECEF" roughness={0.5} />
        </mesh>
      ))}
    </>
  );
}

/** čestice toplote na presjeku zida: broj ∝ toplotnom toku q = U·ΔT, boja = temperatura na toj dubini */
function HeatFlow({ zs, T, ratio }: { zs: number[]; T: number[]; ratio: number }) {
  const N = 150;
  const ref = useRef<THREE.InstancedMesh>(null);
  const ph = useRef(0);
  const o = useMemo(() => new THREE.Object3D(), []), c = useMemo(() => new THREE.Color(), []);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    ph.current += dt * 0.16;
    const a = zs[0] - 0.22, b = zs[zs.length - 1] + 0.3, act = Math.max(4, Math.round(N * Math.min(1, ratio)));
    for (let i = 0; i < N; i++) {
      const p = (hash(i + 1) + ph.current) % 1, z = a + (b - a) * p;
      let k = 1;
      while (k < zs.length - 1 && z > zs[k]) k++;
      const f = Math.min(1, Math.max(0, (z - zs[k - 1]) / Math.max(1e-4, zs[k] - zs[k - 1])));
      o.position.set(W / 2 + 0.035 + hash(i * 3) * 0.02, 0.08 + hash(i * 7) * (HT - 0.45), z);
      o.scale.setScalar(i < act ? 0.011 * Math.sin(Math.PI * p) + 0.004 : 0);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, waterColor(25 + ((T[k - 1] + (T[k] - T[k - 1]) * f + 15) / 37) * 65, c).multiplyScalar(1.5));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}><sphereGeometry args={[1, 8, 8]} /><meshBasicMaterial toneMapped={false} /></instancedMesh>;
}

export function WallLab({ pick, setPick, explode, heat, ratio }: { pick: string | null; setPick: (u: string | null) => void; explode: number; heat: boolean; ratio: number }) {
  const a = useSim((s) => (s.view.before ? s.base.envelope.wall : s.inputs.envelope.wall));
  const te = useSim((s) => s.cur.te), tSet = useSim((s) => s.inputs.tSet);
  const pr = profile(a, tSet, te);
  let z = 0;
  const pos = a.layers.map((l, i) => { const d = Math.max(MIN, l.d); const p = { l, z: z + i * explode * 0.17, d }; z += d; return p; });
  const mid = (pos[pos.length - 1].z + pos[pos.length - 1].d) / 2;
  const zs = [pos[0].z, ...pos.map((p) => p.z + p.d)];
  const col = (i: number) => '#' + waterColor(25 + (((pr.points[i].T + pr.points[i + 1].T) / 2 + 15) / 37) * 65).getHexString();
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: [2.3, 1.3, 3.6], fov: 34, near: 0.05, far: 60 }} onPointerMissed={() => setPick(null)}>
      <color attach="background" args={['#0D0F12']} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[2.4, 4, 4]} intensity={2.1} color="#FFF1DC" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={2.5} shadow-camera-bottom={-1} shadow-bias={-0.0006} />
      <directionalLight position={[-3, 2, 1]} intensity={0.5} color="#9EC3FF" />
      <Environment resolution={64} frames={1}><Lightformer intensity={1.2} position={[0, 4, 4]} scale={[8, 3, 1]} /><Lightformer intensity={0.5} position={[-4, 1, 2]} scale={[3, 3, 1]} color="#BFD3E6" /></Environment>
      <group position={[0, -HT / 2, -mid]}>
        {pos.map((p, i) => (
          <LayerMesh key={p.l.uid} l={p.l} i={i} n={pos.length} z={p.z} d={p.d} sel={pick === p.l.uid} heat={heat ? col(i) : null} onPick={() => setPick(pick === p.l.uid ? null : p.l.uid)} />
        ))}
        {pos.map((p, i) => (
          <Html key={p.l.uid} position={[W / 2, HT - 0.5 - i * (0.95 / pos.length), p.z + p.d / 2]} zIndexRange={[5, 0]}>
            <button onPointerDown={stop} onPointerUp={stop} onClick={(e) => { e.stopPropagation(); setPick(p.l.uid); }} className={`el-leader ${pick === p.l.uid ? 'is-active' : ''}`}><i />{p.l.name} <b>{p.l.d >= 0.01 ? `${+(p.l.d * 100).toFixed(1)} cm`.replace('.', ',') : `${Math.round(p.l.d * 1000)} mm`}</b></button>
          </Html>
        ))}
        <HeatFlow zs={zs} T={pr.points.map((p) => p.T)} ratio={ratio} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, mid]} receiveShadow><circleGeometry args={[2.6, 64]} /><meshStandardMaterial color="#14171B" roughness={1} /></mesh>
      </group>
      <OrbitControls makeDefault enableDamping minDistance={1.2} maxDistance={7} maxPolarAngle={1.62} target={[0.55, -0.02, 0]} />
    </Canvas>
  );
}
