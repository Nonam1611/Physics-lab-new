import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Dna,
  Eye,
  EyeOff,
  Lock,
  Microscope,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Unlock,
} from 'lucide-react';
import { ORGANISM_PROFILES } from '../biology/bioCatalog';
import { computeGeneState, runScientificValidation } from '../biology/bioEngine';
import {
  CELLULAR_ACTIVITY_CATALOG,
  DEFAULT_ACTIVITY_PARAMS,
} from '../biology/cellularActivityCatalog';
import { EUKARYOTIC_STRUCTURE_REGISTRY } from '../biology/eukaryoticCatalog';
import type { P5PathwayStepSpec } from '../biology/nuclearCatalog';
import type { MolecularDisplayMode } from '../biology/GenomeMolecule3DViewport';
import type { ProcessSceneMode } from '../biology/Process3DViewport';
import {
  deleteCustomGeneRecord,
  loadCustomGeneRecords,
  saveCustomGeneRecord,
} from '../biology/customGeneStore';
import type { EvolutionTaskSpec } from '../biology/evolutionCatalog';
import {
  computeEvolutionSummary,
  loadEvolutionState,
  recordEvolutionEvent,
  subscribeEvolutionUpdates,
} from '../biology/evolutionStore';

const CellularActivityPanel = lazy(() =>
  import('../biology/CellularActivityPanel').then((m) => ({ default: m.CellularActivityPanel }))
);
const EukaryoteStructureTree = lazy(() =>
  import('../biology/EukaryoteExplorerPanels').then((m) => ({ default: m.EukaryoteStructureTree }))
);
const EukaryoticScientificInspector = lazy(() =>
  import('../biology/EukaryoteExplorerPanels').then((m) => ({
    default: m.EukaryoticScientificInspector,
  }))
);
const NuclearBreadcrumbAndModeBar = lazy(() =>
  import('../biology/NuclearExplorerControls').then((m) => ({
    default: m.NuclearBreadcrumbAndModeBar,
  }))
);
const NuclearSubSceneConsole = lazy(() =>
  import('../biology/NuclearExplorerControls').then((m) => ({
    default: m.NuclearSubSceneConsole,
  }))
);
const GeneBuilderPanel = lazy(() =>
  import('../biology/GeneBuilderPanel').then((m) => ({ default: m.GeneBuilderPanel }))
);
const GenomeMapPanel = lazy(() =>
  import('../biology/GenomeMapPanel').then((m) => ({ default: m.GenomeMapPanel }))
);
const CustomGeneComposerModal = lazy(() =>
  import('../biology/CustomGeneComposerModal').then((m) => ({
    default: m.CustomGeneComposerModal,
  }))
);
const ReplicationControlPanel = lazy(() =>
  import('../biology/ProcessPanels').then((m) => ({ default: m.ReplicationControlPanel }))
);
const TranscriptionControlPanel = lazy(() =>
  import('../biology/ProcessPanels').then((m) => ({ default: m.TranscriptionControlPanel }))
);
const TranslationControlPanel = lazy(() =>
  import('../biology/ProcessPanels').then((m) => ({ default: m.TranslationControlPanel }))
);

const MacroBio3DViewport = lazy(() =>
  import('../biology/MacroBio3DViewport').then((m) => ({ default: m.MacroBio3DViewport }))
);
const EukaryoticCell3DViewport = lazy(() =>
  import('../biology/EukaryoticCell3DViewport').then((m) => ({
    default: m.EukaryoticCell3DViewport,
  }))
);
const NuclearUltrastructure3DViewport = lazy(() =>
  import('../biology/NuclearUltrastructure3DViewport').then((m) => ({
    default: m.NuclearUltrastructure3DViewport,
  }))
);
const CellularActivity3DViewport = lazy(() =>
  import('../biology/CellularActivity3DViewport').then((m) => ({
    default: m.CellularActivity3DViewport,
  }))
);
const GenomeMolecule3DViewport = lazy(() =>
  import('../biology/GenomeMolecule3DViewport').then((m) => ({
    default: m.GenomeMolecule3DViewport,
  }))
);
const Process3DViewport = lazy(() =>
  import('../biology/Process3DViewport').then((m) => ({ default: m.Process3DViewport }))
);
const IntegratedValidationPanel = lazy(() =>
  import('../biology/IntegratedValidationPanel').then((m) => ({
    default: m.IntegratedValidationPanel,
  }))
);
const ProteinLabWorkspace = lazy(() =>
  import('../biology/protein/ProteinLabWorkspace').then((m) => ({
    default: m.ProteinLabWorkspace,
  }))
);
const GeneticEngineeringWorkspace = lazy(() =>
  import('../biology/GeneticEngineeringWorkspace').then((m) => ({
    default: m.GeneticEngineeringWorkspace,
  }))
);
const GeneticsWorkspace = lazy(() =>
  import('../biology/GeneticsWorkspace').then((m) => ({
    default: m.GeneticsWorkspace,
  }))
);
const NeuroVirologyWorkspace = lazy(() =>
  import('../biology/NeuroVirologyWorkspace').then((m) => ({
    default: m.NeuroVirologyWorkspace,
  }))
);
const EvolutionWorkspace = lazy(() =>
  import('../biology/EvolutionWorkspace').then((m) => ({
    default: m.EvolutionWorkspace,
  }))
);
const FungiGatePanel = lazy(() =>
  import('../biology/FungiGatePanel').then((m) => ({
    default: m.FungiGatePanel,
  }))
);

function ViewportChunkFallback({ label = '3D' }: { label?: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#040814] font-mono text-xs text-emerald-400/80">
      Loading {label} viewport...
    </div>
  );
}

import {
  ProkaryoteStructureTree,
  ScientificInspectorPanel,
} from '../biology/ProkaryoteExplorerPanels';
import type {
  AnimalCellVariant,
  BiologySpecimenId,
  BiologyWorkspaceTab,
  CameraMacroPreset,
  CameraMolecularPreset,
  CellularActivityId,
  CellularActivityParams,
  ChromatinDrillLevel,
  CustomGeneRecord,
  ExplorationLevel,
  GramComparisonMode,
  GramStainType,
  HistoneModificationKey,
  NuclearActivityKind,
  NuclearFocusSceneId,
  NuclearVisualizationMode,
  NucleosomeBuilderState,
  OrganismId,
  P5PathwayFlowId,
  P5TrackableCargoId,
  PlantCellVariant,
  ProkaryoteMorphology,
  ReplicationModel,
  SequenceMutation,
} from '../biology/types';
import { useI18n } from '../i18n/translations';

interface BiologyLabPageProps {
  initialTab?: BiologyWorkspaceTab;
  onSyncRouteTab?: (tab: BiologyWorkspaceTab) => void;
}

