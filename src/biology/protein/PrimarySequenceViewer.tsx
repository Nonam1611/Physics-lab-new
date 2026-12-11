import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Focus, Layers } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import { SECONDARY_COLORS } from './aminoAcidMeta';
import { resolveResidueColorHex } from './proteinGeometryBuilders';
import type {
  AssemblyViewMode,
  ProteinColorScheme,
  ProteinRecord,
  ProteinRepresentation,
  ProteinSelectionTarget,
  SecondaryStructureKind,
} from './proteinTypes';

export type StructuralLevelTab = 'primary' | 'secondary' | 'tertiary' | 'quaternary';

interface PrimarySequenceViewerProps {
  record: ProteinRecord;
  colorScheme: ProteinColorScheme;
  representation: ProteinRepresentation;
  assemblyMode: AssemblyViewMode;
  explodeAmount: number;
  showDisulfides: boolean;
  highlightHydrophobic: boolean;
  highlightInterfaces: boolean;
  selection: ProteinSelectionTarget | null;
  isolatedNodeId: string | null;
  onSelectTarget: (target: ProteinSelectionTarget) => void;
  onFocusSelection: (target: ProteinSelectionTarget) => void;
  onToggleIsolate: (nodeId: string) => void;
  onChangeAssemblyMode: (mode: AssemblyViewMode) => void;
  onChangeExplodeAmount: (val: number) => void;
  onToggleDisulfides: (val: boolean) => void;
  onToggleHydrophobic: (val: boolean) => void;
  onToggleInterfaces: (val: boolean) => void;
  onChangeRepresentation: (rep: ProteinRepresentation) => void;
  onChangeColorScheme: (scheme: ProteinColorScheme) => void;
}

const SEC_SHORT: Record<SecondaryStructureKind, string> = {
  helix: 'H',
  sheet: 'E',
  turn: 'T',
  loop: '-',
};

