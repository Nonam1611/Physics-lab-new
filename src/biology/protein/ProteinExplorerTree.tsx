import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Focus,
  RotateCcw,
  Ruler,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import { CPK_ELEMENT_COLORS, SECONDARY_COLORS } from './aminoAcidMeta';
import type {
  MeasuredAtomRef,
  ProteinAtom,
  ProteinRecord,
  ProteinResidue,
  ProteinSelectionTarget,
  SecondaryStructureKind,
} from './proteinTypes';

interface ProteinExplorerTreeProps {
  record: ProteinRecord;
  selection: ProteinSelectionTarget | null;
  hiddenNodeIds: Set<string>;
  isolatedNodeId: string | null;
  measureMode: boolean;
  measuredPair: MeasuredAtomRef[];
  onSelectTarget: (target: ProteinSelectionTarget) => void;
  onFocusSelection: (target?: ProteinSelectionTarget) => void;
  onToggleHidden: (nodeId: string) => void;
  onToggleIsolate: (nodeId: string) => void;
  onResetView: () => void;
  onToggleMeasureMode: (val: boolean) => void;
  onPickMeasureAtom: (atomRef: MeasuredAtomRef) => void;
  onClearMeasurement: () => void;
}

export function ProteinExplorerTree({
  record,
  selection,
  hiddenNodeIds,
  isolatedNodeId,
  measureMode,
  measuredPair,
  onSelectTarget,
  onFocusSelection,
  onToggleHidden,
  onToggleIsolate,
  onResetView,
  onToggleMeasureMode,
  onPickMeasureAtom,
  onClearMeasurement,
}: ProteinExplorerTreeProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    assembly: true,
    domains: true,
    secondary: false,
    ligands: true,
    residues: true,
    atoms: true,
  });
  const [residueSearch, setResidueSearch] = useState('');

  const toggleSection = (key: string) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  // Find active chain + residue for Residues & Atoms branches
  const activeChain = useMemo(
    () =>
      record.chains.find((c) => c.chainId === selection?.chainId) ??
      record.chains[0] ??
      null,
    [record.chains, selection?.chainId]
  );

  const selectedResidue: ProteinResidue | null = useMemo(() => {
    if (selection?.residueKey) {
      for (const ch of record.chains) {
        const found = ch.residues.find((r) => r.key === selection.residueKey);
        if (found) return found;
      }
    }
    return activeChain?.residues.find((r) => !r.isMissing) ?? null;
  }, [record.chains, selection?.residueKey, activeChain]);

  const filteredResidues = useMemo(() => {
    if (!activeChain) return [];
    const q = residueSearch.trim().toUpperCase();
    const list = activeChain.residues.filter((r) => {
      if (!q) return true;
      return (
        r.code3.includes(q) ||
        r.code1.includes(q) ||
        String(r.authSeqId).includes(q) ||
        String(r.seqId).includes(q)
      );
    });
    return list.slice(0, 60);
  }, [activeChain, residueSearch]);

  const residueAtoms = useMemo(() => {
    if (!selectedResidue) return { backbone: [] as ProteinAtom[], sidechain: [] as ProteinAtom[] };
    const backbone: ProteinAtom[] = [];
    const sidechain: ProteinAtom[] = [];
    for (const ai of selectedResidue.atomIndices) {
      const a = record.atoms[ai];
      if (!a) continue;
      if (a.isBackbone) backbone.push(a);
      else sidechain.push(a);
    }
    return { backbone, sidechain };
  }, [selectedResidue, record.atoms]);

  const secGroups = useMemo(() => {
    const map: Record<SecondaryStructureKind, typeof record.secondaryRegions> = {
      helix: [],
      sheet: [],
      turn: [],
      loop: [],
    };
    for (const s of record.secondaryRegions) {
      map[s.kind].push(s);
    }
    return map;
  }, [record.secondaryRegions]);

  const measuredDistance = useMemo(() => {
    if (measuredPair.length !== 2) return null;
    const [a, b] = measuredPair;
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }, [measuredPair]);

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3 text-xs">
      {/* Header + Global View Actions */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            {isEn ? 'Molecular Explorer' : 'Cây Cấu trúc Phân tử'}
          </div>
          <div className="mt-0.5 font-medium text-slate-100 truncate max-w-[180px]">
            {isEn ? record.nameEn : record.nameVi}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {selection && (
            <button
              type="button"
              onClick={() => onFocusSelection(selection)}
              title={isEn ? 'Focus camera on selected' : 'Hướng camera vào mục chọn'}
              className="rounded border border-cyan-500/40 bg-cyan-500/10 p-1.5 text-cyan-200 hover:bg-cyan-500/20"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onResetView}
            title={isEn ? 'Reset View & Filters' : 'Đặt lại góc nhìn & ẩn/cô lập'}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#040814] px-2 py-1 text-[10.5px] text-slate-300 hover:border-emerald-400"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{isEn ? 'Reset' : 'Đặt lại'}</span>
          </button>
        </div>
      </div>

      {/* Distance Measurement Tool (Part E) */}
      <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onToggleMeasureMode(!measureMode)}
            className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
              measureMode
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                : 'border-slate-700 bg-[#0A1224] text-slate-300 hover:border-cyan-400/60'
            }`}
          >
            <Ruler className="h-3.5 w-3.5" />
            <span>
              {measureMode
                ? isEn
                  ? 'Measure Mode: ON'
                  : 'Đo khoảng cách: BẬT'
                : isEn
                  ? 'Measure Distance (Å)'
                  : 'Đo khoảng cách (Å)'}
            </span>
          </button>
          {measuredPair.length > 0 && (
            <button
              type="button"
              onClick={onClearMeasurement}
              aria-label="Clear measurement"
              className="p-1 text-slate-400 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {measuredPair.length > 0 && (
          <div className="space-y-1 font-mono text-[10.5px]">
            {measuredPair.map((m, idx) => (
              <div key={`${m.atomIndex}-${idx}`} className="text-slate-300 truncate">
                A{idx + 1}: {m.chainId}:{m.resName3} {m.authSeqId} · {m.atomName} ({m.x.toFixed(1)},{' '}
                {m.y.toFixed(1)}, {m.z.toFixed(1)})
              </div>
            ))}
            {measuredDistance !== null && (
              <div className="pt-1 text-cyan-300 font-semibold tabular-nums">
                Δd = {measuredDistance.toFixed(2)} Å ({(measuredDistance * 0.1).toFixed(3)} nm)
              </div>
            )}
            <div className="text-[10px] font-sans text-slate-500 leading-snug">
              {isEn
                ? 'Distance reflects loaded atomic coordinates; proximity alone does not prove a biological bond.'
                : 'Số đo theo tọa độ thực (Å); khoảng cách gần không tự chứng minh có liên kết sinh học.'}
            </div>
          </div>
        )}
      </div>

      {/* Hierarchical Tree */}
      <div className="max-h-[470px] space-y-2 overflow-y-auto pr-1">
        {/* 1. BIOLOGICAL ASSEMBLY & CHAINS */}
        <div className="rounded-lg border border-slate-800 bg-[#040814]">
          <button
            type="button"
            onClick={() => toggleSection('assembly')}
            className="flex w-full items-center justify-between px-2.5 py-2 text-left font-medium text-emerald-200"
          >
            <span className="flex items-center gap-1.5">
              {expanded.assembly ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>
                {record.hasQuaternaryStructure
                  ? isEn
                    ? 'Biological Assembly'
                    : 'Tổ hợp Sinh học'
                  : isEn
                    ? 'Polypeptide Chain'
                    : 'Chuỗi Polypeptide'}
              </span>
            </span>
            <span className="font-mono text-[10px] text-slate-400">{record.chains.length}</span>
          </button>

          {expanded.assembly && (
            <div className="space-y-1 border-t border-slate-800/80 p-1.5">
              {record.chains.map((ch) => {
                const nodeId = `chain:${ch.chainId}`;
                const isHidden = hiddenNodeIds.has(nodeId);
                const isIso = isolatedNodeId === nodeId;
                const isSel = selection?.kind === 'chain' && selection.chainId === ch.chainId;
                return (
                  <div
                    key={ch.chainId}
                    className={`flex items-center justify-between gap-1 rounded px-2 py-1 ${
                      isSel ? 'bg-cyan-500/15 text-cyan-100' : 'text-slate-300 hover:bg-slate-900/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const t: ProteinSelectionTarget = {
                          kind: 'chain',
                          chainId: ch.chainId,
                          label: `Chain ${ch.chainId} (${ch.moleculeName})`,
                        };
                        onSelectTarget(t);
                      }}
                      onDoubleClick={() =>
                        onFocusSelection({
                          kind: 'chain',
                          chainId: ch.chainId,
                          label: `Chain ${ch.chainId}`,
                        })
                      }
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span className="h-2 w-2 rounded-xs shrink-0" style={{ backgroundColor: ch.color }} />
                        <span className="font-semibold">Chain {ch.chainId}</span>
                        <span className="text-[10px] text-slate-500">
                          {ch.sequenceLength} {ch.polymerType === 'polypeptide' ? 'aa' : ch.polymerType}
                        </span>
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onToggleIsolate(nodeId)}
                        title={isEn ? 'Isolate' : 'Cô lập'}
                        className={`p-1 rounded ${isIso ? 'text-emerald-300 bg-emerald-500/20' : 'text-slate-500 hover:text-emerald-300'}`}
                      >
                        <Focus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleHidden(nodeId)}
                        title={isHidden ? (isEn ? 'Show' : 'Hiện') : isEn ? 'Hide' : 'Ẩn'}
                        className="p-1 rounded text-slate-500 hover:text-slate-200"
                      >
                        {isHidden ? <EyeOff className="h-3 w-3 text-rose-400" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. DOMAINS */}
        <div className="rounded-lg border border-slate-800 bg-[#040814]">
          <button
            type="button"
            onClick={() => toggleSection('domains')}
            className="flex w-full items-center justify-between px-2.5 py-2 text-left font-medium text-emerald-200"
          >
            <span className="flex items-center gap-1.5">
              {expanded.domains ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>{isEn ? 'Domains' : 'Miền cấu trúc (Domains)'}</span>
            </span>
            <span className="font-mono text-[10px] text-slate-400">{record.domains.length}</span>
          </button>

          {expanded.domains && (
            <div className="space-y-1 border-t border-slate-800/80 p-1.5">
              {record.domains.map((dom) => {
                const nodeId = `domain:${dom.id}`;
                const isIso = isolatedNodeId === nodeId;
                const isHidden = hiddenNodeIds.has(nodeId);
                const isSel = selection?.kind === 'domain' && selection.domainId === dom.id;
                return (
                  <div
                    key={dom.id}
                    className={`flex items-center justify-between gap-1 rounded px-2 py-1 ${
                      isSel ? 'bg-cyan-500/15 text-cyan-100' : 'text-slate-300 hover:bg-slate-900/70'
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
                      <div className="flex items-center gap-1.5 text-[11px] truncate">
                        <span className="h-2 w-2 rounded-xs shrink-0" style={{ backgroundColor: dom.color }} />
                        <span className="truncate">{isEn ? dom.nameEn : dom.nameVi}</span>
                      </div>
                      <div className="font-mono text-[9.5px] text-slate-500">
                        {dom.chainId}:{dom.startSeqId}–{dom.endSeqId}
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onToggleIsolate(nodeId)}
                        className={`p-1 rounded ${isIso ? 'text-emerald-300 bg-emerald-500/20' : 'text-slate-500 hover:text-emerald-300'}`}
                      >
                        <Focus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleHidden(nodeId)}
                        className="p-1 rounded text-slate-500 hover:text-slate-200"
                      >
                        {isHidden ? <EyeOff className="h-3 w-3 text-rose-400" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. SECONDARY STRUCTURES */}
        <div className="rounded-lg border border-slate-800 bg-[#040814]">
          <button
            type="button"
            onClick={() => toggleSection('secondary')}
            className="flex w-full items-center justify-between px-2.5 py-2 text-left font-medium text-emerald-200"
          >
            <span className="flex items-center gap-1.5">
              {expanded.secondary ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>{isEn ? 'Secondary Structures' : 'Cấu trúc Bậc 2'}</span>
            </span>
            <span className="font-mono text-[10px] text-slate-400">{record.secondaryRegions.length}</span>
          </button>

          {expanded.secondary && (
            <div className="space-y-1.5 border-t border-slate-800/80 p-1.5 max-h-[160px] overflow-y-auto">
              {(
                [
                  ['helix', 'Alpha Helix'],
                  ['sheet', 'Beta Sheet'],
                  ['turn', 'Beta Turn'],
                  ['loop', 'Loops'],
                ] as const
              ).map(([kind, title]) => {
                const regs = secGroups[kind];
                if (regs.length === 0) return null;
                return (
                  <div key={kind} className="space-y-0.5">
                    <div className="flex items-center gap-1.5 px-1.5 font-mono text-[10px] text-slate-400">
                      <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: SECONDARY_COLORS[kind] }} />
                      <span>
                        {title} ({regs.length})
                      </span>
                    </div>
                    {regs.slice(0, 14).map((reg) => {
                      const nodeId = `sec:${reg.id}`;
                      const isHidden = hiddenNodeIds.has(nodeId);
                      const isIso = isolatedNodeId === nodeId;
                      return (
                        <div
                          key={reg.id}
                          className="flex items-center justify-between gap-1 rounded px-2 py-0.5 text-[10.5px] text-slate-300 hover:bg-slate-900/70"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              const t: ProteinSelectionTarget = {
                                kind: 'secondary',
                                chainId: reg.chainId,
                                secondaryRegionId: reg.id,
                                label: `${reg.label} (${reg.chainId}:${reg.startSeqId}–${reg.endSeqId})`,
                              };
                              onSelectTarget(t);
                              onFocusSelection(t);
                            }}
                            className="flex-1 truncate text-left font-mono"
                          >
                            {reg.label} · {reg.chainId}:{reg.startSeqId}–{reg.endSeqId}
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleIsolate(nodeId)}
                            className={`p-0.5 ${isIso ? 'text-emerald-300' : 'text-slate-500 hover:text-emerald-300'}`}
                          >
                            <Focus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleHidden(nodeId)}
                            className="p-0.5 text-slate-500 hover:text-slate-200"
                          >
                            {isHidden ? <EyeOff className="h-3 w-3 text-rose-400" /> : <Eye className="h-3 w-3" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. LIGANDS & COFACTORS (only when actually present) */}
        {record.ligands.length > 0 && (
          <div className="rounded-lg border border-slate-800 bg-[#040814]">
            <button
              type="button"
              onClick={() => toggleSection('ligands')}
              className="flex w-full items-center justify-between px-2.5 py-2 text-left font-medium text-amber-200"
            >
              <span className="flex items-center gap-1.5">
                {expanded.ligands ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                <span>{isEn ? 'Ligands & Cofactors' : 'Phối tử & Cofactor'}</span>
              </span>
              <span className="font-mono text-[10px] text-slate-400">{record.ligands.length}</span>
            </button>
            {expanded.ligands && (
              <div className="space-y-1 border-t border-slate-800/80 p-1.5">
                {record.ligands.map((lig) => {
                  const nodeId = `ligand:${lig.id}`;
                  const isHidden = hiddenNodeIds.has(nodeId);
                  const isIso = isolatedNodeId === nodeId;
                  const isSel = selection?.kind === 'ligand' && selection.ligandId === lig.id;
                  return (
                    <div
                      key={lig.id}
                      className={`flex items-center justify-between gap-1 rounded px-2 py-1 ${
                        isSel ? 'bg-amber-500/15 text-amber-100' : 'text-slate-300 hover:bg-slate-900/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const t: ProteinSelectionTarget = {
                            kind: 'ligand',
                            chainId: lig.chainId,
                            ligandId: lig.id,
                            label: `${lig.name} (${lig.chainId}:${lig.authSeqId})`,
                          };
                          onSelectTarget(t);
                          onFocusSelection(t);
                        }}
                        className="flex-1 truncate text-left font-mono text-[10.5px]"
                      >
                        {lig.compId} ({lig.chainId}:{lig.authSeqId}) · {lig.atomCount} atoms
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleIsolate(nodeId)}
                        className={`p-0.5 ${isIso ? 'text-emerald-300' : 'text-slate-500 hover:text-emerald-300'}`}
                      >
                        <Focus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleHidden(nodeId)}
                        className="p-0.5 text-slate-500 hover:text-slate-200"
                      >
                        {isHidden ? <EyeOff className="h-3 w-3 text-rose-400" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 5. RESIDUES */}
        <div className="rounded-lg border border-slate-800 bg-[#040814]">
          <button
            type="button"
            onClick={() => toggleSection('residues')}
            className="flex w-full items-center justify-between px-2.5 py-2 text-left font-medium text-emerald-200"
          >
            <span className="flex items-center gap-1.5">
              {expanded.residues ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>
                {isEn ? 'Residues' : 'Amino Acid'}{' '}
                {activeChain ? `(Chain ${activeChain.chainId})` : ''}
              </span>
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {activeChain?.sequenceLength ?? 0}
            </span>
          </button>

          {expanded.residues && activeChain && (
            <div className="space-y-1.5 border-t border-slate-800/80 p-1.5">
              <input
                type="text"
                value={residueSearch}
                onChange={(e) => setResidueSearch(e.target.value)}
                placeholder={isEn ? 'Filter residue (e.g. HIS, 64)...' : 'Lọc gốc (VD: HIS, 64)...'}
                className="w-full rounded border border-slate-800 bg-[#0A1224] px-2 py-1 font-mono text-[10.5px] text-slate-200 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
              <div className="max-h-[125px] space-y-0.5 overflow-y-auto">
                {filteredResidues.map((res) => {
                  const isSel = selectedResidue?.key === res.key;
                  return (
                    <button
                      key={res.key}
                      type="button"
                      disabled={res.isMissing}
                      onClick={() => {
                        const t: ProteinSelectionTarget = {
                          kind: 'residue',
                          chainId: res.chainId,
                          domainId: res.domainId ?? undefined,
                          secondaryRegionId: res.secondaryRegionId ?? undefined,
                          residueKey: res.key,
                          label: `${res.code3} ${res.authSeqId} (Chain ${res.chainId})`,
                        };
                        onSelectTarget(t);
                      }}
                      className={`flex w-full items-center justify-between rounded px-2 py-1 text-left font-mono text-[10.5px] ${
                        res.isMissing
                          ? 'text-slate-600 cursor-not-allowed'
                          : isSel
                            ? 'bg-cyan-500/20 text-cyan-100'
                            : 'text-slate-300 hover:bg-slate-900/70'
                      }`}
                    >
                      <span>
                        {res.code3} {res.authSeqId} ({res.code1})
                      </span>
                      <span className="text-[9.5px] text-slate-500">
                        {res.isMissing ? 'missing' : `${res.atomIndices.length} atoms`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 6. ATOMS (Backbone vs Side Chain Atoms of Selected Residue) */}
        <div className="rounded-lg border border-slate-800 bg-[#040814]">
          <button
            type="button"
            onClick={() => toggleSection('atoms')}
            className="flex w-full items-center justify-between px-2.5 py-2 text-left font-medium text-emerald-200"
          >
            <span className="flex items-center gap-1.5">
              {expanded.atoms ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>
                {isEn ? 'Atoms' : 'Nguyên tử'}{' '}
                {selectedResidue ? `(${selectedResidue.code3} ${selectedResidue.authSeqId})` : ''}
              </span>
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {residueAtoms.backbone.length + residueAtoms.sidechain.length}
            </span>
          </button>

          {expanded.atoms && selectedResidue && (
            <div className="space-y-2 border-t border-slate-800/80 p-2 font-mono text-[10px]">
              {[
                { label: isEn ? 'Backbone Atoms' : 'Nguyên tử Khung chính (Backbone)', list: residueAtoms.backbone },
                { label: isEn ? 'Side Chain Atoms' : 'Nguyên tử Mạch bên (Side Chain)', list: residueAtoms.sidechain },
              ].map((grp) => (
                <div key={grp.label} className="space-y-1">
                  <div className="text-[9.5px] uppercase tracking-wider text-slate-500">
                    {grp.label} ({grp.list.length})
                  </div>
                  {grp.list.length === 0 ? (
                    <div className="text-slate-600">None</div>
                  ) : (
                    grp.list.map((a) => {
                      const isAtomSel = selection?.kind === 'atom' && selection.atomIndex === a.atomIndex;
                      return (
                        <button
                          key={a.atomIndex}
                          type="button"
                          onClick={() => {
                            if (measureMode) {
                              onPickMeasureAtom({
                                atomIndex: a.atomIndex,
                                atomName: a.atomName,
                                element: a.element,
                                chainId: a.chainId,
                                resName3: a.resName3,
                                authSeqId: a.authSeqId,
                                x: a.x,
                                y: a.y,
                                z: a.z,
                              });
                              return;
                            }
                            onSelectTarget({
                              kind: 'atom',
                              chainId: a.chainId,
                              residueKey: a.residueKey,
                              atomIndex: a.atomIndex,
                              label: `${a.resName3} ${a.authSeqId} · ${a.atomName}`,
                            });
                          }}
                          className={`flex w-full items-center justify-between rounded px-1.5 py-0.5 text-left ${
                            isAtomSel ? 'bg-cyan-500/20 text-cyan-100' : 'text-slate-300 hover:bg-slate-900/70'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-xs"
                              style={{ backgroundColor: CPK_ELEMENT_COLORS[a.element] ?? '#94A3B8' }}
                            />
                            <span>
                              {a.atomName} ({a.element})
                            </span>
                          </span>
                          <span className="tabular-nums text-slate-400">
                            ({a.x.toFixed(1)}, {a.y.toFixed(1)}, {a.z.toFixed(1)})
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
