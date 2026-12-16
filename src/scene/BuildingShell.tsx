import { useMemo } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useSim, ViewMode as VM, cutOpen } from '../store/useSim';
import { calcAssembly } from '../engine/envelope';
import { GEO } from '../engine/building';
import { buildShell, edgesOf } from './shellGeometry';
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
      case 'wall': return { op: 1, color: sec ? '#B9533A' : C.render, ...selGlow('wall') };
      case 'ins': return { op: 1, color: sec ? c.insColor : C.render, ...selGlow('wall') };
      case 'slab': return { op: 1, color: C.slab, ...selGlow('floor') };
      case 'frames': return { op: 1, color: c.frameColor, rough: 0.5, ...selGlow('windows') };
      case 'glass': return { op: 0.42, color: c.glassTint, rough: 0.05, metal: 0.6, ...selGlow('windows') };
      case 'sills': return { op: 1, color: '#9A9690' };
      case 'balcony': return { op: 1, color: '#A7A196', rough: 0.7 };
      case 'balconyGlass': return { op: 0.22, color: '#A9C6D3', rough: 0.05, metal: 0.4 };
      case 'partitions': return { op: sec ? 1 : 0, color: '#E4DED3' };
      case 'stairs': return { op: 1, color: '#A9A398' };
      case 'roof': return { op: 1, color: C.roof, ...selGlow('roof') };
      case 'roofIns': return { op: 1, color: sec ? c.roofInsColor : C.roof, ...selGlow('roof') };
      case 'basement': return { op: 1, color: C.concrete };
    }
  }
  if (m === 'zicani') return { op: 0, color: '#888' };
  const inst = m === 'instalacija';
  const g = inst ? 0.35 : 1;
  // nivo sprata: tlocrt i pregrade postaju čitljivi
  if (c.focus && !inst) switch (cat) {
    case 'slab': return { op: 0.92, color: '#3A4149' };
    case 'partitions': return { op: 0.42, color: '#B9C4CF' };
    case 'wall': return { op: 0.16, color: C.ghost };
    case 'stairs': return { op: 0.6, color: '#7F8891' };
    case 'roof': return { op: 0.9, color: '#3A4149' };
  }
  switch (cat) {
    case 'wall': return { op: 0.07 * g, color: C.ghost, ...selGlow('wall') };
    case 'ins': return { op: 0.16 * g, color: c.insColor };
    case 'slab': return { op: 0.1 * g, color: C.ghost, ...selGlow('floor') };
    case 'frames': return { op: 0.22 * g, color: c.frameColor };
    case 'glass': return { op: 0.05 * g, color: c.glassTint };
    case 'sills': return { op: 0.15 * g, color: C.ghost };
    case 'balcony': return { op: 0.12 * g, color: C.ghost };
    case 'balconyGlass': return { op: 0.04 * g, color: C.ghost };
    case 'partitions': return { op: 0.06 * g, color: C.ghost };
    case 'stairs': return { op: 0.12 * g, color: C.ghost };
    case 'roof': return { op: 0.08 * g, color: C.ghost, ...selGlow('roof') };
    case 'roofIns': return { op: 0.16 * g, color: c.roofInsColor };
    case 'basement': return { op: 0.06 * g, color: C.ghost };
  }
  return { op: 0, color: '#888' };
}

function edgeOp(mode: ViewMode) {
  switch (mode) {
    case 'puni': return 0.07;
    case 'presjek': return 0.12;
    case 'rendgen': return 0.3;
    case 'termalna': return 0.2;
    case 'instalacija': return 0.11;
    case 'zicani': return 0.75;
  }
}

