import { ReactNode, useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { useSim } from '../store/useSim';
import { MODEL } from '../engine/building';
import { CLIMATE, CP, ECON, RHO } from '../engine/constants';
import { calcAssembly } from '../engine/envelope';
import { Layer, MATERIALS, makeEtics, makeLayer, matById } from '../engine/materials';
import { areaTotals } from '../engine/annual';
import { counterflow, velocityProfile } from '../engine/profiles';
import { WallLab } from '../scene/WallLab';
import { HxLab, PipeLab } from '../scene/FlowLabs';
import { RAMP_CSS, THERMO_CSS } from '../scene/theme';
import { PipeDisc, ProfileChart } from './PipeDisc';
import { Btn, Row, Seg, Slider, Toggle, n0, n1, n2, n3 } from './kit';

function Frame({ title, sub, scene, left, right, foot }: { title: string; sub: string; scene: ReactNode; left?: ReactNode; right: ReactNode; foot: string }) {
  const setLab = useSim((s) => s.setLab);
  const card = 'bg-panel border border-line2 overflow-y-auto';
  return (
    <div className="absolute inset-0 bg-scene z-30 flex flex-col">
      <div className="h-[52px] flex items-center gap-3 px-4 border-b border-line flex-none">
        <Btn variant="line" className="whitespace-nowrap flex-none" onClick={() => setLab(null)}><ArrowLeft size={12} /> Nazad u zgradu</Btn>
        <div className="min-w-0"><div className="text-s2 leading-tight truncate">{title}</div><div className="text-s1 text-ink-3 truncate">{sub}</div></div>
      </div>
      <div className="flex-1 relative min-h-0 max-[900px]:overflow-y-auto">
        <div className="absolute inset-0 max-[900px]:relative max-[900px]:h-[46vh]">{scene}</div>
        {left && <div className={`absolute z-10 left-0 top-0 w-[256px] !border-t-0 !border-l-0 max-h-[calc(100%-56px)] max-[900px]:!static max-[900px]:!w-full max-[900px]:!max-h-none ${card}`}>{left}</div>}
        <div className={`absolute z-10 right-0 top-0 w-[280px] !border-t-0 !border-r-0 max-h-[calc(100%-56px)] max-[900px]:!static max-[900px]:!w-full max-[900px]:!max-h-none ${card}`}>{right}</div>
        <div className="absolute left-4 right-4 bottom-2 text-s1 text-ink-3 pointer-events-none max-[900px]:static max-[900px]:p-3">{foot}</div>
      </div>
    </div>
  );
}
const Cap = ({ children }: { children: ReactNode }) => <div className="text-s1 text-ink-3 mb-1.5">{children}</div>;

export function LabOverlay() {
  const lab = useSim((s) => s.lab);
  if (lab === 'wall') return <Wall />;
  if (lab === 'pipe') return <Pipe />;
  if (lab === 'hx') return <Hx />;
  return null;
}

function Wall() {
  const inputs = useSim((s) => s.inputs), base = useSim((s) => s.base), cur = useSim((s) => s.cur);
  const before = useSim((s) => s.view.before), setView = useSim((s) => s.setView), setInputs = useSim((s) => s.setInputs);
  const [pick, setPick] = useState<string | null>(null);
  const [ex, setEx] = useState(0.35);
  const [heat, setHeat] = useState(false);
  const a = inputs.envelope.wall;
  const set = (layers: Layer[]) => { setInputs({ envelope: { ...inputs.envelope, wall: { ...a, layers } } }); if (before) setView({ before: false }); };
  const u0 = calcAssembly(base.envelope.wall).U, c = calcAssembly(a), u1 = c.U;
  const U = before ? u0 : u1;
  const sel = before ? undefined : a.layers.find((l) => l.uid === pick);
  const dT = inputs.tSet - cur.te;
  const save = ((u0 - u1) * areaTotals().wall * CLIMATE.hdd * 24) / 1000;
  const upd = (p: Partial<Layer>) => set(a.layers.map((l) => (l.uid === pick ? { ...l, ...p } : l)));
  const etics = (m: string, d: number) => { set([...a.layers.filter((l) => !l.isNew), ...makeEtics(m, d)]); setPick(null); };
  const cur0 = a.layers.filter((l) => l.isNew && matById(l.matId).kind === 'insulation').sort((p, q) => q.d - p.d)[0];
  return (
    <Frame
      title="Vanjski zid · laboratorija materijala" sub="Uzorak 1,6 × 1,5 m iz stvarnog sastava zida. Kliknite sloj da ga mijenjate."
      foot="Debljine su u razmjeri; slojevi tanji od 13 mm podebljani su da bi bili vidljivi. Narandžaste i plave tačke: toplotni tok, broj ∝ q."
      scene={<WallLab pick={pick} setPick={setPick} explode={ex} heat={heat} ratio={U / u0} />}
      left={
        <div className="p-3">
          <Cap>Fasadni sistem</Cap>
          <select className="el-select mb-1" value={cur0?.matId ?? ''} onChange={(e) => (e.target.value ? etics(e.target.value, cur0?.d ?? 0.12) : set(a.layers.filter((l) => !l.isNew)))}>
            <option value="">Bez dodatne izolacije</option>
            {MATERIALS.filter((m) => m.kind === 'insulation').map((m) => <option key={m.id} value={m.id}>{m.name} · λ {n3(m.lambda)}</option>)}
          </select>
          {cur0 && <Slider label="Debljina izolacije" value={cur0.d * 100} min={2} max={30} step={1} unit="cm" fmt={n0} onChange={(v) => set(a.layers.map((l) => (l.uid === cur0.uid ? { ...l, d: v / 100 } : l)))} />}
          <div className="mt-2"><Seg size="sm" value={before ? 'p' : 's'} onChange={(v) => setView({ before: v === 'p' })} options={[{ v: 'p', label: 'Prije' }, { v: 's', label: 'Poslije' }]} /></div>
          <div className="mt-2"><Slider label="Razdvoji slojeve" value={ex} min={0} max={1} step={0.01} fmt={(v) => `${n0(v * 100)} %`} src={null} onChange={setEx} /></div>
          <Toggle label="Boje po temperaturi sloja" on={heat} onChange={setHeat} />
          {sel ? (
            <div className="mt-2 pt-2.5 border-t border-line">
              <div className="flex items-center gap-2 mb-1.5"><span className="w-[9px] h-[16px]" style={{ background: sel.color }} /><span className="text-s1 flex-1">{sel.name}</span>
                <Btn title="Ukloni sloj" disabled={a.layers.length < 2} onClick={() => { set(a.layers.filter((l) => l.uid !== pick)); setPick(null); }}><Trash2 size={12} /></Btn></div>
              <select className="el-select" value={sel.matId} onChange={(e) => { const n = makeLayer(e.target.value, sel.d, sel.isNew); upd({ ...n, uid: sel.uid }); }}>
                {MATERIALS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <Slider label="Debljina" value={sel.d * 100} min={0.2} max={40} step={0.1} unit="cm" onChange={(v) => upd({ d: v / 100 })} />
              <Slider label="Provodljivost λ" value={sel.lambda} min={0.018} max={2.5} step={0.001} unit="W/mK" fmt={n3} onChange={(v) => upd({ lambda: v })} />
            </div>
          ) : <div className="text-s1 text-ink-3 mt-1.5">{before ? 'Prikaz prije sanacije je samo za gledanje.' : 'Nijedan sloj nije odabran.'}</div>}
        </div>
      }
      right={
        <div className="p-3">
          <Cap>U-vrijednost · W/m²K</Cap>
          <div className="flex items-end gap-4 mb-2">
            <div><div className="text-s1 text-ink-3">prije</div><div className="mono text-s3 leading-7 text-ink-2">{n2(u0)}</div></div>
            <div><div className="text-s1 text-ink-3">poslije</div><div className="mono text-s3 leading-7 text-amber">{n2(u1)}</div></div>
            {u1 < u0 - 0.005 && <div className="mono text-s2 text-ok pb-1">−{n0((1 - u1 / u0) * 100)} %</div>}
          </div>
          <Row k="Toplotni otpor R" v={n2(1 / U)} u="m²K/W" src="PRORAČUN" />
          <Row k={`Toplotni tok (${n1(cur.te)} °C)`} v={n1(U * dT)} u="W/m²" src="PRORAČUN" />
          <Row k="Debljina zida" v={n1((before ? calcAssembly(base.envelope.wall) : c).dTot * 100)} u="cm" />
          <div className="h-px bg-line my-1.5" />
          <Row k="Ušteda kroz zidove" v={n0(save / 1000)} u="MWh/g" src="PRORAČUN" />
          <Row k="Vrijednost uštede" v={n0(save * ECON.priceKWh)} u="KM/g" src="DEMO" />
        </div>
      }
    />
  );
}

function Pipe() {
  const sel = useSim((s) => s.sel), cur = useSim((s) => s.cur);
  if (sel?.kind !== 'seg') return null;
  const g = MODEL.segs[sel.idx], st = cur.segs[sel.idx];
  const p = velocityProfile(st.Re, st.lambda);
  const slow = Math.max(1, Math.round(st.v / g.D / 2.4));
  return (
    <Frame
      title={`Presjek cijevi · ${g.dn}`} sub={g.label}
      foot="Analitički profil brzine (laminarno: parabola, turbulentno: stepeni zakon). Nije CFD simulacija; poprečno treperenje čestica je ilustrativno."
      scene={<PipeLab v={st.v} Re={st.Re} lambda={st.lambda} T={st.t0} D={g.D} slow={slow} />}
      right={
        <div className="p-3">
          <Cap>Brzina po presjeku</Cap>
          <div className="flex items-center gap-2.5 mb-1"><PipeDisc Re={st.Re} lambda={st.lambda} size={104} /><ProfileChart Re={st.Re} lambda={st.lambda} v={st.v} w={96} h={118} /></div>
          <div className="h-[5px]" style={{ background: THERMO_CSS }} />
          <div className="flex justify-between mono text-s1 text-ink-3 mt-0.5 mb-2"><span>0</span><span>{n2(st.v * p.max)} m/s</span></div>
          <Row k="Režim strujanja" v={p.regime} />
          <Row k="Reynoldsov broj" v={n0(st.Re)} src="PRORAČUN" />
          <Row k="Srednja brzina" v={n2(st.v)} u="m/s" src="SIM" />
          <Row k="Temperatura vode" v={n1(st.t0)} u="°C" src="SIM" />
          <Row k="Protok" v={n0(st.m * 3600)} u="kg/h" src="SIM" />
          <Row k="Pad pritiska" v={n0(st.dp / Math.max(0.1, g.length))} u="Pa/m" src="SIM" />
          <Row k="Unutrašnji prečnik" v={n1(g.D * 1000)} u="mm" src="DEMO" />
          <div className="text-s1 text-ink-3 mt-1.5">{slow > 1 ? `Animacija je usporena ${slow}× da bi se kretanje vidjelo.` : 'Animacija u stvarnom vremenu.'}</div>
        </div>
      }
    />
  );
}

function Hx() {
  const s = useSim((x) => x.cur);
  const [gap, setGap] = useState(0.22);
  const cf = counterflow(s.tPrim, s.tPrimRet, s.tRet, s.tSup);
  const w = 206, h = 110, lo = Math.min(s.tRet, s.tPrimRet) - 4, hi = s.tPrim + 4;
  const Y = (T: number) => h - 14 - ((T - lo) / (hi - lo)) * (h - 20);
  const line = (f: (x: number) => number) => Array.from({ length: 31 }, (_, i) => `${(i / 30) * w},${Y(f(i / 30)).toFixed(1)}`).join(' ');
  return (
    <Frame
      title="Pločasti izmjenjivač toplote" sub="Primar Toplana i krug zgrade teku u suprotnim smjerovima i ne miješaju se."
      foot="Broj ploča je pojednostavljen. Temperature duž ploče: analitičko rješenje protivstrujnog izmjenjivača, nije CFD."
      scene={<HxLab hIn={s.tPrim} hOut={s.tPrimRet} cIn={s.tRet} cOut={s.tSup} vh={s.mPrim} vc={s.M} gap={gap} />}
      right={
        <div className="p-3">
          <Cap>Temperature duž ploče</Cap>
          <svg width={w} height={h}>
            <polyline points={line(cf.hot)} fill="none" stroke="#FF6A3D" strokeWidth={2} />
            <polyline points={line(cf.cold)} fill="none" stroke="#4AA8FF" strokeWidth={2} />
            <text x={2} y={h - 2} fontSize={12} fill="#A7B0B5" fontFamily="Barlow Semi Condensed">vrh</text>
            <text x={w} y={h - 2} fontSize={12} fill="#A7B0B5" fontFamily="Barlow Semi Condensed" textAnchor="end">dno</text>
          </svg>
          <Row k="Primar" v={`${n1(s.tPrim)} → ${n1(s.tPrimRet)}`} u="°C" src="DEMO" color="#FF7A4F" />
          <Row k="Krug zgrade" v={`${n1(s.tRet)} → ${n1(s.tSup)}`} u="°C" src="SIM" color="#5AB0FF" />
          <Row k="Predana snaga" v={n1(s.P / 1000)} u="kW" src="SIM" strong />
          <Row k="Srednja log. razlika" v={n1(cf.lmtd)} u="K" src="PRORAČUN" />
          <Row k="Potreban UA" v={n1(s.P / cf.lmtd / 1000)} u="kW/K" src="PRORAČUN" />
          <Row k="Protok primara" v={n2((s.mPrim / RHO) * 3600)} u="m³/h" src="SIM" />
          <Row k="Provjera ṁ·c·ΔT" v={n1((s.mPrim * CP * (s.tPrim - s.tPrimRet)) / 1000)} u="kW" src="PRORAČUN" />
          <div className="mt-1"><Slider label="Razmakni ploče" value={gap} min={0.12} max={0.45} step={0.01} fmt={(v) => `${n0(((v - 0.12) / 0.33) * 100)} %`} src={null} onChange={setGap} /></div>
          <div className="h-[5px] mt-1.5" style={{ background: RAMP_CSS }} />
          <div className="flex justify-between mono text-s1 text-ink-3 mt-0.5"><span>25 °C</span><span>≥ 90 °C</span></div>
        </div>
      }
    />
  );
}
