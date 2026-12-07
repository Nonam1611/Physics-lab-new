import { useMemo, useState } from 'react';
import { ArrowRight, Box, Gauge, Zap } from 'lucide-react';
import {
  ACID_BASE_SPECIES,
  DERIVATIVES_COMPARISON,
  EQUILIBRIUM_PRESETS,
  HNO3_METALS,
  HNO3_PRODUCTS,
  HYDROCARBON_FAMILIES,
  SPECTRA_LIBRARY,
  generateIrSpectrumCurve,
  generateTitrationCurve,
  solveAcidBasePh,
  solveChemicalEquilibrium,
  solveHno3MetalRedox,
  solveOleumDilution,
  solveOrganicElementalAnalysis,
  type Hno3ProductKey,
} from './grade11Engines';
import {
  AMINO_ACID_CATALOG,
  CARBOHYDRATES_CATALOG,
  COORDINATION_COMPLEXES,
  ELECTRODE_COUPLES,
  METAL_CRYSTALS_INFO,
  POLYMERS_CATALOG,
  computeAminoAcidSpeciationCurve,
  solveCarbohydrateProcess,
  solveCopolymerBunaS,
  solveEsterAndLipid,
  solveFaradayElectrolysis,
  solveGalvanicCell,
  solveIndustrialProcess,
  solveMetalCorrosionCell,
  type CorrosionModeId,
  type ElectrolysisSystemId,
  type IndustrialSectorId,
} from './grade12Engines';
import {
  CorrosionDropletRig,
  FaradayElectrolysisDynamicRig,
  GalvanicCellDynamicRig,
  Hno3GasReactionRig,
  IndustrialFlowRig,
  OrganicTestTubeBench,
  TitrationBuretRig,
} from './LabApparatusRigs';
import { MicroParticleCanvas } from './MicroParticleCanvas';
import { REACTION_3D_TRAJECTORIES, type CurriculumTopicSpec } from './microWorldData';

interface CurriculumWorkbenchPanelProps {
  topic: CurriculumTopicSpec;
  timeline: number;
  isPlaying: boolean;
  onTimelineChange: (nextTimeline: number) => void;
  onOpen3dPreset: (presetKey: string, reasonLabel?: string) => void;
  onOpenReaction3d: (trajId: string) => void;
}

