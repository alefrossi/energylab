import { ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { RoomKind, ROOM_NAMES, MODEL } from '../engine/building';
import { calcAssembly, ELEMENT_NAMES } from '../engine/envelope';
import { economics } from '../engine/annual';
import { useSim } from '../store/useSim';
import { openProject, saveProject } from './project';
import { Warn } from './Inspector';
import { Icon } from './icons';
import { n0, n2 } from './kit';

/** padajući meni vezan za traku */
export function Drop({ label, children, title, up, right }: { label: ReactNode; children: (close: () => void) => ReactNode; title: string; up?: boolean; right?: boolean }) {
  const [open, set] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) set(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); set(false); } };
    window.addEventListener('pointerdown', f); window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('pointerdown', f); window.removeEventListener('keydown', k, true); };
  }, [open]);
  return (
    <div ref={ref} className="relative h-full">
      <button title={title} aria-expanded={open} onClick={() => set(!open)} className={`h-full px-3 flex items-center gap-1.5 whitespace-nowrap ${open ? 'bg-hover' : 'hover:bg-hover'}`}>{label}<ChevronDown size={12} className="text-ink-3" /></button>
      {open && <div className={`absolute z-40 ${up ? 'bottom-full' : 'top-full'} ${right ? 'right-0' : 'left-0'} min-w-[220px] bg-panel border border-line2 py-1`}>{children(() => set(false))}</div>}
    </div>
  );
}
export const MenuItem = ({ children, onClick, on, hint, disabled }: { children: ReactNode; onClick: () => void; on?: boolean; hint?: string; disabled?: boolean }) => (
  <button disabled={disabled} onClick={onClick} className={`w-full h-[28px] px-3 flex items-center gap-4 text-left whitespace-nowrap disabled:opacity-35 ${on ? 'text-amber' : 'hover:bg-hover'}`}><span className="flex-1">{children}</span>{hint && <span className="text-s1 text-ink-3">{hint}</span>}</button>
);

function Path() {
  const sel = useSim((s) => s.sel), floor = useSim((s) => s.view.floor);
  const { goFloor, select } = useSim.getState();
  const it: { l: string; go?: () => void }[] = [{ l: 'Zgrada', go: () => goFloor(null) }];
  if (floor !== null) it.push({ l: floor === -1 ? 'Podrum' : `E${floor + 1}`, go: () => goFloor(floor) });
  const rad = sel?.kind === 'rad' || sel?.kind === 'trv' ? MODEL.radiators[sel.idx] : null, seg = sel?.kind === 'seg' ? MODEL.segs[sel.idx] : null;
  const apt = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : rad?.aptId ?? seg?.aptId;
  if (apt) it.push({ l: `Stan ${+apt.slice(1)}`, go: () => select({ kind: 'apt', id: apt }) });
  const room: RoomKind | undefined = sel?.kind === 'room' ? sel.room : rad?.room;
  if (apt && room) it.push({ l: ROOM_NAMES[room], go: () => select({ kind: 'room', apt, room }) });
  if (rad) it.push({ l: `Radijator ${rad.id.slice(-2)}`, go: () => select({ kind: 'rad', idx: rad.idx }) });
  if (sel?.kind === 'trv') it.push({ l: 'Ventil' });
  if (seg) it.push({ l: seg.role === 'vertikala' ? `Vertikala ${seg.riser}` : `Cijev ${seg.dn}` });
  if (sel?.kind === 'substation' || sel?.kind === 'pump') it.push({ l: 'Podstanica', go: () => select({ kind: 'substation' }) });
  if (sel?.kind === 'pump') it.push({ l: 'Pumpa' });
  if (sel?.kind === 'rvalve') it.push({ l: `Ventil vertikale ${'ABCD'[sel.r]}` });
  if (sel?.kind === 'envelope') it.push({ l: ELEMENT_NAMES[sel.el] });
  if (sel?.kind === 'windows') it.push({ l: 'Prozori' });
  return (
    <div className="flex items-center h-full px-2 min-w-0 overflow-hidden">
      {it.map((x, i) => {
        const last = i === it.length - 1;
        return <span key={i} className={`flex items-center ${i < it.length - 2 ? 'max-[600px]:hidden' : ''}`}>{i > 0 && <span className="text-ink-3">/</span>}<button disabled={last || !x.go} onClick={x.go} className={`px-1.5 h-[24px] whitespace-nowrap ${last ? 'font-semibold' : 'text-ink-2 hover:text-ink'}`}>{x.l}</button></span>;
      })}
    </div>
  );
}

