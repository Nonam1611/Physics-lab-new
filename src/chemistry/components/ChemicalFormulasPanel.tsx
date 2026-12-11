import { useMemo, useState } from 'react';
import { Atom, BookOpen, ChevronDown, ChevronUp, GitBranch, Layers } from 'lucide-react';
import {
  classifyCompound,
  detectFunctionalGroupsFromMolecule,
} from '../compoundAnalytics';
import {
  analyzeMolecularFormulas,
  type CtctSubMode,
  type DegreeRoman,
  type Diagram2DAtom,
  type Diagram2DBond,
  type FormulaViewMode,
} from '../formulaEngine';
import { VERIFIED_MOLECULE_PRESETS } from '../presets';
import type { BondRecord, MoleculeData } from '../types';

interface ChemicalFormulasPanelProps {
  molecule: MoleculeData | null;
  isLight: boolean;
  selectedAtomIds: number[];
  selectedBond: BondRecord | null;
  onSelectAtomFrom2D: (atomId: number) => void;
  onSelectBondFrom2D: (bondId: number) => void;
  onLoadMolecule?: (molecule: MoleculeData) => void;
}

const MODE_TABS: Array<{ id: FormulaViewMode; label: string; shortDesc: string }> = [
  { id: 'ctpt', label: 'CTPT', shortDesc: 'Công thức phân tử & thành phần % khối lượng' },
  { id: 'ctct', label: 'CTCT', shortDesc: 'Khai triển · Thu gọn · Khung carbon & Bậc hữu cơ' },
  { id: 'lewis', label: 'Lewis', shortDesc: 'Gạch nối + cặp electron tự do (LP)' },
  { id: 'electron', label: 'Electron', shortDesc: 'Cặp electron dùng chung & quy tắc Octet' },
];

const CTCT_SUBMODES: Array<{ id: CtctSubMode; label: string }> = [
  { id: 'expanded', label: 'Khai triển' },
  { id: 'condensed', label: 'Thu gọn' },
  { id: 'skeletal', label: 'Khung carbon' },
];

const DEGREE_COLORS: Record<DegreeRoman, { stroke: string; text: string }> = {
  '0': { stroke: '#94A3B8', text: '#94A3B8' },
  I: { stroke: '#22D3EE', text: '#22D3EE' },
  II: { stroke: '#34D399', text: '#34D399' },
  III: { stroke: '#FBBF24', text: '#FBBF24' },
  IV: { stroke: '#FB7185', text: '#FB7185' },
};

const ALCOHOL_DEGREE_TABLE = [
  {
    degree: 'Bậc I',
    pattern: 'R–CH₂–OH',
    rule: 'C mang –OH liên kết trực tiếp với 1 gốc R (1 nguyên tử C khác)',
    oxidation: 'CuO, t° → Aldehyde (R–CHO)',
    examples: [
      { presetId: 'c2h5oh', label: 'CH₃–CH₂–OH', name: 'Ethanol' },
      { presetId: 'benzyl_alcohol', label: 'C₆H₅–CH₂OH', name: 'Benzyl alcohol' },
    ],
  },
  {
    degree: 'Bậc II',
    pattern: "R–CH(R')–OH",
    rule: 'C mang –OH liên kết trực tiếp với 2 gốc R, R′ (2 nguyên tử C khác)',
    oxidation: 'CuO, t° → Ketone (R–CO–R′)',
    examples: [
      { presetId: 'propan_2_ol', label: 'CH₃–CH(OH)–CH₃', name: 'Propan-2-ol' },
      { presetId: 'cyclohexanol', label: 'C₆H₁₁–OH', name: 'Cyclohexanol' },
    ],
  },
  {
    degree: 'Bậc III',
    pattern: "R–C(R')(R'')–OH",
    rule: 'C mang –OH liên kết trực tiếp với 3 gốc R, R′, R″ (3 nguyên tử C khác)',
    oxidation: 'Không bị oxi hóa nhẹ bởi CuO, t°',
    examples: [
      { presetId: 'tert_butanol', label: '(CH₃)₃C–OH', name: 'tert-Butyl alcohol' },
    ],
  },
];

