// Donji rub radnog prostora: traka prikaza i alata, sastavnica, vremenska traka. Sve je usidreno, ništa ne lebdi.
import { ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, SkipBack, SkipForward, Trash2, X } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { NO_GAPS, PipeColor, ThermalKind, ViewMode, useSim } from '../store/useSim';
import { MODEL } from '../engine/building';
import { JOURNEY } from '../engine/journey';
import { thermalScale } from '../scene/ThermalSkin';
import { INSUL_CSS, RAMP_CSS, THERMO_CSS } from '../scene/theme';
import { Drop, MenuItem } from './CommandBar';
import { Btn, Seg, n0, n1, n2 } from './kit';

export const LENSES: { v: ViewMode; name: string; hint: string }[] = [
  { v: 'puni', name: 'Arhitektura', hint: 'materijali' }, { v: 'rendgen', name: 'Rendgen', hint: 'proziran omotač' }, { v: 'zicani', name: 'Žičani', hint: 'samo ivice' },
  { v: 'instalacija', name: 'Instalacija', hint: 'cijevi i radijatori' }, { v: 'termalna', name: 'Toplota', hint: 'površine i prostorije' },
];
const range = (v: number, a: number, b: number) => ({ ['--p' as string]: `${((v - a) / (b - a)) * 100}%` });

function Scale() {
  const { view, cur, inputs } = useSim();
  let css = RAMP_CSS, lo = '', hi = '', u = '';
  if (view.mode === 'termalna') {
    const s = thermalScale(view.thermal, cur.te, inputs.tSet), f = s.unit === 'W/m²K' ? n2 : s.unit === 'W/m²' ? n0 : n1;
    css = view.thermal === 'izolacija' ? INSUL_CSS : view.thermal === 'unutra' ? RAMP_CSS : THERMO_CSS; lo = f(s.min); hi = f(s.max); u = s.unit;
  } else if (view.mode === 'instalacija' && view.pipeColor !== 'vod') [lo, hi, u] = { temp: ['25', '90', '°C'], brzina: ['0', '0,6', 'm/s'], pad: ['0', '250', 'Pa/m'] }[view.pipeColor];
  else if (view.mode === 'puni') return null;
  else return <div className="px-3 flex items-center gap-3 whitespace-nowrap">{[['#FF6A3D', 'polaz'], ['#4AA8FF', 'povrat']].map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><i className="w-[18px] h-[3px]" style={{ background: c }} />{l}</span>)}</div>;
  return <div title="Rezultat proračuna, nije termografski snimak" className="px-3 flex items-center gap-2 whitespace-nowrap">{lo}<i className="w-[120px] h-[8px]" style={{ background: css }} />{hi} <span className="text-ink-2">{u}</span></div>;
}

const Tab = ({ on, onClick, title, children }: { on?: boolean; onClick: () => void; title: string; children: ReactNode }) => <button title={title} aria-pressed={on} onClick={onClick} className={`h-full px-3 whitespace-nowrap border-l border-line ${on ? 'bg-amber text-[#16191B] font-medium' : 'hover:bg-hover'}`}>{children}</button>;

