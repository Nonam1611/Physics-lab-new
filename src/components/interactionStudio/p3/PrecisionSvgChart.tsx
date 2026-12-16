import { useMemo, useState } from 'react';
import type { P3ChartSpec } from '../../../chemistry/interactionStudio/p3/types';

interface PrecisionSvgChartProps {
  chart: P3ChartSpec;
}

function formatTick(v: number): string {
  const abs = Math.abs(v);
  if (abs === 0) return '0';
  if (abs >= 1000 || abs < 0.01) return v.toExponential(1);
  if (abs >= 100) return v.toFixed(0);
  if (abs >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

export function PrecisionSvgChart({ chart }: PrecisionSvgChartProps) {
  const [hoverFracX, setHoverFracX] = useState<number | null>(null);

  const W = 460;
  const H = 224;
  const padL = 54;
  const padR = 16;
  const padT = 16;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const bounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const s of chart.series) {
      for (const pt of s.points) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }
    }
    if (chart.markers) {
      for (const m of chart.markers) {
        if (m.x < minX) minX = m.x;
        if (m.x > maxX) maxX = m.x;
        if (m.y < minY) minY = m.y;
        if (m.y > maxY) maxY = m.y;
      }
    }
    if (chart.referenceLines) {
      for (const r of chart.referenceLines) {
        if (r.axis === 'x') {
          if (r.value < minX) minX = r.value;
          if (r.value > maxX) maxX = r.value;
        } else {
          if (r.value < minY) minY = r.value;
          if (r.value > maxY) maxY = r.value;
        }
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
      return { minX: 0, maxX: 1, minY: 0, maxY: 1, valid: false };
    }
    if (maxX === minX) {
      minX -= 1;
      maxX += 1;
    }
    if (maxY === minY) {
      minY -= 0.5;
      maxY += 0.5;
    }
    const yPad = (maxY - minY) * 0.09;
    return { minX, maxX, minY: minY - yPad, maxY: maxY + yPad, valid: true };
  }, [chart]);

  const toPxX = (x: number) => padL + ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * plotW;
  const toPxY = (y: number) => padT + plotH - ((y - bounds.minY) / (bounds.maxY - bounds.minY)) * plotH;

  const hoverValues = useMemo(() => {
    if (hoverFracX === null || !bounds.valid) return null;
    const xTarget = bounds.minX + hoverFracX * (bounds.maxX - bounds.minX);
    const items = chart.series.map((s) => {
      let bestPt = s.points[0];
      let bestDist = Infinity;
      for (const pt of s.points) {
        const d = Math.abs(pt.x - xTarget);
        if (d < bestDist) {
          bestDist = d;
          bestPt = pt;
        }
      }
      return {
        id: s.id,
        label: s.label,
        colorHex: s.colorHex,
        x: bestPt?.x ?? xTarget,
        y: bestPt?.y ?? 0,
      };
    });
    return { xTarget, pxX: toPxX(xTarget), items };
  }, [hoverFracX, bounds, chart.series]);

  if (chart.emptyReason || chart.series.length === 0 || !bounds.valid) {
    return (
      <div className="rounded-lg border border-amber-400/35 bg-[#040814] p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h4 className="text-xs font-medium text-cyan-50">{chart.title}</h4>
          <span className="shrink-0 rounded border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
            {chart.modelBasis}
          </span>
        </div>
        <p className="mt-2 text-xs text-amber-200/90">
          {chart.emptyReason ?? 'No quantitative chart series available for the current model state.'}
        </p>
      </div>
    );
  }

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => bounds.minX + t * (bounds.maxX - bounds.minX));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => bounds.minY + t * (bounds.maxY - bounds.minY));

  return (
    <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-medium text-cyan-50">{chart.title}</h4>
          <p className="mt-0.5 text-[11px] text-slate-400">{chart.subtitle}</p>
        </div>
        <span
          className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] ${
            chart.modelBasis === 'CONCEPTUAL_MODEL'
              ? 'border-amber-400/45 bg-amber-500/10 text-amber-200'
              : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200'
          }`}
        >
          {chart.modelBasis}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-2.5 w-full select-none overflow-visible"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const frac = (px - padL) / plotW;
          if (frac >= 0 && frac <= 1) {
            setHoverFracX(frac);
          } else {
            setHoverFracX(null);
          }
        }}
        onMouseLeave={() => setHoverFracX(null)}
      >
        {/* Grid lines */}
        {yTicks.map((yt, idx) => {
          const py = toPxY(yt);
          return (
            <g key={`yg_${idx}`}>
              <line x1={padL} y1={py} x2={W - padR} y2={py} stroke="#162238" strokeWidth={1} />
              <text
                x={padL - 6}
                y={py + 3}
                textAnchor="end"
                fill="#94A3B8"
                fontSize={9}
                fontFamily="ui-monospace, monospace"
              >
                {formatTick(yt)}
              </text>
            </g>
          );
        })}

        {xTicks.map((xt, idx) => {
          const px = toPxX(xt);
          return (
            <g key={`xg_${idx}`}>
              <line x1={px} y1={padT} x2={px} y2={H - padB} stroke="#162238" strokeWidth={1} />
              <text
                x={px}
                y={H - padB + 12}
                textAnchor="middle"
                fill="#94A3B8"
                fontSize={9}
                fontFamily="ui-monospace, monospace"
              >
                {formatTick(xt)}
              </text>
            </g>
          );
        })}

        {/* Plot Frame Axes */}
        <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke="#334155" strokeWidth={1.2} />
        <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="#334155" strokeWidth={1.2} />

        {/* Reference Lines */}
        {chart.referenceLines?.map((rl, idx) =>
          rl.axis === 'x' ? (
            <g key={`refx_${idx}`}>
              <line
                x1={toPxX(rl.value)}
                y1={padT}
                x2={toPxX(rl.value)}
                y2={H - padB}
                stroke={rl.colorHex}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <text
                x={Math.min(W - padR - 4, toPxX(rl.value) + 3)}
                y={padT + 10}
                fill={rl.colorHex}
                fontSize={8.5}
                fontFamily="ui-monospace, monospace"
              >
                {rl.label}
              </text>
            </g>
          ) : (
            <g key={`refy_${idx}`}>
              <line
                x1={padL}
                y1={toPxY(rl.value)}
                x2={W - padR}
                y2={toPxY(rl.value)}
                stroke={rl.colorHex}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <text
                x={W - padR - 4}
                y={toPxY(rl.value) - 4}
                textAnchor="end"
                fill={rl.colorHex}
                fontSize={8.5}
                fontFamily="ui-monospace, monospace"
              >
                {rl.label}
              </text>
            </g>
          )
        )}

        {/* Data Series */}
        {chart.series.map((s) => {
          if (s.style === 'bars') {
            const barW = Math.max(4, plotW / Math.max(12, s.points.length * 1.35));
            const baseZeroY = toPxY(Math.max(bounds.minY, 0));
            return (
              <g key={s.id}>
                {s.points.map((pt, i) => {
                  const px = toPxX(pt.x) - barW * 0.5;
                  const py = toPxY(pt.y);
                  const h = Math.max(1, baseZeroY - py);
                  return (
                    <rect
                      key={`${s.id}_b_${i}`}
                      x={px}
                      y={py}
                      width={barW}
                      height={h}
                      fill={s.colorHex}
                      fillOpacity={0.35}
                      stroke={s.colorHex}
                      strokeWidth={0.8}
                    />
                  );
                })}
              </g>
            );
          }

          if (s.points.length < 2) return null;
          const dStr = s.points
            .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toPxX(pt.x).toFixed(2)} ${toPxY(pt.y).toFixed(2)}`)
            .join(' ');
          return (
            <path
              key={s.id}
              d={dStr}
              fill="none"
              stroke={s.colorHex}
              strokeWidth={s.style === 'solid' ? 2 : 1.5}
              strokeDasharray={s.style === 'dashed' ? '5 4' : undefined}
            />
          );
        })}

        {/* Operating Point Markers */}
        {chart.markers?.map((m) => {
          const cx = toPxX(m.x);
          const cy = toPxY(m.y);
          return (
            <g key={m.id}>
              <circle cx={cx} cy={cy} r={4.5} fill={m.colorHex} stroke="#040814" strokeWidth={1.5} />
              <text
                x={cx > W - 110 ? cx - 7 : cx + 7}
                y={cy - 6}
                textAnchor={cx > W - 110 ? 'end' : 'start'}
                fill={m.colorHex}
                fontSize={9.5}
                fontWeight={600}
                fontFamily="ui-monospace, monospace"
              >
                {m.label}
              </text>
            </g>
          );
        })}

        {/* Hover Crosshair */}
        {hoverValues && (
          <g>
            <line
              x1={hoverValues.pxX}
              y1={padT}
              x2={hoverValues.pxX}
              y2={H - padB}
              stroke="#94A3B8"
              strokeWidth={1}
              strokeDasharray="2 2"
            />
          </g>
        )}

        {/* Axis Titles */}
        <text
          x={padL + plotW * 0.5}
          y={H - 6}
          textAnchor="middle"
          fill="#CBD5E1"
          fontSize={9.5}
          fontFamily="ui-monospace, monospace"
        >
          {chart.xLabel} [{chart.xUnit}]
        </text>
        <text
          x={13}
          y={padT + plotH * 0.5}
          textAnchor="middle"
          transform={`rotate(-90 13 ${padT + plotH * 0.5})`}
          fill="#CBD5E1"
          fontSize={9.5}
          fontFamily="ui-monospace, monospace"
        >
          {chart.yLabel} [{chart.yUnit}]
        </text>
      </svg>

      {/* Legend + Hover Coordinate Readout */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-cyan-500/15 pt-2 text-[10px] font-mono">
        <div className="flex flex-wrap items-center gap-3">
          {chart.series.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5 text-slate-300">
              <span
                className="inline-block h-2 w-3"
                style={{
                  backgroundColor: s.style === 'bars' ? s.colorHex : 'transparent',
                  borderBottom: s.style !== 'bars' ? `2px ${s.style === 'dashed' ? 'dashed' : 'solid'} ${s.colorHex}` : undefined,
                }}
              />
              <span>
                {s.label} <span className="text-slate-500">({s.sourceTag})</span>
              </span>
            </span>
          ))}
        </div>
        {hoverValues && (
          <div className="tabular-nums text-cyan-200">
            x = {formatTick(hoverValues.xTarget)} {chart.xUnit} ·{' '}
            {hoverValues.items.map((it) => `${formatTick(it.y)} ${chart.yUnit}`).join(' | ')}
          </div>
        )}
      </div>
    </div>
  );
}
