import { useState } from 'react';
import { BookOpen, ExternalLink, Info } from 'lucide-react';
import {
  INTERACTION_MECHANISMS,
  MATERIALS_LIBRARY,
  PHYSICAL_CONSTANTS,
  R04_DATA_VERSION,
  SCIENTIFIC_REFERENCES,
} from '../data/radiationData';
import {
  computeCsdaRangeCm,
  getChargedStoppingPower,
  getNeutronMacroscopicCrossSections,
  getPhotonAttenuation,
} from '../engine/radiationPhysics';

interface ScientificFoundationViewProps {
  lang: 'vi' | 'en';
}

type FoundationFamily = 'alpha' | 'beta' | 'gamma' | 'neutron';

export function ScientificFoundationView({ lang }: ScientificFoundationViewProps) {
  const isEn = lang === 'en';
  const [family, setFamily] = useState<FoundationFamily>('alpha');
  const [calcMaterialId, setCalcMaterialId] = useState<string>('water');
  const [calcEnergyMeV, setCalcEnergyMeV] = useState<number>(1.0);

  const foundation = INTERACTION_MECHANISMS[family];
  const calcMat = MATERIALS_LIBRARY.find((m) => m.id === calcMaterialId) ?? MATERIALS_LIBRARY[0];

  const liveSummary = (() => {
    if (family === 'alpha') {
      const s = getChargedStoppingPower(calcMat, 'alpha', Math.max(0.5, Math.min(12, calcEnergyMeV)));
      const r = computeCsdaRangeCm(calcMat, 'alpha', Math.max(0.5, Math.min(12, calcEnergyMeV)));
      return {
        primaryLabel: 'S/ρ (ASTAR)',
        primaryVal: `${s.totalCm2G.toFixed(1)} MeV·cm²/g`,
        secondaryLabel: 'LET · R_CSDA',
        secondaryVal: `${s.letKeVUm.toFixed(1)} keV/μm · ${(r * 1e4).toFixed(1)} μm`,
      };
    }
    if (family === 'beta') {
      const s = getChargedStoppingPower(calcMat, 'beta_minus', Math.max(0.05, Math.min(10, calcEnergyMeV)));
      const r = computeCsdaRangeCm(calcMat, 'beta_minus', Math.max(0.05, Math.min(10, calcEnergyMeV)));
      const radPct = (s.secondaryCm2G / Math.max(1e-9, s.totalCm2G)) * 100;
      return {
        primaryLabel: 'S/ρ (ESTAR)',
        primaryVal: `${s.totalCm2G.toFixed(3)} MeV·cm²/g`,
        secondaryLabel: isEn ? 'Bremsstrahlung · R_CSDA' : 'Bức xạ hãm · R_CSDA',
        secondaryVal: `${radPct.toFixed(2)}% · ${r.toFixed(3)} cm`,
      };
    }
    if (family === 'gamma') {
      const a = getPhotonAttenuation(calcMat, Math.max(0.02, Math.min(10, calcEnergyMeV)));
      return {
        primaryLabel: 'μ/ρ (XCOM)',
        primaryVal: `${a.totalMassCm2G.toFixed(4)} cm²/g`,
        secondaryLabel: 'μ · MFP (1/μ)',
        secondaryVal: `${a.linearMuCmInv.toFixed(4)} cm⁻¹ · ${a.meanFreePathCm.toFixed(2)} cm`,
      };
    }
    const n = getNeutronMacroscopicCrossSections(calcMat, Math.max(2.53e-8, Math.min(10, calcEnergyMeV)));
    return {
      primaryLabel: 'Σ_total (NCNR)',
      primaryVal: `${n.sigmaTotalCmInv.toFixed(4)} cm⁻¹`,
      secondaryLabel: 'Σ_el / Σ_cap · MFP',
      secondaryVal: `${n.sigmaElasticCmInv.toFixed(3)} / ${n.sigmaCaptureCmInv.toFixed(4)} cm⁻¹ · ${n.meanFreePathCm.toFixed(2)} cm`,
    };
  })();

  return (
    <div className="space-y-6">
      {/* Header & Family Switcher */}
      <div className="flex flex-col gap-4 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="font-mono text-xs text-cyan-400">
            R04-A · {isEn ? 'SCIENTIFIC FOUNDATION' : 'NỀN TẢNG KHOA HỌC'} · {R04_DATA_VERSION}
          </div>
          <h2 className="mt-1 font-display text-2xl font-medium text-cyan-50">
            {isEn ? foundation.title.en : foundation.title.vi}
          </h2>
          <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-slate-300">
            {isEn ? foundation.overview.en : foundation.overview.vi}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-cyan-500/20 bg-[#040814] p-1 shrink-0">
          {(
            [
              ['alpha', 'A. Alpha'],
              ['beta', 'B. Beta (e⁻/e⁺)'],
              ['gamma', 'C. Gamma'],
              ['neutron', 'D. Neutron'],
            ] as Array<[FoundationFamily, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFamily(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                family === id
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:bg-white/5 hover:text-cyan-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Tabular Reference Evaluator */}
      <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-cyan-300">
              {isEn ? 'Quick Reference Evaluator' : 'Tra cứu nhanh từ bảng NIST/ICRU'}
            </span>
            <select
              value={calcMaterialId}
              onChange={(e) => setCalcMaterialId(e.target.value)}
              className="rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 text-xs text-slate-100"
            >
              {MATERIALS_LIBRARY.map((m) => (
                <option key={m.id} value={m.id}>
                  {isEn ? m.name.en : m.name.vi} ({m.formula})
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>E (MeV):</span>
              <input
                type="number"
                step={family === 'neutron' ? '0.001' : '0.1'}
                min={family === 'neutron' ? 0.0000000253 : 0.05}
                max={12}
                value={calcEnergyMeV}
                onChange={(e) => setCalcEnergyMeV(Number(e.target.value) || 0.5)}
                className="w-24 rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-xs text-cyan-100 tabular-nums"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-6 font-mono text-xs tabular-nums">
            <div>
              <span className="text-slate-400">{liveSummary.primaryLabel}: </span>
              <span className="font-semibold text-cyan-300">{liveSummary.primaryVal}</span>
            </div>
            <div>
              <span className="text-slate-400">{liveSummary.secondaryLabel}: </span>
              <span className="font-semibold text-amber-300">{liveSummary.secondaryVal}</span>
            </div>
            <span className="text-[10px] text-emerald-300">REFERENCE / COMPUTED</span>
          </div>
        </div>
      </div>

      {/* Sub-sections: Definition, Mechanism, Formula, Variables, Applicability, Limits */}
      <div className="grid gap-5 lg:grid-cols-2">
        {foundation.subSections.map((sub) => (
          <article
            key={sub.id}
            className="flex flex-col justify-between rounded-xl border border-cyan-500/20 bg-[#0A1224] p-5"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-cyan-500/15 pb-3">
                <h3 className="font-display text-lg font-medium text-cyan-100">
                  {isEn ? sub.title.en : sub.title.vi}
                </h3>
                <span className="font-mono text-[10px] text-emerald-300 shrink-0">REFERENCE</span>
              </div>

              <div className="space-y-2.5 text-[13px] leading-relaxed">
                <p className="text-slate-200">
                  <strong className="text-cyan-300">
                    {isEn ? 'Definition: ' : 'Định nghĩa: '}
                  </strong>
                  {isEn ? sub.definition.en : sub.definition.vi}
                </p>
                <p className="text-slate-300">
                  <strong className="text-cyan-300">
                    {isEn ? 'Physical Mechanism: ' : 'Cơ chế vật lý: '}
                  </strong>
                  {isEn ? sub.mechanism.en : sub.mechanism.vi}
                </p>
              </div>

              <div className="rounded-lg border border-cyan-500/25 bg-[#040814] px-3.5 py-2.5 font-mono text-xs text-cyan-200">
                {sub.formulaLatex}
              </div>

              {/* Variables & Units Table */}
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
                  {isEn ? 'Variables & Units' : 'Biến số & Đơn vị'}
                </div>
                <div className="overflow-x-auto rounded-lg border border-cyan-500/15 bg-[#040814]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-cyan-500/15 text-slate-400">
                        <th className="px-2.5 py-1.5 font-mono">{isEn ? 'Symbol' : 'Ký hiệu'}</th>
                        <th className="px-2.5 py-1.5">{isEn ? 'Quantity' : 'Đại lượng'}</th>
                        <th className="px-2.5 py-1.5 font-mono">{isEn ? 'Unit' : 'Đơn vị'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sub.variables.map((v) => (
                        <tr key={v.symbol} className="border-b border-white/5 last:border-0">
                          <td className="px-2.5 py-1.5 font-mono text-cyan-300">{v.symbol}</td>
                          <td className="px-2.5 py-1.5 text-slate-200">{isEn ? v.name.en : v.name.vi}</td>
                          <td className="px-2.5 py-1.5 font-mono text-amber-300">{v.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-cyan-500/15 pt-3 text-xs">
              <p className="text-slate-300">
                <strong className="text-emerald-300">
                  {isEn ? 'Applicability: ' : 'Điều kiện áp dụng: '}
                </strong>
                {isEn ? sub.applicability.en : sub.applicability.vi}
              </p>
              <p className="text-slate-400">
                <strong className="text-amber-300">
                  {isEn ? 'Model Limits: ' : 'Giới hạn mô hình: '}
                </strong>
                {isEn ? sub.limitations.en : sub.limitations.vi}
              </p>
            </div>
          </article>
        ))}
      </div>

      {/* Physical Constants & Scientific References */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-cyan-100">
            <Info className="h-4 w-4 text-cyan-400" />
            <span>{isEn ? 'CODATA 2022 Physical Constants' : 'Hằng số Vật lý Chuẩn (CODATA 2022)'}</span>
          </div>
          <div className="mt-3 overflow-x-auto rounded-lg border border-cyan-500/15 bg-[#040814]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-cyan-500/15 text-slate-400">
                  <th className="px-3 py-2 font-mono">{isEn ? 'Symbol' : 'Ký hiệu'}</th>
                  <th className="px-3 py-2">{isEn ? 'Constant' : 'Hằng số'}</th>
                  <th className="px-3 py-2 font-mono">{isEn ? 'Value' : 'Giá trị'}</th>
                  <th className="px-3 py-2 font-mono">{isEn ? 'Unit' : 'Đơn vị'}</th>
                </tr>
              </thead>
              <tbody>
                {PHYSICAL_CONSTANTS.map((c) => (
                  <tr key={c.id} className="border-b border-white/5 last:border-0">
                    <td className="px-3 py-1.5 font-mono text-cyan-300">{c.symbol}</td>
                    <td className="px-3 py-1.5 text-slate-200">{isEn ? c.name.en : c.name.vi}</td>
                    <td className="px-3 py-1.5 font-mono text-slate-100 tabular-nums">
                      {c.value >= 1e5 || c.value < 1e-3 ? c.value.toExponential(6) : c.value}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-slate-400">{c.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-cyan-100">
            <BookOpen className="h-4 w-4 text-cyan-400" />
            <span>{isEn ? 'Verified Scientific References' : 'Nguồn tham khảo Khoa học xác thực'}</span>
          </div>
          <div className="mt-3 space-y-2.5">
            {SCIENTIFIC_REFERENCES.map((ref) => (
              <div
                key={ref.id}
                className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-cyan-300">{ref.code}</span>
                  <a
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300"
                  >
                    <span>{ref.identifier}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="mt-1 font-medium text-slate-100">{ref.title}</div>
                <p className="mt-1 text-slate-400">{isEn ? ref.scope.en : ref.scope.vi}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
