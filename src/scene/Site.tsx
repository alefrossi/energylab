// Teren kao isječak makete: zgrada stoji ukopana u tlo, a presjek kroz teren pokazuje podrum i podstanicu.
import { useMemo } from 'react';
import * as THREE from 'three';
import { useSim } from '../store/useSim';
import { buildSite } from './shellGeometry';
import { FadeLines, FadeMesh } from './Fade';
import { skinKind } from './ThermalSkin';

export function Site() {
  const view = useSim((s) => s.view);
  const g = useMemo(buildSite, []);
  const solid = (view.mode === 'puni' || !!skinKind(view)) && view.floor === null;
  const op = solid ? 1 : 0, cap = view.section.on, dark = !!skinKind(view);
  const c = (a: string, b: string) => (dark ? b : a);
  return (
    <group>
      <FadeMesh side={THREE.DoubleSide} geometry={g.soil} t={{ op, color: c('#5F564B', '#1D2225'), cap: '#6E5E4C', rough: 1 }} cap={cap} pattern={4} grain={0.35} receiveShadow />
      <FadeMesh side={THREE.DoubleSide} geometry={g.grass} t={{ op, color: c('#6C7562', '#23282B'), rough: 1 }} grain={0.35} receiveShadow />
      <FadeMesh geometry={g.pave} t={{ op, color: c('#9B9C98', '#2C3236'), rough: 0.95 }} grain={0.18} receiveShadow />
      <FadeMesh geometry={g.road} t={{ op, color: c('#4C5053', '#1E2326'), rough: 0.95 }} grain={0.25} receiveShadow />
      <FadeMesh geometry={g.marks} t={{ op: op * 0.8, color: c('#C9CCCB', '#30363A') }} />
      <FadeMesh geometry={g.steps} t={{ op, color: c('#A9A8A2', '#2C3236') }} receiveShadow castShadow />
      <FadeLines geometry={g.rim} op={solid ? 0.25 : view.floor === null ? 0.16 : 0} color="#8C989F" />
    </group>
  );
}
