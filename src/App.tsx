import { useEffect } from 'react';
import { Viewport } from './scene/Viewport';
import { CommandBar } from './ui/CommandBar';
import { Drawer, Rail, SPACES } from './ui/Rail';
import { Navigator } from './ui/Navigator';
import { Inspector } from './ui/Inspector';
import { Dock } from './ui/Dock';
import { commandGroups } from './ui/commands';
import { Tip } from './ui/Tip';
import { JourneyBar, Timeline, TitleBlock } from './ui/Instruments';
import { LabOverlay } from './ui/LabOverlay';
import { Palette } from './ui/Palette';
import { saveProject } from './ui/project';
import { Compass } from './ui/Compass';
import { useCompact } from './ui/useCompact';
import { useSim } from './store/useSim';

function useKeys() {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const s = useSim.getState(), el = e.target as HTMLInputElement;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return s.ui({ palette: !s.palette }); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); return saveProject(); }
      if (e.ctrlKey || e.metaKey || e.altKey || s.palette) return;
      if (/SELECT|TEXTAREA/.test(el.tagName) || (el.tagName === 'INPUT' && el.type !== 'range')) return;
      if (e.key === 'Escape' && s.dock) return s.ui({ dock: null });
      if (e.key === 'Escape') return s.uiHidden ? s.ui({ uiHidden: false }) : s.up();
      if (e.key === 'Backspace') { e.preventDefault(); return s.camera('back'); }
      // Tab sakriva interfejs samo kad fokus nije u kontrolama, da kretanje tastaturom ostane moguće
      if (e.key === 'Tab' && (el === document.body || s.uiHidden)) { e.preventDefault(); return s.ui({ uiHidden: !s.uiHidden }); }
      if (e.key === ' ' && el.tagName !== 'BUTTON') { e.preventDefault(); return s.setPlaying(!s.playing); }
      // slova rade samo dok je traka na ekranu
      if (!s.uiHidden && !s.lab && !s.journey) { const g = commandGroups(s).find((x) => x.key === e.key.toUpperCase()); if (g) return g.run(); }
      const n = +e.key;
      if (n >= 1 && n <= SPACES.length) s.setSpace(SPACES[n - 1].id);
    };
    // poslije klika mišem dugme ne zadržava fokus, pa prečice rade iz modela
    const up = () => { const a = document.activeElement as HTMLElement | null; if (a?.tagName === 'BUTTON' || (a as HTMLInputElement)?.type === 'range') a?.blur(); };
    window.addEventListener('keydown', k); window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('pointerup', up); };
  }, []);
}

export default function App() {
  useKeys();
  const compact = useCompact();
  const hidden = useSim((s) => s.uiHidden), hover = useSim((s) => s.hover), journey = useSim((s) => s.journey), lab = useSim((s) => s.lab);
  return (
    <div className="h-full flex flex-col bg-scene relative">
      {!hidden && <CommandBar />}
      <div className="flex-1 flex min-h-0">
        {!hidden && !compact && <Rail />}
        {!hidden && !compact && <Drawer />}
        <main className="flex-1 relative min-w-0 overflow-hidden">
          <Viewport />
          {!hidden && <>
            <svg className="absolute inset-0 w-full h-full pointer-events-none z-[8]" style={{ opacity: 0 }}><path id="leader-path" fill="none" stroke="#E6E8E8" strokeWidth={1.2} /><circle id="leader-dot" r={3} fill="#E6E8E8" /></svg>
            {!journey && <><Navigator /><Inspector /><TitleBlock /><Compass /><Dock />{compact && <Drawer />}</>}
            <JourneyBar />
            {hover && !journey && !lab && <div className="absolute left-1/2 -translate-x-1/2 top-2 z-10 px-2.5 py-0.5 bg-panel border border-line2 whitespace-nowrap pointer-events-none">{hover}</div>}
            <LabOverlay />
          </>}
          {hidden && <button onClick={() => useSim.getState().ui({ uiHidden: false })} className="dr absolute right-4 bottom-3">Tab vraća interfejs</button>}
        </main>
      </div>
      {!hidden && <Timeline />}
      {!hidden && compact && <Rail />}
      <Palette />
      <Tip />
    </div>
  );
}
