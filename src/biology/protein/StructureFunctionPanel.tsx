import { useMemo, useState } from 'react';
import { Crosshair, ExternalLink, Layers3, MapPin } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import {
  resolveProteinBioAnnotation,
  resolveResidueKeysByAuthSeqIds,
} from './proteinBiologyCatalog';
import type {
  BiologyLabLinkTarget,
  ProteinHighlightOverlay,
  ProteinRecord,
  ProteinSelectionTarget,
} from './proteinTypes';

interface StructureFunctionPanelProps {
  record: ProteinRecord;
  selection: ProteinSelectionTarget | null;
  isolatedNodeId: string | null;
  onSelectTarget: (target: ProteinSelectionTarget) => void;
  onFocusSelection: (target?: ProteinSelectionTarget) => void;
  onToggleIsolate: (nodeId: string) => void;
  onSetHighlightOverlays: (overlays: ProteinHighlightOverlay[]) => void;
  onNavigateBiologyLab?: (link: BiologyLabLinkTarget) => void;
}

const EVIDENCE_LABELS: Record<string, { vi: string; en: string; color: string }> = {
  experimental_evidence: {
    vi: 'Thực nghiệm X-ray/Cryo-EM/Sinh hóa',
    en: 'Experimental Evidence',
    color: 'text-emerald-300',
  },
  curated_annotation: {
    vi: 'Chú giải Chuẩn hóa (UniProt/InterPro)',
    en: 'Curated Annotation',
    color: 'text-cyan-300',
  },
  computational_prediction: {
    vi: 'Dự đoán Tính toán',
    en: 'Computational Prediction',
    color: 'text-amber-300',
  },
  educational_scenario: {
    vi: 'Mô phỏng Minh họa Giáo dục',
    en: 'Educational Scenario',
    color: 'text-violet-300',
  },
};

