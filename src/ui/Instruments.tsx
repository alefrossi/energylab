// Donji rub radnog prostora: sastavnica, vremenska traka i put toplote. Komande nad modelom su u Dock.tsx.
import { ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { useSim } from '../store/useSim';
import { JOURNEY } from '../engine/journey';
import { thermalScale } from '../scene/ThermalSkin';
import { INSUL_CSS, RAMP_CSS, THERMO_CSS } from '../scene/theme';
import { LENSES } from './commands';
import { Chart, Legend, Series } from './Chart';
import { useCompact } from './useCompact';
import { n0, n1, n2 } from './kit';

const HOT = '#EF5A2A', COLD = '#3A8FE0', INK = '#D5DADC';
const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;


export function Scale() {
  const { view, cur, inputs } = useSim();
  let css = RAMP_CSS, lo = '', hi = '', u = '';
  if (view.mode === 'termalna') {
    const s = thermalScale(view.thermal, cur.te, inputs.tSet), f = s.unit === 'W/m²K' ? n2 : s.unit === 'W/m²' ? n0 : n1;
    css = view.thermal === 'izolacija' ? INSUL_CSS : view.thermal === 'unutra' ? RAMP_CSS : THERMO_CSS; lo = f(s.min); hi = f(s.max); u = s.unit;
  } else if (view.mode === 'instalacija' && view.pipeColor !== 'vod') [lo, hi, u] = { temp: ['25', '90', '°C'], brzina: ['0', '0,6', 'm/s'], pad: ['0', '250', 'Pa/m'] }[view.pipeColor];
  else if (view.mode === 'puni') return null;
  else return <div className="px-2 h-[26px] flex items-center gap-4 whitespace-nowrap border-b border-line">{[['#FF6A3D', 'polaz'], ['#4AA8FF', 'povrat']].map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><i className="w-[18px] h-[3px]" style={{ background: c }} />{l}</span>)}</div>;
  return <div title="Rezultat proračuna, nije termografski snimak" className="px-2 h-[26px] flex items-center gap-2 whitespace-nowrap border-b border-line">{lo}<i className="flex-1 h-[8px]" style={{ background: css }} />{hi} <span className="text-ink-2">{u}</span></div>;
}

