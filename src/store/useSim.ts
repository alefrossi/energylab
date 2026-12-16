import { create } from 'zustand';
import { defaultInputs } from '../engine/defaults';
import { DaySummary, Faults, SimInputs, SimState, simulateDay, simulateHour } from '../engine/simulate';
import { Alarm, detectAlarms } from '../engine/alarms';
import { Insight, Selection, buildInsights } from '../engine/assistant';
import { Economics, economics } from '../engine/annual';
import { MODEL } from '../engine/building';
import { Side } from '../engine/rooms';
import { JOURNEY } from '../engine/journey';

export type ViewMode = 'puni' | 'rendgen' | 'presjek' | 'instalacija' | 'termalna' | 'gubici';
export type Tab = 'objekat' | 'mreza' | 'kriva' | 'omotac' | 'prozori' | 'alarmi' | 'ekonomija';
export type Pose = { p: [number, number, number]; t: [number, number, number] };
export type CamKind = 'home' | 'top' | 'south' | 'north' | 'east' | 'west' | 'selection' | 'floor' | 'side' | 'pose';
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
  section: { axis: 'x' | 'y' | 'z'; pos: number; flip: boolean; pipes: boolean }; // pomična ravan (režim presjek)
  pipeColor: PipeColor;
  left: boolean; right: boolean; legend: boolean;
  dock: 'min' | 'norm' | 'max';
}

interface SimStore {
  inputs: SimInputs;
  base: SimInputs;
  hour: number;
  playing: boolean;
  rate: number; // simuliranih sati po sekundi
  view: ViewState;
  sel: Selection;
  hover: string | null;
  tab: Tab;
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
  setTab: (t: Tab) => void;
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
      thermal: 'povrsina', gaps: NO_GAPS, section: { axis: 'z', pos: 2.2, flip: false, pipes: true }, pipeColor: 'vod',
      left: true, right: true, legend: true, dock: 'norm' },
    lab: null,
    highlight: null,
    journey: null,
    sel: null,
    hover: null,
    tab: 'objekat',
    cam: { kind: 'home', nonce: 0 },
    cur: first.cur,
    alarms: first.alarms,
    day: null,
    dayAlt: null,
    insights: [],
    econ: economics(init, defaultInputs()),
    busy: true,

    setInputs: (p) => apply({ ...get().inputs, ...p }),
    setFaults: (p) => apply({ ...get().inputs, faults: { ...get().inputs.faults, ...p } }),
    resetInputs: () => apply(defaultInputs()),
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
      const apt = !s ? null : s.kind === 'apt' ? s.id : s.kind === 'room' ? s.apt : s.kind === 'rad' ? MODEL.radiators[s.idx].aptId : s.kind === 'seg' ? MODEL.segs[s.idx].aptId ?? null : null;
      if (apt) view.floor = MODEL.aptById[apt].floor;
      else if (s?.kind === 'seg' || s?.kind === 'substation' || s?.kind === 'envelope' || s?.kind === 'windows') view.floor = null;
      if (focus && s && view.mode === 'puni' && (apt || s.kind === 'seg' || s.kind === 'substation')) view.mode = 'rendgen';
      set({ sel: s, view, hover: null, highlight: null, lab: st.lab === 'pipe' && s?.kind !== 'seg' ? null : st.lab === 'wall' && !(s?.kind === 'envelope' && s.el === 'wall') ? null : st.lab === 'hx' && s?.kind !== 'substation' ? null : st.lab });
      if (focus && s) set({ cam: { kind: 'selection', nonce: get().cam.nonce + 1 } });
    },
    setHover: (h) => set({ hover: h }),
    setTab: (t) => set({ tab: t }),
    camera: (k) => set({ cam: { kind: k, nonce: get().cam.nonce + 1 } }),
    goFloor: (f) => {
      const v = get().view;
      set({ sel: null, hover: null, lab: null, highlight: null, view: { ...v, floor: f, mode: f !== null && v.mode === 'puni' ? 'rendgen' : v.mode }, cam: { kind: 'floor', nonce: get().cam.nonce + 1 } });
    },
    up: () => {
      const st = get();
      const s = st.sel;
      if (st.journey) return st.setJourney(null);
      if (st.lab) return set({ lab: null });
      if (st.highlight) return set({ highlight: null });
      if (s?.kind === 'rad') { const r = MODEL.radiators[s.idx]; return st.select({ kind: 'room', apt: r.aptId, room: r.room }); }
      if (s?.kind === 'seg' && MODEL.segs[s.idx].aptId) return st.select({ kind: 'apt', id: MODEL.segs[s.idx].aptId! });
      if (s?.kind === 'room') return st.select({ kind: 'apt', id: s.apt });
      if (s?.kind === 'apt') return st.goFloor(MODEL.aptById[s.id].floor);
      st.goFloor(null);
    },
    setLab: (l) => set({ lab: l }),
    setHighlight: (h) => set({ highlight: h, cam: h ? { kind: h.kind === 'side' ? 'side' : h.kind === 'roof' ? 'top' : 'home', side: h.kind === 'side' ? h.side : undefined, nonce: get().cam.nonce + 1 } : get().cam, view: h ? { ...get().view, floor: null, cut: 1, gaps: NO_GAPS } : get().view }),
    setJourney: (step, playing = true) => {
      const st = get();
      if (step === null) {
        if (saved) set({ view: { ...saved, left: st.view.left, right: st.view.right, dock: st.view.dock } });
        saved = null;
        return set({ journey: null, cam: { kind: 'floor', nonce: st.cam.nonce + 1 } });
      }
      if (!st.journey) saved = st.view;
      const j = JOURNEY[step];
      set({
        journey: { step, playing }, sel: null, lab: null, highlight: null,
        view: { ...st.view, mode: j.mode, thermal: 'gubici', floor: null, cut: 1, gaps: NO_GAPS, flow: true, pipeColor: 'vod' },
        cam: j.cam === 'fit' ? { kind: 'home', nonce: st.cam.nonce + 1 } : { kind: 'pose', pose: j.cam, nonce: st.cam.nonce + 1 },
      });
    },
  };
});
