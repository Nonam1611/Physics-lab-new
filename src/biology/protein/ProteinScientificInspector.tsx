import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, ExternalLink, FlaskConical, ShieldAlert } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import {
  CHEMISTRY_COLORS,
  SECONDARY_COLORS,
} from './aminoAcidMeta';
import type {
  BiologyLabLinkTarget,
  ProteinColorScheme,
  ProteinRecord,
  ProteinSelectionTarget,
} from './proteinTypes';

interface ProteinScientificInspectorProps {
  record: ProteinRecord;
  colorScheme: ProteinColorScheme;
  selection: ProteinSelectionTarget | null;
  onNavigateBiologyLab?: (link: BiologyLabLinkTarget) => void;
  onLoadAlphaFoldForUniProt?: (uniprotAccession: string) => void;
}

type InspectorTab = 'overview' | 'structure' | 'provenance';

function formatMissingRanges(missing: number[]): string {
  if (missing.length === 0) return 'None';
  const sorted = [...missing].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
  return ranges.slice(0, 10).join(', ') + (ranges.length > 10 ? ` (+${ranges.length - 10})` : '');
}

export function ProteinColorLegend({
  record,
  colorScheme,
}: {
  record: ProteinRecord;
  colorScheme: ProteinColorScheme;
}) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const items = useMemo(() => {
    switch (colorScheme) {
      case 'chain':
        return record.chains.map((c) => ({
          color: c.color,
          label: `Chain ${c.chainId} (${c.polymerType === 'polypeptide' ? `${c.sequenceLength} aa` : c.polymerType.toUpperCase()})`,
        }));
      case 'secondary_structure':
        return [
          { color: SECONDARY_COLORS.helix, label: isEn ? 'α-Helix' : 'Xoắn α' },
          { color: SECONDARY_COLORS.sheet, label: isEn ? 'β-Sheet / Strand' : 'Phiến β' },
          { color: SECONDARY_COLORS.turn, label: isEn ? 'β-Turn' : 'Vòng β-Turn' },
          { color: SECONDARY_COLORS.loop, label: isEn ? 'Loop / Coil' : 'Vòng cuộn' },
        ];
      case 'residue_chemistry':
        return [
          { color: CHEMISTRY_COLORS.hydrophobic, label: isEn ? 'Hydrophobic' : 'Kỵ nước' },
          { color: CHEMISTRY_COLORS.polar, label: isEn ? 'Polar Uncharged' : 'Phân cực không tích điện' },
          { color: CHEMISTRY_COLORS.positive, label: isEn ? 'Basic (+)' : 'Kiềm (+)' },
          { color: CHEMISTRY_COLORS.negative, label: isEn ? 'Acidic (-)' : 'Acid (-)' },
          { color: CHEMISTRY_COLORS.special, label: 'Gly / Pro / Cys' },
        ];
      case 'domain':
        return record.domains.map((d) => ({
          color: d.color,
          label: `${isEn ? d.nameEn : d.nameVi} (${d.chainId}:${d.startSeqId}–${d.endSeqId})`,
        }));
      case 'sequence_position':
        return [
          { color: '#3B82F6', label: 'N-terminus' },
          { color: '#22D3EE', label: '25%' },
          { color: '#10B981', label: '50%' },
          { color: '#F59E0B', label: '75%' },
          { color: '#F43F5E', label: 'C-terminus' },
        ];
      case 'confidence':
        return record.provenance.kind === 'predicted'
          ? [
              { color: '#0053D6', label: 'pLDDT > 90 (Very high)' },
              { color: '#65CBF3', label: '70–90 (Confident)' },
              { color: '#FFDB13', label: '50–70 (Low)' },
              { color: '#FF7D45', label: '< 50 (Very low / Disordered)' },
            ]
          : [
              { color: '#38BDF8', label: isEn ? 'Low B-factor (<30 Å² · Rigid)' : 'B-factor thấp (<30 Å² · Ổn định)' },
              { color: '#34D399', label: '30–50 Å²' },
              { color: '#F59E0B', label: '50–62 Å²' },
              { color: '#F43F5E', label: isEn ? 'High B-factor (>62 Å² · Flexible)' : 'B-factor cao (>62 Å² · Linh động)' },
            ];
    }
  }, [colorScheme, record, isEn]);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-slate-800 bg-[#040814] px-3 py-2 text-[11px]">
      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
        {isEn ? 'Color Legend:' : 'Chú giải màu:'}
      </span>
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-slate-200">
          <span className="h-2.5 w-2.5 rounded-xs shrink-0" style={{ backgroundColor: it.color }} />
          <span>{it.label}</span>
        </span>
      ))}
    </div>
  );
}

