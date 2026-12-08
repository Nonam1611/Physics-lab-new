import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Box, Gauge, Info, Zap } from 'lucide-react';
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
  CENTRAL_METALS,
  LIGAND_OPTIONS,
  ORGANIC_REACTION_MODELS,
  describeFunctionalGroupsForEquation,
  solveAcidBaseDilution,
  solveEquilibriumWithKinetics,
  solvePolymerGrowth,
  validateCoordinationCombination,
  type CentralMetalId,
  type Level3TopicSummary,
  type LigandOption,
} from './level3AnalysisEngine';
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
import { SharedLevel3Panel } from './SharedLevel3Panel';

interface CurriculumWorkbenchPanelProps {
  topic: CurriculumTopicSpec;
  timeline: number;
  isPlaying: boolean;
  onTimelineChange: (nextTimeline: number) => void;
  onOpen3dPreset: (presetKey: string, reasonLabel?: string) => void;
  onOpenReaction3d: (trajId: string) => void;
  onSync3dContext?: (ctx: { presetKey?: string; reactionId?: string; label: string }) => void;
}

const EQUILIBRIUM_PRESET_3D_MAP: Record<string, string> = {
  haber: 'nh3',
  no2_n2o4: 'no2',
  ester: 'acetic_acid',
  pcl5: 'sf6_octa',
};

const EQUILIBRIUM_PRESET_EQUATION_MAP: Record<string, string> = {
  haber: 'N2 + H2 ⇌ NH3',
  no2_n2o4: 'NO2 ⇌ N2O4',
  ester: 'CH3COOH + C2H5OH ⇌ CH3COOC2H5 + H2O',
  pcl5: 'PCl5 ⇌ PCl3 + Cl2',
};

