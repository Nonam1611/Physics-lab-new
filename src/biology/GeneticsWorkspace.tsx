import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Dna,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  Save,
  SkipForward,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { Genetics3DViewport, type GeneticsCamPreset } from './Genetics3DViewport';
import {
  CURATED_CROSS_PRESETS,
  CURATED_PEDIGREE_PRESETS,
  evaluatePedigreeInheritance,
  runChiSquareOffspringTrial,
  simulateGeneticCross,
  simulateHardyWeinbergPopulation,
} from './geneticsEngine';
import {
  deleteGeneticsRun,
  loadSavedGeneticsRuns,
  saveGeneticsRun,
} from './geneticsStore';
import { recordEvolutionEvent } from './evolutionStore';
import { PedigreeInteractiveCanvas } from './PedigreeInteractiveCanvas';
import type {
  CrossMode,
  DominanceMode,
  HardyWeinbergParams,
  LinkagePhase,
  PedigreeIndividual,
  PedigreeIndividualStatus,
  SavedGeneticsRun,
} from './types';

type GeneticsSubMode = 'crosses' | 'pedigree' | 'population';

const MONO_GENOTYPES = ['AA', 'Aa', 'aa'];
const DIHYBRID_GENOTYPES = ['AABB', 'AABb', 'AaBB', 'AaBb', 'AAbb', 'Aabb', 'aaBB', 'aaBb', 'aabb'];
const SEX_FEMALE_GENOTYPES = ['XAXA', 'XAXa', 'XaXa'];
const SEX_MALE_GENOTYPES = ['XAY', 'XaY'];
const ABO_GENOTYPES = ['IAIA', 'IAi', 'IBIB', 'IBi', 'IAIB', 'ii'];

