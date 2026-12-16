// Baza građevinskih materijala. λ [W/mK], ρ [kg/m³], c [J/kgK], μ [-], cijene u KM (DEMO).

export type MaterialKind = 'structure' | 'insulation' | 'finish';

export interface Material {
  id: string;
  name: string;
  kind: MaterialKind;
  lambda: number;
  rho: number;
  c: number;
  mu: number;
  color: string;
  /** KM/m² po cm debljine – samo materijal */
  pricePerCm: number;
  /** KM/m² – rad, ljepilo, mrežica, završni sloj (za ETICS sistem) */
  priceBase: number;
}

export const MATERIALS: Material[] = [
  // izolacije
  { id: 'eps', name: 'EPS (stiropor)', kind: 'insulation', lambda: 0.035, rho: 18, c: 1450, mu: 40, color: '#E9E5D8', pricePerCm: 0.9, priceBase: 38 },
  { id: 'eps_g', name: 'Grafitni EPS', kind: 'insulation', lambda: 0.031, rho: 16, c: 1450, mu: 40, color: '#5E636B', pricePerCm: 1.15, priceBase: 38 },
  { id: 'mw_rock', name: 'Kamena vuna', kind: 'insulation', lambda: 0.036, rho: 140, c: 1030, mu: 1, color: '#C9A24A', pricePerCm: 2.1, priceBase: 42 },
  { id: 'mw_glass', name: 'Staklena vuna', kind: 'insulation', lambda: 0.035, rho: 30, c: 1030, mu: 1, color: '#E3C35E', pricePerCm: 1.5, priceBase: 42 },
  { id: 'xps', name: 'XPS', kind: 'insulation', lambda: 0.034, rho: 33, c: 1450, mu: 150, color: '#8FB7DA', pricePerCm: 2.4, priceBase: 40 },
  { id: 'pir', name: 'PIR ploča', kind: 'insulation', lambda: 0.023, rho: 32, c: 1400, mu: 60, color: '#D6C98F', pricePerCm: 3.3, priceBase: 40 },
  { id: 'cell', name: 'Celulozna izolacija', kind: 'insulation', lambda: 0.039, rho: 50, c: 2000, mu: 2, color: '#9C8A6E', pricePerCm: 1.4, priceBase: 36 },
  // konstrukcija
  { id: 'brick_h', name: 'Šuplja opeka', kind: 'structure', lambda: 0.61, rho: 1400, c: 900, mu: 7, color: '#A4553A', pricePerCm: 0, priceBase: 0 },
  { id: 'brick_s', name: 'Puna opeka', kind: 'structure', lambda: 0.78, rho: 1800, c: 900, mu: 9, color: '#9A4A32', pricePerCm: 0, priceBase: 0 },
  { id: 'rc', name: 'Armirani beton', kind: 'structure', lambda: 2.3, rho: 2500, c: 1000, mu: 80, color: '#8A8D91', pricePerCm: 0, priceBase: 0 },
  { id: 'lwc', name: 'Lakoagregatni beton (pad)', kind: 'structure', lambda: 0.5, rho: 1100, c: 1000, mu: 10, color: '#7B7A73', pricePerCm: 0, priceBase: 0 },
  { id: 'screed', name: 'Cementni estrih', kind: 'structure', lambda: 1.4, rho: 2000, c: 1000, mu: 30, color: '#9C9A92', pricePerCm: 0, priceBase: 0 },
  // završni slojevi
  { id: 'plaster_in', name: 'Unutrašnji malter', kind: 'finish', lambda: 0.7, rho: 1600, c: 1000, mu: 10, color: '#D9D4C7', pricePerCm: 0, priceBase: 0 },
  { id: 'plaster_out', name: 'Fasadni (produžni) malter', kind: 'finish', lambda: 0.87, rho: 1800, c: 1000, mu: 20, color: '#BDB6A6', pricePerCm: 0, priceBase: 0 },
  { id: 'adhesive', name: 'Ljepilo', kind: 'finish', lambda: 0.8, rho: 1500, c: 1000, mu: 20, color: '#8B8B86', pricePerCm: 0, priceBase: 0 },
  { id: 'basecoat', name: 'Armirni sloj s mrežicom', kind: 'finish', lambda: 0.8, rho: 1500, c: 1000, mu: 20, color: '#77797A', pricePerCm: 0, priceBase: 0 },
  { id: 'topcoat', name: 'Završna fasada', kind: 'finish', lambda: 0.7, rho: 1700, c: 1000, mu: 40, color: '#DCC48E', pricePerCm: 0, priceBase: 0 },
  { id: 'bitumen', name: 'Hidroizolacija (bitumen)', kind: 'finish', lambda: 0.17, rho: 1100, c: 1000, mu: 50000, color: '#2C2C2E', pricePerCm: 0, priceBase: 0 },
  { id: 'parquet', name: 'Parket (hrast)', kind: 'finish', lambda: 0.21, rho: 700, c: 1600, mu: 50, color: '#8C6A43', pricePerCm: 0, priceBase: 0 },
];

export const matById = (id: string) => MATERIALS.find((m) => m.id === id) ?? MATERIALS[0];

export interface Layer {
  uid: string;
  matId: string;
  name: string;
  d: number; // m
  lambda: number;
  rho: number;
  c: number;
  mu: number;
  color: string;
  /** sloj dodat sanacijom (ulazi u investiciju) */
  isNew: boolean;
}

let uidCounter = 0;
export const newUid = () => `L${Date.now().toString(36)}${(uidCounter++).toString(36)}`;

export function makeLayer(matId: string, d: number, isNew = false): Layer {
  const m = matById(matId);
  return { uid: newUid(), matId, name: m.name, d, lambda: m.lambda, rho: m.rho, c: m.c, mu: m.mu, color: m.color, isNew };
}

/** Kompletan fasadni sistem (ETICS): ljepilo + izolacija + armirni sloj + završna fasada.
 *  Cijena ljepila, mrežice i završnog sloja je već u priceBase izolacije. */
export function makeEtics(matId: string, d: number): Layer[] {
  return [makeLayer('adhesive', 0.005, true), makeLayer(matId, d, true), makeLayer('basecoat', 0.005, true), makeLayer('topcoat', 0.002, true)];
}

/** cijena po m² za novi sloj (materijal + sistem), KM */
export function layerPriceM2(l: Layer): number {
  if (!l.isNew) return 0;
  const m = matById(l.matId);
  return m.priceBase + m.pricePerCm * l.d * 100;
}
