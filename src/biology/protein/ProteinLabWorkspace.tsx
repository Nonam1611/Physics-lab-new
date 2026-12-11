import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Atom,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import type { ComputedGeneState } from '../types';
import { PrimarySequenceViewer } from './PrimarySequenceViewer';
import { Protein3DViewport, type ProteinCameraPreset } from './Protein3DViewport';
import { ProteinExplorerTree } from './ProteinExplorerTree';
import { ProteinModelBuilderPanel } from './ProteinModelBuilderPanel';
import {
  ProteinColorLegend,
  ProteinScientificInspector,
} from './ProteinScientificInspector';
import {
  applyAssemblyViewMode,
  loadAlphaFoldStructure,
  loadBundledOrRemoteRcsb,
} from './proteinDataClient';
import { CURATED_PROTEIN_LIBRARY, findCuratedEntryByPdbOrId } from './proteinLibrary';
import { runProteinValidationSuite } from './proteinValidation';
import type {
  AssemblyViewMode,
  BiologyLabLinkTarget,
  MeasuredAtomRef,
  ProteinColorScheme,
  ProteinRecord,
  ProteinRepresentation,
  ProteinSelectionTarget,
} from './proteinTypes';

interface ProteinLabWorkspaceProps {
  geneState: ComputedGeneState;
  requestedProteinId?: string | null;
  onNavigateBiologyLab?: (link: BiologyLabLinkTarget) => void;
}

