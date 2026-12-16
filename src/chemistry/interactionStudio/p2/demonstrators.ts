import { getElementByAtomicNumber, getElementBySymbol } from '../../elements.ts';
import { VERIFIED_MOLECULE_PRESETS } from '../../presets.ts';
import type { ReactionChamberDatabase } from '../../reactionChamber/types.ts';
import type { HydratedExperimentRecord } from '../types.ts';
import {
  ANALYTICAL_COULOMB_ADAPTER,
  evaluateAdapterIntoScientificState,
  KEYFRAME_HYDROGEN_BOND_ADAPTER,
  KEYFRAME_ION_HYDRATION_ADAPTER,
  KEYFRAME_REACTION_TIMELINE_ADAPTER,
  STATIC_MODEL_ADAPTER,
} from './modelAdapters.ts';
import type {
  IonicSceneObject,
  LabAtomNode,
  LabBondEdge,
  LabSceneObject,
  LabScientificState,
  LabTimelineStage,
  MolecularSceneObject,
  P2DemonstratorId,
  PhysicalSceneObject,
} from './types.ts';

export interface P2DemonstratorMeta {
  id: P2DemonstratorId;
  code: string;
  title: string;
  subtitle: string;
  linkedP1ExperimentId: string | null;
  adapterKindLabel: string;
  isAnalytical: boolean;
  summary: string;
}

export const P2_DEMONSTRATORS: P2DemonstratorMeta[] = [
  {
    id: 'DEMO_A_MOLECULAR',
    code: 'DEMO A',
    title: 'Molecular Manipulation & Inspection',
    subtitle: 'Ethanol (C₂H₅OH) & Water (H₂O) from ChemLab Verified Presets',
    linkedP1ExperimentId: null,
    adapterKindLabel: 'STATIC_MODEL_ADAPTER',
    isAnalytical: false,
    summary: 'Load verified 3D molecular structures, select atoms/bonds, switch display modes, rotate/translate, and measure distances/angles.',
  },
  {
    id: 'DEMO_B_HBOND',
    code: 'DEMO B',
    title: 'Hydrogen-Bonding Concept',
    subtitle: 'Linked to P1 P-001 · Donor–Acceptor Orientation & Conceptual Transition',
    linkedP1ExperimentId: 'P-001',
    adapterKindLabel: 'KEYFRAME_MODEL_ADAPTER (Conceptual)',
    isAnalytical: false,
    summary: 'Pairs two verified H₂O molecules with qualitative δ+/δ− polarity markers, donor/acceptor labels, and keyframe approach.',
  },
  {
    id: 'DEMO_C_ION_HYDRATION',
    code: 'DEMO C',
    title: 'Ion Hydration Concept',
    subtitle: 'Linked to P1 P-002 / C-004 · Na⁺ Cation & Oriented Water Dipole Shell',
    linkedP1ExperimentId: 'P-002',
    adapterKindLabel: 'KEYFRAME_MODEL_ADAPTER (Conceptual)',
    isAnalytical: false,
    summary: 'Displays a Na⁺ ion with formal charge +1 and conceptual water dipole hydration shell assembly.',
  },
  {
    id: 'DEMO_D_REACTION_TIMELINE',
    code: 'DEMO D',
    title: 'Chemical Reaction Timeline',
    subtitle: 'Linked to P1 C-002 (Ag⁺ + Cl⁻ → AgCl↓) & ReactionChamber rxn_03_precipitation',
    linkedP1ExperimentId: 'C-002',
    adapterKindLabel: 'KEYFRAME_MODEL_ADAPTER (Conceptual)',
    isAnalytical: false,
    summary: 'Synchronizes balanced ReactionChamber stoichiometry, stage progression, and macroscopic AgCl precipitate vessel appearance.',
  },
  {
    id: 'DEMO_E_COULOMB_PHYSICAL',
    code: 'DEMO E',
    title: 'Physical Electrostatic Interaction',
    subtitle: 'Linked to P1 P-004 · Movable Charged Spheres with Analytical Coulomb Solver',
    linkedP1ExperimentId: 'P-004',
    adapterKindLabel: 'ANALYTICAL_MODEL_ADAPTER (SI Computed)',
    isAnalytical: true,
    summary: 'Drag charged particles or adjust q₁, q₂, and ε_r to compute real SI Coulomb force F, electric field E, and potential energy U.',
  },
];

export function presetToMolecularObject(params: {
  objectId: string;
  presetId: string;
  nameOverride?: string;
  position: [number, number, number];
  rotationEuler?: [number, number, number];
  editableTransform?: 'none' | 'position' | 'position_and_rotation';
  molecularCharge?: number;
  partialChargeMap?: Record<string, number>;
  donorAcceptorFn?: (el: string, idx: number) => LabAtomNode['donorAcceptorRole'];
  dipoleVector?: [number, number, number];
}): MolecularSceneObject | null {
  const preset = VERIFIED_MOLECULE_PRESETS.find((m) => m.id === params.presetId);
  if (!preset) return null;

  const atoms: LabAtomNode[] = preset.atoms.map((a) => ({
    id: a.id,
    element: a.element,
    atomicNumber: a.atomicNumber,
    localPosition: [a.x, a.y, a.z],
    formalCharge: 0,
    partialCharge: params.partialChargeMap ? params.partialChargeMap[a.element] ?? null : null,
    label: a.label ?? `${a.element}${a.id + 1}`,
    donorAcceptorRole: params.donorAcceptorFn ? params.donorAcceptorFn(a.element, a.id) : 'none',
  }));

  const bonds: LabBondEdge[] = preset.bonds.map((b) => ({
    id: `${params.objectId}_bond_${b.id}`,
    molecularObjectId: params.objectId,
    atomA: b.a,
    atomB: b.b,
    order: b.order,
    aromatic: b.aromatic,
    modelProvidedChange: false,
  }));

  return {
    id: params.objectId,
    kind: 'molecular',
    name: params.nameOverride ?? `${preset.nameEn} (${preset.formula})`,
    position: params.position,
    rotationEuler: params.rotationEuler ?? [0, 0, 0],
    scale: 1,
    layerDepthZ: params.position[2],
    visible: true,
    protectedScientific: true,
    editableTransform: params.editableTransform ?? 'position_and_rotation',
    sourceProvenance: `ChemLab Preset: ${preset.id}${preset.pubchemCid ? ` · PubChem CID ${preset.pubchemCid}` : ''}`,
    formula: preset.formula,
    canonicalRefId: preset.id,
    presetId: preset.id,
    molecularCharge: params.molecularCharge ?? 0,
    atoms,
    bonds,
    has3DCoordinates: true,
    partialChargesAvailable: Boolean(params.partialChargeMap),
    dipoleAvailable: Boolean(params.dipoleVector),
    dipoleVector: params.dipoleVector,
  };
}

