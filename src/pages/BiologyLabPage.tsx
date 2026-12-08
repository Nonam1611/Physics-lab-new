import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Dna,
  Eye,
  EyeOff,
  Microscope,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
} from 'lucide-react';
import { ORGANISM_LIST, ORGANISM_PROFILES } from '../biology/bioCatalog';
import { computeGeneState, runScientificValidation } from '../biology/bioEngine';
import { GeneBuilderPanel } from '../biology/GeneBuilderPanel';
import { GenomeMapPanel } from '../biology/GenomeMapPanel';
import {
  GenomeMolecule3DViewport,
  type MolecularDisplayMode,
} from '../biology/GenomeMolecule3DViewport';
import { IntegratedValidationPanel } from '../biology/IntegratedValidationPanel';
import { MacroBio3DViewport } from '../biology/MacroBio3DViewport';
import {
  Process3DViewport,
  type ProcessSceneMode,
} from '../biology/Process3DViewport';
import {
  ReplicationControlPanel,
  TranscriptionControlPanel,
  TranslationControlPanel,
} from '../biology/ProcessPanels';
import {
  ProkaryoteStructureTree,
  ScientificInspectorPanel,
} from '../biology/ProkaryoteExplorerPanels';
import type {
  BiologyWorkspaceTab,
  CameraMacroPreset,
  CameraMolecularPreset,
  GramComparisonMode,
  GramStainType,
  OrganismId,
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

  // P0 Unified State Coordinator
  const [activeTab, setActiveTab] = useState<BiologyWorkspaceTab>(initialTab);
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

  // Sync external route prop changes cleanly
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const switchTab = (next: BiologyWorkspaceTab) => {
    setActiveTab(next);
    setIsPlaying(false);
    onSyncRouteTab?.(next);
  };

  const organism = ORGANISM_PROFILES[organismId];
  const geneState = useMemo(
    () => computeGeneState(organismId, geneId, mutation),
    [organismId, geneId, mutation]
  );

  const validationResults = useMemo(
    () => runScientificValidation(geneState, replicationModel, replicationGeneration),
    [geneState, replicationModel, replicationGeneration]
  );
  const passCount = validationResults.filter((v) => v.passed).length;

  // Handle organism switch cleanly resetting gene, part & RNA/DNA mutation base
  const handleSelectOrganism = (nextOrg: OrganismId) => {
    const profile = ORGANISM_PROFILES[nextOrg];
    setOrganismId(nextOrg);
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

  const handleSelectGene = (nextGeneId: string) => {
    setGeneId(nextGeneId);
    const targetGene = organism.genes.find((g) => g.id === nextGeneId) ?? organism.genes[0];
    const startReg = targetGene.regions.find((r) => r.role === 'start_codon');
    const focus = startReg ? startReg.startIdx : 22;
    setSelectedNtIndex(focus);
    setWindowStartIdx(Math.max(0, focus - 4));
    setSelectedCodonIndex(null);
    setMutation({
      type: 'none',
      index: Math.min(targetGene.sequence5to3.length - 1, focus + 3),
      base: targetGene.acidKind === 'RNA' ? 'U' : 'G',
    });
  };

  // Continuous playback timeline loop for Replication / Transcription / Translation
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setProcessProgress((prev) => {
        const next = prev + dt * 0.14 * playbackSpeed;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, playbackSpeed]);

  const activePart =
    organism.parts.find((p) => p.id === selectedPartId) ?? organism.parts[0];

  const handleSemanticZoomToGenome = () => {
    setMacroCamReq((prev) => ({ preset: 'nucleoid_focus', nonce: (prev?.nonce ?? 0) + 1 }));
    window.setTimeout(() => {
      switchTab('genome_explorer');
    }, 180);
  };

  const tabs: Array<{ id: BiologyWorkspaceTab; labelVi: string; labelEn: string }> = [
    { id: 'cells_viruses', labelVi: '1. Vi khuẩn & Virus 3D', labelEn: '1. Cells & Viruses 3D' },
    { id: 'genome_explorer', labelVi: '2. Genome Explorer', labelEn: '2. Genome Explorer' },
    { id: 'gene_builder', labelVi: '3. Gene Builder', labelEn: '3. Gene Builder' },
    { id: 'replication', labelVi: '4. Nhân đôi DNA', labelEn: '4. Replication' },
    { id: 'transcription', labelVi: '5. Phiên mã', labelEn: '5. Transcription' },
    { id: 'translation', labelVi: '6. Dịch mã', labelEn: '6. Translation' },
    { id: 'integrated', labelVi: '7. Tích hợp & Đột biến', labelEn: '7. Integrated & Export' },
    { id: 'validation', labelVi: '8. Kiểm định P9', labelEn: '8. Validation' },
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
                ? 'Bacterial & Viral 3D — Genome Exploration'
                : 'Thế giới Vi khuẩn & Virus 3D — Khám phá Bộ Gene'}
            </h1>
          </div>

          {/* Organism + Gene Quick Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {ORGANISM_LIST.map((org) => {
              const active = org.id === organismId;
              return (
                <button
                  key={org.id}
                  type="button"
                  onClick={() => handleSelectOrganism(org.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-500/40'
                  }`}
                >
                  {org.id === 'ecoli'
                    ? 'E. coli (Bacteria)'
                    : org.id === 'phage_t4'
                      ? 'Phage T4 (dsDNA)'
                      : 'ssRNA(+) Virus'}
                </button>
              );
            })}

            <select
              aria-label={isEn ? 'Active gene selector' : 'Chọn gene khám phá'}
              value={geneState.gene.id}
              onChange={(e) => handleSelectGene(e.target.value)}
              className="rounded-lg border border-emerald-500/35 bg-[#0A1224] px-3 py-1.5 font-mono text-xs text-emerald-200 focus:border-emerald-400 focus:outline-none"
            >
              {organism.genes.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.symbol} ({g.category === 'functional_rna' ? 'ncRNA' : 'ORF'})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Workspace Module Navigation Tabs */}
        <div className="mt-4 flex gap-1.5 overflow-x-auto pb-2">
          {tabs.map((tb) => {
            const active = activeTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => switchTab(tb.id)}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-emerald-400 bg-emerald-500 text-[#040814] font-semibold'
                    : 'border-slate-800 bg-[#0A1224] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-100'
                }`}
              >
                {isEn ? tb.labelEn : tb.labelVi}
              </button>
            );
          })}
        </div>

        {/* Scientific Accuracy Guardrail Banner (organism-specific) */}
        <div className="mt-2 rounded-lg border border-emerald-500/20 bg-[#0A1224] px-3.5 py-2 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{isEn ? organism.scientificGuardrailEn : organism.scientificGuardrailVi}</span>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-cyan-300 shrink-0">
            {organism.genomeSizeLabel} · {geneState.gene.symbol} ({geneState.effectiveSequence5to3.length} nt)
          </span>
        </div>

        {/* MAIN VIEWPORT & SPLIT / 3-COLUMN WORKSPACE CONTENT */}
        {activeTab === 'cells_viruses' && (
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
                    onClick={() => setGramComparisonMode('side_by_side')}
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
                <MacroBio3DViewport
                  organismId={organismId}
                  selectedPartId={selectedPartId}
                  onSelectPart={(pid) => setSelectedPartId(pid)}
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
                    setFocusPartReq((prev) => ({ partId: pid, nonce: (prev?.nonce ?? 0) + 1 }));
                  }}
                  onEnterGenomeExplorer={handleSemanticZoomToGenome}
                />
              </div>
            </div>
          </div>
        )}

        {(activeTab === 'genome_explorer' || activeTab === 'gene_builder') && (
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Left/Top Synchronized 3D Atom & Bond DNA/RNA Stage */}
            <div className="space-y-3">
              <div className="relative h-[540px] overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
                <GenomeMolecule3DViewport
                  geneState={geneState}
                  displayMode={molecularMode}
                  constructionStep={activeTab === 'gene_builder' ? constructionStep : 9}
                  selectedNtIndex={selectedNtIndex}
                  windowStartIdx={windowStartIdx}
                  onSelectNtIndex={(idx) => setSelectedNtIndex(idx)}
                  cameraPresetReq={molCamReq}
                />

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
                  <GenomeMapPanel
                    organism={organism}
                    geneState={geneState}
                    selectedNtIndex={selectedNtIndex}
                    onSelectGene={handleSelectGene}
                    onSelectNtIndex={(idx) => {
                      setSelectedNtIndex(idx);
                      setWindowStartIdx(Math.max(0, Math.min(geneState.codingStrand5to3.length - 18, idx - 4)));
                    }}
                    onFocus3DRange={(start) => {
                      setWindowStartIdx(Math.max(0, Math.min(geneState.codingStrand5to3.length - 18, start)));
                      setMolCamReq((p) => ({ preset: 'helix_overview', nonce: (p?.nonce ?? 0) + 1 }));
                    }}
                  />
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
                <GeneBuilderPanel
                  geneState={geneState}
                  constructionStep={constructionStep}
                  onChangeStep={(st) => {
                    setConstructionStep(st);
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
                />
              )}
            </div>
          </div>
        )}

        {is3DProcessTab && (
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Left Dynamic 3D Process Viewport + Playback Transport */}
            <div className="space-y-3">
              <div className="relative h-[520px] overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
                <Process3DViewport
                  mode={processMode}
                  geneState={geneState}
                  progress={processProgress}
                  replicationModel={replicationModel}
                  replicationGeneration={replicationGeneration}
                  activeCodonIndex={selectedCodonIndex}
                />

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
                />
              )}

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

        {(activeTab === 'integrated' || activeTab === 'validation') && (
          <div className="mt-4">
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
          </div>
        )}
      </div>
    </div>
  );
}
