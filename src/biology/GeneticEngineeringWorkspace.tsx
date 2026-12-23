import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Dna,
  FlaskConical,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { AgaroseGelCanvas } from './AgaroseGelCanvas';
import { ORGANISM_PROFILES } from './bioCatalog';
import { Biotech3DViewport, type BiotechCameraPreset } from './Biotech3DViewport';
import {
  deleteEngineeringRun,
  loadSavedEngineeringRuns,
  saveEngineeringRun,
} from './customGeneStore';
import { recordEvolutionEvent } from './evolutionStore';
import {
  RESTRICTION_ENZYME_LIBRARY,
  buildDigestGelLane,
  buildLadderLane,
  computeGelMigration,
  digestDnaLinear,
  pickOptimalPrimers,
  scanPamSites,
  simulateCrisprEdit,
  simulatePcrAmplification,
} from './molecularEngineeringEngine';
import type {
  BiologyWorkspaceTab,
  ComputedGeneState,
  CrisprRepairMode,
  CustomGeneRecord,
  GelBandSpec,
  GelLaneSpec,
  GeneDefinition,
  RestrictionEnzymeId,
  SavedEngineeringRun,
} from './types';

type SubToolMode = 'crispr' | 'pcr' | 'gel';

interface GeneticEngineeringWorkspaceProps {
  activeGeneState: ComputedGeneState;
  customGenes: CustomGeneRecord[];
  onOpenComposer: () => void;
  onSaveAndActivateCustomGene: (
    record: CustomGeneRecord,
    targetTab?: BiologyWorkspaceTab
  ) => void;
  onSelectGeneId: (geneId: string) => void;
}

const ALL_ENZYMES: RestrictionEnzymeId[] = [
  'EcoRI',
  'BamHI',
  'HindIII',
  'PstI',
  'SalI',
  'NotI',
];

