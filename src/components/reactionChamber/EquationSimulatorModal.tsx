import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { analyzeAndBalanceChemicalEquation } from '../../chemistry/reactionChamber/simulation/equationBalancer';
import {
  compileChemicalEquationToSimulation,
  type EquationVisualMode,
} from '../../chemistry/reactionChamber/simulation/equationSimCompiler';
import type { CompiledReactionSimulation } from '../../chemistry/reactionChamber/simulation/types';
import type { ReactionChamberDatabase } from '../../chemistry/reactionChamber/types';
import { useI18n } from '../../i18n/translations';

interface EquationSimulatorModalProps {
  open: boolean;
  db: ReactionChamberDatabase | null;
  onClose: () => void;
  onCompiledSimulation: (sim: CompiledReactionSimulation) => void;
}

type DifficultyTier = 'basic' | 'intermediate' | 'advanced';

interface EquationPreset {
  tier: DifficultyTier;
  equation: string;
  medium?: 'auto' | 'aqueous' | 'non_aqueous';
  titleVi: string;
  titleEn: string;
  tagVi: string;
  tagEn: string;
}

const PRESETS: EquationPreset[] = [
  // Basic
  {
    tier: 'basic',
    equation: 'HCl + H2O -> H3O+ + Cl-',
    medium: 'aqueous',
    titleVi: 'Điện li axit mạnh HCl trong nước',
    titleEn: 'Strong Acid Ionization (HCl + H₂O)',
    tagVi: 'Chuyển proton H⁺',
    tagEn: 'Proton transfer H⁺',
  },
  {
    tier: 'basic',
    equation: 'NH3 + H2O <=> NH4+ + OH-',
    medium: 'aqueous',
    titleVi: 'Cân bằng bazơ yếu NH₃ (thuận nghịch)',
    titleEn: 'Weak Base Equilibrium (NH₃ ⇌)',
    tagVi: 'Thuận nghịch ⇌',
    tagEn: 'Equilibrium ⇌',
  },
  {
    tier: 'basic',
    equation: 'NaOH + HCl -> NaCl + H2O',
    medium: 'aqueous',
    titleVi: 'Trung hoà Bazơ – Axit',
    titleEn: 'Acid–Base Neutralization',
    tagVi: 'Tạo nước & ion',
    tagEn: 'Neutralization',
  },
  {
    tier: 'basic',
    equation: 'H2 + Cl2 -> HCl',
    medium: 'non_aqueous',
    titleVi: 'Tổng hợp Hiđro clorua (tự cân bằng)',
    titleEn: 'HCl Gas Synthesis (auto-balanced)',
    tagVi: 'Hoá hợp',
    tagEn: 'Synthesis',
  },
  {
    tier: 'basic',
    equation: 'CaCO3 -> CaO + CO2',
    medium: 'non_aqueous',
    titleVi: 'Nhiệt phân đá vôi CaCO₃',
    titleEn: 'Thermal Decomposition of CaCO₃',
    tagVi: 'Phân huỷ sinh khí',
    tagEn: 'Decomposition',
  },

  // Intermediate
  {
    tier: 'intermediate',
    equation: 'BaCl2 + Na2SO4 -> BaSO4 + NaCl',
    medium: 'aqueous',
    titleVi: 'Kết tủa trắng BaSO₄',
    titleEn: 'White BaSO₄ Precipitation',
    tagVi: 'Kết tủa trắng',
    tagEn: 'White precipitate',
  },
  {
    tier: 'intermediate',
    equation: 'CuSO4 + NaOH -> Cu(OH)2 + Na2SO4',
    medium: 'aqueous',
    titleVi: 'Kết tủa xanh lam Cu(OH)₂',
    titleEn: 'Blue Cu(OH)₂ Precipitation',
    tagVi: 'Dung dịch xanh → kết tủa',
    tagEn: 'Blue Cu²⁺ → precipitate',
  },
  {
    tier: 'intermediate',
    equation: 'CaCO3 + HCl -> CaCl2 + H2O + CO2',
    medium: 'aqueous',
    titleVi: 'Đá vôi tác dụng axit HCl',
    titleEn: 'Carbonate + Acid Gas Evolution',
    tagVi: 'Sủi bọt khí CO₂',
    tagEn: 'CO₂ gas bubbles',
  },
  {
    tier: 'intermediate',
    equation: 'CH3COOH + H2O <=> CH3COO- + H3O+',
    medium: 'aqueous',
    titleVi: 'Điện li axit yếu CH₃COOH',
    titleEn: 'Acetic Acid Weak Equilibrium',
    tagVi: 'Hữu cơ · ⇌',
    tagEn: 'Organic weak acid',
  },
  {
    tier: 'intermediate',
    equation: 'Fe + Cu2+ -> Fe2+ + Cu',
    medium: 'aqueous',
    titleVi: 'Sắt khử ion đồng Cu²⁺',
    titleEn: 'Iron Displaces Aqueous Cu²⁺',
    tagVi: 'Oxi hoá–khử 2e⁻',
    tagEn: 'Redox 2e⁻ transfer',
  },
  {
    tier: 'intermediate',
    equation: 'Zn + HCl -> ZnCl2 + H2',
    medium: 'aqueous',
    titleVi: 'Kẽm tan trong dung dịch HCl',
    titleEn: 'Zinc + Hydrochloric Acid',
    tagVi: 'Khí H₂ + Oxi hoá–khử',
    tagEn: 'H₂ gas + Redox',
  },

  // Advanced
  {
    tier: 'advanced',
    equation: 'Cl2 + Br- -> Cl- + Br2',
    medium: 'aqueous',
    titleVi: 'Clo oxi hoá ion Bromua',
    titleEn: 'Chlorine Oxidizes Bromide',
    tagVi: 'Đổi màu nước Br₂',
    tagEn: 'Halogen redox',
  },
  {
    tier: 'advanced',
    equation: 'Al(OH)3 + OH- -> [Al(OH)4]-',
    medium: 'aqueous',
    titleVi: 'Hiđroxit lưỡng tính tạo phức Al(OH)₄⁻',
    titleEn: 'Amphoteric Al(OH)₃ Complexation',
    tagVi: 'Phức phối trí',
    tagEn: 'Coordination complex',
  },
  {
    tier: 'advanced',
    equation: 'Cu2+ + NH3 -> [Cu(NH3)4]2+',
    medium: 'aqueous',
    titleVi: 'Tạo phức xanh thẫm [Cu(NH₃)₄]²⁺',
    titleEn: 'Deep-Blue Ammine Copper Complex',
    tagVi: 'Phức vuông phẳng',
    tagEn: 'Square-planar complex',
  },
  {
    tier: 'advanced',
    equation: 'H2O2 -> H2O + O2',
    medium: 'aqueous',
    titleVi: 'Phân huỷ tự oxi hoá–khử H₂O₂',
    titleEn: 'Hydrogen Peroxide Disproportionation',
    tagVi: 'Tự oxi hoá–khử',
    tagEn: 'Disproportionation',
  },
  {
    tier: 'advanced',
    equation: 'C2H4 + Br2 -> C2H4Br2',
    medium: 'non_aqueous',
    titleVi: 'Cộng brom vào anken C₂H₄',
    titleEn: 'Alkene Electrophilic Bromination',
    tagVi: 'Cộng liên kết π',
    tagEn: 'Organic addition',
  },
  {
    tier: 'advanced',
    equation: 'CH3COOH + C2H5OH <=>[H2SO4] CH3COOC2H5 + H2O',
    medium: 'non_aqueous',
    titleVi: 'Este hoá tạo Etyl axetat (thuận nghịch)',
    titleEn: 'Fischer Esterification (Equilibrium)',
    tagVi: 'Xúc tác H₂SO₄ · ⇌',
    tagEn: 'Catalytic esterification',
  },
  {
    tier: 'advanced',
    equation: 'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O',
    medium: 'aqueous',
    titleVi: 'Thuốc tím oxi hoá HCl đặc (tự cân bằng 2:16)',
    titleEn: 'Permanganate + HCl Redox (auto-balances 2:16)',
    tagVi: 'Oxi hoá–khử đa hệ số',
    tagEn: 'Multi-coeff redox',
  },
  {
    tier: 'advanced',
    equation: '3Fe3O4(s) + 28HNO3(aq) -> 9Fe(NO3)3(aq) + NO(g) + 14H2O(l)',
    medium: 'aqueous',
    titleVi: 'Oxit sắt từ + HNO₃ (nhiều chất, hệ số lớn 3:28)',
    titleEn: 'Magnetite + HNO₃ Redox (multi-species 3:28)',
    tagVi: '1 chất đại diện · 3e⁻',
    tagEn: '1-unit compact · Redox',
  },
];

