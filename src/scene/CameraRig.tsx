import { useEffect, useRef } from 'react';
import { CameraControls } from '@react-three/drei';
import { MODEL, GEO } from '../engine/building';
import { useSim } from '../store/useSim';

/** Glatki prelazi kamere: zgrada → etaža → stan → komponenta. */
export function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const cam = useSim((s) => s.cam);
  const floor = useSim((s) => s.view.floor);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const st = useSim.getState();
    const go = (p: [number, number, number], t: [number, number, number]) => c.setLookAt(...p, ...t, true);
    switch (cam.kind) {
      case 'home': go([36, 21, 34], [0, 5.5, 0]); break;
      case 'top': go([0.01, 58, 6], [0, 0, 0]); break;
      case 'south': go([0, 8, 42], [0, 7, 0]); break;
      case 'north': go([0, 8, -42], [0, 7, 0]); break;
      case 'east': go([44, 10, 6], [0, 7, 0]); break;
      case 'floor': {
        const f = st.view.floor;
        if (f === null) go([36, 21, 34], [0, 5.5, 0]);
        else if (f === -1) go([16, 6, 16], [0, -1.6, -1]);
        else go([22, f * GEO.FH + 17, 24], [0, f * GEO.FH + 1, 0]);
        break;
      }
      case 'selection': {
        const s = st.sel;
        if (!s) break;
        if (s.kind === 'apt') {
          const a = MODEL.aptById[s.id];
          const [x, y, z] = a.center;
          go([x + a.sx * 6, y + 7, z + a.sz * 14], [x, y - 0.6, z]);
        } else if (s.kind === 'rad') {
          const r = MODEL.radiators[s.idx];
          const a = MODEL.aptById[r.aptId];
          const [x, y, z] = r.pos;
          if (r.along === 'x') go([x - a.sx * 1.6, y + 1.6, z - a.sz * 3.6], [x, y, z]);
          else go([x - a.sx * 3.6, y + 1.6, z - a.sz * 1.4], [x, y, z]);
        } else if (s.kind === 'seg') {
          const g = MODEL.segs[s.idx];
          const p = g.pts[Math.floor(g.pts.length / 2)];
          go([p[0] + 5, p[1] + 3, p[2] + 6], p);
        } else if (s.kind === 'substation') {
          const [x, y, z] = MODEL.substation.pos;
          go([x + 5.5, y + 2.6, z + 6.5], [x, y, z]);
        } else if (s.kind === 'envelope') {
          if (s.el === 'roof') go([26, 32, 26], [0, 14, 0]);
          else if (s.el === 'floor') go([20, 4, 24], [0, -0.5, 0]);
          else go([10, 9, 30], [6, 6, 5]);
        } else if (s.kind === 'windows') go([8, 6, 22], [6, 5, 6]);
        break;
      }
    }
  }, [cam]);

  useEffect(() => { useSim.getState().camera('floor'); }, [floor]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={1.2}
      maxDistance={140}
      maxPolarAngle={Math.PI * 0.53}
      smoothTime={0.55}
      draggingSmoothTime={0.12}
    />
  );
}