function reactionChamberCompoundToMolecularObject(params: {
  objectId: string;
  compoundId: string;
  db: ReactionChamberDatabase | null;
  position: [number, number, number];
  visible?: boolean;
}): MolecularSceneObject | null {
  if (!params.db) return null;
  const cmp = params.db.compounds.find((c) => c.id === params.compoundId);
  if (!cmp) return null;
  const struct = params.db.structures.find((s) => s.compound_id === cmp.id);
  const coordRecord =
    struct?.coordinate_records.find((r) => r.available && r.dimension === '3D') ??
    struct?.coordinate_records.find((r) => r.available);

  if (!struct || !coordRecord || coordRecord.coordinates.length === 0) {
    // fallback if preset exists by local_preset_id, pubchem_cid, or formula
    const byPreset = VERIFIED_MOLECULE_PRESETS.find(
      (p) =>
        (cmp.identifiers.local_preset_id && p.id === cmp.identifiers.local_preset_id) ||
        p.formula.toLowerCase() === cmp.chemical_formula.toLowerCase() ||
        (cmp.identifiers.pubchem_cid !== undefined && p.pubchemCid === cmp.identifiers.pubchem_cid)
    );
    if (byPreset) {
      return presetToMolecularObject({
        objectId: params.objectId,
        presetId: byPreset.id,
        nameOverride: `${cmp.canonical_name} (${cmp.chemical_formula})`,
        position: params.position,
      });
    }
    return null;
  }

  const coords = coordRecord.coordinates;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const c of coords) {
    cx += c.x;
    cy += c.y;
    cz += c.z ?? 0;
  }
  cx /= coords.length;
  cy /= coords.length;
  cz /= coords.length;

  const atomInfoByIdx = new Map(struct.atom_information.map((a) => [a.atom_index, a]));
  const atoms: LabAtomNode[] = coords.map((c, idx) => {
    const info = atomInfoByIdx.get(c.atom_index);
    const el = getElementBySymbol(info?.element ?? 'C');
    return {
      id: c.atom_index ?? idx,
      element: el.symbol,
      atomicNumber: info?.atomic_number ?? el.atomicNumber,
      localPosition: [
        Number((c.x - cx).toFixed(4)),
        Number((c.y - cy).toFixed(4)),
        Number(((c.z ?? 0) - cz).toFixed(4)),
      ],
      formalCharge: info?.formal_charge ?? 0,
      partialCharge: null,
      label: info?.label ?? `${el.symbol}${idx + 1}`,
      donorAcceptorRole: 'none',
    };
  });

  const bonds: LabBondEdge[] = struct.bond_information.map((b, idx) => ({
    id: `${params.objectId}_rcb_${idx}`,
    molecularObjectId: params.objectId,
    atomA: b.atom_a,
    atomB: b.atom_b,
    order: b.bond_order,
    aromatic: b.is_aromatic,
    modelProvidedChange: false,
  }));

  return {
    id: params.objectId,
    kind: 'molecular',
    name: `${cmp.canonical_name} (${cmp.chemical_formula})`,
    position: params.position,
    rotationEuler: [0, 0, 0],
    scale: 1,
    layerDepthZ: params.position[2],
    visible: params.visible ?? true,
    protectedScientific: true,
    editableTransform: 'position_and_rotation',
    sourceProvenance: `ReactionChamber DB: ${cmp.id}`,
    formula: cmp.chemical_formula,
    canonicalRefId: cmp.id,
    presetId: cmp.identifiers.local_preset_id ?? null,
    molecularCharge: cmp.molecular_charge,
    atoms,
    bonds,
    has3DCoordinates: coordRecord.dimension === '3D',
    partialChargesAvailable: false,
    dipoleAvailable: false,
  };
}

function buildBenchSurfaceObject(id = 'phys_bench_surface', label = '2.5D Laboratory Optical Bench'): PhysicalSceneObject {
  return {
    id,
    kind: 'physical',
    name: label,
    position: [0, -1.55, 0],
    rotationEuler: [0, 0, 0],
    scale: 1,
    layerDepthZ: 0,
    visible: true,
    protectedScientific: true,
    editableTransform: 'none',
    sourceProvenance: 'P2 Laboratory Stage Substrate',
    physicalShape: 'surface_plate',
    phaseOrMedium: 'Solid Bench Reference Plane',
    colorHex: '#0F1B33',
    dimensions: [11, 0.14, 7.5],
    note: 'Calibrated reference bench (1 scene unit = 1 Å in molecular mode, 0.10 m in physical mode).',
  };
}

