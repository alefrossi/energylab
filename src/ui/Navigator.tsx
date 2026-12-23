// Presjek-vodič: crtež zgrade koji zamjenjuje stablo. 20 polja = 20 stanova, boja samo kad nešto odstupa.
import { GEO, MODEL, ROOM_NAMES } from '../engine/building';
import { roomStates } from '../engine/rooms';
import { useSim } from '../store/useSim';
import { n0, n1 } from './kit';
import { useCompact } from './useCompact';

const CW = 30, CH = 24, X0 = 52, ST = 16, Y0 = 26;
const cx = (slot: number) => X0 + slot * CW + (slot > 1 ? ST : 0);
const fy = (f: number) => Y0 + (4 - f) * CH;
const W = X0 + 4 * CW + ST;

/** neutralno u granicama; plavo hladnije / manje, narandžasto toplije / više */
function tone(d: number, dead: number, full: number): string {
  const a = Math.min(1, Math.max(0, (Math.abs(d) - dead) / (full - dead)));
  if (a <= 0) return '#3A4044';
  const c = d < 0 ? [58, 132, 214] : [226, 112, 52];
  const m = 0.22 + 0.78 * a;
  return `rgb(${[58, 64, 68].map((b, i) => Math.round(b + (c[i] - b) * m)).join(',')})`;
}

