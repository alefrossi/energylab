import { create } from 'zustand';
import { defaultInputs } from '../engine/defaults';
import { DaySummary, Faults, SimInputs, SimState, simulateDay, simulateHour } from '../engine/simulate';
import { Alarm, detectAlarms } from '../engine/alarms';
import { Insight, Selection, buildInsights } from '../engine/assistant';
import { Economics, economics } from '../engine/annual';
import { MODEL } from '../engine/building';
import { Side } from '../engine/rooms';
import { JOURNEY } from '../engine/journey';
import type { Assembly, ElementKey } from '../engine/envelope';
import type { WindowSpec } from '../engine/windows';
import { cameraApi } from '../scene/cameraApi';

/** Prikaz (šta vidim). Rez i razdvajanje su zasebni alati koji rade u svakom prikazu. */
export type ViewMode = 'puni' | 'rendgen' | 'zicani' | 'instalacija' | 'termalna';
export type Space = 'zgrada' | 'mreza' | 'toplota' | 'simulacija' | 'dijagnostika' | 'ekonomija' | 'nadzor';
/** Varijanta sanacije: mjere na omotaču. Pogonski uslovi su zajednički, pa je poređenje pošteno. */
export interface Variant { id: string; name: string; envelope: Record<ElementKey, Assembly>; win: WindowSpec }
export type NetTab = 'protoci' | 'balans' | 'podstanica';
export interface SavedView { name: string; pose: Pose; view: ViewState }
export type Pose = { p: [number, number, number]; t: [number, number, number] };
export type CamKind = 'home' | 'top' | 'south' | 'north' | 'east' | 'west' | 'selection' | 'floor' | 'side' | 'pose' | 'back';
export type CamCmd = { kind: CamKind; nonce: number; pose?: Pose; side?: Side };
export type ThermalKind = 'povrsina' | 'gubici' | 'unutra' | 'izolacija';
export type PipeColor = 'vod' | 'temp' | 'brzina' | 'pad';
export type Highlight = { kind: 'side'; side: Side } | { kind: 'roof' } | { kind: 'windows' } | { kind: 'walls' } | null;
export const NO_GAPS = [0, 0, 0, 0, 0];

export interface ViewState {
  mode: ViewMode;
  cut: number; // 0..1 visina reza (1 = bez reza)
  floor: number | null; // izolovana etaža (-1 = podrum)
  flow: boolean;
  flowSpeed: number;
  before: boolean; // prikaz originalnog stanja omotača (prije sanacije)
  thermal: ThermalKind;
  gaps: number[]; // razmaci između spratova (m)
  section: { on: boolean; axis: 'x' | 'y' | 'z'; pos: number; flip: boolean; pipes: boolean }; // pomična ravan
  pipeColor: PipeColor;
}

/** Ishod provjere na terenu. Program sam nikad ne upisuje potvrđen kvar. */
export type Checks = Record<string, { status: 'potvrdjen' | 'odbacen'; title: string; at: string }>;

export interface ProjectFile { format: 'energylab'; version: 1; inputs: SimInputs; hour: number; variants: Variant[]; variant: string; savedViews: SavedView[]; checks?: Checks }

interface SimStore {
  inputs: SimInputs;
  base: SimInputs;
  hour: number;
  playing: boolean;
  rate: number; // simuliranih sati po sekundi
  view: ViewState;
  sel: Selection;
  hover: string | null;
  space: Space;
  drawer: boolean; // alati radnog prostora
  uiHidden: boolean;
  timeline: boolean; // proširena vremenska traka
  palette: boolean;
  inspMin: boolean;
  dock: string | null; // otvoren meni plutajuće trake
  netTab: NetTab;
  pins: Exclude<Selection, null>[];
  finding: string | null;
  variants: Variant[];
  variant: string; // 'base' = postojeće stanje
  savedViews: SavedView[];
  checks: Checks;
  dirty: boolean;
  cam: CamCmd;
  cur: SimState;
  alarms: Alarm[];
  day: DaySummary | null;
  dayAlt: DaySummary | null;
  insights: Insight[];
  econ: Economics;
  busy: boolean;
  lab: 'wall' | 'pipe' | 'hx' | null;
  highlight: Highlight;
  journey: { step: number; playing: boolean } | null;