export function StructureFunctionPanel({
  record,
  selection,
  isolatedNodeId,
  onSelectTarget,
  onFocusSelection,
  onToggleIsolate,
  onSetHighlightOverlays,
  onNavigateBiologyLab,
}: StructureFunctionPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const bio = resolveProteinBioAnnotation(record);

  const [activeRegionId, setActiveRegionId] = useState<string | null>(null);
  const [compareDomainA, setCompareDomainA] = useState<string>(record.domains[0]?.id || '');
  const [compareDomainB, setCompareDomainB] = useState<string>(record.domains[1]?.id || record.domains[0]?.id || '');

  // Amino acid composition breakdown across polymer chains
  const compositionSummary = useMemo(() => {
    let total = 0;
    let hydrophobic = 0;
    let polar = 0;
    let positive = 0;
    let negative = 0;
    let special = 0;
    for (const c of record.chains) {
      if (c.polymerType !== 'polypeptide') continue;
      for (const r of c.residues) {
        total++;
        if (r.chemicalClass === 'hydrophobic') hydrophobic++;
        else if (r.chemicalClass === 'polar') polar++;
        else if (r.chemicalClass === 'positive') positive++;
        else if (r.chemicalClass === 'negative') negative++;
        else special++;
      }
    }
    const pct = (v: number) => (total > 0 ? ((v / total) * 100).toFixed(1) : '0.0');
    return { total, hydrophobic, polar, positive, negative, special, pct };
  }, [record]);

  const secCounts = useMemo(() => {
    const counts = { helix: 0, sheet: 0, turn: 0, loop: 0 };
    let total = 0;
    for (const c of record.chains) {
      if (c.polymerType !== 'polypeptide') continue;
      for (const r of c.residues) {
        counts[r.secondaryStructure]++;
        total++;
      }
    }
    return { counts, total };
  }, [record]);

  const domainStats = useMemo(() => {
    return record.domains.map((dom) => {
      const chain = record.chains.find((c) => c.chainId === dom.chainId);
      const residues = (chain?.residues ?? []).filter(
        (r) => r.seqId >= dom.startSeqId && r.seqId <= dom.endSeqId
      );
      const helixCount = residues.filter((r) => r.secondaryStructure === 'helix').length;
      const sheetCount = residues.filter((r) => r.secondaryStructure === 'sheet').length;
      const hydroCount = residues.filter((r) => r.chemicalClass === 'hydrophobic').length;
      return {
        dom,
        length: residues.length,
        helixPct: residues.length > 0 ? ((helixCount / residues.length) * 100).toFixed(0) : '0',
        sheetPct: residues.length > 0 ? ((sheetCount / residues.length) * 100).toFixed(0) : '0',
        hydroPct: residues.length > 0 ? ((hydroCount / residues.length) * 100).toFixed(0) : '0',
      };
    });
  }, [record]);

  const domA = domainStats.find((d) => d.dom.id === compareDomainA) ?? domainStats[0];
  const domB = domainStats.find((d) => d.dom.id === compareDomainB) ?? domainStats[1] ?? domainStats[0];

  const handleSelectRegion = (regId: string) => {
    const reg = bio?.functionalRegions.find((r) => r.id === regId);
    if (!reg) return;
    if (activeRegionId === regId) {
      setActiveRegionId(null);
      onSetHighlightOverlays([]);
      return;
    }
    setActiveRegionId(regId);
    const keys = resolveResidueKeysByAuthSeqIds(record, reg.chainId, reg.authSeqIds);
    onSetHighlightOverlays([
      {
        id: `fn_${reg.id}`,
        residueKeys: keys,
        color: reg.kind === 'active_site' ? '#F43F5E' : '#F59E0B',
        radius: 1.45,
      },
    ]);
    if (keys.length > 0) {
      onFocusSelection({
        kind: 'residue',
        chainId: reg.chainId,
        residueKey: keys[0],
        label: isEn ? reg.labelEn : reg.labelVi,
      });
    }
  };

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Layers3 className="h-4 w-4 text-cyan-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-cyan-300">
            {isEn
              ? 'P2.2 · Structure–Function Mapping & Domain Explorer'
              : 'P2.2 · Liên kết Cấu trúc 3D – Chức năng & Trình Khám phá Miền'}
          </span>
        </div>
        <span className="font-mono text-[10.5px] text-slate-400">
          1° Sequence ↔ 2° Motifs ↔ 3° Fold ↔ Domains ↔ Activity
        </span>
      </div>

      {/* Synchronized 5-Stage Structure-Function Pipeline */}
      <div className="grid gap-2 md:grid-cols-5">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[10px] text-emerald-400">1 · AMINO ACID COMP.</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {compositionSummary.total} aa
          </div>
          <div className="mt-1 text-[10.5px] text-slate-400 tabular-nums">
            {isEn ? 'Hydrophobic' : 'Kỵ nước'}: {compositionSummary.pct(compositionSummary.hydrophobic)}% ·{' '}
            {isEn ? 'Charged' : 'Tích điện'}:{' '}
            {compositionSummary.pct(compositionSummary.positive + compositionSummary.negative)}%
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[10px] text-rose-400">2 · SECONDARY MOTIFS</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {record.secondaryRegions.length} {isEn ? 'elements' : 'vùng'}
          </div>
          <div className="mt-1 text-[10.5px] text-slate-400 tabular-nums">
            α {secCounts.total ? ((secCounts.counts.helix / secCounts.total) * 100).toFixed(0) : 0}% · β{' '}
            {secCounts.total ? ((secCounts.counts.sheet / secCounts.total) * 100).toFixed(0) : 0}%
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[10px] text-cyan-400">3 · TERTIARY / QUAT.</div>
          <div className="mt-1 text-[11.5px] font-semibold text-slate-100 truncate">
            {isEn ? record.structuralClassEn : record.structuralClassVi}
          </div>
          <div className="mt-1 text-[10.5px] text-slate-400 tabular-nums">
            {record.chains.length} {isEn ? 'chains' : 'chuỗi'} · {record.disulfideBonds.length} S–S
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[10px] text-amber-400">4 · FUNCTIONAL DOMAINS</div>
          <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {record.domains.length} {isEn ? 'domains' : 'miền'}
          </div>
          <div className="mt-1 text-[10.5px] text-slate-400 truncate">
            {record.domains[0] ? (isEn ? record.domains[0].nameEn : record.domains[0].nameVi) : 'Whole fold'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
          <div className="font-mono text-[10px] text-violet-400">5 · CELLULAR ROLE</div>
          <div className="mt-1 text-[11px] text-slate-200 line-clamp-2">
            {bio
              ? isEn
                ? bio.biologicalActivitySummaryEn
                : bio.biologicalActivitySummaryVi
              : isEn
                ? record.foldingSummaryEn
                : record.foldingSummaryVi}
          </div>
        </div>
      </div>

      {/* Interactive Active / Binding / Conserved Regions + Localization */}
      <div className="grid gap-3 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-wider text-rose-300">
              {isEn
                ? 'Active Sites, Binding Pockets & Conserved Motifs (Click to highlight in 3D)'
                : 'Tâm Hoạt động, Túi Gắn & Motif Bảo tồn (Nhấn để đánh dấu trên 3D)'}
            </span>
            {activeRegionId && (
              <button
                type="button"
                onClick={() => {
                  setActiveRegionId(null);
                  onSetHighlightOverlays([]);
                }}
                className="font-mono text-[10px] text-slate-400 hover:text-cyan-300"
              >
                {isEn ? 'Clear 3D highlight' : 'Xóa đánh dấu'}
              </button>
            )}
          </div>

          {bio && bio.functionalRegions.length > 0 ? (
            <div className="space-y-2">
              {bio.functionalRegions.map((reg) => {
                const isSel = activeRegionId === reg.id;
                const ev = EVIDENCE_LABELS[reg.evidenceTier];
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => handleSelectRegion(reg.id)}
                    className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                      isSel
                        ? 'border-rose-400 bg-rose-500/15 text-slate-50'
                        : 'border-slate-800 bg-[#0A1224] text-slate-200 hover:border-rose-400/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                        <Crosshair className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                        {isEn ? reg.labelEn : reg.labelVi}
                      </span>
                      <span className={`font-mono text-[10px] ${ev.color}`}>
                        {isEn ? ev.en : ev.vi}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-300 leading-relaxed">
                      {isEn ? reg.summaryEn : reg.summaryVi}
                    </p>
                    <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-400">
                      <span>
                        Chain {reg.chainId} · Residues {reg.authSeqIds.join(', ')}
                      </span>
                      <span>{reg.sourceRef}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded border border-slate-800 bg-[#0A1224] p-3 text-[11px] text-slate-400">
              {isEn
                ? 'Click any residue, domain, or ligand in the 3D viewport or Explorer Tree to inspect local sequence-to-structure context. No curated active-site record was invented for this entry.'
                : 'Chọn trực tiếp amino acid, miền hoặc phối tử trên mô hình 3D hoặc cây cấu trúc để xem liên kết cấu trúc – chức năng (không tự tạo dữ liệu tâm hoạt động chưa kiểm chứng).'}
            </div>
          )}

          {/* Cellular Localization & Cross-Links */}
          {bio && (
            <div className="border-t border-slate-800 pt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-1.5 text-[11px] text-slate-300">
                <MapPin className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-mono text-[10px] text-emerald-300">
                    {isEn ? 'CELLULAR LOCALIZATION: ' : 'ĐỊNH KHU TẾ BÀO: '}
                  </span>
                  {isEn ? bio.cellularLocalizationEn : bio.cellularLocalizationVi}
                </div>
              </div>

              {record.biologyLabLinks.length > 0 && onNavigateBiologyLab && (
                <div className="flex flex-wrap gap-1.5">
                  {record.biologyLabLinks.map((lnk) => (
                    <button
                      key={`${lnk.system}_${lnk.structureId || ''}`}
                      type="button"
                      onClick={() => onNavigateBiologyLab(lnk)}
                      className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[10.5px] font-medium text-emerald-200 hover:bg-emerald-500/20"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>{isEn ? lnk.labelEn : lnk.labelVi}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Interactive Domain Explorer & Comparison */}
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2.5">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-amber-300">
            {isEn
              ? 'Domain Explorer (Isolate & Compare Boundaries)'
              : 'Khám phá Miền Cấu trúc (Cô lập & So sánh ranh giới)'}
          </div>

          <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
            {domainStats.map(({ dom, length, helixPct, sheetPct }) => {
              const iso = isolatedNodeId === `domain:${dom.id}`;
              const sel = selection?.kind === 'domain' && selection.domainId === dom.id;
              return (
                <div
                  key={dom.id}
                  className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 ${
                    sel || iso
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-slate-800 bg-[#0A1224]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSelectTarget({
                        kind: 'domain',
                        chainId: dom.chainId,
                        domainId: dom.id,
                        label: isEn ? dom.nameEn : dom.nameVi,
                      })
                    }
                    className="min-w-0 text-left flex-1"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-2 w-2 rounded-sm shrink-0"
                        style={{ backgroundColor: dom.color }}
                      />
                      <span className="font-medium text-slate-100 truncate">
                        {isEn ? dom.nameEn : dom.nameVi}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                      Chain {dom.chainId} ({dom.startSeqId}–{dom.endSeqId}, {length} aa) · α {helixPct}% / β {sheetPct}%
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleIsolate(`domain:${dom.id}`)}
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] shrink-0 ${
                      iso
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-700 text-slate-300 hover:border-cyan-400'
                    }`}
                  >
                    {iso ? (isEn ? 'All' : 'Bỏ cô lập') : isEn ? 'Isolate' : 'Cô lập 3D'}
                  </button>
                </div>
              );
            })}
          </div>

          {domainStats.length >= 2 && domA && domB && (
            <div className="border-t border-slate-800 pt-2 space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  aria-label="Compare domain A"
                  value={domA.dom.id}
                  onChange={(e) => setCompareDomainA(e.target.value)}
                  className="rounded border border-slate-700 bg-[#0A1224] px-2 py-1 text-[10.5px] text-slate-200"
                >
                  {domainStats.map((d) => (
                    <option key={d.dom.id} value={d.dom.id}>
                      {isEn ? d.dom.nameEn : d.dom.nameVi}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Compare domain B"
                  value={domB.dom.id}
                  onChange={(e) => setCompareDomainB(e.target.value)}
                  className="rounded border border-slate-700 bg-[#0A1224] px-2 py-1 text-[10.5px] text-slate-200"
                >
                  {domainStats.map((d) => (
                    <option key={d.dom.id} value={d.dom.id}>
                      {isEn ? d.dom.nameEn : d.dom.nameVi}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono text-[10px] text-slate-300 tabular-nums">
                <div className="rounded border border-slate-800 bg-[#0A1224] p-2">
                  <div>
                    Len: {domA.length} aa · α {domA.helixPct}% · β {domA.sheetPct}%
                  </div>
                  <div className="text-slate-400">Hydrophobic: {domA.hydroPct}%</div>
                </div>
                <div className="rounded border border-slate-800 bg-[#0A1224] p-2">
                  <div>
                    Len: {domB.length} aa · α {domB.helixPct}% · β {domB.sheetPct}%
                  </div>
                  <div className="text-slate-400">Hydrophobic: {domB.hydroPct}%</div>
                </div>
              </div>
            </div>
          )}

          {/* Mandatory Domain Scientific Guardrail */}
          <div className="rounded border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5 text-[10.5px] text-amber-200/90">
            {isEn
              ? 'Scientific note: A structural folding domain boundary does not automatically equal independent catalytic/biological activity when separated from partner subunits or cofactors.'
              : 'Lưu ý khoa học: Miền cấu trúc độc lập về gấp cuộn không đồng nghĩa luôn tự thực hiện được chức năng sinh học nếu thiếu các tiểu đơn vị hoặc cofactor đi kèm.'}
          </div>
        </div>
      </div>
    </div>
  );
}
