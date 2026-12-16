// Lokalni inženjerski asistent: deterministička pravila nad stanjem simulacije.
// Ne koristi cloud. Svaka tvrdnja je potkrijepljena izračunatim brojem.
import { CP, RAD } from './constants';
import { MODEL, ROOM_NAMES, RoomKind, lmtd } from './building';
import { Side, SIDE_NAMES, roomStates, sideLosses } from './rooms';
import { ElementKey, calcAssembly, profile, ELEMENT_NAMES } from './envelope';
import { WINDOW_TYPES, calcUw } from './windows';
import { makeEtics } from './materials';
import { annual, PART_NAMES } from './annual';
import { Alarm } from './alarms';
import { DaySummary, SimInputs, SimState, simulateHour } from './simulate';
import { ECON } from './constants';

export type Selection =
  | { kind: 'apt'; id: string }
  | { kind: 'room'; apt: string; room: RoomKind }
  | { kind: 'rad'; idx: number }
  | { kind: 'seg'; idx: number }
  | { kind: 'substation' }
  | { kind: 'pump' }
  | { kind: 'rvalve'; r: number }
  | { kind: 'trv'; idx: number }
  | { kind: 'envelope'; el: ElementKey }
  | { kind: 'windows' }
  | null;

export type Show = { kind: 'side'; side: Side } | { kind: 'walls' } | { kind: 'windows' } | { kind: 'sel'; sel: Selection };

export interface Insight {
  id: string;
  tone: 'crit' | 'warn' | 'tip' | 'info';
  title: string;
  body: string;
  metric?: string;
  action?: { label: string; patch: Partial<SimInputs> };
  /** dio zgrade na koji se uvid odnosi – asistent ga označi u 3D */
  show?: Show;
}

const n1 = (v: number) => v.toFixed(1).replace('.', ',');
const n0 = (v: number) => { const r = Math.round(v); return (r < 0 ? '−' : '') + Math.abs(r).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };

export interface InsightCtx {
  s: SimState;
  inp: SimInputs;
  day?: DaySummary;
  dayAlt?: DaySummary; // isti dan sa drugim režimom regulacije
  alarms: Alarm[];
}

