// Toplotna podstanica: pločasti izmjenjivač, pumpa, ekspanzioni sud, regulator, Kamstrup mjerač i mjerna mjesta.
// Sve što se kreće ili svijetli čita stanje simulacije; ništa se ne animira samo od sebe.
import { ReactNode, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MODEL, V3 } from '../engine/building';
import { RHO } from '../engine/constants';
import { useSim } from '../store/useSim';
import { clipPlanes } from './clipping';
import { C } from './theme';
import { skinKind } from './ThermalSkin';

const B = -2.6;
const n1 = (v: number) => v.toFixed(1).replace('.', ',');

/** mjerna mjesta; iste oznake kao u prostoru Nadzor */
export const SENSORS: { id: string; name: string; at: V3; dir: V3 }[] = [
  { id: 'T1', name: 'Polaz mreže Toplana', at: [0.55, -2.07, -4.3], dir: [0, 1, 0] },
  { id: 'T2', name: 'Povrat mreže Toplana', at: [-0.55, -2.07, -4.3], dir: [0, 1, 0] },
  { id: 'T3', name: 'Polaz zgrade', at: [0.41, -0.85, -2.6], dir: [1, 0, 0] },
  { id: 'T4', name: 'Povrat zgrade', at: [-0.41, -1.1, -2.6], dir: [-1, 0, 0] },
  { id: 'T5', name: 'Vanjski osjetnik', at: [2.3, 3.4, -6.02], dir: [0, 0, -1] },
];

/** ekran uređaja s vrijednostima iz simulacije */
function useScreen(w: number, h: number) {
  return useMemo(() => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const draw = (bg: string, rows: [string, string, string][]) => {
      const x = c.getContext('2d')!;
      x.fillStyle = bg; x.fillRect(0, 0, w, h);
      const lh = h / rows.length;
      rows.forEach(([k, v, col], i) => {
        x.fillStyle = col; x.textBaseline = 'middle';
        x.font = `500 ${lh * 0.46}px "Barlow Semi Condensed", sans-serif`; x.textAlign = 'left'; x.fillText(k, w * 0.05, lh * (i + 0.52));
        x.font = `600 ${lh * 0.66}px "Barlow Semi Condensed", sans-serif`; x.textAlign = 'right'; x.fillText(v, w * 0.95, lh * (i + 0.52));
      });
      t.needsUpdate = true;
    };
    return { t, draw };
  }, [w, h]);
}

const box = (sx: number, sy: number, sz: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
const cyl = (r: number, l: number, axis: 'x' | 'y' | 'z', x = 0, y = 0, z = 0, r2 = r, n = 28) => {
  const g = new THREE.CylinderGeometry(r2, r, l, n);
  if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2);
  return g.translate(x, y, z);
};
const join = (g: THREE.BufferGeometry[]) => mergeGeometries(g, false)!;

/** izmjenjivač: paket valovitih ploča stegnut između dvije čelične ploče, četiri priključka */
const HX: V3 = [0, -2.07, -2.98];
function hxGeometry() {
  const plates: THREE.BufferGeometry[] = [], n = 26, D = 0.2;
  for (let i = 0; i < n; i++) plates.push(box(0.5, 0.82, 0.0045, 0, 0, -D / 2 + ((i + 0.5) / n) * D));
  const gasket: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) gasket.push(box(0.47, 0.79, 0.004, 0, 0, -D / 2 + ((i + 0.5) / n) * D + 0.0038));
  const frame = [box(0.58, 0.96, 0.035, 0, 0, 0.118), box(0.58, 0.96, 0.035, 0, 0, -0.118), box(0.05, 0.03, 0.34, 0, 0.465, 0), box(0.05, 0.03, 0.34, 0, -0.465, 0)];
  const bolts: THREE.BufferGeometry[] = [];
  for (const x of [-0.265, 0.265]) for (const y of [-0.36, -0.12, 0.12, 0.36]) {
    bolts.push(cyl(0.009, 0.36, 'z', x, y, 0, 0.009, 10));
    for (const z of [0.145, -0.145]) bolts.push(cyl(0.02, 0.018, 'z', x, y, z, 0.02, 6));
  }
  for (const [x, y, z] of [[-0.17, 0.27, 1], [-0.17, -0.27, 1], [0.17, 0.27, -1], [0.17, -0.27, -1]]) {
    bolts.push(cyl(0.1, 0.022, 'z', x, y, z * 0.147), cyl(0.1, 0.018, 'z', x, y, z * 0.17));
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; bolts.push(cyl(0.012, 0.06, 'z', x + Math.cos(a) * 0.083, y + Math.sin(a) * 0.083, z * 0.158, 0.012, 6)); }
  }
  const feet = [box(0.62, 0.03, 0.1, 0, -0.495, 0.118), box(0.62, 0.03, 0.1, 0, -0.495, -0.118)];
  return { plates: join(plates), gasket: join(gasket), frame: join([...frame, ...feet]), bolts: join(bolts) };
}

