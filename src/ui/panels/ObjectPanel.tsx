import { ChevronRight, Box, Layers3, Flame, Square, Grid2x2, Home, Cylinder } from 'lucide-react';
import { ReactNode } from 'react';
import { useSim } from '../../store/useSim';
import { MODEL, GEO, ROOM_NAMES } from '../../engine/building';
import { roomStates } from '../../engine/rooms';
import { calcAssembly } from '../../engine/envelope';
import { calcUw } from '../../engine/windows';
import { rampCss } from '../../scene/theme';
import { Section, Slider, Toggle, SrcTag, n1, n2 } from '../kit';

function Item({ icon, label, right, active, onClick, depth = 0, dim }: { icon?: ReactNode; label: ReactNode; right?: ReactNode; active?: boolean; onClick?: () => void; depth?: number; dim?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`w-full h-[26px] flex items-center gap-2 pr-2 text-left rounded-[1px] transition-colors ${active ? 'bg-amber/[0.12] text-amber' : dim ? 'text-ink-3 hover:text-ink' : 'text-ink-2 hover:text-ink hover:bg-white/[0.035]'}`}
      style={{ paddingLeft: 6 + depth * 14 }}
    >
      {icon && <span className="opacity-70 flex">{icon}</span>}
      <span className="flex-1 truncate text-xs">{label}</span>
      {right}
    </button>
  );
}

