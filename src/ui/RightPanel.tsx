import { ReactNode } from 'react';
import { Crosshair, X, Eye, PanelRightClose } from 'lucide-react';
import { PipeDisc, ProfileChart } from './PipeDisc';
import { roomStates } from '../engine/rooms';
import { changeCard } from '../engine/assistant';
import { useSim } from '../store/useSim';
import { MODEL, ROOM_NAMES } from '../engine/building';
import { CP } from '../engine/constants';
import { calcAssembly, ELEMENT_NAMES } from '../engine/envelope';
import { calcUw } from '../engine/windows';
import { areaTotals, PART_NAMES } from '../engine/annual';
import { Show, explainSelection } from '../engine/assistant';
import { HParts } from '../engine/building';
import { rampCss } from '../scene/theme';
import { Row, Big, SrcTag, Btn, n0, n1, n2, n3 } from './kit';
import { SectionDiagram } from './SectionDiagram';

function Head({ kind, title, sub, onFocus }: { kind: string; title: string; sub?: string; onFocus?: () => void }) {
  const select = useSim((s) => s.select);
  return (
    <div className="px-4 pt-3 pb-3 border-b border-line">
      <div className="flex items-center gap-2">
        <span className="mono text-[9.5px] tracking-[0.16em] text-amber">{kind}</span>
        <span className="flex-1" />
        {onFocus && <button title="Fokusiraj kameru" onClick={onFocus} className="text-ink-3 hover:text-amber"><Crosshair size={13} /></button>}
        <button title="Poništi odabir" onClick={() => select(null, false)} className="text-ink-3 hover:text-ink"><X size={13} /></button>
      </div>
      <div className="text-[16px] mt-0.5 leading-tight">{title}</div>
      {sub && <div className="text-[11px] text-ink-3 mt-0.5">{sub}</div>}
    </div>
  );
}

const Blk = ({ children, t }: { children: ReactNode; t?: string }) => (
  <div className="px-4 py-3 border-b border-line">
    {t && <div className="el-h mb-2"><span>{t}</span></div>}
    {children}
  </div>
);

