// Jedini popis komandi nad modelom. Iz njega rade plutajuća traka, prečice i pretraga (Ctrl+K).
import { MODEL } from '../engine/building';
import type { Selection } from '../engine/assistant';
import { CamKind, NO_GAPS, PipeColor, ThermalKind, ViewMode, useSim } from '../store/useSim';
import type { Act } from './describe';
import type { IconName } from './icons';

type State = ReturnType<typeof useSim.getState>;
export interface Cmd { id: string; icon: IconName; name: string; hint: string; key?: string; on?: boolean; disabled?: boolean; words?: string; run: () => void }
/** alat se uključuje i isključuje; meni samo otvara opcije */
export interface Group extends Cmd { tool?: boolean; items: Cmd[] }

export const LENSES: { v: ViewMode; name: string; hint: string; words?: string }[] = [
  { v: 'puni', name: 'Puni', hint: 'Stvarni materijali fasade.', words: 'arhitektura solid' }, { v: 'rendgen', name: 'Rendgen', hint: 'Proziran omotač, vide se instalacije.', words: 'xray transparent' },
  { v: 'zicani', name: 'Žičani', hint: 'Samo ivice zgrade.', words: 'wireframe' }, { v: 'instalacija', name: 'Instalacija', hint: 'Cijevi i radijatori u prvom planu.' }, { v: 'termalna', name: 'Termalni', hint: 'Boje po temperaturi i gubicima.', words: 'toplota' },
];
const PIPES: { v: PipeColor; icon: IconName; name: string; hint: string }[] = [
  { v: 'vod', icon: 'vod', name: 'Polaz i povrat', hint: 'Topla voda narandžasto, ohlađena plavo.' }, { v: 'temp', icon: 'temp', name: 'Temperatura vode', hint: 'Boja cijevi po temperaturi.' },
  { v: 'brzina', icon: 'brzina', name: 'Brzina vode', hint: 'Boja cijevi po brzini.' }, { v: 'pad', icon: 'pad', name: 'Pad pritiska', hint: 'Gdje mreža troši najviše pritiska.' },
];
const THERMAL: { v: ThermalKind; name: string; hint: string }[] = [
  { v: 'povrsina', name: 'Vanjska površina', hint: 'Temperatura fasade, kao na termoviziji.' }, { v: 'gubici', name: 'Gubici toplote', hint: 'Koliko toplote izlazi kroz svaki dio.' },
  { v: 'unutra', name: 'Temperature prostorija', hint: 'Toplotna mapa po sobama.' }, { v: 'izolacija', name: 'Izolacija', hint: 'Gdje je omotač slab.' },
];
const CAMS: [CamKind, IconName, string, string, string?][] = [
  ['home', 'home', 'Uklopi zgradu', 'Vrati početni pogled.'], ['south', 'jug', 'Sprijeda, jug', 'Pogled na južnu fasadu.'], ['north', 'sjever', 'Straga, sjever', 'Pogled na sjevernu fasadu.'],
  ['east', 'istok', 'Istok', 'Pogled s istočne strane.'], ['west', 'zapad', 'Zapad', 'Pogled sa zapadne strane.'], ['top', 'odozgo', 'Odozgo', 'Pogled na krov.'],
  ['selection', 'cilj', 'Na odabrani dio', 'Približi označeno u modelu.'], ['back', 'nazad', 'Prethodni kadar', 'Vrati pogled unazad.', 'Backspace'],
];

const aptOf = (sel: Selection) => (sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : sel?.kind === 'rad' || sel?.kind === 'trv' ? MODEL.radiators[sel.idx].aptId : null);

