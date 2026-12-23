import { ReactNode, SyntheticEvent, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { MODEL, GEO, ROOM_NAMES } from '../engine/building';
import { SIDE_NAMES, Side, roomStates, sideLosses } from '../engine/rooms';
import { useSim } from '../store/useSim';
import { FloorGroup } from './FloorGroup';
import { anchorOfShow } from './anchor';
import { skinKind } from './ThermalSkin';
import { SENSORS } from './Substation';

const n1 = (v: number) => v.toFixed(1).replace('.', ',');
// klik na oznaku ne smije doći do 3D scene (poništio bi izbor)
const stop = (e: SyntheticEvent) => e.stopPropagation();
const tag = (go: () => void) => ({ onPointerDown: stop, onPointerUp: stop, onClick: (e: SyntheticEvent) => { e.stopPropagation(); go(); } });

/** Visinska kota sa tehničkog crteža: trougao, linija, visina i oznaka sprata. */
function Kota({ y, name, go }: { y: number; name: string; go: () => void }) {
  return (
    <button className="dr kota" title={`Otvori sprat ${name}`} {...tag(go)}>
      <svg width="34" height="18"><path d="M0 17.5H34" stroke="#C3C9CC" /><path d="M10 17.5L4 7.5H16Z" fill="none" stroke="#E6E8E8" strokeWidth="1.2" /></svg>
      <span className="kota__t">{y === 0 ? '±0,00' : `+${y.toFixed(2).replace('.', ',')}`} <b>{name}</b></span>
    </button>
  );
}

const v = new THREE.Vector3();
/** pomjera se na onaj ugao zgrade koji je na ekranu najdesniji, pa kota nikad ne pada preko fasade */
function RightEdge({ y, children }: { y: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    let best = -Infinity, bx = 12, bz = 6;
    for (const x of [-12.5, 12.5]) for (const z of [-7.8, -6.4, 6.4, 7.8]) {
      if (z === -7.8) continue; // balkoni su samo na jugu
      v.set(x, 7, z).project(camera);
      if (v.x > best) { best = v.x; bx = x; bz = z; }
    }
    ref.current?.position.set(bx, y, bz);
  });
  return <group ref={ref}>{children}</group>;
}

/** Oznake na crtežu zavise od nivoa: kote na zgradi, stanovi na spratu, prostorije u stanu. */
export function Labels() {
  const cur = useSim((s) => s.cur), sel = useSim((s) => s.sel), view = useSim((s) => s.view), tSet = useSim((s) => s.inputs.tSet);
  const goFloor = useSim((s) => s.goFloor), select = useSim((s) => s.select), journey = useSim((s) => s.journey), highlight = useSim((s) => s.highlight);
  const insights = useSim((s) => s.insights), finding = useSim((s) => s.finding), openFinding = useSim((s) => s.openFinding), hidden = useSim((s) => s.uiHidden), comm = useSim((s) => s.inputs.faults.commLoss);
  if (journey || hidden) return null;

  const aptId = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : sel?.kind === 'rad' || sel?.kind === 'trv' ? MODEL.radiators[sel.idx].aptId : null;
  const building = view.floor === null;
  const losses = sideLosses(cur);
  const sides: Side[] = highlight?.kind === 'side' ? [highlight.side] : skinKind(view) === 'gubici' ? ['J', 'I'] : [];
  const at: Record<Side, [number, number, number]> = { J: [-5, 16.4, 6.4], S: [-5, 16.4, -6.4], I: [12.4, 16.4, 0], Z: [-12.4, 16.4, 0] };

  return (
    <>
      {building && [0, 1, 2, 3, 4].map((f) => (
        <FloorGroup key={f} f={f}>
          <RightEdge y={f * GEO.FH}><Html zIndexRange={[6, 0]}><Kota y={f * GEO.FH} name={`E${f + 1}`} go={() => goFloor(f)} /></Html></RightEdge>
        </FloorGroup>
      ))}
      {!building && view.floor! >= 0 && (
        <FloorGroup key={`l${view.floor}`} f={view.floor!}>
          {!aptId && MODEL.apartments.filter((a) => a.floor === view.floor).map((a) => (
            <Html key={a.id} center position={[a.center[0], a.floor * 3 + 1.4, a.center[2]]} zIndexRange={[6, 0]}>
              <button {...tag(() => select({ kind: 'apt', id: a.id }))} className="dr dr--p"><b>Stan {a.num}</b> <span>{n1(cur.apts[a.num - 1].ti)} °C</span></button>
            </Html>
          ))}
          {aptId && (sel?.kind === 'apt' || sel?.kind === 'room') && MODEL.aptById[aptId].rooms.map((r, i) => {
            const a = MODEL.aptById[aptId], on = sel.kind === 'room' && sel.room === r.kind;
            return (
              <Html key={r.kind} center position={[a.sx * (GEO.CORE + (r.u0 + r.u1) / 2), a.floor * 3 + 0.9, a.sz * (GEO.W / 2 - (r.w0 + r.w1) / 2)]} zIndexRange={[6, 0]}>
                <button {...tag(() => select({ kind: 'room', apt: aptId, room: r.kind }))} className={`dr dr--p ${on ? 'is-on' : ''}`}><b>{ROOM_NAMES[r.kind]}</b> <span>{n1(roomStates(cur, tSet)[a.num - 1][i].t)} °C</span></button>
              </Html>
            );
          })}
        </FloorGroup>
      )}
      {building && sides.map((s) => (
        <FloorGroup key={s} f={4}><Html center position={at[s]} zIndexRange={[6, 0]}><div className="dr dr--p !cursor-default"><b>{SIDE_NAMES[s]} fasada</b> <span>{n1(losses.find((x) => x.side === s)!.total / 1000)} kW</span></div></Html></FloorGroup>
      ))}
      {/* mjerna mjesta podstanice: vrijednosti su iz simulacije, pa ih prekid veze sakriva kao i na mjeraču */}
      {(sel?.kind === 'substation' || sel?.kind === 'pump') && SENSORS.slice(0, 4).map((s) => (
        <Html key={s.id} position={[s.at[0] + s.dir[0] * 0.14, s.at[1] + s.dir[1] * 0.18, s.at[2]]} zIndexRange={[9, 9]}>
          <div className={`tagm ${s.dir[0] < 0 || s.id === 'T2' ? 'tagm--l' : ''}`} title={`${s.name}, simulacija`}><b>{s.id}</b>{comm ? '– –' : n1({ T1: cur.tPrim, T2: cur.tPrimRet, T3: cur.tSup, T4: cur.tRet }[s.id]!)}<i>°C</i></div>
        </Html>
      ))}
      {/* nalazi asistenta: broj na dijelu zgrade o kojem se radi */}
      {building && !sel && insights.map((it, i) => {
        const p = it.show && anchorOfShow(it.show);
        return p && <Html key={it.id} center position={p} zIndexRange={[7, 0]}><button title={it.title} {...tag(() => openFinding(finding === it.id ? null : it.id))} className={`mark ${finding === it.id ? 'is-on' : ''}`}>{i + 1}</button></Html>;
      })}
    </>
  );
}
