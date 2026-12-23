import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import { MODEL, GEO, V3 } from '../engine/building';
import { useSim } from '../store/useSim';
import { offY, targetOffs } from './explode';
import { cameraApi } from './cameraApi';
import { useCompact } from '../ui/useCompact';
import { riserValvePos, trvPos } from './anchor';

const ISO: V3 = [0.72, 0.42, 0.68];

/**
 * Telefon: panel prekriva donji dio slike, pa se kadar pomjera i smanjuje u dio koji je ostao vidljiv.
 * Mijenja se samo prozor kroz koji kamera gleda; položaj kamere i kadrovi ostaju isti kao na računaru.
 */
function CompactFrame() {
  const compact = useCompact(), cur = useRef({ k: 1, x: 0.5, y: 0.5 });
  useFrame(({ camera, size }, dt) => {
    const cam = camera as THREE.PerspectiveCamera, c = cur.current, s = useSim.getState();
    if (!compact && !cam.view?.enabled) return;
    let t = { k: 1, x: 0.5, y: 0.5 };
    if (compact && !s.uiHidden && !s.journey) {
      if (s.drawer && s.space !== 'zgrada') t = { k: 1.75, x: 0.7, y: 0.18 };
      else if (s.sel && !s.inspMin) t = { k: 1.25, x: 0.5, y: 0.21 };
      else if (s.view.floor === null) t = { k: 1.32, x: 0.39, y: 0.54 }; // mjesto za visinske kote desno
    }
    const a = Math.min(1, dt * 7);
    c.k += (t.k - c.k) * a; c.x += (t.x - c.x) * a; c.y += (t.y - c.y) * a;
    if (!compact) { cam.clearViewOffset(); return; }
    const { width: W, height: H } = size;
    cam.setViewOffset(W, H, W * (0.5 - c.x * c.k), H * (0.5 - c.y * c.k), W * c.k, H * c.k);
  });
  return null;
}

