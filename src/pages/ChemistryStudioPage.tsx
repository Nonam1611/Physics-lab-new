import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FolderOpen,
  Info,
  Moon,
  Pin,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import {
  addElementsToMolecule,
  computeMolecularFormula,
  computeMolecularWeight,
  createCovalentBond,
  createEmptyBuildMolecule,
  cycleOrRemoveBond,
  graftFragmentToMolecule,
  removeAtomsFromMolecule,
  saturateValencesWithHydrogen,
  validateMoleculeStructure,
  type FunctionalFragmentTemplate,
} from '../chemistry/builderEngine';
import {
  OTHER_CHEMICAL_BOND_TYPES,
  analyzeBond,
  analyzeMoleculeBonds,
} from '../chemistry/bondAnalytics';
import { getElementBySymbol } from '../chemistry/elements';
import { analyzeMoleculeGeometry } from '../chemistry/geometryAnalytics';
import {
  buildIntermolecularPlan,
  type IntermolecularArrangement,
  type IntermolecularMode,
} from '../chemistry/intermolecularEngine';
import { resolveMolecule3DCascade } from '../chemistry/molResolver';
import {
  runMolecularMechanicsRelaxation,
  type ForceFieldMetrics,
} from '../chemistry/noAi3dBuilder';
import {
  VERIFIED_MOLECULE_PRESETS,
  computeBondAngleDegrees,
  computeBondDistanceAngstrom,
} from '../chemistry/presets';
import {
  buildDefaultConfigFromAdapter,
  getModelAdapter,
  getRegisteredAdapters,
} from '../chemistry/registry/adapterRegistry';
import {
  deleteChemModel,
  duplicateChemModel,
  getSavedChemModelById,
  listSavedChemModels,
  saveChemModel,
} from '../chemistry/savedModelsClient';
import {
  STUDIO_GENERATOR_VERSION,
  createInitialSceneDocument,
  extractMoleculeFromConfig,
  normalizeSceneDocument,
} from '../chemistry/sceneSchema';
import type {
  BondRecord,
  InteractionToolMode,
  LightingPreset,
  MaterialPreset,
  MeasurementReadout,
  MolecularSceneAnnotation,
  MolecularSceneDocument,
  MoleculeData,
  SavedMolecularModelEntity,
  SceneBuildStats,
} from '../chemistry/types';
import { ChemicalFormulasPanel } from '../chemistry/components/ChemicalFormulasPanel';
import { ElementPaletteDrawer } from '../chemistry/components/ElementPaletteDrawer';
import {
  MolecularViewport,
  type MolecularViewportHandle,
} from '../chemistry/components/MolecularViewport';
import { SchemaConfigPanel } from '../chemistry/components/SchemaConfigPanel';
import type { CameraSnapshot } from '../chemistry/viewport/cameraModule';
import type { RaycastSelectionPayload } from '../chemistry/viewport/interactionModule';

interface ExternalVerificationReport {
  queryFormula: string;
  localReference: {
    found: boolean;
    id?: string;
    name?: string;
    formula?: string;
    iupacName?: string;
    atomCount?: number;
    bondCount?: number;
  };
  pubchem: {
    found: boolean;
    has3dConformer: boolean;
    cid?: number;
    iupacName?: string;
    formula?: string;
    molecularWeight?: number;
    atomCount?: number;
    bondCount?: number;
    bondOrderMatch?: boolean;
    url?: string;
    message?: string;
  };
  rcsb: {
    found: boolean;
    compId?: string;
    name?: string;
    formula?: string;
    formulaWeight?: number;
    url?: string;
    candidates?: Array<{ compId: string; name: string; formula: string; url: string }>;
    message?: string;
  };
  externalPortals: Array<{
    name: string;
    url: string;
    description: string;
  }>;
  checkedAt: string;
}

function readInitialWaterScene(): MolecularSceneDocument {
  const adapter = getModelAdapter('molecule_3d');
  const defaults = buildDefaultConfigFromAdapter(adapter);
  const water = VERIFIED_MOLECULE_PRESETS[0];
  return createInitialSceneDocument(
    'molecule_3d',
    `${water.name} (${water.formula})`,
    { ...defaults, molecule: water },
    'dark'
  );
}

function readHashParams(): { sceneId: string | null; query: string | null } {
  if (typeof window === 'undefined') return { sceneId: null, query: null };
  const hash = window.location.hash;
  const qIdx = hash.indexOf('?');
  if (qIdx === -1) return { sceneId: null, query: null };
  const params = new URLSearchParams(hash.slice(qIdx + 1));
  return {
    sceneId: params.get('scene'),
    query: params.get('q'),
  };
}

