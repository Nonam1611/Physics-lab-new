import { useMemo, useState } from 'react';
import { Atom, Layers, Sparkles } from 'lucide-react';
import {
  classifyCompound,
  detectFunctionalGroupsFromMolecule,
} from '../compoundAnalytics';
import {
  analyzeMolecularFormulas,
  type Diagram2DAtom,
  type Diagram2DBond,
  type FormulaViewMode,
} from '../formulaEngine';
import type { BondRecord, MoleculeData } from '../types';

interface ChemicalFormulasPanelProps {
  molecule: MoleculeData | null;
  isLight: boolean;
  selectedAtomIds: number[];
  selectedBond: BondRecord | null;
  onSelectAtomFrom2D: (atomId: number) => void;
  onSelectBondFrom2D: (bondId: number) => void;
}

const MODE_TABS: Array<{ id: FormulaViewMode; label: string; shortDesc: string }> = [
  { id: 'ctpt', label: 'CTPT', shortDesc: 'Công thức phân tử & thành phần %' },
  { id: 'ctct', label: 'CTCT', shortDesc: 'Công thức cấu tạo (Kekulé 2D)' },
  { id: 'lewis', label: 'Lewis', shortDesc: 'Gạch nối + cặp electron tự do (LP)' },
  { id: 'electron', label: 'Electron', shortDesc: 'Cặp electron dùng chung & quy tắc Octet' },
];

