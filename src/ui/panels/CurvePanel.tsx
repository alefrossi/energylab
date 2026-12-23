import { useMemo, useState } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, ReferenceDot, ReferenceLine, Tooltip } from 'recharts';
import { useSim } from '../../store/useSim';
import { curveSupply, expectedReturn } from '../../engine/physics';
import { tuneCurve } from '../../engine/season';
import { Btn, Section, Seg, Slider, Toggle, n0, n1, n2, SrcTag } from '../kit';

const AX = { fontSize: 10, fill: '#838A8E' };

export function CurvePanel() {
  const inputs = useSim((s) => s.inputs);
  const setInputs = useSim((s) => s.setInputs);
  const cur = useSim((s) => s.cur);
  const day = useSim((s) => s.day);
  const dayAlt = useSim((s) => s.dayAlt);
  const busy = useSim((s) => s.busy);
  const c = inputs.curve;
  const [tuned, setTuned] = useState<string | null>(null);
  const tune = () => {
    const t = tuneCurve(inputs);
    setInputs({ curve: { ...c, slope: t.slope } });
    setTuned(t.ok ? `Nagib ${n2(t.slope)} je najniži pri kojem i najhladniji stan ostaje iznad ${n1(inputs.tSet - 0.5)} °C na −15 °C, bez sunca.` : 'Ni najstrmija kriva ne grije sve stanove. Prvo balansirajte mrežu ili povisite maksimalni polaz.');
  };
  const setC = (p: Partial<typeof c>) => setInputs({ curve: { ...c, ...p } });

  const data = useMemo(() => {
    const out = [];
    for (let te = -20; te <= 20; te += 1) {
      const sup = curveSupply(te, inputs.tSet, c);
      out.push({ te, sup, ret: expectedReturn(sup, inputs.tSet), k: inputs.tConst });
    }
    return out;
  }, [c, inputs.tSet, inputs.tConst]);

  const comp = inputs.mode === 'kompenzacija' ? day : dayAlt;
  const cons = inputs.mode === 'konstantno' ? day : dayAlt;

  return (
    <div>
      <Section n="01" title="Način regulacije">
        <Seg value={inputs.mode} onChange={(v) => setInputs({ mode: v })} options={[{ v: 'kompenzacija', label: 'Vremenska kompenzacija' }, { v: 'konstantno', label: 'Konstantni polaz' }]} />
        <div className="text-s1 text-ink-3 mt-2 leading-snug">
          {inputs.mode === 'kompenzacija'
            ? 'Regulator mjeri vanjsku temperaturu i iz krive grijanja određuje temperaturu polaza.'
            : 'Polaz se drži na istoj temperaturi bez obzira na vanjske uslove.'}
        </div>
      </Section>

      <Section n="02" title="Kriva grijanja" right={<SrcTag s="PRORAČUN" />}>
        <div className="h-[170px] -ml-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis dataKey="te" type="number" domain={[-20, 20]} ticks={[-20, -10, 0, 10, 20]} tick={AX} stroke="rgba(255,255,255,0.1)" tickLine={false} />
              <YAxis domain={[20, 100]} ticks={[30, 50, 70, 90]} tick={AX} stroke="rgba(255,255,255,0.1)" tickLine={false} width={30} />
              <Tooltip
                contentStyle={{ background: '#16191B', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 2, fontSize: 11, fontFamily: 'Barlow Semi Condensed' }}
                labelFormatter={(v) => `T_e = ${v} °C`}
                formatter={(v: number, k: string) => [`${n1(v)} °C`, k === 'sup' ? 'polaz' : k === 'ret' ? 'povrat (očekivani)' : 'konstantno']}
              />
              {inputs.mode === 'konstantno' && <Line dataKey="k" stroke="#A3A9AC" strokeDasharray="4 3" dot={false} strokeWidth={1} isAnimationActive={false} />}
              <Line dataKey="ret" stroke="#4AA8FF" strokeOpacity={0.7} strokeDasharray="3 3" dot={false} strokeWidth={1.2} isAnimationActive={false} />
              <Line dataKey="sup" stroke="#FF6A3D" dot={false} strokeWidth={2} isAnimationActive={false} strokeOpacity={inputs.mode === 'kompenzacija' ? 1 : 0.35} />
              <ReferenceLine x={Math.round(cur.te * 2) / 2} stroke="rgba(233,162,59,0.35)" />
              <ReferenceDot x={Math.max(-20, Math.min(20, cur.teSensor))} y={cur.tTarget} r={4.5} fill="#E9A23B" stroke="#16191B" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="flex gap-3 text-s1 text-ink-3 mb-2 mono">
          <span><span className="inline-block w-2.5 h-[2px] bg-supply align-middle mr-1" />polaz</span>
          <span><span className="inline-block w-2.5 h-[2px] bg-ret align-middle mr-1" />povrat</span>
          <span><span className="inline-block w-2 h-2 rounded-full bg-amber align-middle mr-1" />radna tačka {n1(cur.tTarget)} °C</span>
        </div>
        {inputs.mode === 'kompenzacija' ? (
          <>
            <Slider label="Nagib krive" value={c.slope} min={0.6} max={3.5} step={0.05} onChange={(v) => setC({ slope: v })} fmt={(v) => v.toFixed(2).replace('.', ',')} />
            <div className="my-1.5"><Btn variant="line" onClick={tune}>Prilagodi nagib ovoj zgradi</Btn>{tuned && <p className="text-s1 text-ink-2 mt-1.5">{tuned}</p>}</div>
            <Slider label="Paralelni pomak" value={c.shift} min={-12} max={12} step={0.5} unit="K" onChange={(v) => setC({ shift: v })} />
            <Slider label="Minimalni polaz" value={c.tMin} min={25} max={55} step={1} unit="°C" onChange={(v) => setC({ tMin: v })} fmt={n0} />
            <Slider label="Maksimalni polaz" value={c.tMax} min={60} max={95} step={1} unit="°C" onChange={(v) => setC({ tMax: v })} fmt={n0} />
          </>
        ) : (
          <Slider label="Konstantni polaz" value={inputs.tConst} min={50} max={90} step={1} unit="°C" onChange={(v) => setInputs({ tConst: v })} fmt={n0} />
        )}
        <Slider label="Željena unutrašnja temperatura" value={inputs.tSet} min={18} max={24} step={0.5} unit="°C" onChange={(v) => setInputs({ tSet: v })} />
        <Toggle label="Noćna redukcija (22–05 h, −10 K)" on={inputs.nightSetback} onChange={(b) => setInputs({ nightSetback: b })} />
        <div className="mono text-s1 text-ink-3 mt-1.5">T_p = T_zad + pomak + nagib·(T_zad − T_e)</div>
      </Section>

      <Section n="03" title="Vanjski uslovi" right={<SrcTag s="DEMO" />}>
        <Slider label="Srednja dnevna temperatura" value={inputs.teMean} min={-20} max={16} step={0.5} unit="°C" onChange={(v) => setInputs({ teMean: v })} />
        <Slider label="Dnevna amplituda" value={inputs.teAmp} min={0} max={8} step={0.5} unit="K" onChange={(v) => setInputs({ teAmp: v })} />
        <Slider label="Sunčevo zračenje (vedrina)" value={inputs.solar} min={0} max={1} step={0.05} onChange={(v) => setInputs({ solar: v })} fmt={(v) => `${Math.round(v * 100)} %`} />
      </Section>

      <Section n="04" title="Poređenje: današnji dan" right={busy ? <span className="mono text-s1 text-amber el-live">računam…</span> : <SrcTag s="SIM" />}>
        {comp && cons ? (
          <table className="w-full text-s1">
            <thead>
              <tr className="text-s1 text-ink-3">
                <th className="text-left font-normal pb-1.5" />
                <th className="text-right font-normal pb-1.5">Konstantno</th>
                <th className="text-right font-normal pb-1.5">Kompenzacija</th>
              </tr>
            </thead>
            <tbody className="mono">
              {[
                ['Energija', `${n0(cons.energy)}`, `${n0(comp.energy)}`, 'kWh', comp.energy < cons.energy],
                ['Vršna snaga', n1(cons.peak), n1(comp.peak), 'kW', comp.peak < cons.peak],
                ['Povrat (ponder.)', n1(cons.tRetAvg), n1(comp.tRetAvg), '°C', comp.tRetAvg < cons.tRetAvg],
                ['T_i prosjek', n1(cons.tiAvg), n1(comp.tiAvg), '°C', null],
                ['Pregrijavanje >24°', String(cons.overheatH), String(comp.overheatH), 'st·h', comp.overheatH <= cons.overheatH],
                ['Pothlađ. <19°', String(cons.underheatH), String(comp.underheatH), 'st·h', comp.underheatH <= cons.underheatH],
              ].map(([k, a, b, u, better]) => (
                <tr key={k as string} className="border-t border-line h-[24px]">
                  <td className="font-sans text-ink-2">{k} <span className="text-ink-3 text-s1">{u}</span></td>
                  <td className={`text-right ${inputs.mode === 'konstantno' ? 'text-ink' : 'text-ink-2'}`}>{a}</td>
                  <td className={`text-right ${better === true ? 'text-ok' : better === false ? 'text-warn' : 'text-ink'}`}>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="text-ink-3 text-s1">Računam dnevni profil…</div>}
        {comp && cons && cons.energy > 0 && (
          <div className="mt-2.5 px-2.5 py-2 border border-ok/25 bg-ok/[0.06] text-s1">
            Ušteda kompenzacije: <span className="mono text-ok">{n0(cons.energy - comp.energy)} kWh</span> ({n1(((cons.energy - comp.energy) / cons.energy) * 100)} %) danas
          </div>
        )}
      </Section>
    </div>
  );
}
