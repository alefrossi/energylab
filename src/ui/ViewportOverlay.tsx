import { Box, ScanEye, Scissors, Waypoints, Thermometer, Flame } from 'lucide-react';
import { useSim, ViewMode } from '../store/useSim';
import { GEO } from '../engine/building';
import { RAMP_CSS } from '../scene/theme';

const MODES: { v: ViewMode; label: string; icon: typeof Box }[] = [
  { v: 'puni', label: 'Puni', icon: Box },
  { v: 'rendgen', label: 'Rendgen', icon: ScanEye },
  { v: 'presjek', label: 'Presjek', icon: Scissors },
  { v: 'instalacija', label: 'Instalacija', icon: Waypoints },
  { v: 'termalna', label: 'Termalna', icon: Thermometer },
  { v: 'gubici', label: 'Gubici', icon: Flame },
];

const DESC: Record<ViewMode, string> = {
  puni: 'Realni materijali fasade',
  rendgen: 'Prozirni omotač · vidljiva instalacija',
  presjek: 'Vertikalni rez · slojevi zida u razmjeri',
  instalacija: 'Samo cijevi, radijatori i podstanica',
  termalna: 'Stanovi obojeni po temperaturi zraka',
  gubici: 'Omotač obojen po toplotnom fluksu q = U·ΔT',
};