function Inspector() {
  const sel = useSim((s) => s.sel);
  const cur = useSim((s) => s.cur);
  const inputs = useSim((s) => s.inputs);
  const day = useSim((s) => s.day);
  const econ = useSim((s) => s.econ);
  const select = useSim((s) => s.select);
  const camera = useSim((s) => s.camera);
  const focus = () => camera('selection');

  if (!sel) {
    const tis = cur.apts.map((a) => a.ti);
    return (
      <>
        <div className="px-4 pt-3 pb-3 border-b border-line">
          <span className="mono text-[9.5px] tracking-[0.16em] text-amber">ZGRADA</span>
          <div className="text-[16px] mt-0.5">Stambena zgrada B-01</div>
          <div className="text-[11px] text-ink-3">Kliknite stan, radijator, cijev, zid ili podstanicu u 3D prikazu.</div>
        </div>
        <Blk>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Big label="Toplotna snaga" v={n1(cur.P / 1000)} u="kW" src="SIM" />
            <Big label="Protok" v={n2(cur.V)} u="m³/h" src="SIM" />
            <Big label="Polaz" v={n1(cur.tSup)} u="°C" color="#FF7A4F" sub={`cilj ${n1(cur.tTarget)} °C`} />
            <Big label="Povrat" v={n1(cur.tRet)} u="°C" color="#5AB0FF" sub={`ΔT ${n1(cur.tSup - cur.tRet)} K`} />
            <Big label="T_i prosjek" v={n1(tis.reduce((a, b) => a + b, 0) / tis.length)} u="°C" sub={`${n1(Math.min(...tis))} … ${n1(Math.max(...tis))} °C`} />
            <Big label="Energija danas" v={day ? n0(day.energy) : '…'} u="kWh" src="SIM" />
          </div>
        </Blk>
        <Blk t="Zgrada">
          <Row k="Grijana površina" v={n0(MODEL.floorArea)} u="m²" src="DEMO" />
          <Row k="Koef. gubitaka H" v={n0(econ.cur.H)} u="W/K" src="PRORAČUN" />
          <Row k="Godišnja potreba" v={n0(econ.cur.Q / 1000)} u="MWh" src="PRORAČUN" />
          <Row k="Specifična potreba" v={`${n0(econ.cur.perM2)} · ${econ.cur.cls}`} u="kWh/m²" src="PRORAČUN" />
          <Row k="Primar Toplana" v={`${n1(cur.tPrim)} / ${n1(cur.tPrimRet)}`} u="°C" src="DEMO" />
        </Blk>
      </>
    );
  }

  if (sel.kind === 'room') {
    const a = MODEL.aptById[sel.apt], i = a.rooms.findIndex((r) => r.kind === sel.room), r = roomStates(cur, inputs.tSet)[a.num - 1][i];
    const rads = a.radiators.filter((x) => MODEL.radiators[x].room === sel.room);
    return (
      <>
        <Head kind={`Stan ${a.num}`} title={ROOM_NAMES[sel.room]} sub={`E${a.floor + 1} · ${n1(r.area)} m²`} onFocus={focus} />
        <Blk>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Big label="Temperatura" v={n1(r.t)} u="°C" color={rampCss((r.t - 14) / 12)} src="SIM" sub={`prosjek stana ${n1(cur.apts[a.num - 1].ti)} °C`} />
            <Big label="Radijatori" v={n0(r.q)} u="W" src="SIM" />
            <Big label="Gubici napolje" v={n0(r.loss)} u="W" src="SIM" />
            <Big label="Vanjske površine" v={n1(r.wallArea + r.winArea)} u="m²" sub={`od toga prozori ${n1(r.winArea)} m²`} />
          </div>
        </Blk>
        <Blk t="Radijatori u prostoriji">
          {rads.length ? rads.map((x) => <button key={x} onClick={() => select({ kind: 'rad', idx: x })} className="w-full flex items-center gap-2 h-[26px] text-left text-xs hover:text-amber"><span className="flex-1">{MODEL.radiators[x].label}</span><span className="mono text-[11px]">{n0(cur.rads[x].q)} W</span></button>)
            : <div className="text-[11.5px] text-ink-2">Ova prostorija nema radijator. Griju je susjedne prostorije.</div>}
        </Blk>
      </>
    );
  }

  if (sel.kind === 'apt') {
    const a = MODEL.aptById[sel.id];
    const st = cur.apts[a.num - 1];
    const parts = Object.entries(st.parts) as [keyof HParts, number][];
    const maxP = Math.max(...parts.map((p) => p[1]));
    return (
      <>
        <Head kind={`STAN · ${a.id}`} title={`Stan ${a.num}`} sub={`E${a.floor + 1} · orijentacija ${a.orient} · vertikala ${a.riser} · ${n1(a.area)} m²`} onFocus={focus} />
        <Blk>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Big label="Temperatura" v={n1(st.ti)} u="°C" color={rampCss((st.ti - 16) / 10)} sub={`zadano ${n1(inputs.tSet)} °C`} src="SIM" />
            <Big label="Snaga radijatora" v={n0(st.q)} u="W" sub={`potreba ${n0(st.demand)} W`} src="SIM" />
            <Big label="Protok" v={n1(st.m * 3600)} u="kg/h" sub={`projekt ${n1(st.mDes * 3600)} kg/h`} />
            <Big label="Povrat stana" v={n1(st.tRet)} u="°C" color="#5AB0FF" sub={inputs.trv ? `TRV otvoren ${n0(st.valve * 100)} %` : 'bez TRV'} />
          </div>
        </Blk>
        <Blk t="Gubici po elementima · W/K">
          {parts.filter((p) => p[1] > 0.01).sort((x, y) => y[1] - x[1]).map(([k, v]) => (
            <div key={k} className="flex items-center gap-2 h-[20px] text-[11px]">
              <span className="text-ink-2 w-[124px] truncate">{PART_NAMES[k]}</span>
              <div className="flex-1 h-[4px] bg-white/[0.05]"><div className="h-full bg-amber/80" style={{ width: `${(v / maxP) * 100}%` }} /></div>
              <span className="mono w-[34px] text-right">{n1(v)}</span>
            </div>
          ))}
          <Row k="Ukupno H" v={n1(st.H)} u="W/K" src="PRORAČUN" />
          <Row k="Dobici (unutr. + sunce)" v={n0(st.gains)} u="W" src="SIM" />
        </Blk>
        <Blk t="Radijatori">
          {a.radiators.map((ri) => {
            const r = MODEL.radiators[ri];
            const rs = cur.rads[ri];
            return (
              <button key={ri} onClick={() => select({ kind: 'rad', idx: ri })} className="w-full flex items-center gap-2 h-[26px] text-left hover:bg-white/[0.03] px-1 -mx-1 rounded-[1px]">
                <span className="w-[8px] h-[14px] rounded-[1px]" style={{ background: rampCss((rs.tMean - 25) / 65) }} />
                <span className="text-xs flex-1 truncate">{r.label}</span>
                <span className="mono text-[11px] text-ink-2">{n1(rs.tIn)}/{n1(rs.tOut)}°</span>
                <span className="mono text-[11px] w-[48px] text-right">{n0(rs.q)} W</span>
              </button>
            );
          })}
        </Blk>
      </>
    );
  }

  if (sel.kind === 'rad') {
    const r = MODEL.radiators[sel.idx];
    const rs = cur.rads[sel.idx];
    const apt = cur.apts[MODEL.aptById[r.aptId].num - 1];
    const air = inputs.faults.airlockRad === sel.idx;
    return (
      <>
        <Head kind={`RADIJATOR · ${r.id}`} title={r.label} sub={`Pločasti tip 22 · 600 × ${n0(r.length * 1000)} mm · ${ROOM_NAMES[r.room]}`} onFocus={focus} />
        <Blk>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Big label="Ulaz" v={n1(rs.tIn)} u="°C" color="#FF7A4F" src="SIM" />
            <Big label="Izlaz" v={n1(rs.tOut)} u="°C" color="#5AB0FF" src="SIM" />
            <Big label="Predana snaga" v={n0(rs.q)} u="W" src="SIM" sub={`nazivno ${n0(r.qNom)} W @ ΔT 50`} />
            <Big label="Protok" v={n1(rs.m * 3600)} u="kg/h" sub={`${n0(rs.flowRatio * 100)} % projektnog`} color={rs.flowRatio < 0.15 && !apt.throttled ? '#FF3D3D' : undefined} />
          </div>
        </Blk>
        <Blk t="Prostorija">
          <Row k="Temperatura zraka" v={n1(apt.ti)} u="°C" src="SIM" />
          <Row k="Zadana temperatura" v={n1(inputs.tSet)} u="°C" src="UNOS" />
          <Row k="ΔT voda" v={n1(rs.tIn - rs.tOut)} u="K" src="SIM" />
          <Row k="Projektno opterećenje" v={n0(r.qDes)} u="W" src="PRORAČUN" />
          <Row k="Termostatski ventil" v={inputs.trv ? `${n0(apt.valve * 100)} % otvoren` : 'nije ugrađen'} />
          {air && <div className="mt-1.5 text-[11px] text-crit">Simuliran zračni čep – radijator gotovo bez protoka.</div>}
        </Blk>
        <Blk t="Razdjelnik troškova">
          <Row k="Uređaj" v="Siemens WHE55x" src="DEMO" />
          <Row k="Potrošne jedinice (relativno)" v={n0(rs.q * 0.012 * Math.max(0, rs.tMean - apt.ti) / 10)} u="j/h" src="SIM" />
          <div className="text-[10.5px] text-ink-3 mt-1 leading-snug">Razdjelnik mjeri temperaturu površine radijatora i zraka – ne protok. Služi za raspodjelu troškova, ne kao mjerilo energije.</div>
        </Blk>
      </>
    );
  }

  if (sel.kind === 'seg') {
    const g = MODEL.segs[sel.idx];
    const st = cur.segs[sel.idx];
    const isSup = g.kind === 'supply' || g.kind === 'primS';
    return (
      <>
        <Head kind={`CIJEV · ${g.dn}`} title={g.label} sub={`${isSup ? 'Polazni' : 'Povratni'} vod · ${g.role} · čelik`} onFocus={focus} />
        <Blk>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Big label="Temperatura" v={n1(st.t0)} u="°C" color={isSup ? '#FF7A4F' : '#5AB0FF'} src="SIM" />
            <Big label="Brzina" v={n3(st.v)} u="m/s" src="SIM" />
            <Big label="Protok" v={n3((st.m / 977) * 3600)} u="m³/h" />
            <Big label="Pad pritiska" v={n0(st.dp)} u="Pa" src="SIM" />
          </div>
        </Blk>
        <Blk t="Presjek i profil brzine">
          <div className="flex items-center gap-4"><PipeDisc Re={st.Re} lambda={st.lambda} size={116} /><ProfileChart Re={st.Re} lambda={st.lambda} v={st.v} w={150} h={130} /></div>
          <div className="text-[10.5px] text-ink-3 mt-1">Analitički profil, isprekidano je srednja brzina.</div>
          <Btn variant="line" className="mt-2 w-full justify-center" onClick={() => useSim.getState().setLab('pipe')}>Uđi u cijev</Btn>
        </Blk>
        <Blk t="Hidraulika">
          <Row k="Unutrašnji prečnik" v={n1(g.D * 1000)} u="mm" src="DEMO" />
          <Row k="Dužina dionice" v={n2(g.length)} u="m" src="PRORAČUN" />
          <Row k="Reynolds" v={n0(st.Re)} src="PRORAČUN" />
          <Row k="Faktor trenja λ" v={n3(st.lambda)} src="PRORAČUN" />
          <Row k="Specifični pad R" v={n0(g.length > 0 ? (st.dp / g.length) : 0)} u="Pa/m" />
          <Row k="Prenesena snaga" v={n1(g.kind.startsWith('prim') ? cur.P / 1000 : (st.m * CP * Math.max(0, cur.tSup - (isSup ? cur.tRet : st.t0))) / 1000)} u="kW" />
          <Row k="Radijatora nizvodno" v={String(g.rads.length)} />
        </Blk>
      </>
    );
  }

  if (sel.kind === 'substation') {
    return (
      <>
        <Head kind="PODSTANICA" title="Toplotna podstanica" sub="Indirektni priključak · pločasti izmjenjivač" onFocus={focus} />
        <Blk>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Big label="Sek. polaz" v={n1(cur.tSup)} u="°C" color="#FF7A4F" sub={`cilj ${n1(cur.tTarget)} °C`} src="SIM" />
            <Big label="Sek. povrat" v={n1(cur.tRet)} u="°C" color="#5AB0FF" sub={`očekivano ≤ ${n1(cur.tRetExpected)} °C`} />
            <Big label="Snaga" v={n1(cur.P / 1000)} u="kW" src="SIM" />
            <Big label="Protok sek." v={n2(cur.V)} u="m³/h" />
          </div>
        </Blk>
        <Blk><Btn variant="line" className="w-full justify-center" onClick={() => useSim.getState().setLab('hx')}>Otvori izmjenjivač toplote</Btn></Blk>
        <Blk t="Primar (mreža Toplana)">
          <Row k="Primarni polaz" v={n1(cur.tPrim)} u="°C" src="DEMO" />
          <Row k="Primarni povrat" v={n1(cur.tPrimRet)} u="°C" src="SIM" />
          <Row k="Primarni protok" v={n2(cur.mPrim * 3.6)} u="m³/h" src="SIM" />
        </Blk>
        <Blk t="Regulacija i pumpa">
          <Row k="Vanjska (meteo)" v={n1(cur.te)} u="°C" />
          <Row k="Vanjska (osjetnik)" v={n1(cur.teSensor)} u="°C" color={Math.abs(cur.teSensor - cur.te) > 4 ? '#FF3D3D' : undefined} />
          <Row k="Δp pumpe" v={n1(cur.dpPump / 1000)} u="kPa" src="SIM" />
        </Blk>
        <Blk t="Mjerač toplotne energije">
          <Row k="Kalkulator" v="Kamstrup MULTICAL 403" src="DEMO" />
          <Row k="Mjerač protoka" v="ULTRAFLOW 54" src="DEMO" />
          <Row k="Komunikacija" v={inputs.faults.commLoss ? 'PREKID' : 'M-Bus · OK'} color={inputs.faults.commLoss ? '#FF3D3D' : '#58B88A'} />
        </Blk>
      </>
    );
  }

  if (sel.kind === 'envelope') {
    const a = inputs.envelope[sel.el];
    const c = calcAssembly(a);
    const A = areaTotals()[sel.el];
    return (
      <>
        <Head kind="OMOTAČ" title={ELEMENT_NAMES[sel.el]} sub={`${a.layers.length} slojeva · ${n1(c.dTot * 100)} cm · ${n0(A)} m²`} onFocus={focus} />
        <Blk>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Big label="U-vrijednost" v={n3(c.U)} u="W/m²K" color="#F2A93B" src="PRORAČUN" />
            <Big label="Gubitak sada" v={n1((c.U * A * (inputs.tSet - cur.te) * a.b) / 1000)} u="kW" src="PRORAČUN" />
          </div>
        </Blk>
        {sel.el === 'wall' && <Blk><Btn variant="amber" className="w-full justify-center" onClick={() => useSim.getState().setLab('wall')}>Otvori 3D laboratoriju zida</Btn></Blk>}
        <Blk t="Presjek"><div className="-mx-1"><SectionDiagram a={a} Ti={inputs.tSet} Te={cur.te} w={300} /></div></Blk>
      </>
    );
  }

  if (sel.kind === 'windows') {
    const A = areaTotals().win;
    return (
      <>
        <Head kind="STOLARIJA" title={inputs.win.name} sub={`${n0(A)} m² otvora · ${inputs.win.panes} stakla`} onFocus={focus} />
        <Blk>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Big label="U_w" v={n2(calcUw(inputs.win))} u="W/m²K" color="#F2A93B" src="PRORAČUN" />
            <Big label="Gubitak sada" v={n1((calcUw(inputs.win) * A * (inputs.tSet - cur.te)) / 1000)} u="kW" />
          </div>
        </Blk>
      </>
    );
  }
  return null;
}

