import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Atom,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  GitCompare,
  GitMerge,
  Layers,
  Layers3,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Tag,
  Waves,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import type { ComputedGeneState } from '../types';
import { analyzeProteinBiophysics } from './biophysicsCalculator';
import { PrimarySequenceViewer } from './PrimarySequenceViewer';
import { Protein3DViewport, type ProteinCameraPreset } from './Protein3DViewport';
import {
  resolveProteinBioAnnotation,
  resolveResidueKeysByAuthSeqIds,
} from './proteinBiologyCatalog';
import { ProteinExplorerTree } from './ProteinExplorerTree';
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
import { runPart2ValidationSuite } from './proteinValidation';

const EnzymeSystemPanel = lazy(() =>
  import('./EnzymeSystemPanel').then((m) => ({ default: m.EnzymeSystemPanel }))
);
const FoldingDynamicsPanel = lazy(() =>
  import('./FoldingDynamicsPanel').then((m) => ({ default: m.FoldingDynamicsPanel }))
);
const PhysicochemicalPanel = lazy(() =>
  import('./PhysicochemicalPanel').then((m) => ({ default: m.PhysicochemicalPanel }))
);
const ProteinClassificationPanel = lazy(() =>
  import('./ProteinClassificationPanel').then((m) => ({ default: m.ProteinClassificationPanel }))
);
const ProteinInteractionPanel = lazy(() =>
  import('./ProteinInteractionPanel').then((m) => ({ default: m.ProteinInteractionPanel }))
);
const ProteinModelBuilderPanel = lazy(() =>
  import('./ProteinModelBuilderPanel').then((m) => ({ default: m.ProteinModelBuilderPanel }))
);
const PtmExplorerPanel = lazy(() =>
  import('./PtmExplorerPanel').then((m) => ({ default: m.PtmExplorerPanel }))
);
const StructureFunctionPanel = lazy(() =>
  import('./StructureFunctionPanel').then((m) => ({ default: m.StructureFunctionPanel }))
);
const VariantComparisonPanel = lazy(() =>
  import('./VariantComparisonPanel').then((m) => ({ default: m.VariantComparisonPanel }))
);

function ProteinPanelFallback() {
  return (
    <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4 font-mono text-xs text-emerald-300/80">
      Loading analysis module...
    </div>
  );
}
import type {
  AssemblyViewMode,
  BiologyLabLinkTarget,
  MeasuredAtomRef,
  ProteinColorScheme,
  ProteinHighlightOverlay,
  ProteinLabModuleMode,
  ProteinRecord,
  ProteinRepresentation,
  ProteinSelectionTarget,
} from './proteinTypes';

interface ProteinLabWorkspaceProps {
  geneState: ComputedGeneState;
  requestedProteinId?: string | null;
  onNavigateBiologyLab?: (link: BiologyLabLinkTarget) => void;
}

