import { Viewport } from './scene/Viewport';
import { TopBar } from './ui/TopBar';
import { LeftRail, LeftPanel } from './ui/LeftPanel';
import { RightPanel } from './ui/RightPanel';
import { BottomDock } from './ui/BottomDock';
import { ViewportOverlay } from './ui/ViewportOverlay';

export default function App() {
  return (
    <div className="h-full flex flex-col bg-bg">
      <TopBar />
      <div className="flex-1 flex min-h-0">
        <LeftRail />
        <LeftPanel />
        <main className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 relative min-h-0">
            <Viewport />
            <ViewportOverlay />
          </div>
          <BottomDock />
        </main>
        <RightPanel />
      </div>
    </div>
  );
}
