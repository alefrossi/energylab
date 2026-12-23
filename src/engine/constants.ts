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

export const PUMP = { eta: 0.4, priceEl: 0.2, co2El: 0.75 }; // ukupna efikasnost, KM/kWh, kg CO₂/kWh (DEMO)
export const HX = { approach: 5, fouled: 0.45 }; // K na hladnom kraju u projektnoj tački; preostali udio UA kad je zaprljan

/** Balansni ventil stana: istoprocentna karakteristika Kv(n) = Kvs·R^(n/n_max − 1) (DEMO, zamijeniti kataloškom) */
export const VALVE = { kvs: 2.5, R: 25, nMax: 4, nMin: 0.3, step: 0.1 };
export const valveKv = (n: number) => VALVE.kvs * Math.pow(VALVE.R, n / VALVE.nMax - 1);
/** Kv [m³/h pri 1 bar] → otpor K = Δp/ṁ² [Pa·s²/kg²] */
export const kvToK = (kv: number) => (1e5 * (RHO / 1000) * (3600 / RHO) ** 2) / (kv * kv);
/** dodatni otpor u odnosu na potpuno otvoren ventil (on je već u otporu grane) */
export const valveK = (n: number) => Math.max(0, kvToK(valveKv(n)) - kvToK(VALVE.kvs));
/** položaj za traženi dodatni otpor, bez zaokruživanja */
export const valvePosFor = (K: number) => VALVE.nMax * (1 - Math.log(1 + K / kvToK(VALVE.kvs)) / (2 * Math.log(VALVE.R)));

export const SURF = { wall: { rsi: 0.13, rse: 0.04 }, roof: { rsi: 0.1, rse: 0.04 }, floor: { rsi: 0.17, rse: 0.17 } };
