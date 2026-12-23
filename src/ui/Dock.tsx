// Plutajuća traka komandi: jedini element koji lebdi iznad modela. Redovi odozdo: komande, označeni dio, opcije.
import { useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { MODEL } from '../engine/building';
import { NO_GAPS, useSim } from '../store/useSim';
import { Cmd, Group, commandGroups, runAct } from './commands';
import { Act, describe } from './describe';
import { Icon, IconName } from './icons';
import { Btn, n1 } from './kit';
import { useCompact } from './useCompact';

function IconBtn({ icon, name, hint, k, on, open, more, small, disabled, onClick }: { icon: IconName; name: string; hint: string; k?: string; on?: boolean; open?: boolean; more?: boolean; small?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button title={name} aria-label={name} data-hint={hint} data-key={k} aria-pressed={more && open !== undefined && !on ? undefined : !!on} aria-expanded={open} disabled={disabled} onClick={onClick}
      className={`el-ico ${small ? 'w-[40px] h-[36px]' : 'w-[44px] h-[44px]'} ${on ? 'is-on' : ''} ${open ? 'is-open' : ''} ${more ? 'has-more' : ''}`}><Icon n={icon} size={small ? 20 : 23} /></button>
  );
}
const Item = ({ c }: { c: Cmd }) => <IconBtn small icon={c.icon} name={c.name} hint={c.hint} k={c.key} on={c.on} disabled={c.disabled} onClick={c.run} />;

function Range({ name, v, lo, hi, set }: { name: string; v: number; lo: number; hi: number; set: (v: number) => void }) {
  return <label className="flex items-center gap-2.5 px-3"><input aria-label={name} title={name} type="range" className="el-range !w-[140px]" min={lo} max={hi} step={0.05} value={v} style={{ ['--p' as string]: `${((v - lo) / (hi - lo)) * 100}%` }} onChange={(e) => set(+e.target.value)} /><span className="w-[44px] whitespace-nowrap">{n1(v)} m</span></label>;
}

function Options({ g }: { g: Group }) {
  const view = useSim((s) => s.view), saved = useSim((s) => s.savedViews);
  const { setView, saveView, openView, dropView } = useSim.getState();
  const sec = view.section, up = view.gaps.reduce((a, b) => a + b, 0);
  const lo = sec.axis === 'y' ? 0.2 : sec.axis === 'x' ? -12 : -6, hi = sec.axis === 'y' ? 15 + up : sec.axis === 'x' ? 12 : 6;
  return (
    <div role="group" aria-label={g.name} className="el-bar el-up flex-wrap items-center">
      {g.items.map((c) => <Item key={c.id} c={c} />)}
      {g.id === 'rez' && <Range name="Položaj reza" v={sec.pos} lo={lo} hi={hi} set={(pos) => setView({ section: { ...sec, pos } })} />}
      {g.id === 'razdvoji' && <Range name="Razmak spratova" v={Math.max(...view.gaps)} lo={0} hi={5} set={(x) => setView({ gaps: NO_GAPS.map(() => x) })} />}
      {g.id === 'pogled' && (
        <div className="basis-full border-t border-line py-1">
          {saved.map((v) => <div key={v.name} className="flex"><button onClick={() => openView(v)} className="flex-1 h-[28px] px-3 flex items-center gap-2 text-left hover:bg-hover"><Icon n="sacuvaj" size={16} />{v.name}</button><button title="Obriši pogled" aria-label={`Obriši pogled ${v.name}`} className="w-[32px] grid place-items-center text-ink-3 hover:text-ink" onClick={() => dropView(v.name)}><Trash2 size={12} /></button></div>)}
          <form className="px-3 py-1 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget, t = (new FormData(f).get('n') as string).trim(); saveView(t || `Pogled ${saved.length + 1}`); f.reset(); }}><input name="n" aria-label="Naziv pogleda" placeholder="Naziv ovog pogleda" maxLength={30} className="el-num !text-left flex-1" /><Btn variant="line">Sačuvaj</Btn></form>
        </div>)}
    </div>
  );
}

/** Samo radnje za ono što je označeno. Vrijednosti su u inspektoru, osim za sprat koji inspektor nema. */
function Context() {
  const { sel, view, cur, inputs, base } = useSim();
  const { select } = useSim.getState();
  if (sel) {
    const d = describe(sel, cur, view.before ? { ...inputs, envelope: base.envelope, win: base.win } : inputs, base);
    if (!d.acts.length) return null;
    return <div role="group" aria-label={d.title} className="el-bar el-up el-scroll"><span className="px-3 flex items-center font-semibold whitespace-nowrap border-r border-line2">{d.title}</span>{d.acts.map((a) => <IconBtn key={a.label} small icon={a.icon} name={a.label} hint={a.hint} on={a.on} onClick={() => runAct(a)} />)}</div>;
  }
  if (view.floor === null) return null;
  const acts: Act[] = view.floor < 0 ? [
    { icon: 'podstanica', label: 'Podstanica', hint: 'Izmjenjivač, regulacija i mjerenje.', go: { sel: { kind: 'substation' } } }, { icon: 'pumpa', label: 'Cirkulaciona pumpa', hint: 'Pritisak i protok kruga zgrade.', go: { sel: { kind: 'pump' } } },
  ] : [
    { icon: 'prostorije', label: 'Raspodjela temperature', hint: 'Toplotna mapa soba na ovom spratu.', on: view.mode === 'termalna' && view.thermal === 'unutra', go: { view: { mode: 'termalna', thermal: 'unutra' } } },
    { icon: 'gubici', label: 'Gubici sprata', hint: 'Kuda toplota izlazi na ovom spratu.', on: view.mode === 'termalna' && view.thermal === 'gubici', go: { view: { mode: 'termalna', thermal: 'gubici' } } },
  ];
  const apts = MODEL.apartments.filter((a) => a.floor === view.floor);
  return (
    <div role="group" aria-label="Odabrani sprat" className="el-bar el-up el-scroll">
      <span className="px-3 flex items-center font-semibold whitespace-nowrap border-r border-line2">{view.floor < 0 ? 'Podrum' : `Sprat E${view.floor + 1}`}</span>
      {apts.length > 0 && <span className="px-3 flex items-center whitespace-nowrap border-r border-line">{n1(apts.reduce((s, a) => s + cur.apts[a.num - 1].q, 0) / 1000)} kW</span>}
      {apts.map((a) => <button key={a.id} title={`Stan ${a.num}`} data-hint="Temperatura stana. Klik otvara stan." aria-label={`Stan ${a.num}, ${n1(cur.apts[a.num - 1].ti)} °C`} onClick={() => select({ kind: 'apt', id: a.id })} className="px-2.5 border-r border-line hover:bg-hover whitespace-nowrap"><span className="text-ink-3 mr-1.5">{a.num}</span>{n1(cur.apts[a.num - 1].ti)}°</button>)}
      {acts.map((a) => <IconBtn key={a.label} small icon={a.icon} name={a.label} hint={a.hint} on={a.on} onClick={() => runAct(a)} />)}
    </div>
  );
}

export function Dock() {
  const st = useSim(), ref = useRef<HTMLDivElement>(null);
  const groups = commandGroups(st), open = st.dock, compact = useCompact();
  useEffect(() => {
    if (!open) return;
    const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) useSim.getState().ui({ dock: null }); };
    window.addEventListener('pointerdown', f);
    return () => window.removeEventListener('pointerdown', f);
  }, [open]);
  // opcije uključenog alata ostaju vidljive dok alat radi, da je klizač pri ruci
  const rows = groups.filter((g) => (g.tool ? g.on : g.id === open));
  if (compact && st.drawer) return null;
  const lift = compact && (st.sel || st.finding) ? '!bottom-[calc(46%+8px)]' : '';
  return (
    // uz otvorene alate lijevo traka se centrira u prostoru lijevo od sastavnice
    <div className={`absolute bottom-3 z-20 flex justify-center pointer-events-none left-0 right-0 min-[1101px]:right-[312px] ${lift}`}>
      <div ref={ref} data-tips className="flex flex-col items-center gap-1.5 pointer-events-auto max-w-full min-w-0 px-2">
        {rows.map((g) => <Options key={g.id} g={g} />)}
        <Context />
        <div role="toolbar" aria-label="Komande nad modelom" className="el-bar el-scroll">
          {groups.map((g, i) => (
            <div key={g.id} className="flex">{(i === 2 || i === 4 || i === 5) && <i className="w-px bg-[#434D53] my-2 mx-[3px]" />}
              <IconBtn icon={g.icon} name={g.name} hint={g.hint} k={g.key} on={g.on} open={g.tool ? undefined : g.id === open} more={!g.tool} onClick={g.run} /></div>))}
        </div>
      </div>
    </div>
  );
}