/** Sastavnica: kao na crtežu, kaže šta gledam i odakle su podaci. */
export function TitleBlock() {
  const { view, variant, variants, cur, hour, inputs } = useSim();
  const hh = `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
  const t = { povrsina: ', površina', gubici: ', gubici', unutra: ', prostorije', izolacija: ', izolacija' }[view.thermal];
  const name = view.before ? 'Postojeće stanje' : variant === 'base' ? 'Postojeće stanje' : variants.find((v) => v.id === variant)?.name;
  const c = (k: string, v: ReactNode, cls = '') => <div className={`px-2 py-[3px] min-w-0 ${cls}`}><div className="text-s1 text-ink-3 leading-[14px]">{k}</div><div className="truncate leading-[18px]">{v}</div></div>;
  return (
    <div className="absolute right-0 bottom-0 z-10 w-[312px] bg-panel border-l border-t border-line2 max-[1100px]:hidden"><Scale /><div className="grid grid-cols-[1.35fr_1fr] divide-x divide-line">
      {c('Objekat', <b className="font-semibold">Stambena zgrada B-01</b>)}{c('Varijanta', name)}
      {c('Prikaz', `${LENSES.find((l) => l.v === view.mode)!.name}${view.mode === 'termalna' ? t : ''}${view.section.on ? ', rez' : ''}`, 'border-t border-line')}{c('Stanje', `${hh}, ${n1(cur.te)} °C`, 'border-t border-line')}
      <div className="col-span-2 px-2 py-[3px] border-t border-line text-s1 text-ink-2">Simulacija, demo ulazni podaci{inputs.faults.commLoss || Object.values(inputs.faults).some((v) => v === true || typeof v === 'number' && v !== 0) || inputs.faults.closedRiser !== null ? '. Uključen simulirani kvar' : ', bez mjerenja'}</div>
    </div></div>
  );
}

function Plot({ title, note, unit, fmt, data, series, hour, values, dom }: { title: string; note?: string; unit: string; fmt: (v: number) => string; data: Record<string, number>[]; series: Series[]; hour: number; values: Record<string, number>; dom?: [number | null, number | null] }) {
  return (
    <figure className="flex-1 min-w-0 px-4 pt-2.5 pb-1 flex flex-col border-l border-line first:border-l-0 max-[900px]:border-l-0 max-[900px]:border-t max-[900px]:flex-none max-[900px]:h-[190px]">
      <figcaption className="flex items-baseline gap-3 whitespace-nowrap mb-1"><b className="font-semibold">{title}</b>{note && <span className="text-ink-2 text-s1">{note}</span>}<span className="flex-1" />{series.length > 1 && <Legend series={series} />}</figcaption>
      <div className="flex-1 min-h-0">{data.length > 0 && <Chart label={title} data={data} x="hh" xDomain={[0, 24]} xTicks={[0, 6, 12, 18, 24]} xUnit="h" xFmt={(v) => (Number.isInteger(v) ? String(v) : clock(v))} series={series} unit={unit} fmt={fmt} yDomain={dom} now={{ x: hour, values, label: clock(hour) }} onPick={(h) => useSim.getState().setHour(Math.min(23.95, h))} />}</div>
    </figure>
  );
}

/** očitanje: naziv, vrijednost, jedinica i položaj u današnjem rasponu */
function Read({ k, v, u, c, now, day }: { k: string; v: string; u: string; c?: string; now: number; day: number[] }) {
  const a = Math.min(...day), b = Math.max(...day), p = day.length && b - a > 1e-6 ? Math.min(1, Math.max(0, (now - a) / (b - a))) : 0.5;
  return (
    <div className="px-3.5 min-w-[92px] flex flex-col justify-center border-l border-line" title={k} data-hint={day.length ? `Danas od ${n1(a)} do ${n1(b)} ${u}. Crtica pokazuje gdje je sadašnja vrijednost.` : undefined}>
      <span className="text-s1 leading-[14px] text-ink-2 whitespace-nowrap flex items-center gap-1.5">{c && <i className="w-[8px] h-[3px]" style={{ background: c }} />}{k}</span>
      <span className="whitespace-nowrap leading-[20px]"><b className="font-semibold text-[17px]">{v}</b><span className="text-ink-3 text-s1 ml-1">{u}</span></span>
      <span className="relative h-[2px] bg-line mt-[3px]" aria-hidden><i className="absolute -top-[2px] w-[2px] h-[6px] transition-[left] duration-200" style={{ left: `calc(${p * 100}% - 1px)`, background: c ?? INK }} /></span>
    </div>
  );
}

export function Timeline() {
  const { hour, playing, rate, cur, day, timeline: big } = useSim(), compact = useCompact();
  const { setHour, setPlaying, setRate, ui } = useSim.getState();
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const id = setInterval(() => { const now = performance.now(), s = useSim.getState(); s.setHour(s.hour + ((now - last) / 1000) * s.rate); last = now; }, 120);
    return () => clearInterval(id);
  }, [playing]);
  const data = day?.hours.map((h) => ({ ...h, hh: h.h + 0.5 })) ?? [];
  const te = data.map((h) => h.te), a = Math.min(...te), b = Math.max(...te);
  const pts = data.map((h) => `${(h.hh / 24) * 100},${34 - ((h.te - a) / Math.max(0.1, b - a)) * 20}`).join(' ');
  const tis = cur.apts.map((x) => x.ti), of = (k: 'te' | 'tSup' | 'tRet' | 'P') => data.map((h) => h[k]);
  const ti = { tiMax: Math.max(...tis), tiMin: Math.min(...tis), tiAvg: tis.reduce((x, y) => x + y, 0) / tis.length };
  return (
    <footer className="flex-none bg-panel border-t border-line2 relative z-20">
      {big && <div className="h-[232px] flex border-b border-line pb-1.5 max-[900px]:block max-[900px]:h-[46vh] max-[900px]:overflow-y-auto">
        <Plot title="Temperatura vode" unit="°C" fmt={n1} data={data} hour={hour} values={{ tSup: cur.tSup, tRet: cur.tRet }} dom={[20, null]} series={[{ key: 'tSup', name: 'polaz', color: HOT }, { key: 'tRet', name: 'povrat', color: COLD }]} />
        <Plot title="Toplotna snaga" note={day ? `${n0(day.energy)} kWh za dan` : undefined} unit="kW" fmt={n1} data={data} hour={hour} values={{ P: cur.P / 1000 }} dom={[0, null]} series={[{ key: 'P', name: 'snaga', color: INK, area: true }]} />
        <Plot title="Temperatura stanova" unit="°C" fmt={n1} data={data} hour={hour} values={ti} series={[{ key: 'tiMax', name: 'najtopliji', color: HOT }, { key: 'tiAvg', name: 'prosjek', color: INK }, { key: 'tiMin', name: 'najhladniji', color: COLD }]} />
      </div>}
      <div className="h-[52px] flex items-stretch overflow-hidden">
        <button title={playing ? 'Pauza' : 'Pokreni dan'} data-hint="Prati temperature i tok kroz 24 sata." data-key="razmak" onClick={() => setPlaying(!playing)} className={`flex-none w-[52px] grid place-items-center ${playing ? 'bg-amber text-[#16191B]' : 'hover:bg-hover'}`}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
        <button title="Brzina simulacije" data-hint="Koliko sati prođe u jednoj sekundi." onClick={() => setRate(rate === 0.5 ? 1.5 : rate === 1.5 ? 4 : 0.5)} className="flex-none px-3 border-l border-line text-ink-2 hover:text-ink whitespace-nowrap max-[900px]:hidden">{n1(rate)} h/s</button>
        <div className="flex-none px-3 grid place-items-center text-[20px] font-semibold border-l border-line w-[76px]">{clock(hour)}</div>
        <div className="flex-1 relative min-w-[90px] border-l border-line" title="Sat u danu" data-hint="Povuci za drugi sat. Linija je vanjska temperatura.">
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 52" preserveAspectRatio="none" aria-hidden>
            {Array.from({ length: 25 }, (_, i) => <path key={i} d={`M${(i / 24) * 100} 52v${i % 6 ? -4 : -8}`} stroke="#87929A" vectorEffect="non-scaling-stroke" />)}
            {data.length > 0 && <polyline points={pts} fill="none" stroke="#A7B0B5" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}<path d={`M${(hour / 24) * 100} 0V52`} stroke="#E9A23B" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </svg>
          {!compact && [6, 12, 18].map((h) => <span key={h} aria-hidden className="absolute bottom-[7px] text-s1 leading-none text-ink-3 pointer-events-none" style={{ left: `calc(${(h / 24) * 100}% + 4px)` }}>{h}</span>)}
          <input aria-label="Sat u danu" type="range" min={0} max={23.95} step={0.05} value={hour} onChange={(e) => setHour(+e.target.value)} className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize focus-visible:opacity-100" />
        </div>
        {!compact && <><Read k="Vanjska" v={n1(cur.te)} u="°C" now={cur.te} day={of('te')} /><Read k="Polaz" v={n1(cur.tSup)} u="°C" c="#FF6A3D" now={cur.tSup} day={of('tSup')} /><Read k="Povrat" v={n1(cur.tRet)} u="°C" c="#4AA8FF" now={cur.tRet} day={of('tRet')} /></>}
        {!compact && <div className="px-3.5 flex flex-col justify-center border-l border-line"><span className="text-s1 leading-[14px] text-ink-2">Protok</span><span className="whitespace-nowrap leading-[20px]"><b className="font-semibold text-[17px]">{n2(cur.V)}</b><span className="text-ink-3 text-s1 ml-1">m³/h</span></span><span className="h-[5px]" /></div>}
        <Read k="Snaga" v={n1(cur.P / 1000)} u="kW" now={cur.P / 1000} day={of('P')} />
        <button title={big ? 'Zatvori grafikone' : 'Otvori grafikone dana'} data-hint="Voda, snaga i temperature stanova." aria-expanded={big} onClick={() => ui({ timeline: !big })} className="flex-none w-[48px] grid place-items-center border-l border-line text-ink-2 hover:text-ink">{big ? <ChevronDown size={16} /> : <ChevronUp size={16} />}</button>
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
  const B = ({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) => <button title={title} aria-label={title} onClick={onClick} className="w-[34px] grid place-items-center text-ink-2 hover:text-ink">{children}</button>;
  return (
    <div className="absolute inset-x-0 bottom-0 z-20 bg-panel border-t border-line2">
      <div className="flex h-[3px] gap-px">{JOURNEY.map((_, i) => <span key={i} className="flex-1 bg-line"><span className="block h-full bg-amber" style={{ width: i < j.step ? '100%' : i === j.step ? `${Math.min(100, p * 100)}%` : 0 }} /></span>)}</div>
      <div className="flex items-stretch h-[76px] max-[900px]:h-auto max-[900px]:flex-wrap">
        <div className="px-4 grid place-items-center text-s4 font-semibold border-r border-line">{j.step + 1}<span className="sr-only"> od {JOURNEY.length}</span></div>
        <div className="flex-1 min-w-0 px-4 py-2.5"><div className="text-s3 font-semibold truncate">{st.title}</div><div className="text-ink-2 max-w-[90ch]">{st.text(cur)}</div></div>
        <div className="px-5 py-2 border-l border-line"><div className="text-s4 font-semibold">{v.v}<span className="text-s2 font-normal text-ink-2 ml-1.5">{v.u}</span></div><div className="text-s1 text-ink-2 whitespace-nowrap">{v.k}</div></div>
        <div className="flex border-l border-line px-1"><B title="Prethodni korak" onClick={() => go(Math.max(0, j.step - 1), j.playing)}><SkipBack size={14} /></B><B title={j.playing ? 'Pauza' : 'Pokreni'} onClick={() => (p >= 1 ? go(0, true) : go(j.step, !j.playing))}>{j.playing ? <Pause size={14} /> : <Play size={14} />}</B><B title="Sljedeći korak" onClick={() => go(Math.min(JOURNEY.length - 1, j.step + 1), j.playing)}><SkipForward size={14} /></B><B title="Završi" onClick={() => go(null)}><X size={14} /></B></div>
      </div>
    </div>
  );
}
