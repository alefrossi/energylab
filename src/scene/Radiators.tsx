import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MODEL } from '../engine/building';
import { useSim } from '../store/useSim';
import { clipPlanes } from './clipping';
import { C, waterColor } from './theme';
import { FloorGroup } from './FloorGroup';
import { activeApt } from './Rooms';
import { blocked } from './PipeNetwork';
import { skinKind } from './ThermalSkin';

/** Pločasti radijator tip 22: dvije profilisane ploče, konvektor između njih, rešetka i bočni poklopci. Dužina 1 m, skalira se po x. */
function radiatorGeometry() {
  const g: THREE.BufferGeometry[] = [];
  const b = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z).toNonIndexed();
  // profil ploče: zaobljeni vertikalni kanali, kao kod presovanog lima
  const channels = 14, S = 8;
  const plate = (z: number, dir: number) => {
    const sh = new THREE.PlaneGeometry(0.985, 0.53, channels * S, 6), p = sh.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) / 0.985 + 0.5) * channels, w = u - Math.floor(u), v = Math.abs(p.getY(i)) / 0.265;
      const ch = Math.pow(Math.sin(Math.PI * w), 0.6) * (1 - Math.pow(v, 10));
      p.setZ(i, ch * 0.011);
    }
    if (dir < 0) sh.rotateY(Math.PI);
    sh.computeVertexNormals();
    return sh.translate(0, 0, z).toNonIndexed();
  };
  g.push(plate(0.034, 1), plate(-0.034, -1));
  g.push(b(0.985, 0.55, 0.012, 0, 0, 0.026), b(0.985, 0.55, 0.012, 0, 0, -0.026));
  for (let i = 0; i < 26; i++) g.push(b(0.004, 0.44, 0.036, -0.48 + (i * 0.96) / 25, 0, 0)); // konvektor
  for (let i = 0; i < 34; i++) g.push(b(0.012, 0.008, 0.07, -0.485 + (i * 0.97) / 33, 0.281, 0)); // rešetka
  g.push(b(1, 0.01, 0.008, 0, 0.281, 0.038), b(1, 0.01, 0.008, 0, 0.281, -0.038));
  g.push(b(0.01, 0.57, 0.084, -0.5, 0, 0), b(0.01, 0.57, 0.084, 0.5, 0, 0));
  g.push(b(0.03, 0.05, 0.05, -0.35, -0.2, -0.06), b(0.03, 0.05, 0.05, 0.35, -0.2, -0.06));
  return mergeGeometries(g, false)!;
}

export function Radiators() {
  const geo = useMemo(radiatorGeometry, []);
  return (
    <group>
      {[0, 1, 2, 3, 4].map((f) => <FloorGroup key={f} f={f}>{MODEL.radiators.filter((r) => MODEL.aptById[r.aptId].floor === f).map((r) => <Rad key={r.idx} idx={r.idx} geo={geo} />)}</FloorGroup>)}
    </group>
  );
}

const tmp = new THREE.Color(), tmp2 = new THREE.Color();

function Rad({ idx, geo }: { idx: number; geo: THREE.BufferGeometry }) {
  const r = MODEL.radiators[idx];
  const apt = MODEL.aptById[r.aptId];
  const mesh = useRef<THREE.Mesh>(null);
  const sel = useRef<THREE.LineSegments>(null);
  const grad = useMemo(() => ({ value: new THREE.Color('#cccccc') }), []);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#cccccc', roughness: 0.42, metalness: 0.15, transparent: true });
    m.clippingPlanes = clipPlanes;
    // boja po visini: gore ulazna, dolje izlazna temperatura vode iz simulacije
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uBot = grad;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = smoothstep(-0.27, 0.27, position.y);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;\nuniform vec3 uBot;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(uBot, diffuseColor.rgb, vH);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;');
    };
    m.customProgramCacheKey = () => 'radiator-grad';
    m.emissive.set('#ffffff');
    return m;
  }, [grad]);
  const selMat = useMemo(() => new THREE.LineBasicMaterial({ color: C.sel, toneMapped: false }), []);
  const selGeo = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), []);

  const rotY = r.along === 'x' ? (apt.sz === 1 ? Math.PI : 0) : -apt.sx * (Math.PI / 2);

  useFrame((_, dt) => {
    const st = useSim.getState();
    const rs = st.cur.rads[idx];
    const k = Math.min(1, dt * 5);
    // hladan radijator (bez protoka) je cijeli na svojoj srednjoj temperaturi
    const run = rs.m > 1e-5;
    mat.color.lerp(waterColor(run ? rs.tIn : rs.tMean, tmp), k);
    grad.value.lerp(waterColor(run ? rs.tOut : rs.tMean, tmp2), k);
    mat.emissiveIntensity = 0.12 + 0.38 * Math.min(1, Math.max(0, (rs.tMean - 28) / 50));
    const focus = st.view.floor;
    let op = (st.view.mode === 'puni' && !st.view.section.on) || skinKind(st.view) ? 0.25 : 1;
    if (focus !== null && focus !== apt.floor) op = 0;
    const act = activeApt();
    if (act && act !== r.aptId) op *= 0.35;
    mat.opacity += (op - mat.opacity) * k;
    mat.depthWrite = mat.opacity > 0.5;
    if (mesh.current) mesh.current.visible = mat.opacity > 0.01;
    const isSel = st.sel?.kind === 'rad' && st.sel.idx === idx;
    if (sel.current) sel.current.visible = isSel;
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4 || blocked()) return;
    const st = useSim.getState();
    if (st.view.floor !== null && st.view.floor !== apt.floor) return;
    e.stopPropagation();
    st.select({ kind: 'rad', idx });
  };

  return (
    <group position={r.pos} rotation={[0, rotY, 0]}>
      <mesh
        ref={mesh}
        geometry={geo}
        material={mat}
        scale={[r.length, 1, 1]}
        userData={{ pick: 'rad', floor: apt.floor }}
        onClick={onClick}
        onPointerOver={(e) => { e.stopPropagation(); useSim.getState().setHover(`${r.id} · ${r.label}`); }}
        onPointerOut={() => useSim.getState().setHover(null)}
      />
      <lineSegments ref={sel} geometry={selGeo} scale={[r.length + 0.08, 0.68, 0.16]} material={selMat} visible={false} raycast={() => null} />
    </group>
  );
}