/** Kamera se uklapa u trenutnu veličinu prozora: objekat uvijek stane, bez obzira na otvorene panele. */
export function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const cam = useSim((s) => s.cam);
  const { gaps } = useSim((s) => s.view);
  const drawer = useSim((s) => s.drawer), timeline = useSim((s) => s.timeline), uiHidden = useSim((s) => s.uiHidden);
  const refit = useRef(false);
  const size = useThree((s) => s.size);
  const aspect = useRef(1.5);
  aspect.current = size.width / Math.max(1, size.height);

  const run = () => {
    const c = ref.current;
    if (!c) return;
    const st = useSim.getState();
    const off = targetOffs(st.view.gaps);
    const tan = Math.tan(THREE.MathUtils.degToRad(16));
    // u uspravnom prozoru se kadrovi zadani tačkom odmiču, da oprema stane po širini
    const far = Math.min(1.8, Math.max(1, 0.95 / aspect.current));
    const go = (p: V3, t: V3) => { void c.setLookAt(...p, ...t, true); };
    const near = (p: V3, t: V3) => go([t[0] + (p[0] - t[0]) * far, t[1] + (p[1] - t[1]) * far, t[2] + (p[2] - t[2]) * far], t);
    /** cijela kutija (poluširine hx, hy, hz oko t) vidljiva iz smjera dir */
    const fit = (dir: V3, t: V3, hx: number, hy: number, hz: number, m = 1.12) => {
      const d = new THREE.Vector3(...dir).normalize();
      const r = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize();
      const u = new THREE.Vector3().crossVectors(d, r);
      let dist = 0;
      for (const x of [-hx, hx]) for (const y of [-hy, hy]) for (const z of [-hz, hz]) {
        const q = new THREE.Vector3(x, y, z);
        dist = Math.max(dist, q.dot(d) + Math.max(Math.abs(q.dot(r)) / (tan * aspect.current), Math.abs(q.dot(u)) / tan) * m);
      }
      go([t[0] + d.x * dist, t[1] + d.y * dist, t[2] + d.z * dist], t);
    };
    const H = GEO.NF * GEO.FH + 2.6 + off[5];
    const whole = (dir: V3) => fit(dir, [0, (H - 1.6) / 2, 0], 13, (H + 2.6) / 2, 7.2, 0.98);
    // istorija kadrova za Backspace (ne bilježi automatsko uklapanje prozora)
    if (!refit.current && cam.nonce > 0) {
      if (cam.kind === 'back') { const b = cameraApi.history.pop(); if (b) go(b.p, b.t); return; }
      cameraApi.history.push(cameraApi.get());
      if (cameraApi.history.length > 30) cameraApi.history.shift();
    }
    switch (cam.kind) {
      case 'home': whole(ISO); break;
      case 'top': fit([0.001, 1, 0.06], [0, H / 2, 0], 13, H / 2, 7.4); break;
      case 'south': whole([0, 0.1, 1]); break;
      case 'north': whole([0, 0.1, -1]); break;
      case 'east': whole([1, 0.1, 0]); break;
      case 'west': whole([-1, 0.1, 0]); break;
      case 'side': whole(({ J: [0.35, 0.25, 1], S: [0.35, 0.25, -1], I: [1, 0.25, 0.4], Z: [-1, 0.25, 0.4] } as Record<string, V3>)[cam.side ?? 'J']); break;
      case 'pose': if (cam.pose) go(cam.pose.p, cam.pose.t); break;
      case 'floor': {
        const f = st.view.floor;
        if (f === null) whole(ISO);
        else if (f === -1) fit([0.6, 0.65, 0.7], [0, -1.6, 0], 12, 1, 6);
        else fit([0.42, 0.95, 0.72], [0, f * GEO.FH + off[f] + 1, 0], 12.2, 1.4, 7.2);
        break;
      }
      case 'selection': {
        const s = st.sel;
        if (!s) break;
        if (s.kind === 'apt') {
          const a = MODEL.aptById[s.id];
          fit([a.sx * 0.2, 1, -a.sz * 0.62], [a.center[0], a.floor * GEO.FH + off[a.floor] + 0.8, a.center[2]], 5.3, 1.3, 3.1, 1.2);
        } else if (s.kind === 'room') {
          const a = MODEL.aptById[s.apt], r = a.rooms.find((x) => x.kind === s.room)!;
          fit([a.sx * 0.12, 1, -a.sz * 0.75], [a.sx * (GEO.CORE + (r.u0 + r.u1) / 2), a.floor * GEO.FH + off[a.floor] + 0.8, a.sz * (GEO.W / 2 - (r.w0 + r.w1) / 2)], (r.u1 - r.u0) / 2, 1.3, (r.w1 - r.w0) / 2, 1.75);
        } else if (s.kind === 'rad') {
          const r = MODEL.radiators[s.idx], a = MODEL.aptById[r.aptId];
          const [x, y0, z] = r.pos, y = y0 + off[a.floor];
          if (r.along === 'x') near([x - a.sx * 0.9, y + 1.0, z - a.sz * 2.5], [x, y + 0.08, z]);
          else near([x - a.sx * 2.5, y + 1.0, z - a.sz * 0.9], [x, y + 0.08, z]);
        } else if (s.kind === 'trv' || s.kind === 'rvalve' || s.kind === 'pump') {
          const b: V3 = s.kind === 'trv' ? trvPos(s.idx) : s.kind === 'rvalve' ? riserValvePos(s.r) : [0.35, -1.55, -2.6];
          const y = b[1] + offY(b[1], off), d = s.kind === 'trv' ? 0.9 : 1.9;
          const ix = s.kind === 'pump' ? 1 : b[0] > 0 ? -1 : 1, iz = s.kind === 'pump' ? 1 : b[2] > 0 ? -1 : 1;
          near([b[0] + ix * d * 0.6, y + d * 0.55, b[2] + iz * d], [b[0], y, b[2]]);
        } else if (s.kind === 'seg') {
          const g = MODEL.segs[s.idx], i = Math.max(1, Math.floor(g.pts.length / 2)), a = g.pts[i - 1], b = g.pts[i];
          const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
          const d = Math.min(7, Math.max(1.6, g.length * 1.1)), y = m[1] + offY(m[1], off);
          near([m[0] + (m[0] > 0 ? -1 : 1) * d * 0.55, y + d * 0.45, m[2] + (m[2] > 0 ? -1 : 1) * d * 0.8], [m[0], y, m[2]]);
        } else if (s.kind === 'substation') {
          const [x, y, z] = MODEL.substation.pos;
          near([x + 1.55, y + 0.62, z + 4.15], [x - 0.02, y + 0.12, z]); // kadar ispod razvoda, da cijevi ne zaklone opremu
        } else if (s.kind === 'envelope') {
          if (s.el === 'roof') whole([0.6, 0.9, 0.6]);
          else if (s.el === 'floor') fit([0.5, 0.15, 0.8], [0, 0, 0], 12, 1.4, 6);
          else whole([0.6, 0.2, 0.8]);
        } else if (s.kind === 'windows') go([12, 9, 24], [6.5, 7, 6]);
        break;
      }
    }
  };
  useEffect(() => {
    cameraApi.get = () => {
      const c = ref.current, p = new THREE.Vector3(), t = new THREE.Vector3();
      c?.getPosition(p); c?.getTarget(t);
      return { p: p.toArray() as V3, t: t.toArray() as V3 };
    };
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(run, [cam]);
  // promjena panela ili razmaka spratova → ponovo uklopi isti kadar
  useEffect(() => { const t = setTimeout(() => { if (cam.kind === 'back' || cam.kind === 'pose') return; refit.current = true; run(); refit.current = false; }, 80); return () => clearTimeout(t); /* eslint-disable-next-line */ }, [drawer, timeline, uiHidden, gaps]);

  return <><CompactFrame /><CameraControls ref={ref} makeDefault minDistance={0.5} maxDistance={120} maxPolarAngle={Math.PI * 0.56} smoothTime={0.6} draggingSmoothTime={0.12} dollyToCursor /></>;
}