export function buildInsights({ s, inp, day, dayAlt, alarms }: InsightCtx): Insight[] {
  const out: Insight[] = [];
  const top = alarms.find((a) => a.level === 'crit') ?? alarms[0];
  if (top) {
    out.push({
      id: 'diag', tone: top.level === 'crit' ? 'crit' : 'warn',
      title: `${top.code} · ${top.title}`,
      body: `${top.where}: ${top.value}. Najvjerovatniji uzrok: ${top.causes[0].toLowerCase()} (pouzdanost ${(top.confidence * 100).toFixed(0)} %). Ostale mogućnosti: ${top.causes.slice(1).join('; ').toLowerCase()}. Potvrditi na terenu prije intervencije.`,
      show: !top.target ? undefined : { kind: 'sel', sel: top.target.kind === 'riser' ? { kind: 'seg', idx: MODEL.segs.findIndex((g) => g.role === 'vertikala' && g.kind === 'supply' && g.riser === 'ABCD'[(top.target as { r: number }).r]) } : (top.target as Selection) },
    });
  }

  // regulacija: konstantno vs kompenzacija
  if (day && dayAlt) {
    const comp = inp.mode === 'kompenzacija' ? day : dayAlt;
    const cons = inp.mode === 'konstantno' ? day : dayAlt;
    const diff = cons.energy - comp.energy;
    if (inp.mode === 'konstantno' && diff > 1) {
      out.push({
        id: 'mode', tone: 'tip', title: 'Uključiti vremensku kompenzaciju',
        body: `Pri konstantnom polazu od ${n0(inp.tConst)} °C zgrada danas troši ${n0(cons.energy)} kWh. Sa krivom grijanja (nagib ${n1(inp.curve.slope)}) potrošnja je ${n0(comp.energy)} kWh, a prosječni povrat pada sa ${n1(cons.tRetAvg)} na ${n1(comp.tRetAvg)} °C.`,
        metric: `−${n0(diff)} kWh/dan · −${((diff / cons.energy) * 100).toFixed(0)} %`,
        action: { label: 'Primijeni kompenzaciju', patch: { mode: 'kompenzacija' } },
      });
    } else if (inp.mode === 'kompenzacija' && diff > 1) {
      out.push({
        id: 'mode', tone: 'info', title: 'Kompenzacija radi',
        body: `U odnosu na konstantni polaz od ${n0(inp.tConst)} °C, kriva grijanja danas štedi ${n0(diff)} kWh (${((diff / cons.energy) * 100).toFixed(0)} %). Stanovi sa pregrijavanjem: ${cons.overheatH} → ${comp.overheatH} stan-sati.`,
        metric: `−${n0(diff)} kWh/dan`,
      });
    }
  }

  // podešavanje krive
  if (inp.mode === 'kompenzacija' && s.te < 15) {
    const tis = s.apts.map((a) => a.ti);
    const avg = tis.reduce((a, b) => a + b, 0) / tis.length;
    const low = tis.filter((t) => t < inp.tSet - 0.8).length;
    if (low >= 3 && inp.faults.closedRiser === null) {
      out.push({
        id: 'curve-up', tone: 'warn', title: 'Kriva grijanja je preniska',
        body: `${low} stanova je ispod ${n1(inp.tSet - 0.8)} °C pri vanjskoj ${n1(s.te)} °C. Paralelni pomak +3 K podiže polaz na ~${n1(s.tTarget + 3)} °C.`,
        action: { label: 'Pomak +3 K', patch: { curve: { ...inp.curve, shift: inp.curve.shift + 3 } } },
      });
    } else if (avg > inp.tSet + 1.4 && inp.trv) {
      out.push({
        id: 'curve-down', tone: 'tip', title: 'Kriva grijanja je previsoka',
        body: `Prosječna temperatura stanova je ${n1(avg)} °C uz zadanih ${n1(inp.tSet)} °C – termostatski ventili prigušuju (P-opseg). Niži polaz smanjuje gubitke razvoda i povrat prema Toplanama.`,
        action: { label: 'Pomak −3 K', patch: { curve: { ...inp.curve, shift: inp.curve.shift - 3 } } },
      });
    }
  }

  // TRV i balansiranje – brza "šta-ako" simulacija za trenutni sat
  if (!inp.trv) {
    const alt = simulateHour({ ...inp, trv: true }, s.hour);
    const d = (s.P - alt.P) / 1000;
    if (d > 0.5) out.push({
      id: 'trv', tone: 'tip', title: 'Ugradnja termostatskih ventila',
      body: `Bez lokalne regulacije stanovi dostižu do ${n1(Math.max(...s.apts.map((a) => a.ti)))} °C. Sa TRV (P-opseg 2 K) trenutna snaga pada sa ${n1(s.P / 1000)} na ${n1(alt.P / 1000)} kW, povrat sa ${n1(s.tRet)} na ${n1(alt.tRet)} °C.`,
      metric: `−${n1(d)} kW trenutno`,
      action: { label: 'Uključi TRV', patch: { trv: true } },
    });
  }
  if (!inp.balanced) {
    const alt = simulateHour({ ...inp, balanced: true }, s.hour);
    const spread = (x: SimState) => { const t = x.apts.map((a) => a.ti); return Math.max(...t) - Math.min(...t); };
    out.push({
      id: 'bal', tone: 'tip', title: 'Hidrauličko balansiranje',
      body: `Raspon temperatura stanova je ${n1(spread(s))} K – niže etaže dobijaju više vode od projektovanog. Podešavanjem balansnih ventila raspon pada na ${n1(spread(alt))} K, a protok pumpe sa ${n1(s.V)} na ${n1(alt.V)} m³/h.`,
      action: { label: 'Balansiraj mrežu', patch: { balanced: true } },
    });
  }

  // povrat prema Toplanama
  if (s.P > 5000 && s.tRet > 55) {
    out.push({
      id: 'ret', tone: 'info', title: 'Povratna temperatura prema Toplanama',
      body: `Povrat sekundara je ${n1(s.tRet)} °C (primar ~${n1(s.tPrimRet)} °C). Niži povrat povećava kapacitet mreže (isti protok nosi više energije) i smanjuje toplotne gubitke primara. Cilj za ovu vanjsku temperaturu: ≤ ${n1(s.tRetExpected)} °C.`,
    });
  }

  // fasada sa najvećim gubitkom + najhladnija prostorija
  const sl = sideLosses(s);
  const sumL = sl.reduce((x, y) => x + y.total, 0);
  if (sumL > 0) out.push({
    id: 'side', tone: 'info', title: `${SIDE_NAMES[sl[0].side]} fasada gubi najviše`,
    body: `Kroz nju odlazi ${n1(sl[0].total / 1000)} kW (${((100 * sl[0].total) / sumL).toFixed(0)} % gubitaka kroz fasade): ${n1(sl[0].wall / 1000)} kW kroz ${n0(sl[0].wallArea)} m² zida i ${n1(sl[0].win / 1000)} kW kroz ${n0(sl[0].winArea)} m² stakla i okvira.`,
    show: { kind: 'side', side: sl[0].side },
  });
  let cold = { apt: '', room: 'boravak' as RoomKind, t: 99 };
  roomStates(s, inp.tSet).forEach((rs, i) => rs.forEach((r) => { if (r.kind !== 'hodnik' && r.t < cold.t) cold = { apt: MODEL.apartments[i].id, room: r.kind, t: r.t }; }));
  if (cold.t < inp.tSet - 2) out.push({
    id: 'cold', tone: 'info', title: `Najhladnija prostorija: ${ROOM_NAMES[cold.room].toLowerCase()}, stan ${+cold.apt.slice(1)}`,
    body: `Procjena je ${n1(cold.t)} °C uz zadanih ${n1(inp.tSet)} °C.${cold.room === 'kupatilo' ? ' U demo modelu kupatilo nema svoj radijator, pa ga griju samo susjedne prostorije.' : ''}`,
    show: { kind: 'sel', sel: { kind: 'room', apt: cold.apt, room: cold.room } },
  });

  // omotač
  const wallU = calcAssembly(inp.envelope.wall).U;
  const cur = annual(inp);
  if (wallU > 0.5) {
    const ins = { ...inp.envelope.wall, layers: [...inp.envelope.wall.layers, ...makeEtics('mw_rock', 0.12)] };
    const alt = annual({ ...inp, envelope: { ...inp.envelope, wall: ins } });
    const save = cur.Q - alt.Q;
    out.push({
      id: 'wall', tone: 'tip', title: 'Vanjski zidovi – najveći gubitak omotača', show: { kind: 'walls' },
      body: `Zidovi nose ${((cur.byElem.zidovi / cur.loss) * 100).toFixed(0)} % transmisijskih i ventilacijskih gubitaka (U = ${wallU.toFixed(2)} W/m²K). Sa 12 cm kamene vune U pada na ${calcAssembly(ins).U.toFixed(2)} W/m²K.`,
      metric: `−${n0(save)} kWh/god · ≈${n0(save * ECON.priceKWh)} KM/god, demo cijena`,
      action: { label: 'Dodaj 12 cm kamene vune', patch: { envelope: { ...inp.envelope, wall: ins } } },
    });
  }
  if (calcUw(inp.win) > 2) {
    const w = WINDOW_TYPES.find((x) => x.typeId === 'pvc_3')!;
    const alt = annual({ ...inp, win: { ...w } });
    out.push({
      id: 'win', tone: 'tip', title: 'Zamjena stolarije', show: { kind: 'windows' },
      body: `Postojeći prozori: U_w ≈ ${calcUw(inp.win).toFixed(2)} W/m²K, infiltracija ${n1(inp.win.nInf)} 1/h. Troslojni PVC smanjuje i transmisiju i ventilacijske gubitke. Pažnja: nakon zamjene osigurati provjetravanje (rizik vlage).`,
      metric: `−${n0(cur.Q - alt.Q)} kWh/god`,
      action: { label: 'Troslojni PVC', patch: { win: { ...w } } },
    });
  }
  return out;
}