export function GeneticsWorkspace() {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const [subMode, setSubMode] = useState<GeneticsSubMode>('crosses');

  // Module A: Cross & 3D Meiosis state
  const [crossMode, setCrossMode] = useState<CrossMode>('dihybrid');
  const [paternalGeno, setPaternalGeno] = useState<string>('AaBb');
  const [maternalGeno, setMaternalGeno] = useState<string>('aabb');
  const [dominance, setDominance] = useState<DominanceMode>('complete');
  const [linkagePhase, setLinkagePhase] = useState<LinkagePhase>('cis');
  const [recombFreqPct, setRecombFreqPct] = useState<number>(17);
  const [trialSampleSize, setTrialSampleSize] = useState<number>(400);
  const [trialSeed, setTrialSeed] = useState<number>(2026);

  // 3D Meiosis playback
  const [meiosisProgress, setMeiosisProgress] = useState<number>(0.88);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [camReq, setCamReq] = useState<{ preset: GeneticsCamPreset; nonce: number } | null>(null);

  // Module B: Pedigree state
  const [pedigreePresetId, setPedigreePresetId] = useState<string>(CURATED_PEDIGREE_PRESETS[0].id);
  const [pedigreeMembers, setPedigreeMembers] = useState<PedigreeIndividual[]>(
    () => CURATED_PEDIGREE_PRESETS[0].members.map((m) => ({ ...m }))
  );
  const [selectedMemberId, setSelectedMemberId] = useState<string>('II-2');

  // Module C: Hardy-Weinberg Population state
  const [hwParams, setHwParams] = useState<HardyWeinbergParams>({
    initialP: 0.45,
    populationSizeN: 120,
    fitnessAA: 1.0,
    fitnessAa: 1.08,
    fitnessaa: 0.85,
    mutationAtoA: 0.002,
    migrationRate: 0.0,
    migrantP: 0.5,
    generations: 40,
    enableDrift: true,
    seed: 1042,
  });

  // Saved runs (LocalStorage)
  const [savedRuns, setSavedRuns] = useState<SavedGeneticsRun[]>(() =>
    loadSavedGeneticsRuns()
  );

  // Meiosis playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let done = false;
      setMeiosisProgress((prev) => {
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
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, speed]);

  const switchCrossMode = (next: CrossMode) => {
    setCrossMode(next);
    if (next === 'monohybrid') {
      setPaternalGeno('Aa');
      setMaternalGeno('Aa');
      setDominance('complete');
    } else if (next === 'dihybrid') {
      setPaternalGeno('AaBb');
      setMaternalGeno('AaBb');
      setRecombFreqPct(50);
    } else if (next === 'sex_linked') {
      setPaternalGeno('XAY');
      setMaternalGeno('XAXa');
    } else {
      setPaternalGeno('IAi');
      setMaternalGeno('IBi');
    }
  };

  const crossResult = useMemo(
    () =>
      simulateGeneticCross({
        mode: crossMode,
        paternalGenotype: paternalGeno,
        maternalGenotype: maternalGeno,
        dominance,
        linkagePhase,
        recombinationFreqPct: recombFreqPct,
      }),
    [crossMode, paternalGeno, maternalGeno, dominance, linkagePhase, recombFreqPct]
  );

  const chiSquareResult = useMemo(
    () => runChiSquareOffspringTrial(crossResult, trialSampleSize, trialSeed),
    [crossResult, trialSampleSize, trialSeed]
  );

  const pedigreeAnalysis = useMemo(
    () => evaluatePedigreeInheritance(pedigreeMembers),
    [pedigreeMembers]
  );

  const selectedMember =
    pedigreeMembers.find((m) => m.id === selectedMemberId) ?? pedigreeMembers[0];

  const hwRows = useMemo(() => simulateHardyWeinbergPopulation(hwParams), [hwParams]);
  const lastHw = hwRows[hwRows.length - 1];

  const meiosisStageLabel = useMemo(() => {
    if (meiosisProgress < 0.25) {
      return isEn
        ? 'Prophase I · Synapsis & Crossing-Over'
        : 'Kỳ đầu I · Tiếp hợp & Trao đổi chéo';
    }
    if (meiosisProgress < 0.5) {
      return isEn ? 'Metaphase I · Equatorial Bivalents' : 'Kỳ giữa I · Xếp mặt phẳng xích đạo';
    }
    if (meiosisProgress < 0.75) {
      return isEn ? 'Anaphase / Telophase I · Homolog Segregation' : 'Kỳ sau / Cuối I · Phân ly NST tương đồng';
    }
    return isEn ? 'Meiosis II · 4 Haploid Gametes (n)' : 'Giảm phân II · 4 Giao tử đơn bội (n)';
  }, [meiosisProgress, isEn]);

  const handleSaveCurrentRun = () => {
    const run: SavedGeneticsRun =
      subMode === 'crosses'
        ? {
            id: `gen_cross_${Date.now()}`,
            title: `${paternalGeno} × ${maternalGeno} (${crossMode})`,
            kind: 'cross',
            summaryVi: `${crossResult.phenotypeRatios.map((r) => `${r.percent}% ${r.labelVi}`).slice(0, 3).join(' · ')}`,
            summaryEn: `${crossResult.phenotypeRatios.map((r) => `${r.percent}% ${r.labelEn}`).slice(0, 3).join(' · ')}`,
            createdAt: new Date().toISOString(),
          }
        : subMode === 'pedigree'
          ? {
              id: `gen_ped_${Date.now()}`,
              title: `Pedigree (${pedigreeAnalysis.bestModes.join(', ') || 'Custom'})`,
              kind: 'pedigree',
              summaryVi: `Phù hợp: ${pedigreeAnalysis.bestModes.join(', ') || 'Không khớp đơn gene'} · ${pedigreeAnalysis.affectedMales} nam / ${pedigreeAnalysis.affectedFemales} nữ mắc`,
              summaryEn: `Compatible: ${pedigreeAnalysis.bestModes.join(', ') || 'Non-Mendelian'} · ${pedigreeAnalysis.affectedMales}M/${pedigreeAnalysis.affectedFemales}F affected`,
              createdAt: new Date().toISOString(),
            }
          : {
              id: `gen_pop_${Date.now()}`,
              title: `HWE p₀=${hwParams.initialP} → p=${lastHw.pDrift.toFixed(2)}`,
              kind: 'population',
              summaryVi: `N=${hwParams.populationSizeN} · f(AA)=${lastHw.freqAA.toFixed(2)} · 2pq=${lastHw.freqAa.toFixed(2)} · f(aa)=${lastHw.freqaa.toFixed(2)}`,
              summaryEn: `N=${hwParams.populationSizeN} · AA=${lastHw.freqAA.toFixed(2)} · Aa=${lastHw.freqAa.toFixed(2)} · aa=${lastHw.freqaa.toFixed(2)}`,
              createdAt: new Date().toISOString(),
            };
    setSavedRuns(saveGeneticsRun(run));
    recordEvolutionEvent('genetics_cross_or_hwe_ran');
  };

  const paternalOptions =
    crossMode === 'monohybrid'
      ? MONO_GENOTYPES
      : crossMode === 'dihybrid'
        ? DIHYBRID_GENOTYPES
        : crossMode === 'sex_linked'
          ? SEX_MALE_GENOTYPES
          : ABO_GENOTYPES;

  const maternalOptions =
    crossMode === 'monohybrid'
      ? MONO_GENOTYPES
      : crossMode === 'dihybrid'
        ? DIHYBRID_GENOTYPES
        : crossMode === 'sex_linked'
          ? SEX_FEMALE_GENOTYPES
          : ABO_GENOTYPES;

  return (
    <div className="mt-4 space-y-4">
      {/* Sub-mode switcher bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-[#0A1224] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['crosses', Dna, isEn ? 'Mendelian & Meiosis 3D' : 'Phép lai & Giảm phân 3D'],
              ['pedigree', GitBranch, isEn ? 'Family Pedigree Analyzer' : 'Phân tích Phả hệ Gia đình'],
              ['population', TrendingUp, isEn ? 'Hardy-Weinberg Population' : 'Di truyền Quần thể (HWE)'],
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

        <button
          type="button"
          onClick={handleSaveCurrentRun}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-3 py-1.5 font-mono text-xs text-cyan-200 hover:bg-cyan-500/25"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{isEn ? 'Save Experiment' : 'Lưu thí nghiệm'}</span>
        </button>
      </div>

      {/* Main Split Stage + Analytical Console */}
      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        {/* LEFT STAGE */}
        <div className="space-y-3">
          <div className="relative h-[520px] overflow-hidden rounded-xl border border-emerald-500/25 bg-[#040814]">
            {subMode === 'crosses' && (
              <>
                <Genetics3DViewport
                  crossMode={crossMode}
                  progress={meiosisProgress}
                  recombinationFreqPct={recombFreqPct}
                  linkagePhase={linkagePhase}
                  cameraPresetReq={camReq}
                />

                <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-emerald-500/25 bg-[#040814]/90 px-3 py-1.5 text-xs">
                  <div className="font-mono text-[10px] text-emerald-400">
                    MEIOSIS & CHROMOSOME SEGREGATION 3D
                  </div>
                  <div className="font-medium text-slate-100">{meiosisStageLabel}</div>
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
                            if (meiosisProgress >= 0.99) setMeiosisProgress(0);
                            setIsPlaying((v) => !v);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-[#040814] hover:bg-emerald-400"
                        >
                          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          <span>{isPlaying ? (isEn ? 'Pause' : 'Dừng') : (isEn ? 'Play' : 'Chạy 3D')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            setMeiosisProgress((p) => Math.min(1, Number((p + 0.14).toFixed(2))));
                          }}
                          className="rounded-lg border border-slate-700 bg-[#040814] px-2 py-1.5 text-slate-200 hover:border-emerald-400"
                        >
                          <SkipForward className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            setMeiosisProgress(0);
                          }}
                          className="rounded-lg border border-slate-700 bg-[#040814] px-2 py-1.5 text-slate-200 hover:border-emerald-400"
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
                          value={meiosisProgress}
                          onChange={(e) => {
                            setIsPlaying(false);
                            setMeiosisProgress(Number(e.target.value));
                          }}
                          className="w-full accent-emerald-500"
                        />
                        <span className="font-mono text-[11px] tabular-nums text-emerald-300 w-9 text-right">
                          {Math.round(meiosisProgress * 100)}%
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <select
                          aria-label="Meiosis speed"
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
                            ['equator', 'Meta I'],
                            ['gametes', '4 Gametes'],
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

            {subMode === 'pedigree' && (
              <PedigreeInteractiveCanvas
                members={pedigreeMembers}
                selectedId={selectedMemberId}
                onSelectMember={setSelectedMemberId}
              />
            )}

            {subMode === 'population' && (
              <div className="flex h-full flex-col justify-between p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10.5px] uppercase tracking-wider text-emerald-400">
                      ALLELE & GENOTYPE EVOLUTION TRAJECTORY
                    </div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      {isEn
                        ? `Generations 0 → ${hwParams.generations} (N = ${hwParams.populationSizeN})`
                        : `Biến động Tần số Alen qua ${hwParams.generations} thế hệ (N = ${hwParams.populationSizeN})`}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                    <span className="text-emerald-300">── p (Det)</span>
                    <span className="text-cyan-300">- - p (Drift)</span>
                    <span className="text-amber-300">── q (Det)</span>
                  </div>
                </div>

                {/* Multi-channel SVG plot */}
                <svg
                  viewBox="0 0 560 280"
                  className="my-2 w-full flex-1"
                  role="img"
                  aria-label="Hardy-Weinberg allele frequency trajectory"
                >
                  {[0, 0.25, 0.5, 0.75, 1.0].map((v) => {
                    const y = 244 - v * 212;
                    return (
                      <g key={v}>
                        <line x1="46" y1={y} x2="540" y2={y} stroke="#1E293B" strokeWidth="1" />
                        <text
                          x="38"
                          y={y + 4}
                          textAnchor="end"
                          fontSize="10"
                          fill="#64748B"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {v.toFixed(2)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Deterministic q */}
                  <polyline
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="2"
                    strokeOpacity="0.8"
                    points={hwRows
                      .map((r, i) => {
                        const x = 46 + (i / Math.max(1, hwRows.length - 1)) * 494;
                        const y = 244 - r.qDet * 212;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />

                  {/* Deterministic p */}
                  <polyline
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2.5"
                    points={hwRows
                      .map((r, i) => {
                        const x = 46 + (i / Math.max(1, hwRows.length - 1)) * 494;
                        const y = 244 - r.pDet * 212;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />

                  {/* Stochastic Wright-Fisher Genetic Drift p */}
                  {hwParams.enableDrift && (
                    <polyline
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                      points={hwRows
                        .map((r, i) => {
                          const x = 46 + (i / Math.max(1, hwRows.length - 1)) * 494;
                          const y = 244 - r.pDrift * 212;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ')}
                    />
                  )}

                  <text
                    x="293"
                    y="270"
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="#94A3B8"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {isEn ? 'Generation (t)' : 'Thế hệ (t)'}
                  </text>
                </svg>

                {/* Final Generation Genotype Equilibrium Breakdown */}
                <div className="grid grid-cols-4 gap-2 border-t border-slate-800 pt-3 font-mono text-xs tabular-nums">
                  <div className="rounded-lg border border-slate-800 bg-[#0A1224] p-2.5">
                    <div className="text-[10px] text-slate-400">p(A) / q(a)</div>
                    <div className="mt-0.5 font-semibold text-emerald-300">
                      {lastHw.pDrift.toFixed(2)} / {lastHw.qDrift.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1224] p-2.5">
                    <div className="text-[10px] text-slate-400">f(AA) = p²</div>
                    <div className="mt-0.5 font-semibold text-cyan-300">
                      {(lastHw.freqAA * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1224] p-2.5">
                    <div className="text-[10px] text-slate-400">f(Aa) = 2pq</div>
                    <div className="mt-0.5 font-semibold text-amber-300">
                      {(lastHw.freqAa * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1224] p-2.5">
                    <div className="text-[10px] text-slate-400">f(aa) = q²</div>
                    <div className="mt-0.5 font-semibold text-rose-300">
                      {(lastHw.freqaa * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Selected Pedigree Node Editor below diagram */}
          {subMode === 'pedigree' && selectedMember && (
            <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-mono text-[11px] text-slate-400">
                  {isEn ? 'Editing Individual:' : 'Đang chỉnh cá thể:'}{' '}
                </span>
                <span className="font-mono text-sm font-semibold text-emerald-300">
                  {selectedMember.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['M', isEn ? 'Male □' : 'Nam □'],
                    ['F', isEn ? 'Female ○' : 'Nữ ○'],
                  ] as const
                ).map(([sx, lbl]) => (
                  <button
                    key={sx}
                    type="button"
                    onClick={() =>
                      setPedigreeMembers((prev) =>
                        prev.map((m) => (m.id === selectedMember.id ? { ...m, sex: sx } : m))
                      )
                    }
                    className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
                      selectedMember.sex === sx
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-700 bg-[#040814] text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}

                {(
                  [
                    ['normal', isEn ? 'Normal' : 'Bình thường'],
                    ['carrier', isEn ? 'Carrier' : 'Mang alen'],
                    ['affected', isEn ? 'Affected' : 'Mắc bệnh'],
                  ] as const
                ).map(([st, lbl]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      setPedigreeMembers((prev) =>
                        prev.map((m) =>
                          m.id === selectedMember.id
                            ? { ...m, status: st as PedigreeIndividualStatus }
                            : m
                        )
                      )
                    }
                    className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
                      selectedMember.status === st
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-slate-700 bg-[#040814] text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT CONSOLE */}
        <div className="space-y-4">
          {subMode === 'crosses' && (
            <div className="space-y-4 rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4">
              {/* Presets */}
              <div>
                <div className="mb-1.5 font-mono text-[11px] text-slate-400">
                  {isEn ? 'Classic Genetics Scenarios:' : 'Mô hình Phép lai Kinh điển:'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CURATED_CROSS_PRESETS.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => {
                        setCrossMode(pr.mode);
                        setPaternalGeno(pr.paternalGenotype);
                        setMaternalGeno(pr.maternalGenotype);
                        setDominance(pr.dominance);
                        setLinkagePhase(pr.linkagePhase);
                        setRecombFreqPct(pr.recombinationFreqPct);
                      }}
                      className="rounded-lg border border-slate-800 bg-[#040814] px-2.5 py-1.5 font-mono text-[10.5px] text-slate-200 hover:border-emerald-400"
                    >
                      {isEn ? pr.titleEn : pr.titleVi}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mode & Parents Configuration */}
              <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
                <label className="space-y-1">
                  <span className="font-mono text-[11px] text-slate-400">
                    {isEn ? 'Cross Type' : 'Quy luật'}
                  </span>
                  <select
                    value={crossMode}
                    onChange={(e) => switchCrossMode(e.target.value as CrossMode)}
                    className="w-full rounded-lg border border-slate-700 bg-[#040814] px-2 py-1.5 font-mono text-xs text-emerald-200"
                  >
                    <option value="monohybrid">{isEn ? 'Monohybrid (1 locus)' : 'Lai 1 cặp tính trạng'}</option>
                    <option value="dihybrid">{isEn ? 'Dihybrid / Linkage' : '2 cặp / Hoán vị gene'}</option>
                    <option value="sex_linked">{isEn ? 'X-Linked Inheritance' : 'Liên kết giới tính X'}</option>
                    <option value="abo_blood">{isEn ? 'ABO Multiple Alleles' : 'Nhóm máu ABO'}</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-mono text-[11px] text-emerald-300">
                    {isEn ? 'Father (♂)' : 'Bố (♂)'}
                  </span>
                  <select
                    value={paternalGeno}
                    onChange={(e) => setPaternalGeno(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#040814] px-2 py-1.5 font-mono text-xs text-slate-100"
                  >
                    {paternalOptions.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-mono text-[11px] text-cyan-300">
                    {isEn ? 'Mother (♀)' : 'Mẹ (♀)'}
                  </span>
                  <select
                    value={maternalGeno}
                    onChange={(e) => setMaternalGeno(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#040814] px-2 py-1.5 font-mono text-xs text-slate-100"
                  >
                    {maternalOptions.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {crossMode === 'monohybrid' && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-[11px] text-slate-400">
                    {isEn ? 'Dominance:' : 'Tương tác alen:'}
                  </span>
                  {(
                    [
                      ['complete', isEn ? 'Complete (3:1)' : 'Trội hoàn toàn'],
                      ['incomplete', isEn ? 'Incomplete (1:2:1)' : 'Trội không hoàn toàn'],
                      ['codominance', isEn ? 'Codominance' : 'Đồng trội'],
                    ] as const
                  ).map(([dId, lbl]) => (
                    <button
                      key={dId}
                      type="button"
                      onClick={() => setDominance(dId)}
                      className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
                        dominance === dId
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                          : 'border-slate-800 bg-[#040814] text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}

              {crossMode === 'dihybrid' && (
                <div className="grid gap-2.5 rounded-lg border border-slate-800 bg-[#040814] p-3 text-xs sm:grid-cols-[1fr_auto] items-center">
                  <label className="space-y-1 font-mono text-[11px]">
                    <div className="flex justify-between text-slate-300">
                      <span>{isEn ? 'Recombination Freq (f)' : 'Tần số hoán vị gene (f)'}</span>
                      <span className="text-amber-300 tabular-nums">
                        {recombFreqPct}% {recombFreqPct === 50 ? '(PLĐL)' : '(Liên kết)'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={1}
                      value={recombFreqPct}
                      onChange={(e) => setRecombFreqPct(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </label>
                  <div className="flex gap-1.5">
                    {(['cis', 'trans'] as const).map((ph) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => setLinkagePhase(ph)}
                        className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
                          linkagePhase === ph
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-slate-700 bg-[#0A1224] text-slate-300'
                        }`}
                      >
                        {ph === 'cis' ? 'AB/ab' : 'Ab/aB'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Punnett Square Grid */}
              <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 overflow-x-auto">
                <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-slate-300">
                  <span>{isEn ? 'Punnett Matrix (Gamete Combination)' : 'Khung Punnett Tổ hợp Giao tử'}</span>
                  <span className="text-emerald-300">
                    {crossResult.maternalGametes.length} × {crossResult.paternalGametes.length}
                  </span>
                </div>
                <table className="w-full border-collapse font-mono text-[11px] tabular-nums">
                  <thead>
                    <tr>
                      <th className="border border-slate-800 p-1.5 text-slate-500">♀ \ ♂</th>
                      {crossResult.paternalGametes.map((pg) => (
                        <th key={pg.gamete} className="border border-slate-800 bg-[#0A1224] p-1.5 text-emerald-300">
                          {pg.gamete} ({(pg.probability * 100).toFixed(1)}%)
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {crossResult.maternalGametes.map((mg, rIdx) => (
                      <tr key={mg.gamete}>
                        <th className="border border-slate-800 bg-[#0A1224] p-1.5 text-cyan-300">
                          {mg.gamete} ({(mg.probability * 100).toFixed(1)}%)
                        </th>
                        {crossResult.paternalGametes.map((_, cIdx) => {
                          const cell = crossResult.cells.find(
                            (c) => c.rowIdx === rIdx && c.colIdx === cIdx
                          );
                          if (!cell) return null;
                          return (
                            <td
                              key={`${rIdx}_${cIdx}`}
                              className="border border-slate-800 p-1.5 text-center"
                            >
                              <div className="font-semibold" style={{ color: cell.color }}>
                                {cell.genotype}
                              </div>
                              <div className="text-[9.5px] text-slate-400">
                                {(cell.probability * 100).toFixed(1)}%
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Phenotype Distribution & Chi-Square Goodness-of-Fit */}
              <div className="rounded-lg border border-slate-800 bg-[#040814] p-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-200">
                    {isEn ? 'Chi-Square (χ²) Offspring Trial' : 'Kiểm định Chi-bình phương (χ²) Thực nghiệm'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Trial sample size"
                      value={trialSampleSize}
                      onChange={(e) => setTrialSampleSize(Number(e.target.value))}
                      className="rounded border border-slate-700 bg-[#0A1224] px-2 py-1 font-mono text-[11px] text-slate-200"
                    >
                      <option value={80}>N = 80</option>
                      <option value={400}>N = 400</option>
                      <option value={1000}>N = 1,000</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setTrialSeed((s) => s + 17)}
                      className="rounded bg-emerald-500 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#040814] hover:bg-emerald-400"
                    >
                      {isEn ? 'Sample F1' : 'Gieo mẫu F1'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1 font-mono text-[11px] tabular-nums">
                  {chiSquareResult.rows.map((r) => (
                    <div key={r.key} className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-300">{isEn ? r.labelEn : r.labelVi}</span>
                      <span className="text-slate-400 shrink-0">
                        Obs <strong className="text-emerald-300">{r.observed}</strong> / Exp {r.expected.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2 font-mono text-[11px] tabular-nums">
                  <span className="text-slate-300">
                    χ² = <strong className="text-cyan-300">{chiSquareResult.chiSquareValue}</strong> (df={chiSquareResult.degreesOfFreedom}, crit {chiSquareResult.criticalValueP05})
                  </span>
                  <span className={chiSquareResult.fitsExpectedModel ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                    {chiSquareResult.fitsExpectedModel
                      ? isEn
                        ? 'PASS (p > 0.05)'
                        : 'ĐẠT LÝ THUYẾT (p > 0.05)'
                      : isEn
                        ? 'DEVIATES (p ≤ 0.05)'
                        : 'LỆCH MẪU (p ≤ 0.05)'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {subMode === 'pedigree' && (
            <div className="space-y-4 rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4">
              <div>
                <div className="mb-1.5 font-mono text-[11px] text-slate-400">
                  {isEn ? 'Load Clinical Pedigree Preset:' : 'Chọn Tình huống Phả hệ Lâm sàng:'}
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {CURATED_PEDIGREE_PRESETS.map((pr) => {
                    const active = pedigreePresetId === pr.id;
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => {
                          setPedigreePresetId(pr.id);
                          setPedigreeMembers(pr.members.map((m) => ({ ...m })));
                          setSelectedMemberId('II-2');
                        }}
                        className={`rounded-lg border px-2.5 py-2 text-left text-xs ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                            : 'border-slate-800 bg-[#040814] text-slate-300 hover:border-emerald-500/40'
                        }`}
                      >
                        <div className="font-semibold">{isEn ? pr.titleEn : pr.titleVi}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {isEn ? pr.conditionEn : pr.conditionVi}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Inheritance Classifier Verdicts */}
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-slate-300">
                  <span>{isEn ? 'Automated Inheritance Mode Solver' : 'Suy luận Quy luật Di truyền Tự động'}</span>
                  <span className="tabular-nums text-emerald-300">
                    {pedigreeAnalysis.bestModes.length} {isEn ? 'compatible' : 'khả dĩ'}
                  </span>
                </div>
                <div className="space-y-2">
                  {pedigreeAnalysis.evaluations.map((ev) => (
                    <div
                      key={ev.mode}
                      className={`rounded-lg border p-2.5 text-xs ${
                        ev.compatible
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-slate-100'
                          : 'border-slate-800 bg-[#040814] text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="font-semibold text-emerald-200">
                          {isEn ? ev.nameEn : ev.nameVi}
                        </span>
                        <span className={ev.compatible ? 'text-emerald-300 font-semibold' : 'text-rose-400'}>
                          {ev.compatible
                            ? `${isEn ? 'COMPATIBLE' : 'PHÙ HỢP'} (${ev.likelihoodScore}%)`
                            : isEn
                              ? 'EXCLUDED'
                              : 'LOẠI TRỪ'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed">
                        {(isEn ? ev.reasonsEn : ev.reasonsVi)[0]}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs text-cyan-100">
                <div className="font-mono text-[10.5px] uppercase tracking-wider text-cyan-300">
                  {isEn ? 'Genetic Counseling Risk Estimate' : 'Tư vấn Xác suất Sinh con Thế hệ Sau'}
                </div>
                <p className="mt-1">
                  {isEn
                    ? pedigreeAnalysis.recurrenceRiskSummaryEn
                    : pedigreeAnalysis.recurrenceRiskSummaryVi}
                </p>
              </div>
            </div>
          )}

          {subMode === 'population' && (
            <div className="space-y-4 rounded-xl border border-emerald-500/20 bg-[#0A1224] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <h3 className="text-sm font-semibold text-emerald-100">
                  {isEn ? 'Evolutionary Forces & HWE Parameters' : 'Các nhân tố Tiến hóa & Cân bằng Quần thể'}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setHwParams((p) => ({
                        ...p,
                        fitnessAA: 1,
                        fitnessAa: 1,
                        fitnessaa: 1,
                        mutationAtoA: 0,
                        migrationRate: 0,
                        enableDrift: false,
                      }))
                    }
                    className="rounded border border-slate-700 bg-[#040814] px-2 py-1 font-mono text-[10.5px] text-slate-200 hover:border-emerald-400"
                  >
                    {isEn ? 'Ideal HWE' : 'Cân bằng lý tưởng'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHwParams((p) => ({
                        ...p,
                        initialP: 0.4,
                        populationSizeN: 1000,
                        fitnessAA: 0.85,
                        fitnessAa: 1.15,
                        fitnessaa: 0.4,
                        enableDrift: true,
                      }))
                    }
                    className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 font-mono text-[10.5px] text-cyan-200"
                  >
                    {isEn ? 'Heterozygote Adv.' : 'Ưu thế dị hợp'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHwParams((p) => ({ ...p, seed: p.seed + 31 }))}
                    className="rounded bg-emerald-500 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-[#040814]"
                  >
                    {isEn ? 'New Drift Trial' : 'Thử trôi dạt mới'}
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 font-mono text-[11px] tabular-nums">
                <label className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>{isEn ? 'Initial p(A)' : 'Tần số ban đầu p(A)'}</span>
                    <span className="text-emerald-300">{hwParams.initialP.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.95}
                    step={0.05}
                    value={hwParams.initialP}
                    onChange={(e) => setHwParams((p) => ({ ...p, initialP: Number(e.target.value) }))}
                    className="w-full accent-emerald-500"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>{isEn ? 'Pop. Size (N)' : 'Kích thước quần thể (N)'}</span>
                    <span className="text-cyan-300">{hwParams.populationSizeN}</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={2000}
                    step={20}
                    value={hwParams.populationSizeN}
                    onChange={(e) =>
                      setHwParams((p) => ({ ...p, populationSizeN: Number(e.target.value) }))
                    }
                    className="w-full accent-cyan-400"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Fitness w(AA)</span>
                    <span className="text-slate-200">{hwParams.fitnessAA.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.2}
                    step={0.05}
                    value={hwParams.fitnessAA}
                    onChange={(e) => setHwParams((p) => ({ ...p, fitnessAA: Number(e.target.value) }))}
                    className="w-full accent-emerald-500"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Fitness w(Aa)</span>
                    <span className="text-amber-300">{hwParams.fitnessAa.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.2}
                    step={0.05}
                    value={hwParams.fitnessAa}
                    onChange={(e) => setHwParams((p) => ({ ...p, fitnessAa: Number(e.target.value) }))}
                    className="w-full accent-amber-400"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>Fitness w(aa)</span>
                    <span className="text-rose-300">{hwParams.fitnessaa.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.0}
                    max={1.2}
                    step={0.05}
                    value={hwParams.fitnessaa}
                    onChange={(e) => setHwParams((p) => ({ ...p, fitnessaa: Number(e.target.value) }))}
                    className="w-full accent-rose-400"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>{isEn ? 'Migration (m)' : 'Di nhập gene (m)'}</span>
                    <span className="text-cyan-300">{(hwParams.migrationRate * 100).toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.2}
                    step={0.01}
                    value={hwParams.migrationRate}
                    onChange={(e) =>
                      setHwParams((p) => ({ ...p, migrationRate: Number(e.target.value) }))
                    }
                    className="w-full accent-cyan-400"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={hwParams.enableDrift}
                  onChange={(e) => setHwParams((p) => ({ ...p, enableDrift: e.target.checked }))}
                  className="accent-cyan-400"
                />
                <span>
                  {isEn
                    ? 'Enable stochastic Wright-Fisher Genetic Drift'
                    : 'Bật nhiễu ngẫu nhiên Phiêu bạt Di truyền (Genetic Drift)'}
                </span>
              </label>
            </div>
          )}

          {/* Saved Genetics Runs (LocalStorage) */}
          <div className="rounded-xl border border-emerald-500/20 bg-[#0A1224] p-3.5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-xs">
              <span className="font-semibold text-slate-200">
                {isEn ? 'Saved Genetics Experiments' : 'Nhật ký Thí nghiệm Di truyền (LocalStorage)'}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {savedRuns.length}
              </span>
            </div>
            {savedRuns.length === 0 ? (
              <p className="mt-2 text-[11px] text-slate-400">
                {isEn
                  ? 'Save any Cross, Pedigree analysis, or Hardy-Weinberg run above.'
                  : 'Nhấn "Lưu thí nghiệm" ở thanh trên để lưu kết quả phép lai, phả hệ hoặc quần thể.'}
              </p>
            ) : (
              <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {savedRuns.map((run) => (
                  <div
                    key={run.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#040814] px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[11px] font-semibold text-emerald-300 truncate">
                        {run.title}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {isEn ? run.summaryEn : run.summaryVi}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete genetics run"
                      onClick={() => setSavedRuns(deleteGeneticsRun(run.id))}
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
