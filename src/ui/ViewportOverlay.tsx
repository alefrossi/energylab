import { ReactNode, useEffect, useRef, useState } from 'react';
import { Box, ScanEye, Scissors, Waypoints, Thermometer, Flame, ChevronRight, ChevronDown, Maximize2, Minimize2, Route, UnfoldVertical, Camera, Play, Pause, SkipBack, SkipForward, X, RotateCcw, Minus, Plus, FlipHorizontal2 } from 'lucide-react';
import { useSim, ViewMode, ThermalKind, PipeColor, CamKind, NO_GAPS } from '../store/useSim';
import { GEO, MODEL, ROOM_NAMES, RoomKind } from '../engine/building';
import { JOURNEY } from '../engine/journey';
import { INSUL_CSS, RAMP_CSS, THERMO_CSS } from '../scene/theme';
import { skinKind, thermalScale } from '../scene/ThermalSkin';
import { Seg, n0, n1, n2 } from './kit';

const MODES: { v: ViewMode; label: string; icon: typeof Box; d: string }[] = [
  { v: 'puni', label: 'Puni', icon: Box, d: 'Realni materijali fasade' },
  { v: 'rendgen', label: 'Rendgen', icon: ScanEye, d: 'Prozirna zgrada, vidljiva instalacija' },
  { v: 'presjek', label: 'Presjek', icon: Scissors, d: 'Pomična ravan kroz zgradu' },
  { v: 'instalacija', label: 'Instalacija', icon: Waypoints, d: 'Samo cijevi, radijatori i podstanica' },
  { v: 'termalna', label: 'Termalna', icon: Thermometer, d: 'Temperature površina i prostorija' },
  { v: 'gubici', label: 'Gubici', icon: Flame, d: 'Gustoća toplotnog gubitka kroz omotač' },
];
const PANEL = 'bg-[#0D0F12]/90 border border-line2 rounded-[2px] backdrop-blur-sm pointer-events-auto';
const exPct = (g: number[]) => Math.round((g.reduce((a, b) => a + b, 0) / 5 / 4.5) * 100);

function Tool({ on, onClick, title, children }: { on?: boolean; onClick: () => void; title: string; children: ReactNode }) {
  return <button title={title} aria-pressed={on} onClick={onClick} className={`h-[28px] px-2 flex items-center gap-1.5 rounded-[1px] text-[11.5px] whitespace-nowrap ${on ? 'bg-amber text-[#0A0B0D] font-medium' : 'text-ink-2 hover:text-ink hover:bg-white/[0.06]'}`}>{children}</button>;
}

function Crumbs() {
  const sel = useSim((s) => s.sel), floor = useSim((s) => s.view.floor);
  const { goFloor, select } = useSim.getState();
  const items: { l: string; go?: () => void }[] = [{ l: 'Zgrada', go: () => goFloor(null) }];
  if (floor !== null) items.push({ l: floor === -1 ? 'Podrum' : `Sprat E${floor + 1}`, go: () => goFloor(floor) });
  const rad = sel?.kind === 'rad' ? MODEL.radiators[sel.idx] : null, seg = sel?.kind === 'seg' ? MODEL.segs[sel.idx] : null;
  const apt = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : rad?.aptId ?? seg?.aptId;
  if (apt) items.push({ l: `Stan ${+apt.slice(1)}`, go: () => select({ kind: 'apt', id: apt }) });
  const room: RoomKind | undefined = sel?.kind === 'room' ? sel.room : rad?.room;
  if (apt && room) items.push({ l: ROOM_NAMES[room], go: () => select({ kind: 'room', apt, room }) });
  if (rad) items.push({ l: `Radijator ${rad.id.slice(-2)}` });
  if (seg) items.push({ l: `${seg.role === 'vertikala' ? `Vertikala ${seg.riser}` : 'Cijev'} ${seg.dn}` });
  if (sel?.kind === 'substation') items.push({ l: 'Podstanica' });
  if (sel?.kind === 'envelope') items.push({ l: { wall: 'Vanjski zid', roof: 'Krov', floor: 'Pod' }[sel.el] });
  if (sel?.kind === 'windows') items.push({ l: 'Prozori' });
  return (
    <nav className={`${PANEL} flex items-center h-[28px] px-1.5 text-[11.5px]`}>
      {items.map((it, i) => (
        <span key={i} className="flex items-center">
          {i > 0 && <ChevronRight size={11} className="text-ink-3" />}
          <button disabled={i === items.length - 1 || !it.go} onClick={it.go} className={`px-1.5 h-[22px] whitespace-nowrap ${i === items.length - 1 ? 'text-amber' : 'text-ink-2 hover:text-ink'}`}>{it.l}</button>
        </span>
      ))}
    </nav>
  );
}

function CameraMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const sel = useSim((s) => s.sel), floor = useSim((s) => s.view.floor), camera = useSim((s) => s.camera);
  useEffect(() => {
    const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', f);
    return () => window.removeEventListener('pointerdown', f);
  }, []);
  const item = (l: string, k: CamKind, off = false) => (
    <button key={l} disabled={off} onClick={() => { camera(k); setOpen(false); }} className="w-full h-[26px] px-3 text-left text-[11.5px] text-ink-2 hover:text-ink hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none">{l}</button>
  );
  return (
    <div ref={ref} className="relative">
      <Tool on={open} onClick={() => setOpen(!open)} title="Pogledi kamere"><Camera size={13} /><ChevronDown size={11} /></Tool>
      {open && (
        <div className={`${PANEL} absolute right-0 top-[34px] w-[176px] py-1 z-20`}>
          {item('Uklopi zgradu', 'home')}{item('Sprijeda (jug)', 'south')}{item('Straga (sjever)', 'north')}{item('Bočno (istok)', 'east')}{item('Bočno (zapad)', 'west')}{item('Odozgo', 'top')}
          <div className="h-px bg-line my-1" />
          {item('Odabrani sprat', 'floor', floor === null)}{item('Odabrani dio', 'selection', !sel)}
        </div>
      )}
    </div>
  );
}