/** faktor neprozirnosti za izolovanu etažu */
function floorFactor(f: number, focus: number | null): number {
  if (focus === null) return 1;
  if (f === focus) return 1;
  return f > focus ? 0.0 : 0.12;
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
    floors: shell.floors.map((f) => ({ wall: edgesOf(f.wall), ins: edgesOf(f.ins), slab: edgesOf(f.slab), parts: edgesOf(f.partitions), frames: edgesOf(f.frames), balcony: edgesOf(f.balcony) })),
    roof: edgesOf(shell.roof), basement: edgesOf(shell.basement), canopy: edgesOf(shell.canopy),
  }), [shell]);

  const ctx: Ctx = {
    mode: cutOpen(view) ? 'presjek' : view.mode,
    insColor: insLayer?.color ?? '#E9E5D8',
    roofInsColor: roofLayer?.color ?? '#E9E5D8',
    frameColor: win.frameColor,
    glassTint: win.glassTint,
    skin: !!skinKind(view),
    focus: view.floor !== null || view.gaps.some((g) => g > 0.4),
    sel: sel?.kind === 'envelope' ? sel.el : sel?.kind === 'windows' ? 'windows' : null,
  };
  const pickShell = view.mode === 'puni' || ctx.skin;
  const eOp = ctx.skin ? 0.35 : edgeOp(ctx.mode);
  const eCol = ctx.skin ? '#0A0B0D' : view.mode === 'puni' ? '#1A1C1F' : C.edge;

  const click = (k: 'wall' | 'roof' | 'floor' | 'windows') => (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return;
    e.stopPropagation();
    if (k === 'windows') select({ kind: 'windows' }, false);
    else select({ kind: 'envelope', el: k }, false);
  };

  const T = (cat: Cat, f: number | null): FadeTarget => {
    const t = target(cat, ctx);
    const ff = f === null ? (view.floor === null ? 1 : cat === 'basement' ? (view.floor === -1 ? 1 : 0.12) : 0) : floorFactor(f, view.floor);
    return { ...t, op: t.op * ff };
  };
  const eF = (f: number | null) => eOp * (f === null ? (view.floor === null ? 1 : 0.25) : view.floor === null ? 1 : f === view.floor ? 1.6 : f > view.floor ? 0 : 0.3);

  return (
    <group>
      {shell.floors.map((g, f) => (
        <FloorGroup key={f} f={f}>
          <FadeMesh side={THREE.DoubleSide} geometry={g.wall} t={T('wall', f)} pickable={pickShell} onClick={click('wall')} castShadow receiveShadow />
          <FadeMesh side={THREE.DoubleSide} geometry={g.ins} t={T('ins', f)} pickable={pickShell} onClick={click('wall')} castShadow />
          <FadeMesh side={THREE.DoubleSide} geometry={g.slab} t={T('slab', f)} pickable={pickShell && f === 0} onClick={click('floor')} receiveShadow />
          <FadeMesh geometry={g.frames} t={T('frames', f)} pickable={pickShell} onClick={click('windows')} />
          <FadeMesh geometry={g.glass} t={T('glass', f)} pickable={pickShell} onClick={click('windows')} renderOrder={3} />
          <FadeMesh geometry={g.sills} t={T('sills', f)} />
          <FadeMesh geometry={g.balcony} t={T('balcony', f)} castShadow />
          <FadeMesh geometry={g.balconyGlass} t={T('balconyGlass', f)} renderOrder={3} />
          <FadeMesh side={THREE.DoubleSide} geometry={g.partitions} t={T('partitions', f)} />
          <FadeMesh geometry={g.stairs} t={T('stairs', f)} />
          <FadeLines geometry={edges.floors[f].wall} op={eF(f)} color={eCol} />
          <FadeLines geometry={edges.floors[f].ins} op={eF(f) * 0.6} color={view.mode === 'rendgen' ? ctx.insColor : eCol} />
          <FadeLines geometry={edges.floors[f].slab} op={eF(f)} color={eCol} />
          <FadeLines geometry={edges.floors[f].parts} op={view.mode === 'puni' ? 0 : eF(f) * 0.7} color={eCol} />
          <FadeLines geometry={edges.floors[f].frames} op={view.mode === 'puni' ? 0 : eF(f) * 0.5} color={eCol} />
          <FadeLines geometry={edges.floors[f].balcony} op={eF(f) * 0.8} color={eCol} />
        </FloorGroup>
      ))}
      <FloorGroup f={5}>
      <FadeLines geometry={edges.roof} op={eF(null)} color={eCol} />
      <FadeMesh geometry={shell.roof} t={T('roof', null)} pickable={pickShell} onClick={click('roof')} castShadow receiveShadow />
      <FadeMesh geometry={shell.roofIns} t={T('roofIns', null)} pickable={pickShell} onClick={click('roof')} />
      </FloorGroup>
      <FadeMesh geometry={shell.basement} t={T('basement', null)} />
      <FadeMesh geometry={shell.canopy} t={T('balcony', null)} />
      <FadeLines geometry={edges.basement} op={view.mode === 'puni' ? 0 : eF(null) * 0.8} color={eCol} />
      <FadeLines geometry={edges.canopy} op={eF(null)} color={eCol} />
    </group>
  );
}
