import { useMemo, useState } from 'react';
import { useSim } from '../../store/useSim';
import { MODEL } from '../../engine/building';
import { FlowBasis, balance } from '../../engine/balancing';
import { Btn, Row, Section, Seg, SrcTag, n0, n1, n2 } from '../kit';

/** Proračun podešenja balansnih ventila i poređenje prije / poslije. */
export function BalancePanel() {
  const { inputs, sel } = useSim();
  const { setInputs, select } = useSim.getState();
  const [basis, setBasis] = useState<FlowBasis>('potreba');
  const { envelope, win, curve, mode, tConst, tSet } = inputs;
  // zavisi samo od onoga što mijenja potrebne protoke, ne od sata ni vremena
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const b = useMemo(() => balance(inputs, basis), [envelope, win, curve, mode, tConst, tSet, basis]);
  const applied = inputs.balanced && !!inputs.valvePos && inputs.valvePos.every((v, i) => v === b.valvePos[i]) && inputs.pumpSpeed === b.speed;
  const aptId = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : sel?.kind === 'rad' || sel?.kind === 'trv' ? MODEL.radiators[sel.idx].aptId : null;
  const bad = b.rows.some((r) => !r.inRange);
  const off = (v: number, t: number) => (Math.abs(v / t - 1) > 0.1 ? 'text-warn' : '');

  return (
    <div>
      <Section title="Cilj podešavanja">
        <Seg size="sm" value={basis} onChange={setBasis} options={[{ v: 'potreba', label: 'Stvarna potreba' }, { v: 'projekat', label: 'Projektni protok' }]} />
        <p className="text-s1 text-ink-2 mt-2">{basis === 'potreba'
          ? `Protok koji svakom radijatoru treba za ${n1(tSet)} °C pri −15 °C, sa sadašnjim omotačem i krivom.`
          : 'Protok iz projekta 90/70 °C, za zgradu bez izolacije.'}</p>
      </Section>
      <Section title="Prije i poslije balansiranja">
        <table className="w-full"><thead className="text-s1 text-ink-3"><tr><th /><th className="text-right font-normal">Prije</th><th className="text-right font-normal">Poslije</th><th className="w-[38px]" /></tr></thead><tbody>
          {([['Razlika među stanovima', n1(b.spreadBefore), n1(b.spreadAfter), 'K'], ['Odstupanje protoka', n0(b.errBefore * 100), n0(b.errAfter * 100), '%'], ['Struja pumpe', n0(b.pumpBefore), n0(b.pumpAfter), 'W'],
            ...b.risers.map((r, i) => [`Vertikala ${'ABCD'[i]} (cilj ${n0(r.target)})`, n0(r.before), n0(r.after), 'l/h'])] as string[][]).map(([k, p, q, u]) => (
            <tr key={k} className="border-t border-line h-[24px]"><td className="text-ink-2">{k}</td><td className="text-right text-ink-2">{p}</td><td className="text-right font-medium">{q}</td><td className="pl-1.5 text-ink-3">{u}</td></tr>))}
        </tbody></table>
        <p className="text-s1 text-ink-3 mt-2">Prije: ventili potpuno otvoreni. Projektni dan −15 °C, bez sunca i bez termostata, da se vidi samo hidraulika.</p>
        <Row k="Predložena brzina pumpe" v={n0(b.speed * 100)} u="%" />
        {b.small > 0 && <p className="mt-1.5 text-warn">{b.small} radijatora ne može dati traženu snagu s ovim polazom. Povisite krivu grijanja.</p>}
        {bad && <p className="mt-1.5 text-warn">Neki ventili su izvan opsega. Potreban je manji ventil.</p>}
        <div className="flex gap-1.5 mt-2.5">
          <Btn variant="amber" disabled={applied} onClick={() => setInputs({ balanced: true, valvePos: b.valvePos, pumpSpeed: b.speed })}>{applied ? 'Primijenjeno' : 'Primijeni podešenja'}</Btn>
          {(inputs.valvePos || inputs.pumpSpeed !== 1) && <Btn variant="line" onClick={() => setInputs({ valvePos: null, pumpSpeed: 1 })}>Vrati projektno</Btn>}
        </div>
      </Section>
      <Section title="Podešenje ventila po stanu" right={<SrcTag s="DEMO" />}>
        <table className="w-full text-s1"><thead className="text-ink-3"><tr><th className="text-left font-normal">Stan</th><th className="text-right font-normal">Cilj</th><th className="text-right font-normal">Prije</th><th className="text-right font-normal">Poslije</th><th className="text-right font-normal">Kv</th><th className="text-right font-normal">Okreti</th></tr></thead><tbody>
          {b.rows.map((r) => (
            <tr key={r.id} onClick={() => select({ kind: 'apt', id: r.id })} className={`border-t border-line h-[22px] cursor-pointer hover:bg-hover ${aptId === r.id ? 'bg-hover' : ''}`}>
              <td><button>{+r.id.slice(1)}</button></td><td className="text-right text-ink-2">{n0(r.target)}</td><td className={`text-right ${off(r.before, r.target)}`}>{n0(r.before)}</td><td className={`text-right ${off(r.after, r.target)}`}>{n0(r.after)}</td><td className="text-right text-ink-2">{n2(r.kv)}</td><td className="text-right font-semibold">{n1(r.pos)}</td>
            </tr>))}
        </tbody></table>
        <p className="text-s1 text-ink-3 mt-2">Protoci u l/h, Kv u m³/h. Odstupanje preko 10 % je istaknuto. Karakteristika ventila je demo: uzeti kataloški dijagram ugrađenog ventila.</p>
      </Section>
      {aptId && (
        <Section title={`Radijatori, stan ${+aptId.slice(1)}`}>
          <table className="w-full text-s1"><thead className="text-ink-3"><tr><th className="text-left font-normal">Radijator</th><th className="text-right font-normal">Cilj</th><th className="text-right font-normal">Prije</th><th className="text-right font-normal">Poslije, l/h</th></tr></thead><tbody>
            {b.rads.filter((r) => MODEL.radiators[r.idx].aptId === aptId).map((r) => <tr key={r.idx} className="border-t border-line h-[22px]"><td>{MODEL.radiators[r.idx].label}</td><td className="text-right text-ink-2">{n0(r.target)}</td><td className="text-right">{n0(r.before)}</td><td className="text-right font-medium">{n0(r.after)}</td></tr>)}
          </tbody></table>
        </Section>
      )}
    </div>
  );
}
