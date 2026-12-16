import { useState } from 'react';
import { ShieldCheck, Crosshair } from 'lucide-react';
import { useSim } from '../../store/useSim';
import { Warn } from '../Inspector';
import { Alarm } from '../../engine/alarms';
import { MODEL } from '../../engine/building';
import { Section, Seg, Btn } from '../kit';

const COL = { crit: '#F0524A', warn: '#E9A23B', info: '#79B4F0' };
const LBL = { crit: 'Kritično', warn: 'Upozorenje', info: 'Obavijest' };

export function AlarmPanel() {
  const alarms = useSim((s) => s.alarms);
  const [f, setF] = useState<'sve' | 'crit' | 'warn'>('sve');
  const list = alarms.filter((a) => f === 'sve' || a.level === f);
  const insights = useSim((s) => s.insights), openFinding = useSim((s) => s.openFinding);
  const c = alarms.filter((a) => a.level === 'crit').length;
  const w = alarms.filter((a) => a.level === 'warn').length;
  return (
    <div>
      <Section title="Nalazi na zgradi">
        <ol>{insights.map((it, i) => <li key={it.id} className="border-t border-line first:border-t-0"><button onClick={() => openFinding(it.id)} className="w-full py-1.5 flex items-baseline gap-2.5 text-left hover:underline underline-offset-4"><span className="w-[14px] text-ink-3">{i + 1}</span><span className="flex-1">{it.title}</span></button></li>)}</ol>
      </Section>
      <Section n="01" title="Alarmi">
        <div className="grid grid-cols-3 gap-2 mb-3">
          {[['Kritično', c, COL.crit], ['Upozorenja', w, COL.warn], ['Ukupno', alarms.length, '#E9E6DF']].map(([k, v, col]) => (
            <div key={k as string} className="border border-line px-2 py-1.5">
              <div className="text-s1 text-ink-3">{k}</div>
              <div className="mono text-s3" style={{ color: (v as number) > 0 ? (col as string) : '#838A8E' }}>{v}</div>
            </div>
          ))}
        </div>
        <Seg size="sm" value={f} onChange={setF} options={[{ v: 'sve', label: 'Sve' }, { v: 'crit', label: 'Kritično' }, { v: 'warn', label: 'Upozorenja' }]} />
      </Section>
      <div className="px-4 py-3 space-y-2">
        {list.length === 0 && (
          <div className="flex flex-col items-center py-10 text-center">
            <ShieldCheck size={26} className="text-ok mb-2" strokeWidth={1.4} />
            <div className="text-s1">Sistem radi u granicama</div>
            <div className="text-s1 text-ink-3 mt-1 max-w-[220px]">Probajte ubaciti kvar u modulu „Mreža" ili isključiti termostatske ventile.</div>
          </div>
        )}
        {list.map((a) => <AlarmCard key={a.id} a={a} />)}
      </div>
      <div className="px-4 pb-4 text-s1 text-ink-2 leading-snug">
        Alarm nije automatska dijagnoza kvara: prikazani su vjerovatni uzroci i procijenjena pouzdanost. Konačnu ocjenu daje stručna osoba nakon provjere na terenu.
      </div>
    </div>
  );
}

function AlarmCard({ a }: { a: Alarm }) {
  const [open, setOpen] = useState(a.level === 'crit');
  const select = useSim((s) => s.select);
  const setView = useSim((s) => s.setView);
  const go = () => {
    const t = a.target;
    if (!t) return;
    if (t.kind === 'apt') select({ kind: 'apt', id: t.id });
    else if (t.kind === 'rad') select({ kind: 'rad', idx: t.idx });
    else if (t.kind === 'substation') { setView({ floor: null }); select({ kind: 'substation' }); }
    else if (t.kind === 'riser') select({ kind: 'seg', idx: MODEL.segs.findIndex((s) => s.role === 'vertikala' && s.riser === 'ABCD'[t.r] && s.kind === 'supply') });
  };
  return (
    <div className="border border-line  relative overflow-hidden">
      <button className="w-full text-left pl-3 pr-2.5 pt-2 pb-1.5" onClick={() => setOpen(!open)}>
        <div className="flex items-center gap-2">
          <span className="mono text-s1" style={{ color: COL[a.level] }}><span className="inline-flex items-center gap-1.5">{a.level !== 'info' && <Warn crit={a.level === 'crit'} />}{LBL[a.level]}, {a.code}</span></span>
          <span className="flex-1" />
          <span className="mono text-s1 text-ink-3">{(a.confidence * 100).toFixed(0)} %</span>
        </div>
        <div className="text-s1 mt-0.5">{a.title}</div>
        <div className="text-s1 text-ink-2">{a.where} · <span className="mono">{a.value}</span></div>
      </button>
      {open && (
        <div className="pl-3 pr-2.5 pb-2.5">
          <div className="text-s1 text-ink-3 mb-1">Vjerovatni uzroci</div>
          <ol className="text-s1 text-ink-2 space-y-0.5">
            {a.causes.map((c, i) => (
              <li key={i} className="flex gap-1.5"><span className="mono text-ink-3">{i + 1}.</span><span>{c}</span></li>
            ))}
          </ol>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex-1 h-[3px] bg-white/[0.06]"><div className="h-full" style={{ width: `${a.confidence * 100}%`, background: COL[a.level] }} /></div>
            {a.target && <Btn variant="line" onClick={go}><Crosshair size={12} /> Prikaži u 3D</Btn>}
          </div>
        </div>
      )}
    </div>
  );
}
