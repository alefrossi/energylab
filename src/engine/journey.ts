// "Putovanje toplote": 8 koraka od mreže Toplana do gubitka kroz omotač.
// Svi brojevi dolaze iz trenutnog stanja simulacije. Gubici samih cijevi nisu modelovani.
import { PipeSeg } from './building';
import { SimState } from './simulate';

export interface JourneyStep {
  title: string;
  text: (s: SimState) => string;
  value: (s: SimState) => { v: string; u: string; k: string };
  cam: { p: [number, number, number]; t: [number, number, number] } | 'fit';
  seg: (g: PipeSeg) => boolean;
  mode: 'instalacija' | 'rendgen' | 'termalna';
}
const n1 = (v: number) => v.toFixed(1).replace('.', ',');
const kW = (w: number) => n1(w / 1000);

export const JOURNEY: JourneyStep[] = [
  {
    title: 'Topla voda stiže iz mreže Toplana', mode: 'instalacija', seg: (g) => g.kind === 'primS', cam: { p: [8, 1.6, -17], t: [0, -1.4, -6.5] },
    text: (s) => `Primarni polaz dolazi ukopanim cjevovodom sa ${n1(s.tPrim)} °C i protokom ${(s.mPrim * 3.6).toFixed(2).replace('.', ',')} m³/h.`,
    value: (s) => ({ k: 'Preuzeto iz mreže', v: kW(s.P), u: 'kW' }),
  },
  {
    title: 'Ulaz u podstanicu', mode: 'instalacija', seg: (g) => g.role === 'primar', cam: { p: [5.2, 0.4, -7.4], t: [0, -1.9, -3] },
    text: (s) => `Mjerač toplote bilježi protok i obje temperature. Voda mreže se vraća Toplanama sa ${n1(s.tPrimRet)} °C.`,
    value: (s) => ({ k: 'Razlika temperatura primara', v: n1(s.tPrim - s.tPrimRet), u: 'K' }),
  },
  {
    title: 'Izmjenjivač predaje toplotu zgradi', mode: 'instalacija', seg: (g) => g.role === 'primar' || g.role === 'glavni', cam: { p: [3.4, -0.4, 1.6], t: [-0.1, -1.7, -2.9] },
    text: (s) => `Dva kruga se ne miješaju. Sekundar se zagrijava sa ${n1(s.tRet)} na ${n1(s.tSup)} °C, a pumpa ga pokreće protokom ${n1(s.V)} m³/h.`,
    value: (s) => ({ k: 'Predato sekundaru', v: kW(s.P), u: 'kW' }),
  },
  {
    title: 'Vertikale nose toplotu kroz spratove', mode: 'instalacija', seg: (g) => g.kind === 'supply' && ['glavni', 'razvod', 'vertikala'].includes(g.role), cam: 'fit',
    text: (s) => `Četiri vertikale dijele protok: A ${n1(s.riserFlow[0] * 3.6)}, B ${n1(s.riserFlow[1] * 3.6)}, C ${n1(s.riserFlow[2] * 3.6)} i D ${n1(s.riserFlow[3] * 3.6)} m³/h.`,
    value: (s) => ({ k: 'Ukupan protok', v: n1(s.V), u: 'm³/h' }),
  },
  {
    title: 'Etažni razvod ulazi u stanove', mode: 'instalacija', seg: (g) => g.kind === 'supply' && g.floor === 2, cam: { p: [17, 17, 19], t: [2, 7, 1] },
    text: (s) => { const q = s.apts.map((a) => a.q); return `Na svakom spratu razvod snabdijeva četiri stana. Stan dobija između ${kW(Math.min(...q))} i ${kW(Math.max(...q))} kW.`; },
    value: (s) => ({ k: 'Prosjek po stanu', v: kW(s.P / 20), u: 'kW' }),
  },
  {
    title: 'Radijatori zagrijavaju prostorije', mode: 'instalacija', seg: (g) => g.floor === 2 && g.role === 'prikljucak', cam: { p: [8.3, 7.9, 2.1], t: [9.0, 6.65, 5.6] },
    text: (s) => `80 radijatora predaje toplotu zraku. Prosječna temperatura stanova je ${n1(s.apts.reduce((x, a) => x + a.ti, 0) / 20)} °C.`,
    value: (s) => ({ k: 'Prosjek po radijatoru', v: String(Math.round(s.P / 80)), u: 'W' }),
  },
  {
    title: 'Toplota napušta zgradu kroz omotač', mode: 'termalna', seg: () => false, cam: 'fit',
    text: (s) => { const t = Object.entries(s.apts.reduce((m, a) => { for (const [k, v] of Object.entries(a.parts)) m[k] = (m[k] ?? 0) + v * (a.ti - s.te); return m; }, {} as Record<string, number>)); const L = t.reduce((x, y) => x + y[1], 0); const g = (k: string) => Math.round((100 * (t.find((x) => x[0] === k)?.[1] ?? 0)) / L); return `Najviše kroz zidove (${g('zidovi')} %), ventilaciju (${g('ventilacija')} %) i prozore (${g('prozori')} %). Razliku do snage grijanja pokrivaju sunce i unutrašnji dobici.`; },
    value: (s) => ({ k: 'Ukupni gubici', v: kW(s.apts.reduce((x, a) => x + a.H * (a.ti - s.te), 0)), u: 'kW' }),
  },
  {
    title: 'Ohlađena voda se vraća', mode: 'instalacija', seg: (g) => g.kind === 'return', cam: 'fit',
    text: (s) => `Povrat stiže u podstanicu sa ${n1(s.tRet)} °C i krug počinje ponovo. Što je povrat hladniji, mreža Toplana radi efikasnije.`,
    value: (s) => ({ k: 'Ohlađeno za', v: n1(s.tSup - s.tRet), u: 'K' }),
  },
];