export function commandGroups(st: State): Group[] {
  const S = useSim.getState, v = st.view, sec = v.section, apart = v.gaps.some((g) => g > 0);
  const menu = (id: string) => () => S().ui({ dock: S().dock === id ? null : id });
  const setSec = (p: Partial<typeof sec>) => S().setView({ section: { ...S().view.section, ...p } });
  const axis = (a: 'x' | 'y' | 'z') => () => setSec({ on: true, axis: a, pos: a === 'y' ? 7.4 : a === 'x' ? 5 : 2.2, flip: false });
  const apt = aptOf(st.sel);
  const through = () => { const a = MODEL.aptById[apt!]; setSec({ on: true, pos: sec.axis === 'x' ? a.center[0] : sec.axis === 'y' ? a.floor * 3 + 1.6 : a.center[2], flip: sec.axis === 'x' ? a.sx < 0 : sec.axis === 'z' ? a.sz < 0 : false }); S().setView({ floor: null }); };
  return [
    { id: 'voda', icon: 'voda', name: 'Voda u cijevima', hint: 'Tok i boje mreže grijanja.', key: 'C', on: v.mode === 'instalacija' && v.pipeColor !== 'vod', run: menu('voda'), items: [
      { id: 'tok', icon: 'tok', name: 'Kretanje vode', hint: 'Prikaži ili zaustavi tok u cijevima.', on: v.flow, run: () => S().setView({ flow: !S().view.flow }) },
      ...PIPES.map((p): Cmd => ({ id: p.v, icon: p.icon, name: p.name, hint: p.hint, words: 'cijevi boja', on: v.mode === 'instalacija' && v.pipeColor === p.v, run: () => S().setView({ mode: 'instalacija', pipeColor: p.v }) })),
    ] },
    { id: 'prikaz', icon: 'prikaz', name: 'Način prikaza', hint: 'Kako se crta zgrada.', key: 'V', run: menu('prikaz'), items: LENSES.map((l) => ({ id: l.v, icon: l.v === 'termalna' ? 'temp' : l.v, name: l.name, hint: l.hint, words: `prikaz ${l.words ?? ''}`, on: v.mode === l.v, run: () => S().setView({ mode: l.v }) })) },
    { id: 'rez', icon: 'rez', name: 'Presjek', hint: 'Prikaži unutrašnju strukturu zgrade.', key: 'R', words: 'rez', tool: true, on: sec.on, run: () => setSec({ on: !S().view.section.on }), items: [
      { id: 'z', icon: 'uzduzno', name: 'Uzdužni presjek', hint: 'Rez duž zgrade.', words: 'rez vertikalni', on: sec.on && sec.axis === 'z', run: axis('z') },
      { id: 'x', icon: 'poprecno', name: 'Poprečni presjek', hint: 'Rez preko zgrade.', words: 'rez vertikalni', on: sec.on && sec.axis === 'x', run: axis('x') },
      { id: 'y', icon: 'vodoravno', name: 'Vodoravni presjek', hint: 'Tlocrt na odabranoj visini.', words: 'rez horizontalni', on: sec.on && sec.axis === 'y', run: axis('y') },
      { id: 'flip', icon: 'okreni', name: 'Okreni stranu', hint: 'Prikaži drugu polovinu zgrade.', on: sec.flip, disabled: !sec.on, run: () => setSec({ flip: !S().view.section.flip }) },
      { id: 'pipes', icon: 'cijevi', name: 'Ostavi cijele cijevi', hint: 'Rez ne siječe instalacije.', on: sec.pipes, disabled: !sec.on, run: () => setSec({ pipes: !S().view.section.pipes }) },
      ...(apt ? [{ id: 'through', icon: 'cilj', name: `Kroz stan ${+apt.slice(1)}`, hint: 'Postavi rez kroz odabrani stan.', run: through } as Cmd] : []),
    ] },
    { id: 'razdvoji', icon: 'razdvoji', name: 'Razdvojeni prikaz', hint: 'Podigni spratove jedan iznad drugog.', key: 'E', words: 'razdvoji exploded', tool: true, on: apart, run: () => S().setView({ gaps: S().view.gaps.some((g) => g > 0) ? NO_GAPS : NO_GAPS.map(() => 2.6), floor: null }), items: [] },
    { id: 'energija', icon: 'temp', name: 'Energetska analiza', hint: 'Toplotni tokovi, gubici i temperature.', key: 'T', on: v.mode === 'termalna', run: menu('energija'), items: [
      ...THERMAL.map((t): Cmd => ({ id: t.v, icon: t.v === 'unutra' ? 'prostorije' : t.v, name: t.name, hint: t.hint, words: 'toplota termalna', on: v.mode === 'termalna' && v.thermal === t.v, run: () => S().setView({ mode: 'termalna', thermal: t.v }) })),
      ...(st.variant !== 'base' ? [{ id: 'prije', icon: 'prije', name: 'Stanje prije sanacije', hint: 'Uporedi varijantu s postojećim stanjem.', on: v.before, run: () => S().setView({ before: !S().view.before }) } as Cmd] : []),
      { id: 'put', icon: 'put', name: 'Put toplote', hint: 'Prati toplotu od mreže do stana.', words: 'putovanje', run: () => { S().ui({ dock: null }); S().setJourney(0); } },
    ] },
    { id: 'pogled', icon: 'pogled', name: 'Pogled', hint: 'Uklopi zgradu ili izaberi stranu.', key: 'H', words: 'kamera', run: menu('pogled'), items: CAMS.map(([k, icon, name, hint, key]) => ({ id: k, icon, name, hint, key, words: 'pogled kamera', disabled: k === 'selection' && !st.sel, run: () => S().camera(k) })) },
  ];
}

/** radnja nad odabranim dijelom */
export function runAct(a: Act) {
  const S = useSim.getState, g = a.go;
  if (g.faults) S().setFaults(g.faults);
  if (g.sel) S().select(g.sel);
  if (g.lab) S().setLab(g.lab);
  if (g.tab) S().ui({ netTab: g.tab });
  if (g.space && (S().space !== g.space || !S().drawer)) S().setSpace(g.space);
  if (g.view) S().setView(g.view);
}
