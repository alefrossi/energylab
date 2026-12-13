// Detekcija nepravilnosti iz "izmjerenih" (simuliranih) vrijednosti.
// Alarm nije dijagnoza: daje vjerovatne uzroke i procjenu pouzdanosti.
import { MODEL } from './building';
import { SimInputs, SimState } from './simulate';

export type Level = 'info' | 'warn' | 'crit';
export type Target =
  | { kind: 'apt'; id: string }
  | { kind: 'rad'; idx: number }
  | { kind: 'substation' }
  | { kind: 'riser'; r: number }
  | null;

export interface Alarm {
  id: string;
  code: string;
  level: Level;
  title: string;
  where: string;
  value: string;
  causes: string[];
  confidence: number; // 0..1
  target: Target;
}

const f1 = (v: number) => v.toFixed(1);

export function detectAlarms(s: SimState, inp: SimInputs): Alarm[] {
  const out: Alarm[] = [];
  const F = inp.faults;

  // A01 nizak polaz
  const dSup = s.tTarget - s.tSup;
  if (dSup > 4) {
    out.push({
      id: 'A01', code: 'A01', level: dSup > 8 ? 'crit' : 'warn', title: 'Polaz ispod zadane vrijednosti',
      where: 'Toplotna podstanica', value: `${f1(s.tSup)} °C (cilj ${f1(s.tTarget)} °C)`,
      causes: ['Zaprljan / zakamenjen izmjenjivač toplote', 'Nedovoljna temperatura primara Toplana', 'Regulacioni ventil primara ne otvara do kraja'],
      confidence: F.hxFouling ? 0.82 : 0.55, target: { kind: 'substation' },
    });
  }
  // A07 osjetnik vanjske temperature
  if (Math.abs(s.teSensor - s.te) > 4) {
    out.push({
      id: 'A07', code: 'A07', level: 'warn', title: 'Vanjski osjetnik odstupa od meteo podataka',
      where: 'Regulator podstanice', value: `osjetnik ${f1(s.teSensor)} °C · meteo ${f1(s.te)} °C`,
      causes: ['Osjetnik izložen suncu ili toplom zraku iz zgrade', 'Neispravan / pomjeren osjetnik', 'Greška u ožičenju'],
      confidence: 0.78, target: { kind: 'substation' },
    });
  }
  // A02 visok povrat / mali ΔT
  const dT = s.tSup - s.tRet;
  if (s.P > 5000 && (s.tRet > s.tRetExpected + 6 || dT < 9)) {
    out.push({
      id: 'A02', code: 'A02', level: 'warn', title: 'Visok povrat – mala razlika temperatura',
      where: 'Sekundar zgrade', value: `povrat ${f1(s.tRet)} °C · ΔT ${f1(dT)} K`,
      causes: ['Termostatski ventili nisu ugrađeni ili su blokirani', 'Hidraulički disbalans (prevelik protok kroz niže etaže)', 'Previsoka kriva grijanja za trenutne uslove'],
      confidence: !inp.trv ? 0.8 : !inp.balanced ? 0.6 : 0.4, target: { kind: 'substation' },
    });
  }
  // A10 pumpa
  if (s.dpPump < 0.75 * s.dpPumpDesign) {
    out.push({
      id: 'A10', code: 'A10', level: 'warn', title: 'Nizak diferencijalni pritisak pumpe',
      where: 'Cirkulaciona pumpa', value: `${f1(s.dpPump / 1000)} kPa (projekt ${f1(s.dpPumpDesign / 1000)} kPa)`,
      causes: ['Istrošeno radno kolo / degradirana pumpa', 'Zaprljan filter (hvatač nečistoće)', 'Pogrešno podešen režim pumpe'],
      confidence: F.pumpWeak ? 0.75 : 0.45, target: { kind: 'substation' },
    });
  }
  // A09 vertikala bez protoka
  s.riserFlow.forEach((m, r) => {
    if (m < 0.1 * s.riserDesign[r]) {
      out.push({
        id: `A09-${r}`, code: 'A09', level: 'crit', title: `Nema protoka na vertikali ${'ABCD'[r]}`,
        where: `Vertikala ${'ABCD'[r]} (5 stanova)`, value: `${(m * 3.6).toFixed(2)} m³/h`,
        causes: ['Zatvoren zaporni ventil na dnu vertikale', 'Začepljenje (mulj, kamenac)', 'Zrak u vrhu vertikale'],
        confidence: 0.85, target: { kind: 'riser', r },
      });
    }
  });
  // stanovi
  let minR = Infinity, maxR = 0;
  s.apts.forEach((a) => {
    if (a.ti < 19) {
      out.push({
        id: `A03-${a.id}`, code: 'A03', level: a.ti < 17 ? 'crit' : 'warn', title: 'Pothlađen stan',
        where: `Stan ${a.id.slice(1)}`, value: `${f1(a.ti)} °C`,
        causes: ['Nedovoljan protok kroz granu stana', 'Prenizak polaz za vanjske uslove', 'Zrak u radijatorima'],
        confidence: 0.7, target: { kind: 'apt', id: a.id },
      });
    } else if (a.ti > 24) {
      out.push({
        id: `A04-${a.id}`, code: 'A04', level: 'warn', title: 'Pregrijan stan',
        where: `Stan ${a.id.slice(1)}`, value: `${f1(a.ti)} °C`,
        causes: ['Nema termostatskih ventila', 'Konstantan / previsok polaz', 'Prevelik protok (disbalans)'],
        confidence: 0.75, target: { kind: 'apt', id: a.id },
      });
    }
    if (!a.throttled && a.mAvail > 0) {
      const r = a.mAvail / a.mDes;
      minR = Math.min(minR, r); maxR = Math.max(maxR, r);
    }
  });
  // A05 hladan radijator
  MODEL.radiators.forEach((rd, i) => {
    const st = s.rads[i];
    const apt = s.apts.find((a) => a.id === rd.aptId)!;
    if (apt.mAvail > 0.2 * apt.mDes && st.flowRatio < 0.12 && apt.valve > 0.3) {
      out.push({
        id: `A05-${i}`, code: 'A05', level: 'crit', title: 'Hladan radijator',
        where: `${rd.id}`, value: `protok ${(st.flowRatio * 100).toFixed(0)} % projektnog`,
        causes: ['Zračni čep u radijatoru', 'Zatvoren ili blokiran ventil radijatora', 'Začepljen priključak'],
        confidence: 0.8, target: { kind: 'rad', idx: i },
      });
    }
  });
  // A06 disbalans
  if (maxR > 0 && maxR / Math.max(minR, 1e-3) > 1.35) {
    out.push({
      id: 'A06', code: 'A06', level: 'warn', title: 'Hidraulički disbalans',
      where: 'Mreža zgrade', value: `odnos protoka ${(maxR / minR).toFixed(2)} : 1`,
      causes: ['Balansni ventili nisu podešeni', 'Predpodešenje termostatskih ventila otvoreno', 'Naknadne izmjene instalacije'],
      confidence: inp.balanced ? 0.4 : 0.8, target: null,
    });
  }
  // A11 potrošnja iznad očekivane
  if (s.Pexpected > 5000 && s.P > 1.2 * s.Pexpected) {
    out.push({
      id: 'A11', code: 'A11', level: 'warn', title: 'Potrošnja veća od potrebne',
      where: 'Zgrada', value: `${f1(s.P / 1000)} kW vs potreba ${f1(s.Pexpected / 1000)} kW`,
      causes: ['Pregrijavanje stanova (energija se gubi kroz otvorene prozore)', 'Kriva grijanja previsoka', 'Nema lokalne regulacije'],
      confidence: 0.7, target: null,
    });
  }
  // A08 komunikacija
  if (F.commLoss) {
    out.push({
      id: 'A08', code: 'A08', level: 'info', title: 'Gubitak komunikacije s mjeračem',
      where: 'Kamstrup MULTICAL 403 (M-Bus)', value: 'posljednje očitanje prije 47 min',
      causes: ['Prekid M-Bus linije', 'Kvar komunikacijskog modula', 'Napajanje koncentratora'],
      confidence: 0.9, target: { kind: 'substation' },
    });
  }
  const rank = { crit: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