export function ChemicalFormulasPanel({
  molecule,
  isLight,
  selectedAtomIds,
  selectedBond,
  onSelectAtomFrom2D,
  onSelectBondFrom2D,
}: ChemicalFormulasPanelProps) {
  const [mode, setMode] = useState<FormulaViewMode>('lewis');
  const [condensedCtct, setCondensedCtct] = useState<boolean>(false);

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

  // Fit 2D coordinates neatly into a crisp 420x210 SVG viewBox
  const layoutSvg = useMemo(() => {
    if (!analysis) return null;
    const useCondensed = mode === 'ctct' && condensedCtct;
    const atoms = useCondensed ? analysis.condensedAtoms : analysis.fullAtoms;
    const bonds = useCondensed ? analysis.condensedBonds : analysis.fullBonds;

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
    const padX = 58;
    const padY = 44;
    const scale = Math.min((width - padX * 2) / spanX, (height - padY * 2) / spanY, 68);

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;

    const toSvg = (a: Diagram2DAtom) => ({
      ...a,
      sx: width * 0.5 + (a.x - cx) * scale,
      sy: height * 0.5 - (a.y - cy) * scale, // flip y for standard visual orientation
    });

    const svgAtoms = atoms.map(toSvg);
    const atomById = new Map(svgAtoms.map((a) => [a.id, a]));

    return {
      width,
      height,
      atoms: svgAtoms,
      bonds,
      atomById,
    };
  }, [analysis, mode, condensedCtct]);

  const panelClass = isLight
    ? 'border-slate-300 bg-white text-slate-900'
    : 'border-cyan-500/20 bg-[#0B1220] text-slate-100';
  const subBoxClass = isLight
    ? 'border-slate-200 bg-slate-50 text-slate-800'
    : 'border-slate-800 bg-[#080F1D] text-slate-100';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  return (
    <div className={`rounded-xl border p-3.5 ${panelClass}`}>
      {/* Header + Live Sync Badge + Formula Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/35 pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-cyan-400" />
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Công thức &amp; Biểu diễn phân tử (Đồng bộ 3D)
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
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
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
              <div className="text-right font-mono text-xs">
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
                <span className="font-mono font-semibold text-amber-300">
                  {analysis.totalValenceElectrons} e⁻
                </span>
              </div>
            </div>

            <div className="mt-2.5 border-t border-slate-700/35 pt-2">
              <span className={`block text-[10px] ${mutedText}`}>Công thức thu gọn</span>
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
                  <div className="flex items-center justify-between font-mono text-[11px]">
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
        /* INTERACTIVE 2D DIAGRAM FOR CTCT / LEWIS / ELECTRON SYNCED WITH 3D */
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[1.5fr_1fr]">
          <div className={`relative overflow-hidden rounded-lg border ${subBoxClass}`}>
            {/* Top micro-bar inside SVG box */}
            <div className="flex items-center justify-between border-b border-slate-700/35 px-2.5 py-1.5 text-[10.5px]">
              <span className="font-mono font-semibold text-cyan-400">
                {analysis.formulaSubscript} ·{' '}
                {mode === 'ctct'
                  ? condensedCtct
                    ? 'CTCT Thu gọn C–H'
                    : 'CTCT Khai triển đầy đủ'
                  : mode === 'lewis'
                    ? 'Lewis (Gạch nối + Cặp e⁻ tự do)'
                    : 'Electron (Cặp e⁻ dùng chung)'}
              </span>

              {mode === 'ctct' && (
                <button
                  type="button"
                  onClick={() => setCondensedCtct((v) => !v)}
                  className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-300 hover:bg-cyan-500/20"
                >
                  <Layers className="h-3 w-3" />
                  <span>{condensedCtct ? 'Khai triển H' : 'Thu gọn C–H'}</span>
                </button>
              )}
            </div>

            {layoutSvg && (
              <svg
                viewBox={`0 0 ${layoutSvg.width} ${layoutSvg.height}`}
                className="h-[216px] w-full select-none"
                role="img"
                aria-label={`Biểu diễn ${mode} của phân tử ${analysis.formulaPlain}`}
              >
                {/* Subtle lab background dots */}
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

                  // Trim ends neatly around atom text circles
                  const trim = 15;
                  const x1 = a.sx + ux * Math.min(trim, len * 0.34);
                  const y1 = a.sy + uy * Math.min(trim, len * 0.34);
                  const x2 = b.sx - ux * Math.min(trim, len * 0.34);
                  const y2 = b.sy - uy * Math.min(trim, len * 0.34);
                  const isSel = selectedBond?.id === bond.id;
                  const strokeCol = isSel
                    ? '#FBBF24'
                    : isLight
                      ? '#1E293B'
                      : '#CBD5E1';

                  if (mode === 'electron') {
                    // Shared electron dot pairs along bond midpoint!
                    const midX = (a.sx + b.sx) * 0.5;
                    const midY = (a.sy + b.sy) * 0.5;
                    const pairOffsets =
                      bond.order === 3 ? [-6.5, 0, 6.5] : bond.order === 2 ? [-4, 4] : [0];
                    // If bond is mostly horizontal, pair dots vertically (nx/ny); along bond axis slightly separated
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
                          // Two electrons in each shared pair separated perpendicular or along bond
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

                  // CTCT or Lewis line bonds
                  const offsets =
                    bond.order === 3 ? [-4.6, 0, 4.6] : bond.order === 2 ? [-2.7, 2.7] : [0];

                  return (
                    <g
                      key={`bond-${bond.id}`}
                      onClick={() => onSelectBondFrom2D(bond.id)}
                      className="cursor-pointer"
                    >
                      {/* Wide invisible hit target for easy clicking */}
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
                          strokeDasharray={bond.aromatic && idx === 1 ? '4 3' : undefined}
                          strokeLinecap="round"
                        />
                      ))}
                    </g>
                  );
                })}

                {/* ATOMS + LONE PAIR DOTS */}
                {layoutSvg.atoms.map((atom) => {
                  const isSel = selectedAtomIds.includes(atom.id);
                  const showDots = mode === 'lewis' || mode === 'electron';
                  const dotRadius = 15.5;

                  return (
                    <g
                      key={`atom-${atom.id}`}
                      onClick={() => onSelectAtomFrom2D(atom.id)}
                      className="cursor-pointer"
                    >
                      {/* Highlight halo when synced with 3D selection */}
                      <circle
                        cx={atom.sx}
                        cy={atom.sy}
                        r={isSel ? 15 : 12.5}
                        fill={
                          isSel
                            ? 'rgba(34,211,238,0.22)'
                            : isLight
                              ? '#F8FAFC'
                              : '#080F1D'
                        }
                        stroke={isSel ? '#22D3EE' : 'rgba(148,163,184,0.28)'}
                        strokeWidth={isSel ? 2 : 1}
                      />

                      <text
                        x={atom.sx}
                        y={atom.sy + 4}
                        textAnchor="middle"
                        fontSize={atom.label.length > 2 ? 10.5 : 13}
                        fontWeight={700}
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        fill={
                          isSel
                            ? '#22D3EE'
                            : atom.cpkColor === '#FFFFFF'
                              ? isLight
                                ? '#0F172A'
                                : '#F1F5F9'
                              : atom.cpkColor === '#1F2937' || atom.cpkColor === '#222222' || atom.cpkColor === '#909090'
                                ? isLight
                                  ? '#111827'
                                  : '#E2E8F0'
                                : atom.cpkColor
                        }
                      >
                        {atom.label}
                      </text>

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
                          // SVG y is flipped wrt project math, so negate sin(ang)
                          const baseY = atom.sy - Math.sin(ang) * dotRadius;
                          const tx = Math.sin(ang) * 2.8;
                          const ty = Math.cos(ang) * 2.8;
                          return (
                            <g key={`lp-${atom.id}-${lpIdx}`}>
                              <circle
                                cx={baseX + tx}
                                cy={baseY + ty}
                                r={2.2}
                                fill="#F59E0B"
                              />
                              <circle
                                cx={baseX - tx}
                                cy={baseY - ty}
                                r={2.2}
                                fill="#F59E0B"
                              />
                            </g>
                          );
                        })}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          {/* Right side: Formula Legend & Synced Octet Inspector */}
          <div className={`flex flex-col justify-between rounded-lg border p-3 text-xs ${subBoxClass}`}>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-cyan-400">
                  Đồng bộ 2D ↔ 3D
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

              {activeSelectionAtom ? (
                <div className="rounded border border-cyan-500/35 bg-cyan-500/10 p-2 text-[11px]">
                  <div className="font-mono font-semibold text-cyan-300">
                    Đang chọn: {activeSelectionAtom.element}
                    {activeSelectionAtom.id + 1}
                  </div>
                  <div className="mt-1 grid grid-cols-2 gap-1 font-mono text-[10.5px]">
                    <span>e⁻ hoá trị: {activeSelectionAtom.valenceElectrons}</span>
                    <span>Cặp riêng (LP): {activeSelectionAtom.lonePairs}</span>
                    <span>Tổng bậc LK: {activeSelectionAtom.bondOrderSum}</span>
                    <span className="text-emerald-400">
                      Octet: {activeSelectionAtom.octetElectrons}e⁻
                    </span>
                  </div>
                </div>
              ) : (
                <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                  Click bất kỳ nguyên tử hay liên kết nào trên sơ đồ 2D hoặc mô hình 3D để chọn
                  đồng bộ và kiểm tra quy tắc Octet ({analysis.totalValenceElectrons} e⁻ hoá trị).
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
                  <span className={mutedText}>Phân loại hợp chất:</span>
                  <strong className="text-emerald-400">{compoundClass.categoryLabelVi}</strong>
                </div>
                {functionalGroups.length > 0 && (
                  <div className={mutedText}>
                    <span>Nhóm chức nhận diện: </span>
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
    </div>
  );
}
