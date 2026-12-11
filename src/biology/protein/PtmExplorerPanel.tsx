import { useEffect, useMemo, useState } from 'react';
import { Loader2, Sparkles, Tag } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import {
  resolveProteinBioAnnotation,
  resolveResidueKeysByAuthSeqIds,
} from './proteinBiologyCatalog';
import { fetchUniProtSummary, type ClientUniProtFeatureItem } from './proteinDataClient';
import type {
  ProteinHighlightOverlay,
  ProteinRecord,
  ProteinSelectionTarget,
  PtmCategory,
} from './proteinTypes';

interface PtmExplorerPanelProps {
  record: ProteinRecord;
  onLoadPdb: (pdbId: string) => void;
  onFocusSelection: (target?: ProteinSelectionTarget) => void;
  onSetHighlightOverlays: (overlays: ProteinHighlightOverlay[]) => void;
}

const PTM_CATEGORIES: Array<{
  id: PtmCategory;
  vi: string;
  en: string;
  groupVi: string;
  groupEn: string;
  unmodVsMod: string;
  examplePdb?: string;
}> = [
  {
    id: 'phosphorylation',
    vi: 'Phosphorylation',
    en: 'Phosphorylation',
    groupVi: 'Gắn PO₄³⁻ lên Ser / Thr / Tyr (Kinase · Phosphatase)',
    groupEn: 'Adds -PO₃²⁻ to Ser / Thr / Tyr (-OH → dianionic phosphate)',
    unmodVsMod: 'Neutral (-OH) → Charged (-2 at pH 7)',
    examplePdb: '1QQW',
  },
  {
    id: 'glycosylation',
    vi: 'Glycosylation',
    en: 'Glycosylation',
    groupVi: 'Gắn chuỗi đường lên Asn (N-linked) hoặc Ser/Thr (O-linked)',
    groupEn: 'Attaches oligosaccharide trees to Asn (N-linked) or Ser/Thr (O-linked)',
    unmodVsMod: 'Side-chain amide/OH → Bulky hydrophilic glycan branch',
    examplePdb: '1J4N',
  },
  {
    id: 'acetylation',
    vi: 'Acetylation',
    en: 'Acetylation',
    groupVi: 'Gắn nhóm acetyl (-COCH₃) vào đầu N hoặc Lys (HAT/HDAC)',
    groupEn: 'Transfers acetyl (-COCH₃) onto Lys ε-amine or N-terminus',
    unmodVsMod: 'Lys (+1 charge) → Acetyl-Lys (0 neutral)',
    examplePdb: '1KX5',
  },
  {
    id: 'methylation',
    vi: 'Methylation',
    en: 'Methylation',
    groupVi: 'Gắn 1–3 nhóm methyl (-CH₃) lên Lys / Arg (Histone/tín hiệu)',
    groupEn: 'Adds 1–3 methyl (-CH₃) groups onto Lys or Arg (charge preserved)',
    unmodVsMod: 'Lys/Arg (+1) → Mono/Di/Tri-methyl (+1, bulkier)',
    examplePdb: '1KX5',
  },
  {
    id: 'ubiquitination',
    vi: 'Ubiquitination',
    en: 'Ubiquitination',
    groupVi: 'Gắn chuỗi Ubiquitin (76 aa) đánh dấu proteasome / tín hiệu DNA',
    groupEn: 'Links 76-aa Ubiquitin via Lys ε-isopeptide bond (turnover or signaling)',
    unmodVsMod: 'Free Lys → K48 degradation or K63/H2B signaling scaffold',
    examplePdb: '1KX5',
  },
  {
    id: 'sumoylation',
    vi: 'SUMOylation',
    en: 'SUMOylation',
    groupVi: 'Gắn protein SUMO (~11 kDa) điều hòa nhân & phức hợp điều hòa',
    groupEn: 'Conjugates ~11 kDa SUMO onto Lys-ΨKXE motifs in nuclear regulation',
    unmodVsMod: 'Free Lys → SUMO-modified interaction platform',
    examplePdb: '1KX5',
  },
  {
    id: 'lipidation',
    vi: 'Lipidation',
    en: 'Lipidation',
    groupVi: 'Neo màng bằng myristoyl, palmitoyl, prenyl hoặc neo GPI',
    groupEn: 'Covalent fatty acyl (myristoyl/palmitoyl), prenyl, or GPI membrane anchor',
    unmodVsMod: 'Soluble motif → Hydrophobic membrane-anchoring tail',
  },
  {
    id: 'disulfide_bond',
    vi: 'Cầu nối Disulfide',
    en: 'Disulfide Bond Formation',
    groupVi: 'Oxy hóa hai gốc Cys (-SH) tạo cầu cộng hóa trị S–S tại ER',
    groupEn: 'Oxidative Cys-SH + HS-Cys → covalent -S–S- crosslink in ER lumen',
    unmodVsMod: '2× Reduced thiol (-SH) → Oxidized disulfide (-S–S-)',
    examplePdb: '3I40',
  },
  {
    id: 'proteolytic_processing',
    vi: 'Cắt phân giải Protease',
    en: 'Proteolytic Processing',
    groupVi: 'Cắt tiền chất bất hoạt / peptide tín hiệu để hoạt hóa protein',
    groupEn: 'Irreversible cleavage of signal peptide, propeptide, or C-peptide',
    unmodVsMod: 'Precursor Zymogen/Prohormone → Mature active polypeptide',
    examplePdb: '3I40',
  },
];