function makeStandardSixStages(opts: {
  experimentTitle: string;
  evidenceSource: string;
  isConceptual: boolean;
  validationStatus: 'PASSED' | 'WARNING' | 'FAILED';
  participatingIds: string[];
  customSummaries?: Partial<Record<number, string>>;
}): LabTimelineStage[] {
  const labels = [
    ['INITIAL STATE', 'Initial Setup & Species Baseline'],
    ['PREPARATION', 'Spatial Framing & Layer Alignment'],
    ['INTERACTION', 'Primary Interaction Regime'],
    ['TRANSFORMATION', 'Coupled Response / State Transition'],
    ['FINAL STATE', 'Equilibrium / Final Configuration'],
    ['OBSERVATION', 'Inspection & Verification Checkpoint'],
  ];
  return labels.map(([label, title], idx) => ({
    stageId: `stage_${idx + 1}`,
    order: idx + 1,
    label,
    title,
    startProgress: Number((idx / 6).toFixed(4)),
    endProgress: Number(((idx + 1) / 6).toFixed(4)),
    scientificExplanation:
      opts.customSummaries?.[idx] ??
      `${opts.experimentTitle} — ${title.toLowerCase()} stage driven by structured P1/P2 state definitions.`,
    evidenceSource: opts.evidenceSource,
    validationStatus: opts.validationStatus,
    isConceptualTransition: opts.isConceptual,
    participatingIds: opts.participatingIds,
    eventMarkerLabel: idx === 0 ? 'Init' : idx === 2 ? 'Interact' : idx === 4 ? 'Final' : undefined,
  }));
}