/** mokra cirkulaciona pumpa na vertikalnom vodu: spiralno kućište, prirubnice, motor s rebrima */
function pumpGeometry() {
  const body = [cyl(0.105, 0.15, 'z', 0, 0, 0.02), new THREE.SphereGeometry(0.105, 24, 14).scale(1, 1.05, 0.7).translate(0, 0, -0.04)];
  for (const s of [1, -1]) body.push(cyl(0.07, 0.08, 'y', 0, s * 0.085, 0), cyl(0.108, 0.018, 'y', 0, s * 0.122, 0), cyl(0.108, 0.016, 'y', 0, s * 0.142, 0));
  const motor: THREE.BufferGeometry[] = [cyl(0.092, 0.16, 'z', 0, 0, 0.18)];
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; motor.push(box(0.016, 0.006, 0.13).translate(0.097, 0, 0.18).rotateZ(a)); }
  motor.push(box(0.13, 0.09, 0.1, 0, 0.125, 0.19));
  // rotor iza prozirnog poklopca: tri krive lopatice
  const rotor: THREE.BufferGeometry[] = [cyl(0.018, 0.012, 'z')];
  for (let i = 0; i < 3; i++) rotor.push(box(0.05, 0.014, 0.008).translate(0.036, 0, 0).rotateZ((i * Math.PI * 2) / 3 + 0.35));
  return { body: join(body), motor: join(motor), rotor: join(rotor), ring: new THREE.TorusGeometry(0.075, 0.007, 10, 40) };
}

const M = ({ geo, m, p, children }: { geo?: THREE.BufferGeometry; m: THREE.Material; p?: V3; children?: ReactNode }) => <mesh geometry={geo} material={m} position={p} userData={{ pick: 'sub' }} castShadow receiveShadow>{children}</mesh>;

