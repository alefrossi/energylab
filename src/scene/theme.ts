import * as THREE from 'three';

export const C = {
  bg: '#0A0B0D',
  amber: '#F2A93B',
  supply: '#FF5B2E',
  ret: '#2E9BFF',
  ok: '#58B88A',
  warn: '#F2A93B',
  crit: '#FF3D3D',
  render: '#D2CBBE',
  slab: '#B7AFA1',
  roof: '#5E5B56',
  concrete: '#8A8C8E',
  ghost: '#9DB2C7',
  edge: '#7E93A8',
};

// termalna skala: hladno → toplo
const STOPS: [number, string][] = [
  [0, '#2E9BFF'],
  [0.28, '#2FC2C0'],
  [0.5, '#E6D36C'],
  [0.74, '#FF8A2E'],
  [1, '#FF3D3D'],
];
const stopCols = STOPS.map(([t, c]) => [t, new THREE.Color(c)] as const);

export function ramp(t: number, out = new THREE.Color()): THREE.Color {
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < stopCols.length; i++) {
    if (x <= stopCols[i][0]) {
      const [t0, c0] = stopCols[i - 1];
      const [t1, c1] = stopCols[i];
      return out.copy(c0).lerp(c1, (x - t0) / (t1 - t0));
    }
  }
  return out.copy(stopCols[stopCols.length - 1][1]);
}

export const rampCss = (t: number) => '#' + ramp(t).getHexString();

/** temperatura vode 20..90 °C → boja */
export const waterColor = (T: number, out?: THREE.Color) => ramp((T - 25) / 65, out);
/** sobna temperatura 16..26 °C → boja */
export const roomColor = (T: number, out?: THREE.Color) => ramp((T - 16) / 10, out);
/** toplotni fluks 0..80 W/m² */
export const fluxColor = (q: number, out?: THREE.Color) => ramp(q / 80, out);

export const RAMP_CSS = `linear-gradient(90deg, ${STOPS.map(([t, c]) => `${c} ${t * 100}%`).join(', ')})`;
