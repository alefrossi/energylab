import { motion } from 'framer-motion';
import { Building2, Waypoints, TrendingUp, Layers, AppWindow, Siren, Coins, PanelLeftClose } from 'lucide-react';
import { Tab, useSim } from '../store/useSim';
import { ObjectPanel } from './panels/ObjectPanel';
import { NetworkPanel } from './panels/NetworkPanel';
import { CurvePanel } from './panels/CurvePanel';
import { EnvelopePanel } from './panels/EnvelopePanel';
import { WindowPanel } from './panels/WindowPanel';
import { AlarmPanel } from './panels/AlarmPanel';
import { EconomyPanel } from './panels/EconomyPanel';

const TABS: { id: Tab; icon: typeof Building2; label: string; title: string }[] = [
  { id: 'objekat', icon: Building2, label: 'Objekat', title: 'Struktura zgrade i prikaz' },
  { id: 'mreza', icon: Waypoints, label: 'Mreža', title: 'Hidraulika, balansiranje i kvarovi' },
  { id: 'kriva', icon: TrendingUp, label: 'Kriva', title: 'Kriva grijanja – vremenska kompenzacija' },
  { id: 'omotac', icon: Layers, label: 'Omotač', title: 'Editor slojeva i izolacije' },
  { id: 'prozori', icon: AppWindow, label: 'Prozori', title: 'Stolarija' },
  { id: 'alarmi', icon: Siren, label: 'Alarmi', title: 'Nepravilnosti u radu' },
  { id: 'ekonomija', icon: Coins, label: 'Ekonom.', title: 'Godišnja potreba, investicija, povrat' },
];

export function LeftRail() {
  const tab = useSim((s) => s.tab);
  const setTab = useSim((s) => s.setTab);
  const alarms = useSim((s) => s.alarms);
  const crit = alarms.some((a) => a.level === 'crit');
  const left = useSim((s) => s.view.left), setView = useSim((s) => s.setView);
  return (
    <nav className="w-[56px] bg-panel border-r border-line flex flex-col py-1.5">
      {TABS.map((t) => {
        const Icon = t.icon;
        const active = tab === t.id;
        return (
          <button
            key={t.id}
            title={t.title}
            onClick={() => { if (active && left) setView({ left: false }); else { setTab(t.id); if (!left) setView({ left: true }); } }}
            className={`relative h-[54px] flex flex-col items-center justify-center gap-1 transition-colors ${active ? 'text-amber' : 'text-ink-3 hover:text-ink'}`}
          >
            {active && <motion.span layoutId="railActive" className="absolute left-0 top-2 bottom-2 w-[2px] bg-amber" />}
            <Icon size={17} strokeWidth={1.5} />
            <span className="text-[9.5px] tracking-[0.04em]">{t.label}</span>
            {t.id === 'alarmi' && alarms.length > 0 && (
              <span className={`absolute top-2 right-2.5 w-[6px] h-[6px] rounded-full ${crit ? 'bg-crit el-live' : 'bg-warn'}`} />
            )}
          </button>
        );
      })}
    </nav>
  );
}

export function LeftPanel() {
  const tab = useSim((s) => s.tab);
  const setView = useSim((s) => s.setView);
  const meta = TABS.find((t) => t.id === tab)!;
  return (
    <aside className="w-[300px] bg-panel border-r border-line flex flex-col min-h-0">
      <div className="h-[38px] px-4 flex items-center border-b border-line">
        <span className="text-[11px] uppercase tracking-[0.16em] text-ink flex-1 truncate">{meta.title}</span>
        <button title="Sakrij panel" onClick={() => setView({ left: false })} className="text-ink-3 hover:text-ink"><PanelLeftClose size={14} /></button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <motion.div key={tab} initial={{ opacity: 0.4, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.16, ease: 'easeOut' }}>
            {tab === 'objekat' && <ObjectPanel />}
            {tab === 'mreza' && <NetworkPanel />}
            {tab === 'kriva' && <CurvePanel />}
            {tab === 'omotac' && <EnvelopePanel />}
            {tab === 'prozori' && <WindowPanel />}
            {tab === 'alarmi' && <AlarmPanel />}
            {tab === 'ekonomija' && <EconomyPanel />}
          </motion.div>
      </div>
    </aside>
  );
}
