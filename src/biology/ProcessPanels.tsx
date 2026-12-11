import { computeReplicationGenerations } from './bioEngine';
import { useI18n } from '../i18n/translations';
import type {
  ComputedGeneState,
  ReplicationModel,
} from './types';

interface ReplicationPanelProps {
  geneState: ComputedGeneState;
  replicationSubView: 'fork' | 'models';
  onChangeSubView: (v: 'fork' | 'models') => void;
  replicationModel: ReplicationModel;
  onChangeModel: (m: ReplicationModel) => void;
  generation: number;
  onChangeGeneration: (g: number) => void;
  progress: number;
}

export function ReplicationControlPanel({
  geneState,
  replicationSubView,
  onChangeSubView,
  replicationModel,
  onChangeModel,
  generation,
  onChangeGeneration,
  progress,
}: ReplicationPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const isRnaVirus = geneState.organism.acidKind === 'RNA';
  const rows = computeReplicationGenerations(replicationModel, generation);

  const stageLabel =
    progress < 0.25
      ? isEn
        ? 'Stage 1 · Initiation (Helicase Unwinding at Origin)'
        : 'Giai đoạn 1 · Khởi đầu (Helicase tháo xoắn)'
      : progress < 0.85
        ? isEn
          ? 'Stage 2 · Elongation (Leading 5’→3’ & Lagging Okazaki + Ligase)'
          : 'Giai đoạn 2 · Kéo dài (Mạch dẫn đầu & Mạch theo sau Okazaki)'
        : isEn
          ? 'Stage 3 · Completion (Two Daughter dsDNA Duplexes)'
          : 'Giai đoạn 3 · Hoàn tất (2 phân tử DNA con)';

  return (
    <div className="space-y-4">
      {isRnaVirus && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-100">
          <div className="font-semibold text-amber-300">
            {isEn
              ? 'Organism Scientific Guardrail: +ssRNA Virus Selected'
              : 'Cảnh báo khoa học: Đang chọn Virus +ssRNA'}
          </div>
          <p className="mt-1 leading-relaxed text-amber-100/90">
            {isEn
              ? 'DNA semiconservative replication does NOT apply to single-stranded RNA viruses (they replicate via viral RNA-dependent RNA polymerase). Switch to E. coli or Phage T4 to simulate dsDNA fork replication, or review the historical Meselson–Stahl comparison below.'
              : 'Không áp dụng cơ chế nhân đôi DNA bán bảo toàn cho bộ gene virus RNA mạch đơn (chúng nhân lên qua RNA polymerase phụ thuộc RNA). Hãy chuyển sang E. coli hoặc Phage T4 để mô phỏng chạc tái bản dsDNA thực tế.'}
          </p>
        </div>
      )}

      {/* Sub-mode switch */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onChangeSubView('fork')}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
            replicationSubView === 'fork'
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
              : 'border-slate-800 bg-[#0A1224] text-slate-400 hover:text-slate-200'
          }`}
        >
          {isEn ? '3D Replication Fork' : 'Chạc tái bản 3D'}
        </button>
        <button
          type="button"
          onClick={() => onChangeSubView('models')}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
            replicationSubView === 'models'
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
              : 'border-slate-800 bg-[#0A1224] text-slate-400 hover:text-slate-200'
          }`}
        >
          {isEn ? '3 Models (Meselson–Stahl)' : 'So sánh 3 mô hình bảo toàn'}
        </button>
      </div>

      {replicationSubView === 'fork' ? (
        <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-300">{stageLabel}</span>
            <span className="font-mono tabular-nums text-slate-400">
              {Math.round(progress * 100)}%
            </span>
          </div>
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
              <span className="font-mono text-amber-300">Parental DNA</span> ·{' '}
              <span className="text-slate-300">
                {isEn ? 'Unwound by Helicase ring' : 'Được Helicase tách hai mạch'}
              </span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
              <span className="font-mono text-cyan-300">Primase & RNA Primer</span> ·{' '}
              <span className="text-slate-300">
                {isEn ? 'Provides free 3’-OH for DNA Pol' : 'Tổng hợp đoạn mồi RNA tạo đầu 3’-OH'}
              </span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
              <span className="font-mono text-emerald-300">Leading vs. Lagging</span> ·{' '}
              <span className="text-slate-300">
                {isEn ? 'Continuous 5’→3’ vs Okazaki fragments' : 'Liên tục vs đoạn Okazaki gián đoạn'}
              </span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
              <span className="font-mono text-violet-300">DNA Ligase</span> ·{' '}
              <span className="text-slate-300">
                {isEn ? 'Seals phosphodiester nicks' : 'Nối liền các đoạn Okazaki'}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['semiconservative', isEn ? 'Semiconservative (Confirmed)' : 'Bán bảo toàn (Xác nhận)'],
                  ['conservative', isEn ? 'Conservative' : 'Bảo toàn'],
                  ['dispersive', isEn ? 'Dispersive' : 'Phân tán'],
                ] as const
              ).map(([mId, label]) => (
                <button
                  key={mId}
                  type="button"
                  onClick={() => onChangeModel(mId)}
                  className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                    replicationModel === mId
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-slate-800 bg-[#040814] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 font-mono text-xs">
              <span className="text-slate-400">{isEn ? 'Gen:' : 'Thế hệ:'}</span>
              {[0, 1, 2, 3].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => onChangeGeneration(g)}
                  className={`h-7 w-7 rounded border tabular-nums ${
                    generation === g
                      ? 'border-emerald-400 bg-emerald-500 text-[#040814] font-semibold'
                      : 'border-slate-800 bg-[#040814] text-slate-300'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 text-[11px] font-mono text-slate-300">
            <span>
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-amber-500 mr-1.5" />
              {isEn ? 'Parental strand (¹⁵N)' : 'Mạch gốc ban đầu'}
            </span>
            <span>
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-emerald-500 mr-1.5" />
              {isEn ? 'Newly synthesized strand (¹⁴N)' : 'Mạch mới tổng hợp'}
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#040814]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                <tr>
                  <th className="px-3 py-2">{isEn ? 'Generation' : 'Thế hệ'}</th>
                  <th className="px-3 py-2">{isEn ? 'DNA Molecules' : 'Phân tử DNA'}</th>
                  <th className="px-3 py-2">{isEn ? 'Hybrid / Parental' : 'Giữ mạch gốc'}</th>
                  <th className="px-3 py-2">{isEn ? 'Mechanism Breakdown (3D Synced)' : 'Đặc điểm (Đồng bộ 3D)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {rows.map((r) => (
                  <tr key={r.generation} className={r.generation === generation ? 'bg-emerald-500/10' : ''}>
                    <td className="px-3 py-2 font-mono tabular-nums text-emerald-300">G{r.generation}</td>
                    <td className="px-3 py-2 font-mono tabular-nums text-slate-100">{r.totalMolecules}</td>
                    <td className="px-3 py-2 font-mono tabular-nums text-amber-300">
                      {r.parentalPureCount + r.hybridSemiCount}
                    </td>
                    <td className="px-3 py-2 text-slate-300">
                      {isEn ? r.descriptionEn : r.descriptionVi}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

interface TranscriptionPanelProps {
  geneState: ComputedGeneState;
  progress: number;
}

export function TranscriptionControlPanel({ geneState, progress }: TranscriptionPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const totalLen = geneState.rnaTranscript5to3.length;
  const synthesizedLen = Math.max(0, Math.round(progress * totalLen));
  const liveRna = geneState.rnaTranscript5to3.slice(0, synthesizedLen);

  const stage =
    progress < 0.18
      ? isEn
        ? 'Initiation (Promoter Recognition)'
        : 'Khởi đầu (Nhận diện Promoter)'
      : progress < 0.88
        ? isEn
          ? "Elongation (RNA 5' → 3' from 3' → 5' Template)"
          : "Kéo dài (RNA 5' → 3' từ mạch khuôn 3' → 5')"
        : isEn
          ? 'Termination & Transcript Release'
          : 'Kết thúc & Giải phóng RNA';

  return (
    <div className="space-y-3 rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-emerald-100">
            {isEn
              ? `Exact Template Transcription · ${geneState.gene.symbol}`
              : `Phiên mã từ đúng mạch khuôn · ${geneState.gene.symbol}`}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">{stage}</p>
        </div>
        <div className="font-mono text-xs tabular-nums text-cyan-300">
          {synthesizedLen} / {totalLen} nt · 5' → 3'
        </div>
      </div>

      <dl className="grid gap-2 text-xs sm:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <dt className="text-[11px] text-slate-400">
            {isEn ? 'Template Strand (3’→5’)' : 'Mạch khuôn (3’→5’)'}
          </dt>
          <dd className="mt-1 font-mono text-[11px] break-all text-emerald-300">
            3'-{geneState.templateStrand3to5.slice(0, 36)}...-5'
          </dd>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <dt className="text-[11px] text-slate-400">
            {isEn ? 'Coding Strand (5’→3’)' : 'Mạch mã hóa (5’→3’)'}
          </dt>
          <dd className="mt-1 font-mono text-[11px] break-all text-amber-300">
            5'-{geneState.codingStrand5to3.slice(0, 36)}...-3'
          </dd>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <dt className="text-[11px] text-slate-400">
            {isEn ? 'Live Synthesized RNA (5’→3’)' : 'Trình tự RNA đang tổng hợp (5’→3’)'}
          </dt>
          <dd className="mt-1 font-mono text-[11px] break-all text-cyan-300">
            5'-{liveRna || '...'}-3'
          </dd>
        </div>
      </dl>
    </div>
  );
}

interface TranslationPanelProps {
  geneState: ComputedGeneState;
  progress: number;
  selectedCodonIndex: number | null;
  onSelectCodon: (codonIdx: number, progressTarget: number) => void;
  onOpenProteinLab?: () => void;
}

export function TranslationControlPanel({
  geneState,
  progress,
  selectedCodonIndex,
  onSelectCodon,
  onOpenProteinLab,
}: TranslationPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  if (geneState.gene.category === 'functional_rna' || geneState.codons.length === 0) {
    return (
      <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-4 text-xs text-cyan-100">
        <h3 className="text-sm font-semibold text-cyan-200">
          {isEn
            ? `Functional Non-Coding RNA Gene (${geneState.gene.symbol}) — Translation Bypassed`
            : `Gene RNA chức năng (${geneState.gene.symbol}) — Không đi qua dịch mã`}
        </h3>
        <p className="mt-1.5 leading-relaxed text-slate-200">
          {isEn
            ? 'Not all genes encode proteins. Functional RNAs such as 16S rRNA fold into catalytic/structural ribonucleoprotein scaffolds directly after Transcription without ribosomal translation into amino acids.'
            : 'Không phải mọi gene đều tạo protein. Các gene RNA chức năng như 16S rRNA hoàn thiện vai trò sinh học ngay sau quá trình phiên mã và gấp cuộn cấu trúc bậc cao trong ribosome 30S.'}
        </p>
      </div>
    );
  }

  const activeIdx =
    selectedCodonIndex !== null
      ? Math.max(0, Math.min(geneState.codons.length - 1, selectedCodonIndex))
      : Math.min(geneState.codons.length - 1, Math.floor(progress * geneState.codons.length));
  const activeCodon = geneState.codons[activeIdx];
  const stageText = activeCodon.isStart
    ? isEn
      ? 'Initiation (30S + 50S 70S Assembly at AUG)'
      : 'Khởi đầu (Lắp ghép 70S tại AUG)'
    : activeCodon.isStop
      ? isEn
        ? 'Termination (Release Factor at Stop Codon — No Amino Acid Added)'
        : 'Kết thúc dịch mã (Stop Codon — Giải phóng chuỗi)'
      : isEn
        ? 'Elongation (tRNA Anticodon Pairing & Peptide Bond)'
        : 'Kéo dài (tRNA mang Amino Acid vào vị trí A/P)';

  return (
    <div className="space-y-3 rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-emerald-100">
            {isEn
              ? '70S Ribosome (30S + 50S) · Interactive Codon Translation'
              : 'Ribosome 70S (30S + 50S) · Dịch mã tương tác theo Codon'}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">{stageText}</p>
        </div>
        <div className="font-mono text-xs tabular-nums text-emerald-300">
          Codon {activeIdx + 1}/{geneState.codons.length} · {activeCodon.codon} (tRNA{' '}
          {activeCodon.isStop ? 'RF' : activeCodon.anticodon}) → {activeCodon.aminoAcidCode3}
        </div>
      </div>

      {/* Clickable mRNA codon strip synced to 3D tRNA & polypeptide growth */}
      <div>
        <div className="mb-1.5 text-[11px] text-slate-400">
          {isEn
            ? 'Click any mRNA codon to highlight its matching tRNA anticodon & polypeptide growth in 3D:'
            : 'Nhấn vào từng codon trên mRNA để làm nổi bật tRNA tương ứng và cập nhật chuỗi polypeptide 3D:'}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {geneState.codons.map((c) => {
            const isSel = c.codonIndex === activeIdx;
            const targetP = (c.codonIndex + 0.35) / geneState.codons.length;
            return (
              <button
                key={c.codonIndex}
                type="button"
                onClick={() => onSelectCodon(c.codonIndex, targetP)}
                className={`rounded-lg border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                  isSel
                    ? c.isStop
                      ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                      : 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                <div className="font-semibold">{c.codon}</div>
                <div className="text-[10px] text-slate-400">
                  {c.isStop ? 'STOP' : `${c.aminoAcidCode3} (${c.aminoAcidCode1})`}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Polypeptide Product Preview */}
      <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 text-xs space-y-2">
        <div>
          <span className="text-[11px] text-slate-400">
            {isEn ? 'Polypeptide Chain (N → C): ' : 'Chuỗi Polypeptide (N → C): '}
          </span>
          <span className="font-mono text-emerald-300">
            {geneState.polypeptide
              .slice(0, activeCodon.isStop ? activeIdx : activeIdx + 1)
              .map((aa) => aa.aminoAcidCode3)
              .join(' – ') || 'Initiating...'}
          </span>
        </div>
        {onOpenProteinLab && (
          <button
            type="button"
            onClick={onOpenProteinLab}
            className="inline-flex items-center gap-1.5 rounded border border-cyan-500/45 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-100 hover:bg-cyan-500/25"
          >
            <span>
              {isEn
                ? 'Explore Polypeptide Folding & 3D Protein Lab →'
                : 'Khám phá Cấu trúc 3D Protein từ Polypeptide →'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
