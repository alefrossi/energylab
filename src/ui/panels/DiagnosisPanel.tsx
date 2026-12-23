import { useMemo } from 'react';
import { useSim } from '../../store/useSim';
import { Target } from '../../engine/alarms';
import { MODEL } from '../../engine/building';
import { Cause, diagnose } from '../../engine/diagnostics';
import { Btn, Section, n0, n1, n2 } from '../kit';

export function showTarget(t: Target) {
  const { select, setView } = useSim.getState();
  if (!t) return;
  if (t.kind === 'apt') select({ kind: 'apt', id: t.id });
  else if (t.kind === 'rad') select({ kind: 'rad', idx: t.idx });
  else if (t.kind === 'substation') { setView({ floor: null }); select({ kind: 'substation' }); }
  else select({ kind: 'seg', idx: MODEL.segs.findIndex((s) => s.role === 'vertikala' && s.riser === 'ABCD'[t.r] && s.kind === 'supply') });
}

/** Četiri odvojena stepena: odstupanje → mogući uzrok → provjera → potvrđen kvar (upisuje samo čovjek). */
export function DiagnosisPanel() {
  const { inputs, base, view, hour, playing, checks } = useSim();
  const { setCheck } = useSim.getState();
  // dok dan teče, dijagnoza se osvježava svakih pola sata simulacije
  const h = playing ? Math.round(hour * 2) / 2 : hour;
  const d = useMemo(() => diagnose(view.before ? { ...inputs, envelope: base.envelope, win: base.win } : inputs, h), [inputs, base, view.before, h]);
  const log = Object.entries(checks).sort((a, b) => b[1].at.localeCompare(a[1].at));
  return (
    <>
      <Section title="1. Odstupanja od ispravnog sistema">
        {d.deviations.length === 0 ? <p className="text-ink-2">Svih {d.channels} mjernih mjesta je u granicama. Neki kvarovi pri blagom vremenu ne ostavljaju mjerljiv trag.</p> : (
          <table className="w-full"><thead className="text-s1 text-ink-3"><tr><th className="text-left font-normal">{d.deviations.length} od {d.channels} mjesta</th><th className="text-right font-normal">Mjereno</th><th className="text-right font-normal">Očekivano</th></tr></thead><tbody>
            {d.deviations.slice(0, 6).map((x) => <tr key={x.id} onClick={() => showTarget(x.target)} className="border-t border-line cursor-pointer hover:bg-hover"><td className="py-[2px] pr-2 leading-tight"><button className="text-left">{x.name}</button></td><td className="text-right whitespace-nowrap font-medium">{(x.unit === 'm³/h' ? n2 : n1)(x.meas)}</td><td className="text-right whitespace-nowrap text-ink-2">{(x.unit === 'm³/h' ? n2 : n1)(x.ref)} {x.unit}</td></tr>)}
          </tbody></table>)}
        {d.deviations.length > 6 && <p className="text-s1 text-ink-3 mt-1">Prikazano je šest najvećih.</p>}
        {d.missing && <p className="mt-1.5 text-warn">Mjerač ne šalje podatke, pa primar nije provjeren.</p>}
      </Section>
      {d.deviations.length > 0 && (
        <Section title="2. Mogući uzroci i provjera">
          {!d.explained && <p className="mb-2 text-warn">Nijedan pojedinačni uzrok ne objašnjava sva odstupanja. Moguće je više kvarova odjednom.</p>}
          {d.causes.map((c) => <CauseRow key={c.id} c={c} />)}
          <p className="text-s1 text-ink-3 mt-2">Postotak kaže koliki dio odstupanja uzrok objašnjava kad se odsimulira. To nije vjerovatnoća kvara.</p>
        </Section>
      )}
      {log.length > 0 && (
        <Section title="3. Zapisnik provjera">
          {log.map(([id, c]) => <div key={id} className="flex items-baseline gap-2 py-1 border-t border-line first:border-t-0"><div className="flex-1"><div className="leading-tight">{c.title}</div><div className="text-s1 text-ink-3">{c.status === 'potvrdjen' ? 'Kvar potvrđen' : 'Uzrok odbačen'}, {new Date(c.at).toLocaleDateString('bs')}</div></div><Btn onClick={() => setCheck(id, c.title, null)}>Ukloni</Btn></div>)}
        </Section>
      )}
    </>
  );
}

function CauseRow({ c }: { c: Cause }) {
  const st = useSim((s) => s.checks[c.id]?.status), setCheck = useSim((s) => s.setCheck);
  return (
    <div className="py-2 border-t border-line first:border-t-0">
      <div className="flex items-baseline gap-2"><span className={`flex-1 leading-tight font-semibold ${st === 'odbacen' ? 'line-through text-ink-3' : ''}`}>{c.title}</span><span>{n0(c.fit * 100)} %</span></div>
      <p className="text-ink-2 leading-tight mt-1">{c.check}</p>
      <div className="flex gap-1.5 mt-1.5">
        <Btn variant="line" onClick={() => showTarget(c.target)}>Pokaži</Btn>
        <Btn variant={st === 'potvrdjen' ? 'amber' : 'line'} title="Upisati tek nakon provjere na terenu" onClick={() => setCheck(c.id, c.title, st === 'potvrdjen' ? null : 'potvrdjen')}>{st === 'potvrdjen' ? 'Kvar potvrđen' : 'Potvrdi kvar'}</Btn>
        <Btn variant="line" onClick={() => setCheck(c.id, c.title, st === 'odbacen' ? null : 'odbacen')}>{st === 'odbacen' ? 'Vrati' : 'Odbaci'}</Btn>
      </div>
    </div>
  );
}
