// Projekat je običan fajl na računaru (.energylab, JSON). Nema naloga ni servera.
import { ProjectFile, useSim } from '../store/useSim';
import { defaultInputs } from '../engine/defaults';

export function saveProject() {
  const s = useSim.getState();
  const p: ProjectFile = { format: 'energylab', version: 1, inputs: s.inputs, hour: s.hour, variants: s.variants, variant: s.variant, savedViews: s.savedViews, checks: s.checks };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 1)], { type: 'application/json' }));
  a.download = `B-01 ${new Date().toISOString().slice(0, 10)}.energylab`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  s.ui({ dirty: false });
}

/** vraća poruku o grešci ili null */
export function parseProject(text: string): string | null {
  try {
    const p = JSON.parse(text) as ProjectFile;
    if (p.format !== 'energylab' || p.version !== 1) return 'Ovo nije ENERGYLAB projekat.';
    const i = p.inputs;
    if (!i?.envelope?.wall?.layers?.length || !i.envelope.roof?.layers || !i.envelope.floor?.layers || !i.win || !i.curve || !i.faults || typeof i.teMean !== 'number') return 'Projekat je nepotpun i ne može se otvoriti.';
    useSim.getState().loadProject({ ...p, inputs: { ...defaultInputs(), ...i }, checks: p.checks ?? {}, variants: p.variants ?? [], savedViews: p.savedViews ?? [], variant: p.variant ?? 'base', hour: p.hour ?? 8 });
    return null;
  } catch { return 'Fajl se ne može pročitati.'; }
}

export function openProject(onError: (m: string) => void) {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = '.energylab,.json';
  i.onchange = async () => { const f = i.files?.[0]; if (f) { const e = parseProject(await f.text()); if (e) onError(e); } };
  i.click();
}
