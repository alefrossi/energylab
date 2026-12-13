import { useSim } from '../../store/useSim';
import { WINDOW_TYPES, WindowSpec, calcUw, ORIGINAL_WINDOW } from '../../engine/windows';
import { areaTotals } from '../../engine/annual';
import { MODEL } from '../../engine/building';
import { Section, Num, Row, SrcTag, n0, n1, n2 } from '../kit';

function Glyph({ w }: { w: WindowSpec }) {
  return (
    <svg width="30" height="34" viewBox="0 0 30 34">
      <rect x="2" y="2" width="26" height="30" fill="none" stroke={w.frameColor} strokeWidth="3" />
      {Array.from({ length: w.panes }, (_, i) => (
        <line key={i} x1={11 + i * 4} y1="5" x2={11 + i * 4} y2="29" stroke={w.glassTint} strokeWidth="1.4" opacity="0.9" />
      ))}
    </svg>
  );
}

export function WindowPanel() {
  const inputs = useSim((s) => s.inputs);
  const setInputs = useSim((s) => s.setInputs);
  const cur = useSim((s) => s.cur);
  const w = inputs.win;
  const Uw = calcUw(w);
  const U0 = calcUw(ORIGINAL_WINDOW);
  const A = areaTotals().win;
  const V = MODEL.apartments.reduce((s, a) => s + a.volume, 0);
  const dT = inputs.tSet - cur.te;
  const set = (p: Partial<WindowSpec>) => setInputs({ win: { ...w, ...p } });

  return (
    <div>
      <Section n="01" title="Tip stolarije">
        <div className="space-y-[3px]">
          {WINDOW_TYPES.map((t) => {
            const active = t.typeId === w.typeId;
            return (
              <button key={t.typeId} onClick={() => setInputs({ win: { ...t } })}
                className={`w-full flex items-center gap-2.5 px-2 py-1.5 border rounded-[2px] text-left transition-colors ${active ? 'border-amber/60 bg-amber/[0.07]' : 'border-line hover:border-white/20'}`}>
                <Glyph w={t} />
                <div className="flex-1 min-w-0">
                  <div className={`text-xs truncate ${active ? 'text-amber' : ''}`}>{t.name}</div>
                  <div className="mono text-[10px] text-ink-3">U_w {n2(calcUw(t))} · g {n2(t.g)} · n {n1(t.nInf)}</div>
                </div>
                <div className="mono text-[10.5px] text-ink-2 text-right">{t.priceM2 ? `${t.priceM2} KM/m²` : 'postojeće'}</div>
              </button>
            );
          })}
        </div>
      </Section>

      <Section n="02" title="Parametri (prilagođeno)" right={<SrcTag s="UNOS" />}>
        {([
          ['U_g staklo [W/m²K]', 'Ug', 0.05], ['U_f okvir [W/m²K]', 'Uf', 0.05], ['ψ distancer [W/mK]', 'psi', 0.01],
          ['Udio okvira [-]', 'frameFrac', 0.01], ['Solarni faktor g [-]', 'g', 0.01], ['Izmjena zraka n [1/h]', 'nInf', 0.05], ['Cijena [KM/m²]', 'priceM2', 10],
        ] as const).map(([lab, key, st]) => (
          <label key={key} className="flex items-center gap-2 h-[27px] text-xs text-ink-2">
            <span className="flex-1">{lab}</span>
            <Num value={w[key]} step={st} min={0} onChange={(v) => set({ [key]: Math.max(0, v) } as Partial<WindowSpec>)} />
          </label>
        ))}
      </Section>

      <Section n="03" title="Rezultat">
        <Row k="U_w (EN ISO 10077)" v={n2(Uw)} u="W/m²K" src="PRORAČUN" strong color="#F2A93B" />
        <Row k="U_w original" v={n2(U0)} u="W/m²K" />
        <Row k="Ukupna površina otvora" v={n0(A)} u="m²" src="PRORAČUN" />
        <Row k="Transmisija sada" v={n1((Uw * A * dT) / 1000)} u="kW" src="PRORAČUN" />
        <Row k="Transmisija original" v={n1((U0 * A * dT) / 1000)} u="kW" />
        <Row k="Ventilacija/infiltracija" v={n1((0.34 * w.nInf * V * dT) / 1000)} u="kW" src="PRORAČUN" />
        <Row k="Investicija" v={n0(w.typeId === ORIGINAL_WINDOW.typeId ? 0 : w.priceM2 * A)} u="KM" src="DEMO" strong />
        {w.nInf < 0.5 && (
          <div className="mt-2 px-2.5 py-2 border border-warn/30 bg-warn/[0.06] rounded-[2px] text-[11px] text-ink-2 leading-snug">
            Zaptivena stolarija smanjuje nekontrolisanu izmjenu zraka. Bez redovnog provjetravanja raste vlažnost i rizik od kondenzacije i plijesni – razmotriti mehaničku ventilaciju.
          </div>
        )}
      </Section>
    </div>
  );
}
