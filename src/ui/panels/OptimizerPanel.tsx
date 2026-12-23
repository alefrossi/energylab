import { useEffect, useRef, useState } from 'react';
import { useSim } from '../../store/useSim';
import { ECON } from '../../engine/constants';
import { Goal, Proposal, Search, prepare, propose } from '../../engine/optimizer';
import { Btn, Row, Section, Seg, Slider, SrcTag, n0, n1 } from '../kit';

/** skup dio pretrage pamti se dok se ulazi ne promijene */
let cache: { key: string; s: Search } | null = null;

export function OptimizerPanel() {
  const { inputs, base } = useSim();
  const { applyPackage } = useSim.getState();
  const [budget, setBudget] = useState(40000);
  const [goal, setGoal] = useState<Goal>('npv');
  const [price, setPrice] = useState(ECON.priceKWh);
  const [p, setP] = useState<number | null>(null); // napredak pripreme
  const [list, setList] = useState<Proposal[] | null>(null);
  const [baseKWh, setBaseKWh] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  const job = useRef(0);
  // omotač varijante i trenutno vrijeme ne utiču: pretraga polazi od postojećeg stanja i cijele sezone
  const { trv, balanced, valvePos, pumpSpeed, mode, tConst, curve, tSet, nightSetback } = inputs;
  const key = JSON.stringify([trv, balanced, valvePos, pumpSpeed, mode, tConst, curve, tSet, nightSetback]);
  const applied = useRef<string | null>(null);

  useEffect(() => {
    // primjena prijedloga mijenja regulaciju; rezultati ostaju na ekranu da se mogu porediti
    if (applied.current === key) return;
    applied.current = null;
    const id = ++job.current, alive = () => job.current === id;
    setDone(null);
    const t = setTimeout(async () => {
      let s = cache?.key === key ? cache.s : null;
      if (!s) {
        setP(0); setList(null);
        s = await prepare(useSim.getState().inputs, base, (x) => alive() && setP(x), alive);
        if (!s) return;
        cache = { key, s };
      }
      setP(null); setBaseKWh(s.base.kWh);
      const r = await propose(s, budget, goal, price, alive);
      if (r) setList(r);
    }, 250);
    return () => { clearTimeout(t); job.current++; };
  }, [key, budget, goal, price, base]);

  const reset = (f: () => void) => { applied.current = null; f(); };
  return (
    <div>
      <Section title="Budžet i cilj">
        <Slider label="Najveća investicija" value={budget} min={2000} max={200000} step={1000} unit="KM" fmt={n0} onChange={(v) => reset(() => setBudget(v))} />
        <Slider label="Cijena toplotne energije" value={price} min={0.05} max={0.3} step={0.005} unit="KM/kWh" fmt={(v) => v.toFixed(3).replace('.', ',')} onChange={(v) => reset(() => setPrice(v))} />
        <div className="mt-1.5"><Seg size="sm" value={goal} onChange={(v) => reset(() => setGoal(v))} options={[{ v: 'npv', label: 'Dobit 20 god' }, { v: 'usteda', label: 'Ušteda' }, { v: 'povrat', label: 'Brz povrat' }]} /></div>
      </Section>
      <Section title="Prijedlozi" right={<SrcTag s="DEMO" />}>
        {p !== null ? <div><p className="text-ink-2 mb-1.5">Simuliram sezonu za različite nivoe sanacije…</p><div className="h-[4px] bg-line"><div className="h-full bg-amber" style={{ width: `${p * 100}%` }} /></div></div>
          : !list ? <p className="text-ink-2">Računam…</p>
          : !list.length ? <p className="text-ink-2">U ovom budžetu nema mjere koja donosi uštedu. Povećajte investiciju.</p>
          : <>
            <Row k="Potrošnja danas, sezona" v={n0(baseKWh / 1000)} u="MWh" />
            {list.map((x, i) => (
              <div key={x.keys} className="py-2.5 border-t border-line">
                <div className="flex gap-2.5"><b className="w-[12px] font-semibold text-ink-3">{i + 1}</b><div className="flex-1 leading-tight">{x.labels.map((l) => <div key={l} className="font-semibold">{l}</div>)}</div></div>
                <div className="grid grid-cols-3 gap-x-2 gap-y-1 mt-1.5 pl-[22px]">
                  {([['Investicija', n0(x.invest), 'KM'], ['Ušteda', n0(x.savedKM), 'KM/g'], ['Povrat', n1(x.payback), 'god'], ['Energija', `−${n0(x.savedPct * 100)}`, '%'], ['CO₂', `−${n1(x.co2)}`, 't/g'], ['Dobit 20 god', n0(x.npv), 'KM']]).map(([k, v, u]) => <div key={k}><div className="text-s1 text-ink-3">{k}</div><div className="whitespace-nowrap">{v} <span className="text-s1 text-ink-3">{u}</span></div></div>)}
                </div>
                <p className={`text-s1 mt-1.5 pl-[22px] ${x.season.coldShare > 0.01 || !x.curveOk ? 'text-warn' : 'text-ink-2'}`}>Komfor: najhladniji stan {n1(x.season.tiMin)} °C, prosjek {n1(x.season.tiAvg)} °C{x.season.hotShare > 0.05 ? `, pregrijano ${n0(x.season.hotShare * 100)} % vremena` : ''}.</p>
                <div className="pl-[22px] mt-1.5"><Btn variant={done === x.keys ? 'amber' : 'line'} onClick={() => {
                  const q = { ...useSim.getState().inputs, ...x.patch };
                  applied.current = JSON.stringify([q.trv, q.balanced, q.valvePos, q.pumpSpeed, q.mode, q.tConst, q.curve, q.tSet, q.nightSetback]);
                  setDone(x.keys); applyPackage(`Prijedlog ${n0(x.invest / 1000)} hiljada KM`, x.patch);
                }}>{done === x.keys ? 'Primijenjeno u modelu' : 'Primijeni kao varijantu'}</Btn></div>
              </div>))}
          </>}
      </Section>
      <p className="px-4 py-3 text-s1 text-ink-3">Cijene radova i energije su demo. Ušteda važi za obračun po potrošnji; kod obračuna po m² račun stanara se ne mijenja sam od sebe. Primjena mijenja omotač nove varijante i zajedničku regulaciju zgrade.</p>
    </div>
  );
}