/** Prikaz (šta vidim) odvojen od alata (šta radim sa modelom). */
export function ToolStrip() {
  const { view, sel, savedViews, variant, inputs } = useSim();
  const { setView, camera, saveView, openView, dropView, setJourney } = useSim.getState();
  const sec = view.section, setSec = (p: Partial<typeof sec>) => setView({ section: { ...sec, ...p } });
  const ex = view.gaps.some((g) => g > 0), gap = Math.max(...view.gaps);
  const aptId = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : null;
  const lo = sec.axis === 'y' ? 0.2 : sec.axis === 'x' ? -12 : -6, hi = sec.axis === 'y' ? 15 + view.gaps.reduce((a, b) => a + b, 0) : sec.axis === 'x' ? 12 : 6;
  const through = () => { const a = MODEL.aptById[aptId!]; setView({ floor: null, section: { ...sec, pos: sec.axis === 'x' ? a.center[0] : sec.axis === 'y' ? a.floor * 3 + 1.6 : a.center[2], flip: sec.axis === 'x' ? a.sx < 0 : sec.axis === 'z' ? a.sz < 0 : false } }); };
  const opts: ReactNode[] = [];
  if (view.mode === 'termalna') opts.push(<Seg key="t" size="sm" value={view.thermal} onChange={(v: ThermalKind) => setView({ thermal: v })} options={[{ v: 'povrsina', label: 'Vanjska površina' }, { v: 'gubici', label: 'Gubici' }, { v: 'unutra', label: 'Prostorije' }, { v: 'izolacija', label: 'Izolacija' }]} />);
  if (view.mode === 'instalacija') opts.push(<Seg key="p" size="sm" value={view.pipeColor} onChange={(v: PipeColor) => setView({ pipeColor: v })} options={[{ v: 'vod', label: 'Polaz i povrat' }, { v: 'temp', label: 'Temperatura' }, { v: 'brzina', label: 'Brzina' }, { v: 'pad', label: 'Pad pritiska' }]} />);
  if (view.mode === 'termalna' && variant !== 'base') opts.push(<Seg key="b" size="sm" value={view.before ? 'p' : 's'} onChange={(v) => setView({ before: v === 'p' })} options={[{ v: 'p', label: 'Postojeće' }, { v: 's', label: 'Varijanta' }]} />);
  if (sec.on) opts.push(
    <div key="s" className="flex items-center gap-2.5">
      <Seg size="sm" value={sec.axis} onChange={(v) => setSec({ axis: v, pos: v === 'y' ? 7.4 : v === 'x' ? 5 : 2.2, flip: false })} options={[{ v: 'z', label: 'Uzdužno' }, { v: 'x', label: 'Poprečno' }, { v: 'y', label: 'Vodoravno' }]} />
      <input aria-label="Položaj reza" type="range" className="el-range !w-[150px]" min={lo} max={hi} step={0.05} value={sec.pos} style={range(sec.pos, lo, hi)} onChange={(e) => setSec({ pos: +e.target.value })} /><span className="w-[46px]">{n1(sec.pos)} m</span>
      <Btn onClick={() => setSec({ flip: !sec.flip })}>Okreni</Btn><Btn onClick={() => setSec({ pipes: !sec.pipes })}>{sec.pipes ? 'Presijeci i cijevi' : 'Ostavi cijele cijevi'}</Btn>
      {aptId && <Btn onClick={through}>Kroz stan {+aptId.slice(1)}</Btn>}
    </div>);
  if (ex) opts.push(<div key="e" className="flex items-center gap-2.5"><span className="text-ink-2">Razmak spratova</span><input aria-label="Razmak spratova" type="range" className="el-range !w-[150px]" min={0} max={5} step={0.05} value={gap} style={range(gap, 0, 5)} onChange={(e) => setView({ gaps: NO_GAPS.map(() => +e.target.value) })} /><span className="w-[40px]">{n1(gap)} m</span></div>);
  const lens = LENSES.find((l) => l.v === view.mode)!;
  void inputs;
  return (
    <div className="absolute left-0 bottom-0 z-20 flex flex-col items-start max-w-[calc(100%-312px)]">
      {opts.length > 0 && <div className="bg-panel border-t border-r border-line2 px-2 py-1 flex flex-wrap items-center gap-x-4 gap-y-1">{opts}</div>}
      <div className="h-[32px] bg-panel border-t border-r border-line2 flex items-stretch">
        <Drop up title="Prikaz" label={<><span className="text-ink-2">Prikaz</span><b className="font-semibold">{lens.name}</b></>}>
          {(close) => LENSES.map((l) => <MenuItem key={l.v} on={l.v === view.mode} hint={l.hint} onClick={() => { setView({ mode: l.v }); close(); }}>{l.name}</MenuItem>)}
        </Drop>
        <Scale />
        <Tab on={sec.on} title="Ravan reza kroz zgradu" onClick={() => setSec({ on: !sec.on })}>Rez</Tab>
        <Tab on={ex} title="Razdvoji spratove" onClick={() => setView({ gaps: ex ? NO_GAPS : NO_GAPS.map(() => 2.6), floor: null })}>Razdvoji</Tab>
        <div className="border-l border-line"><Drop up title="Pogledi kamere" label="Pogled">
          {(close) => <>
            {([['Uklopi zgradu', 'home'], ['Sprijeda, jug', 'south'], ['Straga, sjever', 'north'], ['Istok', 'east'], ['Zapad', 'west'], ['Odozgo', 'top']] as const).map(([l, k]) => <MenuItem key={k} onClick={() => { camera(k); close(); }}>{l}</MenuItem>)}
            <MenuItem disabled={!sel} onClick={() => { camera('selection'); close(); }}>Na odabrani dio</MenuItem>
            <MenuItem hint="Backspace" onClick={() => { camera('back'); close(); }}>Prethodni kadar</MenuItem>
            <div className="border-t border-line my-1" />
            {savedViews.map((v) => <div key={v.name} className="flex"><div className="flex-1"><MenuItem onClick={() => { openView(v); close(); }}>{v.name}</MenuItem></div><button title="Obriši pogled" className="w-[28px] grid place-items-center text-ink-3 hover:text-ink" onClick={() => dropView(v.name)}><Trash2 size={12} /></button></div>)}
            <form className="px-3 py-1 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget, t = (new FormData(f).get('n') as string).trim(); saveView(t || `Pogled ${savedViews.length + 1}`); f.reset(); }}><input name="n" placeholder="Naziv pogleda" maxLength={30} className="el-num !text-left flex-1 w-[120px]" /><Btn variant="line">Sačuvaj</Btn></form>
          </>}
        </Drop></div>
        <Tab title="Prati toplotu od mreže do stana" onClick={() => setJourney(0)}>Put toplote</Tab>
      </div>
    </div>
  );
}

