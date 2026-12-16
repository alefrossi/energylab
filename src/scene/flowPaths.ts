import { MODEL } from '../engine/building';
import type { Selection } from '../engine/assistant';
import { JOURNEY } from '../engine/journey';

/** Put vode za svaki radijator: podstanica → radijator → podstanica (indeksi dionica po redu strujanja). */
export const PATHS: number[][] = MODEL.radiators.map((r) => {
  const on = MODEL.segs.filter((g) => g.rads.includes(r.idx));
  return [...on.filter((g) => g.kind === 'supply'), ...on.filter((g) => g.kind === 'return')].map((g) => g.idx);
});

/** Dionice koje pripadaju trenutnom fokusu (null = sve jednako vidljive). */
export function activeSegs(sel: Selection, step: number | null): Set<number> | null {
  if (step !== null) return new Set(MODEL.segs.filter(JOURNEY[step].seg).map((g) => g.idx));
  const rads = sel?.kind === 'apt' ? MODEL.aptById[sel.id].radiators
    : sel?.kind === 'room' ? MODEL.aptById[sel.apt].radiators.filter((i) => MODEL.radiators[i].room === sel.room)
    : sel?.kind === 'rad' || sel?.kind === 'trv' ? [sel.idx]
    : sel?.kind === 'rvalve' ? MODEL.apartments.filter((a) => a.slot === sel.r).flatMap((a) => a.radiators) : null;
  return rads ? new Set(rads.flatMap((i) => PATHS[i])) : null;
}