const QUICK_SYMBOLS = ['→', '⇌', '⁺', '⁻', '²⁺', '²⁻', '³⁺', '(aq)', '(s)', '(g)', '(l)'];

export function EquationSimulatorModal({
  open,
  db,
  onClose,
  onCompiledSimulation,
}: EquationSimulatorModalProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [equationInput, setEquationInput] = useState('Fe + Cu2+ -> Fe2+ + Cu');
  const [medium, setMedium] = useState<'auto' | 'aqueous' | 'non_aqueous'>('auto');
  const [visualMode, setVisualMode] = useState<EquationVisualMode>('auto');
  const [activeTier, setActiveTier] = useState<DifficultyTier>('basic');
  const [compileError, setCompileError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const analysis = useMemo(
    () => analyzeAndBalanceChemicalEquation(equationInput, medium),
    [equationInput, medium]
  );

  const stoichiometryStats = useMemo(() => {
    if (!analysis.valid) return { totalR: 0, totalP: 0, maxCoeff: 1, willCompact: false };
    const totalR = analysis.reactants.reduce((acc, r) => acc + r.coefficient, 0);
    const totalP = analysis.products.reduce((acc, p) => acc + p.coefficient, 0);
    const maxCoeff = Math.max(
      1,
      ...analysis.reactants.map((r) => r.coefficient),
      ...analysis.products.map((p) => p.coefficient)
    );
    const willCompact =
      visualMode === 'representative' ||
      (visualMode !== 'full' && (maxCoeff > 2 || totalR > 4 || totalP > 4));
    return { totalR, totalP, maxCoeff, willCompact };
  }, [analysis, visualMode]);

  const tierPresets = useMemo(
    () => PRESETS.filter((p) => p.tier === activeTier),
    [activeTier]
  );

  if (!open) return null;

  const insertToken = (token: string) => {
    const el = inputRef.current;
    if (!el) {
      setEquationInput((prev) => `${prev}${token}`);
      return;
    }
    const start = el.selectionStart ?? equationInput.length;
    const end = el.selectionEnd ?? equationInput.length;
    const padded = token === '→' || token === '⇌' ? ` ${token} ` : token;
    const next = `${equationInput.slice(0, start)}${padded}${equationInput.slice(end)}`;
    setEquationInput(next);
    setCompileError(null);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + padded.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleCompile = (eqOverride?: string, mediumOverride?: 'auto' | 'aqueous' | 'non_aqueous') => {
    setCompileError(null);
    const targetEq = eqOverride ?? equationInput;
    const targetMed = mediumOverride ?? medium;
    const res = compileChemicalEquationToSimulation(targetEq, {
      medium: targetMed,
      lang,
      db,
      visualMode,
    });
    if (!res.ok || !res.simulation) {
      setCompileError(res.error ?? (isEn ? 'Unable to compile equation.' : 'Không thể biên dịch phương trình.'));
      return;
    }
    onCompiledSimulation(res.simulation);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-cyan-500/35 bg-[#0A1224] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-cyan-500/20 bg-[#070E1F] px-5 py-3.5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-400">
              {isEn
                ? 'Equation-to-2.5D Interactive Compiler'
                : 'Trình Biên Dịch Phương Trình Hoá Học → Mô Phỏng 2.5D'}
            </p>
            <h2 className="mt-0.5 flex items-center gap-2 font-display text-lg font-medium text-cyan-50">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              <span>
                {isEn
                  ? 'Simulate Any Chemical Equation (Basic → Advanced)'
                  : 'Nhập Phương Trình Hoá Học (Cơ bản → Nâng cao)'}
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close equation composer' : 'Đóng trình nhập phương trình'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/20 text-slate-300 hover:border-cyan-400/60 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Input & Medium Controls */}
          <div className="space-y-2.5 rounded-lg border border-cyan-500/25 bg-[#040814] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="custom-equation-input"
                className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300"
              >
                {isEn
                  ? 'Enter Balanced or Unbalanced Equation'
                  : 'Nhập PTHH (cân bằng sẵn hoặc chưa cân bằng)'}
              </label>

              <div className="flex items-center gap-1.5 font-mono text-[11px]">
                <span className="text-slate-400">{isEn ? 'Medium:' : 'Môi trường:'}</span>
                {(['auto', 'aqueous', 'non_aqueous'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMedium(m)}
                    className={`rounded px-2 py-0.5 transition-colors whitespace-nowrap ${
                      medium === m
                        ? 'bg-cyan-400/20 font-semibold text-cyan-200'
                        : 'text-slate-400 hover:text-cyan-200'
                    }`}
                  >
                    {m === 'auto'
                      ? isEn
                        ? 'Auto'
                        : 'Tự động'
                      : m === 'aqueous'
                        ? isEn
                          ? 'Aqueous (aq)'
                          : 'Dung dịch (aq)'
                        : isEn
                          ? 'Gas / Condensed'
                          : 'Khí / Rắn / Lỏng'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                ref={inputRef}
                id="custom-equation-input"
                type="text"
                value={equationInput}
                onChange={(e) => {
                  setEquationInput(e.target.value);
                  setCompileError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && analysis.valid) {
                    handleCompile();
                  }
                }}
                placeholder="VD: Fe + Cu2+ -> Fe2+ + Cu  |  BaCl2 + Na2SO4 -> BaSO4 + NaCl  |  NH3 + H2O <=> NH4+ + OH-"
                className="h-10 flex-1 rounded-lg border border-cyan-500/30 bg-[#0A1224] px-3.5 font-mono text-sm text-cyan-50 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />

              <button
                type="button"
                disabled={!analysis.valid}
                onClick={() => handleCompile()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 font-mono text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{isEn ? 'Simulate in 2.5D' : 'Mô phỏng 2.5D'}</span>
              </button>
            </div>

            {/* Quick Symbol Insertion Strip & Display Density Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 font-mono text-[10px] text-slate-400">
                  {isEn ? 'Insert:' : 'Chèn nhanh:'}
                </span>
                {QUICK_SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => insertToken(sym)}
                    className="rounded border border-cyan-500/20 bg-[#0A1224] px-2 py-0.5 font-mono text-[11px] text-cyan-200 hover:border-cyan-400/60 hover:bg-cyan-500/10 whitespace-nowrap"
                  >
                    {sym}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                <span className="text-slate-400">{isEn ? '2.5D Render:' : 'Hiển thị 2.5D:'}</span>
                {(['auto', 'representative', 'full'] as const).map((vm) => (
                  <button
                    key={vm}
                    type="button"
                    onClick={() => setVisualMode(vm)}
                    className={`rounded px-2 py-0.5 transition-colors whitespace-nowrap ${
                      visualMode === vm
                        ? 'bg-emerald-400/20 font-semibold text-emerald-200'
                        : 'text-slate-400 hover:text-cyan-200'
                    }`}
                  >
                    {vm === 'auto'
                      ? isEn
                        ? 'Auto Compact'
                        : 'Tự động gọn'
                      : vm === 'representative'
                        ? isEn
                          ? '1 Unit / Species'
                          : '1 phân tử / chất'
                        : isEn
                          ? 'Full Coeffs'
                          : 'Đủ hệ số cân bằng'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Stoichiometry & Ionic Analysis Preview */}
          <div className="rounded-lg border border-cyan-500/20 bg-[#070E1F] p-4">
            {compileError || !analysis.valid ? (
              <div className="flex items-start gap-2.5 text-xs text-rose-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div>
                  <div className="font-mono font-semibold uppercase text-[11px] text-rose-300">
                    {isEn ? 'Equation Analysis Error' : 'Lỗi phân tích phương trình'}
                  </div>
                  <p className="mt-1 text-slate-200">
                    {compileError || analysis.errors[0] || (isEn ? 'Invalid syntax.' : 'Cú pháp chưa hợp lệ.')}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2">
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span className="font-semibold text-emerald-300">
                      {analysis.autoBalancedApplied
                        ? isEn
                          ? 'Auto-Balanced Stoichiometrically'
                          : 'Đã tự động cân bằng hệ số tỉ lượng'
                        : isEn
                          ? 'Balanced & Verified'
                          : 'Phương trình đã cân bằng hợp lệ'}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-cyan-300">
                      {isEn ? analysis.familyLabelEn : analysis.familyLabelVi}
                    </span>
                  </div>

                  <div className="font-mono text-[11px] text-slate-300 tabular-nums">
                    {isEn ? 'Net Charge:' : 'Tổng điện tích:'}{' '}
                    <span className="text-cyan-200">{analysis.netCharge}</span>
                    <span className="mx-1.5 text-slate-500">·</span>
                    {isEn ? 'Atoms:' : 'Nguyên tử:'}{' '}
                    <span className="text-cyan-200">
                      {Object.entries(analysis.elementTotals)
                        .map(([el, n]) => `${el}:${n}`)
                        .join(' ')}
                    </span>
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded border border-cyan-500/15 bg-[#040814] p-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      {isEn ? 'Molecular Equation' : 'Phương trình phân tử'}
                    </div>
                    <div className="mt-1 font-mono text-sm font-medium text-cyan-100">
                      {analysis.molecularEquation}
                    </div>
                    {analysis.conditionTag && (
                      <div className="mt-1 font-mono text-[10px] text-amber-300">
                        {isEn ? 'Condition / Catalyst:' : 'Điều kiện / Xúc tác:'} {analysis.conditionTag}
                      </div>
                    )}
                  </div>

                  <div className="rounded border border-cyan-500/15 bg-[#040814] p-2.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      {isEn ? 'Ionic Breakdown' : 'Phương trình ion thu gọn'}
                    </div>
                    {analysis.netIonicEquation ? (
                      <div className="mt-1 space-y-1 font-mono text-xs">
                        <div className="text-emerald-200">{analysis.netIonicEquation}</div>
                        {analysis.spectatorIons.length > 0 && (
                          <div className="text-[10px] text-slate-400">
                            {isEn ? 'Spectator ions:' : 'Ion khán giả:'} {analysis.spectatorIons.join(', ')}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-1 font-mono text-xs text-slate-400">
                        {analysis.medium === 'aqueous'
                          ? isEn
                            ? 'No strong-electrolyte dissociation shift beyond molecular form.'
                            : 'Phản ứng phân tử / không tách thêm ion khán giả.'
                          : isEn
                            ? 'Non-aqueous phase (covalent / gas / solid).'
                            : 'Môi trường không phải dung dịch nước (khí / rắn / lỏng).'}
                      </div>
                    )}
                  </div>
                </div>

                {stoichiometryStats.willCompact && (
                  <div className="rounded border border-emerald-500/25 bg-emerald-950/20 px-3 py-2 font-mono text-[11px] text-emerald-200">
                    {isEn
                      ? `Representative Compact View active: renders 1 clean unit per species labeled ×N instead of spawning ${stoichiometryStats.totalR} → ${stoichiometryStats.totalP} overlapping copies.`
                      : `Chế độ Gọn đại diện đang bật: chỉ vẽ 1 đơn vị/chất kèm nhãn hệ số ×N thay vì tạo ${stoichiometryStats.totalR} → ${stoichiometryStats.totalP} phân tử chồng chéo.`}
                  </div>
                )}

                <div className="flex items-start gap-2 font-mono text-[10px] text-amber-300/90">
                  <FlaskConical className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isEn
                      ? 'Fidelity Notice: Auto-compiled 2.5D simulation is labeled ILLUSTRATIVE / APPROXIMATE while enforcing strict atom and formal-charge conservation.'
                      : 'Lưu ý khoa học: Mô phỏng 2.5D tạo tự động từ PTHH được gắn nhãn MINH HOẠ (ILLUSTRATIVE), luôn bảo toàn chính xác số nguyên tử và tổng điện tích.'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Preset Library (Basic -> Intermediate -> Advanced) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                {isEn
                  ? 'Curated Equation Presets (Click to Run)'
                  : 'Thư viện PTHH mẫu (Cơ bản → Nâng cao)'}
              </span>

              <div className="flex items-center gap-1 rounded-lg border border-cyan-500/20 bg-[#040814] p-0.5 font-mono text-[11px]">
                {(
                  [
                    { id: 'basic', vi: 'Cơ bản', en: 'Basic' },
                    { id: 'intermediate', vi: 'Trung bình', en: 'Intermediate' },
                    { id: 'advanced', vi: 'Nâng cao', en: 'Advanced' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTier(t.id)}
                    className={`rounded-md px-3 py-1 transition-colors whitespace-nowrap ${
                      activeTier === t.id
                        ? 'bg-cyan-400 font-semibold text-[#040814]'
                        : 'text-slate-300 hover:text-cyan-200'
                    }`}
                  >
                    {isEn ? t.en : t.vi}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {tierPresets.map((preset) => (
                <div
                  key={preset.equation}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-3 hover:border-cyan-400/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-cyan-50">
                        {isEn ? preset.titleEn : preset.titleVi}
                      </span>
                      <span className="font-mono text-[10px] text-amber-300 whitespace-nowrap">
                        {isEn ? preset.tagEn : preset.tagVi}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-xs text-cyan-300">{preset.equation}</div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEquationInput(preset.equation);
                        if (preset.medium) setMedium(preset.medium);
                        setCompileError(null);
                      }}
                      className="rounded border border-cyan-500/25 px-2.5 py-1 font-mono text-[10px] text-slate-300 hover:border-cyan-400/60 hover:text-cyan-100 whitespace-nowrap"
                    >
                      {isEn ? 'Edit Input' : 'Đưa vào ô'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const m = preset.medium ?? 'auto';
                        setEquationInput(preset.equation);
                        setMedium(m);
                        handleCompile(preset.equation, m);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-cyan-400/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-cyan-200 hover:bg-cyan-400/25 whitespace-nowrap"
                    >
                      <span>{isEn ? 'Simulate' : 'Mô phỏng'}</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
