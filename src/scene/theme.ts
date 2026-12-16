import * as THREE from 'three';

export const C = {
  bg: '#2B2F32',
  sel: '#FFFFFF',
  amber: '#E9A23B',
  supply: '#FF5B2E',
  ret: '#2E9BFF',
  ok: '#58B88A',
  warn: '#E9A23B',
  crit: '#FF3D3D',
  render: '#D2CBBE',
  slab: '#B7AFA1',
  roof: '#5E5B56',
  concrete: '#8A8C8E',
  ghost: '#B4C0C8',
  edge: '#A9B6BE',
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
/** sobna temperatura 14..26 °C → boja */
export const roomColor = (T: number, out?: THREE.Color) => ramp((T - 14) / 12, out);
/** toplotni fluks 0..80 W/m² */
export const fluxColor = (q: number, out?: THREE.Color) => ramp(q / 80, out);

export const RAMP_CSS = `linear-gradient(90deg, ${STOPS.map(([t, c]) => `${c} ${t * 100}%`).join(', ')})`;

// ---------- skale za Thermal Vision ----------
function makeRamp(stops: [number, string][]) {
  const c = stops.map(([t, h]) => [t, new THREE.Color(h)] as const);
  const fn = (t: number, out = new THREE.Color()) => {
    const x = Math.min(1, Math.max(0, t));
    for (let i = 1; i < c.length; i++) if (x <= c[i][0]) return out.copy(c[i - 1][1]).lerp(c[i][1], (x - c[i - 1][0]) / (c[i][0] - c[i - 1][0]));
    return out.copy(c[c.length - 1][1]);
  };
  return { fn, css: `linear-gradient(90deg, ${stops.map(([t, h]) => `${h} ${t * 100}%`).join(', ')})` };
}
const thermo = makeRamp([[0, '#0B0F6B'], [0.16, '#1440E0'], [0.32, '#12A5E8'], [0.46, '#17B26A'], [0.6, '#F2E64A'], [0.76, '#F58A1F'], [0.9, '#E02424'], [1, '#FFF1EC']]);
const insul = makeRamp([[0, '#1FA971'], [0.2, '#7CC65A'], [0.42, '#E8D24A'], [0.66, '#EE8733'], [1, '#D6332F']]);
export const thermoRamp = thermo.fn, insulationRamp = insul.fn;
export const THERMO_CSS = thermo.css, INSUL_CSS = insul.css;
