import { ArrowUpRight, ShieldAlert, ShieldCheck, Split } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { computeDnaLesionRepairState, computeEukaryoticSplicingState } from './bioEngine';
import { EUKARYOTIC_STRUCTURE_REGISTRY } from './eukaryoticCatalog';
import {
  P6_REPAIR_PATHWAY_SPECS,
  P6_REPLICATION_ACTIVITY,
  P6_REPLICATION_STRUCTURE_IDS,
} from './nuclearAdvancedP6';
import {
  P7_EUKARYOTIC_SPLICING_GENE,
  P7_POLYMERASE_PATHWAY_COMPARISON,
  P7_TRANSCRIPTION_STRUCTURE_IDS,
} from './nuclearAdvancedP7';
import { P8_CELL_CYCLE_PHASES, resolvePhaseFromProgress } from './nuclearAdvancedP8';
import type {
  CellCyclePhaseId,
  CellularActivityParams,
  DnaLesionKind,
  EukaryoticCellKind,
} from './types';

const FORK_REFERENCE_DNA_5TO3 = 'ATGGGTCGTAGCCTGATCGATGCCAATTGGCATCGT';

interface P6ControlsProps {
  cellKind: EukaryoticCellKind;
  progress: number;
  params: CellularActivityParams;
  selectedStructureId?: string;
  onChangeParams: (next: CellularActivityParams) => void;
  onChangeProgress?: (nextProgress: number) => void;
  onSelectStructure?: (sid: string) => void;
  onOpenGenomeExplorer?: (locusSymbol?: string) => void;
}

