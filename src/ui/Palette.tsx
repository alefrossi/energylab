import { useEffect, useMemo, useRef, useState } from 'react';
import { MODEL, ROOM_NAMES } from '../engine/building';
import { Selection } from '../engine/assistant';
import { NO_GAPS, useSim } from '../store/useSim';
import { LENSES } from './Instruments';
import { SPACES } from './Rail';
import { openProject, saveProject } from './project';

interface Cmd { t: string; g: string; go: () => void; k?: string }
const norm = (s: string) => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '');

function build(): Cmd[] {
  const S = useSim.getState;
  const pick = (t: string, g: string, sel: Selection, k?: string): Cmd => ({ t, g, k, go: () => S().select(sel) });
  const f = S().inputs.faults;
  return [
    ...SPACES.map((s) => ({ t: s.name, g: 'Prostor', k: s.q, go: () => { const x = S(); if (x.space !== s.id || !x.drawer) x.setSpace(s.id); } })),
    ...LENSES.map((l) => ({ t: `Prikaz: ${l.name.toLowerCase()}`, g: 'Prikaz', k: l.hint, go: () => S().setView({ mode: l.v }) })),
    ...([['vanjska površina', 'povrsina'], ['gubici', 'gubici'], ['prostorije', 'unutra'], ['izolacija', 'izolacija']] as const).map(([l, v]) => ({ t: `Toplota: ${l}`, g: 'Prikaz', k: 'termalna', go: () => S().setView({ mode: 'termalna', thermal: v }) })),
    { t: 'Rez kroz zgradu', g: 'Alat', k: 'presjek', go: () => S().setView({ section: { ...S().view.section, on: !S().view.section.on } }) },
    { t: 'Razdvoji ili sastavi spratove', g: 'Alat', k: 'exploded', go: () => S().setView({ gaps: S().view.gaps.some((g) => g) ? NO_GAPS : NO_GAPS.map(() => 2.6), floor: null }) },
    { t: 'Put toplote', g: 'Alat', k: 'putovanje', go: () => S().setJourney(0) },
    { t: 'Laboratorija zida', g: 'Alat', k: 'slojevi izolacija', go: () => { S().select({ kind: 'envelope', el: 'wall' }); S().setLab('wall'); } },
    { t: 'Izmjenjivač toplote', g: 'Alat', k: 'podstanica', go: () => { S().select({ kind: 'substation' }); S().setLab('hx'); } },
    { t: 'Sakrij ili prikaži interfejs', g: 'Pogled', k: 'tab cijeli ekran', go: () => S().ui({ uiHidden: !S().uiHidden }) },
    ...([['Uklopi zgradu', 'home'], ['Pogled s juga', 'south'], ['Pogled sa sjevera', 'north'], ['Pogled s istoka', 'east'], ['Pogled sa zapada', 'west'], ['Pogled odozgo', 'top'], ['Prethodni kadar', 'back']] as const).map(([t, k]) => ({ t, g: 'Pogled', go: () => S().camera(k) })),
    ...S().savedViews.map((v) => ({ t: v.name, g: 'Sačuvan pogled', go: () => S().openView(v) })),
    { t: 'Sačuvaj projekat', g: 'Projekat', go: saveProject }, { t: 'Otvori projekat', g: 'Projekat', go: () => openProject((m) => window.alert(m)) },
    { t: 'Varijanta: postojeće stanje', g: 'Varijanta', go: () => S().setVariant('base') }, ...S().variants.map((v) => ({ t: `Varijanta: ${v.name}`, g: 'Varijanta', go: () => S().setVariant(v.id) })),
    ...[4, 3, 2, 1, 0].map((i) => ({ t: `Sprat E${i + 1}`, g: 'Nivo', k: 'etaza', go: () => S().goFloor(i) })), { t: 'Podrum', g: 'Nivo', go: () => S().goFloor(-1) }, { t: 'Cijela zgrada', g: 'Nivo', go: () => S().goFloor(null) },
    pick('Podstanica', 'Dio', { kind: 'substation' }), pick('Cirkulaciona pumpa', 'Dio', { kind: 'pump' }),
    pick('Vanjski zid', 'Dio', { kind: 'envelope', el: 'wall' }), pick('Ravni krov', 'Dio', { kind: 'envelope', el: 'roof' }), pick('Pod prema podrumu', 'Dio', { kind: 'envelope', el: 'floor' }), pick('Prozori', 'Dio', { kind: 'windows' }),
    ...[0, 1, 2, 3].flatMap((r) => [pick(`Vertikala ${'ABCD'[r]}`, 'Dio', { kind: 'seg', idx: MODEL.segs.findIndex((s) => s.role === 'vertikala' && s.kind === 'supply' && s.riser === 'ABCD'[r]) }), pick(`Ventil vertikale ${'ABCD'[r]}`, 'Dio', { kind: 'rvalve', r })]),
    { t: f.hxFouling ? 'Ukloni kvar: zaprljan izmjenjivač' : 'Simuliraj kvar: zaprljan izmjenjivač', g: 'Kvar', go: () => S().setFaults({ hxFouling: !S().inputs.faults.hxFouling }) },
    { t: f.pumpWeak ? 'Ukloni kvar: slaba pumpa' : 'Simuliraj kvar: slaba pumpa', g: 'Kvar', go: () => S().setFaults({ pumpWeak: !S().inputs.faults.pumpWeak }) },
    { t: f.sensorOffset ? 'Ukloni kvar: vanjski osjetnik' : 'Simuliraj kvar: vanjski osjetnik', g: 'Kvar', go: () => S().setFaults({ sensorOffset: S().inputs.faults.sensorOffset ? 0 : 8 }) },
    ...MODEL.apartments.map((a) => pick(`Stan ${a.num}`, `E${a.floor + 1}`, { kind: 'apt', id: a.id })),
    ...MODEL.apartments.flatMap((a) => a.rooms.map((r) => pick(`Stan ${a.num}, ${ROOM_NAMES[r.kind].toLowerCase()}`, `E${a.floor + 1}`, { kind: 'room', apt: a.id, room: r.kind }))),
    ...MODEL.radiators.map((r) => pick(`Radijator ${r.id.slice(-2)}, stan ${+r.aptId.slice(1)}`, ROOM_NAMES[r.room], { kind: 'rad', idx: r.idx })),
  ];
}