/** Sastavnica: kao na crtežu, kaže šta gledam i odakle su podaci. */
export function TitleBlock() {
  const { view, variant, variants, cur, hour, inputs } = useSim();
  const hh = `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
  const t = { povrsina: ', površina', gubici: ', gubici', unutra: ', prostorije', izolacija: ', izolacija' }[view.thermal];
  const name = view.before ? 'Postojeće stanje' : variant === 'base' ? 'Postojeće stanje' : variants.find((v) => v.id === variant)?.name;
  const c = (k: string, v: ReactNode, cls = '') => <div className={`px-2 py-[3px] min-w-0 ${cls}`}><div className="text-s1 text-ink-3 leading-[14px]">{k}</div><div className="truncate leading-[18px]">{v}</div></div>;
  return (
    <div className="absolute right-0 bottom-0 z-10 w-[312px] bg-panel border-l border-t border-line2 grid grid-cols-[1.35fr_1fr] divide-x divide-line">
      {c('Objekat', <b className="font-semibold">Stambena zgrada B-01</b>)}{c('Varijanta', name)}
      {c('Prikaz', `${LENSES.find((l) => l.v === view.mode)!.name}${view.mode === 'termalna' ? t : ''}${view.section.on ? ', rez' : ''}`, 'border-t border-line')}{c('Stanje', `${hh}, ${n1(cur.te)} °C`, 'border-t border-line')}
      <div className="col-span-2 px-2 py-[3px] border-t border-line text-s1 text-ink-2">Simulacija, demo ulazni podaci{inputs.faults.commLoss || Object.values(inputs.faults).some((v) => v === true || typeof v === 'number' && v !== 0) || inputs.faults.closedRiser !== null ? '. Uključen simulirani kvar' : ', bez mjerenja'}</div>
    </div>
  );
}

const AX = { fontSize: 12, fill: '#A3A9AC' };
function Plot({ title, data, lines, hour, unit, dom }: { title: string; data: object[]; lines: [string, string, string][]; hour: number; unit: string; dom?: [number | 'auto', number | 'auto'] }) {
  return (
    <figure className="flex-1 min-w-0 px-4 pt-2 flex flex-col border-l border-line first:border-l-0">
      <figcaption className="flex gap-3 whitespace-nowrap"><b className="font-semibold">{title}</b><span className="text-ink-3">{unit}</span><span className="flex-1" />{lines.map(([k, l, c]) => <span key={k} className="flex items-center gap-1.5 text-ink-2"><i className="w-[12px] h-[2px]" style={{ background: c }} />{l}</span>)}</figcaption>
      <div className="flex-1 -ml-3"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="#383D41" /><XAxis dataKey="hh" type="number" domain={[0, 24]} ticks={[0, 6, 12, 18, 24]} tick={AX} stroke="#4B5155" tickLine={false} /><YAxis width={36} domain={dom ?? ['auto', 'auto']} tickCount={4} tickFormatter={(v: number) => String(Math.round(v * 10) / 10).replace('.', ',')} tick={AX} stroke="#4B5155" tickLine={false} />
        {lines.map(([k, , c]) => <Line key={k} dataKey={k} stroke={c} strokeWidth={1.6} dot={false} isAnimationActive={false} />)}<ReferenceLine x={hour} stroke="#E6E8E8" />
      </LineChart></ResponsiveContainer></div>
    </figure>
  );
}

export function Timeline() {
  const { hour, playing, rate, cur, day, timeline: big } = useSim();
  const { setHour, setPlaying, setRate, ui } = useSim.getState();
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const id = setInterval(() => { const now = performance.now(), s = useSim.getState(); s.setHour(s.hour + ((now - last) / 1000) * s.rate); last = now; }, 120);
    return () => clearInterval(id);
  }, [playing]);
  const data = day?.hours.map((h) => ({ ...h, hh: h.h + 0.5 })) ?? [];
  const te = data.map((h) => h.te), a = Math.min(...te), b = Math.max(...te);
  const pts = data.map((h) => `${(h.hh / 24) * 100},${26 - ((h.te - a) / Math.max(0.1, b - a)) * 16}`).join(' ');
  const V = ({ k, v, u, c }: { k: string; v: string; u: string; c?: string }) => <div className="px-3 flex items-baseline gap-1.5 whitespace-nowrap border-l border-line h-full pt-[10px]"><span className="text-ink-2 max-[1380px]:hidden">{k}</span><b className="font-semibold" style={{ color: c }}>{v}</b><span className="text-ink-3">{u}</span></div>;
  return (
    <footer className="flex-none bg-panel border-t border-line2 relative z-20">
      {big && <div className="h-[220px] flex border-b border-line pb-2">
        <Plot title="Voda" unit="°C" data={data} hour={hour} dom={[20, 'auto']} lines={[['tSup', 'polaz', '#FF6A3D'], ['tRet', 'povrat', '#4AA8FF']]} />
        <Plot title="Toplotna snaga" unit="kW" data={data} hour={hour} dom={[0, 'auto']} lines={[['P', day ? `${n0(day.energy)} kWh za dan` : '', '#E6E8E8']]} />
        <Plot title="Stanovi" unit="°C" data={data} hour={hour} lines={[['tiMax', 'najtopliji', '#FF6A3D'], ['tiAvg', 'prosjek', '#E6E8E8'], ['tiMin', 'najhladniji', '#4AA8FF']]} />
      </div>}
      <div className="h-[40px] flex items-stretch">
        <button title={playing ? 'Pauza (razmak)' : 'Pokreni dan (razmak)'} onClick={() => setPlaying(!playing)} className={`w-[44px] grid place-items-center ${playing ? 'bg-amber text-[#16191B]' : 'hover:bg-hover'}`}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
        <button title="Brzina simulacije" onClick={() => setRate(rate === 0.5 ? 1.5 : rate === 1.5 ? 4 : 0.5)} className="px-2.5 border-l border-line text-ink-2 hover:text-ink whitespace-nowrap">{n1(rate)} h/s</button>
        <div className="px-3 grid place-items-center text-s3 font-semibold border-l border-line w-[70px]">{String(Math.floor(hour)).padStart(2, '0')}:{String(Math.floor((hour % 1) * 60)).padStart(2, '0')}</div>
        <div className="flex-1 relative min-w-[140px] border-l border-line">
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden>
            {Array.from({ length: 25 }, (_, i) => <path key={i} d={`M${(i / 24) * 100} 40v${i % 6 ? -4 : -9}`} stroke="#838A8E" vectorEffect="non-scaling-stroke" />)}
            <polyline points={pts} fill="none" stroke="#A3A9AC" vectorEffect="non-scaling-stroke" /><path d={`M${(hour / 24) * 100} 0V40`} stroke="#E9A23B" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </svg>
          <input aria-label="Sat u danu" type="range" min={0} max={23.95} step={0.05} value={hour} onChange={(e) => setHour(+e.target.value)} className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize focus-visible:opacity-100" />
        </div>
        <V k="Vanjska" v={n1(cur.te)} u="°C" /><V k="Polaz" v={n1(cur.tSup)} u="°C" c="#FF8A66" /><V k="Povrat" v={n1(cur.tRet)} u="°C" c="#7CC0FF" /><V k="Protok" v={n2(cur.V)} u="m³/h" /><V k="Snaga" v={n1(cur.P / 1000)} u="kW" />
        <button title={big ? 'Smanji grafikone' : 'Otvori grafikone dana'} aria-expanded={big} onClick={() => ui({ timeline: !big })} className="w-[40px] grid place-items-center border-l border-line text-ink-2 hover:text-ink">{big ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
      </div>
    </footer>
  );
}

const STEP_S = 8;
export function JourneyBar() {
  const j = useSim((s) => s.journey), cur = useSim((s) => s.cur), go = useSim((s) => s.setJourney);
  const [p, setP] = useState(0);
  const t = useRef(0), step = j?.step, playing = j?.playing;
  useEffect(() => { t.current = 0; setP(0); }, [step]);
  useEffect(() => {
    if (step === undefined || !playing) return;
    const id = setInterval(() => {
      t.current += 0.1 / STEP_S;
      if (t.current < 1) return setP(t.current);
      clearInterval(id);
      if (step < JOURNEY.length - 1) go(step + 1, true); else { setP(1); go(step, false); }
    }, 100);
    return () => clearInterval(id);
  }, [step, playing, go]);
  if (!j) return null;
  const st = JOURNEY[j.step], v = st.value(cur);
  const B = ({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) => <button title={title} onClick={onClick} className="w-[34px] grid place-items-center text-ink-2 hover:text-ink">{children}</button>;
  return (
    <div className="absolute inset-x-0 bottom-0 z-20 bg-panel border-t border-line2">
      <div className="flex h-[3px] gap-px">{JOURNEY.map((_, i) => <span key={i} className="flex-1 bg-line"><span className="block h-full bg-amber" style={{ width: i < j.step ? '100%' : i === j.step ? `${Math.min(100, p * 100)}%` : 0 }} /></span>)}</div>
      <div className="flex items-stretch h-[76px]">
        <div className="px-4 grid place-items-center text-s4 font-semibold border-r border-line">{j.step + 1}<span className="sr-only"> od {JOURNEY.length}</span></div>
        <div className="flex-1 min-w-0 px-4 py-2.5"><div className="text-s3 font-semibold truncate">{st.title}</div><div className="text-ink-2 max-w-[90ch]">{st.text(cur)}</div></div>
        <div className="px-5 py-2 border-l border-line"><div className="text-s4 font-semibold">{v.v}<span className="text-s2 font-normal text-ink-2 ml-1.5">{v.u}</span></div><div className="text-s1 text-ink-2 whitespace-nowrap">{v.k}</div></div>
        <div className="flex border-l border-line px-1"><B title="Prethodni korak" onClick={() => go(Math.max(0, j.step - 1), j.playing)}><SkipBack size={14} /></B><B title={j.playing ? 'Pauza' : 'Pokreni'} onClick={() => (p >= 1 ? go(0, true) : go(j.step, !j.playing))}>{j.playing ? <Pause size={14} /> : <Play size={14} />}</B><B title="Sljedeći korak" onClick={() => go(Math.min(JOURNEY.length - 1, j.step + 1), j.playing)}><SkipForward size={14} /></B><B title="Završi" onClick={() => go(null)}><X size={14} /></B></div>
      </div>
    </div>
  );
}