/** kontekstualna traka: termalni režimi, ravan presjeka, razdvajanje, boja cijevi */
function ContextBar() {
  const view = useSim((s) => s.view), sel = useSim((s) => s.sel), setView = useSim((s) => s.setView);
  const changed = useSim((s) => s.inputs.envelope !== s.base.envelope && JSON.stringify(s.inputs.envelope).length !== JSON.stringify(s.base.envelope).length || s.inputs.win.typeId !== s.base.win.typeId);
  const sec = view.section, setSec = (p: Partial<typeof sec>) => setView({ section: { ...sec, ...p } });
  const ex = view.gaps.some((g) => g > 0);
  const lim = { x: 12, y: 15 + view.gaps.reduce((a, b) => a + b, 0), z: 6 }[sec.axis];
  const aptId = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : null;
  const through = () => {
    const a = MODEL.aptById[aptId!];
    setView({ floor: null, section: { ...sec, pos: sec.axis === 'x' ? a.center[0] : sec.axis === 'y' ? a.floor * 3 + 1.6 : a.center[2], flip: sec.axis === 'x' ? a.sx < 0 : sec.axis === 'z' ? a.sz < 0 : false } });
  };
  const rows: ReactNode[] = [];
  if (view.mode === 'termalna') rows.push(
    <Seg key="t" size="sm" value={view.thermal} onChange={(v: ThermalKind) => setView({ thermal: v })} options={[{ v: 'povrsina', label: 'Površina' }, { v: 'gubici', label: 'Gubici' }, { v: 'unutra', label: 'Prostorije' }, { v: 'izolacija', label: 'Izolacija' }]} />);
  if (view.mode === 'presjek') rows.push(
    <div key="s" className="flex items-center gap-2">
      <Seg size="sm" value={sec.axis} onChange={(v) => setSec({ axis: v, pos: v === 'y' ? 7.4 : v === 'x' ? 5 : 2.2, flip: false })} options={[{ v: 'z', label: 'Po dužini' }, { v: 'x', label: 'Poprečno' }, { v: 'y', label: 'Vodoravno' }]} />
      <input aria-label="Položaj ravni" type="range" className="el-range !w-[170px]" min={sec.axis === 'y' ? 0.2 : -lim} max={lim} step={0.05} value={sec.pos} style={{ ['--p' as string]: `${((sec.pos - (sec.axis === 'y' ? 0.2 : -lim)) / (lim - (sec.axis === 'y' ? 0.2 : -lim))) * 100}%` }} onChange={(e) => setSec({ pos: +e.target.value })} />
      <span className="mono text-[11px] w-[48px]">{n1(sec.pos)} m</span>
      <Tool title="Okreni stranu presjeka" onClick={() => setSec({ flip: !sec.flip })}><FlipHorizontal2 size={13} /></Tool>
      <Tool title="Cijevi ostaju cijele" on={sec.pipes} onClick={() => setSec({ pipes: !sec.pipes })}>Cijele cijevi</Tool>
      {aptId && <Tool title="Ravan kroz odabrani stan" onClick={through}>Kroz stan {+aptId.slice(1)}</Tool>}
    </div>);
  if (view.mode === 'instalacija') rows.push(
    <Seg key="p" size="sm" value={view.pipeColor} onChange={(v: PipeColor) => setView({ pipeColor: v })} options={[{ v: 'vod', label: 'Polaz / povrat' }, { v: 'temp', label: 'Temperatura' }, { v: 'brzina', label: 'Brzina' }, { v: 'pad', label: 'Pad pritiska' }]} />);
  if (ex) rows.push(
    <div key="e" className="flex items-center gap-2">
      <span className="text-[11px] text-ink-2">Razmak spratova</span>
      <input aria-label="Razmak spratova" type="range" className="el-range !w-[170px]" min={0} max={4.5} step={0.05} value={Math.max(...view.gaps)} style={{ ['--p' as string]: `${(Math.max(...view.gaps) / 4.5) * 100}%` }} onChange={(e) => setView({ gaps: NO_GAPS.map(() => +e.target.value) })} />
      <span className="mono text-[11px] w-[36px]">{exPct(view.gaps)} %</span>
      <Tool title="Vrati sve spratove" onClick={() => setView({ gaps: NO_GAPS })}><RotateCcw size={12} /> Sastavi</Tool>
    </div>);
  if (changed && (skinKind(view) || view.mode === 'termalna')) rows.push(
    <Seg key="b" size="sm" value={view.before ? 'p' : 's'} onChange={(v) => setView({ before: v === 'p' })} options={[{ v: 'p', label: 'Prije sanacije' }, { v: 's', label: 'Poslije' }]} />);
  if (!rows.length) return null;
  return <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 z-10">{rows.map((r, i) => <div key={i} className={`${PANEL} p-[3px] px-1.5`}>{r}</div>)}</div>;
}

function Legend() {
  const view = useSim((s) => s.view), te = useSim((s) => s.cur.te), tSet = useSim((s) => s.inputs.tSet), setView = useSim((s) => s.setView);
  const kind = view.mode === 'gubici' ? 'gubici' : view.mode === 'termalna' ? view.thermal : null;
  const sc = kind ? thermalScale(kind, te, tSet) : null;
  const f = sc && sc.unit === 'W/m²K' ? n2 : sc && sc.unit === 'W/m²' ? n0 : n1;
  const pc = { vod: null, temp: ['TEMPERATURA VODE', '25', '90 °C'], brzina: ['BRZINA VODE', '0', '0,6 m/s'], pad: ['PAD PRITISKA', '0', '250 Pa/m'] }[view.pipeColor];
  return (
    <div className={`${PANEL} absolute right-4 bottom-4 ${view.legend ? 'w-[214px] px-3 py-2.5' : 'px-2.5 py-1'}`}>
      <button onClick={() => setView({ legend: !view.legend })} className="w-full flex items-center gap-2 text-[10px] tracking-[0.1em] text-ink-3 hover:text-ink text-left"><span className="flex-1">{view.legend && sc ? sc.title : 'LEGENDA'}</span><ChevronDown size={11} className={view.legend ? '' : 'rotate-180'} /></button>
      {view.legend && (sc ? (
        <div className="mt-2">
          <div className="h-[8px] rounded-[1px]" style={{ background: kind === 'izolacija' ? INSUL_CSS : kind === 'unutra' ? RAMP_CSS : THERMO_CSS }} />
          <div className="flex justify-between mono text-[9.5px] text-ink-2 mt-1">{[0, 0.5, 1].map((x) => <span key={x}>{f(sc.min + x * (sc.max - sc.min))}</span>)}</div>
          <div className="text-[10px] text-ink-3 mt-1 leading-snug">{sc.unit} · rezultat proračuna, nije termografski snimak{kind === 'unutra' ? '' : '. Sivo: stubište, nije računato'}</div>
        </div>
      ) : (
        <div className="mt-1.5">
          {pc ? <><div className="text-[10px] text-ink-3 mb-1">{pc[0]}</div><div className="h-[6px]" style={{ background: RAMP_CSS }} /><div className="flex justify-between mono text-[9.5px] text-ink-3 mt-0.5"><span>{pc[1]}</span><span>{pc[2]}</span></div></> : (
            [['#FF5B2E', 'Polazni vod'], ['#2E9BFF', 'Povratni vod'], ['#D9302A', 'Mreža Toplana']].map(([c, l]) => <div key={l} className="flex items-center gap-2 text-[11px] h-[18px]"><span className="w-5 h-[3px]" style={{ background: c }} />{l}</div>)
          )}
          <div className="mt-1.5 text-[10px] text-ink-3">Radijatori</div>
          <div className="h-[5px] rounded-[1px] mt-1" style={{ background: RAMP_CSS }} />
          <div className="flex justify-between mono text-[9.5px] text-ink-3 mt-0.5"><span>25 °C</span><span>90 °C</span></div>
        </div>
      ))}
    </div>
  );
}

