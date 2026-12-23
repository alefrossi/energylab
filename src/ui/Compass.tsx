import { useSim, CamKind } from '../store/useSim';

/** Kompas: okreće se s kamerom, a slovo otvara pogled na tu fasadu. */
export function Compass() {
  const cam = useSim((s) => s.camera);
  const L: [string, CamKind, string, number, number][] = [['S', 'north', 'sjever', 0, -23], ['I', 'east', 'istok', 23, 0], ['J', 'south', 'jug', 0, 23], ['Z', 'west', 'zapad', -23, 0]];
  return (
    <svg width={76} height={76} viewBox="-38 -38 76 76" role="group" aria-label="Strane svijeta" className="absolute left-3 bottom-3 z-10 max-[900px]:hidden">
      <circle r={35} fill="#171B1E" opacity={0.82} stroke="#434D53" />
      <g id="compass-dial">
        {Array.from({ length: 24 }, (_, i) => <path key={i} d={`M0 -34v${i % 6 ? 3 : 5}`} transform={`rotate(${i * 15})`} stroke="#87929A" />)}
        <path d="M0 -13L4 0H-4Z" fill="#E9A23B" /><path d="M0 13L4 0H-4Z" fill="#596268" />
        {L.map(([t, k, n, x, y]) => <g key={t} role="button" tabIndex={0} aria-label={`Pogled na ${n}`} className="cmp" onClick={() => cam(k)} onKeyDown={(e) => { if (e.key === 'Enter') cam(k); }}><title>{`Fasada ${n}`}</title><circle cx={x} cy={y} r={9} fill="transparent" /><text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={600}>{t}</text></g>)}
      </g>
    </svg>
  );
}