export function Navigator() {
  const { cur, inputs, view, sel, space } = useSim();
  const { goFloor, select } = useSim.getState();
  const compact = useCompact(), charts = useSim((s) => s.timeline);
  const flow = view.mode === 'instalacija' || space === 'mreza';
  const aptId = sel?.kind === 'apt' ? sel.id : sel?.kind === 'room' ? sel.apt : sel?.kind === 'rad' || sel?.kind === 'trv' ? MODEL.radiators[sel.idx].aptId : null;
  const yB = Y0 + 5 * CH;
  const key = (go: () => void) => ({ role: 'button', tabIndex: 0, onClick: go, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') go(); }, style: { cursor: 'pointer' } });

  // na malom ekranu izbor zauzima donji dio, pa se vodič sklanja; tlocrt ostaje na velikom
  if (compact && (sel || charts)) return null; // na telefonu bi vodič prekrio model

  return (
    <nav aria-label="Presjek zgrade" className="absolute left-2 top-2 p-1 bg-scene/75 z-10 text-s1 max-[900px]:origin-top-left max-[900px]:scale-[.82]">
      <svg width={W + 8} height={yB + 46} className="block overflow-visible" style={{ textShadow: '0 0 4px #22272A' }}>
        <text x={X0 + CW} y={10} textAnchor="middle" fontSize={12} fill="#C3C9CC">zapad</text>
        <text x={X0 + 3 * CW + ST} y={10} textAnchor="middle" fontSize={12} fill="#C3C9CC">istok</text>
        {/* krov i krovna kućica */}
        <g {...key(() => select({ kind: 'envelope', el: 'roof' }))}><title>Ravni krov</title>
          <path d={`M${X0 - 3} ${Y0}V${Y0 - 5}H${X0 + 2 * CW - 6}V${Y0 - 11}H${X0 + 2 * CW + ST + 6}V${Y0 - 5}H${W + 3}V${Y0}Z`} fill={sel?.kind === 'envelope' && sel.el === 'roof' ? '#E9ECED' : '#434D53'} stroke="#A7B0B5" />
        </g>
        {[0, 1, 2, 3, 4].map((f) => {
          const on = view.floor === f;
          return (
            <g key={f}>
              <g {...key(() => goFloor(on && !sel ? null : f))} aria-label={`Sprat E${f + 1}`}>
                <title>{`Sprat E${f + 1}`}</title>
                <rect x={0} y={fy(f)} width={X0 - 6} height={CH} fill={on ? '#E9A23B' : 'transparent'} />
                <text x={4} y={fy(f) + 16} fontSize={14} fontWeight={600} fill={on ? '#16191B' : '#E9ECED'} style={on ? { textShadow: 'none' } : undefined}>E{f + 1}</text>
                <path d={`M26 ${fy(f) + CH - .5}H${X0}`} stroke={on ? '#16191B' : '#A7B0B5'} /><path d={`M34 ${fy(f) + CH - .5}l-4-7h8Z`} fill="none" stroke={on ? '#16191B' : '#C3C9CC'} />
              </g>
              {MODEL.apartments.slice(f * 4, f * 4 + 4).map((a) => {
                const st = cur.apts[a.num - 1], r = st.m / st.mDes, avail = st.mAvail / st.mDes, act = aptId === a.id;
                const bad = st.ti < 19 || st.ti > 24;
                return (
                  <g key={a.id} {...key(() => select({ kind: 'apt', id: a.id }))} aria-label={`Stan ${a.num}`}>
                    <title>{`Stan ${a.num}: ${n1(st.ti)} °C, protok ${n0(r * 100)} % projektnog`}</title>
                    <rect x={cx(a.slot) + .5} y={fy(f) + .5} width={CW - 1} height={CH - 1} fill={act ? '#E9ECED' : flow ? tone(avail - 1, 0.12, 0.8) : tone(st.ti - inputs.tSet, 1.6, 6)} stroke={act ? '#FFFFFF' : '#22272A'} opacity={view.floor !== null && !on ? 0.45 : 1} />
                    <text x={cx(a.slot) + CW / 2} y={fy(f) + 16} textAnchor="middle" fontSize={12} fontWeight={bad ? 600 : 400} fill={act ? '#16191B' : '#F2F4F4'} style={{ textShadow: 'none' }}>{flow ? n0(r * 100) : n1(st.ti)}</text>
                  </g>
                );
              })}
              <path d={`M${X0 + 2 * CW + 3} ${fy(f) + CH - 2}l10-18`} stroke="#A7B0B5" />
            </g>
          );
        })}
        {/* teren, podrum i podstanica */}
        <path d={`M${X0 - 14} ${yB}H${W + 10}`} stroke="#C3C9CC" strokeWidth={1.4} />
        {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${X0 - 12 + i * 12} ${yB + 1}l-5 6`} stroke="#87929A" />)}
        <g {...key(() => goFloor(view.floor === -1 ? null : -1))} aria-label="Podrum">
          <title>Podrum i podstanica</title>
          <rect x={0} y={yB + 4} width={X0 - 6} height={20} fill={view.floor === -1 ? '#E9A23B' : 'transparent'} />
          <text x={4} y={yB + 19} fontSize={14} fontWeight={600} fill={view.floor === -1 ? '#16191B' : '#E9ECED'} style={view.floor === -1 ? { textShadow: 'none' } : undefined}>P0</text>
          <rect x={X0 + .5} y={yB + .5} width={W - X0 - 1} height={20} fill="#20262A" stroke="#A7B0B5" />
        </g>
        <g {...key(() => select({ kind: 'substation' }))} aria-label="Podstanica"><title>Toplotna podstanica</title>
          <rect x={X0 + 2 * CW + 1} y={yB + 5} width={14} height={11} fill={sel?.kind === 'substation' || sel?.kind === 'pump' ? '#E9ECED' : '#434D53'} stroke="#C3C9CC" />
          <path d={`M${X0 + 2 * CW + 1} ${yB + 16}l14-11`} stroke="#C3C9CC" />
        </g>
        <text x={X0} y={yB + 38} fontSize={12} fill="#C3C9CC">{flow ? 'protok, % projektnog' : 'temperatura stana, °C'}</text>
      </svg>
      {!compact && view.floor !== null && view.floor >= 0 && <Plan f={view.floor} aptId={aptId} />}
    </nav>
  );
}

/** tlocrt otvorenog sprata: prostorije i radijatori */
function Plan({ f, aptId }: { f: number; aptId: string | null }) {
  const { cur, inputs, sel } = useSim();
  const { select } = useSim.getState();
  const K = 7.4, w = GEO.L * K, h = GEO.W * K;
  const X = (a: { sx: number }, u: number) => w / 2 + a.sx * (GEO.CORE + u) * K, Y = (a: { sz: number }, v: number) => h / 2 + a.sz * (GEO.W / 2 - v) * K;
  return (
    <svg width={w + 2} height={h + 20} className="block mt-2 overflow-visible">
      <rect x={.5} y={.5} width={w} height={h} fill="#20262A" stroke="#E9ECED" strokeWidth={1.4} />
      {MODEL.apartments.filter((a) => a.floor === f).map((a) => (
        <g key={a.id} opacity={aptId && aptId !== a.id ? 0.5 : 1}>
          {a.rooms.map((r, i) => {
            const t = roomStates(cur, inputs.tSet)[a.num - 1][i].t, on = sel?.kind === 'room' && sel.apt === a.id && sel.room === r.kind;
            const x0 = Math.min(X(a, r.u0), X(a, r.u1)), y0 = Math.min(Y(a, r.w0), Y(a, r.w1));
            return <rect key={r.kind} x={x0} y={y0} width={(r.u1 - r.u0) * K} height={(r.w1 - r.w0) * K} fill={on ? '#E9ECED' : tone(t - inputs.tSet, 2.2, 8)} stroke="#A7B0B5" strokeWidth={.8} style={{ cursor: 'pointer' }} onClick={() => select({ kind: 'room', apt: a.id, room: r.kind })}><title>{`${ROOM_NAMES[r.kind]}, stan ${a.num}: ${n1(t)} °C`}</title></rect>;
          })}
          {a.radiators.map((ri) => {
            const r = MODEL.radiators[ri], rx = w / 2 + r.pos[0] * K, ry = h / 2 + r.pos[2] * K, L = r.length * K, on = (sel?.kind === 'rad' || sel?.kind === 'trv') && sel.idx === ri;
            return <rect key={ri} x={r.along === 'x' ? rx - L / 2 : rx - 2} y={r.along === 'x' ? ry - 2 : ry - L / 2} width={r.along === 'x' ? L : 4} height={r.along === 'x' ? 4 : L} fill={on ? '#FFFFFF' : '#FF6A3D'} style={{ cursor: 'pointer' }} onClick={() => select({ kind: 'rad', idx: ri })}><title>{`Radijator ${r.id.slice(-2)}, stan ${a.num}: ${n0(cur.rads[ri].q)} W`}</title></rect>;
          })}
          <rect x={Math.min(X(a, 0), X(a, GEO.AU))} y={Math.min(Y(a, 0), Y(a, GEO.AW))} width={GEO.AU * K} height={GEO.AW * K} fill="none" stroke={aptId === a.id ? '#FFFFFF' : '#C3C9CC'} strokeWidth={aptId === a.id ? 2 : 1.2} pointerEvents="none" />
        </g>
      ))}
      <text x={0} y={h + 15} fontSize={12} fill="#C3C9CC" style={{ textShadow: '0 0 4px #22272A' }}>tlocrt E{f + 1}, jug dolje</text>
    </svg>
  );
}
