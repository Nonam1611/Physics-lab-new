import { useMemo } from 'react';
import { AlertTriangle, ExternalLink, ShieldAlert } from 'lucide-react';
import {
  REFERENCE_SOURCES,
  SOLID_SPECS,
  type LogEntry,
  type ReactionEvent,
  type StoichiometryReport,
  type VesselMetrics,
  type VesselState,
} from './lab3dEngine';

export type Lab3DChartTab = 'equations' | 'stoichiometry' | 'redox' | 'charts' | 'log';

interface Lab3DChartsProps {
  vesselState: VesselState;
  metrics: VesselMetrics;
  lastEvents: ReactionEvent[];
  logs: LogEntry[];
  stoichiometryReport: StoichiometryReport;
  activeTab: Lab3DChartTab;
  onChangeTab: (tab: Lab3DChartTab) => void;
  isEn: boolean;
}

const ION_LABELS: Record<string, string> = {
  H: 'H⁺',
  OH: 'OH⁻',
  Na: 'Na⁺',
  K: 'K⁺',
  Cl: 'Cl⁻',
  SO4: 'SO₄²⁻',
  NO3: 'NO₃⁻',
  Ag: 'Ag⁺',
  Cu2: 'Cu²⁺',
  CuNH34: '[Cu(NH₃)₄]²⁺',
  Fe2: 'Fe²⁺',
  Fe3: 'Fe³⁺',
  FeSCN: '[Fe(SCN)]²⁺',
  Al3: 'Al³⁺',
  AlOH4: '[Al(OH)₄]⁻',
  Ba2: 'Ba²⁺',
  Ca2: 'Ca²⁺',
  Mg2: 'Mg²⁺',
  Zn2: 'Zn²⁺',
  CO3: 'CO₃²⁻',
  HCO3: 'HCO₃⁻',
  CH3COOH: 'CH₃COOH',
  CH3COO: 'CH₃COO⁻',
  NH4: 'NH₄⁺',
  NH3: 'NH₃',
  SCN: 'SCN⁻',
  Pb2: 'Pb²⁺',
  PbI4: '[PbI₄]²⁻',
  I: 'I⁻',
  Br: 'Br⁻',
  Br2: 'Br₂',
  I2aq: 'I₂',
  IO3: 'IO₃⁻',
  MnO4: 'MnO₄⁻',
  MnO42: 'MnO₄²⁻',
  Mn2: 'Mn²⁺',
  AgNH32: '[Ag(NH₃)₂]⁺',
};