export function Palette() {
  const open = useSim((s) => s.palette), ui = useSim((s) => s.ui);
  const [q, setQ] = useState(''), [i, setI] = useState(0);
  const all = useMemo(() => (open ? build() : []), [open]);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { if (open) { setQ(''); setI(0); } }, [open]);
  useEffect(() => { list.current?.children[i]?.scrollIntoView({ block: 'nearest' }); }, [i]);
  if (!open) return null;
  const w = norm(q).split(/\s+/).filter(Boolean);
  // "stan 1" treba prvo naći stan 1, a ne 10–19
  const hits = all.map((c) => { const t = norm(c.t), x = norm(`${c.t} ${c.g} ${c.k ?? ''}`); return { c, s: w.every((y) => x.includes(y)) ? (t === w.join(' ') ? 0 : t.startsWith(w.join(' ')) ? 1 : 2) + (w.some((y) => /^\d+$/.test(y) && !new RegExp(`\\b${y}\\b`).test(x)) ? 5 : 0) : 99 }; }).filter((x) => x.s < 99).sort((a, b) => a.s - b.s).slice(0, 60);
  const close = () => ui({ palette: false });
  const run = (c?: Cmd) => { if (c) { close(); c.go(); } };
  return (
    <div className="absolute inset-0 z-50" onPointerDown={close}>
      <div role="dialog" aria-label="Pretraga i komande" onPointerDown={(e) => e.stopPropagation()} className="mx-auto mt-[36px] w-[520px] max-w-full bg-panel border border-t-0 border-line2">
        <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Stan 15, vertikala C, prikaži gubitke"
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(hits.length - 1, i + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)); } if (e.key === 'Enter') run(hits[i]?.c); }}
          className="w-full h-[42px] px-4 bg-transparent text-s3 outline-none placeholder:text-ink-3 border-b border-line2" />
        <ul ref={list} role="listbox" className="max-h-[384px] overflow-y-auto">
          {hits.map(({ c }, n) => <li key={c.t + n} role="option" aria-selected={n === i} onPointerMove={() => i !== n && setI(n)} onClick={() => run(c)} className={`h-[32px] px-4 flex items-center cursor-pointer ${n === i ? 'bg-hover' : ''}`}><span className="flex-1">{c.t}</span><span className="text-ink-3">{c.g}</span></li>)}
          {!hits.length && <li className="px-4 py-3 text-ink-2">Nema rezultata. Probaj naziv dijela, prostora ili prikaza.</li>}
        </ul>
      </div>
    </div>
  );
}
