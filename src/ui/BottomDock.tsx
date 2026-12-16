import { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, SkipForward } from 'lucide-react';
import { ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis, ReferenceLine, CartesianGrid } from 'recharts';
import { useSim } from '../store/useSim';
import { n0, n1, n2, Seg } from './kit';

const AX = { fontSize: 9.5, fill: '#565B64' };

function Tele({ k, v, u, color }: { k: string; v: string; u: string; color?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[9.5px] uppercase tracking-[0.13em] text-ink-3 truncate">{k}</div>
      <div className="mono text-[15px] leading-5" style={{ color }}>{v}<span className="text-[10px] text-ink-3 ml-1">{u}</span></div>
    </div>
  );
}

export function BottomDock() {
  const hour = useSim((s) => s.hour);
  const setHour = useSim((s) => s.setHour);
  const playing = useSim((s) => s.playing);
  const setPlaying = useSim((s) => s.setPlaying);
  const rate = useSim((s) => s.rate);
  const setRate = useSim((s) => s.setRate);
  const cur = useSim((s) => s.cur);
  const day = useSim((s) => s.day);
  const busy = useSim((s) => s.busy);

  // reprodukcija dana (~8 Hz osvježavanje stanja)
  const acc = useRef(0);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      acc.current = (now - last) / 1000;
      last = now;
      const st = useSim.getState();
      st.setHour(st.hour + acc.current * st.rate);
    }, 120);
    return () => clearInterval(id);
  }, [playing]);

  const data = day?.hours.map((h) => ({ ...h, hh: h.h + 0.5 })) ?? [];
  const size = useSim((s) => s.view.dock), setView = useSim((s) => s.setView);
  const hh = Math.floor(hour), mm = Math.floor((hour - hh) * 60);

  return (
    <div className={`${size === 'min' ? 'h-[46px]' : size === 'max' ? 'h-[380px]' : 'h-[184px]'} flex-none bg-panel border-t border-line flex min-w-0 relative overflow-hidden`}>
      {busy && <div className="el-busy h-px top-0" />}
      {/* timeline */}
      <div className="flex-1 min-w-0 px-4 py-2.5 flex flex-col">
        <div className="flex items-center gap-3">
          <div className="el-h flex-none"><span>Dan</span></div>
          <span className="flex-1" />
          <button onClick={() => setPlaying(!playing)} className={`w-[28px] h-[24px] flex items-center justify-center rounded-[2px] border ${playing ? 'border-amber bg-amber text-[#0A0B0D]' : 'border-line2 text-ink hover:border-amber'}`}>
            {playing ? <Pause size={12} /> : <Play size={12} />}
          </button>
          <button onClick={() => setHour(Math.floor(hour) + 1)} className="w-[28px] h-[24px] flex items-center justify-center rounded-[2px] border border-line2 text-ink-2 hover:text-ink"><SkipForward size={12} /></button>
          <div className="w-[186px] hidden min-[1880px]:block"><Seg size="sm" value={String(rate)} onChange={(v) => setRate(Number(v))} options={[{ v: '0.5', label: '0,5 h/s' }, { v: '1.5', label: '1,5 h/s' }, { v: '4', label: '4 h/s' }]} /></div>
          <button title="Smanji panel" disabled={size === 'min'} onClick={() => setView({ dock: size === 'max' ? 'norm' : 'min' })} className="text-ink-3 hover:text-ink disabled:opacity-25"><ChevronDown size={14} /></button>
          <button title="Proširi grafikone" disabled={size === 'max'} onClick={() => setView({ dock: size === 'min' ? 'norm' : 'max' })} className="text-ink-3 hover:text-ink disabled:opacity-25"><ChevronUp size={14} /></button>
          <span className="mono text-[15px] text-amber w-[46px] text-right">{String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')}</span>
        </div>
        <div className="relative mt-2 h-[22px]">
          <div className="absolute inset-x-0 top-[10px] h-px bg-white/10" />
          {Array.from({ length: 25 }, (_, i) => (
            <div key={i} className="absolute top-[6px]" style={{ left: `${(i / 24) * 100}%` }}>
              <div className={`w-px ${i % 6 === 0 ? 'h-[9px] bg-white/30' : 'h-[5px] bg-white/12 mt-[2px]'}`} />
              {i % 6 === 0 && <div className="mono text-[9px] text-ink-3 -translate-x-1/2 mt-0.5">{String(i).padStart(2, '0')}</div>}
            </div>
          ))}
          <div className="absolute top-[3px] w-[2px] h-[15px] bg-amber shadow-[0_0_8px_rgba(242,169,59,0.7)]" style={{ left: `calc(${(hour / 24) * 100}% - 1px)` }} />
          <input type="range" min={0} max={23.99} step={0.05} value={hour} onChange={(e) => setHour(parseFloat(e.target.value))} className="absolute inset-0 w-full opacity-0 cursor-ew-resize" />
        </div>
        <div className="grid grid-cols-3 gap-3 mt-auto pt-3 border-t border-line">
          <Tele k="Vanjska temp." v={n1(cur.te)} u="°C" color="#9CC8F2" />
          <Tele k="Toplotna snaga" v={n1(cur.P / 1000)} u="kW" color="#F2A93B" />
          <Tele k="Energija / dan" v={day ? n0(day.energy) : '…'} u="kWh" />
        </div>
      </div>
      {/* grafik temperatura */}
      <div className={`${size === 'min' ? 'hidden' : size === 'max' ? 'w-[36%]' : 'w-[270px] 2xl:w-[320px]'} border-l border-line py-2 pr-2 flex flex-col`}>
        <div className="px-3 flex items-center gap-2 text-[9.5px] uppercase tracking-[0.12em] text-ink-3">
          Temperature 24 h
          <span className="flex-1" />
          <span className="mono normal-case tracking-normal"><span className="text-supply">━</span> T_p <span className="text-ret">━</span> T_r <span className="text-[#9CC8F2]">┅</span> T_e</span>
        </div>
        <div className="flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: -12 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
              <XAxis dataKey="hh" type="number" domain={[0, 24]} ticks={[0, 6, 12, 18, 24]} tick={AX} stroke="rgba(255,255,255,0.08)" tickLine={false} />
              <YAxis yAxisId="w" domain={[20, 95]} ticks={[30, 50, 70, 90]} tick={AX} stroke="rgba(255,255,255,0.08)" tickLine={false} />
              <YAxis yAxisId="o" orientation="right" domain={[-20, 20]} hide />
              <Line yAxisId="w" dataKey="tSup" stroke="#FF5B2E" dot={false} strokeWidth={1.6} isAnimationActive={false} />
              <Line yAxisId="w" dataKey="tRet" stroke="#2E9BFF" dot={false} strokeWidth={1.6} isAnimationActive={false} />
              <Line yAxisId="o" dataKey="te" stroke="#9CC8F2" strokeDasharray="3 3" dot={false} strokeWidth={1} isAnimationActive={false} />
              <ReferenceLine yAxisId="w" x={hour} stroke="#F2A93B" strokeOpacity={0.8} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
      {/* grafik snage */}
      <div className={`${size === 'min' ? 'hidden' : size === 'max' ? 'w-[32%]' : 'w-[230px] 2xl:w-[280px]'} border-l border-line py-2 pr-2 flex flex-col`}>
        <div className="px-3 text-[9.5px] uppercase tracking-[0.12em] text-ink-3">Toplotna snaga · kW</div>
        <div className="flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: -12 }}>
              <defs>
                <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F2A93B" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#F2A93B" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
              <XAxis dataKey="hh" type="number" domain={[0, 24]} ticks={[0, 6, 12, 18, 24]} tick={AX} stroke="rgba(255,255,255,0.08)" tickLine={false} />
              <YAxis tick={AX} stroke="rgba(255,255,255,0.08)" tickLine={false} domain={[0, 'auto']} />
              <Area dataKey="P" stroke="#F2A93B" fill="url(#pg)" strokeWidth={1.5} isAnimationActive={false} />
              <ReferenceLine x={hour} stroke="#F2A93B" strokeOpacity={0.8} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
