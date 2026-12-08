import { Download, RotateCcw } from 'lucide-react';
import {
  buildBiologyExportCsv,
  buildBiologyExportJson,
  buildEntityBreadcrumbs,
  runScientificValidation,
} from './bioEngine';
import { useI18n } from '../i18n/translations';
import type {
  BiologyWorkspaceTab,
  ComputedGeneState,
  NucleotideBase,
  ReplicationModel,
  SequenceMutation,
} from './types';

interface IntegratedValidationPanelProps {
  mode: 'integrated' | 'validation';
  geneState: ComputedGeneState;
  mutation: SequenceMutation;
  onChangeMutation: (mut: SequenceMutation) => void;
  replicationModel: ReplicationModel;
  replicationGeneration: number;
  onNavigateTab: (tab: BiologyWorkspaceTab) => void;
  onSelectNtIndex: (idx: number) => void;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function IntegratedValidationPanel({
  mode,
  geneState,
  mutation,
  onChangeMutation,
  replicationModel,
  replicationGeneration,
  onNavigateTab,
  onSelectNtIndex,
}: IntegratedValidationPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const breadcrumbs = buildEntityBreadcrumbs(geneState);
  const checks = runScientificValidation(geneState, replicationModel, replicationGeneration);
  const passCount = checks.filter((c) => c.passed).length;

  const baseChoices: NucleotideBase[] =
    geneState.gene.acidKind === 'RNA' ? ['A', 'U', 'G', 'C'] : ['A', 'T', 'G', 'C'];

  const handleExportCsv = () => {
    const csv = buildBiologyExportCsv(geneState, replicationModel, replicationGeneration);
    downloadFile(`biology_lab_${geneState.organism.id}_${geneState.gene.id}.csv`, csv, 'text/csv');
  };

  const handleExportJson = () => {
    const json = buildBiologyExportJson(geneState, replicationModel, replicationGeneration, checks);
    downloadFile(`biology_lab_${geneState.organism.id}_${geneState.gene.id}.json`, json, 'application/json');
  };

  return (
    <div className="space-y-5">
      {/* Bidirectional Entity Graph Explorer (Protein <-> mRNA <-> Gene <-> Genome <-> Cell/Virus) */}
      <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-emerald-100">
              {isEn
                ? 'P8 — Bidirectional Biological Entity Graph'
                : 'P8 — Hệ thống liên kết dữ liệu hai chiều (Entity Graph)'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {isEn
                ? 'Traverse top-down from Cell/Virus to Protein or trace backward from Protein to its exact Gene locus.'
                : 'Truy xuất hai chiều từ Tế bào/Virus đến Protein hoặc truy ngược từ Protein về đúng vị trí Gene trên bộ gene.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-mono text-[11px] text-emerald-200 hover:bg-emerald-500/20"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 font-mono text-[11px] text-cyan-200 hover:bg-cyan-500/20"
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-5">
          {breadcrumbs.map((node, i) => (
            <button
              key={node.level}
              type="button"
              onClick={() => onNavigateTab(node.targetTab)}
              className="rounded-lg border border-slate-800 bg-[#040814] p-3 text-left transition-colors hover:border-emerald-400/60"
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                0{i + 1}. {node.level}
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-100 line-clamp-1">
                {isEn ? node.labelEn : node.labelVi}
              </div>
              <div className="mt-1 font-mono text-[10.5px] text-slate-400 line-clamp-1">
                {node.detail}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Live Sequence Mutation & Multi-level Recalculation Sandbox */}
      {mode === 'integrated' && (
        <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-emerald-100">
                {isEn
                  ? 'Live Nucleotide Mutation Sandbox & Product Recalculation'
                  : 'Mô phỏng Đột biến Trình tự & Tính lại Kết quả tức thời'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                {isEn ? geneState.mutationSummaryEn : geneState.mutationSummaryVi}
              </p>
            </div>
            {geneState.isMutated && (
              <button
                type="button"
                onClick={() => onChangeMutation({ type: 'none', index: 0, base: baseChoices[0] })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-200 hover:bg-rose-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isEn ? 'Reset Wild-Type' : 'Khôi phục chuẩn'}
              </button>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-400">
                {isEn ? 'Mutation Type' : 'Loại biến đổi'}
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['none', isEn ? 'Wild-Type' : 'Chuẩn (Gốc)'],
                    ['substitute', isEn ? 'Substitute' : 'Thay thế'],
                    ['insert', isEn ? 'Insert (+1)' : 'Thêm (+1)'],
                    ['delete', isEn ? 'Delete (-1)' : 'Mất (-1)'],
                  ] as const
                ).map(([tId, lbl]) => (
                  <button
                    key={tId}
                    type="button"
                    onClick={() => onChangeMutation({ ...mutation, type: tId })}
                    className={`rounded-md border px-2 py-1.5 text-xs ${
                      mutation.type === tId
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-slate-800 bg-[#040814] text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-400">
                {isEn ? 'Target Nucleotide Index' : 'Vị trí Nucleotide tác động'}:{' '}
                <span className="font-mono tabular-nums text-emerald-300">
                  nt #{mutation.index + 1}
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={Math.max(0, geneState.wildTypeSequence5to3.length - 1)}
                value={mutation.index}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  onChangeMutation({ ...mutation, index: idx });
                  onSelectNtIndex(idx);
                }}
                className="mt-3 w-full accent-emerald-500"
              />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
                <span>nt 1</span>
                <span>ORF start ~40</span>
                <span>nt {geneState.wildTypeSequence5to3.length}</span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-400">
                {isEn ? 'Replacement / Inserted Base' : 'Base thay thế / chèn'}
              </label>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {baseChoices.map((b) => (
                  <button
                    key={b}
                    type="button"
                    disabled={mutation.type === 'delete' || mutation.type === 'none'}
                    onClick={() => onChangeMutation({ ...mutation, base: b })}
                    className={`rounded-md border py-1.5 font-mono text-xs font-semibold disabled:opacity-35 ${
                      mutation.base === b
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-slate-800 bg-[#040814] text-slate-300'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Side-by-side Wild-Type vs Mutated Product Comparison */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-3">
              <div className="font-mono text-[11px] text-slate-400">
                {isEn ? 'Wild-Type Polypeptide / Product' : 'Sản phẩm chuẩn (Wild-Type)'}
              </div>
              <div className="mt-1.5 font-mono text-xs text-slate-200 break-words">
                {geneState.gene.category === 'functional_rna'
                  ? geneState.gene.productNameEn
                  : geneState.wildTypePolypeptide.map((a) => a.aminoAcidCode3).join('–')}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-500/25 bg-[#040814] p-3">
              <div className="font-mono text-[11px] text-emerald-300">
                {isEn ? 'Computed Output (Live State)' : 'Sản phẩm tính toán (Hiện tại)'}
              </div>
              <div className="mt-1.5 font-mono text-xs text-emerald-100 break-words">
                {geneState.gene.category === 'functional_rna'
                  ? `${geneState.rnaTranscript5to3.slice(0, 42)}... (${geneState.rnaTranscript5to3.length} nt)`
                  : geneState.polypeptide.map((a) => a.aminoAcidCode3).join('–') || 'Terminated (0 aa)'}
              </div>
            </div>
          </div>

          {/* Multi-level Gene Function Card (Molecular -> Interactions -> Cellular Role) */}
          <div className="grid gap-3 pt-1 sm:grid-cols-3 text-xs">
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-3">
              <div className="font-mono text-[10px] uppercase text-emerald-400">
                {isEn ? 'Molecular Level' : 'Cấp độ phân tử'}
              </div>
              <p className="mt-1 leading-relaxed text-slate-300">
                {isEn ? geneState.gene.molecularFunctionEn : geneState.gene.molecularFunctionVi}
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-3">
              <div className="font-mono text-[10px] uppercase text-cyan-400">
                {isEn ? 'Complex Interactions' : 'Tương tác thành phần'}
              </div>
              <p className="mt-1 leading-relaxed text-slate-300">
                {isEn ? geneState.gene.interactionNotesEn : geneState.gene.interactionNotesVi}
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-3">
              <div className="font-mono text-[10px] uppercase text-amber-400">
                {isEn ? 'Organism / Cell Role' : 'Vai trò tế bào / virus'}
              </div>
              <p className="mt-1 leading-relaxed text-slate-300">
                {isEn ? geneState.gene.cellularRoleEn : geneState.gene.cellularRoleVi}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* P9 Automated Scientific Validation Suite */}
      <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-emerald-100">
              {isEn
                ? 'P9 — Automated Scientific Validation Matrix'
                : 'P9 — Bộ kiểm định Khoa học Tự động'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {isEn
                ? 'Continuously verifies Watson–Crick rules, antiparallel polarity, template-RNA fidelity, codon reading frames, stop codons, and replication conservation.'
                : 'Tự động kiểm định nguyên tắc bổ sung, tính ngược chiều, độ khớp RNA–mạch khuôn, khung đọc codon, loại trừ stop codon và bảo toàn nhân đôi.'}
            </p>
          </div>
          <div className="font-mono text-xs font-semibold tabular-nums text-emerald-300">
            PASS {passCount}/{checks.length}
          </div>
        </div>

        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#040814]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
              <tr>
                <th className="px-3 py-2">{isEn ? 'Status' : 'Trạng thái'}</th>
                <th className="px-3 py-2">{isEn ? 'Category' : 'Hạng mục'}</th>
                <th className="px-3 py-2">{isEn ? 'Invariant Rule' : 'Tiêu chuẩn kiểm định'}</th>
                <th className="px-3 py-2">{isEn ? 'Observed Telemetry' : 'Kết quả đo thực tế'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {checks.map((chk) => (
                <tr key={chk.id}>
                  <td className="px-3 py-2 font-mono text-[11px] font-semibold">
                    {chk.passed ? (
                      <span className="text-emerald-400">● PASS</span>
                    ) : (
                      <span className="text-rose-400">✖ FAIL</span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-cyan-300">{chk.category}</td>
                  <td className="px-3 py-2 text-slate-100">
                    <div>{isEn ? chk.titleEn : chk.titleVi}</div>
                    <div className="mt-0.5 font-mono text-[10.5px] text-slate-500">
                      {chk.expectedSummary}
                    </div>
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-300">
                    {chk.observedSummary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
