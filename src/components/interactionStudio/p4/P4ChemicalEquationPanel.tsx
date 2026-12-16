import { useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import type { ChemicalReactionModel } from '../../../chemistry/interactionStudio/p4/types';

interface P4ChemicalEquationPanelProps {
  reaction: ChemicalReactionModel;
  activeEquationOverride?: string;
}

type EquationViewMode = 'net_ionic' | 'ionic' | 'molecular';

export function P4ChemicalEquationPanel({
  reaction,
  activeEquationOverride,
}: P4ChemicalEquationPanelProps) {
  const [eqMode, setEqMode] = useState<EquationViewMode>('net_ionic');

  const eqText =
    eqMode === 'molecular'
      ? reaction.equations.molecularEquation
      : eqMode === 'ionic'
        ? reaction.equations.ionicEquation
        : activeEquationOverride || reaction.equations.netIonicEquation;

  const elements = Array.from(
    new Set([
      ...Object.keys(reaction.equations.elementCountsReactants),
      ...Object.keys(reaction.equations.elementCountsProducts),
    ])
  );

  const acidBasePairs = [...reaction.reactants, ...reaction.products].filter(
    (s) => s.acidBaseRole && s.acidBaseRole !== 'neutral'
  );

  return (
    <div className="space-y-3 text-xs">
      {/* Equation Mode Segment */}
      <div className="rounded-lg border border-cyan-500/25 bg-[#040814] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Phương trình Hóa học &amp; Tỷ lượng
          </span>
          <div className="inline-flex rounded border border-cyan-500/25 bg-[#0A1224] p-0.5 text-[10px]">
            {(
              [
                ['net_ionic', 'Ion rút gọn'],
                ['ionic', 'Ion đầy đủ'],
                ['molecular', 'Phân tử'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setEqMode(id)}
                className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  eqMode === id
                    ? 'bg-cyan-400 text-[#040814] font-semibold'
                    : 'text-slate-300 hover:text-cyan-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 rounded border border-cyan-500/20 bg-[#0A1224] px-3 py-2.5 font-mono text-[13px] font-medium text-cyan-100">
          {eqText}
        </div>

        {/* Stoichiometry & Charge Balance Audit */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-2 text-slate-300 tabular-nums">
            <span className="text-slate-500">Bảo toàn nguyên tử:</span>
            {elements.map((el) => {
              const l = reaction.equations.elementCountsReactants[el] ?? 0;
              const r = reaction.equations.elementCountsProducts[el] ?? 0;
              return (
                <span key={el} className={l === r ? 'text-emerald-300' : 'text-rose-300'}>
                  {el}:{l}={r}
                </span>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 tabular-nums">
            {reaction.equations.stoichiometryBalanced &&
            reaction.equations.netChargeReactants === reaction.equations.netChargeProducts ? (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Điện tích: {reaction.equations.netChargeReactants} ={' '}
                  {reaction.equations.netChargeProducts}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-rose-300">
                <XCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Chưa cân bằng</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Brønsted-Lowry Conjugate Pairs (for Acid-Base) */}
      {acidBasePairs.length > 0 && (
        <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Cặp Axit – Bazơ Liên hợp (Brønsted–Lowry)
          </div>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {acidBasePairs.map((sp) => (
              <div
                key={`${sp.speciesId}_${sp.acidBaseRole}`}
                className="flex items-center justify-between gap-2 rounded border border-cyan-500/15 bg-[#0A1224] px-2.5 py-1.5"
              >
                <span className="font-mono text-cyan-100">{sp.unicodeFormula}</span>
                <span className="text-[11px] text-slate-300">
                  {sp.acidBaseRole === 'proton_donor'
                    ? 'Axit (Cho H⁺)'
                    : sp.acidBaseRole === 'proton_acceptor'
                      ? 'Bazơ (Nhận H⁺)'
                      : sp.acidBaseRole === 'conjugate_acid'
                        ? 'Axit liên hợp'
                        : 'Bazơ liên hợp'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Redox Half-Reactions & Oxidation States */}
      {reaction.oxidationStateChanges.length > 0 && (
        <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
              Bán phản ứng &amp; Biến đổi Số Oxi hóa
            </span>
            <span className="font-mono text-[10px] text-amber-300">
              Kế toán 2e⁻ bề mặt
            </span>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {reaction.oxidationStateChanges.map((ox) => (
              <div
                key={ox.element}
                className="rounded border border-cyan-500/15 bg-[#0A1224] p-2"
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-cyan-100">
                    {ox.element}: {ox.initialOxidationState >= 0 ? `+${ox.initialOxidationState}` : ox.initialOxidationState} →{' '}
                    {ox.finalOxidationState >= 0 ? `+${ox.finalOxidationState}` : ox.finalOxidationState}
                  </span>
                  <span
                    className={
                      ox.process === 'oxidation' ? 'text-amber-300' : 'text-emerald-300'
                    }
                  >
                    {ox.process === 'oxidation' ? 'Oxi hóa' : 'Khử'} ({ox.electronsPerAtom}e⁻)
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{ox.noteVi}</p>
              </div>
            ))}
          </div>
          {reaction.electronTransferAnnotations.map((et) => (
            <div
              key={et.id}
              className="rounded border border-cyan-500/15 bg-[#0A1224] p-2 font-mono text-[11px] space-y-1"
            >
              <div className="text-amber-200">{et.oxidationHalfReaction}</div>
              <div className="text-emerald-200">{et.reductionHalfReaction}</div>
              <div className="flex items-start gap-1.5 pt-1 font-sans text-[10px] text-slate-400">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-300" />
                <span>{et.noteVi}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reaction Conditions */}
      <div className="rounded-lg border border-cyan-500/15 bg-[#040814] p-2.5">
        <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
          Điều kiện Phản ứng &amp; Thông số Chuẩn
        </div>
        <div className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
          {reaction.reactionConditions.map((cond, idx) => (
            <div key={idx} className="rounded border border-cyan-500/10 bg-[#0A1224] px-2.5 py-1.5">
              <div className="text-[10px] text-slate-400">{cond.parameterVi}</div>
              <div className="font-mono text-xs text-cyan-100 tabular-nums">
                {cond.value} <span className="text-slate-500">{cond.unit}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
