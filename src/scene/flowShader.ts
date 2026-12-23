import * as THREE from 'three';

// Shader toka vode kroz cijevi.
// Svaki vrh nosi τ = vrijeme putovanja vode od izvora [s]. Faza pulsa = fract((τ − t)·f),
// pa se pulsevi kreću stvarnom brzinom vode (× faktor prikaza), usporavaju u granama i ubrzavaju u vertikalama.
// Učestalost f je stepen broja 2 izabran prema udaljenosti: razmak pulseva na ekranu ostaje čitljiv i izdaleka i izbliza,
// a brzina kretanja se pri tome ne mijenja.

export const flowUniforms = {
  uTime: { value: 0 },
  uShowFlow: { value: 1 },
  uThermal: { value: 0 },
  uSel: { value: -1 },
  uHover: { value: -1 },
  uFloor: { value: -9 },
  uGhost: { value: 0 },
  uFat: { value: 0 },
  uPx: { value: 0.0006 }, // ugao jednog piksela [rad]
};

const vertex = /* glsl */ `
  #include <common>
  #include <clipping_planes_pars_vertex>
  uniform float uFat;
  uniform float uPx;
  attribute float aInv; // 1 / brzina vode [s/m]
  varying float vW;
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
    vW = aInv * length(mvPosition.xyz) * uPx; // koliko sekundi putovanja vode pokriva jedan piksel; glatko i u koljenima
  }
`;

const fragment = /* glsl */ `
  #include <common>
  #include <clipping_planes_pars_fragment>
  uniform float uTime;
  uniform float uShowFlow;
  uniform float uThermal;
  uniform float uSel;
  uniform float uHover;
  uniform float uFloor;
  uniform float uGhost;
  varying float vW;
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

  // kometa: oštro čelo nizvodno, dug rep uzvodno
  float comet(float p) { return p * p * p * p * smoothstep(1.0, 0.94, p); }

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
      base = vec3(0.86, 0.20, 0.16);
    } else {
      base = vec3(0.20, 0.36, 0.86);
    }
    vec3 N = normalize(vN), V = normalize(vV);
    float nv = min(abs(dot(N, V)), 1.0); // >1 zbog zaokruživanja bi dalo pow(<0) i crne tačke
    float fres = pow(1.0 - nv, 2.4);
    vec3 L = normalize(vec3(0.35, 0.85, 0.45));
    float diff = 0.62 + 0.38 * max(dot(N, L), 0.0);
    float spec = pow(max(dot(N, normalize(L + V)), 0.0), 60.0);
    float alive = smoothstep(0.02, 0.12, vFlow);
    // stajaća voda je tamna i bez pulsa
    vec3 col = base * diff * mix(0.36, 0.86, alive);

    float w = max(vW, 1e-5);
    float lod = clamp(-log2(w * 60.0), -9.0, 1.0);
    float lo = floor(lod), f0 = exp2(lo);
    float mixo = smoothstep(0.35, 0.95, lod - lo);
    float streak = mix(comet(fract((vTau - uTime) * f0)), comet(fract((vTau - uTime) * f0 * 2.0)), mixo);
    float core = 0.35 + 0.65 * nv * nv;
    col += (base * 0.75 + vec3(0.22)) * streak * core * uShowFlow * alive * clamp(0.55 + vFlow * 0.5, 0.55, 1.0);
    col += vec3(1.0) * spec * 0.28;
    col = mix(col, col * 0.55, fres * 0.6);

    // selekcija / hover
    if (abs(vSeg - uSel) < 0.5) col = mix(col, vec3(1.25), 0.35 + 0.35 * fres);
    else if (abs(vSeg - uHover) < 0.5) col += vec3(0.25, 0.2, 0.12) * fres * 2.0;

    float a = 1.0;
    if (uFloor > -5.0 && vFloor > -1.5 && abs(vFloor - uFloor) > 0.5) a = 0.0;
    a *= mix(0.12, 1.0, vHi);
    a *= mix(1.0, 0.22, uGhost);
    if (a < 0.01) discard;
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
