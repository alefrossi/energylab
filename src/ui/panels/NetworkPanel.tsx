import { useSim } from '../../store/useSim';
import { BalancePanel } from './BalancePanel';
import { SubstationPanel } from './SubstationPanel';
import { MODEL, GEO } from '../../engine/building';
import { rampCss } from '../../scene/theme';
import { Section, Toggle, Row, Bar, Seg, Btn, n1, n2 } from '../kit';

export function NetworkPanel() {
  const tab = useSim((s) => s.netTab), ui = useSim((s) => s.ui);
  return (
    <div>
      <div className="px-4 py-2 border-b border-line"><Seg value={tab} onChange={(v) => ui({ netTab: v })} options={[{ v: 'protoci', label: 'Protoci' }, { v: 'balans', label: 'Balansiranje' }, { v: 'podstanica', label: 'Podstanica' }]} /></div>
      {tab === 'protoci' ? <Flows /> : tab === 'balans' ? <BalancePanel /> : <SubstationPanel />}
    </div>
  );
}

function Flows() {
  const inputs = useSim((s) => s.inputs);
  const setInputs = useSim((s) => s.setInputs);
  const setFaults = useSim((s) => s.setFaults);
  const cur = useSim((s) => s.cur);
  const sel = useSim((s) => s.sel);
  const select = useSim((s) => s.select);
  const F = inputs.faults;
  const maxR = Math.max(...cur.riserDesign, ...cur.riserFlow) * 1.15;

  const airTarget = sel?.kind === 'rad' ? sel.idx : MODEL.radiators.findIndex((r) => r.id === 'S18-R2');

  return (
    <div>
      <Section n="01" title="Regulacija u stanovima">
        <Toggle label="Termostatski ventili (TRV)" hint="P-regulator, P-opseg 2 K (EN 215)" on={inputs.trv} onChange={(b) => setInputs({ trv: b })} />
        <Toggle label="Hidraulički balansirano" hint="Balansni ventili podešeni na projektni protok" on={inputs.balanced} onChange={(b) => setInputs({ balanced: b })} />
      </Section>

      <Section n="02" title="Cirkulaciona pumpa">
        <Row k="Diferencijalni pritisak" v={n1(cur.dpPump / 1000)} u="kPa" src="SIM" />
        <Row k="Projektna dobava" v={n1(cur.dpPumpDesign / 1000)} u="kPa" src="PRORAČUN" />
        <Row k="Protok sekundara" v={n2(cur.V)} u="m³/h" src="SIM" />
        <div className="mt-1.5"><Bar v={cur.dpPump} max={cur.dpPumpDesign * 1.6} mark={cur.dpPumpDesign} color={cur.dpPump < 0.75 * cur.dpPumpRef ? '#F0524A' : '#E9A23B'} /></div>
      </Section>

      <Section n="03" title="Protok po vertikalama">
        {[0, 1, 2, 3].map((r) => (
          <div key={r} className="mb-2">
            <div className="flex items-baseline text-s1 mb-1">
              <span className="mono text-amber w-5">{'ABCD'[r]}</span>
              <span className="text-ink-2 flex-1">{r % 2 === 0 ? 'jug' : 'sjever'} · {r < 2 ? 'zapad' : 'istok'}</span>
              <span className="mono text-s1">{n2(cur.riserFlow[r] * 3.6)}</span>
              <span className="mono text-s1 text-ink-3 ml-1">/ {n2(cur.riserDesign[r] * 3.6)} m³/h</span>
            </div>
            <Bar v={cur.riserFlow[r]} max={maxR} mark={cur.riserDesign[r]} color={cur.riserFlow[r] < 0.1 * cur.riserDesign[r] ? '#F0524A' : '#4AA8FF'} />
          </div>
        ))}
        <div className="text-s1 text-ink-3 mt-1">Bijela crta = projektni protok.</div>
      </Section>

      <Section n="04" title="Matrica protoka stanova">
        <div className="text-s1 text-ink-3 mb-2">Raspoloživi / projektni protok grane (bez prigušenja TRV). Klik → stan.</div>
        <div className="grid grid-cols-[22px_repeat(4,1fr)] gap-[3px]">
          <span />
          {'ABCD'.split('').map((c) => <span key={c} className="mono text-s1 text-ink-3 text-center">{c}</span>)}
          {Array.from({ length: GEO.NF }, (_, i) => GEO.NF - 1 - i).map((f) => (
            <FloorRow key={f} f={f} />
          ))}
        </div>
      </Section>

      <Section n="05" title="Simulacija kvarova">
        <div className="text-s1 text-ink-3 mb-2 leading-snug">Ubacite kvar i posmatrajte kako ga sistem alarma otkriva i kako se mijenja tok u 3D modelu.</div>
        <Toggle label="Zaprljan izmjenjivač toplote" hint="Polaz ne dostiže zadanu vrijednost" on={F.hxFouling} onChange={(b) => setFaults({ hxFouling: b })} />
        <Toggle label="Degradirana pumpa" hint="−50 % dobave" on={F.pumpWeak} onChange={(b) => setFaults({ pumpWeak: b })} />
        <Toggle label="Vanjski osjetnik +8 K" hint="Osjetnik na suncu → regulator misli da je toplije" on={F.sensorOffset !== 0} onChange={(b) => setFaults({ sensorOffset: b ? 8 : 0 })} />
        <Toggle label="Gubitak komunikacije (M-Bus)" on={F.commLoss} onChange={(b) => setFaults({ commLoss: b })} />
        <div className="mt-2 mb-1 text-s1 text-ink-2">Zatvoren ventil vertikale</div>
        <Seg size="sm" value={F.closedRiser === null ? '-' : String(F.closedRiser)} onChange={(v) => setFaults({ closedRiser: v === '-' ? null : Number(v) })}
          options={[{ v: '-', label: 'nema' }, { v: '0', label: 'A' }, { v: '1', label: 'B' }, { v: '2', label: 'C' }, { v: '3', label: 'D' }]} />
        <div className="mt-3 flex items-center gap-2">
          <Btn variant={F.airlockRad !== null ? 'amber' : 'line'} onClick={() => setFaults({ airlockRad: F.airlockRad !== null ? null : airTarget })}>
            {F.airlockRad !== null ? `Ukloni zračni čep (${MODEL.radiators[F.airlockRad].id})` : `Zračni čep u ${MODEL.radiators[airTarget].id}`}
          </Btn>
        </div>
        {F.airlockRad === null && <div className="text-s1 text-ink-3 mt-1">Odaberite radijator u 3D da zračni čep stavite na njega.</div>}
        {F.airlockRad !== null && <button className="text-s1 text-amber mt-1 hover:underline" onClick={() => select({ kind: 'rad', idx: F.airlockRad! })}>prikaži radijator →</button>}
      </Section>
    </div>
  );
}

function FloorRow({ f }: { f: number }) {
  const cur = useSim((s) => s.cur);
  const select = useSim((s) => s.select);
  const sel = useSim((s) => s.sel);
  return (
    <>
      <span className="mono text-s1 text-ink-3 flex items-center">E{f + 1}</span>
      {[0, 1, 2, 3].map((r) => {
        const a = MODEL.apartments[f * 4 + r];
        const st = cur.apts[f * 4 + r];
        const ratio = st.mAvail / st.mDes;
        const active = sel?.kind === 'apt' && sel.id === a.id;
        return (
          <button key={r} onClick={() => select({ kind: 'apt', id: a.id })}
            className={`h-[24px] mono text-s1 text-[#16191B] font-medium transition-transform hover:scale-[1.04] ${active ? 'ring-1 ring-amber ring-offset-1 ring-offset-panel' : ''}`}
            style={{ background: rampCss(0.5 + (ratio - 1) * 1.4), opacity: ratio < 0.05 ? 0.4 : 1 }}
            title={`Stan ${a.num}: ${(ratio * 100).toFixed(0)} % projektnog protoka`}
          >
            {(ratio * 100).toFixed(0)}
          </button>
        );
      })}
    </>
  );
}