export function ChemistryStudioPage() {
  const [clientReady, setClientReady] = useState(false);
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');
  const [sceneDoc, setSceneDoc] = useState<MolecularSceneDocument>(() => readInitialWaterScene());
  const [formulaQuery, setFormulaQuery] = useState('H2O');
  const [searching, setSearching] = useState(false);
  const [emptyNotice, setEmptyNotice] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ kind: 'info' | 'error'; text: string } | null>(
    null
  );
  const [forceFieldMetrics, setForceFieldMetrics] = useState<ForceFieldMetrics | null>(null);
  const [isomerNote, setIsomerNote] = useState<string | null>(null);
  const [showNoAiExplainer, setShowNoAiExplainer] = useState(false);

  const [toolMode, setToolMode] = useState<InteractionToolMode>('select');
  const [autoBondOnDrag, setAutoBondOnDrag] = useState(true);
  const [bondDraftAtomId, setBondDraftAtomId] = useState<number | null>(null);
  const [selectedAtomIds, setSelectedAtomIds] = useState<number[]>([]);
  const [selectedBond, setSelectedBond] = useState<BondRecord | null>(null);
  const [measureAtomIds, setMeasureAtomIds] = useState<number[]>([]);
  const [hiddenAtomIds, setHiddenAtomIds] = useState<Set<number>>(new Set());
  const [isolatedAtomIds, setIsolatedAtomIds] = useState<Set<number> | null>(null);
  const [annotationDraft, setAnnotationDraft] = useState('');
  const [rightTab, setRightTab] = useState<'schema' | 'inspect' | 'verify'>('schema');
  const [intermolecularMode, setIntermolecularMode] = useState<IntermolecularMode>('none');
  const [intermolecularArrangement, setIntermolecularArrangement] =
    useState<IntermolecularArrangement>('pair');
  const [intermolecularOffset, setIntermolecularOffset] = useState<number>(0);
  const [selectedAngleHighlightId, setSelectedAngleHighlightId] = useState<string | null>(null);
  const [showOtherBondTypes, setShowOtherBondTypes] = useState<boolean>(false);
  const [verifyingExternal, setVerifyingExternal] = useState(false);
  const [externalReport, setExternalReport] = useState<ExternalVerificationReport | null>(null);

  const [savedModels, setSavedModels] = useState<SavedMolecularModelEntity[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SavedMolecularModelEntity | null>(null);
  const [stats, setStats] = useState<SceneBuildStats>({
    objectCount: 0,
    vertexCount: 0,
    triangleCount: 0,
    warning: null,
  });

  const viewportRef = useRef<MolecularViewportHandle | null>(null);
  const skipNextAutoFitRef = useRef<boolean>(false);

  const isLight = themeMode === 'light';
  const adapters = useMemo(() => getRegisteredAdapters(), []);
  const activeAdapter = useMemo(() => getModelAdapter(sceneDoc.model_type), [sceneDoc.model_type]);
  const activeMolecule: MoleculeData | null = useMemo(() => {
    if (sceneDoc.model_type !== 'molecule_3d') return null;
    return extractMoleculeFromConfig(sceneDoc.configuration);
  }, [sceneDoc.model_type, sceneDoc.configuration]);

  const liveFormula = useMemo(
    () => (activeMolecule ? computeMolecularFormula(activeMolecule.atoms) : 'Trống'),
    [activeMolecule]
  );

  const structureCheck = useMemo(
    () => validateMoleculeStructure(activeMolecule),
    [activeMolecule]
  );

  const bondSummary = useMemo(
    () => (activeMolecule ? analyzeMoleculeBonds(activeMolecule) : null),
    [activeMolecule]
  );

  const geometryAnalysis = useMemo(
    () => analyzeMoleculeGeometry(activeMolecule),
    [activeMolecule]
  );

  const selectedAngleHighlight = useMemo(
    () => geometryAnalysis.angles.find((a) => a.id === selectedAngleHighlightId) ?? null,
    [geometryAnalysis.angles, selectedAngleHighlightId]
  );

  const intermolecularPlan = useMemo(
    () =>
      sceneDoc.model_type === 'molecule_3d'
        ? buildIntermolecularPlan(activeMolecule, intermolecularMode, {
            arrangement: intermolecularArrangement,
            distanceOffset: intermolecularOffset,
          })
        : null,
    [
      sceneDoc.model_type,
      activeMolecule,
      intermolecularMode,
      intermolecularArrangement,
      intermolecularOffset,
    ]
  );

  const validation = useMemo(() => {
    const cfg =
      sceneDoc.model_type === 'molecule_3d'
        ? { ...sceneDoc.configuration, molecule: activeMolecule }
        : sceneDoc.configuration;
    return activeAdapter.validateInput(cfg);
  }, [activeAdapter, sceneDoc.model_type, sceneDoc.configuration, activeMolecule]);

  // Client-only hydration guard (ssr: false equivalent for Three.js canvas)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setClientReady(true);
    }
  }, []);

  const flashBanner = useCallback((kind: 'info' | 'error', text: string) => {
    setStatusBanner({ kind, text });
  }, []);

  const fetchSavedModels = useCallback(async () => {
    setLoadingSaved(true);
    try {
      const models = await listSavedChemModels();
      setSavedModels(models);
    } catch {
      // ignore offline list error
    } finally {
      setLoadingSaved(false);
    }
  }, []);

  const handleOpenSavedModel = useCallback(
    (entity: SavedMolecularModelEntity) => {
      try {
        const parsedScene = JSON.parse(entity.scene_data_json) as unknown;
        const normalized = normalizeSceneDocument(parsedScene);
        if (!normalized) {
          flashBanner('error', 'Dữ liệu scene đã lưu không hợp lệ.');
          return;
        }
        skipNextAutoFitRef.current = true;
        setSceneDoc(normalized);
        setThemeMode(normalized.environment.background === 'light-lab' ? 'light' : 'dark');
        setSelectedAtomIds([]);
        setSelectedBond(null);
        setMeasureAtomIds([]);
        setHiddenAtomIds(new Set());
        setIsolatedAtomIds(null);
        setEmptyNotice(null);
        setForceFieldMetrics(null);
        setIsomerNote(null);

        const mol = extractMoleculeFromConfig(normalized.configuration);
        if (mol) setFormulaQuery(mol.formula);

        window.setTimeout(() => {
          viewportRef.current?.restoreCamera(normalized.camera);
        }, 250);
        flashBanner('info', `Đã mở mô hình "${entity.name}".`);
      } catch {
        flashBanner('error', 'Không thể đọc JSON của mô hình đã lưu.');
      }
    },
    [flashBanner]
  );

  const formulaQueryRef = useRef(formulaQuery);
  formulaQueryRef.current = formulaQuery;

  const loadMoleculeIntoScene = useCallback(
    (mol: MoleculeData | null, noticeIfMissing?: string) => {
      setSelectedAtomIds([]);
      setSelectedBond(null);
      setSelectedAngleHighlightId(null);
      setMeasureAtomIds([]);
      setBondDraftAtomId(null);
      setExternalReport(null);
      setHiddenAtomIds(new Set());
      setIsolatedAtomIds(null);
      setEmptyNotice(mol ? null : noticeIfMissing || 'Chưa có cấu trúc 3D đã kiểm chứng cho phân tử này.');

      setSceneDoc((prev) => {
        const adapter = getModelAdapter('molecule_3d');
        const nextConfig =
          prev.model_type === 'molecule_3d'
            ? { ...prev.configuration, molecule: mol }
            : { ...buildDefaultConfigFromAdapter(adapter), molecule: mol };

        return {
          ...prev,
          model_type: 'molecule_3d',
          title: mol ? `${mol.name} (${mol.formula})` : `Tra cứu: ${formulaQueryRef.current.trim()}`,
          configuration: nextConfig,
          updated_at: new Date().toISOString(),
        };
      });
    },
    []
  );

  const applyEditedMolecule = useCallback(
    (nextMol: MoleculeData | null, opts?: { preserveCamera?: boolean; customEmptyText?: string }) => {
      const preserve = opts?.preserveCamera ?? true;
      skipNextAutoFitRef.current = preserve && Boolean(activeMolecule && activeMolecule.atoms.length > 0);
      setBondDraftAtomId(null);
      setExternalReport(null);
      setEmptyNotice(
        nextMol ? null : opts?.customEmptyText || 'Không gian 3D đang trống — hãy thêm nguyên tử từ Bảng nguyên tố.'
      );
      if (nextMol) {
        setFormulaQuery(nextMol.formula);
      }

      setSceneDoc((prev) => {
        const adapter = getModelAdapter('molecule_3d');
        const nextConfig =
          prev.model_type === 'molecule_3d'
            ? { ...prev.configuration, molecule: nextMol }
            : { ...buildDefaultConfigFromAdapter(adapter), molecule: nextMol };

        return {
          ...prev,
          model_type: 'molecule_3d',
          title: nextMol ? `${nextMol.name} (${nextMol.formula})` : 'Cấu trúc tự dựng 3D (Trống)',
          configuration: nextConfig,
          updated_at: new Date().toISOString(),
        };
      });
    },
    [activeMolecule]
  );

  const handleSelectPreset = (preset: MoleculeData) => {
    setFormulaQuery(preset.formula);
    setForceFieldMetrics(null);
    setIsomerNote(null);
    loadMoleculeIntoScene(preset);
    flashBanner('info', `Đã nạp cấu trúc tham chiếu: ${preset.name} (${preset.formula}).`);
  };

  const runFormulaLookup = useCallback(
    async (rawInput: string) => {
      const q = rawInput.trim();
      if (!q) return;
      setSearching(true);
      setForceFieldMetrics(null);
      setIsomerNote(null);
      try {
        const outcome = await resolveMolecule3DCascade(q);
        if (outcome.found && outcome.molecule) {
          loadMoleculeIntoScene(outcome.molecule);
          setForceFieldMetrics(outcome.forceFieldMetrics ?? null);
          setIsomerNote(outcome.isomerNote ?? null);
          flashBanner('info', outcome.bannerMessage);
        } else {
          loadMoleculeIntoScene(null, outcome.bannerMessage);
          flashBanner('error', outcome.bannerMessage);
        }
      } catch {
        loadMoleculeIntoScene(null, `Không thể dựng mô hình 3D cho "${q}".`);
        flashBanner('error', `Đã xảy ra lỗi khi phân giải cấu trúc 3D cho "${q}".`);
      } finally {
        setSearching(false);
      }
    },
    [flashBanner, loadMoleculeIntoScene]
  );

  const handleFormulaSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runFormulaLookup(formulaQuery);
  };

  const lastHandledDeepLinkRef = useRef<string>('');

  // Load saved models list & deep-linked ?scene= or ?q= parameters
  useEffect(() => {
    if (!clientReady) return;
    void fetchSavedModels();

    const applyHashParams = () => {
      const { sceneId, query } = readHashParams();
      const key = sceneId ? `scene:${sceneId}` : query ? `q:${query}` : '';
      if (!key || key === lastHandledDeepLinkRef.current) return;
      lastHandledDeepLinkRef.current = key;
      if (sceneId) {
        void getSavedChemModelById(sceneId).then((model) => {
          if (model) handleOpenSavedModel(model);
        });
      } else if (query) {
        setFormulaQuery(query);
        void runFormulaLookup(query);
      }
    };

    applyHashParams();
    window.addEventListener('hashchange', applyHashParams);
    return () => window.removeEventListener('hashchange', applyHashParams);
  }, [clientReady, fetchSavedModels, handleOpenSavedModel, runFormulaLookup]);

  const handleAdapterChange = (nextModelType: string) => {
    if (nextModelType === sceneDoc.model_type) return;
    const adapter = getModelAdapter(nextModelType);
    const defaults = buildDefaultConfigFromAdapter(adapter);
    setSelectedAtomIds([]);
    setSelectedBond(null);
    setMeasureAtomIds([]);
    setHiddenAtomIds(new Set());
    setIsolatedAtomIds(null);
    setEmptyNotice(null);

    if (nextModelType === 'molecule_3d') {
      const water = VERIFIED_MOLECULE_PRESETS[0];
      setFormulaQuery(water.formula);
      setSceneDoc((prev) => ({
        ...prev,
        model_type: 'molecule_3d',
        title: `${water.name} (${water.formula})`,
        configuration: { ...defaults, molecule: water },
        updated_at: new Date().toISOString(),
      }));
    } else {
      setSceneDoc((prev) => ({
        ...prev,
        model_type: nextModelType,
        title: adapter.name,
        configuration: defaults,
        updated_at: new Date().toISOString(),
      }));
    }
  };

  const handleToggleTheme = () => {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      setSceneDoc((doc) => ({
        ...doc,
        environment: {
          ...doc.environment,
          background: next === 'dark' ? 'dark-navy' : 'light-lab',
        },
        updated_at: new Date().toISOString(),
      }));
      return next;
    });
  };

  // Measurement readout derived from measureAtomIds
  const measurement: MeasurementReadout | null = useMemo(() => {
    if (!activeMolecule || measureAtomIds.length < 2) return null;
    const byId = new Map(activeMolecule.atoms.map((a) => [a.id, a]));
    if (toolMode === 'distance' && measureAtomIds.length >= 2) {
      const a = byId.get(measureAtomIds[0]);
      const b = byId.get(measureAtomIds[1]);
      if (!a || !b) return null;
      return {
        kind: 'distance',
        atomIds: [a.id, b.id],
        atomLabels: [`${a.element}${a.id + 1}`, `${b.element}${b.id + 1}`],
        value: computeBondDistanceAngstrom(a, b),
        unit: 'Å',
      };
    }
    if (toolMode === 'angle' && measureAtomIds.length === 3) {
      const a = byId.get(measureAtomIds[0]);
      const b = byId.get(measureAtomIds[1]);
      const c = byId.get(measureAtomIds[2]);
      if (!a || !b || !c) return null;
      return {
        kind: 'angle',
        atomIds: [a.id, b.id, c.id],
        atomLabels: [
          `${a.element}${a.id + 1}`,
          `${b.element}${b.id + 1}`,
          `${c.element}${c.id + 1}`,
        ],
        value: computeBondAngleDegrees(a, b, c),
        unit: '°',
      };
    }
    return null;
  }, [activeMolecule, measureAtomIds, toolMode]);

  const handleAddElement = useCallback(
    (symbol: string, quantity: number, startFresh: boolean) => {
      const base = startFresh ? createEmptyBuildMolecule() : activeMolecule;
      const { molecule: nextMol, addedIds } = addElementsToMolecule(base, symbol, quantity);
      setSelectedAtomIds(addedIds.slice(0, 1));
      setSelectedBond(null);
      applyEditedMolecule(nextMol, { preserveCamera: !startFresh });
      if (toolMode !== 'drag' && toolMode !== 'bond') {
        setToolMode('drag');
      }
      flashBanner(
        'info',
        `Đã thêm ${quantity} nguyên tử ${symbol} vào 3D (CTPT: ${nextMol.formula}). Hãy kéo nguyên tử lại gần nhau để tạo liên kết!`
      );
    },
    [activeMolecule, applyEditedMolecule, flashBanner, toolMode]
  );

  const handleGraftFragment = useCallback(
    (fragment: FunctionalFragmentTemplate) => {
      const { molecule: nextMol, addedIds } = graftFragmentToMolecule(activeMolecule, fragment);
      setSelectedAtomIds(addedIds.slice(0, 1));
      setSelectedBond(null);
      applyEditedMolecule(nextMol, { preserveCamera: true });
      if (toolMode !== 'drag' && toolMode !== 'bond') {
        setToolMode('drag');
      }
      flashBanner(
        'info',
        `Đã ghép ${fragment.label} vào khung 3D (CTPT mới: ${nextMol.formula}). Kéo lại gần nguyên tử khác để nối liên kết!`
      );
    },
    [activeMolecule, applyEditedMolecule, flashBanner, toolMode]
  );

  const handleGraftPreset = useCallback(
    (preset: MoleculeData) => {
      const atomIdxById = new Map(preset.atoms.map((a, i) => [a.id, i]));
      const frag = {
        label: preset.name,
        atoms: preset.atoms.map((a) => [a.element, a.x, a.y, a.z] as [string, number, number, number]),
        bonds: preset.bonds
          .map((b) => {
            const ia = atomIdxById.get(b.a);
            const ib = atomIdxById.get(b.b);
            return ia !== undefined && ib !== undefined
              ? ([ia, ib, b.order] as [number, number, 1 | 2 | 3])
              : null;
          })
          .filter((x): x is [number, number, 1 | 2 | 3] => x !== null),
      };
      const { molecule: nextMol } = graftFragmentToMolecule(activeMolecule, frag);
      setSelectedAtomIds([]);
      setSelectedBond(null);
      applyEditedMolecule(nextMol, { preserveCamera: true });
      if (toolMode !== 'drag' && toolMode !== 'bond') {
        setToolMode('drag');
      }
      flashBanner(
        'info',
        `Đã ghép phân tử ${preset.name} (${preset.formula}) → CTPT tổng: ${nextMol.formula}.`
      );
    },
    [activeMolecule, applyEditedMolecule, flashBanner, toolMode]
  );

  const handleSaturateHydrogens = useCallback(() => {
    if (!activeMolecule || activeMolecule.atoms.length === 0) return;
    const nextMol = saturateValencesWithHydrogen(activeMolecule);
    applyEditedMolecule(nextMol, { preserveCamera: true });
    flashBanner('info', `Đã tự động bổ sung Hydro theo hoá trị → CTPT: ${nextMol.formula}.`);
  }, [activeMolecule, applyEditedMolecule, flashBanner]);

  const handleRelaxGeometry = useCallback(() => {
    if (!activeMolecule || activeMolecule.atoms.length < 2) return;
    const relaxed = runMolecularMechanicsRelaxation(activeMolecule, {
      iterations: 150,
      sourceNote: 'Tối ưu hình học 3D bằng VSEPR & Trường lực lò xo/góc (Cơ học phân tử, No AI).',
    });
    setForceFieldMetrics(relaxed.metrics);
    applyEditedMolecule(relaxed.molecule, { preserveCamera: true });
    flashBanner(
      'info',
      `Đã tối ưu VSEPR & Trường lực Cơ học phân tử (E = ${relaxed.metrics.totalEnergyKcal} kcal/mol).`
    );
  }, [activeMolecule, applyEditedMolecule, flashBanner]);

  const handleClearScene = useCallback(() => {
    setSelectedAtomIds([]);
    setSelectedBond(null);
    setMeasureAtomIds([]);
    setHiddenAtomIds(new Set());
    setIsolatedAtomIds(null);
    applyEditedMolecule(null, {
      preserveCamera: false,
      customEmptyText: 'Đã làm sạch không gian 3D — hãy thêm nguyên tử từ Bảng nguyên tố.',
    });
    flashBanner('info', 'Đã xoá sạch mô hình 3D hiện tại.');
  }, [applyEditedMolecule, flashBanner]);

  const handleDeleteSelectedAtoms = useCallback(() => {
    if (!activeMolecule || selectedAtomIds.length === 0) return;
    const nextMol = removeAtomsFromMolecule(activeMolecule, selectedAtomIds);
    setSelectedAtomIds([]);
    setSelectedBond(null);
    applyEditedMolecule(nextMol, { preserveCamera: true });
    flashBanner(
      'info',
      nextMol
        ? `Đã xoá nguyên tử chọn → CTPT mới: ${nextMol.formula}.`
        : 'Đã xoá hết nguyên tử trong không gian 3D.'
    );
  }, [activeMolecule, selectedAtomIds, applyEditedMolecule, flashBanner]);

  const handleAtomDragCommit = useCallback(
    (atomId: number, position: [number, number, number], snapTargetAtomId: number | null) => {
      if (!activeMolecule) return;
      const updatedAtoms = activeMolecule.atoms.map((a) =>
        a.id === atomId ? { ...a, x: position[0], y: position[1], z: position[2] } : a
      );
      let nextMol: MoleculeData = {
        ...activeMolecule,
        id: activeMolecule.id.startsWith('custom_')
          ? activeMolecule.id
          : `custom_${Date.now().toString(36)}`,
        formula: computeMolecularFormula(updatedAtoms),
        canonicalFormula: computeMolecularFormula(updatedAtoms),
        source: 'calculated',
        sourceDetail: 'Cấu trúc được di chuyển / nối liên kết trong không gian 3D.',
        molecularWeight: computeMolecularWeight(updatedAtoms),
        atoms: updatedAtoms,
      };

      if (snapTargetAtomId !== null && autoBondOnDrag) {
        const bonded = createCovalentBond(nextMol, atomId, snapTargetAtomId, 1, true);
        const aEl = nextMol.atoms.find((x) => x.id === atomId);
        const bEl = nextMol.atoms.find((x) => x.id === snapTargetAtomId);
        nextMol = bonded;
        flashBanner(
          'info',
          `Đã tự động tạo liên kết ${aEl?.element ?? ''}${atomId + 1}–${bEl?.element ?? ''}${snapTargetAtomId + 1} → CTPT: ${nextMol.formula}.`
        );
      }
      applyEditedMolecule(nextMol, { preserveCamera: true });
    },
    [activeMolecule, autoBondOnDrag, applyEditedMolecule, flashBanner]
  );

  const handleUpdateBondOrder = useCallback(
    (bondId: number, order: 1 | 2 | 3 | 0) => {
      if (!activeMolecule) return;
      const nextBonds =
        order === 0
          ? activeMolecule.bonds.filter((b) => b.id !== bondId)
          : activeMolecule.bonds.map((b) => (b.id === bondId ? { ...b, order } : b));
      const nextMol: MoleculeData = {
        ...activeMolecule,
        id: `custom_${Date.now().toString(36)}`,
        source: 'calculated',
        sourceDetail: 'Cấu trúc đã chỉnh sửa bậc liên kết trong Studio 3D.',
        bonds: nextBonds,
      };
      const updatedSel = nextBonds.find((b) => b.id === bondId) ?? null;
      setSelectedBond(updatedSel);
      applyEditedMolecule(nextMol, { preserveCamera: true });
    },
    [activeMolecule, applyEditedMolecule]
  );

  const handleRunExternalVerify = useCallback(async () => {
    if (!activeMolecule || activeMolecule.atoms.length === 0) {
      flashBanner('error', 'Chưa có nguyên tử nào trong 3D để kiểm chứng.');
      return;
    }
    setVerifyingExternal(true);
    setRightTab('verify');
    try {
      const res = await fetch('/api/chem/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          formula: structureCheck.formula,
          name: activeMolecule.name,
          atomCount: activeMolecule.atoms.length,
          bondCount: activeMolecule.bonds.length,
        }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) {
        setExternalReport({
          queryFormula: structureCheck.formula,
          localReference: {
            found: activeMolecule.source === 'verified_reference',
            name: activeMolecule.name,
            formula: structureCheck.formula,
            iupacName: activeMolecule.iupacName,
            atomCount: activeMolecule.atoms.length,
            bondCount: activeMolecule.bonds.length,
          },
          pubchem: {
            found: Boolean(activeMolecule.pubchemCid),
            has3dConformer: activeMolecule.source === 'pubchem_3d' || activeMolecule.source === 'verified_reference',
            cid: activeMolecule.pubchemCid,
            url: activeMolecule.pubchemCid
              ? `https://pubchem.ncbi.nlm.nih.gov/compound/${activeMolecule.pubchemCid}`
              : `https://pubchem.ncbi.nlm.nih.gov/#query=${encodeURIComponent(structureCheck.formula)}`,
            message: 'Kiểm chứng nội bộ hoàn tất; mở liên kết PubChem hoặc MolView bên dưới để đối chiếu trực tiếp.',
          },
          rcsb: {
            found: false,
            url: `https://www.rcsb.org/search?q=${encodeURIComponent(structureCheck.formula)}`,
            message: 'Tra cứu trực tiếp trên RCSB PDB qua liên kết bên dưới.',
          },
          externalPortals: [
            {
              name: 'MolView 3D (molview.org)',
              url: `https://molview.org/?q=${encodeURIComponent(structureCheck.formula)}`,
              description: 'Mở cấu trúc 2D/3D trên MolView',
            },
            {
              name: 'RCSB Protein Data Bank (PDB)',
              url: 'https://www.rcsb.org/',
              description: 'Từ điển phối tử hoá học RCSB',
            },
          ],
          checkedAt: new Date().toISOString(),
        });
        return;
      }
      const data = (await res.json()) as { report?: ExternalVerificationReport };
      if (data.report) {
        setExternalReport(data.report);
      }
    } catch {
      flashBanner('error', 'Không kết nối được máy chủ kiểm chứng; đã hiển thị đối chiếu hoá trị cục bộ.');
    } finally {
      setVerifyingExternal(false);
    }
  }, [activeMolecule, structureCheck.formula, flashBanner]);

  const handleSelectPayload = useCallback(
    (payload: RaycastSelectionPayload) => {
      if (payload.kind === 'empty') {
        if (toolMode === 'bond') {
          setBondDraftAtomId(null);
        } else if (toolMode === 'select' || toolMode === 'drag') {
          setSelectedAtomIds([]);
          setSelectedBond(null);
        }
        return;
      }

      if (payload.kind === 'bond' && typeof payload.bondId === 'number') {
        if (toolMode === 'bond' && activeMolecule) {
          const nextMol = cycleOrRemoveBond(activeMolecule, payload.bondId);
          applyEditedMolecule(nextMol, { preserveCamera: true });
          flashBanner('info', 'Đã đổi bậc liên kết (1 → 2 → 3 → Xoá).');
          return;
        }
        const foundBond = activeMolecule?.bonds.find((b) => b.id === payload.bondId) ?? null;
        setSelectedBond(foundBond);
        setSelectedAtomIds([]);
        setRightTab('inspect');
        return;
      }

      if (payload.kind === 'atom' && typeof payload.atomId === 'number') {
        const atomId = payload.atomId;

        if (toolMode === 'bond' && activeMolecule) {
          if (bondDraftAtomId === null) {
            setBondDraftAtomId(atomId);
            setSelectedAtomIds([atomId]);
          } else if (bondDraftAtomId === atomId) {
            setBondDraftAtomId(null);
          } else {
            const exists = activeMolecule.bonds.some(
              (b) =>
                (b.a === bondDraftAtomId && b.b === atomId) ||
                (b.a === atomId && b.b === bondDraftAtomId)
            );
            if (exists) {
              flashBanner('info', 'Hai nguyên tử này đã có liên kết — hãy click trực tiếp vào que nối để đổi bậc.');
              setBondDraftAtomId(null);
            } else {
              const nextMol = createCovalentBond(
                activeMolecule,
                bondDraftAtomId,
                atomId,
                1,
                false
              );
              applyEditedMolecule(nextMol, { preserveCamera: true });
              flashBanner('info', `Đã nối liên kết giữa #${bondDraftAtomId + 1} và #${atomId + 1}.`);
            }
          }
          return;
        }

        setSelectedBond(null);
        setSelectedAtomIds([atomId]);
        if (toolMode !== 'drag') {
          setRightTab('inspect');
        }

        if (toolMode === 'distance') {
          setMeasureAtomIds((prev) => (prev.length >= 2 ? [atomId] : [...prev, atomId]));
        } else if (toolMode === 'angle') {
          setMeasureAtomIds((prev) => (prev.length >= 3 ? [atomId] : [...prev, atomId]));
        }
      }
    },
    [activeMolecule, toolMode, bondDraftAtomId, applyEditedMolecule, flashBanner]
  );

  const selectedAtom = useMemo(() => {
    if (!activeMolecule || selectedAtomIds.length === 0) return null;
    return activeMolecule.atoms.find((a) => a.id === selectedAtomIds[0]) ?? null;
  }, [activeMolecule, selectedAtomIds]);

  const handleAddAnnotation = () => {
    if (!selectedAtom || !annotationDraft.trim()) return;
    const nextNote: MolecularSceneAnnotation = {
      id: `ann_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      atomId: selectedAtom.id,
      text: annotationDraft.trim(),
      createdAt: new Date().toISOString(),
    };
    setSceneDoc((prev) => ({
      ...prev,
      annotations: [...prev.annotations, nextNote],
      updated_at: new Date().toISOString(),
    }));
    setAnnotationDraft('');
    flashBanner('info', `Đã ghim chú thích lên ${selectedAtom.element}${selectedAtom.id + 1}.`);
  };

  const handleRemoveAnnotation = (annId: string) => {
    setSceneDoc((prev) => ({
      ...prev,
      annotations: prev.annotations.filter((a) => a.id !== annId),
      updated_at: new Date().toISOString(),
    }));
  };

  const buildCurrentSnapshotDoc = useCallback((): MolecularSceneDocument => {
    const camSnap = viewportRef.current?.getCameraSnapshot();
    return {
      ...sceneDoc,
      camera: camSnap ?? sceneDoc.camera,
      generator_version: STUDIO_GENERATOR_VERSION,
      updated_at: new Date().toISOString(),
    };
  }, [sceneDoc]);

  const handleSaveModel = async (): Promise<SavedMolecularModelEntity | null> => {
    const snapshot = buildCurrentSnapshotDoc();
    setSaving(true);
    try {
      const result = await saveChemModel({
        name: snapshot.title || 'Mô hình phân tử',
        model_type: snapshot.model_type,
        configuration_json: JSON.stringify(snapshot.configuration),
        scene_data_json: JSON.stringify(snapshot),
        generator_version: snapshot.generator_version,
        formula: activeMolecule?.formula,
        atomCount: activeMolecule?.atoms.length,
      });
      await fetchSavedModels();
      flashBanner(
        'info',
        result.storage === 'server'
          ? `Đã lưu mô hình "${result.model.name}" lên máy chủ.`
          : `Đã lưu mô hình "${result.model.name}" vào bộ nhớ trình duyệt.`
      );
      return result.model;
    } catch {
      flashBanner('error', 'Không thể lưu mô hình hiện tại.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateModel = async (entity: SavedMolecularModelEntity) => {
    try {
      await duplicateChemModel(entity);
      await fetchSavedModels();
      flashBanner('info', `Đã nhân bản "${entity.name}".`);
    } catch {
      flashBanner('error', 'Không thể nhân bản mô hình.');
    }
  };

  const confirmDeleteModel = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteChemModel(target.id);
      await fetchSavedModels();
      flashBanner('info', `Đã xoá "${target.name}".`);
    } catch {
      flashBanner('error', 'Không thể xoá mô hình.');
    }
  };

  const handleExport = async (kind: 'png' | 'glb' | 'obj' | 'stl' | 'json') => {
    const vp = viewportRef.current;
    if (!vp) return;
    const base = activeMolecule?.canonicalFormula || sceneDoc.title || 'molecule';
    try {
      if (kind === 'png') {
        await vp.exportPng(base);
        flashBanner('info', 'Đã xuất ảnh PNG góc nhìn hiện tại.');
      } else if (kind === 'glb') {
        const bytes = await vp.exportGlb(base);
        flashBanner('info', `Đã xuất file GLB (${(bytes / 1024).toFixed(1)} KB).`);
      } else if (kind === 'obj') {
        const bytes = vp.exportObj(base);
        flashBanner('info', `Đã xuất file OBJ (${(bytes / 1024).toFixed(1)} KB).`);
      } else if (kind === 'stl') {
        const bytes = vp.exportStl(base);
        flashBanner('info', `Đã xuất file STL (${(bytes / 1024).toFixed(1)} KB).`);
      } else {
        const snap = buildCurrentSnapshotDoc();
        vp.exportJson(snap, base);
        flashBanner('info', 'Đã xuất Scene JSON (kèm camera, ánh sáng và chú thích).');
      }
    } catch (err) {
      flashBanner('error', err instanceof Error ? err.message : 'Xuất tệp thất bại.');
    }
  };

  const panelBg = isLight
    ? 'border-slate-300 bg-white text-slate-900'
    : 'border-cyan-500/20 bg-[#0B1220] text-slate-100';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  if (!clientReady) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        <div className="animate-pulse space-y-4">
          <div className="h-12 rounded-xl bg-secondary" />
          <div className="h-[520px] rounded-xl border border-border bg-card" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-[calc(100vh-4rem)] transition-colors ${
        isLight
          ? 'bg-[#F1F5F9] text-slate-900'
          : 'bg-[#070B14] text-slate-100'
      }`}
      style={{
        backgroundImage: isLight
          ? 'linear-gradient(to right, rgba(15,23,42,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.04) 1px, transparent 1px)'
          : 'linear-gradient(to right, rgba(34,211,238,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.045) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      {/* Studio Workspace Sub-header */}
      <div
        className={`border-b ${
          isLight
            ? 'border-slate-300 bg-white/95 text-slate-900'
            : 'border-cyan-500/20 bg-[#080F1D]/95 text-slate-100'
        }`}
      >
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-cyan-400">
              <Atom className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight sm:text-lg">
                  3D Molecular Studio
                </h1>
                <span className="rounded border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-400">
                  CPK · Three.js
                </span>
              </div>
              <p className={`text-[11px] ${mutedText}`}>
                Phòng lab cấu trúc phân tử 3D tương tác dành cho học sinh & sinh viên hoá học
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Model Adapter Switcher (Demonstrates Zero-UI-Change Schema Extensibility) */}
            <div className="flex items-center gap-1.5">
              <span className={`hidden text-[11px] sm:inline ${mutedText}`}>Hệ mô hình:</span>
              <select
                value={sceneDoc.model_type}
                onChange={(e) => handleAdapterChange(e.target.value)}
                className={`h-8 rounded-md border px-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-cyan-400/60 ${
                  isLight
                    ? 'border-slate-300 bg-white text-slate-900'
                    : 'border-cyan-500/30 bg-[#070B14] text-cyan-100'
                }`}
              >
                {adapters.map((a) => (
                  <option key={a.model_id} value={a.model_id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggleTheme}
              className={
                isLight
                  ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
              }
            >
              {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-cyan-300" />}
              <span>{isLight ? 'Navy tối' : 'Nền sáng'}</span>
            </Button>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[1600px] space-y-4 px-4 py-4 sm:px-6">
        {statusBanner && (
          <div
            className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-xs ${
              statusBanner.kind === 'error'
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0" />
              <span>{statusBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="rounded p-0.5 opacity-75 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Collapsible Periodic Element Palette & Fragment Grafting Workspace */}
        {sceneDoc.model_type === 'molecule_3d' && (
          <ElementPaletteDrawer
            isLight={isLight}
            activeMolecule={activeMolecule}
            liveFormula={liveFormula}
            autoBondOnDrag={autoBondOnDrag}
            onToggleAutoBondOnDrag={setAutoBondOnDrag}
            onAddElement={handleAddElement}
            onGraftFragment={handleGraftFragment}
            onGraftPreset={handleGraftPreset}
            onSaturateHydrogens={handleSaturateHydrogens}
            onRelaxGeometry={handleRelaxGeometry}
            onClearScene={handleClearScene}
          />
        )}

        {/* 3-Column Studio Workspace */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[295px_minmax(0,1fr)_350px]">
          {/* LEFT PANEL: Formula Query, Verification Source Badge & Verified Presets */}
          <section className={`flex flex-col gap-3 rounded-xl border p-3.5 ${panelBg}`}>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                Nguồn phân tử 3D (PubChem · MolView · No-AI)
              </h2>
              <p className={`mt-1 text-[11px] ${mutedText}`}>
                Nhập công thức (C5H10O5, H2O, C6H6, aspirin...). Nếu nguồn ngoài chưa có 3D, hệ tự dựng bằng VSEPR &amp; Cơ học phân tử.
              </p>
            </div>

            <form onSubmit={handleFormulaSearch} className="flex gap-1.5">
              <Input
                value={formulaQuery}
                onChange={(e) => setFormulaQuery(e.target.value)}
                placeholder="VD: C5H10O5, CH4, caffeine"
                className={`h-9 text-xs ${
                  isLight ? 'border-slate-300 bg-slate-50 text-slate-900' : ''
                }`}
              />
              <Button type="submit" size="sm" variant="default" disabled={searching} className="h-9 shrink-0">
                <Search className="h-3.5 w-3.5" />
                <span>{searching ? 'Đang tìm...' : 'Tìm'}</span>
              </Button>
            </form>

            {/* Active Molecule Truthfulness Card + MolView + No-AI Explanation */}
            {sceneDoc.model_type === 'molecule_3d' && (
              <div
                className={`rounded-lg border p-3 text-xs space-y-2.5 ${
                  isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                }`}
              >
                {activeMolecule ? (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-sm font-bold text-cyan-400">
                          {liveFormula}
                        </span>
                        <h3 className="mt-0.5 truncate font-semibold">{activeMolecule.name}</h3>
                        <p className={`truncate text-[11px] ${mutedText}`}>{activeMolecule.iupacName}</p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          activeMolecule.source === 'verified_reference'
                            ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                            : activeMolecule.source === 'pubchem_3d'
                              ? 'border border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                              : activeMolecule.source === 'molview_3d'
                                ? 'border border-sky-500/40 bg-sky-500/15 text-sky-300'
                                : 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>
                          {activeMolecule.source === 'verified_reference'
                            ? 'Chuẩn đối chiếu'
                            : activeMolecule.source === 'pubchem_3d'
                              ? 'PubChem 3D'
                              : activeMolecule.source === 'molview_3d'
                                ? 'MolView 3D'
                                : 'Dựng No-AI VSEPR'}
                        </span>
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 border-t border-slate-700/40 pt-2 text-[11px] font-mono">
                      <div>
                        <span className={`block text-[10px] ${mutedText}`}>Nguyên tử</span>
                        <span>{activeMolecule.atoms.length}</span>
                      </div>
                      <div>
                        <span className={`block text-[10px] ${mutedText}`}>Liên kết</span>
                        <span>{activeMolecule.bonds.length}</span>
                      </div>
                      <div>
                        <span className={`block text-[10px] ${mutedText}`}>Khối lượng</span>
                        <span>{activeMolecule.molecularWeight.toFixed(2)}</span>
                      </div>
                    </div>

                    <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                      {activeMolecule.sourceDetail}
                    </p>

                    {isomerNote && (
                      <p className="rounded border border-cyan-500/25 bg-cyan-500/5 px-2 py-1.5 text-[10.5px] leading-relaxed text-cyan-200/90">
                        {isomerNote}
                      </p>
                    )}

                    {forceFieldMetrics && (
                      <div className="grid grid-cols-2 gap-1.5 rounded border border-cyan-500/20 bg-cyan-950/20 p-2 font-mono text-[10px]">
                        <div>
                          <span className={`block ${mutedText}`}>E lò xo (Bond)</span>
                          <span className="text-cyan-300">{forceFieldMetrics.bondEnergyKcal} kcal/mol</span>
                        </div>
                        <div>
                          <span className={`block ${mutedText}`}>E góc VSEPR</span>
                          <span className="text-cyan-300">{forceFieldMetrics.angleEnergyKcal} kcal/mol</span>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/40 pt-2">
                      <a
                        href={`https://molview.org/?q=${encodeURIComponent(formulaQuery.trim() || liveFormula)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-400 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Mở trên MolView</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setShowNoAiExplainer((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-300 hover:underline"
                      >
                        <Cpu className="h-3 w-3" />
                        <span>{showNoAiExplainer ? 'Ẩn cơ chế No-AI' : 'Cách dựng 3D (No AI)'}</span>
                      </button>
                    </div>

                    {showNoAiExplainer && (
                      <div className="space-y-1.5 rounded border border-cyan-500/30 bg-[#040814] p-2.5 text-[10.5px] leading-relaxed text-slate-300">
                        <p>
                          <strong className="text-cyan-300">1. VSEPR &amp; Cơ học phân tử (Force Fields):</strong>{' '}
                          Nguyên tử được mô hình hoá thành quả cầu mang khối lượng mᵢ; liên kết là lò xo Hooke có độ dài cân bằng r₀, độ cứng k_b và góc VSEPR θ₀ (180°, 120°, 109.5°).
                        </p>
                        <p>
                          <strong className="text-cyan-300">2. Động lực học phân tử &amp; Lượng tử (MD / DFT):</strong>{' '}
                          Bộ giải tích phân trực tiếp định luật Newton (F = m·a = −∇V) để tối ưu thế năng tổng E = V_bond + V_angle + V_steric, mô phỏng mặt thế năng xuất phát từ phương trình Schrödinger / DFT mà hoàn toàn không dùng AI.
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-400">
                      Chưa có cấu trúc 3D cho truy vấn này
                    </p>
                    <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                      {emptyNotice ||
                        'Hãy nhập công thức hoá học hợp lệ (VD: C5H10O5, C6H6) hoặc mở Bảng nguyên tố ở trên.'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Verified Presets List */}
            <div className="flex flex-1 flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  Thư viện đã kiểm chứng ({VERIFIED_MOLECULE_PRESETS.length})
                </span>
              </div>
              <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
                {VERIFIED_MOLECULE_PRESETS.map((preset) => {
                  const isCurrent =
                    sceneDoc.model_type === 'molecule_3d' && activeMolecule?.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        isCurrent
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : isLight
                            ? 'border-slate-200 bg-slate-50 hover:border-cyan-500/50 hover:bg-slate-100'
                            : 'border-slate-800 bg-[#080F1D] hover:border-cyan-500/40 hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{preset.name}</span>
                        <span className="font-mono text-[11px] font-bold text-cyan-400">
                          {preset.formula}
                        </span>
                      </div>
                      <div className={`mt-0.5 flex items-center justify-between text-[10px] ${mutedText}`}>
                        <span>{preset.category}</span>
                        <span>
                          {preset.atoms.length} ng.tử · {preset.bonds.length} lk
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* CENTER PANEL: Modular 3D Viewport + Intermolecular 3D Controls + Live 2D Formula Sync + Export */}
          <section className="flex flex-col gap-3">
            {/* 3D Intermolecular & Multimolecular Interaction Strip */}
            {sceneDoc.model_type === 'molecule_3d' && (
              <div className={`rounded-xl border px-3.5 py-2.5 ${panelBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Tương tác đa phân tử 3D:
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'none', label: 'Đơn phân tử' },
                        { id: 'hydrogen_bond', label: 'Liên kết Hydrogen' },
                        { id: 'dipole_dipole', label: 'Lưỡng cực – Lưỡng cực' },
                        { id: 'vdw_london', label: 'Van der Waals (London)' },
                        { id: 'ion_dipole', label: 'Ion – Lưỡng cực' },
                      ] as const
                    ).map((opt) => {
                      const active = intermolecularMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setIntermolecularMode(opt.id)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                              : isLight
                                ? 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                : 'border-slate-700 bg-[#080F1D] text-slate-300 hover:border-cyan-500/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {intermolecularPlan && (
                  <div
                    className={`mt-2.5 rounded-lg border px-3 py-2.5 text-[11px] leading-relaxed ${
                      intermolecularPlan.supported
                        ? isLight
                          ? 'border-violet-300 bg-violet-50/70 text-slate-800'
                          : 'border-violet-500/35 bg-violet-950/25'
                        : isLight
                          ? 'border-amber-300 bg-amber-50/80 text-slate-800'
                          : 'border-amber-500/40 bg-amber-950/25'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong
                        className={
                          intermolecularPlan.supported
                            ? isLight
                              ? 'text-violet-800'
                              : 'text-violet-200'
                            : isLight
                              ? 'text-amber-800'
                              : 'text-amber-300'
                        }
                      >
                        {intermolecularPlan.title}
                      </strong>
                      <span className="font-mono text-[10.5px] font-semibold tabular-nums text-cyan-400">
                        Năng lượng: {intermolecularPlan.energyRangeKjMol}
                      </span>
                    </div>

                    {intermolecularPlan.supported && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-y border-slate-500/20 py-2">
                        <div className="inline-flex items-center rounded-md border border-slate-600/40 p-0.5 text-[10.5px]">
                          <button
                            type="button"
                            onClick={() => setIntermolecularArrangement('pair')}
                            className={`rounded px-2 py-0.5 font-medium transition-colors ${
                              intermolecularArrangement === 'pair'
                                ? 'bg-cyan-500/25 text-cyan-300'
                                : mutedText
                            }`}
                          >
                            Cặp 2 phân tử
                          </button>
                          <button
                            type="button"
                            onClick={() => setIntermolecularArrangement('cluster')}
                            className={`rounded px-2 py-0.5 font-medium transition-colors ${
                              intermolecularArrangement === 'cluster'
                                ? 'bg-cyan-500/25 text-cyan-300'
                                : mutedText
                            }`}
                          >
                            Cụm mạng đa phân tử 3D
                          </button>
                        </div>

                        <label className="flex flex-1 min-w-[200px] items-center gap-2 text-[10.5px]">
                          <span className={`shrink-0 ${mutedText}`}>Khoảng cách Δd:</span>
                          <input
                            type="range"
                            min={-0.5}
                            max={1.5}
                            step={0.05}
                            value={intermolecularOffset}
                            onChange={(e) => setIntermolecularOffset(Number(e.target.value))}
                            className="h-1.5 flex-1 accent-cyan-400"
                          />
                          <span className="w-16 text-right font-mono tabular-nums text-cyan-400">
                            {intermolecularOffset >= 0
                              ? `+${intermolecularOffset.toFixed(2)}`
                              : intermolecularOffset.toFixed(2)}{' '}
                            Å
                          </span>
                          {intermolecularOffset !== 0 && (
                            <button
                              type="button"
                              onClick={() => setIntermolecularOffset(0)}
                              className="text-[10px] underline decoration-dotted hover:text-cyan-400"
                            >
                              Đặt lại
                            </button>
                          )}
                        </label>
                      </div>
                    )}

                    <p className={`mt-1.5 ${mutedText}`}>
                      {intermolecularPlan.supported
                        ? intermolecularPlan.mechanism
                        : intermolecularPlan.reasonIfUnsupported}
                    </p>

                    {intermolecularPlan.supported && (
                      <p
                        className={`mt-1 text-[10.5px] font-medium ${
                          intermolecularPlan.potentialRegime === 'repulsive'
                            ? 'text-rose-400'
                            : intermolecularPlan.potentialRegime === 'weak_attractive'
                              ? 'text-amber-400'
                              : isLight
                                ? 'text-emerald-700'
                                : 'text-emerald-300'
                        }`}
                      >
                        Trạng thái lực tương tác: {intermolecularPlan.potentialNote}
                      </p>
                    )}

                    <p className={`mt-1 text-[10.5px] ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                      <strong className="text-cyan-400">Cấu trúc &amp; sắp xếp (VI.4):</strong>{' '}
                      {intermolecularPlan.structureImpact}
                    </p>
                    <p className={`mt-0.5 text-[10.5px] ${mutedText}`}>
                      <strong>Ảnh hưởng tính chất:</strong> {intermolecularPlan.physicalEffect}
                    </p>
                  </div>
                )}
              </div>
            )}

            <MolecularViewport
              ref={viewportRef}
              sceneDoc={sceneDoc}
              molecule={activeMolecule}
              emptyNoticeText={emptyNotice}
              toolMode={toolMode}
              onToolModeChange={(mode) => {
                setToolMode(mode);
                setMeasureAtomIds([]);
                setBondDraftAtomId(null);
              }}
              autoBondOnDrag={autoBondOnDrag}
              bondDraftAtomId={bondDraftAtomId}
              selectedAtomIds={selectedAtomIds}
              measureAtomIds={measureAtomIds}
              hiddenAtomIds={hiddenAtomIds}
              isolatedAtomIds={isolatedAtomIds}
              measurement={measurement}
              intermolecularPlan={intermolecularPlan}
              selectedAngleHighlight={selectedAngleHighlight}
              onSelectPayload={handleSelectPayload}
              onAtomDragCommit={handleAtomDragCommit}
              onDeleteSelectedAtoms={handleDeleteSelectedAtoms}
              onHideSelection={() => {
                setHiddenAtomIds((prev) => {
                  const next = new Set(prev);
                  selectedAtomIds.forEach((id) => next.add(id));
                  return next;
                });
              }}
              onIsolateSelection={() => {
                if (selectedAtomIds.length > 0) {
                  setIsolatedAtomIds(new Set(selectedAtomIds));
                }
              }}
              onRestoreVisibility={() => {
                setHiddenAtomIds(new Set());
                setIsolatedAtomIds(null);
              }}
              onCameraCommit={(_snap: CameraSnapshot) => {
                // Camera snapshot is read lazily on save/export via viewportRef so dragging never triggers React re-renders
              }}
              onToggleProjection={() => {
                setSceneDoc((prev) => ({
                  ...prev,
                  camera: {
                    ...prev.camera,
                    projection:
                      prev.camera.projection === 'perspective' ? 'orthographic' : 'perspective',
                  },
                }));
              }}
              onStatsChange={setStats}
              skipNextAutoFitRef={skipNextAutoFitRef}
            />

            {/* Synchronized Chemical Formulas Panel (CTPT / CTCT / Lewis / Electron <-> 3D) */}
            {sceneDoc.model_type === 'molecule_3d' && (
              <ChemicalFormulasPanel
                molecule={activeMolecule}
                isLight={isLight}
                selectedAtomIds={selectedAtomIds}
                selectedBond={selectedBond}
                onSelectAtomFrom2D={(atomId) => {
                  setSelectedBond(null);
                  setSelectedAtomIds([atomId]);
                  setRightTab('inspect');
                }}
                onSelectBondFrom2D={(bondId) => {
                  const found = activeMolecule?.bonds.find((b) => b.id === bondId) ?? null;
                  setSelectedBond(found);
                  setSelectedAtomIds([]);
                  setRightTab('inspect');
                }}
                onLoadMolecule={handleSelectPreset}
              />
            )}

            {/* Export Row */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${panelBg}`}
            >
              <div className="flex items-center gap-2 text-xs">
                <Download className="h-4 w-4 text-cyan-400" />
                <span className="font-semibold">Xuất mô hình & dữ liệu cảnh:</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['png', 'glb', 'obj', 'stl', 'json'] as const).map((fmt) => (
                  <Button
                    key={fmt}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleExport(fmt)}
                    className={`h-8 font-mono text-[11px] uppercase ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                        : 'border-cyan-500/30 bg-[#080F1D] text-cyan-200 hover:bg-cyan-500/15'
                    }`}
                  >
                    <FileCode2 className="h-3 w-3" />
                    <span>.{fmt}</span>
                  </Button>
                ))}
              </div>
            </div>
          </section>

          {/* RIGHT PANEL: Schema-Auto-Generated Controls, Inspector & Chemical Verification */}
          <aside className={`flex flex-col rounded-xl border p-3.5 ${panelBg}`}>
            <Tabs
              value={rightTab}
              onValueChange={(v) => setRightTab(v as 'schema' | 'inspect' | 'verify')}
              className="flex h-full flex-col"
            >
              <TabsList
                className={`grid w-full grid-cols-3 ${
                  isLight ? 'bg-slate-200/80' : 'bg-[#070B14]'
                }`}
              >
                <TabsTrigger
                  value="schema"
                  className={
                    rightTab === 'schema'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : mutedText
                  }
                >
                  Tham số
                </TabsTrigger>
                <TabsTrigger
                  value="inspect"
                  className={
                    rightTab === 'inspect'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : mutedText
                  }
                >
                  Đo &amp; Sửa
                </TabsTrigger>
                <TabsTrigger
                  value="verify"
                  className={
                    rightTab === 'verify'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : mutedText
                  }
                >
                  Kiểm chứng
                </TabsTrigger>
              </TabsList>

              <TabsContent value="schema" className="mt-3 max-h-[590px] overflow-y-auto pr-1">
                <SchemaConfigPanel
                  adapter={activeAdapter}
                  sceneDoc={sceneDoc}
                  isLight={isLight}
                  validationErrors={validation.valid ? [] : validation.errors}
                  onChangeConfig={(fieldId, val) => {
                    setSceneDoc((prev) => ({
                      ...prev,
                      configuration: {
                        ...prev.configuration,
                        [fieldId]: val,
                      },
                      updated_at: new Date().toISOString(),
                    }));
                  }}
                  onChangeEnvironment={(patch) => {
                    setSceneDoc((prev) => ({
                      ...prev,
                      environment: { ...prev.environment, ...patch },
                      updated_at: new Date().toISOString(),
                    }));
                  }}
                  onChangeLighting={(preset: LightingPreset) => {
                    setSceneDoc((prev) => ({
                      ...prev,
                      lighting: { preset },
                      updated_at: new Date().toISOString(),
                    }));
                  }}
                  onChangeMaterial={(preset: MaterialPreset) => {
                    setSceneDoc((prev) => ({
                      ...prev,
                      material: { preset },
                      updated_at: new Date().toISOString(),
                    }));
                  }}
                />
              </TabsContent>

              <TabsContent value="inspect" className="mt-3 space-y-3.5 max-h-[590px] overflow-y-auto pr-1">
                {/* Measurement Box */}
                <div
                  className={`rounded-lg border p-3 text-xs ${
                    isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Đo khoảng cách & góc
                    </span>
                    {measureAtomIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMeasureAtomIds([])}
                        className="text-[11px] text-cyan-400 hover:underline"
                      >
                        Xoá đo
                      </button>
                    )}
                  </div>
                  {measurement ? (
                    <div className="mt-2 rounded border border-amber-500/40 bg-amber-500/10 p-2.5">
                      <p className="text-[11px] text-amber-300">
                        {measurement.kind === 'distance' ? 'Khoảng cách liên nguyên tử' : 'Góc liên kết'}:{' '}
                        <span className="font-mono font-bold">
                          {measurement.atomLabels.join(' – ')}
                        </span>
                      </p>
                      <p className="mt-1 font-mono text-lg font-bold text-amber-200">
                        {measurement.value.toFixed(measurement.kind === 'distance' ? 4 : 2)}{' '}
                        {measurement.unit}
                      </p>
                    </div>
                  ) : (
                    <p className={`mt-1.5 text-[11px] leading-relaxed ${mutedText}`}>
                      Chọn công cụ <strong>Đo khoảng cách</strong> (click 2 nguyên tử) hoặc{' '}
                      <strong>Đo góc</strong> (click 3 nguyên tử A–B–C) ở thanh dưới viewport.
                    </p>
                  )}
                </div>

                {/* Selected Atom Inspector */}
                {selectedAtom && (
                  <div
                    className={`rounded-lg border p-3 text-xs ${
                      isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                    }`}
                  >
                    {(() => {
                      const el = getElementBySymbol(selectedAtom.element);
                      return (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-4 w-4 rounded-full border border-white/40"
                                style={{ backgroundColor: el.cpkColor }}
                              />
                              <span className="font-semibold">
                                {el.nameVi} ({el.symbol}
                                {selectedAtom.id + 1})
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-cyan-400">
                              Z = {el.atomicNumber}
                            </span>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            <div>Khối lượng: {el.atomicMass.toFixed(3)} u</div>
                            <div>Cộng hoá trị: {el.covalentRadius.toFixed(2)} Å</div>
                            <div>van der Waals: {el.vdwRadius.toFixed(2)} Å</div>
                            <div>
                              Toạ độ: ({selectedAtom.x.toFixed(2)}, {selectedAtom.y.toFixed(2)},{' '}
                              {selectedAtom.z.toFixed(2)})
                            </div>
                          </div>

                          {/* Pin Annotation onto Selected Atom */}
                          <div className="mt-3 border-t border-slate-700/40 pt-2.5">
                            <label className="block text-[11px] font-medium">
                              Ghim chú thích lên {el.symbol}
                              {selectedAtom.id + 1}
                            </label>
                            <div className="mt-1.5 flex gap-1.5">
                              <Input
                                value={annotationDraft}
                                onChange={(e) => setAnnotationDraft(e.target.value)}
                                placeholder="VD: Cặp electron tự do"
                                className={`h-8 text-xs ${
                                  isLight ? 'border-slate-300 bg-white text-slate-900' : ''
                                }`}
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="default"
                                className="h-8 shrink-0"
                                onClick={handleAddAnnotation}
                              >
                                <Pin className="h-3 w-3" />
                                <span>Ghim</span>
                              </Button>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                {/* Selected Bond Inspector */}
                {selectedBond && activeMolecule && (
                  <div
                    className={`rounded-lg border p-3 text-xs ${
                      isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                    }`}
                  >
                    {(() => {
                      const a = activeMolecule.atoms.find((x) => x.id === selectedBond.a);
                      const b = activeMolecule.atoms.find((x) => x.id === selectedBond.b);
                      if (!a || !b) return null;
                      const dist = computeBondDistanceAngstrom(a, b);
                      const analysis = analyzeBond(activeMolecule, selectedBond);
                      const orderLabel =
                        selectedBond.aromatic
                          ? 'Liên kết thơm (bậc 1,5)'
                          : selectedBond.order === 3
                            ? 'Liên kết ba (≡)'
                            : selectedBond.order === 2
                              ? 'Liên kết đôi (=)'
                              : 'Liên kết đơn (–)';
                      return (
                        <>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                            Thông số &amp; Năng lượng liên kết
                          </span>
                          <p className="mt-1 font-semibold">
                            {a.element}
                            {a.id + 1} – {b.element}
                            {b.id + 1} ({orderLabel})
                          </p>
                          <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            <div className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-1">
                              <span className={`block text-[10px] ${mutedText}`}>Độ dài liên kết</span>
                              <strong className="text-cyan-300">{dist.toFixed(4)} Å</strong>
                            </div>
                            <div className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1">
                              <span className={`block text-[10px] ${mutedText}`}>
                                Năng lượng ({analysis.energySource === 'verified_table' ? 'CRC/IUPAC' : 'Ước lượng'})
                              </span>
                              <strong className="text-amber-300">
                                {analysis.energyKjMol} kJ/mol ({analysis.energyEv} eV)
                              </strong>
                            </div>
                          </div>

                          <div className="mt-2 space-y-1 text-[11px]">
                            <div>
                              <span className={mutedText}>Loại liên kết hoá học: </span>
                              <strong className="text-cyan-300">{analysis.chemicalBondType}</strong>
                              {analysis.isDativeOrCoordinate && (
                                <span className="ml-1.5 rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-300">
                                  Cho – nhận / Phối trí
                                </span>
                              )}
                            </div>
                            <div>
                              <span className={mutedText}>Liên kết xen phủ: </span>
                              <strong>{analysis.overlapType}</strong>
                            </div>
                            <div>
                              <span className={mutedText}>Orbital tham gia: </span>
                              <span className="font-mono">{analysis.hybridizationSummary}</span>
                            </div>
                            <div>
                              <span className={mutedText}>Phân cực &amp; Tính ion: </span>
                              <span className="font-mono">
                                {analysis.polarityLabel} ({analysis.ionicPercent}% ion)
                              </span>
                            </div>
                            <div className="mt-1.5 rounded border border-slate-700/50 bg-slate-900/40 p-2 space-y-1">
                              <div className="text-[10.5px] font-semibold text-cyan-300">
                                Cấu trúc &amp; đặc điểm liên kết:
                              </div>
                              <div>
                                <span className={mutedText}>So sánh độ dài: </span>
                                <span className="font-mono">
                                  {analysis.actualLengthAngstrom.toFixed(3)} Å / tổng R = {analysis.covalentSumAngstrom.toFixed(3)} Å
                                </span>
                                <span className={`block text-[10px] ${mutedText}`}>
                                  ({analysis.lengthComparisonNote})
                                </span>
                              </div>
                              <div>
                                <span className={mutedText}>Quay quanh trục: </span>
                                <span>{analysis.rotationFreedom}</span>
                              </div>
                              <div>
                                <span className={mutedText}>Đối xứng orbital: </span>
                                <span>{analysis.orbitalSymmetry}</span>
                              </div>
                            </div>
                            <p className={`text-[10.5px] leading-relaxed ${mutedText}`}>
                              {analysis.compoundBondRole}
                            </p>
                          </div>

                          <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-700/40 pt-2">
                            {([1, 2, 3] as const).map((ord) => (
                              <button
                                key={ord}
                                type="button"
                                onClick={() => handleUpdateBondOrder(selectedBond.id, ord)}
                                className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                                  selectedBond.order === ord
                                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                                    : isLight
                                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                                      : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                {ord === 1 ? 'Đơn (1)' : ord === 2 ? 'Đôi (2)' : 'Ba (3)'}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => handleUpdateBondOrder(selectedBond.id, 0)}
                              className="rounded border border-red-500/40 px-2 py-0.5 text-[11px] text-red-400 hover:bg-red-950/40"
                            >
                              Xoá LK
                            </button>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                {/* Molecular Compound Bond Class & Total Energy Breakdown */}
                {activeMolecule && bondSummary && (
                  <div
                    className={`rounded-lg border p-3 text-xs ${
                      isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                    }`}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Loại liên kết hợp chất &amp; Năng lượng
                    </span>
                    <div className="mt-1.5 font-semibold text-cyan-300">
                      {bondSummary.compoundClass}
                    </div>
                    <p className={`mt-1 text-[11px] leading-relaxed ${mutedText}`}>
                      {bondSummary.compoundBondExplanation}
                    </p>

                    <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                      <div className="rounded border border-slate-700/60 px-2 py-1">
                        <span className={`block text-[10px] ${mutedText}`}>Tổng năng lượng LK</span>
                        <strong className="text-amber-300">
                          {bondSummary.totalEnergyKjMol} kJ/mol
                        </strong>
                        <span className={`block text-[10px] ${mutedText}`}>
                          ({bondSummary.totalEnergyEv} eV)
                        </span>
                      </div>
                      <div className="rounded border border-slate-700/60 px-2 py-1">
                        <span className={`block text-[10px] ${mutedText}`}>Xen phủ σ / π</span>
                        <strong className="text-cyan-300">
                          {bondSummary.sigmaCount} σ · {bondSummary.piCount} π
                        </strong>
                        <span className={`block text-[10px] ${mutedText}`}>
                          {bondSummary.bonds.length} liên kết
                        </span>
                      </div>
                    </div>

                    {bondSummary.bonds.length > 0 && (
                      <div className="mt-2 max-h-44 space-y-1 overflow-y-auto border-t border-slate-700/40 pt-2">
                        {bondSummary.bonds.map((item) => {
                          const rawBond = activeMolecule.bonds.find((b) => b.id === item.bondId);
                          const isSelected = selectedBond?.id === item.bondId;
                          return (
                            <button
                              key={item.bondId}
                              type="button"
                              onClick={() => rawBond && setSelectedBond(rawBond)}
                              className={`w-full rounded border px-2 py-1.5 text-left text-[11px] transition-colors ${
                                isSelected
                                  ? 'border-cyan-400 bg-cyan-500/15'
                                  : isLight
                                    ? 'border-slate-200 bg-white hover:border-cyan-400'
                                    : 'border-slate-800 bg-[#0B1220] hover:border-cyan-500/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 font-mono">
                                <span className="font-semibold">
                                  {item.label} ({item.aromatic ? 'thơm' : item.order === 3 ? '≡' : item.order === 2 ? '=' : '–'})
                                </span>
                                <span className="text-amber-300">{item.energyKjMol} kJ/mol</span>
                              </div>
                              <div className={`mt-0.5 text-[10px] ${mutedText}`}>
                                {item.chemicalBondType} · {item.overlapType}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* V.10: Molecular Geometry (VSEPR), Real 3D Bond Angles & Polarity */}
                {activeMolecule && (
                  <div
                    className={`rounded-lg border p-3 text-xs ${
                      isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                        Hình học VSEPR &amp; Góc liên kết
                      </span>
                      {selectedAngleHighlightId && (
                        <button
                          type="button"
                          onClick={() => setSelectedAngleHighlightId(null)}
                          className="text-[10.5px] text-amber-400 hover:underline"
                        >
                          Bỏ tô góc
                        </button>
                      )}
                    </div>

                    {/* Molecular Polarity Summary */}
                    <div className="mt-2 rounded border border-slate-700/50 px-2.5 py-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <strong
                          className={
                            geometryAnalysis.polarity.isPolar ? 'text-amber-300' : 'text-emerald-400'
                          }
                        >
                          {geometryAnalysis.polarity.polarityLabel}
                        </strong>
                      </div>
                      <p className={`mt-0.5 text-[10.5px] leading-relaxed ${mutedText}`}>
                        {geometryAnalysis.polarity.explanationVi}
                      </p>
                    </div>

                    {/* VSEPR Centers */}
                    {geometryAnalysis.centers.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        {geometryAnalysis.centers.slice(0, 4).map((c) => (
                          <div
                            key={c.centerAtomId}
                            className="rounded border border-cyan-500/25 bg-cyan-500/5 px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="flex items-center justify-between font-mono">
                              <strong className="text-cyan-300">
                                Tâm {c.centerLabel}: {c.vseprNotation} ({c.hybridization})
                              </strong>
                              <span className="text-amber-300">~{c.idealAngleDeg}°</span>
                            </div>
                            <div className="mt-0.5 font-medium">{c.molecularGeometry}</div>
                            <p className={`mt-0.5 text-[10px] leading-relaxed ${mutedText}`}>
                              {c.explanationVi}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Clickable Measured Bond Angles -> Highlights 3D Arc */}
                    {geometryAnalysis.angles.length > 0 ? (
                      <div className="mt-2 border-t border-slate-700/40 pt-2">
                        <div className={`mb-1.5 text-[10.5px] ${mutedText}`}>
                          Click góc bên dưới để tô sáng cung góc trong 3D:
                        </div>
                        <div className="max-h-36 space-y-1 overflow-y-auto">
                          {geometryAnalysis.angles.map((ang) => {
                            const active = selectedAngleHighlightId === ang.id;
                            return (
                              <button
                                key={ang.id}
                                type="button"
                                onClick={() =>
                                  setSelectedAngleHighlightId(active ? null : ang.id)
                                }
                                className={`w-full rounded border px-2 py-1 text-left font-mono text-[11px] transition-colors ${
                                  active
                                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                                    : isLight
                                      ? 'border-slate-200 bg-white hover:border-amber-400'
                                      : 'border-slate-800 bg-[#0B1220] hover:border-amber-400/50'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span>∠ {ang.label}</span>
                                  <strong className="text-amber-300">{ang.actualDeg.toFixed(1)}°</strong>
                                </div>
                                <div className={`font-sans text-[10px] ${mutedText}`}>
                                  {ang.deviationNote}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className={`mt-2 text-[10.5px] ${mutedText}`}>
                        Cần ít nhất một nguyên tử trung tâm gắn ≥ 2 liên kết để xác định góc liên kết.
                      </p>
                    )}
                  </div>
                )}

                {/* V.7: Reference Guide for Other Chemical Bond Types */}
                <div
                  className={`rounded-lg border p-3 text-xs ${
                    isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setShowOtherBondTypes((v) => !v)}
                    className="flex w-full items-center justify-between text-left"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Các loại liên kết hoá học khác ({OTHER_CHEMICAL_BOND_TYPES.length})
                    </span>
                    <span className="font-mono text-[10.5px] text-cyan-400">
                      {showOtherBondTypes ? 'Thu gọn' : 'Mở xem'}
                    </span>
                  </button>
                  {showOtherBondTypes && (
                    <div className="mt-2 space-y-2 border-t border-slate-700/40 pt-2">
                      {OTHER_CHEMICAL_BOND_TYPES.map((item) => (
                        <div
                          key={item.id}
                          className="rounded border border-slate-700/50 p-2 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-cyan-300">{item.name}</strong>
                            <span className="font-mono text-[10px] text-amber-300">
                              {item.energyRange}
                            </span>
                          </div>
                          <p className={`mt-1 text-[10.5px] ${mutedText}`}>{item.mechanism}</p>
                          <p className="mt-0.5 text-[10.5px]">
                            <span className={mutedText}>Đặc điểm: </span>
                            {item.characteristics}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-emerald-400">
                            VD: {item.examples}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {!selectedAtom && !selectedBond && (
                  <div
                    className={`rounded-lg border border-dashed p-3 text-center text-[11px] ${mutedText} ${
                      isLight ? 'border-slate-300' : 'border-slate-700'
                    }`}
                  >
                    Click lên nguyên tử hoặc từng dòng liên kết ở trên để xem chi tiết độ dài, lai hoá và gắn chú thích.
                  </div>
                )}

                {/* Persisted Scene Annotations List */}
                <div
                  className={`rounded-lg border p-3 text-xs ${
                    isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                  }`}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Chú thích đã ghim ({sceneDoc.annotations.length})
                  </span>
                  {sceneDoc.annotations.length === 0 ? (
                    <p className={`mt-1.5 text-[11px] ${mutedText}`}>Chưa có chú thích nào.</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {sceneDoc.annotations.map((ann) => (
                        <li
                          key={ann.id}
                          className="flex items-center justify-between gap-2 rounded border border-cyan-500/25 bg-cyan-500/5 px-2.5 py-1.5"
                        >
                          <span className="truncate">
                            <strong className="font-mono text-cyan-400">#{ann.atomId + 1}:</strong>{' '}
                            {ann.text}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveAnnotation(ann.id)}
                            className="text-slate-400 hover:text-red-400"
                            aria-label="Xoá chú thích"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="verify" className="mt-3 space-y-3 max-h-[590px] overflow-y-auto pr-1">
                {/* Local Valence & Bond Plausibility Verification */}
                <div
                  className={`rounded-lg border p-3 text-xs ${
                    isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Kiểm tra hoá trị &amp; liên kết</span>
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        structureCheck.overall === 'valid'
                          ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                          : structureCheck.overall === 'incomplete'
                            ? 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                            : 'border border-red-500/40 bg-red-500/15 text-red-400'
                      }`}
                    >
                      {structureCheck.overall === 'valid'
                        ? 'Hợp lệ'
                        : structureCheck.overall === 'incomplete'
                          ? 'Chưa bão hoà'
                          : 'Lỗi hoá trị'}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between font-mono text-[11px]">
                    <span>
                      CTPT: <strong className="text-cyan-400">{structureCheck.formula}</strong>
                    </span>
                    <span>
                      M = {structureCheck.molecularWeight.toFixed(2)} g/mol ·{' '}
                      {structureCheck.fragmentCount} mảnh
                    </span>
                  </div>

                  <ul className={`mt-2 space-y-1 text-[11px] leading-relaxed ${mutedText}`}>
                    {structureCheck.summaryMessages.map((msg, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        {structureCheck.overall === 'valid' ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        )}
                        <span>{msg}</span>
                      </li>
                    ))}
                  </ul>

                  {structureCheck.atomReports.length > 0 && (
                    <div className="mt-2.5 max-h-32 space-y-1 overflow-y-auto border-t border-slate-700/40 pt-2">
                      {structureCheck.atomReports.map((ar) => (
                        <div
                          key={ar.atomId}
                          className="flex items-center justify-between font-mono text-[10.5px]"
                        >
                          <span>{ar.label}</span>
                          <span
                            className={
                              ar.status === 'ok'
                                ? 'text-emerald-400'
                                : ar.status === 'under-valence'
                                  ? 'text-amber-300'
                                  : 'text-red-400'
                            }
                          >
                            {ar.message}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* External Multi-Source Verification (PubChem 3D, RCSB PDB, MolDraw, OpenClassroom) */}
                <div
                  className={`rounded-lg border p-3 text-xs ${
                    isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#080F1D]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Đối chiếu nguồn chuẩn
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      disabled={verifyingExternal || !activeMolecule || activeMolecule.atoms.length === 0}
                      onClick={handleRunExternalVerify}
                      className="h-7 text-[11px]"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      <span>{verifyingExternal ? 'Đang đối chiếu...' : 'Kiểm chứng ngay'}</span>
                    </Button>
                  </div>

                  {externalReport ? (
                    <div className="mt-2.5 space-y-2 text-[11px]">
                      <div className="rounded border border-slate-700/50 p-2">
                        <div className="font-semibold text-cyan-300">
                          PubChem 3D ({externalReport.queryFormula})
                        </div>
                        <p className={`mt-0.5 ${mutedText}`}>{externalReport.pubchem.message}</p>
                        {externalReport.pubchem.url && (
                          <a
                            href={externalReport.pubchem.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-cyan-400 hover:underline"
                          >
                            <span>Xem CID {externalReport.pubchem.cid} trên PubChem</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <div className="rounded border border-slate-700/50 p-2">
                        <div className="font-semibold text-cyan-300">RCSB PDB ChemComp</div>
                        <p className={`mt-0.5 ${mutedText}`}>{externalReport.rcsb.message}</p>
                        {externalReport.rcsb.url && (
                          <a
                            href={externalReport.rcsb.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-cyan-400 hover:underline"
                          >
                            <span>Xem ligand {externalReport.rcsb.compId} trên RCSB PDB</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className={`mt-1.5 text-[11px] ${mutedText}`}>
                      Bấm &ldquo;Kiểm chứng ngay&rdquo; để đối chiếu công thức ({structureCheck.formula})
                      với thư viện chuẩn, PubChem 3D và từ điển RCSB PDB.
                    </p>
                  )}

                  {/* Verified External Portals Requested by User */}
                  <div className="mt-3 border-t border-slate-700/40 pt-2.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-cyan-400">
                      Cổng kiểm chứng cấu trúc &amp; liên kết
                    </span>
                    <ul className="mt-1.5 space-y-1.5 text-[11px]">
                      {[
                        {
                          name: 'MolView 3D (molview.org)',
                          url: `https://molview.org/?q=${encodeURIComponent(formulaQuery.trim() || structureCheck.formula)}`,
                        },
                        {
                          name: 'MolDraw 3D Viewer',
                          url: 'https://www.moldraw.com/vi/tools/free-chem-tools/3d-molecular-model-viewer.html',
                        },
                        {
                          name: 'OpenClassroom Molecules',
                          url: 'https://openclassroom.edu.vn/molecules/',
                        },
                        {
                          name: 'RCSB Protein Data Bank (PDB)',
                          url: externalReport?.rcsb.url || 'https://www.rcsb.org/',
                        },
                      ].map((portal) => (
                        <li key={portal.name}>
                          <a
                            href={portal.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-cyan-400 hover:underline"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span>{portal.name}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </aside>
        </div>

        {/* BOTTOM WORKSPACE: Save / Insert-to-Notebook & Saved Models Library */}
        <section className={`rounded-xl border p-4 space-y-4 ${panelBg}`}>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                Tên mô hình:
              </label>
              <Input
                value={sceneDoc.title}
                onChange={(e) =>
                  setSceneDoc((prev) => ({
                    ...prev,
                    title: e.target.value,
                    updated_at: new Date().toISOString(),
                  }))
                }
                placeholder="Đặt tên cho scene 3D để lưu..."
                className={`h-9 max-w-md text-xs ${
                  isLight ? 'border-slate-300 bg-slate-50 text-slate-900' : ''
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={saving}
                onClick={handleSaveModel}
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Đang lưu...' : 'Lưu mô hình'}</span>
              </Button>
            </div>
          </div>

          <div className="border-t border-slate-700/40 pt-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Thư viện mô hình đã lưu ({savedModels.length})</span>
              </h3>
              {loadingSaved && <span className={`text-[11px] ${mutedText}`}>Đang tải...</span>}
            </div>

            {savedModels.length === 0 ? (
              <p className={`mt-2 text-xs ${mutedText}`}>
                Chưa có mô hình nào được lưu. Hãy bấm &ldquo;Lưu mô hình&rdquo; để
                lưu trạng thái phân tử, góc camera, ánh sáng và chú thích hiện tại.
              </p>
            ) : (
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {savedModels.map((item) => (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between gap-2.5 rounded-lg border p-3 ${
                      isLight
                        ? 'border-slate-200 bg-slate-50'
                        : 'border-slate-800 bg-[#080F1D]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold">{item.name}</span>
                        {item.formula && (
                          <span className="shrink-0 font-mono text-[11px] text-cyan-400">
                            {item.formula}
                          </span>
                        )}
                      </div>
                      <div className={`mt-1 flex items-center gap-2 font-mono text-[10px] ${mutedText}`}>
                        <span>{item.model_type}</span>
                        <span>·</span>
                        <span>{new Date(item.updated_at).toLocaleDateString('vi-VN')}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenSavedModel(item)}
                        className={`h-7 flex-1 text-[11px] ${
                          isLight
                            ? 'border-slate-300 text-slate-800'
                            : 'border-cyan-500/35 text-cyan-300 hover:bg-cyan-500/15'
                        }`}
                      >
                        <FolderOpen className="h-3 w-3" />
                        <span>Mở</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleDuplicateModel(item)}
                        title="Nhân bản"
                        className={`h-7 px-2 text-[11px] ${
                          isLight
                            ? 'border-slate-300 text-slate-700'
                            : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDeleteTarget(item)}
                        title="Xoá"
                        className={`h-7 px-2 text-[11px] ${
                          isLight
                            ? 'border-slate-300 text-red-600 hover:bg-red-50'
                            : 'border-slate-700 text-red-400 hover:bg-red-950/40'
                        }`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Delete Confirmation Dialog (Radix UI — no window.confirm) */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent
          className={
            isLight
              ? 'border-slate-300 bg-white text-slate-900'
              : 'border-cyan-500/30 bg-[#0B1220] text-slate-100'
          }
        >
          <DialogHeader>
            <DialogTitle>Xác nhận xoá mô hình 3D</DialogTitle>
          </DialogHeader>
          <p className={`mt-2 text-xs leading-relaxed ${mutedText}`}>
            Bạn có chắc chắn muốn xoá mô hình{' '}
            <strong className="text-cyan-400">{deleteTarget?.name}</strong>? Hành động này không
            thể hoàn tác.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteTarget(null)}
              className={
                isLight ? 'border-slate-300 text-slate-700' : 'border-slate-700 text-slate-300'
              }
            >
              Huỷ
            </Button>
            <Button type="button" variant="destructive" size="sm" onClick={confirmDeleteModel}>
              Xoá vĩnh viễn
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