export function ObjectPanel() {
  const sel = useSim((s) => s.sel);
  const select = useSim((s) => s.select);
  const view = useSim((s) => s.view);
  const setView = useSim((s) => s.setView);
  const cur = useSim((s) => s.cur);
  const inputs = useSim((s) => s.inputs);
  const goFloor = useSim((s) => s.goFloor);
  const openApt = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : sel?.kind === 'rad' ? MODEL.radiators[sel.idx].aptId : null;

  const floorAvg = (f: number) => {
    const a = cur.apts.filter((_, i) => MODEL.apartments[i].floor === f);
    return a.reduce((s, x) => s + x.ti, 0) / a.length;
  };
  const Utag = (u: number) => <span className="mono text-[10.5px] text-ink-3">U {n2(u)}</span>;

  return (
    <div>
      <Section n="01" title="Omotač zgrade">
        <Item icon={<Square size={12} />} label="Vanjski zidovi" right={Utag(calcAssembly(inputs.envelope.wall).U)} active={sel?.kind === 'envelope' && sel.el === 'wall'} onClick={() => select({ kind: 'envelope', el: 'wall' })} />
        <Item icon={<Layers3 size={12} />} label="Ravni krov" right={Utag(calcAssembly(inputs.envelope.roof).U)} active={sel?.kind === 'envelope' && sel.el === 'roof'} onClick={() => select({ kind: 'envelope', el: 'roof' })} />
        <Item icon={<Layers3 size={12} />} label="Pod prema podrumu" right={Utag(calcAssembly(inputs.envelope.floor).U)} active={sel?.kind === 'envelope' && sel.el === 'floor'} onClick={() => select({ kind: 'envelope', el: 'floor' })} />
        <Item icon={<Grid2x2 size={12} />} label="Prozori i balkonska vrata" right={Utag(calcUw(inputs.win))} active={sel?.kind === 'windows'} onClick={() => select({ kind: 'windows' })} />
      </Section>

      <Section n="02" title="Etaže i stanovi" right={view.floor !== null ? <button className="text-[10.5px] text-amber hover:underline" onClick={() => goFloor(null)}>cijela zgrada</button> : null}>
        {Array.from({ length: GEO.NF }, (_, i) => GEO.NF - 1 - i).map((f) => {
          const open = view.floor === f;
          const t = floorAvg(f);
          return (
            <div key={f}>
              <Item
                icon={<ChevronRight size={12} className={`transition-transform ${open ? 'rotate-90' : ''}`} />}
                label={<span><span className="mono text-amber/90 mr-2">E{f + 1}</span>{f === 0 ? 'Prizemlje' : `${f}. sprat`}</span>}
                right={<span className="flex items-center gap-1.5"><span className="w-[6px] h-[6px] rounded-[1px]" style={{ background: rampCss((t - 16) / 10) }} /><span className="mono text-[11px]">{n1(t)}°</span></span>}
                active={open}
                onClick={() => goFloor(open && !sel ? null : f)}
              />
              {open && MODEL.apartments.filter((a) => a.floor === f).map((a) => {
                const st = cur.apts[a.num - 1];
                return (
                  <div key={a.id}>
                  <Item
                    depth={1} icon={<Home size={11} />}
                    label={<span>Stan {a.num} <span className="text-ink-3 mono text-[10.5px]">· {a.orient} · vert. {a.riser}</span></span>}
                    right={<span className="mono text-[11px]" style={{ color: rampCss((st.ti - 16) / 10) }}>{n1(st.ti)}°</span>}
                    active={sel?.kind === 'apt' && sel.id === a.id}
                    onClick={() => select({ kind: 'apt', id: a.id })}
                  />
                  {openApt === a.id && a.rooms.map((r, i) => (
                    <div key={r.kind}>
                      <Item depth={2} label={ROOM_NAMES[r.kind]} active={sel?.kind === 'room' && sel.room === r.kind} onClick={() => select({ kind: 'room', apt: a.id, room: r.kind })}
                        right={<span className="mono text-[11px]">{n1(roomStates(cur, inputs.tSet)[a.num - 1][i].t)}°</span>} />
                      {a.radiators.filter((x) => MODEL.radiators[x].room === r.kind).map((x) => (
                        <Item key={x} depth={3} dim icon={<Flame size={10} />} label={`Radijator ${MODEL.radiators[x].id.slice(-2)}`} active={sel?.kind === 'rad' && sel.idx === x} onClick={() => select({ kind: 'rad', idx: x })}
                          right={<span className="mono text-[10.5px]">{Math.round(cur.rads[x].q)} W</span>} />
                      ))}
                    </div>
                  ))}
                  </div>
                );
              })}
            </div>
          );
        })}
        <Item
          icon={<ChevronRight size={12} className={`transition-transform ${view.floor === -1 ? 'rotate-90' : ''}`} />}
          label={<span><span className="mono text-amber/90 mr-2">P0</span>Podrum · podstanica</span>}
          active={view.floor === -1}
          onClick={() => goFloor(view.floor === -1 ? null : -1)}
        />
      </Section>

      <Section n="03" title="Instalacija grijanja">
        <Item icon={<Box size={12} />} label="Toplotna podstanica" right={<span className="mono text-[11px] text-ink-3">{n1(cur.P / 1000)} kW</span>} active={sel?.kind === 'substation'} onClick={() => select({ kind: 'substation' })} />
        {[0, 1, 2, 3].map((r) => {
          const segIdx = MODEL.segs.findIndex((s) => s.role === 'vertikala' && s.riser === 'ABCD'[r] && s.kind === 'supply');
          const ratio = cur.riserFlow[r] / cur.riserDesign[r];
          return (
            <Item key={r} icon={<Cylinder size={12} />} label={`Vertikala ${'ABCD'[r]}`}
              right={<span className={`mono text-[11px] ${ratio < 0.1 ? 'text-crit' : 'text-ink-3'}`}>{(cur.riserFlow[r] * 3.6).toFixed(2)} m³/h</span>}
              active={sel?.kind === 'seg' && MODEL.segs[sel.idx].riser === 'ABCD'[r] && MODEL.segs[sel.idx].role === 'vertikala'}
              onClick={() => select({ kind: 'seg', idx: segIdx })}
            />
          );
        })}
        <Item icon={<Flame size={12} />} label="Radijatori" right={<span className="mono text-[11px] text-ink-3">{MODEL.radiators.length} kom</span>} onClick={() => setView({ mode: 'instalacija' })} />
      </Section>

      <Section n="04" title="Prikaz toka">
        <Toggle label="Animacija toka vode" hint="Brzina pulseva = stvarna brzina vode iz proračuna × faktor" on={view.flow} onChange={(b) => setView({ flow: b })} />
        <Slider label="Faktor brzine prikaza" value={view.flowSpeed} min={0.5} max={12} step={0.5} unit="×" fmt={(v) => n1(v)} src={null} onChange={(v) => setView({ flowSpeed: v })} />
        <Slider label="Rez po visini" value={view.cut} min={0} max={1} step={0.01} fmt={(v) => (v >= 0.999 ? 'isklj.' : `${n1(GEO.BASE + v * (GEO.NF * GEO.FH + 3 - GEO.BASE))} m`)} src={null} onChange={(v) => setView({ cut: v })} />
        <Toggle label="Prikaži stanje PRIJE sanacije" hint="Originalni omotač i prozori (poređenje)" on={view.before} onChange={(b) => setView({ before: b })} />
      </Section>

      <Section n="05" title="Porijeklo podataka">
        <div className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1.5 items-center text-[11px] text-ink-2">
          <SrcTag s="UNOS" /><span>korisnički unos / parametar</span>
          <SrcTag s="PRORAČUN" /><span>zatvorena formula (R, U, Q = U·A·ΔT)</span>
          <SrcTag s="SIM" /><span>numerička simulacija (mreža, bilans stana)</span>
          <SrcTag s="DEMO" /><span>demonstracijski podatak – čeka podatke Toplana</span>
        </div>
      </Section>
    </div>
  );
}
