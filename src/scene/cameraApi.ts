import type { V3 } from '../engine/building';
import type { Pose } from '../store/useSim';

/** Trenutna poza kamere (upisuje CameraRig) i istorija za povratak na prethodni kadar. */
export const cameraApi: { get: () => Pose; history: Pose[] } = {
  get: () => ({ p: [36, 21, 34] as V3, t: [0, 6, 0] as V3 }),
  history: [],
};