function Explain() {
  const sel = useSim((s) => s.sel);
  const cur = useSim((s) => s.cur);
  const inputs = useSim((s) => s.inputs);
  const ex = explainSelection(sel, cur, inputs);
  if (!ex) return null;
  return (
    <Blk t="Proračun">
      <div className="text-[11.5px] text-ink mb-1.5">{ex.title}</div>
      <div className="space-y-1.5">
        {ex.rows.map((r, i) => (
          <div key={i} className="border-l border-amber/40 pl-2">
            <div className="mono text-[10.5px] text-ink-3 leading-snug">{r.k}</div>
            <div className="mono text-[11.5px] leading-snug">{r.v}</div>
          </div>
        ))}
      </div>
      {ex.note && <div className="text-[10.5px] text-ink-3 mt-2 leading-snug">{ex.note}</div>}
    </Blk>
  );
}

function showIt(sh: Show) {
  const st = useSim.getState();
  if (sh.kind === 'sel') { if (st.view.mode === 'puni' || st.view.mode === 'gubici') st.setView({ mode: 'rendgen' }); st.select(sh.sel); }
  else { st.select(null, false); st.setView({ mode: 'gubici' }); st.setHighlight(sh); }
}

/** posljedica posljednje izmjene omotača, za ono što je trenutno odabrano */
function Change() {
  const sel = useSim((s) => s.sel), cur = useSim((s) => s.cur), inputs = useSim((s) => s.inputs), base = useSim((s) => s.base), before = useSim((s) => s.view.before);
  const c = before ? null : changeCard(sel, cur, inputs, base);
  if (!c) return null;
  return (
    <div className="border border-ok/30 bg-ok/[0.05] rounded-[2px] px-3 py-2.5 mb-2">
      <div className="text-[10.5px] text-ink-3">Analiza ažurirana · {c.scope}</div>
      <div className="text-[13px] mt-0.5">{c.title}</div>
      <div className="flex items-end gap-4 mt-1.5">
        <div><div className="text-[10px] text-ink-3">U prije</div><div className="mono text-[17px] text-ink-2">{n2(c.u0)}</div></div>
        <div><div className="text-[10px] text-ink-3">U poslije</div><div className="mono text-[17px] text-ok">{n2(c.u1)}</div></div>
        <div className="mono text-[12px] text-ok pb-0.5">{c.flux >= 0 ? '−' : '+'}{n0(Math.abs(c.flux) * 100)} % toka</div>
      </div>
      <div className="text-[11px] text-ink-2 mt-1.5 leading-snug">{c.text}</div>
    </div>
  );
}