export function Lab3DCharts({
  vesselState,
  metrics,
  lastEvents,
  logs,
  stoichiometryReport,
  activeTab,
  onChangeTab,
  isEn,
}: Lab3DChartsProps) {
  const oxCount = metrics.oxidationSteps.length;
  const alertCount = metrics.safetyAlerts.length;

  const tabs: Array<{ id: Lab3DChartTab; label: string }> = [
    { id: 'equations', label: isEn ? 'Reactions & Species' : 'Phương trình & Thành phần' },
    { id: 'stoichiometry', label: isEn ? 'Stoichiometry' : 'Tính toán' },
    {
      id: 'redox',
      label: isEn
        ? `Oxidation & Safety (${oxCount}/${alertCount})`
        : `Oxi hóa & An toàn (${oxCount}/${alertCount})`,
    },
    { id: 'charts', label: isEn ? 'pH & Temp History' : 'Đồ thị pH & Nhiệt độ' },
    { id: 'log', label: isEn ? `Experiment Log (${logs.length})` : `Nhật ký (${logs.length})` },
  ];

  const activeIons = useMemo(
    () =>
      Object.entries(vesselState.moles)
        .filter(([, mol]) => mol > 1e-5)
        .sort((a, b) => b[1] - a[1]),
    [vesselState.moles]
  );

  const activeSolids = useMemo(
    () =>
      Object.entries(vesselState.solids)
        .filter(([, mol]) => mol > 1e-5)
        .map(([k, mol]) => ({
          key: k,
          spec: SOLID_SPECS[k],
          mol,
          grams: mol * (SOLID_SPECS[k]?.molarMass ?? 0),
        })),
    [vesselState.solids]
  );

  // Build SVG polylines for pH(step) and T(step)
  const W = 760;
  const H = 200;
  const PAD = { top: 18, right: 48, bottom: 32, left: 46 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const chartData = useMemo(() => {
    const pts = logs.length > 0 ? logs : [{ step: 0, timeSec: 0, pH: 7, temperatureC: 25 }];
    const maxStep = Math.max(1, pts.length - 1);
    const minT = Math.min(0, ...pts.map((p) => p.temperatureC)) - 2;
    const maxT = Math.max(45, ...pts.map((p) => p.temperatureC)) + 5;
    const phLine = pts
      .map((p, i) => {
        const x = PAD.left + (i / maxStep) * plotW;
        const y = PAD.top + ((14 - Math.max(0, Math.min(14, p.pH))) / 14) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const tLine = pts
      .map((p, i) => {
        const x = PAD.left + (i / maxStep) * plotW;
        const y = PAD.top + ((maxT - p.temperatureC) / Math.max(1, maxT - minT)) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return { pts, phLine, tLine, minT, maxT };
  }, [logs]);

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
                  ? 'border border-cyan-400/40 bg-cyan-400/20 text-cyan-200'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'equations' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Executed reaction events */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              {isEn ? 'Latest Reaction Events' : 'Phản ứng vừa xảy ra'}
            </h3>
            {lastEvents.length === 0 ? (
              <p className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-xs text-slate-400">
                {isEn
                  ? 'Add reagents to the vessel to observe balanced chemical equations and thermal effects.'
                  : 'Thêm hóa chất vào bình để xem phương trình cân bằng và hiệu ứng nhiệt tương ứng.'}
              </p>
            ) : (
              lastEvents.map((ev, idx) => (
                <div
                  key={`${ev.id}-${idx}`}
                  className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                    <span className="font-semibold text-cyan-300">{ev.equation}</span>
                    {Math.abs(ev.enthalpyKj) > 0.01 && (
                      <span className={ev.enthalpyKj < 0 ? 'text-orange-300' : 'text-sky-300'}>
                        ΔH = {ev.enthalpyKj >= 0 ? '+' : ''}
                        {ev.enthalpyKj.toFixed(2)} kJ
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-slate-300">
                    {isEn ? ev.description.en : ev.description.vi}
                  </p>
                  {ev.sourceRef && (
                    <p className="mt-1 font-mono text-[10px] text-slate-500">
                      {isEn ? 'Ref:' : 'Nguồn:'} {ev.sourceRef}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Species inventory */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              {isEn ? 'Current Vessel Composition' : 'Thành phần hiện có trong bình'}
            </h3>
            <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 font-mono text-xs tabular-nums">
              {activeIons.length === 0 && activeSolids.length === 0 ? (
                <p className="font-sans text-slate-400">
                  {vesselState.volumeMl > 0
                    ? isEn ? 'Pure distilled water (H₂O).' : 'Nước cất tinh khiết (H₂O).'
                    : isEn ? 'Empty vessel.' : 'Bình đang rỗng.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {activeIons.length > 0 && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-slate-200">
                      {activeIons.map(([key, mol]) => (
                        <span key={key}>
                          <span className="text-cyan-300">{ION_LABELS[key] ?? key}:</span>{' '}
                          {(mol * 1000).toFixed(1)} mmol
                        </span>
                      ))}
                    </div>
                  )}
                  {activeSolids.length > 0 && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-cyan-500/15 pt-2 text-slate-200">
                      {activeSolids.map((s) => (
                        <span key={s.key} className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-sm border border-white/25"
                            style={{ backgroundColor: s.spec?.hex ?? '#E2E8F0' }}
                          />
                          <span>
                            {s.spec?.formula ?? s.key} ({s.grams.toFixed(2)} g)
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'stoichiometry' && (
        <div className="space-y-4">
          {stoichiometryReport.primaryEquation && (
            <div className="rounded-lg border border-cyan-500/20 bg-[#040814] px-3.5 py-2.5">
              <span className="mr-2 text-[11px] uppercase tracking-[0.1em] text-slate-400">
                {isEn ? 'Primary equation:' : 'Phương trình chính:'}
              </span>
              <span className="font-mono text-sm font-semibold text-cyan-300">
                {stoichiometryReport.primaryEquation}
              </span>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-cyan-500/15 bg-[#040814]">
            {stoichiometryReport.rows.length === 0 ? (
              <p className="p-4 text-xs text-slate-400">
                {isEn
                  ? 'Add reactants to compute limiting reagent, moles consumed/excess, and heat Q = m·c·ΔT.'
                  : 'Thêm hóa chất vào bình để tính toán chất hết/dư, số mol phản ứng và nhiệt lượng Q = m·c·ΔT.'}
              </p>
            ) : (
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead className="bg-[#0A1224] text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">{isEn ? 'Reagent' : 'Chất'}</th>
                    <th className="px-3 py-2 text-right font-medium">
                      {isEn ? 'Initial (mmol)' : 'Ban đầu (mmol)'}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {isEn ? 'Consumed (mmol)' : 'Đã pư (mmol)'}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {isEn ? 'Remaining (mmol)' : 'Còn lại (mmol)'}
                    </th>
                    <th className="px-3 py-2 font-medium">{isEn ? 'Status' : 'Trạng thái'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-500/10 text-slate-200">
                  {stoichiometryReport.rows.map((row) => {
                    const statusLabel =
                      row.status === 'limiting'
                        ? isEn ? '[LIMITING]' : '[HẾT]'
                        : row.status === 'excess'
                          ? isEn ? '[EXCESS]' : '[DƯ]'
                          : row.status === 'partial'
                            ? isEn ? '[PARTIAL]' : '[MỘT PHẦN]'
                            : isEn ? '[INERT]' : '[TRƠ]';
                    const statusTone =
                      row.status === 'limiting'
                        ? 'text-amber-300'
                        : row.status === 'excess'
                          ? 'text-emerald-300'
                          : 'text-slate-400';

                    return (
                      <tr key={row.formula}>
                        <td className="px-3 py-2">
                          <span className="font-semibold text-cyan-200">{row.formula}</span>
                          <span className="ml-2 font-sans text-[11px] text-slate-400">
                            {isEn ? row.name.en : row.name.vi}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">{row.initialMmol.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right text-cyan-300">
                          {row.consumedMmol.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right">{row.remainingMmol.toFixed(2)}</td>
                        <td className="px-3 py-2">
                          <span className={`font-semibold ${statusTone}`}>{statusLabel}</span>
                          <span className="ml-2 hidden font-sans text-[11px] text-slate-400 sm:inline">
                            {isEn ? row.note.en : row.note.vi}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-lg border border-cyan-500/15 bg-[#040814] px-4 py-3 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <dt className="text-[11px] text-slate-400">
                {isEn ? 'Solid / Precip.' : 'Rắn / Kết tủa'}
              </dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-slate-100">
                {stoichiometryReport.totalSolidG.toFixed(3)} g
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-400">{isEn ? 'Gas evolved' : 'Khí thoát'}</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-emerald-300">
                {stoichiometryReport.totalGasMl.toFixed(1)} mL
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-400">
                {isEn ? 'Solution mass' : 'm dung dịch'}
              </dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-slate-100">
                {stoichiometryReport.solutionMassG.toFixed(1)} g
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-400">ΔT (vs 25 °C)</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-amber-300">
                {stoichiometryReport.deltaTFromRefC >= 0 ? '+' : ''}
                {stoichiometryReport.deltaTFromRefC.toFixed(2)} °C
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-400">Q = m·c·ΔT</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-orange-300">
                {stoichiometryReport.estimatedHeatQKj >= 0 ? '+' : ''}
                {stoichiometryReport.estimatedHeatQKj.toFixed(3)} kJ
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-400">ΣΔH</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-sky-300">
                {stoichiometryReport.cumulativeEnthalpyKj >= 0 ? '+' : ''}
                {stoichiometryReport.cumulativeEnthalpyKj.toFixed(2)} kJ
              </dd>
            </div>
          </dl>

          {stoichiometryReport.theoreticalPbI2G > 0.001 && (
            <p className="rounded-lg border border-amber-400/30 bg-amber-950/20 px-3.5 py-2 font-mono text-xs tabular-nums text-amber-100">
              PbI₂ {isEn ? 'equilibrium at' : 'cân bằng Ksp(T) tại'}{' '}
              {vesselState.temperatureC.toFixed(1)} °C:{' '}
              {isEn ? 'solid' : 'kết tủa'}{' '}
              <span className="font-semibold text-amber-300">
                {metrics.precipitatedPbI2G.toFixed(3)} g
              </span>{' '}
              · {isEn ? 'dissolved' : 'hòa tan'}{' '}
              <span className="font-semibold text-cyan-200">
                {metrics.dissolvedPbI2G.toFixed(3)} g
              </span>{' '}
              · S(T) = {metrics.pbI2SolubilityGPer100Ml.toFixed(3)} g/100 mL
              {metrics.supersaturationRatio > 1.05
                ? ` · S/S₀ = ${metrics.supersaturationRatio.toFixed(2)}`
                : ''}
            </p>
          )}
        </div>
      )}

      {activeTab === 'redox' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Oxidation-state delta table */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              {isEn ? 'Oxidation-State Transitions' : 'Bảng thay đổi số oxi hóa'}
            </h3>
            <div className="overflow-auto rounded-lg border border-cyan-500/15 bg-[#040814]">
              {metrics.oxidationSteps.length === 0 ? (
                <p className="p-3 text-xs text-slate-400">
                  {isEn
                    ? 'No oxidation–reduction transfer detected in the current mixture (e.g., acid–base, precipitation, or Fe³⁺ + HNO₃).'
                    : 'Chưa ghi nhận chuyển electron oxi hóa–khử trong hỗn hợp hiện tại (ví dụ: trung hòa, kết tủa, hoặc Fe³⁺ + HNO₃).'}
                </p>
              ) : (
                <table className="w-full text-left font-mono text-xs tabular-nums">
                  <thead className="bg-[#0A1224] text-slate-400">
                    <tr>
                      <th className="px-3 py-2 font-medium">{isEn ? 'Element' : 'Nguyên tố'}</th>
                      <th className="px-3 py-2 font-medium">{isEn ? 'State Shift' : 'Số oxi hóa'}</th>
                      <th className="px-3 py-2 font-medium">{isEn ? 'Process' : 'Quá trình'}</th>
                      <th className="px-3 py-2 font-medium">e⁻</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cyan-500/10 text-slate-200">
                    {metrics.oxidationSteps.map((s, idx) => (
                      <tr key={`${s.element}-${s.from}-${s.to}-${idx}`}>
                        <td className="px-3 py-2 font-semibold text-cyan-300">{s.element}</td>
                        <td className="px-3 py-2">
                          {s.from} → {s.to}
                        </td>
                        <td className="px-3 py-2 font-sans text-xs">
                          <span className={s.role === 'oxidized' ? 'text-amber-300' : 'text-sky-300'}>
                            {s.role === 'oxidized'
                              ? isEn ? 'Oxidized (reducing agent)' : 'Oxi hóa (chất khử)'
                              : isEn ? 'Reduced (oxidizing agent)' : 'Khử (chất oxi hóa)'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-300">{s.electrons}e⁻</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {metrics.passivatedMetals.length > 0 && (
              <p className="rounded-lg border border-amber-400/35 bg-amber-950/20 px-3 py-2 text-xs text-amber-100">
                <span className="font-semibold">
                  [{isEn ? 'PASSIVATED' : 'THỤ ĐỘNG HÓA'}]
                </span>{' '}
                {metrics.passivatedMetals.join(', ')} —{' '}
                {isEn
                  ? 'oxide film prevents reaction in cold concentrated HNO₃/H₂SO₄. Heat above 45–50 °C or dilute.'
                  : 'màng oxit bảo vệ ngăn phản ứng trong HNO₃/H₂SO₄ đặc nguội. Đun nóng trên 45–50 °C hoặc pha loãng để phá màng.'}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-400">
              <span>{isEn ? 'Curriculum references:' : 'Nguồn tham khảo:'}</span>
              {REFERENCE_SOURCES.map((src) => (
                <a
                  key={src.name}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                >
                  <span>{src.name}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          </div>

          {/* Safety Alerts panel */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              {isEn ? 'Laboratory Safety & Hazards' : 'Cảnh báo an toàn phòng thí nghiệm'}
            </h3>
            {metrics.safetyAlerts.length === 0 ? (
              <p className="rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-xs text-slate-400">
                {isEn
                  ? 'No active high-severity hazard triggered. Standard lab goggles and coat still recommended.'
                  : 'Chưa có cảnh báo nguy hiểm mức cao. Vẫn khuyến nghị đeo kính bảo hộ và áo choàng thí nghiệm.'}
              </p>
            ) : (
              <div className="space-y-2">
                {metrics.safetyAlerts.map((alert) => {
                  const isDanger = alert.severity === 'danger';
                  return (
                    <div
                      key={alert.code}
                      className={`rounded-lg border p-3 text-xs ${
                        isDanger
                          ? 'border-red-400/40 bg-red-950/35 text-red-100'
                          : 'border-amber-400/35 bg-amber-950/25 text-amber-100'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {isDanger ? (
                          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold">
                              [{isDanger ? (isEn ? 'DANGER' : 'NGUY HIỂM') : (isEn ? 'CAUTION' : 'LƯU Ý')}]{' '}
                              {isEn ? alert.title.en : alert.title.vi}
                            </span>
                            <span className="font-mono text-[10px] opacity-80">{alert.source}</span>
                          </div>
                          <p className="mt-1 opacity-90">
                            {isEn ? alert.guidance.en : alert.guidance.vi}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'charts' && (
        <div>
          <svg viewBox={`0 0 ${W} ${H}`} className="h-[200px] w-full">
            {[0, 3.5, 7, 10.5, 14].map((p) => {
              const y = PAD.top + ((14 - p) / 14) * plotH;
              return (
                <g key={p}>
                  <line
                    x1={PAD.left}
                    x2={PAD.left + plotW}
                    y1={y}
                    y2={y}
                    stroke={p === 7 ? 'rgba(34,211,238,0.28)' : 'rgba(148,163,184,0.1)'}
                    strokeDasharray={p === 7 ? '4 4' : undefined}
                  />
                  <text x={PAD.left - 8} y={y + 4} textAnchor="end" fill="#67E8F9" fontSize="10" fontFamily="monospace">
                    {p.toFixed(0)}
                  </text>
                </g>
              );
            })}
            {[0, 0.5, 1].map((f) => {
              const tv = chartData.minT + f * (chartData.maxT - chartData.minT);
              const y = PAD.top + (1 - f) * plotH;
              return (
                <text key={f} x={PAD.left + plotW + 8} y={y + 4} textAnchor="start" fill="#FBBF24" fontSize="10" fontFamily="monospace">
                  {tv.toFixed(0)}°C
                </text>
              );
            })}
            <polyline fill="none" stroke="#22D3EE" strokeWidth="2.3" points={chartData.phLine} />
            <polyline fill="none" stroke="#F59E0B" strokeWidth="2.3" strokeDasharray="5 3" points={chartData.tLine} />
            <text x={PAD.left} y={H - 8} fill="#94A3B8" fontSize="10" fontFamily="monospace">
              {isEn ? 'Step 1' : 'Bước 1'}
            </text>
            <text x={PAD.left + plotW} y={H - 8} textAnchor="end" fill="#94A3B8" fontSize="10" fontFamily="monospace">
              {isEn ? `Step ${chartData.pts.length}` : `Bước ${chartData.pts.length}`}
            </text>
          </svg>
          <div className="mt-1 flex items-center gap-5 font-mono text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-cyan-400" /> pH
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-amber-400" /> {isEn ? 'Temperature (°C)' : 'Nhiệt độ (°C)'}
            </span>
          </div>
        </div>
      )}

      {activeTab === 'log' && (
        <div className="max-h-[220px] overflow-auto rounded-lg border border-cyan-500/15 bg-[#040814]">
          {logs.length === 0 ? (
            <p className="p-4 text-xs text-slate-400">
              {isEn ? 'No actions logged yet.' : 'Chưa có thao tác nào được ghi lại.'}
            </p>
          ) : (
            <table className="w-full text-left font-mono text-xs tabular-nums">
              <thead className="sticky top-0 bg-[#0A1224] text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">#</th>
                  <th className="px-3 py-2 font-medium">{isEn ? 'Action' : 'Thao tác'}</th>
                  <th className="px-3 py-2 font-medium">pH</th>
                  <th className="px-3 py-2 font-medium">T (°C)</th>
                  <th className="px-3 py-2 font-medium">ΔH (kJ)</th>
                  <th className="px-3 py-2 font-medium">{isEn ? 'Solid (g)' : 'Rắn (g)'}</th>
                  <th className="px-3 py-2 font-medium">{isEn ? 'Gas (mL)' : 'Khí (mL)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyan-500/10 text-slate-200">
                {logs.map((row) => (
                  <tr key={row.step}>
                    <td className="px-3 py-1.5 text-slate-400">{row.step}</td>
                    <td className="px-3 py-1.5 font-sans text-xs">{row.actionLabel}</td>
                    <td className="px-3 py-1.5 text-cyan-300">{row.pH.toFixed(2)}</td>
                    <td className="px-3 py-1.5 text-amber-300">{row.temperatureC.toFixed(1)}</td>
                    <td className="px-3 py-1.5">{row.enthalpyKj.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{row.precipitateG.toFixed(2)}</td>
                    <td className="px-3 py-1.5">{row.gasMl.toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
