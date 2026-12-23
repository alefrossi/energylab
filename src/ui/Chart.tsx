// Jedan linijski grafikon za cijelu aplikaciju: osa s jedinicom, mreža, oznake na krajevima linija, trenutna vrijednost i očitavanje pod kursorom.
// Vrijednosti crta tačno kako ih je dao proračun, bez zaglađivanja.
import { PointerEvent, useEffect, useId, useRef, useState } from 'react';

export interface Series { key: string; name: string; color: string; dash?: boolean; dim?: boolean; area?: boolean }
type Pt = Record<string, number>;
export interface ChartProps {
  data: Pt[]; x: string; series: Series[];
  xDomain: [number, number]; xTicks: number[]; xUnit: string; xFmt?: (v: number) => string;
  yDomain?: [number | null, number | null]; unit: string; fmt: (v: number) => string;
  /** uspravna oznaka sadašnjeg stanja, i vrijednosti na njoj */
  now?: { x: number; values?: Record<string, number>; label?: string };
  height?: number; label: string;
  /** klik na grafikon bira x (npr. sat) */
  onPick?: (x: number) => void;
}

/** okrugli podioci (1, 2, 5 × 10ⁿ; 25 i 250 samo za velike raspone) */
export function niceTicks(lo: number, hi: number, n = 4): number[] {
  const raw = Math.max(1e-6, hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  const s = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 && p >= 10 ? 2.5 : m <= 5 ? 5 : 10) * p, out: number[] = [];
  for (let v = Math.floor(lo / s + 1e-9) * s; v < hi + s * 0.999; v += s) out.push(+v.toFixed(6));
  return out;
}

