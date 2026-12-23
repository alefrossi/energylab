// Živa šema sistema: mreža Toplana → izmjenjivač → pumpa → četiri vertikale. Svaki broj, boja i brzina toka čitaju se iz trenutne simulacije.
import { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { MODEL } from '../engine/building';
import { RHO } from '../engine/constants';
import { useSim } from '../store/useSim';
import { n0, n1, n2 } from './kit';

const HOT = '#FF6A3D', COLD = '#4AA8FF', DEAD = '#596268';

/** vod: puna linija i pomične crtice. Trajanje crtice je obrnuto srazmjerno udjelu projektnog protoka; bez protoka nema kretanja. */
function Line({ d, c, r, w = 5 }: { d: string; c: string; r: number; w?: number }) {
  const on = r > 0.03;
  return <g fill="none"><path d={d} stroke={on ? c : DEAD} strokeWidth={w} opacity={on ? 0.55 : 1} strokeLinejoin="round" />{on && <path d={d} stroke="#FFFFFF" strokeWidth={w * 0.36} strokeDasharray="7 13" strokeLinejoin="round" opacity={0.85} className="flow" style={{ '--d': `${(1.1 / Math.max(0.12, r)).toFixed(2)}s` } as CSSProperties} />}</g>;
}
const Btn = ({ name, go, children }: { name: string; go: () => void; children: ReactNode }) => <g role="button" tabIndex={0} aria-label={name} className="sys" onClick={go} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter') go(); }}><title>{name}</title>{children}</g>;

export function SystemDiagram() {
  const s = useSim((x) => x.cur), inp = useSim((x) => x.inputs), sel = useSim((x) => x.sel);
  const { select } = useSim.getState(), f = inp.faults;
  const des = s.riserDesign.reduce((a, b) => a + b, 0), r = s.M / des, off = f.commLoss;
  const segOf = (l: string) => MODEL.segs.findIndex((g) => g.label.startsWith(l));
  /** očitanje mjernog mjesta */
  const T = ({ x, y, id, v, u, dead, end }: { x: number; y: number; id: string; v: string; u: string; dead?: boolean; end?: boolean }) => (
    <g transform={`translate(${x} ${y})`} textAnchor={end ? 'end' : 'start'}><circle cx={end ? 6 : -6} cy={-4} r={3} fill={dead ? DEAD : '#6FBF95'} /><text x={end ? -3 : 3} className="sv">{dead ? '– –' : v}<tspan className="su" dx={3}>{u}</tspan></text><text x={end ? -3 : 3} y={13} className="su">{id}</text></g>
  );
  const pumpBad = f.pumpWeak || s.M < 0.01, hxBad = f.hxFouling || s.tTarget - s.tSup > 1;
  return (
    <svg viewBox="0 0 296 402" className="block w-full max-w-[420px]" role="group" aria-label="Šema sistema grijanja, vrijednosti iz simulacije">
      {/* mreža Toplana */}
      <text x={148} y={13} textAnchor="middle" className="st">Mreža Toplana</text>
      <Btn name="Primarni polaz" go={() => select({ kind: 'seg', idx: segOf('Primarni polaz') })}><Line d="M108 22V92" c={HOT} r={s.mPrim > 0.01 ? 0.7 : 0} /></Btn>
      <Btn name="Primarni povrat" go={() => select({ kind: 'seg', idx: segOf('Primarni povrat') })}><Line d="M188 92V22" c={COLD} r={s.mPrim > 0.01 ? 0.7 : 0} /></Btn>
      <T x={92} y={36} id="T1 polaz" v={n1(s.tPrim)} u="°C" dead={off} end /><T x={204} y={36} id="T2 povrat" v={n1(s.tPrimRet)} u="°C" dead={off} />
      <T x={204} y={72} id="V1 protok" v={n2((s.mPrim / RHO) * 3600)} u="m³/h" dead={off} />
      {/* izmjenjivač */}
      <Btn name="Izmjenjivač toplote" go={() => select({ kind: 'substation' })}>
        <rect x={84} y={92} width={128} height={48} className={`sb ${sel?.kind === 'substation' ? 'is-on' : ''} ${hxBad ? 'is-bad' : ''}`} />
        <path d="M84 140L212 92" stroke="#6B747A" /><text x={98} y={111} className="su">primar</text><text x={198} y={132} textAnchor="end" className="su">zgrada</text>
      </Btn>
      <text x={74} y={112} textAnchor="end" className="sv sv--b">{off ? '– –' : n1(s.P / 1000)}<tspan className="su" dx={3}>kW</tspan></text><text x={74} y={126} textAnchor="end" className="su">P1 snaga</text>
      {/* glavni vodovi i pumpa */}
      <Btn name="Glavni polaz" go={() => select({ kind: 'seg', idx: segOf('Glavni polaz') })}><Line d="M108 140V236" c={HOT} r={r} /></Btn>
      <T x={92} y={160} id="T3 polaz" v={n1(s.tSup)} u="°C" dead={off} end /><T x={204} y={160} id="T4 povrat" v={n1(s.tRet)} u="°C" dead={off} />
      <Btn name="Cirkulaciona pumpa" go={() => select({ kind: 'pump' })}>
        <circle cx={108} cy={200} r={16} className={`sb ${sel?.kind === 'pump' ? 'is-on' : ''} ${pumpBad ? 'is-bad' : ''}`} />
        <g className={s.M > 0.01 ? 'spin' : ''} style={{ '--d': `${(1.4 / (inp.pumpSpeed * (f.pumpWeak ? 0.5 : 1))).toFixed(2)}s`, transformOrigin: '108px 200px' } as CSSProperties}>{[0, 120, 240].map((a) => <path key={a} d="M108 200q4 -7 0 -11" transform={`rotate(${a} 108 200)`} stroke="#E9ECED" strokeWidth={2.4} fill="none" strokeLinecap="round" />)}</g>
      </Btn>
      <text x={84} y={198} textAnchor="end" className="sv">{n0(inp.pumpSpeed * 100)}<tspan className="su" dx={3}>%</tspan></text><text x={84} y={211} textAnchor="end" className="su">{pumpBad ? 'pumpa, kvar' : 'pumpa radi'}</text>
      <text x={204} y={198} className="sv">{n2(s.V)}<tspan className="su" dx={3}>m³/h</tspan></text><text x={204} y={211} className="su">protok zgrade</text>
      {/* razvod i vertikale */}
      <Line d="M30 236H232" c={HOT} r={r} w={4} /><Line d="M266 250H64" c={COLD} r={r} w={4} />
      <Btn name="Glavni povrat" go={() => select({ kind: 'seg', idx: segOf('Glavni povrat') })}><path d="M188 230v12" stroke="#171B1E" strokeWidth={10} /><Line d="M188 250V140" c={COLD} r={r} /></Btn>
      {[0, 1, 2, 3].map((i) => {
        const x = 30 + i * 67.3, q = s.riserFlow[i] / s.riserDesign[i], shut = f.closedRiser === i;
        const apts = MODEL.apartments.filter((a) => a.slot === i).map((a) => s.apts[a.num - 1].ti), t = apts.reduce((a, b) => a + b, 0) / apts.length;
        return (
          <Btn key={i} name={`Vertikala ${'ABCD'[i]}, protok ${n0(q * 100)} % projektnog`} go={() => select({ kind: 'rvalve', r: i })}>
            <Line d={`M${x} 236V292`} c={HOT} r={q} w={4} /><Line d={`M${x + 34} 292V250`} c={COLD} r={q} w={4} />
            <path d={`M${x - 6} 262l12 12v-12l-12 12Z`} fill={shut ? '#F0524A' : sel?.kind === 'rvalve' && sel.r === i ? '#FFFFFF' : '#171B1E'} stroke={shut ? '#F0524A' : '#C3C9CC'} strokeWidth={1.3} />
            <rect x={x - 11} y={292} width={56} height={62} className="sb" />
            <text x={x + 17} y={308} textAnchor="middle" className="st">{'ABCD'[i]}</text>
            <text x={x + 17} y={326} textAnchor="middle" className="sv">{n1(t)}°</text>
            <text x={x + 17} y={342} textAnchor="middle" className="su">{shut ? 'zatvoreno' : `${n0(q * 100)} %`}</text>
          </Btn>
        );
      })}
      <text x={148} y={372} textAnchor="middle" className="su">prosjek stanova na vertikali, protok u % projektnog</text>
      <T x={118} y={393} id="" v={`Vani ${n1(s.teSensor)}`} u="°C  T5" />
    </svg>
  );
}
