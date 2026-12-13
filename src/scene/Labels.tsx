import { Html } from '@react-three/drei';
import { MODEL, GEO } from '../engine/building';
import { useSim } from '../store/useSim';

const n1 = (v: number) => v.toFixed(1).replace('.', ',');

/** 3D oznake: etaže, odabrani objekat, podstanica. */
export function Labels() {
  const cur = useSim((s) => s.cur);
  const sel = useSim((s) => s.sel);
  const view = useSim((s) => s.view);
  const setView = useSim((s) => s.setView);

  const floorAvg = (f: number) => {
    const a = cur.apts.filter((_, i) => MODEL.apartments[i].floor === f);
    return a.reduce((s, x) => s + x.ti, 0) / a.length;
  };

  let callout: { pos: [number, number, number]; title: string; value: string } | null = null;
  if (sel?.kind === 'rad') {
    const r = MODEL.radiators[sel.idx];
    const st = cur.rads[sel.idx];
    callout = { pos: [r.pos[0], r.pos[1] + 0.55, r.pos[2]], title: r.id, value: `${n1(st.tIn)} / ${n1(st.tOut)} °C · ${Math.round(st.q)} W` };
  } else if (sel?.kind === 'apt') {
    const a = MODEL.aptById[sel.id];
    const st = cur.apts[a.num - 1];
    callout = { pos: [a.center[0], a.floor * GEO.FH + 3.1, a.center[2]], title: `Stan ${a.num}`, value: `${n1(st.ti)} °C · ${n1(st.q / 1000)} kW` };
  } else if (sel?.kind === 'seg') {
    const g = MODEL.segs[sel.idx];
    const st = cur.segs[sel.idx];
    const p = g.pts[Math.floor(g.pts.length / 2)];
    callout = { pos: [p[0], p[1] + 0.25, p[2]], title: `${g.dn} · ${g.kind === 'supply' || g.kind === 'primS' ? 'polaz' : 'povrat'}`, value: `${n1(st.t0)} °C · ${st.v.toFixed(2)} m/s` };
  } else if (sel?.kind === 'substation') {
    const [x, y, z] = MODEL.substation.pos;
    callout = { pos: [x, y + 1.0, z], title: 'Podstanica', value: `${n1(cur.tSup)} / ${n1(cur.tRet)} °C · ${n1(cur.P / 1000)} kW` };
  }

  const showFloors = view.mode !== 'puni';
  return (
    <>
      {showFloors && Array.from({ length: GEO.NF }, (_, f) => {
        const active = view.floor === f;
        const dim = view.floor !== null && !active;
        return (
          <Html key={f} position={[GEO.L / 2 + 1.3, f * GEO.FH + 1.4, GEO.W / 2 + 0.8]} zIndexRange={[20, 0]} style={{ pointerEvents: 'auto' }}>
            <button
              onClick={() => setView({ floor: active ? null : f })}
              className={`el-floortag ${active ? 'is-active' : ''} ${dim ? 'is-dim' : ''}`}
            >
              <span className="el-floortag__id">E{f + 1}</span>
              <span className="el-floortag__v">{n1(floorAvg(f))}°</span>
            </button>
          </Html>
        );
      })}
      {showFloors && (
        <Html position={[MODEL.substation.pos[0] + 1.6, MODEL.substation.pos[1] + 1.2, MODEL.substation.pos[2] - 0.6]} zIndexRange={[20, 0]}>
          <div className="el-tag3d">PODSTANICA</div>
        </Html>
      )}
      {callout && (
        <Html position={callout.pos} zIndexRange={[30, 0]} center>
          <div className="el-callout">
            <div className="el-callout__t">{callout.title}</div>
            <div className="el-callout__v">{callout.value}</div>
          </div>
        </Html>
      )}
    </>
  );
}
