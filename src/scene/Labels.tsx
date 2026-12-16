import { SyntheticEvent } from 'react';
import { Html } from '@react-three/drei';
import { MODEL, GEO, ROOM_NAMES } from '../engine/building';
import { SIDE_NAMES, Side, roomStates, sideLosses } from '../engine/rooms';
import { useSim } from '../store/useSim';
import { FloorGroup } from './FloorGroup';
import { skinKind } from './ThermalSkin';

// klik na oznaku ne smije doći do 3D scene (poništio bi izbor)
const stop = (e: SyntheticEvent) => e.stopPropagation();
const tag = (go: () => void) => ({ onPointerDown: stop, onPointerUp: stop, onClick: (e: SyntheticEvent) => { e.stopPropagation(); go(); } });

const n1 = (v: number) => v.toFixed(1).replace('.', ',');

/** 3D oznake: spratovi, stanovi ili prostorije (zavisno od nivoa), fasade, odabrani dio. */
export function Labels() {
  const cur = useSim((s) => s.cur), sel = useSim((s) => s.sel), view = useSim((s) => s.view), tSet = useSim((s) => s.inputs.tSet);
  const goFloor = useSim((s) => s.goFloor), select = useSim((s) => s.select), journey = useSim((s) => s.journey), highlight = useSim((s) => s.highlight);
  if (journey) return null;

  const aptId = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : sel?.kind === 'rad' ? MODEL.radiators[sel.idx].aptId : null;
  const avg = (f: number) => { const a = cur.apts.slice(f * 4, f * 4 + 4); return a.reduce((s, x) => s + x.ti, 0) / 4; };
  const skin = skinKind(view);
  const building = view.floor === null;

  let callout: { f: number | null; pos: [number, number, number]; title: string; value: string } | null = null;
  if (sel?.kind === 'rad') {
    const r = MODEL.radiators[sel.idx], st = cur.rads[sel.idx];
    callout = { f: MODEL.aptById[r.aptId].floor, pos: [r.pos[0], r.pos[1] + 0.42, r.pos[2]], title: `Radijator ${r.id.slice(-2)} · stan ${+r.aptId.slice(1)}`, value: `${n1(st.tIn)} / ${n1(st.tOut)} °C · ${Math.round(st.q)} W` };
  } else if (sel?.kind === 'seg') {
    const g = MODEL.segs[sel.idx], st = cur.segs[sel.idx], i = Math.max(1, Math.floor(g.pts.length / 2)), a = g.pts[i - 1], b = g.pts[i];
    const y = (a[1] + b[1]) / 2;
    callout = { f: y > 0 ? Math.min(4, Math.floor(y / 3)) : null, pos: [(a[0] + b[0]) / 2, y + 0.12, (a[2] + b[2]) / 2], title: `${g.dn} · ${g.kind === 'supply' || g.kind === 'primS' ? 'polaz' : 'povrat'}`, value: `${n1(st.t0)} °C · ${st.v.toFixed(2).replace('.', ',')} m/s` };
  } else if (sel?.kind === 'substation') {
    const [x, y, z] = MODEL.substation.pos;
    callout = { f: null, pos: [x, y + 0.9, z], title: 'Podstanica', value: `${n1(cur.tSup)} / ${n1(cur.tRet)} °C · ${n1(cur.P / 1000)} kW` };
  }
  const losses = sideLosses(cur);
  const sides: Side[] = highlight?.kind === 'side' ? [highlight.side] : view.mode === 'gubici' || skin === 'gubici' ? ['J', 'I'] : [];
  const at: Record<Side, [number, number, number]> = { J: [-5, 16.6, 6.6], S: [-5, 16.6, -6.6], I: [12.6, 16.6, 0], Z: [-12.6, 16.6, 0] };

  return (
    <>
      {building && view.mode !== 'puni' && [0, 1, 2, 3, 4].map((f) => (
        <FloorGroup key={f} f={f}>
          <Html position={[GEO.L / 2 + 0.9, f * GEO.FH + 1.5, GEO.W / 2 + 0.5]} zIndexRange={[10, 0]}>
            <button title={`Otvori sprat E${f + 1}`} {...tag(() => goFloor(f))} className="el-floortag"><span className="el-floortag__id">E{f + 1}</span><span className="el-floortag__v">{n1(avg(f))} °C</span></button>
          </Html>
        </FloorGroup>
      ))}
      {view.floor !== null && view.floor >= 0 && (
        <FloorGroup key={`l${view.floor}`} f={view.floor}>
          {!aptId && MODEL.apartments.filter((a) => a.floor === view.floor).map((a) => (
            <Html key={a.id} center position={[a.center[0], a.floor * 3 + 1.4, a.center[2]]} zIndexRange={[10, 0]}>
              <button {...tag(() => select({ kind: 'apt', id: a.id }))} className="el-roomtag"><span>Stan {a.num}</span><b>{n1(cur.apts[a.num - 1].ti)} °C</b></button>
            </Html>
          ))}
          {aptId && sel?.kind !== 'rad' && MODEL.aptById[aptId].rooms.map((r, i) => {
            const a = MODEL.aptById[aptId], on = sel?.kind === 'room' && sel.room === r.kind;
            return (
              <Html key={r.kind} center position={[a.sx * (GEO.CORE + (r.u0 + r.u1) / 2), a.floor * 3 + 1.1, a.sz * (GEO.W / 2 - (r.w0 + r.w1) / 2)]} zIndexRange={[10, 0]}>
                <button {...tag(() => select({ kind: 'room', apt: aptId, room: r.kind }))} className={`el-roomtag ${on ? 'is-active' : ''}`}><span>{ROOM_NAMES[r.kind]}</span><b>{n1(roomStates(cur, tSet)[a.num - 1][i].t)} °C</b></button>
              </Html>
            );
          })}
        </FloorGroup>
      )}
      {(building || view.floor === -1) && !sel && view.mode !== 'puni' && !skin && (
        <Html position={[MODEL.substation.pos[0] - 4.5, MODEL.substation.pos[1] + 0.6, MODEL.substation.pos[2]]} zIndexRange={[10, 0]}>
          <button {...tag(() => select({ kind: 'substation' }))} className="el-floortag"><span className="el-floortag__id">Podstanica</span></button>
        </Html>
      )}
      {building && sides.map((s) => {
        const l = losses.find((x) => x.side === s)!;
        return <FloorGroup key={s} f={4}><Html center position={at[s]} zIndexRange={[12, 0]}><div className="el-roomtag"><span>{SIDE_NAMES[s]} fasada</span><b>{n1(l.total / 1000)} kW</b></div></Html></FloorGroup>;
      })}
      {callout && (
        <FloorGroup key={`c${callout.f}`} f={callout.f ?? 0}>
          <Html position={callout.pos} zIndexRange={[14, 0]} center>
            <div className="el-callout"><div className="el-callout__t">{callout.title}</div><div className="el-callout__v">{callout.value}</div></div>
          </Html>
        </FloorGroup>
      )}
    </>
  );
}