const TONE = { crit: '#FF3D3D', warn: '#F2A93B', tip: '#58B88A', info: '#79B4F0' };

function Assistant() {
  const insights = useSim((s) => s.insights);
  const busy = useSim((s) => s.busy);
  const setInputs = useSim((s) => s.setInputs);
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-2 mb-2.5">
        <div className="flex-1 leading-tight">
          <div className="text-[11px] tracking-[0.14em] uppercase">Inženjerski asistent</div>
          <div className="text-[10px] text-ink-3">lokalni · pravila nad simulacijom · bez clouda</div>
        </div>
        {busy && <span className="mono text-[9.5px] text-amber el-live">analiza…</span>}
      </div>
      <Change />
      <div className="space-y-2">
        {insights.length === 0 && !busy && <div className="text-xs text-ink-3">Nema preporuka – sistem je u dobrom stanju.</div>}
        {insights.map((it) => (
          <div key={it.id} className="border border-line rounded-[2px] bg-black/20 px-2.5 py-2 relative">
            <span className="absolute left-0 top-2 bottom-2 w-[2px]" style={{ background: TONE[it.tone] }} />
            <div className="flex items-start gap-1.5">
              <div className="text-[12px] leading-snug flex-1">{it.title}</div>
            </div>
            <div className="text-[11px] text-ink-2 mt-1 leading-snug">{it.body}</div>
            {(it.metric || it.action || it.show) && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5">
                {it.metric && <span className="mono text-[11px]" style={{ color: TONE[it.tone] }}>{it.metric}</span>}
                <span className="flex-1" />
                {it.show && <Btn title="Označi u 3D modelu" onClick={() => showIt(it.show!)}><Eye size={12} /> Pokaži</Btn>}
                {it.action && <Btn variant="line" onClick={() => setInputs(it.action!.patch)}>{it.action.label}</Btn>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function RightPanel() {
  const setView = useSim((s) => s.setView);
  return (
    <aside className="w-[340px] bg-panel border-l border-line flex flex-col min-h-0">
      <div className="h-[38px] px-4 flex items-center border-b border-line">
        <span className="text-[11px] uppercase tracking-[0.16em] flex-1">Inspektor</span>
        <button title="Sakrij panel" onClick={() => setView({ right: false })} className="text-ink-3 hover:text-ink"><PanelRightClose size={14} /></button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <Inspector />
        <Explain />
        <Assistant />
      </div>
    </aside>
  );
}
