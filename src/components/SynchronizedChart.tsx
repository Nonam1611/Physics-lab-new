import { getSampleValue } from '../physics/solvers';
import { GraphDef, SimSample } from '../physics/types';

interface SynchronizedChartProps {
  graph: GraphDef;
  samples: SimSample[];
  sampleIdx: number;
  lang: 'vi' | 'en';
}

export function SynchronizedChart({ graph, samples, sampleIdx, lang }: SynchronizedChartProps) {
  const W = 460;
  const H = 190;
  const PAD = { left: 44, right: 16, top: 18, bottom: 28 };
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;

  if (!samples.length) return null;

  const xs = samples.map((s) => getSampleValue(s, graph.xKey)).filter(Number.isFinite);
  const xMin = xs.length ? Math.min(...xs) : 0;
  const rawXMax = xs.length ? Math.max(...xs) : 1;
  const xMax = rawXMax <= xMin ? xMin + 1 : rawXMax;

  const allYs: number[] = [];
  for (const line of graph.lines) {
    for (const s of samples) {
      const val = getSampleValue(s, line.key);
      if (Number.isFinite(val)) allYs.push(val);
    }
  }
  let yMin = allYs.length ? Math.min(...allYs) : -1;
  let yMax = allYs.length ? Math.max(...allYs) : 1;
  if (yMax - yMin < 1e-6) {
    yMin -= 1;
    yMax += 1;
  } else {
    const pad = (yMax - yMin) * 0.1;
    yMin -= pad;
    yMax += pad;
  }

  const toPx = (x: number) => {
    const safe = Number.isFinite(x) ? x : xMin;
    return PAD.left + ((safe - xMin) / Math.max(1e-9, xMax - xMin)) * iw;
  };
  const toPy = (y: number) => {
    const safe = Number.isFinite(y) ? y : 0;
    return PAD.top + ih - ((safe - yMin) / Math.max(1e-9, yMax - yMin)) * ih;
  };

  const cur = samples[Math.min(sampleIdx, samples.length - 1)] || samples[0];
  const curX = toPx(getSampleValue(cur, graph.xKey));

  return (
    <div className="rounded-xl border border-border bg-card p-3.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-medium text-foreground">
          {lang === 'en' ? graph.titleEn : graph.title}
        </h4>
        <div className="flex flex-wrap items-center gap-3">
          {graph.lines.map((l) => (
            <span key={l.key} className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        <rect x={PAD.left} y={PAD.top} width={iw} height={ih} fill="none" stroke="#E2E8F0" strokeWidth="1" />
        {yMin <= 0 && yMax >= 0 && (
          <line x1={PAD.left} y1={toPy(0)} x2={W - PAD.right} y2={toPy(0)} stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3 3" />
        )}

        {graph.lines.map((l) => {
          const d = samples
            .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toPx(getSampleValue(s, graph.xKey)).toFixed(1)} ${toPy(getSampleValue(s, l.key)).toFixed(1)}`)
            .join(' ');
          return <path key={l.key} d={d} fill="none" stroke={l.color} strokeWidth="2" />;
        })}

        {/* Synchronized playback cursor */}
        <line x1={curX} y1={PAD.top} x2={curX} y2={H - PAD.bottom} stroke="#0F172A" strokeWidth="1" strokeDasharray="3 3" />
        {graph.lines.map((l) => (
          <circle
            key={`dot-${l.key}`}
            cx={curX}
            cy={toPy(getSampleValue(cur, l.key))}
            r="3.5"
            fill={l.color}
            stroke="#FFFFFF"
            strokeWidth="1.2"
          />
        ))}

        <text x={PAD.left - 6} y={PAD.top + 8} textAnchor="end" fontSize="9.5" fill="#64748B" fontFamily="JetBrains Mono, monospace">
          {yMax.toFixed(1)}
        </text>
        <text x={PAD.left - 6} y={H - PAD.bottom} textAnchor="end" fontSize="9.5" fill="#64748B" fontFamily="JetBrains Mono, monospace">
          {yMin.toFixed(1)}
        </text>
        <text x={PAD.left} y={H - 8} textAnchor="start" fontSize="9.5" fill="#64748B" fontFamily="JetBrains Mono, monospace">
          {xMin.toFixed(1)}
        </text>
        <text x={W - PAD.right} y={H - 8} textAnchor="end" fontSize="9.5" fill="#64748B" fontFamily="JetBrains Mono, monospace">
          {xMax.toFixed(1)} ({graph.xLabel})
        </text>
      </svg>
    </div>
  );
}