  setInputs: (p: Partial<SimInputs>) => void;
  setFaults: (p: Partial<Faults>) => void;
  resetInputs: () => void;
  setHour: (h: number) => void;
  setPlaying: (b: boolean) => void;
  setRate: (r: number) => void;
  setView: (p: Partial<ViewState>) => void;
  select: (s: Selection, focus?: boolean) => void;
  setHover: (h: string | null) => void;
  setSpace: (s: Space) => void;
  ui: (p: Partial<Pick<SimStore, 'drawer' | 'uiHidden' | 'timeline' | 'palette' | 'inspMin' | 'dirty' | 'dock' | 'netTab'>>) => void;
  togglePin: (s: Exclude<Selection, null>) => void;
  openFinding: (id: string | null) => void;
  setVariant: (id: string) => void;
  addVariant: () => void;
  applyPackage: (name: string, p: Partial<SimInputs>) => void;
  setCheck: (id: string, title: string, status: 'potvrdjen' | 'odbacen' | null) => void;
  editVariant: (id: string, name: string | null) => void;
  saveView: (name: string) => void;
  openView: (v: SavedView) => void;
  dropView: (name: string) => void;
  loadProject: (p: ProjectFile) => void;
  camera: (k: CamKind) => void;
  goFloor: (f: number | null) => void;
  up: () => void;
  setLab: (l: 'wall' | 'pipe' | 'hx' | null) => void;
  setHighlight: (h: Highlight) => void;
  setJourney: (step: number | null, playing?: boolean) => void;
}

const init = defaultInputs();
const initHour = 8;
let saved: ViewState | null = null; // prikaz prije "putovanja toplote"
let timer: ReturnType<typeof setTimeout> | null = null;

