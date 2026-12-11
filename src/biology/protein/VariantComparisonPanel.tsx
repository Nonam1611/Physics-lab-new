import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Dna, GitCompare, Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import { computeSequenceBiophysics } from './biophysicsCalculator';
import { getAminoAcidSpec } from './aminoAcidMeta';
import {
  resolveProteinBioAnnotation,
  resolveResidueKeysByAuthSeqIds,
} from './proteinBiologyCatalog';
import { fetchUniProtSummary, type ClientUniProtFeatureItem } from './proteinDataClient';
import type {
  MutationKind,
  ProteinHighlightOverlay,
  ProteinRecord,
  ProteinSelectionTarget,
} from './proteinTypes';

interface VariantComparisonPanelProps {
  record: ProteinRecord;
  onFocusSelection: (target?: ProteinSelectionTarget) => void;
  onSetHighlightOverlays: (overlays: ProteinHighlightOverlay[]) => void;
}

const VARIATION_TYPES: Array<{ id: MutationKind; vi: string; en: string }> = [
  { id: 'substitution', vi: 'Thay thế 1 Amino Acid', en: 'Single AA Substitution' },
  { id: 'deletion', vi: 'Mất đoạn (Deletion)', en: 'Deletion' },
  { id: 'insertion', vi: 'Thêm đoạn (Insertion)', en: 'Insertion' },
  { id: 'truncation', vi: 'Cắt ngắn Sớm (Truncation)', en: 'Sequence Truncation' },
  { id: 'isoform', vi: 'Đồng dạng Thay thế (Isoform)', en: 'Alternative Isoform' },
];

