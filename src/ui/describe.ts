// Šta inspektor kaže o odabranom dijelu. Tri nivoa: vrijednost → zašto → formula.
// Sve rečenice se sklapaju iz trenutnog stanja simulacije.
import { MODEL, ROOM_NAMES } from '../engine/building';
import { CLIMATE, ECON } from '../engine/constants';
import { ELEMENT_NAMES, calcAssembly, profile } from '../engine/envelope';
import { calcUw } from '../engine/windows';
import { areaTotals, PART_NAMES } from '../engine/annual';
import { velocityProfile } from '../engine/profiles';
import { roomStates } from '../engine/rooms';
import type { Selection } from '../engine/assistant';
import type { Faults, SimInputs, SimState } from '../engine/simulate';
import type { NetTab, Space, ViewState } from '../store/useSim';
import type { IconName } from './icons';
import { n0, n1, n2 } from './kit';

type Sel = Exclude<Selection, null>;
export interface Act { icon: IconName; label: string; hint: string; on?: boolean; go: { faults?: Partial<Faults>; lab?: 'wall' | 'pipe' | 'hx'; space?: Space; tab?: NetTab; view?: Partial<ViewState>; sel?: Sel } }
export interface Desc {
  kind: string; title: string; sub: string;
  main: { k: string; v: string; u: string };
  rows: [string, string, string?][];
  why: string;
  bad?: string; // odstupanje koje traži pažnju
  source: string; // porijeklo podataka
  acts: Act[];
}
const R = 'ABCD';
const ROOMS: Act = { icon: 'prostorije', label: 'Temperature prostorija', hint: 'Toplotna mapa po sobama.', go: { view: { mode: 'termalna', thermal: 'unutra' } } };