export interface Explain { title: string; rows: { k: string; v: string }[]; note?: string }

/** Objašnjenje proračuna za odabrani objekat (sa stvarnim brojevima). */
export function explainSelection(sel: Selection, s: SimState, inp: SimInputs): Explain | null {
  if (!sel) return null;
  if (sel.kind === 'rad') {
    const r = MODEL.radiators[sel.idx];
    const st = s.rads[sel.idx];
    const apt = s.apts.find((a) => a.id === r.aptId)!;
    const dtl = lmtd(st.tIn, st.tOut, apt.ti);
    return {
      title: 'Kako je izračunata snaga radijatora',
      rows: [
        { k: 'ΔT_lm = (T_p − T_r) / ln((T_p − T_i)/(T_r − T_i))', v: `${n1(dtl)} K` },
        { k: `Q = Q_nom · (ΔT_lm / ${RAD.dTnom})^${RAD.n}`, v: `${n0(r.qNom)} · (${n1(dtl)}/50)^1,3 = ${n0(st.q)} W` },
        { k: 'Q = ṁ · c_p · (T_p − T_r)', v: `${(st.m * 3600).toFixed(1)} kg/h · ${CP} · ${n1(st.tIn - st.tOut)} K` },
      ],
      note: 'Siemens WHE55x razdjelnik na ovom radijatoru bilježi relativne potrošne jedinice iz temperature površine – ne mjeri protok. Protok ovdje je rezultat hidrauličkog proračuna (SIM).',
    };
  }
  if (sel.kind === 'room') {
    const ai = MODEL.apartments.findIndex((a) => a.id === sel.apt);
    const r = roomStates(s, inp.tSet)[ai].find((x) => x.kind === sel.room)!;
    return {
      title: 'Toplotni bilans prostorije',
      rows: [
        { k: 'H prostorije (udio u H stana)', v: `${n1(r.H)} W/K` },
        { k: 'Φ = H · (T − T_e)', v: `${n1(r.H)} · ${n1(r.t - s.te)} = ${n0(r.loss)} W` },
        { k: 'Σ Q radijatora u prostoriji', v: `${n0(r.q)} W` },
      ],
      note: 'Temperature prostorija izvedene su iz bilansa stana: 5 prostorija izmjenjuje toplotu kroz pregradne zidove (U = 2,0 W/m²K) i vrata (15 W/K, pretpostavka).',
    };
  }
  if (sel.kind === 'apt') {
    const a = s.apts.find((x) => x.id === sel.id)!;
    const worst = Object.entries(a.parts).sort((x, y) => y[1] - x[1])[0];
    return {
      title: 'Toplotni bilans stana',
      rows: [
        { k: 'H = H_T + H_V', v: `${n1(a.H)} W/K` },
        { k: 'Φ_potreba = H·(T_zad − T_e) − dobici', v: `${n0(a.demand)} W` },
        { k: 'Σ Q_radijatora', v: `${n0(a.q)} W` },
        { k: 'Najveći gubitak', v: `${PART_NAMES[worst[0] as keyof typeof PART_NAMES]} (${n1(worst[1])} W/K)` },
        { k: 'Otvorenost TRV (P-opseg 2 K)', v: inp.trv ? `${(a.valve * 100).toFixed(0)} %` : 'bez TRV' },
      ],
      note: 'Stan je modelovan kao jedna toplotna zona; T_i je rješenje stacionarne ravnoteže Σ Q_rad + dobici = H·(T_i − T_e) + H_int·(T_i − T_zad).',
    };
  }
  if (sel.kind === 'seg') {
    const g = MODEL.segs[sel.idx];
    const st = s.segs[sel.idx];
    return {
      title: 'Hidraulika dionice (Darcy-Weisbach)',
      rows: [
        { k: 'v = ṁ / (ρ·A)', v: `${st.v.toFixed(3)} m/s` },
        { k: 'Re = ρ·v·D/μ', v: n0(st.Re) },
        { k: 'λ (Swamee-Jain)', v: st.lambda.toFixed(4) },
        { k: 'Δp = (λ·L/D + Σζ)·ρv²/2', v: `${n0(st.dp)} Pa (L = ${n1(g.length)} m, Σζ = ${g.zeta})` },
      ],
    };
  }
  if (sel.kind === 'substation') {
    return {
      title: 'Podstanica – energetski bilans',
      rows: [
        { k: 'P = ṁ · c_p · (T_p − T_r)', v: `${n1(s.M)} kg/s · ${CP} · ${n1(s.tSup - s.tRet)} K = ${n1(s.P / 1000)} kW` },
        { k: 'Primar: ṁ_p = P / (c_p·ΔT_p)', v: `${(s.mPrim * 3.6).toFixed(2)} m³/h pri ${n1(s.tPrim)}/${n1(s.tPrimRet)} °C` },
        { k: 'Cilj polaza (regulator)', v: `${n1(s.tTarget)} °C` },
      ],
      note: 'Na priključku: Kamstrup MULTICAL 403 + ULTRAFLOW 54 (mjeri T_p, T_r, V̇, P, E). Vrijednosti u demo režimu su simulirane.',
    };
  }
  if (sel.kind === 'envelope') {
    const a = inp.envelope[sel.el];
    const c = calcAssembly(a);
    const pr = profile(a, inp.tSet, s.te);
    return {
      title: `${ELEMENT_NAMES[sel.el]} – prolaz toplote`,
      rows: [
        { k: 'R_uk = R_si + Σ d/λ + R_se', v: `${c.Rtot.toFixed(3)} m²K/W` },
        { k: 'U = 1 / R_uk', v: `${c.U.toFixed(3)} W/m²K` },
        { k: 'q = U · (T_i − T_e)', v: `${n1(c.U * (inp.tSet - s.te))} W/m²` },
        { k: 'T_si (unutrašnja površina)', v: `${n1(pr.tsi)} °C · rosište ${n1(pr.dew)} °C` },
        { k: 'f_Rsi', v: pr.fRsi.toFixed(2) + (pr.fRsi < 0.75 ? ' (< 0,75 rizik plijesni)' : '') },
      ],
      note: pr.condensation ? 'Glaser: moguća međuslojna kondenzacija – provjeriti parnu branu / dinamičkom higrotermalnom simulacijom (WUFI).' : 'Glaser: nema međuslojne kondenzacije pri ovim uslovima.',
    };
  }
  if (sel.kind === 'windows') {
    return {
      title: 'Prozor – U_w prema EN ISO 10077',
      rows: [
        { k: 'U_w = (A_g·U_g + A_f·U_f + l_g·ψ) / A_w', v: `${calcUw(inp.win).toFixed(2)} W/m²K` },
        { k: 'H_V = 0,34 · n · V', v: `n = ${n1(inp.win.nInf)} 1/h` },
        { k: 'Solarni faktor g', v: inp.win.g.toFixed(2) },
      ],
    };
  }
  return null;
}