export function Chart({ data, x, series, xDomain, xTicks, xUnit, xFmt = String, yDomain = [null, null], unit, fmt, now, height, label, onPick }: ChartProps) {
  const box = useRef<HTMLDivElement>(null), clip = useId();
  const [size, setSize] = useState<[number, number]>([0, height ?? 0]);
  const [hot, setHot] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, height ?? el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, [height]);

  const [w, h] = size;
  const vals = data.flatMap((d) => series.map((s) => d[s.key])).filter(Number.isFinite);
  const lo0 = yDomain[0] ?? Math.min(...vals), hi0 = yDomain[1] ?? Math.max(...vals);
  // raspon ispod 1 °C se ne razvlači na cijelu visinu, da mala razlika ne izgleda velika
  const mid = (lo0 + hi0) / 2, half = Math.max((hi0 - lo0) / 2, yDomain[0] === null ? 0.5 : 0);
  const ticks = vals.length ? niceTicks(yDomain[0] ?? mid - half, yDomain[1] ?? mid + half, h > 150 ? 4 : 3) : [];
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const dec = ticks.some((t) => Math.abs(t - Math.round(t)) > 1e-6) ? 1 : 0;
  const M = { l: 34, r: 10, t: 18, b: 20 };
  const X = (v: number) => M.l + ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * (w - M.l - M.r);
  const Y = (v: number) => M.t + ((y1 - v) / (y1 - y0)) * (h - M.t - M.b);
  const ok = w > 60 && h > 60 && ticks.length > 1;

  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect(), v = xDomain[0] + ((e.clientX - r.left - M.l) / (w - M.l - M.r)) * (xDomain[1] - xDomain[0]);
    let best = 0;
    data.forEach((d, i) => { if (Math.abs(d[x] - v) < Math.abs(data[best][x] - v)) best = i; });
    return { i: best, v: Math.min(xDomain[1], Math.max(xDomain[0], v)) };
  };
  const d = hot !== null ? data[hot] : null, right = d ? X(d[x]) > w * 0.6 : false;

  return (
    <div ref={box} className="relative w-full h-full" style={height ? { height } : undefined}>
      {ok && <svg width={w} height={h} role="img" aria-label={`${label}, ${unit}`} className="block" style={{ cursor: onPick ? 'crosshair' : 'default', touchAction: 'pan-y' }}
        onPointerMove={(e) => setHot(at(e).i)} onPointerDown={(e) => { setHot(at(e).i); }} onClick={(e) => onPick?.(at(e as unknown as PointerEvent).v)} onPointerLeave={() => setHot(null)}>
        <clipPath id={clip}><rect x={M.l} y={M.t - 3} width={Math.max(0, w - M.l - M.r)} height={h - M.t - M.b + 6} /></clipPath>
        <text x={0} y={11} className="ax">{unit}</text>
        {ticks.map((t) => <g key={t}><path d={`M${M.l} ${Math.round(Y(t)) + .5}H${w - M.r}`} className={t === y0 ? 'ax-base' : 'ax-grid'} /><text x={M.l - 6} y={Y(t) + 4} textAnchor="end" className="ax">{t.toFixed(dec).replace('.', ',').replace('-', '−')}</text></g>)}
        {xTicks.map((t, i) => <g key={t}><path d={`M${Math.round(X(t)) + .5} ${h - M.b}v4`} className="ax-base" /><text x={X(t)} y={h - 4} textAnchor={i === xTicks.length - 1 ? 'end' : i ? 'middle' : 'start'} className="ax">{xFmt(t).replace('-', '−')}{i === xTicks.length - 1 ? ` ${xUnit}` : ''}</text></g>)}
        <g clipPath={`url(#${clip})`}>
          {series.map((s) => {
            const p = data.map((q, i) => `${i ? 'L' : 'M'}${X(q[x]).toFixed(1)} ${Y(q[s.key]).toFixed(1)}`).join('');
            return <g key={s.key} opacity={s.dim ? 0.4 : 1}>
              {s.area && <path d={`${p}L${X(data[data.length - 1][x])} ${Y(y0)}L${X(data[0][x])} ${Y(y0)}Z`} fill={s.color} opacity={0.1} />}
              <path d={p} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeDasharray={s.dash ? '5 4' : undefined} className="ln" />
            </g>;
          })}
        </g>
        {now && <>
          <path d={`M${X(now.x)} ${M.t - 4}V${h - M.b}`} stroke="#E9A23B" strokeWidth={1.5} />
          {now.label && <text x={X(now.x) + (X(now.x) > w - 60 ? -5 : 5)} y={11} textAnchor={X(now.x) > w - 60 ? 'end' : 'start'} className="ax ax--now">{now.label}</text>}
          {series.map((s) => now.values?.[s.key] !== undefined && <circle key={s.key} cx={X(now.x)} cy={Y(Math.min(y1, Math.max(y0, now.values[s.key])))} r={4} fill={s.color} stroke="#171B1E" strokeWidth={2} />)}
        </>}
        {d && <g pointerEvents="none"><path d={`M${X(d[x])} ${M.t}V${h - M.b}`} stroke="#E9ECED" opacity={0.5} />{series.map((s) => <circle key={s.key} cx={X(d[x])} cy={Y(d[s.key])} r={4} fill={s.color} stroke="#171B1E" strokeWidth={2} />)}</g>}
      </svg>}
      {ok && d && (
        <div className="ch-tip" style={{ top: M.t, [right ? 'right' : 'left']: right ? w - X(d[x]) + 10 : X(d[x]) + 10 }}>
          <div className="text-ink-2 text-s1">{xFmt(d[x]).replace('-', '−')} {xUnit}</div>
          {series.map((s) => <div key={s.key} className="flex items-center gap-2 whitespace-nowrap"><i className="w-[10px] h-0 border-t-2" style={{ borderColor: s.color, borderStyle: s.dash ? 'dashed' : 'solid' }} /><b className="font-semibold">{fmt(d[s.key])}</b><span className="text-ink-3">{unit}</span><span className="text-ink-2 text-s1">{s.name}</span></div>)}
        </div>
      )}
      <table className="sr-only"><caption>{label}, {unit}</caption><tbody>{data.filter((_, i) => i % 3 === 0).map((q) => <tr key={q[x]}><th>{xFmt(q[x])} {xUnit}</th>{series.map((s) => <td key={s.key}>{s.name} {fmt(q[s.key])}</td>)}</tr>)}</tbody></table>
    </div>
  );
}

export const Legend = ({ series }: { series: Series[] }) => <span className="flex flex-wrap gap-x-3">{series.map((s) => <span key={s.key} className="flex items-center gap-1.5 text-ink-2 text-s1 whitespace-nowrap"><i className="w-[14px] h-0 border-t-2" style={{ borderColor: s.color, borderStyle: s.dash ? 'dashed' : 'solid' }} />{s.name}</span>)}</span>;
