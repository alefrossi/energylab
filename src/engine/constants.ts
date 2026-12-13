// Fizičke konstante i projektni uslovi. Vrijednosti označene DEMO treba zamijeniti stvarnim podacima.

export const CP = 4186; // J/(kg·K) specifični toplotni kapacitet vode
export const RHO = 977; // kg/m³ gustina vode pri ~70 °C
export const MU = 0.0004; // Pa·s dinamička viskoznost vode pri ~70 °C
export const EPS_PIPE = 0.045e-3; // m apsolutna hrapavost čelične cijevi

/** Projektni uslovi – Sarajevo (DEMO, provjeriti s Toplanama) */
export const DESIGN = {
  tOut: -15, // °C projektna vanjska temperatura
  tIn: 20, // °C projektna unutrašnja temperatura
  tSup: 90, // °C projektni polaz sekundara
  tRet: 70, // °C projektni povrat sekundara
  oversize: 1.15, // rezerva pri dimenzionisanju radijatora
};

/** Radijatori – EN 442 karakteristika */
export const RAD = {
  dTnom: 50, // K (75/65/20)
  n: 1.3, // eksponent radijatora
  wPerM: 1650, // W/m pri ΔT=50 K, tip 22, visina 600 mm (DEMO kataloška vrijednost)
  height: 0.6,
};

/** Klima / sezona (DEMO) */
export const CLIMATE = {
  hdd: 2950, // K·dan, stepen-dani 20/12 Sarajevo (orijentaciono)
  seasonDays: 185,
  solarSeason: { south: 340, north: 95, east: 175, west: 175 }, // kWh/m² tokom sezone grijanja
};

export const GAINS = { internalWm2: 3.0 }; // W/m² unutrašnji dobici (EN ISO 13790, stambeno)

export const ECON = {
  priceKWh: 0.11, // KM/kWh (DEMO)
  co2PerKWh: 0.27, // kg CO₂/kWh – daljinsko grijanje na prirodni gas (DEMO)
};

export const SURF = { wall: { rsi: 0.13, rse: 0.04 }, roof: { rsi: 0.1, rse: 0.04 }, floor: { rsi: 0.17, rse: 0.17 } };