export function GeneticEngineeringWorkspace({
  activeGeneState,
  customGenes,
  onOpenComposer,
  onSaveAndActivateCustomGene,
  onSelectGeneId,
}: GeneticEngineeringWorkspaceProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [subMode, setSubMode] = useState<SubToolMode>('crispr');

  // Collect all dsDNA genes (built-in E.coli/Phage T4 + user custom DNA constructs)
  const availableDnaGenes = useMemo<GeneDefinition[]>(() => {
    const builtIn = [
      ...ORGANISM_PROFILES.ecoli.genes,
      ...ORGANISM_PROFILES.phage_t4.genes,
    ].filter((g) => g.acidKind === 'DNA');
    const customDna = customGenes.map((r) => r.gene).filter((g) => g.acidKind === 'DNA');
    return [...customDna, ...builtIn];
  }, [customGenes]);

  const targetGene = useMemo(() => {
    if (activeGeneState.gene.acidKind === 'DNA') {
      return activeGeneState.gene;
    }
    return availableDnaGenes[0] ?? ORGANISM_PROFILES.ecoli.genes[0];
  }, [activeGeneState.gene, availableDnaGenes]);

  // 3D Playback & Camera state
  const [simProgress, setSimProgress] = useState<number>(0.68);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [camReq, setCamReq] = useState<{ preset: BiotechCameraPreset; nonce: number } | null>(
    null
  );

  // CRISPR-Cas9 State
  const pamSites = useMemo(() => scanPamSites(targetGene.sequence5to3), [targetGene.sequence5to3]);
  const [selectedPamId, setSelectedPamId] = useState<string>('');
  const activePam = useMemo(
    () => pamSites.find((p) => p.id === selectedPamId) ?? pamSites[0] ?? null,
    [pamSites, selectedPamId]
  );
  const [gRNAInput, setGRNAInput] = useState<string>('');
  const [repairMode, setRepairMode] = useState<CrisprRepairMode>('nhej_del');
  const [deleteCount, setDeleteCount] = useState<number>(2);
  const [indelBases, setIndelBases] = useState<string>('GCCACCATGGGT');

  useEffect(() => {
    if (activePam) {
      setGRNAInput(activePam.spacer20.replace(/T/g, 'U'));
    } else {
      setGRNAInput('');
    }
  }, [activePam?.id, activePam?.spacer20]);

  const crisprResult = useMemo(() => {
    if (!activePam) return null;
    return simulateCrisprEdit({
      sourceGene: targetGene,
      pamSite: activePam,
      gRNAInput20: gRNAInput,
      repairMode,
      deleteCount,
      indelBases: repairMode === 'nhej_ins' ? indelBases.slice(0, 6) : indelBases,
      customGenes: customGenes.map((c) => c.gene),
    });
  }, [targetGene, activePam, gRNAInput, repairMode, deleteCount, indelBases, customGenes]);

  // PCR State
  const [fwdPrimer, setFwdPrimer] = useState<string>('');
  const [revPrimer, setRevPrimer] = useState<string>('');
  const [annealingTempC, setAnnealingTempC] = useState<number>(56);
  const [pcrCycles, setPcrCycles] = useState<number>(25);

  useEffect(() => {
    const auto = pickOptimalPrimers(targetGene.sequence5to3);
    setFwdPrimer(auto.forwardPrimer);
    setRevPrimer(auto.reversePrimer);
    setAnnealingTempC(auto.recommendedTaC);
  }, [targetGene.id, targetGene.sequence5to3]);

  const pcrResult = useMemo(
    () =>
      simulatePcrAmplification({
        templateSeq: targetGene.sequence5to3,
        forwardPrimer: fwdPrimer,
        reversePrimer: revPrimer,
        annealingTempC,
        cycles: pcrCycles,
      }),
    [targetGene.sequence5to3, fwdPrimer, revPrimer, annealingTempC, pcrCycles]
  );

  // Restriction Digest & Agarose Gel State
  const [selectedEnzymes, setSelectedEnzymes] = useState<RestrictionEnzymeId[]>(['EcoRI', 'BamHI']);
  const [agarosePct, setAgarosePct] = useState<number>(1.2);
  const [voltageV, setVoltageV] = useState<number>(100);
  const [gelProgress, setGelProgress] = useState<number>(0.85);
  const [gelPlaying, setGelPlaying] = useState<boolean>(false);
  const [extraLanes, setExtraLanes] = useState<GelLaneSpec[]>([]);
  const [selectedGelBand, setSelectedGelBand] = useState<{
    lane: GelLaneSpec;
    band: GelBandSpec;
  } | null>(null);
  const [savedRuns, setSavedRuns] = useState<SavedEngineeringRun[]>(() =>
    loadSavedEngineeringRuns()
  );

  const digestOutput = useMemo(
    () => digestDnaLinear(targetGene.sequence5to3, selectedEnzymes),
    [targetGene.sequence5to3, selectedEnzymes]
  );

  const gelLanes = useMemo<GelLaneSpec[]>(() => {
    const ladder = buildLadderLane(agarosePct, voltageV);
    const uncutLane = buildDigestGelLane(
      'lane_uncut',
      'Uncut DNA',
      [
        {
          index: 1,
          startBp: 0,
          endBp: targetGene.sequence5to3.length,
          lengthBp: targetGene.sequence5to3.length,
          leftEndLabel: "5'",
          rightEndLabel: "3'",
          sequencePreview: `${targetGene.sequence5to3.slice(0, 12)}…`,
        },
      ],
      'uncut',
      agarosePct,
      voltageV
    );
    const digestLane = buildDigestGelLane(
      'lane_digest',
      selectedEnzymes.length ? selectedEnzymes.join('+') : 'No Enzyme',
      digestOutput.fragments,
      'digest',
      agarosePct,
      voltageV
    );
    // Recompute extra lanes Rf dynamically whenever agarose% or voltage changes
    const recalibratedExtra = extraLanes.map((ln) => ({
      ...ln,
      bands: ln.bands.map((b) => ({
        ...b,
        relativeMigration: computeGelMigration(b.lengthBp, agarosePct, voltageV),
      })),
    }));
    return [ladder, uncutLane, digestLane, ...recalibratedExtra];
  }, [targetGene.sequence5to3, selectedEnzymes, digestOutput.fragments, extraLanes, agarosePct, voltageV]);

  // Playback loop for 3D CRISPR / PCR
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let done = false;
      setSimProgress((prev) => {
        const next = prev + dt * 0.16 * speed;
        if (next >= 1) {
          done = true;
          return 1;
        }
        return next;
      });
      if (done) {
        setIsPlaying(false);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, speed]);

  // Playback loop for Gel Electrophoresis
  useEffect(() => {
    if (!gelPlaying) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let done = false;
      setGelProgress((prev) => {
        const next = prev + dt * 0.25 * (voltageV / 100);
        if (next >= 1) {
          done = true;
          return 1;
        }
        return next;
      });
      if (done) {
        setGelPlaying(false);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [gelPlaying, voltageV]);

  const crisprStageText = useMemo(() => {
    if (simProgress < 0.25) {
      return isEn ? 'Stage 1/4 · PAM Scanning (5’-NGG-3’)' : 'Pha 1/4 · Dò tìm motif PAM (5’-NGG-3’)';
    }
    if (simProgress < 0.55) {
      return isEn ? 'Stage 2/4 · R-Loop Unwinding & sgRNA Hybridization' : 'Pha 2/4 · Mở xoắn R-Loop & Bắt cặp sgRNA';
    }
    if (simProgress < 0.8) {
      return crisprResult && crisprResult.cleavageEfficiencyPct === 0
        ? isEn
          ? 'Stage 3/4 · Mismatch Abort (No DSB Cleavage)'
          : 'Pha 3/4 · Lệch cặp sgRNA — Hủy cắt DSB'
        : isEn
          ? 'Stage 3/4 · HNH & RuvC Double-Strand Cleavage'
          : 'Pha 3/4 · Cắt đứt mạch kép (HNH + RuvC)';
    }
    return repairMode === 'hdr_knockin'
      ? isEn
        ? 'Stage 4/4 · HDR Donor Integration'
        : 'Pha 4/4 · Chèn đoạn khuôn HDR'
      : isEn
        ? 'Stage 4/4 · NHEJ End-Joining Repair'
        : 'Pha 4/4 · Sửa chữa nối đầu NHEJ';
  }, [simProgress, crisprResult, repairMode, isEn]);

  const pcrStageText = useMemo(() => {
    if (simProgress < 0.33) {
      return isEn ? '95°C · Denaturation (dsDNA → ssDNA)' : '95°C · Biến tính (tách 2 mạch DNA)';
    }
    if (simProgress < 0.62) {
      return `${annealingTempC.toFixed(0)}°C · ${isEn ? 'Primer Annealing' : 'Bắt cặp Mồi (Annealing)'}`;
    }
    return isEn ? '72°C · Taq Polymerase Extension' : '72°C · Kéo dài mạch mới (Taq 72°C)';
  }, [simProgress, annealingTempC, isEn]);

  const pushPcrToGel = () => {
    if (!pcrResult.valid) return;
    const lane: GelLaneSpec = {
      id: `lane_pcr_${Date.now()}`,
      label: `PCR ${pcrResult.ampliconLengthBp}bp`,
      sourceKind: 'pcr',
      bands: [
        {
          id: `band_pcr_${Date.now()}`,
          lengthBp: pcrResult.ampliconLengthBp,
          relativeMigration: computeGelMigration(pcrResult.ampliconLengthBp, agarosePct, voltageV),
          relativeIntensity: Math.max(0.55, Math.min(1, pcrResult.annealingEfficiencyPct / 100)),
          label: `${pcrResult.ampliconLengthBp} bp`,
          sequencePreview: `${pcrResult.ampliconSeq.slice(0, 14)}…`,
        },
      ],
    };
    setExtraLanes((prev) => [...prev.filter((l) => l.sourceKind !== 'pcr'), lane]);
    setGelProgress(0.15);
    setGelPlaying(true);
    setSubMode('gel');
  };

  const pushCrisprDigestToGel = () => {
    if (!activePam || !crisprResult || crisprResult.cleavageEfficiencyPct === 0) return;
    const cut = activePam.cutIndex;
    const leftLen = Math.max(10, cut);
    const rightLen = Math.max(10, targetGene.sequence5to3.length - cut);
    const lane: GelLaneSpec = {
      id: `lane_crispr_${Date.now()}`,
      label: `Cas9 Cut`,
      sourceKind: 'crispr',
      bands: [
        {
          id: `band_crispr_l_${Date.now()}`,
          lengthBp: leftLen,
          relativeMigration: computeGelMigration(leftLen, agarosePct, voltageV),
          relativeIntensity: 0.86,
          label: `${leftLen} bp`,
          sequencePreview: targetGene.sequence5to3.slice(0, 14),
        },
        {
          id: `band_crispr_r_${Date.now()}`,
          lengthBp: rightLen,
          relativeMigration: computeGelMigration(rightLen, agarosePct, voltageV),
          relativeIntensity: 0.86,
          label: `${rightLen} bp`,
          sequencePreview: targetGene.sequence5to3.slice(cut, cut + 14),
        },
      ],
    };
    setExtraLanes((prev) => [...prev.filter((l) => l.sourceKind !== 'crispr'), lane]);
    setGelProgress(0.15);
    setGelPlaying(true);
    setSubMode('gel');
  };

  const handleSaveRun = (kind: SavedEngineeringRun['kind']) => {
    const run: SavedEngineeringRun = {
      id: `run_${kind}_${Date.now()}`,
      title:
        kind === 'crispr'
          ? `CRISPR ${targetGene.symbol} (${crisprResult?.indelBases || 'edit'})`
          : kind === 'pcr'
            ? `PCR ${targetGene.symbol} (${pcrResult.ampliconLengthBp} bp · ${pcrCycles}×)`
            : `Gel ${targetGene.symbol} (${selectedEnzymes.join('+') || 'uncut'})`,
      kind,
      geneSymbol: targetGene.symbol,
      summaryVi:
        kind === 'crispr'
          ? crisprResult?.impactSummaryVi || 'Chỉnh sửa CRISPR-Cas9'
          : kind === 'pcr'
            ? `Amplicon ${pcrResult.ampliconLengthBp} bp · Ta=${annealingTempC}°C · Hiệu suất ${pcrResult.annealingEfficiencyPct}%`
            : `${digestOutput.fragments.length} băng điện di (${agarosePct}% Agarose, ${voltageV}V)`,
      summaryEn:
        kind === 'crispr'
          ? crisprResult?.impactSummaryEn || 'CRISPR-Cas9 edit'
          : kind === 'pcr'
            ? `Amplicon ${pcrResult.ampliconLengthBp} bp · Ta=${annealingTempC}°C · ${pcrResult.annealingEfficiencyPct}% eff`
            : `${digestOutput.fragments.length} bands (${agarosePct}% Agarose, ${voltageV}V)`,
      createdAt: new Date().toISOString(),
      lanes: kind === 'gel' ? gelLanes : undefined,
    };
    setSavedRuns(saveEngineeringRun(run));
    recordEvolutionEvent('mutation_or_engineering_ran');
  };

  return (
    <div className="mt-4 space-y-4">
      {/* Top Sub-Mode & Target dsDNA Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-[#0A1224] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['crispr', Scissors, isEn ? 'CRISPR-Cas9 3D Editor' : 'Chỉnh sửa CRISPR-Cas9 3D'],
              ['pcr', Dna, isEn ? 'PCR Thermal Cycler 3D' : 'PCR Chu Kỳ Nhiệt 3D'],
              ['gel', FlaskConical, isEn ? 'Restriction & Gel Lab' : 'Cắt Enzyme & Điện di Gel'],
            ] as const
          ).map(([id, Icon, label]) => {
            const active = subMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setSubMode(id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-emerald-400 bg-emerald-500 text-[#040814] font-semibold'
                    : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-slate-400">
            {isEn ? 'Target dsDNA:' : 'DNA mục tiêu:'}
          </span>
          <select
            aria-label={isEn ? 'Target dsDNA gene' : 'Chọn gene DNA mục tiêu'}
            value={targetGene.id}
            onChange={(e) => onSelectGeneId(e.target.value)}
            className="rounded-lg border border-emerald-500/35 bg-[#040814] px-2.5 py-1.5 font-mono text-xs text-emerald-200 focus:border-emerald-400 focus:outline-none"
          >
            {availableDnaGenes.map((g) => (
              <option key={g.id} value={g.id}>
                {g.symbol} ({g.sequence5to3.length} bp)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenComposer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isEn ? 'Import DNA/FASTA' : 'Nhập chuỗi DNA/FASTA'}</span>
          </button>
        </div>
      </div>

      {activeGeneState.gene.acidKind === 'RNA' && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          {isEn
            ? `Active gene (${activeGeneState.gene.symbol}) is +ssRNA. Genetic engineering tools automatically switched to dsDNA target ${targetGene.symbol} for Cas9/PCR/Restriction operations.`
            : `Gene đang xem (${activeGeneState.gene.symbol}) là +ssRNA. Công cụ Kỹ thuật Di truyền tự động dùng mạch kép dsDNA ${targetGene.symbol} để chạy CRISPR/PCR/Enzyme giới hạn.`}
        </div>
      )}

      {/* Main Split Stage + Precision Console */}
      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        {/* LEFT STAGE: 3D Biotech Viewport OR UV Agarose Gel Canvas */}
        <div className="space-y-3">
          <div className="relative h-[520px] overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
            {subMode === 'gel' ? (
              <AgaroseGelCanvas
                lanes={gelLanes}
                gelProgress={gelProgress}
                agarosePct={agarosePct}
                voltageV={voltageV}
                selectedBandId={selectedGelBand?.band.id ?? null}
                onSelectBand={setSelectedGelBand}
              />
            ) : (
              <>
                <Biotech3DViewport
                  mode={subMode}
                  sequence5to3={targetGene.sequence5to3}
                  progress={simProgress}
                  pamSite={activePam}
                  gRNA20={gRNAInput}
                  mismatchCount={crisprResult?.mismatchCount ?? 0}
                  repairMode={repairMode}
                  forwardPrimer={fwdPrimer}
                  reversePrimer={revPrimer}
                  ampliconStartBp={pcrResult.ampliconStartBp}
                  ampliconEndBp={pcrResult.ampliconEndBp || Math.min(80, targetGene.sequence5to3.length)}
                  annealingEfficiencyPct={pcrResult.annealingEfficiencyPct}
                  cameraPresetReq={camReq}
                />

                {/* Top-left live stage telemetry */}
                <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-emerald-500/25 bg-[#040814]/90 px-3 py-1.5 text-xs">
                  <div className="font-mono text-[10px] text-emerald-400">
                    {subMode === 'crispr' ? 'SP-CAS9 RNP · 3D CLEAVAGE' : 'THERMAL CYCLER · 3D PCR'}
                  </div>
                  <div className="font-medium text-slate-100">
                    {subMode === 'crispr' ? crisprStageText : pcrStageText}
                  </div>
                </div>

                {/* Collapsible Bottom 3D Dock */}
                <div className="absolute bottom-3 left-1/2 z-10 w-[min(700px,94%)] -translate-x-1/2">
                  <div className="flex justify-center mb-1">
                    <button
                      type="button"
                      onClick={() => setDockCollapsed((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-emerald-500/30 bg-[#0A1224] px-3 py-1 font-mono text-[10.5px] text-emerald-300"
                    >
                      {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      <span>{dockCollapsed ? (isEn ? 'Show Controls' : 'Mở điều khiển') : (isEn ? 'Hide Controls' : 'Thu gọn')}</span>
                    </button>
                  </div>
                  {!dockCollapsed && (
                    <div className="rounded-xl border border-emerald-500/30 bg-[#0A1224] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (simProgress >= 0.99) setSimProgress(0);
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
                              : isEn
                                ? 'Simulate'
                                : 'Chạy 3D'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            setSimProgress((p) => Math.min(1, Number((p + 0.12).toFixed(2))));
                          }}
                          className="rounded-lg border border-slate-700 bg-[#040814] px-2 py-1.5 text-slate-200 hover:border-emerald-400"
                          title="Step"
                        >
                          <SkipForward className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            setSimProgress(0);
                          }}
                          className="rounded-lg border border-slate-700 bg-[#040814] px-2 py-1.5 text-slate-200 hover:border-emerald-400"
                          title="Reset"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 flex-1 min-w-[130px]">
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={simProgress}
                          onChange={(e) => {
                            setIsPlaying(false);
                            setSimProgress(Number(e.target.value));
                          }}
                          className="w-full accent-emerald-500"
                        />
                        <span className="font-mono text-[11px] tabular-nums text-emerald-300 w-9 text-right">
                          {Math.round(simProgress * 100)}%
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <select
                          aria-label="3D speed"
                          value={speed}
                          onChange={(e) => setSpeed(Number(e.target.value))}
                          className="rounded border border-slate-700 bg-[#040814] px-1.5 py-1 font-mono text-[10.5px] text-slate-200"
                        >
                          <option value={0.5}>0.5x</option>
                          <option value={1}>1x</option>
                          <option value={2}>2x</option>
                        </select>
                        {(
                          [
                            ['overview', 'Iso'],
                            ['cut_site', subMode === 'crispr' ? 'PAM' : 'Target'],
                            ['top_down', 'Top'],
                          ] as const
                        ).map(([p, lbl]) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() =>
                              setCamReq((prev) => ({ preset: p, nonce: (prev?.nonce ?? 0) + 1 }))
                            }
                            className="rounded border border-slate-700 bg-[#040814] px-2 py-1 font-mono text-[10.5px] text-cyan-300 hover:border-cyan-400"
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Bottom Bar under Left Stage: Gel Controls OR Selected Band Inspector */}
          {subMode === 'gel' && (
            <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3.5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (gelProgress >= 0.99) setGelProgress(0.05);
                      setGelPlaying((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-[#040814] hover:bg-emerald-400"
                  >
                    {gelPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{gelPlaying ? (isEn ? 'Pause Run' : 'Dừng chạy Gel') : (isEn ? 'Run Gel' : 'Chạy Điện di')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGelPlaying(false);
                      setGelProgress(0.05);
                    }}
                    className="rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1.5 text-slate-200 hover:border-emerald-400"
                  >
                    {isEn ? 'Reset Wells' : 'Đưa về giếng'}
                  </button>
                </div>

                {selectedGelBand ? (
                  <div className="font-mono text-[11px] tabular-nums text-emerald-300">
                    {selectedGelBand.lane.label}: <span className="font-semibold">{selectedGelBand.band.lengthBp} bp</span> · Rf{' '}
                    {selectedGelBand.band.relativeMigration.toFixed(2)}
                    {selectedGelBand.band.sequencePreview ? ` · ${selectedGelBand.band.sequencePreview}` : ''}
                  </div>
                ) : (
                  <span className="font-mono text-[11px] text-slate-400">
                    {isEn ? 'Click any glowing UV band to inspect bp size' : 'Nhấn vào băng DNA phát sáng để đo kích thước bp'}
                  </span>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-2.5 font-mono text-[11px] text-slate-300">
                  <span className="whitespace-nowrap">Agarose {agarosePct.toFixed(1)}%</span>
                  <input
                    type="range"
                    min={0.7}
                    max={2.4}
                    step={0.1}
                    value={agarosePct}
                    onChange={(e) => setAgarosePct(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </label>
                <label className="flex items-center gap-2.5 font-mono text-[11px] text-slate-300">
                  <span className="whitespace-nowrap">{isEn ? 'Voltage' : 'Điện áp'} {voltageV}V</span>
                  <input
                    type="range"
                    min={60}
                    max={150}
                    step={5}
                    value={voltageV}
                    onChange={(e) => setVoltageV(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT TELEMETRY & DESIGN CONSOLE */}
        <div className="space-y-4">
          {subMode === 'crispr' && (
            <div className="space-y-4 rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div>
                  <h3 className="text-sm font-semibold text-emerald-100">
                    {isEn ? 'SpCas9 Guide RNA & Repair Designer' : 'Thiết kế sgRNA & Sửa chữa CRISPR-Cas9'}
                  </h3>
                  <p className="font-mono text-[11px] text-slate-400">
                    {pamSites.length} {isEn ? "5'-NGG-3' PAM sites found" : "vị trí PAM 5'-NGG-3' tìm thấy"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveRun('crispr')}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#040814] px-2.5 py-1 font-mono text-[11px] text-slate-200 hover:border-emerald-400"
                >
                  <Save className="h-3 w-3" />
                  <span>{isEn ? 'Save Run' : 'Lưu kết quả'}</span>
                </button>
              </div>

              {/* PAM site selector */}
              <div>
                <div className="mb-1.5 font-mono text-[11px] text-slate-400">
                  {isEn ? '1. Select PAM 5’-NGG-3’ Target Site:' : '1. Chọn vị trí PAM 5’-NGG-3’ trên gene:'}
                </div>
                {pamSites.length === 0 ? (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                    {isEn
                      ? 'No 5’-NGG-3’ PAM sites found in this short sequence. Import a longer DNA construct.'
                      : 'Không có vị trí PAM 5’-NGG-3’ trong đoạn này. Hãy nhập chuỗi DNA dài hơn.'}
                  </div>
                ) : (
                  <div className="grid max-h-28 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {pamSites.slice(0, 12).map((p) => {
                      const active = activePam?.id === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedPamId(p.id);
                            setSimProgress(0.65);
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 text-left font-mono text-[11px] tabular-nums transition-colors ${
                            active
                              ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                              : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-amber-500/40'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-amber-300">
                              {p.pamSeq} ({p.strand})
                            </span>
                            <span>DSB nt {p.cutIndex}</span>
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {p.spacer20} · GC {p.gcPercent}%
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Editable 20-nt sgRNA + mismatch visualizer */}
              {activePam && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="sgrna-input" className="font-mono text-[11px] text-slate-300">
                      2. {isEn ? '20-nt sgRNA Spacer (5’→3’):' : 'Trình tự 20-nt sgRNA (5’→3’):'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setGRNAInput(activePam.spacer20.replace(/T/g, 'U'))}
                      className="font-mono text-[10.5px] text-cyan-300 hover:underline"
                    >
                      {isEn ? 'Match 100%' : 'Khớp 100%'}
                    </button>
                  </div>
                  <input
                    id="sgrna-input"
                    type="text"
                    maxLength={20}
                    value={gRNAInput}
                    onChange={(e) => setGRNAInput(e.target.value.toUpperCase().replace(/[^ATGCU]/g, ''))}
                    className="w-full rounded-lg border border-slate-700 bg-[#040814] px-3 py-1.5 font-mono text-xs tracking-wider text-cyan-200 focus:border-emerald-400 focus:outline-none"
                  />

                  {/* Base-by-base alignment & cleavage score */}
                  <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5 font-mono text-[10.5px]">
                    <div className="flex flex-wrap gap-0.5">
                      {activePam.spacer20.split('').map((targetBase, idx) => {
                        const guideChar = gRNAInput[idx] ?? '_';
                        const normGuide = guideChar === 'U' ? 'T' : guideChar;
                        const matched = normGuide === targetBase;
                        const isSeed = idx >= 12;
                        return (
                          <div key={idx} className="flex flex-col items-center w-4">
                            <span className={matched ? 'text-emerald-400' : 'text-rose-400 font-bold'}>
                              {guideChar}
                            </span>
                            <span className="text-[9px] text-slate-600">{matched ? '|' : '×'}</span>
                            <span className={isSeed ? 'text-amber-300' : 'text-slate-400'}>
                              {targetBase}
                            </span>
                          </div>
                        );
                      })}
                      <span className="ml-1.5 self-end text-amber-400 font-semibold">
                        [{activePam.pamSeq}]
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-slate-800 pt-1.5 text-[11px] tabular-nums">
                      <span className="text-slate-400">
                        {isEn ? 'Mismatches:' : 'Lệch cặp:'}{' '}
                        <strong className={crisprResult?.mismatchCount ? 'text-rose-300' : 'text-emerald-300'}>
                          {crisprResult?.mismatchCount ?? 0}
                        </strong>
                      </span>
                      <span className="text-slate-400">
                        {isEn ? 'Cleavage Eff.:' : 'Hiệu suất cắt:'}{' '}
                        <strong
                          className={
                            (crisprResult?.cleavageEfficiencyPct ?? 0) > 50
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                          }
                        >
                          {crisprResult?.cleavageEfficiencyPct ?? 0}%
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Repair Mode */}
                  <div className="space-y-2">
                    <div className="font-mono text-[11px] text-slate-400">
                      3. {isEn ? 'DNA Repair Pathway:' : 'Cơ chế sửa chữa sau DSB:'}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['nhej_del', isEn ? 'NHEJ Del' : 'NHEJ Mất nt'],
                          ['nhej_ins', isEn ? 'NHEJ Ins' : 'NHEJ Thêm nt'],
                          ['hdr_knockin', isEn ? 'HDR Knock-in' : 'HDR Chèn khuôn'],
                        ] as const
                      ).map(([modeId, lbl]) => (
                        <button
                          key={modeId}
                          type="button"
                          onClick={() => setRepairMode(modeId)}
                          className={`rounded-lg border px-2 py-1.5 font-mono text-[11px] ${
                            repairMode === modeId
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                              : 'border-slate-800 bg-[#040814] text-slate-300'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    {repairMode === 'nhej_del' ? (
                      <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#040814] px-3 py-2 font-mono text-xs">
                        <span className="text-slate-300">
                          {isEn ? 'Deleted bp:' : 'Số cặp base bị mất:'} {deleteCount} bp
                        </span>
                        <input
                          type="range"
                          min={1}
                          max={6}
                          step={1}
                          value={deleteCount}
                          onChange={(e) => setDeleteCount(Number(e.target.value))}
                          className="w-36 accent-emerald-500"
                        />
                      </label>
                    ) : (
                      <input
                        type="text"
                        value={indelBases}
                        onChange={(e) =>
                          setIndelBases(e.target.value.toUpperCase().replace(/[^ATGC]/g, ''))
                        }
                        placeholder={repairMode === 'nhej_ins' ? 'AT' : 'GCCACCATGGGT'}
                        className="w-full rounded-lg border border-slate-700 bg-[#040814] px-3 py-1.5 font-mono text-xs text-emerald-200"
                      />
                    )}
                  </div>

                  {/* Protein Before vs After diff */}
                  {crisprResult && (
                    <div className="rounded-lg border border-emerald-500/25 bg-[#040814] p-3 space-y-2 text-xs">
                      <div className="font-medium text-emerald-200">
                        {isEn ? crisprResult.impactSummaryEn : crisprResult.impactSummaryVi}
                      </div>
                      <div className="grid gap-1.5 font-mono text-[11px] text-slate-300">
                        <div className="truncate">
                          <span className="text-slate-500">WT ({crisprResult.proteinBefore.length} aa): </span>
                          {crisprResult.proteinBefore || '—'}
                        </div>
                        <div className="truncate text-cyan-200">
                          <span className="text-slate-500">ED ({crisprResult.proteinAfter.length} aa): </span>
                          {crisprResult.proteinAfter || '—'}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {crisprResult.editedRecord && (
                          <button
                            type="button"
                            onClick={() =>
                              onSaveAndActivateCustomGene(crisprResult.editedRecord!, 'translation')
                            }
                            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#040814] hover:bg-emerald-400"
                          >
                            {isEn
                              ? 'Save Variant & Run Translation →'
                              : 'Lưu biến thể & Chạy Dịch mã →'}
                          </button>
                        )}
                        {crisprResult.cleavageEfficiencyPct > 0 && (
                          <button
                            type="button"
                            onClick={pushCrisprDigestToGel}
                            className="rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
                          >
                            {isEn ? 'Verify Cleavage on Gel →' : 'Kiểm tra mảnh cắt trên Gel →'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {subMode === 'pcr' && (
            <div className="space-y-4 rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div>
                  <h3 className="text-sm font-semibold text-emerald-100">
                    {isEn ? 'PCR Primer & Thermal Cycle Designer' : 'Thiết kế Mồi & Chu kỳ nhiệt PCR'}
                  </h3>
                  <p className="font-mono text-[11px] text-slate-400">
                    95°C Denature → {annealingTempC.toFixed(0)}°C Anneal → 72°C Extend
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const auto = pickOptimalPrimers(targetGene.sequence5to3);
                      setFwdPrimer(auto.forwardPrimer);
                      setRevPrimer(auto.reversePrimer);
                      setAnnealingTempC(auto.recommendedTaC);
                    }}
                    className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:bg-cyan-500/20"
                  >
                    {isEn ? 'Auto-Pick Primers' : 'Tự chọn mồi'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveRun('pcr')}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#040814] px-2.5 py-1 font-mono text-[11px] text-slate-200 hover:border-emerald-400"
                  >
                    <Save className="h-3 w-3" />
                    <span>{isEn ? 'Save' : 'Lưu'}</span>
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-mono text-[11px] text-cyan-300">
                    Forward Primer (5’→3’) · Tm {pcrResult.tmForwardC}°C
                  </span>
                  <input
                    type="text"
                    value={fwdPrimer}
                    onChange={(e) => setFwdPrimer(e.target.value.toUpperCase().replace(/[^ATGC]/g, ''))}
                    className="w-full rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-mono text-[11px] text-violet-300">
                    Reverse Primer (5’→3’) · Tm {pcrResult.tmReverseC}°C
                  </span>
                  <input
                    type="text"
                    value={revPrimer}
                    onChange={(e) => setRevPrimer(e.target.value.toUpperCase().replace(/[^ATGC]/g, ''))}
                    className="w-full rounded-lg border border-slate-700 bg-[#040814] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <label className="space-y-1 font-mono text-[11px]">
                  <div className="flex justify-between text-slate-300">
                    <span>{isEn ? 'Annealing Temp (Ta)' : 'Nhiệt độ bắt cặp (Ta)'}</span>
                    <span className="text-emerald-300 tabular-nums">
                      {annealingTempC.toFixed(1)}°C (rec {pcrResult.recommendedTaC}°C)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={72}
                    step={0.5}
                    value={annealingTempC}
                    onChange={(e) => setAnnealingTempC(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </label>
                <label className="space-y-1 font-mono text-[11px]">
                  <div className="flex justify-between text-slate-300">
                    <span>{isEn ? 'Thermal Cycles (n)' : 'Số chu kỳ (n)'}</span>
                    <span className="text-cyan-300 tabular-nums">{pcrCycles}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={35}
                    step={1}
                    value={pcrCycles}
                    onChange={(e) => setPcrCycles(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </label>
              </div>

              {!pcrResult.valid ? (
                <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {pcrResult.error}
                </div>
              ) : (
                <>
                  {pcrResult.nonSpecificRisk && (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                      {isEn
                        ? 'Ta is >10°C below primer Tm: elevated risk of non-specific binding.'
                        : 'Nhiệt độ Ta quá thấp (>10°C dưới Tm): tăng nguy cơ bắt cặp không đặc hiệu.'}
                    </div>
                  )}

                  {/* Quantitative PCR Metrics */}
                  <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                    <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
                      <div className="text-[10px] text-slate-400">AMPLICON</div>
                      <div className="mt-0.5 text-sm font-semibold text-emerald-300">
                        {pcrResult.ampliconLengthBp} bp
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
                      <div className="text-[10px] text-slate-400">EFFICIENCY</div>
                      <div className="mt-0.5 text-sm font-semibold text-cyan-300">
                        {pcrResult.annealingEfficiencyPct}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#040814] p-2.5">
                      <div className="text-[10px] text-slate-400">EXACT COPIES (2ⁿ−2n)</div>
                      <div className="mt-0.5 text-sm font-semibold text-amber-300 truncate">
                        {(pcrResult.cycleRows[pcrResult.cycleRows.length - 1]?.exactAmpliconCopies ?? 0).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* Amplification Curve SVG */}
                  <div className="rounded-lg border border-slate-800 bg-[#040814] p-3">
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[10.5px] text-slate-400">
                      <span>{isEn ? 'Exponential Amplicon Yield' : 'Đường cong khuếch đại log-tuyến tính'}</span>
                      <span className="text-emerald-300">Cycle 1 → {pcrCycles}</span>
                    </div>
                    <svg viewBox="0 0 320 96" className="h-24 w-full" role="img" aria-label="PCR amplification curve">
                      <line x1="16" y1="82" x2="306" y2="82" stroke="#1E293B" strokeWidth="1" />
                      <line x1="16" y1="12" x2="16" y2="82" stroke="#1E293B" strokeWidth="1" />
                      {pcrResult.cycleRows.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#34D399"
                          strokeWidth="2.2"
                          points={pcrResult.cycleRows
                            .map((row, idx) => {
                              const x = 16 + (idx / Math.max(1, pcrResult.cycleRows.length - 1)) * 288;
                              const maxLog = Math.log10(
                                Math.max(10, pcrResult.cycleRows[pcrResult.cycleRows.length - 1].totalDuplexCopies)
                              );
                              const yNorm = Math.log10(Math.max(1, row.exactAmpliconCopies + 1)) / Math.max(1, maxLog);
                              const y = 80 - yNorm * 64;
                              return `${x.toFixed(1)},${y.toFixed(1)}`;
                            })
                            .join(' ')}
                        />
                      )}
                    </svg>
                  </div>

                  <button
                    type="button"
                    onClick={pushPcrToGel}
                    className="w-full rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#040814] hover:bg-emerald-400"
                  >
                    {isEn ? 'Load PCR Amplicon onto Agarose Gel →' : 'Nạp sản phẩm PCR lên Điện di Gel →'}
                  </button>
                </>
              )}
            </div>
          )}

          {subMode === 'gel' && (
            <div className="space-y-4 rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div>
                  <h3 className="text-sm font-semibold text-emerald-100">
                    {isEn ? 'Restriction Enzyme Digest & Gel Lanes' : 'Enzyme cắt giới hạn & Bảng mảnh DNA'}
                  </h3>
                  <p className="font-mono text-[11px] text-slate-400">
                    {targetGene.symbol} · {targetGene.sequence5to3.length} bp linear
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveRun('gel')}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#040814] px-2.5 py-1 font-mono text-[11px] text-slate-200 hover:border-emerald-400"
                >
                  <Save className="h-3 w-3" />
                  <span>{isEn ? 'Save Gel' : 'Lưu Gel'}</span>
                </button>
              </div>

              {/* Enzyme selection grid */}
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {ALL_ENZYMES.map((enz) => {
                  const checked = selectedEnzymes.includes(enz);
                  const spec = RESTRICTION_ENZYME_LIBRARY[enz];
                  const hitCount = digestOutput.sites.filter((s) => s.enzymeId === enz).length;
                  return (
                    <button
                      key={enz}
                      type="button"
                      onClick={() =>
                        setSelectedEnzymes((prev) =>
                          prev.includes(enz) ? prev.filter((x) => x !== enz) : [...prev, enz]
                        )
                      }
                      className={`rounded-lg border px-2.5 py-2 text-left font-mono text-[11px] transition-colors ${
                        checked
                          ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                          : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>{enz}</span>
                        <span className="text-[10px] text-cyan-300">{hitCount}×</span>
                      </div>
                      <div className="text-[10px] text-slate-400">{spec.recognitionSeq}</div>
                    </button>
                  );
                })}
              </div>

              {/* Digested fragments table */}
              <div className="rounded-lg border border-slate-800 bg-[#040814] overflow-hidden">
                <div className="border-b border-slate-800 px-3 py-2 font-mono text-[11px] text-slate-300 flex justify-between">
                  <span>{isEn ? 'Digested Fragments' : 'Các phân đoạn sau cắt'}</span>
                  <span className="tabular-nums text-emerald-300">
                    {digestOutput.fragments.length} {isEn ? 'fragments' : 'đoạn'} · Σ{' '}
                    {digestOutput.fragments.reduce((acc, f) => acc + f.lengthBp, 0)} bp
                  </span>
                </div>
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-800/70 font-mono text-[11px]">
                  {digestOutput.fragments.map((frag) => (
                    <div key={frag.index} className="flex items-center justify-between gap-2 px-3 py-1.5 tabular-nums">
                      <span className="text-emerald-300 font-semibold">
                        #{frag.index} · {frag.lengthBp} bp
                      </span>
                      <span className="text-slate-400 truncate">
                        {frag.leftEndLabel} → {frag.rightEndLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {extraLanes.length > 0 && (
                <div className="flex items-center justify-between rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs">
                  <span className="font-mono text-[11px] text-cyan-200">
                    {extraLanes.map((l) => l.label).join(' · ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExtraLanes([])}
                    className="font-mono text-[11px] text-rose-300 hover:underline"
                  >
                    {isEn ? 'Clear extra lanes' : 'Xóa giếng thêm'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Saved Runs Archive (LocalStorage) */}
          <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3.5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-xs">
              <span className="font-semibold text-slate-200">
                {isEn ? 'Saved Engineering Log (Browser)' : 'Nhật ký Thí nghiệm (Lưu trình duyệt)'}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {savedRuns.length}
              </span>
            </div>
            {savedRuns.length === 0 ? (
              <p className="mt-2 text-[11px] text-slate-400">
                {isEn
                  ? 'No saved experiments yet. Save a CRISPR, PCR, or Gel run above.'
                  : 'Chưa có thí nghiệm nào được lưu. Nhấn nút Lưu ở bảng trên để ghi lại.'}
              </p>
            ) : (
              <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {savedRuns.map((run) => (
                  <div
                    key={run.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#040814] px-2.5 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (run.lanes && run.lanes.length > 0) {
                          const extras = run.lanes.filter(
                            (l) => l.sourceKind === 'pcr' || l.sourceKind === 'crispr'
                          );
                          setExtraLanes(extras);
                          setSubMode('gel');
                          setGelProgress(0.85);
                        } else if (run.kind === 'pcr') {
                          setSubMode('pcr');
                        } else {
                          setSubMode('crispr');
                        }
                      }}
                      className="flex-1 text-left"
                    >
                      <div className="font-mono text-[11px] font-semibold text-emerald-300">
                        {run.title}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {isEn ? run.summaryEn : run.summaryVi}
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete run"
                      onClick={() => setSavedRuns(deleteEngineeringRun(run.id))}
                      className="p-1 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