const STEP_S = 8;
function JourneyBar() {
  const j = useSim((s) => s.journey), cur = useSim((s) => s.cur), go = useSim((s) => s.setJourney);
  const [p, setP] = useState(0);
  const t = useRef(0);
  const step = j?.step, playing = j?.playing;
  useEffect(() => { t.current = 0; setP(0); }, [step]);
  useEffect(() => {
    if (step === undefined || !playing) return;
    const id = setInterval(() => {
      t.current += 0.1 / STEP_S;
      if (t.current < 1) return setP(t.current);
      clearInterval(id);
      if (step < JOURNEY.length - 1) go(step + 1, true);
      else { setP(1); go(step, false); }
    }, 100);
    return () => clearInterval(id);
  }, [step, playing, go]);
  if (!j) return null;
  const st = JOURNEY[j.step], v = st.value(cur);
  return (
    <div className={`${PANEL} absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(600px,calc(100%-32px))] z-20`}>
      <div className="flex gap-[3px] p-[3px]">{JOURNEY.map((x, i) => <button key={i} title={x.title} onClick={() => go(i, j.playing)} className="flex-1 h-[10px] flex items-center"><span className="block w-full h-[3px] bg-white/10"><span className="block h-full bg-amber" style={{ width: i < j.step ? '100%' : i === j.step ? `${Math.min(100, p * 100)}%` : 0 }} /></span></button>)}</div>
      <div className="flex gap-4 px-4 pb-3 pt-1.5">
        <div className="flex-1 min-w-0"><div className="text-[15px] leading-tight">{st.title}</div><div className="text-[12px] text-ink-2 mt-1 leading-snug">{st.text(cur)}</div></div>
        <div className="text-right flex-none"><div className="text-[10.5px] text-ink-3">{v.k}</div><div className="mono text-[22px] leading-7 text-amber">{v.v}<span className="text-[11px] text-ink-3 ml-1">{v.u}</span></div></div>
      </div>
      <div className="flex items-center gap-1 px-2 py-1 border-t border-line">
        <Tool title="Prethodni korak" onClick={() => go(Math.max(0, j.step - 1), j.playing)}><SkipBack size={13} /></Tool>
        <Tool title={j.playing ? 'Pauza' : 'Pokreni'} onClick={() => { if (p >= 1) go(0, true); else go(j.step, !j.playing); }}>{j.playing ? <Pause size={13} /> : <Play size={13} />}</Tool>
        <Tool title="Sljedeći korak" onClick={() => go(Math.min(JOURNEY.length - 1, j.step + 1), j.playing)}><SkipForward size={13} /></Tool>
        <span className="text-[10.5px] text-ink-3 flex-1 text-center">Vrijednosti iz trenutne simulacije. Gubici samih cijevi nisu modelovani.</span>
        <Tool title="Završi" onClick={() => go(null)}><X size={13} /> Završi</Tool>
      </div>
    </div>
  );
}

