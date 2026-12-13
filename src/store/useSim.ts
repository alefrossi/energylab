import { create } from 'zustand';
import { defaultInputs } from '../engine/defaults';
import { DaySummary, Faults, SimInputs, SimState, simulateDay, simulateHour } from '../engine/simulate';
import { Alarm, detectAlarms } from '../engine/alarms';
import { Insight, Selection, buildInsights } from '../engine/assistant';
import { Economics, economics } from '../engine/annual';

export type ViewMode = 'puni' | 'rendgen' | 'presjek' | 'instalacija' | 'termalna' | 'gubici';
export type Tab = 'objekat' | 'mreza' | 'kriva' | 'omotac' | 'prozori' | 'alarmi' | 'ekonomija';
export type CamCmd = { kind: 'home' | 'top' | 'south' | 'north' | 'east' | 'selection' | 'floor'; nonce: number };

export interface ViewState {
  mode: ViewMode;
  cut: number; // 0..1 visina reza (1 = bez reza)
  floor: number | null; // izolovana etaža (-1 = podrum)
  flow: boolean;
  flowSpeed: number;
  before: boolean; // prikaz originalnog stanja omotača (prije sanacije)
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
  camera: (k: CamCmd['kind']) => void;
}

const init = defaultInputs();
const initHour = 8;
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
    view: { mode: 'rendgen', cut: 1, floor: null, flow: true, flowSpeed: 3, before: false },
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
      if (p.before !== undefined && p.before !== st.view.before) apply(st.inputs, { view });
      else set({ view });
    },
    select: (s, focus = true) => {
      set({ sel: s });
      if (focus && s) set({ cam: { kind: 'selection', nonce: get().cam.nonce + 1 } });
    },
    setHover: (h) => set({ hover: h }),
    setTab: (t) => set({ tab: t }),
    camera: (k) => set({ cam: { kind: k, nonce: get().cam.nonce + 1 } }),
  };
});
