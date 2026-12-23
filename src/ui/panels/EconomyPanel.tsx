import { useState } from 'react';
import { useSim } from '../../store/useSim';
import { CLASS_COLORS, PART_NAMES, economics } from '../../engine/annual';
import { ECON } from '../../engine/constants';
import { HParts } from '../../engine/building';
import { Section, Row, Slider, Seg, SrcTag, n0, n1 } from '../kit';
import { OptimizerPanel } from './OptimizerPanel';

const CLASSES = ['A+', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];

export function EconomyPanel() {
  const [tab, setTab] = useState<'varijanta' | 'optimum'>('varijanta');
  return (
    <div>
      <div className="px-4 py-2 border-b border-line"><Seg value={tab} onChange={setTab} options={[{ v: 'varijanta', label: 'Trenutna varijanta' }, { v: 'optimum', label: 'Šta se isplati' }]} /></div>
      {tab === 'varijanta' ? <VariantEconomy /> : <OptimizerPanel />}
    </div>
  );
}

function VariantEconomy() {
  const inputs = useSim((s) => s.inputs);
  const base = useSim((s) => s.base);
  const [price, setPrice] = useState(ECON.priceKWh);
  const [bill, setBill] = useState<'mjerenje' | 'm2'>('m2');
  const e = economics(inputs, base, price);
  const keys = Object.keys(PART_NAMES) as (keyof HParts)[];
  const maxE = Math.max(...keys.map((k) => e.base.byElem[k]));

  return (
    <div>
      <Section n="01" title="Energetski razred (orijentaciono)" right={<SrcTag s="PRORAČUN" />}>
        <div className="flex gap-[2px]">
          {CLASSES.map((c) => {
            const isCur = e.cur.cls === c, isBase = e.base.cls === c;
            return (
              <div key={c} className="flex-1 flex flex-col items-center">
                <div className="h-[13px] mono text-s1 text-ink-3">{isBase && !isCur ? 'prije' : ''}</div>
                <div className={`w-full h-[24px] flex items-center justify-center mono text-s1 font-medium ${isCur ? 'ring-1 ring-ink' : ''}`}
                  style={{ background: CLASS_COLORS[c], color: '#16191B', opacity: isCur || isBase ? 1 : 0.35 }}>{c}</div>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <div>
            <div className="text-s1 text-ink-3">Prije</div>
            <div className="mono text-s2 text-ink-2">{n0(e.base.perM2)} <span className="text-s1 text-ink-3">kWh/m²a</span></div>
          </div>
          <div>
            <div className="text-s1 text-ink-3">Sada</div>
            <div className="mono text-s2 text-amber">{n0(e.cur.perM2)} <span className="text-s1 text-ink-3">kWh/m²a</span></div>
          </div>
        </div>
      </Section>

      <Section n="02" title="Gubici po elementima · godišnje">
        {keys.map((k) => (
          <div key={k} className="mb-1.5">
            <div className="flex text-s1 mb-0.5">
              <span className="text-ink-2 flex-1">{PART_NAMES[k]}</span>
              <span className="mono">{n0(e.cur.byElem[k] / 1000)}</span>
              <span className="mono text-ink-3 ml-1 text-s1">/ {n0(e.base.byElem[k] / 1000)} MWh</span>
            </div>
            <div className="relative h-[5px] bg-white/[0.05]">
              <div className="absolute inset-y-0 left-0 bg-white/[0.14]" style={{ width: `${(e.base.byElem[k] / maxE) * 100}%` }} />
              <div className="absolute inset-y-0 left-0 bg-amber" style={{ width: `${(e.cur.byElem[k] / maxE) * 100}%` }} />
            </div>
          </div>
        ))}
        <div className="text-s1 text-ink-3 mt-1.5">Siva = prije sanacije · Stepen-dani {n0(2950)} K·d <SrcTag s="DEMO" /></div>
      </Section>

      <Section n="03" title="Potreba za toplotom">
        <Row k="Gubici (H · HDD)" v={n0(e.cur.loss / 1000)} u="MWh" src="PRORAČUN" />
        <Row k="Iskorišteni dobici" v={n0(e.cur.gains / 1000)} u="MWh" src="PRORAČUN" />
        <Row k="Potreba sada" v={n0(e.cur.Q / 1000)} u="MWh" strong color="#E9A23B" />
        <Row k="Potreba prije" v={n0(e.base.Q / 1000)} u="MWh" />
        <Row k="Ušteda" v={`${n0(e.savedKWh / 1000)} · ${n1(e.savedPct * 100)} %`} u="MWh" color={e.savedKWh > 0 ? '#6FBF95' : undefined} />
      </Section>

      <Section n="04" title="Investicija i povrat" right={<SrcTag s="DEMO" />}>
        <Slider label="Cijena toplotne energije" value={price} min={0.05} max={0.3} step={0.005} unit="KM/kWh" fmt={(v) => v.toFixed(3).replace('.', ',')} onChange={setPrice} />
        <Row k="Zidovi" v={n0(e.invest.wall)} u="KM" />
        <Row k="Krov" v={n0(e.invest.roof)} u="KM" />
        <Row k="Pod prema podrumu" v={n0(e.invest.floor)} u="KM" />
        <Row k="Prozori" v={n0(e.invest.windows)} u="KM" />
        <Row k="Ukupno" v={n0(e.invest.total)} u="KM" strong />
        <div className="h-px bg-line my-1.5" />
        <Row k="Godišnja ušteda" v={n0(e.savedKM)} u="KM/god" color="#6FBF95" strong />
        <Row k="Jednostavni povrat" v={e.payback ? n1(e.payback) : '—'} u="god" strong />
        <Row k="NPV 20 god (4 %, +3 %/god)" v={n0(e.npv20)} u="KM" color={e.npv20 >= 0 ? '#6FBF95' : '#F0524A'} />
        <Row k="Smanjenje CO₂" v={n1(e.co2)} u="t/god" />
      </Section>

      <Section n="05" title="Način obračuna (Toplane Sarajevo)">
        <Seg size="sm" value={bill} onChange={setBill} options={[{ v: 'm2', label: 'Po m² (paušal)' }, { v: 'mjerenje', label: 'Po potrošnji' }]} />
        <div className="text-s1 text-ink-2 mt-2 leading-snug">
          {bill === 'm2'
            ? 'Kod obračuna po m² smanjenje potrebe za toplotom ne smanjuje direktno račun stanara – ušteda se ostvaruje na strani proizvođača i u kapacitetu mreže. Ekonomski povrat za stanare zavisi od uvođenja individualnog mjerenja.'
            : `Kod obračuna po izmjerenoj potrošnji varijabilni dio računa direktno prati uštedu: ≈ ${n0(e.savedKM / 20)} KM/god po stanu.`}
        </div>
      </Section>
    </div>
  );
}
