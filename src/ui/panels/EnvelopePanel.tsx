import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, ChevronDown } from 'lucide-react';
import { useSim } from '../../store/useSim';
import { ElementKey, calcAssembly, Assembly, defaultAssemblies } from '../../engine/envelope';
import { Layer, MATERIALS, makeEtics, makeLayer, layerPriceM2 } from '../../engine/materials';
import { areaTotals } from '../../engine/annual';
import { Section, Seg, Btn, Num, Row, Toggle, SrcTag, n0, n1, n2, n3 } from '../kit';
import { SectionDiagram } from '../SectionDiagram';

const AREA_KEY: Record<ElementKey, 'wall' | 'roof' | 'floor'> = { wall: 'wall', roof: 'roof', floor: 'floor' };

export function EnvelopePanel() {
  const inputs = useSim((s) => s.inputs);
  const setInputs = useSim((s) => s.setInputs);
  const sel = useSim((s) => s.sel);
  const select = useSim((s) => s.select);
  const view = useSim((s) => s.view);
  const setView = useSim((s) => s.setView);
  const cur = useSim((s) => s.cur);
  const base = useSim((s) => s.base);
  const el: ElementKey = sel?.kind === 'envelope' ? sel.el : 'wall';
  const a = inputs.envelope[el];
  const calc = calcAssembly(a);
  const orig = calcAssembly(base.envelope[el]);
  const A = areaTotals()[AREA_KEY[el]];
  const [mat, setMat] = useState('mw_rock');
  const [dNew, setDNew] = useState(12);
  const [open, setOpen] = useState<string | null>(null);

  const setA = (next: Assembly) => setInputs({ envelope: { ...inputs.envelope, [el]: next } });
  const setLayer = (uid: string, p: Partial<Layer>) => setA({ ...a, layers: a.layers.map((l) => (l.uid === uid ? { ...l, ...p } : l)) });
  const move = (i: number, d: number) => {
    const ls = a.layers.slice();
    const j = i + d;
    if (j < 0 || j >= ls.length) return;
    [ls[i], ls[j]] = [ls[j], ls[i]];
    setA({ ...a, layers: ls });
  };
  const preset = (matId: string, cm: number) => {
    const kept = a.layers.filter((l) => !l.isNew);
    setA({ ...a, layers: [...kept, ...(el === 'wall' ? makeEtics(matId, cm / 100) : [makeLayer(matId, cm / 100, true)])] });
  };
  const restore = () => setA(defaultAssemblies()[el]);
  const dT = inputs.tSet - cur.te;

  return (
    <div>
      <Section n="01" title="Element omotača">
        <Seg value={el} onChange={(v) => select({ kind: 'envelope', el: v })} options={[{ v: 'wall', label: 'Vanjski zid' }, { v: 'roof', label: 'Krov' }, { v: 'floor', label: 'Pod / podrum' }]} />
        {el === 'wall' && <Btn variant="amber" className="mt-2.5 w-full justify-center" onClick={() => { select({ kind: 'envelope', el: 'wall' }); useSim.getState().setLab('wall'); }}>Otvori 3D laboratoriju zida</Btn>}
        <div className="mt-2.5">
          <Toggle label="Prikaz PRIJE sanacije (3D i proračun)" on={view.before} onChange={(b) => setView({ before: b })} />
          <Toggle label="Presjek – vidi slojeve u 3D" on={view.mode === 'presjek'} onChange={(b) => setView({ mode: b ? 'presjek' : 'rendgen' })} />
        </div>
      </Section>

      <Section n="02" title="Presjek i profil temperature" right={<SrcTag s="PRORAČUN" />}>
        <div className="-mx-1"><SectionDiagram a={a} Ti={inputs.tSet} Te={cur.te} /></div>
        <div className="grid grid-cols-3 gap-2 mt-3">
          <div>
            <div className="text-[9.5px] uppercase tracking-[0.12em] text-ink-3">U prije</div>
            <div className="mono text-[15px] text-ink-2">{n3(orig.U)}</div>
          </div>
          <div>
            <div className="text-[9.5px] uppercase tracking-[0.12em] text-ink-3">U sada</div>
            <div className="mono text-[15px] text-amber">{n3(calc.U)}</div>
          </div>
          <div>
            <div className="text-[9.5px] uppercase tracking-[0.12em] text-ink-3">Promjena</div>
            <div className={`mono text-[15px] ${calc.U < orig.U ? 'text-ok' : 'text-ink-2'}`}>{calc.U < orig.U - 1e-4 ? `−${n0((1 - calc.U / orig.U) * 100)} %` : '0 %'}</div>
          </div>
        </div>
        <div className="mono text-[10px] text-ink-3 mt-1">W/m²K · R_uk = {n3(calc.Rtot)} m²K/W</div>
      </Section>

      <Section n="03" title="Slojevi (unutra → vani)">
        <div className="space-y-[3px]">
          {a.layers.map((l, i) => {
            const R = l.d / l.lambda;
            const isOpen = open === l.uid;
            return (
              <div key={l.uid} className={`border rounded-[2px] ${l.isNew ? 'border-amber/35 bg-amber/[0.04]' : 'border-line bg-black/15'}`}>
                <div className="flex items-center gap-2 px-2 h-[30px]">
                  <span className="w-[10px] h-[18px] rounded-[1px] flex-none" style={{ background: l.color }} />
                  <button className="flex-1 min-w-0 text-left" onClick={() => setOpen(isOpen ? null : l.uid)}>
                    <div className="text-[11.5px] truncate leading-tight">{l.name}{l.isNew && <span className="mono text-[9px] text-amber ml-1.5">NOVO</span>}</div>
                    <div className="mono text-[10px] text-ink-3 leading-tight">λ {n3(l.lambda)} · R {n2(R)}</div>
                  </button>
                  <Num value={+(l.d * 100).toFixed(1)} step={1} min={0.5} max={40} w="w-[52px]" onChange={(v) => setLayer(l.uid, { d: Math.max(0.005, v / 100) })} />
                  <span className="mono text-[10px] text-ink-3">cm</span>
                  <ChevronDown size={12} className={`text-ink-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} onClick={() => setOpen(isOpen ? null : l.uid)} />
                </div>
                {isOpen && (
                  <div className="px-2 pb-2 pt-1 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-line">
                    {([['λ [W/mK]', 'lambda', 0.001], ['ρ [kg/m³]', 'rho', 1], ['c [J/kgK]', 'c', 10], ['μ [-]', 'mu', 1]] as const).map(([lab, key, st]) => (
                      <label key={key} className="flex items-center gap-1.5 text-[10.5px] text-ink-2">
                        <span className="flex-1">{lab}</span>
                        <Num value={l[key]} step={st} w="w-[62px]" onChange={(v) => setLayer(l.uid, { [key]: Math.max(key === 'lambda' ? 0.005 : 0, v) } as Partial<Layer>)} />
                      </label>
                    ))}
                    <div className="col-span-2 flex items-center gap-1 pt-1">
                      {l.isNew && <span className="mono text-[10px] text-ink-3 flex-1">{n0(layerPriceM2(l))} KM/m² <SrcTag s="DEMO" /></span>}
                      {!l.isNew && <span className="flex-1" />}
                      <Btn title="Pomjeri prema unutra" onClick={() => move(i, -1)}><ArrowUp size={12} /></Btn>
                      <Btn title="Pomjeri prema van" onClick={() => move(i, 1)}><ArrowDown size={12} /></Btn>
                      <Btn title="Ukloni sloj" onClick={() => setA({ ...a, layers: a.layers.filter((x) => x.uid !== l.uid) })}><Trash2 size={12} /></Btn>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex items-center gap-1.5">
          <select className="el-select flex-1" value={mat} onChange={(e) => setMat(e.target.value)}>
            {MATERIALS.map((m) => <option key={m.id} value={m.id}>{m.name} · λ {m.lambda}</option>)}
          </select>
          <Num value={dNew} step={1} min={1} max={40} w="w-[48px]" onChange={setDNew} />
          <span className="mono text-[10px] text-ink-3">cm</span>
        </div>
        <Btn variant="line" className="mt-1.5 w-full justify-center" onClick={() => setA({ ...a, layers: [...a.layers, makeLayer(mat, dNew / 100, true)] })}>
          <Plus size={12} /> Dodaj sloj {el === 'floor' ? '(sa strane podruma)' : '(izvana)'}
        </Btn>
        <div className="grid grid-cols-2 gap-1.5 mt-2">
          <Btn variant="line" className="justify-center" onClick={() => preset('eps', 10)}>EPS 10 cm</Btn>
          <Btn variant="line" className="justify-center" onClick={() => preset('mw_rock', 15)}>Kamena vuna 15</Btn>
          <Btn variant="line" className="justify-center" onClick={() => preset('eps_g', 12)}>Grafitni EPS 12</Btn>
          <Btn className="justify-center" onClick={restore}>Vrati original</Btn>
        </div>
      </Section>

      <Section n="04" title="Uticaj na gubitke">
        <Row k="Površina elementa" v={n0(A)} u="m²" src="PRORAČUN" />
        <Row k={`Fluks pri ${n1(cur.te)} °C`} v={n1(calc.U * dT * (el === 'floor' ? a.b : 1))} u="W/m²" src="PRORAČUN" />
        <Row k="Trenutni gubitak" v={n1((calc.U * A * dT * (el === 'floor' ? a.b : 1)) / 1000)} u="kW" src="PRORAČUN" />
        <Row k="Prije sanacije" v={n1((orig.U * A * dT * (el === 'floor' ? a.b : 1)) / 1000)} u="kW" />
        <Row k="Investicija (novi slojevi)" v={n0(calc.priceM2 * A)} u="KM" src="DEMO" strong />
      </Section>
    </div>
  );
}
