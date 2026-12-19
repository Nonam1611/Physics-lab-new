import { useMemo, useRef, useState } from 'react';
import {
  computeAlphas,
  type TitrationCurveResult,
  type TitrationSnapshot,
} from './titrationEngine';

export type TitrationChartTab = 'ph' | 'derivative' | 'species' | 'table';

interface TitrationChartsProps {
  curve: TitrationCurveResult;
  snapshot: TitrationSnapshot;
  activeTab: TitrationChartTab;
  onChangeTab: (tab: TitrationChartTab) => void;
  onSeekVolume: (volMl: number) => void;
  isEn: boolean;
}

const SPECIES_COLORS = ['#22D3EE', '#F59E0B', '#A855F7', '#34D399'];

export function TitrationCharts({
  curve,
  snapshot,
  activeTab,
  onChangeTab,
  onSeekVolume,
  isEn,
}: TitrationChartsProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const W = 820;
  const H = 250;
  const PAD = { top: 20, right: 24, bottom: 38, left: 52 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const xOfV = (v: number) => PAD.left + (Math.max(0, Math.min(curve.maxVolMl, v)) / curve.maxVolMl) * plotW;
  const yOfPH = (pH: number) => PAD.top + ((14 - Math.max(0, Math.min(14, pH))) / 14) * plotH;

  const maxDeriv = useMemo(() => {
    let m = 1;
    for (const pt of curve.points) {
      const a = Math.abs(pt.dpHdV);
      if (Number.isFinite(a) && a > m) m = a;
    }
    return Math.min(35, m * 1.12);
  }, [curve.points]);

  const yOfDeriv = (d: number) => {
    const clamped = Math.min(maxDeriv, Math.abs(d));
    return PAD.top + ((maxDeriv - clamped) / maxDeriv) * plotH;
  };

  const phPolyline = useMemo(
    () => curve.points.map((pt) => `${xOfV(pt.volumeMl).toFixed(1)},${yOfPH(pt.pH).toFixed(1)}`).join(' '),
    [curve.points, curve.maxVolMl]
  );

  const derivPolyline = useMemo(
    () => curve.points.map((pt) => `${xOfV(pt.volumeMl).toFixed(1)},${yOfDeriv(pt.dpHdV).toFixed(1)}`).join(' '),
    [curve.points, curve.maxVolMl, maxDeriv]
  );

  const speciesSeries = useMemo(() => {
    if (curve.preset.analyteKind === 'strong_acid') return [];
    const steps = 112;
    const series = curve.preset.speciesLabels.map((label, idx) => ({
      label,
      color: SPECIES_COLORS[idx % SPECIES_COLORS.length],
      pts: [] as string[],
    }));
    for (let i = 0; i <= steps; i++) {
      const pH = (i / steps) * 14;
      const alphas = computeAlphas(pH, curve.effectivePKas);
      const x = PAD.left + (pH / 14) * plotW;
      for (let j = 0; j < series.length; j++) {
        const a = alphas[j] ?? 0;
        const y = PAD.top + (1 - a) * plotH;
        series[j].pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
    }
    return series;
  }, [curve.effectivePKas, curve.preset]);

  const seekFromClientX = (clientX: number) => {
    if (activeTab !== 'ph' && activeTab !== 'derivative') return;
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const normX = ((clientX - rect.left) / rect.width) * W;
    const frac = Math.max(0, Math.min(1, (normX - PAD.left) / plotW));
    onSeekVolume(frac * curve.maxVolMl);
  };

  const tabs: Array<{ id: TitrationChartTab; label: string }> = [
    { id: 'ph', label: isEn ? 'pH(V) Curve' : 'Đường cong pH(V)' },
    { id: 'derivative', label: isEn ? 'dpH / dV' : 'Đạo hàm dpH/dV' },
    { id: 'species', label: isEn ? 'Species α(pH)' : 'Phân bố α(pH)' },
    { id: 'table', label: isEn ? 'Data Table' : 'Bảng số liệu' },
  ];

  const sampledTableRows = useMemo(() => {
    const target = 28;
    const step = Math.max(1, Math.floor(curve.points.length / target));
    return curve.points.filter((_, idx) => idx % step === 0 || idx === curve.points.length - 1);
  }, [curve.points]);

  return (
    <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#040814] p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400 tabular-nums">
          <span>V = {snapshot.volumeMl.toFixed(2)} mL</span>
          <span aria-hidden="true">·</span>
          <span>pH = {snapshot.pH.toFixed(2)}</span>
          <span aria-hidden="true">·</span>
          <span>|dpH/dV| = {Math.abs(snapshot.dpHdV).toFixed(2)}</span>
        </div>
      </div>

      {(activeTab === 'ph' || activeTab === 'derivative') && (
        <div className="w-full select-none">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className="h-[230px] w-full cursor-crosshair sm:h-[250px]"
            onPointerDown={(e) => {
              setDragging(true);
              seekFromClientX(e.clientX);
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (dragging) seekFromClientX(e.clientX);
            }}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
          >
            {/* Indicator color transition band on pH chart */}
            {activeTab === 'ph' && (
              <rect
                x={PAD.left}
                y={yOfPH(curve.indicator.range[1])}
                width={plotW}
                height={Math.max(2, yOfPH(curve.indicator.range[0]) - yOfPH(curve.indicator.range[1]))}
                fill={curve.indicator.midColorHex}
                opacity="0.14"
              />
            )}

            {/* Buffer region vertical shading */}
            {activeTab === 'ph' &&
              curve.bufferWindows.map((bw, idx) => (
                <rect
                  key={`buf-${idx}`}
                  x={xOfV(bw.vStart)}
                  y={PAD.top}
                  width={Math.max(1, xOfV(bw.vEnd) - xOfV(bw.vStart))}
                  height={plotH}
                  fill="#06B6D4"
                  opacity="0.06"
                />
              ))}

            {/* Horizontal grid lines */}
            {activeTab === 'ph'
              ? [0, 2, 4, 6, 7, 8, 10, 12, 14].map((p) => (
                  <g key={`gy-${p}`}>
                    <line
                      x1={PAD.left}
                      x2={PAD.left + plotW}
                      y1={yOfPH(p)}
                      y2={yOfPH(p)}
                      stroke={p === 7 ? 'rgba(34,211,238,0.28)' : 'rgba(148,163,184,0.12)'}
                      strokeDasharray={p === 7 ? '4 4' : undefined}
                    />
                    <text
                      x={PAD.left - 8}
                      y={yOfPH(p) + 4}
                      textAnchor="end"
                      fill="#94A3B8"
                      fontSize="10.5"
                      fontFamily="monospace"
                    >
                      {p}
                    </text>
                  </g>
                ))
              : [0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const val = frac * maxDeriv;
                  const y = PAD.top + (1 - frac) * plotH;
                  return (
                    <g key={`dy-${frac}`}>
                      <line
                        x1={PAD.left}
                        x2={PAD.left + plotW}
                        y1={y}
                        y2={y}
                        stroke="rgba(148,163,184,0.12)"
                      />
                      <text
                        x={PAD.left - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="#94A3B8"
                        fontSize="10.5"
                        fontFamily="monospace"
                      >
                        {val.toFixed(1)}
                      </text>
                    </g>
                  );
                })}

            {/* Vertical volume grid lines */}
            {[0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => {
              const v = f * curve.maxVolMl;
              const x = xOfV(v);
              return (
                <g key={`gx-${f}`}>
                  <line
                    x1={x}
                    x2={x}
                    y1={PAD.top}
                    y2={PAD.top + plotH}
                    stroke="rgba(148,163,184,0.08)"
                  />
                  <text
                    x={x}
                    y={H - 12}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="10.5"
                    fontFamily="monospace"
                  >
                    {v.toFixed(0)} mL
                  </text>
                </g>
              );
            })}

            {/* Equivalence vertical lines */}
            {curve.equivalencePoints.map((eq) => (
              <g key={`eq-${eq.index}`}>
                <line
                  x1={xOfV(eq.volumeMl)}
                  x2={xOfV(eq.volumeMl)}
                  y1={PAD.top}
                  y2={PAD.top + plotH}
                  stroke="#F59E0B"
                  strokeDasharray="3 4"
                  opacity="0.6"
                />
                <text
                  x={xOfV(eq.volumeMl) + 4}
                  y={PAD.top + 11}
                  fill="#FCD34D"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  Veq{eq.index}
                </text>
                {activeTab === 'ph' && (
                  <circle
                    cx={xOfV(eq.volumeMl)}
                    cy={yOfPH(eq.pH)}
                    r="4"
                    fill="#F59E0B"
                    stroke="#040814"
                    strokeWidth="1.5"
                  />
                )}
              </g>
            ))}

            {/* Primary curve */}
            <polyline
              fill="none"
              stroke={activeTab === 'ph' ? '#22D3EE' : '#F59E0B'}
              strokeWidth="2.4"
              points={activeTab === 'ph' ? phPolyline : derivPolyline}
            />

            {/* Live crosshair marker */}
            <line
              x1={xOfV(snapshot.volumeMl)}
              x2={xOfV(snapshot.volumeMl)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="#E2E8F0"
              strokeDasharray="2 2"
              opacity="0.45"
            />
            <circle
              cx={xOfV(snapshot.volumeMl)}
              cy={activeTab === 'ph' ? yOfPH(snapshot.pH) : yOfDeriv(snapshot.dpHdV)}
              r="5.5"
              fill={snapshot.solutionHex}
              stroke="#FFFFFF"
              strokeWidth="2"
            />

            {/* Axis titles */}
            <text
              x={14}
              y={PAD.top + plotH / 2}
              transform={`rotate(-90 14 ${PAD.top + plotH / 2})`}
              textAnchor="middle"
              fill="#94A3B8"
              fontSize="10.5"
              fontFamily="monospace"
            >
              {activeTab === 'ph' ? 'pH' : '|dpH/dV|'}
            </text>
          </svg>
          <p className="mt-1 text-[11px] text-slate-400">
            {isEn
              ? 'Click or drag anywhere on the graph to jump the 3D buret directly to that volume.'
              : 'Nhấp hoặc kéo trực tiếp lên đồ thị để đưa buret 3D tới đúng thể tích tương ứng.'}
          </p>
        </div>
      )}

      {activeTab === 'species' && (
        <div>
          {curve.preset.analyteKind === 'strong_acid' ? (
            <div className="flex h-[200px] items-center justify-center rounded-lg border border-cyan-500/15 bg-[#040814] p-6 text-center text-sm text-slate-300">
              {isEn
                ? 'HCl is a strong acid and dissociates 100% into H⁺ and Cl⁻ across the entire pH scale. Switch to CH₃COOH, H₂C₂O₄, H₃PO₄, NH₃, or Na₂CO₃ to inspect α(pH) species distribution.'
                : 'HCl là acid mạnh nên phân ly hoàn toàn 100% thành H⁺ và Cl⁻ trên mọi giá trị pH. Hãy chọn CH₃COOH, H₂C₂O₄, H₃PO₄, NH₃ hoặc Na₂CO₃ để xem đường phân bố dạng tồn tại α(pH).'}
            </div>
          ) : (
            <div>
              <svg viewBox={`0 0 ${W} ${H}`} className="h-[230px] w-full sm:h-[250px]">
                {[0, 0.25, 0.5, 0.75, 1].map((a) => {
                  const y = PAD.top + (1 - a) * plotH;
                  return (
                    <g key={`sa-${a}`}>
                      <line
                        x1={PAD.left}
                        x2={PAD.left + plotW}
                        y1={y}
                        y2={y}
                        stroke="rgba(148,163,184,0.12)"
                      />
                      <text
                        x={PAD.left - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="#94A3B8"
                        fontSize="10.5"
                        fontFamily="monospace"
                      >
                        {a.toFixed(2)}
                      </text>
                    </g>
                  );
                })}
                {[0, 2, 4, 6, 8, 10, 12, 14].map((p) => {
                  const x = PAD.left + (p / 14) * plotW;
                  return (
                    <g key={`sp-${p}`}>
                      <line
                        x1={x}
                        x2={x}
                        y1={PAD.top}
                        y2={PAD.top + plotH}
                        stroke="rgba(148,163,184,0.08)"
                      />
                      <text
                        x={x}
                        y={H - 12}
                        textAnchor="middle"
                        fill="#94A3B8"
                        fontSize="10.5"
                        fontFamily="monospace"
                      >
                        pH {p}
                      </text>
                    </g>
                  );
                })}
                {speciesSeries.map((s) => (
                  <polyline
                    key={s.label}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.2"
                    points={s.pts.join(' ')}
                  />
                ))}
                {/* Current pH cursor */}
                <line
                  x1={PAD.left + (snapshot.pH / 14) * plotW}
                  x2={PAD.left + (snapshot.pH / 14) * plotW}
                  y1={PAD.top}
                  y2={PAD.top + plotH}
                  stroke="#FFFFFF"
                  strokeDasharray="3 3"
                  opacity="0.7"
                />
              </svg>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
                {speciesSeries.map((s, idx) => (
                  <span key={s.label} className="inline-flex items-center gap-1.5 text-slate-200">
                    <span
                      className="inline-block h-2 w-4 rounded-xs"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.label}: {((snapshot.alphas[idx] ?? 0) * 100).toFixed(1)}%
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'table' && (
        <div className="max-h-[250px] overflow-auto rounded-lg border border-cyan-500/15 bg-[#040814]">
          <table className="w-full text-left font-mono text-xs tabular-nums">
            <thead className="sticky top-0 bg-[#0A1224] text-slate-400">
              <tr>
                <th className="px-3 py-2 font-medium">V (mL)</th>
                <th className="px-3 py-2 font-medium">pH</th>
                <th className="px-3 py-2 font-medium">pOH</th>
                <th className="px-3 py-2 font-medium">|dpH/dV|</th>
                <th className="px-3 py-2 font-medium">{isEn ? 'Region' : 'Vùng'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-500/10 text-slate-200">
              {sampledTableRows.map((pt) => {
                const isNear = Math.abs(pt.volumeMl - snapshot.volumeMl) < 0.45;
                return (
                  <tr
                    key={pt.volumeMl}
                    onClick={() => onSeekVolume(pt.volumeMl)}
                    className={`cursor-pointer transition-colors hover:bg-cyan-500/10 ${
                      isNear ? 'bg-cyan-500/15 text-cyan-200' : ''
                    }`}
                  >
                    <td className="px-3 py-1.5">{pt.volumeMl.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{pt.pH.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{pt.pOH.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{Math.abs(pt.dpHdV).toFixed(2)}</td>
                    <td className="px-3 py-1.5 font-sans text-[11px] text-slate-300">
                      {isEn ? pt.regionLabel.en : pt.regionLabel.vi}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
