import { defaultAssemblies } from './envelope';
import { ORIGINAL_WINDOW } from './windows';
import { NO_FAULTS, SimInputs } from './simulate';

export function defaultInputs(): SimInputs {
  return {
    teMean: -3,
    teAmp: 3.5,
    solar: 0.6,
    mode: 'kompenzacija',
    tConst: 80,
    curve: { slope: 2.0, shift: 0, tMin: 35, tMax: 90 },
    tSet: 21,
    nightSetback: false,
    trv: true,
    balanced: true,
    valvePos: null,
    pumpSpeed: 1,
    envelope: defaultAssemblies(),
    win: { ...ORIGINAL_WINDOW },
    faults: { ...NO_FAULTS },
  };
}
