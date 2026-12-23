// Usmjerene čestice: svaka putuje stvarnom dionicom mreže, brzinom vode iz hidrauličkog proračuna (× faktor prikaza).
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { MODEL } from '../engine/building';
import { useSim } from '../store/useSim';
import { PATHS, activeSegs } from './flowPaths';
import { offY } from './explode';
import { clipPlanes } from './clipping';

const N = 2000;
const HOT = new THREE.Color('#FFC49A'), COLD = new THREE.Color('#B8DDFF');

const eye = new THREE.Vector3();

export function FlowParticles() {
  const ref = useRef<THREE.Points>(null);
  const st = useMemo(() => {
    const path = new Uint16Array(N), seg = new Uint16Array(N), u = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      path[i] = i % PATHS.length;
      const p = PATHS[path[i]]; // početni raspored ravnomjeran po dužini puta
      let d = ((i * 0.6180339) % 1) * p.reduce((s, g) => s + MODEL.segs[g].length, 0);
      let k = 0;
      while (k < p.length - 1 && d > MODEL.segs[p[k]].length) d -= MODEL.segs[p[k++]].length;
      seg[i] = k; u[i] = Math.min(0.99, d / MODEL.segs[p[k]].length);
    }
    return { path, seg, u };
  }, []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    return g;
  }, []);
  const mat = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    const m = new THREE.PointsMaterial({ size: 0.1, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    m.clippingPlanes = clipPlanes;
    return m;
  }, []);
  const cache = useRef<{ sel: unknown; step: number | null; set: Set<number> | null }>({ sel: undefined, step: null, set: null });

  useFrame(({ camera }, dt0) => {
    const s = useSim.getState(), v = s.view;
    const on = v.flow && (v.mode !== 'puni' || v.section.on) && v.mode !== 'termalna';
    if (ref.current) ref.current.visible = on;
    if (!on) return;
    // izdaleka tok nose pulsevi na cijevima, čestice su detalj za sprat i podstanicu
    camera.getWorldPosition(eye);
    mat.opacity = THREE.MathUtils.clamp((34 - Math.hypot(eye.x, eye.y - 7, eye.z)) / 10, 0, 1) * 0.8;
    if (mat.opacity < 0.02) { ref.current!.visible = false; return; }
    const step = s.journey?.step ?? null;
    if (cache.current.sel !== s.sel || cache.current.step !== step) cache.current = { sel: s.sel, step, set: activeSegs(s.sel, step) };
    const act = cache.current.set;
    const dt = Math.min(dt0, 0.05) * v.flowSpeed;
    const P = geo.attributes.position.array as Float32Array, C = geo.attributes.color.array as Float32Array;
    for (let i = 0; i < N; i++) {
      const p = PATHS[st.path[i]];
      const flows = s.cur.rads[st.path[i]].m > 1e-5;
      let g = MODEL.segs[p[st.seg[i]]];
      if (flows) st.u[i] += (dt * s.cur.segs[g.idx].v) / g.length;
      if (st.u[i] >= 1) {
        const over = (st.u[i] - 1) * g.length;
        st.seg[i] = (st.seg[i] + 1) % p.length;
        g = MODEL.segs[p[st.seg[i]]];
        st.u[i] = Math.min(0.99, over / g.length);
      }
      let d = st.u[i] * g.length, a = g.pts[0], b = g.pts[1];
      for (let k = 1; k < g.pts.length; k++) {
        a = g.pts[k - 1]; b = g.pts[k];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        if (d <= L || k === g.pts.length - 1) { d = L > 0 ? Math.min(1, d / L) : 0; break; }
        d -= L;
      }
      const y = a[1] + (b[1] - a[1]) * d;
      P[i * 3] = a[0] + (b[0] - a[0]) * d; P[i * 3 + 1] = y + offY(y); P[i * 3 + 2] = a[2] + (b[2] - a[2]) * d;
      let vis = flows ? 1 : 0;
      if (act && !act.has(g.idx)) vis *= 0.03;
      if (v.floor !== null && ((g.floor >= 0 && g.floor !== v.floor) || y > (v.floor + 1) * 3)) vis = 0;
      const c = g.kind === 'supply' ? HOT : COLD;
      C[i * 3] = c.r * vis; C[i * 3 + 1] = c.g * vis; C[i * 3 + 2] = c.b * vis;
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  });
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} raycast={() => null} renderOrder={4} />;
}
