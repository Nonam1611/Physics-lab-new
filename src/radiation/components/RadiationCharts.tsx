import { useState } from 'react';
import type { SimulationResult } from '../types';

interface RadiationChartsProps {
  result: SimulationResult;
  comparisonResult: SimulationResult | null;
  lang: 'vi' | 'en';
}

export function RadiationCharts({
  result,
  comparisonResult,
  lang,
}: RadiationChartsProps) {
  const isEn = lang === 'en';
  const [hoverBin, setHoverBin] = useState<number | null>(null);
  const [chartTab, setChartTab] = useState<'depth_dose' | 'attenuation'>('depth_dose');

  const bins = result.batch?.depthBinsMeanMeV ?? result.deposition.depthBins;
  const compBins = comparisonResult
    ? comparisonResult.batch?.depthBinsMeanMeV ?? comparisonResult.deposition.depthBins
    : null;

  if (bins.length === 0) {
    return (
      <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-4 text-xs text-slate-400">
        {isEn ? 'No deposition bins available.' : 'Chưa có dữ liệu phân bố năng lượng.'}
      </div>
    );
  }

  const maxDep = Math.max(
    1e-9,
    ...bins.map((b) => b.depositedMeV),
    ...(compBins ? compBins.map((b) => b.depositedMeV) : [0])
  );

  const activeIdx = hoverBin !== null ? Math.min(bins.length - 1, Math.max(0, hoverBin)) : bins.length - 1;
  const activeBin = bins[activeIdx];
  const activeCompBin = compBins ? compBins[activeIdx] : null;

  // Attenuation curve points (25 points along thicknessCm)
  const mu = result.deposition.attenuationCoefficientCmInv;
  const compMu = comparisonResult?.deposition.attenuationCoefficientCmInv ?? null;
  const curvePts = Array.from({ length: 25 }, (_, i) => {
    const frac = i / 24;
    const xCm = frac * result.params.thicknessCm;
    const ratio =
      result.params.radiationType === 'gamma' || result.params.radiationType === 'neutron'
        ? Math.exp(-mu * xCm)
        : Math.max(0, 1 - xCm / Math.max(1e-6, result.deposition.csdaOrMfpCm));
    const compRatio =
      comparisonResult && compMu !== null
        ? comparisonResult.params.radiationType === 'gamma' ||
          comparisonResult.params.radiationType === 'neutron'
          ? Math.exp(-compMu * xCm)
          : Math.max(0, 1 - xCm / Math.max(1e-6, comparisonResult.deposition.csdaOrMfpCm))
        : null;
    return { xCm, frac, ratio, compRatio };
  });

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-full flex-wrap gap-0.5 rounded-lg border border-cyan-500/20 bg-[#0A1224] p-0.5 text-[11px] sm:w-auto">
          <button
            type="button"
            onClick={() => setChartTab('depth_dose')}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
              chartTab === 'depth_dose'
                ? 'bg-cyan-400 text-[#040814] font-semibold'
                : 'text-slate-300 hover:text-cyan-200'
            }`}
          >
            {isEn ? 'Depth Energy Profile' : 'Phân bố năng lượng theo chiều sâu'}
          </button>
          <button
            type="button"
            onClick={() => setChartTab('attenuation')}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
              chartTab === 'attenuation'
                ? 'bg-cyan-400 text-[#040814] font-semibold'
                : 'text-slate-300 hover:text-cyan-200'
            }`}
          >
            {result.params.radiationType === 'gamma' || result.params.radiationType === 'neutron'
              ? isEn
                ? 'Attenuation Curve I/I₀'
                : 'Đường cong suy giảm I/I₀'
              : isEn
                ? 'Remaining Range Profile'
                : 'Độ xuyên sâu còn lại'}
          </button>
        </div>

        <div className="font-mono text-[11px] text-slate-300 tabular-nums">
          {chartTab === 'depth_dose' ? (
            <>
              x = {activeBin.depthMidCm.toFixed(4)} cm · ΔE = {activeBin.depositedMeV.toFixed(4)} MeV
              {activeCompBin ? ` (vs ${activeCompBin.depositedMeV.toFixed(4)} MeV)` : ''}
            </>
          ) : (
            <>
              {result.params.radiationType === 'gamma' || result.params.radiationType === 'neutron'
                ? `μ = ${mu.toFixed(4)} cm⁻¹ · I(t)/I₀ = ${(result.deposition.attenuationRatio * 100).toFixed(2)}%`
                : `R_CSDA = ${result.deposition.csdaOrMfpCm < 0.1 ? `${(result.deposition.csdaOrMfpCm * 1e4).toFixed(1)} μm` : `${result.deposition.csdaOrMfpCm.toFixed(3)} cm`}`}
            </>
          )}
        </div>
      </div>

      {chartTab === 'depth_dose' ? (
        <svg
          viewBox="0 0 560 155"
          className="mt-2 h-36 w-full cursor-crosshair"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const rel = Math.max(0, Math.min(1, (e.clientX - rect.left - rect.width * 0.08) / (rect.width * 0.88)));
            setHoverBin(Math.round(rel * (bins.length - 1)));
          }}
          onMouseLeave={() => setHoverBin(null)}
        >
          <line x1="44" y1="14" x2="44" y2="128" stroke="#1E3A5F" />
          <line x1="44" y1="128" x2="540" y2="128" stroke="#334155" />

          <text x="6" y="20" fill="#94A3B8" fontSize="9" fontFamily="monospace">
            {maxDep.toFixed(3)}
          </text>
          <text x="6" y="128" fill="#94A3B8" fontSize="9" fontFamily="monospace">
            0 MeV
          </text>
          <text x="44" y="144" fill="#94A3B8" fontSize="9" fontFamily="monospace">
            0 cm
          </text>
          <text x="540" y="144" textAnchor="end" fill="#94A3B8" fontSize="9" fontFamily="monospace">
            {result.params.thicknessCm} cm
          </text>

          {/* Primary bars */}
          {bins.map((b, i) => {
            const barW = 490 / bins.length;
            const h = (b.depositedMeV / maxDep) * 106;
            const x = 46 + i * barW;
            const y = 128 - h;
            return (
              <rect
                key={i}
                x={x}
                y={y}
                width={Math.max(2, barW - 2)}
                height={Math.max(0.5, h)}
                fill={i === hoverBin ? '#22D3EE' : result.particle.colorHex}
                fillOpacity={i === hoverBin ? 0.95 : 0.72}
              />
            );
          })}

          {/* Comparison line overlay */}
          {compBins && (
            <path
              d={compBins
                .map((b, i) => {
                  const barW = 490 / compBins.length;
                  const cx = 46 + (i + 0.5) * barW;
                  const cy = 128 - (b.depositedMeV / maxDep) * 106;
                  return `${i === 0 ? 'M' : 'L'}${cx.toFixed(1)},${cy.toFixed(1)}`;
                })
                .join(' ')}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="2"
              strokeDasharray="4 2"
            />
          )}

          {hoverBin !== null && (
            <line
              x1={46 + (hoverBin + 0.5) * (490 / bins.length)}
              y1="14"
              x2={46 + (hoverBin + 0.5) * (490 / bins.length)}
              y2="128"
              stroke="#22D3EE"
              strokeDasharray="3 3"
            />
          )}
        </svg>
      ) : (
        <svg viewBox="0 0 560 155" className="mt-2 h-36 w-full">
          <line x1="44" y1="14" x2="44" y2="128" stroke="#1E3A5F" />
          <line x1="44" y1="128" x2="540" y2="128" stroke="#334155" />
          <line x1="44" y1="71" x2="540" y2="71" stroke="#1E293B" strokeDasharray="3 3" />

          <text x="6" y="20" fill="#94A3B8" fontSize="9" fontFamily="monospace">100%</text>
          <text x="6" y="74" fill="#94A3B8" fontSize="9" fontFamily="monospace">50%</text>
          <text x="6" y="128" fill="#94A3B8" fontSize="9" fontFamily="monospace">0%</text>
          <text x="44" y="144" fill="#94A3B8" fontSize="9" fontFamily="monospace">0 cm</text>
          <text x="540" y="144" textAnchor="end" fill="#94A3B8" fontSize="9" fontFamily="monospace">
            {result.params.thicknessCm} cm
          </text>

          {/* Primary curve */}
          <path
            d={curvePts
              .map((p, i) => {
                const px = 44 + p.frac * 496;
                const py = 128 - p.ratio * 110;
                return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
              })
              .join(' ')}
            fill="none"
            stroke="#22D3EE"
            strokeWidth="2.2"
          />

          {/* Comparison curve */}
          {comparisonResult && (
            <path
              d={curvePts
                .map((p, i) => {
                  const px = 44 + p.frac * 496;
                  const py = 128 - (p.compRatio ?? 0) * 110;
                  return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
                })
                .join(' ')}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="2"
              strokeDasharray="4 2"
            />
          )}

          {/* Batch MC uncollided point marker at thickness x = L */}
          {result.batch && result.batch.analyticalTransmission !== null && (
            <circle
              cx="536"
              cy={128 - result.batch.uncollidedTransmissionFraction * 110}
              r="4.5"
              fill="#34D399"
              stroke="#040814"
              strokeWidth="1.5"
            />
          )}
        </svg>
      )}
    </div>
  );
}
