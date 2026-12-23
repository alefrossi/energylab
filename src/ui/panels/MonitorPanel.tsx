import { useSim } from '../../store/useSim';
import { RHO } from '../../engine/constants';
import { SystemDiagram } from '../SystemDiagram';
import { Section, n1, n2 } from '../kit';

/** Nadzor: veza s Toplanama ne postoji, i to se jasno kaže. Vrijednosti su iz simulacije. */
export function MonitorPanel() {
  const s = useSim((x) => x.cur), comm = useSim((x) => x.inputs.faults.commLoss);
  const { select } = useSim.getState();
  const rows: [string, string, string, string][] = [
    ['T1', 'Polaz mreže Toplana', n1(s.tPrim), '°C'], ['T2', 'Povrat mreže Toplana', n1(s.tPrimRet), '°C'], ['V1', 'Protok mreže', n2((s.mPrim / RHO) * 3600), 'm³/h'],
    ['P1', 'Toplotna snaga', n1(s.P / 1000), 'kW'], ['T3', 'Polaz zgrade', n1(s.tSup), '°C'], ['T4', 'Povrat zgrade', n1(s.tRet), '°C'], ['T5', 'Vanjski osjetnik', n1(s.teSensor), '°C'],
  ];
  return (
    <>
      <div className="px-4 py-3 border-b border-line">
        <div className="text-s3 font-semibold">Nema veze s mjeračima</div>
        <p className="text-ink-2 mt-1">Prikazana je simulacija. Kad Toplane pošalju očitanja, ovdje će stajati mjerenje pored proračuna.</p>
      </div>
      <Section title="Šema sistema" right={<span className="text-s1 text-ink-3">simulacija</span>}><SystemDiagram /></Section>
      <Section title="Mjerna mjesta">
        <table className="w-full"><tbody>{rows.map(([c, k, v, u]) => <tr key={c} className="border-t border-line first:border-t-0"><td className="w-[30px] py-[3px] text-ink-3">{c}</td><td className="text-ink-2">{k}</td><td className="text-right font-medium">{comm && c !== 'T5' ? '–' : v}</td><td className="w-[44px] pl-1.5 text-ink-3">{u}</td></tr>)}</tbody></table>
        {comm && <p className="mt-2">Simuliran je prekid M-Bus veze, pa mjerač ne daje vrijednosti.</p>}
      </Section>
      <Section title="Uređaji koje Toplane koriste">
        <button onClick={() => select({ kind: 'substation' })} className="block text-left hover:underline underline-offset-4">Kamstrup MULTICAL 403 i ULTRAFLOW 54</button>
        <p className="text-ink-2">Mjerač toplote u podstanici: T1, T2, V1, P1.</p>
        <p className="mt-2">Siemens WHE55x</p>
        <p className="text-ink-2">Razdjelnik troškova na radijatoru. Bilježi relativne jedinice, ne protok ni energiju.</p>
      </Section>
    </>
  );
}