export function ProteinLabWorkspace({
  geneState,
  requestedProteinId,
  onNavigateBiologyLab,
}: ProteinLabWorkspaceProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [baseRecord, setBaseRecord] = useState<ProteinRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [assemblyMode, setAssemblyMode] = useState<AssemblyViewMode>('biological_assembly');
  const [representation, setRepresentation] = useState<ProteinRepresentation>('cartoon');
  const [colorScheme, setColorScheme] = useState<ProteinColorScheme>('chain');
  const [explodeAmount, setExplodeAmount] = useState<number>(0);
  const [showDisulfides, setShowDisulfides] = useState<boolean>(true);
  const [showLigands, setShowLigands] = useState<boolean>(true);
  const [highlightHydrophobic, setHighlightHydrophobic] = useState<boolean>(false);
  const [highlightInterfaces, setHighlightInterfaces] = useState<boolean>(false);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);

  const [hiddenNodeIds, setHiddenNodeIds] = useState<Set<string>>(new Set());
  const [isolatedNodeId, setIsolatedNodeId] = useState<string | null>(null);
  const [selection, setSelection] = useState<ProteinSelectionTarget | null>(null);

  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const [measuredPair, setMeasuredPair] = useState<MeasuredAtomRef[]>([]);
  const [cameraReq, setCameraReq] = useState<{
    preset: ProteinCameraPreset;
    nonce: number;
  } | null>(null);

  const [showModelBuilder, setShowModelBuilder] = useState<boolean>(false);
  const [showValidationPanel, setShowValidationPanel] = useState<boolean>(false);
  const [viewerReady, setViewerReady] = useState<boolean>(false);

  const resetInteractionState = useCallback(() => {
    setHiddenNodeIds(new Set());
    setIsolatedNodeId(null);
    setSelection(null);
    setMeasuredPair([]);
    setExplodeAmount(0);
    setHighlightHydrophobic(false);
    setHighlightInterfaces(false);
    setCameraReq((prev) => ({ preset: 'reset', nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const loadPdbById = useCallback(
    async (pdbId: string, nameOverride?: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        const curated = findCuratedEntryByPdbOrId(pdbId);
        const loaded = await loadBundledOrRemoteRcsb(curated?.pdbId || pdbId, {
          proteinId: curated?.id,
          nameVi: curated?.nameVi || nameOverride,
          nameEn: curated?.nameEn || nameOverride,
          alternativeNames: curated?.alternativeNames,
          organism: curated?.organism,
          uniprotAccession: curated?.uniprotAccession,
          structuralClassVi: curated?.structuralClassVi,
          structuralClassEn: curated?.structuralClassEn,
          foldingSummaryVi: curated?.foldingSummaryVi,
          foldingSummaryEn: curated?.foldingSummaryEn,
          domainHints: curated?.domainHints,
        });
        if (curated) {
          loaded.biologyLabLinks = curated.biologyLabLinks;
        }
        setBaseRecord(loaded);
        setAssemblyMode('biological_assembly');
        setColorScheme('chain');
        resetInteractionState();
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : `Failed to load ${pdbId}`);
      } finally {
        setLoading(false);
      }
    },
    [resetInteractionState]
  );

  const loadAlphaFoldByAcc = useCallback(
    async (uniprotAccession: string, nameOverride?: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        const loaded = await loadAlphaFoldStructure(uniprotAccession, {
          nameEn: nameOverride,
          nameVi: nameOverride,
        });
        setBaseRecord(loaded);
        setAssemblyMode('asymmetric_unit');
        setColorScheme('confidence');
        resetInteractionState();
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : `Failed to load AlphaFold ${uniprotAccession}`
        );
      } finally {
        setLoading(false);
      }
    },
    [resetInteractionState]
  );

  // Initial load or external cross-link jump (e.g. from Nuclear Architecture 1KX5 / 1AOI)
  useEffect(() => {
    const target = requestedProteinId?.trim() || '1MBN';
    loadPdbById(target);
  }, [requestedProteinId, loadPdbById]);

  const activeRecord = useMemo(() => {
    if (!baseRecord) return null;
    return applyAssemblyViewMode(baseRecord, assemblyMode);
  }, [baseRecord, assemblyMode]);

  const validationChecks = useMemo(() => {
    if (!activeRecord) return [];
    return runProteinValidationSuite(
      activeRecord,
      representation,
      colorScheme,
      assemblyMode,
      viewerReady
    );
  }, [activeRecord, representation, colorScheme, assemblyMode, viewerReady]);

  const passCount = validationChecks.filter((c) => c.status === 'PASS').length;

  const handleToggleHidden = (nodeId: string) => {
    setHiddenNodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleToggleIsolate = (nodeId: string) => {
    setIsolatedNodeId((prev) => (prev === nodeId ? null : nodeId));
  };

  const handlePickMeasureAtom = (atomRef: MeasuredAtomRef) => {
    setMeasuredPair((prev) => {
      if (prev.length >= 2) return [atomRef];
      return [...prev, atomRef];
    });
  };

  const handleFocusSelection = (target?: ProteinSelectionTarget) => {
    if (target) setSelection(target);
    setCameraReq((prev) => ({ preset: 'focus_selected', nonce: (prev?.nonce ?? 0) + 1 }));
  };

  if (loading && !activeRecord) {
    return (
      <div className="flex min-h-[540px] flex-col items-center justify-center gap-3 rounded-xl border border-emerald-500/25 bg-[#0A1224] p-8 text-xs text-emerald-300">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="font-mono">
          {isEn
            ? 'Loading authentic mmCIF molecular coordinates...'
            : 'Đang tải tọa độ phân tử mmCIF thực nghiệm...'}
        </span>
      </div>
    );
  }

  if (!activeRecord) {
    return (
      <div className="rounded-xl border border-rose-500/35 bg-[#0A1224] p-6 text-center text-xs text-rose-200">
        <div className="font-semibold">{loadError || 'Unable to load protein structure'}</div>
        <button
          type="button"
          onClick={() => loadPdbById('1MBN')}
          className="mt-3 rounded-lg bg-emerald-500 px-4 py-1.5 font-semibold text-[#040814]"
        >
          Load Default Myoglobin (1MBN)
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-4">
      {/* Curated Protein Collection Bar (Part G Flagship 6 + Nucleosome Link) */}
      <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Atom className="h-4 w-4 text-emerald-400" />
            <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
              {isEn ? 'Initial Verified Protein Library' : 'Thư viện Protein Tiêu biểu (Chuẩn PDB)'}
            </span>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowModelBuilder((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                showModelBuilder
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700 bg-[#040814] text-slate-200 hover:border-cyan-400/60'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>{isEn ? 'Model Builder & Search' : 'Trình Dựng & Tra cứu PDB/AlphaFold'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowValidationPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                showValidationPanel
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-slate-700 bg-[#040814] text-emerald-300 hover:border-emerald-400/60'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                Part K {passCount}/{validationChecks.length}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
          {CURATED_PROTEIN_LIBRARY.map((entry) => {
            const active = activeRecord.pdbId === entry.pdbId && activeRecord.provenance.kind === 'experimental';
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => loadPdbById(entry.pdbId)}
                className={`min-w-[168px] shrink-0 rounded-lg border p-2 text-left transition-colors ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-50'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="text-emerald-400">{entry.pdbId}</span>
                  <span className="text-slate-500 truncate">
                    {isEn ? entry.categoryEn.split('(')[0] : entry.categoryVi.split('(')[0]}
                  </span>
                </div>
                <div className="mt-0.5 text-xs font-semibold truncate">
                  {isEn ? entry.nameEn : entry.nameVi.split('(')[0].trim()}
                </div>
                <div className="mt-0.5 text-[10px] italic text-slate-400 truncate">
                  {entry.organism}
                </div>
              </button>
            );
          })}
        </div>

        {loadError && (
          <div className="mt-2 rounded border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200">
            {loadError}
          </div>
        )}
      </div>

      {/* Expandable Part I: Protein Model Builder & External Search */}
      {showModelBuilder && (
        <ProteinModelBuilderPanel
          geneState={geneState}
          activeRecord={activeRecord}
          assemblyMode={assemblyMode}
          onLoadPdb={loadPdbById}
          onLoadAlphaFold={loadAlphaFoldByAcc}
          onChangeAssemblyMode={setAssemblyMode}
          isLoading={loading}
        />
      )}

      {/* Expandable Part K: Live Scientific & Performance Validation */}
      {showValidationPanel && (
        <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
              {isEn
                ? `Part K — Live Protein Lab Scientific Validation (${passCount}/${validationChecks.length})`
                : `Part K — Kiểm định Khoa học Trực tiếp (${passCount}/${validationChecks.length})`}
            </span>
            <span className="font-mono text-[10.5px] text-slate-400">
              {activeRecord.structureModelId}
            </span>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {validationChecks.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start gap-2 rounded-lg border border-slate-800 bg-[#040814] p-2.5"
              >
                {chk.status === 'PASS' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-medium text-slate-100">
                    {isEn ? chk.titleEn : chk.titleVi}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {chk.observedSummary}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Rendering Style, Color Scheme & Camera Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-500/25 bg-[#0A1224] px-3 py-2 text-xs">
        {/* C1 Molecular Representations */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {isEn ? 'Style:' : 'Dạng 3D:'}
          </span>
          {(
            [
              ['cartoon', isEn ? 'Cartoon' : 'Cartoon / Ribbon'],
              ['backbone', 'Backbone'],
              ['ball_and_stick', isEn ? 'Ball & Stick' : 'Cầu & Que'],
              ['space_filling', isEn ? 'Space-Fill' : 'Lấp đầy VDW'],
              ['surface', isEn ? 'Surface' : 'Bề mặt'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRepresentation(id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                representation === id
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                  : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* C3 Color Scheme + Toggles + Camera */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={isEn ? 'Color scheme selector' : 'Chọn chế độ tô màu'}
            value={colorScheme}
            onChange={(e) => setColorScheme(e.target.value as ProteinColorScheme)}
            className="rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1 text-[11px] text-slate-200 focus:border-emerald-400 focus:outline-none"
          >
            <option value="chain">{isEn ? 'Color: By Chain' : 'Màu: Theo Chuỗi'}</option>
            <option value="secondary_structure">
              {isEn ? 'Color: Secondary Structure' : 'Màu: Cấu trúc Bậc 2'}
            </option>
            <option value="residue_chemistry">
              {isEn ? 'Color: Residue Chemistry' : 'Màu: Hóa tính Amino Acid'}
            </option>
            <option value="domain">{isEn ? 'Color: Domain' : 'Màu: Miền cấu trúc'}</option>
            <option value="sequence_position">
              {isEn ? 'Color: Sequence N → C' : 'Màu: Vị trí N → C'}
            </option>
            <option value="confidence">
              {activeRecord.provenance.kind === 'predicted'
                ? 'Color: AlphaFold pLDDT'
                : 'Color: Experimental B-factor'}
            </option>
          </select>

          {activeRecord.ligands.length > 0 && (
            <button
              type="button"
              onClick={() => setShowLigands((v) => !v)}
              className={`rounded-lg border px-2 py-1 text-[11px] ${
                showLigands
                  ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                  : 'border-slate-800 bg-[#040814] text-slate-400'
              }`}
            >
              Ligands ({activeRecord.ligands.length})
            </button>
          )}

          <div className="flex items-center gap-1">
            {(
              [
                ['front', isEn ? 'Front' : 'Trước'],
                ['top', isEn ? 'Top' : 'Trên'],
                ['side', isEn ? 'Side' : 'Cạnh'],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() =>
                  setCameraReq((prev) => ({ preset, nonce: (prev?.nonce ?? 0) + 1 }))
                }
                className="rounded border border-slate-800 bg-[#040814] px-2 py-1 text-[10.5px] text-slate-300 hover:border-emerald-400"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              title="Auto Rotate"
              className={`rounded border p-1 ${
                autoRotate
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-800 bg-[#040814] text-slate-300'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetInteractionState}
              title={isEn ? 'Reset View' : 'Đặt lại góc nhìn'}
              className="rounded border border-slate-800 bg-[#040814] p-1 text-slate-300 hover:border-emerald-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main 3-Column Workbench: Explorer Tree + 3D Stage & Sequence + Scientific Inspector */}
      <div className="grid gap-4 xl:grid-cols-[275px_minmax(0,1fr)_315px]">
        <ProteinExplorerTree
          record={activeRecord}
          selection={selection}
          hiddenNodeIds={hiddenNodeIds}
          isolatedNodeId={isolatedNodeId}
          measureMode={measureMode}
          measuredPair={measuredPair}
          onSelectTarget={setSelection}
          onFocusSelection={handleFocusSelection}
          onToggleHidden={handleToggleHidden}
          onToggleIsolate={handleToggleIsolate}
          onResetView={resetInteractionState}
          onToggleMeasureMode={setMeasureMode}
          onPickMeasureAtom={handlePickMeasureAtom}
          onClearMeasurement={() => setMeasuredPair([])}
        />

        {/* Center 3D Viewport + Legend + Synchronized 4-Level Sequence Explorer */}
        <div className="flex flex-col gap-3 min-w-0">
          <div className="relative h-[495px] w-full">
            <Protein3DViewport
              record={activeRecord}
              representation={representation}
              colorScheme={colorScheme}
              explodeAmount={explodeAmount}
              showDisulfides={showDisulfides}
              showLigands={showLigands}
              highlightHydrophobic={highlightHydrophobic}
              highlightInterfaces={highlightInterfaces}
              autoRotate={autoRotate}
              hiddenNodeIds={hiddenNodeIds}
              isolatedNodeId={isolatedNodeId}
              selection={selection}
              measureMode={measureMode}
              measuredPair={measuredPair}
              cameraReq={cameraReq}
              onSelectTarget={setSelection}
              onPickMeasureAtom={handlePickMeasureAtom}
              onViewerReady={setViewerReady}
            />

            {/* Minimal Viewport Telemetry Corner */}
            <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-emerald-500/30 bg-[#040814]/92 px-3 py-1.5 text-[11px]">
              <div className="font-mono text-[10px] text-emerald-400">
                {activeRecord.provenance.kind === 'experimental'
                  ? `EXPERIMENTAL · ${activeRecord.pdbId || activeRecord.structureModelId}`
                  : `ALPHAFOLD PREDICTED · ${activeRecord.structureModelId}`}
              </div>
              <div className="font-medium text-slate-100">
                {isEn ? activeRecord.nameEn : activeRecord.nameVi} ·{' '}
                <span className="font-mono text-cyan-300 tabular-nums">
                  {activeRecord.atoms.length.toLocaleString()} atoms
                </span>
              </div>
            </div>
          </div>

          <ProteinColorLegend record={activeRecord} colorScheme={colorScheme} />

          <PrimarySequenceViewer
            record={activeRecord}
            colorScheme={colorScheme}
            representation={representation}
            assemblyMode={assemblyMode}
            explodeAmount={explodeAmount}
            showDisulfides={showDisulfides}
            highlightHydrophobic={highlightHydrophobic}
            highlightInterfaces={highlightInterfaces}
            selection={selection}
            isolatedNodeId={isolatedNodeId}
            onSelectTarget={setSelection}
            onFocusSelection={handleFocusSelection}
            onToggleIsolate={handleToggleIsolate}
            onChangeAssemblyMode={setAssemblyMode}
            onChangeExplodeAmount={setExplodeAmount}
            onToggleDisulfides={setShowDisulfides}
            onToggleHydrophobic={setHighlightHydrophobic}
            onToggleInterfaces={setHighlightInterfaces}
            onChangeRepresentation={setRepresentation}
            onChangeColorScheme={setColorScheme}
          />
        </div>

        <ProteinScientificInspector
          record={activeRecord}
          colorScheme={colorScheme}
          selection={selection}
          onNavigateBiologyLab={onNavigateBiologyLab}
          onLoadAlphaFoldForUniProt={(acc) => loadAlphaFoldByAcc(acc)}
        />
      </div>
    </div>
  );
}
