import { useMemo } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useSim, ViewMode as VM, cutOpen } from '../store/useSim';
import { calcAssembly } from '../engine/envelope';
import { GEO } from '../engine/building';
import { buildShell, edgesOf, outlineOf } from './shellGeometry';
import { FadeLines, FadeMesh, FadeTarget } from './Fade';
import { C } from './theme';
import { FloorGroup } from './FloorGroup';
import { skinKind } from './ThermalSkin';

type ViewMode = VM | 'presjek';
type Cat = 'wall' | 'ins' | 'slab' | 'frames' | 'glass' | 'sills' | 'balcony' | 'balconyGlass' | 'partitions' | 'stairs' | 'roof' | 'roofIns' | 'basement';

interface Ctx {
  mode: ViewMode;
  insColor: string;
  roofInsColor: string;
  frameColor: string;
  glassTint: string;
  skin: boolean;
  focus: boolean;
  model: boolean;
  sel: string | null;
}

function target(cat: Cat, c: Ctx): FadeTarget {
  const m = c.mode;
  const selGlow = (k: string): Partial<FadeTarget> => (c.sel === k ? { emissive: C.amber, ei: 0.22 } : {});
  if (c.skin) {
    // ispod termalne kože: tamna neutralna zgrada (stubište i krovna kućica nisu dio proračuna stanova)
    switch (cat) {
      case 'wall': case 'ins': case 'roof': case 'roofIns': return { op: 1, color: '#2B3036' };
      case 'slab': return { op: 1, color: '#22262B' };
      case 'frames': case 'sills': return { op: 1, color: '#1B1E22' };
      case 'glass': return { op: 0.9, color: '#15181C' };
      case 'balcony': return { op: 0.55, color: '#3A3F46' };
      case 'balconyGlass': return { op: 0.05, color: '#8FB6C9' };
      case 'basement': return { op: 0.15, color: C.concrete };
      default: return { op: 0, color: '#888' };
    }
  }
  const full = m === 'puni' || m === 'presjek';
  if (full) {
    const sec = m === 'presjek';
    switch (cat) {
      case 'wall': return { op: 1, color: C.render, cap: '#B4614A', ...selGlow('wall') };
      case 'ins': return { op: 1, color: C.render, cap: c.insColor, ...selGlow('wall') };
      case 'slab': return { op: 1, color: C.slab, cap: '#9A9C9D', ...selGlow('floor') };
      case 'frames': return { op: 1, color: c.frameColor, rough: 0.5, ...selGlow('windows') };
      case 'glass': return { op: 0.42, color: c.glassTint, rough: 0.05, metal: 0.6, ...selGlow('windows') };
      case 'sills': return { op: 1, color: '#9A9690' };
      case 'balcony': return { op: 1, color: '#A7A196', rough: 0.7 };
      case 'balconyGlass': return { op: 0.22, color: '#A9C6D3', rough: 0.05, metal: 0.4 };
      case 'partitions': return { op: sec ? 1 : 0, color: '#DDD8CE', cap: '#B98872' };
      case 'stairs': return { op: 1, color: '#A9A398' };
      case 'roof': return { op: 1, color: C.roof, cap: '#8F9192', ...selGlow('roof') };
      case 'roofIns': return { op: 1, color: C.roof, cap: c.roofInsColor, ...selGlow('roof') };
      case 'basement': return { op: 1, color: C.concrete, cap: '#8A8D8F' };
    }
  }
  if (m === 'zicani') return { op: 0, color: '#888' };
  const inst = m === 'instalacija';
  const g = inst ? 0.35 : 1;
  // nivo sprata: otvorena maketa. Zidovi su puni i presječeni, a oni prema kameri spušteni (vidi ClipDriver).
  if (c.model) switch (cat) {
    case 'wall': return { op: 1, color: '#A4ABAF', cap: '#E4E7E8', rough: 0.95 };
    case 'ins': return { op: 1, color: '#A4ABAF', cap: c.insColor, rough: 0.95 };
    case 'partitions': return { op: 1, color: '#99A1A6', cap: '#CDD2D5', rough: 0.95 };
    case 'slab': return { op: 1, color: '#565E64', cap: '#7F878C', rough: 0.95 };
    case 'frames': return { op: 1, color: '#6B7479' };
    case 'glass': return { op: 0.3, color: c.glassTint, rough: 0.05, metal: 0.4 };
    case 'sills': return { op: 1, color: '#8B9398' };
    case 'balcony': return { op: 1, color: '#4E565B' };
    case 'balconyGlass': return { op: 0.14, color: '#A9C6D3' };
    case 'stairs': return { op: 1, color: '#7C858A' };
    case 'basement': return { op: 1, color: '#6A7277', cap: '#C2C8CB', rough: 0.95 };
    default: return { op: 0, color: '#888' };
  }
  // razdvojeni spratovi: ploče se čitaju kao police, ostalo je providno
  if (c.focus && !inst) switch (cat) {
    case 'slab': return { op: 0.9, color: '#3F474D' };
    case 'partitions': return { op: 0.3, color: '#B9C4CF' };
    case 'wall': return { op: 0.1, color: C.ghost };
    case 'stairs': return { op: 0.6, color: '#7F8891' };
    case 'roof': return { op: 0.9, color: '#3F474D' };
  }
  // cijela zgrada: omotač je tanko staklo, spratovi se čitaju po pločama, a instalacija je u prvom planu
  switch (cat) {
    case 'wall': return { op: 0.05 * g, color: C.ghost, ...selGlow('wall') };
    case 'ins': return { op: 0.1 * g, color: c.insColor };
    case 'slab': return { op: 0.13 * g, color: '#8FA3B0', ...selGlow('floor') };
    case 'frames': return { op: 0, color: c.frameColor };
    case 'glass': return { op: 0.09 * g, color: '#9CC4DA' };
    case 'balcony': return { op: 0.1 * g, color: C.ghost };
    case 'stairs': return { op: 0.07 * g, color: C.ghost };
    case 'roof': return { op: 0.09 * g, color: '#8FA3B0', ...selGlow('roof') };
    case 'roofIns': return { op: 0.14 * g, color: c.roofInsColor };
    case 'basement': return { op: 0.07 * g, color: '#8FA3B0' };
  }
  return { op: 0, color: '#888' };
}

