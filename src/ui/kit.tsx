import { ReactNode, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export const n1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1).replace('.', ',') : '—');
export const n2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2).replace('.', ',') : '—');
export const n3 = (v: number) => (Number.isFinite(v) ? v.toFixed(3).replace('.', ',') : '—');
export const n0 = (v: number) => {
  if (!Number.isFinite(v)) return '—';
  const r = Math.round(v);
  return (r < 0 ? '−' : '') + Math.abs(r).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

export type Src = 'UNOS' | 'PRORAČUN' | 'SIM' | 'DEMO';
/** samo demo podaci nose oznaku u redu; porijeklo ostalog piše u inspektoru i sastavnici */
export function SrcTag({ s }: { s: Src }) {
  return s === 'DEMO' ? <span title="Demo pretpostavka, zamijeniti stvarnim podatkom" className="text-s1 text-ink-3">demo</span> : null;
}

export function H({ n, children, right }: { n?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 mb-2.5">
      <div className="el-h flex-1">{n && <span className="el-h__n">{n}</span>}<span>{children}</span></div>
      {right}
    </div>
  );
}

/** zatvorene sekcije pamte se tokom rada */
const closed = new Set<string>(['Porijeklo podataka']);

export function Section({ n, title, children, right, className = '' }: { n?: string; title: string; children: ReactNode; right?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(() => !closed.has(title));
  const toggle = () => { if (open) closed.add(title); else closed.delete(title); setOpen(!open); };
  return (
    <section className={`px-4 ${open ? 'py-3.5' : 'py-2'} border-b border-line ${className}`}>
      <div className={`flex items-center gap-2 ${open ? 'mb-2.5' : ''}`}>
        <button onClick={toggle} aria-expanded={open} className="el-h flex-1 text-left hover:text-ink"><ChevronDown size={11} className={`text-ink-3 transition-transform ${open ? '' : '-rotate-90'}`} /><span>{title}</span></button>
        {open && right}
      </div>
      {open && children}
    </section>
  );
}

/** red: oznaka · vrijednost jedinica · izvor */
export function Row({ k, v, u, src, color, strong }: { k: ReactNode; v: ReactNode; u?: string; src?: Src; color?: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline gap-2 h-[24px]">
      <span className="text-ink-2 truncate flex-1">{k}</span>
      <span className={`mono ${strong ? 'font-semibold' : 'font-medium'} whitespace-nowrap`} style={{ color }}>{v}</span>
      {u && <span className="mono text-s1 text-ink-3 w-[38px] whitespace-nowrap">{u}</span>}
      {src && <SrcTag s={src} />}
    </div>
  );
}

/** velika vrijednost */
export function Big({ label, v, u, color, src, sub }: { label: string; v: string; u?: string; color?: string; src?: Src; sub?: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-s1 text-ink-3">{label}{src && <SrcTag s={src} />}</div>
      <div className="flex items-baseline gap-1 mt-0.5">
        <span className="mono text-s3 leading-6 font-medium" style={{ color }}>{v}</span>
        {u && <span className="mono text-s1 text-ink-3">{u}</span>}
      </div>
      {sub && <div className="mono text-s1 text-ink-3 mt-0.5">{sub}</div>}
    </div>
  );
}

export function Slider({
  label, value, min, max, step = 0.1, unit, onChange, fmt = n1, src = 'UNOS', disabled,
}: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; fmt?: (v: number) => string; src?: Src | null; disabled?: boolean;
}) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div className={`py-1 ${disabled ? 'opacity-35 pointer-events-none' : ''}`}>
      <div className="flex items-baseline gap-2">
        <span className="text-s1 text-ink-2 flex-1">{label}</span>
        <span className="mono text-s1">{fmt(value)}</span>
        {unit && <span className="mono text-s1 text-ink-3">{unit}</span>}
        {src && <SrcTag s={src} />}
      </div>
      <input
        type="range" className="el-range" min={min} max={max} step={step} value={value}
        style={{ ['--p' as string]: `${p}%` }}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

export function Toggle({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (b: boolean) => void; hint?: string }) {
  return (
    <button onClick={() => onChange(!on)} className="w-full flex items-center gap-2.5 py-1.5 text-left group">
      <span className={`relative w-[26px] h-[14px]  border transition-colors ${on ? 'border-amber bg-amber/15' : 'border-white/15 bg-[#131517]'}`}>
        <span className={`absolute top-[2px] w-[8px] h-[8px]  transition-all ${on ? 'left-[14px] bg-amber' : 'left-[2px] bg-ink-3'}`} />
      </span>
      <span className="flex-1 min-w-0">
        <span className={`text-s1 block ${on ? 'text-ink' : 'text-ink-2'} group-hover:text-ink`}>{label}</span>
        {hint && <span className="text-s1 text-ink-3 block leading-tight">{hint}</span>}
      </span>
    </button>
  );
}

export function Seg<T extends string>({ value, options, onChange, size = 'md' }: { value: T; options: { v: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="flex border border-line  bg-[#131517] p-[2px] gap-[2px]">
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={`flex-1 ${size === 'sm' ? 'h-[24px]' : 'h-[28px]'} px-2 whitespace-nowrap ${value === o.v ? 'bg-hover text-ink font-semibold shadow-[inset_0_-2px_0_#E9A23B]' : 'text-ink-2 hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Btn({ children, onClick, variant = 'ghost', className = '', title, disabled }: { children: ReactNode; onClick?: () => void; variant?: 'ghost' | 'amber' | 'line'; className?: string; title?: string; disabled?: boolean }) {
  const v = variant === 'amber'
    ? 'bg-amber text-[#16191B] hover:bg-[#FFBA52] font-medium'
    : variant === 'line'
      ? 'border border-line2 text-ink hover:border-amber/60 hover:text-amber'
      : 'text-ink-2 hover:text-ink hover:bg-white/[0.05]';
  return (
    <button title={title} aria-label={typeof children === 'string' ? undefined : title} disabled={disabled} onClick={onClick} className={`h-[26px] px-2.5  text-s1 inline-flex items-center gap-1.5 transition-colors disabled:opacity-30 ${v} ${className}`}>
      {children}
    </button>
  );
}

export function Num({ value, onChange, step = 0.01, min, max, w = 'w-[74px]' }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; w?: string }) {
  return (
    <input
      type="number" className={`el-num ${w}`} value={Number.isFinite(value) ? +value.toFixed(4) : 0} step={step} min={min} max={max}
      onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) onChange(v); }}
    />
  );
}

/** horizontalna traka (vrijednost / max) */
export function Bar({ v, max, color = 'var(--amber)', mark }: { v: number; max: number; color?: string; mark?: number }) {
  return (
    <div className="relative h-[4px] bg-white/[0.06]  overflow-visible">
      <div className="absolute inset-y-0 left-0 " style={{ width: `${Math.min(100, (v / max) * 100)}%`, background: color }} />
      {mark !== undefined && <div className="absolute -top-[3px] w-px h-[10px] bg-ink" style={{ left: `${Math.min(100, (mark / max) * 100)}%` }} />}
    </div>
  );
}
