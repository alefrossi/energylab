// Dijagnostika zasnovana na modelu. Ispravan sistem (isti ulazi, bez kvara) daje očekivane vrijednosti;
// razlika mjerenja i očekivanja je residual. Svaki mogući uzrok se odsimulira i poredi s uzorkom residuala.
// Algoritam NE čita koji je kvar ubačen: koristi samo vrijednosti koje bi dali senzori, sa šumom.
import { MODEL } from './building';
import type { Target } from './alarms';
import { Faults, NO_FAULTS, SimInputs, SimState, simulateHour } from './simulate';

export interface Deviation { id: string; name: string; unit: string; meas: number; ref: number; z: number; target: Target }
export interface Cause { id: string; title: string; fit: number; check: string; target: Target }
export interface Diagnosis { deviations: Deviation[]; causes: Cause[]; explained: boolean; channels: number; missing: boolean }

interface Channel { id: string; name: string; unit: string; sigma: number; get: (s: SimState) => number; target: Target; meter?: boolean }
const SUB: Target = { kind: 'substation' };
// sigma = nesigurnost senzora i modela zajedno
const CH: Channel[] = [
  { id: 'tSup', name: 'Polaz zgrade', unit: '°C', sigma: 0.6, get: (s) => s.tSup, target: SUB },
  { id: 'tRet', name: 'Povrat zgrade', unit: '°C', sigma: 0.9, get: (s) => s.tRet, target: SUB },
  { id: 'tPrimRet', name: 'Povrat primara', unit: '°C', sigma: 0.9, get: (s) => s.tPrimRet, target: SUB, meter: true },
  { id: 'mPrim', name: 'Protok primara', unit: 'm³/h', sigma: 0.08, get: (s) => s.mPrim * 3.6, target: SUB, meter: true },
  { id: 'V', name: 'Protok zgrade', unit: 'm³/h', sigma: 0.12, get: (s) => s.V, target: SUB },
  { id: 'dp', name: 'Razlika pritiska pumpe', unit: 'kPa', sigma: 0.8, get: (s) => s.dpPump / 1000, target: SUB },
  { id: 'te', name: 'Vanjski osjetnik (prema meteo podatku)', unit: '°C', sigma: 1.2, get: (s) => s.teSensor, target: SUB },
  ...[0, 1, 2, 3].map((r): Channel => ({ id: `r${r}`, name: `Protok vertikale ${'ABCD'[r]}`, unit: 'm³/h', sigma: 0.05, get: (s) => s.riserFlow[r] * 3.6, target: { kind: 'riser', r } })),
  ...MODEL.apartments.map((a, i): Channel => ({ id: a.id, name: `Temperatura stana ${a.num}`, unit: '°C', sigma: 0.5, get: (s) => s.apts[i].ti, target: { kind: 'apt', id: a.id } })),
  ...MODEL.radiators.map((r, i): Channel => ({ id: r.id, name: `Površina radijatora ${r.id}`, unit: '°C', sigma: 3, get: (s) => s.rads[i].tMean, target: { kind: 'rad', idx: i } })),
];

/** ponovljiv šum mjerenja u rasponu ±1 */
const noise = (i: number, hour: number) => { const x = Math.sin(i * 127.1 + Math.round(hour * 4) * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const LIMIT = 3;

export function diagnose(inp: SimInputs, hour: number): Diagnosis {
  const missing = inp.faults.commLoss;
  const ch = missing ? CH.filter((c) => !c.meter) : CH;
  const real = simulateHour(inp, hour), ref = simulateHour({ ...inp, faults: NO_FAULTS }, hour);
  const meas = ch.map((c, i) => c.get(real) + noise(i, hour) * c.sigma * 0.5);
  const r0 = ch.map((c) => c.get(ref));
  const z = ch.map((c, i) => (meas[i] - r0[i]) / c.sigma);
  const deviations = ch.map((c, i) => ({ id: c.id, name: c.name, unit: c.unit, meas: meas[i], ref: r0[i], z: z[i], target: c.target }))
    .filter((d) => Math.abs(d.z) > LIMIT).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  if (!deviations.length) return { deviations, causes: [], explained: true, channels: ch.length, missing };

  const zOf = (id: string) => ch.findIndex((c) => c.id === id);
  const hyp: (Omit<Cause, 'fit'> & { f: Partial<Faults> })[] = [
    { id: 'hx', title: 'Zaprljan izmjenjivač toplote', check: 'Izmjeriti sve četiri temperature i pad pritiska na izmjenjivaču, pa odlučiti o ispiranju.', target: SUB, f: { hxFouling: true } },
    { id: 'pump', title: 'Pumpa ne daje pritisak po karakteristici', check: 'Očitati pritisak prije i poslije pumpe, provjeriti smjer vrtnje i očistiti hvatač nečistoće.', target: SUB, f: { pumpWeak: true } },
    ...[0, 1, 2, 3].map((r) => ({ id: `riser${r}`, title: `Vertikala ${'ABCD'[r]} zatvorena ili začepljena`, check: 'Provjeriti položaj zapornog ventila na dnu vertikale i odzračiti vrh.', target: { kind: 'riser', r } as Target, f: { closedRiser: r } })),
  ];
  const dTe = meas[zOf('te')] - real.te;
  if (Math.abs(dTe) > 2) hyp.push({ id: 'sensor', title: `Vanjski osjetnik pokazuje ${dTe > 0 ? 'previše' : 'premalo'}`, check: 'Uporediti osjetnik s etalonskim termometrom u sjeni i provjeriti mjesto ugradnje.', target: SUB, f: { sensorOffset: dTe } });
  // zrak: kandidati su samo radijatori koji su osjetno hladniji nego što bi trebali biti
  const cold = MODEL.radiators.map((r) => ({ r, d: z[zOf(r.id)] })).filter((x) => x.d < -LIMIT).sort((a, b) => a.d - b.d).slice(0, 3);
  for (const { r } of cold) hyp.push({ id: `air-${r.id}`, title: `Zrak ili zatvoren ventil na radijatoru ${r.id}`, check: 'Odzračiti radijator i provjeriti hod igle termostatskog ventila.', target: { kind: 'rad', idx: r.idx }, f: { airlockRad: r.idx } });

  const zz = z.reduce((s, v) => s + v * v, 0);
  const causes = hyp.map(({ f, ...h }) => {
    const s = simulateHour({ ...inp, faults: { ...NO_FAULTS, ...f } }, hour);
    const rh = ch.map((c, i) => (c.get(s) - r0[i]) / c.sigma);
    const hh = rh.reduce((a, v) => a + v * v, 0), zh = rh.reduce((a, v, i) => a + v * z[i], 0);
    // jačina kvara nije poznata, pa se uzorak skalira (0,3 … 1,5)
    const k = hh > 1e-9 ? Math.min(1.5, Math.max(0.3, zh / hh)) : 0;
    const rest = z.reduce((a, v, i) => a + (v - k * rh[i]) ** 2, 0);
    return { ...h, fit: Math.max(0, 1 - rest / zz) };
  }).filter((c) => c.fit > 0.1).sort((a, b) => b.fit - a.fit).slice(0, 4);
  return { deviations, causes, explained: (causes[0]?.fit ?? 0) > 0.7, channels: ch.length, missing };
}
