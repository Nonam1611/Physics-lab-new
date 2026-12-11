import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowLeftRight, Droplets } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import {
  analyzeProteinBiophysics,
  computeNetChargeFromCounts,
} from './biophysicsCalculator';
import { CURATED_PROTEIN_LIBRARY } from './proteinLibrary';
import { resolveProteinBioAnnotation } from './proteinBiologyCatalog';
import { loadBundledOrRemoteRcsb } from './proteinDataClient';
import type { ProteinColorScheme, ProteinRecord } from './proteinTypes';

interface PhysicochemicalPanelProps {
  record: ProteinRecord;
  highlightHydrophobic: boolean;
  onToggleHydrophobic: (v: boolean) => void;
  onChangeColorScheme: (scheme: ProteinColorScheme) => void;
}

export function PhysicochemicalPanel({
  record,
  highlightHydrophobic,
  onToggleHydrophobic,
  onChangeColorScheme,
}: PhysicochemicalPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [ph, setPh] = useState<number>(7.4);
  const [windowSize, setWindowSize] = useState<number>(9);
  const [comparePdbId, setComparePdbId] = useState<string>(
    record.pdbId === '1J4N' ? '1MBN' : '1J4N'
  );
  const [compareRecord, setCompareRecord] = useState<ProteinRecord | null>(null);

  const report = useMemo(() => analyzeProteinBiophysics(record, windowSize), [record, windowSize]);
  const bio = resolveProteinBioAnnotation(record);

  useEffect(() => {
    let cancelled = false;
    loadBundledOrRemoteRcsb(comparePdbId)
      .then((rec) => {
        if (!cancelled) setCompareRecord(rec);
      })
      .catch(() => {
        if (!cancelled) setCompareRecord(null);
      });
    return () => {
      cancelled = true;
    };
  }, [comparePdbId]);

  const compareReport = useMemo(
    () => (compareRecord ? analyzeProteinBiophysics(compareRecord, windowSize) : null),
    [compareRecord, windowSize]
  );

  const chargeAtPh = useMemo(
    () => computeNetChargeFromCounts(report.aaCounts, report.chainCountPolypeptide, ph),
    [report, ph]
  );

  // Build SVG path for Kyte-Doolittle Hydropathy Plot
  const hydroSvg = useMemo(() => {
    const pts = report.hydropathyProfile;
    if (pts.length < 2) return { poly: '', zeroY: 50 };
    const W = 520;
    const H = 116;
    const minKd = -4.0;
    const maxKd = 4.0;
    const toY = (v: number) => {
      const clamped = Math.max(minKd, Math.min(maxKd, v));
      return H - 10 - ((clamped - minKd) / (maxKd - minKd)) * (H - 20);
    };
    const coords = pts.map((p, i) => {
      const x = 8 + (i / (pts.length - 1)) * (W - 16);
      const y = toY(p.kdScore);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return { poly: coords.join(' '), zeroY: toY(0), W, H };
  }, [report.hydropathyProfile]);

  // Build SVG path for Net Charge Titration Curve
  const titrationSvg = useMemo(() => {
    const pts = report.titrationCurve;
    if (pts.length < 2) return null;
    const W = 280;
    const H = 110;
    const charges = pts.map((p) => p.charge);
    const maxAbs = Math.max(8, ...charges.map((c) => Math.abs(c)));
    const toX = (p: number) => 12 + ((p - 1) / 12) * (W - 24);
    const toY = (q: number) => H / 2 - (q / maxAbs) * (H / 2 - 12);
    const poly = pts.map((pt) => `${toX(pt.ph).toFixed(1)},${toY(pt.charge).toFixed(1)}`).join(' ');
    return { poly, zeroY: toY(0), curX: toX(ph), curY: toY(chargeAtPh), piX: toX(report.theoreticalPI), W, H };
  }, [report.titrationCurve, report.theoreticalPI, ph, chargeAtPh]);

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-4 text-xs">
      {/* Header + Method Separation Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-amber-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-amber-300">
            {isEn
              ? 'P2.3 · Physicochemical Property Analyzer (Calculated vs. Structural Proxies)'
              : 'P2.3 · Phân tích Tính chất Lý–Hóa (Tính toán Trình tự vs. Đặc trưng Cấu trúc)'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onToggleHydrophobic(!highlightHydrophobic);
              if (!highlightHydrophobic) onChangeColorScheme('residue_chemistry');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
              highlightHydrophobic
                ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                : 'border-slate-700 bg-[#040814] text-slate-200 hover:border-amber-400/60'
            }`}
          >
            <Droplets className="h-3.5 w-3.5" />
            <span>
              {isEn ? 'Highlight Hydrophobic 3D' : 'Tô sáng Vùng Kỵ nước 3D'}
            </span>
          </button>
        </div>
      </div>

      {/* Deterministic Sequence Metrics Strip */}
      <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[9.5px] text-emerald-400">CALCULATED · MW</div>
          <div className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
            {report.molecularWeightKda} kDa
          </div>
          <div className="font-mono text-[10px] text-slate-400 tabular-nums">
            {report.molecularWeightDa.toLocaleString()} Da · {report.sequenceLength} aa
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[9.5px] text-emerald-400">CALCULATED · THEORETICAL pI</div>
          <div className="mt-1 font-mono text-base font-semibold text-cyan-300 tabular-nums">
            pI {report.theoreticalPI.toFixed(2)}
          </div>
          <div className="font-mono text-[10px] text-slate-400 tabular-nums">
            {isEn ? 'EMBOSS Henderson–Hasselbalch' : 'Mô hình pKa chuẩn'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[9.5px] text-emerald-400">
            CALCULATED · CHARGE (pH {ph.toFixed(1)})
          </div>
          <div
            className={`mt-1 font-mono text-base font-semibold tabular-nums ${
              chargeAtPh > 0.5 ? 'text-sky-300' : chargeAtPh < -0.5 ? 'text-rose-300' : 'text-emerald-300'
            }`}
          >
            {chargeAtPh >= 0 ? `+${chargeAtPh.toFixed(2)}` : chargeAtPh.toFixed(2)}
          </div>
          <div className="font-mono text-[10px] text-slate-400 tabular-nums">
            pH 7.0: {report.netChargeAtPh7 >= 0 ? `+${report.netChargeAtPh7}` : report.netChargeAtPh7}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[9.5px] text-emerald-400">CALCULATED · GRAVY</div>
          <div className="mt-1 font-mono text-base font-semibold text-amber-300 tabular-nums">
            {report.gravyScore >= 0 ? `+${report.gravyScore}` : report.gravyScore}
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            {report.gravyScore > 0 ? (isEn ? 'Net Hydrophobic' : 'Ưu kỵ nước') : isEn ? 'Net Hydrophilic' : 'Ưu ưa nước'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[9.5px] text-cyan-400">STRUCTURAL · SOLVENT EXPOSURE PROXY</div>
          <div className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
            {report.exposedFractionProxy}% / {report.buriedFractionProxy}%
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            {isEn ? 'Exposed vs. Buried Cα' : 'Lộ mặt vs. Vùi lõi'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[9.5px] text-cyan-400">STRUCTURAL · BONDS & FLEXIBILITY</div>
          <div className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
            {report.disulfideCount} S–S · {report.aromaticCount} Arom
          </div>
          <div className="font-mono text-[10px] text-slate-400 tabular-nums">
            {report.highFlexibilityCount} {isEn ? 'flexible res' : 'vị trí linh động'}
          </div>
        </div>
      </div>

      {/* Interactive Kyte-Doolittle Hydropathy Profile & pH Titration Curve */}
      <div className="grid gap-3 lg:grid-cols-[1.45fr_1fr]">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-amber-300">
              {isEn
                ? `Kyte–Doolittle Hydropathy Profile (Window = ${windowSize} aa)`
                : `Đồ thị Kỵ nước Kyte–Doolittle (Cửa sổ = ${windowSize} aa)`}
            </span>
            <div className="flex items-center gap-1.5 font-mono text-[10px]">
              <span className="text-slate-400">Win:</span>
              {[5, 7, 9, 15, 19].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWindowSize(w)}
                  className={`rounded border px-1.5 py-0.5 ${
                    windowSize === w
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-slate-800 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <svg
            viewBox={`0 0 ${hydroSvg.W ?? 520} ${hydroSvg.H ?? 116}`}
            className="w-full h-32 rounded border border-slate-800/80 bg-[#060B18]"
          >
            <line
              x1="8"
              y1={hydroSvg.zeroY}
              x2={(hydroSvg.W ?? 520) - 8}
              y2={hydroSvg.zeroY}
              stroke="#334155"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
            {bio?.tmRegions?.map((tm) => {
              const x1 = 8 + (tm.startSeqId / Math.max(1, report.sequenceLength)) * ((hydroSvg.W ?? 520) - 16);
              const x2 = 8 + (tm.endSeqId / Math.max(1, report.sequenceLength)) * ((hydroSvg.W ?? 520) - 16);
              return (
                <rect
                  key={tm.label}
                  x={x1}
                  y={6}
                  width={Math.max(4, x2 - x1)}
                  height={(hydroSvg.H ?? 116) - 12}
                  fill="#F59E0B"
                  fillOpacity="0.14"
                />
              );
            })}
            {hydroSvg.poly && (
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth="1.75"
                points={hydroSvg.poly}
              />
            )}
            <text x="12" y="16" fill="#F59E0B" fontSize="9" fontFamily="monospace">
              +4 Hydrophobic (Core / TM)
            </text>
            <text x="12" y={(hydroSvg.H ?? 116) - 6} fill="#38BDF8" fontSize="9" fontFamily="monospace">
              -4 Hydrophilic (Surface)
            </text>
          </svg>

          <div className="flex flex-wrap items-center justify-between text-[10.5px] text-slate-400 font-mono">
            <span>
              +:{report.positiveCount} (K/R/H) · −:{report.negativeCount} (D/E) ·{' '}
              {isEn ? 'Polar' : 'Phân cực'}:{report.polarCount} ·{' '}
              {isEn ? 'Hydrophobic' : 'Kỵ nước'}:{report.hydrophobicCount}
            </span>
            {bio?.tmRegions && bio.tmRegions.length > 0 && (
              <span className="text-amber-300">
                {bio.tmRegions.length} TM α-helices shaded
              </span>
            )}
          </div>
        </div>

        {/* Interactive pH Titration */}
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-cyan-300">
              {isEn ? 'Net Charge vs. pH Titration' : 'Đường cong Điện tích ròng theo pH'}
            </span>
            <span className="font-mono text-[10.5px] text-cyan-200 tabular-nums">
              pH {ph.toFixed(1)} → {chargeAtPh >= 0 ? `+${chargeAtPh}` : chargeAtPh}
            </span>
          </div>

          {titrationSvg && (
            <svg
              viewBox={`0 0 ${titrationSvg.W} ${titrationSvg.H}`}
              className="w-full h-28 rounded border border-slate-800/80 bg-[#060B18]"
            >
              <line
                x1="12"
                y1={titrationSvg.zeroY}
                x2={titrationSvg.W - 12}
                y2={titrationSvg.zeroY}
                stroke="#334155"
                strokeDasharray="3 3"
              />
              <line
                x1={titrationSvg.piX}
                y1="8"
                x2={titrationSvg.piX}
                y2={titrationSvg.H - 8}
                stroke="#10B981"
                strokeDasharray="3 3"
              />
              <polyline fill="none" stroke="#38BDF8" strokeWidth="1.8" points={titrationSvg.poly} />
              <circle cx={titrationSvg.curX} cy={titrationSvg.curY} r="4" fill="#22D3EE" />
              <text x={titrationSvg.piX + 3} y="16" fill="#34D399" fontSize="9" fontFamily="monospace">
                pI {report.theoreticalPI}
              </text>
            </svg>
          )}

          <div className="flex items-center gap-2">
            <label htmlFor="ph-slider" className="font-mono text-[10px] text-slate-400 shrink-0">
              pH {ph.toFixed(1)}
            </label>
            <input
              id="ph-slider"
              type="range"
              min={1}
              max={13}
              step={0.2}
              value={ph}
              onChange={(e) => setPh(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>
          <div className="text-[10.5px] text-slate-400">
            {isEn
              ? 'Note: Theoretical pI uses isolated residue pKa values (disregarding local folded electrostatics).'
              : 'Lưu ý: pI lý thuyết dùng bảng pKa chuẩn theo trình tự (chưa hiệu chỉnh pKa cục bộ theo môi trường gấp cuộn).'}
          </div>
        </div>
      </div>

      {/* Dual Protein Quantitative Comparison */}
      <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-emerald-300">
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>
              {isEn
                ? 'Dual-Protein Physicochemical Comparison'
                : 'So sánh Trực tiếp Tính chất Lý–Hóa giữa Hai Protein'}
            </span>
          </div>
          <select
            aria-label={isEn ? 'Select reference protein to compare' : 'Chọn protein đối chiếu'}
            value={comparePdbId}
            onChange={(e) => setComparePdbId(e.target.value)}
            className="rounded border border-slate-700 bg-[#0A1224] px-2.5 py-1 text-[11px] text-slate-100"
          >
            {CURATED_PROTEIN_LIBRARY.map((entry) => (
              <option key={entry.pdbId} value={entry.pdbId}>
                {entry.pdbId} · {isEn ? entry.nameEn : entry.nameVi}
              </option>
            ))}
          </select>
        </div>

        {compareReport && compareRecord && (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-[11px] tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] text-slate-400">
                  <th className="py-1.5 pr-3">{isEn ? 'Metric' : 'Thông số'}</th>
                  <th className="py-1.5 pr-3 text-emerald-300">
                    {record.pdbId || record.structureModelId} ({isEn ? 'Active' : 'Hiện tại'})
                  </th>
                  <th className="py-1.5 text-cyan-300">
                    {compareRecord.pdbId} ({isEn ? 'Reference' : 'Đối chiếu'})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                <tr>
                  <td className="py-1.5 pr-3 text-slate-400">Length / MW</td>
                  <td className="py-1.5 pr-3">
                    {report.sequenceLength} aa · {report.molecularWeightKda} kDa
                  </td>
                  <td className="py-1.5">
                    {compareReport.sequenceLength} aa · {compareReport.molecularWeightKda} kDa
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 pr-3 text-slate-400">Theoretical pI / Charge (pH 7.0)</td>
                  <td className="py-1.5 pr-3">
                    pI {report.theoreticalPI} · {report.netChargeAtPh7 >= 0 ? `+${report.netChargeAtPh7}` : report.netChargeAtPh7}
                  </td>
                  <td className="py-1.5">
                    pI {compareReport.theoreticalPI} ·{' '}
                    {compareReport.netChargeAtPh7 >= 0 ? `+${compareReport.netChargeAtPh7}` : compareReport.netChargeAtPh7}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 pr-3 text-slate-400">GRAVY Hydropathy</td>
                  <td className="py-1.5 pr-3">{report.gravyScore}</td>
                  <td className="py-1.5">{compareReport.gravyScore}</td>
                </tr>
                <tr>
                  <td className="py-1.5 pr-3 text-slate-400">Secondary α / β (%)</td>
                  <td className="py-1.5 pr-3">
                    α {report.secondaryPercent.helix}% / β {report.secondaryPercent.sheet}%
                  </td>
                  <td className="py-1.5">
                    α {compareReport.secondaryPercent.helix}% / β {compareReport.secondaryPercent.sheet}%
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 pr-3 text-slate-400">Disulfide Bridges (S–S)</td>
                  <td className="py-1.5 pr-3">{report.disulfideCount}</td>
                  <td className="py-1.5">{compareReport.disulfideCount}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