export function ViewportOverlay() {
  const view = useSim((s) => s.view);
  const setView = useSim((s) => s.setView);
  const camera = useSim((s) => s.camera);
  const hover = useSim((s) => s.hover);

  return (
    <div className="absolute inset-0 pointer-events-none">
      <span className="el-crop tl" /><span className="el-crop tr" /><span className="el-crop bl" /><span className="el-crop br" />

      {/* naslov */}
      <div className="absolute top-[58px] left-5">
        <div className="mono text-[10px] tracking-[0.18em] text-amber">VIEWPORT · 3D</div>
        <div className="text-[15px] tracking-[0.04em] mt-0.5">STAMBENA ZGRADA B-01 <span className="text-ink-3">·</span> P+4</div>
        <div className="text-[11px] text-ink-3 mt-0.5">{DESC[view.mode]}{view.before && <span className="text-amber"> · STANJE PRIJE SANACIJE</span>}</div>
      </div>

      {/* režimi prikaza */}
      <div className="absolute top-4 left-5 pointer-events-auto flex bg-[#0A0B0D]/85 border border-line2 rounded-[2px] p-[3px] gap-[2px] backdrop-blur-sm">
        {MODES.map((m) => {
          const I = m.icon;
          const a = view.mode === m.v;
          return (
            <button key={m.v} onClick={() => setView({ mode: m.v })} title={DESC[m.v]}
              className={`h-[28px] px-2.5 whitespace-nowrap flex items-center gap-1.5 rounded-[1px] text-[11.5px] transition-colors ${a ? 'bg-amber text-[#0A0B0D] font-medium' : 'text-ink-2 hover:text-ink hover:bg-white/[0.05]'}`}>
              <I size={13} strokeWidth={1.6} />{m.label}
            </button>
          );
        })}
      </div>

      {/* kamera */}
      <div className="absolute top-4 right-5 pointer-events-auto flex flex-col items-end gap-1">
        <div className="mono text-[9.5px] tracking-[0.16em] text-ink-3 mb-0.5">KAMERA</div>
        <div className="flex gap-[2px]">
          {([['home', 'ISO'], ['south', 'J'], ['north', 'S'], ['east', 'I'], ['top', 'GORE']] as const).map(([k, l]) => (
            <button key={k} onClick={() => camera(k)} className="h-[24px] min-w-[28px] px-1.5 mono text-[10.5px] border border-line2 bg-[#0A0B0D]/80 text-ink-2 hover:text-amber hover:border-amber/60 rounded-[1px]">{l}</button>
          ))}
        </div>
      </div>

      {/* etaže + rez */}
      <div className="absolute left-5 bottom-5 pointer-events-auto bg-[#0A0B0D]/85 border border-line2 rounded-[2px] px-3 py-2.5 w-[230px] backdrop-blur-sm">
        <div className="flex items-center mb-1.5">
          <span className="mono text-[9.5px] tracking-[0.16em] text-ink-3 flex-1">IZOLACIJA ETAŽE</span>
        </div>
        <div className="flex gap-[2px]">
          {[null, -1, 0, 1, 2, 3, 4].map((f) => (
            <button key={String(f)} onClick={() => setView({ floor: f })}
              className={`flex-1 h-[22px] mono text-[10.5px] rounded-[1px] border ${view.floor === f ? 'bg-amber border-amber text-[#0A0B0D]' : 'border-line2 text-ink-2 hover:text-ink'}`}>
              {f === null ? 'SVE' : f === -1 ? 'P0' : `E${f + 1}`}
            </button>
          ))}
        </div>
        <div className="flex items-center mt-2.5">
          <span className="mono text-[9.5px] tracking-[0.16em] text-ink-3 flex-1">REZ PO VISINI</span>
          <span className="mono text-[10.5px]">{view.cut >= 0.999 ? 'isklj.' : `${(GEO.BASE + view.cut * (GEO.NF * GEO.FH + 3 - GEO.BASE)).toFixed(1)} m`}</span>
        </div>
        <input type="range" className="el-range" min={0} max={1} step={0.005} value={view.cut} style={{ ['--p' as string]: `${view.cut * 100}%` }} onChange={(e) => setView({ cut: parseFloat(e.target.value) })} />
      </div>

      {/* legenda */}
      <div className="absolute right-5 bottom-5 bg-[#0A0B0D]/85 border border-line2 rounded-[2px] px-3 py-2.5 w-[220px] backdrop-blur-sm">
        {view.mode === 'termalna' || view.mode === 'gubici' ? (
          <>
            <div className="mono text-[9.5px] tracking-[0.16em] text-ink-3 mb-1.5">{view.mode === 'termalna' ? 'TEMPERATURA ZRAKA · °C' : 'TOPLOTNI FLUKS · W/m²'}</div>
            <div className="h-[6px] rounded-[1px]" style={{ background: RAMP_CSS }} />
            <div className="flex justify-between mono text-[9.5px] text-ink-3 mt-1">
              {view.mode === 'termalna' ? ['16', '18', '21', '24', '26'].map((t) => <span key={t}>{t}</span>) : ['0', '20', '40', '60', '80'].map((t) => <span key={t}>{t}</span>)}
            </div>
            {view.mode === 'termalna' && <div className="text-[10px] text-ink-3 mt-1.5">Cijevi: boja = stvarna temperatura vode (25–90 °C)</div>}
          </>
        ) : (
          <>
            <div className="mono text-[9.5px] tracking-[0.16em] text-ink-3 mb-1.5">LEGENDA</div>
            <div className="flex items-center gap-2 text-[11px] h-[18px]"><span className="w-5 h-[3px] bg-supply shadow-[0_0_6px_#FF5B2E]" />Polazni vod</div>
            <div className="flex items-center gap-2 text-[11px] h-[18px]"><span className="w-5 h-[3px] bg-ret shadow-[0_0_6px_#2E9BFF]" />Povratni vod</div>
            <div className="flex items-center gap-2 text-[11px] h-[18px]"><span className="w-5 h-[3px] bg-[#D9302A]" />Primar Toplana</div>
            <div className="mt-1.5 text-[10px] text-ink-3">Radijatori</div>
            <div className="h-[5px] rounded-[1px] mt-1" style={{ background: RAMP_CSS }} />
            <div className="flex justify-between mono text-[9.5px] text-ink-3 mt-0.5"><span>25 °C</span><span>90 °C</span></div>
          </>
        )}
      </div>

      {hover && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 mono text-[11px] px-2.5 py-1 bg-[#0A0B0D]/90 border border-line2 rounded-[2px] text-ink whitespace-nowrap">
          {hover}
        </div>
      )}
    </div>
  );
}