const STRUCTURE_PROPERTY_ROWS = [
  {
    category: 'Khác nhau về loại nguyên tử',
    items: [
      {
        presetId: 'ch4',
        formula: 'CH₄',
        name: 'Methane',
        boilingC: '−161,5',
        property: 'Không tan trong nước (liên kết C–H không phân cực)',
      },
      {
        presetId: 'ch3oh',
        formula: 'CH₃OH',
        name: 'Methanol',
        boilingC: '64,7',
        property: 'Tan vô hạn trong nước (tạo liên kết H nhờ nhóm –OH)',
      },
    ],
  },
  {
    category: 'Khác nhau về số lượng nguyên tử',
    items: [
      {
        presetId: 'c3h8',
        formula: 'C₃H₈',
        name: 'Propane',
        boilingC: '−42,1',
        property: 'Thể khí · Dùng làm nhiên liệu (gas)',
      },
      {
        presetId: 'c20h42',
        formula: 'C₂₀H₄₂',
        name: 'Eicosane',
        boilingC: '343',
        property: 'Thể rắn · Dùng làm nến (sáp)',
      },
    ],
  },
  {
    category: 'Cùng CTPT (C₃H₆), khác cấu tạo hóa học',
    items: [
      {
        presetId: 'propene',
        formula: 'CH₃–CH=CH₂',
        name: 'Propene',
        boilingC: '−47,8',
        property: 'Mạch hở chứa C=C · Dùng chế tạo nhựa polypropylene',
      },
      {
        presetId: 'cyclopropane',
        formula: '(CH₂)₃ vòng',
        name: 'Cyclopropane',
        boilingC: '−32,8',
        property: 'Vòng 3 cạnh · Dùng làm chất gây mê qua đường hô hấp',
      },
    ],
  },
  {
    category: 'Ảnh hưởng qua lại của các nhóm nguyên tử',
    items: [
      {
        presetId: 'phenol',
        formula: 'C₆H₅–OH',
        name: 'Phenol',
        boilingC: '181,7',
        property: 'Tác dụng với dung dịch NaOH và nước bromine',
      },
      {
        presetId: 'cyclohexanol',
        formula: 'C₆H₁₁–OH',
        name: 'Cyclohexanol',
        boilingC: '161,8',
        property: 'Không tác dụng với dung dịch NaOH và nước bromine',
      },
    ],
  },
];