export const useSim = create<SimStore>((set, get) => {
  const effective = (inp: SimInputs, before: boolean): SimInputs =>
    before ? { ...inp, envelope: get().base.envelope, win: get().base.win } : inp;

  const recomputeNow = (inp: SimInputs, hour: number) => {
    const cur = simulateHour(inp, hour);
    const alarms = detectAlarms(cur, inp);
    return { cur, alarms };
  };

  const scheduleHeavy = (delay = 140) => {
    if (timer) clearTimeout(timer);
    set({ busy: true });
    timer = setTimeout(() => {
      const st = get();
      const inp = effective(st.inputs, st.view.before);
      const day = simulateDay(inp);
      const dayAlt = simulateDay({ ...inp, mode: inp.mode === 'kompenzacija' ? 'konstantno' : 'kompenzacija' });
      const insights = buildInsights({ s: st.cur, inp, day, dayAlt, alarms: st.alarms });
      set({ day, dayAlt, insights, busy: false });
    }, delay);
  };

  const first = recomputeNow(init, initHour);
  setTimeout(() => scheduleHeavy(0), 50);

  const apply = (inputs: SimInputs, extra: Partial<SimStore> = {}) => {
    const st = get();
    const before = extra.view?.before ?? st.view.before;
    const eff = before ? { ...inputs, envelope: st.base.envelope, win: st.base.win } : inputs;
    const r = recomputeNow(eff, extra.hour ?? st.hour);
    set({ inputs, ...extra, ...r, econ: economics(eff, st.base) });
    scheduleHeavy();
  };

  return {
    inputs: init,
    base: defaultInputs(),
    hour: initHour,
    playing: false,
    rate: 1.5,
    view: { mode: 'rendgen', cut: 1, floor: null, flow: true, flowSpeed: 3, before: false,
      thermal: 'povrsina', gaps: NO_GAPS, section: { on: false, axis: 'z', pos: 2.2, flip: false, pipes: true }, pipeColor: 'vod' },
    lab: null,
    highlight: null,
    journey: null,
    sel: null,
    hover: null,
    space: 'zgrada',
    drawer: false,
    uiHidden: false,
    timeline: false,
    palette: false,
    inspMin: false,
    dock: null,
    netTab: 'protoci',
    pins: [],
    finding: null,
    variants: [],
    variant: 'base',
    savedViews: [],
    checks: {},
    dirty: false,
    cam: { kind: 'home', nonce: 0 },
    cur: first.cur,
    alarms: first.alarms,
    day: null,
    dayAlt: null,
    insights: [],
    econ: economics(init, defaultInputs()),
    busy: true,

    setInputs: (p) => {
      const st = get();
      const inputs = { ...st.inputs, ...p };
      const extra: Partial<SimStore> = { dirty: true };
      if (p.envelope || p.win) {
        // postojeće stanje se ne mijenja: prva izmjena omotača otvara novu varijantu
        const m = { envelope: inputs.envelope, win: inputs.win };
        if (st.variant === 'base') {
          const n = Math.max(0, ...st.variants.map((v) => +(v.id.slice(1)))) + 1;
          extra.variants = [...st.variants, { id: `v${n}`, name: `Varijanta ${n}`, ...m }];
          extra.variant = `v${n}`;
        } else extra.variants = st.variants.map((v) => (v.id === st.variant ? { ...v, ...m } : v));
        if (st.view.before) extra.view = { ...st.view, before: false };
      }
      apply(inputs, extra);
    },
    setFaults: (p) => apply({ ...get().inputs, faults: { ...get().inputs.faults, ...p } }),
    resetInputs: () => apply(defaultInputs(), { variant: 'base', dirty: true }),
    setHour: (h) => {
      const hour = ((h % 24) + 24) % 24;
      const st = get();
      const r = recomputeNow(effective(st.inputs, st.view.before), hour);
      set({ hour, ...r });
      if (!st.playing) scheduleHeavy(220);
    },
    setPlaying: (b) => { set({ playing: b }); if (!b) scheduleHeavy(50); },
    setRate: (r) => set({ rate: r }),
    setView: (p) => {
      const st = get();
      const view = { ...st.view, ...p };
      if (p.mode) set({ hover: null });
      if (p.before !== undefined && p.before !== st.view.before) apply(st.inputs, { view });
      else set({ view });
      if (p.floor !== undefined && p.floor !== st.view.floor) set({ cam: { kind: 'floor', nonce: get().cam.nonce + 1 } });
    },
    select: (s, focus = true) => {
      const st = get();
      const view = { ...st.view };
      // izbor u zgradi otvara odgovarajuću etažu (zgrada → sprat → stan → prostorija → radijator)
      const apt = !s ? null : s.kind === 'apt' ? s.id : s.kind === 'room' ? s.apt : s.kind === 'rad' || s.kind === 'trv' ? MODEL.radiators[s.idx].aptId : s.kind === 'seg' ? MODEL.segs[s.idx].aptId ?? null : null;
      if (apt) view.floor = MODEL.aptById[apt].floor;
      else if (s?.kind === 'seg' || s?.kind === 'substation' || s?.kind === 'pump' || s?.kind === 'rvalve' || s?.kind === 'envelope' || s?.kind === 'windows') view.floor = null;
      if (focus && s && view.mode === 'puni' && (s.kind !== 'envelope' && s.kind !== 'windows')) view.mode = 'rendgen';
      // odabrani dio mora biti vidljiv: teren i termalna koža bi ga inače sakrili
      if (s && view.mode === 'termalna') {
        if (s.kind === 'seg' || s.kind === 'substation' || s.kind === 'pump' || s.kind === 'rvalve') view.mode = 'instalacija';
        else if (apt) view.thermal = 'unutra';
      }
      set({ ...(s?.kind === 'substation' || s?.kind === 'pump' ? { netTab: 'podstanica' as const } : {}), sel: s, view, hover: null, highlight: null, finding: null, inspMin: false, lab: st.lab === 'pipe' && s?.kind !== 'seg' ? null : st.lab === 'wall' && !(s?.kind === 'envelope' && s.el === 'wall') ? null : st.lab === 'hx' && s?.kind !== 'substation' ? null : st.lab });
      if (focus && s) set({ cam: { kind: 'selection', nonce: get().cam.nonce + 1 } });
    },
    setHover: (h) => set({ hover: h }),
    setSpace: (s) => {
      const st = get();
      if (st.space === s) return set({ drawer: s === 'zgrada' ? false : !st.drawer });
      // prostor otvara prikaz koji mu treba; kamera i izbor ostaju isti
      const mode: Partial<Record<Space, ViewMode>> = { mreza: 'instalacija', toplota: 'termalna', zgrada: st.view.mode };
      set({ space: s, drawer: s !== 'zgrada', lab: null, view: { ...st.view, mode: mode[s] ?? st.view.mode } });
    },
    ui: (p) => set(p as Partial<SimStore>),
    togglePin: (s) => {
      const k = JSON.stringify(s), pins = get().pins;
      set({ pins: pins.some((x) => JSON.stringify(x) === k) ? pins.filter((x) => JSON.stringify(x) !== k) : [...pins.slice(-3), s] });
    },
    openFinding: (id) => {
      const st = get(), it = st.insights.find((x) => x.id === id);
      if (!it) return set({ finding: null, highlight: null });
      set({ finding: id, sel: null, lab: null });
      if (it.show && it.show.kind !== 'sel') get().setHighlight(it.show);
    },
    setVariant: (id) => {
      const st = get(), v = st.variants.find((x) => x.id === id) ?? st.base;
      apply({ ...st.inputs, envelope: v.envelope, win: v.win }, { variant: id, dirty: true, view: { ...st.view, before: false } });
    },
    addVariant: () => {
      const st = get(), n = Math.max(0, ...st.variants.map((v) => +(v.id.slice(1)))) + 1;
      set({ variants: [...st.variants, { id: `v${n}`, name: `Varijanta ${n}`, envelope: st.inputs.envelope, win: st.inputs.win }], variant: `v${n}`, dirty: true });
    },
    // prijedlog optimizatora: omotač ide u novu varijantu, regulacija u zajedničke pogonske uslove
    applyPackage: (name, p) => {
      const st = get(), inputs = { ...st.inputs, ...p };
      const n = Math.max(0, ...st.variants.map((v) => +(v.id.slice(1)))) + 1;
      apply(inputs, { variants: [...st.variants, { id: `v${n}`, name, envelope: inputs.envelope, win: inputs.win }], variant: `v${n}`, dirty: true, view: { ...st.view, before: false } });
    },
    setCheck: (id, title, status) => {
      const checks = { ...get().checks };
      if (status) checks[id] = { status, title, at: new Date().toISOString() }; else delete checks[id];
      set({ checks, dirty: true });
    },
    editVariant: (id, name) => {
      const st = get();
      if (name !== null) return set({ variants: st.variants.map((v) => (v.id === id ? { ...v, name } : v)), dirty: true });
      set({ variants: st.variants.filter((v) => v.id !== id), dirty: true });
      if (st.variant === id) get().setVariant('base');
    },
    saveView: (name) => { const st = get(); set({ savedViews: [...st.savedViews.filter((v) => v.name !== name), { name, pose: cameraApi.get(), view: st.view }], dirty: true }); },
    openView: (v) => set({ sel: null, lab: null, highlight: null, finding: null, view: { ...v.view, before: get().view.before }, cam: { kind: 'pose', pose: v.pose, nonce: get().cam.nonce + 1 } }),
    dropView: (name) => set({ savedViews: get().savedViews.filter((v) => v.name !== name), dirty: true }),
    loadProject: (p) => {
      set({ sel: null, lab: null, highlight: null, finding: null, pins: [] });
      apply(p.inputs, { hour: p.hour, variants: p.variants, variant: p.variant, savedViews: p.savedViews, checks: p.checks ?? {}, dirty: false, view: { ...get().view, before: false } });
    },
    camera: (k) => set({ cam: { kind: k, nonce: get().cam.nonce + 1 } }),
    goFloor: (f) => {
      const v = get().view;
      set({ sel: null, hover: null, lab: null, highlight: null, finding: null, view: { ...v, floor: f, mode: f !== null && v.mode === 'puni' ? 'rendgen' : v.mode }, cam: { kind: 'floor', nonce: get().cam.nonce + 1 } });
    },
    up: () => {
      const st = get();
      const s = st.sel;
      if (st.journey) return st.setJourney(null);
      if (st.lab) return set({ lab: null });
      if (st.finding || st.highlight) return set({ highlight: null, finding: null });
      if (s?.kind === 'trv') return st.select({ kind: 'rad', idx: s.idx });
      if (s?.kind === 'pump' || s?.kind === 'rvalve') return st.select({ kind: 'substation' });
      if (s?.kind === 'rad') { const r = MODEL.radiators[s.idx]; return st.select({ kind: 'room', apt: r.aptId, room: r.room }); }
      if (s?.kind === 'seg' && MODEL.segs[s.idx].aptId) return st.select({ kind: 'apt', id: MODEL.segs[s.idx].aptId! });
      if (s?.kind === 'room') return st.select({ kind: 'apt', id: s.apt });
      if (s?.kind === 'apt') return st.goFloor(MODEL.aptById[s.id].floor);
      st.goFloor(null);
    },
    setLab: (l) => set({ lab: l }),
    setHighlight: (h) => set({ highlight: h, cam: h ? { kind: h.kind === 'side' ? 'side' : h.kind === 'roof' ? 'top' : 'home', side: h.kind === 'side' ? h.side : undefined, nonce: get().cam.nonce + 1 } : get().cam, view: h ? { ...get().view, mode: 'termalna', thermal: 'gubici', floor: null, cut: 1, gaps: NO_GAPS } : get().view }),
    setJourney: (step, playing = true) => {
      const st = get();
      if (step === null) {
        if (saved) set({ view: saved });
        saved = null;
        return set({ journey: null, cam: { kind: 'floor', nonce: st.cam.nonce + 1 } });
      }
      if (!st.journey) saved = st.view;
      const j = JOURNEY[step];
      set({
        journey: { step, playing }, finding: null, sel: null, lab: null, highlight: null,
        view: { ...st.view, mode: j.mode, thermal: 'gubici', floor: null, cut: 1, gaps: NO_GAPS, flow: true, pipeColor: 'vod' },
        cam: j.cam === 'fit' ? { kind: 'home', nonce: st.cam.nonce + 1 } : { kind: 'pose', pose: j.cam, nonce: st.cam.nonce + 1 },
      });
    },
  };
});

/** puni prikaz sa uključenim rezom crta se sa slojevima zida i unutrašnjošću */
export const cutOpen = (v: ViewState) => v.mode === 'puni' && v.section.on;