export function BiologyLabPage({
  initialTab = 'cells_viruses',
  onSyncRouteTab,
}: BiologyLabPageProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  // P0 Unified State Coordinator + Eukaryotic Specimen Switch
  const [activeTab, setActiveTab] = useState<BiologyWorkspaceTab>(initialTab);
  const [specimenId, setSpecimenId] = useState<BiologySpecimenId>('ecoli');
  const [organismId, setOrganismId] = useState<OrganismId>('ecoli');
  const [geneId, setGeneId] = useState<string>('lacZ_frag');
  const [selectedPartId, setSelectedPartId] = useState<string>('nucleoid');
  const [selectedNtIndex, setSelectedNtIndex] = useState<number>(39); // starts on AUG/ATG start codon
  const [windowStartIdx, setWindowStartIdx] = useState<number>(34);
  const [mutation, setMutation] = useState<SequenceMutation>({
    type: 'none',
    index: 42,
    base: 'G',
  });

  // Eukaryotic Explorer & Cellular Activity States (Wave 1 + U1 Nuclear Explorer)
  const [animalVariant, setAnimalVariant] = useState<AnimalCellVariant>('standard');
  const [plantVariant, setPlantVariant] = useState<PlantCellVariant>('leaf_mesophyll');
  const [ecmEnabled, setEcmEnabled] = useState<boolean>(false);
  const [explorationLevel, setExplorationLevel] = useState<ExplorationLevel>(1);
  const [activeOrganelleId, setActiveOrganelleId] = useState<string>('nucleus');
  const [selectedEukStructureId, setSelectedEukStructureId] = useState<string>('nucleus');
  const [isolatedOrganelleId, setIsolatedOrganelleId] = useState<string | null>(null);
  const [eukVisibleParts, setEukVisibleParts] = useState<Record<string, boolean>>({});
  const [nuclearFocusScene, setNuclearFocusScene] = useState<NuclearFocusSceneId>('overview');
  const [nuclearVisualMode, setNuclearVisualMode] =
    useState<NuclearVisualizationMode>('structural');
  const [chromatinLevel, setChromatinLevel] = useState<ChromatinDrillLevel>(4);
  const [activeHistoneMods, setActiveHistoneMods] = useState<HistoneModificationKey[]>([
    'acetylation',
  ]);
  const [isolatedNpcPartId, setIsolatedNpcPartId] = useState<string | null>(null);
  const [npcCrossSectionActive, setNpcCrossSectionActive] = useState<boolean>(false);
  const [nucleosomeBuilder, setNucleosomeBuilder] = useState<NucleosomeBuilderState>({
    stage: 5,
    hiddenHistones: {},
    dnaSeparated: false,
    compareConfigMode: false,
    activeGeneSymbol: 'lacZ_frag',
  });
  const [activeNuclearActivity, setActiveNuclearActivity] =
    useState<NuclearActivityKind>('nuclear_transport');
  const [p5TrackCargo, setP5TrackCargo] = useState<P5TrackableCargoId>('none');
  const [p5ActiveFlow, setP5ActiveFlow] = useState<P5PathwayFlowId>('all');
  const [activeActivityId, setActiveActivityId] =
    useState<CellularActivityId>('gene_expression');
  const [activityParams, setActivityParams] = useState<CellularActivityParams>(
    DEFAULT_ACTIVITY_PARAMS
  );

  // P1/P2 Macro 3D Controls & Expanded Prokaryotic Cell Configuration
  const [cutawayDepth, setCutawayDepth] = useState<number>(0.42);
  const [explodeAmount, setExplodeAmount] = useState<number>(0.0);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [visibleParts, setVisibleParts] = useState<Record<string, boolean>>({});
  const [morphology, setMorphology] = useState<ProkaryoteMorphology>('bacillus');
  const [gramType, setGramType] = useState<GramStainType>('gram_negative');
  const [gramComparisonMode, setGramComparisonMode] =
    useState<GramComparisonMode>('single');
  const [macroCamReq, setMacroCamReq] = useState<{
    preset: CameraMacroPreset;
    nonce: number;
  } | null>(null);
  const [focusPartReq, setFocusPartReq] = useState<{
    partId: string;
    nonce: number;
  } | null>(null);
  const [showRefDiagram, setShowRefDiagram] = useState<boolean>(false);

  // P3/P4 Genome & Gene Builder Controls
  const [molecularMode, setMolecularMode] = useState<MolecularDisplayMode>('helix');
  const [constructionStep, setConstructionStep] = useState<number>(9);
  const [molCamReq, setMolCamReq] = useState<{
    preset: CameraMolecularPreset;
    nonce: number;
  } | null>(null);

  // P5/P6/P7 Biological Process Engine Controls
  const [replicationSubView, setReplicationSubView] = useState<'fork' | 'models'>('fork');
  const [replicationModel, setReplicationModel] =
    useState<ReplicationModel>('semiconservative');
  const [replicationGeneration, setReplicationGeneration] = useState<number>(2);
  const [processProgress, setProcessProgress] = useState<number>(0.45);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [selectedCodonIndex, setSelectedCodonIndex] = useState<number | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [requestedProteinId, setRequestedProteinId] = useState<string | null>(null);
  const [customGenes, setCustomGenes] = useState<CustomGeneRecord[]>(() =>
    loadCustomGeneRecords()
  );
  const [composerOpen, setComposerOpen] = useState<boolean>(false);
  const [evolutionState, setEvolutionState] = useState(() => loadEvolutionState());
  const [evolutionNotice, setEvolutionNotice] = useState<string | null>(null);

  const evolutionSummary = useMemo(
    () => computeEvolutionSummary(evolutionState),
    [evolutionState]
  );

  useEffect(() => {
    let lastCount = Object.keys(loadEvolutionState().completedEvents).length;
    return subscribeEvolutionUpdates(() => {
      const next = loadEvolutionState();
      const nextCount = Object.keys(next.completedEvents).length;
      setEvolutionState(next);
      if (nextCount > lastCount) {
        const summaryNext = computeEvolutionSummary(next);
        setEvolutionNotice(
          summaryNext.fungiUnlocked
            ? isEn
              ? 'Evolution complete · Fungi Kingdom (2.5D) tab is now unlocked!'
              : 'Hoàn tất tiến hóa · Tab Nấm (2.5D) đã được mở khóa!'
            : isEn
              ? `Practice task recorded · ${summaryNext.completedTaskCount}/${summaryNext.totalTaskCount} complete`
              : `Đã ghi nhận thực hành · ${summaryNext.completedTaskCount}/${summaryNext.totalTaskCount} nhiệm vụ`
        );
      }
      lastCount = nextCount;
    });
  }, [isEn]);

  useEffect(() => {
    if (!evolutionNotice) return;
    const t = window.setTimeout(() => setEvolutionNotice(null), 4600);
    return () => window.clearTimeout(t);
  }, [evolutionNotice]);

  // Track real simulation completions (requires reaching >= 75% progress)
  useEffect(() => {
    if (processProgress < 0.75) return;
    if (activeTab === 'transcription') {
      recordEvolutionEvent('transcription_completed');
    } else if (activeTab === 'translation') {
      recordEvolutionEvent('translation_completed');
    } else if (activeTab === 'replication') {
      recordEvolutionEvent('dna_replication_ran');
    } else if (activeTab === 'cellular_activities') {
      if (activeActivityId === 'gene_expression') {
        recordEvolutionEvent('secretion_activity_ran');
      } else if (
        activeActivityId === 'mitochondrial_respiration' ||
        activeActivityId === 'membrane_transport'
      ) {
        recordEvolutionEvent('energy_or_osmosis_ran');
      }
    }
  }, [activeTab, activeActivityId, processProgress]);

  // Track real point mutation edits
  useEffect(() => {
    if (mutation.type !== 'none') {
      recordEvolutionEvent('mutation_or_engineering_ran');
    }
  }, [mutation.type]);

  // Sync external route prop changes cleanly
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const switchTab = (next: BiologyWorkspaceTab) => {
    setActiveTab(next);
    setIsPlaying(false);
    onSyncRouteTab?.(next);
  };

  const handleJumpToEvolutionTask = (task: EvolutionTaskSpec) => {
    if (task.suggestedSpecimen) {
      handleSelectSpecimen(task.suggestedSpecimen);
    }
    if (task.suggestedActivity) {
      setActiveActivityId(task.suggestedActivity);
      setProcessProgress(0.2);
    }
    if (task.targetTab === 'gene_builder') {
      setConstructionStep(1);
    }
    if (
      task.targetTab === 'transcription' ||
      task.targetTab === 'translation' ||
      task.targetTab === 'replication'
    ) {
      setProcessProgress(0.2);
    }
    switchTab(task.targetTab);
  };

  const organism = ORGANISM_PROFILES[organismId];
  const customGeneDefs = useMemo(
    () => customGenes.map((rec) => rec.gene),
    [customGenes]
  );
  const geneState = useMemo(
    () => computeGeneState(organismId, geneId, mutation, customGeneDefs),
    [organismId, geneId, mutation, customGeneDefs]
  );

  const validationResults = useMemo(
    () => runScientificValidation(geneState, replicationModel, replicationGeneration),
    [geneState, replicationModel, replicationGeneration]
  );
  const passCount = validationResults.filter((v) => v.passed).length;

  // Handle unified specimen switch (Prokaryote / Animal Cell / Plant Cell / Viruses)
  const handleSelectSpecimen = (nextSpec: BiologySpecimenId) => {
    setSpecimenId(nextSpec);
    if (nextSpec === 'animal_cell' || nextSpec === 'plant_cell') {
      const kind = nextSpec === 'animal_cell' ? 'animal' : 'plant';
      setExplorationLevel(1);
      setIsolatedOrganelleId(null);
      setEukVisibleParts({});
      setActiveOrganelleId('nucleus');
      setSelectedEukStructureId('nucleus');
      setNuclearFocusScene('overview');
      setActivityParams((prev) => ({ ...prev, cellKind: kind }));
      return;
    }

    const profile = ORGANISM_PROFILES[nextSpec];
    setOrganismId(nextSpec);
    setGeneId(profile.genes[0].id);
    const genomeTrigger = profile.parts.find((p) => p.isGenomeTrigger) ?? profile.parts[0];
    setSelectedPartId(genomeTrigger.id);
    setSelectedNtIndex(27);
    setWindowStartIdx(20);
    setMutation({
      type: 'none',
      index: 30,
      base: profile.acidKind === 'RNA' ? 'U' : 'G',
    });
    setSelectedCodonIndex(null);
    setShowRefDiagram(false);
    setVisibleParts({});
  };

  const findLevel2Ancestor = (id: string): string => {
    let cur = EUKARYOTIC_STRUCTURE_REGISTRY[id];
    const seen = new Set<string>();
    while (cur && cur.level > 2 && cur.parentId && !seen.has(cur.structureId)) {
      seen.add(cur.structureId);
      cur = EUKARYOTIC_STRUCTURE_REGISTRY[cur.parentId];
    }
    return cur?.structureId ?? id;
  };

  const syncNuclearStateFromStructure = (sid: string) => {
    setSelectedEukStructureId(sid);
    recordEvolutionEvent('eukaryote_inspected');
    if (sid === 'cell_wall') {
      recordEvolutionEvent('cell_wall_compared');
    }
    const node = EUKARYOTIC_STRUCTURE_REGISTRY[sid];
    if (node?.nuclearFocusTarget) {
      setNuclearFocusScene(node.nuclearFocusTarget);
    }
    if (node?.chromatinDefaultLevel) {
      setChromatinLevel(node.chromatinDefaultLevel);
    }
    const stageBySid: Record<string, 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8> = {
      chrom_dna_helix: 1,
      chrom_histone_core: 2,
      chrom_histone_octamer: 3,
      chrom_nucleosome: 5,
      chrom_linker_h1: 6,
      chrom_histone_h1: 7,
      chrom_euchromatin: 8,
      chrom_heterochromatin: 8,
    };
    if (stageBySid[sid]) {
      setNucleosomeBuilder((prev) => ({
        ...prev,
        stage: stageBySid[sid],
        compareConfigMode: false,
      }));
    }
  };

  const handleSelectNuclearFocusScene = (scene: NuclearFocusSceneId) => {
    setNuclearFocusScene(scene);
    setIsolatedNpcPartId(null);
    const kind = specimenId === 'plant_cell' ? 'plant' : 'animal';
    const defaultStructureMap: Record<NuclearFocusSceneId, string> = {
      overview: 'nucleus',
      nuclear_envelope: 'nuc_envelope',
      npc_complex: 'nuc_pores',
      nuclear_lamina: kind === 'plant' ? 'nuc_lamina_plant_analogs' : 'nuc_lamina',
      chromatin_nucleosome: 'chrom_nucleosome',
      nucleolus_tripartite: 'nuc_nucleolus',
      nuclear_bodies: 'nuc_nucleoplasm',
      replication_repair: 'dna_mcm_cmg_helicase',
      transcription_rna: 'tx_pol_ii_holoenzyme',
      cell_cycle_dynamics: 'dyn_mitotic_chromatid_pair',
    };
    const nextSid = defaultStructureMap[scene];
    setSelectedEukStructureId(nextSid);
    if (scene === 'replication_repair') {
      setActiveNuclearActivity('dna_replication_repair');
      setActiveActivityId('dna_replication_repair');
    } else if (scene === 'transcription_rna') {
      setActiveNuclearActivity('transcription_rna_processing');
      setActiveActivityId('transcription_rna_processing');
    } else if (scene === 'cell_cycle_dynamics') {
      setActiveNuclearActivity('nuclear_cell_cycle');
      setActiveActivityId('nuclear_cell_cycle');
    }
    setFocusPartReq((prev) => ({ partId: nextSid, nonce: (prev?.nonce ?? 0) + 1 }));
  };

  const handleEnterEukOrganelleDetail = (organelleId: string) => {
    const node = EUKARYOTIC_STRUCTURE_REGISTRY[organelleId];
    if (!node) return;
    const targetLevel2Id = findLevel2Ancestor(node.structureId);
    if (specimenId !== 'animal_cell' && specimenId !== 'plant_cell') {
      const targetSpec =
        targetLevel2Id === 'chloroplast' ||
        targetLevel2Id === 'cell_wall' ||
        targetLevel2Id === 'central_vacuole' ||
        targetLevel2Id === 'plasmodesmata'
          ? 'plant_cell'
          : 'animal_cell';
      setSpecimenId(targetSpec);
      setActivityParams((prev) => ({
        ...prev,
        cellKind: targetSpec === 'plant_cell' ? 'plant' : 'animal',
      }));
    }
    setActiveOrganelleId(targetLevel2Id);
    setSelectedEukStructureId(node.structureId);
    if (targetLevel2Id === 'nucleus') {
      setNuclearFocusScene(node.nuclearFocusTarget ?? 'overview');
      if (node.chromatinDefaultLevel) {
        setChromatinLevel(node.chromatinDefaultLevel);
      }
    }
    setIsolatedOrganelleId(null);
    setEukVisibleParts({});
    setExplorationLevel(node.level >= 3 ? 3 : 2);
    switchTab('cells_viruses');
  };

  const handleLaunchCellularActivity = (pid: CellularActivityId) => {
    const def = CELLULAR_ACTIVITY_CATALOG[pid];
    if (!def) return;
    setActiveActivityId(pid);
    if (
      pid === 'nuclear_transport' ||
      pid === 'chromatin_remodeling' ||
      pid === 'ribosome_biogenesis' ||
      pid === 'dna_replication_repair' ||
      pid === 'transcription_rna_processing' ||
      pid === 'nuclear_cell_cycle'
    ) {
      setActiveNuclearActivity(pid);
    }
    if (pid === 'photosynthesis') {
      setSpecimenId('plant_cell');
      setPlantVariant('leaf_mesophyll');
      setActivityParams((prev) => ({ ...prev, cellKind: 'plant' }));
    } else if (pid === 'intracellular_digestion' && specimenId === 'plant_cell') {
      setSpecimenId('animal_cell');
      setActivityParams((prev) => ({ ...prev, cellKind: 'animal' }));
    }
    setProcessProgress(0.2);
    switchTab('cellular_activities');
  };

  const handleSelectP5FlowStep = (step: P5PathwayStepSpec) => {
    if (specimenId !== 'animal_cell' && specimenId !== 'plant_cell') {
      setSpecimenId('animal_cell');
      setActivityParams((prev) => ({ ...prev, cellKind: 'animal' }));
    }
    if (step.defaultCargo) {
      setP5TrackCargo(step.defaultCargo);
    }
    const targetL2 = findLevel2Ancestor(step.structureId);
    if (targetL2 === 'nucleus') {
      setActiveOrganelleId('nucleus');
      setExplorationLevel(step.structureId === 'nucleus' ? 2 : 3);
      setNuclearFocusScene(step.focusScene);
      syncNuclearStateFromStructure(step.structureId);
    } else {
      // e.g. cytosolic 'ribosomes': keep inside Nucleus overview or jump to L2 organelle safely
      setActiveOrganelleId(targetL2);
      setSelectedEukStructureId(step.structureId);
      setExplorationLevel(2);
    }
    if (
      step.suggestedActivity === 'nuclear_transport' ||
      step.suggestedActivity === 'chromatin_remodeling' ||
      step.suggestedActivity === 'ribosome_biogenesis'
    ) {
      setActiveNuclearActivity(step.suggestedActivity);
      setActiveActivityId(step.suggestedActivity);
    }
    setIsolatedNpcPartId(null);
    setFocusPartReq((prev) => ({ partId: step.structureId, nonce: (prev?.nonce ?? 0) + 1 }));
    if (activeTab !== 'cells_viruses') {
      switchTab('cells_viruses');
    }
  };

  const handleSelectGene = (nextGeneId: string) => {
    setGeneId(nextGeneId);
    const allBuiltIn = Object.values(ORGANISM_PROFILES).flatMap((o) => o.genes);
    const targetGene =
      customGeneDefs.find((g) => g.id === nextGeneId) ??
      allBuiltIn.find((g) => g.id === nextGeneId) ??
      organism.genes[0];
    if (targetGene.organismId !== organismId) {
      setOrganismId(targetGene.organismId);
      setSpecimenId(targetGene.organismId);
    }
    const startReg = targetGene.regions.find((r) => r.role === 'start_codon');
    const focus = startReg ? startReg.startIdx : Math.min(22, Math.max(0, targetGene.sequence5to3.length - 1));
    setSelectedNtIndex(focus);
    setWindowStartIdx(Math.max(0, focus - 4));
    setSelectedCodonIndex(null);
    setMutation({
      type: 'none',
      index: Math.min(targetGene.sequence5to3.length - 1, focus + 3),
      base: targetGene.acidKind === 'RNA' ? 'U' : 'G',
    });
  };

  const handleActivateCustomRecord = (
    record: CustomGeneRecord,
    targetTab?: BiologyWorkspaceTab
  ) => {
    const nextList = saveCustomGeneRecord(record);
    setCustomGenes(nextList);
    recordEvolutionEvent('gene_created_or_assembled');
    setOrganismId(record.gene.organismId);
    setSpecimenId(record.gene.organismId);
    setGeneId(record.gene.id);
    const startReg = record.gene.regions.find((r) => r.role === 'start_codon');
    const focus = startReg ? startReg.startIdx : 0;
    setSelectedNtIndex(focus);
    setWindowStartIdx(Math.max(0, focus - 4));
    setSelectedCodonIndex(null);
    setMutation({
      type: 'none',
      index: Math.min(record.gene.sequence5to3.length - 1, focus + 3),
      base: record.gene.acidKind === 'RNA' ? 'U' : 'G',
    });
    if (targetTab) {
      switchTab(targetTab);
    }
  };

  // Continuous playback timeline loop for Replication / Transcription / Translation / Cellular Activities
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = 0;
      if (document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let reachedEnd = false;
      setProcessProgress((prev) => {
        const next = prev + dt * 0.14 * playbackSpeed;
        if (next >= 1) {
          reachedEnd = true;
          return 1;
        }
        return next;
      });
      if (reachedEnd) {
        setIsPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    const onVis = () => {
      if (document.hidden) {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      } else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    if (!document.hidden) {
      raf = requestAnimationFrame(tick);
    }
    return () => {
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isPlaying, playbackSpeed]);

  const activePart =
    organism.parts.find((p) => p.id === selectedPartId) ?? organism.parts[0];

  const isEukaryoticSpecimen =
    specimenId === 'animal_cell' || specimenId === 'plant_cell';
  const activeEukKind = specimenId === 'plant_cell' ? 'plant' : 'animal';
  const activeEukNode =
    EUKARYOTIC_STRUCTURE_REGISTRY[selectedEukStructureId] ??
    EUKARYOTIC_STRUCTURE_REGISTRY.nucleus;

  const handleSemanticZoomToGenome = (locusSymbol?: string) => {
    if (locusSymbol === 'lacZ_frag') {
      setOrganismId('ecoli');
      setGeneId('lacZ_frag');
    }
    setMacroCamReq((prev) => ({ preset: 'nucleoid_focus', nonce: (prev?.nonce ?? 0) + 1 }));
    window.setTimeout(() => {
      switchTab('genome_explorer');
    }, 180);
  };

  const tabs: Array<{ id: BiologyWorkspaceTab; labelVi: string; labelEn: string }> = [
    {
      id: 'evolution',
      labelVi: `Evolution (${evolutionSummary.completedStageCount}/5)`,
      labelEn: `Evolution (${evolutionSummary.completedStageCount}/5)`,
    },
    {
      id: 'fungi',
      labelVi: evolutionSummary.fungiUnlocked
        ? 'Nấm 2.5D'
        : `Nấm 2.5D (${evolutionSummary.completedStageCount}/5)`,
      labelEn: evolutionSummary.fungiUnlocked
        ? 'Fungi 2.5D'
        : `Fungi 2.5D (${evolutionSummary.completedStageCount}/5)`,
    },
    { id: 'cells_viruses', labelVi: '1. Tế bào & Virus 3D', labelEn: '1. Cells & Viruses 3D' },
    { id: 'cellular_activities', labelVi: '2. Hoạt động Tế bào 3D', labelEn: '2. Cellular Activities 3D' },
    { id: 'genome_explorer', labelVi: '3. Genome Explorer', labelEn: '3. Genome Explorer' },
    { id: 'gene_builder', labelVi: '4. Gene Builder', labelEn: '4. Gene Builder' },
    { id: 'replication', labelVi: '5. Nhân đôi DNA', labelEn: '5. Replication' },
    { id: 'transcription', labelVi: '6. Phiên mã', labelEn: '6. Transcription' },
    { id: 'translation', labelVi: '7. Dịch mã', labelEn: '7. Translation' },
    { id: 'genetic_engineering', labelVi: '8. Kỹ thuật Di truyền 3D', labelEn: '8. Genetic Engineering 3D' },
    { id: 'genetics', labelVi: '9. Di truyền & Phả hệ', labelEn: '9. Genetics & Pedigree' },
    { id: 'neuro_virology', labelVi: '10. Virus & Điện thế Neuron', labelEn: '10. Virus & Action Potential' },
    { id: 'protein_lab', labelVi: '11. Protein Lab 3D', labelEn: '11. Protein Lab 3D' },
    { id: 'integrated', labelVi: '12. Tích hợp & Đột biến', labelEn: '12. Integrated & Export' },
    { id: 'validation', labelVi: '13. Kiểm định P9', labelEn: '13. Validation' },
  ];

  const processMode: ProcessSceneMode =
    activeTab === 'replication'
      ? replicationSubView === 'models'
        ? 'replication_models'
        : 'replication_fork'
      : activeTab === 'transcription'
        ? 'transcription'
        : 'translation';

  const is3DProcessTab =
    activeTab === 'replication' ||
    activeTab === 'transcription' ||
    activeTab === 'translation';

  return (
    <div
      className="min-h-[calc(100vh-4rem)] bg-[#040814] text-slate-100"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(16,185,129,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.04) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <div className="mx-auto max-w-[1440px] px-4 pt-5 pb-10 sm:px-6">
        {/* Top Telemetry & Organism / Gene Selector Ribbon */}
        <div className="flex flex-col gap-4 border-b border-emerald-500/20 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-400">
              <Microscope className="h-3.5 w-3.5" />
              <span className="font-medium tracking-[0.12em] uppercase">
                Biology Lab · Genome-Centered 3D Simulation
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-[11px] tabular-nums text-emerald-300">
                P9 {passCount}/{validationResults.length} PASS
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-medium tracking-tight text-slate-50 sm:text-3xl">
              {isEn
                ? 'Prokaryotic, Eukaryotic & Viral 3D Lab'
                : 'Phòng thí nghiệm Sinh học 3D — Nhân sơ, Nhân thực & Virus'}
            </h1>
          </div>

          {/* Unified Organism / Specimen + Gene Quick Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['ecoli', 'E. coli (Prokaryote)'],
                ['animal_cell', isEn ? 'Animal Cell' : 'Tế bào Động vật'],
                ['plant_cell', isEn ? 'Plant Cell' : 'Tế bào Thực vật'],
                ['phage_t4', 'Phage T4 (dsDNA)'],
                ['enveloped_ssrna', 'ssRNA(+) Virus'],
              ] as const
            ).map(([id, label]) => {
              const active = specimenId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectSpecimen(id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-500/40'
                  }`}
                >
                  {label}
                </button>
              );
            })}

            <select
              aria-label={isEn ? 'Active gene selector' : 'Chọn gene khám phá'}
              value={geneState.gene.id}
              onChange={(e) => handleSelectGene(e.target.value)}
              className="rounded-lg border border-emerald-500/35 bg-[#0A1224] px-3 py-1.5 font-mono text-xs text-emerald-200 focus:border-emerald-400 focus:outline-none"
            >
              <optgroup label={isEn ? 'Reference Organism Genes' : 'Gene tham chiếu'}>
                {organism.genes.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.symbol} ({g.category === 'functional_rna' ? 'ncRNA' : 'ORF'})
                  </option>
                ))}
              </optgroup>
              {customGenes.length > 0 && (
                <optgroup label={isEn ? 'Custom & CRISPR Genes' : 'Gene tùy chỉnh & CRISPR'}>
                  {customGenes.map((rec) => (
                    <option key={rec.gene.id} value={rec.gene.id}>
                      {rec.symbol} ({rec.gene.acidKind})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        </div>

        {/* Workspace Module Navigation Tabs */}
        <div className="mt-4 flex gap-1.5 overflow-x-auto pb-2">
          {tabs.map((tb) => {
            const active = activeTab === tb.id;
            const isFungiTab = tb.id === 'fungi';
            const isLockedFungi = isFungiTab && !evolutionSummary.fungiUnlocked;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => switchTab(tb.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-emerald-400 bg-emerald-500 text-[#040814] font-semibold'
                    : isLockedFungi
                      ? 'border-slate-800 bg-[#070d1a] text-slate-500 hover:border-slate-700 hover:text-slate-300'
                      : isFungiTab && evolutionSummary.fungiUnlocked
                        ? 'border-emerald-500/50 bg-[#081d1a] text-emerald-200 hover:border-emerald-400'
                        : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-100'
                }`}
              >
                {isFungiTab &&
                  (evolutionSummary.fungiUnlocked ? (
                    <Unlock className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  ))}
                <span>{isEn ? tb.labelEn : tb.labelVi}</span>
              </button>
            );
          })}
        </div>

        {/* Live practice-recording confirmation banner */}
        {evolutionNotice && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-[#081e1b] px-3.5 py-2 text-xs text-emerald-100">
            <span>{evolutionNotice}</span>
            {activeTab !== 'evolution' && (
              <button
                type="button"
                onClick={() => switchTab('evolution')}
                className="font-medium text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
              >
                {isEn ? 'View Evolution' : 'Xem Evolution'}
              </button>
            )}
          </div>
        )}

        {/* Evolution & Fungi Tab Workspaces */}
        {activeTab === 'evolution' && (
          <Suspense fallback={<ViewportChunkFallback label="Evolution 2.5D" />}>
            <EvolutionWorkspace
              summary={evolutionSummary}
              onJumpToTask={handleJumpToEvolutionTask}
              onOpenFungi={() => switchTab('fungi')}
            />
          </Suspense>
        )}

        {activeTab === 'fungi' && (
          <Suspense fallback={<ViewportChunkFallback label="Fungi Gate" />}>
            <FungiGatePanel
              summary={evolutionSummary}
              onGoToEvolution={() => switchTab('evolution')}
            />
          </Suspense>
        )}

        {/* Scientific Accuracy Guardrail Banner */}
        {activeTab !== 'evolution' && activeTab !== 'fungi' && (
          <div className="mt-2 rounded-lg border border-emerald-500/20 bg-[#0A1224] px-3.5 py-2 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                {isEukaryoticSpecimen
                  ? specimenId === 'animal_cell'
                    ? isEn
                      ? 'Eukaryotic Animal Cell: True double-membrane nucleus, linear DNA chromatin, endomembrane network, centrosomes & lysosomes; strictly NO cellulose cell wall, chloroplasts, or central vacuole.'
                      : 'Tế bào Nhân thực Động vật: Có nhân màng kép, chất nhiễm sắc DNA mạch thẳng, hệ nội màng, trung thể & lysosome; KHÔNG có thành cellulose, lục lạp hay không bào trung tâm.'
                    : isEn
                      ? 'Eukaryotic Plant Cell: Rigid cellulose cell wall, plasmodesmata, giant central vacuole, and chloroplasts in photosynthetic leaf cells (strictly absent in root cells; no animal centrosomes).'
                      : 'Tế bào Nhân thực Thực vật: Thành cellulose, cầu sinh chất, không bào trung tâm lớn và lục lạp ở mô lá (tế bào rễ không có lục lạp; không có trung thể động vật).'
                  : isEn
                    ? organism.scientificGuardrailEn
                    : organism.scientificGuardrailVi}
              </span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-cyan-300 shrink-0">
              {isEukaryoticSpecimen
                ? specimenId === 'animal_cell'
                  ? '10–30 µm · Eukaryote (Animal)'
                  : '20–100 µm · Eukaryote (Plant)'
                : `${organism.genomeSizeLabel} · ${geneState.gene.symbol} (${geneState.effectiveSequence5to3.length} nt)`}
            </span>
          </div>
        )}

        {/* MAIN VIEWPORT & SPLIT / 3-COLUMN WORKSPACE CONTENT */}
        {activeTab === 'cells_viruses' && isEukaryoticSpecimen && (
          <div className="mt-4 space-y-3">
            {/* Eukaryotic Variant, Exploration Level & ECM Configuration Ribbon */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-[#0A1224] px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-slate-400">
                  {specimenId === 'animal_cell'
                    ? isEn
                      ? 'Animal Specialization:'
                      : 'Biến thể Động vật:'
                    : isEn
                      ? 'Plant Cell Type:'
                      : 'Loại Tế bào Thực vật:'}
                </span>
                {specimenId === 'animal_cell'
                  ? (
                      [
                        ['standard', isEn ? 'Standard Animal' : 'Động vật chuẩn'],
                        ['ciliated', isEn ? 'Ciliated Epithelial' : 'Biểu mô Lông bơi'],
                        ['microvilli', isEn ? 'Microvilli (Brush Border)' : 'Vi nhung mao (Ruột)'],
                        ['flagellated', isEn ? 'Flagellated Cell' : 'Tế bào có Roi'],
                      ] as const
                    ).map(([vId, lbl]) => (
                      <button
                        key={vId}
                        type="button"
                        onClick={() => {
                          setAnimalVariant(vId);
                          setExplorationLevel(1);
                        }}
                        className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                          animalVariant === vId
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                            : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))
                  : (
                      [
                        ['leaf_mesophyll', isEn ? 'Leaf Mesophyll (+Chloroplasts)' : 'Tế bào Mô lá (+Lục lạp)'],
                        ['root_parenchyma', isEn ? 'Root Cell (No Chloroplasts)' : 'Tế bào Rễ (Không Lục lạp)'],
                      ] as const
                    ).map(([vId, lbl]) => (
                      <button
                        key={vId}
                        type="button"
                        onClick={() => {
                          setPlantVariant(vId);
                          setExplorationLevel(1);
                          if (vId === 'root_parenchyma' && selectedEukStructureId.startsWith('chloro')) {
                            setSelectedEukStructureId('central_vacuole');
                            setActiveOrganelleId('central_vacuole');
                          }
                        }}
                        className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                          plantVariant === vId
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                            : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {specimenId === 'animal_cell' && (
                  <button
                    type="button"
                    onClick={() => setEcmEnabled((v) => !v)}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      ecmEnabled
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-cyan-500/40'
                    }`}
                  >
                    {ecmEnabled ? '● ECM Collagen ON' : '○ ECM Collagen'}
                  </button>
                )}

                <span className="font-mono text-[11px] text-emerald-300">
                  Level {explorationLevel} ·{' '}
                  {explorationLevel === 1
                    ? isEn
                      ? 'Whole Cell'
                      : 'Toàn tế bào'
                    : EUKARYOTIC_STRUCTURE_REGISTRY[activeOrganelleId]?.nameEn.split('(')[0].trim()}
                </span>
              </div>
            </div>

            {explorationLevel >= 2 && activeOrganelleId === 'nucleus' && (
              <Suspense fallback={null}>
                <NuclearBreadcrumbAndModeBar
                  cellKind={activeEukKind}
                  focusScene={nuclearFocusScene}
                  selectedStructureId={selectedEukStructureId}
                  chromatinLevel={chromatinLevel}
                  visualMode={nuclearVisualMode}
                  onExitToWholeCell={() => {
                    setExplorationLevel(1);
                    setEukVisibleParts({});
                    setNuclearFocusScene('overview');
                    setSelectedEukStructureId('nucleus');
                  }}
                  onSelectFocusScene={handleSelectNuclearFocusScene}
                  onSelectChromatinLevel={(lvl) => {
                    setChromatinLevel(lvl);
                    setNuclearFocusScene('chromatin_nucleosome');
                    const lvlMap: Record<ChromatinDrillLevel, string> = {
                      1: 'chrom_dna_helix',
                      2: 'chrom_histone_core',
                      3: 'chrom_histone_octamer',
                      4: 'chrom_nucleosome',
                      5: 'chrom_linker_h1',
                      6: 'chrom_euchromatin',
                      7: 'nuc_chromatin_territories',
                    };
                    setSelectedEukStructureId(lvlMap[lvl]);
                  }}
                  onChangeVisualMode={(mode) => {
                    setNuclearVisualMode(mode);
                    if (mode !== 'dynamic') setIsPlaying(false);
                  }}
                />
              </Suspense>
            )}

            {/* 3-Column Desktop Layout: Left Structure Tree · Center 3D Viewport · Right Scientific Inspector */}
            <div className="grid gap-4 xl:grid-cols-[292px_1fr_348px] lg:grid-cols-[270px_1fr]">
              <Suspense fallback={<ViewportChunkFallback label="Structure Tree" />}>
              <EukaryoteStructureTree
                cellKind={activeEukKind}
                animalVariant={animalVariant}
                plantVariant={plantVariant}
                ecmEnabled={ecmEnabled}
                explorationLevel={explorationLevel}
                activeOrganelleId={activeOrganelleId}
                selectedStructureId={selectedEukStructureId}
                isolatedOrganelleId={isolatedOrganelleId}
                visibleParts={eukVisibleParts}
                onSelectStructure={syncNuclearStateFromStructure}
                onFocusStructure={(sid) =>
                  setFocusPartReq((prev) => ({ partId: sid, nonce: (prev?.nonce ?? 0) + 1 }))
                }
                onToggleVisibility={(sid) =>
                  setEukVisibleParts((prev) => ({ ...prev, [sid]: prev[sid] === false }))
                }
                onResetAllVisibility={() => {
                  setEukVisibleParts({});
                  setIsolatedOrganelleId(null);
                }}
                onToggleIsolate={(orgId) =>
                  setIsolatedOrganelleId((prev) => (prev === orgId ? null : orgId))
                }
                onEnterOrganelleDetail={handleEnterEukOrganelleDetail}
                onExitToWholeCell={() => {
                  setExplorationLevel(1);
                  setEukVisibleParts({});
                  setNuclearFocusScene('overview');
                  setSelectedEukStructureId(activeOrganelleId);
                }}
              />
              </Suspense>

              <div className="space-y-3">
                <div className="relative h-[640px] overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
                  {explorationLevel >= 2 && activeOrganelleId === 'nucleus' ? (
                    <Suspense fallback={<ViewportChunkFallback label="Nuclear Ultrastructure 3D" />}>
                      <NuclearUltrastructure3DViewport
                        cellKind={activeEukKind}
                        focusScene={nuclearFocusScene}
                        visualMode={nuclearVisualMode}
                        chromatinLevel={chromatinLevel}
                        activeHistoneMods={activeHistoneMods}
                        nucleosomeBuilder={nucleosomeBuilder}
                        activeNuclearActivity={activeNuclearActivity}
                        activityProgress={processProgress}
                        activityParams={activityParams}
                        selectedStructureId={selectedEukStructureId}
                        visibleParts={eukVisibleParts}
                        isolatedNpcPartId={isolatedNpcPartId}
                        npcCrossSectionActive={npcCrossSectionActive}
                        p5TrackCargo={p5TrackCargo}
                        p5ActiveFlow={p5ActiveFlow}
                        cutawayDepth={cutawayDepth}
                        explodeAmount={explodeAmount}
                        autoRotate={autoRotate}
                        cameraPresetReq={macroCamReq}
                        focusPartReq={focusPartReq}
                        onSelectStructure={syncNuclearStateFromStructure}
                        onSelectFocusScene={handleSelectNuclearFocusScene}
                      />
                    </Suspense>
                  ) : (
                    <Suspense fallback={<ViewportChunkFallback label="Eukaryotic Cell 3D" />}>
                      <EukaryoticCell3DViewport
                        cellKind={activeEukKind}
                        animalVariant={animalVariant}
                        plantVariant={plantVariant}
                        ecmEnabled={ecmEnabled}
                        explorationLevel={explorationLevel}
                        activeOrganelleId={activeOrganelleId}
                        selectedStructureId={selectedEukStructureId}
                        isolatedOrganelleId={isolatedOrganelleId}
                        visibleParts={eukVisibleParts}
                        cutawayDepth={cutawayDepth}
                        explodeAmount={explodeAmount}
                        autoRotate={autoRotate}
                        cameraPresetReq={macroCamReq}
                        focusPartReq={focusPartReq}
                        onSelectStructure={syncNuclearStateFromStructure}
                        onEnterOrganelleDetail={handleEnterEukOrganelleDetail}
                      />
                    </Suspense>
                  )}

                  <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-emerald-500/25 bg-[#040814]/90 px-3 py-1.5 text-xs">
                    <div className="font-mono text-[10px] text-emerald-400">
                      {explorationLevel === 1
                        ? isEn
                          ? 'LEVEL 1 EUKARYOTIC CELL · DOUBLE-CLICK ORGANELLE FOR L2'
                          : 'CẤP ĐỘ 1 TẾ BÀO NHÂN THỰC · NHẤN ĐÚP BÀO QUAN ĐỂ VÀO CẤP 2'
                        : activeOrganelleId === 'nucleus'
                          ? isEn
                            ? `U1 NUCLEAR ULTRASTRUCTURE · ${nuclearVisualMode.toUpperCase()} MODE`
                            : `U1 SIÊU CẤU TRÚC NHÂN · CHẾ ĐỘ ${nuclearVisualMode.toUpperCase()}`
                          : isEn
                            ? `LEVEL ${explorationLevel} ORGANELLE DETAIL`
                            : `CẤP ĐỘ ${explorationLevel} CHI TIẾT BÀO QUAN`}
                    </div>
                    <div className="font-medium text-slate-100">
                      {isEn ? activeEukNode.nameEn : activeEukNode.nameVi}
                    </div>
                  </div>

                  {/* Collapsible Bottom Control Dock */}
                  <div className="absolute bottom-3 left-1/2 z-10 w-[min(780px,95%)] -translate-x-1/2">
                    <div className="flex justify-center mb-1">
                      <button
                        type="button"
                        onClick={() => setDockCollapsed((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-emerald-500/30 bg-[#0A1224] px-3 py-1 font-mono text-[10.5px] text-emerald-300"
                      >
                        {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
                      </button>
                    </div>
                    {!dockCollapsed && (
                      <div className="rounded-xl border border-emerald-500/30 bg-[#0A1224] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2.5 min-w-[140px] flex-1">
                          <span className="font-mono text-[11px] text-slate-300 whitespace-nowrap">
                            {isEn ? 'Cutaway' : 'Cắt lớp'} ({Math.round(cutawayDepth * 100)}%)
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={cutawayDepth}
                            onChange={(e) => setCutawayDepth(Number(e.target.value))}
                            className="w-full accent-emerald-500"
                          />
                        </div>
                        <div className="flex items-center gap-2.5 min-w-[140px] flex-1">
                          <span className="font-mono text-[11px] text-slate-300 whitespace-nowrap">
                            {isEn ? 'Explode' : 'Tách lớp'} ({Math.round(explodeAmount * 100)}%)
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={explodeAmount}
                            onChange={(e) => setExplodeAmount(Number(e.target.value))}
                            className="w-full accent-cyan-400"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              ['isometric', 'Iso'],
                              ['cutaway', 'Cut'],
                              ['nucleoid_focus', 'Nucleus'],
                              ['reset', isEn ? 'Reset Cam' : 'Đặt lại Cam'],
                            ] as const
                          ).map(([p, lbl]) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() =>
                                setMacroCamReq((prev) => ({
                                  preset: p,
                                  nonce: (prev?.nonce ?? 0) + 1,
                                }))
                              }
                              className="rounded border border-slate-700 bg-[#040814] px-2 py-1 font-mono text-[10.5px] text-slate-200 hover:border-emerald-400"
                            >
                              {lbl}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setAutoRotate((v) => !v)}
                            className={`rounded border px-2 py-1 font-mono text-[10.5px] ${
                              autoRotate
                                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                : 'border-slate-700 bg-[#040814] text-slate-300'
                            }`}
                          >
                            {isEn ? 'Orbit' : 'Xoay'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {explorationLevel >= 2 && activeOrganelleId === 'nucleus' && (
                  <Suspense fallback={<ViewportChunkFallback label="Nuclear Console" />}>
                    <NuclearSubSceneConsole
                    cellKind={activeEukKind}
                    focusScene={nuclearFocusScene}
                    selectedStructureId={selectedEukStructureId}
                    chromatinLevel={chromatinLevel}
                    activeHistoneMods={activeHistoneMods}
                    activeNuclearActivity={activeNuclearActivity}
                    isPlaying={isPlaying}
                    progress={processProgress}
                    speed={playbackSpeed}
                    params={activityParams}
                    isolatedNpcPartId={isolatedNpcPartId}
                    npcCrossSectionActive={npcCrossSectionActive}
                    nucleosomeBuilder={nucleosomeBuilder}
                    p5TrackCargo={p5TrackCargo}
                    p5ActiveFlow={p5ActiveFlow}
                    onChangeP5TrackCargo={(cargo) => {
                      setP5TrackCargo(cargo);
                      if (cargo !== 'none' && nuclearVisualMode === 'structural') {
                        setNuclearVisualMode('dynamic');
                      }
                    }}
                    onChangeP5ActiveFlow={setP5ActiveFlow}
                    onSelectFlowStep={handleSelectP5FlowStep}
                    onSelectStructure={(sid) => {
                      syncNuclearStateFromStructure(sid);
                      setFocusPartReq((prev) => ({ partId: sid, nonce: (prev?.nonce ?? 0) + 1 }));
                    }}
                    onFocusStructure={(sid) =>
                      setFocusPartReq((prev) => ({ partId: sid, nonce: (prev?.nonce ?? 0) + 1 }))
                    }
                    onToggleIsolateNpcPart={(partId) =>
                      setIsolatedNpcPartId((prev) => (prev === partId ? null : partId))
                    }
                    onToggleNpcCrossSection={() => setNpcCrossSectionActive((v) => !v)}
                    onSelectFocusScene={handleSelectNuclearFocusScene}
                    onChangeNucleosomeBuilder={setNucleosomeBuilder}
                    onSelectChromatinLevel={(lvl) => {
                      setChromatinLevel(lvl);
                      setNuclearFocusScene('chromatin_nucleosome');
                      const lvlMap: Record<ChromatinDrillLevel, string> = {
                        1: 'chrom_dna_helix',
                        2: 'chrom_histone_core',
                        3: 'chrom_histone_octamer',
                        4: 'chrom_nucleosome',
                        5: 'chrom_linker_h1',
                        6: 'chrom_euchromatin',
                        7: 'nuc_chromatin_territories',
                      };
                      const stageMap: Record<ChromatinDrillLevel, 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8> = {
                        1: 1,
                        2: 2,
                        3: 3,
                        4: 5,
                        5: 7,
                        6: 8,
                        7: 8,
                      };
                      setSelectedEukStructureId(lvlMap[lvl]);
                      setNucleosomeBuilder((prev) => ({
                        ...prev,
                        stage: stageMap[lvl],
                        compareConfigMode: false,
                      }));
                    }}
                    onToggleHistoneMod={(key) => {
                      setActiveHistoneMods((prev) => {
                        const next = prev.includes(key)
                          ? prev.filter((k) => k !== key)
                          : [...prev, key];
                        setActivityParams((p) => ({
                          ...p,
                          histoneAcetylated: next.includes('acetylation'),
                          chromatinState: next.includes('methylation_repressive')
                            ? 'heterochromatin'
                            : 'euchromatin',
                        }));
                        return next;
                      });
                    }}
                    onSelectNuclearActivity={(kind) => {
                      setActiveNuclearActivity(kind);
                      setActiveActivityId(kind);
                      setIsPlaying(false);
                      if (nuclearVisualMode !== 'dynamic') {
                        setNuclearVisualMode('dynamic');
                      }
                    }}
                    onTogglePlay={() => {
                      if (nuclearVisualMode !== 'dynamic') {
                        setNuclearVisualMode('dynamic');
                      }
                      if (processProgress >= 0.99) setProcessProgress(0);
                      setIsPlaying((v) => !v);
                    }}
                    onStepForward={() => {
                      setIsPlaying(false);
                      if (nuclearVisualMode !== 'dynamic') setNuclearVisualMode('dynamic');
                      setProcessProgress((p) => Math.min(1, Number((p + 0.1).toFixed(2))));
                    }}
                    onResetProgress={() => {
                      setIsPlaying(false);
                      setProcessProgress(0);
                    }}
                    onChangeProgress={(p) => {
                      setIsPlaying(false);
                      if (nuclearVisualMode !== 'dynamic') setNuclearVisualMode('dynamic');
                      setProcessProgress(p);
                    }}
                    onChangeSpeed={setPlaybackSpeed}
                    onChangeParams={setActivityParams}
                    onOpenInActivityTab={handleLaunchCellularActivity}
                    onOpenGenomeExplorer={handleSemanticZoomToGenome}
                  />
                  </Suspense>
                )}
              </div>

              <div className="lg:col-span-2 xl:col-span-1">
                <Suspense fallback={<ViewportChunkFallback label="Inspector" />}>
                <EukaryoticScientificInspector
                  cellKind={activeEukKind}
                  animalVariant={animalVariant}
                  plantVariant={plantVariant}
                  ecmEnabled={ecmEnabled}
                  explorationLevel={explorationLevel}
                  node={activeEukNode}
                  onSelectStructure={(sid) => {
                    syncNuclearStateFromStructure(sid);
                    setFocusPartReq((prev) => ({ partId: sid, nonce: (prev?.nonce ?? 0) + 1 }));
                  }}
                  onEnterOrganelleDetail={handleEnterEukOrganelleDetail}
                  onLaunchActivity={handleLaunchCellularActivity}
                  onOpenGenomeExplorer={handleSemanticZoomToGenome}
                  onOpenProteinInLab={(pdbId) => {
                    setRequestedProteinId(pdbId);
                    switchTab('protein_lab');
                  }}
                />
                </Suspense>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'cells_viruses' && !isEukaryoticSpecimen && (
          <div className="mt-4 space-y-3">
            {/* Prokaryotic Morphology & Gram+ / Gram- Configuration Ribbon */}
            {organismId === 'ecoli' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-[#0A1224] px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-slate-400">
                    {isEn ? 'Morphology:' : 'Hình thái:'}
                  </span>
                  {(
                    [
                      ['bacillus', isEn ? 'Bacillus (Rod · Primary)' : 'Trực khuẩn (Chuẩn)'],
                      ['coccus', isEn ? 'Coccus (Spherical)' : 'Cầu khuẩn'],
                      ['spirillum', isEn ? 'Spirillum (Helical)' : 'Xoắn khuẩn'],
                    ] as const
                  ).map(([mId, lbl]) => (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => setMorphology(mId)}
                      className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                        morphology === mId
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                          : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-slate-400">
                    {isEn ? 'Cell Wall Mode:' : 'Chế độ thành Gram:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setGramComparisonMode('single');
                      setGramType('gram_negative');
                    }}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      gramComparisonMode === 'single' && gramType === 'gram_negative'
                        ? 'border-teal-400 bg-teal-500/20 text-teal-100'
                        : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-teal-500/40'
                    }`}
                  >
                    {isEn ? 'Gram-Negative (Gram−)' : 'Gram Âm (Gram−)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGramComparisonMode('single');
                      setGramType('gram_positive');
                      recordEvolutionEvent('cell_wall_compared');
                    }}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      gramComparisonMode === 'single' && gramType === 'gram_positive'
                        ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                        : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-violet-500/40'
                    }`}
                  >
                    {isEn ? 'Gram-Positive (Gram+)' : 'Gram Dương (Gram+)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGramComparisonMode('side_by_side');
                      recordEvolutionEvent('cell_wall_compared');
                    }}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      gramComparisonMode === 'side_by_side'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-amber-500/40'
                    }`}
                  >
                    {isEn ? 'Side-by-Side (Gram+ | Gram−)' : 'So sánh Song song (Gram+ | Gram−)'}
                  </button>
                </div>
              </div>
            )}

            {/* 3-Column Desktop Layout (Prokaryote: Left Tree · Center 3D · Right 9-Field Inspector) */}
            <div className="grid gap-4 xl:grid-cols-[288px_1fr_340px] lg:grid-cols-[270px_1fr]">
              {/* Left Column: Hierarchical Structure Explorer Tree (Prokaryote) or Viral Layer List */}
              {organismId === 'ecoli' ? (
                <ProkaryoteStructureTree
                  organism={organism}
                  selectedPartId={selectedPartId}
                  visibleParts={visibleParts}
                  morphology={morphology}
                  gramType={gramType}
                  gramComparisonMode={gramComparisonMode}
                  onSelectAndFocusPart={(pid) => {
                    setSelectedPartId(pid);
                    setFocusPartReq((prev) => ({ partId: pid, nonce: (prev?.nonce ?? 0) + 1 }));
                  }}
                  onToggleVisibility={(pid) =>
                    setVisibleParts((prev) => ({
                      ...prev,
                      [pid]: prev[pid] === false,
                    }))
                  }
                  onResetAllVisibility={() => setVisibleParts({})}
                />
              ) : (
                <aside className="rounded-xl border border-emerald-500/25 bg-[#0A1224] p-3.5 flex flex-col gap-3">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                      {isEn ? organism.taxonomyEn : organism.taxonomyVi}
                    </div>
                    <h2 className="mt-0.5 text-sm font-semibold text-slate-50">
                      {isEn ? organism.titleEn : organism.titleVi}
                    </h2>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">
                      {isEn ? organism.subtitleEn : organism.subtitleVi}
                    </p>
                  </div>

                  {organism.referenceDiagramUrl && (
                    <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
                      <button
                        type="button"
                        onClick={() => setShowRefDiagram((v) => !v)}
                        className="flex w-full items-center justify-between text-xs font-medium text-cyan-300"
                      >
                        <span>
                          {isEn
                            ? 'Reference Cross-Section Diagram'
                            : 'Sơ đồ giải phẫu đối chiếu'}
                        </span>
                        <span>{showRefDiagram ? '▾' : '▸'}</span>
                      </button>
                      {showRefDiagram && (
                        <div className="mt-2 overflow-hidden rounded border border-slate-800 bg-black">
                          <img
                            src={organism.referenceDiagramUrl}
                            alt="Enveloped ssRNA coronavirus anatomical cross-section"
                            referrerPolicy="no-referrer"
                            className="w-full h-auto object-contain"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5 max-h-[430px] overflow-y-auto pr-1">
                    <div className="font-mono text-[10.5px] uppercase tracking-wider text-slate-400">
                      {isEn ? 'Viral Structures' : 'Cấu trúc Virus (Chọn / Ẩn-Hiện)'}
                    </div>
                    {organism.parts.map((part) => {
                      const visible = visibleParts[part.id] !== false;
                      const active = part.id === selectedPartId;
                      return (
                        <div
                          key={part.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-500/12 text-emerald-50'
                              : 'border-slate-800 bg-[#040814] text-slate-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPartId(part.id);
                              setFocusPartReq((prev) => ({
                                partId: part.id,
                                nonce: (prev?.nonce ?? 0) + 1,
                              }));
                            }}
                            className="flex-1 text-left font-medium truncate"
                          >
                            {isEn ? part.nameEn : part.nameVi}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setVisibleParts((prev) => ({
                                ...prev,
                                [part.id]: !visible,
                              }))
                            }
                            aria-label={`Toggle ${part.nameEn}`}
                            className="p-1 text-slate-400 hover:text-emerald-300"
                          >
                            {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </aside>
              )}

              {/* Center Column: Unobstructed 3D Studio Viewport + Scale Bar + Bottom Dock */}
              <div className="relative h-[640px] overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
                <Suspense fallback={<ViewportChunkFallback label="Cell / Virus 3D" />}>
                  <MacroBio3DViewport
                    organismId={organismId}
                    selectedPartId={selectedPartId}
                    onSelectPart={(pid) => {
                      setSelectedPartId(pid);
                      if (organismId === 'ecoli') {
                        recordEvolutionEvent('prokaryote_inspected');
                      }
                    }}
                    onEnterGenomeExplorer={handleSemanticZoomToGenome}
                    visibleParts={visibleParts}
                    cutawayDepth={cutawayDepth}
                    explodeAmount={explodeAmount}
                    cameraPresetReq={macroCamReq}
                    focusPartReq={focusPartReq}
                    autoRotate={autoRotate}
                    morphology={morphology}
                    gramType={gramType}
                    gramComparisonMode={gramComparisonMode}
                  />
                </Suspense>

                {/* Top-left specimen HUD */}
                <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-emerald-500/25 bg-[#040814]/90 px-3 py-1.5 text-xs">
                  <div className="font-mono text-[10px] text-emerald-400">
                    {isEn
                      ? '3D SCIENTIFIC VIEWPORT · HOVER TO ANNOTATE'
                      : 'KHUNG 3D KHOA HỌC · DI CHUỘT ĐỂ XEM CHÚ THÍCH'}
                  </div>
                  <div className="font-medium text-slate-100">
                    {isEn ? activePart.nameEn : activePart.nameVi}
                  </div>
                </div>

                {/* Collapsible Bottom Control Dock */}
                <div className="absolute bottom-3 left-1/2 z-10 w-[min(780px,95%)] -translate-x-1/2">
                  <div className="flex justify-center mb-1">
                    <button
                      type="button"
                      onClick={() => setDockCollapsed((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-emerald-500/30 bg-[#0A1224] px-3 py-1 font-mono text-[10.5px] text-emerald-300"
                    >
                      {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
                    </button>
                  </div>
                  {!dockCollapsed && (
                    <div className="rounded-xl border border-emerald-500/30 bg-[#0A1224] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-[140px] flex-1">
                        <span className="font-mono text-[11px] text-slate-300 whitespace-nowrap">
                          {isEn ? 'Cutaway' : 'Cắt lớp'} ({Math.round(cutawayDepth * 100)}%)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          value={cutawayDepth}
                          onChange={(e) => setCutawayDepth(Number(e.target.value))}
                          className="w-full accent-emerald-500"
                        />
                      </div>
                      <div className="flex items-center gap-2.5 min-w-[140px] flex-1">
                        <span className="font-mono text-[11px] text-slate-300 whitespace-nowrap">
                          {isEn ? 'Explode' : 'Tách lớp'} ({Math.round(explodeAmount * 100)}%)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          value={explodeAmount}
                          onChange={(e) => setExplodeAmount(Number(e.target.value))}
                          className="w-full accent-cyan-400"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            ['isometric', 'Iso'],
                            ['cutaway', 'Cut'],
                            ['nucleoid_focus', 'Genome'],
                            ['reset', isEn ? 'Reset Cam' : 'Đặt lại Cam'],
                          ] as const
                        ).map(([p, lbl]) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() =>
                              setMacroCamReq((prev) => ({
                                preset: p,
                                nonce: (prev?.nonce ?? 0) + 1,
                              }))
                            }
                            className="rounded border border-slate-700 bg-[#040814] px-2 py-1 font-mono text-[10.5px] text-slate-200 hover:border-emerald-400"
                          >
                            {lbl}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setAutoRotate((v) => !v)}
                          className={`rounded border px-2 py-1 font-mono text-[10.5px] ${
                            autoRotate
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                              : 'border-slate-700 bg-[#040814] text-slate-300'
                          }`}
                        >
                          {isEn ? 'Orbit' : 'Xoay'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: 9-Field Scientific Inspector */}
              <div className="lg:col-span-2 xl:col-span-1">
                <ScientificInspectorPanel
                  organism={organism}
                  part={activePart}
                  gramType={gramType}
                  gramComparisonMode={gramComparisonMode}
                  onSelectPart={(pid) => {
                    setSelectedPartId(pid);
                    if (organismId === 'ecoli') {
                      recordEvolutionEvent('prokaryote_inspected');
                    }
                    setFocusPartReq((prev) => ({ partId: pid, nonce: (prev?.nonce ?? 0) + 1 }));
                  }}
                  onEnterGenomeExplorer={handleSemanticZoomToGenome}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'cellular_activities' && (
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Left Dynamic 3D Cellular Activity Viewport + Playback Transport */}
            <div className="space-y-3">
              <div className="relative h-[540px] overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
                <Suspense fallback={<ViewportChunkFallback label="Cellular Activity 3D" />}>
                  <CellularActivity3DViewport
                    processId={activeActivityId}
                    progress={processProgress}
                    params={activityParams}
                    onInspectOrganelle={handleEnterEukOrganelleDetail}
                  />
                </Suspense>

                <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-emerald-500/25 bg-[#040814]/90 px-3 py-1.5 text-xs">
                  <div className="font-mono text-[10px] text-emerald-400">
                    LEVEL 4 · CELLULAR ACTIVITY SIMULATION
                  </div>
                  <div className="font-medium text-slate-100">
                    {isEn
                      ? CELLULAR_ACTIVITY_CATALOG[activeActivityId].titleEn
                      : CELLULAR_ACTIVITY_CATALOG[activeActivityId].titleVi}
                  </div>
                </div>

                {/* Activity Playback Transport Dock */}
                <div className="absolute bottom-3 left-1/2 w-[min(680px,94%)] -translate-x-1/2 rounded-xl border border-emerald-500/30 bg-[#0A1224] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (processProgress >= 0.99) setProcessProgress(0);
                        setIsPlaying((v) => !v);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-[#040814] hover:bg-emerald-400"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      <span>
                        {isPlaying
                          ? isEn
                            ? 'Pause'
                            : 'Tạm dừng'
                          : processProgress > 0 && processProgress < 0.99
                            ? isEn
                              ? 'Resume'
                              : 'Tiếp tục'
                            : isEn
                              ? 'Start'
                              : 'Chạy'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setProcessProgress((p) => Math.min(1, Number((p + 0.1).toFixed(2))));
                      }}
                      className="rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1.5 text-slate-200 hover:border-emerald-400"
                      title="Step forward"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setProcessProgress(0);
                      }}
                      className="rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1.5 text-slate-200 hover:border-emerald-400"
                      title="Reset"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-1 min-w-[140px]">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={processProgress}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setProcessProgress(Number(e.target.value));
                      }}
                      className="w-full accent-emerald-500"
                    />
                    <span className="font-mono text-[11px] tabular-nums text-emerald-300 w-9 text-right">
                      {Math.round(processProgress * 100)}%
                    </span>
                  </div>

                  <select
                    aria-label="Activity simulation speed"
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    className="rounded border border-slate-700 bg-[#040814] px-2 py-1 font-mono text-[11px] text-slate-200"
                  >
                    <option value={0.25}>0.25x</option>
                    <option value={0.5}>0.5x</option>
                    <option value={1}>1.0x</option>
                    <option value={2}>2.0x</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Right Interactive Cellular Activity Telemetry, Controls & Links */}
            <Suspense fallback={<ViewportChunkFallback label="Activity Panel" />}>
            <CellularActivityPanel
              processId={activeActivityId}
              progress={processProgress}
              params={activityParams}
              activeCellKind={isEukaryoticSpecimen ? activeEukKind : activityParams.cellKind}
              p5TrackCargo={p5TrackCargo}
              p5ActiveFlow={p5ActiveFlow}
              onChangeP5TrackCargo={setP5TrackCargo}
              onChangeP5ActiveFlow={setP5ActiveFlow}
              onSelectFlowStep={handleSelectP5FlowStep}
              onSelectProcess={(id) => {
                setIsPlaying(false);
                setActiveActivityId(id);
                if (
                  id === 'nuclear_transport' ||
                  id === 'chromatin_remodeling' ||
                  id === 'ribosome_biogenesis' ||
                  id === 'dna_replication_repair' ||
                  id === 'transcription_rna_processing' ||
                  id === 'nuclear_cell_cycle'
                ) {
                  setActiveNuclearActivity(id);
                }
                setProcessProgress(0.25);
              }}
              onChangeParams={setActivityParams}
              onChangeProgress={(nextP) => {
                setIsPlaying(false);
                setProcessProgress(nextP);
              }}
              onOpenGenomeExplorer={handleSemanticZoomToGenome}
              onSwitchToPlantLeaf={() => {
                setSpecimenId('plant_cell');
                setPlantVariant('leaf_mesophyll');
                setActivityParams((prev) => ({ ...prev, cellKind: 'plant' }));
              }}
              onSwitchToAnimalCell={() => {
                setSpecimenId('animal_cell');
                setActivityParams((prev) => ({ ...prev, cellKind: 'animal' }));
              }}
              onInspectOrganelle={handleEnterEukOrganelleDetail}
            />
            </Suspense>
          </div>
        )}

        {(activeTab === 'genome_explorer' || activeTab === 'gene_builder') && (
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Left/Top Synchronized 3D Atom & Bond DNA/RNA Stage */}
            <div className="space-y-3">
              <div className="relative h-[540px] overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
                <Suspense fallback={<ViewportChunkFallback label="Genome Molecule 3D" />}>
                  <GenomeMolecule3DViewport
                    geneState={geneState}
                    displayMode={molecularMode}
                    constructionStep={activeTab === 'gene_builder' ? constructionStep : 9}
                    selectedNtIndex={selectedNtIndex}
                    windowStartIdx={windowStartIdx}
                    onSelectNtIndex={(idx) => setSelectedNtIndex(idx)}
                    cameraPresetReq={molCamReq}
                  />
                </Suspense>

                {/* Top-left molecular telemetry */}
                <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-emerald-500/25 bg-[#040814]/90 px-3 py-1.5 text-xs">
                  <div className="font-mono text-[10px] text-emerald-400">
                    {isEn ? 'MODE A — ATOM/BOND 3D STRUCTURE' : 'MODE A — CẤU TRÚC PHÂN TỬ 3D'}
                  </div>
                  <div className="font-mono text-[11px] text-slate-100">
                    {geneState.gene.symbol} · window nt {windowStartIdx + 1}–
                    {Math.min(geneState.codingStrand5to3.length, windowStartIdx + 18)} ·{' '}
                    {geneState.gene.acidKind === 'RNA' ? '+ssRNA (Ribose 2’-OH)' : 'B-dsDNA (5’→3’ / 3’→5’)'}
                  </div>
                </div>

                {/* Back to Cell/Virus button */}
                <button
                  type="button"
                  onClick={() => switchTab('cells_viruses')}
                  className="absolute top-3 right-3 rounded-lg border border-emerald-500/35 bg-[#0A1224] px-2.5 py-1.5 font-mono text-[11px] text-emerald-300 hover:bg-emerald-500/15"
                >
                  ← {isEn ? 'Back to Cell/Virus 3D' : 'Quay lại Tế bào / Virus'}
                </button>

                {/* Bottom Molecular Controls Dock */}
                <div className="absolute bottom-3 left-1/2 w-[min(700px,94%)] -translate-x-1/2 rounded-xl border border-emerald-500/30 bg-[#0A1224] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        ['helix', isEn ? 'Helix 3D' : 'Xoắn 3D'],
                        ['ladder', isEn ? 'Unwound 5’→3’' : 'Mở mạch 5’→3’'],
                        ['single_nucleotide', isEn ? 'Single nt' : '1 Nucleotide'],
                      ] as const
                    ).map(([mId, lbl]) => (
                      <button
                        key={mId}
                        type="button"
                        onClick={() => setMolecularMode(mId)}
                        className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
                          molecularMode === mId
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-[#040814] text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['helix_overview', 'Overview'],
                        ['polarity_5to3', "5'→3'"],
                        ['polarity_3to5', "3'→5'"],
                        ['hbond_macro', 'H-Bonds'],
                      ] as const
                    ).map(([preset, lbl]) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setMolCamReq((p) => ({ preset, nonce: (p?.nonce ?? 0) + 1 }))
                        }
                        className="rounded border border-slate-700 bg-[#040814] px-2 py-1 font-mono text-[10.5px] text-cyan-300 hover:border-cyan-400"
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sequence Window Slider (to scan along the entire gene in 3D) */}
              <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
                <span className="font-mono text-[11px] text-slate-300 whitespace-nowrap">
                  {isEn ? '3D Segment Window' : 'Cửa sổ đoạn 3D'}: nt {windowStartIdx + 1}–
                  {Math.min(geneState.codingStrand5to3.length, windowStartIdx + 18)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, geneState.codingStrand5to3.length - 18)}
                  value={windowStartIdx}
                  onChange={(e) => setWindowStartIdx(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
            </div>

            {/* Right Column: Synchronized Genome Map or 9-Step Gene Builder */}
            <div className="space-y-4">
              {activeTab === 'genome_explorer' ? (
                <>
                  <Suspense fallback={<ViewportChunkFallback label="Genome Map" />}>
                  <GenomeMapPanel
                    organism={organism}
                    geneState={geneState}
                    customGenes={customGenes}
                    selectedNtIndex={selectedNtIndex}
                    onSelectGene={handleSelectGene}
                    onDeleteCustomGene={(id) => {
                      const next = deleteCustomGeneRecord(id);
                      setCustomGenes(next);
                      if (geneId === id) {
                        setGeneId(organism.genes[0].id);
                      }
                    }}
                    onOpenComposer={() => setComposerOpen(true)}
                    onSelectNtIndex={(idx) => {
                      setSelectedNtIndex(idx);
                      setWindowStartIdx(Math.max(0, Math.min(geneState.codingStrand5to3.length - 18, idx - 4)));
                    }}
                    onFocus3DRange={(start) => {
                      setWindowStartIdx(Math.max(0, Math.min(geneState.codingStrand5to3.length - 18, start)));
                      setMolCamReq((p) => ({ preset: 'helix_overview', nonce: (p?.nonce ?? 0) + 1 }));
                    }}
                  />
                  </Suspense>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => switchTab('gene_builder')}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#040814] hover:bg-emerald-400"
                    >
                      <span>
                        {isEn
                          ? 'Open 9-Step Gene Structure Builder →'
                          : 'Mở Gene Structure Builder (9 bước) →'}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                <Suspense fallback={<ViewportChunkFallback label="Gene Builder" />}>
                <GeneBuilderPanel
                  geneState={geneState}
                  constructionStep={constructionStep}
                  onChangeStep={(st) => {
                    setConstructionStep(st);
                    if (st >= 9) {
                      recordEvolutionEvent('gene_created_or_assembled');
                    }
                    if (st === 1) setMolecularMode('single_nucleotide');
                    else if (st <= 4) setMolecularMode('ladder');
                    else setMolecularMode('helix');
                  }}
                  selectedNtIndex={selectedNtIndex}
                  onSelectNtIndex={(idx) => {
                    setSelectedNtIndex(idx);
                    setWindowStartIdx(Math.max(0, Math.min(geneState.codingStrand5to3.length - 18, idx - 4)));
                  }}
                  onJumpToProcess={(target) => {
                    setProcessProgress(0.15);
                    switchTab(target);
                  }}
                  onOpenComposer={() => setComposerOpen(true)}
                  onOpenGeneticEngineering={() => switchTab('genetic_engineering')}
                />
                </Suspense>
              )}
            </div>
          </div>
        )}

        {is3DProcessTab && (
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Left Dynamic 3D Process Viewport + Playback Transport */}
            <div className="space-y-3">
              <div className="relative h-[520px] overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
                <Suspense fallback={<ViewportChunkFallback label="Process 3D" />}>
                  <Process3DViewport
                    mode={processMode}
                    geneState={geneState}
                    progress={processProgress}
                    replicationModel={replicationModel}
                    replicationGeneration={replicationGeneration}
                    activeCodonIndex={selectedCodonIndex}
                  />
                </Suspense>

                <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-emerald-500/25 bg-[#040814]/90 px-3 py-1.5 text-xs">
                  <div className="font-mono text-[10px] text-emerald-400">
                    {activeTab === 'replication'
                      ? 'P5 · DNA REPLICATION ENGINE'
                      : activeTab === 'transcription'
                        ? 'P6 · TRANSCRIPTION ENGINE'
                        : 'P7 · 70S RIBOSOME TRANSLATION'}
                  </div>
                  <div className="font-medium text-slate-100">
                    {geneState.gene.symbol} · {isEn ? organism.titleEn : organism.titleVi}
                  </div>
                </div>

                {/* Process Playback Transport Dock */}
                <div className="absolute bottom-3 left-1/2 w-[min(680px,94%)] -translate-x-1/2 rounded-xl border border-emerald-500/30 bg-[#0A1224] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (processProgress >= 0.99) setProcessProgress(0);
                        setIsPlaying((v) => !v);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-[#040814] hover:bg-emerald-400"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      <span>
                        {isPlaying
                          ? isEn
                            ? 'Pause'
                            : 'Tạm dừng'
                          : processProgress > 0 && processProgress < 0.99
                            ? isEn
                              ? 'Resume'
                              : 'Tiếp tục'
                            : isEn
                              ? 'Start'
                              : 'Chạy'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setSelectedCodonIndex(null);
                        setProcessProgress((p) => Math.min(1, Number((p + 0.1).toFixed(2))));
                      }}
                      className="rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1.5 text-slate-200 hover:border-emerald-400"
                      title="Step forward"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setSelectedCodonIndex(null);
                        setProcessProgress(0);
                      }}
                      className="rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1.5 text-slate-200 hover:border-emerald-400"
                      title="Reset"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-1 min-w-[140px]">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={processProgress}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setSelectedCodonIndex(null);
                        setProcessProgress(Number(e.target.value));
                      }}
                      className="w-full accent-emerald-500"
                    />
                    <span className="font-mono text-[11px] tabular-nums text-emerald-300 w-9 text-right">
                      {Math.round(processProgress * 100)}%
                    </span>
                  </div>

                  <select
                    aria-label="Simulation speed"
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    className="rounded border border-slate-700 bg-[#040814] px-2 py-1 font-mono text-[11px] text-slate-200"
                  >
                    <option value={0.5}>0.5x</option>
                    <option value={1}>1.0x</option>
                    <option value={2}>2.0x</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Right Interactive Process Controls & Real-time Scientific Telemetry */}
            <div className="space-y-4">
              <Suspense fallback={<ViewportChunkFallback label="Process Controls" />}>
                {activeTab === 'replication' && (
                  <ReplicationControlPanel
                    geneState={geneState}
                    replicationSubView={replicationSubView}
                    onChangeSubView={setReplicationSubView}
                    replicationModel={replicationModel}
                    onChangeModel={setReplicationModel}
                    generation={replicationGeneration}
                    onChangeGeneration={setReplicationGeneration}
                    progress={processProgress}
                  />
                )}
                {activeTab === 'transcription' && (
                  <TranscriptionControlPanel geneState={geneState} progress={processProgress} />
                )}
                {activeTab === 'translation' && (
                  <TranslationControlPanel
                    geneState={geneState}
                    progress={processProgress}
                    selectedCodonIndex={selectedCodonIndex}
                    onSelectCodon={(idx, targetP) => {
                      setIsPlaying(false);
                      setSelectedCodonIndex(idx);
                      setProcessProgress(targetP);
                    }}
                    onOpenProteinLab={() => switchTab('protein_lab')}
                  />
                )}
              </Suspense>

              {/* Quick Cross-Process Navigation */}
              <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">
                  {isEn ? 'Next Molecular Link:' : 'Chuỗi khám phá tiếp theo:'}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => switchTab('integrated')}
                    className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-medium text-emerald-200 hover:bg-emerald-500/25"
                  >
                    {isEn ? 'Integrated Mutation & Export →' : 'Tích hợp, Đột biến & Xuất CSV/JSON →'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'protein_lab' && (
          <Suspense fallback={<ViewportChunkFallback label="Protein Lab 3D" />}>
            <ProteinLabWorkspace
              geneState={geneState}
              requestedProteinId={requestedProteinId}
              onNavigateBiologyLab={(lnk) => {
                if (lnk.tab === 'cellular_activities') {
                  if (lnk.structureId === 'mitochondria') {
                    setActiveActivityId('mitochondrial_respiration');
                  } else if (lnk.structureId === 'plasma_membrane') {
                    setActiveActivityId('membrane_transport');
                  } else if (lnk.structureId === 'golgi') {
                    setActiveActivityId('gene_expression');
                  }
                  switchTab('cellular_activities');
                  return;
                }
                if (lnk.structureId === 'peptidoglycan') {
                  handleSelectSpecimen('ecoli');
                  setSelectedPartId('peptidoglycan');
                  setFocusPartReq((prev) => ({
                    partId: 'peptidoglycan',
                    nonce: (prev?.nonce ?? 0) + 1,
                  }));
                  switchTab('cells_viruses');
                  return;
                }
                if (lnk.system === 'nuclear' || lnk.structureId === 'ecm') {
                  handleSelectSpecimen('animal_cell');
                  if (lnk.structureId === 'chromatin_nucleosome') {
                    setExplorationLevel(2);
                    setActiveOrganelleId('nucleus');
                    setSelectedEukStructureId('nuc_chromatin');
                    setNuclearFocusScene('chromatin_nucleosome');
                  } else if (lnk.structureId === 'ecm') {
                    setEcmEnabled(true);
                    setSelectedEukStructureId('plasma_membrane');
                  }
                  switchTab('cells_viruses');
                  return;
                }
                switchTab(lnk.tab);
              }}
            />
          </Suspense>
        )}

        {activeTab === 'genetic_engineering' && (
          <Suspense fallback={<ViewportChunkFallback label="Genetic Engineering 3D" />}>
            <GeneticEngineeringWorkspace
              activeGeneState={geneState}
              customGenes={customGenes}
              onOpenComposer={() => setComposerOpen(true)}
              onSaveAndActivateCustomGene={(record, targetTab) =>
                handleActivateCustomRecord(record, targetTab)
              }
              onSelectGeneId={handleSelectGene}
            />
          </Suspense>
        )}

        {activeTab === 'genetics' && (
          <Suspense fallback={<ViewportChunkFallback label="Genetics & Pedigree" />}>
            <GeneticsWorkspace />
          </Suspense>
        )}

        {activeTab === 'neuro_virology' && (
          <Suspense fallback={<ViewportChunkFallback label="Virus & Action Potential" />}>
            <NeuroVirologyWorkspace />
          </Suspense>
        )}

        {(activeTab === 'integrated' || activeTab === 'validation') && (
          <div className="mt-4">
            <Suspense fallback={<ViewportChunkFallback label="Validation" />}>
              <IntegratedValidationPanel
                mode={activeTab}
                geneState={geneState}
                mutation={mutation}
                onChangeMutation={setMutation}
                replicationModel={replicationModel}
                replicationGeneration={replicationGeneration}
                onNavigateTab={switchTab}
                onSelectNtIndex={(idx) => {
                  setSelectedNtIndex(idx);
                  setWindowStartIdx(Math.max(0, idx - 4));
                }}
              />
            </Suspense>
          </div>
        )}
      </div>

      {composerOpen && (
        <Suspense fallback={null}>
          <CustomGeneComposerModal
            open={composerOpen}
            onClose={() => setComposerOpen(false)}
            onSaved={(record, nextList) => {
              setCustomGenes(nextList);
              handleActivateCustomRecord(
                record,
                activeTab === 'cells_viruses' ? 'gene_builder' : undefined
              );
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
