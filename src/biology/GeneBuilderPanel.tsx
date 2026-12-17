import { GENE_CONSTRUCTION_STEPS, inspectNucleotideAt } from './bioEngine';
import { useI18n } from '../i18n/translations';
import type { ComputedGeneState } from './types';

interface GeneBuilderPanelProps {
  geneState: ComputedGeneState;
  constructionStep: number;
  onChangeStep: (step: number) => void;
  selectedNtIndex: number;
  onSelectNtIndex: (idx: number) => void;
  onJumpToProcess: (tab: 'transcription' | 'translation') => void;
  onOpenComposer?: () => void;
  onOpenGeneticEngineering?: () => void;
}

export function GeneBuilderPanel({
  geneState,
  constructionStep,
  onChangeStep,
  selectedNtIndex,
  onSelectNtIndex,
  onJumpToProcess,
  onOpenComposer,
  onOpenGeneticEngineering,
}: GeneBuilderPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const activeStepMeta =
    GENE_CONSTRUCTION_STEPS.find((s) => s.step === constructionStep) ??
    GENE_CONSTRUCTION_STEPS[8];
  const ntInfo = inspectNucleotideAt(geneState, selectedNtIndex);

  const isProteinCoding = geneState.gene.category === 'protein_coding';
  const startReg = geneState.gene.regions.find((r) => r.role === 'start_codon');
  const stopReg = geneState.gene.regions.find((r) => r.role === 'stop_codon');

  const inspectorRows: Array<{ label: string; value: string; na?: boolean }> = [
    { label: 'Gene ID', value: `${geneState.gene.symbol} (${geneState.gene.id})` },
    { label: isEn ? 'Organism' : 'Sinh vật tham chiếu', value: isEn ? geneState.organism.titleEn : geneState.organism.titleVi },
    {
      label: isEn ? 'Length / GC%' : 'Độ dài / Tỉ lệ GC',
      value: `${geneState.effectiveSequence5to3.length} nt · GC ${geneState.gcPercent}%`,
    },
    {
      label: isEn ? 'Strand & Orientation' : 'Mạch tham chiếu & Chiều',
      value: geneState.organism.isDoubleStranded
        ? `${geneState.gene.strand} strand (5' → 3' coding / 3' → 5' template)`
        : `+ssRNA sense (5' → 3')`,
    },
    {
      label: isEn ? 'Coding Region (CDS)' : 'Vùng mã hóa',
      value: isProteinCoding
        ? `${startReg ? startReg.startIdx + 1 : 1}..${stopReg ? stopReg.endIdx + 1 : geneState.effectiveSequence5to3.length} nt`
        : isEn
          ? 'N/A — Functional Non-Coding RNA Gene'
          : 'Không áp dụng — Gene RNA chức năng',
      na: !isProteinCoding,
    },
    {
      label: 'Start / Stop Codon',
      value: isProteinCoding && startReg && stopReg
        ? `${geneState.effectiveSequence5to3.slice(startReg.startIdx, startReg.endIdx + 1)} / ${geneState.effectiveSequence5to3.slice(stopReg.startIdx, stopReg.endIdx + 1)}`
        : isEn
          ? 'N/A (RNA product not translated)'
          : 'Không áp dụng (RNA không dịch mã)',
      na: !isProteinCoding,
    },
    {
      label: isEn ? 'Expression Product' : 'Sản phẩm biểu hiện',
      value: isProteinCoding
        ? `${isEn ? geneState.gene.productNameEn : geneState.gene.productNameVi} (${geneState.polypeptide.length} aa)`
        : `${isEn ? geneState.gene.productNameEn : geneState.gene.productNameVi} (${geneState.rnaTranscript5to3.length} nt RNA)`,
    },
    {
      label: isEn ? 'Molecular Function' : 'Chức năng phân tử',
      value: isEn ? geneState.gene.molecularFunctionEn : geneState.gene.molecularFunctionVi,
    },
  ];

  return (
    <div className="space-y-4">
      {(onOpenComposer || onOpenGeneticEngineering) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-[#0A1224] px-3.5 py-2.5 text-xs">
          <span className="font-mono text-[11px] text-slate-300">
            {geneState.gene.id.startsWith('custom_') || geneState.gene.id.startsWith('crispr_')
              ? isEn
                ? 'Active Custom / CRISPR Construct'
                : 'Đang mở Gene Tùy chỉnh / Biến thể CRISPR'
              : isEn
                ? 'Molecular Engineering Tools'
                : 'Công cụ Kỹ thuật Di truyền'}
          </span>
          <div className="flex flex-wrap gap-2">
            {onOpenComposer && (
              <button
                type="button"
                onClick={onOpenComposer}
                className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:bg-cyan-500/25"
              >
                + {isEn ? 'Custom DNA/FASTA' : 'Nhập chuỗi tùy ý'}
              </button>
            )}
            {onOpenGeneticEngineering && (
              <button
                type="button"
                onClick={onOpenGeneticEngineering}
                className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] text-emerald-200 hover:bg-emerald-500/25"
              >
                {isEn ? 'CRISPR / PCR / Gel →' : 'CRISPR / PCR / Điện di →'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mode A: 9-Step Structural Gene Construction */}
      <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-emerald-100">
              {isEn ? 'Mode A — Gene Construction & Annotation (9 Steps)' : 'Mode A — Dựng mô hình & Chú giải Gene (9 bước)'}
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {isEn
                ? 'Interactive molecular modeling workflow (not an evolutionary claim of biogenesis).'
                : 'Quy trình tạo dựng mô hình phân tử và chú giải gene (không khẳng định nguồn gốc tiến hóa tự nhiên diễn ra theo đúng 9 bước).'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeStep(Math.max(1, constructionStep - 1))}
              disabled={constructionStep <= 1}
              className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 disabled:opacity-40 hover:border-emerald-400"
            >
              {isEn ? 'Prev' : 'Lùi'}
            </button>
            <button
              type="button"
              onClick={() => onChangeStep(Math.min(9, constructionStep + 1))}
              disabled={constructionStep >= 9}
              className="rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-[#040814] disabled:opacity-40 hover:bg-emerald-400"
            >
              {isEn ? 'Next' : 'Tiếp'}
            </button>
          </div>
        </div>

        {/* Step selector pills */}
        <div className="mt-3 grid grid-cols-9 gap-1">
          {GENE_CONSTRUCTION_STEPS.map((s) => {
            const active = s.step === constructionStep;
            const done = s.step < constructionStep;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => onChangeStep(s.step)}
                className={`rounded-md border py-1.5 font-mono text-xs tabular-nums transition-colors ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/25 font-semibold text-emerald-200'
                    : done
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-800 bg-[#040814] text-slate-400 hover:border-slate-600'
                }`}
              >
                {s.step}
              </button>
            );
          })}
        </div>

        <div className="mt-3 rounded-lg border border-emerald-500/20 bg-[#040814] p-3">
          <div className="text-xs font-semibold text-emerald-300">
            {isEn ? activeStepMeta.titleEn : activeStepMeta.titleVi}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            {isEn ? activeStepMeta.detailEn : activeStepMeta.detailVi}
          </p>
        </div>
      </div>

      {/* Clickable Nucleotide Sequence Strip */}
      <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-200">
            {isEn
              ? "Click any Nucleotide (5' → 3' Strand)"
              : "Chọn từng Nucleotide trên mạch 5' → 3'"}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-emerald-300">
            nt #{ntInfo.position1Based} · {ntInfo.base}
            {ntInfo.complementBase ? ` ≡ ${ntInfo.complementBase} (${ntInfo.hydrogenBonds} H)` : ' (ssRNA)'}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-0.5 rounded-lg border border-slate-800 bg-[#040814] p-2 font-mono text-[11px]">
          {geneState.codingStrand5to3.split('').map((b, idx) => {
            const reg = geneState.gene.regions.find((r) => idx >= r.startIdx && idx <= r.endIdx);
            const isSel = idx === selectedNtIndex;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectNtIndex(idx)}
                title={`nt ${idx + 1}: ${b} (${reg ? (isEn ? reg.labelEn : reg.labelVi) : 'Flanking'})`}
                style={{
                  borderColor: isSel ? '#34D399' : reg ? `${reg.color}55` : '#1E293B',
                }}
                className={`h-6 w-5 rounded border text-center leading-none transition-colors ${
                  isSel
                    ? 'bg-emerald-500 text-[#040814] font-bold'
                    : 'bg-[#0B1428] text-slate-200 hover:bg-slate-800'
                }`}
              >
                {b}
              </button>
            );
          })}
        </div>

        {/* Single Nucleotide Inspector Detail */}
        <div className="mt-3 grid gap-2 rounded-lg border border-slate-800 bg-[#040814] p-3 text-xs sm:grid-cols-2">
          <div>
            <span className="text-[11px] text-slate-400">
              {isEn ? 'Base & Chemical Ring' : 'Base & Nhóm hóa học'}:{' '}
            </span>
            <span className="font-mono font-semibold text-emerald-300">
              {ntInfo.base} ({ntInfo.baseClass})
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-400">
              {isEn ? 'Pentose & Phosphate' : 'Đường Pentose & Phosphate'}:{' '}
            </span>
            <span className="text-slate-200">
              {isEn ? ntInfo.sugarNameEn : ntInfo.sugarNameVi}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-400">
              {isEn ? 'Complement Pair' : 'Cặp bổ sung'}:{' '}
            </span>
            <span className="font-mono text-cyan-300">
              {ntInfo.complementBase
                ? `${ntInfo.base} – ${ntInfo.complementBase} (${ntInfo.hydrogenBonds} H-bonds)`
                : isEn
                  ? 'Single-stranded (+ssRNA)'
                  : 'Mạch đơn (+ssRNA)'}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-400">
              {isEn ? 'Regulatory / Codon Role' : 'Vai trò điều hòa / Codon'}:{' '}
            </span>
            <span className="text-slate-200">
              {isEn ? ntInfo.regionLabelEn : ntInfo.regionLabelVi}
              {ntInfo.codonTriplet ? ` · ${ntInfo.codonTriplet} → ${ntInfo.aminoAcidLabel}` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Scientific Gene Inspector */}
      <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3.5">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <h4 className="text-xs font-semibold text-emerald-100">
            {isEn ? 'Scientific Gene Inspector' : 'Bảng thông số Khoa học của Gene'}
          </h4>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onJumpToProcess('transcription')}
              className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 font-mono text-[11px] text-cyan-300 hover:bg-cyan-500/20"
            >
              {isEn ? 'Run Transcription →' : 'Mô phỏng Phiên mã →'}
            </button>
            {isProteinCoding && (
              <button
                type="button"
                onClick={() => onJumpToProcess('translation')}
                className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 font-mono text-[11px] text-emerald-300 hover:bg-emerald-500/20"
              >
                {isEn ? 'Run Translation →' : 'Mô phỏng Dịch mã →'}
              </button>
            )}
          </div>
        </div>

        <dl className="mt-2.5 grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
          {inspectorRows.map((row) => (
            <div key={row.label} className="border-b border-slate-800/70 pb-1.5">
              <dt className="text-[11px] text-slate-400">{row.label}</dt>
              <dd className={`mt-0.5 font-mono text-[11.5px] ${row.na ? 'text-slate-500 italic' : 'text-slate-100'}`}>
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
