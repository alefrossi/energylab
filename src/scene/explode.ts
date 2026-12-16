// Razdvajanje spratova: animirani vertikalni pomak svake etaže (0..4) i krova (5), u metrima.
export const offs = [0, 0, 0, 0, 0, 0];
export const explodeState = { version: 0 };

/** gaps[k] = razmak ispod etaže k+1 (k=0 → između E1 i E2 … k=4 → ispod krova) */
export function targetOffs(gaps: number[]): number[] {
  const o = [0];
  for (let k = 0; k < 5; k++) o.push(o[k] + gaps[k]);
  return o;
}

/** pomak za tačku na visini y: etaža se kreće kao cjelina, vertikale se rastežu kroz razmak */
export function offY(y: number, o: number[] = offs): number {
  if (y <= 0) return o[0];
  const f = Math.min(5, Math.floor(y / 3));
  const r = y - f * 3;
  const a = o[f], b = o[Math.min(5, f + 1)];
  return r > 2.3 ? a + ((b - a) * (r - 2.3)) / 0.7 : a;
}

export function stepOffs(gaps: number[], dt: number) {
  const t = targetOffs(gaps);
  let moved = false;
  for (let i = 0; i < 6; i++) {
    const d = t[i] - offs[i];
    if (Math.abs(d) < 1e-4) { if (d !== 0) { offs[i] = t[i]; moved = true; } continue; }
    offs[i] += d * Math.min(1, dt * 4.5);
    moved = true;
  }
  if (moved) explodeState.version++;
}
