// Prozori: U_w prema EN ISO 10077-1 (pojednostavljeno), g, infiltracija.

export interface WindowSpec {
  typeId: string;
  name: string;
  Ug: number; // W/m²K staklo
  Uf: number; // W/m²K okvir
  psi: number; // W/mK linijski gubitak distancera
  frameFrac: number; // udio okvira u površini
  g: number; // solarni faktor
  nInf: number; // 1/h izmjena zraka (infiltracija + ventilacija)
  priceM2: number; // KM/m² ugrađeno (DEMO)
  panes: number;
  frameColor: string;
  glassTint: string;
}

export const WINDOW_TYPES: WindowSpec[] = [
  { typeId: 'drvo_staro', name: 'Stari drveni (krilo na krilo)', Ug: 2.8, Uf: 2.2, psi: 0.02, frameFrac: 0.3, g: 0.75, nInf: 0.9, priceM2: 0, panes: 2, frameColor: '#6B4A2E', glassTint: '#9FB4BF' },
  { typeId: 'pvc_2', name: 'PVC, dvoslojno Low-e', Ug: 1.1, Uf: 1.3, psi: 0.06, frameFrac: 0.3, g: 0.6, nInf: 0.5, priceM2: 330, panes: 2, frameColor: '#E8E8E4', glassTint: '#8FB6C9' },
  { typeId: 'pvc_3', name: 'PVC, troslojno Low-e + argon', Ug: 0.6, Uf: 1.0, psi: 0.04, frameFrac: 0.3, g: 0.5, nInf: 0.4, priceM2: 430, panes: 3, frameColor: '#F2F2EE', glassTint: '#7FAFC6' },
  { typeId: 'alu_tp', name: 'ALU, termički prekinut', Ug: 1.1, Uf: 2.0, psi: 0.07, frameFrac: 0.25, g: 0.6, nInf: 0.45, priceM2: 540, panes: 2, frameColor: '#3B3F45', glassTint: '#86AFC4' },
  { typeId: 'drvo_alu', name: 'Drvo-aluminij, troslojno', Ug: 0.6, Uf: 1.1, psi: 0.04, frameFrac: 0.3, g: 0.5, nInf: 0.4, priceM2: 650, panes: 3, frameColor: '#7A5A3A', glassTint: '#7FAFC6' },
];

export const ORIGINAL_WINDOW = WINDOW_TYPES[0];

/** U_w = (A_g·U_g + A_f·U_f + l_g·ψ) / A_w – za referentni prozor 1.23×1.48 m */
export function calcUw(w: Pick<WindowSpec, 'Ug' | 'Uf' | 'psi' | 'frameFrac'>): number {
  const Aw = 1.23 * 1.48;
  const Af = Aw * w.frameFrac;
  const Ag = Aw - Af;
  const lg = 2 * (1.23 - 0.2 + 1.48 - 0.2); // obim stakla
  return (Ag * w.Ug + Af * w.Uf + lg * w.psi) / Aw;
}
