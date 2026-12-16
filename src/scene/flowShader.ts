import * as THREE from 'three';

// Shader toka vode kroz cijevi.
// Svaki vrh nosi τ = vrijeme putovanja vode od izvora [s]. Faza pulsa = fract(τ·f − t·k),
// pa se pulsevi kreću stvarnom brzinom vode (×k), usporavaju u granama i ubrzavaju u vertikalama.

export const flowUniforms = {
  uTime: { value: 0 },
  uSpeed: { value: 3 },
  uFreq: { value: 1.6 },
  uShowFlow: { value: 1 },
  uThermal: { value: 0 },
  uSel: { value: -1 },
  uHover: { value: -1 },
  uFloor: { value: -9 },
  uGhost: { value: 0 },
  uFat: { value: 0 },
};

const vertex = /* glsl */ `
  #include <common>
  #include <clipping_planes_pars_vertex>
  uniform float uFat;
  attribute float aTau;
  attribute float aTemp;
  attribute float aFlow;
  attribute float aKind;
  attribute float aSeg;
  attribute float aFloor;
  attribute float aHi;
  varying float vHi;
  varying float vTau;
  varying float vTemp;
  varying float vFlow;
  varying float vKind;
  varying float vSeg;
  varying float vFloor;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vTau = aTau; vTemp = aTemp; vFlow = aFlow; vKind = aKind; vSeg = aSeg; vFloor = aFloor; vHi = aHi;
    #include <begin_vertex>
    transformed += normal * uFat;
    #include <project_vertex>
    #include <clipping_planes_vertex>
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mvPosition.xyz);
  }
`;

const fragment = /* glsl */ `
  #include <common>
  #include <clipping_planes_pars_fragment>
  uniform float uTime;
  uniform float uSpeed;
  uniform float uFreq;
  uniform float uShowFlow;
  uniform float uThermal;
  uniform float uSel;
  uniform float uHover;
  uniform float uFloor;
  uniform float uGhost;
  varying float vTau;
  varying float vTemp;
  varying float vFlow;
  varying float vKind;
  varying float vSeg;
  varying float vFloor;
  varying float vHi;
  varying vec3 vN;
  varying vec3 vV;

  vec3 ramp(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.18, 0.61, 1.0);
    vec3 c1 = vec3(0.18, 0.76, 0.75);
    vec3 c2 = vec3(0.90, 0.83, 0.42);
    vec3 c3 = vec3(1.0, 0.54, 0.18);
    vec3 c4 = vec3(1.0, 0.24, 0.24);
    if (t < 0.28) return mix(c0, c1, t / 0.28);
    if (t < 0.5) return mix(c1, c2, (t - 0.28) / 0.22);
    if (t < 0.74) return mix(c2, c3, (t - 0.5) / 0.24);
    return mix(c3, c4, (t - 0.74) / 0.26);
  }

  void main() {
    #include <clipping_planes_fragment>
    vec3 base;
    if (uThermal > 0.5) {
      base = ramp(vTemp);
    } else if (vKind < 0.5) {
      base = mix(vec3(0.62, 0.16, 0.06), vec3(1.0, 0.36, 0.14), clamp(vTemp * 1.18 - 0.18, 0.0, 1.0));
    } else if (vKind < 1.5) {
      base = mix(vec3(0.06, 0.22, 0.62), vec3(0.20, 0.62, 1.0), clamp(vTemp * 1.44, 0.0, 1.0));
    } else if (vKind < 2.5) {
      base = vec3(0.85, 0.18, 0.12);
    } else {
      base = vec3(0.12, 0.30, 0.85);
    }
    float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
    float light = 0.5 + 0.55 * fres + 0.18 * max(dot(normalize(vN), normalize(vec3(0.3, 0.8, 0.5))), 0.0);
    float alive = smoothstep(0.02, 0.12, vFlow);
    vec3 col = base * light * mix(0.45, 1.0, alive);

    // puls: oštra čela nizvodno, rep uzvodno
    float ph = fract(vTau * uFreq - uTime * uSpeed * uFreq);
    float head = smoothstep(1.0, 0.93, ph);
    float body = pow(ph, 5.0);
    float streak = body * head;
    float core = pow(fres < 0.6 ? 1.0 - fres : 0.4, 2.0);
    col += base * streak * (1.4 + 1.6 * core) * uShowFlow * alive * clamp(0.5 + vFlow * 0.6, 0.5, 1.3);

    // selekcija / hover
    if (abs(vSeg - uSel) < 0.5) col = mix(col, vec3(1.0, 0.70, 0.25) * 1.6, 0.35 + 0.35 * fres);
    else if (abs(vSeg - uHover) < 0.5) col += vec3(0.25, 0.2, 0.12) * fres * 2.0;

    float a = 1.0;
    if (uFloor > -5.0 && vFloor > -1.5 && abs(vFloor - uFloor) > 0.5) a = 0.07;
    a *= mix(0.1, 1.0, vHi);
    a *= mix(1.0, 0.22, uGhost);
    gl_FragColor = vec4(col, a);
  }
`;

export function makeFlowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: flowUniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    clipping: true,
    toneMapped: false,
  });
}