function classifyUniProtPtmType(f: ClientUniProtFeatureItem): PtmCategory {
  const t = f.type.toLowerCase();
  const d = f.description.toLowerCase();
  if (t.includes('glycosyl')) return 'glycosylation';
  if (t.includes('lipid')) return 'lipidation';
  if (t.includes('disulfide')) return 'disulfide_bond';
  if (t.includes('propeptide') || t.includes('signal') || t.includes('chain') || t.includes('transit')) {
    return 'proteolytic_processing';
  }
  if (d.includes('phospho')) return 'phosphorylation';
  if (d.includes('acetyl')) return 'acetylation';
  if (d.includes('methyl')) return 'methylation';
  if (d.includes('ubiquitin')) return 'ubiquitination';
  if (d.includes('sumo')) return 'sumoylation';
  return 'phosphorylation';
}

export function PtmExplorerPanel({
  record,
  onLoadPdb,
  onFocusSelection,
  onSetHighlightOverlays,
}: PtmExplorerPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const bio = resolveProteinBioAnnotation(record);

  const [selectedCat, setSelectedCat] = useState<'all' | PtmCategory>('all');
  const [livePtms, setLivePtms] = useState<ClientUniProtFeatureItem[]>([]);
  const [loadingUni, setLoadingUni] = useState(false);

  useEffect(() => {
    const acc = record.uniprotAccession;
    if (!acc) {
      setLivePtms([]);
      return;
    }
    let cancelled = false;
    setLoadingUni(true);
    fetchUniProtSummary(acc)
      .then((res) => {
        if (!cancelled) {
          setLivePtms(res.ptmFeatures ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) setLivePtms([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingUni(false);
      });
    return () => {
      cancelled = true;
    };
  }, [record.uniprotAccession]);

  const curatedPtms = useMemo(() => {
    const base = bio?.ptms ?? [];
    // Include real disulfide bonds detected directly in PDB record if not already listed
    if (record.disulfideBonds.length > 0 && !base.some((p) => p.category === 'disulfide_bond')) {
      return [
        ...base,
        {
          id: 'auto_pdb_ss',
          category: 'disulfide_bond' as PtmCategory,
          chainId: record.disulfideBonds[0].chainA,
          position: record.disulfideBonds[0].authSeqIdA,
          targetResidue: record.disulfideBonds
            .slice(0, 4)
            .map((d) => `${d.chainA}:CYS${d.authSeqIdA}–${d.chainB}:CYS${d.authSeqIdB}`)
            .join(', '),
          chemicalGroup: `${record.disulfideBonds.length}× Experimental Disulfide (-S–S-)`,
          catalyzingEnzyme: 'Protein Disulfide Isomerase (ER)',
          functionalImpactVi: 'Liên kết cộng hóa trị giữa các gốc Cysteine giúp tăng độ bền gấp cuộn.',
          functionalImpactEn: 'Covalent Cys–Cys crosslinks stabilizing the native 3D architecture.',
          localizationContextVi: 'Lưới nội chất / Ngoại bào',
          localizationContextEn: 'Oxidizing ER lumen / extracellular space',
          evidenceTier: 'experimental_evidence' as const,
          sourceRef: `PDB ${record.pdbId || record.structureModelId} _struct_conn`,
        },
      ];
    }
    return base;
  }, [bio, record]);

  const filteredCurated = useMemo(
    () => (selectedCat === 'all' ? curatedPtms : curatedPtms.filter((p) => p.category === selectedCat)),
    [curatedPtms, selectedCat]
  );

  const filteredLive = useMemo(
    () =>
      selectedCat === 'all'
        ? livePtms
        : livePtms.filter((f) => classifyUniProtPtmType(f) === selectedCat),
    [livePtms, selectedCat]
  );

  const activeCategoryMeta = PTM_CATEGORIES.find((c) => c.id === selectedCat);

  const highlightResidue = (chainId: string, position: number, label: string) => {
    const keys = resolveResidueKeysByAuthSeqIds(record, chainId, [position]);
    if (keys.length > 0) {
      onSetHighlightOverlays([
        { id: `ptm_${chainId}_${position}`, residueKeys: keys, color: '#A78BFA', radius: 1.5 },
      ]);
      onFocusSelection({
        kind: 'residue',
        chainId,
        residueKey: keys[0],
        label,
      });
    }
  };

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-violet-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-violet-300">
            {isEn
              ? 'P2.7 · Post-Translational Modifications (9 PTM Categories & UniProt Features)'
              : 'P2.7 · Biến đổi Sau Dịch mã (PTM · 9 Nhóm Biến đổi & Dữ liệu UniProt)'}
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400">
          {loadingUni && <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-300" />}
          <span>{record.uniprotAccession ? `UniProt ${record.uniprotAccession}` : record.pdbId}</span>
        </div>
      </div>

      {/* 9 PTM Categories Filter Grid */}
      <div className="grid gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => setSelectedCat('all')}
          className={`rounded-lg border p-2 text-left transition-colors ${
            selectedCat === 'all'
              ? 'border-violet-400 bg-violet-500/20 text-violet-50'
              : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-slate-600'
          }`}
        >
          <div className="font-mono text-[10px] text-violet-300">ALL 9 TYPES</div>
          <div className="mt-0.5 text-[11px] font-semibold">
            {isEn ? 'All PTM Pathways' : 'Tất cả 9 Nhóm PTM'}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
            {curatedPtms.length} curated · {livePtms.length} UniProt
          </div>
        </button>

        {PTM_CATEGORIES.map((cat) => {
          const active = selectedCat === cat.id;
          const hasOnCurrent = curatedPtms.some((p) => p.category === cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(active ? 'all' : cat.id)}
              className={`rounded-lg border p-2 text-left transition-colors ${
                active
                  ? 'border-violet-400 bg-violet-500/20 text-violet-50'
                  : hasOnCurrent
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between font-mono text-[9.5px]">
                <span className={hasOnCurrent ? 'text-emerald-300' : 'text-violet-300'}>
                  {hasOnCurrent ? 'ACTIVE' : 'PTM'}
                </span>
                {cat.examplePdb && (
                  <span className="text-slate-500">{cat.examplePdb}</span>
                )}
              </div>
              <div className="mt-0.5 text-[11px] font-semibold truncate">
                {isEn ? cat.en : cat.vi}
              </div>
              <div className="mt-0.5 text-[9.5px] text-slate-400 truncate">
                {cat.unmodVsMod}
              </div>
            </button>
          );
        })}
      </div>

      {/* Unmodified vs Modified Chemical Transition Banner */}
      {activeCategoryMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-[11px]">
          <div>
            <span className="font-semibold text-violet-200">
              {isEn ? activeCategoryMeta.en : activeCategoryMeta.vi}:{' '}
            </span>
            <span className="text-slate-200">
              {isEn ? activeCategoryMeta.groupEn : activeCategoryMeta.groupVi}
            </span>
            <span className="ml-2 font-mono text-[10px] text-cyan-300">
              [{activeCategoryMeta.unmodVsMod}]
            </span>
          </div>
          {activeCategoryMeta.examplePdb &&
            record.pdbId?.toUpperCase() !== activeCategoryMeta.examplePdb && (
              <button
                type="button"
                onClick={() => onLoadPdb(activeCategoryMeta.examplePdb!)}
                className="rounded border border-violet-400/60 bg-[#040814] px-2.5 py-1 font-mono text-[10px] text-violet-200 hover:bg-violet-500/20"
              >
                {isEn ? `Load Example ${activeCategoryMeta.examplePdb}` : `Mở mẫu ${activeCategoryMeta.examplePdb}`}
              </button>
            )}
        </div>
      )}

      {/* Curated Protein-Specific PTMs + Live UniProt Features */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-emerald-300">
            {isEn
              ? `Curated Structural PTM Annotations (${filteredCurated.length})`
              : `Chú giải PTM Chuẩn hóa trên Cấu trúc (${filteredCurated.length})`}
          </div>

          {filteredCurated.length > 0 ? (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {filteredCurated.map((ptm) => (
                <button
                  key={ptm.id}
                  type="button"
                  onClick={() => highlightResidue(ptm.chainId, ptm.position, ptm.targetResidue)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0A1224] p-2.5 text-left hover:border-violet-400/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-violet-200">{ptm.targetResidue}</span>
                    <span className="font-mono text-[9.5px] text-emerald-300">
                      {ptm.evidenceTier === 'experimental_evidence' ? 'VERIFIED EXP.' : 'CURATED'}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-cyan-300">
                    {ptm.chemicalGroup} · {ptm.catalyzingEnzyme}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300 leading-relaxed">
                    {isEn ? ptm.functionalImpactEn : ptm.functionalImpactVi}
                  </p>
                  <div className="mt-1 font-mono text-[9.5px] text-slate-400">
                    {isEn ? ptm.localizationContextEn : ptm.localizationContextVi} · {ptm.sourceRef}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded border border-slate-800 bg-[#0A1224] p-3 text-slate-400">
              {isEn
                ? 'No curated structural PTM matches this filter for the active PDB entry. Check the UniProt live annotations panel or pick an example model (e.g., 1KX5, 3I40, 1LYZ, 1QQW).'
                : 'Không có chú giải PTM cục bộ nào khớp bộ lọc cho protein này. Xem cột UniProt bên cạnh hoặc mở mẫu tiêu biểu (1KX5, 3I40, 1LYZ, 1QQW).'}
            </div>
          )}
        </div>

        {/* Live UniProt PTM Integration */}
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {isEn
                  ? `Live UniProt PTM Features (${filteredLive.length})`
                  : `Tính năng PTM Trực tiếp từ UniProt (${filteredLive.length})`}
              </span>
            </div>
          </div>

          {filteredLive.length > 0 ? (
            <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
              {filteredLive.map((f, idx) => {
                const chainA = record.chains[0]?.chainId || 'A';
                const hasEcoExp = f.evidenceCode === 'ECO:0000269' || f.evidenceCode === 'ECO:0007744';
                return (
                  <button
                    key={`${f.type}_${f.start}_${idx}`}
                    type="button"
                    onClick={() => highlightResidue(chainA, f.start, `${f.type} (${f.start}–${f.end})`)}
                    className="w-full rounded border border-slate-800 bg-[#0A1224] px-2.5 py-1.5 text-left hover:border-cyan-400/60"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="text-cyan-300">
                        {f.type} · pos {f.start}
                        {f.end !== f.start ? `–${f.end}` : ''}
                      </span>
                      <span className={hasEcoExp ? 'text-emerald-300' : 'text-amber-300'}>
                        {hasEcoExp
                          ? 'Experimental (ECO:269)'
                          : f.evidenceCode || 'Curated / Sequence Similarity'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-200">{f.description}</div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded border border-slate-800 bg-[#0A1224] p-3 text-slate-400">
              {record.uniprotAccession
                ? isEn
                  ? `No matching UniProt PTM features returned for ${record.uniprotAccession} in this category.`
                  : `Không có mục PTM thuộc nhóm này trong bản ghi UniProt ${record.uniprotAccession}.`
                : isEn
                  ? 'No UniProt accession linked to this entry.'
                  : 'Cấu trúc hiện tại chưa liên kết mã UniProt.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
