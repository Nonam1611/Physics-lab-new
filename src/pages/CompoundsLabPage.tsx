import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Beaker,
  CheckCircle2,
  Copy,
  Flame,
  FlaskConical,
  Gauge,
  Moon,
  Scale,
  Snowflake,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  CURATED_COMPOUND_CHIPS,
  analyzeCompoundFull,
} from '../chemistry/compoundAnalytics';
import { IonicStructuralDiagram } from '../chemistry/components/IonicStructuralDiagram';
import {
  CURATED_REACTION_PRESETS,
  REACTION_GROUP_META,
  REACTION_LAB_GUIDES,
  REACTION_TYPES_CATALOG,
  analyzeReactionDeeply,
} from '../chemistry/reactionEngine';
import { getElementBySymbol } from '../chemistry/elements';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';

type CompoundsWorkbenchTab = 'compounds' | 'reactions' | 'catalog23';

function EnthalpyProfileSvg({
  deltaH,
  reactantLabel,
  productLabel,
  isLight,
}: {
  deltaH: number;
  reactantLabel: string;
  productLabel: string;
  isLight: boolean;
}) {
  const isExo = deltaH < -2;
  const isEndo = deltaH > 2;
  const reactY = isExo ? 68 : isEndo ? 124 : 96;
  const prodY = isExo ? 128 : isEndo ? 66 : 96;
  const peakY = Math.min(reactY, prodY) - 34;

  const axisStroke = isLight ? '#94A3B8' : '#475569';
  const textFg = isLight ? '#0F172A' : '#E2E8F0';
  const curveColor = isExo ? '#F97316' : isEndo ? '#38BDF8' : '#22D3EE';

  return (
    <svg viewBox="0 0 360 168" className="w-full max-h-[180px]" role="img" aria-label="Biểu đồ mức năng lượng phản ứng">
      {/* Axes */}
      <line x1="36" y1="16" x2="36" y2="148" stroke={axisStroke} strokeWidth="1.2" />
      <line x1="36" y1="148" x2="344" y2="148" stroke={axisStroke} strokeWidth="1.2" />
      <text x="12" y="88" transform="rotate(-90 12 88)" fontSize="10" fill={axisStroke} fontFamily="ui-monospace, monospace">
        Entanpi H
      </text>
      <text x="190" y="162" textAnchor="middle" fontSize="10" fill={axisStroke} fontFamily="ui-monospace, monospace">
        Tiến trình phản ứng
      </text>

      {/* Reactant plateau */}
      <line x1="50" y1={reactY} x2="112" y2={reactY} stroke={textFg} strokeWidth="2.4" />
      <text x="81" y={reactY - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill={textFg}>
        {reactantLabel.length > 18 ? `${reactantLabel.slice(0, 16)}…` : reactantLabel}
      </text>

      {/* Product plateau */}
      <line x1="242" y1={prodY} x2="318" y2={prodY} stroke={textFg} strokeWidth="2.4" />
      <text x="280" y={prodY - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill={textFg}>
        {productLabel.length > 18 ? `${productLabel.slice(0, 16)}…` : productLabel}
      </text>

      {/* Smooth activation curve */}
      <path
        d={`M 112 ${reactY} C 146 ${reactY}, 152 ${peakY}, 178 ${peakY} C 206 ${peakY}, 212 ${prodY}, 242 ${prodY}`}
        fill="none"
        stroke={curveColor}
        strokeWidth="2.4"
      />
      <text x="178" y={peakY - 6} textAnchor="middle" fontSize="9.5" fill={curveColor} fontFamily="ui-monospace, monospace">
        Trạng thái chuyển tiếp (Ea)
      </text>

      {/* Dashed reference line from reactant level */}
      <line x1="112" y1={reactY} x2="236" y2={reactY} stroke={axisStroke} strokeWidth="1" strokeDasharray="3 3" />

      {/* Delta H arrow */}
      {Math.abs(prodY - reactY) > 6 && (
        <g>
          <line x1="224" y1={reactY} x2="224" y2={prodY} stroke={curveColor} strokeWidth="1.8" />
          <polygon
            points={
              prodY > reactY
                ? `224,${prodY} 220,${prodY - 6} 228,${prodY - 6}`
                : `224,${prodY} 220,${prodY + 6} 228,${prodY + 6}`
            }
            fill={curveColor}
          />
          <text
            x="218"
            y={(reactY + prodY) / 2 + 3}
            textAnchor="end"
            fontSize="10"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
            fill={curveColor}
          >
            ΔH = {deltaH > 0 ? `+${deltaH}` : deltaH} kJ
          </text>
        </g>
      )}
    </svg>
  );
}

export function CompoundsLabPage() {
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');
  const [activeTab, setActiveTab] = useState<CompoundsWorkbenchTab>('reactions');

  // Tab 1: Compound inspector state
  const [compoundInput, setCompoundInput] = useState<string>('NH4Cl');
  const [molarity, setMolarity] = useState<number>(0.1);

  // Tab 2: Reaction balancer & analyzer state
  const [reactionInput, setReactionInput] = useState<string>('FeS2 + O2 -> Fe2O3 + SO2');
  const [copiedEq, setCopiedEq] = useState<boolean>(false);

  // Tab 3: Filter for 23 reaction catalog
  const [groupFilter, setGroupFilter] = useState<'ALL' | 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI'>('ALL');

  const isLight = themeMode === 'light';
  const pageBg = isLight ? 'bg-[#F8FAFC] text-slate-900' : 'bg-[#070B14] text-slate-100';
  const panelBg = isLight
    ? 'border-slate-200 bg-white'
    : 'border-cyan-500/20 bg-[#0B1220]';
  const subBoxBg = isLight
    ? 'border-slate-200 bg-slate-50/90'
    : 'border-slate-800 bg-[#080F1D]';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const compoundReport = useMemo(
    () => analyzeCompoundFull(compoundInput || 'H2O', molarity),
    [compoundInput, molarity]
  );

  const reactionAnalysis = useMemo(
    () => analyzeReactionDeeply(reactionInput, molarity),
    [reactionInput, molarity]
  );

  const filteredCatalog = useMemo(
    () =>
      REACTION_TYPES_CATALOG.filter((item) => groupFilter === 'ALL' || item.groupId === groupFilter),
    [groupFilter]
  );

  const handleInspectSpecies = (formulaPlain: string) => {
    setCompoundInput(formulaPlain);
    setActiveTab('compounds');
  };

  const handleAnalyzeExample = (rawEq: string) => {
    setReactionInput(rawEq);
    setActiveTab('reactions');
  };

  const handleCopyBalanced = async () => {
    if (!reactionAnalysis?.balanced.valid) return;
    try {
      await navigator.clipboard.writeText(reactionAnalysis.balanced.balancedStringSubscript);
      setCopiedEq(true);
      window.setTimeout(() => setCopiedEq(false), 1800);
    } catch {
      // Clipboard blocked in some embedded contexts
    }
  };

  return (
    <div
      className={`min-h-[calc(100vh-4rem)] ${pageBg}`}
      style={{
        backgroundImage: isLight
          ? 'linear-gradient(to right, rgba(15,23,42,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.03) 1px, transparent 1px)'
          : 'linear-gradient(to right, rgba(34,211,238,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.04) 1px, transparent 1px)',
        backgroundSize: '36px 36px',
      }}
    >
      {/* Top Unified Sub-Header matching ChemLab tabs */}
      <div
        className={`border-b px-4 py-3 sm:px-6 ${
          isLight ? 'border-slate-200 bg-white/95' : 'border-cyan-500/20 bg-[#0A101E]/95'
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/10 text-cyan-400">
              <FlaskConical className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight sm:text-lg">
                Hợp chất, Nhóm chức &amp; Phản ứng Hoá học
              </h1>
              <p className={`text-[11px] font-mono ${mutedText}`}>
                CTCT chất Ion &amp; Cộng hoá trị · Thang pH · Cân bằng PTHH · Biến thiên ΔH° · 23 kiểu phản ứng
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented workbench tabs */}
            <div
              className={`inline-flex items-center rounded-lg border p-0.5 text-xs ${
                isLight ? 'border-slate-300 bg-slate-100' : 'border-slate-700 bg-[#070B14]'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTab('reactions')}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                  activeTab === 'reactions'
                    ? 'bg-cyan-500/20 text-cyan-400'
                    : `${mutedText} hover:text-cyan-400`
                }`}
              >
                Cân bằng &amp; Phản ứng
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('compounds')}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                  activeTab === 'compounds'
                    ? 'bg-cyan-500/20 text-cyan-400'
                    : `${mutedText} hover:text-cyan-400`
                }`}
              >
                Hợp chất, Ion &amp; pH
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('catalog23')}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                  activeTab === 'catalog23'
                    ? 'bg-cyan-500/20 text-cyan-400'
                    : `${mutedText} hover:text-cyan-400`
                }`}
              >
                23 Kiểu Phản ứng &amp; An toàn
              </button>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setThemeMode((m) => (m === 'dark' ? 'light' : 'dark'))}
              className="h-8 gap-1.5 px-2.5 text-xs"
            >
              {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              <span>{isLight ? 'Tối' : 'Sáng'}</span>
            </Button>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {/* ============================================================
            TAB 1: COMPOUNDS, FUNCTIONAL GROUPS, IONIC CTCT & PH
           ============================================================ */}
        {activeTab === 'compounds' && (
          <div className="space-y-4">
            {/* Search & Molarity Controls */}
            <section className={`rounded-xl border p-4 ${panelBg}`}>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex-1 space-y-1.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Nhập công thức hợp chất (Acid, Base, Hydroxide, Oxide, Muối, Chất hữu cơ)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={compoundInput}
                      onChange={(e) => setCompoundInput(e.target.value)}
                      placeholder="VD: NH4Cl, Ca(OH)2, H2SO4, CuSO4, Al2O3, CH3COOH..."
                      className={`max-w-sm font-mono text-sm ${
                        isLight ? 'bg-slate-50 border-slate-300' : 'bg-[#070B14] border-slate-700'
                      }`}
                    />
                    <div className="flex items-center gap-3 text-xs">
                      <span className={mutedText}>Nồng độ C_M:</span>
                      <input
                        type="range"
                        min={0.001}
                        max={1}
                        step={0.005}
                        value={molarity}
                        onChange={(e) => setMolarity(Number(e.target.value))}
                        className="w-28 accent-cyan-400"
                      />
                      <span className="font-mono font-semibold tabular-nums text-cyan-400">
                        {molarity.toFixed(3)} M
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                  <span className={mutedText}>
                    Phân tử khối: <strong className="text-cyan-400">{compoundReport.molarMass} g/mol</strong>
                  </span>
                  <span className={mutedText}>·</span>
                  <span className={mutedText}>
                    Công thức chuẩn: <strong>{compoundReport.classification.formulaSubscript}</strong>
                  </span>
                </div>
              </div>

              {/* Quick curated compound chips */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {CURATED_COMPOUND_CHIPS.map((chip) => {
                  const active =
                    chip.formula.toLowerCase() ===
                    compoundReport.classification.formulaPlain.toLowerCase();
                  return (
                    <button
                      key={chip.formula}
                      type="button"
                      onClick={() => setCompoundInput(chip.formula)}
                      className={`rounded-md border px-2.5 py-1 text-left text-[11px] transition-colors ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-400'
                          : isLight
                            ? 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-500/50'
                            : 'border-slate-800 bg-[#080F1D] text-slate-300 hover:border-cyan-500/40'
                      }`}
                    >
                      <span className="font-mono font-bold">{chip.label}</span>{' '}
                      <span className={`text-[10px] ${mutedText}`}>· {chip.groupTag}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Main 2-column inspector */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left 7 cols: CTCT + Classification */}
              <div className="space-y-4 lg:col-span-7">
                {/* CTCT Ion / Covalent Diagram Card */}
                <section className={`rounded-xl border p-4 ${panelBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-500/20 pb-2.5">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                        Công thức cấu tạo (CTCT) — Chất Ion &amp; Cộng hoá trị
                      </span>
                      <p className={`mt-0.5 text-xs ${mutedText}`}>
                        {compoundReport.structure.bondingLabelVi}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-cyan-400">
                      {compoundReport.structure.ionicNotationText ?? compoundReport.structure.linearFormulaText}
                    </span>
                  </div>

                  <div className={`mt-3 rounded-lg border p-3 ${subBoxBg}`}>
                    <IonicStructuralDiagram diagram={compoundReport.structure} isLight={isLight} />
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
                      <span className={mutedText}>Biểu diễn tuyến tính:</span>
                      <strong className="text-cyan-400">
                        {compoundReport.structure.linearFormulaText}
                      </strong>
                    </div>
                    {compoundReport.structure.structuralNotes.map((note, idx) => (
                      <p key={idx} className={`leading-relaxed ${mutedText}`}>
                        • {note}
                      </p>
                    ))}
                  </div>
                </section>

                {/* Compound Classification & Composition */}
                <section className={`rounded-xl border p-4 ${panelBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-500/20 pb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Phân loại hợp chất &amp; Tính chất hoá học (VII.2 · VII.5)
                    </span>
                    <span className="font-mono text-xs font-semibold text-emerald-400">
                      {compoundReport.classification.categoryLabelVi}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
                    <div className={`rounded-lg border p-2.5 ${subBoxBg}`}>
                      <span className={`block text-[10px] uppercase tracking-wider ${mutedText}`}>
                        Phân nhóm &amp; Đặc điểm liên kết
                      </span>
                      <p className="mt-1 font-medium">
                        {compoundReport.classification.secondaryTags.join(' · ')}
                      </p>
                      <p className={`mt-1 text-[11px] leading-relaxed ${mutedText}`}>
                        {compoundReport.classification.structuralFeatureVi}
                      </p>
                    </div>
                    <div className={`rounded-lg border p-2.5 ${subBoxBg}`}>
                      <span className={`block text-[10px] uppercase tracking-wider ${mutedText}`}>
                        Tính tan &amp; Độ điện li
                      </span>
                      <p className="mt-1 font-medium">{compoundReport.classification.solubilityVi}</p>
                      <p className={`mt-1 text-[11px] leading-relaxed ${mutedText}`}>
                        {compoundReport.classification.electrolyteVi}
                      </p>
                    </div>
                  </div>

                  {/* Element Mass Composition */}
                  <div className="mt-3">
                    <span className={`text-[10.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                      Thành phần nguyên tố (% khối lượng)
                    </span>
                    <div className="mt-1.5 flex flex-wrap gap-2 font-mono text-[11px] tabular-nums">
                      {Object.entries(compoundReport.elementCounts).map(([sym, cnt]) => {
                        const el = getElementBySymbol(sym);
                        const pct =
                          compoundReport.molarMass > 0
                            ? ((el.atomicMass * cnt) / compoundReport.molarMass) * 100
                            : 0;
                        return (
                          <div key={sym} className={`rounded-md border px-2.5 py-1 ${subBoxBg}`}>
                            <strong style={{ color: el.cpkColor }}>{sym}</strong> ×{cnt} ·{' '}
                            <span>{pct.toFixed(1)}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-3 border-t border-slate-500/20 pt-2.5 text-xs">
                    <span className={`text-[10.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                      Phản ứng tiêu biểu
                    </span>
                    <ul className={`mt-1 space-y-0.5 text-[11.5px] ${mutedText}`}>
                      {compoundReport.classification.typicalReactionsVi.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  </div>
                </section>
              </div>

              {/* Right 5 cols: pH Scale + Functional Groups */}
              <div className="space-y-4 lg:col-span-5">
                {/* pH Scale Card */}
                <section className={`rounded-xl border p-4 ${panelBg}`}>
                  <div className="flex items-center justify-between border-b border-slate-500/20 pb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Độ pH dung dịch &amp; Chỉ thị màu
                    </span>
                    <span className="font-mono text-base font-bold tabular-nums text-cyan-400">
                      {compoundReport.ph.ph !== null
                        ? `pH = ${compoundReport.ph.ph.toFixed(2)}`
                        : 'Không tan'}
                    </span>
                  </div>

                  {/* Visual pH 0..14 bar */}
                  <div className="mt-3">
                    <div className="relative h-4 w-full overflow-hidden rounded-md border border-slate-700/60">
                      <div
                        className="h-full w-full"
                        style={{
                          background:
                            'linear-gradient(90deg, #EF4444 0%, #F97316 18%, #EAB308 35%, #22C55E 50%, #06B6D4 68%, #3B82F6 84%, #8B5CF6 100%)',
                        }}
                      />
                      {compoundReport.ph.ph !== null && (
                        <div
                          className="absolute top-0 bottom-0 w-1 -translate-x-1/2 bg-white shadow-[0_0_6px_rgba(0,0,0,0.85)]"
                          style={{ left: `${(compoundReport.ph.ph / 14) * 100}%` }}
                        />
                      )}
                    </div>
                    <div className={`mt-1 flex justify-between font-mono text-[10px] tabular-nums ${mutedText}`}>
                      <span>0 · Acid mạnh</span>
                      <span>7 · Trung tính</span>
                      <span>14 · Kiềm mạnh</span>
                    </div>
                  </div>

                  <div className={`mt-3 grid grid-cols-2 gap-2 text-[11.5px]`}>
                    <div className={`rounded-lg border p-2 ${subBoxBg}`}>
                      <span className={`block text-[10px] ${mutedText}`}>Quỳ tím</span>
                      <strong className="mt-0.5 block">{compoundReport.ph.litmusColorVi}</strong>
                    </div>
                    <div className={`rounded-lg border p-2 ${subBoxBg}`}>
                      <span className={`block text-[10px] ${mutedText}`}>Phenolphthalein</span>
                      <strong className="mt-0.5 block">
                        {compoundReport.ph.phenolphthaleinColorVi}
                      </strong>
                    </div>
                    {compoundReport.ph.hConcentration !== null && (
                      <>
                        <div className={`rounded-lg border p-2 font-mono tabular-nums ${subBoxBg}`}>
                          <span className={`block text-[10px] font-sans ${mutedText}`}>[H⁺]</span>
                          <strong>{compoundReport.ph.hConcentration.toExponential(2)} M</strong>
                        </div>
                        <div className={`rounded-lg border p-2 font-mono tabular-nums ${subBoxBg}`}>
                          <span className={`block text-[10px] font-sans ${mutedText}`}>[OH⁻]</span>
                          <strong>{compoundReport.ph.ohConcentration?.toExponential(2)} M</strong>
                        </div>
                      </>
                    )}
                  </div>

                  <p className={`mt-2.5 text-[11.5px] leading-relaxed ${mutedText}`}>
                    <strong className="text-cyan-400">{compoundReport.ph.mediumLabelVi}:</strong>{' '}
                    {compoundReport.ph.explanationVi}
                  </p>
                </section>

                {/* Functional Groups Recognition Card */}
                <section className={`rounded-xl border p-4 ${panelBg}`}>
                  <div className="flex items-center justify-between border-b border-slate-500/20 pb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Nhận diện Nhóm chức &amp; Đặc điểm cấu trúc (VII.1)
                    </span>
                    <span className="font-mono text-xs text-cyan-400">
                      {compoundReport.functionalGroups.length} nhóm
                    </span>
                  </div>

                  {compoundReport.functionalGroups.length > 0 ? (
                    <div className="mt-3 space-y-2.5">
                      {compoundReport.functionalGroups.map((g) => (
                        <div key={g.id} className={`rounded-lg border p-3 ${subBoxBg}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">
                              {g.nameVi}{' '}
                              <span className="font-mono text-cyan-400">({g.symbol})</span>
                            </span>
                            <span className={`font-mono text-[10.5px] ${mutedText}`}>
                              {g.countLabel} · {g.familyVi}
                            </span>
                          </div>
                          <p className={`mt-1 text-[11px] leading-relaxed ${mutedText}`}>
                            <strong className={isLight ? 'text-slate-800' : 'text-slate-200'}>
                              Liên hệ cấu trúc → tính chất:
                            </strong>{' '}
                            {g.structurePropertyLink}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className={`mt-3 text-xs leading-relaxed ${mutedText}`}>
                      Chất vô cơ không chứa nhóm chức hữu cơ đặc trưng. Tính chất hoá học được
                      quyết định bởi kiểu liên kết ({compoundReport.classification.secondaryTags.join(', ')}),
                      mạng tinh thể / điện tích ion và số oxi hoá trung tâm.
                    </p>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: CHEMICAL EQUATION BALANCER, ENTHALPY ΔH°, PH & REACTION ANALYSIS
           ============================================================ */}
        {activeTab === 'reactions' && (
          <div className="space-y-4">
            {/* Equation Input & Quick Presets */}
            <section className={`rounded-xl border p-4 ${panelBg}`}>
              <div className="flex flex-col gap-3 md:flex-row md:items-end">
                <div className="flex-1 space-y-1.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Hệ thống cân bằng &amp; Phân tích Phản ứng Hoá học (hỗ trợ "-&gt;", "=", "⇌")
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      value={reactionInput}
                      onChange={(e) => setReactionInput(e.target.value)}
                      placeholder="VD: FeS2 + O2 -> Fe2O3 + SO2  hoặc  KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O"
                      className={`flex-1 min-w-[260px] font-mono text-sm ${
                        isLight ? 'bg-slate-50 border-slate-300' : 'bg-[#070B14] border-slate-700'
                      }`}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopyBalanced}
                      disabled={!reactionAnalysis?.balanced.valid}
                      className="h-9 gap-1.5 text-xs"
                    >
                      {copiedEq ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedEq ? 'Đã chép PTHH' : 'Sao chép PTHH'}</span>
                    </Button>
                  </div>
                </div>
              </div>

              {/* Balanced Output Banner */}
              {reactionAnalysis && (
                <div
                  className={`mt-3 rounded-lg border px-4 py-3 ${
                    reactionAnalysis.balanced.valid
                      ? isLight
                        ? 'border-cyan-300 bg-cyan-50/70'
                        : 'border-cyan-500/35 bg-[#081224]'
                      : 'border-rose-500/40 bg-rose-950/20'
                  }`}
                >
                  {reactionAnalysis.balanced.valid ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className={`block text-[10px] font-semibold uppercase tracking-wider ${mutedText}`}>
                          Phương trình đã cân bằng chính xác (Phân số rút gọn tuyến tính)
                        </span>
                        <p className="mt-1 font-mono text-base font-bold tracking-wide text-cyan-400 sm:text-lg">
                          {reactionAnalysis.balanced.balancedStringSubscript}
                        </p>
                      </div>
                      <div className={`text-right text-[11px] ${mutedText}`}>
                        <span>Điều kiện gợi ý:</span>
                        <strong className={`block ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                          {reactionAnalysis.recommendedConditionsVi}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-rose-400">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{reactionAnalysis.balanced.errorVi}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Quick Curated Presets */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {CURATED_REACTION_PRESETS.map((preset) => {
                  const active = preset.equation === reactionInput;
                  return (
                    <button
                      key={preset.equation}
                      type="button"
                      onClick={() => setReactionInput(preset.equation)}
                      className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-400'
                          : isLight
                            ? 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-500/50'
                            : 'border-slate-800 bg-[#080F1D] text-slate-300 hover:border-cyan-500/40'
                      }`}
                    >
                      <span className="font-semibold block">{preset.title}</span>
                      <span className={`font-mono text-[10px] ${mutedText}`}>{preset.tag}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Detailed Reaction Analysis Grid */}
            {reactionAnalysis?.balanced.valid && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Left 7 cols: Reaction Classification + Reactant/Product Breakdown + Structural Changes */}
                <div className="space-y-4 lg:col-span-7">
                  {/* Matched Reaction Types (from 23-type system) */}
                  <section className={`rounded-xl border p-4 ${panelBg}`}>
                    <div className="flex items-center justify-between border-b border-slate-500/20 pb-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                        <Sparkles className="h-3.5 w-3.5" />
                        Tên loại phản ứng (Theo bảng 6 Nhóm · 23 Kiểu)
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('catalog23')}
                        className="text-[11px] font-medium text-cyan-400 hover:underline"
                      >
                        Xem đầy đủ 23 kiểu →
                      </button>
                    </div>

                    {reactionAnalysis.matchedTypes.length > 0 ? (
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {reactionAnalysis.matchedTypes.map((rt) => (
                          <div key={rt.id} className={`rounded-lg border p-2.5 text-xs ${subBoxBg}`}>
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-cyan-400">
                                #{rt.id} · {rt.nameVi}
                              </strong>
                              <span className={`font-mono text-[10px] ${mutedText}`}>
                                Nhóm {rt.groupId}
                              </span>
                            </div>
                            <p className={`mt-0.5 font-mono text-[10.5px] ${mutedText}`}>
                              {rt.generalForm}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className={`mt-2.5 text-xs ${mutedText}`}>
                        Phản ứng chuyển hoá hoá học đặc thù (xem chi tiết trao đổi nguyên tử và số oxi hoá bên dưới).
                      </p>
                    )}
                  </section>

                  {/* Reactants vs Products Classification + pH Shift */}
                  <section className={`rounded-xl border p-4 ${panelBg}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-500/20 pb-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                        <Beaker className="h-3.5 w-3.5" />
                        Phân tích chất Phản ứng &amp; Sản phẩm (Acid / Base / Oxide / Muối / Hydroxide)
                      </span>
                      <span className={`text-[10.5px] ${mutedText}`}>
                        Bấm vào từng chất để xem CTCT Ion &amp; Nhóm chức
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {/* Reactants */}
                      <div className="space-y-2">
                        <span className={`block text-[10.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                          Chất tham gia (Phản ứng)
                        </span>
                        {reactionAnalysis.reactantProfiles.map((sp) => (
                          <button
                            key={`r_${sp.formulaPlain}`}
                            type="button"
                            onClick={() => handleInspectSpecies(sp.formulaPlain)}
                            className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors hover:border-cyan-400 ${subBoxBg}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-cyan-400">
                                {sp.coefficient > 1 ? `${sp.coefficient} ` : ''}
                                {sp.formulaSubscript}
                              </span>
                              <span className="font-mono text-[10.5px] tabular-nums text-emerald-400">
                                {sp.phInfo.ph !== null ? `pH ≈ ${sp.phInfo.ph.toFixed(1)}` : sp.phInfo.mediumLabelVi}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] font-medium">
                              {sp.classification.categoryLabelVi}
                            </p>
                            <p className={`mt-0.5 text-[10.5px] ${mutedText}`}>
                              {sp.functionalGroups.length > 0
                                ? `Nhóm chức: ${sp.functionalGroups.map((g) => g.symbol).join(', ')} · `
                                : ''}
                              {sp.enthalpyFormationKjMol !== null
                                ? `ΔfH° = ${sp.enthalpyFormationKjMol} kJ/mol`
                                : 'ΔfH° chưa tra cứu'}
                            </p>
                          </button>
                        ))}
                      </div>

                      {/* Products */}
                      <div className="space-y-2">
                        <span className={`block text-[10.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                          Chất sản phẩm
                        </span>
                        {reactionAnalysis.productProfiles.map((sp) => (
                          <button
                            key={`p_${sp.formulaPlain}`}
                            type="button"
                            onClick={() => handleInspectSpecies(sp.formulaPlain)}
                            className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors hover:border-cyan-400 ${subBoxBg}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-violet-400">
                                {sp.coefficient > 1 ? `${sp.coefficient} ` : ''}
                                {sp.formulaSubscript}
                              </span>
                              <span className="font-mono text-[10.5px] tabular-nums text-emerald-400">
                                {sp.phInfo.ph !== null ? `pH ≈ ${sp.phInfo.ph.toFixed(1)}` : sp.phInfo.mediumLabelVi}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] font-medium">
                              {sp.classification.categoryLabelVi}
                            </p>
                            <p className={`mt-0.5 text-[10.5px] ${mutedText}`}>
                              {sp.classification.solubilityVi} ·{' '}
                              {sp.enthalpyFormationKjMol !== null
                                ? `ΔfH° = ${sp.enthalpyFormationKjMol} kJ/mol`
                                : 'ΔfH° chưa tra cứu'}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* pH Transition bar */}
                    <div className={`mt-3 rounded-lg border p-2.5 text-[11.5px] ${subBoxBg}`}>
                      <div className="flex items-center gap-1.5 font-semibold text-cyan-400">
                        <Gauge className="h-3.5 w-3.5" />
                        <span>Biến đổi độ pH qua phản ứng:</span>
                      </div>
                      <p className={`mt-1 ${mutedText}`}>
                        <strong>Trước:</strong> {reactionAnalysis.phTransition.reactantsPhSummary}
                      </p>
                      <p className={`mt-0.5 ${mutedText}`}>
                        <strong>Sau:</strong> {reactionAnalysis.phTransition.productsPhSummary}
                      </p>
                      <p className="mt-1 font-medium text-emerald-400">
                        → {reactionAnalysis.phTransition.directionVi}
                      </p>
                    </div>
                  </section>
                </div>

                {/* Right 5 cols: Enthalpy Profile ΔH° + Redox + Molecular Structure Changes */}
                <div className="space-y-4 lg:col-span-5">
                  {/* Enthalpy ΔH° Card */}
                  <section className={`rounded-xl border p-4 ${panelBg}`}>
                    <div className="flex items-center justify-between border-b border-slate-500/20 pb-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                        {reactionAnalysis.enthalpy.regime === 'endothermic' ? (
                          <Snowflake className="h-3.5 w-3.5 text-sky-400" />
                        ) : (
                          <Flame className="h-3.5 w-3.5 text-orange-400" />
                        )}
                        Mức năng lượng biến thiên (ΔrH°₂₉₈)
                      </span>
                      {reactionAnalysis.enthalpy.deltaHKjMol !== null && (
                        <span
                          className={`font-mono text-sm font-bold tabular-nums ${
                            reactionAnalysis.enthalpy.deltaHKjMol < 0
                              ? 'text-orange-400'
                              : 'text-sky-400'
                          }`}
                        >
                          {reactionAnalysis.enthalpy.deltaHKjMol >= 0
                            ? `+${reactionAnalysis.enthalpy.deltaHKjMol}`
                            : reactionAnalysis.enthalpy.deltaHKjMol}{' '}
                          kJ/mol
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 text-xs">
                      <p
                        className={`font-semibold ${
                          reactionAnalysis.enthalpy.regime === 'exothermic'
                            ? 'text-orange-400'
                            : reactionAnalysis.enthalpy.regime === 'endothermic'
                              ? 'text-sky-400'
                              : mutedText
                        }`}
                      >
                        {reactionAnalysis.enthalpy.regimeLabelVi}
                      </p>
                      {reactionAnalysis.enthalpy.available && (
                        <>
                          <div className={`mt-2.5 rounded-lg border p-2 ${subBoxBg}`}>
                            <EnthalpyProfileSvg
                              deltaH={reactionAnalysis.enthalpy.deltaHKjMol ?? 0}
                              reactantLabel={reactionAnalysis.balanced.reactants
                                .map((r) => `${r.coefficient > 1 ? r.coefficient : ''}${r.formulaSubscript}`)
                                .join(' + ')}
                              productLabel={reactionAnalysis.balanced.products
                                .map((p) => `${p.coefficient > 1 ? p.coefficient : ''}${p.formulaSubscript}`)
                                .join(' + ')}
                              isLight={isLight}
                            />
                          </div>
                          <p className={`mt-2 font-mono text-[11px] tabular-nums ${mutedText}`}>
                            {reactionAnalysis.enthalpy.formulaLineVi}
                          </p>
                        </>
                      )}
                    </div>
                  </section>

                  {/* Redox & Structural Transformation Analysis */}
                  <section className={`rounded-xl border p-4 ${panelBg}`}>
                    <div className="flex items-center justify-between border-b border-slate-500/20 pb-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                        <Scale className="h-3.5 w-3.5" />
                        Chuyển dịch Electron &amp; Cấu trúc phân tử (VII.4)
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-cyan-400">
                        {reactionAnalysis.redox.isRedox ? 'Oxi hoá – khử' : 'Không đổi số OXH'}
                      </span>
                    </div>

                    <div className={`mt-3 rounded-lg border p-2.5 text-xs ${subBoxBg}`}>
                      <p className="font-medium leading-relaxed">
                        {reactionAnalysis.redox.electronNoteVi}
                      </p>
                      {reactionAnalysis.redox.isRedox && (
                        <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-500/20 pt-2 text-[11px]">
                          <div>
                            <span className={`block text-[10px] ${mutedText}`}>
                              Chất khử (cho e⁻)
                            </span>
                            <strong className="font-mono text-emerald-400">
                              {reactionAnalysis.redox.reducingAgents.join(', ')}
                            </strong>
                          </div>
                          <div>
                            <span className={`block text-[10px] ${mutedText}`}>
                              Chất oxi hoá (nhận e⁻)
                            </span>
                            <strong className="font-mono text-amber-400">
                              {reactionAnalysis.redox.oxidizingAgents.join(', ')}
                            </strong>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs">
                      <span className={`block text-[10.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                        Sự thay đổi liên kết &amp; hình học phân tử
                      </span>
                      {reactionAnalysis.structuralChangeNotes.map((note, idx) => (
                        <p key={idx} className={`leading-relaxed ${mutedText}`}>
                          • {note}
                        </p>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 3: COMPLETE 23 REACTION TYPES & LAB SAFETY REFERENCE
           ============================================================ */}
        {activeTab === 'catalog23' && (
          <div className="space-y-4">
            <section className={`rounded-xl border p-4 ${panelBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-cyan-400">
                    Bảng phân loại 23 Kiểu Phản ứng Hoá học (Nhóm I – VI)
                  </h2>
                  <p className={`mt-0.5 text-xs ${mutedText}`}>
                    Nhấn "Cân bằng &amp; Phân tích" trên bất kỳ phản ứng mẫu nào để kiểm tra hệ số, ΔH°, pH và cấu trúc.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setGroupFilter('ALL')}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                      groupFilter === 'ALL'
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-400'
                        : isLight
                          ? 'border-slate-200 bg-slate-50 text-slate-700'
                          : 'border-slate-800 bg-[#080F1D] text-slate-300'
                    }`}
                  >
                    Tất cả (23)
                  </button>
                  {REACTION_GROUP_META.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGroupFilter(g.id)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                        groupFilter === g.id
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-400'
                          : isLight
                            ? 'border-slate-200 bg-slate-50 text-slate-700'
                            : 'border-slate-800 bg-[#080F1D] text-slate-300'
                      }`}
                    >
                      Nhóm {g.id}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className={`border-b ${isLight ? 'border-slate-200' : 'border-slate-800'} text-[11px] uppercase tracking-wider text-cyan-400`}>
                      <th className="py-2 pr-3 font-mono">STT</th>
                      <th className="py-2 pr-3">Kiểu phản ứng</th>
                      <th className="py-2 pr-3">Dạng tổng quát</th>
                      <th className="py-2 pr-3">Ví dụ minh hoạ</th>
                      <th className="py-2 pr-3">Điều kiện</th>
                      <th className="py-2 pr-3">Ứng dụng thực tiễn</th>
                      <th className="py-2 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/80'}`}>
                    {filteredCatalog.map((item) => (
                      <tr key={item.id} className="align-top">
                        <td className="py-2.5 pr-3 font-mono font-bold tabular-nums text-cyan-400">
                          {item.id}
                        </td>
                        <td className="py-2.5 pr-3">
                          <strong className="block">{item.nameVi}</strong>
                          <span className={`text-[10.5px] ${mutedText}`}>
                            Nhóm {item.groupId} · {item.nameEn}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px]">{item.generalForm}</td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-emerald-400">
                          {item.exampleDisplay}
                        </td>
                        <td className={`py-2.5 pr-3 text-[11px] ${mutedText}`}>{item.conditions}</td>
                        <td className={`py-2.5 pr-3 text-[11px] ${mutedText}`}>
                          {item.applicationsVi.join(' · ')}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleAnalyzeExample(item.exampleRaw)}
                            className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-400 hover:bg-cyan-500/20"
                          >
                            <span>Phân tích</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 4 Lab Reference Cards (Symbols, Conditions, Kinetics, Safety) */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
              <section className={`rounded-xl border p-3.5 text-xs ${panelBg}`}>
                <h3 className="font-semibold text-cyan-400">Ký hiệu trong PTHH</h3>
                <ul className={`mt-2 space-y-1.5 ${mutedText}`}>
                  {REACTION_LAB_GUIDES.symbols.map((s) => (
                    <li key={s.symbol} className="flex items-start gap-2">
                      <span className="w-14 shrink-0 font-mono font-bold text-cyan-400">{s.symbol}</span>
                      <span>{s.meaning}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className={`rounded-xl border p-3.5 text-xs ${panelBg}`}>
                <h3 className="font-semibold text-cyan-400">Điều kiện thường gặp</h3>
                <ul className={`mt-2 space-y-1.5 ${mutedText}`}>
                  {REACTION_LAB_GUIDES.conditions.map((c) => (
                    <li key={c.token} className="flex items-start gap-2">
                      <span className="w-20 shrink-0 font-mono font-semibold text-cyan-400">{c.token}</span>
                      <span>{c.meaning}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className={`rounded-xl border p-3.5 text-xs ${panelBg}`}>
                <h3 className="font-semibold text-cyan-400">Yếu tố tốc độ phản ứng</h3>
                <ul className={`mt-2 space-y-1 ${mutedText}`}>
                  {REACTION_LAB_GUIDES.kinetics.map((k, idx) => (
                    <li key={idx}>• {k}</li>
                  ))}
                </ul>
              </section>

              <section className={`rounded-xl border p-3.5 text-xs ${panelBg}`}>
                <h3 className="flex items-center gap-1.5 font-semibold text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>An toàn thí nghiệm</span>
                </h3>
                <ul className={`mt-2 space-y-1 ${mutedText}`}>
                  {REACTION_LAB_GUIDES.safety.map((sf, idx) => (
                    <li key={idx}>• {sf}</li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
