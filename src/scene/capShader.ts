// Presjek s ispunom: tamo gdje ravan siječe materijal vidi se puna površina sa šrafurom, a ne šuplja kutija.
// Unutrašnja strana tijela, gledana kroz rez, ima tačno obris presječene površine, pa se na nju crta ispuna
// izračunata na samoj ravni reza (boja i šrafura). Radi bez dodatnih prolaza i bez izmjene geometrije.
import * as THREE from 'three';

/** zajedničke vrijednosti, mijenja ih samo ClipDriver */
export const capU = {
  uCutY: { value: 1000 },
  uSec: { value: new THREE.Vector4(0, 0, 0, 1000) },
  uSide: { value: new THREE.Vector4(1000, 1000, 1000, 1000) }, // dokle se vide vanjski zidovi J, S, I, Z (bliži kameri se spuštaju)
};

/** 0 bez šrafure, 1 zid, 2 izolacija, 3 beton, 4 tlo */
export type Pattern = 0 | 1 | 2 | 3 | 4;

export function patchShell(m: THREE.MeshStandardMaterial, pattern: Pattern, grain: number, capColor: THREE.Color) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, capU, { uCapCol: { value: capColor }, uPat: { value: pattern }, uGrain: { value: grain } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nattribute vec3 aLo, aHi;\nflat varying vec3 vLo, vHi;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvLo = (modelMatrix * vec4(aLo, 1.0)).xyz; vHi = (modelMatrix * vec4(aHi, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vWp;
        flat varying vec3 vLo, vHi;
        uniform float uCutY, uPat, uGrain;
        uniform vec4 uSec, uSide;
        uniform vec3 uCapCol;
        uniform mat4 projectionMatrix;
        float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float vnoise(vec3 x) {
          vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float sideH(vec3 p) {
          float h = uCutY;
          if (p.z > 5.68) h = min(h, uSide.x);
          if (p.z < -5.68) h = min(h, uSide.y);
          if (p.x > 11.68) h = min(h, uSide.z);
          if (p.x < -11.68) h = min(h, uSide.w);
          return h;
        }
        // linija širine ~1 px na razmaku s; nestaje kad je razmak premalen za ekran
        float hatchLine(float c, float s, float w) {
          float q = c / s, fw = max(fwidth(q), 1e-5), d = abs(fract(q) - 0.5);
          return (1.0 - smoothstep(w / s, w / s + fw * 1.2, d)) * (1.0 - smoothstep(0.22, 0.5, fw));
        }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        #ifdef CAP
        if (vWp.y > sideH(vWp)) discard;
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uGrain > 0.0) {
          float px = length(fwidth(vWp));
          float g = (vnoise(vWp * 0.7) - 0.5) * 0.5 + (vnoise(vWp * 26.0) - 0.5) * 0.6 * (1.0 - smoothstep(0.012, 0.04, px));
          diffuseColor.rgb *= 1.0 + g * uGrain;
        }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        #ifdef CAP
        gl_FragDepth = gl_FragCoord.z;
        {
          vec3 ro = cameraPosition, rd = vWp - ro, n = vec3(0.0, 1.0, 0.0);
          float t = -1.0, hy = sideH(vWp);
          if (ro.y > hy && rd.y < 0.0) t = (hy - ro.y) / rd.y;
          float ds = dot(uSec.xyz, ro) + uSec.w;
          if (ds < 0.0) { float ts = -ds / dot(uSec.xyz, rd); if (ts > t) { t = ts; n = abs(uSec.xyz); } }
          vec3 p = ro + rd * clamp(t, 0.0, 1.0);
          vec2 q = n.y > 0.5 ? p.xz : n.x > 0.5 ? p.zy : p.xy;
          float a = (q.x + q.y) * 0.7071, b = (q.x - q.y) * 0.7071, ink = 0.0;
          if (uPat > 3.5) { float m3 = fract(a / 0.9); ink = hatchLine(a, 0.15, 0.008) * step(m3, 0.5) * 0.55; }
          else if (uPat > 2.5) ink = hatchLine(a, 0.09, 0.004) * 0.35;
          else if (uPat > 1.5) ink = max(hatchLine(a, 0.07, 0.004), hatchLine(b, 0.07, 0.004)) * 0.6;
          else if (uPat > 0.5) ink = hatchLine(a, 0.11, 0.006) * 0.75;
          // presjek postoji samo ako tačka na ravni reza leži u samoj kutiji; inače je to pukotina na spoju dvije kutije
          bool cutHere = t > 0.0 && t <= 1.0 && all(greaterThan(p, vLo - 0.003)) && all(lessThan(p, vHi + 0.003));
          if (!gl_FrontFacing && !cutHere) gl_FragDepth = min(1.0, gl_FragCoord.z + 2e-6);
          if (!gl_FrontFacing && cutHere) {
            gl_FragColor.rgb = mix(uCapCol, uCapCol * 0.32, ink);
            // dubina ostaje na stvarnoj stijenki (da puno tijelo ispred nje pobijedi), uz mali pomak ka kameri zbog susjednih kutija
            vec4 c = projectionMatrix * viewMatrix * vec4(vWp - rd * 0.0004, 1.0);
            gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0);
          }
        }
        #endif`);
  };
  m.customProgramCacheKey = () => 'shell-cap-4';
}

export function setCap(m: THREE.MeshStandardMaterial, on: boolean) {
  if (!!m.defines?.CAP === on) return;
  m.defines = { ...m.defines }; 
  if (on) m.defines.CAP = 1; else delete m.defines.CAP;
  m.needsUpdate = true;
}