export function CurriculumWorkbenchPanel({
  topic,
  timeline,
  isPlaying,
  onTimelineChange,
  onOpen3dPreset,
  onOpenReaction3d,
  onSync3dContext,
}: CurriculumWorkbenchPanelProps) {
  // ---- State for Grade 11 instruments ----
  const [eqPresetId, setEqPresetId] = useState(EQUILIBRIUM_PRESETS[0].id);
  const [eqA0, setEqA0] = useState(1.0);
  const [eqB0, setEqB0] = useState(3.0);
  const [eqTempK, setEqTempK] = useState(298);
  const [eqPressMult, setEqPressMult] = useState(1.0);
  const [eqHasCatalyst, setEqHasCatalyst] = useState(false);
  const [eqChartMode, setEqChartMode] = useState<'conc' | 'rate'>('conc');
  const [eqHoverIdx, setEqHoverIdx] = useState<number | null>(null);

  const [abSpeciesId, setAbSpeciesId] = useState(ACID_BASE_SPECIES[1].id);
  const [abConc, setAbConc] = useState(0.1);
  const [abVolInitMl, setAbVolInitMl] = useState(50);
  const [abWaterAddedMl, setAbWaterAddedMl] = useState(0);
  const [abSaltConc, setAbSaltConc] = useState(0.0);
  const [titrAcidType, setTitrAcidType] = useState<'strong' | 'weak_acetic'>('weak_acetic');
  const [titrIndicator, setTitrIndicator] = useState<'phenolphthalein' | 'litmus' | 'methyl_orange'>('phenolphthalein');

  const [hno3MetalSym, setHno3MetalSym] = useState('Cu');
  const [hno3MassG, setHno3MassG] = useState(6.4);
  const [hno3ProdKey, setHno3ProdKey] = useState<Hno3ProductKey>('NO');

  const [oleumN, setOleumN] = useState(2);
  const [oleumMassG, setOleumMassG] = useState(12.9);

  const [organicBenchTest, setOrganicBenchTest] = useState<'alkene_br2' | 'aldehyde_ag' | 'polyol_cu' | 'phenol_br2'>('alkene_br2');
  const [selectedOrgModelId, setSelectedOrgModelId] = useState<string>('hc_alkene_add');

  const [oaPctC, setOaPctC] = useState(60.0);
  const [oaPctH, setOaPctH] = useState(4.44);
  const [oaPctN, setOaPctN] = useState(0);
  const [oaMolarMass, setOaMolarMass] = useState(180);

  // Interactive IR & MS Crosshair Simulation state
  const [specId, setSpecId] = useState(SPECTRA_LIBRARY[0].id);
  const [irProbeWn, setIrProbeWn] = useState<number | null>(null);
  const [selectedBandIdx, setSelectedBandIdx] = useState<number>(0);
  const [selectedMsMz, setSelectedMsMz] = useState<number | null>(null);

  // ---- State for Grade 12 instruments ----
  const [esterMode, setEsterMode] = useState<'esterification' | 'saponification'>('esterification');
  const [esterMolAcid, setEsterMolAcid] = useState(1.0);
  const [esterMolAlc, setEsterMolAlc] = useState(2.0);
  const [fatMolarMass, setFatMolarMass] = useState(884);
  const [fatDoubleBonds, setFatDoubleBonds] = useState(3);

  const [starchKg, setStarchKg] = useState(16.2);
  const [hydroYield, setHydroYield] = useState(80);
  const [fermYield, setFermYield] = useState(75);

  const [aaId, setAaId] = useState(AMINO_ACID_CATALOG[0].id);
  const [aaQueryPh, setAaQueryPh] = useState(2.0);

  const [polyId, setPolyId] = useState(POLYMERS_CATALOG[0].id);
  const [polyFeedMol, setPolyFeedMol] = useState(2.0);
  const [polyDegreeN, setPolyDegreeN] = useState(250);
  const [polyYieldPct, setPolyYieldPct] = useState(90);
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
  const [coordMetalId, setCoordMetalId] = useState<CentralMetalId>('cu2');
  const [coordLigandId, setCoordLigandId] = useState<LigandOption['id']>('nh3');
  const [indSector, setIndSector] = useState<IndustrialSectorId>('chlor_alkali');
  const [indFeedTons, setIndFeedTons] = useState(11.7);
  const [indEffPct, setIndEffPct] = useState(90);

  // Ensure active organic reaction model matches topicId when toggling between Hydrocarbon & Derivatives
  useEffect(() => {
    if (topic.id === 'g11_hydrocarbon' && !selectedOrgModelId.startsWith('hc_')) {
      setSelectedOrgModelId('hc_alkene_add');
    } else if (topic.id === 'g11_derivatives' && !selectedOrgModelId.startsWith('ox_')) {
      setSelectedOrgModelId('ox_acid_ester');
    }
  }, [topic.id, selectedOrgModelId]);

  // ---- Derived computations ----
  const eqPreset = useMemo(
    () => EQUILIBRIUM_PRESETS.find((p) => p.id === eqPresetId) ?? EQUILIBRIUM_PRESETS[0],
    [eqPresetId]
  );
  const eqResult = useMemo(
    () => solveEquilibriumWithKinetics(eqPreset, [eqA0, eqB0, 0, 0], eqTempK, eqPressMult, eqHasCatalyst),
    [eqPreset, eqA0, eqB0, eqTempK, eqPressMult, eqHasCatalyst]
  );

  const abSpecies = useMemo(
    () => ACID_BASE_SPECIES.find((s) => s.id === abSpeciesId) ?? ACID_BASE_SPECIES[0],
    [abSpeciesId]
  );
  const abDilution = useMemo(
    () => solveAcidBaseDilution(abSpecies, abConc, abVolInitMl, abWaterAddedMl, abSaltConc),
    [abSpecies, abConc, abVolInitMl, abWaterAddedMl, abSaltConc]
  );
  const abResult = abDilution.dilutedReport;
  const titrationData = useMemo(
    () => generateTitrationCurve(titrAcidType, 0.1, 25, 0.1),
    [titrAcidType]
  );

  const activeSpec = useMemo(
    () => SPECTRA_LIBRARY.find((s) => s.id === specId) ?? SPECTRA_LIBRARY[0],
    [specId]
  );
  const irCurve = useMemo(() => generateIrSpectrumCurve(activeSpec), [activeSpec]);

  const activeOrganicModel = useMemo(() => {
    const fallback =
      topic.id === 'g11_derivatives'
        ? ORGANIC_REACTION_MODELS.find((m) => m.topicId === 'g11_derivatives')!
        : ORGANIC_REACTION_MODELS[1];
    return ORGANIC_REACTION_MODELS.find((m) => m.id === selectedOrgModelId) ?? fallback;
  }, [selectedOrgModelId, topic.id]);

  const coordCheck = useMemo(
    () => validateCoordinationCombination(coordMetalId, coordLigandId),
    [coordMetalId, coordLigandId]
  );

  // Unified Level 3 Summary & Quick Equations driven directly by live topic state
  const { level3Summary, quickEquations } = useMemo<{
    level3Summary: Level3TopicSummary;
    quickEquations: Array<{ label: string; eq: string; reactants: Array<{ amount: number; unit: 'mol' | 'g' }> }>;
  }>(() => {
    if (topic.id === 'g11_equilibrium') {
      const f = 1 - Math.exp(-0.52 * (eqHasCatalyst ? 2.4 : 1.0) * (timeline * 10));
      const eqStr = EQUILIBRIUM_PRESET_EQUATION_MAP[eqPreset.id] ?? 'N2 + H2 ⇌ NH3';
      return {
        quickEquations: Object.entries(EQUILIBRIUM_PRESET_EQUATION_MAP).map(([id, eq]) => ({
          label: id.toUpperCase(),
          eq,
          reactants: [
            { amount: 1, unit: 'mol' },
            { amount: 2, unit: 'mol' },
          ],
        })),
        level3Summary: {
          defaultEquation: eqStr,
          defaultReactants: [
            { amount: eqA0, unit: 'mol' },
            { amount: eqB0 || 1, unit: 'mol' },
          ],
          provenance: 'COMPUTED',
          assumptionsVi: [
            'Áp dụng định luật tác dụng khối lượng và phương trình Van’t Hoff với ΔH° không đổi theo khoảng nhiệt độ T.',
            'Hoạt độ các khí/chất tan được xấp xỉ bằng nồng độ mol (γ ≈ 1).',
            'Chất xúc tác hạ năng lượng hoạt hóa Ea cho cả chiều thuận và nghịch như nhau → rút ngắn thời gian đạt cân bằng, KHÔNG làm dịch chuyển cân bằng hay đổi Kc.',
          ],
          validationWarnings:
            eqA0 <= 0 && eqB0 <= 0 ? ['Nồng độ ban đầu đang bằng 0: hãy nhập nồng độ > 0 để phản ứng xảy ra.'] : [],
          initialVsFinal: [
            {
              labelVi: `[${eqPreset.speciesNames[0]}]`,
              initialVal: `${eqResult.initial[0].toFixed(3)} M`,
              finalVal: `${eqResult.equilibrium[0].toFixed(3)} M`,
              deltaVal: `${eqResult.change[0] >= 0 ? '+' : ''}${eqResult.change[0].toFixed(3)} M`,
              provenance: 'COMPUTED',
            },
            {
              labelVi: `[${eqPreset.speciesNames[2]}]`,
              initialVal: `${eqResult.initial[2].toFixed(3)} M`,
              finalVal: `${eqResult.equilibrium[2].toFixed(3)} M`,
              deltaVal: `${eqResult.change[2] >= 0 ? '+' : ''}${eqResult.change[2].toFixed(3)} M`,
              provenance: 'COMPUTED',
            },
            {
              labelVi: 'Hằng số cân bằng Kc & Xúc tác',
              initialVal: `f(t)=${(f * 100).toFixed(0)}%`,
              finalVal: `Kc = ${eqResult.kcEffective.toPrecision(3)}`,
              deltaVal: eqHasCatalyst ? 'Xúc tác 2.4× tốc độ (Kc không đổi)' : 'Không xúc tác',
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: `can_bang_${eqPreset.id}`,
            headers: ['t', 'A_M', 'B_M', 'C_M', 'D_M', 'v_thuan', 'v_nghich', 'Q_tuc_thoi', 'Kc_muc_tieu', 'Xuc_tac'],
            rows: eqResult.kineticPoints.map((pt) => [
              pt.t,
              pt.a,
              pt.b,
              pt.c,
              pt.d,
              pt.vForward,
              pt.vReverse,
              Number(pt.qInstant.toFixed(4)),
              Number(eqResult.kcEffective.toPrecision(4)),
              eqHasCatalyst ? 'Co' : 'Khong',
            ]),
          },
        },
      };
    }

    if (topic.id === 'g11_acid_base') {
      return {
        quickEquations: [
          { label: 'Trung hòa HCl + NaOH', eq: 'HCl + NaOH -> NaCl + H2O', reactants: [{ amount: 0.1, unit: 'mol' }, { amount: 0.1, unit: 'mol' }] },
          { label: 'CH₃COOH + NaOH', eq: 'CH3COOH + NaOH -> CH3COONa + H2O', reactants: [{ amount: 0.1, unit: 'mol' }, { amount: 0.08, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: 'CH3COOH + NaOH -> CH3COONa + H2O',
          defaultReactants: [
            { amount: Number((abConc * (abVolInitMl / 1000)).toFixed(4)), unit: 'mol' },
            { amount: Number((abConc * (abVolInitMl / 1000) * 0.8).toFixed(4)), unit: 'mol' },
          ],
          provenance: 'COMPUTED',
          assumptionsVi: abDilution.assumptionsVi,
          validationWarnings: abDilution.validationError ? [abDilution.validationError] : [],
          initialVsFinal: [
            {
              labelVi: 'Thể tích & Nồng độ sau pha loãng',
              initialVal: `${abVolInitMl} mL · ${abConc.toFixed(4)} M`,
              finalVal: `${abDilution.vTotalMl.toFixed(0)} mL · ${abDilution.cDilutedM.toFixed(4)} M`,
              deltaVal: `×${abDilution.dilutionFactor.toFixed(2)} thể tích`,
              provenance: 'COMPUTED',
            },
            {
              labelVi: `pH dung dịch ${abSpecies.formula}`,
              initialVal: abDilution.initialReport.pH.toFixed(2),
              finalVal: abDilution.dilutedReport.pH.toFixed(2),
              deltaVal: `${(abDilution.dilutedReport.pH - abDilution.initialReport.pH >= 0 ? '+' : '')}${(abDilution.dilutedReport.pH - abDilution.initialReport.pH).toFixed(2)}`,
              provenance: 'COMPUTED',
            },
            {
              labelVi: 'Độ điện li α & So sánh điện li mạnh',
              initialVal: `α₀ = ${abDilution.initialReport.ionizationDegreeAlphaPct.toFixed(2)}%`,
              finalVal: `α = ${abDilution.dilutedReport.ionizationDegreeAlphaPct.toFixed(2)}%`,
              deltaVal: `Mạnh cùng C: pH = ${abDilution.strongEquivPh.toFixed(2)}`,
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: `acid_base_${abSpecies.id}`,
            headers: ['V_NaOH_mL', 'pH_chuan_do'],
            rows: titrationData.points.map((pt) => [pt.vBaseMl, Number(pt.pH.toFixed(3))]),
          },
        },
      };
    }

    if (topic.id === 'g11_nitrogen') {
      const metal = HNO3_METALS.find((m) => m.symbol === hno3MetalSym) ?? HNO3_METALS[4];
      const res = solveHno3MetalRedox(metal, hno3MassG, hno3ProdKey);
      return {
        quickEquations: [
          { label: 'Haber–Bosch NH₃', eq: 'N2 + H2 ⇌ NH3', reactants: [{ amount: 1, unit: 'mol' }, { amount: 3, unit: 'mol' }] },
          { label: 'Oxi hóa NH₃', eq: 'NH3 + O2 -> NO + H2O', reactants: [{ amount: 4, unit: 'mol' }, { amount: 5, unit: 'mol' }] },
          { label: 'Cu + HNO₃ → NO', eq: 'Cu + HNO3 -> Cu(NO3)2 + NO + H2O', reactants: [{ amount: 6.4, unit: 'g' }, { amount: 0.4, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: hno3MetalSym === 'Cu' && hno3ProdKey === 'NO'
            ? 'Cu + HNO3 -> Cu(NO3)2 + NO + H2O'
            : 'N2 + H2 ⇌ NH3',
          defaultReactants: [
            { amount: hno3MetalSym === 'Cu' && hno3ProdKey === 'NO' ? hno3MassG : 1, unit: hno3MetalSym === 'Cu' && hno3ProdKey === 'NO' ? 'g' : 'mol' },
            { amount: hno3MetalSym === 'Cu' && hno3ProdKey === 'NO' ? 0.5 : 3, unit: 'mol' },
          ],
          provenance: 'COMPUTED',
          assumptionsVi: [
            'Áp dụng bảo toàn electron: Σ n_e(nhường bởi kim loại) = Σ n_e(nhận bởi N⁺⁵ tạo sản phẩm khử chọn trước).',
            'Thể tích khí tính tại điều kiện chuẩn (25 °C, 1 bar → Vm = 24,79 L/mol).',
            'Quy trình Haber–Bosch mang tính khái niệm (phản ứng tỏa nhiệt ΔH < 0, cần áp suất cao & xúc tác Fe).',
          ],
          validationWarnings: hno3MassG <= 0 ? ['Khối lượng kim loại phải lớn hơn 0.'] : [],
          initialVsFinal: [
            {
              labelVi: `Kim loại ${metal.symbol} phản ứng`,
              initialVal: `${hno3MassG.toFixed(2)} g (${res.metalMol.toFixed(4)} mol)`,
              finalVal: `${res.saltMassGram.toFixed(2)} g muối nitrat`,
              deltaVal: `${res.electronsMol.toFixed(4)} mol e⁻`,
              provenance: 'COMPUTED',
            },
            {
              labelVi: `Khí sản phẩm (${hno3ProdKey}) tại t = ${(timeline * 100).toFixed(0)}%`,
              initialVal: '0.000 L',
              finalVal: `${(res.gasVolume25CLiter * timeline).toFixed(3)} / ${res.gasVolume25CLiter.toFixed(3)} L`,
              deltaVal: `${res.hno3ReactedMol.toFixed(3)} mol HNO₃ cần`,
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: `nitrogen_${metal.symbol}_${hno3ProdKey}`,
            headers: ['Kim_loai', 'Khoi_luong_g', 'San_pham_khu', 'Mol_e_trao_doi', 'V_khi_25C_L', 'Mol_HNO3_can'],
            rows: [[metal.symbol, hno3MassG, hno3ProdKey, Number(res.electronsMol.toFixed(4)), Number(res.gasVolume25CLiter.toFixed(4)), Number(res.hno3ReactedMol.toFixed(4))]],
          },
        },
      };
    }

    if (topic.id === 'g11_sulfur') {
      const oleum = solveOleumDilution(oleumN, oleumMassG);
      const oleumMol = oleumMassG / oleum.molarMassOleum;
      const totalH2so4Mol = oleum.h2so4EquivalentMassG / 98;
      return {
        quickEquations: [
          { label: 'Oxi hóa SO₂ → SO₃', eq: 'SO2 + O2 ⇌ SO3', reactants: [{ amount: 2, unit: 'mol' }, { amount: 1.5, unit: 'mol' }] },
          { label: 'Đốt Pyrite FeS₂', eq: 'FeS2 + O2 -> Fe2O3 + SO2', reactants: [{ amount: 120, unit: 'g' }, { amount: 3, unit: 'mol' }] },
          { label: 'Hợp nước SO₃', eq: 'SO3 + H2O -> H2SO4', reactants: [{ amount: 1, unit: 'mol' }, { amount: 1.2, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: 'SO2 + O2 ⇌ SO3',
          defaultReactants: [
            { amount: 2, unit: 'mol' },
            { amount: 1.2, unit: 'mol' },
          ],
          provenance: 'APPROXIMATE',
          assumptionsVi: [
            'Quy trình Tiếp xúc (Contact Process) trình bày theo 3 giai đoạn hóa học chuẩn: tạo SO₂ → oxi hóa xúc tác V₂O₅ tạo SO₃ → hấp thụ bằng H₂SO₄ đặc tạo oleum.',
            'Không bịa đặt thông số vận hành tháp thực tế ngoài phạm vi giáo khoa (T ≈ 450–500 °C).',
          ],
          validationWarnings: [],
          initialVsFinal: [
            {
              labelVi: `Mẫu Oleum ${oleum.oleumFormulaVi}`,
              initialVal: `${oleumMassG.toFixed(2)} g (${oleumMol.toFixed(4)} mol)`,
              finalVal: `${oleum.h2so4EquivalentMassG.toFixed(2)} g H₂SO₄ sau pha loãng`,
              deltaVal: `+${(oleum.h2so4EquivalentMassG - oleumMassG).toFixed(2)} g từ H₂O hợp nước`,
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: `sulfur_oleum_n${oleumN}`,
            headers: ['He_so_n', 'Khoi_luong_oleum_g', 'Mol_oleum', 'Tong_mol_H2SO4', 'Tong_khoi_luong_H2SO4_g'],
            rows: [[oleumN, oleumMassG, Number(oleumMol.toFixed(4)), Number(totalH2so4Mol.toFixed(4)), Number(oleum.h2so4EquivalentMassG.toFixed(3))]],
          },
        },
      };
    }

    if (topic.id === 'g11_hydrocarbon' || topic.id === 'g11_derivatives') {
      const topicModels = ORGANIC_REACTION_MODELS.filter((m) => m.topicId === topic.id);
      return {
        quickEquations: topicModels.map((m) => ({
          label: m.titleVi,
          eq: m.equationRaw,
          reactants: [
            { amount: m.defaultReactants[0], unit: 'mol' as const },
            ...(m.defaultReactants[1] > 0 ? [{ amount: m.defaultReactants[1], unit: 'mol' as const }] : []),
          ],
        })),
        level3Summary: {
          defaultEquation: activeOrganicModel.equationRaw,
          defaultReactants: [
            { amount: activeOrganicModel.defaultReactants[0], unit: 'mol' },
            ...(activeOrganicModel.defaultReactants[1] > 0
              ? [{ amount: activeOrganicModel.defaultReactants[1], unit: 'mol' as const }]
              : []),
          ],
          provenance: 'COMPUTED',
          assumptionsVi: [
            `Phản ứng đang chọn: ${activeOrganicModel.reactionClassVi} (${activeOrganicModel.conditionVi}).`,
            'Hoạt họa 2D/3D minh họa chuyển hóa nhóm chức và hình học lai hóa; không đại diện cho quỹ đạo động lực học lượng tử thực nghiệm.',
          ],
          validationWarnings: [],
          initialVsFinal: [
            {
              labelVi: 'Nhóm chức & Lai hóa (Trước → Sau)',
              initialVal: activeOrganicModel.familyLabelVi,
              finalVal: activeOrganicModel.reactionClassVi,
              deltaVal: activeOrganicModel.functionalChangeVi,
              provenance: 'REFERENCE',
            },
            {
              labelVi: 'Phân tích nhóm chức từ CTPT',
              initialVal: activeOrganicModel.equationRaw.split('->')[0]?.split('⇌')[0]?.trim() || '—',
              finalVal: describeFunctionalGroupsForEquation(activeOrganicModel.equationRaw),
              deltaVal: activeOrganicModel.conditionVi,
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: `${topic.id}_${activeOrganicModel.id}`,
            headers: ['Ho_chat', 'Phan_ung', 'Loai_phan_ung', 'Phuong_trinh', 'Dieu_kien', 'Bien_doi_nhom_chuc'],
            rows: topicModels.map((m) => [m.familyLabelVi, m.titleVi, m.reactionClassVi, m.equationRaw, m.conditionVi, m.functionalChangeVi]),
          },
        },
      };
    }

    if (topic.id === 'g11_organic_analysis') {
      const oa = solveOrganicElementalAnalysis(oaPctC, oaPctH, oaPctN, oaMolarMass);
      return {
        quickEquations: [
          { label: 'Đốt cháy Ethanol', eq: 'C2H5OH + O2 -> CO2 + H2O', reactants: [{ amount: 1, unit: 'mol' }, { amount: 4, unit: 'mol' }] },
          { label: 'Đốt cháy Aspirin', eq: 'C9H8O4 + O2 -> CO2 + H2O', reactants: [{ amount: 1, unit: 'mol' }, { amount: 10, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: `${oa.molecularFormula} + O2 -> CO2 + H2O`,
          defaultReactants: [{ amount: 1, unit: 'mol' }, { amount: 10, unit: 'mol' }],
          provenance: 'COMPUTED',
          assumptionsVi: [
            'Lượng %O tính bằng phần bù 100% − (%C + %H + %N).',
            'Độ bất bão hòa k = (2C + 2 + N − H)/2 cho biết tổng số liên kết π và số vòng.',
          ],
          validationWarnings: oaPctC + oaPctH + oaPctN > 100 ? ['Tổng phần trăm nguyên tố (%C+%H+%N) vượt quá 100%!'] : [],
          initialVsFinal: [
            {
              labelVi: 'Thành phần nguyên tố → CTPT',
              initialVal: `C:${oaPctC}% H:${oaPctH}% N:${oaPctN}%`,
              finalVal: `${oa.molecularFormula} (k = ${oa.ihdK.toFixed(1)})`,
              deltaVal: `CTĐGN: ${oa.empiricalFormula}`,
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: 'phan_tich_nguyen_to',
            headers: ['Pct_C', 'Pct_H', 'Pct_N', 'M_g_mol', 'CTDGN', 'CTPT', 'IHD_k'],
            rows: [[oaPctC, oaPctH, oaPctN, oaMolarMass, oa.empiricalFormula, oa.molecularFormula, Number(oa.ihdK.toFixed(2))]],
          },
        },
      };
    }

    if (topic.id === 'g11_spectroscopy') {
      return {
        quickEquations: [
          { label: 'Oxi hóa Acetone', eq: 'C3H6O + O2 -> CO2 + H2O', reactants: [{ amount: 1, unit: 'mol' }, { amount: 5, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: `${activeSpec.formula} + O2 -> CO2 + H2O`,
          defaultReactants: [{ amount: 1, unit: 'mol' }, { amount: 6, unit: 'mol' }],
          provenance: 'REFERENCE',
          assumptionsVi: [
            'Đường phổ IR được tái tạo toán học (đỉnh Lorentzian) quanh số sóng hấp thụ tham khảo chuẩn của nhóm chức — dùng cho minh họa giảng dạy, không phải phổ đo thực nghiệm từ máy FTIR.',
            'Các mảnh khối phổ EI–MS trình bày đỉnh [M]⁺ và mảnh cơ bản chuẩn hóa.',
          ],
          validationWarnings: [],
          initialVsFinal: [
            {
              labelVi: `Mẫu phổ ${activeSpec.nameVi}`,
              initialVal: `${activeSpec.irBands.length} dải IR đặc trưng`,
              finalVal: `[M]⁺ = m/z ${activeSpec.molarMass}`,
              deltaVal: activeSpec.formula,
              provenance: 'REFERENCE',
            },
          ],
          csvDataset: {
            filenameBase: `pho_${activeSpec.id}`,
            headers: ['So_song_cm_1', 'Do_truyen_qua_pct'],
            rows: irCurve.filter((_, i) => i % 4 === 0).map((pt) => [pt.wn, Number(pt.transmittance.toFixed(2))]),
          },
        },
      };
    }

    if (topic.id === 'g12_ester_lipid') {
      const r = solveEsterAndLipid(esterMolAcid, esterMolAlc, 4.0, 88, fatMolarMass, fatDoubleBonds);
      const eq =
        esterMode === 'esterification'
          ? 'CH3COOH + C2H5OH ⇌ CH3COOC2H5 + H2O'
          : 'CH3COOC2H5 + NaOH -> CH3COONa + C2H5OH';
      return {
        quickEquations: [
          { label: 'Este hóa', eq: 'CH3COOH + C2H5OH ⇌ CH3COOC2H5 + H2O', reactants: [{ amount: esterMolAcid, unit: 'mol' }, { amount: esterMolAlc, unit: 'mol' }] },
          { label: 'Xà phòng hóa Ethyl Acetate', eq: 'CH3COOC2H5 + NaOH -> CH3COONa + C2H5OH', reactants: [{ amount: 1, unit: 'mol' }, { amount: 1.5, unit: 'mol' }] },
          { label: 'Tristearin + NaOH', eq: 'C57H110O6 + NaOH -> C3H5(OH)3 + C18H35O2Na', reactants: [{ amount: 1, unit: 'mol' }, { amount: 3, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: eq,
          defaultReactants: [
            { amount: esterMolAcid, unit: 'mol' },
            { amount: esterMolAlc, unit: 'mol' },
          ],
          provenance: 'COMPUTED',
          assumptionsVi: [
            'Phản ứng este hóa là thuận nghịch với Kc tiêu biểu ≈ 4,0; xà phòng hóa trong kiềm dư coi là phản ứng một chiều.',
            'Lớp este trên phễu chiết nổi lên trên nước dựa theo độ tan thấp và khối lượng riêng nhỏ hơn nước.',
          ],
          validationWarnings: [],
          initialVsFinal: [
            {
              labelVi: 'Este thu được tại cân bằng',
              initialVal: `Acid: ${esterMolAcid} mol · Ancol: ${esterMolAlc} mol`,
              finalVal: `${r.esterMolFormed.toFixed(3)} mol (${r.yieldPct.toFixed(1)}%)`,
              deltaVal: `m(este) = ${r.esterMassG.toFixed(2)} g`,
              provenance: 'COMPUTED',
            },
            {
              labelVi: 'Hiđro hóa chất béo không no',
              initialVal: `${fatDoubleBonds} nối đôi C=C`,
              finalVal: `M_no = ${fatMolarMass + fatDoubleBonds * 2} g/mol`,
              deltaVal: `Chỉ số I₂ = ${r.triglycerideIodineValueGPer100G.toFixed(1)} g/100g`,
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: 'ester_lipid_level3',
            headers: ['n_Acid', 'n_Ancol', 'n_Este_CB', 'Hieu_suat_pct', 'm_Este_g', 'M_chat_beo', 'So_noi_doi'],
            rows: [[esterMolAcid, esterMolAlc, Number(r.esterMolFormed.toFixed(4)), Number(r.yieldPct.toFixed(2)), Number(r.esterMassG.toFixed(2)), fatMolarMass, fatDoubleBonds]],
          },
        },
      };
    }

    if (topic.id === 'g12_carbohydrate') {
      const proc = solveCarbohydrateProcess(starchKg, hydroYield, fermYield);
      return {
        quickEquations: [
          { label: 'Thủy phân Saccharose', eq: 'C12H22O11 + H2O -> C6H12O6 + C6H12O6', reactants: [{ amount: 1, unit: 'mol' }, { amount: 2, unit: 'mol' }] },
          { label: 'Lên men Glucose', eq: 'C6H12O6 -> C2H5OH + CO2', reactants: [{ amount: 1, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: 'C6H12O6 -> C2H5OH + CO2',
          defaultReactants: [{ amount: Number((proc.glucoseKg * 1000 / 180).toFixed(2)), unit: 'mol' }],
          provenance: 'COMPUTED',
          assumptionsVi: [
            'Mắt xích tinh bột (C₆H₁₀O₅) có M = 162 g/mol; mỗi mol mắt xích thủy phân cho 1 mol glucose (M = 180) và lên men cho 2 mol ethanol (M = 46).',
            'Liên kết glycoside α-1,4 tạo cấu trúc xoắn tinh bột, trong khi β-1,4 tạo sợi thẳng bền cellulose.',
          ],
          validationWarnings: [],
          initialVsFinal: [
            {
              labelVi: 'Chuỗi Tinh bột → Glucose → Ethanol',
              initialVal: `${starchKg.toFixed(1)} kg tinh bột`,
              finalVal: `${(proc.ethanolKg * timeline).toFixed(2)} / ${proc.ethanolKg.toFixed(2)} kg C₂H₅OH`,
              deltaVal: `Glucose: ${proc.glucoseKg.toFixed(2)} kg`,
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: 'carbohydrate_fermentation',
            headers: ['Tinh_bot_kg', 'H_thuy_phan_pct', 'H_len_men_pct', 'Glucose_kg', 'Ethanol_kg'],
            rows: [[starchKg, hydroYield, fermYield, Number(proc.glucoseKg.toFixed(3)), Number(proc.ethanolKg.toFixed(3))]],
          },
        },
      };
    }

    if (topic.id === 'g12_nitrogen_org') {
      const aa = AMINO_ACID_CATALOG.find((x) => x.id === aaId) ?? AMINO_ACID_CATALOG[0];
      const spec = computeAminoAcidSpeciationCurve(aa, aaQueryPh);
      return {
        quickEquations: [
          { label: 'Glycine + HCl', eq: 'NH2CH2COOH + HCl -> ClNH3CH2COOH', reactants: [{ amount: 1, unit: 'mol' }, { amount: 1, unit: 'mol' }] },
          { label: 'Glycine + NaOH', eq: 'NH2CH2COOH + NaOH -> NH2CH2COONa + H2O', reactants: [{ amount: 1, unit: 'mol' }, { amount: 1, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: 'NH2CH2COOH + NaOH -> NH2CH2COONa + H2O',
          defaultReactants: [{ amount: 1, unit: 'mol' }, { amount: 1, unit: 'mol' }],
          provenance: 'COMPUTED',
          assumptionsVi: [
            'Tính phần trăm dạng cation/zwitterion/anion bằng phân số Henderson–Hasselbalch theo pKa₁, pKa₂ (pKaR với Glu, Lys).',
            'Tại pH = pI, điện tích ròng trung bình bằng 0 → không dịch chuyển trong điện trường điện di.',
          ],
          validationWarnings: [],
          initialVsFinal: [
            {
              labelVi: `Trạng thái ion ${aa.symbol} (pI = ${aa.pI})`,
              initialVal: 'Môi trường pH = 0.0 (Cation)',
              finalVal: `pH = ${aaQueryPh.toFixed(1)} · q ≈ ${spec.atQueryPh.netCharge >= 0 ? '+' : ''}${spec.atQueryPh.netCharge.toFixed(2)}`,
              deltaVal: `Zwitterion: ${spec.atQueryPh.zwitterFrac.toFixed(1)}%`,
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: `amino_acid_${aa.id}`,
            headers: ['pH', 'Cation_pct', 'Zwitterion_pct', 'Anion_pct', 'Dien_tich_rong'],
            rows: spec.curve.map((pt) => [pt.pH, Number(pt.cationFrac.toFixed(2)), Number(pt.zwitterFrac.toFixed(2)), Number(pt.anionFrac.toFixed(2)), Number(pt.netCharge.toFixed(3))]),
          },
        },
      };
    }

    if (topic.id === 'g12_polymer') {
      const poly = POLYMERS_CATALOG.find((p) => p.id === polyId) ?? POLYMERS_CATALOG[0];
      const pg = solvePolymerGrowth(poly, polyFeedMol, polyDegreeN, polyYieldPct);
      return {
        quickEquations: [
          { label: 'Đốt cháy Ethylene', eq: 'C2H4 + O2 -> CO2 + H2O', reactants: [{ amount: 1, unit: 'mol' }, { amount: 4, unit: 'mol' }] },
          { label: 'Đốt cháy Styrene', eq: 'C8H8 + O2 -> CO2 + H2O', reactants: [{ amount: 1, unit: 'mol' }, { amount: 11, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: 'C2H4 + O2 -> CO2 + H2O',
          defaultReactants: [{ amount: polyFeedMol, unit: 'mol' }, { amount: polyFeedMol * 3, unit: 'mol' }],
          provenance: 'COMPUTED',
          assumptionsVi: [
            `Phản ứng ${pg.polymerTypeLabelVi}: khối lượng phân tử trung bình M_polymer ≈ n × M_mắt_xích = ${pg.polymerMolarMass.toLocaleString('vi-VN')} g/mol.`,
            'Dữ liệu trùng ngưng (Nilon-6,6 / PET) tự động tính lượng nước tách ra (2n H₂O).',
          ],
          validationWarnings: [],
          initialVsFinal: [
            {
              labelVi: `Monomer → ${poly.nameVi} (n = ${polyDegreeN})`,
              initialVal: `${polyFeedMol.toFixed(2)} mol monomer`,
              finalVal: `${pg.theoreticalPolymerMassG.toFixed(2)} g polymer (H=${polyYieldPct}%)`,
              deltaVal: pg.byproductMassG > 0 ? `+ ${pg.byproductMassG.toFixed(2)} g H₂O` : 'Cộng liên tiếp (0 sản phẩm phụ)',
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: `polymer_${poly.id}_n${polyDegreeN}`,
            headers: ['Polymer', 'Loai_phan_ung', 'He_so_n', 'Monomer_mol', 'Hieu_suat_pct', 'Khoi_luong_polymer_g', 'H2O_tach_g'],
            rows: [[poly.nameVi, pg.polymerTypeLabelVi, polyDegreeN, polyFeedMol, polyYieldPct, Number(pg.theoreticalPolymerMassG.toFixed(2)), Number(pg.byproductMassG.toFixed(2))]],
          },
        },
      };
    }

    if (topic.id === 'g12_electrochemistry') {
      const leftEl = ELECTRODE_COUPLES.find((c) => c.id === galvLeftId) ?? ELECTRODE_COUPLES[2];
      const rightEl = ELECTRODE_COUPLES.find((c) => c.id === galvRightId) ?? ELECTRODE_COUPLES[6];
      const cell = solveGalvanicCell(leftEl, rightEl, galvLeftConc, galvRightConc);
      const effectiveTimeSec = elecTimeSec * Math.max(0.05, timeline);
      const faradayLive = solveFaradayElectrolysis(elecSystem, elecSaltMol, 0.5, elecCurrentA, effectiveTimeSec);
      return {
        quickEquations: [
          { label: 'Pin Zn–Cu', eq: 'Zn + CuSO4 -> ZnSO4 + Cu', reactants: [{ amount: 1, unit: 'mol' }, { amount: 1, unit: 'mol' }] },
          { label: 'Điện phân CuSO₄', eq: 'CuSO4 + H2O -> Cu + H2SO4 + O2', reactants: [{ amount: elecSaltMol, unit: 'mol' }, { amount: 1, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: 'Zn + CuSO4 -> ZnSO4 + Cu',
          defaultReactants: [{ amount: 1, unit: 'mol' }, { amount: 1, unit: 'mol' }],
          provenance: 'COMPUTED',
          assumptionsVi: [
            'Phương trình Nernst được áp dụng tại 298,15 K với hoạt độ ion xấp xỉ nồng độ mol [Mⁿ⁺].',
            'Định luật Faraday giả thiết hiệu suất dòng điện 100%, điện cực trơ (không tan khi anode oxy hóa H₂O/Cl⁻).',
          ],
          validationWarnings: [],
          initialVsFinal: [
            {
              labelVi: `Suất điện động Pin ${cell.anode.metalSymbol}–${cell.cathode.metalSymbol}`,
              initialVal: `E° = ${cell.e0CellVolt.toFixed(3)} V (1M)`,
              finalVal: `E = ${cell.eNernstVolt.toFixed(3)} V`,
              deltaVal: `${(cell.eNernstVolt - cell.e0CellVolt >= 0 ? '+' : '')}${(cell.eNernstVolt - cell.e0CellVolt).toFixed(3)} V`,
              provenance: 'COMPUTED',
            },
            {
              labelVi: `Điện phân (${elecSystem}) tại t = ${effectiveTimeSec.toFixed(0)}s`,
              initialVal: 'm(catot) = 0.00 g',
              finalVal: `m(catot) = ${faradayLive.cathodeMassG.toFixed(3)} g`,
              deltaVal: `Khí anot: ${faradayLive.anodeGasLiter.toFixed(3)} L`,
              provenance: 'COMPUTED',
            },
          ],
          csvDataset: {
            filenameBase: `dien_hoa_${cell.anode.metalSymbol}_${cell.cathode.metalSymbol}`,
            headers: ['Anode', 'Cathode', 'E0_V', 'E_Nernst_V', 'He_dien_phan', 'I_A', 't_s', 'm_catot_g', 'V_khi_anot_L'],
            rows: [[cell.anode.metalSymbol, cell.cathode.metalSymbol, Number(cell.e0CellVolt.toFixed(3)), Number(cell.eNernstVolt.toFixed(3)), elecSystem, elecCurrentA, Number(effectiveTimeSec.toFixed(1)), Number(faradayLive.cathodeMassG.toFixed(4)), Number(faradayLive.anodeGasLiter.toFixed(4))]],
          },
        },
      };
    }

    if (topic.id === 'g12_complexes') {
      return {
        quickEquations: [
          { label: 'Kết tủa Fe(OH)₃', eq: 'FeCl3 + NH3 + H2O -> Fe(OH)3 + NH4Cl', reactants: [{ amount: 1, unit: 'mol' }, { amount: 3, unit: 'mol' }, { amount: 5, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: 'FeCl3 + NH3 + H2O -> Fe(OH)3 + NH4Cl',
          defaultReactants: [{ amount: 1, unit: 'mol' }, { amount: 3, unit: 'mol' }, { amount: 5, unit: 'mol' }],
          provenance: 'REFERENCE',
          assumptionsVi: [
            'Các phối tử và số phối trí chỉ cho phép gán cấu trúc 3D cho các phức chất bền đã được kiểm chứng từ tài liệu phối trí vô cơ chuẩn.',
            'Những cặp ion kim loại – phối tử tự khử hoặc kết tủa (VD: Cu²⁺ + CN⁻, Ag⁺ + Cl⁻, Fe³⁺ + NH₃) bị từ chối mô phỏng phức bền.',
          ],
          validationWarnings: coordCheck.supported ? [] : [coordCheck.noteVi],
          initialVsFinal: [
            {
              labelVi: 'Kiểm tra tổ hợp Phối trí',
              initialVal: `${coordMetalId.toUpperCase()} + ${coordLigandId.toUpperCase()}`,
              finalVal: coordCheck.supported ? `${coordCheck.formula} (${coordCheck.geometryVi})` : 'BỊ TỪ CHỐI / KHÔNG BỀN',
              deltaVal: coordCheck.supported ? `Lai hóa ${coordCheck.hybridization}` : 'Phản ứng phụ / Kết tủa',
              provenance: 'REFERENCE',
            },
          ],
          csvDataset: {
            filenameBase: `complex_${coordMetalId}_${coordLigandId}`,
            headers: ['Kim_loai', 'Phoi_tu', 'Hop_le', 'Cong_thuc', 'So_phoi_tri', 'Hinh_hoc', 'Lai_hoa'],
            rows: [[coordMetalId, coordLigandId, coordCheck.supported ? 'Co' : 'Khong', coordCheck.formula, coordCheck.coordNumber ?? 0, coordCheck.geometryVi, coordCheck.hybridization]],
          },
        },
      };
    }

    if (topic.id === 'g12_industrial') {
      const ind = solveIndustrialProcess(indSector, indFeedTons, indEffPct);
      return {
        quickEquations: [
          { label: 'Luyện gang Fe₂O₃ + CO', eq: 'Fe2O3 + CO -> Fe + CO2', reactants: [{ amount: 1, unit: 'mol' }, { amount: 4, unit: 'mol' }] },
          { label: 'Điện phân NaCl dung dịch', eq: 'NaCl + H2O -> NaOH + Cl2 + H2', reactants: [{ amount: 2, unit: 'mol' }, { amount: 2, unit: 'mol' }] },
        ],
        level3Summary: {
          defaultEquation: indSector === 'metallurgy' ? 'Fe2O3 + CO -> Fe + CO2' : 'NaCl + H2O -> NaOH + Cl2 + H2',
          defaultReactants: [{ amount: 2, unit: 'mol' }, { amount: 3, unit: 'mol' }],
          provenance: 'APPROXIMATE',
          assumptionsVi: [
            'Các tính toán hiệu suất công nghiệp dựa trên tỷ lệ hợp thức chuẩn và % hiệu suất giả định (không phản ánh thông số vận hành nhà máy thực tế).',
          ],
          validationWarnings: [],
          initialVsFinal: [
            {
              labelVi: `${ind.titleVi}`,
              initialVal: `${indFeedTons.toFixed(1)} tấn nguyên liệu`,
              finalVal: `${ind.headlineMetricValue} (${ind.headlineMetricLabel})`,
              deltaVal: `${ind.byproductLabel}: ${ind.byproductValue}`,
              provenance: 'APPROXIMATE',
            },
          ],
          csvDataset: {
            filenameBase: `cong_nghiep_${indSector}`,
            headers: ['Nganh', 'Nguyen_lieu_tan', 'Hieu_suat_pct', 'San_pham_chinh', 'San_pham_phu'],
            rows: [[ind.titleVi, indFeedTons, indEffPct, ind.headlineMetricValue, ind.byproductValue]],
          },
        },
      };
    }

    // Fallback for g11_organic_rxn, g12_corrosion, g12_metals
    const defaultEqMap: Record<string, string> = {
      g11_organic_rxn: 'C2H4 + Br2 -> C2H4Br2',
      g12_corrosion: 'Fe + HCl -> FeCl2 + H2',
      g12_metals: 'Fe2O3 + CO -> Fe + CO2',
    };
    const eq = defaultEqMap[topic.id] ?? 'CH4 + O2 -> CO2 + H2O';
    return {
      quickEquations: [
        { label: 'Phản ứng đại diện chuyên đề', eq, reactants: [{ amount: 1, unit: 'mol' }, { amount: 2, unit: 'mol' }] },
      ],
      level3Summary: {
        defaultEquation: eq,
        defaultReactants: [
          { amount: 1, unit: 'mol' },
          { amount: 2, unit: 'mol' },
        ],
        provenance: 'COMPUTED',
        assumptionsVi: [
          'Cân bằng tự động theo phương pháp ma trận RREF chính xác bảo toàn số nguyên tử từng nguyên tố.',
        ],
        validationWarnings: [],
        initialVsFinal: [
          {
            labelVi: `Tiến trình chuyên đề ${topic.titleVi}`,
            initialVal: 't = 0%',
            finalVal: `t = ${(timeline * 100).toFixed(0)}%`,
            deltaVal: eq,
            provenance: 'ILLUSTRATIVE',
          },
        ],
        csvDataset: {
          filenameBase: topic.id,
          headers: ['Chuyen_de', 'Timeline_pct', 'Phuong_trinh'],
          rows: [[topic.titleVi, Number((timeline * 100).toFixed(0)), eq]],
        },
      },
    };
  }, [
    topic.id,
    topic.titleVi,
    timeline,
    eqPreset,
    eqA0,
    eqB0,
    eqHasCatalyst,
    eqResult,
    abSpecies,
    abConc,
    abVolInitMl,
    abDilution,
    titrationData,
    hno3MetalSym,
    hno3MassG,
    hno3ProdKey,
    oleumN,
    oleumMassG,
    activeOrganicModel,
    oaPctC,
    oaPctH,
    oaPctN,
    oaMolarMass,
    activeSpec,
    irCurve,
    esterMode,
    esterMolAcid,
    esterMolAlc,
    fatMolarMass,
    fatDoubleBonds,
    starchKg,
    hydroYield,
    fermYield,
    aaId,
    aaQueryPh,
    polyId,
    polyFeedMol,
    polyDegreeN,
    polyYieldPct,
    galvLeftId,
    galvRightId,
    galvLeftConc,
    galvRightConc,
    elecSystem,
    elecCurrentA,
    elecTimeSec,
    elecSaltMol,
    coordMetalId,
    coordLigandId,
    coordCheck,
    indSector,
    indFeedTons,
    indEffPct,
  ]);

  const headerBar = (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 bg-[#070E1F] px-5 py-3">
      <div>
        <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-400">
          Hóa học Lớp {topic.grade} · Chuyên đề {topic.order}/9 · Level 2 Động & Level 3 Phân tích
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
          <span>Xem mô hình 3D toàn màn hình</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[#040814] text-slate-100">
      {headerBar}
      <div className="flex-1 space-y-5 p-5">
        {/* ================= GRADE 11: 01 EQUILIBRIUM (PARTICLES + ICE + CATALYST KINETICS) ================= */}
        {topic.id === 'g11_equilibrium' && (() => {
          const pts = eqResult.kineticPoints;
          const kEff = 0.52 * Math.exp(Math.max(-2, Math.min(2.2, (eqTempK - 298.15) / 180))) * (eqHasCatalyst ? 2.4 : 1.0);
          const f = 1 - Math.exp(-kEff * (timeline * 10));
          const instA = eqResult.initial[0] + eqResult.change[0] * f;
          const instC = eqResult.initial[2] + eqResult.change[2] * f;
          const totalAC = Math.max(1e-6, instA + instC);
          const reactantFrac = instA / totalAC;
          const activeHoverPt = eqHoverIdx !== null ? pts[Math.min(pts.length - 1, Math.max(0, eqHoverIdx))] : null;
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
                      onSync3dContext?.({ presetKey: EQUILIBRIUM_PRESET_3D_MAP[p.id] ?? 'nh3', label: p.labelVi });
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
                      <input type="number" step={0.1} min={0} max={10} value={eqA0} onChange={(e) => setEqA0(Math.max(0, Number(e.target.value) || 0))} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">[{eqPreset.speciesNames[1]}]₀ (M)</span>
                      <input type="number" step={0.1} min={0} max={10} value={eqB0} onChange={(e) => setEqB0(Math.max(0, Number(e.target.value) || 0))} className="w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-2.5 py-1.5 font-mono text-cyan-100" />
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

                  <label className="flex items-center justify-between rounded-lg border border-cyan-500/25 bg-[#040814] px-3 py-2 text-xs">
                    <span className="text-cyan-200 font-medium">Bật Chất Xúc Tác (Hạ Ea)</span>
                    <input
                      type="checkbox"
                      checked={eqHasCatalyst}
                      onChange={(e) => setEqHasCatalyst(e.target.checked)}
                      className="h-4 w-4 accent-emerald-400"
                    />
                  </label>
                </div>

                <div className="space-y-4 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                    <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5 text-[11px]">
                      <button type="button" onClick={() => setEqChartMode('conc')} className={`rounded px-2.5 py-1 ${eqChartMode === 'conc' ? 'bg-cyan-400 text-[#040814] font-semibold' : 'text-slate-300'}`}>
                        Nồng độ C(t)
                      </button>
                      <button type="button" onClick={() => setEqChartMode('rate')} className={`rounded px-2.5 py-1 ${eqChartMode === 'rate' ? 'bg-cyan-400 text-[#040814] font-semibold' : 'text-slate-300'}`}>
                        Tốc độ v_t, v_n(t)
                      </button>
                    </div>
                    <span className="text-emerald-300 tabular-nums">Kc = {eqResult.kcEffective.toPrecision(3)} · α = {eqResult.conversionA.toFixed(1)}%</span>
                  </div>

                  <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
                    <svg
                      viewBox="0 0 460 155"
                      className="w-full h-40 cursor-crosshair"
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const rel = Math.max(0, Math.min(1, (e.clientX - rect.left - rect.width * 0.08) / (rect.width * 0.88)));
                        setEqHoverIdx(Math.round(rel * (pts.length - 1)));
                      }}
                      onMouseLeave={() => setEqHoverIdx(null)}
                    >
                      <line x1="36" y1="15" x2="36" y2="132" stroke="#1E3A5F" strokeWidth="1" />
                      <line x1="36" y1="132" x2="446" y2="132" stroke="#1E3A5F" strokeWidth="1" />
                      {(() => {
                        const maxVal = eqChartMode === 'conc'
                          ? Math.max(1, ...pts.flatMap((pt) => [pt.a, pt.b, pt.c]))
                          : Math.max(0.5, ...pts.flatMap((pt) => [pt.vForward, pt.vReverse]));
                        const mapX = (t: number) => 36 + (t / 10) * 405;
                        const mapY = (v: number) => 132 - (v / maxVal) * 110;
                        const pathOf = (pick: (p: typeof pts[0]) => number) =>
                          pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${mapX(p.t).toFixed(1)},${mapY(pick(p)).toFixed(1)}`).join(' ');
                        const curX = activeHoverPt ? mapX(activeHoverPt.t) : mapX(timeline * 10);
                        return eqChartMode === 'conc' ? (
                          <>
                            <path d={pathOf((p) => p.a)} fill="none" stroke="#22D3EE" strokeWidth="2.2" />
                            {eqPreset.speciesNames[1] && (
                              <path d={pathOf((p) => p.b)} fill="none" stroke="#A78BFA" strokeWidth="2" strokeDasharray="4 3" />
                            )}
                            <path d={pathOf((p) => p.c)} fill="none" stroke="#34D399" strokeWidth="2.4" />
                            <line x1={curX} y1="15" x2={curX} y2="132" stroke="#FACC15" strokeWidth="1.5" strokeDasharray="3 3" />
                            <text x="42" y="25" fill="#22D3EE" fontSize="10" fontFamily="monospace">
                              — {eqPreset.speciesNames[0]} ({(activeHoverPt ? activeHoverPt.a : instA).toFixed(2)}M)
                            </text>
                            <text x="190" y="25" fill="#34D399" fontSize="10" fontFamily="monospace">
                              — {eqPreset.speciesNames[2]} ({(activeHoverPt ? activeHoverPt.c : instC).toFixed(2)}M)
                            </text>
                            <text x="180" y="148" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                              t = {(activeHoverPt ? activeHoverPt.t : timeline * 10).toFixed(1)} · Q = {(activeHoverPt?.qInstant ?? 0).toPrecision(2)}
                            </text>
                          </>
                        ) : (
                          <>
                            <path d={pathOf((p) => p.vForward)} fill="none" stroke="#F59E0B" strokeWidth="2.2" />
                            <path d={pathOf((p) => p.vReverse)} fill="none" stroke="#38BDF8" strokeWidth="2.2" />
                            <line x1={curX} y1="15" x2={curX} y2="132" stroke="#FACC15" strokeWidth="1.5" strokeDasharray="3 3" />
                            <text x="42" y="25" fill="#F59E0B" fontSize="10" fontFamily="monospace">
                              — v_thuận ({(activeHoverPt?.vForward ?? pts[0].vForward).toFixed(2)})
                            </text>
                            <text x="200" y="25" fill="#38BDF8" fontSize="10" fontFamily="monospace">
                              — v_nghịch ({(activeHoverPt?.vReverse ?? pts[0].vReverse).toFixed(2)})
                            </text>
                            <text x="145" y="148" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                              Khi v_thuận = v_nghịch → Hệ đạt cân bằng động (Kc bảo toàn)
                            </text>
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
                    <p className="text-emerald-300">{eqResult.catalystNoteVi}</p>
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

                {/* Static & Dilutable Species pH Meter */}
                <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-mono">
                    <span className="text-slate-400 flex items-center gap-1"><Gauge className="h-3.5 w-3.5 text-cyan-400" /> MÁY ĐO pH & PHA LOÃNG</span>
                    <span className="text-lg font-bold tabular-nums text-cyan-300">pH {abResult.pH.toFixed(2)}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {ACID_BASE_SPECIES.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => {
                          setAbSpeciesId(sp.id);
                          onSync3dContext?.({ presetKey: sp.id === 'ch3cooh' ? 'acetic_acid' : sp.id === 'nh3' ? 'nh3' : 'water', label: sp.formula });
                        }}
                        className={`rounded border px-1.5 py-1 font-mono text-[11px] ${
                          abSpeciesId === sp.id ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-cyan-500/20 text-slate-300'
                        }`}
                      >
                        {sp.formula}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">C₀ = {abConc.toFixed(3)} M</span>
                    <input type="range" min={0.005} max={0.5} step={0.005} value={abConc} onChange={(e) => setAbConc(Number(e.target.value))} className="flex-1 accent-cyan-400" />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <label className="space-y-0.5">
                      <span className="text-slate-400">V_đầu = {abVolInitMl} mL</span>
                      <input type="range" min={10} max={200} step={5} value={abVolInitMl} onChange={(e) => setAbVolInitMl(Number(e.target.value))} className="w-full accent-cyan-400" />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-slate-400">+ H₂O = {abWaterAddedMl} mL</span>
                      <input type="range" min={0} max={400} step={10} value={abWaterAddedMl} onChange={(e) => setAbWaterAddedMl(Number(e.target.value))} className="w-full accent-sky-400" />
                    </label>
                  </div>
                  <div className="font-mono text-[10.5px] text-emerald-300">
                    Sau pha loãng ({abDilution.vTotalMl.toFixed(0)} mL): C = {abDilution.cDilutedM.toFixed(4)} M · Điện li mạnh cùng C: pH = {abDilution.strongEquivPh.toFixed(2)}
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
                  {abDilution.assumptionsVi.map((a, i) => <p key={`as_${i}`} className="text-cyan-200/90">• {a}</p>)}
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

        {/* ================= GRADE 11: 05 HYDROCARBON & 06 DERIVATIVES + REACTION SELECTOR ================= */}
        {(topic.id === 'g11_hydrocarbon' || topic.id === 'g11_derivatives') && (() => {
          const topicModels = ORGANIC_REACTION_MODELS.filter((m) => m.topicId === topic.id);
          return (
            <div className="space-y-4">
              <OrganicTestTubeBench
                activeTest={organicBenchTest}
                onSelectTest={setOrganicBenchTest}
                timeline={timeline}
              />

              {/* Interactive Organic Transformation Selector syncing 3D + Level 3 */}
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-cyan-300">
                    CHUYỂN HÓA ĐỘNG {topic.id === 'g11_hydrocarbon' ? 'HIĐROCACBON' : 'DẪN XUẤT CHỨA OXI'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpen3dPreset(activeOrganicModel.presetKey, activeOrganicModel.titleVi)}
                    className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 font-mono text-[11px] text-cyan-200 hover:bg-cyan-400 hover:text-[#040814]"
                  >
                    Mở chất 3D ({activeOrganicModel.familyLabelVi}) →
                  </button>
                </div>
                <div className="grid gap-2 md:grid-cols-4">
                  {topicModels.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedOrgModelId(m.id);
                        onSync3dContext?.({ presetKey: m.presetKey, label: m.titleVi });
                      }}
                      className={`rounded-lg border p-2.5 text-left transition-colors ${
                        activeOrganicModel.id === m.id
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-50'
                          : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-cyan-400/50'
                      }`}
                    >
                      <div className="font-mono text-[10px] text-cyan-300">{m.familyLabelVi}</div>
                      <div className="mt-0.5 font-semibold">{m.titleVi}</div>
                      <div className="mt-1 font-mono text-[10.5px] text-emerald-300">{m.reactionClassVi}</div>
                    </button>
                  ))}
                </div>
                <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-3 space-y-1">
                  <div className="font-mono text-cyan-200">{activeOrganicModel.equationRaw} · Điều kiện: {activeOrganicModel.conditionVi}</div>
                  <div className="text-slate-300">Biến đổi nhóm chức / lai hóa: <span className="text-emerald-300">{activeOrganicModel.functionalChangeVi}</span></div>
                  <div className="text-[11px] text-slate-400">
                    Lưu ý khoa học: Hoạt họa minh họa sự thay đổi cấu trúc & nhóm chức theo tiến độ phản ứng — không đại diện quỹ đạo động lực học lượng tử thực nghiệm.
                  </div>
                </div>
              </div>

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
          );
        })()}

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
              <div className="flex items-start gap-2 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs text-slate-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                <div>
                  <strong className="text-cyan-300">Phân giải & Nguồn gốc dữ liệu [REFERENCE / ILLUSTRATIVE]:</strong> {activeSpec.keyFeatureVi}{' '}
                  Đường phổ IR được tái tạo từ các dải số sóng hấp thụ tham khảo chuẩn của nhóm chức; các peak EI–MS dựa trên mảnh phân tử chuẩn hóa.
                </div>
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
              <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 lg:col-span-6 text-xs text-slate-200">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-cyan-300">CHẾ ĐỘ PHẢN ỨNG & ĐỊNH LƯỢNG</span>
                  <div className="inline-flex rounded border border-cyan-500/25 bg-[#040814] p-0.5 font-mono text-[11px]">
                    <button type="button" onClick={() => setEsterMode('esterification')} className={`rounded px-2 py-0.5 ${esterMode === 'esterification' ? 'bg-cyan-400 text-[#040814] font-semibold' : 'text-slate-300'}`}>Este hóa</button>
                    <button type="button" onClick={() => setEsterMode('saponification')} className={`rounded px-2 py-0.5 ${esterMode === 'saponification' ? 'bg-cyan-400 text-[#040814] font-semibold' : 'text-slate-300'}`}>Xà phòng hóa</button>
                  </div>
                </div>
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
          const poly = POLYMERS_CATALOG.find((p) => p.id === polyId) ?? POLYMERS_CATALOG[0];
          const pg = solvePolymerGrowth(poly, polyFeedMol, polyDegreeN, polyYieldPct);
          const buna = solveCopolymerBunaS(bunaMassG, bunaBr2Mol);
          const linkedCount = Math.max(1, Math.min(8, Math.round(1 + timeline * 7)));
          return (
            <div className="space-y-4">
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                  <span className="font-semibold text-cyan-300">MÔ PHỎNG MẮT XÍCH & MỨC ĐỘ TRÙNG HỢP (n = {polyDegreeN})</span>
                  <span className="text-emerald-300">{pg.polymerTypeLabelVi} · M_poly ≈ {pg.polymerMolarMass.toLocaleString('vi-VN')} g/mol</span>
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

                <div className="grid gap-3 md:grid-cols-3">
                  <label className="space-y-1">
                    <span className="text-slate-400">Hệ số trùng hợp n = {polyDegreeN}</span>
                    <input type="range" min={10} max={1000} step={10} value={polyDegreeN} onChange={(e) => setPolyDegreeN(Number(e.target.value))} className="w-full accent-cyan-400" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Lượng monomer (mol)</span>
                    <input type="number" step={0.2} min={0.1} value={polyFeedMol} onChange={(e) => setPolyFeedMol(Math.max(0.1, Number(e.target.value) || 0.1))} className="w-full rounded border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Hiệu suất (%)</span>
                    <input type="number" min={10} max={100} value={polyYieldPct} onChange={(e) => setPolyYieldPct(Math.min(100, Math.max(10, Number(e.target.value) || 90)))} className="w-full rounded border border-cyan-500/30 bg-[#040814] px-2 py-1 font-mono text-cyan-100" />
                  </label>
                </div>

                <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2.5 font-mono text-[11px] space-y-1">
                  <div className="text-cyan-200">{pg.reactionEquationVi}</div>
                  <div className="text-emerald-300">
                    Mắt xích: {pg.repeatingFormulaVi} · Khối lượng polymer lý thuyết/thực tế: {pg.theoreticalPolymerMassG.toFixed(2)} g
                    {pg.byproductMassG > 0 ? ` · Nước tách: ${pg.byproductMassG.toFixed(2)} g` : ''}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {POLYMERS_CATALOG.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPolyId(p.id);
                      onSync3dContext?.({ presetKey: p.id === 'ps' ? 'styrene' : 'ethene', label: p.nameVi });
                    }}
                    className={`rounded-xl border p-3.5 text-left text-xs transition-colors ${
                      polyId === p.id ? 'border-cyan-400 bg-cyan-500/15' : 'border-cyan-500/20 bg-[#0A1224] hover:border-cyan-400/50'
                    }`}
                  >
                    <div className="font-semibold text-cyan-50">{p.nameVi}</div>
                    <div className="mt-1 font-mono text-[11px] text-cyan-300">{p.synthesisType} · M = {p.unitMass}</div>
                    <div className="mt-1 font-mono text-[11px] text-slate-400">Monomer: {p.monomerVi}</div>
                    <p className="mt-1.5 text-slate-300">{p.structureFeatureVi}</p>
                  </button>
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

        {/* ================= GRADE 12: 08 COORDINATION COMPLEXES (VALIDATED MATRIX + d-SPLITTING) ================= */}
        {topic.id === 'g12_complexes' && (() => {
          const activeC = COORDINATION_COMPLEXES.find((c) => c.id === complexId) ?? COORDINATION_COMPLEXES[0];
          return (
            <div className="space-y-4">
              <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-xs space-y-3">
                <div className="font-mono font-semibold text-cyan-300">
                  BỘ KIỂM CHỨNG TỔ HỢP ION KIM LOẠI TRUNG TÂM + PHỐI TỬ [REFERENCE]
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <span className="text-slate-400">1. Ion kim loại trung tâm</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CENTRAL_METALS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setCoordMetalId(m.id);
                            const v = validateCoordinationCombination(m.id, coordLigandId);
                            if (v.supported) onSync3dContext?.({ presetKey: v.presetKey, label: v.formula });
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 font-mono text-left ${
                            coordMetalId === m.id ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100' : 'border-cyan-500/20 bg-[#040814] text-slate-300'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-slate-400">2. Phối tử (Ligand)</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {LIGAND_OPTIONS.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => {
                            setCoordLigandId(l.id);
                            const v = validateCoordinationCombination(coordMetalId, l.id);
                            if (v.supported) onSync3dContext?.({ presetKey: v.presetKey, label: v.formula });
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 font-mono text-left ${
                            coordLigandId === l.id ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100' : 'border-cyan-500/20 bg-[#040814] text-slate-300'
                          }`}
                        >
                          <div>{l.label}</div>
                          <div className="text-[9.5px] text-slate-400">{l.fieldStrengthVi}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {coordCheck.supported ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/10 p-3">
                    <div>
                      <div className="font-mono text-sm font-bold text-emerald-300">
                        {coordCheck.formula} · {coordCheck.geometryVi} · {coordCheck.hybridization}
                      </div>
                      <p className="text-slate-200 mt-0.5">{coordCheck.noteVi}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpen3dPreset(coordCheck.presetKey, coordCheck.formula)}
                      className="rounded-lg bg-cyan-400 px-3 py-1.5 font-semibold text-[#040814] hover:bg-cyan-300"
                    >
                      Xem 3D phức chất →
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-400/45 bg-rose-500/10 p-3 text-rose-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                    <div>
                      <div className="font-semibold">{coordCheck.formula}</div>
                      <p className="mt-0.5 text-rose-100">{coordCheck.noteVi}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="grid grid-cols-2 gap-2.5 lg:col-span-6">
                  {COORDINATION_COMPLEXES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setComplexId(c.id);
                        onSync3dContext?.({ presetKey: c.presetKey, label: c.formula });
                      }}
                      className={`rounded-xl border p-3 text-left text-xs ${complexId === c.id ? 'border-cyan-400 bg-cyan-500/15 text-cyan-50' : 'border-cyan-500/20 bg-[#0A1224] text-slate-300'}`}
                    >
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
            </div>
          );
        })()}

        {/* ================= GRADE 12: 09 INDUSTRIAL CHEMISTRY (FLOW RIG) ================= */}
        {topic.id === 'g12_industrial' && (() => {
          const ind = solveIndustrialProcess(indSector, indFeedTons, indEffPct);
          return (
            <div className="space-y-4">
              <div className="flex items-start gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  [APPROXIMATE] Dây chuyền minh họa quan hệ định lượng giữa nguyên liệu đầu vào, phản ứng chính và hiệu suất giả định — không phải thông số vận hành nhà máy thực tế.
                </span>
              </div>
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

        {/* ================= SHARED LEVEL 3 SCIENTIFIC ANALYSIS PANEL ================= */}
        <SharedLevel3Panel
          topicId={topic.id}
          topicTitleVi={topic.titleVi}
          report={level3Summary}
          quickEquations={quickEquations}
        />
      </div>
    </div>
  );
}