export function Substation() {
  const [px, , pz] = MODEL.substation.pos;
  const cur = useSim((s) => s.cur), comm = useSim((s) => s.inputs.faults.commLoss);
  const g = useMemo(() => ({
    hx: hxGeometry(), pump: pumpGeometry(),
    band: join([cyl(0.193, 0.012, 'y', 0, 0, 0), ...[0, 1, 2].map((i) => { const a = (i * Math.PI * 2) / 3; return box(0.03, 0.18, 0.03, Math.cos(a) * 0.14, -0.37, Math.sin(a) * 0.14); })]),
    pipe: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.35, -2.2, -2.6], [-0.35, -2.2, -2.42], [0.2, -2.45, -2.36], [0.9, -2.45, -2.4], [1.15, -2.45, -2.6], [1.15, -2.42, -2.75]].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.12), 60, 0.014, 10),
    door: box(0.56, 0.76, 0.006, 0, 0, 0.112),
    legs: join([box(0.05, 0.34, 0.05, -0.2, -0.57, 0), box(0.05, 0.34, 0.05, 0.2, -0.57, 0), cyl(0.022, 0.02, 'z', -0.12, -0.1, 0.12), cyl(0.022, 0.02, 'z', 0, -0.1, 0.12), cyl(0.022, 0.02, 'z', 0.12, -0.1, 0.12)]),
    uf: join([cyl(0.1, 0.2, 'z'), cyl(0.13, 0.025, 'z', 0, 0, 0.13), cyl(0.13, 0.025, 'z', 0, 0, -0.13), box(0.1, 0.1, 0.12, 0, 0.12, 0)]),
    rod: cyl(0.012, 0.34, 'y', 0, -0.27, 0, 0.012, 10),
  }), []);
  const mats = useMemo(() => {
    const mk = (color: string, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
      m.clippingPlanes = clipPlanes;
      return m;
    };
    return {
      steel: mk('#B9C0C6', 0.75, 0.32), bolt: mk('#8C949B', 0.7, 0.4), gasket: mk('#24282B', 0, 0.9), frame: mk('#4C83B0', 0.1, 0.5),
      dark: mk('#30363B', 0.35, 0.55), pump: mk('#3C7A57', 0.2, 0.42), red: mk('#B63A30', 0.15, 0.42), cab: mk('#DAD8D2', 0.05, 0.6),
      meter: mk('#ECEAE4', 0.05, 0.55), brass: mk('#B79A5B', 0.7, 0.35), skid: mk('#454C52', 0.4, 0.6), rotor: mk('#E6E8E8', 0.1, 0.5, { emissive: new THREE.Color('#E6E8E8'), emissiveIntensity: 0.4 }),
    };
  }, []);
  const lamp = useMemo(() => ({ pump: new THREE.MeshBasicMaterial({ toneMapped: false }), hx: new THREE.MeshBasicMaterial({ toneMapped: false }), sens: new THREE.MeshBasicMaterial({ toneMapped: false }), out: new THREE.MeshBasicMaterial({ toneMapped: false }) }), []);
  useMemo(() => Object.values(lamp).forEach((m) => { m.clippingPlanes = clipPlanes; }), [lamp]);
  const cab = useScreen(320, 200), kam = useScreen(256, 128);
  const outline = useRef<THREE.LineSegments>(null), rotor = useRef<THREE.Group>(null), root = useRef<THREE.Group>(null), t5 = useRef<THREE.Group>(null);

  useEffect(() => {
    cab.draw('#0E1518', [['zadano', `${n1(cur.tTarget)} °C`, '#E9A23B'], ['polaz', `${n1(cur.tSup)} °C`, '#FF8A66'], ['vani', `${n1(cur.teSensor)} °C`, '#C9D2D6']]);
    kam.draw('#B9C4AE', comm ? [['', '- - -', '#20261C']] : [['P', `${n1(cur.P / 1000)} kW`, '#20261C'], ['V', `${((cur.mPrim / RHO) * 3600).toFixed(2).replace('.', ',')} m³/h`, '#20261C']]);
  }, [cur, comm, cab, kam]);

  useFrame((_, dt) => {
    const st = useSim.getState(), f = st.inputs.faults, running = st.cur.M > 0.01;
    // cijela podstanica je dio podruma: na izdvojenom spratu iznad nje se ne crta
    if (root.current) root.current.visible = st.view.floor === null || st.view.floor === -1;
    if (t5.current) t5.current.visible = st.view.floor === null && !skinKind(st.view);
    if (outline.current) outline.current.visible = st.sel?.kind === 'substation';
    // rotor: broj obrtaja srazmjeran zadanoj brzini pumpe (usporeno za prikaz), stoji kad nema protoka
    if (rotor.current && running) rotor.current.rotation.z -= Math.min(dt, 0.05) * 9 * st.inputs.pumpSpeed * (f.pumpWeak ? 0.5 : 1);
    lamp.pump.color.set(!running ? C.crit : f.pumpWeak ? C.warn : C.ok);
    lamp.hx.color.set(st.alarms.some((a) => a.target?.kind === 'substation' && a.level === 'crit') ? C.crit : st.cur.tTarget - st.cur.tSup > 1 ? C.warn : C.ok);
    lamp.sens.color.set(f.commLoss ? '#596268' : C.ok);
    lamp.out.color.set(f.sensorOffset !== 0 ? C.warn : C.ok);
  });

  const pick = (sel: 'substation' | 'pump', name: string) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => { if (e.delta > 4) return; e.stopPropagation(); useSim.getState().select({ kind: sel }); },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); useSim.getState().setHover(name); },
    onPointerOut: () => useSim.getState().setHover(null),
  });

  return (
    <>
      <group ref={root} {...pick('substation', 'Toplotna podstanica: izmjenjivač, pumpa, MULTICAL 403')} userData={{ pick: 'sub' }}>
        {/* postolje */}
        <M m={mats.skid} p={[px, B + 0.005, pz]}><boxGeometry args={[3.1, 0.03, 1.6]} /></M>
        <group position={HX}>
          <M geo={g.hx.frame} m={mats.frame} /><M geo={g.hx.plates} m={mats.steel} /><M geo={g.hx.gasket} m={mats.gasket} /><M geo={g.hx.bolts} m={mats.bolt} />
          <mesh material={lamp.hx} position={[0.2, 0.43, 0.137]}><circleGeometry args={[0.014, 20]} /></mesh>
        </group>
        {/* pumpa na glavnom polazu */}
        <group position={[0.35, -1.55, -2.6]} {...pick('pump', 'Cirkulaciona pumpa')}>
          <M geo={g.pump.body} m={mats.pump} /><M geo={g.pump.motor} m={mats.dark} />
          <mesh geometry={g.pump.ring} material={lamp.pump} position={[0, 0, 0.263]} userData={{ pick: 'sub' }} />
          <group ref={rotor} position={[0, 0, 0.266]}><M geo={g.pump.rotor} m={mats.rotor} /></group>
        </group>
        {/* ekspanzioni sud, vezan na povrat zgrade */}
        <group position={[1.15, B + 0.52, -2.75]}>
          <M m={mats.red}><capsuleGeometry args={[0.19, 0.36, 12, 32]} /></M>
          <M geo={g.band} m={mats.dark} />
        </group>
        <M geo={g.pipe} m={mats.bolt} />
        {/* ormar regulatora */}
        <group position={[-1.15, B + 1.0, -3.45]}>
          <M m={mats.cab}><boxGeometry args={[0.6, 0.8, 0.22]} /></M>
          <M geo={g.door} m={mats.meter} />
          <mesh position={[0, 0.16, 0.118]} userData={{ pick: 'sub' }}><planeGeometry args={[0.4, 0.25]} /><meshBasicMaterial map={cab.t} toneMapped={false} clippingPlanes={clipPlanes} /></mesh>
          <M geo={g.legs} m={mats.dark} />
        </group>
        {/* MULTICAL 403 (računska jedinica) i ULTRAFLOW 54 (mjerač protoka) na primarnom povratu */}
        <group position={[-0.55, -2.15, -3.95]}>
          <M geo={g.uf} m={mats.brass} />
        </group>
        <group position={[-0.62, -1.62, -3.95]} rotation={[0, 0.35, 0]}>
          <M m={mats.meter}><boxGeometry args={[0.26, 0.2, 0.08]} /></M>
          <mesh position={[0, 0.02, 0.042]} userData={{ pick: 'sub' }}><planeGeometry args={[0.19, 0.095]} /><meshBasicMaterial map={kam.t} toneMapped={false} clippingPlanes={clipPlanes} /></mesh>
          <M geo={g.rod} m={mats.dark} />
        </group>
        {SENSORS.slice(0, 4).map((s) => <Probe key={s.id} s={s} body={mats.brass} head={mats.dark} lamp={lamp.sens} />)}
        <lineSegments ref={outline} position={[px, B + 0.75, pz - 0.1]} visible={false} raycast={() => null}>
          <edgesGeometry args={[new THREE.BoxGeometry(3.2, 1.6, 1.9)]} /><lineBasicMaterial color={C.sel} toneMapped={false} transparent opacity={0.2} />
        </lineSegments>
      </group>
      <group ref={t5} onPointerOver={(e) => { e.stopPropagation(); useSim.getState().setHover('Vanjski osjetnik T5, sjeverna fasada'); }} onPointerOut={() => useSim.getState().setHover(null)}>
        <mesh position={[2.3, 3.4, -6.05 - 0.02]} material={mats.meter}><boxGeometry args={[0.14, 0.2, 0.08]} /></mesh>
        <mesh position={[2.3, 3.46, -6.112]} rotation={[0, Math.PI, 0]} material={lamp.out}><circleGeometry args={[0.018, 16]} /></mesh>
      </group>
    </>
  );
}

/** uronski osjetnik: čahura, glava i lampica veze (siva kad mjerač ne šalje podatke) */
function Probe({ s, body, head, lamp }: { s: (typeof SENSORS)[number]; body: THREE.Material; head: THREE.Material; lamp: THREE.Material }) {
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...s.dir)), [s]);
  return (
    <group position={s.at} quaternion={q} onPointerOver={(e) => { e.stopPropagation(); useSim.getState().setHover(`${s.id} · ${s.name}`); }} onPointerOut={() => useSim.getState().setHover(null)}>
      <mesh material={body} position={[0, 0.03, 0]}><cylinderGeometry args={[0.018, 0.018, 0.07, 12]} /></mesh>
      <mesh material={head} position={[0, 0.085, 0]}><cylinderGeometry args={[0.036, 0.036, 0.05, 18]} /></mesh>
      <mesh material={lamp} position={[0, 0.112, 0]}><cylinderGeometry args={[0.014, 0.014, 0.006, 14]} /></mesh>
    </group>
  );
}
