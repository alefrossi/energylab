import { ReactNode, useState } from 'react';
import { ChevronDown, Minus, Pin, Plus, X } from 'lucide-react';
import { useSim } from '../store/useSim';
import { MODEL } from '../engine/building';
import { explainSelection } from '../engine/assistant';
import { SectionDiagram } from './SectionDiagram';
import { PipeDisc, ProfileChart } from './PipeDisc';
import { Act, describe } from './describe';
import { Btn } from './kit';

/** nivoi "zašto" i "formula" ostaju otvoreni dok korisnik bira druge dijelove */
const openState = { why: true, fx: false };

export function Warn({ crit }: { crit?: boolean }) {
  return <svg width="13" height="12" className="flex-none"><path d="M6.5 .8L12.4 11.2H.6Z" fill={crit ? '#F0524A' : '#E9A23B'} /><path d="M6.5 4v3.6M6.5 8.8v1.2" stroke="#16191B" strokeWidth="1.4" /></svg>;
}
function Ico({ title, on, onClick, children }: { title: string; on?: boolean; onClick: () => void; children: ReactNode }) {
  return <button title={title} aria-pressed={on} onClick={onClick} className={`w-[26px] h-[26px] grid place-items-center ${on ? 'text-amber' : 'text-ink-3 hover:text-ink'}`}>{children}</button>;
}
function Level({ t, k, children }: { t: string; k: 'why' | 'fx'; children: ReactNode }) {
  const [open, set] = useState(openState[k]);
  return (
    <div className="border-t border-line">
      <button aria-expanded={open} onClick={() => { openState[k] = !open; set(!open); }} className="w-full h-[32px] px-4 flex items-center gap-2 text-ink-2 hover:text-ink text-left"><span className="flex-1">{t}</span><ChevronDown size={13} className={open ? 'rotate-180' : ''} /></button>
      {open && <div className="px-4 pb-3.5">{children}</div>}
    </div>
  );
}

