import { useMemo, useState } from 'react';
import { AlertTriangle, Layers, Sigma, Zap } from 'lucide-react';
import {
  ALPHA_S_MZ,
  COLOR_CHARGE_META,
  GLUON_OCTET_STATES,
  MZ_MASS_GEV,
  QCD_LAGRANGIAN_TERMS,
} from '../data/quarkData';
import { computeRunningAlphaS } from '../engine/qcdPhysics';
import type { ColorChargeId } from '../types';
import { QuarkStatusBadge } from './QuarkStatusBadge';

interface QcdExplorerViewProps {
  lang: 'vi' | 'en';
}

export function QcdExplorerView({ lang }: QcdExplorerViewProps) {
  const isEn = lang === 'en';
  const [selectedLagrangianId, setSelectedLagrangianId] = useState(QCD_LAGRANGIAN_TERMS[0].id);
  const [selectedGluonIdx, setSelectedGluonIdx] = useState<number>(1);
  const [qScaleGeV, setQScaleGeV] = useState<number>(MZ_MASS_GEV);

  // Interactive 3-channel color tester
  const [c1, setC1] = useState<ColorChargeId>('r');
  const [c2, setC2] = useState<ColorChargeId>('g');
  const [c3, setC3] = useState<ColorChargeId>('b');

  const colorVecSum = useMemo(() => {
    const v1 = COLOR_CHARGE_META[c1].rgbVector;
    const v2 = COLOR_CHARGE_META[c2].rgbVector;
    const v3 = COLOR_CHARGE_META[c3].rgbVector;
    return [v1[0] + v2[0] + v3[0], v1[1] + v2[1] + v3[1], v1[2] + v2[2] + v3[2]];
  }, [c1, c2, c3]);
  const isBaryonSinglet =
    (colorVecSum[0] === 1 && colorVecSum[1] === 1 && colorVecSum[2] === 1) ||
    (colorVecSum[0] === -1 && colorVecSum[1] === -1 && colorVecSum[2] === -1);

  const runningAlpha = useMemo(() => computeRunningAlphaS(qScaleGeV), [qScaleGeV]);

  // Sample curve points on log10(Q) from 0.5 GeV to 1000 GeV
  const curvePoints = useMemo(() => {
    const minLog = Math.log10(0.5);
    const maxLog = Math.log10(1000);
    const pts: Array<{ q: number; a: number; nonPert: boolean; x: number; y: number }> = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const logQ = minLog + (i / steps) * (maxLog - minLog);
      const q = Math.pow(10, logQ);
      const res = computeRunningAlphaS(q);
      const x = 52 + (i / steps) * 488;
      const y = 188 - Math.min(0.65, res.alphaS) / 0.65 * 155;
      pts.push({ q, a: res.alphaS, nonPert: res.nonPerturbative, x, y });
    }
    return pts;
  }, []);

  const currentX = useMemo(() => {
    const minLog = Math.log10(0.5);
    const maxLog = Math.log10(1000);
    const norm = Math.max(0, Math.min(1, (Math.log10(qScaleGeV) - minLog) / (maxLog - minLog)));
    return 52 + norm * 488;
  }, [qScaleGeV]);

  const currentY = 188 - (Math.min(0.65, runningAlpha.alphaS) / 0.65) * 155;

  const selectedTerm =
    QCD_LAGRANGIAN_TERMS.find((t) => t.id === selectedLagrangianId) ?? QCD_LAGRANGIAN_TERMS[0];
  const selectedGluon =
    GLUON_OCTET_STATES.find((g) => g.index === selectedGluonIdx) ?? GLUON_OCTET_STATES[0];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-cyan-100">
              {isEn
                ? 'QP-03 · Quantum Chromodynamics (SU(3)_c, Gluon Octet & Running Coupling)'
                : 'QP-03 · Sắc động lực học Lượng tử (SU(3)_c, Bát trọng Gluon & α_s chạy)'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isEn
                ? 'Educational QCD gauge framework — perturbative 1-loop running & conceptual strong-force theory without claiming a non-perturbative lattice solver.'
                : 'Nền tảng QCD giáo dục — dùng xấp xỉ chạy 1-vòng nhiễu loạn & lý thuyết chuẩn SU(3)_c, không tuyên bố giải phi nhiễu loạn toàn phần.'}
            </p>
          </div>
          <QuarkStatusBadge status="REFERENCE" />
        </div>
      </div>

      {/* Section A + B: Color Charge & 8 Gluon Octet */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* A. Color Charge & Singlet Tester */}
        <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-cyan-300" />
              <h3 className="text-sm font-semibold text-cyan-100">
                {isEn ? 'A. Color Charge & Color-Singlet States' : 'A. Điện tích Màu & Đơn sắc Màu'}
              </h3>
            </div>
            <QuarkStatusBadge status="REFERENCE" />
          </div>

          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
            {isEn
              ? 'Important: "Red, Green, Blue" are mathematical SU(3)_c quantum numbers, NOT optical light colors.'
              : 'Lưu ý quan trọng: "Đỏ, Lục, Lam" là các nhãn số lượng tử toán học của nhóm SU(3)_c, KHÔNG phải màu sắc quang học nhìn thấy.'}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { label: 'q₁', val: c1, set: setC1 },
                { label: 'q₂', val: c2, set: setC2 },
                { label: 'q₃', val: c3, set: setC3 },
              ] as const
            ).map((item) => (
              <div key={item.label} className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
                <div className="font-mono text-[11px] text-slate-400">{item.label}</div>
                <select
                  aria-label={`Color ${item.label}`}
                  value={item.val}
                  onChange={(e) => item.set(e.target.value as ColorChargeId)}
                  className="mt-1 w-full rounded border border-cyan-500/30 bg-[#0A1224] px-1.5 py-1 font-mono text-xs text-cyan-100"
                >
                  {(['r', 'g', 'b', 'anti_r', 'anti_g', 'anti_b'] as ColorChargeId[]).map((cid) => (
                    <option key={cid} value={cid}>
                      {COLOR_CHARGE_META[cid].shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-slate-300">
                Vector [r, g, b] = [{colorVecSum.join(', ')}]
              </span>
              <QuarkStatusBadge status={isBaryonSinglet ? 'REFERENCE' : 'UNVALIDATED'} />
            </div>
            <p className={`mt-1.5 ${isBaryonSinglet ? 'text-emerald-300' : 'text-rose-300'}`}>
              {isBaryonSinglet
                ? isEn
                  ? 'Color-neutral singlet state: observable hadron configuration permitted by SU(3)_c.'
                  : 'Trạng thái đơn sắc màu trung hòa: cấu hình hadron quan sát được hợp lệ theo SU(3)_c.'
                : isEn
                  ? 'Net color charge ≠ 0: cannot exist as an isolated free hadron.'
                  : 'Màu tổng khác 0: không thể tồn tại như hadron tự do cô lập.'}
            </p>
          </div>
        </div>

        {/* B. Eight Gluon States & Gluon vs Photon */}
        <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-300" />
              <h3 className="text-sm font-semibold text-cyan-100">
                {isEn ? 'B. Eight Gluon Octet States vs. QED Photon' : 'B. Bát trọng 8 Gluon vs. Photon QED'}
              </h3>
            </div>
            <QuarkStatusBadge status="REFERENCE" />
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {GLUON_OCTET_STATES.map((g) => (
              <button
                key={g.index}
                type="button"
                onClick={() => setSelectedGluonIdx(g.index)}
                className={`rounded-lg border p-2 text-left font-mono transition-colors ${
                  selectedGluonIdx === g.index
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
                }`}
              >
                <div className="text-xs font-bold">{g.label}</div>
                <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                  {g.colorCombination}
                </div>
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-amber-400/30 bg-[#040814] p-2.5 text-xs">
            <span className="font-mono font-semibold text-amber-300">
              {selectedGluon.label} = {selectedGluon.colorCombination}
            </span>
            <span className="mx-2 text-slate-500">·</span>
            <span className="text-slate-300">
              {isEn ? selectedGluon.note.en : selectedGluon.note.vi}
            </span>
          </div>

          {/* Photon vs Gluon Table */}
          <div className="overflow-x-auto rounded-lg border border-cyan-500/20 bg-[#040814]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-cyan-500/20 text-[11px] text-slate-400">
                <tr>
                  <th className="px-3 py-2">{isEn ? 'Property' : 'Đặc tính'}</th>
                  <th className="px-3 py-2 text-cyan-300">Photon (γ · QED U(1))</th>
                  <th className="px-3 py-2 text-amber-300">Gluon (g · QCD SU(3)_c)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyan-500/10 text-slate-300">
                <tr>
                  <td className="px-3 py-1.5 text-slate-400">{isEn ? 'Gauge Charge' : 'Điện tích chuẩn'}</td>
                  <td className="px-3 py-1.5">{isEn ? 'Neutral (Q = 0)' : 'Trung hòa (Q = 0)'}</td>
                  <td className="px-3 py-1.5">{isEn ? 'Carries color–anticolor (8 states)' : 'Mang màu–phản màu (8 trạng thái)'}</td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-slate-400">{isEn ? 'Self-Interaction' : 'Tự tương tác'}</td>
                  <td className="px-3 py-1.5">{isEn ? 'No direct γ–γ vertex' : 'Không tự tương tác trực tiếp'}</td>
                  <td className="px-3 py-1.5">{isEn ? 'Direct 3-gluon & 4-gluon vertices' : 'Tự tương tác 3-gluon & 4-gluon mạnh'}</td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-slate-400">{isEn ? 'Effective Range' : 'Tầm tác dụng'}</td>
                  <td className="px-3 py-1.5">{isEn ? 'Infinite (1/r² force)' : 'Vô hạn (lực 1/r²)'}</td>
                  <td className="px-3 py-1.5">{isEn ? 'Confined inside hadrons (~1 fm)' : 'Bị giam cầm trong hadron (~1 fm)'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Section C: QCD Lagrangian & Running Coupling */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* QCD Lagrangian Breakdown */}
        <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sigma className="h-4 w-4 text-violet-300" />
              <h3 className="text-sm font-semibold text-cyan-100">
                {isEn ? 'C1. QCD Lagrangian Density' : 'C1. Mật độ Lagrangian QCD'}
              </h3>
            </div>
            <QuarkStatusBadge status="REFERENCE" />
          </div>

          <div className="rounded-lg border border-violet-400/30 bg-[#040814] p-3 font-mono text-xs text-violet-200 overflow-x-auto">
            ℒ_QCD = −(1/4) G^a_(μν) G^(a μν) + ∑_f q̄_f (i γ^μ D_μ − m_f) q_f
          </div>

          <div className="flex flex-wrap gap-2">
            {QCD_LAGRANGIAN_TERMS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedLagrangianId(t.id)}
                className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors ${
                  selectedLagrangianId === t.id
                    ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                    : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-violet-400/50'
                }`}
              >
                {t.latex}
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-2">
            <div className="text-xs font-semibold text-cyan-100">
              {isEn ? selectedTerm.title.en : selectedTerm.title.vi}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isEn ? selectedTerm.meaning.en : selectedTerm.meaning.vi}
            </p>
            <div className="space-y-1 pt-1">
              {selectedTerm.variables.map((v) => (
                <div key={v.symbol} className="text-[11px] text-slate-400">
                  <span className="font-mono text-cyan-300">{v.symbol}</span>:{' '}
                  {isEn ? v.meaning.en : v.meaning.vi}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive Running Coupling α_s(Q) Curve */}
        <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-cyan-100">
                {isEn
                  ? 'C2. Running Strong Coupling α_s(Q): Asymptotic Freedom vs. Confinement'
                  : 'C2. Hằng số ghép mạnh chạy α_s(Q): Tự do Tiệm cận vs. Giam cầm'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isEn
                  ? `Anchored at α_s(M_Z = ${MZ_MASS_GEV} GeV) = ${ALPHA_S_MZ} (1-loop threshold-matched).`
                  : `Neo chuẩn tại α_s(M_Z = ${MZ_MASS_GEV} GeV) = ${ALPHA_S_MZ} (chạy 1-vòng theo ngưỡng vị).`}
              </p>
            </div>
            <QuarkStatusBadge status={runningAlpha.status} />
          </div>

          {/* Interactive Q Scale Slider */}
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
            <div className="flex-1 min-w-[200px]">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">
                  {isEn ? 'Momentum Scale Q (GeV)' : 'Thang xung lượng Q (GeV)'}
                </span>
                <span className="font-mono font-semibold text-cyan-200 tabular-nums">
                  {qScaleGeV < 10 ? qScaleGeV.toFixed(2) : qScaleGeV.toFixed(1)} GeV
                </span>
              </div>
              <input
                type="range"
                min={Math.log10(0.5)}
                max={Math.log10(1000)}
                step={0.01}
                value={Math.log10(qScaleGeV)}
                onChange={(e) => setQScaleGeV(Math.pow(10, Number(e.target.value)))}
                aria-label="Momentum scale Q"
                className="h-1.5 w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[0.7, 2.0, MZ_MASS_GEV, 500].map((presetQ) => (
                <button
                  key={presetQ}
                  type="button"
                  onClick={() => setQScaleGeV(presetQ)}
                  className="rounded border border-cyan-500/25 bg-[#0A1224] px-2 py-1 font-mono text-[11px] text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
                >
                  {presetQ === MZ_MASS_GEV ? 'M_Z' : `${presetQ} GeV`}
                </button>
              ))}
            </div>
          </div>

          {/* SVG Chart */}
          <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
            <svg viewBox="0 0 560 215" className="w-full h-auto">
              {/* Non-perturbative shaded zone Q < 1.2 GeV */}
              <rect x="52" y="25" width="58" height="163" fill="#F43F5E" fillOpacity="0.12" />
              <line x1="110" y1="25" x2="110" y2="188" stroke="#FB7185" strokeDasharray="3 3" />
              <text x="56" y="40" fill="#FDA4AF" fontSize="9.5" fontFamily="monospace">
                Q &lt; 1.2 GeV
              </text>
              <text x="56" y="52" fill="#FDA4AF" fontSize="9" fontFamily="monospace">
                Confinement
              </text>

              {/* Axes */}
              <line x1="52" y1="188" x2="540" y2="188" stroke="#334155" />
              <line x1="52" y1="25" x2="52" y2="188" stroke="#334155" />
              <text x="46" y="188" textAnchor="end" fill="#94A3B8" fontSize="9" fontFamily="monospace">0.0</text>
              <text x="46" y="116" textAnchor="end" fill="#94A3B8" fontSize="9" fontFamily="monospace">0.3</text>
              <text x="46" y="42" textAnchor="end" fill="#94A3B8" fontSize="9" fontFamily="monospace">0.6</text>

              <text x="52" y="203" fill="#94A3B8" fontSize="9" fontFamily="monospace">0.5</text>
              <text x="200" y="203" fill="#94A3B8" fontSize="9" fontFamily="monospace">5</text>
              <text x="380" y="203" fill="#94A3B8" fontSize="9" fontFamily="monospace">M_Z (91)</text>
              <text x="520" y="203" fill="#94A3B8" fontSize="9" fontFamily="monospace">1000 GeV</text>

              {/* Curve */}
              <polyline
                fill="none"
                stroke="#22D3EE"
                strokeWidth="2.5"
                points={curvePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              />

              {/* Crosshair */}
              <line x1={currentX} y1="25" x2={currentX} y2="188" stroke="#FBBF24" strokeDasharray="3 3" />
              <circle
                cx={currentX}
                cy={currentY}
                r="5.5"
                fill={runningAlpha.nonPerturbative ? '#FB7185' : '#FBBF24'}
                stroke="#040814"
                strokeWidth="1.5"
              />
            </svg>
          </div>

          {/* Readout */}
          <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
            <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
              <div className="text-[10px] text-slate-400">α_s(Q)</div>
              <div className="text-cyan-200 font-semibold">
                {runningAlpha.nonPerturbative
                  ? `>${runningAlpha.alphaS.toFixed(2)} (non-pert.)`
                  : runningAlpha.alphaS.toFixed(4)}
              </div>
            </div>
            <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
              <div className="text-[10px] text-slate-400">n_f ({isEn ? 'active flavors' : 'vị hoạt động'})</div>
              <div className="text-slate-100">{runningAlpha.activeFlavors}</div>
            </div>
            <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2">
              <div className="text-[10px] text-slate-400">β₀ = 11 − 2n_f/3</div>
              <div className="text-slate-100">{runningAlpha.beta0.toFixed(2)}</div>
            </div>
          </div>

          <div
            className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
              runningAlpha.nonPerturbative
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : 'border-cyan-500/20 bg-[#040814] text-slate-300'
            }`}
          >
            {runningAlpha.nonPerturbative && (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>{isEn ? runningAlpha.note.en : runningAlpha.note.vi}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
