import { useSyncExternalStore } from 'react';

// Telefon i mali tablet: isti sadržaj, drugačiji raspored (donja traka umjesto lijeve, paneli kao listovi).
const mq = window.matchMedia('(max-width: 900px)');
export const useCompact = () => useSyncExternalStore((f) => { mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, () => mq.matches);