/** Otvara se samo uz izbor ili nalaz; pokaznom linijom je vezan za dio na modelu. */
export function Inspector() {
  const { sel, cur, inputs, base, pins, inspMin, finding, insights, view } = useSim();
  const { select, togglePin, ui, openFinding, setFaults, setLab, setSpace, setInputs, setView } = useSim.getState();
  const eff = view.before ? { ...inputs, envelope: base.envelope, win: base.win } : inputs;
  const find = insights.find((x) => x.id === finding);
  const others = pins.filter((p) => JSON.stringify(p) !== JSON.stringify(sel));
  const run = (a: Act) => {
    if (a.go.faults) setFaults(a.go.faults);
    if (a.go.sel) select(a.go.sel);
    if (a.go.lab) setLab(a.go.lab);
    if (a.go.space) { const s = useSim.getState(); if (s.space !== a.go.space || !s.drawer) setSpace(a.go.space); }
  };
  if (!sel && !find && !others.length) return null;
  const d = sel ? describe(sel, cur, eff, base) : null;
  const ex = sel && inspMin === false ? explainSelection(sel, cur, eff) : null;
  const seg = sel?.kind === 'seg' ? cur.segs[sel.idx] : null;

  return (
    <aside className="absolute right-0 top-0 w-[312px] max-h-[calc(100%-118px)] flex flex-col z-10 pointer-events-none">
      {(d || find) && (
        <div id="inspector" className="bg-panel border-l border-b border-line2 flex flex-col min-h-0 pointer-events-auto">
          <header className="flex items-start pl-4 pr-1 pt-2 flex-none">
            <div className="flex-1 min-w-0 pb-2">
              <div className="text-s1 text-ink-2">{d ? d.kind : 'Nalaz'}</div>
              <h2 className="text-s3 font-semibold leading-tight">{d ? d.title : find!.title}</h2>
              {d && <div className="text-s1 text-ink-2 mt-0.5">{d.sub}</div>}
            </div>
            {sel && <Ico title={pins.length !== others.length ? 'Otkači' : 'Zakači'} on={pins.length !== others.length} onClick={() => togglePin(sel)}><Pin size={14} /></Ico>}
            {sel && <Ico title={inspMin ? 'Otvori' : 'Smanji'} onClick={() => ui({ inspMin: !inspMin })}>{inspMin ? <Plus size={14} /> : <Minus size={14} />}</Ico>}
            <Ico title="Zatvori" onClick={() => (sel ? select(null, false) : openFinding(null))}><X size={14} /></Ico>
          </header>
          {d && !inspMin && (
            <div className="overflow-y-auto min-h-0">
              {d.bad && <div className="mx-4 mb-2 flex items-center gap-2 font-semibold"><Warn crit={/Hladan|Zatvoren/.test(d.bad)} />{d.bad}</div>}
              <div className="px-4 pb-2">
                <div className="text-s4 font-semibold">{d.main.v}<span className="text-s2 font-normal text-ink-2 ml-1.5">{d.main.u}</span></div>
                <div className="text-s1 text-ink-2">{d.main.k}</div>
              </div>
              <table className="mx-4 mb-3 w-[calc(100%-32px)]"><tbody>
                {d.rows.map(([k, v, u]) => <tr key={k} className="border-t border-line"><td className="py-[3px] text-ink-2">{k}</td><td className="text-right font-medium">{v}</td><td className="w-[46px] pl-1.5 text-ink-3">{u}</td></tr>)}
              </tbody></table>
              {sel?.kind === 'envelope' && <div className="px-4 pb-3"><SectionDiagram a={eff.envelope[sel.el]} Ti={inputs.tSet} Te={cur.te} w={280} /></div>}
              {seg && <div className="px-4 pb-3 flex items-center gap-4"><PipeDisc Re={seg.Re} lambda={seg.lambda} size={104} /><ProfileChart Re={seg.Re} lambda={seg.lambda} v={seg.v} w={150} h={118} /></div>}
              {d.acts.length > 0 && <div className="px-4 pb-3.5 flex flex-wrap gap-1.5">{d.acts.map((a) => <Btn key={a.label} variant={a.primary ? 'amber' : 'line'} onClick={() => run(a)}>{a.label}</Btn>)}</div>}
              <Level t="Zašto" k="why"><p>{d.why}</p><p className="text-s1 text-ink-3 mt-2">{d.source}.</p></Level>
              {ex && <Level t="Formula" k="fx"><dl className="space-y-2">{ex.rows.map((r, i) => <div key={i}><dt className="fx text-ink-2">{r.k}</dt><dd className="fx text-ink">{r.v}</dd></div>)}</dl>{ex.note && <p className="text-s1 text-ink-2 mt-2.5">{ex.note}</p>}</Level>}
            </div>
          )}
          {!d && find && (
            <div className="px-4 pb-4 overflow-y-auto">
              {find.metric && <div className="text-s3 font-semibold mb-1.5">{find.metric}</div>}
              <p className="text-ink-2">{find.body}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {find.action && <Btn variant="amber" onClick={() => { setInputs(find.action!.patch); openFinding(null); }}>{find.action.label}</Btn>}
                {find.show?.kind === 'sel' && <Btn variant="line" onClick={() => { if (view.mode === 'puni') setView({ mode: 'rendgen' }); if (find.show?.kind === 'sel') select(find.show.sel); }}>Pokaži dio</Btn>}
              </div>
              <p className="text-s1 text-ink-3 mt-3">Izračunato iz trenutne simulacije.</p>
            </div>
          )}
        </div>
      )}
      {others.length > 0 && (
        <div className="bg-panel border-l border-b border-line2 pointer-events-auto flex-none">
          {others.map((p) => {
            const q = describe(p, cur, eff, base);
            return (
              <div key={JSON.stringify(p)} className="flex items-center h-[34px] pl-4 pr-1 border-t border-line first:border-t-0">
                <button onClick={() => select(p)} className="flex-1 min-w-0 flex items-baseline gap-2 text-left hover:underline underline-offset-4"><span className="truncate flex-1">{q.title}{p.kind === 'room' ? `, stan ${MODEL.aptById[p.apt].num}` : p.kind === 'rad' ? `, stan ${+MODEL.radiators[p.idx].aptId.slice(1)}` : ''}</span><b className="font-semibold">{q.main.v}</b><span className="text-ink-3 w-[40px]">{q.main.u}</span></button>
                <Ico title="Otkači" onClick={() => togglePin(p)}><X size={13} /></Ico>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