export function describe(sel: Sel, s: SimState, inp: SimInputs, base: SimInputs): Desc {
  const SIM = 'Rezultat simulacije, bez mjerenja';
  switch (sel.kind) {
    case 'apt': {
      const a = MODEL.aptById[sel.id], st = s.apts[a.num - 1];
      const top = Object.entries(st.parts).sort((x, y) => y[1] - x[1])[0];
      const d = st.ti - inp.tSet;
      return {
        kind: 'Stan', title: `Stan ${a.num}`, sub: `E${a.floor + 1}, ${a.sz === 1 ? 'jug' : 'sjever'}-${a.sx === 1 ? 'istok' : 'zapad'}, ${n1(a.area)} m²`,
        main: { k: 'Prosječna temperatura', v: n1(st.ti), u: '°C' },
        rows: [['Snaga radijatora', n0(st.q), 'W'], ['Potrebna snaga', n0(st.demand), 'W'], ['Protok', n0(st.m * 3600), 'kg/h'], ['Povrat iz stana', n1(st.tRet), '°C']],
        why: `${st.mAvail < 0.1 * st.mDes ? `Vertikala ${a.riser} ne dobija vodu, pa radijatori ne griju. ` : d < -0.8 ? `Radijatori daju ${n0(st.q)} W, a za ${n1(inp.tSet)} °C treba ${n0(st.demand)} W. ` : inp.trv ? `Termostatski ventili su otvoreni ${n0(st.valve * 100)} % i drže temperaturu blizu zadanih ${n1(inp.tSet)} °C. ` : `Nema termostatskih ventila, pa temperatura slijedi polaz i protok. `}Najviše toplote odlazi kroz: ${PART_NAMES[top[0] as keyof typeof PART_NAMES].toLowerCase()}, ${n0((100 * top[1]) / st.H)} %.`,
        bad: st.ti < 19 ? 'Pothlađen stan' : st.ti > 24 ? 'Pregrijan stan' : undefined, source: SIM,
        acts: [ROOMS, { icon: 'balans', label: 'Balansiranje', hint: 'Cilj, stvarni protok i položaj ventila.', go: { space: 'mreza', tab: 'balans' } }],
      };
    }
    case 'room': {
      const a = MODEL.aptById[sel.apt], i = a.rooms.findIndex((r) => r.kind === sel.room), r = roomStates(s, inp.tSet)[a.num - 1][i];
      return {
        kind: `Prostorija, stan ${a.num}`, title: ROOM_NAMES[sel.room], sub: `${n1(r.area)} m²`,
        main: { k: 'Temperatura', v: n1(r.t), u: '°C' },
        rows: [['Radijatori', n0(r.q), 'W'], ['Gubici napolje', n0(r.loss), 'W'], ['Vanjski zid', n1(r.wallArea), 'm²'], ['Prozori', n1(r.winArea), 'm²']],
        why: r.q < 1 ? 'Ova prostorija nema svoj radijator. Griju je susjedne prostorije kroz zidove i vrata, zato je hladnija od prosjeka stana.'
          : r.q > r.loss ? `Radijator daje ${n0(r.q)} W, a napolje odlazi ${n0(r.loss)} W. Razlika grije susjedne prostorije.` : `Gubici od ${n0(r.loss)} W su veći od snage radijatora, pa dio toplote stiže iz susjednih prostorija.`,
        source: 'Izvedeno iz bilansa stana, bez mjerenja',
        acts: [...MODEL.radiators.filter((x) => x.aptId === a.id && x.room === sel.room).map((x): Act => ({ icon: 'radijator', label: `Radijator ${x.id.slice(-2)}`, hint: 'Snaga, protok i ventil radijatora.', go: { sel: { kind: 'rad', idx: x.idx } } })), ROOMS,
          { icon: 'gubici', label: 'Gubici fasade', hint: 'Kuda toplota izlazi na ovom spratu.', go: { view: { mode: 'termalna', thermal: 'gubici' } } }],
      };
    }
    case 'rad': {
      const r = MODEL.radiators[sel.idx], st = s.rads[sel.idx], ap = s.apts[MODEL.aptById[r.aptId].num - 1], cold = ap.mAvail > 0.2 * ap.mDes && st.flowRatio < 0.12 && ap.valve > 0.3;
      return {
        kind: 'Radijator', title: `${r.id.slice(-2)}, ${ROOM_NAMES[r.room].toLowerCase()}`, sub: `Stan ${+r.aptId.slice(1)}, pločasti tip 22, 600 × ${n0(r.length * 1000)} mm`,
        main: { k: 'Predana snaga', v: n0(st.q), u: 'W' },
        rows: [['Ulaz vode', n1(st.tIn), '°C'], ['Izlaz vode', n1(st.tOut), '°C'], ['Protok', n1(st.m * 3600), 'kg/h'], ['Nazivna snaga (ΔT 50)', n0(r.qNom), 'W']],
        why: cold ? `Kroz radijator prolazi samo ${n0(st.flowRatio * 100)} % projektnog protoka, a ventil je otvoren. Najvjerovatnije je zrak u radijatoru.`
          : `Voda se ohladi ${n1(st.tIn - st.tOut)} K pri ${n0(st.flowRatio * 100)} % projektnog protoka. ${inp.trv && ap.valve < 0.98 ? 'Protok ograničava termostatski ventil.' : 'Ventil ne ograničava protok.'}`,
        bad: cold ? 'Hladan radijator' : undefined, source: SIM,
        acts: [...(inp.trv ? [{ icon: 'ventil', label: 'Termostatski ventil', hint: 'Otvorenost i zadana temperatura.', go: { sel: { kind: 'trv', idx: sel.idx } } } as Act] : []), { icon: 'balans', label: 'Balansiranje', hint: 'Cilj, stvarni protok i položaj ventila.', go: { space: 'mreza', tab: 'balans' } },
          { icon: 'zrak', label: inp.faults.airlockRad === sel.idx ? 'Ukloni zračni čep' : 'Simuliraj zračni čep', hint: 'Probni kvar: zrak u ovom radijatoru.', on: inp.faults.airlockRad === sel.idx, go: { faults: { airlockRad: inp.faults.airlockRad === sel.idx ? null : sel.idx } } }],
      };
    }
    case 'trv': {
      const r = MODEL.radiators[sel.idx], st = s.rads[sel.idx], ap = s.apts[MODEL.aptById[r.aptId].num - 1];
      return {
        kind: 'Ventil', title: 'Termostatski ventil', sub: `Radijator ${r.id.slice(-2)}, stan ${+r.aptId.slice(1)}`,
        main: { k: 'Otvorenost', v: n0(ap.valve * 100), u: '%' },
        rows: [['Temperatura stana', n1(ap.ti), '°C'], ['Zadana temperatura', n1(inp.tSet), '°C'], ['P-opseg', '2,0', 'K'], ['Protok', n1(st.m * 3600), 'kg/h']],
        why: ap.ti <= inp.tSet ? 'Stan je na zadanoj temperaturi ili ispod nje, pa je ventil potpuno otvoren.' : `Stan je ${n1(ap.ti - inp.tSet)} K iznad zadane temperature. Ventil se zatvara srazmjerno tome, a potpuno se zatvori na ${n1(inp.tSet + 2)} °C.`,
        source: 'Model P-regulatora prema EN 215', acts: [{ icon: 'temp', label: 'Podesi zadanu temperaturu', hint: 'Otvori postavke regulacije.', go: { space: 'simulacija' } }, { icon: 'radijator', label: 'Nazad na radijator', hint: 'Radijator kojem ventil pripada.', go: { sel: { kind: 'rad', idx: sel.idx } } }],
      };
    }
    case 'rvalve': {
      const m = s.riserFlow[sel.r], d = s.riserDesign[sel.r], closed = inp.faults.closedRiser === sel.r;
      return {
        kind: 'Ventil', title: `Ventil vertikale ${R[sel.r]}`, sub: 'Zaporno-balansni, podrum, DN32',
        main: { k: 'Protok vertikale', v: n2(m * 3.6), u: 'm³/h' },
        rows: [['Projektni protok', n2(d * 3.6), 'm³/h'], ['Odnos', n0((100 * m) / d), '%'], ['Stanovi na vertikali', '5']],
        why: closed ? 'Ventil je zatvoren. Pet stanova iznad njega ostaje bez grijanja, a protok kroz ostale vertikale raste.' : inp.balanced ? 'Grane su balansirane: svaki stan može dobiti projektni protok. Trenutni je manji kad termostatski ventili prigušuju.' : 'Mreža nije balansirana, pa niži spratovi uzimaju više vode od projektovanog.',
        bad: closed ? 'Zatvoren ventil' : undefined, source: SIM,
        acts: [{ icon: 'ventil', label: closed ? 'Otvori ventil' : 'Zatvori ventil', hint: closed ? 'Vrati grijanje na vertikalu.' : 'Probni kvar: vertikala bez protoka.', on: closed, go: { faults: { closedRiser: closed ? null : sel.r } } }, { icon: 'balans', label: 'Balansiranje', hint: 'Cilj, stvarni protok i položaj ventila.', go: { space: 'mreza', tab: 'balans' } }],
      };
    }
    case 'pump': {
      const hyd = (s.dpPump * s.V) / 3600;
      return {
        kind: 'Pumpa', title: 'Cirkulaciona pumpa', sub: 'Krug zgrade, podstanica',
        main: { k: 'Razlika pritiska', v: n1(s.dpPump / 1000), u: 'kPa' },
        rows: [['Protok', n2(s.V), 'm³/h'], ['Projektna razlika', n1(s.dpPumpDesign / 1000), 'kPa'], ['Hidraulička snaga', n0(hyd), 'W']],
        why: inp.faults.pumpWeak ? `Pumpa daje pola projektne dobave. Protok je pao na ${n2(s.V)} m³/h.` : 'Kad ventili u stanovima priguše, protok pada, a pritisak pumpe raste po njenoj karakteristici.',
        bad: s.dpPump < 0.75 * s.dpPumpRef ? 'Nizak pritisak pumpe' : undefined, source: 'Karakteristika pumpe je demo pretpostavka',
        acts: [{ icon: 'brzina', label: 'Brzina pumpe', hint: 'Podesi brzinu i vidi potrošnju struje.', go: { space: 'mreza', tab: 'podstanica' } }, { icon: 'kvar', label: inp.faults.pumpWeak ? 'Vrati ispravnu pumpu' : 'Simuliraj slabu pumpu', hint: 'Probni kvar: pola projektne dobave.', on: inp.faults.pumpWeak, go: { faults: { pumpWeak: !inp.faults.pumpWeak } } }],
      };
    }
    case 'substation': return {
      kind: 'Podstanica', title: 'Toplotna podstanica', sub: 'Indirektni priključak, pločasti izmjenjivač',
      main: { k: 'Toplotna snaga', v: n1(s.P / 1000), u: 'kW' },
      rows: [['Polaz / povrat zgrade', `${n1(s.tSup)} / ${n1(s.tRet)}`, '°C'], ['Primar Toplana', `${n1(s.tPrim)} / ${n1(s.tPrimRet)}`, '°C'], ['Protok zgrade', n2(s.V), 'm³/h'], ['Protok primara', n2(s.mPrim * 3.6), 'm³/h']],
      why: s.tTarget - s.tSup > 1 ? `Regulator traži ${n1(s.tTarget)} °C, a izmjenjivač daje ${n1(s.tSup)} °C.` : inp.mode === 'kompenzacija' ? `Osjetnik mjeri ${n1(s.teSensor)} °C, pa kriva grijanja traži polaz od ${n1(s.tTarget)} °C.` : `Polaz se drži na ${n0(inp.tConst)} °C bez obzira na vanjsku temperaturu.`,
      bad: s.tTarget - s.tSup > 4 ? 'Polaz ispod zadanog' : undefined, source: 'Simulacija. Temperatura primara je demo pretpostavka',
      acts: [{ icon: 'udi', label: 'Otvori izmjenjivač', hint: 'Tok primara i zgrade kroz ploče.', go: { lab: 'hx' } }, { icon: 'podstanica', label: 'Pregled podstanice', hint: 'Izmjenjivač, pumpa i regulacija u brojkama.', go: { space: 'mreza', tab: 'podstanica' } }, { icon: 'pumpa', label: 'Cirkulaciona pumpa', hint: 'Pritisak i protok kruga zgrade.', go: { sel: { kind: 'pump' } } }, { icon: 'kriva', label: 'Kriva grijanja', hint: 'Polaz prema vanjskoj temperaturi.', go: { space: 'simulacija' } }],
    };
    case 'seg': {
      const g = MODEL.segs[sel.idx], st = s.segs[sel.idx], p = velocityProfile(st.Re, st.lambda), ret = g.kind === 'return' || g.kind === 'primR';
      const r = g.role === 'vertikala' && g.riser ? R.indexOf(g.riser) : -1;
      return {
        kind: ret ? 'Povratni vod' : 'Polazni vod', title: g.role === 'vertikala' ? `Vertikala ${g.riser}, ${g.dn}` : g.dn, sub: g.label,
        main: { k: 'Brzina vode', v: n2(st.v), u: 'm/s' },
        rows: [['Temperatura', n1(st.t0), '°C'], ['Protok', n0(st.m * 3600), 'kg/h'], ['Pad pritiska', n0(st.dp / Math.max(0.1, g.length)), 'Pa/m'], ['Unutrašnji prečnik', n1(g.D * 1000), 'mm']],
        why: st.m < 1e-4 ? 'Kroz ovu dionicu voda ne teče.' : `Strujanje je ${p.regime} (Re ${n0(st.Re)}). Dionica ${ret ? 'skuplja vodu iz' : 'snabdijeva'} ${g.rads.length === 1 ? (ret ? 'jednog radijatora' : 'jedan radijator') : `${g.rads.length} radijatora`}.`,
        source: SIM, acts: [{ icon: 'udi', label: 'Uđi u cijev', hint: 'Brzina vode po presjeku.', go: { lab: 'pipe' } }, { icon: 'temp', label: 'Temperatura mreže', hint: 'Oboji sve cijevi po temperaturi.', go: { view: { mode: 'instalacija', pipeColor: 'temp' } } }, { icon: 'brzina', label: 'Brzina u mreži', hint: 'Oboji sve cijevi po brzini vode.', go: { view: { mode: 'instalacija', pipeColor: 'brzina' } } }, ...(r >= 0 ? [{ icon: 'ventil', label: `Ventil vertikale ${R[r]}`, hint: 'Zatvori ili otvori krug.', go: { sel: { kind: 'rvalve', r } } } as Act] : [])],
      };
    }
    case 'envelope': {
      const a = inp.envelope[sel.el], c = calcAssembly(a), c0 = calcAssembly(base.envelope[sel.el]), A = areaTotals()[sel.el], pr = profile(a, inp.tSet, s.te);
      const save = ((c0.U - c.U) * A * a.b * CLIMATE.hdd * 24) / 1000;
      return {
        kind: 'Omotač', title: ELEMENT_NAMES[sel.el], sub: `${n0(A)} m², ${a.layers.length} slojeva, ${n1(c.dTot * 100)} cm`,
        main: { k: 'U-vrijednost', v: n2(c.U), u: 'W/m²K' },
        rows: [['Postojeće stanje', n2(c0.U), 'W/m²K'], ['Gubitak sada', n1((c.U * A * (inp.tSet - s.te) * a.b) / 1000), 'kW'], ['Unutrašnja površina', n1(pr.tsi), '°C'], ...(save > 1 ? [['Godišnja ušteda', n0(save), 'kWh'], ['Vrijednost, demo cijena', n0(save * ECON.priceKWh), 'KM'], ['Investicija, demo cijena', n0(c.priceM2 * A), 'KM']] as [string, string, string][] : [])],
        why: save > 1 ? `Dodana izolacija smanjuje prolaz toplote za ${n0((1 - c.U / c0.U) * 100)} %. Procjena važi za ovaj element, ne za ukupnu potrošnju.` : `Pri ${n1(s.te)} °C napolju unutrašnja površina je ${n1(pr.tsi)} °C, a rosište zraka ${n1(pr.dew)} °C. ${pr.surfaceRisk ? 'Postoji rizik kondenzacije na površini.' : 'Površina ostaje suha.'}`,
        bad: pr.surfaceRisk || pr.condensation ? 'Rizik kondenzacije' : undefined, source: 'Proračun prema EN ISO 6946',
        acts: [...(sel.el === 'wall' ? [{ icon: 'udi', label: 'Laboratorija zida', hint: 'Slojevi zida u 3D i izbor izolacije.', go: { lab: 'wall' } } as Act] : []), { icon: 'slojevi', label: 'Uredi slojeve', hint: 'Debljina i materijal svakog sloja.', go: { space: 'toplota' } }, { icon: 'gubici', label: 'Gubici toplote', hint: 'Koliko toplote izlazi kroz svaki dio.', go: { view: { mode: 'termalna', thermal: 'gubici' } } }],
      };
    }
    case 'windows': {
      const A = areaTotals().win, U = calcUw(inp.win), U0 = calcUw(base.win);
      return {
        kind: 'Omotač', title: 'Prozori i vrata', sub: inp.win.name,
        main: { k: 'U-vrijednost prozora', v: n2(U), u: 'W/m²K' },
        rows: [['Postojeće stanje', n2(U0), 'W/m²K'], ['Površina', n0(A), 'm²'], ['Gubitak kroz prozore', n1((U * A * (inp.tSet - s.te)) / 1000), 'kW'], ['Izmjena zraka', n1(inp.win.nInf), '1/h']],
        why: U < U0 - 0.05 ? `Novi prozori propuštaju ${n0((1 - U / U0) * 100)} % manje toplote i bolje dihtuju. Nakon zamjene treba osigurati provjetravanje zbog vlage.` : 'Stari prozori gube toplotu kroz staklo i kroz zazore, kroz koje ulazi hladan zrak.',
        source: 'Proračun prema EN ISO 10077', acts: [{ icon: 'prozor', label: 'Promijeni stolariju', hint: 'Uporedi i izaberi nove prozore.', go: { space: 'toplota' } }],
      };
    }
  }
}