export function buildDemonstratorInitialBundle(
  demoId: P2DemonstratorId,
  reactionChamberDb: ReactionChamberDatabase | null
): { scientific: LabScientificState; stages: LabTimelineStage[] } {
  if (demoId === 'DEMO_A_MOLECULAR') {
    const ethanol = presetToMolecularObject({
      objectId: 'mol_ethanol',
      presetId: 'c2h5oh',
      position: [-1.45, 0.4, 0],
      dipoleVector: [0.35, 0.65, 0.1],
    })!;
    const water = presetToMolecularObject({
      objectId: 'mol_water',
      presetId: 'water',
      position: [2.15, 0.4, 0.4],
      partialChargeMap: { O: -0.834, H: 0.417 },
      dipoleVector: [0, 1, 0],
    })!;
    const bench = buildBenchSurfaceObject();

    const objects: Record<string, LabSceneObject> = {
      [bench.id]: bench,
      [ethanol.id]: ethanol,
      [water.id]: water,
    };
    const objectOrder = [bench.id, ethanol.id, water.id];
    const scientific: LabScientificState = {
      stateVersion: 'p2-1.0.0',
      experimentId: 'DEMO_A_MOLECULAR',
      experimentTitle: 'Demo A · Molecular Manipulation & Structural Inspection',
      modelType: 'Conceptual',
      adapterId: STATIC_MODEL_ADAPTER.adapterId,
      adapterKind: STATIC_MODEL_ADAPTER.adapterKind,
      accuracyLevel: STATIC_MODEL_ADAPTER.accuracyLevel,
      validationStatus: STATIC_MODEL_ADAPTER.validationStatus,
      timeDependent: false,
      limitations: STATIC_MODEL_ADAPTER.knownLimitations,
      objects,
      objectOrder,
      interactionLinks: [],
      fieldOverlay: {
        available: false,
        source: 'NONE',
        summary: 'Static structural inspection mode; no external force field active.',
        vectors: [],
        potentialEnergyJ: null,
        forceMagnitudeN: null,
      },
      macroscopicState: {
        vesselVisible: false,
        solutionColorHex: '#38BDF8',
        solutionOpacity: 0.18,
        precipitateVisible: false,
        precipitateColorHex: '#E2E8F0',
        precipitateFraction: 0,
        gasBubblesVisible: false,
        gasBubbleRate: 0,
        temperatureK: 298.15,
        phaseSummary: 'Isolated 3D Molecular Presets (Gas/Reference Geometry)',
        caption: 'Reference geometries loaded directly from ChemLab VERIFIED_MOLECULE_PRESETS.',
      },
      parameters: {},
      calculatedVariables: [],
      activeEquationText: 'Static equilibrium bond connectivity (Angstrom reference scale).',
      bondChangesProvenanceNote: 'No bond breaking or formation is simulated in static inspection mode.',
    };
    const hydrated = evaluateAdapterIntoScientificState(scientific, 0, 0, 'stage_1');
    return {
      scientific: hydrated,
      stages: makeStandardSixStages({
        experimentTitle: scientific.experimentTitle,
        evidenceSource: 'ChemLab VERIFIED_MOLECULE_PRESETS (c2h5oh, water)',
        isConceptual: false,
        validationStatus: 'PASSED',
        participatingIds: [ethanol.id, water.id],
      }),
    };
  }

  if (demoId === 'DEMO_B_HBOND') {
    const donor = presetToMolecularObject({
      objectId: 'mol_h2o_donor',
      presetId: 'water',
      nameOverride: 'H₂O Donor Molecule',
      position: [-2.15, 0.35, 0],
      partialChargeMap: { O: -0.834, H: 0.417 },
      donorAcceptorFn: (el, idx) => (el === 'O' ? 'donor_heavy' : idx === 1 ? 'donor_H' : 'none'),
      dipoleVector: [0, 0.9, 0],
    })!;
    const acceptor = presetToMolecularObject({
      objectId: 'mol_h2o_acceptor',
      presetId: 'water',
      nameOverride: 'H₂O Acceptor Molecule',
      position: [2.15, 0.35, 0],
      partialChargeMap: { O: -0.834, H: 0.417 },
      donorAcceptorFn: (el) => (el === 'O' ? 'acceptor' : 'none'),
      dipoleVector: [0, 0.9, 0],
    })!;
    const bench = buildBenchSurfaceObject('phys_bench_surface', 'Aqueous Reference Plane');

    const objects: Record<string, LabSceneObject> = {
      [bench.id]: bench,
      [donor.id]: donor,
      [acceptor.id]: acceptor,
    };
    const scientific: LabScientificState = {
      stateVersion: 'p2-1.0.0',
      experimentId: 'P-001',
      experimentTitle: 'Demo B · Hydrogen Bonding in Water (P-001)',
      modelType: 'Conceptual',
      adapterId: KEYFRAME_HYDROGEN_BOND_ADAPTER.adapterId,
      adapterKind: KEYFRAME_HYDROGEN_BOND_ADAPTER.adapterKind,
      accuracyLevel: KEYFRAME_HYDROGEN_BOND_ADAPTER.accuracyLevel,
      validationStatus: KEYFRAME_HYDROGEN_BOND_ADAPTER.validationStatus,
      timeDependent: true,
      limitations: KEYFRAME_HYDROGEN_BOND_ADAPTER.knownLimitations,
      objects,
      objectOrder: [bench.id, donor.id, acceptor.id],
      interactionLinks: [],
      fieldOverlay: {
        available: false,
        source: 'NONE',
        summary: 'No MD potential energy active (P2 keyframe concept only).',
        vectors: [],
        potentialEnergyJ: null,
        forceMagnitudeN: null,
      },
      macroscopicState: {
        vesselVisible: true,
        solutionColorHex: '#0EA5E9',
        solutionOpacity: 0.22,
        precipitateVisible: false,
        precipitateColorHex: '#F8FAFC',
        precipitateFraction: 0,
        gasBubblesVisible: false,
        gasBubbleRate: 0,
        temperatureK: 298.15,
        phaseSummary: 'Liquid Water H-Bond Network Concept',
        caption: 'Macroscopic liquid H₂O vessel synchronized with molecular donor–acceptor orientation.',
      },
      parameters: {},
      calculatedVariables: [],
      activeEquationText: 'Conceptual O(δ−)−H(δ+) ··· :O(δ−) directional interaction (IUPAC Gold Book H02899)',
      bondChangesProvenanceNote: 'Covalent O–H bonds stay intact; dashed link represents conceptual non-covalent H-bond.',
    };
    return {
      scientific: evaluateAdapterIntoScientificState(scientific, 0.5, 2, 'stage_3'),
      stages: makeStandardSixStages({
        experimentTitle: scientific.experimentTitle,
        evidenceSource: 'P1 Record P-001 · IUPAC H02899 & ChemLab water preset',
        isConceptual: true,
        validationStatus: 'WARNING',
        participatingIds: [donor.id, acceptor.id],
        customSummaries: {
          0: 'Initial State: Two separated neutral H₂O molecules with polar O–H bonds (δ− on O, δ+ on H).',
          1: 'Preparation: Donor O–H axis aligns toward the lone-pair region of the acceptor oxygen.',
          2: 'Interaction: Conceptual electrostatic attraction establishes an O–H···O directional alignment.',
          3: 'Transformation: Conceptual approach settles near the ~2.82 Å literature O···O spacing.',
          4: 'Final State: Directional H-bonded dimer stabilized conceptually (no MD trajectory integrated).',
          5: 'Observation: Inspect donor H and acceptor O in Layer 3 to view qualitative δ+/δ− polarity.',
        },
      }),
    };
  }

  if (demoId === 'DEMO_C_ION_HYDRATION') {
    const cation: IonicSceneObject = {
      id: 'ion_central',
      kind: 'ionic',
      name: 'Sodium Cation (Na⁺)',
      formula: 'Na⁺',
      element: 'Na',
      atomicNumber: 11,
      charge: 1,
      radiusVis: 0.52,
      hydrationShellCount: 4,
      showHydrationShell: true,
      position: [0, 0.35, 0],
      rotationEuler: [0, 0, 0],
      scale: 1,
      layerDepthZ: 0,
      visible: true,
      protectedScientific: true,
      editableTransform: 'none',
      sourceProvenance: 'P1 Supplementary Entity supp_na_plus_aq · P-002 / C-004',
    };

    const bench = buildBenchSurfaceObject('phys_bench_surface', 'Aqueous Solvent Reference Plane');
    const objects: Record<string, LabSceneObject> = {
      [bench.id]: bench,
      [cation.id]: cation,
    };
    const objectOrder = [bench.id, cation.id];

    [0, 1, 2, 3].forEach((idx) => {
      const ang = (idx * Math.PI) / 2;
      const w = presetToMolecularObject({
        objectId: `mol_shell_water_${idx + 1}`,
        presetId: 'water',
        nameOverride: `Hydration Water #${idx + 1}`,
        position: [Math.cos(ang) * 2.55, 0.35, Math.sin(ang) * 2.55],
        rotationEuler: [0, -ang + Math.PI, 0],
        partialChargeMap: { O: -0.834, H: 0.417 },
        dipoleVector: [0, 0.9, 0],
      })!;
      objects[w.id] = w;
      objectOrder.push(w.id);
    });

    const scientific: LabScientificState = {
      stateVersion: 'p2-1.0.0',
      experimentId: 'P-002',
      experimentTitle: 'Demo C · Ion–Dipole Hydration Shell Concept (P-002)',
      modelType: 'Electrostatic',
      adapterId: KEYFRAME_ION_HYDRATION_ADAPTER.adapterId,
      adapterKind: KEYFRAME_ION_HYDRATION_ADAPTER.adapterKind,
      accuracyLevel: KEYFRAME_ION_HYDRATION_ADAPTER.accuracyLevel,
      validationStatus: KEYFRAME_ION_HYDRATION_ADAPTER.validationStatus,
      timeDependent: true,
      limitations: KEYFRAME_ION_HYDRATION_ADAPTER.knownLimitations,
      objects,
      objectOrder,
      interactionLinks: [],
      fieldOverlay: {
        available: false,
        source: 'NONE',
        summary: 'Conceptual dipole orientation displayed; Poisson-Boltzmann / MD forces deferred to P3.',
        vectors: [],
        potentialEnergyJ: null,
        forceMagnitudeN: null,
      },
      macroscopicState: {
        vesselVisible: true,
        solutionColorHex: '#38BDF8',
        solutionOpacity: 0.24,
        precipitateVisible: false,
        precipitateColorHex: '#F8FAFC',
        precipitateFraction: 0,
        gasBubblesVisible: false,
        gasBubbleRate: 0,
        temperatureK: 298.15,
        phaseSummary: 'Aqueous Electrolyte Solution Concept',
        caption: 'Na⁺(aq) surrounded by polar H₂O molecules orienting O(δ−) inward.',
      },
      parameters: {},
      calculatedVariables: [],
      activeEquationText: 'Conceptual ion–dipole attraction: U(r) ∝ −|z|e·μ / (4πε₀ε_r r²)',
      bondChangesProvenanceNote: 'Electrostatic ion–dipole coordination; no covalent bonds formed or cleaved.',
    };

    return {
      scientific: evaluateAdapterIntoScientificState(scientific, 0.6, 3, 'stage_4'),
      stages: makeStandardSixStages({
        experimentTitle: scientific.experimentTitle,
        evidenceSource: 'P1 Records P-002 & C-004 · ChEBI CHEBI:29101',
        isConceptual: true,
        validationStatus: 'WARNING',
        participatingIds: objectOrder,
        customSummaries: {
          0: 'Initial State: Uncoordinated Na⁺ cation and randomly oriented H₂O dipoles.',
          1: 'Preparation: Polar water molecules rotate their negative oxygen poles toward the +1 cation.',
          2: 'Interaction: Conceptual ion–dipole links stabilize the inner hydration sphere.',
          3: 'Transformation: First-shell coordination radius tightens conceptually around Na⁺.',
          4: 'Final State: Conceptual hydrated [Na(H₂O)n]⁺ complex established.',
          5: 'Observation: Toggle Layer 3 Electronic View to inspect ion charge and water δ−/δ+ polarity.',
        },
      }),
    };
  }

  if (demoId === 'DEMO_D_REACTION_TIMELINE') {
    const bench = buildBenchSurfaceObject('phys_bench_surface', 'Reaction Vessel Stage');
    const agIon: IonicSceneObject = {
      id: 'ion_ag_plus',
      kind: 'ionic',
      name: 'Silver Ion (Ag⁺)',
      formula: 'Ag⁺(aq)',
      element: 'Ag',
      atomicNumber: 47,
      charge: 1,
      radiusVis: 0.56,
      hydrationShellCount: 4,
      showHydrationShell: true,
      position: [-1.75, 0.45, 0],
      rotationEuler: [0, 0, 0],
      scale: 1,
      layerDepthZ: 0,
      visible: true,
      protectedScientific: true,
      editableTransform: 'none',
      sourceProvenance: 'ReactionChamber DB rxn_03_precipitation (Ag⁺)',
    };
    const clIon: IonicSceneObject = {
      id: 'ion_cl_minus',
      kind: 'ionic',
      name: 'Chloride Ion (Cl⁻)',
      formula: 'Cl⁻(aq)',
      element: 'Cl',
      atomicNumber: 17,
      charge: -1,
      radiusVis: 0.62,
      hydrationShellCount: 4,
      showHydrationShell: true,
      position: [1.75, 0.45, 0],
      rotationEuler: [0, 0, 0],
      scale: 1,
      layerDepthZ: 0,
      visible: true,
      protectedScientific: true,
      editableTransform: 'none',
      sourceProvenance: 'ReactionChamber DB rxn_03_precipitation (Cl⁻)',
    };
    const agclSolid: PhysicalSceneObject = {
      id: 'mol_agcl',
      kind: 'physical',
      name: 'AgCl(s) White Crystalline Precipitate',
      physicalShape: 'particle',
      position: [0, -0.75, 0],
      rotationEuler: [0, 0, 0],
      scale: 1,
      layerDepthZ: 0,
      visible: true,
      protectedScientific: true,
      editableTransform: 'none',
      sourceProvenance: 'ReactionChamber DB rxn_03_precipitation (AgCl(s))',
      phaseOrMedium: 'Solid Precipitate (s)',
      colorHex: '#F1F5F9',
      dimensions: [1.8, 0.45, 1.8],
      note: 'Represents macroscopic AgCl(s) ionic precipitate when Q_sp > K_sp.',
    };

    const objects: Record<string, LabSceneObject> = {
      [bench.id]: bench,
      [agIon.id]: agIon,
      [clIon.id]: clIon,
      [agclSolid.id]: agclSolid,
    };
    const objectOrder = [bench.id, agIon.id, clIon.id, agclSolid.id];

    const scientific: LabScientificState = {
      stateVersion: 'p2-1.0.0',
      experimentId: 'C-002',
      experimentTitle: 'Demo D · Precipitation Timeline: Ag⁺ + Cl⁻ → AgCl(s) (C-002)',
      modelType: 'Thermodynamic',
      adapterId: KEYFRAME_REACTION_TIMELINE_ADAPTER.adapterId,
      adapterKind: KEYFRAME_REACTION_TIMELINE_ADAPTER.adapterKind,
      accuracyLevel: KEYFRAME_REACTION_TIMELINE_ADAPTER.accuracyLevel,
      validationStatus: KEYFRAME_REACTION_TIMELINE_ADAPTER.validationStatus,
      timeDependent: true,
      limitations: KEYFRAME_REACTION_TIMELINE_ADAPTER.knownLimitations,
      objects,
      objectOrder,
      interactionLinks: [],
      fieldOverlay: {
        available: false,
        source: 'NONE',
        summary: 'Reaction energy diagram / nucleation kinetics deferred to P4.',
        vectors: [],
        potentialEnergyJ: null,
        forceMagnitudeN: null,
      },
      macroscopicState: {
        vesselVisible: true,
        solutionColorHex: '#BAE6FD',
        solutionOpacity: 0.28,
        precipitateVisible: false,
        precipitateColorHex: '#F8FAFC',
        precipitateFraction: 0,
        gasBubblesVisible: false,
        gasBubbleRate: 0,
        temperatureK: 298.15,
        phaseSummary: 'Aqueous → Heterogeneous Solid–Liquid Suspension',
        caption: 'Macroscopic beaker syncs white AgCl(s) precipitation with timeline progression.',
      },
      parameters: {},
      calculatedVariables: [],
      activeEquationText: 'Ag⁺(aq) + Cl⁻(aq) → AgCl(s) ↓   (ReactionChamber: rxn_03_precipitation)',
      bondChangesProvenanceNote: 'Ionic lattice precipitation documented conceptually from ReactionChamber rxn_03_precipitation.',
    };

    return {
      scientific: evaluateAdapterIntoScientificState(scientific, 0.2, 1, 'stage_2'),
      stages: makeStandardSixStages({
        experimentTitle: scientific.experimentTitle,
        evidenceSource: 'P1 Record C-002 & ReactionChamber rxn_03_precipitation',
        isConceptual: true,
        validationStatus: 'WARNING',
        participatingIds: [agIon.id, clIon.id, agclSolid.id],
        customSummaries: {
          0: 'Initial State: Separate solvated Ag⁺(aq) and Cl⁻(aq) ions dispersed in clear aqueous solution.',
          1: 'Preparation: Mixing elevates ionic product Q = [Ag⁺][Cl⁻] above K_sp(AgCl).',
          2: 'Interaction: Electrostatic ion pairing initiates conceptual nucleation.',
          3: 'Transformation: White AgCl(s) solid phase precipitates at the bottom of the macroscopic vessel.',
          4: 'Final State: AgCl(s) precipitate settled; solution turbidity reflects suspended solid.',
          5: 'Observation: Toggle Layer 1 (Macroscopic) vs Layer 2 (Ionic/Molecular) to inspect phase change.',
        },
      }),
    };
  }

  // DEMO_E_COULOMB_PHYSICAL
  const bench = buildBenchSurfaceObject('phys_bench_surface', 'Electrostatic Calibration Bench (1 unit = 0.10 m)');
  const q1Sphere: PhysicalSceneObject = {
    id: 'phys_charge_1',
    kind: 'physical',
    name: 'Charged Test Sphere q₁',
    position: [-2.0, 0.45, 0],
    rotationEuler: [0, 0, 0],
    scale: 1,
    layerDepthZ: 0,
    visible: true,
    protectedScientific: false,
    editableTransform: 'position',
    sourceProvenance: 'P1 Record P-004 · Analytical Point-Charge Sphere',
    physicalShape: 'charged_sphere',
    phaseOrMedium: 'Dielectric Medium',
    chargeCoulombs: 2e-6,
    massKg: 0.01,
    radiusMeters: 0.025,
    colorHex: '#EF4444',
    dimensions: [0.46, 0.46, 0.46],
    note: 'Movable in Move Tool mode; updates Coulomb force F and potential energy U analytically.',
  };
  const q2Sphere: PhysicalSceneObject = {
    id: 'phys_charge_2',
    kind: 'physical',
    name: 'Charged Test Sphere q₂',
    position: [2.0, 0.45, 0],
    rotationEuler: [0, 0, 0],
    scale: 1,
    layerDepthZ: 0,
    visible: true,
    protectedScientific: false,
    editableTransform: 'position',
    sourceProvenance: 'P1 Record P-004 · Analytical Point-Charge Sphere',
    physicalShape: 'charged_sphere',
    phaseOrMedium: 'Dielectric Medium',
    chargeCoulombs: -2e-6,
    massKg: 0.01,
    radiusMeters: 0.025,
    colorHex: '#06B6D4',
    dimensions: [0.46, 0.46, 0.46],
    note: 'Movable in Move Tool mode; updates Coulomb force F and potential energy U analytically.',
  };

  const scientific: LabScientificState = {
    stateVersion: 'p2-1.0.0',
    experimentId: 'P-004',
    experimentTitle: 'Demo E · Electrostatic Coulomb Interaction (P-004 Analytical)',
    modelType: 'Electrostatic',
    adapterId: ANALYTICAL_COULOMB_ADAPTER.adapterId,
    adapterKind: ANALYTICAL_COULOMB_ADAPTER.adapterKind,
    accuracyLevel: ANALYTICAL_COULOMB_ADAPTER.accuracyLevel,
    validationStatus: ANALYTICAL_COULOMB_ADAPTER.validationStatus,
    timeDependent: false,
    limitations: ANALYTICAL_COULOMB_ADAPTER.knownLimitations,
    objects: {
      [bench.id]: bench,
      [q1Sphere.id]: q1Sphere,
      [q2Sphere.id]: q2Sphere,
    },
    objectOrder: [bench.id, q1Sphere.id, q2Sphere.id],
    interactionLinks: [],
    fieldOverlay: {
      available: true,
      source: 'ANALYTICAL',
      summary: 'Analytical Coulomb solver active.',
      vectors: [],
      potentialEnergyJ: null,
      forceMagnitudeN: null,
    },
    macroscopicState: {
      vesselVisible: false,
      solutionColorHex: '#38BDF8',
      solutionOpacity: 0.1,
      precipitateVisible: false,
      precipitateColorHex: '#F8FAFC',
      precipitateFraction: 0,
      gasBubblesVisible: false,
      gasBubbleRate: 0,
      temperatureK: 298.15,
      phaseSummary: 'Vacuum / Dielectric Bench Setup',
      caption: 'Point-charge electrostatic apparatus calibrated at 1 scene unit = 0.10 m.',
    },
    parameters: {
      q1MicroC: {
        key: 'q1MicroC',
        label: 'Charge q₁',
        symbol: 'q₁',
        value: 2.0,
        min: -10,
        max: 10,
        step: 0.5,
        unit: 'μC',
        editable: true,
      },
      q2MicroC: {
        key: 'q2MicroC',
        label: 'Charge q₂',
        symbol: 'q₂',
        value: -2.0,
        min: -10,
        max: 10,
        step: 0.5,
        unit: 'μC',
        editable: true,
      },
      relativePermittivity: {
        key: 'relativePermittivity',
        label: 'Relative Permittivity ε_r',
        symbol: 'ε_r',
        value: 1.0,
        min: 1.0,
        max: 80.0,
        step: 0.5,
        unit: 'dimensionless',
        editable: true,
      },
    },
    calculatedVariables: [],
    activeEquationText: 'F = (1 / 4πε₀ε_r) · (q₁q₂ / r²)',
    bondChangesProvenanceNote: 'Physical electrostatic system; no covalent bonds.',
  };

  return {
    scientific: evaluateAdapterIntoScientificState(scientific, 0, 0, 'stage_1'),
    stages: makeStandardSixStages({
      experimentTitle: scientific.experimentTitle,
      evidenceSource: 'P1 Record P-004 · CODATA 2022 ε₀ = 8.8541878188e-12 F·m⁻¹',
      isConceptual: false,
      validationStatus: 'PASSED',
      participatingIds: [q1Sphere.id, q2Sphere.id],
      customSummaries: {
        0: 'Initial Calibration: Opposite charges q₁ (+2.0 μC) and q₂ (−2.0 μC) placed at r = 0.400 m.',
        1: 'Parameter Verification: CODATA 2022 ε₀ and dielectric permittivity ε_r verified.',
        2: 'Field Inspection: Enable Layer 4 (Energy & Field View) to inspect analytical force vectors.',
        3: 'Interactive Probing: Select Move Tool and drag either charged sphere to measure inverse-square scaling.',
        4: 'Dielectric Comparison: Adjust ε_r (e.g. 1 → 78.4 for water) in the right inspector.',
        5: 'Observation: Record calculated force F and potential energy U into the Observation Log.',
      },
    }),
  };
}

