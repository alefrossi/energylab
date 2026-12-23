// Jedno objašnjenje za cijelu aplikaciju: čita title, data-hint i data-key s elementa pod mišem, fokusom ili dužim pritiskom.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface T { name: string; hint?: string; key?: string; r: DOMRect; side?: string; top: number }
const HOLD = 450;

export function Tip() {
  const [t, set] = useState<T | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cur: HTMLElement | null = null, name = '', timer = 0, pressed = 0, held = false;
    const find = (e: Event) => { const el = e.target instanceof Element ? e.target.closest('[title]') : null; return el instanceof HTMLElement ? el : null; };
    const hide = () => { clearTimeout(timer); set(null); };
    const show = (el: HTMLElement, n: string, wait: number) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => { if (el.isConnected) set({ name: n, hint: el.dataset.hint, key: el.dataset.key, r: el.getBoundingClientRect(), side: el.dataset.side, top: (el.closest('[data-tips]') ?? el).getBoundingClientRect().top }); }, wait);
    };
    // title se skida samo dok je miš iznad (da se ne pojavi i sistemski oblačić), pa se vraća
    const leave = () => { if (cur && name && !cur.title) cur.title = name; cur = null; name = ''; hide(); };
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || (cur && e.target instanceof Node && cur.contains(e.target))) return;
      leave();
      const el = find(e);
      if (!el?.title) return;
      cur = el; name = el.title; el.title = '';
      show(el, name, 220);
    };
    const focus = (e: FocusEvent) => { const el = find(e); if (el?.title && el.matches(':focus-visible')) show(el, el.title, 80); };
    const down = (e: PointerEvent) => { hide(); held = false; pressed = e.timeStamp; const el = e.pointerType === 'touch' ? find(e) : null; if (el?.title) show(el, el.title, HOLD); };
    const up = (e: PointerEvent) => { if (e.pointerType !== 'touch') return; held = e.timeStamp - pressed > HOLD && !!find(e); clearTimeout(timer); if (held) timer = window.setTimeout(() => set(null), 1800); };
    // poslije dužeg pritiska čita se objašnjenje, a komanda se ne izvršava
    const click = (e: MouseEvent) => { if (held) { held = false; e.preventDefault(); e.stopPropagation(); } };
    const root = document.documentElement;
    document.addEventListener('pointerover', over); document.addEventListener('focusin', focus); document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', down, true); document.addEventListener('pointerup', up, true); document.addEventListener('click', click, true); root.addEventListener('pointerleave', leave);
    return () => {
      leave();
      document.removeEventListener('pointerover', over); document.removeEventListener('focusin', focus); document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', down, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('click', click, true); root.removeEventListener('pointerleave', leave);
    };
  }, []);
  useLayoutEffect(() => {
    const b = box.current;
    if (!b || !t) return;
    const w = b.offsetWidth, h = b.offsetHeight, right = t.side === 'right';
    const x = right ? t.r.right + 8 : t.r.left + t.r.width / 2 - w / 2;
    let y = right ? t.r.top + t.r.height / 2 - h / 2 : t.top - h - 8;
    if (y < 4) y = right ? 4 : t.r.bottom + 8;
    b.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, x))}px`; b.style.top = `${y}px`;
  }, [t]);
  if (!t) return null;
  return (
    <div ref={box} role="tooltip" className="el-tip">
      <div className="flex gap-4"><b className="font-semibold flex-1">{t.name}</b>{t.key && <span className="text-ink-3">{t.key}</span>}</div>
      {t.hint && <div className="text-ink-2 leading-[17px]">{t.hint}</div>}
    </div>
  );
}