export function PrimarySequenceViewer({
  record,
  colorScheme,
  representation,
  assemblyMode,
  explodeAmount,
  showDisulfides,
  highlightHydrophobic,
  highlightInterfaces,
  selection,
  isolatedNodeId,
  onSelectTarget,
  onFocusSelection,
  onToggleIsolate,
  onChangeAssemblyMode,
  onChangeExplodeAmount,
  onToggleDisulfides,
  onToggleHydrophobic,
  onToggleInterfaces,
  onChangeRepresentation,
  onChangeColorScheme,
}: PrimarySequenceViewerProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [levelTab, setLevelTab] = useState<StructuralLevelTab>('primary');
  const [codeFormat, setCodeFormat] = useState<'1' | '3'>('1');
  const [activeChainId, setActiveChainId] = useState<string>(record.chains[0]?.chainId || 'A');
  const [secFilter, setSecFilter] = useState<'all' | SecondaryStructureKind>('all');

  const residueRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Sync activeChainId when record or 3D selection changes
  useEffect(() => {
    if (!record.chains.some((c) => c.chainId === activeChainId)) {
      setActiveChainId(record.chains[0]?.chainId || 'A');
    }
  }, [record, activeChainId]);

  useEffect(() => {
    if (selection?.chainId && record.chains.some((c) => c.chainId === selection.chainId)) {
      setActiveChainId(selection.chainId);
    }
    if (selection?.kind === 'residue' && selection.residueKey) {
      const el = residueRefs.current[selection.residueKey];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  }, [selection, record.chains]);

  const activeChain = useMemo(
    () => record.chains.find((c) => c.chainId === activeChainId) ?? record.chains[0],
    [record.chains, activeChainId]
  );

  const secondaryCounts = useMemo(() => {
    const counts = { helix: 0, sheet: 0, turn: 0, loop: 0 };
    if (!activeChain || activeChain.polymerType !== 'polypeptide') return counts;
    for (const r of activeChain.residues) {
      counts[r.secondaryStructure]++;
    }
    return counts;
  }, [activeChain]);

  const chainSecondaryRegions = useMemo(
    () =>
      record.secondaryRegions.filter(
        (s) =>
          (!activeChain || s.chainId === activeChain.chainId) &&
          (secFilter === 'all' || s.kind === secFilter)
      ),
    [record.secondaryRegions, activeChain, secFilter]
  );

  const chainDomains = useMemo(
    () => record.domains.filter((d) => !activeChain || d.chainId === activeChain.chainId),
    [record.domains, activeChain]
  );

  const assignmentMethodLabel = useMemo(() => {
    const methods = new Set(record.secondaryRegions.map((s) => s.assignedBy));
    if (methods.has('experimental_annotation')) {
      return isEn
        ? 'Source: Experimental PDB/mmCIF HELIX & SHEET records'
        : 'Nguồn: Chú giải thực nghiệm HELIX & SHEET từ PDB/mmCIF';
    }
    if (methods.has('model_annotation')) {
      return isEn
        ? 'Source: AlphaFold Model secondary annotations'
        : 'Nguồn: Chú giải cấu trúc bậc 2 từ mô hình AlphaFold';
    }
    return isEn
      ? 'Source: Cα geometric backbone estimate (no explicit PDB HELIX/SHEET record)'
      : 'Nguồn: Ước lượng hình học khung Cα (tệp gốc không ghi HELIX/SHEET tường minh)';
  }, [record.secondaryRegions, isEn]);

  const polypeptideChains = useMemo(
    () => record.chains.filter((c) => c.polymerType === 'polypeptide'),
    [record.chains]
  );

  const isMonomericAssembly =
    polypeptideChains.length <= 1 &&
    (record.biologicalAssemblies[0]?.oligomericCount ?? 1) <= 1 &&
    !record.hasQuaternaryStructure;

  const hydroCounts = useMemo(() => {
    if (!activeChain) return { hydrophobic: 0, polar: 0, charged: 0, special: 0 };
    let hydrophobic = 0, polar = 0, charged = 0, special = 0;
    for (const r of activeChain.residues) {
      if (r.chemicalClass === 'hydrophobic') hydrophobic++;
      else if (r.chemicalClass === 'polar') polar++;
      else if (r.chemicalClass === 'positive' || r.chemicalClass === 'negative') charged++;
      else special++;
    }
    return { hydrophobic, polar, charged, special };
  }, [activeChain]);

  return (
    <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 space-y-3">
      {/* Four Structural Levels Switcher + Chain Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['primary', isEn ? '1° Primary Sequence' : 'Bậc 1 · Trình tự'],
              ['secondary', isEn ? '2° Secondary (α/β)' : 'Bậc 2 · α-Helix & β-Sheet'],
              ['tertiary', isEn ? '3° Tertiary & Domains' : 'Bậc 3 · Miền & Cuộn gấp'],
              ['quaternary', isEn ? '4° Quaternary Assembly' : 'Bậc 4 · Tiểu đơn vị'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLevelTab(id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                levelTab === id
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Chain Switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {isEn ? 'Chain:' : 'Chuỗi:'}
          </span>
          {record.chains.map((ch) => {
            const active = activeChain?.chainId === ch.chainId;
            return (
              <button
                key={ch.chainId}
                type="button"
                onClick={() => {
                  setActiveChainId(ch.chainId);
                  onSelectTarget({
                    kind: 'chain',
                    chainId: ch.chainId,
                    label: `Chain ${ch.chainId} (${ch.polymerType})`,
                  });
                }}
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-slate-600'
                }`}
              >
                <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: ch.color }} />
                <span>{ch.chainId}</span>
                {ch.polymerType !== 'polypeptide' && (
                  <span className="text-[9.5px] text-sky-300">{ch.polymerType.toUpperCase()}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* LEVEL 1: PRIMARY STRUCTURE SEQUENCE VIEWER */}
      {levelTab === 'primary' && activeChain && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2 text-slate-300">
              <span className="font-mono font-semibold text-emerald-300">
                Chain {activeChain.chainId}
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono tabular-nums">
                {activeChain.sequenceLength} {isEn ? 'residues' : 'gốc'} ·{' '}
                {activeChain.coveragePercent.toFixed(0)}% {isEn ? 'modeled' : 'có tọa độ'}
              </span>
              {activeChain.missingResidues.length > 0 && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="font-mono text-amber-300 tabular-nums">
                    {activeChain.missingResidues.length} {isEn ? 'missing coords' : 'thiếu tọa độ'}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCodeFormat('1')}
                className={`rounded border px-2 py-0.5 font-mono text-[10.5px] ${
                  codeFormat === '1'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-400'
                }`}
              >
                1-Letter (M, V, L)
              </button>
              <button
                type="button"
                onClick={() => setCodeFormat('3')}
                className={`rounded border px-2 py-0.5 font-mono text-[10.5px] ${
                  codeFormat === '3'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-800 bg-[#040814] text-slate-400'
                }`}
              >
                3-Letter (MET, VAL)
              </button>
            </div>
          </div>

          <div className="max-h-[146px] overflow-x-auto overflow-y-auto rounded-lg border border-slate-800 bg-[#040814] p-2">
            <div className="flex flex-wrap gap-1">
              {activeChain.residues.map((res, idx) => {
                const isSelected =
                  (selection?.kind === 'residue' || selection?.kind === 'atom') &&
                  selection.residueKey === res.key;
                const isSecMatch =
                  selection?.kind === 'secondary' &&
                  selection.secondaryRegionId === res.secondaryRegionId;
                const isDomMatch =
                  selection?.kind === 'domain' && selection.domainId === res.domainId;
                const hex = resolveResidueColorHex(res, activeChain, idx, record, colorScheme);
                const showNumberTick = idx === 0 || (res.authSeqId % 10 === 0) || isSelected;

                return (
                  <button
                    key={res.key}
                    ref={(el) => {
                      residueRefs.current[res.key] = el;
                    }}
                    type="button"
                    disabled={res.isMissing}
                    onClick={() => {
                      const target: ProteinSelectionTarget = {
                        kind: 'residue',
                        chainId: activeChain.chainId,
                        domainId: res.domainId ?? undefined,
                        secondaryRegionId: res.secondaryRegionId ?? undefined,
                        residueKey: res.key,
                        label: `${res.code3} ${res.authSeqId} (Chain ${activeChain.chainId})`,
                      };
                      onSelectTarget(target);
                    }}
                    onDoubleClick={() => {
                      if (res.isMissing) return;
                      onFocusSelection({
                        kind: 'residue',
                        chainId: activeChain.chainId,
                        residueKey: res.key,
                        label: `${res.code3} ${res.authSeqId}`,
                      });
                    }}
                    title={`${res.code3} ${res.authSeqId} (${isEn ? res.nameEn : res.nameVi}) · ${res.secondaryStructure.toUpperCase()}${res.isMissing ? ' · Missing coordinates' : ''}`}
                    className={`flex flex-col items-center rounded border px-1 py-0.5 font-mono transition-colors ${
                      res.isMissing
                        ? 'cursor-not-allowed border-dashed border-slate-700/80 bg-slate-900/50 text-slate-500 opacity-65'
                        : isSelected
                          ? 'border-cyan-300 bg-cyan-500/25 text-white ring-1 ring-cyan-400'
                          : isSecMatch || isDomMatch
                            ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100'
                            : 'border-slate-800/90 bg-[#0A1224] text-slate-200 hover:border-emerald-500/50'
                    }`}
                  >
                    <span className="text-[8.5px] leading-none tabular-nums text-slate-500 h-2.5">
                      {showNumberTick ? res.authSeqId : ''}
                    </span>
                    <span
                      className="mt-0.5 text-[11px] font-semibold leading-tight"
                      style={{ color: res.isMissing ? '#64748B' : hex }}
                    >
                      {codeFormat === '1' ? res.code1 : res.code3}
                    </span>
                    <span
                      className="mt-0.5 text-[8px] leading-none"
                      style={{
                        color:
                          activeChain.polymerType === 'polypeptide'
                            ? SECONDARY_COLORS[res.secondaryStructure]
                            : '#38BDF8',
                      }}
                    >
                      {activeChain.polymerType === 'polypeptide' ? SEC_SHORT[res.secondaryStructure] : 'NT'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400">
            <span>
              {isEn
                ? 'Click any residue to sync highlight in 3D · Double-click to zoom camera to residue.'
                : 'Nhấn amino acid để đồng bộ sáng trên mô hình 3D · Nhấn đúp để phóng to camera tới vị trí đó.'}
            </span>
            <span className="font-mono text-slate-300">
              H = α-Helix · E = β-Strand · T = Turn · - = Loop
            </span>
          </div>
        </div>
      )}

      {/* LEVEL 2: SECONDARY STRUCTURE EXPLORATION */}
      {levelTab === 'secondary' && (
        <div className="space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] text-amber-200/90 font-mono">{assignmentMethodLabel}</div>
            <button
              type="button"
              onClick={() => onChangeColorScheme('secondary_structure')}
              className={`rounded border px-2 py-0.5 text-[10.5px] font-medium ${
                colorScheme === 'secondary_structure'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-slate-700 bg-[#040814] text-slate-300 hover:border-emerald-400'
              }`}
            >
              {isEn ? 'Apply 2° Color Scheme' : 'Tô màu theo Bậc 2'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ['helix', isEn ? 'α-Helices' : 'Xoắn α (Helix)', secondaryCounts.helix],
                ['sheet', isEn ? 'β-Strands / Sheets' : 'Phiến β (Sheet)', secondaryCounts.sheet],
                ['turn', isEn ? 'β-Turns' : 'Vòng gấp β-Turn', secondaryCounts.turn],
                ['loop', isEn ? 'Loops / Coil' : 'Vòng cuộn (Loop)', secondaryCounts.loop],
              ] as const
            ).map(([kind, label, cnt]) => {
              const active = secFilter === kind;
              const pct =
                activeChain && activeChain.sequenceLength > 0
                  ? Math.round((cnt / activeChain.sequenceLength) * 100)
                  : 0;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setSecFilter(active ? 'all' : kind)}
                  className={`rounded-lg border p-2 text-left transition-colors ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/15'
                      : 'border-slate-800 bg-[#040814] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: SECONDARY_COLORS[kind] }}
                    />
                    <span>{label}</span>
                  </div>
                  <div className="mt-1 font-mono text-xs tabular-nums text-slate-100">
                    {cnt} aa ({pct}%)
                  </div>
                </button>
              );
            })}
          </div>

          <div className="max-h-[115px] overflow-y-auto flex flex-wrap gap-1.5 rounded-lg border border-slate-800 bg-[#040814] p-2">
            {chainSecondaryRegions.length === 0 ? (
              <span className="text-[11px] text-slate-500">
                {isEn
                  ? 'No secondary segments match this filter for the selected chain.'
                  : 'Không có phân đoạn cấu trúc bậc 2 khớp bộ lọc ở chuỗi này.'}
              </span>
            ) : (
              chainSecondaryRegions.map((reg) => {
                const selected =
                  selection?.kind === 'secondary' && selection.secondaryRegionId === reg.id;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => {
                      const target: ProteinSelectionTarget = {
                        kind: 'secondary',
                        chainId: reg.chainId,
                        secondaryRegionId: reg.id,
                        label: `${reg.label} (${reg.chainId}:${reg.startSeqId}–${reg.endSeqId})`,
                      };
                      onSelectTarget(target);
                      onFocusSelection(target);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[10.5px] transition-colors ${
                      selected
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-500/50'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-xs"
                      style={{ backgroundColor: SECONDARY_COLORS[reg.kind] }}
                    />
                    <span>{reg.label}</span>
                    <span className="text-slate-500">
                      {reg.chainId}:{reg.startSeqId}–{reg.endSeqId}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* LEVEL 3: TERTIARY STRUCTURE & DOMAINS */}
      {levelTab === 'tertiary' && (
        <div className="space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] text-slate-300">
              {isEn ? record.foldingSummaryEn : record.foldingSummaryVi}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleHydrophobic(!highlightHydrophobic)}
                className={`rounded border px-2 py-1 text-[10.5px] font-medium ${
                  highlightHydrophobic
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-slate-700 bg-[#040814] text-slate-300 hover:border-amber-400/60'
                }`}
              >
                {isEn ? 'Hydrophobic Core' : 'Lõi Kỵ nước'} ({hydroCounts.hydrophobic} aa)
              </button>
              <button
                type="button"
                onClick={() => onToggleDisulfides(!showDisulfides)}
                className={`rounded border px-2 py-1 text-[10.5px] font-medium ${
                  showDisulfides
                    ? 'border-yellow-400 bg-yellow-500/15 text-yellow-100'
                    : 'border-slate-700 bg-[#040814] text-slate-300'
                }`}
              >
                {isEn ? 'Disulfide S–S' : 'Cầu Disulfide S–S'} ({record.disulfideBonds.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeRepresentation(representation === 'surface' ? 'cartoon' : 'surface')
                }
                className={`rounded border px-2 py-1 text-[10.5px] font-medium ${
                  representation === 'surface'
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700 bg-[#040814] text-slate-300'
                }`}
              >
                {isEn ? 'Molecular Surface' : 'Bề mặt Phân tử'}
              </button>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {chainDomains.map((dom) => {
              const iso = isolatedNodeId === `domain:${dom.id}`;
              const sel = selection?.kind === 'domain' && selection.domainId === dom.id;
              return (
                <div
                  key={dom.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border p-2 ${
                    sel ? 'border-cyan-400 bg-cyan-500/10' : 'border-slate-800 bg-[#040814]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const t: ProteinSelectionTarget = {
                        kind: 'domain',
                        chainId: dom.chainId,
                        domainId: dom.id,
                        label: isEn ? dom.nameEn : dom.nameVi,
                      };
                      onSelectTarget(t);
                      onFocusSelection(t);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5 font-medium text-slate-100 truncate">
                      <span className="h-2.5 w-2.5 rounded-xs shrink-0" style={{ backgroundColor: dom.color }} />
                      <span className="truncate">{isEn ? dom.nameEn : dom.nameVi}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                      Chain {dom.chainId} · {dom.startSeqId}–{dom.endSeqId} · {dom.source}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleIsolate(`domain:${dom.id}`)}
                    className={`rounded border px-2 py-1 font-mono text-[10px] shrink-0 ${
                      iso
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-slate-700 bg-[#0A1224] text-slate-300 hover:border-emerald-400'
                    }`}
                  >
                    {iso ? (isEn ? 'Isolated' : 'Đang cô lập') : isEn ? 'Isolate' : 'Cô lập'}
                  </button>
                </div>
              );
            })}
          </div>

          {record.disulfideBonds.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-[10.5px] font-mono">
              {record.disulfideBonds.map((d) => (
                <span
                  key={d.id}
                  className="rounded border border-yellow-500/35 bg-yellow-500/10 px-2 py-0.5 text-yellow-200"
                >
                  S–S: {d.chainA}:{d.authSeqIdA} ↔ {d.chainB}:{d.authSeqIdB} ({d.distanceAngstrom} Å ·{' '}
                  {d.kind === 'inter_chain' ? 'inter-chain' : 'intra-chain'})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* LEVEL 4: QUATERNARY STRUCTURE */}
      {levelTab === 'quaternary' && (
        <div className="space-y-2.5 text-xs">
          {isMonomericAssembly ? (
            <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 text-slate-300">
              <div className="font-semibold text-emerald-200">
                {isEn
                  ? 'Monomeric Tertiary Structure — No Quaternary Assembly'
                  : 'Cấu trúc Bậc 3 Đơn phân (Monomer) — Không có cấu trúc Bậc 4'}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {isEn
                  ? 'This protein functions as a single polypeptide chain. Quaternary structure applies only to complexes assembled from multiple polypeptide subunits.'
                  : 'Protein này hoạt động dưới dạng một chuỗi polypeptide duy nhất. Cấu trúc bậc 4 chỉ tồn tại khi hai hay nhiều tiểu đơn vị liên kết thành phức hợp.'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeAssemblyMode('biological_assembly')}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                      assemblyMode === 'biological_assembly'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-slate-800 bg-[#040814] text-slate-300'
                    }`}
                  >
                    {isEn ? 'Biological Assembly' : 'Tổ hợp Sinh học (Assembly)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeAssemblyMode('asymmetric_unit')}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                      assemblyMode === 'asymmetric_unit'
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-800 bg-[#040814] text-slate-300'
                    }`}
                  >
                    {isEn ? 'Asymmetric Unit' : 'Đơn vị Bất đối xứng (ASU)'}
                  </button>

                  {record.chains.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onToggleInterfaces(!highlightInterfaces)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                        highlightInterfaces
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                          : 'border-slate-800 bg-[#040814] text-slate-300'
                      }`}
                    >
                      <Layers className="h-3 w-3" />
                      <span>{isEn ? 'Subunit Interfaces (<6 Å)' : 'Vùng tiếp xúc (<6 Å)'}</span>
                    </button>
                  )}
                </div>

                {record.chains.length > 1 && (
                  <label className="flex items-center gap-2 text-[11px] text-slate-300">
                    <span>{isEn ? 'Exploded Assembly:' : 'Tách tiểu đơn vị:'}</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={explodeAmount}
                      onChange={(e) => onChangeExplodeAmount(Number(e.target.value))}
                      className="w-28 accent-emerald-500"
                    />
                    <span className="font-mono tabular-nums text-emerald-300 w-9 text-right">
                      {Math.round(explodeAmount * 100)}%
                    </span>
                  </label>
                )}
              </div>

              <div className="grid gap-1.5 sm:grid-cols-2 md:grid-cols-4">
                {record.chains.map((ch) => {
                  const iso = isolatedNodeId === `chain:${ch.chainId}`;
                  const sel = selection?.kind === 'chain' && selection.chainId === ch.chainId;
                  return (
                    <div
                      key={ch.chainId}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 ${
                        sel ? 'border-cyan-400 bg-cyan-500/12' : 'border-slate-800 bg-[#040814]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const t: ProteinSelectionTarget = {
                            kind: 'chain',
                            chainId: ch.chainId,
                            label: `Chain ${ch.chainId}`,
                          };
                          onSelectTarget(t);
                          onFocusSelection(t);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-100">
                          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: ch.color }} />
                          <span>Chain {ch.chainId}</span>
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {ch.sequenceLength} {ch.polymerType === 'polypeptide' ? 'aa' : 'nt'}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleIsolate(`chain:${ch.chainId}`)}
                        title={isEn ? 'Isolate subunit' : 'Cô lập tiểu đơn vị'}
                        className={`rounded border p-1 ${
                          iso
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-800 text-slate-400 hover:text-emerald-300'
                        }`}
                      >
                        {iso ? <Focus className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </div>
                  );
                })}
              </div>

              {record.biologicalAssemblies.length > 0 && (
                <div className="rounded-lg border border-slate-800 bg-[#040814] px-2.5 py-1.5 font-mono text-[10.5px] text-slate-300">
                  {isEn ? 'Assembly Note:' : 'Thông số Tổ hợp:'}{' '}
                  {record.biologicalAssemblies[0].oligomericDetails} ·{' '}
                  {record.biologicalAssemblies[0].details} (
                  {assemblyMode === 'biological_assembly'
                    ? `${record.chains.length} active chains`
                    : `${record.asymmetricChainIds.length} ASU chains`}
                  )
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