export function ViewportOverlay() {
  const view = useSim((s) => s.view), setView = useSim((s) => s.setView), hover = useSim((s) => s.hover), journey = useSim((s) => s.journey), setJourney = useSim((s) => s.setJourney), up = useSim((s) => s.up), goFloor = useSim((s) => s.goFloor);
  const full = !view.left && !view.right && view.dock === 'min';
  const ex = view.gaps.some((g) => g > 0);
  const toggleFull = () => { const v = useSim.getState().view; const f = !v.left && !v.right && v.dock === 'min'; setView(f ? { left: true, right: true, dock: 'norm' } : { left: false, right: false, dock: 'min' }); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) && (e.target as HTMLInputElement).type !== 'range') return;
      if (e.key === 'Escape') up();
      if (e.key === 'f' || e.key === 'F') toggleFull();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none z-20">
      <div className="absolute top-3 left-4 right-4 flex flex-wrap items-start gap-x-2 gap-y-1.5">
        <div className={`${PANEL} flex p-[3px] gap-[2px]`}>
          {MODES.map((m) => { const I = m.icon; return <Tool key={m.v} on={view.mode === m.v} title={m.d} onClick={() => setView({ mode: m.v })}><I size={13} strokeWidth={1.6} />{m.label}</Tool>; })}
        </div>
        <span className="flex-1" />
        <div className={`${PANEL} flex p-[3px] gap-[2px]`}>
          <Tool on={ex} title="Razdvoji spratove" onClick={() => setView({ gaps: ex ? NO_GAPS : NO_GAPS.map(() => 2.6), floor: null })}><UnfoldVertical size={13} />Razdvoji</Tool>
          <Tool on={!!journey} title="Putovanje toplote kroz zgradu" onClick={() => setJourney(journey ? null : 0)}><Route size={13} />Putovanje</Tool>
          <CameraMenu />
          <Tool on={full} title="Cijeli ekran za 3D (F)" onClick={toggleFull}>{full ? <Minimize2 size={13} /> : <Maximize2 size={13} />}</Tool>
        </div>
        <div className="basis-full h-0" />
        {!journey && <Crumbs />}
        {view.before && !journey && <span className="h-[28px] flex items-center px-2 text-[11px] text-amber">stanje prije sanacije</span>}
      </div>

      {!journey && (
        <div className={`${PANEL} absolute left-4 bottom-4 p-[3px] flex flex-col gap-[2px]`}>
          {[4, 3, 2, 1, 0, -1].map((f) => (
            <div key={f} className="flex gap-[2px]">
              <button title={f === -1 ? 'Podrum i podstanica' : `Sprat E${f + 1}`} aria-pressed={view.floor === f} onClick={() => goFloor(view.floor === f ? null : f)} className={`w-[30px] h-[22px] mono text-[10.5px] rounded-[1px] ${view.floor === f ? 'bg-amber text-[#0A0B0D]' : 'text-ink-2 hover:text-ink hover:bg-white/[0.06]'}`}>{f === -1 ? 'P0' : `E${f + 1}`}</button>
              {ex && f > 0 && <>
                <button title={`Spusti od E${f + 1} naviše`} className="w-[18px] text-ink-3 hover:text-amber flex items-center justify-center" onClick={() => setView({ gaps: view.gaps.map((g, i) => (i === f - 1 ? Math.max(0, g - 1) : g)) })}><Minus size={10} /></button>
                <button title={`Podigni od E${f + 1} naviše`} className="w-[18px] text-ink-3 hover:text-amber flex items-center justify-center" onClick={() => setView({ gaps: view.gaps.map((g, i) => (i === f - 1 ? Math.min(7, g + 1) : g)) })}><Plus size={10} /></button>
              </>}
            </div>
          ))}
        </div>
      )}
      {view.mode !== 'presjek' && view.mode !== 'puni' && !journey && <Legend />}
      {journey ? <JourneyBar /> : <ContextBar />}
      {hover && !journey && <div className={`${PANEL} absolute top-[86px] left-1/2 -translate-x-1/2 text-[11.5px] px-2.5 py-1 whitespace-nowrap !pointer-events-none`}>{hover}</div>}
      <span className="sr-only">{GEO.NF} spratova</span>
    </div>
  );
}