export function ProteinScientificInspector({
  record,
  colorScheme,
  selection,
  onNavigateBiologyLab,
  onLoadAlphaFoldForUniProt,
}: ProteinScientificInspectorProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const [tab, setTab] = useState<InspectorTab>('overview');

  const selectedResidue = useMemo(() => {
    if (!selection?.residueKey) return null;
    for (const ch of record.chains) {
      const hit = ch.residues.find((r) => r.key === selection.residueKey);
      if (hit) return hit;
    }
    return null;
  }, [record.chains, selection?.residueKey]);

  const selectedAtom = useMemo(() => {
    if (selection?.kind === 'atom' && selection.atomIndex !== undefined) {
      return record.atoms[selection.atomIndex] ?? null;
    }
    return null;
  }, [record.atoms, selection]);

  const secBreakdown = useMemo(() => {
    let helix = 0, sheet = 0, turn = 0, loop = 0, total = 0;
    for (const ch of record.chains) {
      if (ch.polymerType !== 'polypeptide') continue;
      for (const r of ch.residues) {
        total++;
        if (r.secondaryStructure === 'helix') helix++;
        else if (r.secondaryStructure === 'sheet') sheet++;
        else if (r.secondaryStructure === 'turn') turn++;
        else loop++;
      }
    }
    const pct = (n: number) => (total > 0 ? ((n / total) * 100).toFixed(1) : '0.0');
    return { helix, sheet, turn, loop, total, pct };
  }, [record.chains]);

  // AlphaFold pLDDT distribution across residues
  const plddtBuckets = useMemo(() => {
    if (record.provenance.kind !== 'predicted') return null;
    let veryHigh = 0, confident = 0, low = 0, veryLow = 0, total = 0;
    for (const ch of record.chains) {
      for (const r of ch.residues) {
        if (r.pLDDT === null) continue;
        total++;
        if (r.pLDDT >= 90) veryHigh++;
        else if (r.pLDDT >= 70) confident++;
        else if (r.pLDDT >= 50) low++;
        else veryLow++;
      }
    }
    return total > 0 ? { veryHigh, confident, low, veryLow, total } : null;
  }, [record.chains, record.provenance.kind]);

  const paeMatrix = record.provenance.paeMatrixSample;

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 text-xs">
      {/* Header + Provenance Classification Tag (Text Only, No Pill) */}
      <div className="border-b border-slate-800 pb-2.5">
        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
          <span
            className={
              record.provenance.kind === 'experimental' ? 'text-emerald-400' : 'text-cyan-300'
            }
          >
            {record.provenance.kind === 'experimental'
              ? isEn
                ? 'Experimental Structure'
                : 'Cấu trúc Thực nghiệm'
              : isEn
                ? 'Predicted Structure (AlphaFold)'
                : 'Cấu trúc Dự đoán (AlphaFold)'}
          </span>
          <span className="text-slate-400">
            {record.pdbId ? `PDB ${record.pdbId}` : record.structureModelId}
          </span>
        </div>

        <h2 className="mt-1 text-sm font-semibold text-slate-50 leading-snug">
          {isEn ? record.nameEn : record.nameVi}
        </h2>
        <div className="mt-0.5 text-[11px] italic text-slate-400">{record.organism}</div>
      </div>

      {/* Sub-tabs: Overview / Structural Details / Experimental vs Predicted */}
      <div className="grid grid-cols-3 gap-1">
        {(
          [
            ['overview', isEn ? 'Overview' : 'Tổng quan'],
            ['structure', isEn ? 'Structure' : 'Chi tiết Bậc 1–4'],
            [
              'provenance',
              record.provenance.kind === 'experimental'
                ? isEn
                  ? 'Experimental'
                  : 'Thực nghiệm'
                : isEn
                  ? 'Predicted'
                  : 'Dự đoán AI',
            ],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
              tab === id
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Selected Residue / Atom Live Card */}
      {(selectedResidue || selectedAtom || selection?.kind === 'ligand') && (
        <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-2.5 text-[11px]">
          <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            {isEn ? 'Active Selection' : 'Đang chọn'}
          </div>
          {selectedAtom ? (
            <div className="mt-1 space-y-0.5 font-mono text-slate-100">
              <div>
                {selectedAtom.resName3} {selectedAtom.authSeqId} · Atom {selectedAtom.atomName} (
                {selectedAtom.element}) · Chain {selectedAtom.chainId}
              </div>
              <div className="text-[10.5px] text-slate-300 tabular-nums">
                Coord: ({selectedAtom.x.toFixed(2)}, {selectedAtom.y.toFixed(2)},{' '}
                {selectedAtom.z.toFixed(2)}) Å · Occ {selectedAtom.occupancy.toFixed(2)}
                {selectedAtom.pLDDT !== null
                  ? ` · pLDDT ${selectedAtom.pLDDT.toFixed(1)}`
                  : selectedAtom.bFactor !== null
                    ? ` · B-factor ${selectedAtom.bFactor.toFixed(1)} Å²`
                    : ''}
              </div>
            </div>
          ) : selectedResidue ? (
            <div className="mt-1 space-y-0.5 text-slate-100">
              <div className="font-mono font-semibold">
                {selectedResidue.code3} ({selectedResidue.code1}) #{selectedResidue.authSeqId} · Chain{' '}
                {selectedResidue.chainId}
              </div>
              <div className="text-[10.5px] text-slate-300">
                {isEn ? selectedResidue.nameEn : selectedResidue.nameVi} ·{' '}
                {selectedResidue.chemicalClass} (KD {selectedResidue.hydrophobicity.toFixed(1)}) ·{' '}
                {selectedResidue.secondaryStructure.toUpperCase()}
              </div>
              <div className="font-mono text-[10px] text-cyan-200 tabular-nums">
                {selectedResidue.pLDDT !== null
                  ? `AlphaFold pLDDT: ${selectedResidue.pLDDT.toFixed(1)}`
                  : selectedResidue.bFactorMean !== null
                    ? `Mean B-factor: ${selectedResidue.bFactorMean.toFixed(1)} Å²`
                    : 'No confidence/B-factor value'}
              </div>
            </div>
          ) : (
            <div className="mt-1 font-mono text-amber-200">{selection?.label}</div>
          )}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          <dl className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
              <dt className="text-[10px] text-slate-400">
                {isEn ? 'Sequence Length' : 'Tổng chiều dài'}
              </dt>
              <dd className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-emerald-300">
                {record.totalSequenceLength} {isEn ? 'residues' : 'gốc'}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
              <dt className="text-[10px] text-slate-400">{isEn ? 'Chains' : 'Số chuỗi'}</dt>
              <dd className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-100">
                {record.chains.length} ({record.hasQuaternaryStructure ? 'Multimer' : 'Monomer'})
              </dd>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
              <dt className="text-[10px] text-slate-400">UniProt</dt>
              <dd className="mt-0.5 font-mono text-xs text-cyan-300">
                {record.uniprotAccession || '—'}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
              <dt className="text-[10px] text-slate-400">
                {isEn ? 'Model / PDB ID' : 'Mã PDB / Mô hình'}
              </dt>
              <dd className="mt-0.5 font-mono text-xs text-slate-100">{record.structureModelId}</dd>
            </div>
          </dl>

          <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              {isEn ? 'Structural Class' : 'Phân loại Cấu trúc'}
            </div>
            <div className="text-slate-100">
              {isEn ? record.structuralClassEn : record.structuralClassVi}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {isEn ? record.foldingSummaryEn : record.foldingSummaryVi}
            </p>
          </div>

          {record.alternativeNames.length > 0 && (
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                {isEn ? 'Alternative Names' : 'Tên gọi khác'}
              </div>
              <div className="mt-1 text-[11px] text-slate-300">
                {record.alternativeNames.join(' · ')}
              </div>
            </div>
          )}

          {record.uniprotAccession &&
            record.provenance.kind === 'experimental' &&
            onLoadAlphaFoldForUniProt && (
              <button
                type="button"
                onClick={() => onLoadAlphaFoldForUniProt(record.uniprotAccession!)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/12 px-3 py-2 text-[11px] font-medium text-cyan-100 hover:bg-cyan-500/20"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                <span>
                  {isEn
                    ? `Compare with AlphaFold DB (${record.uniprotAccession})`
                    : `So sánh với Mô hình AlphaFold (${record.uniprotAccession})`}
                </span>
              </button>
            )}

          {record.biologyLabLinks.length > 0 && onNavigateBiologyLab && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-2.5 space-y-1.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                {isEn ? 'Biology Lab Context Links' : 'Liên kết Bối cảnh Biology Lab'}
              </div>
              {record.biologyLabLinks.map((lnk) => (
                <button
                  key={`${lnk.system}-${lnk.tab}`}
                  type="button"
                  onClick={() => onNavigateBiologyLab(lnk)}
                  className="flex w-full items-center justify-between gap-2 rounded border border-emerald-500/35 bg-[#040814] px-2.5 py-1.5 text-left text-[11px] text-emerald-200 hover:border-emerald-400"
                >
                  <div>
                    <div className="font-medium">{isEn ? lnk.labelEn : lnk.labelVi}</div>
                    <div className="text-[10px] text-slate-400">
                      {isEn ? lnk.noteEn : lnk.noteVi}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STRUCTURAL DETAILS */}
      {tab === 'structure' && (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate-400">
              <span>{isEn ? 'Secondary Structure Composition' : 'Tỷ lệ Cấu trúc Bậc 2'}</span>
              <span>{secBreakdown.total} aa</span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded bg-slate-900">
              <div
                style={{
                  width: `${secBreakdown.pct(secBreakdown.helix)}%`,
                  backgroundColor: SECONDARY_COLORS.helix,
                }}
              />
              <div
                style={{
                  width: `${secBreakdown.pct(secBreakdown.sheet)}%`,
                  backgroundColor: SECONDARY_COLORS.sheet,
                }}
              />
              <div
                style={{
                  width: `${secBreakdown.pct(secBreakdown.turn)}%`,
                  backgroundColor: SECONDARY_COLORS.turn,
                }}
              />
              <div
                style={{
                  width: `${secBreakdown.pct(secBreakdown.loop)}%`,
                  backgroundColor: SECONDARY_COLORS.loop,
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-1 font-mono text-[10.5px] text-slate-300 tabular-nums">
              <span>α-Helix: {secBreakdown.pct(secBreakdown.helix)}%</span>
              <span>β-Sheet: {secBreakdown.pct(secBreakdown.sheet)}%</span>
              <span>β-Turn: {secBreakdown.pct(secBreakdown.turn)}%</span>
              <span>Loop: {secBreakdown.pct(secBreakdown.loop)}%</span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              {isEn ? 'Chain Organization' : 'Tổ chức các Chuỗi'} ({record.chains.length})
            </div>
            {record.chains.map((c) => (
              <div
                key={c.chainId}
                className="flex items-center justify-between gap-2 border-b border-slate-800/70 pb-1 last:border-0 last:pb-0 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-slate-100">
                    Chain {c.chainId} · {c.polymerType}
                  </div>
                  <div className="truncate text-[10px] text-slate-400">{c.moleculeName}</div>
                </div>
                <div className="font-mono text-[10px] text-right tabular-nums text-emerald-300 shrink-0">
                  {c.modeledCount}/{c.sequenceLength} ({c.coveragePercent.toFixed(0)}%)
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              {isEn ? 'Structural Components' : 'Thành phần Cấu trúc'}
            </div>
            <div className="font-mono text-[10.5px] text-slate-300 tabular-nums">
              Atoms: {record.atoms.length.toLocaleString()} · Domains: {record.domains.length} ·
              S–S Bonds: {record.disulfideBonds.length} · Ligands: {record.ligands.length}
            </div>
            {record.ligands.length > 0 && (
              <div className="pt-1 text-[10.5px] text-amber-200">
                {record.ligands.map((l) => `${l.compId} (${l.chainId}:${l.authSeqId})`).join(', ')}
              </div>
            )}
          </div>

          <ProteinColorLegend record={record} colorScheme={colorScheme} />
        </div>
      )}

      {/* TAB 3: EXPERIMENTAL VS PREDICTED PROVENANCE */}
      {tab === 'provenance' && (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {record.provenance.isCachedFallback && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[10.5px] text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>
                {isEn
                  ? `Showing cached snapshot (${Math.round((record.provenance.cacheAgeSeconds ?? 0) / 60)} min old) because live remote API was unavailable.`
                  : `Đang hiển thị bản lưu cache (${Math.round((record.provenance.cacheAgeSeconds ?? 0) / 60)} phút trước) do máy chủ gốc tạm thời không phản hồi.`}
              </span>
            </div>
          )}

          {record.provenance.kind === 'experimental' ? (
            <div className="space-y-2">
              <dl className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
                  <dt className="text-[10px] text-slate-400">PDB ID</dt>
                  <dd className="mt-0.5 font-mono text-xs text-emerald-300">
                    {record.pdbId || record.structureModelId}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
                  <dt className="text-[10px] text-slate-400">
                    {isEn ? 'Resolution' : 'Độ phân giải'}
                  </dt>
                  <dd className="mt-0.5 font-mono text-xs text-slate-100 tabular-nums">
                    {record.provenance.resolutionAngstrom
                      ? `${record.provenance.resolutionAngstrom} Å`
                      : 'NMR / N/A'}
                  </dd>
                </div>
              </dl>

              <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  {isEn ? 'Experimental Method' : 'Phương pháp Thực nghiệm'}
                </div>
                <div className="text-slate-100">
                  {record.provenance.experimentalMethod || 'Experimental Coordinate Record'}
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  {isEn ? 'Source:' : 'Nguồn:'} {record.provenance.dataSource} · Retrieved{' '}
                  {record.provenance.retrievedAt.slice(0, 10)}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  {isEn ? 'Missing Regions' : 'Vùng thiếu Tọa độ (Missing Regions)'}
                </div>
                {record.chains.map((c) => (
                  <div key={c.chainId} className="font-mono text-[10.5px] text-slate-300">
                    Chain {c.chainId}: {formatMissingRanges(c.missingResidues)}
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#040814] p-2 text-[10.5px] text-slate-400 leading-relaxed">
                {isEn
                  ? 'Experimental B-factors measure atomic thermal displacement / disorder in the crystal or cryo-EM map — they are physically distinct from AlphaFold pLDDT confidence scores.'
                  : 'Hệ số B-factor thực nghiệm đo độ dao động nhiệt / bất ổn định nguyên tử — hoàn toàn khác về bản chất với điểm tin cậy dự đoán AlphaFold pLDDT.'}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-start gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-2 text-[10.5px] text-cyan-100 leading-relaxed">
                <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0 text-cyan-300" />
                <span>
                  {isEn
                    ? 'Predicted Structure Warning: AlphaFold models are computational predictions, not experimental coordinates. High local pLDDT does not prove inter-chain orientation or ligand binding.'
                    : 'Lưu ý Khoa học: Đây là cấu trúc dự đoán tính toán từ AlphaFold, không phải cấu trúc thực nghiệm. Điểm pLDDT cao cục bộ không chứng minh vị trí tương đối giữa nhiều chuỗi hay mặt gắn phối tử là chính xác.'}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
                  <dt className="text-[10px] text-slate-400">AlphaFold Model</dt>
                  <dd className="mt-0.5 font-mono text-[11px] text-cyan-300 truncate">
                    {record.structureModelId}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#040814] p-2">
                  <dt className="text-[10px] text-slate-400">Mean pLDDT</dt>
                  <dd className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-emerald-300">
                    {record.provenance.meanPLDDT !== null && record.provenance.meanPLDDT !== undefined
                      ? record.provenance.meanPLDDT.toFixed(1)
                      : '—'}
                  </dd>
                </div>
              </dl>

              {plddtBuckets && (
                <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Per-Residue pLDDT Distribution
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded bg-slate-900">
                    <div
                      style={{
                        width: `${(plddtBuckets.veryHigh / plddtBuckets.total) * 100}%`,
                        backgroundColor: '#0053D6',
                      }}
                    />
                    <div
                      style={{
                        width: `${(plddtBuckets.confident / plddtBuckets.total) * 100}%`,
                        backgroundColor: '#65CBF3',
                      }}
                    />
                    <div
                      style={{
                        width: `${(plddtBuckets.low / plddtBuckets.total) * 100}%`,
                        backgroundColor: '#FFDB13',
                      }}
                    />
                    <div
                      style={{
                        width: `${(plddtBuckets.veryLow / plddtBuckets.total) * 100}%`,
                        backgroundColor: '#FF7D45',
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1 font-mono text-[10px] text-slate-300 tabular-nums">
                    <span>&gt;90 Very high: {plddtBuckets.veryHigh} aa</span>
                    <span>70–90 Confident: {plddtBuckets.confident} aa</span>
                    <span>50–70 Low: {plddtBuckets.low} aa</span>
                    <span>&lt;50 Disordered: {plddtBuckets.veryLow} aa</span>
                  </div>
                </div>
              )}

              {paeMatrix && paeMatrix.length > 0 && (
                <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    <span>PAE Matrix (Expected Position Error Å)</span>
                    <span>0 → 30 Å</span>
                  </div>
                  <svg
                    viewBox={`0 0 ${paeMatrix.length} ${paeMatrix.length}`}
                    className="h-32 w-32 rounded border border-slate-800"
                  >
                    {paeMatrix.map((row, rIdx) =>
                      row.map((val, cIdx) => {
                        const norm = Math.min(1, Math.max(0, val / 30));
                        const g = Math.round(210 * (1 - norm));
                        const b = Math.round(130 * (1 - norm));
                        const r = Math.round(12 + 230 * norm * 0.2);
                        return (
                          <rect
                            key={`${rIdx}-${cIdx}`}
                            x={cIdx}
                            y={rIdx}
                            width={1}
                            height={1}
                            fill={`rgb(${r},${g},${b})`}
                          />
                        );
                      })
                    )}
                  </svg>
                </div>
              )}

              {record.provenance.disorderedRegions && record.provenance.disorderedRegions.length > 0 && (
                <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                    {isEn ? 'Uncertain / Disordered Regions (pLDDT < 50)' : 'Vùng Kém tin cậy / Vô định hình (pLDDT < 50)'}
                  </div>
                  <div className="font-mono text-[10.5px] text-slate-300">
                    {record.provenance.disorderedRegions
                      .map((r) => `${r.chainId}:${r.startSeqId}–${r.endSeqId}`)
                      .join(', ')}
                  </div>
                </div>
              )}
            </div>
          )}

          {record.provenance.references.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {record.provenance.references.map((ref) => (
                <a
                  key={ref.url}
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[10.5px] text-emerald-300 hover:underline"
                >
                  <span>{ref.label}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