export const roomName = (k: keyof typeof ROOM_NAMES) => ROOM_NAMES[k];

/** Kartica "analiza ažurirana": šta se promijenilo u odnosu na originalno stanje, za ono što je odabrano. */
export interface ChangeCard { scope: string; title: string; u0: number; u1: number; flux: number; text: string }
export function changeCard(sel: Selection, s: SimState, inp: SimInputs, base: SimInputs): ChangeCard | null {
  const isWin = sel?.kind === 'windows';
  const u0 = isWin ? calcUw(base.win) : calcAssembly(base.envelope.wall).U;
  const u1 = isWin ? calcUw(inp.win) : calcAssembly(inp.envelope.wall).U;
  if (Math.abs(u0 - u1) < 0.005) return null;
  const aptId = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : sel?.kind === 'rad' ? MODEL.radiators[sel.idx].aptId : null;
  const apts = aptId ? MODEL.apartments.filter((a) => a.id === aptId) : MODEL.apartments;
  const dQ = apts.reduce((x, a) => {
    const area = isWin ? a.aWinFacade + a.aWinGable : a.aFacadeGross + a.aGableGross - a.aWinFacade - a.aWinGable;
    return x + (u0 - u1) * area * (s.apts[MODEL.apartments.indexOf(a)].ti - s.te);
  }, 0);
  const main = isWin ? inp.win.name : inp.envelope.wall.layers.filter((l) => l.isNew).sort((a, b) => b.d - a.d)[0];
  return {
    scope: aptId ? `Stan ${+aptId.slice(1)}` : 'Cijela zgrada',
    title: typeof main === 'string' ? main : main ? `${main.name} ${n1(main.d * 100).replace(',0', '')} cm` : 'Izmijenjen sastav zida',
    u0, u1, flux: 1 - u1 / u0,
    text: `Pri trenutnih ${n1(s.te)} °C kroz ${isWin ? 'prozore' : 'vanjske zidove'} ${aptId ? 'ovog stana' : 'zgrade'} prolazi ${n1(Math.abs(dQ) / 1000)} kW ${dQ >= 0 ? 'manje' : 'više'}. Procjena važi za ${isWin ? 'prozore' : 'zid'}, ne za ukupnu potrošnju.`,
  };
}
