import { useSim } from '../../store/useSim';
import { Btn, Row, Section, Slider, SrcTag, n0, n1, n2 } from '../kit';

/** Inženjerski pregled podstanice: izmjenjivač, pumpa, regulacija. */
export function SubstationPanel() {
  const s = useSim((x) => x.cur), inputs = useSim((x) => x.inputs);
  const { setInputs, select, setLab } = useSim.getState();
  const ua = s.hx.UA / s.hx.UAref;
  return (
    <div>
      <Section title="Temperature i protoci">
        <table className="w-full"><thead className="text-s1 text-ink-3"><tr><th /><th className="text-right font-normal">Mreža</th><th className="text-right font-normal">Zgrada</th><th className="w-[44px]" /></tr></thead><tbody>
          {[['Polaz', n1(s.tPrim), n1(s.tSup), '°C'], ['Povrat', n1(s.tPrimRet), n1(s.tRet), '°C'], ['Razlika', n1(s.tPrim - s.tPrimRet), n1(s.tSup - s.tRet), 'K'], ['Protok', n2(s.mPrim * 3.6), n2(s.M * 3.6), 't/h']].map(([k, p, q, u]) => <tr key={k} className="border-t border-line h-[24px]"><td className="text-ink-2">{k}</td><td className="text-right">{p}</td><td className="text-right">{q}</td><td className="pl-1.5 text-ink-3">{u}</td></tr>)}
        </tbody></table>
      </Section>
      <Section title="Izmjenjivač toplote">
        <Row k="Toplotna snaga" v={n1(s.P / 1000)} u="kW" strong />
        <Row k="Srednja log. razlika" v={n1(s.hx.lmtd)} u="K" />
        <Row k="Prijenos toplote UA" v={n1(s.hx.UA / 1000)} u="kW/K" />
        <Row k="UA prema čistom" v={n0(ua * 100)} u="%" color={ua < 0.75 ? '#E9A23B' : undefined} />
        <Row k="Efikasnost primara" v={n0(s.hx.eps * 100)} u="%" />
        <p className="text-s1 text-ink-3 mt-1.5">UA = P / ΔT_lm. Efikasnost je ostvareno hlađenje primara prema najvećem mogućem, (T_p − T_r) / (T_p − T_povrat zgrade). To nije stepen korisnosti.</p>
        <Btn variant="line" className="mt-2" onClick={() => { select({ kind: 'substation' }); setLab('hx'); }}>Otvori izmjenjivač u 3D</Btn>
      </Section>
      <Section title="Cirkulaciona pumpa" right={<SrcTag s="DEMO" />}>
        <Slider label="Brzina pumpe" value={inputs.pumpSpeed * 100} min={40} max={100} step={1} unit="%" fmt={n0} onChange={(v) => setInputs({ pumpSpeed: v / 100 })} />
        <Row k="Razlika pritiska" v={n1(s.dpPump / 1000)} u="kPa" />
        <Row k="Električna snaga" v={n0(s.pumpEl)} u="W" />
        <Row k="Struja po toplotnoj energiji" v={n2((1000 * s.pumpEl) / Math.max(1, s.P))} u="Wh/kWh" />
      </Section>
      <Section title="Regulacija">
        <Row k="Zadani polaz" v={n1(s.tTarget)} u="°C" />
        <Row k="Ostvareni polaz" v={n1(s.tSup)} u="°C" color={s.tTarget - s.tSup > 1 ? '#E9A23B' : undefined} />
        <Row k="Vanjski osjetnik" v={n1(s.teSensor)} u="°C" />
      </Section>
    </div>
  );
}
