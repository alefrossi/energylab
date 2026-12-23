import { Assembly, profile } from '../engine/envelope';
import { matById } from '../engine/materials';
import { n1 } from './kit';

/** Presjek konstrukcije u razmjeri + profil temperature (Glaser) */
export function SectionDiagram({ a, Ti, Te, w = 268, h = 150 }: { a: Assembly; Ti: number; Te: number; w?: number; h?: number }) {
  const pr = profile(a, Ti, Te);
  const air = 40;
  const total = pr.points[pr.points.length - 1].x || 1;
  const X = (x: number) => air + (x / total) * (w - 2 * air);
  const tMax = Math.max(Ti, 24) + 2, tMin = Math.min(Te, -10) - 2;
  const Y = (T: number) => 14 + ((tMax - T) / (tMax - tMin)) * (h - 30);
  const yTi = Y(Ti), yTe = Y(Te);
  const pts = [`${4},${yTi}`, ...pr.points.map((p) => `${X(p.x)},${Y(p.T)}`), `${w - 4},${yTe}`].join(' ');
  let x = 0;
  return (
    <svg width={w} height={h} className="block">
      <defs>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="rgba(0,0,0,0.28)" strokeWidth="1.4" />
        </pattern>
        <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.8" fill="rgba(0,0,0,0.25)" />
        </pattern>
      </defs>
      <text x={4} y={10} fontSize={12} fill="#87929A" fontFamily="Barlow Semi Condensed">UNUTRA</text>
      <text x={w - 4} y={10} fontSize={12} fill="#87929A" fontFamily="Barlow Semi Condensed" textAnchor="end">VANI</text>
      {a.layers.map((l) => {
        const x0 = X(x); x += l.d; const x1 = X(x);
        const kind = matById(l.matId).kind;
        return (
          <g key={l.uid}>
            <rect x={x0} y={14} width={Math.max(0.8, x1 - x0)} height={h - 30} fill={l.color} opacity={0.92} />
            {kind === 'insulation' && <rect x={x0} y={14} width={Math.max(0.8, x1 - x0)} height={h - 30} fill="url(#hatch)" />}
            {kind === 'structure' && <rect x={x0} y={14} width={Math.max(0.8, x1 - x0)} height={h - 30} fill="url(#dots)" />}
            {l.isNew && <rect x={x0} y={h - 15} width={Math.max(0.8, x1 - x0)} height={2} fill="#E9A23B" />}
          </g>
        );
      })}
      {/* rosište */}
      <line x1={0} x2={w} y1={Y(pr.dew)} y2={Y(pr.dew)} stroke="#4AA8FF" strokeDasharray="3 3" strokeWidth={1} opacity={0.7} />
      <text x={w - 4} y={Y(pr.dew) - 3} fontSize={12} fill="#5AB0FF" fontFamily="Barlow Semi Condensed" stroke="#171B1E" strokeWidth={3} paintOrder="stroke" textAnchor="end">rosište {n1(pr.dew)}°</text>
      {/* profil temperature */}
      <polyline points={pts} fill="none" stroke="#16191B" strokeWidth={3.5} strokeLinejoin="round" />
      <polyline points={pts} fill="none" stroke="#FFD27A" strokeWidth={1.6} strokeLinejoin="round" />
      {pr.points.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.T)} r={1.8} fill="#FFD27A" />)}
      {pr.condensationAt !== null && (
        <circle cx={X(pr.points[pr.condensationAt].x)} cy={Y(pr.points[pr.condensationAt].T)} r={5} fill="none" stroke="#F0524A" strokeWidth={1.5} />
      )}
      <text x={4} y={yTi - 4} fontSize={12} fill="#FF8A5C" fontFamily="Barlow Semi Condensed" stroke="#171B1E" strokeWidth={3} paintOrder="stroke">{n1(Ti)}°</text>
      <text x={w - 4} y={yTe - 4} fontSize={12} fill="#5AB0FF" fontFamily="Barlow Semi Condensed" stroke="#171B1E" strokeWidth={3} paintOrder="stroke" textAnchor="end">{n1(Te)}°</text>
      <text x={X(0) + 2} y={h - 3} fontSize={12} fill="#A7B0B5" fontFamily="Barlow Semi Condensed">unutrašnja površina {n1(pr.tsi)}°</text>
      <text x={w - air} y={h - 3} fontSize={12} fill="#87929A" fontFamily="Barlow Semi Condensed" textAnchor="end">{(total * 100).toFixed(1).replace('.', ',')} cm</text>
    </svg>
  );
}