function VariantList({ close }: { close: () => void }) {
  const { variants, variant, base, inputs } = useSim();
  const { setVariant, addVariant, editVariant } = useSim.getState();
  const [edit, setEdit] = useState<string | null>(null);
  return (
    <div className="w-[330px] max-w-full">
      <MenuItem on={variant === 'base'} hint={`U zida ${n2(calcAssembly(base.envelope.wall).U)}`} onClick={() => { setVariant('base'); close(); }}>Postojeće stanje</MenuItem>
      {variants.map((v) => {
        const e = economics({ ...inputs, envelope: v.envelope, win: v.win }, base);
        return edit === v.id ? (
          <form key={v.id} className="px-3 py-1" onSubmit={(ev) => { ev.preventDefault(); const t = new FormData(ev.currentTarget).get('n') as string; if (t.trim()) editVariant(v.id, t.trim()); setEdit(null); }}><input name="n" autoFocus defaultValue={v.name} maxLength={40} className="el-num !text-left w-full" /></form>
        ) : (
          <div key={v.id} className="flex items-center">
            <div className="flex-1 min-w-0"><MenuItem on={variant === v.id} hint={`−${n0(e.savedPct * 100)} % potrebe`} onClick={() => { setVariant(v.id); close(); }}>{v.name}</MenuItem></div>
            <button title="Preimenuj" className="w-[26px] h-[28px] grid place-items-center text-ink-3 hover:text-ink" onClick={() => setEdit(v.id)}><Pencil size={12} /></button>
            <button title="Obriši varijantu" className="w-[26px] h-[28px] grid place-items-center text-ink-3 hover:text-ink mr-1" onClick={() => editVariant(v.id, null)}><Trash2 size={12} /></button>
          </div>
        );
      })}
      <div className="border-t border-line my-1" />
      <MenuItem onClick={() => { addVariant(); close(); }}>Nova varijanta od trenutne</MenuItem>
      <div className="px-3 pb-1.5 pt-0.5 text-s1 text-ink-3 whitespace-normal">Postojeće stanje se ne mijenja. Prva izmjena omotača sama otvara novu varijantu.</div>
    </div>
  );
}

function Variants() {
  const { variants, variant } = useSim();
  const name = variant === 'base' ? 'Postojeće stanje' : variants.find((v) => v.id === variant)?.name ?? '';
  return (
    <Drop title="Varijante sanacije" label={<><span className="text-ink-2 max-[900px]:hidden">Varijanta</span><b className="font-semibold">{name}</b></>}>
      {(close) => <VariantList close={close} />}
    </Drop>
  );
}

export function CommandBar() {
  const { alarms, insights, dirty, inputs } = useSim();
  const { ui, setSpace, resetInputs, setFaults } = useSim.getState();
  const [err, setErr] = useState<string | null>(null);
  const crit = alarms.some((a) => a.level === 'crit');
  const faults = Object.values({ ...inputs.faults, sensorOffset: inputs.faults.sensorOffset !== 0 || null }).filter((v) => v !== null && v !== false).length;
  useEffect(() => { if (err) { const t = setTimeout(() => setErr(null), 6000); return () => clearTimeout(t); } }, [err]);
  return (
    <header className="h-[40px] flex-none flex items-stretch bg-panel border-b border-line2 relative z-30">
      <div className="px-4 max-[900px]:px-3 flex items-center gap-2 font-semibold text-s2 tracking-[.04em] border-r border-line"><svg width="14" height="16" viewBox="0 0 14 16" aria-hidden><path d="M1 15.500V1.500H8" fill="none" stroke="#FF6A3D" strokeWidth="2" /><path d="M13 .500V14.500H6" fill="none" stroke="#4AA8FF" strokeWidth="2" /></svg><span className="max-[600px]:sr-only">ENERGYLAB</span></div>
      <Drop title="Projekat" label={<><b className="font-semibold">B-01</b><span className="text-ink-2 max-[900px]:hidden">{dirty ? 'nesačuvano' : 'bez izmjena'}</span></>}>
        {(close) => <>
          <MenuItem hint="Ctrl S" onClick={() => { saveProject(); close(); }}>Sačuvaj u fajl</MenuItem>
          <MenuItem onClick={() => { openProject(setErr); close(); }}>Otvori projekat</MenuItem>
          <div className="border-t border-line my-1" />
          <MenuItem disabled={!faults} onClick={() => { setFaults({ airlockRad: null, closedRiser: null, hxFouling: false, sensorOffset: 0, pumpWeak: false, commLoss: false }); close(); }}>Ukloni simulirane kvarove</MenuItem>
          <MenuItem onClick={() => { resetInputs(); close(); }}>Vrati početne postavke</MenuItem>
          <div className="min-[601px]:hidden border-t border-line mt-1 pt-1"><div className="px-3 py-1 text-ink-3">Varijante sanacije</div><VariantList close={close} /></div>
        </>}
      </Drop>
      <div className="border-l border-line flex-1 min-w-0"><Path /></div>
      {err && <div role="alert" className="flex items-center gap-2 px-3"><Warn crit />{err}</div>}
      <div className="border-l border-line max-[600px]:hidden"><Variants /></div>
      <button title="Dijagnostika" data-hint="Otvori alarme i nalaze." onClick={() => { const s = useSim.getState(); if (s.space !== 'dijagnostika' || !s.drawer) setSpace('dijagnostika'); }} className="px-3 flex items-center gap-2 border-l border-line hover:bg-hover whitespace-nowrap">
        {alarms.length ? <><Warn crit={crit} /><b className="font-semibold">{alarms.length}</b></> : <span className="text-ok">Bez alarma</span>}
        <span className="text-ink-2 max-[900px]:hidden">{insights.length} nalaza</span>
      </button>
      <button title="Pretraga i komande" aria-label="Pretraga i komande" data-hint="Nađi stan, dio zgrade ili komandu." data-key="Ctrl K" onClick={() => ui({ palette: true })} className="px-3 border-l border-line text-ink-2 hover:text-ink hover:bg-hover whitespace-nowrap"><Icon n="trazi" size={18} /></button>
    </header>
  );
}
