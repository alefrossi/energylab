import { RotateCcw, Siren } from 'lucide-react';
import { useSim } from '../store/useSim';
import { MODEL } from '../engine/building';
import { n0, n1 } from './kit';

export function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
      <path d="M14 2.5 L24.5 8.5 V19.5 L14 25.5 L3.5 19.5 V8.5 Z" stroke="#F2A93B" strokeWidth="1.3" />
      <path d="M14 14 L24.5 8.5 M14 14 L3.5 8.5 M14 14 V25.5" stroke="#565B64" strokeWidth="1" />
      <path d="M7.5 18 V12 L11 14" stroke="#FF5B2E" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M20.5 18 V12 L17 14" stroke="#2E9BFF" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function Readout({ k, v, u, color }: { k: string; v: string; u: string; color?: string }) {
  return (
    <div className="flex flex-col justify-center px-3.5 border-l border-line h-full">
      <span className="text-[9.5px] uppercase tracking-[0.14em] text-ink-3">{k}</span>
      <span className="mono text-[13px] leading-4" style={{ color }}>{v}<span className="text-ink-3 text-[10px] ml-1">{u}</span></span>
    </div>
  );
}

export function TopBar() {
  const cur = useSim((s) => s.cur);
  const inputs = useSim((s) => s.inputs);
  const alarms = useSim((s) => s.alarms);
  const hour = useSim((s) => s.hour);
  const playing = useSim((s) => s.playing);
  const setTab = useSim((s) => s.setTab);
  const reset = useSim((s) => s.resetInputs);
  const crit = alarms.filter((a) => a.level === 'crit').length;
  const warn = alarms.filter((a) => a.level === 'warn').length;
  const hh = Math.floor(hour), mm = Math.floor((hour - hh) * 60);
  const anyFault = Object.entries(inputs.faults).some(([k, v]) => (k === 'sensorOffset' ? v !== 0 : v !== null && v !== false));

  return (
    <header className="h-[50px] flex items-stretch bg-panel border-b border-line">
      <div className="flex items-center gap-2.5 px-4 w-[356px] border-r border-line">
        <Logo />
        <div className="leading-tight">
          <div className="text-[13.5px] font-semibold tracking-[0.18em]">ENERGYLAB</div>
          <div className="text-[9.5px] tracking-[0.2em] text-ink-3 uppercase">Digitalni blizanac zgrade</div>
        </div>
      </div>
      <div className="flex flex-col justify-center px-4 min-w-0 flex-1">
        <div className="text-[12.5px] truncate">
          <span className="text-ink-3 mono text-[11px] mr-2">PROJEKAT</span>
          Stambena zgrada B-01 <span className="text-ink-3">·</span> P+4 <span className="text-ink-3">·</span> {MODEL.apartments.length} stanova <span className="text-ink-3">·</span> <span className="mono">{n0(MODEL.floorArea)} m²</span>
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span className={`flex items-center gap-1.5 mono text-[10px] tracking-[0.1em] px-1.5 border rounded-[1px] ${anyFault ? 'border-crit/50 text-crit' : 'border-ok/40 text-ok'}`}>
            <span className={`w-[5px] h-[5px] rounded-full ${anyFault ? 'bg-crit' : 'bg-ok'} el-live`} />
            {anyFault ? 'SIMULACIJA · AKTIVNI KVAROVI' : 'SIMULACIJA · STACIONARNO STANJE'}
          </span>
          <span className="mono text-[10px] text-ink-3">{inputs.mode === 'kompenzacija' ? 'REGULACIJA: VREMENSKA KOMPENZACIJA' : `REGULACIJA: KONSTANTNI POLAZ ${n0(inputs.tConst)} °C`}</span>
          <span className="mono text-[10px] text-ink-3">· DEMO PODACI</span>
        </div>
      </div>
      <Readout k="Vrijeme" v={`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`} u={playing ? '▶' : ''} />
      <Readout k="Vanjska" v={n1(cur.te)} u="°C" color="#9CC8F2" />
      <Readout k="Polaz" v={n1(cur.tSup)} u="°C" color="#FF7A4F" />
      <Readout k="Povrat" v={n1(cur.tRet)} u="°C" color="#5AB0FF" />
      <Readout k="Snaga" v={n1(cur.P / 1000)} u="kW" />
      <button onClick={() => setTab('alarmi')} className="flex items-center gap-2 px-3.5 border-l border-line hover:bg-white/[0.03]">
        <Siren size={15} className={crit ? 'text-crit el-live' : warn ? 'text-warn' : 'text-ink-3'} />
        <span className="mono text-[12px]">
          <span className={crit ? 'text-crit' : 'text-ink-3'}>{crit}</span>
          <span className="text-ink-3 mx-1">/</span>
          <span className={warn ? 'text-warn' : 'text-ink-3'}>{warn}</span>
        </span>
      </button>
      <button onClick={reset} title="Vrati sve ulaze na početne vrijednosti" className="flex items-center gap-1.5 px-3.5 border-l border-line text-ink-2 hover:text-ink hover:bg-white/[0.03] text-xs">
        <RotateCcw size={13} /> Reset
      </button>
    </header>
  );
}