export function ChemicalFormulasPanel({
  molecule,
  isLight,
  selectedAtomIds,
  selectedBond,
  onSelectAtomFrom2D,
  onSelectBondFrom2D,
  onLoadMolecule,
}: ChemicalFormulasPanelProps) {
  const [mode, setMode] = useState<FormulaViewMode>('ctct');
  const [ctctStyle, setCtctStyle] = useState<CtctSubMode>('condensed');
  const [showDegrees, setShowDegrees] = useState<boolean>(true);
  const [showTextbookPanel, setShowTextbookPanel] = useState<boolean>(false);
  const [textbookTab, setTextbookTab] = useState<'degree' | 'comparison'>('degree');

  const analysis = useMemo(() => analyzeMolecularFormulas(molecule), [molecule]);
  const functionalGroups = useMemo(
    () => detectFunctionalGroupsFromMolecule(molecule),
    [molecule]
  );
  const compoundClass = useMemo(
    () => (molecule ? classifyCompound(molecule.formula || molecule.canonicalFormula) : null),
    [molecule]
  );

  const activeSelectionAtom = useMemo(() => {
    if (!analysis || selectedAtomIds.length === 0) return null;
    return analysis.fullAtoms.find((a) => a.id === selectedAtomIds[0]) ?? null;
  }, [analysis, selectedAtomIds]);

  const activeCarbonDegree = useMemo(() => {
    if (!analysis || !activeSelectionAtom) return null;
    return analysis.organicDegrees.carbonDetailsByAtomId[activeSelectionAtom.id] ?? null;
  }, [analysis, activeSelectionAtom]);

  // Fit 2D coordinates neatly into a crisp 440x216 SVG viewBox
  const layoutSvg = useMemo(() => {
    if (!analysis) return null;
    const isSkeletal = mode === 'ctct' && ctctStyle === 'skeletal';
    const isCondensed = mode === 'ctct' && ctctStyle === 'condensed';
    const atoms = isSkeletal
      ? analysis.skeletalAtoms
      : isCondensed
        ? analysis.condensedAtoms
        : analysis.fullAtoms;
    const bonds = isSkeletal
      ? analysis.skeletalBonds
      : isCondensed
        ? analysis.condensedBonds
        : analysis.fullBonds;

    if (atoms.length === 0) return null;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const a of atoms) {
      if (a.x < minX) minX = a.x;
      if (a.x > maxX) maxX = a.x;
      if (a.y < minY) minY = a.y;
      if (a.y > maxY) maxY = a.y;
    }

    const spanX = Math.max(1.2, maxX - minX);
    const spanY = Math.max(1.0, maxY - minY);
    const width = 440;
    const height = 216;
    const padX = 52;
    const padY = 40;
    const scale = Math.min((width - padX * 2) / spanX, (height - padY * 2) / spanY, 64);

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;

    const toSvg = (a: Diagram2DAtom) => ({
      ...a,
      sx: width * 0.5 + (a.x - cx) * scale,
      sy: height * 0.5 - (a.y - cy) * scale,
    });

    const svgAtoms = atoms.map(toSvg);
    const atomById = new Map(svgAtoms.map((a) => [a.id, a]));

    return {
      width,
      height,
      atoms: svgAtoms,
      bonds,
      atomById,
      isSkeletal,
      isCondensed,
    };
  }, [analysis, mode, ctctStyle]);

  const handleLoadPresetById = (presetId: string) => {
    const found = VERIFIED_MOLECULE_PRESETS.find((p) => p.id === presetId);
    if (found && onLoadMolecule) {
      onLoadMolecule(found);
      setMode('ctct');
    }
  };

  const panelClass = isLight
    ? 'border-slate-300 bg-white text-slate-900'
    : 'border-cyan-500/20 bg-[#0B1220] text-slate-100';
  const subBoxClass = isLight
    ? 'border-slate-200 bg-slate-50 text-slate-800'
    : 'border-slate-800 bg-[#080F1D] text-slate-100';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const functionalHighlightAtomIds = useMemo(() => {
    const set = new Set<number>();
    if (analysis) {
      for (const f of analysis.organicDegrees.functionalClassifications) {
        set.add(f.atomId);
      }
    }
    return set;
  }, [analysis]);

  return (
    <div className={`rounded-xl border p-3.5 ${panelClass}`}>
      {/* Header + Formula Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/35 pb-2.5">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-cyan-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Công thức &amp; Các dạng CTCT (Đồng bộ 3D)
            </h2>
            <p className={`text-[10.5px] ${mutedText}`}>
              {MODE_TABS.find((t) => t.id === mode)?.shortDesc}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {MODE_TABS.map((t) => {
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMode(t.id)}
                className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                    : isLight
                      ? 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'border-slate-700 bg-[#080F1D] text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {!analysis ? (
        <div className="py-6 text-center text-xs text-slate-400">
          Chưa có phân tử trong không gian 3D để đồng bộ công thức.
        </div>
      ) : mode === 'ctpt' ? (
        /* CTPT VIEW */
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1.15fr_1fr]">
          <div className={`rounded-lg border p-3 ${subBoxClass}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <span className={`text-[10px] uppercase tracking-wider ${mutedText}`}>
                  Công thức phân tử (CTPT)
                </span>
                <div className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-cyan-400">
                  {analysis.formulaSubscript}
                </div>
              </div>
              <div className="text-right font-mono text-xs tabular-nums">
                <span className={`block text-[10px] ${mutedText}`}>Phân tử khối (M)</span>
                <strong>{analysis.molecularWeight.toFixed(2)} g/mol</strong>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-700/35 pt-2.5 text-xs">
              <div>
                <span className={`block text-[10px] ${mutedText}`}>Công thức đơn giản nhất</span>
                <span className="font-mono font-semibold text-emerald-400">
                  {analysis.empiricalFormula}
                </span>
              </div>
              <div>
                <span className={`block text-[10px] ${mutedText}`}>Tổng electron hoá trị</span>
                <span className="font-mono font-semibold tabular-nums text-amber-300">
                  {analysis.totalValenceElectrons} e⁻
                </span>
              </div>
            </div>

            <div className="mt-2.5 border-t border-slate-700/35 pt-2">
              <span className={`block text-[10px] ${mutedText}`}>CTCT Thu gọn</span>
              <span className="mt-0.5 inline-block font-mono text-xs font-semibold text-cyan-200">
                {analysis.condensedText}
              </span>
            </div>
          </div>

          <div className={`rounded-lg border p-3 ${subBoxClass}`}>
            <div className="flex items-center justify-between text-[11px] font-semibold text-cyan-400">
              <span className="inline-flex items-center gap-1.5">
                <Atom className="h-3.5 w-3.5" />
                <span>Thành phần nguyên tố (% khối lượng)</span>
              </span>
            </div>
            <div className="mt-2 space-y-1.5">
              {analysis.elementComposition.map((item) => (
                <div key={item.symbol} className="space-y-0.5">
                  <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full border border-white/40"
                        style={{ backgroundColor: item.cpkColor }}
                      />
                      <strong>{item.symbol}</strong>
                      <span className={mutedText}>
                        ({item.nameVi} × {item.count})
                      </span>
                    </span>
                    <span className="text-cyan-300">{item.percentMass}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded bg-slate-700/40">
                    <div
                      className="h-full rounded transition-all"
                      style={{
                        width: `${Math.min(100, item.percentMass)}%`,
                        backgroundColor: item.cpkColor === '#FFFFFF' ? '#22D3EE' : item.cpkColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* INTERACTIVE 2D DIAGRAM FOR CTCT (Khai triển / Thu gọn / Khung C) / LEWIS / ELECTRON */
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1.5fr_1fr]">
          <div className={`relative overflow-hidden rounded-lg border ${subBoxClass}`}>
            {/* Top micro-bar inside SVG box */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/35 px-2.5 py-1.5 text-[10.5px]">
              <span className="font-mono font-semibold text-cyan-400">
                {analysis.formulaSubscript} ·{' '}
                {mode === 'ctct'
                  ? ctctStyle === 'expanded'
                    ? 'CTCT Khai triển'
                    : ctctStyle === 'condensed'
                      ? 'CTCT Thu gọn'
                      : 'CTCT Khung carbon'
                  : mode === 'lewis'
                    ? 'Lewis (Gạch nối + Cặp e⁻ tự do)'
                    : 'Electron (Cặp e⁻ dùng chung)'}
              </span>

              {mode === 'ctct' && (
                <div className="flex flex-wrap items-center gap-1">
                  {CTCT_SUBMODES.map((sub) => {
                    const active = ctctStyle === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setCtctStyle(sub.id)}
                        className={`whitespace-nowrap shrink-0 rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                            : isLight
                              ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                              : 'border-slate-700 bg-[#040814] text-slate-400 hover:text-cyan-200'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}

                  {analysis.organicDegrees.isOrganic && (
                    <button
                      type="button"
                      onClick={() => setShowDegrees((v) => !v)}
                      className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        showDegrees
                          ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                          : isLight
                            ? 'border-slate-300 bg-white text-slate-700'
                            : 'border-slate-700 bg-[#040814] text-slate-400'
                      }`}
                    >
                      <Layers className="h-3 w-3" />
                      <span>Bậc C</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {layoutSvg && (
              <svg
                viewBox={`0 0 ${layoutSvg.width} ${layoutSvg.height}`}
                className="h-[224px] w-full select-none"
                role="img"
                aria-label={`Biểu diễn ${mode} của phân tử ${analysis.formulaPlain}`}
              >
                <defs>
                  <pattern
                    id="chem2d-grid"
                    width="22"
                    height="22"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle
                      cx="1"
                      cy="1"
                      r="0.8"
                      fill={isLight ? 'rgba(15,23,42,0.1)' : 'rgba(34,211,238,0.12)'}
                    />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#chem2d-grid)" />

                {/* BONDS */}
                {layoutSvg.bonds.map((bond: Diagram2DBond) => {
                  const a = layoutSvg.atomById.get(bond.a);
                  const b = layoutSvg.atomById.get(bond.b);
                  if (!a || !b) return null;

                  const dx = b.sx - a.sx;
                  const dy = b.sy - a.sy;
                  const len = Math.hypot(dx, dy) || 1;
                  const ux = dx / len;
                  const uy = dy / len;
                  const nx = -uy;
                  const ny = ux;

                  // In skeletal mode, carbon vertices connect right at the point (trim = 0) while heteroatoms keep a tight 11px trim
                  const heteroTrim = layoutSvg.isSkeletal ? 11 : 15;
                  const trimA = a.isSkeletalVertex ? 0 : heteroTrim;
                  const trimB = b.isSkeletalVertex ? 0 : heteroTrim;
                  const x1 = a.sx + ux * Math.min(trimA, len * 0.34);
                  const y1 = a.sy + uy * Math.min(trimA, len * 0.34);
                  const x2 = b.sx - ux * Math.min(trimB, len * 0.34);
                  const y2 = b.sy - uy * Math.min(trimB, len * 0.34);
                  const isSel = selectedBond?.id === bond.id;
                  const strokeCol = isSel
                    ? '#FBBF24'
                    : isLight
                      ? '#1E293B'
                      : '#CBD5E1';

                  if (mode === 'electron') {
                    const midX = (a.sx + b.sx) * 0.5;
                    const midY = (a.sy + b.sy) * 0.5;
                    const pairOffsets =
                      bond.order === 3 ? [-6.5, 0, 6.5] : bond.order === 2 ? [-4, 4] : [0];
                    return (
                      <g
                        key={`ebond-${bond.id}`}
                        onClick={() => onSelectBondFrom2D(bond.id)}
                        className="cursor-pointer"
                      >
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={isSel ? 'rgba(251,191,36,0.45)' : 'rgba(34,211,238,0.18)'}
                          strokeWidth={12}
                          strokeLinecap="round"
                        />
                        {pairOffsets.map((off, idx) => {
                          const cx = midX + ux * off;
                          const cy = midY + uy * off;
                          const dotSpread = 3.2;
                          return (
                            <g key={idx}>
                              <circle
                                cx={cx + nx * dotSpread}
                                cy={cy + ny * dotSpread}
                                r={2.5}
                                fill={isSel ? '#FBBF24' : '#22D3EE'}
                              />
                              <circle
                                cx={cx - nx * dotSpread}
                                cy={cy - ny * dotSpread}
                                r={2.5}
                                fill={isSel ? '#FBBF24' : '#22D3EE'}
                              />
                            </g>
                          );
                        })}
                      </g>
                    );
                  }

                  // Textbook skeletal double/triple bonds: 1 continuous outer backbone + shorter inset line(s)
                  if (layoutSvg.isSkeletal && bond.order === 2 && a.isSkeletalVertex && b.isSkeletalVertex) {
                    const insetShift = 3.8 * bond.innerSide;
                    const tStart = 0.14;
                    const tEnd = 0.86;
                    const ix1 = x1 + (x2 - x1) * tStart + nx * insetShift;
                    const iy1 = y1 + (y2 - y1) * tStart + ny * insetShift;
                    const ix2 = x1 + (x2 - x1) * tEnd + nx * insetShift;
                    const iy2 = y1 + (y2 - y1) * tEnd + ny * insetShift;
                    return (
                      <g
                        key={`bond-${bond.id}`}
                        onClick={() => onSelectBondFrom2D(bond.id)}
                        className="cursor-pointer"
                      >
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="transparent"
                          strokeWidth={14}
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={strokeCol}
                          strokeWidth={isSel ? 2.8 : 2}
                          strokeLinecap="round"
                        />
                        <line
                          x1={ix1}
                          y1={iy1}
                          x2={ix2}
                          y2={iy2}
                          stroke={strokeCol}
                          strokeWidth={isSel ? 2.5 : 1.75}
                          strokeLinecap="round"
                        />
                      </g>
                    );
                  }

                  if (layoutSvg.isSkeletal && bond.order === 3) {
                    const tStart = a.isSkeletalVertex ? 0.12 : 0.04;
                    const tEnd = b.isSkeletalVertex ? 0.88 : 0.96;
                    return (
                      <g
                        key={`bond-${bond.id}`}
                        onClick={() => onSelectBondFrom2D(bond.id)}
                        className="cursor-pointer"
                      >
                        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={strokeCol}
                          strokeWidth={isSel ? 2.6 : 1.9}
                          strokeLinecap="round"
                        />
                        {[-3.5, 3.5].map((off, idx) => (
                          <line
                            key={idx}
                            x1={x1 + (x2 - x1) * tStart + nx * off}
                            y1={y1 + (y2 - y1) * tStart + ny * off}
                            x2={x1 + (x2 - x1) * tEnd + nx * off}
                            y2={y1 + (y2 - y1) * tEnd + ny * off}
                            stroke={strokeCol}
                            strokeWidth={isSel ? 2.2 : 1.65}
                            strokeLinecap="round"
                          />
                        ))}
                      </g>
                    );
                  }

                  const offsets =
                    bond.order === 3
                      ? [-4.4, 0, 4.4]
                      : bond.order === 2
                        ? layoutSvg.isSkeletal
                          ? [-2.2, 2.2]
                          : [-2.7, 2.7]
                        : [0];

                  return (
                    <g
                      key={`bond-${bond.id}`}
                      onClick={() => onSelectBondFrom2D(bond.id)}
                      className="cursor-pointer"
                    >
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="transparent"
                        strokeWidth={14}
                      />
                      {offsets.map((off, idx) => (
                        <line
                          key={idx}
                          x1={x1 + nx * off}
                          y1={y1 + ny * off}
                          x2={x2 + nx * off}
                          y2={y2 + ny * off}
                          stroke={strokeCol}
                          strokeWidth={isSel ? 2.8 : 2}
                          strokeDasharray={
                            !layoutSvg.isSkeletal && bond.aromatic && idx === 1 ? '4 3' : undefined
                          }
                          strokeLinecap="round"
                        />
                      ))}
                    </g>
                  );
                })}

                {/* ATOMS + SKELETAL VERTICES + DEGREE BADGES + LONE PAIR DOTS */}
                {layoutSvg.atoms.map((atom) => {
                  const isSel = selectedAtomIds.includes(atom.id);
                  const showDots = mode === 'lewis' || mode === 'electron';
                  const dotRadius = 15.5;
                  const degInfo = analysis.organicDegrees.carbonDetailsByAtomId[atom.id];
                  const showDegHere =
                    mode === 'ctct' &&
                    showDegrees &&
                    atom.element === 'C' &&
                    Boolean(degInfo);
                  const isFuncCenter = functionalHighlightAtomIds.has(atom.id);
                  const degColor = degInfo
                    ? DEGREE_COLORS[degInfo.degreeRoman]
                    : DEGREE_COLORS['0'];

                  return (
                    <g
                      key={`atom-${atom.id}`}
                      onClick={() => onSelectAtomFrom2D(atom.id)}
                      className="cursor-pointer"
                    >
                      {atom.isSkeletalVertex ? (
                        <>
                          {/* Invisible click target for skeletal vertex */}
                          <circle
                            cx={atom.sx}
                            cy={atom.sy}
                            r={11}
                            fill={isSel ? 'rgba(34,211,238,0.22)' : 'transparent'}
                            stroke={
                              isSel
                                ? '#22D3EE'
                                : isFuncCenter && showDegrees
                                  ? 'rgba(251,191,36,0.75)'
                                  : 'none'
                            }
                            strokeWidth={isSel ? 1.8 : 1.3}
                          />
                          {(isSel || (isFuncCenter && showDegrees)) && (
                            <circle
                              cx={atom.sx}
                              cy={atom.sy}
                              r={3.2}
                              fill={isSel ? '#22D3EE' : '#FBBF24'}
                            />
                          )}
                        </>
                      ) : (
                        <>
                          <circle
                            cx={atom.sx}
                            cy={atom.sy}
                            r={isSel ? (layoutSvg.isSkeletal ? 13 : 15) : layoutSvg.isSkeletal ? 10.5 : 12.5}
                            fill={
                              isSel
                                ? 'rgba(34,211,238,0.22)'
                                : isLight
                                  ? '#F8FAFC'
                                  : '#080F1D'
                            }
                            stroke={
                              isSel
                                ? '#22D3EE'
                                : isFuncCenter && mode === 'ctct' && showDegrees
                                  ? 'rgba(251,191,36,0.7)'
                                  : layoutSvg.isSkeletal
                                    ? 'none'
                                    : 'rgba(148,163,184,0.28)'
                            }
                            strokeWidth={isSel ? 2 : 1.1}
                          />
                          <text
                            x={atom.sx}
                            y={atom.sy + 4}
                            textAnchor="middle"
                            fontSize={atom.label.length > 2 ? 10 : 12.5}
                            fontWeight={700}
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                            fill={
                              isSel
                                ? '#22D3EE'
                                : atom.cpkColor === '#FFFFFF'
                                  ? isLight
                                    ? '#0F172A'
                                    : '#F1F5F9'
                                  : atom.cpkColor === '#1F2937' ||
                                      atom.cpkColor === '#222222' ||
                                      atom.cpkColor === '#909090'
                                    ? isLight
                                      ? '#111827'
                                      : '#E2E8F0'
                                    : atom.cpkColor
                            }
                          >
                            {atom.label}
                          </text>
                        </>
                      )}

                      {/* Carbon Degree Roman numeral (I, II, III, IV, C⁰) placed strictly along outward bisector */}
                      {showDegHere && degInfo && (() => {
                        const degAng =
                          layoutSvg.isSkeletal || layoutSvg.isCondensed
                            ? atom.degreeAngleSkeletalRad
                            : atom.degreeAngleFullRad;
                        const rDeg = atom.isSkeletalVertex ? 13 : 16.5;
                        const degX = atom.sx + Math.cos(degAng) * rDeg;
                        const degY = atom.sy - Math.sin(degAng) * rDeg;
                        const degLabel = degInfo.degreeRoman === '0' ? 'C⁰' : degInfo.degreeRoman;
                        return (
                          <text
                            x={degX}
                            y={degY}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={9}
                            fontWeight={700}
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                            fill={degColor.text}
                            stroke={isLight ? '#F8FAFC' : '#080F1D'}
                            strokeWidth={3.2}
                            strokeLinejoin="round"
                            paintOrder="stroke"
                          >
                            {degLabel}
                          </text>
                        );
                      })()}

                      {/* Formal charge superscript if non-zero */}
                      {showDots && atom.formalCharge !== 0 && (
                        <text
                          x={atom.sx + 11}
                          y={atom.sy - 7}
                          fontSize={9.5}
                          fontWeight={700}
                          fill="#F59E0B"
                        >
                          {atom.formalCharge > 0
                            ? `${atom.formalCharge > 1 ? atom.formalCharge : ''}+`
                            : `${Math.abs(atom.formalCharge) > 1 ? Math.abs(atom.formalCharge) : ''}−`}
                        </text>
                      )}

                      {/* Non-bonding Lone Pair dots around atom in Lewis & Electron modes */}
                      {showDots &&
                        atom.lonePairAnglesRad.map((ang, lpIdx) => {
                          const baseX = atom.sx + Math.cos(ang) * dotRadius;
                          const baseY = atom.sy - Math.sin(ang) * dotRadius;
                          const tx = Math.sin(ang) * 2.8;
                          const ty = Math.cos(ang) * 2.8;
                          return (
                            <g key={`lp-${atom.id}-${lpIdx}`}>
                              <circle cx={baseX + tx} cy={baseY + ty} r={2.2} fill="#F59E0B" />
                              <circle cx={baseX - tx} cy={baseY - ty} r={2.2} fill="#F59E0B" />
                            </g>
                          );
                        })}
                    </g>
                  );
                })}
              </svg>
            )}

            {mode === 'ctct' && ctctStyle === 'skeletal' && (
              <div className={`border-t border-slate-700/35 px-2.5 py-1 text-[10px] ${mutedText}`}>
                {analysis.organicDegrees.skeletalSummaryNoteVi}
              </div>
            )}
          </div>

          {/* Right side: Synced CTCT Forms, Organic Degrees & Octet Inspector */}
          <div className={`flex flex-col justify-between rounded-lg border p-3 text-xs ${subBoxClass}`}>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-cyan-400">
                  {mode === 'ctct' ? 'Cấu tạo & Bậc hữu cơ' : 'Đồng bộ 2D ↔ 3D'}
                </span>
                <span className="font-mono text-[11px] font-bold text-cyan-300">
                  {analysis.formulaSubscript}
                </span>
              </div>

              {(mode === 'lewis' || mode === 'electron') && (
                <div className="space-y-1 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex gap-0.5">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                    </span>
                    <span className={mutedText}>Cặp electron tự do (chưa liên kết)</span>
                  </div>
                  {mode === 'electron' && (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex gap-0.5">
                        <span className="h-2 w-2 rounded-full bg-cyan-400" />
                        <span className="h-2 w-2 rounded-full bg-cyan-400" />
                      </span>
                      <span className={mutedText}>Cặp electron dùng chung (cộng hoá trị)</span>
                    </div>
                  )}
                </div>
              )}

              {/* Organic degree summary in CTCT mode */}
              {mode === 'ctct' && analysis.organicDegrees.isOrganic && (
                <div className="space-y-1.5 border-t border-slate-700/35 pt-2 text-[11px]">
                  <p className={`text-[10.5px] leading-relaxed ${mutedText}`}>
                    Bậc = số nguyên tử C liên kết trực tiếp với nguyên tử C (hoặc gốc C gắn vào N) để dự đoán phản ứng.
                  </p>

                  <div className="grid grid-cols-4 gap-1 font-mono text-[10.5px] tabular-nums">
                    {(['I', 'II', 'III', 'IV'] as const).map((deg) => (
                      <div
                        key={deg}
                        className={`rounded border px-1.5 py-1 text-center ${
                          analysis.organicDegrees.carbonDegrees[deg] > 0
                            ? 'border-cyan-500/35 bg-cyan-500/10'
                            : 'border-slate-700/40 opacity-55'
                        }`}
                      >
                        <span className="block text-[9px] text-slate-400">C bậc {deg}</span>
                        <strong style={{ color: DEGREE_COLORS[deg].text }}>
                          {analysis.organicDegrees.carbonDegrees[deg]}
                        </strong>
                      </div>
                    ))}
                  </div>

                  {analysis.organicDegrees.functionalClassifications.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {analysis.organicDegrees.functionalClassifications.slice(0, 2).map((fc, idx) => (
                        <div
                          key={`${fc.kind}-${fc.atomId}-${idx}`}
                          className="rounded border border-amber-500/35 bg-amber-500/10 p-2 text-[10.5px]"
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-amber-300">
                            <span>{fc.titleVi}</span>
                            <span className="font-mono text-[10px]">{fc.formulaPattern}</span>
                          </div>
                          <p className={`mt-0.5 leading-snug ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                            {fc.ruleExplanationVi}
                          </p>
                          <p className={`mt-0.5 leading-snug ${mutedText}`}>
                            <strong>Phản ứng:</strong> {fc.reactionPredictionVi}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeSelectionAtom ? (
                <div className="rounded border border-cyan-500/35 bg-cyan-500/10 p-2 text-[11px]">
                  <div className="flex items-center justify-between font-mono font-semibold text-cyan-300">
                    <span>
                      Đang chọn: {activeSelectionAtom.element}
                      {activeSelectionAtom.id + 1}
                    </span>
                    {activeCarbonDegree && (
                      <span style={{ color: DEGREE_COLORS[activeCarbonDegree.degreeRoman].text }}>
                        Bậc {activeCarbonDegree.degreeRoman}
                      </span>
                    )}
                  </div>
                  {activeCarbonDegree && (
                    <div className={`mt-0.5 text-[10.5px] ${mutedText}`}>
                      {activeCarbonDegree.roleVi}
                    </div>
                  )}
                  <div className="mt-1 grid grid-cols-2 gap-1 font-mono text-[10.5px] tabular-nums">
                    <span>e⁻ hoá trị: {activeSelectionAtom.valenceElectrons}</span>
                    <span>Cặp riêng (LP): {activeSelectionAtom.lonePairs}</span>
                    <span>Tổng bậc LK: {activeSelectionAtom.bondOrderSum}</span>
                    <span className="text-emerald-400">
                      Octet: {activeSelectionAtom.octetElectrons}e⁻
                    </span>
                  </div>
                </div>
              ) : (
                <p className={`text-[10.5px] leading-relaxed ${mutedText}`}>
                  Click nguyên tử hoặc đỉnh khung C trên sơ đồ 2D hay mô hình 3D để kiểm tra bậc
                  Carbon và quy tắc Octet ({analysis.totalValenceElectrons} e⁻ hoá trị).
                </p>
              )}
            </div>

            <div className="mt-2 border-t border-slate-700/35 pt-2 font-mono text-[10.5px]">
              <span className={mutedText}>Thu gọn: </span>
              <span className="text-cyan-400">{analysis.condensedText}</span>
            </div>

            {compoundClass && (
              <div className="mt-2 border-t border-slate-700/35 pt-2 text-[11px] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={mutedText}>Phân loại:</span>
                  <strong className="text-emerald-400">{compoundClass.categoryLabelVi}</strong>
                </div>
                {functionalGroups.length > 0 && (
                  <div className={mutedText}>
                    <span>Nhóm chức: </span>
                    <strong className="text-cyan-400">
                      {functionalGroups.map((g) => `${g.nameVi} (${g.symbol})`).join(' · ')}
                    </strong>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expandable Textbook Reference Explorer: Bậc Alcohol & Cấu tạo ↔ Tính chất */}
      <div className="mt-3 border-t border-slate-700/35 pt-2.5">
        <button
          type="button"
          onClick={() => setShowTextbookPanel((v) => !v)}
          className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
            showTextbookPanel
              ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
              : isLight
                ? 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                : 'border-slate-800 bg-[#080F1D] text-slate-200 hover:border-cyan-500/35'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
            <span>Bảng Đối chiếu CTCT, Bậc Alcohol &amp; Nhiệt độ sôi (Nạp nhanh vào 3D)</span>
          </span>
          {showTextbookPanel ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showTextbookPanel && (
          <div className={`mt-2.5 rounded-lg border p-3 text-xs ${subBoxClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/35 pb-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTextbookTab('degree')}
                  className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    textbookTab === 'degree'
                      ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                      : isLight
                        ? 'border-slate-300 bg-white text-slate-700'
                        : 'border-slate-700 bg-[#040814] text-slate-300'
                  }`}
                >
                  Bậc Alcohol (I · II · III)
                </button>
                <button
                  type="button"
                  onClick={() => setTextbookTab('comparison')}
                  className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    textbookTab === 'comparison'
                      ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                      : isLight
                        ? 'border-slate-300 bg-white text-slate-700'
                        : 'border-slate-700 bg-[#040814] text-slate-300'
                  }`}
                >
                  Cấu tạo ↔ Nhiệt độ sôi &amp; Tính chất
                </button>
              </div>
              <span className={`text-[10.5px] ${mutedText}`}>
                Bấm vào bất kỳ chất nào để dựng mô hình 3D &amp; CTCT đồng bộ
              </span>
            </div>

            {textbookTab === 'degree' ? (
              <div className="mt-2.5 overflow-x-auto">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className={`border-b border-slate-700/40 ${mutedText}`}>
                      <th className="py-1.5 pr-3 font-semibold">Alcohol</th>
                      <th className="py-1.5 pr-3 font-semibold">Công thức tổng quát</th>
                      <th className="py-1.5 pr-3 font-semibold">Quy tắc &amp; Phản ứng dự đoán</th>
                      <th className="py-1.5 font-semibold">Ví dụ 3D</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/25">
                    {ALCOHOL_DEGREE_TABLE.map((row) => (
                      <tr key={row.degree} className="align-top">
                        <td className="py-2 pr-3 font-semibold text-amber-300 whitespace-nowrap">
                          {row.degree}
                        </td>
                        <td className="py-2 pr-3 font-mono text-cyan-300 whitespace-nowrap">
                          {row.pattern}
                        </td>
                        <td className="py-2 pr-3">
                          <div>{row.rule}</div>
                          <div className={`text-[10px] ${mutedText}`}>{row.oxidation}</div>
                        </td>
                        <td className="py-2">
                          <div className="flex flex-wrap gap-1.5">
                            {row.examples.map((ex) => {
                              const isCurrent = molecule?.id === ex.presetId;
                              return (
                                <button
                                  key={ex.presetId}
                                  type="button"
                                  onClick={() => handleLoadPresetById(ex.presetId)}
                                  className={`whitespace-nowrap shrink-0 rounded border px-2 py-1 font-mono text-[10.5px] transition-colors ${
                                    isCurrent
                                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                      : isLight
                                        ? 'border-slate-300 bg-white text-slate-800 hover:border-cyan-500'
                                        : 'border-slate-700 bg-[#040814] text-slate-200 hover:border-cyan-400'
                                  }`}
                                >
                                  {ex.name} ({ex.label})
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-2.5 overflow-x-auto">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className={`border-b border-slate-700/40 ${mutedText}`}>
                      <th className="py-1.5 pr-3 font-semibold">Yếu tố cấu tạo</th>
                      <th className="py-1.5 pr-3 font-semibold">Hợp chất hữu cơ</th>
                      <th className="py-1.5 pr-3 font-semibold text-right">Nhiệt độ sôi (°C)</th>
                      <th className="py-1.5 font-semibold">Tính chất / Ứng dụng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/25">
                    {STRUCTURE_PROPERTY_ROWS.flatMap((group) =>
                      group.items.map((item, idx) => {
                        const isCurrent = molecule?.id === item.presetId;
                        return (
                          <tr key={item.presetId}>
                            {idx === 0 && (
                              <td
                                rowSpan={group.items.length}
                                className={`py-2 pr-3 font-medium align-middle border-r border-slate-700/25 ${mutedText}`}
                              >
                                {group.category}
                              </td>
                            )}
                            <td className="py-1.5 px-2.5">
                              <button
                                type="button"
                                onClick={() => handleLoadPresetById(item.presetId)}
                                className={`whitespace-nowrap shrink-0 rounded border px-2 py-0.5 font-mono text-[10.5px] transition-colors ${
                                  isCurrent
                                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                    : isLight
                                      ? 'border-slate-300 bg-white text-slate-800 hover:border-cyan-500'
                                      : 'border-slate-700 bg-[#040814] text-slate-200 hover:border-cyan-400'
                                }`}
                              >
                                {item.name} · {item.formula}
                              </button>
                            </td>
                            <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-amber-300">
                              {item.boilingC}
                            </td>
                            <td className="py-1.5">{item.property}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
