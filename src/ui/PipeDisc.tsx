import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { velocityProfile } from '../engine/profiles';
import { thermoRamp } from '../scene/theme';

/** Konturni presjek cijevi: raspodjela brzine po poluprečniku (analitički profil). */
export function PipeDisc({ Re, lambda, size = 150 }: { Re: number; lambda: number; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const N = size * 2;
    c.width = c.height = N;
    const x = c.getContext('2d')!;
    const img = x.createImageData(N, N);
    const p = velocityProfile(Re, lambda);
    const col = new THREE.Color();
    const R = N / 2 - 2, Ri = R * 0.88;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const r = Math.hypot(i - N / 2, j - N / 2), k = (j * N + i) * 4;
      if (r > R) continue;
      if (r > Ri) {
        const s = 92 + 70 * Math.max(0, 1 - Math.hypot(i - N * 0.3, j - N * 0.2) / N);
        img.data[k] = s * 0.95; img.data[k + 1] = s; img.data[k + 2] = s * 1.06;
      } else {
        const f = Re < 1 ? 0 : p.u(r / Ri) / p.max;
        // konture na svakih 10 % maksimalne brzine
        const line = Re >= 1 && Math.abs(f * 10 - Math.round(f * 10)) < Math.min(0.2, 8 / N) ? 0.72 : 1;
        thermoRamp(f * 0.92, col).convertLinearToSRGB();
        img.data[k] = col.r * 255 * line; img.data[k + 1] = col.g * 255 * line; img.data[k + 2] = col.b * 255 * line;
      }
      img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }, [Re, lambda, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
}

/** grafik u(r) uz presjek */
export function ProfileChart({ Re, lambda, v, w = 130, h = 150 }: { Re: number; lambda: number; v: number; w?: number; h?: number }) {
  const p = velocityProfile(Re, lambda);
  const pts = Array.from({ length: 81 }, (_, i) => { const r = -1 + i / 40; return `${(Re < 1 ? 0 : (p.u(Math.abs(r)) / p.max) * (w - 16)).toFixed(1)},${(8 + ((r + 1) / 2) * (h - 28)).toFixed(1)}`; });
  const xm = Re < 1 ? 0 : (w - 16) / p.max;
  return (
    <svg width={w} height={h} className="overflow-visible">
      <line x1={0} x2={0} y1={8} y2={h - 20} stroke="rgba(255,255,255,.25)" />
      <line x1={0} x2={w - 10} y1={(h - 12) / 2} y2={(h - 12) / 2} stroke="rgba(255,255,255,.12)" strokeDasharray="3 3" />
      <line x1={xm} x2={xm} y1={8} y2={h - 20} stroke="#E9A23B" strokeDasharray="3 3" strokeWidth={1} />
      <polygon points={`0,8 ${pts.join(' ')} 0,${h - 20}`} fill="rgba(46,155,255,.16)" stroke="#5AB0FF" strokeWidth={1.6} />
      <text x={0} y={h - 5} fontSize={12} fill="#A7B0B5" fontFamily="Barlow Semi Condensed">0</text>
      <text x={w - 10} y={h - 5} fontSize={12} fill="#A7B0B5" fontFamily="Barlow Semi Condensed" textAnchor="end">{(v * p.max).toFixed(2).replace('.', ',')} m/s</text>
    </svg>
  );
}
