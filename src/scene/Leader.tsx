// Pokazna linija (kao na tehničkom crtežu): od dijela na modelu do inspektora. Crta se direktno u SVG, bez React osvježavanja.
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useSim } from '../store/useSim';
import { anchorOf } from './anchor';

const v = new THREE.Vector3();

export function LeaderDriver() {
  useFrame(({ camera, size }) => {
    const path = document.getElementById('leader-path'), dot = document.getElementById('leader-dot'), insp = document.getElementById('inspector');
    if (!path || !dot) return;
    const s = useSim.getState();
    const a = insp && !s.lab && !s.journey ? anchorOf(s.sel) : null;
    let show = false;
    if (a && insp) {
      v.set(...a).project(camera);
      const x = ((v.x + 1) / 2) * size.width, y = ((1 - v.y) / 2) * size.height;
      const st = path.parentElement!.getBoundingClientRect(), b = insp.getBoundingClientRect();
      const ix = b.left - st.left, iy = b.top - st.top + 26;
      if (v.z < 1 && x > 0 && x < ix - 12 && y > 0 && y < size.height) {
        show = true;
        // kosi dio pod 45°, zatim vodoravno do inspektora
        const dy = iy - y, k = Math.min(Math.abs(dy), Math.max(0, ix - x - 8));
        path.setAttribute('d', `M${x} ${y}L${x + k} ${y + Math.sign(dy) * k}${k < Math.abs(dy) ? `L${x + k} ${iy}` : ''}L${ix} ${iy}`);
        dot.setAttribute('cx', String(x)); dot.setAttribute('cy', String(y));
      }
    }
    path.parentElement!.style.opacity = show ? '1' : '0';
  });
  return null;
}
