import { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Space, useSim } from '../store/useSim';
import { NetworkPanel } from './panels/NetworkPanel';
import { CurvePanel } from './panels/CurvePanel';
import { EnvelopePanel } from './panels/EnvelopePanel';
import { WindowPanel } from './panels/WindowPanel';
import { AlarmPanel } from './panels/AlarmPanel';
import { EconomyPanel } from './panels/EconomyPanel';
import { MonitorPanel } from './panels/MonitorPanel';
import { Seg } from './kit';

// Znakovi su iz tehničke prakse: presjek, ventil, profil temperature kroz zid, kriva grijanja, događaj, novčani tok, instrument.
export const SPACES: { id: Space; name: string; q: string; g: ReactNode }[] = [
  { id: 'zgrada', name: 'Zgrada', q: 'Kako je zgrada građena i gdje je toplota?', g: <path d="M4 20V5h12v15M4 10h12M4 15h12M10 5v15M2 20h16" /> },
  { id: 'mreza', name: 'Mreža grijanja', q: 'Kako voda stiže do stanova?', g: <path d="M1 12h3M16 12h3M4 7v10l12-10v10zM10 12V4M7 4h6" /> },
  { id: 'toplota', name: 'Toplotna analiza', q: 'Gdje zgrada gubi toplotu?', g: <path d="M6 3v18M11 3v18M1 6h5l5 10h8M6 8l5-5M6 14l5-5M6 20l5-5" /> },
  { id: 'simulacija', name: 'Simulacija', q: 'Šta ako se promijene uslovi?', g: <path d="M3 3v17h16M4 6c5 1 8 9 14 10M9.5 9.2v10.8" /> },
  { id: 'dijagnostika', name: 'Dijagnostika', q: 'Šta ne radi kako treba?', g: <path d="M1 13h4l2-8 4 14 3-9 1.5 3H19" /> },
  { id: 'ekonomija', name: 'Ekonomija', q: 'Šta se isplati uraditi?', g: <path d="M2 12h17M4 12v8h3v-8M9 12V8h3v4M14 12V3h3v9" /> },
  { id: 'nadzor', name: 'Nadzor', q: 'Šta kažu mjerači?', g: <path d="M3 17a8 8 0 1 1 14 0M10 12.5l4-4.5M3.5 11.5l2 .6M10 4.800v2M16.500 11.500l-2 .6" /> },
];

export function Rail() {
  const space = useSim((s) => s.space), drawer = useSim((s) => s.drawer), alarms = useSim((s) => s.alarms), setSpace = useSim((s) => s.setSpace);
  return (
    <nav aria-label="Radni prostori" className="w-[48px] flex-none bg-panel border-r border-line2 flex flex-col z-20 max-[900px]:w-full max-[900px]:flex-row max-[900px]:border-r-0 max-[900px]:border-t">
      {SPACES.map((s, i) => {
        const on = s.id === space;
        return (
          <button key={s.id} title={s.name} aria-label={s.name} data-hint={s.q} data-key={i + 1} data-side="right" onClick={() => setSpace(s.id)} aria-current={on} aria-expanded={on && drawer} className={`group relative h-[48px] max-[900px]:flex-1 grid place-items-center transition-colors ${on ? 'text-amber bg-scene before:absolute before:left-0 before:inset-y-0 before:w-[2px] before:bg-amber max-[900px]:before:inset-x-0 max-[900px]:before:bottom-auto max-[900px]:before:h-[2px] max-[900px]:before:w-auto' : 'text-ink-2 hover:text-ink'}`}>
            <svg width="20" height="24" viewBox="0 0 20 24" fill="none" stroke="currentColor" strokeWidth="1.3">{s.g}</svg>
            {s.id === 'dijagnostika' && alarms.length > 0 && <svg width="9" height="8" className="absolute right-[7px] top-[8px]"><path d="M4.5 0L9 8H0Z" fill={alarms.some((a) => a.level === 'crit') ? '#F0524A' : '#E9A23B'} /></svg>}
          </button>
        );
      })}
    </nav>
  );
}

/** Alati radnog prostora; zatvaraju se ponovnim klikom na isti znak. */
export function Drawer() {
  const space = useSim((s) => s.space), open = useSim((s) => s.drawer), sel = useSim((s) => s.sel);
  const { ui, select } = useSim.getState();
  if (!open || space === 'zgrada') return null;
  const m = SPACES.find((s) => s.id === space)!;
  return (
    <section aria-label={m.name} className="w-[328px] flex-none bg-panel border-r border-line2 flex flex-col min-h-0 z-10 max-[900px]:absolute max-[900px]:inset-x-0 max-[900px]:bottom-0 max-[900px]:w-full max-[900px]:h-[62%] max-[900px]:border-r-0 max-[900px]:border-t max-[900px]:z-30">
      <header className="pl-4 pr-2 pt-2 pb-2.5 flex items-start border-b border-line2">
        <div className="flex-1"><h2 className="text-s3 font-semibold">{m.name}</h2><p className="text-ink-2 leading-tight">{m.q}</p></div>
        <button title="Zatvori alate" aria-label="Zatvori alate" onClick={() => ui({ drawer: false })} className="w-[26px] h-[26px] grid place-items-center text-ink-3 hover:text-ink"><X size={14} /></button>
      </header>
      {space === 'toplota' && <div className="px-4 py-2 border-b border-line"><Seg value={sel?.kind === 'windows' ? 'p' : 'o'} onChange={(v) => select(v === 'p' ? { kind: 'windows' } : { kind: 'envelope', el: 'wall' })} options={[{ v: 'o', label: 'Zid, krov, pod' }, { v: 'p', label: 'Prozori' }]} /></div>}
      <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0">
        {space === 'mreza' && <NetworkPanel />}
        {space === 'toplota' && (sel?.kind === 'windows' ? <WindowPanel /> : <EnvelopePanel />)}
        {space === 'simulacija' && <CurvePanel />}
        {space === 'dijagnostika' && <AlarmPanel />}
        {space === 'ekonomija' && <EconomyPanel />}
        {space === 'nadzor' && <MonitorPanel />}
      </div>
    </section>
  );
}
