// Tačka na modelu na koju pokazuje linija inspektora i oznaka nalaza.
import { GEO, MODEL, V3 } from '../engine/building';
import type { Selection, Show } from '../engine/assistant';
import { offY, offs } from './explode';

export const RISER_X = 2.0, RISER_Z = 5.5;
export const riserValvePos = (r: number): V3 => [(r < 2 ? -1 : 1) * RISER_X, -0.45, (r % 2 === 0 ? 1 : -1) * (RISER_Z - 0.6)];
export const PUMP_POS: V3 = [0.35, -1.55, -2.6];
/** termostatski ventil: na priključku polaza, tik iznad radijatora */
export function trvPos(i: number): V3 {
  const g = MODEL.segs.find((s) => s.role === 'prikljucak' && s.kind === 'supply' && s.rads[0] === i)!;
  return [g.pts[1][0], g.pts[1][1] + 0.1, g.pts[1][2]];
}

export function anchorOf(s: Selection): V3 | null {
  if (!s) return null;
  const up = (p: V3): V3 => [p[0], p[1] + offY(p[1]), p[2]];
  switch (s.kind) {
    case 'apt': { const a = MODEL.aptById[s.id]; return [a.center[0], a.floor * GEO.FH + offs[a.floor] + 1.3, a.center[2]]; }
    case 'room': { const a = MODEL.aptById[s.apt], r = a.rooms.find((x) => x.kind === s.room)!; return [a.sx * (GEO.CORE + (r.u0 + r.u1) / 2), a.floor * GEO.FH + offs[a.floor] + 0.9, a.sz * (GEO.W / 2 - (r.w0 + r.w1) / 2)]; }
    case 'rad': return up(MODEL.radiators[s.idx].pos);
    case 'trv': return up(trvPos(s.idx));
    case 'seg': { const g = MODEL.segs[s.idx], i = Math.max(1, Math.floor(g.pts.length / 2)), a = g.pts[i - 1], b = g.pts[i]; return up([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]); }
    case 'rvalve': return riserValvePos(s.r);
    case 'pump': return PUMP_POS;
    case 'substation': return [-0.3, -1.6, -3.1];
    case 'envelope': return s.el === 'roof' ? [5, 15 + offs[5], 2] : s.el === 'floor' ? [8, -0.1, 6] : [12.1, 8.6 + offs[2], 1.6];
    case 'windows': return [9.1, 7.6 + offs[2], 6.05];
  }
}

export function anchorOfShow(sh: Show): V3 | null {
  if (sh.kind === 'sel') return anchorOf(sh.sel);
  if (sh.kind === 'side') return ({ J: [4.6, 11.2, 6.1], S: [4.6, 11.2, -6.1], I: [12.1, 11.2, 0], Z: [-12.1, 11.2, 0] } as Record<string, V3>)[sh.side];
  if (sh.kind === 'walls') return [12.1, 5.3, 4.2];
  return [5.9, 4.6, 6.1];
}