export function P6ReplicationRepairControls({
  cellKind,
  progress,
  params,
  selectedStructureId,
  onChangeParams,
  onChangeProgress,
  onSelectStructure,
  onOpenGenomeExplorer,
}: P6ControlsProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const lesionChoices: Array<{ id: DnaLesionKind; labelVi: string; labelEn: string }> = [
    { id: 'none', labelVi: 'Không lỗi (Chuẩn)', labelEn: 'None (Intact DNA)' },
    { id: 'mismatch_gt', labelVi: 'Ghép nhầm G–T', labelEn: 'G–T Mismatch' },
    { id: 'oxidized_8oxog_u', labelVi: 'Base hỏng (U / 8-oxoG)', labelEn: 'Uracil / 8-oxoG' },
    { id: 'uv_cpd_dimer', labelVi: 'Dimer T=T (Tia UV)', labelEn: 'UV T=T Dimer' },
    { id: 'dsb_break', labelVi: 'Đứt mạch kép (DSB)', labelEn: 'Double-Strand Break' },
  ];

  const repairState = computeDnaLesionRepairState(
    FORK_REFERENCE_DNA_5TO3,
    params.replicationLesion,
    params.repairPathway,
    params.cellCyclePhase,
    params.proofreadingEnabled
  );
  const currentStage =
    P6_REPLICATION_ACTIVITY.stages.find(
      (s) => progress >= s.startProgress && progress <= s.endProgress
    ) ?? P6_REPLICATION_ACTIVITY.stages[0];

  return (
    <div className="space-y-3 rounded-xl border border-cyan-500/30 bg-[#0A1224] p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            {isEn
              ? 'P6 Eukaryotic DNA Replication (9 Stages · Semiconservative 5′→3′) & 5 Repair Pathways'
              : 'P6 Nhân đôi DNA Nhân thực (9 Bước · Bán bảo toàn 5′→3′) & 5 Cơ chế Sửa chữa'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-300">
            {isEn
              ? `${cellKind === 'plant' ? 'Plant' : 'Animal'} multiple linear origins · Polarity strictly 5′→3′ (Pol ε Leading / Pol α+δ Okazaki).`
              : `Nhiều điểm khởi đầu trên NST thẳng (${cellKind === 'plant' ? 'Thực vật' : 'Động vật'}) · Luôn tổng hợp 5′→3′ (Pol ε dẫn đầu / Pol α+δ Okazaki).`}
          </div>
        </div>
        {onOpenGenomeExplorer && (
          <button
            type="button"
            onClick={() => onOpenGenomeExplorer('PCNA')}
            className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-[10.5px] text-cyan-200 hover:bg-cyan-500/20"
          >
            <span>{isEn ? 'Inspect 5′/3′ Strand Base Pairs' : 'Soi Cặp Base 5′/3′'}</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* 9-Stage Replication Timeline Stepper */}
      {onChangeProgress && (
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {isEn ? '9-Stage Replication Progression (Jump to Stage)' : '9 Giai đoạn Nhân đôi DNA'}
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-9">
            {P6_REPLICATION_ACTIVITY.stages.map((st) => {
              const active = st.order === currentStage.order;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    onChangeProgress(Number(((st.startProgress + st.endProgress) * 0.5).toFixed(2)));
                    if (st.activeStructureIds[0]) {
                      onSelectStructure?.(st.activeStructureIds[0]);
                    }
                  }}
                  className={`rounded-md border px-2 py-1.5 text-left font-mono text-[10px] transition-colors ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 font-semibold'
                      : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                  }`}
                >
                  <div className="text-emerald-300 tabular-nums">#{st.order}</div>
                  <div className="truncate">
                    {(isEn ? st.titleEn : st.titleVi).replace(/^Stage \d+:\s*|^Bước \d+:\s*/i, '')}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Proofreading, Cell Cycle Context (G1 vs S/G2), Lesion & Repair Pathway */}
      <div className="grid gap-2.5 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
            {isEn ? '1. Proofreading & Phase Context' : '1. Đọc sửa 3′→5′ & Pha Chu kỳ'}
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeParams({ ...params, proofreadingEnabled: !params.proofreadingEnabled })
            }
            className={`w-full rounded-md border px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-left ${
              params.proofreadingEnabled
                ? 'border-emerald-400 bg-emerald-500/18 text-emerald-100'
                : 'border-rose-400 bg-rose-500/18 text-rose-100'
            }`}
          >
            {params.proofreadingEnabled
              ? isEn
                ? 'Pol 3′→5′ Exonuclease Proofreading: ON'
                : 'Đọc sửa Exonuclease 3′→5′: BẬT'
              : isEn
                ? 'Proofreading Disabled (Error Rate ↑)'
                : 'Tắt Đọc sửa (Tăng sai sót sao chép)'}
          </button>

          <div className="grid grid-cols-3 gap-1">
            {(['g1', 's', 'g2'] as CellCyclePhaseId[]).map((ph) => (
              <button
                key={ph}
                type="button"
                onClick={() => onChangeParams({ ...params, cellCyclePhase: ph })}
                className={`rounded border py-1 font-mono text-[10px] uppercase ${
                  params.cellCyclePhase === ph
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100 font-semibold'
                    : 'border-slate-800 bg-[#0A1224] text-slate-400'
                }`}
              >
                {ph} {ph === 'g1' ? '(1C)' : '(2C)'}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-rose-300">
            {isEn ? '2. Inject Representative DNA Lesion' : '2. Gây Tổn thương DNA Đại diện'}
          </div>
          <div className="flex flex-wrap gap-1">
            {lesionChoices.map((les) => (
              <button
                key={les.id}
                type="button"
                onClick={() => {
                  const defaultRepair =
                    les.id === 'mismatch_gt'
                      ? 'mmr'
                      : les.id === 'oxidized_8oxog_u'
                        ? 'ber'
                        : les.id === 'uv_cpd_dimer'
                          ? 'ner'
                          : les.id === 'dsb_break'
                            ? params.cellCyclePhase === 'g1'
                              ? 'nhej'
                              : 'hr'
                            : params.repairPathway;
                  onChangeParams({
                    ...params,
                    replicationLesion: les.id,
                    repairPathway: defaultRepair,
                  });
                }}
                className={`rounded border px-2 py-1 font-mono text-[10px] ${
                  params.replicationLesion === les.id
                    ? 'border-rose-400 bg-rose-500/20 text-rose-100 font-semibold'
                    : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-rose-400/40'
                }`}
              >
                {isEn ? les.labelEn : les.labelVi}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
            {isEn ? '3. Select DNA Repair Pathway (5 Distinct)' : '3. Chọn Con đường Sửa DNA (5 Loại)'}
          </div>
          <div className="flex flex-wrap gap-1">
            {P6_REPAIR_PATHWAY_SPECS.map((rp) => {
              const active = params.repairPathway === rp.id;
              return (
                <button
                  key={rp.id}
                  type="button"
                  onClick={() => {
                    onChangeParams({
                      ...params,
                      repairPathway: rp.id,
                      replicationLesion:
                        params.replicationLesion === 'none'
                          ? rp.defaultLesion
                          : params.replicationLesion,
                    });
                    onSelectStructure?.(rp.structureId);
                  }}
                  className={`rounded border px-2 py-1 font-mono text-[10px] ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 font-semibold'
                      : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-400/40'
                  }`}
                >
                  {rp.shortName}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Sequence Readout before & after Repair / Proofreading via bioEngine */}
      <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase text-cyan-300">
            {isEn
              ? `Sequence Integrity State (${repairState.pathwayId.toUpperCase()})`
              : `Trạng thái Chuỗi DNA trước & sau Sửa chữa (${repairState.pathwayId.toUpperCase()})`}
          </span>
          <span
            className={`font-mono text-[10px] ${
              repairState.cellCycleGated ? 'text-rose-300' : 'text-emerald-300'
            }`}
          >
            {isEn ? repairState.lesionLabelEn : repairState.lesionLabelVi}
          </span>
        </div>

        <div className="grid gap-1.5 font-mono text-[10.5px] sm:grid-cols-3">
          <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
            <div className="text-[9.5px] text-slate-400">
              {isEn ? 'Parental Template 3′→5′' : 'Mạch khuôn Gốc 3′→5′'}
            </div>
            <div className="mt-0.5 text-indigo-300 truncate">{repairState.templatePartner3to5}</div>
          </div>
          <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
            <div className="text-[9.5px] text-slate-400">
              {isEn ? 'Damaged / Pre-Repair Daughter 5′→3′' : 'Mạch mới khi Lỗi 5′→3′'}
            </div>
            <div className="mt-0.5 text-rose-300 truncate">{repairState.sequenceBefore5to3}</div>
          </div>
          <div className="rounded border border-slate-800 bg-[#0A1224] px-2 py-1">
            <div className="text-[9.5px] text-slate-400">
              {isEn ? 'Post-Proofreading / Repaired 5′→3′' : 'Mạch sau Đọc sửa / Hồi phục 5′→3′'}
            </div>
            <div className="mt-0.5 text-emerald-300 truncate">{repairState.sequenceAfter5to3}</div>
          </div>
        </div>

        <div className="text-[11px] leading-relaxed text-slate-300">
          {isEn ? repairState.fidelityNoteEn : repairState.fidelityNoteVi}
        </div>

        {(repairState.gateWarningEn || repairState.gateWarningVi) && (
          <div className="flex items-start gap-2 rounded border border-rose-500/40 bg-rose-500/12 px-2.5 py-1.5 text-[11px] text-rose-200">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-rose-300" />
            <span>{isEn ? repairState.gateWarningEn : repairState.gateWarningVi}</span>
          </div>
        )}
      </div>

      {/* Quick Select Replication & Repair Complexes */}
      {onSelectStructure && (
        <div className="flex flex-wrap gap-1">
          {P6_REPLICATION_STRUCTURE_IDS.slice(0, 9).map((sid) => {
            const node = EUKARYOTIC_STRUCTURE_REGISTRY[sid];
            if (!node) return null;
            return (
              <button
                key={sid}
                type="button"
                onClick={() => onSelectStructure(sid)}
                className={`rounded border px-2 py-1 font-mono text-[10px] ${
                  selectedStructureId === sid
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-400 hover:border-emerald-500/40'
                }`}
              >
                {isEn ? node.nameEn.split('(')[0].trim() : node.nameVi.split('(')[0].trim()}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface P7ControlsProps {
  params: CellularActivityParams;
  selectedStructureId?: string;
  onChangeParams: (next: CellularActivityParams) => void;
  onSelectStructure?: (sid: string) => void;
  onOpenGenomeExplorer?: (locusSymbol?: string) => void;
}

export function P7TranscriptionSplicingControls({
  params,
  selectedStructureId,
  onChangeParams,
  onSelectStructure,
  onOpenGenomeExplorer,
}: P7ControlsProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const spliceState = computeEukaryoticSplicingState(
    P7_EUKARYOTIC_SPLICING_GENE,
    params.includedOptionalExons,
    params.rnaQcFaulty
  );
  const activePol =
    P7_POLYMERASE_PATHWAY_COMPARISON.find((p) => p.id === params.activePolymerase) ??
    P7_POLYMERASE_PATHWAY_COMPARISON[1];

  const toggleOptionalExon = (exonId: string) => {
    const next = {
      ...params.includedOptionalExons,
      [exonId]: params.includedOptionalExons[exonId] === false,
    };
    onChangeParams({ ...params, includedOptionalExons: next });
  };

  return (
    <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-[#0A1224] p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
            {isEn
              ? 'P7 Separated RNA Pol I / Pol II / Pol III · Spliceosome Alternative Splicing · RNA QC'
              : 'P7 Phân tách RNA Pol I / Pol II / Pol III · Cắt nối Chọn lọc Exon · Kiểm duyệt QC'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-300">
            {isEn
              ? 'Pol I makes 45S→18S/5.8S/28S rRNA (FC); Pol II makes capped/spliced/poly(A) mRNA; Pol III makes extranucleolar 5S rRNA & tRNAs.'
              : 'Pol I (FC) tạo 18S/5.8S/28S rRNA; Pol II tạo mRNA gắn mũ/cắt intron/đuôi poly-A; Pol III ngoài hạch nhân tạo 5S rRNA & tRNA.'}
          </div>
        </div>
        {onOpenGenomeExplorer && (
          <button
            type="button"
            onClick={() => onOpenGenomeExplorer('ACTB')}
            className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-[10.5px] text-cyan-200 hover:bg-cyan-500/20"
          >
            <span>{isEn ? 'Open Coding Sequence in Genome Explorer' : 'Mở Trình tự tại Genome Explorer'}</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Pol I vs Pol II vs Pol III Switcher & Comparison Card */}
      <div className="grid gap-1.5 sm:grid-cols-3">
        {P7_POLYMERASE_PATHWAY_COMPARISON.map((pol) => {
          const active = params.activePolymerase === pol.id;
          return (
            <button
              key={pol.id}
              type="button"
              onClick={() => {
                onChangeParams({ ...params, activePolymerase: pol.id });
                if (pol.structureIds[0]) onSelectStructure?.(pol.structureIds[0]);
              }}
              className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                active
                  ? 'border-cyan-400 bg-cyan-500/18 text-cyan-50 font-semibold'
                  : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-cyan-500/40'
              }`}
            >
              <div className="font-mono text-[10.5px] text-cyan-300">
                {isEn ? pol.nameEn : pol.nameVi}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400 line-clamp-1">
                {isEn ? pol.compartmentEn : pol.compartmentVi}
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-2 rounded-lg border border-slate-800 bg-[#040814] p-2.5 text-[11px] sm:grid-cols-3">
        <div>
          <span className="font-mono text-[9.5px] uppercase text-slate-400">
            {isEn ? 'Products: ' : 'Sản phẩm: '}
          </span>
          <span className="text-slate-200">{isEn ? activePol.productsEn : activePol.productsVi}</span>
        </div>
        <div>
          <span className="font-mono text-[9.5px] uppercase text-slate-400">
            {isEn ? 'Processing: ' : 'Chế biến: '}
          </span>
          <span className="text-emerald-200">{isEn ? activePol.processingEn : activePol.processingVi}</span>
        </div>
        <div>
          <span className="font-mono text-[9.5px] uppercase text-slate-400">
            {isEn ? 'Export Route: ' : 'Xuất nhân: '}
          </span>
          <span className="text-amber-200">{isEn ? activePol.exportRouteEn : activePol.exportRouteVi}</span>
        </div>
      </div>

      {/* Interactive Alternative Splicing Cassette Exon Builder + RNA QC Toggle */}
      <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-violet-300">
            <Split className="h-3.5 w-3.5" />
            <span>
              {isEn
                ? `${P7_EUKARYOTIC_SPLICING_GENE.titleEn} · Interactive Exon Inclusion`
                : `${P7_EUKARYOTIC_SPLICING_GENE.titleVi} · Chọn Exon Cắt nối`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onChangeParams({ ...params, rnaQcFaulty: !params.rnaQcFaulty })}
            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-mono text-[10px] font-semibold ${
              params.rnaQcFaulty
                ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                : 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
            }`}
          >
            {params.rnaQcFaulty ? (
              <ShieldAlert className="h-3 w-3" />
            ) : (
              <ShieldCheck className="h-3 w-3" />
            )}
            <span>
              {params.rnaQcFaulty
                ? isEn
                  ? 'QC Faulty: Retained → Exosome'
                  : 'Lỗi QC: Giữ tại Giỏ → Exosome'
                : isEn
                  ? 'QC Pass: Capped + Spliced → NXF1'
                  : 'Đạt QC: Đủ Mũ + Cắt Intron → NXF1'}
            </span>
          </button>
        </div>

        <div className="grid gap-1.5 sm:grid-cols-4">
          {P7_EUKARYOTIC_SPLICING_GENE.exons.map((ex) => {
            const included = !ex.optional || spliceState.includedExonIds.includes(ex.id);
            return (
              <button
                key={ex.id}
                type="button"
                disabled={!ex.optional}
                onClick={() => toggleOptionalExon(ex.id)}
                className={`rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                  included
                    ? ex.optional
                      ? 'border-cyan-400 bg-cyan-500/18 text-cyan-50'
                      : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-100'
                    : 'border-slate-800 bg-[#0A1224] text-slate-500 line-through'
                }`}
              >
                <div className="font-mono text-[10px] font-semibold">
                  {isEn ? ex.labelEn : ex.labelVi}
                </div>
                <div className="mt-0.5 text-[10px] opacity-80">
                  {isEn ? ex.domainEn : ex.domainVi} · {ex.codingDna5to3.length} nt
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid gap-2 font-mono text-[10.5px] sm:grid-cols-2">
          <div className="rounded border border-slate-800 bg-[#0A1224] p-2">
            <div className="text-[9.5px] text-slate-400">
              {isEn
                ? `Mature mRNA 5′→3′ (${spliceState.matureMrnaRna5to3.length} nt · Exons: ${spliceState.includedExonIds.join('+')})`
                : `mRNA Trưởng thành 5′→3′ (${spliceState.matureMrnaRna5to3.length} nt)`}
            </div>
            <div className="mt-0.5 text-cyan-300 break-all">
              5′-[m7G]-{spliceState.matureMrnaRna5to3}-AAAA...3′
            </div>
          </div>

          <div className="rounded border border-slate-800 bg-[#0A1224] p-2">
            <div className="text-[9.5px] text-slate-400">
              {isEn
                ? `Translated Protein Isoform (${spliceState.polypeptide.length} aa)`
                : `Đồng dạng Polypeptide Dịch mã (${spliceState.polypeptide.length} aa)`}
            </div>
            <div className="mt-0.5 text-emerald-300 break-words">
              {spliceState.polypeptide.map((a) => a.aminoAcidCode3).join('–')}
            </div>
          </div>
        </div>
      </div>

      {onSelectStructure && (
        <div className="flex flex-wrap gap-1">
          {P7_TRANSCRIPTION_STRUCTURE_IDS.map((sid) => {
            const node = EUKARYOTIC_STRUCTURE_REGISTRY[sid];
            if (!node) return null;
            return (
              <button
                key={sid}
                type="button"
                onClick={() => onSelectStructure(sid)}
                className={`rounded border px-2 py-1 font-mono text-[10px] ${
                  selectedStructureId === sid
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-400 hover:border-emerald-500/40'
                }`}
              >
                {isEn ? node.nameEn.split('(')[0].trim() : node.nameVi.split('(')[0].trim()}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface P8ControlsProps {
  cellKind: EukaryoticCellKind;
  progress: number;
  params: CellularActivityParams;
  onChangeProgress: (nextProgress: number) => void;
  onChangeParams: (next: CellularActivityParams) => void;
  onSelectStructure?: (sid: string) => void;
}

export function P8CellCycleTimelineControls({
  cellKind,
  progress,
  params,
  onChangeProgress,
  onChangeParams,
  onSelectStructure,
}: P8ControlsProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const curPhase = resolvePhaseFromProgress(progress);
  const isPlant = cellKind === 'plant';

  return (
    <div className="space-y-3 rounded-xl border border-amber-500/30 bg-[#0A1224] p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
            {isEn
              ? 'P8 Nuclear Cell Cycle Timeline (G1 → S → G2 → Open Mitosis NEBD → 2 Daughter Nuclei)'
              : 'P8 Dòng thời gian Chu kỳ Tế bào (G1 → S → G2 → Phân bào Mở NEBD → 2 Nhân con)'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-300">
            {isPlant
              ? isEn
                ? 'Plant Mode: Acentriolar poles + Preprophase Band + CRWN disassembly + Golgi Phragmoplast Cell Plate.'
                : 'Chế độ Thực vật: Cực không trung tử + Đai tiền kỳ đầu + Tan CRWN + Đĩa tế bào Phragmoplast.'
              : isEn
                ? 'Animal Mode: Centriolar Centrosomes + Lamin A/C/B & NPC disassembly + Actin–Myosin Cleavage Furrow.'
                : 'Chế độ Động vật: Trung thể + Tháo rời Lamin A/C/B & NPC + Vòng thắt eo Actin–Myosin.'}
          </div>
        </div>
        <span className="font-mono text-[10.5px] tabular-nums text-cyan-300">
          NE {curPhase.envelopeIntegrityPct}% · Condense {curPhase.condensationPct}%
        </span>
      </div>

      {/* 8-Phase Interactive Selector Strip */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
        {P8_CELL_CYCLE_PHASES.map((ph) => {
          const active = ph.id === curPhase.id;
          return (
            <button
              key={ph.id}
              type="button"
              onClick={() => {
                const mid = Number(((ph.startProgress + ph.endProgress) * 0.5).toFixed(2));
                onChangeProgress(mid);
                onChangeParams({ ...params, cellCyclePhase: ph.id });
                if (ph.id === 'metaphase' || ph.id === 'anaphase') {
                  onSelectStructure?.('dyn_mitotic_chromatid_pair');
                } else if (ph.id === 'telophase_cytokinesis') {
                  onSelectStructure?.('dyn_daughter_nuclei_reassembly');
                } else if (ph.id === 'prophase') {
                  onSelectStructure?.('dyn_condensin_mitotic');
                }
              }}
              className={`rounded-md border px-2 py-1.5 text-left font-mono text-[10px] transition-colors ${
                active
                  ? 'border-amber-400 bg-amber-500/20 text-amber-100 font-semibold'
                  : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-amber-400/40'
              }`}
            >
              <div className="text-amber-300">{ph.shortLabel}</div>
              <div className="text-[9.5px] text-slate-400 tabular-nums">
                NE {ph.envelopeIntegrityPct}%
              </div>
            </button>
          );
        })}
      </div>

      {/* Animal vs Plant Structural Comparison Matrix for Current Phase */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div
          className={`rounded-lg border p-2.5 ${
            !isPlant
              ? 'border-emerald-400/50 bg-emerald-500/10'
              : 'border-slate-800 bg-[#040814] opacity-75'
          }`}
        >
          <div className="font-mono text-[10px] uppercase text-emerald-300">
            {isEn ? 'Animal Mitosis Features' : 'Đặc điểm Động vật'}
          </div>
          <div className="mt-1 text-[11px] text-slate-200">
            {isEn ? curPhase.animalDetailEn : curPhase.animalDetailVi}
          </div>
        </div>

        <div
          className={`rounded-lg border p-2.5 ${
            isPlant
              ? 'border-cyan-400/50 bg-cyan-500/10'
              : 'border-slate-800 bg-[#040814] opacity-75'
          }`}
        >
          <div className="font-mono text-[10px] uppercase text-cyan-300">
            {isEn ? 'Plant Mitosis Features' : 'Đặc điểm Thực vật'}
          </div>
          <div className="mt-1 text-[11px] text-slate-200">
            {isEn ? curPhase.plantDetailEn : curPhase.plantDetailVi}
          </div>
        </div>
      </div>

      {onSelectStructure && (
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              'dyn_cohesin_ring',
              'dyn_condensin_mitotic',
              'dyn_mitotic_chromatid_pair',
              isPlant ? 'dyn_plant_phragmoplast_poles' : 'dyn_animal_spindle_centrosome',
              'dyn_daughter_nuclei_reassembly',
            ] as const
          ).map((sid) => {
            const node = EUKARYOTIC_STRUCTURE_REGISTRY[sid];
            if (!node) return null;
            return (
              <button
                key={sid}
                type="button"
                onClick={() => onSelectStructure(sid)}
                className="rounded border border-slate-800 bg-[#040814] px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-amber-400/50 hover:text-amber-100"
              >
                {isEn ? node.nameEn.split('(')[0].trim() : node.nameVi.split('(')[0].trim()}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