const BIOLOGY_CROSSLINKS: BiologyLabLinkTarget[] = [
  {
    system: 'ribosome',
    labelVi: 'Ribosome & Dịch mã',
    labelEn: 'Ribosome & Translation',
    tab: 'translation',
    noteVi: 'Từ mRNA đến chuỗi polypeptide sơ cấp',
    noteEn: 'mRNA decoding to nascent polypeptide chains',
  },
  {
    system: 'nuclear',
    labelVi: 'Nhân & Chromatin 3D',
    labelEn: 'Nuclear Chromatin 3D',
    tab: 'cells_viruses',
    structureId: 'chromatin_nucleosome',
    noteVi: 'Phức hợp Histone–DNA Nucleosome (1KX5)',
    noteEn: 'Nucleosome core complex in Nucleus',
  },
  {
    system: 'endomembrane',
    labelVi: 'ER · Golgi (Tiết & PTM)',
    labelEn: 'ER · Golgi Secretory PTM',
    tab: 'cellular_activities',
    structureId: 'golgi',
    noteVi: 'Gấp cuộn ER, cầu S–S, cắt proinsulin',
    noteEn: 'ER folding, disulfide & proteolytic maturation',
  },
  {
    system: 'mitochondria',
    labelVi: 'Ty thể & ATP Synthase',
    labelEn: 'Mitochondria & ATP Synthase',
    tab: 'cellular_activities',
    structureId: 'mitochondria',
    noteVi: 'F₁-ATPase (1BMF) & Myoglobin (1MBN)',
    noteEn: 'F₁-ATPase rotary synthesis & O₂ buffering',
  },
  {
    system: 'endomembrane',
    labelVi: 'Màng & Kênh Aquaporin',
    labelEn: 'Membrane & Channels',
    tab: 'cellular_activities',
    structureId: 'plasma_membrane',
    noteVi: 'Kênh nước xuyên màng AQP1 (1J4N)',
    noteEn: 'Integral membrane transport across bilayer',
  },
];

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

  const [activeModule, setActiveModule] = useState<ProteinLabModuleMode>('explorer');
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'core' | 'enzyme' | 'chaperone'>('all');

  const [assemblyMode, setAssemblyMode] = useState<AssemblyViewMode>('biological_assembly');
  const [representation, setRepresentation] = useState<ProteinRepresentation>('cartoon');
  const [colorScheme, setColorScheme] = useState<ProteinColorScheme>('chain');
  const [explodeAmount, setExplodeAmount] = useState<number>(0);
  const [showDisulfides, setShowDisulfides] = useState<boolean>(true);
  const [showLigands, setShowLigands] = useState<boolean>(true);
  const [highlightHydrophobic, setHighlightHydrophobic] = useState<boolean>(false);
  const [highlightInterfaces, setHighlightInterfaces] = useState<boolean>(false);
  const [highlightOverlays, setHighlightOverlays] = useState<ProteinHighlightOverlay[]>([]);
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
  const [viewerReady, setViewerReady] = useState<boolean>(false);

  const resetInteractionState = useCallback(() => {
    setHiddenNodeIds(new Set());
    setIsolatedNodeId(null);
    setSelection(null);
    setMeasuredPair([]);
    setExplodeAmount(0);
    setHighlightHydrophobic(false);
    setHighlightInterfaces(false);
    setHighlightOverlays([]);
    setCameraReq((prev) => ({ preset: 'reset', nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const loadAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      loadAbortRef.current?.abort();
      loadAbortRef.current = null;
    };
  }, []);

  const loadPdbById = useCallback(
    async (pdbId: string, nameOverride?: string) => {
      loadAbortRef.current?.abort();
      const ctrl = new AbortController();
      loadAbortRef.current = ctrl;
      const reqId = ++loadSeqRef.current;

      setLoading(true);
      setLoadError(null);
      try {
        const curated = findCuratedEntryByPdbOrId(pdbId);
        const loaded = await loadBundledOrRemoteRcsb(
          curated?.pdbId || pdbId,
          {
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
          },
          ctrl.signal
        );
        if (ctrl.signal.aborted || reqId !== loadSeqRef.current) return;
        if (curated) {
          loaded.biologyLabLinks = curated.biologyLabLinks;
        }
        setBaseRecord(loaded);
        setAssemblyMode('biological_assembly');
        setColorScheme('chain');
        resetInteractionState();
      } catch (err) {
        if (
          ctrl.signal.aborted ||
          reqId !== loadSeqRef.current ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        setLoadError(err instanceof Error ? err.message : `Failed to load ${pdbId}`);
      } finally {
        if (reqId === loadSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [resetInteractionState]
  );

  const loadAlphaFoldByAcc = useCallback(
    async (uniprotAccession: string, nameOverride?: string) => {
      loadAbortRef.current?.abort();
      const ctrl = new AbortController();
      loadAbortRef.current = ctrl;
      const reqId = ++loadSeqRef.current;

      setLoading(true);
      setLoadError(null);
      try {
        const loaded = await loadAlphaFoldStructure(
          uniprotAccession,
          {
            nameEn: nameOverride,
            nameVi: nameOverride,
          },
          ctrl.signal
        );
        if (ctrl.signal.aborted || reqId !== loadSeqRef.current) return;
        setBaseRecord(loaded);
        setAssemblyMode('asymmetric_unit');
        setColorScheme('confidence');
        resetInteractionState();
      } catch (err) {
        if (
          ctrl.signal.aborted ||
          reqId !== loadSeqRef.current ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        setLoadError(
          err instanceof Error ? err.message : `Failed to load AlphaFold ${uniprotAccession}`
        );
      } finally {
        if (reqId === loadSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [resetInteractionState]
  );

  useEffect(() => {
    const target = requestedProteinId?.trim() || '1MBN';
    void loadPdbById(target);
  }, [requestedProteinId, loadPdbById]);

  const activeRecord = useMemo(() => {
    if (!baseRecord) return null;
    return applyAssemblyViewMode(baseRecord, assemblyMode);
  }, [baseRecord, assemblyMode]);

  const validationChecks = useMemo(() => {
    if (!activeRecord || activeModule !== 'validation') return [];
    const bio = resolveProteinBioAnnotation(activeRecord);
    const biophys = analyzeProteinBiophysics(activeRecord);

    let expectedSiteCount = 0;
    let resolvedSiteCount = 0;
    if (bio) {
      for (const reg of bio.functionalRegions) {
        expectedSiteCount += reg.authSeqIds.length;
        resolvedSiteCount += resolveResidueKeysByAuthSeqIds(
          activeRecord,
          reg.chainId,
          reg.authSeqIds
        ).length;
      }
    }

    const ptmValid =
      !bio ||
      bio.ptms.every((p) => p.position >= 1 && Number.isFinite(p.position));

    return runPart2ValidationSuite(
      activeRecord,
      representation,
      colorScheme,
      assemblyMode,
      viewerReady,
      {
        bioAnnotationPresent: Boolean(bio),
        shapeClass: bio?.shapeClass,
        functionalCategoriesCount: bio?.functionalCategories.length ?? 0,
        computedMwKda: biophys.molecularWeightKda,
        computedPI: biophys.theoreticalPI,
        activeSiteResiduesExpected: expectedSiteCount,
        activeSiteResiduesResolved: resolvedSiteCount,
        ecNumber: bio?.enzymeSpec?.ecNumber,
        interactionContactCount: activeRecord.ligands.length + activeRecord.disulfideBonds.length,
        ptmSitesValid: ptmValid,
        variantDeltaFinite: Number.isFinite(biophys.netChargeAtPh7),
      }
    );
  }, [activeRecord, activeModule, representation, colorScheme, assemblyMode, viewerReady]);

  const passCount = validationChecks.filter((c) => c.status === 'PASS').length;

  const visibleLibrary = useMemo(() => {
    if (libraryFilter === 'all') return CURATED_PROTEIN_LIBRARY;
    return CURATED_PROTEIN_LIBRARY.filter((e) => (e.collectionGroup ?? 'core') === libraryFilter);
  }, [libraryFilter]);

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

  const MODULE_TABS: Array<{
    id: ProteinLabModuleMode;
    vi: string;
    en: string;
    icon: typeof Atom;
  }> = [
    { id: 'explorer', vi: 'Khám phá 3D', en: '3D Explorer', icon: Atom },
    { id: 'classification', vi: 'P2.1 Phân loại', en: 'P2.1 Classify', icon: Layers },
    { id: 'structure_function', vi: 'P2.2 Cấu trúc–Chức năng', en: 'P2.2 Struct–Func', icon: Layers3 },
    { id: 'physicochemical', vi: 'P2.3 Lý–Hóa', en: 'P2.3 Biophysics', icon: Activity },
    { id: 'folding', vi: 'P2.4 Gấp cuộn & Chaperone', en: 'P2.4 Folding', icon: Waves },
    { id: 'enzymes', vi: 'P2.5 Enzyme & Động học', en: 'P2.5 Enzymes', icon: FlaskConical },
    { id: 'interactions', vi: 'P2.6 Tương tác', en: 'P2.6 Interactions', icon: GitMerge },
    { id: 'ptms', vi: 'P2.7 PTM', en: 'P2.7 PTMs', icon: Tag },
    { id: 'variants', vi: 'P2.8 Biến thể', en: 'P2.8 Variants', icon: GitCompare },
    { id: 'validation', vi: `P2.9 Kiểm định (${passCount}/${validationChecks.length})`, en: `P2.9 Validation (${passCount}/${validationChecks.length})`, icon: ShieldCheck },
  ];

  return (
    <div className="mt-4 space-y-3.5">
      {/* Verified Protein Collection Bar (Core 7 + 6 New Enzymes + 3 Chaperones = 16 Real PDB Structures) */}
      <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <Atom className="h-4 w-4 text-emerald-400" />
            <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
              {isEn ? 'Verified Protein Library (PDB / UniProt)' : 'Thư viện Protein Chuẩn (PDB / UniProt)'}
            </span>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />}

            <div className="flex items-center gap-1 ml-1 font-mono text-[10px]">
              {(
                [
                  ['all', isEn ? `All (${CURATED_PROTEIN_LIBRARY.length})` : `Tất cả (${CURATED_PROTEIN_LIBRARY.length})`],
                  ['core', isEn ? 'Core (7)' : 'Cơ bản (7)'],
                  ['enzyme', isEn ? 'Enzymes (6+1)' : 'Enzyme (6+1)'],
                  ['chaperone', isEn ? 'Chaperones (3)' : 'Chaperone (3)'],
                ] as const
              ).map(([fid, lbl]) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setLibraryFilter(fid)}
                  className={`rounded border px-2 py-0.5 transition-colors ${
                    libraryFilter === fid
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-slate-800 bg-[#040814] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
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
          </div>
        </div>

        <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
          {visibleLibrary.map((entry) => {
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

      {/* Compact Part 2 Biology & Function Module Mode Switcher */}
      <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-emerald-500/25 bg-[#0A1224] p-2">
        {MODULE_TABS.map((m) => {
          const Icon = m.icon;
          const active = activeModule === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setActiveModule(m.id);
                if (m.id === 'explorer') setHighlightOverlays([]);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-50'
                  : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/45'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{isEn ? m.en : m.vi}</span>
            </button>
          );
        })}
      </div>

      {/* Expandable Part I: Protein Model Builder & External Search */}
      {showModelBuilder && (
        <Suspense fallback={<ProteinPanelFallback />}>
          <ProteinModelBuilderPanel
            geneState={geneState}
            activeRecord={activeRecord}
            assemblyMode={assemblyMode}
            onLoadPdb={loadPdbById}
            onLoadAlphaFold={loadAlphaFoldByAcc}
            onChangeAssemblyMode={setAssemblyMode}
            isLoading={loading}
          />
        </Suspense>
      )}

      {/* Active Part 2 Module Analysis Stage (Paired live with the shared 3D Viewport below!) */}
      {activeModule === 'classification' && (
        <Suspense fallback={<ProteinPanelFallback />}>
          <ProteinClassificationPanel activeRecord={activeRecord} onLoadPdb={loadPdbById} />
        </Suspense>
      )}

      {activeModule === 'structure_function' && (
        <Suspense fallback={<ProteinPanelFallback />}>
          <StructureFunctionPanel
            record={activeRecord}
            selection={selection}
            isolatedNodeId={isolatedNodeId}
            onSelectTarget={setSelection}
            onFocusSelection={handleFocusSelection}
            onToggleIsolate={handleToggleIsolate}
            onSetHighlightOverlays={setHighlightOverlays}
            onNavigateBiologyLab={onNavigateBiologyLab}
          />
        </Suspense>
      )}

      {activeModule === 'physicochemical' && (
        <Suspense fallback={<ProteinPanelFallback />}>
          <PhysicochemicalPanel
            record={activeRecord}
            highlightHydrophobic={highlightHydrophobic}
            onToggleHydrophobic={setHighlightHydrophobic}
            onChangeColorScheme={setColorScheme}
          />
        </Suspense>
      )}

      {activeModule === 'folding' && (
        <Suspense fallback={<ProteinPanelFallback />}>
          <FoldingDynamicsPanel
            record={activeRecord}
            onLoadPdb={loadPdbById}
            onLoadAlphaFold={loadAlphaFoldByAcc}
            onChangeColorScheme={setColorScheme}
            onSetHighlightOverlays={setHighlightOverlays}
          />
        </Suspense>
      )}

      {activeModule === 'enzymes' && (
        <Suspense fallback={<ProteinPanelFallback />}>
          <EnzymeSystemPanel
            record={activeRecord}
            onLoadPdb={loadPdbById}
            onLoadAlphaFold={loadAlphaFoldByAcc}
            onFocusSelection={handleFocusSelection}
            onSetHighlightOverlays={setHighlightOverlays}
          />
        </Suspense>
      )}

      {activeModule === 'interactions' && (
        <Suspense fallback={<ProteinPanelFallback />}>
          <ProteinInteractionPanel
            record={activeRecord}
            measureMode={measureMode}
            onLoadPdb={loadPdbById}
            onToggleMeasureMode={setMeasureMode}
            onToggleIsolate={handleToggleIsolate}
            onSelectTarget={setSelection}
            onSetHighlightOverlays={setHighlightOverlays}
          />
        </Suspense>
      )}

      {activeModule === 'ptms' && (
        <Suspense fallback={<ProteinPanelFallback />}>
          <PtmExplorerPanel
            record={activeRecord}
            onLoadPdb={loadPdbById}
            onFocusSelection={handleFocusSelection}
            onSetHighlightOverlays={setHighlightOverlays}
          />
        </Suspense>
      )}

      {activeModule === 'variants' && (
        <Suspense fallback={<ProteinPanelFallback />}>
          <VariantComparisonPanel
            record={activeRecord}
            onFocusSelection={handleFocusSelection}
            onSetHighlightOverlays={setHighlightOverlays}
          />
        </Suspense>
      )}

      {activeModule === 'validation' && (
        <div className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
              {isEn
                ? `P2.9 · Live Scientific Validation Suite (${passCount}/${validationChecks.length} Passed)`
                : `P2.9 · Kiểm định Khoa học Phần 1 & Phần 2 (${passCount}/${validationChecks.length} Đạt)`}
            </span>
            <span className="font-mono text-[10.5px] text-slate-400">
              {activeRecord.structureModelId}
            </span>
          </div>
          <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {validationChecks.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start gap-2 rounded-lg border border-slate-800 bg-[#040814] p-2.5"
              >
                {chk.status === 'PASS' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : chk.status === 'FAIL' ? (
                  <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-mono text-[9.5px] text-slate-400">
                    <span>{chk.category}</span>
                    <span>·</span>
                    <span
                      className={
                        chk.status === 'PASS'
                          ? 'text-emerald-400'
                          : chk.status === 'FAIL'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                      }
                    >
                      {chk.status}
                    </span>
                  </div>
                  <div className="font-medium text-slate-100 mt-0.5">
                    {isEn ? chk.titleEn : chk.titleVi}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {chk.observedSummary}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* P2.9 Biology Lab Cross-Links Strip */}
          {onNavigateBiologyLab && (
            <div className="border-t border-slate-800 pt-2.5 space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                {isEn
                  ? 'Biology Lab System Cross-Links (Direct Navigation)'
                  : 'Liên kết Trực tiếp với các Hệ thống Sinh học trong Biology Lab'}
              </div>
              <div className="flex flex-wrap gap-2">
                {BIOLOGY_CROSSLINKS.map((lnk) => (
                  <button
                    key={`${lnk.system}_${lnk.structureId || lnk.tab}`}
                    type="button"
                    onClick={() => onNavigateBiologyLab(lnk)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-[#040814] px-2.5 py-1.5 text-[11px] text-emerald-200 hover:border-emerald-400"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>{isEn ? lnk.labelEn : lnk.labelVi}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Unified Rendering Style, Color Scheme & Camera Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-500/25 bg-[#0A1224] px-3 py-2 text-xs">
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

          {highlightOverlays.length > 0 && (
            <button
              type="button"
              onClick={() => setHighlightOverlays([])}
              className="rounded-lg border border-rose-500/45 bg-rose-500/10 px-2 py-1 font-mono text-[10.5px] text-rose-200 hover:bg-rose-500/20"
            >
              {isEn ? 'Clear Highlights' : 'Xóa Đánh dấu'}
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

      {/* Main 3-Column Workbench: Explorer Tree + Unified 3D Stage & Sequence + Scientific Inspector */}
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
              highlightOverlays={highlightOverlays}
              onSelectTarget={setSelection}
              onPickMeasureAtom={handlePickMeasureAtom}
              onViewerReady={setViewerReady}
            />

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