const AA_OPTIONS = ['A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L', 'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'Y'];

export function VariantComparisonPanel({
  record,
  onFocusSelection,
  onSetHighlightOverlays,
}: VariantComparisonPanelProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const bio = resolveProteinBioAnnotation(record);

  const polyChains = useMemo(
    () => record.chains.filter((c) => c.polymerType === 'polypeptide'),
    [record]
  );

  const [selectedChainId, setSelectedChainId] = useState<string>(polyChains[0]?.chainId || 'A');
  const activeChain = polyChains.find((c) => c.chainId === selectedChainId) ?? polyChains[0];

  const [mutKind, setMutKind] = useState<MutationKind>('substitution');
  const [posIndex, setPosIndex] = useState<number>(6);
  const [mutAa, setMutAa] = useState<string>('V');
  const [insertText, setInsertText] = useState<string>('ALA');
  const [delSpan, setDelSpan] = useState<number>(3);
  const [liveVariants, setLiveVariants] = useState<ClientUniProtFeatureItem[]>([]);
  const [loadingVars, setLoadingVars] = useState<boolean>(false);

  // Sync defaults cleanly when protein changes
  useEffect(() => {
    setSelectedChainId(polyChains[0]?.chainId || 'A');
    const firstCur = bio?.variants[0];
    if (firstCur) {
      setSelectedChainId(firstCur.chainId);
      setMutKind(firstCur.kind);
      setPosIndex(firstCur.position);
      if (firstCur.mutant.length === 1) setMutAa(firstCur.mutant);
    } else {
      setPosIndex(Math.min(10, Math.max(1, polyChains[0]?.residues[0]?.authSeqId ?? 1)));
    }
  }, [record.proteinId, polyChains, bio]);

  useEffect(() => {
    const acc = record.uniprotAccession;
    if (!acc) {
      setLiveVariants([]);
      return;
    }
    let cancelled = false;
    setLoadingVars(true);
    fetchUniProtSummary(acc)
      .then((res) => {
        if (!cancelled) setLiveVariants(res.variantFeatures ?? []);
      })
      .catch(() => {
        if (!cancelled) setLiveVariants([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingVars(false);
      });
    return () => {
      cancelled = true;
    };
  }, [record.uniprotAccession]);

  // Target residue lookup in activeChain
  const targetResIdx = useMemo(() => {
    if (!activeChain) return 0;
    const byAuth = activeChain.residues.findIndex((r) => r.authSeqId === posIndex);
    if (byAuth >= 0) return byAuth;
    return Math.max(0, Math.min(activeChain.residues.length - 1, posIndex - 1));
  }, [activeChain, posIndex]);

  const targetRes = activeChain?.residues[targetResIdx];

  // Build Variant Sequence & Biophysics Delta
  const comparison = useMemo(() => {
    const wtSeq = activeChain?.sequence1Letter || '';
    if (!wtSeq) return null;

    let mutSeq = wtSeq;
    let diffSummary = '';

    if (mutKind === 'substitution') {
      mutSeq = wtSeq.slice(0, targetResIdx) + mutAa + wtSeq.slice(targetResIdx + 1);
      diffSummary = `${wtSeq[targetResIdx] || '?'}${targetRes?.authSeqId ?? targetResIdx + 1}${mutAa}`;
    } else if (mutKind === 'deletion') {
      const span = Math.max(1, Math.min(20, delSpan));
      mutSeq = wtSeq.slice(0, targetResIdx) + wtSeq.slice(targetResIdx + span);
      diffSummary = `del ${targetRes?.authSeqId ?? targetResIdx + 1}..${(targetRes?.authSeqId ?? targetResIdx + 1) + span - 1} (-${span} aa)`;
    } else if (mutKind === 'insertion') {
      const cleanIns = insertText.toUpperCase().replace(/[^ACDEFGHIKLMNPQRSTVWY]/g, '') || 'A';
      mutSeq = wtSeq.slice(0, targetResIdx + 1) + cleanIns + wtSeq.slice(targetResIdx + 1);
      diffSummary = `ins ${cleanIns} after ${targetRes?.authSeqId ?? targetResIdx + 1} (+${cleanIns.length} aa)`;
    } else if (mutKind === 'truncation') {
      mutSeq = wtSeq.slice(0, Math.max(1, targetResIdx));
      diffSummary = `Stop @ ${targetRes?.authSeqId ?? targetResIdx + 1} (${mutSeq.length}/${wtSeq.length} aa retained)`;
    } else {
      // Isoform: alternative exon splice removing middle 12-aa segment as structural educational preview
      const spliceStart = Math.min(wtSeq.length - 5, Math.max(1, targetResIdx));
      const spliceEnd = Math.min(wtSeq.length, spliceStart + 12);
      mutSeq = wtSeq.slice(0, spliceStart) + wtSeq.slice(spliceEnd);
      diffSummary = `Isoform exon-skip Δ(${spliceStart + 1}–${spliceEnd})`;
    }

    const wtBio = computeSequenceBiophysics(wtSeq, 1);
    const mutBio = computeSequenceBiophysics(mutSeq, 1);

    // Structural intersection checks at affected position
    const affectedDomain = record.domains.find(
      (d) =>
        d.chainId === activeChain?.chainId &&
        targetRes &&
        targetRes.seqId >= d.startSeqId &&
        targetRes.seqId <= d.endSeqId
    );
    const hitsDisulfide = Boolean(
      targetRes &&
        record.disulfideBonds.some(
          (ds) =>
            (ds.chainA === activeChain?.chainId && ds.seqIdA === targetRes.seqId) ||
            (ds.chainB === activeChain?.chainId && ds.seqIdB === targetRes.seqId)
        )
    );
    const hitsFunctionalSite = bio?.functionalRegions.find(
      (fr) =>
        fr.chainId === activeChain?.chainId &&
        targetRes &&
        fr.authSeqIds.includes(targetRes.authSeqId)
    );

    const isKnownCurated = bio?.variants.find(
      (v) =>
        v.chainId === activeChain?.chainId &&
        targetRes &&
        v.position === targetRes.authSeqId &&
        v.mutant === mutAa &&
        v.kind === mutKind
    );

    return {
      wtSeq,
      mutSeq,
      diffSummary,
      wtBio,
      mutBio,
      deltaMwDa: Number((mutBio.molecularWeightDa - wtBio.molecularWeightDa).toFixed(1)),
      deltaCharge: Number((mutBio.netChargeAtPh7 - wtBio.netChargeAtPh7).toFixed(2)),
      deltaPi: Number((mutBio.theoreticalPI - wtBio.theoreticalPI).toFixed(2)),
      affectedDomain,
      hitsDisulfide,
      hitsFunctionalSite,
      isKnownCurated,
    };
  }, [activeChain, mutKind, mutAa, insertText, delSpan, targetResIdx, targetRes, record, bio]);

  const highlightSiteIn3D = (chainId: string, position: number, label: string) => {
    const keys = resolveResidueKeysByAuthSeqIds(record, chainId, [position]);
    if (keys.length > 0) {
      onSetHighlightOverlays([
        { id: `mut_${chainId}_${position}`, residueKeys: keys, color: '#EC4899', radius: 1.55 },
      ]);
      onFocusSelection({
        kind: 'residue',
        chainId,
        residueKey: keys[0],
        label,
      });
    }
  };

  // Alignment window slice (±15 residues around mutation index)
  const winStart = Math.max(0, targetResIdx - 14);
  const winEnd = Math.min((activeChain?.sequence1Letter.length ?? 0), targetResIdx + 16);

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <GitCompare className="h-4 w-4 text-pink-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-pink-300">
            {isEn
              ? 'P2.8 · Protein Variants, Mutations & Sequence–Structure Impact'
              : 'P2.8 · Biến thể Protein, Đột biến & Đối chiếu Trình tự – Cấu trúc'}
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] text-amber-300">
          {loadingVars && <Loader2 className="h-3.5 w-3.5 animate-spin text-pink-300" />}
          <span>
            {comparison?.isKnownCurated
              ? isEn
                ? 'EVIDENCE: CURATED VARIANT'
                : 'CHỨNG CỨ: BIẾN THỂ ĐÃ CÔNG BỐ'
              : isEn
                ? 'HYPOTHETICAL EDUCATIONAL SCENARIO'
                : 'KỊCH BẢN GIẢ ĐỊNH GIÁO DỤC (CHƯA PHẢI DỰ ĐOÁN BỆNH LÝ)'}
          </span>
        </div>
      </div>

      {/* Variation Mode Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {VARIATION_TYPES.map((vt) => (
          <button
            key={vt.id}
            type="button"
            onClick={() => setMutKind(vt.id)}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
              mutKind === vt.id
                ? 'border-pink-400 bg-pink-500/20 text-pink-50'
                : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-slate-600'
            }`}
          >
            {isEn ? vt.en : vt.vi}
          </button>
        ))}
      </div>

      {/* Interactive Mutation Builder + Alignment & Structural Impact */}
      <div className="grid gap-3 lg:grid-cols-[1fr_1.45fr]">
        {/* Controls & Curated Variant Library */}
        <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-mono text-[10px] text-slate-400 mb-1">Chain</label>
              <select
                aria-label="Chain for variant"
                value={activeChain?.chainId || 'A'}
                onChange={(e) => setSelectedChainId(e.target.value)}
                className="w-full rounded border border-slate-700 bg-[#0A1224] px-2 py-1 text-[11px] text-slate-100"
              >
                {polyChains.map((c) => (
                  <option key={c.chainId} value={c.chainId}>
                    Chain {c.chainId} ({c.sequenceLength} aa)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10px] text-slate-400 mb-1">
                {isEn ? 'Position (authSeqId)' : 'Vị trí Amino Acid'}
              </label>
              <input
                type="number"
                value={posIndex}
                onChange={(e) => setPosIndex(Number(e.target.value) || 1)}
                className="w-full rounded border border-slate-700 bg-[#0A1224] px-2 py-1 font-mono text-[11px] text-slate-100"
              />
            </div>
          </div>

          {mutKind === 'substitution' && (
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-slate-300">
                WT: {targetRes?.code3} ({targetRes?.code1}) →
              </span>
              <select
                aria-label="Mutant amino acid"
                value={mutAa}
                onChange={(e) => setMutAa(e.target.value)}
                className="rounded border border-slate-700 bg-[#0A1224] px-2.5 py-1 font-mono text-[11px] text-pink-200"
              >
                {AA_OPTIONS.map((a) => {
                  const spec = getAminoAcidSpec(a);
                  return (
                    <option key={a} value={a}>
                      {spec.code3} ({a}) · {spec.chemicalClass}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {mutKind === 'deletion' && (
            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
              <span className="text-slate-300">Delete length: {delSpan} aa</span>
              <input
                type="range"
                min={1}
                max={15}
                value={delSpan}
                onChange={(e) => setDelSpan(Number(e.target.value))}
                className="w-36 accent-pink-400"
              />
            </div>
          )}

          {mutKind === 'insertion' && (
            <div>
              <label className="block font-mono text-[10px] text-slate-400 mb-1">
                {isEn ? 'Insert 1-letter residues (e.g. ALA, GGS)' : 'Chèn chuỗi 1-ký tự (ví dụ ALA, GGS)'}
              </label>
              <input
                type="text"
                maxLength={12}
                value={insertText}
                onChange={(e) => setInsertText(e.target.value.toUpperCase())}
                className="w-full rounded border border-slate-700 bg-[#0A1224] px-2 py-1 font-mono text-[11px] text-pink-200"
              />
            </div>
          )}

          {targetRes && (
            <button
              type="button"
              onClick={() =>
                highlightSiteIn3D(
                  activeChain.chainId,
                  targetRes.authSeqId,
                  comparison?.diffSummary || `${targetRes.code3}${targetRes.authSeqId}`
                )
              }
              className="w-full rounded border border-pink-400/70 bg-pink-500/15 py-1.5 font-mono text-[10.5px] font-medium text-pink-100 hover:bg-pink-500/25"
            >
              {isEn
                ? `Highlight Position ${targetRes.code3} ${targetRes.authSeqId} in 3D`
                : `Đánh dấu Vị trí ${targetRes.code3} ${targetRes.authSeqId} trên 3D`}
            </button>
          )}

          {/* Curated + Live UniProt Variants */}
          <div className="border-t border-slate-800 pt-2 space-y-1.5">
            <div className="font-mono text-[10px] text-emerald-300">
              {isEn
                ? `CURATED & UNIPROT VARIANTS (${(bio?.variants.length ?? 0) + liveVariants.length})`
                : `BIẾN THỂ CÔNG BỐ & UNIPROT (${(bio?.variants.length ?? 0) + liveVariants.length})`}
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
              {bio?.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setSelectedChainId(v.chainId);
                    setMutKind(v.kind);
                    setPosIndex(v.position);
                    if (v.mutant.length === 1) setMutAa(v.mutant);
                    highlightSiteIn3D(v.chainId, v.position, v.label);
                  }}
                  className="w-full rounded border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-left"
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-emerald-200 font-semibold">{v.label}</span>
                    <span className="text-slate-400">{v.chainId}:{v.position}</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-300 line-clamp-2">
                    {isEn ? v.clinicalOrFunctionalNoteEn : v.clinicalOrFunctionalNoteVi}
                  </div>
                </button>
              ))}
              {liveVariants.slice(0, 8).map((lv, idx) => (
                <button
                  key={`${lv.start}_${idx}`}
                  type="button"
                  onClick={() => {
                    const ch = polyChains[0]?.chainId || 'A';
                    setSelectedChainId(ch);
                    setMutKind('substitution');
                    setPosIndex(lv.start);
                    if (lv.alternativeSequence?.length === 1) setMutAa(lv.alternativeSequence);
                    highlightSiteIn3D(ch, lv.start, `UniProt ${lv.type} ${lv.start}`);
                  }}
                  className="w-full rounded border border-slate-800 bg-[#0A1224] px-2.5 py-1 text-left hover:border-cyan-400/50"
                >
                  <div className="font-mono text-[10px] text-cyan-300">
                    {lv.type} · {lv.originalSequence || '?'}
                    {lv.start}
                    {lv.alternativeSequence ? `→${lv.alternativeSequence}` : ''}
                  </div>
                  <div className="text-[10.5px] text-slate-300 truncate">{lv.description}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Alignment Diff, Biophysics Delta & Structural Guardrail */}
        {comparison && (
          <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-pink-300">
                <Dna className="h-3.5 w-3.5" />
                <span>
                  {isEn ? 'Sequence Alignment Diff & Structural Context' : 'Đối chiếu Trình tự & Tác động Cấu trúc'}
                </span>
              </div>
              <span className="font-mono text-[11px] font-semibold text-slate-100">
                {comparison.diffSummary}
              </span>
            </div>

            {/* Monospace Sequence Window Alignment */}
            <div className="rounded border border-slate-800 bg-[#060B18] p-2.5 font-mono text-[11px] overflow-x-auto space-y-1">
              <div className="text-[10px] text-slate-400">
                WINDOW POS {winStart + 1}..{winEnd}
              </div>
              <div className="tracking-wider whitespace-nowrap">
                <span className="text-slate-500 mr-2">WT :</span>
                {comparison.wtSeq.slice(winStart, winEnd).split('').map((ch, i) => {
                  const isHit = winStart + i === targetResIdx;
                  return (
                    <span
                      key={i}
                      className={isHit ? 'bg-cyan-500/30 text-cyan-200 px-0.5 rounded' : 'text-slate-300'}
                    >
                      {ch}
                    </span>
                  );
                })}
              </div>
              <div className="tracking-wider whitespace-nowrap">
                <span className="text-slate-500 mr-2">VAR:</span>
                {comparison.mutSeq.slice(winStart, Math.min(comparison.mutSeq.length, winEnd)).split('').map((ch, i) => {
                  const wtChar = comparison.wtSeq[winStart + i];
                  const diff = ch !== wtChar;
                  return (
                    <span
                      key={i}
                      className={diff ? 'bg-pink-500/35 text-pink-200 px-0.5 rounded font-bold' : 'text-emerald-300'}
                    >
                      {ch}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Delta Biophysics Strip */}
            <div className="grid grid-cols-3 gap-2 font-mono text-[10.5px] tabular-nums">
              <div className="rounded border border-slate-800 bg-[#0A1224] p-2">
                <div className="text-[9.5px] text-slate-400">Δ Molecular Weight</div>
                <div className="text-slate-100 font-semibold">
                  {comparison.deltaMwDa >= 0 ? `+${comparison.deltaMwDa}` : comparison.deltaMwDa} Da
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-[#0A1224] p-2">
                <div className="text-[9.5px] text-slate-400">Δ Charge (pH 7.0)</div>
                <div className="text-cyan-300 font-semibold">
                  {comparison.deltaCharge >= 0 ? `+${comparison.deltaCharge}` : comparison.deltaCharge}
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-[#0A1224] p-2">
                <div className="text-[9.5px] text-slate-400">Δ Theoretical pI</div>
                <div className="text-amber-300 font-semibold">
                  {comparison.deltaPi >= 0 ? `+${comparison.deltaPi}` : comparison.deltaPi}
                </div>
              </div>
            </div>

            {/* Domain / Secondary / Functional Pocket Intersection */}
            <div className="space-y-1.5 text-[11px]">
              <div className="font-mono text-[10px] text-slate-400">STRUCTURAL CONTEXT AT AFFECTED SITE:</div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                <div className="rounded border border-slate-800 bg-[#0A1224] px-2.5 py-1.5">
                  <span className="text-slate-400">Secondary Structure: </span>
                  <span className="font-mono text-emerald-300 uppercase">
                    {targetRes?.secondaryStructure || 'N/A'}
                  </span>
                </div>
                <div className="rounded border border-slate-800 bg-[#0A1224] px-2.5 py-1.5 truncate">
                  <span className="text-slate-400">Domain: </span>
                  <span className="text-slate-100">
                    {comparison.affectedDomain
                      ? isEn
                        ? comparison.affectedDomain.nameEn
                        : comparison.affectedDomain.nameVi
                      : 'None / Linker'}
                  </span>
                </div>
              </div>

              {comparison.hitsFunctionalSite && (
                <div className="rounded border border-rose-500/45 bg-rose-500/10 px-2.5 py-1.5 text-rose-200">
                  {isEn
                    ? `Intersects functional region: ${comparison.hitsFunctionalSite.labelEn} — likely disrupts catalysis/ligand binding.`
                    : `Trùng vị trí vùng chức năng: ${comparison.hitsFunctionalSite.labelVi} — nguy cơ cao ảnh hưởng xúc tác/gắn phối tử.`}
                </div>
              )}

              {comparison.hitsDisulfide && (
                <div className="rounded border border-amber-500/45 bg-amber-500/10 px-2.5 py-1.5 text-amber-200">
                  {isEn
                    ? 'Affected residue forms a structural Disulfide Bond (S–S); mutation eliminates this covalent crosslink.'
                    : 'Vị trí đang tham gia cầu nối Disulfide (S–S); đột biến sẽ phá hủy liên kết cộng hóa trị này.'}
                </div>
              )}
            </div>

            {/* Scientific Limitation Guardrail */}
            <div className="flex items-start gap-2 rounded border border-amber-500/30 bg-amber-500/5 p-2.5 text-[10.5px] text-amber-200/90 leading-relaxed">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
              <span>
                {isEn
                  ? 'Scientific guardrail: Single-site substitutions map sequence shifts onto the wild-type 3D scaffold without inventing refolded mutant coordinates or clinical pathogenicity scores.'
                  : 'Giới hạn khoa học: Trình đối chiếu hiển thị biến đổi trình tự và vị trí không gian trên khung wild-type, không tự bịa tọa độ gấp cuộn lại hay phán đoán độc tính lâm sàng khi chưa có thực nghiệm.'}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