export function CurriculumWorkbenchPanel({
  topic,
  timeline,
  isPlaying,
  onTimelineChange,
  onOpen3dPreset,
  onOpenReaction3d,
}: CurriculumWorkbenchPanelProps) {
  // ---- State for Grade 11 instruments ----
  const [eqPresetId, setEqPresetId] = useState(EQUILIBRIUM_PRESETS[0].id);
  const [eqA0, setEqA0] = useState(1.0);
  const [eqB0, setEqB0] = useState(3.0);
  const [eqTempK, setEqTempK] = useState(298);
  const [eqPressMult, setEqPressMult] = useState(1.0);

  const [abSpeciesId, setAbSpeciesId] = useState(ACID_BASE_SPECIES[1].id);
  const [abConc, setAbConc] = useState(0.1);
  const [abSaltConc, setAbSaltConc] = useState(0.0);
  const [titrAcidType, setTitrAcidType] = useState<'strong' | 'weak_acetic'>('weak_acetic');
  const [titrIndicator, setTitrIndicator] = useState<'phenolphthalein' | 'litmus' | 'methyl_orange'>('phenolphthalein');

  const [hno3MetalSym, setHno3MetalSym] = useState('Cu');
  const [hno3MassG, setHno3MassG] = useState(6.4);
  const [hno3ProdKey, setHno3ProdKey] = useState<Hno3ProductKey>('NO');

  const [oleumN, setOleumN] = useState(2);
  const [oleumMassG, setOleumMassG] = useState(12.9);

  const [organicBenchTest, setOrganicBenchTest] = useState<'alkene_br2' | 'aldehyde_ag' | 'polyol_cu' | 'phenol_br2'>('alkene_br2');

  const [oaPctC, setOaPctC] = useState(60.0);
  const [oaPctH, setOaPctH] = useState(4.44);
  const [oaPctN, setOaPctN] = useState(0);
  const [oaMolarMass, setOaMolarMass] = useState(180);

  // Interactive IR & MS Crosshair Simulation state (NO QUIZ/TEST)
  const [specId, setSpecId] = useState(SPECTRA_LIBRARY[0].id);
  const [irProbeWn, setIrProbeWn] = useState<number | null>(null);
  const [selectedBandIdx, setSelectedBandIdx] = useState<number>(0);
  const [selectedMsMz, setSelectedMsMz] = useState<number | null>(null);

  // ---- State for Grade 12 instruments ----
  const [esterMolAcid, setEsterMolAcid] = useState(1.0);
  const [esterMolAlc, setEsterMolAlc] = useState(2.0);
  const [fatMolarMass, setFatMolarMass] = useState(884);
  const [fatDoubleBonds, setFatDoubleBonds] = useState(3);

  const [starchKg, setStarchKg] = useState(16.2);
  const [hydroYield, setHydroYield] = useState(80);
  const [fermYield, setFermYield] = useState(75);

  const [aaId, setAaId] = useState(AMINO_ACID_CATALOG[0].id);
  const [aaQueryPh, setAaQueryPh] = useState(2.0);

  const [bunaMassG, setBunaMassG] = useState(26.6);
  const [bunaBr2Mol, setBunaBr2Mol] = useState(0.2);

  const [galvLeftId, setGalvLeftId] = useState('zn');
  const [galvRightId, setGalvRightId] = useState('cu');
  const [galvLeftConc, setGalvLeftConc] = useState(1.0);
  const [galvRightConc, setGalvRightConc] = useState(1.0);

  const [elecSystem, setElecSystem] = useState<ElectrolysisSystemId>('cuso4_inert');
  const [elecCurrentA, setElecCurrentA] = useState(5.0);
  const [elecTimeSec, setElecTimeSec] = useState(1930);
  const [elecSaltMol, setElecSaltMol] = useState(0.15);

  const [corrMode, setCorrMode] = useState<CorrosionModeId>('electrochem_fe_c');
  const [complexId, setComplexId] = useState(COORDINATION_COMPLEXES[0].id);
  const [indSector, setIndSector] = useState<IndustrialSectorId>('chlor_alkali');
  const [indFeedTons, setIndFeedTons] = useState(11.7);
  const [indEffPct, setIndEffPct] = useState(90);

  // ---- Derived computations ----
  const eqPreset = useMemo(
    () => EQUILIBRIUM_PRESETS.find((p) => p.id === eqPresetId) ?? EQUILIBRIUM_PRESETS[0],
    [eqPresetId]
  );
  const eqResult = useMemo(
    () => solveChemicalEquilibrium(eqPreset, [eqA0, eqB0, 0, 0], eqTempK, eqPressMult),
    [eqPreset, eqA0, eqB0, eqTempK, eqPressMult]
  );

  const abSpecies = useMemo(
    () => ACID_BASE_SPECIES.find((s) => s.id === abSpeciesId) ?? ACID_BASE_SPECIES[0],
    [abSpeciesId]
  );
  const abResult = useMemo(
    () => solveAcidBasePh(abSpecies, abConc, abSaltConc),
    [abSpecies, abConc, abSaltConc]
  );
  const titrationData = useMemo(
    () => generateTitrationCurve(titrAcidType, 0.1, 25, 0.1),
    [titrAcidType]
  );

  const activeSpec = useMemo(
    () => SPECTRA_LIBRARY.find((s) => s.id === specId) ?? SPECTRA_LIBRARY[0],
    [specId]
  );
  const irCurve = useMemo(() => generateIrSpectrumCurve(activeSpec), [activeSpec]);

  const headerBar = (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 bg-[#070E1F] px-5 py-3">
      <div>
        <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-400">
          Hóa học Lớp {topic.grade} · Chuyên đề {topic.order}/9 · Mô phỏng tương tác
        </div>
        <h2 className="mt-0.5 font-display text-lg font-medium text-cyan-50">{topic.titleVi}</h2>
        <p className="text-xs text-slate-400">{topic.shortDescVi}</p>
      </div>
      {topic.default3dPresetKey && (
        <button
          type="button"
          onClick={() => {
            if (topic.default3dPresetKey?.startsWith('rxn_')) {
              onOpenReaction3d(topic.default3dPresetKey);
            } else if (topic.default3dPresetKey) {
              onOpen3dPreset(topic.default3dPresetKey, topic.titleVi);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3.5 py-2 text-xs font-medium text-cyan-200 transition-colors hover:bg-cyan-400 hover:text-[#040814]"
        >
          <Box className="h-3.5 w-3.5" />
          <span>Xem mô hình 3D liên quan</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[#040814] text-slate-100">
      {headerBar}
      <div className="flex-1 space-y-5 p-5">
        {/* ================= GRADE 11: 01 EQUILIBRIUM (PARTICLES + ICE + TIMELINE) ================= */}
        {topic.id === 'g11_equilibrium' && (() => {
          const f = 1 - Math.exp(-0.52 * (timeline * 10));
          const instA = eqResult.initial[0] + eqResult.change[0] * f;
          const instC = eqResult.initial[2] + eqResult.change[2] * f;
          const totalAC = Math.max(1e-6, instA + instC);
          const reactantFrac = instA / totalAC;
          return (
            <>
              <div className="grid gap-3 md:grid-cols-4">
                {EQUILIBRIUM_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setEqPresetId(p.id);
                      setEqA0(p.defaultConc[0]);
                      setEqB0(p.defaultConc[1]);
                    }}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      eqPresetId === p.id
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-50'
                        : 'border-cyan-500/20 bg-[#0A1224] text-slate-300 hover:border-cyan-400/50'
                    }`}
                  >
                    <div className="text-xs font-semibold">{p.labelVi}</div>
                    <div className="mt-1 font-mono text-[11px] text-cyan-300">{p.equationVi}</div>
                  </button>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-5">
                  <div className="font-mono text-xs font-semibold text-cyan-300">
                    BUỒNG VA CHẠM HẠT VI MÔ & THAM SỐ LE CHATELIER
                  </div>

                  {/* Live 2D Micro-Collision Chamber */}
                  <MicroParticleCanvas
                    mode="equilibrium"
                    isPlaying={isPlaying}
                    timeline={timeline}
                    temperatureK={eqTempK}
                    pressureMult={eqPressMult}
                    reactantFrac={reactantFrac}
                    labelA={eqPreset.speciesNames[0]}
                    labelC={eqPreset.speciesNames[2]}
                  />

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-400">[{eqPreset.speciesNames[0]}]₀ (M)</span>
                      <input type="number" step={0.1} min={0} max={10} value={eqA0} onChange={(e) => setEqA0(Number(e.target.value) || 0)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">[{eqPreset.speciesNames[1]}]₀ (M)</span>
                      <input type="number" step={0.1} min={0} max={10} value={eqB0} onChange={(e) => setEqB0(Number(e.target.value) || 0)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" />
                    </label>
                  </div>

                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Nhiệt độ T</span>
                      <span className="font-mono tabular-nums text-cyan-300">{eqTempK} K ({(eqTempK - 273).toFixed(0)} °C)</span>
                    </div>
                    <input type="range" min={250} max={850} step={5} value={eqTempK} onChange={(e) => setEqTempK(Number(e.target.value))} className="w-full accent-cyan-400" />
                  </label>

                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Nén piston áp suất P</span>
                      <span className="font-mono tabular-nums text-cyan-300">{eqPressMult.toFixed(2)}×</span>
                    </div>
                    <input type="range" min={0.5} max={3.0} step={0.1} value={eqPressMult} onChange={(e) => setEqPressMult(Number(e.target.value))} className="w-full accent-cyan-400" />
                  </label>
                </div>

                <div className="space-y-4 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-7">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-semibold text-cyan-300">ĐỒ THỊ TIẾN TỚI CÂN BẰNG & BẢNG ICE</span>
                    <span className="text-emerald-300 tabular-nums">Kc = {eqResult.kcEffective.toPrecision(3)} · α = {eqResult.conversionA.toFixed(1)}%</span>
                  </div>

                  <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
                    <svg viewBox="0 0 460 155" className="w-full h-40">
                      <line x1="36" y1="15" x2="36" y2="132" stroke="#1E3A5F" strokeWidth="1" />
                      <line x1="36" y1="132" x2="446" y2="132" stroke="#1E3A5F" strokeWidth="1" />
                      {(() => {
                        const maxC = Math.max(1, ...eqResult.curvePoints.flatMap((pt) => [pt.a, pt.b, pt.c]));
                        const mapX = (t: number) => 36 + (t / 10) * 405;
                        const mapY = (v: number) => 132 - (v / maxC) * 110;
                        const pathOf = (pick: (p: typeof eqResult.curvePoints[0]) => number) =>
                          eqResult.curvePoints.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${mapX(p.t).toFixed(1)},${mapY(pick(p)).toFixed(1)}`).join(' ');
                        const curX = mapX(timeline * 10);
                        return (
                          <>
                            <path d={pathOf((p) => p.a)} fill="none" stroke="#22D3EE" strokeWidth="2.2" />
                            {eqPreset.speciesNames[1] && (
                              <path d={pathOf((p) => p.b)} fill="none" stroke="#A78BFA" strokeWidth="2" strokeDasharray="4 3" />
                            )}
                            <path d={pathOf((p) => p.c)} fill="none" stroke="#34D399" strokeWidth="2.4" />
                            {/* Synchronized timeline cursor */}
                            <line x1={curX} y1="15" x2={curX} y2="132" stroke="#FACC15" strokeWidth="1.5" strokeDasharray="3 3" />
                            <circle cx={curX} cy={mapY(instA)} r="4" fill="#22D3EE" />
                            <circle cx={curX} cy={mapY(instC)} r="4" fill="#34D399" />
                            <text x="42" y="25" fill="#22D3EE" fontSize="10" fontFamily="monospace">— {eqPreset.speciesNames[0]} ({instA.toFixed(2)}M)</text>
                            <text x="190" y="25" fill="#34D399" fontSize="10" fontFamily="monospace">— {eqPreset.speciesNames[2]} ({instC.toFixed(2)}M)</text>
                            <text x="195" y="148" fill="#94A3B8" fontSize="9" fontFamily="monospace">Thời gian phản ứng (t = {(timeline * 10).toFixed(1)})</text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* ICE Table */}
                  <table className="w-full border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-cyan-500/25 text-slate-400">
                        <th className="py-1.5 text-left">Giai đoạn</th>
                        {eqPreset.speciesNames.map((sp, i) =>
                          sp ? <th key={i} className="py-1.5 text-right text-cyan-200">[{sp}] (M)</th> : null
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-cyan-500/10">
                        <td className="py-1 text-slate-300">Ban đầu (I)</td>
                        {eqPreset.speciesNames.map((sp, i) => sp ? <td key={i} className="py-1 text-right">{eqResult.initial[i].toFixed(3)}</td> : null)}
                      </tr>
                      <tr className="border-b border-cyan-500/10 text-amber-300">
                        <td className="py-1">Phản ứng (C)</td>
                        {eqPreset.speciesNames.map((sp, i) => sp ? <td key={i} className="py-1 text-right">{eqResult.change[i] >= 0 ? '+' : ''}{eqResult.change[i].toFixed(3)}</td> : null)}
                      </tr>
                      <tr className="text-emerald-300 font-semibold">
                        <td className="py-1">Cân bằng (E)</td>
                        {eqPreset.speciesNames.map((sp, i) => sp ? <td key={i} className="py-1 text-right">{eqResult.equilibrium[i].toFixed(3)}</td> : null)}
                      </tr>
                    </tbody>
                  </table>

                  <div className="space-y-1 text-xs text-slate-300">
                    <p className="text-cyan-200">{eqResult.directionVi}</p>
                    {eqResult.leChatelierNotesVi.map((n, i) => <p key={i}>• {n}</p>)}
                  </div>
                </div>
              </div>
            </>
          );
        })()}

        {/* ================= GRADE 11: 02 ACID BASE & ANIMATED TITRATION BURET ================= */}
        {topic.id === 'g11_acid_base' && (() => {
          const maxV = titrationData.points[titrationData.points.length - 1]?.vBaseMl || 50;
          const vBaseAddedMl = timeline * maxV;
          // Interpolate instantaneous titration pH at timeline
          const pts = titrationData.points;
          const floatIdx = timeline * (pts.length - 1);
          const i0 = Math.floor(floatIdx);
          const i1 = Math.min(pts.length - 1, i0 + 1);
          const frac = floatIdx - i0;
          const liveTitrPh = pts[i0].pH + (pts[i1].pH - pts[i0].pH) * frac;

          return (
            <div className="grid gap-4 lg:grid-cols-12">
              {/* Left: Animated Titration Buret & Flask + Digital pH Meter */}
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-5">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="font-semibold text-cyan-300">BỘ CHUẨN ĐỘ TRỰC TIẾP</span>
                  <select
                    value={titrIndicator}
                    onChange={(e) => setTitrIndicator(e.target.value as 'phenolphthalein' | 'litmus' | 'methyl_orange')}
                    className="rounded border border-cyan-500/30 bg-[#040814] px-2 py-1 text-[11px] text-cyan-100"
                  >
                    <option value="phenolphthalein">Chỉ thị Phenolphthalein</option>
                    <option value="litmus">Chỉ thị Quỳ tím</option>
                    <option value="methyl_orange">Chỉ thị Methyl cam</option>
                  </select>
                </div>

                <TitrationBuretRig
                  timeline={timeline}
                  isPlaying={isPlaying}
                  vBaseAddedMl={vBaseAddedMl}
                  eqVolMl={titrationData.eqVolMl}
                  currentPh={liveTitrPh}
                  indicatorKind={titrIndicator}
                  onStepMl={(delta) => onTimelineChange(Math.min(1, timeline + delta / maxV))}
                />

                {/* Static Species pH Meter */}
                <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-mono">
                    <span className="text-slate-400 flex items-center gap-1"><Gauge className="h-3.5 w-3.5 text-cyan-400" /> MÁY ĐO pH ĐƠN CHẤT</span>
                    <span className="text-lg font-bold tabular-nums text-cyan-300">pH {abResult.pH.toFixed(2)}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {ACID_BASE_SPECIES.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setAbSpeciesId(sp.id)}
                        className={`rounded border px-1.5 py-1 font-mono text-[11px] ${
                          abSpeciesId === sp.id ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-cyan-500/20 text-slate-300'
                        }`}
                      >
                        {sp.formula}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">C = {abConc.toFixed(3)} M</span>
                    <input type="range" min={0.005} max={0.5} step={0.005} value={abConc} onChange={(e) => setAbConc(Number(e.target.value))} className="flex-1 accent-cyan-400" />
                  </div>
                  {(abSpecies.kind === 'weak_acid' || abSpecies.kind === 'weak_base') && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Đệm [{abSpecies.conjugatePartner}]={abSaltConc.toFixed(2)}M</span>
                      <input type="range" min={0} max={0.5} step={0.01} value={abSaltConc} onChange={(e) => setAbSaltConc(Number(e.target.value))} className="flex-1 accent-emerald-400" />
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Live Titration Curve with Synchronized Marker */}
              <div className="space-y-4 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-cyan-300">
                    ĐƯỜNG CONG CHUẨN ĐỘ ĐỒNG BỘ (25 mL Acid 0,1M + NaOH 0,1M)
                  </span>
                  <div className="flex gap-1.5 text-xs">
                    <button type="button" onClick={() => setTitrAcidType('strong')} className={`rounded-md border px-2.5 py-1 ${titrAcidType === 'strong' ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-cyan-500/20 text-slate-400'}`}>HCl (Mạnh)</button>
                    <button type="button" onClick={() => setTitrAcidType('weak_acetic')} className={`rounded-md border px-2.5 py-1 ${titrAcidType === 'weak_acetic' ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-cyan-500/20 text-slate-400'}`}>CH₃COOH (Yếu)</button>
                  </div>
                </div>

                <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
                  <svg viewBox="0 0 460 195" className="w-full h-52">
                    <line x1="40" y1="15" x2="40" y2="165" stroke="#1E3A5F" />
                    <line x1="40" y1="165" x2="445" y2="165" stroke="#1E3A5F" />
                    <line x1="40" y1={165 - (7 / 14) * 145} x2="445" y2={165 - (7 / 14) * 145} stroke="#334155" strokeDasharray="3 3" />
                    {(() => {
                      const mx = (v: number) => 40 + (v / maxV) * 400;
                      const my = (p: number) => 165 - (p / 14) * 145;
                      const d = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${mx(pt.vBaseMl).toFixed(1)},${my(pt.pH).toFixed(1)}`).join(' ');
                      const eqX = mx(titrationData.eqVolMl);
                      const eqY = my(titrationData.eqPh);
                      const liveX = mx(vBaseAddedMl);
                      const liveY = my(liveTitrPh);
                      return (
                        <>
                          <path d={d} fill="none" stroke="#22D3EE" strokeWidth="2.4" />
                          <circle cx={eqX} cy={eqY} r="4" fill="#F59E0B" />
                          <text x={eqX + 8} y={eqY + 4} fill="#FCD34D" fontSize="9.5" fontFamily="monospace">
                            ĐTD ({titrationData.eqVolMl}mL, pH={titrationData.eqPh.toFixed(2)})
                          </text>
                          {/* Live cursor following timeline */}
                          <line x1={liveX} y1="15" x2={liveX} y2="165" stroke="#F472B6" strokeWidth="1.2" strokeDasharray="3 3" />
                          <circle cx={liveX} cy={liveY} r="5.5" fill="#EC4899" stroke="#FFFFFF" strokeWidth="1.5" />
                          <text x={Math.min(340, liveX + 8)} y={Math.max(24, liveY - 8)} fill="#F9A8D4" fontSize="10" fontFamily="monospace">
                            ({vBaseAddedMl.toFixed(1)}mL, pH={liveTitrPh.toFixed(2)})
                          </text>
                          <text x="6" y="22" fill="#94A3B8" fontSize="9" fontFamily="monospace">pH 14</text>
                          <text x="6" y="95" fill="#94A3B8" fontSize="9" fontFamily="monospace">pH 7</text>
                          <text x="175" y="183" fill="#94A3B8" fontSize="9" fontFamily="monospace">Thể tích NaOH nhỏ vào (mL)</text>
                        </>
                      );
                    })()}
                  </svg>
                </div>

                <div className="space-y-1 rounded-lg border border-cyan-500/15 bg-[#040814] p-3 text-xs text-slate-300">
                  {abResult.stepsVi.map((s, i) => <p key={i}>• {s}</p>)}
                  <p>• Chỉ thị phenolphthalein hóa hồng nhạt tại vùng pH ≥ 8,2 (phù hợp nhất cho chuẩn độ acid yếu bằng kiềm mạnh).</p>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 11: 03 NITROGEN + ANIMATED GAS EVOLUTION FLASK ================= */}
        {topic.id === 'g11_nitrogen' && (() => {
          const metal = HNO3_METALS.find((m) => m.symbol === hno3MetalSym) ?? HNO3_METALS[4];
          const res = solveHno3MetalRedox(metal, hno3MassG, hno3ProdKey);
          return (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6">
                <div className="font-mono text-xs font-semibold text-cyan-300">
                  MÔ PHỎNG BÌNH KHÍ & BẢO TOÀN ELECTRON KIM LOẠI + HNO₃
                </div>
                <Hno3GasReactionRig
                  metalSymbol={metal.symbol}
                  productKey={hno3ProdKey}
                  gasLiter={res.gasVolume25CLiter}
                  timeline={timeline}
                />
                <div className="grid grid-cols-3 gap-2">
                  {HNO3_METALS.map((m) => (
                    <button key={m.symbol} type="button" onClick={() => setHno3MetalSym(m.symbol)} className={`rounded-lg border px-2.5 py-1.5 text-left text-xs ${hno3MetalSym === m.symbol ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100' : 'border-cyan-500/20 bg-[#040814] text-slate-300'}`}>
                      <span className="font-mono font-bold">{m.symbol}</span> <span className="text-[10px] text-slate-400">(M={m.atomicMass})</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-300">Khối lượng {metal.symbol} (g)</span>
                    <input type="number" min={0.1} step={0.1} value={hno3MassG} onChange={(e) => setHno3MassG(Number(e.target.value) || 0.1)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-300">Sản phẩm khử N⁺⁵</span>
                    <select value={hno3ProdKey} onChange={(e) => setHno3ProdKey(e.target.value as Hno3ProductKey)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1.5 text-xs text-cyan-100">
                      {Object.values(HNO3_PRODUCTS).map((pr) => <option key={pr.key} value={pr.key}>{pr.labelVi}</option>)}
                    </select>
                  </label>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6">
                <div className="rounded-lg border border-cyan-400/30 bg-[#040814] p-3 font-mono text-xs text-cyan-200">{res.balancedEquationVi}</div>
                <div className="space-y-1 rounded-lg border border-cyan-500/20 bg-[#040814] p-3 text-xs text-slate-200">
                  {res.hsgStepsVi.map((s, i) => <p key={i}>{s}</p>)}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: 'n2_triple', title: 'Khí Nitơ N≡N', desc: '945 kJ/mol · sp thẳng' },
                    { key: 'nh3', title: 'Amoniac NH₃', desc: 'Chóp tam giác 107°' },
                    { key: 'nh4_plus', title: 'Ion Amoni NH₄⁺', desc: 'Cho–nhận tứ diện' },
                    { key: 'hno3_planar', title: 'Axit Nitric HNO₃', desc: 'Cộng hưởng phẳng sp²' },
                  ].map((item) => (
                    <button key={item.key} type="button" onClick={() => onOpen3dPreset(item.key, item.title)} className="flex items-center justify-between rounded-lg border border-cyan-500/25 bg-[#040814] p-2.5 text-left hover:border-cyan-400">
                      <div>
                        <div className="text-xs font-semibold text-cyan-100">{item.title}</div>
                        <div className="text-[10px] text-slate-400">{item.desc}</div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-cyan-400" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 11: 04 SULFUR & CONTACT TOWER ================= */}
        {topic.id === 'g11_sulfur' && (() => {
          const oleum = solveOleumDilution(oleumN, oleumMassG);
          const flowX = (timeline * 300) % 240;
          return (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6">
                <div className="font-mono text-xs font-semibold text-cyan-300">QUY TRÌNH TIẾP XÚC & PHA LOÃNG OLEUM</div>
                <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
                  <svg viewBox="0 0 320 80" className="w-full h-20">
                    <rect x="10" y="18" width="76" height="44" rx="5" fill="#0B1933" stroke="#F59E0B" />
                    <rect x="122" y="18" width="76" height="44" rx="5" fill="#0B1933" stroke="#38BDF8" />
                    <rect x="234" y="18" width="76" height="44" rx="5" fill="#0B1933" stroke="#34D399" />
                    <circle cx={40 + flowX} cy="40" r="3.5" fill="#FACC15" />
                    <text x="48" y="43" textAnchor="middle" fill="#FDE68A" fontSize="9.5" fontFamily="monospace">Đốt S/FeS₂</text>
                    <text x="160" y="43" textAnchor="middle" fill="#7DD3FC" fontSize="9.5" fontFamily="monospace">Tháp V₂O₅</text>
                    <text x="272" y="43" textAnchor="middle" fill="#6EE7B7" fontSize="9.5" fontFamily="monospace">Hấp thụ SO₃</text>
                  </svg>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-300">Hệ số n (H₂SO₄·nSO₃)</span>
                    <input type="number" min={0} max={6} step={0.5} value={oleumN} onChange={(e) => setOleumN(Number(e.target.value) || 0)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-300">Khối lượng mẫu (g)</span>
                    <input type="number" min={0.5} step={0.5} value={oleumMassG} onChange={(e) => setOleumMassG(Number(e.target.value) || 0.5)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" />
                  </label>
                </div>
              </div>
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6 text-xs">
                <div className="space-y-1.5 rounded-lg border border-cyan-500/20 bg-[#040814] p-3 text-slate-200">
                  {oleum.stepsVi.map((st, i) => <p key={i}>• {st}</p>)}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 's8_crown', title: 'Vòng S₈ vương miện' },
                    { key: 'so2_bent', title: 'SO₂ góc 119°' },
                    { key: 'h2so4', title: 'H₂SO₄ tứ diện' },
                  ].map((x) => (
                    <button key={x.key} type="button" onClick={() => onOpen3dPreset(x.key, x.title)} className="rounded-lg border border-cyan-500/25 bg-[#040814] p-2.5 text-left text-cyan-100 hover:border-cyan-400">
                      <div className="font-semibold">{x.title}</div>
                      <div className="mt-0.5 text-[10px] text-cyan-300">Mở 3D →</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 11: 05 HYDROCARBON & 06 DERIVATIVES + TEST TUBES ================= */}
        {(topic.id === 'g11_hydrocarbon' || topic.id === 'g11_derivatives') && (
          <div className="space-y-4">
            <OrganicTestTubeBench
              activeTest={organicBenchTest}
              onSelectTest={setOrganicBenchTest}
              timeline={timeline}
            />
            {topic.id === 'g11_hydrocarbon' ? (
              <div className="grid gap-3 md:grid-cols-2">
                {HYDROCARBON_FAMILIES.map((f) => (
                  <div key={f.familyVi} className="flex flex-col justify-between rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base font-medium text-cyan-50">{f.familyVi}</h3>
                        <span className="font-mono text-xs text-cyan-300">{f.generalFormula}</span>
                      </div>
                      <div className="mt-1.5 font-mono text-[11px] text-emerald-300">Lai hoá: {f.hybridization}</div>
                      <p className="mt-1 text-xs text-slate-300">{f.characteristicRxnVi}</p>
                    </div>
                    <button type="button" onClick={() => onOpen3dPreset(f.presetKey, `${f.familyVi} (${f.exampleFormula})`)} className="mt-3 inline-flex items-center justify-between rounded-lg border border-cyan-500/30 bg-[#040814] px-3 py-2 text-xs text-cyan-200 hover:border-cyan-400">
                      <span>Quan sát cấu trúc 3D {f.exampleFormula}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-cyan-500/25 text-left font-mono text-cyan-300">
                      <th className="py-2 pr-3">Loại dẫn xuất</th>
                      <th className="py-2 pr-3">Nhóm chức</th>
                      <th className="py-2 pr-3">Điển hình</th>
                      <th className="py-2 pr-3">t° sôi (°C)</th>
                      <th className="py-2 pr-3">Nhận biết & Liên kết H</th>
                      <th className="py-2 text-right">3D</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cyan-500/10">
                    {DERIVATIVES_COMPARISON.map((row) => (
                      <tr key={row.classVi}>
                        <td className="py-2 pr-3 font-semibold text-cyan-50">{row.classVi}</td>
                        <td className="py-2 pr-3 font-mono text-cyan-300">{row.group}</td>
                        <td className="py-2 pr-3 font-mono text-slate-300">{row.example}</td>
                        <td className="py-2 pr-3 font-mono tabular-nums text-amber-300">{row.boilingPointC.toFixed(1)}</td>
                        <td className="py-2 pr-3 text-slate-300">{row.diagnosticTestVi}</td>
                        <td className="py-2 text-right">
                          <button type="button" onClick={() => onOpen3dPreset(row.presetKey, row.classVi)} className="rounded border border-cyan-400/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:bg-cyan-400 hover:text-[#040814]">3D</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ================= GRADE 11: 07 ORGANIC REACTIONS ================= */}
        {topic.id === 'g11_organic_rxn' && (
          <div className="grid gap-3 md:grid-cols-3">
            {REACTION_3D_TRAJECTORIES.map((traj) => (
              <div key={traj.id} className="flex flex-col justify-between rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
                <div>
                  <div className="font-mono text-[11px] text-cyan-400">{traj.equationVi}</div>
                  <h3 className="mt-1 font-display text-base font-medium text-cyan-50">{traj.titleVi}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{traj.summaryVi}</p>
                </div>
                <button type="button" onClick={() => onOpenReaction3d(traj.id)} className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-2 text-xs font-semibold text-[#040814] hover:bg-cyan-300">
                  <Zap className="h-3.5 w-3.5" />
                  <span>Mô phỏng biến đổi 3D theo Timeline</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* ================= GRADE 11: 08 ORGANIC ANALYSIS (COMBUSTION TRAIN) ================= */}
        {topic.id === 'g11_organic_analysis' && (() => {
          const oa = solveOrganicElementalAnalysis(oaPctC, oaPctH, oaPctN, oaMolarMass);
          const pctO = Math.max(0, 100 - oaPctC - oaPctH - oaPctN);
          const streamX = (timeline * 260) % 240;
          return (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-5">
                <div className="font-mono text-xs font-semibold text-cyan-300">ỐNG ĐỐT PHÂN TÍCH NGUYÊN TỐ & IHD</div>
                <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
                  <svg viewBox="0 0 300 72" className="w-full h-18">
                    <rect x="10" y="16" width="76" height="40" rx="5" fill="#1F1209" stroke="#F97316" />
                    <rect x="112" y="16" width="76" height="40" rx="5" fill="#0B1933" stroke="#38BDF8" />
                    <rect x="214" y="16" width="76" height="40" rx="5" fill="#0B1933" stroke="#34D399" />
                    <circle cx={30 + streamX} cy="36" r="3" fill="#FBBF24" />
                    <text x="48" y="39" textAnchor="middle" fill="#FDBA74" fontSize="9" fontFamily="monospace">Lò đốt O₂</text>
                    <text x="150" y="39" textAnchor="middle" fill="#7DD3FC" fontSize="9" fontFamily="monospace">Hấp thụ H₂O</text>
                    <text x="252" y="39" textAnchor="middle" fill="#6EE7B7" fontSize="9" fontFamily="monospace">Hấp thụ CO₂</text>
                  </svg>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {[
                    { label: 'Aspirin (M=180)', c: 60.0, h: 4.44, n: 0, m: 180 },
                    { label: 'Ethanol (M=46)', c: 52.17, h: 13.04, n: 0, m: 46 },
                    { label: 'Alanine (M=89)', c: 40.45, h: 7.87, n: 15.73, m: 89 },
                  ].map((s) => (
                    <button key={s.label} type="button" onClick={() => { setOaPctC(s.c); setOaPctH(s.h); setOaPctN(s.n); setOaMolarMass(s.m); }} className="rounded border border-cyan-500/25 bg-[#040814] px-2 py-1 font-mono text-cyan-200 hover:border-cyan-400">
                      {s.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="space-y-1"><span className="text-slate-400">%C</span><input type="number" step={0.1} value={oaPctC} onChange={(e) => setOaPctC(Number(e.target.value) || 0)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" /></label>
                  <label className="space-y-1"><span className="text-slate-400">%H</span><input type="number" step={0.1} value={oaPctH} onChange={(e) => setOaPctH(Number(e.target.value) || 0)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" /></label>
                  <label className="space-y-1"><span className="text-slate-400">%N (%O={pctO.toFixed(1)}%)</span><input type="number" step={0.1} value={oaPctN} onChange={(e) => setOaPctN(Number(e.target.value) || 0)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" /></label>
                  <label className="space-y-1"><span className="text-slate-400">M ([M]⁺)</span><input type="number" step={1} value={oaMolarMass} onChange={(e) => setOaMolarMass(Number(e.target.value) || 16)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" /></label>
                </div>
              </div>
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-cyan-500/20 pb-3">
                  <div>
                    <div className="text-[11px] font-mono text-slate-400">CÔNG THỨC PHÂN TỬ</div>
                    <div className="font-mono text-2xl font-bold text-cyan-300">{oa.molecularFormula}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs text-slate-400">CTĐGN: {oa.empiricalFormula} · M = {oa.molarMassCalc}</div>
                    <div className="text-sm font-semibold text-amber-300">Độ bất bão hòa k = {oa.ihdK.toFixed(1)}</div>
                  </div>
                </div>
                <div className="space-y-1 text-xs text-slate-300">{oa.stepsVi.map((s, i) => <p key={i}>• {s}</p>)}</div>
                <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                  Nhóm chức phù hợp: <strong>{oa.candidateClassesVi.join(' · ')}</strong>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 11: 09 IR & MS CROSSHAIR SIMULATION (NO QUIZ) ================= */}
        {topic.id === 'g11_spectroscopy' && (() => {
          const activeBand = activeSpec.irBands[selectedBandIdx] ?? activeSpec.irBands[0];
          const probeWn = irProbeWn ?? activeBand?.wavenumber ?? 1715;
          const closestIr = irCurve.reduce((best, cur) =>
            Math.abs(cur.wn - probeWn) < Math.abs(best.wn - probeWn) ? cur : best
          );
          const activeMsPeak =
            activeSpec.msPeaks.find((p) => p.mz === selectedMsMz) ??
            activeSpec.msPeaks[activeSpec.msPeaks.length - 1];

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3">
                <div className="flex flex-wrap gap-1.5">
                  {SPECTRA_LIBRARY.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        setSpecId(sp.id);
                        setSelectedBandIdx(0);
                        setIrProbeWn(null);
                        setSelectedMsMz(null);
                      }}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                        specId === sp.id ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-cyan-500/20 bg-[#040814] text-slate-300'
                      }`}
                    >
                      {sp.nameVi}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onOpen3dPreset(activeSpec.presetKey, activeSpec.nameVi)}
                  className="rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-[#040814] hover:bg-cyan-300"
                >
                  Mở cấu trúc 3D {activeSpec.formula} →
                </button>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                {/* Interactive Crosshair IR Spectrum */}
                <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-7">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-semibold text-cyan-300">PHỔ HỒNG NGOẠI IR · RÊ CHUỘT ĐỂ DÒ ĐỈNH</span>
                    <span className="tabular-nums text-amber-300">
                      {closestIr.wn} cm⁻¹ · {closestIr.transmittance.toFixed(1)} %T
                    </span>
                  </div>
                  <div className="mt-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
                    <svg
                      viewBox="0 0 500 190"
                      className="w-full h-48 cursor-crosshair"
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const relX = Math.max(0, Math.min(1, (e.clientX - rect.left - rect.width * 0.072) / (rect.width * 0.89)));
                        setIrProbeWn(Math.round(4000 - relX * 3600));
                      }}
                    >
                      <line x1="36" y1="15" x2="36" y2="160" stroke="#1E3A5F" />
                      <line x1="36" y1="160" x2="485" y2="160" stroke="#1E3A5F" />
                      {(() => {
                        const mapX = (wn: number) => 36 + ((4000 - wn) / 3600) * 445;
                        const mapY = (t: number) => 160 - (t / 100) * 140;
                        const d = irCurve.map((pt, i) => `${i === 0 ? 'M' : 'L'}${mapX(pt.wn).toFixed(1)},${mapY(pt.transmittance).toFixed(1)}`).join(' ');
                        const px = mapX(closestIr.wn);
                        const py = mapY(closestIr.transmittance);
                        return (
                          <>
                            <path d={d} fill="none" stroke="#22D3EE" strokeWidth="2.1" />
                            {/* Hairline Crosshair */}
                            <line x1={px} y1="15" x2={px} y2="160" stroke="#F472B6" strokeWidth="1" strokeDasharray="3 3" />
                            <circle cx={px} cy={py} r="4" fill="#F472B6" />
                            {activeSpec.irBands.map((b, idx) => {
                              const bx = mapX(b.wavenumber);
                              const by = mapY((1 - b.intensity) * 98);
                              const selected = idx === selectedBandIdx;
                              return (
                                <g
                                  key={idx}
                                  className="cursor-pointer"
                                  onClick={() => {
                                    setSelectedBandIdx(idx);
                                    setIrProbeWn(b.wavenumber);
                                  }}
                                >
                                  <circle cx={bx} cy={by} r={selected ? 5 : 3.5} fill={selected ? '#FACC15' : '#F59E0B'} />
                                  <text x={Math.min(430, Math.max(40, bx - 16))} y={Math.min(155, by + 13)} fill="#FCD34D" fontSize="8.5" fontFamily="monospace">
                                    {b.wavenumber}
                                  </text>
                                </g>
                              );
                            })}
                            {[4000, 3000, 2000, 1500, 1000, 400].map((wn) => (
                              <text key={wn} x={mapX(wn) - 10} y="175" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">{wn}</text>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                  {/* Clickable Vibration Band Readout */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                    {activeSpec.irBands.map((b, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setSelectedBandIdx(i);
                          setIrProbeWn(b.wavenumber);
                        }}
                        className={`rounded border px-2 py-1 font-mono ${
                          selectedBandIdx === i ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-cyan-500/20 bg-[#040814] text-cyan-200'
                        }`}
                      >
                        {b.wavenumber} cm⁻¹ · {b.labelVi}
                      </button>
                    ))}
                  </div>
                  {activeBand && (
                    <p className="mt-2 text-xs text-emerald-300">
                      Dao động đang chọn: <strong>{activeBand.labelVi}</strong> tại {activeBand.wavenumber} cm⁻¹ (liên kết trên mô hình 3D {activeSpec.formula}).
                    </p>
                  )}
                </div>

                {/* Interactive EI-MS Spectrum */}
                <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-semibold text-cyan-300">KHỐI PHỔ EI–MS (CHỌN MẢNH m/z)</span>
                    <span className="text-emerald-300">[M]⁺ = {activeSpec.molarMass}</span>
                  </div>
                  <div className="mt-2 rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
                    <svg viewBox="0 0 320 190" className="w-full h-48">
                      <line x1="28" y1="15" x2="28" y2="160" stroke="#1E3A5F" />
                      <line x1="28" y1="160" x2="305" y2="160" stroke="#1E3A5F" />
                      {activeSpec.msPeaks.map((pk) => {
                        const maxMz = Math.max(100, activeSpec.molarMass + 10);
                        const px = 28 + (pk.mz / maxMz) * 265;
                        const py = 160 - (pk.relIntensity / 100) * 135;
                        const isSel = activeMsPeak?.mz === pk.mz;
                        return (
                          <g key={pk.mz} className="cursor-pointer" onClick={() => setSelectedMsMz(pk.mz)}>
                            <line x1={px} y1="160" x2={px} y2={py} stroke={isSel ? '#FACC15' : pk.mz === activeSpec.molarMass ? '#34D399' : '#38BDF8'} strokeWidth={isSel ? 4.5 : 3} />
                            <text x={px - 6} y={py - 4} fill={isSel ? '#FDE047' : '#E2E8F0'} fontSize="8.5" fontFamily="monospace">{pk.mz}</text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] text-slate-300">
                    {activeSpec.msPeaks.map((pk) => (
                      <button
                        key={pk.mz}
                        type="button"
                        onClick={() => setSelectedMsMz(pk.mz)}
                        className={`flex w-full justify-between rounded px-2 py-1 font-mono text-left ${
                          activeMsPeak?.mz === pk.mz ? 'bg-amber-500/15 text-amber-200' : 'hover:bg-cyan-500/10'
                        }`}
                      >
                        <span>m/z = {pk.mz} ({pk.relIntensity}%)</span>
                        <span className="text-cyan-200">{pk.fragmentLabel}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs text-slate-200">
                <strong className="text-cyan-300">Phân giải phổ:</strong> {activeSpec.keyFeatureVi}
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 12: 01 ESTER LIPID + REFLUX & SEPARATING LAYER ================= */}
        {topic.id === 'g12_ester_lipid' && (() => {
          const r = solveEsterAndLipid(esterMolAcid, esterMolAlc, 4.0, 88, fatMolarMass, fatDoubleBonds);
          const layerPx = Math.min(28, 6 + timeline * (r.yieldPct / 100) * 28);
          return (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6">
                <div className="font-mono text-xs font-semibold text-cyan-300">TÁCH LỚP ESTE TỪ PHỄU CHIẾT & CHỈ SỐ CHẤT BÉO</div>
                <div className="grid gap-3 sm:grid-cols-[130px_1fr] items-center rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
                  <svg viewBox="0 0 110 120" className="h-28 w-28 mx-auto">
                    <path d="M22,20 L88,20 L62,88 L62,108 L48,108 L48,88 Z" fill="rgba(15,23,42,0.7)" stroke="#67E8F9" strokeWidth="1.4" />
                    <polygon points="34,54 76,54 62,86 48,86" fill="rgba(56, 189, 248, 0.32)" />
                    <rect x="33" y={54 - layerPx} width="44" height={layerPx} fill="rgba(250, 204, 21, 0.65)" />
                    <text x="55" y="16" textAnchor="middle" fill="#FDE047" fontSize="8.5" fontFamily="monospace">Lớp Este nổi</text>
                  </svg>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="space-y-1"><span className="text-slate-400">n(Acid)</span><input type="number" step={0.1} min={0.1} value={esterMolAcid} onChange={(e) => setEsterMolAcid(Number(e.target.value) || 0.1)} className="w-full rounded border border-cyan-500/30 bg-[#0A1224] px-2 py-1 font-mono text-cyan-100" /></label>
                    <label className="space-y-1"><span className="text-slate-400">n(Ancol)</span><input type="number" step={0.1} min={0.1} value={esterMolAlc} onChange={(e) => setEsterMolAlc(Number(e.target.value) || 0.1)} className="w-full rounded border border-cyan-500/30 bg-[#0A1224] px-2 py-1 font-mono text-cyan-100" /></label>
                    <label className="space-y-1"><span className="text-slate-400">M chất béo</span><input type="number" step={2} min={400} value={fatMolarMass} onChange={(e) => setFatMolarMass(Number(e.target.value) || 884)} className="w-full rounded border border-cyan-500/30 bg-[#0A1224] px-2 py-1 font-mono text-cyan-100" /></label>
                    <label className="space-y-1"><span className="text-slate-400">Số nối đôi C=C</span><input type="number" min={0} max={9} value={fatDoubleBonds} onChange={(e) => setFatDoubleBonds(Number(e.target.value) || 0)} className="w-full rounded border border-cyan-500/30 bg-[#0A1224] px-2 py-1 font-mono text-cyan-100" /></label>
                  </div>
                </div>
              </div>
              <div className="space-y-2 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6 text-xs text-slate-200">
                <div className="font-mono text-xs font-semibold text-cyan-300">KẾT QUẢ ĐỊNH LƯỢNG</div>
                {r.notesVi.map((n, i) => <p key={i}>• {n}</p>)}
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 12: 02 CARBOHYDRATE ================= */}
        {topic.id === 'g12_carbohydrate' && (() => {
          const proc = solveCarbohydrateProcess(starchKg, hydroYield, fermYield);
          return (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                {CARBOHYDRATES_CATALOG.map((c) => (
                  <div key={c.id} className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs">
                    <div className="flex justify-between font-mono text-cyan-300"><span>{c.formula}</span><span>M = {c.molarMass}</span></div>
                    <div className="mt-1 font-semibold text-cyan-50">{c.nameVi}</div>
                    <p className="mt-1 text-slate-400">{c.ringStructureVi}</p>
                    <p className="mt-1 text-slate-300">{c.hydrolysisProductsVi}</p>
                    <div className="mt-2 font-mono text-[11px] text-amber-300">Tráng bạc: {c.silverMirror ? 'CÓ (↓ Ag)' : 'KHÔNG'}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-xs">
                <div className="flex items-center justify-between font-mono font-semibold text-cyan-300">
                  <span>THỦY PHÂN → LÊN MEN RƯỢU ĐỘNG (t = {(timeline * 100).toFixed(0)}%)</span>
                  <span className="text-emerald-300">C₂H₅OH sinh ra: {(proc.ethanolKg * timeline).toFixed(2)} kg</span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <label className="space-y-1"><span className="text-slate-400">Tinh bột (kg)</span><input type="number" step={1} value={starchKg} onChange={(e) => setStarchKg(Number(e.target.value) || 1)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" /></label>
                  <label className="space-y-1"><span className="text-slate-400">Hiệu suất thủy phân (%)</span><input type="number" min={10} max={100} value={hydroYield} onChange={(e) => setHydroYield(Number(e.target.value) || 80)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" /></label>
                  <label className="space-y-1"><span className="text-slate-400">Hiệu suất lên men (%)</span><input type="number" min={10} max={100} value={fermYield} onChange={(e) => setFermYield(Number(e.target.value) || 75)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" /></label>
                </div>
                <div className="mt-3 space-y-1 text-slate-200">{proc.stepsVi.map((s, i) => <p key={i}>• {s}</p>)}</div>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 12: 03 NITROGEN ORGANICS (ELECTROPHORESIS + pI) ================= */}
        {topic.id === 'g12_nitrogen_org' && (() => {
          const aa = AMINO_ACID_CATALOG.find((x) => x.id === aaId) ?? AMINO_ACID_CATALOG[0];
          const spec = computeAminoAcidSpeciationCurve(aa, aaQueryPh);
          return (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-5">
                <div className="font-mono text-xs font-semibold text-cyan-300">BUỒNG ĐIỆN DI ION AMINO ACID (pH vs pI)</div>
                <MicroParticleCanvas
                  mode="electrophoresis"
                  isPlaying={isPlaying}
                  timeline={timeline}
                  netCharge={spec.atQueryPh.netCharge}
                  pH={aaQueryPh}
                  pI={aa.pI}
                />
                <div className="grid grid-cols-2 gap-1.5">
                  {AMINO_ACID_CATALOG.map((item) => (
                    <button key={item.id} type="button" onClick={() => setAaId(item.id)} className={`rounded-lg border p-2 text-left text-xs ${aaId === item.id ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100' : 'border-cyan-500/20 bg-[#040814] text-slate-300'}`}>
                      <div className="font-mono font-bold">{item.symbol} · pI = {item.pI}</div>
                      <div className="text-[10px] text-slate-400">{item.nameVi}</div>
                    </button>
                  ))}
                </div>
                <label className="block space-y-1 text-xs">
                  <div className="flex justify-between"><span className="text-slate-300">pH điện di</span><span className="font-mono tabular-nums text-cyan-300">pH = {aaQueryPh.toFixed(1)}</span></div>
                  <input type="range" min={0} max={14} step={0.2} value={aaQueryPh} onChange={(e) => setAaQueryPh(Number(e.target.value))} className="w-full accent-cyan-400" />
                </label>
                <p className="text-xs text-slate-200">{spec.migrationVi}</p>
              </div>

              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-7">
                <div className="font-mono text-xs font-semibold text-cyan-300">PHÂN BỐ DẠNG ION THEO pH (0 → 14)</div>
                <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
                  <svg viewBox="0 0 460 175" className="w-full h-44">
                    <line x1="36" y1="15" x2="36" y2="145" stroke="#1E3A5F" />
                    <line x1="36" y1="145" x2="445" y2="145" stroke="#1E3A5F" />
                    {(() => {
                      const mx = (p: number) => 36 + (p / 14) * 405;
                      const my = (pct: number) => 145 - (pct / 100) * 125;
                      const pathOf = (pick: (pt: typeof spec.curve[0]) => number) =>
                        spec.curve.map((pt, i) => `${i === 0 ? 'M' : 'L'}${mx(pt.pH).toFixed(1)},${my(pick(pt)).toFixed(1)}`).join(' ');
                      return (
                        <>
                          <path d={pathOf((p) => p.cationFrac)} fill="none" stroke="#F87171" strokeWidth="2" />
                          <path d={pathOf((p) => p.zwitterFrac)} fill="none" stroke="#22D3EE" strokeWidth="2.4" />
                          <path d={pathOf((p) => p.anionFrac)} fill="none" stroke="#34D399" strokeWidth="2" />
                          <line x1={mx(aaQueryPh)} y1="15" x2={mx(aaQueryPh)} y2="145" stroke="#FACC15" strokeDasharray="3 3" />
                          <text x="45" y="25" fill="#F87171" fontSize="9.5" fontFamily="monospace">— Cation (+)</text>
                          <text x="145" y="25" fill="#22D3EE" fontSize="9.5" fontFamily="monospace">— Zwitterion (±)</text>
                          <text x="275" y="25" fill="#34D399" fontSize="9.5" fontFamily="monospace">— Anion (−)</text>
                          <text x="200" y="164" fill="#94A3B8" fontSize="9" fontFamily="monospace">pH (pI = {aa.pI})</text>
                        </>
                      );
                    })()}
                  </svg>
                </div>
                <p className="text-xs text-slate-300">
                  Lực bazơ Amine: (CH₃)₂NH (bậc 2) &gt; CH₃NH₂ (bậc 1) &gt; NH₃ &gt; C₆H₅NH₂ (Anilin liên hợp p–π).
                </p>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 12: 04 POLYMER CHAIN GROWTH ================= */}
        {topic.id === 'g12_polymer' && (() => {
          const buna = solveCopolymerBunaS(bunaMassG, bunaBr2Mol);
          const linkedCount = Math.max(1, Math.min(8, Math.round(1 + timeline * 7)));
          return (
            <div className="space-y-4">
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
                <div className="flex items-center justify-between font-mono text-xs mb-2">
                  <span className="font-semibold text-cyan-300">LẮP GHÉP MẠCH TRÙNG HỢP MONOMER THEO TIMELINE</span>
                  <span className="text-emerald-300">Hệ số mắt xích đã nối: n = {linkedCount}</span>
                </div>
                <svg viewBox="0 0 460 65" className="w-full h-16 rounded-lg border border-cyan-500/15 bg-[#040814]">
                  {Array.from({ length: 8 }, (_, idx) => {
                    const linked = idx < linkedCount;
                    const cx = 36 + idx * 54;
                    return (
                      <g key={idx}>
                        {idx > 0 && linked && (
                          <line x1={cx - 38} y1="32" x2={cx - 16} y2="32" stroke="#34D399" strokeWidth="3" />
                        )}
                        <circle cx={cx} cy="32" r="14" fill={linked ? '#0891B2' : '#1E293B'} stroke={linked ? '#22D3EE' : '#475569'} strokeWidth="1.5" />
                        <text x={cx} y="36" textAnchor="middle" fill="#F8FAFC" fontSize="9.5" fontFamily="monospace">
                          M{idx + 1}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {POLYMERS_CATALOG.map((p) => (
                  <div key={p.id} className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs">
                    <div className="font-semibold text-cyan-50">{p.nameVi}</div>
                    <div className="mt-1 font-mono text-[11px] text-cyan-300">{p.synthesisType} · M = {p.unitMass}</div>
                    <div className="mt-1 font-mono text-[11px] text-slate-400">Monomer: {p.monomerVi}</div>
                    <p className="mt-1.5 text-slate-300">{p.structureFeatureVi}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-xs">
                <div className="font-mono font-semibold text-cyan-300">ĐỒNG TRÙNG HỢP CAO SU BUNA–S (C₄H₆ : C₈H₈)</div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1"><span className="text-slate-400">Khối lượng mẫu Buna-S (g)</span><input type="number" step={0.5} min={1} value={bunaMassG} onChange={(e) => setBunaMassG(Number(e.target.value) || 1)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" /></label>
                  <label className="space-y-1"><span className="text-slate-400">n(Br₂) phản ứng (mol)</span><input type="number" step={0.02} min={0.01} value={bunaBr2Mol} onChange={(e) => setBunaBr2Mol(Number(e.target.value) || 0.01)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" /></label>
                </div>
                <div className="mt-3 space-y-1 text-slate-200">{buna.notesVi.map((n, i) => <p key={i}>• {n}</p>)}</div>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 12: 05 ELECTROCHEMISTRY (GALVANIC + FARADAY RIGS) ================= */}
        {topic.id === 'g12_electrochemistry' && (() => {
          const leftEl = ELECTRODE_COUPLES.find((c) => c.id === galvLeftId) ?? ELECTRODE_COUPLES[2];
          const rightEl = ELECTRODE_COUPLES.find((c) => c.id === galvRightId) ?? ELECTRODE_COUPLES[6];
          const cell = solveGalvanicCell(leftEl, rightEl, galvLeftConc, galvRightConc);
          const effectiveTimeSec = elecTimeSec * Math.max(0.05, timeline);
          const faradayFull = solveFaradayElectrolysis(elecSystem, elecSaltMol, 0.5, elecCurrentA, elecTimeSec);
          const faradayLive = solveFaradayElectrolysis(elecSystem, elecSaltMol, 0.5, elecCurrentA, effectiveTimeSec);
          return (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="font-semibold text-cyan-300">PIN GALVANI ĐỘNG & CẦU MUỐI KNO₃</span>
                  <span className="text-emerald-300 font-bold">E = {cell.eNernstVolt.toFixed(3)} V</span>
                </div>
                <GalvanicCellDynamicRig
                  timeline={timeline}
                  isPlaying={isPlaying}
                  anodeSymbol={cell.anode.metalSymbol}
                  cathodeSymbol={cell.cathode.metalSymbol}
                  anodeIon={cell.anode.ionSymbol}
                  cathodeIon={cell.cathode.ionSymbol}
                  eNernstVolt={cell.eNernstVolt}
                />
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="space-y-1"><span className="text-slate-400">Bán pin trái</span><select value={galvLeftId} onChange={(e) => setGalvLeftId(e.target.value)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 text-cyan-100">{ELECTRODE_COUPLES.map((c) => <option key={c.id} value={c.id}>{c.coupleLabel} ({c.e0Volt >= 0 ? '+' : ''}{c.e0Volt.toFixed(2)}V)</option>)}</select></label>
                  <label className="space-y-1"><span className="text-slate-400">Bán pin phải</span><select value={galvRightId} onChange={(e) => setGalvRightId(e.target.value)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 text-cyan-100">{ELECTRODE_COUPLES.map((c) => <option key={c.id} value={c.id}>{c.coupleLabel} ({c.e0Volt >= 0 ? '+' : ''}{c.e0Volt.toFixed(2)}V)</option>)}</select></label>
                  <label className="space-y-1"><span className="text-slate-400">[{leftEl.ionSymbol}] (M)</span><input type="number" step={0.1} min={0.001} max={5} value={galvLeftConc} onChange={(e) => setGalvLeftConc(Number(e.target.value) || 1)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" /></label>
                  <label className="space-y-1"><span className="text-slate-400">[{rightEl.ionSymbol}] (M)</span><input type="number" step={0.1} min={0.001} max={5} value={galvRightConc} onChange={(e) => setGalvRightConc(Number(e.target.value) || 1)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" /></label>
                </div>
                <div className="space-y-1 text-xs text-slate-300">
                  <p className="font-mono text-cyan-200">{cell.overallReactionVi}</p>
                  <p>• {cell.anodeHalfVi}</p>
                  <p>• {cell.cathodeHalfVi}</p>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="font-semibold text-cyan-300">BÌNH ĐIỆN PHÂN FARADAY ĐỘNG</span>
                  <span className="text-amber-300 tabular-nums">t = {effectiveTimeSec.toFixed(0)} / {elecTimeSec}s</span>
                </div>
                <FaradayElectrolysisDynamicRig
                  systemId={elecSystem}
                  timeline={timeline}
                  cathodeMassG={faradayFull.cathodeMassG}
                  gasTotalLiter={faradayFull.anodeGasLiter}
                />
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="space-y-1 col-span-2">
                    <span className="text-slate-400">Dung dịch điện phân (điện cực trơ)</span>
                    <select value={elecSystem} onChange={(e) => setElecSystem(e.target.value as ElectrolysisSystemId)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1.5 text-cyan-100">
                      <option value="cuso4_inert">Dung dịch CuSO₄</option>
                      <option value="cucl2_inert">Dung dịch CuCl₂</option>
                      <option value="nacl_inert">Dung dịch NaCl (màng ngăn)</option>
                      <option value="agno3_inert">Dung dịch AgNO₃</option>
                    </select>
                  </label>
                  <label className="space-y-1"><span className="text-slate-400">Dòng điện I (A)</span><input type="number" step={0.5} min={0.5} value={elecCurrentA} onChange={(e) => setElecCurrentA(Number(e.target.value) || 1)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" /></label>
                  <label className="space-y-1"><span className="text-slate-400">Tổng thời gian t_max (s)</span><input type="number" step={60} min={60} value={elecTimeSec} onChange={(e) => setElecTimeSec(Number(e.target.value) || 600)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" /></label>
                  <label className="space-y-1 col-span-2"><span className="text-slate-400">Số mol muối trong 500 mL</span><input type="number" step={0.02} min={0.01} value={elecSaltMol} onChange={(e) => setElecSaltMol(Number(e.target.value) || 0.05)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" /></label>
                </div>
                <div className="space-y-1 rounded-lg border border-cyan-500/20 bg-[#040814] p-3 text-xs text-slate-200">
                  {faradayLive.stepsVi.map((s, i) => <p key={i}>• {s}</p>)}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 12: 06 METAL CORROSION (DROPLET RIG) ================= */}
        {topic.id === 'g12_corrosion' && (() => {
          const res = solveMetalCorrosionCell(corrMode);
          return (
            <div className="space-y-4">
              <div className="grid gap-2.5 md:grid-cols-3">
                {[
                  { id: 'chemical_fe_hcl' as const, label: 'Ăn mòn Hóa học (Fe + HCl)' },
                  { id: 'electrochem_fe_c' as const, label: 'Ăn mòn Điện hóa (Pin Fe–C ẩm)' },
                  { id: 'sacrificial_fe_zn' as const, label: 'Bảo vệ Catot (Gắn Zn bảo vệ Fe)' },
                ].map((opt) => (
                  <button key={opt.id} type="button" onClick={() => setCorrMode(opt.id)} className={`rounded-xl border p-3 text-left text-xs font-medium ${corrMode === opt.id ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100' : 'border-cyan-500/20 bg-[#0A1224] text-slate-300'}`}>
                    {opt.label}
                  </button>
                ))}
              </div>
              <CorrosionDropletRig mode={corrMode} timeline={timeline} />
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-xs space-y-2">
                <div className="font-mono font-semibold text-cyan-300">{res.corrosionKindVi}</div>
                <p className="text-slate-100 font-medium">{res.titleVi}</p>
                <div className="grid gap-2 sm:grid-cols-2 font-mono text-[11px]">
                  <div className="rounded-lg border border-rose-500/25 bg-[#040814] p-2.5 text-rose-200">Anode (−): {res.anodeReactionVi}</div>
                  <div className="rounded-lg border border-emerald-500/25 bg-[#040814] p-2.5 text-emerald-200">Cathode (+): {res.cathodeReactionVi}</div>
                </div>
                <p className="text-amber-300">Tốc độ ăn mòn Fe: {res.ironLossRelative}</p>
                <p className="text-slate-300">{res.mechanismVi}</p>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 12: 07 METALS & CRYSTALS ================= */}
        {topic.id === 'g12_metals' && (
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              {METAL_CRYSTALS_INFO.map((c) => (
                <div key={c.id} className="flex flex-col justify-between rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-xs">
                  <div>
                    <div className="font-mono text-sm font-bold text-cyan-300">{c.latticeType}</div>
                    <div className="mt-1 font-semibold text-cyan-50">{c.nameVi}</div>
                    <div className="mt-2 font-mono tabular-nums text-emerald-300">Đặc khít: {c.packingPct}% · Phối trí: {c.coordinationNum}</div>
                    <p className="mt-1.5 text-slate-300">Điển hình: {c.examplesVi}</p>
                  </div>
                  <button type="button" onClick={() => onOpen3dPreset(c.presetKey, c.nameVi)} className="mt-3 rounded-lg border border-cyan-400/40 bg-[#040814] py-2 font-medium text-cyan-200 hover:border-cyan-300">
                    Mở ô mạng tinh thể 3D →
                  </button>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-xs text-slate-300 space-y-1">
              <div className="font-mono font-semibold text-cyan-300">NGUYÊN TẮC ĐIỀU CHẾ KIM LOẠI (Khử Mⁿ⁺ + ne⁻ → M)</div>
              <p>• Điện phân nóng chảy: K, Na, Ca, Mg, Al (Al₂O₃ + criolit).</p>
              <p>• Nhiệt luyện (CO, H₂, C, Al): Zn, Fe, Sn, Pb, Cu.</p>
              <p>• Thủy luyện: Cu, Ag, Au.</p>
            </div>
          </div>
        )}

        {/* ================= GRADE 12: 08 COORDINATION COMPLEXES + d-SPLITTING DIAGRAM ================= */}
        {topic.id === 'g12_complexes' && (() => {
          const activeC = COORDINATION_COMPLEXES.find((c) => c.id === complexId) ?? COORDINATION_COMPLEXES[0];
          return (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="grid grid-cols-2 gap-2.5 lg:col-span-6">
                {COORDINATION_COMPLEXES.map((c) => (
                  <button key={c.id} type="button" onClick={() => setComplexId(c.id)} className={`rounded-xl border p-3 text-left text-xs ${complexId === c.id ? 'border-cyan-400 bg-cyan-500/15 text-cyan-50' : 'border-cyan-500/20 bg-[#0A1224] text-slate-300'}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-cyan-300">{c.formula}</span>
                      <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: c.colorHex }} />
                    </div>
                    <div className="mt-1 font-medium">{c.geometryVi}</div>
                    <div className="text-[10px] text-slate-400">Phối trí {c.coordNumber} · {c.hybridization}</div>
                  </button>
                ))}
              </div>
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-mono text-base font-bold text-cyan-300">{activeC.formula}</div>
                    <div className="text-slate-300">{activeC.nameVi}</div>
                  </div>
                  <button type="button" onClick={() => onOpen3dPreset(activeC.presetKey, activeC.formula)} className="rounded-lg bg-cyan-400 px-3 py-1.5 font-semibold text-[#040814] hover:bg-cyan-300">
                    Xem 3D phức chất →
                  </button>
                </div>
                {/* Crystal Field Splitting Schematic SVG */}
                <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2.5">
                  <div className="font-mono text-[10px] text-cyan-400 mb-1">GIẢN ĐỒ TÁCH MỨC ORBITAL d (Δ₀ = {activeC.deltaOKjMol})</div>
                  <svg viewBox="0 0 280 78" className="w-full h-20">
                    <line x1="25" y1="20" x2="75" y2="20" stroke="#94A3B8" strokeWidth="2" />
                    <line x1="85" y1="20" x2="135" y2="20" stroke="#94A3B8" strokeWidth="2" />
                    <text x="148" y="23" fill="#CBD5E1" fontSize="9.5" fontFamily="monospace">e_g (d_z², d_x²−y²)</text>
                    <line x1="25" y1="58" x2="65" y2="58" stroke="#22D3EE" strokeWidth="2.2" />
                    <line x1="75" y1="58" x2="115" y2="58" stroke="#22D3EE" strokeWidth="2.2" />
                    <line x1="125" y1="58" x2="165" y2="58" stroke="#22D3EE" strokeWidth="2.2" />
                    <text x="176" y="61" fill="#67E8F9" fontSize="9.5" fontFamily="monospace">t₂g (d_xy, d_xz, d_yz)</text>
                    <line x1="12" y1="20" x2="12" y2="58" stroke="#FACC15" strokeWidth="1.4" />
                    <text x="15" y="42" fill="#FDE047" fontSize="9" fontFamily="monospace">Δ₀</text>
                  </svg>
                </div>
                <p className="text-slate-300">{activeC.noteVi}</p>
              </div>
            </div>
          );
        })()}

        {/* ================= GRADE 12: 09 INDUSTRIAL CHEMISTRY (FLOW RIG) ================= */}
        {topic.id === 'g12_industrial' && (() => {
          const ind = solveIndustrialProcess(indSector, indFeedTons, indEffPct);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {[
                  { id: 'metallurgy' as const, label: 'Luyện kim Gang–Thép' },
                  { id: 'fertilizer' as const, label: 'Phân bón (Urê / P)' },
                  { id: 'petrochemical' as const, label: 'Hóa dầu Cracking' },
                  { id: 'chlor_alkali' as const, label: 'Chlor–Alkali (NaOH/Cl₂)' },
                ].map((s) => (
                  <button key={s.id} type="button" onClick={() => setIndSector(s.id)} className={`rounded-xl border p-2.5 text-xs font-medium ${indSector === s.id ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100' : 'border-cyan-500/20 bg-[#0A1224] text-slate-300'}`}>
                    {s.label}
                  </button>
                ))}
              </div>
              <IndustrialFlowRig sector={indSector} timeline={timeline} />
              <div className="grid gap-4 lg:grid-cols-12">
                <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-5 text-xs">
                  <div className="font-mono font-semibold text-cyan-300">HIỆU SUẤT DÂY CHUYỀN CÔNG NGHIỆP</div>
                  <label className="block space-y-1"><span className="text-slate-400">Nguyên liệu đầu vào (tấn)</span><input type="number" step={0.5} min={0.5} value={indFeedTons} onChange={(e) => setIndFeedTons(Number(e.target.value) || 1)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" /></label>
                  <label className="block space-y-1"><span className="text-slate-400">Hiệu suất quy trình (%)</span><input type="number" min={10} max={100} value={indEffPct} onChange={(e) => setIndEffPct(Number(e.target.value) || 90)} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" /></label>
                  <div className="grid grid-cols-2 gap-2 pt-1 font-mono tabular-nums">
                    <div className="rounded-lg border border-cyan-500/25 bg-[#040814] p-2.5"><div className="text-[10px] text-slate-400">{ind.headlineMetricLabel}</div><div className="text-sm font-bold text-cyan-300">{ind.headlineMetricValue}</div></div>
                    <div className="rounded-lg border border-cyan-500/25 bg-[#040814] p-2.5"><div className="text-[10px] text-slate-400">{ind.byproductLabel}</div><div className="text-sm font-bold text-emerald-300">{ind.byproductValue}</div></div>
                  </div>
                </div>
                <div className="space-y-2.5 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-7 text-xs">
                  <div className="font-semibold text-cyan-100">{ind.titleVi}</div>
                  <div className="space-y-1 rounded-lg border border-cyan-500/20 bg-[#040814] p-3 font-mono text-[11px] text-cyan-200">{ind.keyEquationsVi.map((eq, i) => <div key={i}>• {eq}</div>)}</div>
                  <div className="space-y-1 text-slate-300">{ind.engineeringNotesVi.map((n, i) => <p key={i}>• {n}</p>)}</div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
