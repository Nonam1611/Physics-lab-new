import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, FlaskConical, Scale, ShieldCheck } from 'lucide-react';
import {
  PROVENANCE_META,
  buildCsvText,
  describeFunctionalGroupsForEquation,
  downloadDataFile,
  solveStoichiometry,
  type Level3TopicSummary,
} from './level3AnalysisEngine';

interface SharedLevel3PanelProps {
  topicId: string;
  topicTitleVi: string;
  report: Level3TopicSummary;
  quickEquations?: Array<{ label: string; eq: string; reactants: Array<{ amount: number; unit: 'mol' | 'g' }> }>;
}

type Level3Tab = 'stoich' | 'assumptions' | 'compare_export';

export function SharedLevel3Panel({
  topicId,
  topicTitleVi,
  report,
  quickEquations = [],
}: SharedLevel3PanelProps) {
  const [activeTab, setActiveTab] = useState<Level3Tab>('stoich');
  const [equationInput, setEquationInput] = useState(report.defaultEquation);
  const [reactantInputs, setReactantInputs] = useState<Array<{ amount: number; unit: 'mol' | 'g' }>>(
    report.defaultReactants
  );
  const [yieldPct, setYieldPct] = useState(100);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Sync default equation & stoichiometry reactants whenever topic or sub-reaction selection changes
  useEffect(() => {
    setEquationInput(report.defaultEquation);
    setReactantInputs(report.defaultReactants);
    setYieldPct(100);
    setExportNotice(null);
  }, [topicId, report.defaultEquation, report.defaultReactants]);

  const stoich = useMemo(
    () => solveStoichiometry(equationInput, reactantInputs, yieldPct),
    [equationInput, reactantInputs, yieldPct]
  );

  const functionalSummary = useMemo(
    () => describeFunctionalGroupsForEquation(equationInput),
    [equationInput]
  );

  const provMeta = PROVENANCE_META[report.provenance];

  const handleExportCsv = () => {
    const csv = buildCsvText(report.csvDataset);
    const filename = `${report.csvDataset.filenameBase || topicId}_level3.csv`;
    downloadDataFile('\uFEFF' + csv, filename, 'text/csv;charset=utf-8;');
    setExportNotice(`Đã xuất ${report.csvDataset.rows.length} dòng ra ${filename}`);
  };

  const handleExportJson = () => {
    const payload = {
      topicId,
      topicTitleVi,
      exportedAt: new Date().toISOString(),
      provenance: {
        code: report.provenance,
        ...provMeta,
      },
      assumptionsVi: report.assumptionsVi,
      initialVsFinal: report.initialVsFinal,
      stoichiometryAnalysis: {
        equationInput,
        balancedEquationVi: stoich.balancedEquationVi,
        valid: stoich.valid,
        allAtomsConserved: stoich.allAtomsConserved,
        yieldPct: stoich.yieldPct,
        limitingFormula: stoich.limitingFormula,
        reactants: stoich.reactantOutcomes,
        products: stoich.productOutcomes,
      },
      simulationSeries: {
        headers: report.csvDataset.headers,
        rows: report.csvDataset.rows,
      },
    };
    const filename = `${report.csvDataset.filenameBase || topicId}_level3.json`;
    downloadDataFile(JSON.stringify(payload, null, 2), filename, 'application/json;charset=utf-8;');
    setExportNotice(`Đã xuất dữ liệu khoa học JSON ra ${filename}`);
  };

  return (
    <section className="rounded-xl border border-cyan-500/25 bg-[#0A1224] text-xs">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2 font-mono">
          <Scale className="h-3.5 w-3.5 text-cyan-400" />
          <span className="font-semibold text-cyan-200">
            PHÂN TÍCH KHOA HỌC LEVEL 3 · {topicTitleVi.toUpperCase()}
          </span>
          <span className="text-slate-500">·</span>
          <span className="text-[11px] text-emerald-300" title={provMeta.descVi}>
            [{provMeta.shortTag}] {provMeta.labelVi}
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5 font-mono text-[11px]">
          {(
            [
              { id: 'stoich' as const, label: 'Cân bằng & Lượng chất' },
              { id: 'assumptions' as const, label: 'Nguồn & Giả thiết' },
              { id: 'compare_export' as const, label: 'Đầu–Cuối & Xuất dữ liệu' },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                activeTab === t.id
                  ? 'bg-cyan-400 text-[#040814] font-semibold'
                  : 'text-slate-300 hover:text-cyan-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Equation Balancing, Conservation & Limiting/Yield Stoichiometry */}
      {activeTab === 'stoich' && (
        <div className="p-4 space-y-4">
          {quickEquations.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-mono text-slate-400 mr-1">Mẫu nhanh:</span>
              {quickEquations.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => {
                    setEquationInput(q.eq);
                    setReactantInputs(q.reactants);
                  }}
                  className={`rounded border px-2 py-1 font-mono transition-colors ${
                    equationInput === q.eq
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
                      : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-3 lg:grid-cols-12">
            <div className="space-y-2.5 lg:col-span-5">
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-slate-400">
                  Phương trình phản ứng (dùng -&gt;, =, hoặc ⇌)
                </span>
                <input
                  type="text"
                  value={equationInput}
                  onChange={(e) => setEquationInput(e.target.value)}
                  placeholder="VD: N2 + H2 -> NH3"
                  className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100 focus:border-cyan-400 focus:outline-none"
                />
              </label>

              {/* Dynamic reactant quantity controls */}
              {stoich.reactantOutcomes.length > 0 && (
                <div className="space-y-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-2.5">
                  <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                    <span>LƯỢNG CHẤT THAM GIA BAN ĐẦU</span>
                    <span>Hiệu suất H = {yieldPct}%</span>
                  </div>
                  {stoich.reactantOutcomes.map((r, idx) => {
                    const inp = reactantInputs[idx] ?? { amount: r.coefficient, unit: 'mol' as const };
                    return (
                      <div key={r.formulaPlain + idx} className="grid grid-cols-[80px_1fr_58px] items-center gap-2">
                        <span className="font-mono text-cyan-200 truncate" title={r.formulaPlain}>
                          {r.formulaSubscript}
                        </span>
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          value={inp.amount}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setReactantInputs((prev) => {
                              const next = [...prev];
                              next[idx] = {
                                amount: Number.isFinite(val) ? val : 0,
                                unit: inp.unit,
                              };
                              return next;
                            });
                          }}
                          className="w-full rounded border border-cyan-500/30 bg-[#0A1224] px-2 py-1 font-mono tabular-nums text-cyan-100"
                        />
                        <select
                          value={inp.unit}
                          onChange={(e) => {
                            const nextUnit = e.target.value as 'mol' | 'g';
                            setReactantInputs((prev) => {
                              const next = [...prev];
                              next[idx] = { amount: inp.amount, unit: nextUnit };
                              return next;
                            });
                          }}
                          className="rounded border border-cyan-500/30 bg-[#0A1224] px-1.5 py-1 font-mono text-cyan-200"
                        >
                          <option value="mol">mol</option>
                          <option value="g">g</option>
                        </select>
                      </div>
                    );
                  })}

                  <label className="block pt-1">
                    <div className="flex justify-between font-mono text-[10px] text-slate-400">
                      <span>Hiệu suất phản ứng (%)</span>
                      <span className="tabular-nums text-emerald-300">{yieldPct.toFixed(0)}%</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      step={5}
                      value={yieldPct}
                      onChange={(e) => setYieldPct(Number(e.target.value))}
                      className="w-full accent-emerald-400"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Results & Conservation Verification */}
            <div className="space-y-3 lg:col-span-7">
              {!stoich.valid ? (
                <div className="flex items-start gap-2 rounded-lg border border-rose-400/45 bg-rose-500/10 p-3 text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                  <div className="space-y-1">
                    <div className="font-semibold">Dữ liệu hoặc phương trình chưa hợp lệ</div>
                    {stoich.validationErrors.map((err, i) => (
                      <p key={i}>• {err}</p>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-lg border border-cyan-400/35 bg-[#040814] p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                      <span className="text-sm font-bold text-cyan-200">{stoich.balancedEquationVi}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{stoich.allAtomsConserved ? 'Bảo toàn nguyên tử 100%' : 'Lệch cân bằng'}</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-300">
                      {stoich.conservation.map((c) => (
                        <span key={c.element} className={c.conserved ? 'text-emerald-300' : 'text-rose-300'}>
                          {c.element}: {c.lhsAtoms} = {c.rhsAtoms}
                        </span>
                      ))}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {stoich.chargeConservedNoteVi} · Nhóm chức: <span className="text-cyan-300">{functionalSummary}</span>
                    </div>
                  </div>

                  {/* Limiting / Excess / Product Table */}
                  <div className="overflow-x-auto rounded-lg border border-cyan-500/20 bg-[#040814]">
                    <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
                      <thead>
                        <tr className="border-b border-cyan-500/20 text-slate-400">
                          <th className="px-2.5 py-1.5 text-left">Chất</th>
                          <th className="px-2.5 py-1.5 text-left">Vai trò</th>
                          <th className="px-2.5 py-1.5 text-right">Ban đầu (mol)</th>
                          <th className="px-2.5 py-1.5 text-right">Lý thuyết / Phản ứng</th>
                          <th className="px-2.5 py-1.5 text-right">Sau PƯ (mol)</th>
                          <th className="px-2.5 py-1.5 text-right">Khối lượng (g)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cyan-500/10">
                        {stoich.reactantOutcomes.map((r, i) => (
                          <tr key={`r_${i}`}>
                            <td className="px-2.5 py-1.5 font-semibold text-cyan-200">{r.formulaSubscript}</td>
                            <td className="px-2.5 py-1.5">
                              <span className={r.role === 'limiting' ? 'text-amber-300' : 'text-slate-400'}>
                                {r.role === 'limiting' ? 'Hết trước (Limiting)' : 'Dư (Excess)'}
                              </span>
                            </td>
                            <td className="px-2.5 py-1.5 text-right text-slate-200">{r.initialMol.toFixed(4)}</td>
                            <td className="px-2.5 py-1.5 text-right text-slate-300">−{r.reactedOrFormedMol.toFixed(4)}</td>
                            <td className="px-2.5 py-1.5 text-right text-slate-200">{r.finalMol.toFixed(4)}</td>
                            <td className="px-2.5 py-1.5 text-right text-slate-300">{r.finalMassG.toFixed(2)}</td>
                          </tr>
                        ))}
                        {stoich.productOutcomes.map((p, i) => (
                          <tr key={`p_${i}`} className="bg-emerald-500/5">
                            <td className="px-2.5 py-1.5 font-semibold text-emerald-300">{p.formulaSubscript}</td>
                            <td className="px-2.5 py-1.5 text-emerald-300">Sản phẩm</td>
                            <td className="px-2.5 py-1.5 text-right text-slate-500">0.0000</td>
                            <td className="px-2.5 py-1.5 text-right text-cyan-200">{p.reactedOrFormedMol.toFixed(4)} (LT)</td>
                            <td className="px-2.5 py-1.5 text-right font-semibold text-emerald-300">{p.finalMol.toFixed(4)}</td>
                            <td className="px-2.5 py-1.5 text-right font-semibold text-emerald-300">{p.finalMassG.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Step-by-step derivation */}
                  <div className="space-y-1 rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5 text-[11px] text-slate-300">
                    {stoich.stepsVi.map((s, idx) => (
                      <p key={idx}>{s}</p>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Provenance, Modeling Assumptions & Limitations */}
      {activeTab === 'assumptions' && (
        <div className="p-4 space-y-3">
          <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>PHÂN LOẠI NGUỒN DỮ LIỆU CHỦ ĐẠO: {provMeta.shortTag}</span>
            </div>
            <p className="text-slate-200">{provMeta.descVi}</p>
          </div>

          <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-cyan-300">
              <FlaskConical className="h-3.5 w-3.5" />
              <span>GIẢ THIẾT MÔ HÌNH & PHƯƠNG TRÌNH CHI PHỐI</span>
            </div>
            <ul className="space-y-1 text-slate-300">
              {report.assumptionsVi.map((a, i) => (
                <li key={i}>• {a}</li>
              ))}
            </ul>
          </div>

          {report.validationWarnings.length > 0 && (
            <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 p-3 space-y-1 text-amber-200">
              <div className="font-mono text-[11px] font-semibold">GIỚI HẠN KHOA HỌC & CẢNH BÁO</div>
              {report.validationWarnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Initial vs. Final State Comparison & CSV/JSON Export */}
      {activeTab === 'compare_export' && (
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[11px] font-semibold text-cyan-300">
                SO SÁNH TRẠNG THÁI BAN ĐẦU ↔ HIỆN TẠI / CÂN BẰNG
              </div>
              <div className="text-[11px] text-slate-400">
                Bảng dữ liệu trích xuất gồm {report.csvDataset.rows.length} bản ghi ({report.csvDataset.headers.length} trường).
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 font-mono text-[11px] font-medium text-cyan-200 hover:bg-cyan-400 hover:text-[#040814]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Xuất CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 font-mono text-[11px] font-medium text-emerald-200 hover:bg-emerald-400 hover:text-[#040814]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Xuất JSON</span>
              </button>
            </div>
          </div>

          {exportNotice && (
            <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 font-mono text-[11px] text-emerald-200">
              {exportNotice}
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-cyan-500/20 bg-[#040814]">
            <table className="w-full border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-cyan-500/20 text-slate-400">
                  <th className="px-3 py-2 text-left">Đại lượng / Thông số</th>
                  <th className="px-3 py-2 text-right">Ban đầu (Initial)</th>
                  <th className="px-3 py-2 text-right">Cuối / Hiện tại (Final)</th>
                  <th className="px-3 py-2 text-right">Biến thiên (Δ)</th>
                  <th className="px-3 py-2 text-right">Nguồn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyan-500/10">
                {report.initialVsFinal.map((row, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 font-sans font-medium text-cyan-100">{row.labelVi}</td>
                    <td className="px-3 py-2 text-right text-slate-300">{row.initialVal}</td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-300">{row.finalVal}</td>
                    <td className="px-3 py-2 text-right text-amber-300">{row.deltaVal}</td>
                    <td className="px-3 py-2 text-right text-[10px] text-cyan-400">{row.provenance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
