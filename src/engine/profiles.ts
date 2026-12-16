// Analitički profili za edukativne prikaze (nije CFD).

/** Profil brzine u okrugloj cijevi, u(r)/v_sr za r = 0..1.
 *  Laminarno: 2(1 − r²). Turbulentno: stepeni zakon u ~ (1 − r)^(1/n), n = 1/√λ. */
export function velocityProfile(Re: number, lambda: number) {
  const lam = Re < 2300;
  const n = lam ? 2 : Math.max(5, Math.min(11, 1 / Math.sqrt(Math.max(1e-3, lambda))));
  const max = lam ? 2 : ((n + 1) * (2 * n + 1)) / (2 * n * n);
  return {
    regime: Re < 1 ? 'bez protoka' : lam ? 'laminarno' : Re < 4000 ? 'prelazno' : 'turbulentno',
    n, max,
    u: (r: number) => (lam ? 2 * (1 - r * r) : max * Math.pow(Math.max(0, 1 - r), 1 / n)),
  };
}

/** Protivstrujni izmjenjivač: temperature duž ploče, x = 0 (ulaz primara) … 1 */
export function counterflow(hIn: number, hOut: number, cIn: number, cOut: number) {
  const d0 = Math.max(0.1, hIn - cOut), d1 = Math.max(0.1, hOut - cIn);
  const a = Math.log(d0 / d1);
  const f = (x: number) => (Math.abs(a) < 1e-3 ? x : (1 - Math.exp(-a * x)) / (1 - Math.exp(-a)));
  return {
    lmtd: Math.abs(a) < 1e-3 ? d0 : (d0 - d1) / a,
    hot: (x: number) => hIn - f(x) * (hIn - hOut),
    cold: (x: number) => cOut - f(x) * (cOut - cIn),
  };
}