export function buildLabBundleFromP1Experiment(
  exp: HydratedExperimentRecord,
  reactionChamberDb: ReactionChamberDatabase | null
): { scientific: LabScientificState; stages: LabTimelineStage[] } {
  // Route well-matched P1 records to richer demonstrators while preserving the exact P1 title/ID/stages
  if (exp.id === 'P-004') {
    const base = buildDemonstratorInitialBundle('DEMO_E_COULOMB_PHYSICAL', reactionChamberDb);
    base.scientific.experimentId = exp.id;
    base.scientific.experimentTitle = `${exp.id} · ${exp.title}`;
    return base;
  }
  if (exp.id === 'P-001') {
    const base = buildDemonstratorInitialBundle('DEMO_B_HBOND', reactionChamberDb);
    base.scientific.experimentId = exp.id;
    base.scientific.experimentTitle = `${exp.id} · ${exp.title}`;
    return base;
  }
  if (exp.id === 'P-002') {
    const base = buildDemonstratorInitialBundle('DEMO_C_ION_HYDRATION', reactionChamberDb);
    base.scientific.experimentId = exp.id;
    base.scientific.experimentTitle = `${exp.id} · ${exp.title}`;
    return base;
  }
  if (exp.id === 'C-002') {
    const base = buildDemonstratorInitialBundle('DEMO_D_REACTION_TIMELINE', reactionChamberDb);
    base.scientific.experimentId = exp.id;
    base.scientific.experimentTitle = `${exp.id} · ${exp.title}`;
    return base;
  }

  // General P1 Hydrator (handles P-003, P-005, P-006, C-001, C-003, C-004, C-005, C-006)
  const bench = buildBenchSurfaceObject('phys_bench_surface', `${exp.id} · 2.5D Experimental Stage`);
  const objects: Record<string, LabSceneObject> = { [bench.id]: bench };
  const objectOrder: string[] = [bench.id];

  const totalEnts = Math.max(1, exp.participatingEntities.molecularRefs.length + exp.participatingEntities.physicalEntities.length);
  let cursor = 0;
  const placePos = (index: number): [number, number, number] => {
    const span = 4.8;
    const x = totalEnts === 1 ? 0 : -span * 0.5 + (index / Math.max(1, totalEnts - 1)) * span;
    return [Number(x.toFixed(3)), 0.45, (index % 2 === 0 ? 0.3 : -0.35)];
  };

  for (const mRef of exp.participatingEntities.molecularRefs) {
    const pos = placePos(cursor++);
    const prefix = mRef.role === 'reactant' ? 'reactant_' : mRef.role === 'product' ? 'product_' : 'mol_';
    const objId = `${prefix}${mRef.id}`;

    let created: LabSceneObject | null = null;
    if (mRef.localPresetId) {
      created = presetToMolecularObject({
        objectId: objId,
        presetId: mRef.localPresetId,
        nameOverride: `${mRef.displayName} (${mRef.formula})`,
        position: pos,
      });
    } else if (mRef.reactionChamberCompoundId) {
      created = reactionChamberCompoundToMolecularObject({
        objectId: objId,
        compoundId: mRef.reactionChamberCompoundId,
        db: reactionChamberDb,
        position: pos,
      });
    }

    if (!created) {
      // Fallback atomic or ionic representation from element data without duplicating canonical molecules
      const cleanFormula = mRef.formula.trim().replace(/^[^A-Za-z]+/, '');
      const twoChar = cleanFormula.slice(0, 2);
      const oneChar = cleanFormula.slice(0, 1);
      const twoEl = /^[A-Z][a-z]$/.test(twoChar) ? getElementBySymbol(twoChar) : null;
      const oneEl = /^[A-Z]$/.test(oneChar) ? getElementBySymbol(oneChar) : null;
      const elGuess = mRef.atomicNumberZ
        ? getElementByAtomicNumber(mRef.atomicNumberZ)
        : twoEl && twoEl.atomicNumber > 0
          ? twoEl
          : oneEl && oneEl.atomicNumber > 0
            ? oneEl
            : getElementBySymbol('C');
      if (mRef.formalCharge !== 0 || mRef.entityType === 'ion') {
        const ionObj: IonicSceneObject = {
          id: objId,
          kind: 'ionic',
          name: `${mRef.displayName} (${mRef.formula})`,
          formula: mRef.formula,
          element: elGuess.symbol,
          atomicNumber: elGuess.atomicNumber,
          charge: mRef.formalCharge,
          radiusVis: 0.48,
          hydrationShellCount: mRef.phase === 'aq' ? 4 : 0,
          showHydrationShell: mRef.phase === 'aq',
          position: pos,
          rotationEuler: [0, 0, 0],
          scale: 1,
          layerDepthZ: pos[2],
          visible: true,
          protectedScientific: true,
          editableTransform: 'position',
          sourceProvenance: `P1 Entity Ref: ${mRef.id} · ${mRef.provenanceNote}`,
        };
        created = ionObj;
      } else {
        created = {
          id: objId,
          kind: 'atomic',
          name: `${mRef.displayName} (${mRef.formula})`,
          element: elGuess.symbol,
          atomicNumber: elGuess.atomicNumber,
          formalCharge: mRef.formalCharge,
          radiusVis: 0.46,
          position: pos,
          rotationEuler: [0, 0, 0],
          scale: 1,
          layerDepthZ: pos[2],
          visible: true,
          protectedScientific: true,
          editableTransform: 'position',
          sourceProvenance: `P1 Entity Ref: ${mRef.id} · ${mRef.provenanceNote}`,
        };
      }
    }

    objects[created.id] = created;
    objectOrder.push(created.id);
  }

  for (const pEnt of exp.participatingEntities.physicalEntities) {
    const pos = placePos(cursor++);
    const pObj: PhysicalSceneObject = {
      id: `phys_${pEnt.id}`,
      kind: 'physical',
      name: pEnt.name,
      position: pos,
      rotationEuler: [0, 0, 0],
      scale: 1,
      layerDepthZ: pos[2],
      visible: true,
      protectedScientific: true,
      editableTransform: 'position',
      sourceProvenance: `P1 Physical Entity: ${pEnt.id}`,
      physicalShape: pEnt.entityKind === 'charged_particle' ? 'charged_sphere' : pEnt.entityKind === 'field' ? 'field_zone' : 'particle',
      phaseOrMedium: pEnt.phaseOrMedium,
      colorHex: pEnt.entityKind === 'material' ? '#64748B' : '#38BDF8',
      dimensions: [0.55, 0.55, 0.55],
      note: pEnt.description,
    };
    objects[pObj.id] = pObj;
    objectOrder.push(pObj.id);
  }

  const isChemical = exp.domain === 'CHEMICAL' || exp.participatingEntities.reactionRefs.length > 0;
  const adapter = isChemical ? KEYFRAME_REACTION_TIMELINE_ADAPTER : STATIC_MODEL_ADAPTER;

  const p1Stages = exp.visualizationRequirements.interactionStages;
  const stages: LabTimelineStage[] =
    p1Stages.length > 0
      ? p1Stages.map((s, idx) => ({
          stageId: s.stageKey,
          order: s.stageOrder,
          label: `STAGE ${s.stageOrder}`,
          title: s.title,
          startProgress: Number((idx / p1Stages.length).toFixed(4)),
          endProgress: Number(((idx + 1) / p1Stages.length).toFixed(4)),
          scientificExplanation: `${s.summary} (Visual cue: ${s.expectedVisualCue})`,
          evidenceSource: `P1 Experiment ${exp.id} v${exp.version}`,
          validationStatus: exp.validationStatus,
          isConceptualTransition: exp.accuracyLevel === 'ILLUSTRATIVE' || exp.accuracyLevel === 'UNVALIDATED',
          participatingIds: objectOrder.filter((id) => id !== bench.id),
          eventMarkerLabel: s.title.split(' ')[0],
        }))
      : makeStandardSixStages({
          experimentTitle: `${exp.id} · ${exp.title}`,
          evidenceSource: `P1 Experiment ${exp.id}`,
          isConceptual: true,
          validationStatus: exp.validationStatus,
          participatingIds: objectOrder,
        });

  const scientific: LabScientificState = {
    stateVersion: 'p2-1.0.0',
    experimentId: exp.id,
    experimentTitle: `${exp.id} · ${exp.title}`,
    modelType: exp.modelType,
    adapterId: adapter.adapterId,
    adapterKind: adapter.adapterKind,
    accuracyLevel: exp.accuracyLevel,
    validationStatus: exp.validationStatus,
    timeDependent: adapter.timeDependence !== 'none',
    limitations: [...exp.modelLimitations, ...adapter.knownLimitations],
    objects,
    objectOrder,
    interactionLinks: [],
    fieldOverlay: {
      available: false,
      source: 'NONE',
      summary: 'No numerical/analytical field solver attached to this P1 record in P2 (P3/P4 extension point).',
      vectors: [],
      potentialEnergyJ: null,
      forceMagnitudeN: null,
    },
    macroscopicState: {
      vesselVisible: exp.participatingEntities.molecularRefs.some((r) => r.phase === 'aq' || r.phase === 'l'),
      solutionColorHex: '#38BDF8',
      solutionOpacity: 0.24,
      precipitateVisible: false,
      precipitateColorHex: '#F1F5F9',
      precipitateFraction: 0,
      gasBubblesVisible: exp.participatingEntities.molecularRefs.some((r) => r.phase === 'g'),
      gasBubbleRate: 0.4,
      temperatureK: Number(exp.experimentConditions.find((c) => c.parameter.toLowerCase().includes('temp'))?.value) || 298.15,
      phaseSummary: exp.initialState.phasesPresent.join(', ') || 'Laboratory Bench',
      caption: exp.initialState.summary,
    },
    parameters: {},
    calculatedVariables: [],
    activeEquationText:
      exp.resolvedEquations[0]?.formattedExpression ??
      exp.participatingEntities.reactionRefs[0]?.balancedEquation ??
      exp.scientificPrinciple,
    bondChangesProvenanceNote:
      exp.p4ChemicalCompatibility?.bondChangeMetadata.map((b) => `${b.bond}: ${b.changeType} — ${b.note}`).join(' | ') ||
      'No unvalidated bond changes generated.',
  };

  return {
    scientific: evaluateAdapterIntoScientificState(scientific, 0, 0, stages[0]?.stageId ?? 'stage_1'),
    stages,
  };
}