function edgeOp(mode: ViewMode) {
  switch (mode) {
    case 'puni': return 0;
    case 'presjek': return 0;
    case 'rendgen': return 0.5;
    case 'termalna': return 0.3;
    case 'instalacija': return 0.24;
    case 'zicani': return 0.75;
  }
}

const GRAIN = { wall: 0.16, slab: 0.2 };

/** faktor neprozirnosti za izolovanu etažu */
function floorFactor(f: number, focus: number | null): number {
  if (focus === null) return 1;
  return f === focus ? 1 : 0;
}

export function BuildingShell() {
  const view = useSim((s) => s.view);
  const inputs = useSim((s) => s.inputs);
  const base = useSim((s) => s.base);
  const sel = useSim((s) => s.sel);
  const select = useSim((s) => s.select);

  const env = view.before ? base.envelope : inputs.envelope;
  const win = view.before ? base.win : inputs.win;
  const wallCalc = calcAssembly(env.wall);
  const roofCalc = calcAssembly(env.roof);
  const insLayer = env.wall.layers.filter((l) => l.isNew).sort((a, b) => b.d - a.d)[0];
  const roofLayer = env.roof.layers.filter((l) => l.isNew).sort((a, b) => b.d - a.d)[0];
  const dIns = Math.round(wallCalc.dNew * 1000) / 1000;
  const dRoof = Math.round(roofCalc.dNew * 1000) / 1000;

  const shell = useMemo(() => buildShell(dIns, dRoof, win.panes), [dIns, dRoof, win.panes]);
  const edges = useMemo(() => ({
    out: shell.floors.map((_, f) => outlineOf(f, dIns)),
    floors: shell.floors.map((f) => ({ wall: edgesOf(f.wall), ins: edgesOf(f.ins), slab: edgesOf(f.slab), parts: edgesOf(f.partitions), frames: edgesOf(f.frames), balcony: edgesOf(f.balcony) })),
    roof: edgesOf(shell.roof), basement: edgesOf(shell.basement), canopy: edgesOf(shell.canopy),
  }), [shell, dIns]);

  const skin = !!skinKind(view), wire = view.mode === 'zicani';
  const model = view.floor !== null && !skin && !wire && view.mode !== 'puni';
  const cap = view.section.on || model;
  const cast = view.mode === 'puni' || skin; // providan omotač ne baca sjenu
  const ctx: Ctx = {
    model,
    mode: cutOpen(view) ? 'presjek' : view.mode,
    insColor: insLayer?.color ?? '#E9E5D8',
    roofInsColor: roofLayer?.color ?? '#E9E5D8',
    frameColor: win.frameColor,
    glassTint: win.glassTint,
    skin,
    focus: view.floor !== null || view.gaps.some((g) => g > 0.4),
    sel: sel?.kind === 'envelope' ? sel.el : sel?.kind === 'windows' ? 'windows' : null,
  };
  const pickShell = view.mode === 'puni' || ctx.skin;
  const eOp = ctx.skin ? 0.35 : edgeOp(ctx.mode);
  const eCol = ctx.skin ? '#0A0B0D' : C.edge;

  const click = (k: 'wall' | 'roof' | 'floor' | 'windows') => (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return;
    e.stopPropagation();
    if (k === 'windows') select({ kind: 'windows' }, false);
    else select({ kind: 'envelope', el: k }, false);
  };

  // uz izabranu podstanicu ili pumpu podrum je pun prostor, a ne staklo
  const inBasement = view.floor === null && (sel?.kind === 'substation' || sel?.kind === 'pump') && !skin && !wire;
  const T = (cat: Cat, f: number | null): FadeTarget => {
    if (cat === 'basement' && inBasement && view.mode !== 'puni') return { op: 1, color: '#59636A', rough: 0.95 };
    const t = target(cat, ctx);
    const ff = f === null ? (view.floor === null ? 1 : cat === 'basement' ? (view.floor === -1 ? 1 : 0) : 0) : floorFactor(f, view.floor);
    return { ...t, op: t.op * ff };
  };
  const eF = (f: number | null) => eOp * (view.floor === null ? 1 : f === view.floor ? 1.3 : f !== null && f < view.floor ? 0.28 : 0);
  const wF = (f: number | null) => (wire ? eF(f) : 0);

  return (
    <group>
      {shell.floors.map((g, f) => (
        <FloorGroup key={f} f={f}>
          <FadeMesh side={THREE.DoubleSide} geometry={g.wall} t={T('wall', f)} pickable={pickShell} onClick={click('wall')} castShadow={cast} receiveShadow cap={cap} pattern={1} grain={GRAIN.wall} />
          <FadeMesh side={THREE.DoubleSide} geometry={g.ins} t={T('ins', f)} pickable={pickShell} onClick={click('wall')} castShadow={cast} receiveShadow cap={cap} pattern={2} grain={GRAIN.wall} />
          <FadeMesh side={THREE.DoubleSide} geometry={g.slab} t={T('slab', f)} pickable={pickShell && f === 0} onClick={click('floor')} receiveShadow cap={cap} pattern={3} grain={GRAIN.slab} />
          <FadeMesh geometry={g.frames} t={T('frames', f)} pickable={pickShell} onClick={click('windows')} cap={model} receiveShadow />
          <FadeMesh geometry={g.glass} t={T('glass', f)} pickable={pickShell} onClick={click('windows')} renderOrder={3} cap={model} />
          <FadeMesh geometry={g.sills} t={T('sills', f)} cap={model} castShadow={cast} />
          <FadeMesh geometry={g.balcony} t={T('balcony', f)} castShadow={cast} receiveShadow cap={cap} grain={GRAIN.slab} />
          <FadeMesh geometry={g.balconyGlass} t={T('balconyGlass', f)} renderOrder={3} />
          <FadeMesh side={THREE.DoubleSide} geometry={g.partitions} t={T('partitions', f)} cap={cap} pattern={1} receiveShadow castShadow={cast || model} />
          <FadeMesh geometry={g.stairs} t={T('stairs', f)} cap={cap} receiveShadow />
          <FadeLines geometry={edges.out[f].frame} op={eF(f)} color={eCol} />
          <FadeLines geometry={edges.out[f].openings} op={wire || model ? 0 : eF(f) * 0.42} color={eCol} />
          <FadeLines geometry={edges.floors[f].wall} op={wF(f)} color={eCol} />
          <FadeLines geometry={edges.floors[f].ins} op={wF(f) * 0.6} color={eCol} />
          <FadeLines geometry={edges.floors[f].slab} op={wF(f)} color={eCol} />
          <FadeLines geometry={edges.floors[f].parts} op={wF(f) * 0.7} color={eCol} />
          <FadeLines geometry={edges.floors[f].frames} op={wF(f) * 0.5} color={eCol} />
          <FadeLines geometry={edges.floors[f].balcony} op={wire ? wF(f) * 0.8 : model ? 0 : eF(f) * 0.6} color={eCol} />
        </FloorGroup>
      ))}
      <FloorGroup f={5}>
      <FadeLines geometry={edges.roof} op={eF(null) * (wire ? 1 : 0.6)} color={eCol} />
      <FadeMesh side={THREE.DoubleSide} geometry={shell.roof} t={T('roof', null)} pickable={pickShell} onClick={click('roof')} castShadow={cast} receiveShadow cap={cap} pattern={3} grain={GRAIN.slab} />
      <FadeMesh geometry={shell.roofIns} t={T('roofIns', null)} pickable={pickShell} onClick={click('roof')} side={THREE.DoubleSide} cap={cap} pattern={2} grain={GRAIN.slab} receiveShadow />
      </FloorGroup>
      <FadeMesh side={THREE.DoubleSide} geometry={shell.basement} t={T('basement', null)} cap={cap} pattern={3} grain={GRAIN.slab} receiveShadow />
      <FadeMesh geometry={shell.canopy} t={T('balcony', null)} castShadow={cast} />
      <FadeLines geometry={edges.basement} op={eF(null) * 0.8} color={eCol} />
      <FadeLines geometry={edges.canopy} op={eF(null)} color={eCol} />
    </group>
  );
}
