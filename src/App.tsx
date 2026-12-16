import { Viewport } from './scene/Viewport';
import { TopBar } from './ui/TopBar';
import { LeftRail, LeftPanel } from './ui/LeftPanel';
import { RightPanel } from './ui/RightPanel';
import { BottomDock } from './ui/BottomDock';
import { ViewportOverlay } from './ui/ViewportOverlay';
import { LabOverlay } from './ui/LabOverlay';
import { useSim } from './store/useSim';
import { PanelRightOpen, PanelLeftOpen } from 'lucide-react';

export default function App() {
  const { left, right } = useSim((s) => s.view);
  const setView = useSim((s) => s.setView);
  const tab = 'absolute top-1/2 -translate-y-1/2 z-20 h-[52px] w-[18px] flex items-center justify-center bg-panel border border-line2 text-ink-3 hover:text-amber';
  return (
    <div className="h-full flex flex-col bg-bg">
      <TopBar />
      <div className="flex-1 flex min-h-0">
        <LeftRail />
        {left && <LeftPanel />}
        <main className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 relative min-h-0">
            <Viewport />
            <ViewportOverlay />
            <LabOverlay />
            {!left && <button title="Prikaži lijevi panel" className={`${tab} left-0`} onClick={() => setView({ left: true })}><PanelLeftOpen size={12} /></button>}
            {!right && <button title="Prikaži inspektor" className={`${tab} right-0`} onClick={() => setView({ right: true })}><PanelRightOpen size={12} /></button>}
          </div>
          <BottomDock />
        </main>
        {right && <RightPanel />}
      </div>
    </div>
  );
}
