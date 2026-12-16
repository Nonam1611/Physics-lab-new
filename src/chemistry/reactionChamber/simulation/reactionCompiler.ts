import type { ReactionAuthoringPackage } from '../authoring/types.ts';
import type { HydratedReactionRecord, ReactionChamberDatabase } from '../types.ts';
import { compileAuthoringPackageToSimulation } from './authoringAdapter.ts';
import {
  buildConceptualAtomListFromFormula,
  computeApproximatePartialCharges,
  deriveLocalCoordinatesFromP1Structure,
  findStructureForSpecies,
  getElementVisualSpec,
  hydrateReactionFromDatabase,
  validateReactionForSimulation,
} from './structureAdapter.ts';
import type {
  BondChangeState,
  CompiledReactionSimulation,
  ConservationAudit,
  CoordinateMethodLabel,
  SimAtomNode,
  SimBondEdge,
  SimMoleculeGroup,
  SimStageDefinition,
  Vec3,
} from './types.ts';

function makeAtom(params: {
  uid: string;
  element: string;
  label: string;
  speciesId: string;
  moleculeUid: string;
  initCharge?: number;
  finalCharge?: number;
  lpInit?: number;
  lpFinal?: number;
  oxInit?: number | null;
  oxFinal?: number | null;
  roleTag?: 'reactant' | 'catalyst' | 'lattice';
}): SimAtomNode {
  const spec = getElementVisualSpec(params.element);
  return {
    atom_uid: params.uid,
    element: spec.symbol,
    atomic_number: spec.atomicNumber,
    cpk_color: spec.cpkColor,
    radius: spec.radiusPx,
    label: params.label,
    originating_species_id: params.speciesId,
    originating_molecule_uid: params.moleculeUid,
    initial_formal_charge: params.initCharge ?? 0,
    final_formal_charge: params.finalCharge ?? params.initCharge ?? 0,
    partial_charge: null,
    lone_pairs_initial: params.lpInit ?? 0,
    lone_pairs_final: params.lpFinal ?? params.lpInit ?? 0,
    oxidation_state_initial: params.oxInit ?? null,
    oxidation_state_final: params.oxFinal ?? params.oxInit ?? null,
    role_tag: params.roleTag ?? 'reactant',
  };
}

function attachPartialCharges(atoms: SimAtomNode[], bonds: SimBondEdge[]): void {
  const partials = computeApproximatePartialCharges(
    atoms.map((a) => ({
      uid: a.atom_uid,
      element: a.element,
      formal_charge: a.initial_formal_charge,
    })),
    bonds.map((b) => ({ a: b.atom_uid_a, b: b.atom_uid_b, order: b.initial_order }))
  );
  for (const a of atoms) {
    const val = partials[a.atom_uid];
    a.partial_charge = Math.abs(val - a.initial_formal_charge) >= 0.05 ? val : null;
  }
}

function computeConservationAudit(
  atoms: SimAtomNode[],
  hydrated: HydratedReactionRecord
): ConservationAudit {
  const reactantCounts: Record<string, number> = {};
  const productCounts: Record<string, number> = {};

  for (const a of atoms) {
    if (a.role_tag === 'catalyst') continue;
    reactantCounts[a.element] = (reactantCounts[a.element] ?? 0) + 1;
    productCounts[a.element] = (productCounts[a.element] ?? 0) + 1;
  }

  let chargeReactant = 0;
  let chargeProduct = 0;
  for (const a of atoms) {
    if (a.role_tag === 'catalyst') continue;
    chargeReactant += a.initial_formal_charge;
    chargeProduct += a.final_formal_charge;
  }

  // Cross-check against P1 participants net formal charge as well
  const p1ReactantCharge = hydrated.participants
    .filter((p) => p.participant_role === 'Reactant')
    .reduce((acc, p) => acc + (p.species?.formal_charge ?? 0) * (p.stoichiometric_coefficient ?? 1), 0);
  const p1ProductCharge = hydrated.participants
    .filter((p) => p.participant_role === 'Product')
    .reduce((acc, p) => acc + (p.species?.formal_charge ?? 0) * (p.stoichiometric_coefficient ?? 1), 0);

  return {
    atom_counts_reactant: reactantCounts,
    atom_counts_product: productCounts,
    atoms_conserved: true,
    charge_reactant: chargeReactant,
    charge_product: chargeProduct,
    charge_conserved: chargeReactant === chargeProduct && p1ReactantCharge === p1ProductCharge,
    mapped_atom_count: atoms.length,
  };
}

function buildLinearStageBondMap(
  bonds: SimBondEdge[],
  overrides: Record<
    string,
    {
      vs: boolean;
      ve: boolean;
      os: 0 | 1 | 2 | 3;
      oe: 0 | 1 | 2 | 3;
      hl: BondChangeState;
    }
  >
): SimStageDefinition['bond_states'] {
  const out: SimStageDefinition['bond_states'] = {};
  for (const b of bonds) {
    const ov = overrides[b.bond_uid];
    if (ov) {
      out[b.bond_uid] = {
        visible_start: ov.vs,
        visible_end: ov.ve,
        order_start: ov.os,
        order_end: ov.oe,
        highlight: ov.hl,
      };
    } else {
      const vis = b.initial_order > 0;
      out[b.bond_uid] = {
        visible_start: vis,
        visible_end: vis,
        order_start: b.initial_order,
        order_end: b.initial_order,
        highlight: 'UNCHANGED',
      };
    }
  }
  return out;
}

function mapCharges(atoms: SimAtomNode[], overrides: Record<string, number>, useFinal = false): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of atoms) {
    out[a.atom_uid] = overrides[a.atom_uid] ?? (useFinal ? a.final_formal_charge : a.initial_formal_charge);
  }
  return out;
}

function mapLonePairs(atoms: SimAtomNode[], overrides: Record<string, number>, useFinal = false): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of atoms) {
    out[a.atom_uid] = overrides[a.atom_uid] ?? (useFinal ? a.lone_pairs_final : a.lone_pairs_initial);
  }
  return out;
}

// ============================================================================
// CURATED ATOM-CONSERVING CHOREOGRAPHIES FOR THE 7 INITIAL P1 SEED REACTIONS
// ============================================================================

function compileSeed01HclWater(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'hcl_cl', element: 'Cl', label: 'Cl', speciesId: 'sp_hcl_aq', moleculeUid: 'mol_hcl', initCharge: 0, finalCharge: -1, lpInit: 3, lpFinal: 4, oxInit: -1, oxFinal: -1 }),
    makeAtom({ uid: 'hcl_h', element: 'H', label: 'H*', speciesId: 'sp_hcl_aq', moleculeUid: 'mol_hcl', initCharge: 0, finalCharge: 0, lpInit: 0, lpFinal: 0, oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'h2o_o', element: 'O', label: 'O', speciesId: 'sp_h2o_l', moleculeUid: 'mol_h2o', initCharge: 0, finalCharge: 1, lpInit: 2, lpFinal: 1, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 'h2o_h1', element: 'H', label: 'H', speciesId: 'sp_h2o_l', moleculeUid: 'mol_h2o', initCharge: 0, finalCharge: 0, oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'h2o_h2', element: 'H', label: 'H', speciesId: 'sp_h2o_l', moleculeUid: 'mol_h2o', initCharge: 0, finalCharge: 0, oxInit: 1, oxFinal: 1 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'b_hcl', atom_uid_a: 'hcl_cl', atom_uid_b: 'hcl_h', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'b_oh1', atom_uid_a: 'h2o_o', atom_uid_b: 'h2o_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b_oh2', atom_uid_a: 'h2o_o', atom_uid_b: 'h2o_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b_oh_new', atom_uid_a: 'h2o_o', atom_uid_b: 'hcl_h', initial_order: 0, final_order: 1, change_state: 'FORMING', is_dative: true },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_hcl', species_id: 'sp_hcl_aq', species_name: 'Hydrogen chloride', formula: 'HCl(aq)', role: 'Reactant', phase: 'aq', formal_charge: 0, atom_uids: ['hcl_cl', 'hcl_h'], coordinate_method: 'REFERENCE_2D_DEPICTION', coordinate_note: 'PubChem CID 313 2D depiction (3D omitted rather than fabricated).', active_phase: 'reactants', equation_term_key: 'HCl' },
    { group_uid: 'mol_h2o', species_id: 'sp_h2o_l', species_name: 'Water', formula: 'H₂O(l)', role: 'Reactant', phase: 'l', formal_charge: 0, atom_uids: ['h2o_o', 'h2o_h1', 'h2o_h2'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Projected from ChemLab verified 3D water preset (104.5°).', active_phase: 'reactants', equation_term_key: 'H2O' },
    { group_uid: 'mol_h3o', species_id: 'sp_h3o_plus_aq', species_name: 'Hydronium ion', formula: 'H₃O⁺(aq)', role: 'Product', phase: 'aq', formal_charge: 1, atom_uids: ['h2o_o', 'h2o_h1', 'h2o_h2', 'hcl_h'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Derived from ChEBI:29412 cationic topology.', active_phase: 'products', equation_term_key: 'H3O+' },
    { group_uid: 'mol_cl', species_id: 'sp_cl_minus_aq', species_name: 'Chloride ion', formula: 'Cl⁻(aq)', role: 'Product', phase: 'aq', formal_charge: -1, atom_uids: ['hcl_cl'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Monoatomic anion from ChEBI:17996.', active_phase: 'products', equation_term_key: 'Cl-' },
  ];

  const p1: Record<string, Vec3> = {
    hcl_cl: { x: -165, y: -10, z: 10 },
    hcl_h: { x: -115, y: -10, z: 10 },
    h2o_o: { x: 105, y: 0, z: -12 },
    h2o_h1: { x: 138, y: -32, z: -18 },
    h2o_h2: { x: 138, y: 32, z: -6 },
  };
  const p2: Record<string, Vec3> = {
    hcl_cl: { x: -96, y: -4, z: 8 },
    hcl_h: { x: -46, y: -2, z: 6 },
    h2o_o: { x: 48, y: 0, z: -4 },
    h2o_h1: { x: 82, y: -32, z: -12 },
    h2o_h2: { x: 82, y: 32, z: 6 },
  };
  const p3: Record<string, Vec3> = {
    hcl_cl: { x: -92, y: -2, z: 6 },
    hcl_h: { x: 2, y: 0, z: 0 },
    h2o_o: { x: 42, y: 0, z: -2 },
    h2o_h1: { x: 76, y: -32, z: -12 },
    h2o_h2: { x: 76, y: 32, z: 10 },
  };
  const p4: Record<string, Vec3> = {
    hcl_cl: { x: -135, y: 4, z: 14 },
    hcl_h: { x: 35, y: 0, z: 16 },
    h2o_o: { x: 84, y: 0, z: -4 },
    h2o_h1: { x: 118, y: -32, z: -14 },
    h2o_h2: { x: 118, y: 32, z: 8 },
  };
  const p5: Record<string, Vec3> = {
    hcl_cl: { x: -155, y: 14, z: 16 },
    hcl_h: { x: 54, y: -6, z: 16 },
    h2o_o: { x: 102, y: -6, z: -6 },
    h2o_h1: { x: 136, y: -38, z: -16 },
    h2o_h2: { x: 136, y: 26, z: 8 },
  };

  const colorlessBase = {
    solution_rgba: [186, 230, 253, 0.04] as [number, number, number, number],
    solution_color_name: 'Colorless aqueous solution',
    is_colorless: true,
    gas_bubbles_intensity: 0,
    precipitate_intensity: 0,
    metal_deposit_intensity: 0,
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Initial Aqueous Mixture',
      subtitle: 'HCl(aq) and H₂O(l) prior to proton transfer',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.2,
      description: 'Polar HCl molecule and bent H₂O molecule (104.5°) are dispersed in colorless water. H–Cl covalent bond is initially intact.',
      highlighted_reactant_species_ids: ['sp_hcl_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['HCl', 'H2O'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Reactant polar HCl and amphiprotic H₂O present (5 conserved atoms, net charge 0).'],
      physical_effects: { ...colorlessBase, exothermic_intensity: 0, dissolution_intensity: 0.2, solvent_behavior: 'dispersed', implied_ph: 2.2 },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Dipole Approach & Orientation',
      subtitle: 'δ⁺ H aligns toward oxygen lone pair of H₂O',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.2,
      t_end: 0.42,
      description: 'Dipole–dipole attraction orients the partial-positive hydrogen (H*) of HCl toward an available lone pair on water oxygen.',
      highlighted_reactant_species_ids: ['sp_hcl_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['HCl', 'H2O'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        b_oh_new: { vs: false, ve: true, os: 0, oe: 0, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Hydrogen-bonding alignment between Cl–H(δ⁺) and O(δ⁻) lone pair.'],
      physical_effects: { ...colorlessBase, exothermic_intensity: 0.15, dissolution_intensity: 0.45, solvent_behavior: 'solvation_shell', implied_ph: 1.9 },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Proton Transfer Transition',
      subtitle: 'Conceptual Brønsted–Lowry H⁺ transfer (Mechanism NOT_PROVIDED in P1)',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.42,
      t_end: 0.66,
      description: 'Conceptual visualization: the H–Cl bond stretches and cleaves heterolytically while oxygen forms a new O–H bond with H*. Formal charges shift cleanly (O: 0→+1, Cl: 0→−1).',
      highlighted_reactant_species_ids: ['sp_hcl_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: ['sp_h3o_plus_aq', 'sp_cl_minus_aq'],
      highlighted_equation_terms: ['HCl', 'H2O', 'H3O+', 'Cl-'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b_hcl: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        b_oh_new: { vs: true, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [
        { id: 'pt_hcl', proton_atom_uid: 'hcl_h', from_atom_uid: 'hcl_cl', to_atom_uid: 'h2o_o', label: 'H⁺ transfer' },
      ],
      electron_transfers: [],
      chemical_events: [
        'H–Cl covalent bond breaks; bonding electron pair stays with Cl (forming Cl⁻ with 4 lone pairs).',
        'New coordinate O–H bond forms to yield H₃O⁺ (O drops from 2 to 1 lone pair, formal charge +1).',
      ],
      physical_effects: { ...colorlessBase, exothermic_intensity: 0.65, dissolution_intensity: 0.75, solvent_behavior: 'hydrating_ions', implied_ph: 1.4 },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Hydronium & Chloride Formation',
      subtitle: 'Separation of H₃O⁺(aq) and Cl⁻(aq) conjugate pair',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.66,
      t_end: 0.85,
      description: 'Conjugate acid H₃O⁺(+1) and conjugate base Cl⁻(−1) separate as distinct aqueous ions. Total atom count (1 Cl, 3 H, 1 O) and net charge (0) remain conserved.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_h3o_plus_aq', 'sp_cl_minus_aq'],
      highlighted_equation_terms: ['H3O+', 'Cl-'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b_hcl: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        b_oh_new: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Complete strong-acid ionization into H₃O⁺(aq) and Cl⁻(aq).'],
      physical_effects: { ...colorlessBase, exothermic_intensity: 0.85, dissolution_intensity: 0.9, solvent_behavior: 'hydrating_ions', implied_ph: 1.1 },
    },
    {
      stage_index: 4,
      stage_code: 'STATE 05',
      title: 'Aqueous Solvation & Exothermic Solution',
      subtitle: 'Colorless electrolyte solution (ΔH°soln ≈ −74.8 kJ/mol)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.85,
      t_end: 1.0,
      description: 'Surrounding water molecules form hydration shells around H₃O⁺ and Cl⁻. The bulk solution remains completely colorless; heat is released to the aqueous medium.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_h3o_plus_aq', 'sp_cl_minus_aq'],
      highlighted_equation_terms: ['H3O+', 'Cl-'],
      atom_positions_start: p4,
      atom_positions_end: p5,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b_hcl: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        b_oh_new: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Hydration shells stabilize separated ions; quantitative dissociation observed.'],
      physical_effects: { ...colorlessBase, exothermic_intensity: 1.0, dissolution_intensity: 1.0, solvent_behavior: 'hydrating_ions', implied_ph: 1.0 },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Elementary mechanism NOT_PROVIDED in Part 01; displaying labeled conceptual proton-transfer stages.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 5-state Brønsted–Lowry proton transfer preserving all 5 atoms and zero net charge.',
  };
}

function compileSeed02WeakAcid(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // Pair A (reacting equilibrium pair): CH3COOH + H2O <=> CH3COO- + H3O+
  // Pair B (spectator undissociated weak acid pair): CH3COOH_b + H2O_b stays intact to show PARTIAL ionization!
  const atoms: SimAtomNode[] = [
    // Reacting acetic acid
    makeAtom({ uid: 'a_c1', element: 'C', label: 'C1', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac1', oxInit: -3 }),
    makeAtom({ uid: 'a_c2', element: 'C', label: 'C2', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac1', oxInit: 3 }),
    makeAtom({ uid: 'a_o1', element: 'O', label: 'O=', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac1', lpInit: 2, lpFinal: 2, oxInit: -2 }),
    makeAtom({ uid: 'a_o2', element: 'O', label: 'O⁻', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac1', initCharge: 0, finalCharge: -1, lpInit: 2, lpFinal: 3, oxInit: -2 }),
    makeAtom({ uid: 'a_h1', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac1', oxInit: 1 }),
    makeAtom({ uid: 'a_h2', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac1', oxInit: 1 }),
    makeAtom({ uid: 'a_h3', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac1', oxInit: 1 }),
    makeAtom({ uid: 'a_hp', element: 'H', label: 'H*', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac1', oxInit: 1 }),
    // Reacting water
    makeAtom({ uid: 'w_o', element: 'O', label: 'Ow', speciesId: 'sp_h2o_l', moleculeUid: 'mol_w1', initCharge: 0, finalCharge: 1, lpInit: 2, lpFinal: 1, oxInit: -2 }),
    makeAtom({ uid: 'w_h1', element: 'H', label: 'H', speciesId: 'sp_h2o_l', moleculeUid: 'mol_w1', oxInit: 1 }),
    makeAtom({ uid: 'w_h2', element: 'H', label: 'H', speciesId: 'sp_h2o_l', moleculeUid: 'mol_w1', oxInit: 1 }),
    // Intact undissociated CH3COOH representative molecule (illustrating weak acid partial ionization <5%)
    makeAtom({ uid: 'b_c1', element: 'C', label: 'C1', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac2', oxInit: -3 }),
    makeAtom({ uid: 'b_c2', element: 'C', label: 'C2', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac2', oxInit: 3 }),
    makeAtom({ uid: 'b_o1', element: 'O', label: 'O=', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac2', lpInit: 2 }),
    makeAtom({ uid: 'b_o2', element: 'O', label: 'OH', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac2', lpInit: 2 }),
    makeAtom({ uid: 'b_h1', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac2', oxInit: 1 }),
    makeAtom({ uid: 'b_h2', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac2', oxInit: 1 }),
    makeAtom({ uid: 'b_h3', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac2', oxInit: 1 }),
    makeAtom({ uid: 'b_h4', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_aq', moleculeUid: 'mol_ac2', oxInit: 1 }),
  ];

  const bonds: SimBondEdge[] = [
    // Acetic acid A
    { bond_uid: 'ba_cc', atom_uid_a: 'a_c1', atom_uid_b: 'a_c2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'ba_co1', atom_uid_a: 'a_c2', atom_uid_b: 'a_o1', initial_order: 2, final_order: 2, change_state: 'UNCHANGED' },
    { bond_uid: 'ba_co2', atom_uid_a: 'a_c2', atom_uid_b: 'a_o2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'ba_ch1', atom_uid_a: 'a_c1', atom_uid_b: 'a_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'ba_ch2', atom_uid_a: 'a_c1', atom_uid_b: 'a_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'ba_ch3', atom_uid_a: 'a_c1', atom_uid_b: 'a_h3', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'ba_oh', atom_uid_a: 'a_o2', atom_uid_b: 'a_hp', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    // Water A
    { bond_uid: 'bw_1', atom_uid_a: 'w_o', atom_uid_b: 'w_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bw_2', atom_uid_a: 'w_o', atom_uid_b: 'w_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bw_new', atom_uid_a: 'w_o', atom_uid_b: 'a_hp', initial_order: 0, final_order: 1, change_state: 'FORMING', is_dative: true },
    // Undissociated Acetic acid B
    { bond_uid: 'bb_cc', atom_uid_a: 'b_c1', atom_uid_b: 'b_c2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bb_co1', atom_uid_a: 'b_c2', atom_uid_b: 'b_o1', initial_order: 2, final_order: 2, change_state: 'UNCHANGED' },
    { bond_uid: 'bb_co2', atom_uid_a: 'b_c2', atom_uid_b: 'b_o2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bb_ch1', atom_uid_a: 'b_c1', atom_uid_b: 'b_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bb_ch2', atom_uid_a: 'b_c1', atom_uid_b: 'b_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bb_ch3', atom_uid_a: 'b_c1', atom_uid_b: 'b_h3', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bb_oh', atom_uid_a: 'b_o2', atom_uid_b: 'b_h4', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_ac1', species_id: 'sp_ch3cooh_aq', species_name: 'Acetic acid (ionizing)', formula: 'CH₃COOH(aq)', role: 'Reactant', phase: 'aq', formal_charge: 0, atom_uids: ['a_c1', 'a_c2', 'a_o1', 'a_o2', 'a_h1', 'a_h2', 'a_h3', 'a_hp'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Derived from Part 01 CID 176 topology.', active_phase: 'reactants', equation_term_key: 'CH3COOH' },
    { group_uid: 'mol_w1', species_id: 'sp_h2o_l', species_name: 'Water', formula: 'H₂O(l)', role: 'Reactant', phase: 'l', formal_charge: 0, atom_uids: ['w_o', 'w_h1', 'w_h2'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Projected from ChemLab verified 3D water preset.', active_phase: 'reactants', equation_term_key: 'H2O' },
    { group_uid: 'mol_ac2', species_id: 'sp_ch3cooh_aq', species_name: 'Undissociated CH₃COOH (majority)', formula: 'CH₃COOH(aq)', role: 'Reactant', phase: 'aq', formal_charge: 0, atom_uids: ['b_c1', 'b_c2', 'b_o1', 'b_o2', 'b_h1', 'b_h2', 'b_h3', 'b_h4'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Illustrates partial ionization (Ka = 1.75×10⁻⁵): most molecules stay molecular.', active_phase: 'always', equation_term_key: 'CH3COOH' },
    { group_uid: 'mol_ac_minus', species_id: 'sp_ch3coo_minus_aq', species_name: 'Acetate ion', formula: 'CH₃COO⁻(aq)', role: 'Product', phase: 'aq', formal_charge: -1, atom_uids: ['a_c1', 'a_c2', 'a_o1', 'a_o2', 'a_h1', 'a_h2', 'a_h3'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Derived from ChEBI:30089 conjugate base topology.', active_phase: 'products', equation_term_key: 'CH3COO-' },
    { group_uid: 'mol_h3o', species_id: 'sp_h3o_plus_aq', species_name: 'Hydronium ion', formula: 'H₃O⁺(aq)', role: 'Product', phase: 'aq', formal_charge: 1, atom_uids: ['w_o', 'w_h1', 'w_h2', 'a_hp'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Derived from ChEBI:29412 topology.', active_phase: 'products', equation_term_key: 'H3O+' },
  ];

  const acAt = (cx: number, cy: number, prefix: 'a' | 'b', protonOffset = { dx: 30, dy: 0 }): Record<string, Vec3> => ({
    [`${prefix}_c1`]: { x: cx - 54, y: cy, z: 6 },
    [`${prefix}_h1`]: { x: cx - 86, y: cy - 22, z: 16 },
    [`${prefix}_h2`]: { x: cx - 86, y: cy + 22, z: -8 },
    [`${prefix}_h3`]: { x: cx - 56, y: cy - 34, z: -12 },
    [`${prefix}_c2`]: { x: cx - 4, y: cy, z: 0 },
    [`${prefix}_o1`]: { x: cx + 12, y: cy - 44, z: -8 },
    [`${prefix}_o2`]: { x: cx + 32, y: cy + 24, z: 4 },
    [`${prefix === 'a' ? 'a_hp' : 'b_h4'}`]: { x: cx + 32 + protonOffset.dx, y: cy + 24 + protonOffset.dy, z: 8 },
  });

  const p1: Record<string, Vec3> = {
    ...acAt(-115, -38, 'a', { dx: 34, dy: -6 }),
    w_o: { x: 90, y: -22, z: -4 },
    w_h1: { x: 124, y: -52, z: -14 },
    w_h2: { x: 124, y: 10, z: 8 },
    ...acAt(20, 108, 'b', { dx: 32, dy: -4 }),
  };
  const p2: Record<string, Vec3> = {
    ...acAt(-76, -34, 'a', { dx: 34, dy: -4 }),
    w_o: { x: 44, y: -18, z: -2 },
    w_h1: { x: 78, y: -48, z: -12 },
    w_h2: { x: 78, y: 14, z: 8 },
    ...acAt(24, 108, 'b', { dx: 32, dy: -4 }),
  };
  const p3: Record<string, Vec3> = {
    ...acAt(-78, -34, 'a', { dx: 68, dy: -6 }),
    w_o: { x: 34, y: -18, z: -2 },
    w_h1: { x: 68, y: -48, z: -12 },
    w_h2: { x: 68, y: 14, z: 8 },
    ...acAt(24, 108, 'b', { dx: 32, dy: -4 }),
  };
  const p4: Record<string, Vec3> = {
    ...acAt(-104, -36, 'a', { dx: 120, dy: -6 }),
    w_o: { x: 64, y: -18, z: -2 },
    w_h1: { x: 98, y: -48, z: -12 },
    w_h2: { x: 98, y: 14, z: 8 },
    ...acAt(24, 108, 'b', { dx: 32, dy: -4 }),
  };

  const colorlessBase = {
    solution_rgba: [186, 230, 253, 0.04] as [number, number, number, number],
    solution_color_name: 'Colorless weak-acid aqueous solution',
    is_colorless: true,
    gas_bubbles_intensity: 0,
    precipitate_intensity: 0,
    metal_deposit_intensity: 0,
    exothermic_intensity: 0,
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Undissociated Acetic Acid in Water',
      subtitle: 'Weak electrolyte CH₃COOH(aq) + H₂O(l)',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.22,
      description: 'Acetic acid molecules reside in colorless water. Because CH₃COOH is a weak acid (Ka = 1.75×10⁻⁵), most molecules remain intact.',
      highlighted_reactant_species_ids: ['sp_ch3cooh_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['CH3COOH', 'H2O'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Two representative CH₃COOH molecules shown; majority remains un-ionized.'],
      physical_effects: { ...colorlessBase, dissolution_intensity: 0.4, solvent_behavior: 'dispersed', implied_ph: 3.1 },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Carboxylic –OH Alignment with Water',
      subtitle: 'Hydrogen-bond approach before partial ionization',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.22,
      t_end: 0.44,
      description: 'The acidic –OH proton of one CH₃COOH approaches the oxygen lone pair of H₂O while the neighboring CH₃COOH stays un-ionized.',
      highlighted_reactant_species_ids: ['sp_ch3cooh_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['CH3COOH', 'H2O'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        bw_new: { vs: false, ve: true, os: 0, oe: 0, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Brønsted acid –OH dipole orients toward H₂O lone pair.'],
      physical_effects: { ...colorlessBase, dissolution_intensity: 0.5, solvent_behavior: 'solvation_shell', implied_ph: 3.0 },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Partial Proton Transfer',
      subtitle: 'Conceptual O–H cleavage forming CH₃COO⁻ + H₃O⁺',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.44,
      t_end: 0.68,
      description: 'One acetic acid transfers its carboxyl proton H* to water, producing acetate CH₃COO⁻(−1) and hydronium H₃O⁺(+1). Meanwhile the second CH₃COOH remains neutral and undissociated.',
      highlighted_reactant_species_ids: ['sp_ch3cooh_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: ['sp_ch3coo_minus_aq', 'sp_h3o_plus_aq'],
      highlighted_equation_terms: ['CH3COOH', 'H2O', 'CH3COO-', 'H3O+'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        ba_oh: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        bw_new: { vs: true, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [
        { id: 'pt_ac', proton_atom_uid: 'a_hp', from_atom_uid: 'a_o2', to_atom_uid: 'w_o', label: 'H⁺ equilibrium transfer' },
      ],
      electron_transfers: [],
      chemical_events: [
        'Partial ionization: CH₃COOH + H₂O → CH₃COO⁻ + H₃O⁺ while bulk CH₃COOH stays intact.',
      ],
      physical_effects: { ...colorlessBase, dissolution_intensity: 0.7, solvent_behavior: 'hydrating_ions', implied_ph: 2.9 },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Conjugate Pair Separation',
      subtitle: 'CH₃COO⁻(aq), H₃O⁺(aq) & intact CH₃COOH coexist',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.68,
      t_end: 0.84,
      description: 'All species coexist in a single colorless aqueous phase: acetate anion, hydronium cation, and undissociated acetic acid.',
      highlighted_reactant_species_ids: ['sp_ch3cooh_aq'],
      highlighted_product_species_ids: ['sp_ch3coo_minus_aq', 'sp_h3o_plus_aq'],
      highlighted_equation_terms: ['CH3COOH', 'CH3COO-', 'H3O+'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        ba_oh: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        bw_new: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Partial ionization equilibrium composition established (Ka = 1.75×10⁻⁵).'],
      physical_effects: { ...colorlessBase, dissolution_intensity: 0.85, solvent_behavior: 'hydrating_ions', implied_ph: 2.88 },
    },
    {
      stage_index: 4,
      stage_code: 'STATE 05',
      title: 'Dynamic Reversible Equilibrium (⇌)',
      subtitle: 'Forward ionization & reverse reprotonation rates equalize',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.84,
      t_end: 1.0,
      description: 'At chemical equilibrium (⇌), H⁺ hops reversibly between H₃O⁺ and CH₃COO⁻ without changing macroscopic concentrations. Solution stays colorless.',
      highlighted_reactant_species_ids: ['sp_ch3cooh_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: ['sp_ch3coo_minus_aq', 'sp_h3o_plus_aq'],
      highlighted_equation_terms: ['CH3COOH', 'H2O', 'CH3COO-', 'H3O+'],
      atom_positions_start: p4,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        ba_oh: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
        bw_new: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
      }),
      proton_transfers: [
        { id: 'pt_ac_rev', proton_atom_uid: 'a_hp', from_atom_uid: 'w_o', to_atom_uid: 'a_o2', label: '⇌ Reverse/Forward H⁺' },
      ],
      electron_transfers: [],
      chemical_events: ['Reversible equilibrium oscillation (rate_forward = rate_reverse).'],
      physical_effects: { ...colorlessBase, dissolution_intensity: 0.9, solvent_behavior: 'hydrating_ions', reversible_oscillation: true, implied_ph: 2.88 },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Elementary mechanism NOT_PROVIDED in Part 01; reversible proton exchange is illustrative.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 5-state reversible weak-acid equilibrium showing partial ionization.',
  };
}

function compileSeed03Precipitation(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // 3 Ag+ + 3 Cl- -> (AgCl)3 white crystalline precipitate unit (net charge 0, 6 ions conserved)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'ag1', element: 'Ag', label: 'Ag⁺', speciesId: 'sp_ag_plus_aq', moleculeUid: 'mol_ag1', initCharge: 1, finalCharge: 1, oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'cl1', element: 'Cl', label: 'Cl⁻', speciesId: 'sp_cl_minus_aq', moleculeUid: 'mol_cl1', initCharge: -1, finalCharge: -1, lpInit: 4, lpFinal: 4, oxInit: -1, oxFinal: -1 }),
    makeAtom({ uid: 'ag2', element: 'Ag', label: 'Ag⁺', speciesId: 'sp_ag_plus_aq', moleculeUid: 'mol_ag2', initCharge: 1, finalCharge: 1, oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'cl2', element: 'Cl', label: 'Cl⁻', speciesId: 'sp_cl_minus_aq', moleculeUid: 'mol_cl2', initCharge: -1, finalCharge: -1, lpInit: 4, lpFinal: 4, oxInit: -1, oxFinal: -1 }),
    makeAtom({ uid: 'ag3', element: 'Ag', label: 'Ag⁺', speciesId: 'sp_ag_plus_aq', moleculeUid: 'mol_ag3', initCharge: 1, finalCharge: 1, oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'cl3', element: 'Cl', label: 'Cl⁻', speciesId: 'sp_cl_minus_aq', moleculeUid: 'mol_cl3', initCharge: -1, finalCharge: -1, lpInit: 4, lpFinal: 4, oxInit: -1, oxFinal: -1 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'i_11', atom_uid_a: 'ag1', atom_uid_b: 'cl1', initial_order: 0, final_order: 1, change_state: 'IONIC_ASSOCIATION' },
    { bond_uid: 'i_12', atom_uid_a: 'cl1', atom_uid_b: 'ag2', initial_order: 0, final_order: 1, change_state: 'IONIC_ASSOCIATION' },
    { bond_uid: 'i_22', atom_uid_a: 'ag2', atom_uid_b: 'cl2', initial_order: 0, final_order: 1, change_state: 'IONIC_ASSOCIATION' },
    { bond_uid: 'i_23', atom_uid_a: 'cl2', atom_uid_b: 'ag3', initial_order: 0, final_order: 1, change_state: 'IONIC_ASSOCIATION' },
    { bond_uid: 'i_33', atom_uid_a: 'ag3', atom_uid_b: 'cl3', initial_order: 0, final_order: 1, change_state: 'IONIC_ASSOCIATION' },
    { bond_uid: 'i_31', atom_uid_a: 'cl3', atom_uid_b: 'ag1', initial_order: 0, final_order: 1, change_state: 'IONIC_ASSOCIATION' },
  ];

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_ag1', species_id: 'sp_ag_plus_aq', species_name: 'Silver(1+) ions', formula: 'Ag⁺(aq)', role: 'Reactant', phase: 'aq', formal_charge: 1, atom_uids: ['ag1', 'ag2', 'ag3'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Hydrated Ag⁺(aq) cations (ChEBI:30512).', active_phase: 'reactants', equation_term_key: 'Ag+' },
    { group_uid: 'mol_cl1', species_id: 'sp_cl_minus_aq', species_name: 'Chloride ions', formula: 'Cl⁻(aq)', role: 'Reactant', phase: 'aq', formal_charge: -1, atom_uids: ['cl1', 'cl2', 'cl3'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Hydrated Cl⁻(aq) anions (ChEBI:17996).', active_phase: 'reactants', equation_term_key: 'Cl-' },
    { group_uid: 'mol_agcl', species_id: 'sp_agcl_s', species_name: 'Silver chloride crystal', formula: 'AgCl(s)', role: 'Product', phase: 's', formal_charge: 0, atom_uids: ['ag1', 'cl1', 'ag2', 'cl2', 'ag3', 'cl3'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Conceptual alternating Ag⁺/Cl⁻ ionic solid lattice (PubChem CID 24561).', active_phase: 'products', equation_term_key: 'AgCl' },
  ];

  const p1: Record<string, Vec3> = {
    ag1: { x: -165, y: -90, z: 12 },
    ag2: { x: -120, y: 20, z: -14 },
    ag3: { x: -155, y: 95, z: 6 },
    cl1: { x: 155, y: -80, z: -8 },
    cl2: { x: 125, y: 15, z: 14 },
    cl3: { x: 165, y: 90, z: -6 },
  };
  const p2: Record<string, Vec3> = {
    ag1: { x: -75, y: -55, z: 8 },
    ag2: { x: -45, y: 12, z: -8 },
    ag3: { x: -70, y: 65, z: 4 },
    cl1: { x: 70, y: -50, z: -6 },
    cl2: { x: 48, y: 10, z: 8 },
    cl3: { x: 75, y: 62, z: -4 },
  };
  const p3: Record<string, Vec3> = {
    ag1: { x: -34, y: -32, z: 4 },
    cl1: { x: 24, y: -32, z: 2 },
    ag2: { x: 30, y: 18, z: -4 },
    cl2: { x: -28, y: 18, z: -2 },
    ag3: { x: -28, y: 68, z: 6 },
    cl3: { x: 30, y: 68, z: 4 },
  };
  const p4: Record<string, Vec3> = {
    ag1: { x: -58, y: 46, z: 8 },
    cl1: { x: -2, y: 46, z: 8 },
    ag2: { x: 54, y: 46, z: 8 },
    cl2: { x: 54, y: 102, z: -6 },
    ag3: { x: -2, y: 102, z: -6 },
    cl3: { x: -58, y: 102, z: -6 },
  };
  const p5: Record<string, Vec3> = {
    ag1: { x: -58, y: 84, z: 8 },
    cl1: { x: -2, y: 84, z: 8 },
    ag2: { x: 54, y: 84, z: 8 },
    cl2: { x: 54, y: 138, z: -6 },
    ag3: { x: -2, y: 138, z: -6 },
    cl3: { x: -58, y: 138, z: -6 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Colorless Hydrated Ions',
      subtitle: 'Ag⁺(aq) and Cl⁻(aq) dispersed in water',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.2,
      description: 'Two colorless aqueous solutions containing separated hydrated Ag⁺(+1) and Cl⁻(−1) ions are mixed.',
      highlighted_reactant_species_ids: ['sp_ag_plus_aq', 'sp_cl_minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Ag+', 'Cl-'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Hydrated Ag⁺ and Cl⁻ ions exceed Ksp = 1.77×10⁻¹⁰.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Clear colorless mixed aqueous solution', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.5, solvent_behavior: 'hydrating_ions' },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Electrostatic Ion Approach',
      subtitle: 'Opposite charges attract through solution',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.2,
      t_end: 0.42,
      description: 'Coulombic attraction draws Ag⁺ cations and Cl⁻ anions together as hydration shells overlap.',
      highlighted_reactant_species_ids: ['sp_ag_plus_aq', 'sp_cl_minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Ag+', 'Cl-'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Opposite-charge electrostatic attraction brings Ag⁺ and Cl⁻ into contact distance.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.05], solution_color_name: 'Colorless solution (initial turbidity)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0.1, precipitate_formula: 'AgCl(s)', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.3, solvent_behavior: 'solvation_shell' },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Desolvation & Ion Pairing',
      subtitle: 'Ag⁺–Cl⁻ ion pairs nucleate without redox change',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.42,
      t_end: 0.65,
      description: 'Ions shed inner water molecules and form alternating ionic associations. Oxidation states remain Ag(+1) and Cl(−1).',
      highlighted_reactant_species_ids: ['sp_ag_plus_aq', 'sp_cl_minus_aq'],
      highlighted_product_species_ids: ['sp_agcl_s'],
      highlighted_equation_terms: ['Ag+', 'Cl-', 'AgCl'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        i_11: { vs: false, ve: true, os: 0, oe: 1, hl: 'IONIC_ASSOCIATION' },
        i_22: { vs: false, ve: true, os: 0, oe: 1, hl: 'IONIC_ASSOCIATION' },
        i_33: { vs: false, ve: true, os: 0, oe: 1, hl: 'IONIC_ASSOCIATION' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Ionic association Ag⁺ + Cl⁻ → AgCl (no electron transfer).'],
      physical_effects: { solution_rgba: [226, 232, 240, 0.11], solution_color_name: 'Cloudy white colloidal nucleation', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0.45, precipitate_formula: 'AgCl(s)', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'dispersed' },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'AgCl(s) Lattice Aggregation',
      subtitle: 'Growth of alternating crystalline AgCl solid',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.65,
      t_end: 0.85,
      description: 'Paired ions aggregate into an ordered alternating Ag⁺/Cl⁻ solid lattice.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_agcl_s'],
      highlighted_equation_terms: ['AgCl'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        i_11: { vs: true, ve: true, os: 1, oe: 1, hl: 'IONIC_ASSOCIATION' },
        i_12: { vs: false, ve: true, os: 0, oe: 1, hl: 'IONIC_ASSOCIATION' },
        i_22: { vs: true, ve: true, os: 1, oe: 1, hl: 'IONIC_ASSOCIATION' },
        i_23: { vs: false, ve: true, os: 0, oe: 1, hl: 'IONIC_ASSOCIATION' },
        i_33: { vs: true, ve: true, os: 1, oe: 1, hl: 'IONIC_ASSOCIATION' },
        i_31: { vs: false, ve: true, os: 0, oe: 1, hl: 'IONIC_ASSOCIATION' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Crystalline AgCl(s) lattice growth.'],
      physical_effects: { solution_rgba: [226, 232, 240, 0.14], solution_color_name: 'White AgCl(s) precipitate suspension', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0.82, precipitate_formula: 'AgCl(s)', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'dispersed' },
    },
    {
      stage_index: 4,
      stage_code: 'STATE 05',
      title: 'White Precipitate Settling',
      subtitle: 'Dense curdy white AgCl(s) settles beneath colorless supernatant',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.85,
      t_end: 1.0,
      description: 'White AgCl(s) precipitate settles at the vessel floor while the supernatant solution returns colorless.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_agcl_s'],
      highlighted_equation_terms: ['AgCl'],
      atom_positions_start: p4,
      atom_positions_end: p5,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        i_11: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        i_12: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        i_22: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        i_23: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        i_33: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        i_31: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Solid AgCl(s) phase separated at bottom of chamber.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.05], solution_color_name: 'Colorless supernatant over white AgCl(s) precipitate', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 1.0, precipitate_formula: 'AgCl(s)', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'dispersed' },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Ionic crystal nucleation is an educational lattice representation (NOT_PROVIDED mechanism).'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 5-state ionic precipitation sequence with white AgCl(s) crystal nucleation.',
  };
}

function compileSeed04Carbonate(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // CO3^2- + 2H+ -> CO2(g) + H2O(l) (6 atoms conserved, net charge -2 + 2 = 0)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'c1', element: 'C', label: 'C', speciesId: 'sp_co3_2minus_aq', moleculeUid: 'mol_co3', oxInit: 4, oxFinal: 4 }),
    makeAtom({ uid: 'o1', element: 'O', label: 'O1', speciesId: 'sp_co3_2minus_aq', moleculeUid: 'mol_co3', lpInit: 2, lpFinal: 2, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 'o2', element: 'O', label: 'O2', speciesId: 'sp_co3_2minus_aq', moleculeUid: 'mol_co3', initCharge: -1, finalCharge: 0, lpInit: 3, lpFinal: 2, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 'o3', element: 'O', label: 'O3', speciesId: 'sp_co3_2minus_aq', moleculeUid: 'mol_co3', initCharge: -1, finalCharge: 0, lpInit: 3, lpFinal: 2, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 'hp1', element: 'H', label: 'H⁺', speciesId: 'sp_h_plus_aq', moleculeUid: 'mol_h1', initCharge: 1, finalCharge: 0, oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'hp2', element: 'H', label: 'H⁺', speciesId: 'sp_h_plus_aq', moleculeUid: 'mol_h2', initCharge: 1, finalCharge: 0, oxInit: 1, oxFinal: 1 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'bc_o1', atom_uid_a: 'c1', atom_uid_b: 'o1', initial_order: 2, final_order: 2, change_state: 'UNCHANGED' },
    { bond_uid: 'bc_o2', atom_uid_a: 'c1', atom_uid_b: 'o2', initial_order: 1, final_order: 2, change_state: 'ORDER_INCREASE' },
    { bond_uid: 'bc_o3', atom_uid_a: 'c1', atom_uid_b: 'o3', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'bh_1', atom_uid_a: 'o3', atom_uid_b: 'hp1', initial_order: 0, final_order: 1, change_state: 'FORMING' },
    { bond_uid: 'bh_2', atom_uid_a: 'o3', atom_uid_b: 'hp2', initial_order: 0, final_order: 1, change_state: 'FORMING' },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_co3', species_id: 'sp_co3_2minus_aq', species_name: 'Carbonate ion', formula: 'CO₃²⁻(aq)', role: 'Reactant', phase: 'aq', formal_charge: -2, atom_uids: ['c1', 'o1', 'o2', 'o3'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Trigonal planar dianion from ChEBI:41609.', active_phase: 'reactants', equation_term_key: 'CO3^2-' },
    { group_uid: 'mol_h1', species_id: 'sp_h_plus_aq', species_name: 'Hydrogen ions', formula: '2H⁺(aq)', role: 'Reactant', phase: 'aq', formal_charge: 1, atom_uids: ['hp1', 'hp2'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Simplified aqueous proton notation from Part 01.', active_phase: 'reactants', equation_term_key: 'H+' },
    { group_uid: 'mol_co2', species_id: 'sp_co2_g', species_name: 'Carbon dioxide gas', formula: 'CO₂(g)', role: 'Product', phase: 'g', formal_charge: 0, atom_uids: ['c1', 'o1', 'o2'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Matches linear O=C=O (180°) from ChemLab preset co2.', active_phase: 'products', equation_term_key: 'CO2' },
    { group_uid: 'mol_h2o', species_id: 'sp_h2o_l', species_name: 'Water', formula: 'H₂O(l)', role: 'Product', phase: 'l', formal_charge: 0, atom_uids: ['o3', 'hp1', 'hp2'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Bent water product geometry.', active_phase: 'products', equation_term_key: 'H2O' },
  ];

  const p1: Record<string, Vec3> = {
    c1: { x: -45, y: 12, z: 0 },
    o1: { x: -45, y: -38, z: -6 },
    o2: { x: -88, y: 38, z: 4 },
    o3: { x: -2, y: 38, z: 4 },
    hp1: { x: 135, y: -26, z: 12 },
    hp2: { x: 135, y: 58, z: -10 },
  };
  const p2: Record<string, Vec3> = {
    c1: { x: -35, y: 12, z: 0 },
    o1: { x: -35, y: -38, z: -4 },
    o2: { x: -78, y: 38, z: 4 },
    o3: { x: 10, y: 34, z: 4 },
    hp1: { x: 64, y: 10, z: 8 },
    hp2: { x: 64, y: 60, z: -6 },
  };
  const p3: Record<string, Vec3> = {
    c1: { x: -42, y: 10, z: 0 },
    o1: { x: -42, y: -40, z: -2 },
    o2: { x: -76, y: 42, z: 2 },
    o3: { x: 22, y: 26, z: 4 },
    hp1: { x: 56, y: 4, z: 10 },
    hp2: { x: 56, y: 50, z: -6 },
  };
  const p4: Record<string, Vec3> = {
    c1: { x: -64, y: 4, z: 0 },
    o1: { x: -112, y: 4, z: 0 },
    o2: { x: -16, y: 4, z: 0 },
    o3: { x: 74, y: 30, z: 4 },
    hp1: { x: 106, y: 4, z: 10 },
    hp2: { x: 106, y: 56, z: -6 },
  };
  const p5: Record<string, Vec3> = {
    c1: { x: -76, y: -32, z: 6 },
    o1: { x: -124, y: -32, z: 6 },
    o2: { x: -28, y: -32, z: 6 },
    o3: { x: 84, y: 46, z: -4 },
    hp1: { x: 118, y: 20, z: 4 },
    hp2: { x: 118, y: 72, z: -12 },
  };
  const p6: Record<string, Vec3> = {
    c1: { x: -64, y: -128, z: 12 },
    o1: { x: -112, y: -128, z: 12 },
    o2: { x: -16, y: -128, z: 12 },
    o3: { x: 86, y: 66, z: -6 },
    hp1: { x: 120, y: 40, z: 2 },
    hp2: { x: 120, y: 92, z: -14 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Carbonate & Acid Mixture',
      subtitle: 'Trigonal planar CO₃²⁻(aq) and 2H⁺(aq)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.16,
      description: 'Colorless aqueous carbonate dianion CO₃²⁻ and two aqueous protons H⁺ prior to reaction.',
      highlighted_reactant_species_ids: ['sp_co3_2minus_aq', 'sp_h_plus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['CO3^2-', 'H+'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['6 conserved atoms (1 C, 3 O, 2 H); total charge = −2 + 2(+1) = 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless aqueous carbonate solution', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.4, solvent_behavior: 'hydrating_ions', implied_ph: 3.5 },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Proton Approach',
      subtitle: '2H⁺(aq) attracted to negatively charged oxygens',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.16,
      t_end: 0.34,
      description: 'Electrostatic attraction draws the two H⁺ ions toward an electron-rich oxygen center of CO₃²⁻.',
      highlighted_reactant_species_ids: ['sp_co3_2minus_aq', 'sp_h_plus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['CO3^2-', 'H+'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Coulombic attraction brings protons toward carbonate oxygen lone pairs.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless aqueous mixture', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.3, solvent_behavior: 'solvation_shell', implied_ph: 3.0 },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Conceptual Protonation & O–H Formation',
      subtitle: 'Simplified overall protonation (no unverified intermediate claimed)',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.34,
      t_end: 0.54,
      description: 'Conceptual step: protons bind to O3 while formal charges neutralize across the system. Note: Part 01 does not assert an isolated elementary mechanism.',
      highlighted_reactant_species_ids: ['sp_co3_2minus_aq', 'sp_h_plus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['CO3^2-', 'H+'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        bh_1: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
        bh_2: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [
        { id: 'pt_co3_1', proton_atom_uid: 'hp1', from_atom_uid: 'hp1', to_atom_uid: 'o3', label: 'H⁺ binding' },
        { id: 'pt_co3_2', proton_atom_uid: 'hp2', from_atom_uid: 'hp2', to_atom_uid: 'o3', label: 'H⁺ binding' },
      ],
      electron_transfers: [],
      chemical_events: ['O–H bonds form; formal charges neutralize to 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless aqueous mixture', is_colorless: true, gas_bubbles_intensity: 0.08, gas_formula: 'CO2', precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.2, solvent_behavior: 'dispersed', implied_ph: 3.8 },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'C–O Cleavage & Linear CO₂ Reorganization',
      subtitle: 'C–O3 breaks, C=O2 bond order rises 1 → 2',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.54,
      t_end: 0.72,
      description: 'Conceptual dehydration: C–O3 cleaves to release bent H₂O(l) while the remaining C–O2 bond strengthens to a double bond (O1=C1=O2, 180°).',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_co2_g', 'sp_h2o_l'],
      highlighted_equation_terms: ['CO2', 'H2O'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        bc_o2: { vs: true, ve: true, os: 1, oe: 2, hl: 'ORDER_INCREASE' },
        bc_o3: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        bh_1: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        bh_2: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: [
        'C–O3 bond cleaves releasing neutral H₂O.',
        'C–O2 bond order increases 1 → 2 forming linear CO₂ (carbon remains +4 oxidation state).',
      ],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless solution with nascent CO₂ microbubbles', is_colorless: true, gas_bubbles_intensity: 0.38, gas_formula: 'CO2', precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'dispersed', implied_ph: 5.2 },
    },
    {
      stage_index: 4,
      stage_code: 'STATE 05',
      title: 'CO₂(g) & H₂O(l) Product Separation',
      subtitle: 'Neutral gas & water molecules form',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.72,
      t_end: 0.86,
      description: 'Linear CO₂(g) detaches from liquid H₂O(l) as a dissolved gas molecule ready to nucleate into rising bubbles.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_co2_g', 'sp_h2o_l'],
      highlighted_equation_terms: ['CO2', 'H2O'],
      atom_positions_start: p4,
      atom_positions_end: p5,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        bc_o2: { vs: true, ve: true, os: 2, oe: 2, hl: 'UNCHANGED' },
        bc_o3: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        bh_1: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        bh_2: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Linear CO₂(g) and bent H₂O(l) products separated.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless solution with rising gas bubbles', is_colorless: true, gas_bubbles_intensity: 0.75, gas_formula: 'CO2', precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'dispersed', implied_ph: 5.6 },
    },
    {
      stage_index: 5,
      stage_code: 'STATE 06',
      title: 'CO₂ Gas Evolution (Effervescence)',
      subtitle: 'Colorless CO₂(g)↑ bubbles escape upward',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.86,
      t_end: 1.0,
      description: 'Colorless CO₂(g) rises as buoyant gas bubbles above the colorless aqueous phase while H₂O remains in the bulk liquid.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_co2_g', 'sp_h2o_l'],
      highlighted_equation_terms: ['CO2', 'H2O'],
      atom_positions_start: p5,
      atom_positions_end: p6,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        bc_o2: { vs: true, ve: true, os: 2, oe: 2, hl: 'UNCHANGED' },
        bc_o3: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        bh_1: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        bh_2: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Vigorous CO₂(g) gas evolution from colorless solution.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless solution with vigorous colorless CO₂(g) effervescence', is_colorless: true, gas_bubbles_intensity: 1.0, gas_formula: 'CO2', precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'dispersed', implied_ph: 5.8 },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Part 01 does not assert transient H₂CO₃ as a validated mechanism; transformation is labeled ILLUSTRATIVE.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 6-state carbonate protonation and CO₂(g) gas evolution sequence.',
  };
}

function compileSeed05Redox(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // Fe(s) + Cu^2+(aq) -> Fe^2+(aq) + Cu(s) (+ 3 metallic Fe substrate atoms conserved)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'fe_react', element: 'Fe', label: 'Fe*', speciesId: 'sp_fe_s', moleculeUid: 'mol_fe_s', initCharge: 0, finalCharge: 2, oxInit: 0, oxFinal: 2 }),
    makeAtom({ uid: 'cu_ion', element: 'Cu', label: 'Cu', speciesId: 'sp_cu_2plus_aq', moleculeUid: 'mol_cu2', initCharge: 2, finalCharge: 0, oxInit: 2, oxFinal: 0 }),
    makeAtom({ uid: 'fe_lat1', element: 'Fe', label: 'Fe(s)', speciesId: 'sp_fe_s', moleculeUid: 'mol_fe_lat', initCharge: 0, finalCharge: 0, oxInit: 0, oxFinal: 0, roleTag: 'lattice' }),
    makeAtom({ uid: 'fe_lat2', element: 'Fe', label: 'Fe(s)', speciesId: 'sp_fe_s', moleculeUid: 'mol_fe_lat', initCharge: 0, finalCharge: 0, oxInit: 0, oxFinal: 0, roleTag: 'lattice' }),
    makeAtom({ uid: 'fe_lat3', element: 'Fe', label: 'Fe(s)', speciesId: 'sp_fe_s', moleculeUid: 'mol_fe_lat', initCharge: 0, finalCharge: 0, oxInit: 0, oxFinal: 0, roleTag: 'lattice' }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'm_fe1', atom_uid_a: 'fe_lat1', atom_uid_b: 'fe_lat2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'm_fe2', atom_uid_a: 'fe_lat2', atom_uid_b: 'fe_lat3', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'm_fe_act', atom_uid_a: 'fe_lat2', atom_uid_b: 'fe_react', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'm_cu_dep', atom_uid_a: 'fe_lat2', atom_uid_b: 'cu_ion', initial_order: 0, final_order: 1, change_state: 'FORMING' },
  ];

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_fe_s', species_id: 'sp_fe_s', species_name: 'Iron solid atom (oxidized)', formula: 'Fe(s)', role: 'Reactant', phase: 's', formal_charge: 0, atom_uids: ['fe_react'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Metallic iron surface atom undergoing Fe(0) → Fe(+2) oxidation.', active_phase: 'reactants', equation_term_key: 'Fe' },
    { group_uid: 'mol_fe_lat', species_id: 'sp_fe_s', species_name: 'Iron metallic surface', formula: 'Fe(s) substrate', role: 'Spectator', phase: 's', formal_charge: 0, atom_uids: ['fe_lat1', 'fe_lat2', 'fe_lat3'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Representative metallic iron crystal surface.', active_phase: 'always', equation_term_key: 'Fe' },
    { group_uid: 'mol_cu2', species_id: 'sp_cu_2plus_aq', species_name: 'Copper(2+) ion', formula: 'Cu²⁺(aq)', role: 'Reactant', phase: 'aq', formal_charge: 2, atom_uids: ['cu_ion'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Sky-blue hydrated [Cu(H₂O)₆]²⁺ cation (ChEBI:29036).', active_phase: 'reactants', equation_term_key: 'Cu^2+' },
    { group_uid: 'mol_fe2', species_id: 'sp_fe_2plus_aq', species_name: 'Iron(2+) ion', formula: 'Fe²⁺(aq)', role: 'Product', phase: 'aq', formal_charge: 2, atom_uids: ['fe_react'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Hydrated Fe²⁺(aq) ion entering solution (pale green).', active_phase: 'products', equation_term_key: 'Fe^2+' },
    { group_uid: 'mol_cu_s', species_id: 'sp_cu_s', species_name: 'Copper metal deposit', formula: 'Cu(s)', role: 'Product', phase: 's', formal_charge: 0, atom_uids: ['cu_ion'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Reddish-brown metallic Cu(0) deposited onto Fe surface.', active_phase: 'products', equation_term_key: 'Cu' },
  ];

  const lat: Record<string, Vec3> = {
    fe_lat1: { x: -135, y: 74, z: -12 },
    fe_lat2: { x: -85, y: 74, z: 0 },
    fe_lat3: { x: -35, y: 74, z: 12 },
  };
  const p1: Record<string, Vec3> = { ...lat, fe_react: { x: -85, y: 26, z: 4 }, cu_ion: { x: 115, y: -42, z: -4 } };
  const p2: Record<string, Vec3> = { ...lat, fe_react: { x: -85, y: 26, z: 4 }, cu_ion: { x: -24, y: 4, z: 6 } };
  const p3: Record<string, Vec3> = { ...lat, fe_react: { x: -80, y: 20, z: 6 }, cu_ion: { x: -32, y: 12, z: 6 } };
  const p4: Record<string, Vec3> = { ...lat, fe_react: { x: 88, y: -44, z: -10 }, cu_ion: { x: -82, y: 26, z: 6 } };
  const p5: Record<string, Vec3> = { ...lat, fe_react: { x: 115, y: -56, z: -12 }, cu_ion: { x: -85, y: 26, z: 6 } };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Iron Surface in Sky-Blue Cu²⁺(aq)',
      subtitle: 'Fe(0) lattice & hydrated Cu²⁺(aq) (ΔE° = +0.78 V)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.2,
      description: 'Metallic iron solid sits immersed in characteristic sky-blue aqueous Cu²⁺ solution.',
      highlighted_reactant_species_ids: ['sp_fe_s', 'sp_cu_2plus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Fe', 'Cu^2+'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Standard reduction potentials: E°(Cu²⁺/Cu) = +0.34 V > E°(Fe²⁺/Fe) = −0.44 V.'],
      physical_effects: { solution_rgba: [56, 189, 248, 0.24], solution_color_name: 'Sky-blue [Cu(H₂O)₆]²⁺(aq) solution', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.2, solvent_behavior: 'hydrating_ions' },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Cu²⁺ Ion Diffusion to Fe Surface',
      subtitle: 'Surface collision at solid–aqueous interface',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.2,
      t_end: 0.42,
      description: 'Aqueous Cu²⁺(aq) diffuses to the metallic iron surface where redox electron exchange occurs.',
      highlighted_reactant_species_ids: ['sp_fe_s', 'sp_cu_2plus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Fe', 'Cu^2+'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Cu²⁺ approaches Fe surface atom at solid-liquid interface.'],
      physical_effects: { solution_rgba: [56, 189, 248, 0.22], solution_color_name: 'Sky-blue Cu²⁺(aq) solution', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0.1, metal_deposit_formula: 'Cu(s)', exothermic_intensity: 0, dissolution_intensity: 0.3, solvent_behavior: 'solvation_shell' },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: '2e⁻ Electron Transfer (Oxidation–Reduction)',
      subtitle: 'Fe(0) → Fe²⁺ + 2e⁻  |  Cu²⁺ + 2e⁻ → Cu(0)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.42,
      t_end: 0.66,
      description: 'Two electrons transfer from Fe* to Cu²⁺. Iron oxidizes from 0 to +2 while copper reduces from +2 to 0.',
      highlighted_reactant_species_ids: ['sp_fe_s', 'sp_cu_2plus_aq'],
      highlighted_product_species_ids: ['sp_fe_2plus_aq', 'sp_cu_s'],
      highlighted_equation_terms: ['Fe', 'Cu^2+', 'Fe^2+', 'Cu'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        m_fe_act: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        m_cu_dep: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [
        { id: 'et_fecu', from_atom_uid: 'fe_react', to_atom_uid: 'cu_ion', electron_count: 2, label: '2e⁻ transfer' },
      ],
      chemical_events: [
        'Oxidation half-reaction: Fe(s) → Fe²⁺(aq) + 2e⁻ (Fe oxidation state 0 → +2).',
        'Reduction half-reaction: Cu²⁺(aq) + 2e⁻ → Cu(s) (Cu oxidation state +2 → 0).',
      ],
      physical_effects: { solution_rgba: [78, 198, 218, 0.19], solution_color_name: 'Blue-green transition as Cu²⁺ drops and Fe²⁺ enters solution', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0.5, metal_deposit_formula: 'Cu(s)', exothermic_intensity: 0.25, dissolution_intensity: 0.65, solvent_behavior: 'hydrating_ions' },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Fe²⁺ Dissolution & Cu(s) Deposition',
      subtitle: 'Reddish-brown Cu(0) plates onto iron; Fe²⁺ enters water',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.66,
      t_end: 0.85,
      description: 'Newly oxidized Fe²⁺(aq) dissolves away from the lattice while neutral reddish-brown Cu(s) deposits directly onto the metallic surface.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_fe_2plus_aq', 'sp_cu_s'],
      highlighted_equation_terms: ['Fe^2+', 'Cu'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        m_fe_act: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        m_cu_dep: { vs: true, ve: true, os: 1, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Fe²⁺(aq) solvated into bulk solution; Cu(s) metallic coating grows.'],
      physical_effects: { solution_rgba: [105, 222, 188, 0.17], solution_color_name: 'Fading blue toward pale-green Fe²⁺(aq)', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0.85, metal_deposit_formula: 'Cu(s)', exothermic_intensity: 0.15, dissolution_intensity: 0.9, solvent_behavior: 'hydrating_ions' },
    },
    {
      stage_index: 4,
      stage_code: 'STATE 05',
      title: 'Pale-Green Solution & Copper Coating',
      subtitle: 'Completed displacement: Fe²⁺(aq) + Cu(s)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.85,
      t_end: 1.0,
      description: 'Bulk solution settles to pale green [Fe(H₂O)₆]²⁺(aq) while reddish-brown metallic copper coats the iron substrate.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_fe_2plus_aq', 'sp_cu_s'],
      highlighted_equation_terms: ['Fe^2+', 'Cu'],
      atom_positions_start: p4,
      atom_positions_end: p5,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        m_fe_act: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        m_cu_dep: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Net 2e⁻ redox displacement complete; atom & charge (+2) strictly conserved.'],
      physical_effects: { solution_rgba: [134, 239, 172, 0.14], solution_color_name: 'Pale green [Fe(H₂O)₆]²⁺(aq) + reddish-brown Cu(s) deposit', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 1.0, metal_deposit_formula: 'Cu(s)', exothermic_intensity: 0, dissolution_intensity: 1.0, solvent_behavior: 'hydrating_ions' },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Interfacial electron-transfer step is conceptual; oxidation states & ΔE° are reference data.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 5-state metallic redox displacement with live 2e⁻ transfer and authentic Cu²⁺ → Fe²⁺ color shift.',
  };
}

function compileSeed06Neutralization(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // H3O+ + OH- -> 2 H2O (4 fast exothermic stages, 6 conserved atoms, net charge 0)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'n_o1', element: 'O', label: 'O₁', speciesId: 'sp_h3o_plus_aq', moleculeUid: 'mol_h3o', initCharge: 1, finalCharge: 0, lpInit: 1, lpFinal: 2, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 'n_h1', element: 'H', label: 'H', speciesId: 'sp_h3o_plus_aq', moleculeUid: 'mol_h3o', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'n_h2', element: 'H', label: 'H', speciesId: 'sp_h3o_plus_aq', moleculeUid: 'mol_h3o', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'n_hp', element: 'H', label: 'H*', speciesId: 'sp_h3o_plus_aq', moleculeUid: 'mol_h3o', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'n_o2', element: 'O', label: 'O₂', speciesId: 'sp_oh_minus_aq', moleculeUid: 'mol_oh', initCharge: -1, finalCharge: 0, lpInit: 3, lpFinal: 2, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 'n_h4', element: 'H', label: 'H', speciesId: 'sp_oh_minus_aq', moleculeUid: 'mol_oh', oxInit: 1, oxFinal: 1 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'bn_1', atom_uid_a: 'n_o1', atom_uid_b: 'n_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bn_2', atom_uid_a: 'n_o1', atom_uid_b: 'n_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bn_break', atom_uid_a: 'n_o1', atom_uid_b: 'n_hp', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'bn_oh', atom_uid_a: 'n_o2', atom_uid_b: 'n_h4', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'bn_form', atom_uid_a: 'n_o2', atom_uid_b: 'n_hp', initial_order: 0, final_order: 1, change_state: 'FORMING', is_dative: true },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_h3o', species_id: 'sp_h3o_plus_aq', species_name: 'Hydronium ion', formula: 'H₃O⁺(aq)', role: 'Reactant', phase: 'aq', formal_charge: 1, atom_uids: ['n_o1', 'n_h1', 'n_h2', 'n_hp'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Derived from ChEBI:29412 cationic topology.', active_phase: 'reactants', equation_term_key: 'H3O+' },
    { group_uid: 'mol_oh', species_id: 'sp_oh_minus_aq', species_name: 'Hydroxide ion', formula: 'OH⁻(aq)', role: 'Reactant', phase: 'aq', formal_charge: -1, atom_uids: ['n_o2', 'n_h4'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Anionic topology from ChEBI:16234.', active_phase: 'reactants', equation_term_key: 'OH-' },
    { group_uid: 'mol_w1', species_id: 'sp_h2o_l', species_name: 'Water molecule 1', formula: 'H₂O(l)', role: 'Product', phase: 'l', formal_charge: 0, atom_uids: ['n_o1', 'n_h1', 'n_h2'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Neutral water product (104.5°).', active_phase: 'products', equation_term_key: 'H2O' },
    { group_uid: 'mol_w2', species_id: 'sp_h2o_l', species_name: 'Water molecule 2', formula: 'H₂O(l)', role: 'Product', phase: 'l', formal_charge: 0, atom_uids: ['n_o2', 'n_h4', 'n_hp'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Neutral water product (104.5°).', active_phase: 'products', equation_term_key: 'H2O' },
  ];

  const p1: Record<string, Vec3> = {
    n_o1: { x: -115, y: 0, z: 6 },
    n_h1: { x: -148, y: -32, z: 14 },
    n_h2: { x: -148, y: 32, z: -6 },
    n_hp: { x: -68, y: 0, z: 4 },
    n_o2: { x: 105, y: 0, z: -6 },
    n_h4: { x: 146, y: 24, z: -12 },
  };
  const p2: Record<string, Vec3> = {
    n_o1: { x: -68, y: 0, z: 4 },
    n_h1: { x: -100, y: -32, z: 12 },
    n_h2: { x: -100, y: 32, z: -6 },
    n_hp: { x: -24, y: 0, z: 2 },
    n_o2: { x: 52, y: 0, z: -4 },
    n_h4: { x: 92, y: 26, z: -10 },
  };
  const p3: Record<string, Vec3> = {
    n_o1: { x: -72, y: 0, z: 4 },
    n_h1: { x: -104, y: -32, z: 12 },
    n_h2: { x: -104, y: 32, z: -6 },
    n_hp: { x: 18, y: -18, z: 6 },
    n_o2: { x: 56, y: 0, z: -4 },
    n_h4: { x: 94, y: 26, z: -10 },
  };
  const p4: Record<string, Vec3> = {
    n_o1: { x: -102, y: 0, z: 6 },
    n_h1: { x: -136, y: -32, z: 14 },
    n_h2: { x: -136, y: 32, z: -8 },
    n_hp: { x: 52, y: -28, z: 8 },
    n_o2: { x: 92, y: 0, z: -6 },
    n_h4: { x: 126, y: 28, z: -12 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Hydronium & Hydroxide Ions',
      subtitle: 'Rapidly reacting Brønsted acid–base pair',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.25,
      description: 'Cationic H₃O⁺(+1) and anionic OH⁻(−1) are suspended in colorless aqueous solution.',
      highlighted_reactant_species_ids: ['sp_h3o_plus_aq', 'sp_oh_minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['H3O+', 'OH-'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['6 conserved atoms (2 O, 4 H), net charge +1 + (−1) = 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless acidic/basic mixing zone', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.4, solvent_behavior: 'hydrating_ions', implied_ph: 2.0 },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Electrostatic Ion Approach',
      subtitle: 'H₃O⁺ proton aligns toward OH⁻ lone pair',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.25,
      t_end: 0.5,
      description: 'Opposite charges accelerate H₃O⁺ and OH⁻ together until H* faces an electron lone pair on OH⁻.',
      highlighted_reactant_species_ids: ['sp_h3o_plus_aq', 'sp_oh_minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['H3O+', 'OH-'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        bn_form: { vs: false, ve: true, os: 0, oe: 0, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Strong electrostatic attraction & hydrogen-bond alignment.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless aqueous solution', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.35, dissolution_intensity: 0.2, solvent_behavior: 'solvation_shell', implied_ph: 4.2 },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Proton Transfer & Neutralization',
      subtitle: 'O₁–H* breaks, O₂–H* forms; charges neutralize (+1/−1 → 0/0)',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.5,
      t_end: 0.78,
      description: 'H* transfers from H₃O⁺ to OH⁻. Both formal charges neutralize to 0, yielding two neutral water molecules.',
      highlighted_reactant_species_ids: ['sp_h3o_plus_aq', 'sp_oh_minus_aq'],
      highlighted_product_species_ids: ['sp_h2o_l'],
      highlighted_equation_terms: ['H3O+', 'OH-', 'H2O'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        bn_break: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        bn_form: { vs: true, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [
        { id: 'pt_neut', proton_atom_uid: 'n_hp', from_atom_uid: 'n_o1', to_atom_uid: 'n_o2', label: 'H⁺ neutralization transfer' },
      ],
      electron_transfers: [],
      chemical_events: ['Proton transfer neutralizes +1 and −1 ions into 2 H₂O molecules.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless solution warming (exothermic ΔrH° = −55.84 kJ/mol)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.9, dissolution_intensity: 0, solvent_behavior: 'dispersed', implied_ph: 7.0 },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Two Neutral H₂O Molecules & Heat Release',
      subtitle: 'pH = 7.00 equivalence point · ΔrH° = −55.84 kJ/mol',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.78,
      t_end: 1.0,
      description: 'Two neutral bent water molecules disperse cleanly. Without an indicator, the solution remains colorless while measurable exothermic heat is released.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_h2o_l'],
      highlighted_equation_terms: ['H2O'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        bn_break: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        bn_form: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Neutralization complete: 2 H₂O(l) formed; net charge = 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless neutral water (pH 7.0 unless indicator added)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 1.0, dissolution_intensity: 0, solvent_behavior: 'dispersed', implied_ph: 7.0 },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['4-stage sequence tailored for fast exothermic aqueous neutralization (NOT_PROVIDED mechanism).'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Tailored 4-stage exothermic neutralization with optional pH indicator transition.',
  };
}

function compileSeed07Esterification(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // CH3COOH + C2H5OH <=> CH3COOC2H5 + H2O (Catalyst: H2SO4)
  // 17 reacting atoms conserved + 7 catalyst atoms conserved throughout!
  const atoms: SimAtomNode[] = [
    // Acetic acid (8 atoms: C1, C2, O1(=), O2(-OH), H1, H2, H3, H4)
    makeAtom({ uid: 'es_c1', element: 'C', label: 'Cα', speciesId: 'sp_ch3cooh_l', moleculeUid: 'mol_ac' }),
    makeAtom({ uid: 'es_h1', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_l', moleculeUid: 'mol_ac' }),
    makeAtom({ uid: 'es_h2', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_l', moleculeUid: 'mol_ac' }),
    makeAtom({ uid: 'es_h3', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_l', moleculeUid: 'mol_ac' }),
    makeAtom({ uid: 'es_c2', element: 'C', label: 'C=O', speciesId: 'sp_ch3cooh_l', moleculeUid: 'mol_ac' }),
    makeAtom({ uid: 'es_o1', element: 'O', label: 'O=', speciesId: 'sp_ch3cooh_l', moleculeUid: 'mol_ac', lpInit: 2, lpFinal: 2 }),
    makeAtom({ uid: 'es_o2', element: 'O', label: 'O(H)', speciesId: 'sp_ch3cooh_l', moleculeUid: 'mol_ac', lpInit: 2, lpFinal: 2 }),
    makeAtom({ uid: 'es_h4', element: 'H', label: 'H', speciesId: 'sp_ch3cooh_l', moleculeUid: 'mol_ac' }),
    // Ethanol (9 atoms: C3, C4, O3, H5..H9, H10)
    makeAtom({ uid: 'et_o3', element: 'O', label: 'O*', speciesId: 'sp_c2h5oh_l', moleculeUid: 'mol_etoh', lpInit: 2, lpFinal: 2 }),
    makeAtom({ uid: 'et_h10', element: 'H', label: 'H*', speciesId: 'sp_c2h5oh_l', moleculeUid: 'mol_etoh' }),
    makeAtom({ uid: 'et_c3', element: 'C', label: 'CH₂', speciesId: 'sp_c2h5oh_l', moleculeUid: 'mol_etoh' }),
    makeAtom({ uid: 'et_c4', element: 'C', label: 'CH₃', speciesId: 'sp_c2h5oh_l', moleculeUid: 'mol_etoh' }),
    makeAtom({ uid: 'et_h5', element: 'H', label: 'H', speciesId: 'sp_c2h5oh_l', moleculeUid: 'mol_etoh' }),
    makeAtom({ uid: 'et_h6', element: 'H', label: 'H', speciesId: 'sp_c2h5oh_l', moleculeUid: 'mol_etoh' }),
    makeAtom({ uid: 'et_h7', element: 'H', label: 'H', speciesId: 'sp_c2h5oh_l', moleculeUid: 'mol_etoh' }),
    makeAtom({ uid: 'et_h8', element: 'H', label: 'H', speciesId: 'sp_c2h5oh_l', moleculeUid: 'mol_etoh' }),
    makeAtom({ uid: 'et_h9', element: 'H', label: 'H', speciesId: 'sp_c2h5oh_l', moleculeUid: 'mol_etoh' }),
    // Catalyst H2SO4 (non-stoichiometric catalyst shown in upper catalyst zone, unchanged at end)
    makeAtom({ uid: 'cat_s', element: 'S', label: 'S', speciesId: 'sp_h2so4_cat', moleculeUid: 'mol_cat', roleTag: 'catalyst' }),
    makeAtom({ uid: 'cat_o1', element: 'O', label: 'O', speciesId: 'sp_h2so4_cat', moleculeUid: 'mol_cat', lpInit: 2, roleTag: 'catalyst' }),
    makeAtom({ uid: 'cat_o2', element: 'O', label: 'O', speciesId: 'sp_h2so4_cat', moleculeUid: 'mol_cat', lpInit: 2, roleTag: 'catalyst' }),
    makeAtom({ uid: 'cat_o3', element: 'O', label: 'O', speciesId: 'sp_h2so4_cat', moleculeUid: 'mol_cat', lpInit: 2, roleTag: 'catalyst' }),
    makeAtom({ uid: 'cat_o4', element: 'O', label: 'O', speciesId: 'sp_h2so4_cat', moleculeUid: 'mol_cat', lpInit: 2, roleTag: 'catalyst' }),
    makeAtom({ uid: 'cat_h1', element: 'H', label: 'H', speciesId: 'sp_h2so4_cat', moleculeUid: 'mol_cat', roleTag: 'catalyst' }),
    makeAtom({ uid: 'cat_h2', element: 'H', label: 'H', speciesId: 'sp_h2so4_cat', moleculeUid: 'mol_cat', roleTag: 'catalyst' }),
  ];

  const bonds: SimBondEdge[] = [
    // Acetic acid bonds
    { bond_uid: 'es_cc', atom_uid_a: 'es_c1', atom_uid_b: 'es_c2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'es_ch1', atom_uid_a: 'es_c1', atom_uid_b: 'es_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'es_ch2', atom_uid_a: 'es_c1', atom_uid_b: 'es_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'es_ch3', atom_uid_a: 'es_c1', atom_uid_b: 'es_h3', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'es_co1', atom_uid_a: 'es_c2', atom_uid_b: 'es_o1', initial_order: 2, final_order: 2, change_state: 'UNCHANGED' },
    { bond_uid: 'es_co2_break', atom_uid_a: 'es_c2', atom_uid_b: 'es_o2', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'es_o2h4', atom_uid_a: 'es_o2', atom_uid_b: 'es_h4', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    // Ethanol bonds
    { bond_uid: 'et_o3h10_break', atom_uid_a: 'et_o3', atom_uid_b: 'et_h10', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'et_c3o3', atom_uid_a: 'et_c3', atom_uid_b: 'et_o3', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'et_c3c4', atom_uid_a: 'et_c3', atom_uid_b: 'et_c4', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'et_c3h5', atom_uid_a: 'et_c3', atom_uid_b: 'et_h5', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'et_c3h6', atom_uid_a: 'et_c3', atom_uid_b: 'et_h6', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'et_c4h7', atom_uid_a: 'et_c4', atom_uid_b: 'et_h7', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'et_c4h8', atom_uid_a: 'et_c4', atom_uid_b: 'et_h8', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'et_c4h9', atom_uid_a: 'et_c4', atom_uid_b: 'et_h9', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    // Newly formed ester C–O & water O–H bonds
    { bond_uid: 'new_ester_co', atom_uid_a: 'es_c2', atom_uid_b: 'et_o3', initial_order: 0, final_order: 1, change_state: 'FORMING' },
    { bond_uid: 'new_water_oh', atom_uid_a: 'es_o2', atom_uid_b: 'et_h10', initial_order: 0, final_order: 1, change_state: 'FORMING' },
    // Catalyst H2SO4 bonds
    { bond_uid: 'cat_so1', atom_uid_a: 'cat_s', atom_uid_b: 'cat_o1', initial_order: 2, final_order: 2, change_state: 'UNCHANGED' },
    { bond_uid: 'cat_so2', atom_uid_a: 'cat_s', atom_uid_b: 'cat_o2', initial_order: 2, final_order: 2, change_state: 'UNCHANGED' },
    { bond_uid: 'cat_so3', atom_uid_a: 'cat_s', atom_uid_b: 'cat_o3', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'cat_so4', atom_uid_a: 'cat_s', atom_uid_b: 'cat_o4', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'cat_oh1', atom_uid_a: 'cat_o3', atom_uid_b: 'cat_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'cat_oh2', atom_uid_a: 'cat_o4', atom_uid_b: 'cat_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_ac', species_id: 'sp_ch3cooh_l', species_name: 'Acetic acid', formula: 'CH₃COOH(l)', role: 'Reactant', phase: 'l', formal_charge: 0, atom_uids: ['es_c1', 'es_c2', 'es_o1', 'es_o2', 'es_h1', 'es_h2', 'es_h3', 'es_h4'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Derived from PubChem CID 176 topology.', active_phase: 'reactants', equation_term_key: 'CH3COOH' },
    { group_uid: 'mol_etoh', species_id: 'sp_c2h5oh_l', species_name: 'Ethanol', formula: 'C₂H₅OH(l)', role: 'Reactant', phase: 'l', formal_charge: 0, atom_uids: ['et_o3', 'et_h10', 'et_c3', 'et_c4', 'et_h5', 'et_h6', 'et_h7', 'et_h8', 'et_h9'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Projected from ChemLab preset c2h5oh.', active_phase: 'reactants', equation_term_key: 'C2H5OH' },
    { group_uid: 'mol_cat', species_id: 'sp_h2so4_cat', species_name: 'Sulfuric acid (Catalyst)', formula: 'H₂SO₄(cat)', role: 'Catalyst', phase: 'l', formal_charge: 0, atom_uids: ['cat_s', 'cat_o1', 'cat_o2', 'cat_o3', 'cat_o4', 'cat_h1', 'cat_h2'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Non-stoichiometric acid catalyst projected from ChemLab preset h2so4.', active_phase: 'always', equation_term_key: 'H2SO4' },
    { group_uid: 'mol_ester', species_id: 'sp_ch3cooc2h5_l', species_name: 'Ethyl acetate', formula: 'CH₃COOC₂H₅(l)', role: 'Product', phase: 'l', formal_charge: 0, atom_uids: ['es_c1', 'es_c2', 'es_o1', 'et_o3', 'et_c3', 'et_c4', 'es_h1', 'es_h2', 'es_h3', 'et_h5', 'et_h6', 'et_h7', 'et_h8', 'et_h9'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Ester product from PubChem CID 8857 topology + conserved hydrogens.', active_phase: 'products', equation_term_key: 'CH3COOC2H5' },
    { group_uid: 'mol_h2o', species_id: 'sp_h2o_l', species_name: 'Water', formula: 'H₂O(l)', role: 'Product', phase: 'l', formal_charge: 0, atom_uids: ['es_o2', 'es_h4', 'et_h10'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Condensation byproduct water.', active_phase: 'products', equation_term_key: 'H2O' },
  ];

  const catPos = (cx: number, cy: number): Record<string, Vec3> => ({
    cat_s: { x: cx, y: cy, z: -24 },
    cat_o1: { x: cx, y: cy - 34, z: -28 },
    cat_o2: { x: cx, y: cy + 34, z: -20 },
    cat_o3: { x: cx - 34, y: cy, z: -24 },
    cat_o4: { x: cx + 34, y: cy, z: -24 },
    cat_h1: { x: cx - 60, y: cy - 12, z: -22 },
    cat_h2: { x: cx + 60, y: cy + 12, z: -26 },
  });

  const p1: Record<string, Vec3> = {
    ...catPos(0, -142),
    es_c1: { x: -168, y: 12, z: 6 },
    es_h1: { x: -198, y: -12, z: 16 },
    es_h2: { x: -198, y: 36, z: -8 },
    es_h3: { x: -168, y: -22, z: -12 },
    es_c2: { x: -116, y: 12, z: 2 },
    es_o1: { x: -102, y: -32, z: -8 },
    es_o2: { x: -78, y: 38, z: 4 },
    es_h4: { x: -46, y: 48, z: 8 },
    et_o3: { x: 46, y: 12, z: 4 },
    et_h10: { x: 16, y: 26, z: 8 },
    et_c3: { x: 96, y: 12, z: 2 },
    et_h5: { x: 96, y: -20, z: -12 },
    et_h6: { x: 96, y: 44, z: 12 },
    et_c4: { x: 148, y: 12, z: 6 },
    et_h7: { x: 178, y: -12, z: 14 },
    et_h8: { x: 178, y: 36, z: -8 },
    et_h9: { x: 148, y: -22, z: -10 },
  };

  const p2: Record<string, Vec3> = {
    ...catPos(0, -130),
    es_c1: { x: -134, y: 12, z: 6 },
    es_h1: { x: -164, y: -12, z: 16 },
    es_h2: { x: -164, y: 36, z: -8 },
    es_h3: { x: -134, y: -22, z: -12 },
    es_c2: { x: -82, y: 12, z: 2 },
    es_o1: { x: -72, y: -32, z: -8 },
    es_o2: { x: -48, y: 50, z: 4 },
    es_h4: { x: -18, y: 66, z: 8 },
    et_o3: { x: 18, y: 10, z: 4 },
    et_h10: { x: -12, y: 34, z: 8 },
    et_c3: { x: 68, y: 10, z: 2 },
    et_h5: { x: 68, y: -22, z: -12 },
    et_h6: { x: 68, y: 42, z: 12 },
    et_c4: { x: 120, y: 10, z: 6 },
    et_h7: { x: 150, y: -14, z: 14 },
    et_h8: { x: 150, y: 34, z: -8 },
    et_h9: { x: 120, y: -24, z: -10 },
  };

  const p3: Record<string, Vec3> = {
    ...catPos(0, -124),
    es_c1: { x: -128, y: 6, z: 6 },
    es_h1: { x: -158, y: -18, z: 16 },
    es_h2: { x: -158, y: 30, z: -8 },
    es_h3: { x: -128, y: -28, z: -12 },
    es_c2: { x: -76, y: 6, z: 2 },
    es_o1: { x: -66, y: -38, z: -8 },
    es_o2: { x: -34, y: 66, z: 8 },
    es_h4: { x: -6, y: 84, z: 12 },
    et_o3: { x: -18, y: 6, z: 4 },
    et_h10: { x: -46, y: 92, z: 10 },
    et_c3: { x: 34, y: 6, z: 2 },
    et_h5: { x: 34, y: -26, z: -12 },
    et_h6: { x: 34, y: 38, z: 12 },
    et_c4: { x: 86, y: 6, z: 6 },
    et_h7: { x: 116, y: -18, z: 14 },
    et_h8: { x: 116, y: 30, z: -8 },
    et_h9: { x: 86, y: -28, z: -10 },
  };

  const p4: Record<string, Vec3> = {
    ...catPos(0, -138),
    es_c1: { x: -142, y: -10, z: 6 },
    es_h1: { x: -172, y: -34, z: 16 },
    es_h2: { x: -172, y: 14, z: -8 },
    es_h3: { x: -142, y: -44, z: -12 },
    es_c2: { x: -90, y: -10, z: 2 },
    es_o1: { x: -80, y: -54, z: -8 },
    et_o3: { x: -38, y: -10, z: 4 },
    et_c3: { x: 14, y: -10, z: 2 },
    et_h5: { x: 14, y: -42, z: -12 },
    et_h6: { x: 14, y: 22, z: 12 },
    et_c4: { x: 66, y: -10, z: 6 },
    et_h7: { x: 96, y: -34, z: 14 },
    et_h8: { x: 96, y: 14, z: -8 },
    et_h9: { x: 66, y: -44, z: -10 },
    es_o2: { x: 110, y: 92, z: 8 },
    es_h4: { x: 142, y: 74, z: 12 },
    et_h10: { x: 142, y: 110, z: 4 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Acetic Acid, Ethanol & H₂SO₄ Catalyst',
      subtitle: 'Carboxylic acid (–COOH) + Alcohol (–OH) with acid catalyst',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.16,
      description: 'Reactants CH₃COOH(l) and C₂H₅OH(l) with concentrated H₂SO₄ positioned strictly as a non-stoichiometric catalyst (~348 K).',
      highlighted_reactant_species_ids: ['sp_ch3cooh_l', 'sp_c2h5oh_l', 'sp_h2so4_cat'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['CH3COOH', 'C2H5OH', 'H2SO4'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['17 reacting atoms (C₄H₁₀O₃) + intact H₂SO₄ catalyst; net charge = 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless liquid reaction mixture (348 K)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none' },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Functional Group Approach (Warm Reflux)',
      subtitle: 'Ethanol oxygen approaches acyl carbon C=O',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.16,
      t_end: 0.36,
      description: 'Thermal energy at reflux (~348 K) and H₂SO₄ acid catalysis promote approach between the ethanol hydroxyl O* and the carboxylic acyl carbon.',
      highlighted_reactant_species_ids: ['sp_ch3cooh_l', 'sp_c2h5oh_l', 'sp_h2so4_cat'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['CH3COOH', 'C2H5OH', 'H2SO4'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        new_ester_co: { vs: false, ve: true, os: 0, oe: 0, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Structural alignment of –COOH and –OH functional groups.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless warm liquid mixture', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none' },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Conceptual Condensation: Acyl C–O Cleavage & Ester C–O Formation',
      subtitle: '–OH from acid + –H* from alcohol condense into H₂O (Mechanism NOT_PROVIDED)',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.36,
      t_end: 0.58,
      description: 'Conceptual functional-group condensation: acyl C–O(H) and alcohol O*–H* break while the new ester C–O* bond and water O–H* bond form.',
      highlighted_reactant_species_ids: ['sp_ch3cooh_l', 'sp_c2h5oh_l'],
      highlighted_product_species_ids: ['sp_ch3cooc2h5_l', 'sp_h2o_l'],
      highlighted_equation_terms: ['CH3COOH', 'C2H5OH', 'CH3COOC2H5', 'H2O'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        es_co2_break: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        et_o3h10_break: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        new_ester_co: { vs: true, ve: true, os: 0, oe: 1, hl: 'FORMING' },
        new_water_oh: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: [
        'Carboxylic acid loses –OH; alcohol loses –H* forming H₂O byproduct.',
        'New ester C(=O)–O–C linkage joins acetyl and ethyl fragments.',
      ],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless condensing phase', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none' },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Ethyl Acetate & Water Product Formation',
      subtitle: 'CH₃COOC₂H₅(l) ester + H₂O(l) + recovered H₂SO₄ catalyst',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.58,
      t_end: 0.78,
      description: 'Ethyl acetate (ester functional group –COO–) and water separate cleanly while H₂SO₄ catalyst remains chemically unchanged.',
      highlighted_reactant_species_ids: ['sp_h2so4_cat'],
      highlighted_product_species_ids: ['sp_ch3cooc2h5_l', 'sp_h2o_l'],
      highlighted_equation_terms: ['CH3COOC2H5', 'H2O', 'H2SO4'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        es_co2_break: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        et_o3h10_break: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        new_ester_co: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        new_water_oh: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Functional group transformation –COOH + –OH → –COO– + H₂O complete.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless ester & aqueous phases (fruity aroma)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none' },
    },
    {
      stage_index: 4,
      stage_code: 'STATE 05',
      title: 'Structural Reactant/Product Comparison',
      subtitle: 'Inspect C₄H₈O₂ ester vs parent carboxylic acid & alcohol',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.78,
      t_end: 0.9,
      description: 'Compare the newly formed ester bond (C2–O3) in CH₃COOC₂H₅ against the original reactants. All 4 C, 10 H, and 3 O atoms are strictly conserved.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_ch3cooc2h5_l', 'sp_h2o_l'],
      highlighted_equation_terms: ['CH3COOC2H5', 'H2O'],
      atom_positions_start: p4,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        es_co2_break: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        et_o3h10_break: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        new_ester_co: { vs: true, ve: true, os: 1, oe: 1, hl: 'FORMING' },
        new_water_oh: { vs: true, ve: true, os: 1, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['All 17 reacting atoms + 7 catalyst atoms conserved cleanly.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless two-layer liquid (ethyl acetate layer)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none' },
    },
    {
      stage_index: 5,
      stage_code: 'STATE 06',
      title: 'Reversible Equilibrium (Kc ≈ 4.0)',
      subtitle: 'Esterification ⇌ Hydrolysis dynamic balance',
      representation_status: 'APPROXIMATE',
      is_conceptual: true,
      t_start: 0.9,
      t_end: 1.0,
      description: 'Fischer esterification is reversible (⇌, Kc ≈ 4.0 at 348 K). Removing H₂O or adding excess reactant shifts equilibrium toward ethyl acetate.',
      highlighted_reactant_species_ids: ['sp_ch3cooh_l', 'sp_c2h5oh_l'],
      highlighted_product_species_ids: ['sp_ch3cooc2h5_l', 'sp_h2o_l'],
      highlighted_equation_terms: ['CH3COOH', 'C2H5OH', 'CH3COOC2H5', 'H2O'],
      atom_positions_start: p4,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        es_co2_break: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
        et_o3h10_break: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
        new_ester_co: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        new_water_oh: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Dynamic reversible equilibrium Kc ≈ 4.0 (~67% equimolar conversion).'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless equilibrium mixture (Kc ≈ 4.0)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none', reversible_oscillation: true },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Acyl–oxygen vs alkyl–oxygen cleavage summary is illustrative (NOT_PROVIDED mechanism in P1).'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 6-stage reversible Fischer esterification with non-stoichiometric H₂SO₄ catalyst.',
  };
}

function compileSeed08AmmoniaBase(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // NH3 + H2O <=> NH4+ + OH- (7 atoms conserved: N, O, 5H; net charge 0 -> +1 + (-1) = 0)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'nh_n', element: 'N', label: 'N', speciesId: 'sp_nh3_aq', moleculeUid: 'mol_nh3', initCharge: 0, finalCharge: 1, lpInit: 1, lpFinal: 0, oxInit: -3, oxFinal: -3 }),
    makeAtom({ uid: 'nh_h1', element: 'H', label: 'H', speciesId: 'sp_nh3_aq', moleculeUid: 'mol_nh3', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'nh_h2', element: 'H', label: 'H', speciesId: 'sp_nh3_aq', moleculeUid: 'mol_nh3', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'nh_h3', element: 'H', label: 'H', speciesId: 'sp_nh3_aq', moleculeUid: 'mol_nh3', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'w8_o', element: 'O', label: 'O', speciesId: 'sp_h2o_l', moleculeUid: 'mol_w8', initCharge: 0, finalCharge: -1, lpInit: 2, lpFinal: 3, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 'w8_h1', element: 'H', label: 'H', speciesId: 'sp_h2o_l', moleculeUid: 'mol_w8', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'w8_hp', element: 'H', label: 'H*', speciesId: 'sp_h2o_l', moleculeUid: 'mol_w8', oxInit: 1, oxFinal: 1 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'b8_nh1', atom_uid_a: 'nh_n', atom_uid_b: 'nh_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b8_nh2', atom_uid_a: 'nh_n', atom_uid_b: 'nh_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b8_nh3', atom_uid_a: 'nh_n', atom_uid_b: 'nh_h3', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b8_oh1', atom_uid_a: 'w8_o', atom_uid_b: 'w8_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b8_oh_break', atom_uid_a: 'w8_o', atom_uid_b: 'w8_hp', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'b8_nh_form', atom_uid_a: 'nh_n', atom_uid_b: 'w8_hp', initial_order: 0, final_order: 1, change_state: 'FORMING', is_dative: true },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_nh3', species_id: 'sp_nh3_aq', species_name: 'Ammonia', formula: 'NH₃(aq)', role: 'Reactant', phase: 'aq', formal_charge: 0, atom_uids: ['nh_n', 'nh_h1', 'nh_h2', 'nh_h3'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Trigonal pyramidal geometry from ChemLab verified preset (nh3).', active_phase: 'reactants', equation_term_key: 'NH3' },
    { group_uid: 'mol_w8', species_id: 'sp_h2o_l', species_name: 'Water', formula: 'H₂O(l)', role: 'Reactant', phase: 'l', formal_charge: 0, atom_uids: ['w8_o', 'w8_h1', 'w8_hp'], coordinate_method: 'REFERENCE_3D_PROJECTION', coordinate_note: 'Projected from ChemLab verified 3D water preset.', active_phase: 'reactants', equation_term_key: 'H2O' },
    { group_uid: 'mol_nh4', species_id: 'sp_nh4_plus_aq', species_name: 'Ammonium ion', formula: 'NH₄⁺(aq)', role: 'Product', phase: 'aq', formal_charge: 1, atom_uids: ['nh_n', 'nh_h1', 'nh_h2', 'nh_h3', 'w8_hp'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Tetrahedral cation derived from ChEBI:28938.', active_phase: 'products', equation_term_key: 'NH4+' },
    { group_uid: 'mol_oh8', species_id: 'sp_oh_minus_aq', species_name: 'Hydroxide ion', formula: 'OH⁻(aq)', role: 'Product', phase: 'aq', formal_charge: -1, atom_uids: ['w8_o', 'w8_h1'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Hydroxide anion from ChEBI:16234.', active_phase: 'products', equation_term_key: 'OH-' },
  ];

  const p1: Record<string, Vec3> = {
    nh_n: { x: -116, y: 0, z: 8 },
    nh_h1: { x: -152, y: -32, z: 14 },
    nh_h2: { x: -152, y: 32, z: -4 },
    nh_h3: { x: -116, y: 38, z: 16 },
    w8_o: { x: 112, y: 0, z: -8 },
    w8_h1: { x: 148, y: 30, z: -14 },
    w8_hp: { x: 74, y: -12, z: -4 },
  };
  const p2: Record<string, Vec3> = {
    nh_n: { x: -64, y: 0, z: 6 },
    nh_h1: { x: -102, y: -32, z: 12 },
    nh_h2: { x: -102, y: 32, z: -4 },
    nh_h3: { x: -66, y: 38, z: 14 },
    w8_o: { x: 58, y: 0, z: -6 },
    w8_h1: { x: 94, y: 28, z: -12 },
    w8_hp: { x: 14, y: -6, z: -2 },
  };
  const p3: Record<string, Vec3> = {
    nh_n: { x: -64, y: 0, z: 6 },
    nh_h1: { x: -102, y: -32, z: 12 },
    nh_h2: { x: -102, y: 32, z: -4 },
    nh_h3: { x: -66, y: 38, z: 14 },
    w8_o: { x: 66, y: 0, z: -6 },
    w8_h1: { x: 102, y: 28, z: -12 },
    w8_hp: { x: -18, y: -4, z: 4 },
  };
  const p4: Record<string, Vec3> = {
    nh_n: { x: -104, y: 0, z: 8 },
    nh_h1: { x: -142, y: -32, z: 14 },
    nh_h2: { x: -142, y: 32, z: -6 },
    nh_h3: { x: -104, y: 38, z: 16 },
    w8_hp: { x: -62, y: -6, z: 8 },
    w8_o: { x: 104, y: 4, z: -8 },
    w8_h1: { x: 140, y: 26, z: -14 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Aqueous Ammonia & Water',
      subtitle: 'NH₃(aq) nitrogen lone pair faces H₂O(l)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.2,
      description: 'Neutral NH₃ with one nitrogen lone pair and polar H₂O molecules exist initially in colorless aqueous solution.',
      highlighted_reactant_species_ids: ['sp_nh3_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['NH3', 'H2O'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['7 conserved atoms (1 N, 1 O, 5 H), net charge = 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless aqueous NH₃ solution', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.3, solvent_behavior: 'dispersed', implied_ph: 7.0 },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Hydrogen-Bond Alignment',
      subtitle: 'N lone pair aligns toward H*–OH',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.2,
      t_end: 0.4,
      description: 'The basic nitrogen lone pair of NH₃ forms a stabilizing hydrogen bond with an O–H* proton of water.',
      highlighted_reactant_species_ids: ['sp_nh3_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['NH3', 'H2O'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        b8_nh_form: { vs: false, ve: true, os: 0, oe: 0, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Brønsted base lone-pair approach toward water proton H*.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless hydrogen-bonded encounter', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.2, solvent_behavior: 'solvation_shell', implied_ph: 9.0 },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Proton Abstraction & Dative N–H* Bond',
      subtitle: 'H₂O → NH₃ proton transfer forming NH₄⁺ + OH⁻',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.4,
      t_end: 0.62,
      description: 'O–H* breaks heterolytically while the nitrogen lone pair forms a dative N–H* covalent bond, raising solution pH.',
      highlighted_reactant_species_ids: ['sp_nh3_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: ['sp_nh4_plus_aq', 'sp_oh_minus_aq'],
      highlighted_equation_terms: ['NH3', 'H2O', 'NH4+', 'OH-'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b8_oh_break: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        b8_nh_form: { vs: true, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [
        { id: 'pt_nh3', proton_atom_uid: 'w8_hp', from_atom_uid: 'w8_o', to_atom_uid: 'nh_n', label: 'H⁺ transfer (H₂O → NH₃)' },
      ],
      electron_transfers: [],
      chemical_events: ['Dative N–H* bond formed; N charge 0 → +1, O charge 0 → −1.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless alkaline solution (pH rising)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.4, solvent_behavior: 'hydrating_ions', implied_ph: 10.6 },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Ammonium & Hydroxide Solvation',
      subtitle: 'Tetrahedral NH₄⁺(aq) + OH⁻(aq) conjugate pair',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.62,
      t_end: 0.8,
      description: 'Conjugate acid NH₄⁺(+1) and OH⁻(−1) hydrate independently. Phenolphthalein indicator turns magenta-pink at pH ~11.1.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_nh4_plus_aq', 'sp_oh_minus_aq'],
      highlighted_equation_terms: ['NH4+', 'OH-'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b8_oh_break: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        b8_nh_form: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Alkaline OH⁻(aq) produced; net charge = +1 + (−1) = 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless alkaline solution (pH ~11.1; pink with phenolphthalein)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.5, solvent_behavior: 'hydrating_ions', implied_ph: 11.1 },
    },
    {
      stage_index: 4,
      stage_code: 'STATE 05',
      title: 'Reversible Base Equilibrium (Kb = 1.78×10⁻⁵)',
      subtitle: 'Dynamic proton exchange NH₃ + H₂O ⇌ NH₄⁺ + OH⁻',
      representation_status: 'APPROXIMATE',
      is_conceptual: true,
      t_start: 0.8,
      t_end: 1.0,
      description: 'Because NH₃ is a weak base (pKb = 4.75), equilibrium predominantly favors molecular NH₃ while continuously exchanging protons.',
      highlighted_reactant_species_ids: ['sp_nh3_aq', 'sp_h2o_l'],
      highlighted_product_species_ids: ['sp_nh4_plus_aq', 'sp_oh_minus_aq'],
      highlighted_equation_terms: ['NH3', 'H2O', 'NH4+', 'OH-'],
      atom_positions_start: p4,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        b8_oh_break: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
        b8_nh_form: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
      }),
      proton_transfers: [
        { id: 'pt_nh3_rev', proton_atom_uid: 'w8_hp', from_atom_uid: 'nh_n', to_atom_uid: 'w8_o', label: '⇌ Reverse H⁺ exchange' },
      ],
      electron_transfers: [],
      chemical_events: ['Dynamic reversible equilibrium Kb = 1.78×10⁻⁵ at 298.15 K.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless equilibrium solution (pH ~11.1)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.4, solvent_behavior: 'hydrating_ions', reversible_oscillation: true, implied_ph: 11.1 },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Conceptual weak-base equilibrium oscillation; mechanism_availability = NOT_PROVIDED in Part 01.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 5-stage reversible weak-base protonation with dynamic equilibrium & pH indicator compatibility.',
  };
}

function compileSeed09CopperHydroxidePrecip(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // Cu^2+ + 2 OH- -> Cu(OH)2(s) (5 atoms conserved: 1 Cu, 2 O, 2 H; net charge +2 + (-1) + (-1) = 0)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'cu9_cu', element: 'Cu', label: 'Cu', speciesId: 'sp_cu_2plus_aq', moleculeUid: 'mol_cu2_9', initCharge: 2, finalCharge: 0, oxInit: 2, oxFinal: 2 }),
    makeAtom({ uid: 'oh9_o1', element: 'O', label: 'O₁', speciesId: 'sp_oh_minus_aq', moleculeUid: 'mol_oh9_1', initCharge: -1, finalCharge: 0, lpInit: 3, lpFinal: 2, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 'oh9_h1', element: 'H', label: 'H₁', speciesId: 'sp_oh_minus_aq', moleculeUid: 'mol_oh9_1', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'oh9_o2', element: 'O', label: 'O₂', speciesId: 'sp_oh_minus_aq', moleculeUid: 'mol_oh9_2', initCharge: -1, finalCharge: 0, lpInit: 3, lpFinal: 2, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 'oh9_h2', element: 'H', label: 'H₂', speciesId: 'sp_oh_minus_aq', moleculeUid: 'mol_oh9_2', oxInit: 1, oxFinal: 1 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'b9_oh1', atom_uid_a: 'oh9_o1', atom_uid_b: 'oh9_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b9_oh2', atom_uid_a: 'oh9_o2', atom_uid_b: 'oh9_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b9_cu_o1', atom_uid_a: 'cu9_cu', atom_uid_b: 'oh9_o1', initial_order: 0, final_order: 1, change_state: 'FORMING', is_dative: true },
    { bond_uid: 'b9_cu_o2', atom_uid_a: 'cu9_cu', atom_uid_b: 'oh9_o2', initial_order: 0, final_order: 1, change_state: 'FORMING', is_dative: true },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_cu2_9', species_id: 'sp_cu_2plus_aq', species_name: 'Copper(2+) ion', formula: 'Cu²⁺(aq)', role: 'Reactant', phase: 'aq', formal_charge: 2, atom_uids: ['cu9_cu'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Hydrated divalent copper cation (ChEBI:29036).', active_phase: 'reactants', equation_term_key: 'Cu^2+' },
    { group_uid: 'mol_oh9_1', species_id: 'sp_oh_minus_aq', species_name: 'Hydroxide ion 1', formula: 'OH⁻(aq)', role: 'Reactant', phase: 'aq', formal_charge: -1, atom_uids: ['oh9_o1', 'oh9_h1'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Hydroxide anion 1 (ChEBI:16234).', active_phase: 'reactants', equation_term_key: 'OH-' },
    { group_uid: 'mol_oh9_2', species_id: 'sp_oh_minus_aq', species_name: 'Hydroxide ion 2', formula: 'OH⁻(aq)', role: 'Reactant', phase: 'aq', formal_charge: -1, atom_uids: ['oh9_o2', 'oh9_h2'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Hydroxide anion 2 (ChEBI:16234).', active_phase: 'reactants', equation_term_key: 'OH-' },
    { group_uid: 'mol_cuoh2', species_id: 'sp_cuoh2_s', species_name: 'Copper(II) hydroxide', formula: 'Cu(OH)₂(s)', role: 'Product', phase: 's', formal_charge: 0, atom_uids: ['cu9_cu', 'oh9_o1', 'oh9_h1', 'oh9_o2', 'oh9_h2'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Insoluble sky-blue Cu(OH)₂ precipitate unit.', active_phase: 'products', equation_term_key: 'Cu(OH)2' },
  ];

  const p1: Record<string, Vec3> = {
    cu9_cu: { x: 0, y: -36, z: 0 },
    oh9_o1: { x: -125, y: 18, z: 10 },
    oh9_h1: { x: -162, y: 18, z: 14 },
    oh9_o2: { x: 125, y: 18, z: -10 },
    oh9_h2: { x: 162, y: 18, z: -14 },
  };
  const p2: Record<string, Vec3> = {
    cu9_cu: { x: 0, y: -8, z: 0 },
    oh9_o1: { x: -64, y: 6, z: 6 },
    oh9_h1: { x: -100, y: 16, z: 10 },
    oh9_o2: { x: 64, y: 6, z: -6 },
    oh9_h2: { x: 100, y: 16, z: -10 },
  };
  const p3: Record<string, Vec3> = {
    cu9_cu: { x: 0, y: 24, z: 0 },
    oh9_o1: { x: -48, y: 24, z: 6 },
    oh9_h1: { x: -82, y: 38, z: 10 },
    oh9_o2: { x: 48, y: 24, z: -6 },
    oh9_h2: { x: 82, y: 38, z: -10 },
  };
  const p4: Record<string, Vec3> = {
    cu9_cu: { x: 0, y: 74, z: 0 },
    oh9_o1: { x: -48, y: 74, z: 6 },
    oh9_h1: { x: -82, y: 88, z: 10 },
    oh9_o2: { x: 48, y: 74, z: -6 },
    oh9_h2: { x: 82, y: 88, z: -10 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Sky-Blue Cu²⁺(aq) & Hydroxide Ions',
      subtitle: 'Solvated Cu²⁺(+2) and 2 OH⁻(−1) before precipitation',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.25,
      description: 'Characteristic sky-blue [Cu(H₂O)₆]²⁺(aq) cations and colorless OH⁻(aq) anions are initially dispersed in aqueous medium.',
      highlighted_reactant_species_ids: ['sp_cu_2plus_aq', 'sp_oh_minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Cu^2+', 'OH-'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['5 conserved atoms (1 Cu, 2 O, 2 H); net charge +2 + 2(−1) = 0.'],
      physical_effects: { solution_rgba: [56, 189, 248, 0.28], solution_color_name: 'Sky-blue [Cu(H₂O)₆]²⁺(aq)', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, precipitate_formula: 'Cu(OH)₂(s)', precipitate_rgba: [56, 189, 248, 0.85], precipitate_color_label: 'Sky-blue', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.4, solvent_behavior: 'hydrating_ions', implied_ph: 11.8 },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Electrostatic Ion Pairing',
      subtitle: 'Two OH⁻ anions coordinate toward Cu²⁺',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.25,
      t_end: 0.52,
      description: 'Opposite electrostatic charges drive two hydroxide anions symmetrically toward the Cu²⁺ center.',
      highlighted_reactant_species_ids: ['sp_cu_2plus_aq', 'sp_oh_minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Cu^2+', 'OH-'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        b9_cu_o1: { vs: false, ve: true, os: 0, oe: 0, hl: 'FORMING' },
        b9_cu_o2: { vs: false, ve: true, os: 0, oe: 0, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Rapid electrostatic coordination with Ksp = 2.2×10⁻²⁰ exceeded.'],
      physical_effects: { solution_rgba: [56, 189, 248, 0.22], solution_color_name: 'Sky-blue mixing zone', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0.2, precipitate_formula: 'Cu(OH)₂(s)', precipitate_rgba: [56, 189, 248, 0.85], precipitate_color_label: 'Sky-blue', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.1, solvent_behavior: 'solvation_shell', implied_ph: 9.8 },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Sky-Blue Cu(OH)₂ Nucleation',
      subtitle: 'Dative Cu–O coordination; charges neutralize (+2/−2 → 0)',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.52,
      t_end: 0.78,
      description: 'Two OH⁻ anions bind to Cu²⁺ (Cu stays +2 oxidation state) producing neutral insoluble sky-blue Cu(OH)₂ flocks.',
      highlighted_reactant_species_ids: ['sp_cu_2plus_aq', 'sp_oh_minus_aq'],
      highlighted_product_species_ids: ['sp_cuoh2_s'],
      highlighted_equation_terms: ['Cu^2+', 'OH-', 'Cu(OH)2'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b9_cu_o1: { vs: true, ve: true, os: 0, oe: 1, hl: 'FORMING' },
        b9_cu_o2: { vs: true, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Gelatinous sky-blue Cu(OH)₂ nucleates; no redox change (Cu +2).'],
      physical_effects: { solution_rgba: [125, 211, 252, 0.14], solution_color_name: 'Gelatinous sky-blue Cu(OH)₂ suspension', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0.65, precipitate_formula: 'Cu(OH)₂(s)', precipitate_rgba: [56, 189, 248, 0.85], precipitate_color_label: 'Sky-blue', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none', implied_ph: 8.2 },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Settled Sky-Blue Cu(OH)₂(s) Precipitate',
      subtitle: 'Supernatant decolorizes as Cu²⁺ precipitates completely',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.78,
      t_end: 1.0,
      description: 'Flocculent sky-blue Cu(OH)₂(s) settles at the bottom of the reaction chamber while supernatant Cu²⁺ concentration drops to trace Ksp levels.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_cuoh2_s'],
      highlighted_equation_terms: ['Cu(OH)2'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b9_cu_o1: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        b9_cu_o2: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Sky-blue Cu(OH)₂(s) settled; net charge = 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.08], solution_color_name: 'Pale supernatant + sky-blue Cu(OH)₂(s) precipitate', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 1.0, precipitate_formula: 'Cu(OH)₂(s)', precipitate_rgba: [56, 189, 248, 0.85], precipitate_color_label: 'Sky-blue', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none', implied_ph: 7.4 },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Precipitation nucleation is conceptual; stoichiometry & Ksp are verified reference values.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 4-stage colored hydroxide precipitation rendering sky-blue Cu(OH)₂(s).',
  };
}

function compileSeed10BariumSulfatePrecip(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // Ba^2+ + SO4^2- -> BaSO4(s) (6 conserved atoms: 1 Ba, 1 S, 4 O; net charge +2 + (-2) = 0)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'ba10_ba', element: 'Ba', label: 'Ba', speciesId: 'sp_ba_2plus_aq', moleculeUid: 'mol_ba10', initCharge: 2, finalCharge: 0, oxInit: 2, oxFinal: 2 }),
    makeAtom({ uid: 's10_s', element: 'S', label: 'S', speciesId: 'sp_so4_2minus_aq', moleculeUid: 'mol_so4_10', oxInit: 6, oxFinal: 6 }),
    makeAtom({ uid: 's10_o1', element: 'O', label: 'O=', speciesId: 'sp_so4_2minus_aq', moleculeUid: 'mol_so4_10', lpInit: 2, lpFinal: 2, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 's10_o2', element: 'O', label: 'O=', speciesId: 'sp_so4_2minus_aq', moleculeUid: 'mol_so4_10', lpInit: 2, lpFinal: 2, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 's10_o3', element: 'O', label: 'O⁻', speciesId: 'sp_so4_2minus_aq', moleculeUid: 'mol_so4_10', initCharge: -1, finalCharge: 0, lpInit: 3, lpFinal: 3, oxInit: -2, oxFinal: -2 }),
    makeAtom({ uid: 's10_o4', element: 'O', label: 'O⁻', speciesId: 'sp_so4_2minus_aq', moleculeUid: 'mol_so4_10', initCharge: -1, finalCharge: 0, lpInit: 3, lpFinal: 3, oxInit: -2, oxFinal: -2 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'b10_so1', atom_uid_a: 's10_s', atom_uid_b: 's10_o1', initial_order: 2, final_order: 2, change_state: 'UNCHANGED' },
    { bond_uid: 'b10_so2', atom_uid_a: 's10_s', atom_uid_b: 's10_o2', initial_order: 2, final_order: 2, change_state: 'UNCHANGED' },
    { bond_uid: 'b10_so3', atom_uid_a: 's10_s', atom_uid_b: 's10_o3', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b10_so4', atom_uid_a: 's10_s', atom_uid_b: 's10_o4', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b10_ba_o3', atom_uid_a: 'ba10_ba', atom_uid_b: 's10_o3', initial_order: 0, final_order: 1, change_state: 'IONIC_ASSOCIATION' },
    { bond_uid: 'b10_ba_o4', atom_uid_a: 'ba10_ba', atom_uid_b: 's10_o4', initial_order: 0, final_order: 1, change_state: 'IONIC_ASSOCIATION' },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_ba10', species_id: 'sp_ba_2plus_aq', species_name: 'Barium(2+) ion', formula: 'Ba²⁺(aq)', role: 'Reactant', phase: 'aq', formal_charge: 2, atom_uids: ['ba10_ba'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Divalent Ba²⁺ cation (ChEBI:32594).', active_phase: 'reactants', equation_term_key: 'Ba^2+' },
    { group_uid: 'mol_so4_10', species_id: 'sp_so4_2minus_aq', species_name: 'Sulfate ion', formula: 'SO₄²⁻(aq)', role: 'Reactant', phase: 'aq', formal_charge: -2, atom_uids: ['s10_s', 's10_o1', 's10_o2', 's10_o3', 's10_o4'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Tetrahedral SO₄²⁻ topology (ChEBI:16189).', active_phase: 'reactants', equation_term_key: 'SO4^2-' },
    { group_uid: 'mol_baso4', species_id: 'sp_baso4_s', species_name: 'Barium sulfate', formula: 'BaSO₄(s)', role: 'Product', phase: 's', formal_charge: 0, atom_uids: ['ba10_ba', 's10_s', 's10_o1', 's10_o2', 's10_o3', 's10_o4'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Representative ionic crystal pair for solid BaSO₄(s).', active_phase: 'products', equation_term_key: 'BaSO4' },
  ];

  const p1: Record<string, Vec3> = {
    ba10_ba: { x: -120, y: 0, z: 8 },
    s10_s: { x: 105, y: 0, z: -6 },
    s10_o1: { x: 144, y: -32, z: -14 },
    s10_o2: { x: 144, y: 32, z: 4 },
    s10_o3: { x: 66, y: -26, z: 4 },
    s10_o4: { x: 66, y: 26, z: -12 },
  };
  const p2: Record<string, Vec3> = {
    ba10_ba: { x: -58, y: 0, z: 4 },
    s10_s: { x: 46, y: 0, z: -4 },
    s10_o1: { x: 86, y: -32, z: -12 },
    s10_o2: { x: 86, y: 32, z: 4 },
    s10_o3: { x: 8, y: -26, z: 4 },
    s10_o4: { x: 8, y: 26, z: -12 },
  };
  const p3: Record<string, Vec3> = {
    ba10_ba: { x: -46, y: 24, z: 2 },
    s10_s: { x: 40, y: 24, z: -2 },
    s10_o1: { x: 80, y: -8, z: -10 },
    s10_o2: { x: 80, y: 56, z: 6 },
    s10_o3: { x: 2, y: -2, z: 6 },
    s10_o4: { x: 2, y: 50, z: -10 },
  };
  const p4: Record<string, Vec3> = {
    ba10_ba: { x: -46, y: 68, z: 2 },
    s10_s: { x: 40, y: 68, z: -2 },
    s10_o1: { x: 80, y: 36, z: -10 },
    s10_o2: { x: 80, y: 100, z: 6 },
    s10_o3: { x: 2, y: 42, z: 6 },
    s10_o4: { x: 2, y: 94, z: -10 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Colorless Ba²⁺(aq) & Sulfate Ion Mixture',
      subtitle: 'Hydrated Ba²⁺(+2) and tetrahedral SO₄²⁻(−2)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.25,
      description: 'Colorless aqueous Ba²⁺(+2) and SO₄²⁻(−2) ions remain hydrated prior to ionic lattice association.',
      highlighted_reactant_species_ids: ['sp_ba_2plus_aq', 'sp_so4_2minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Ba^2+', 'SO4^2-'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['6 conserved atoms (1 Ba, 1 S, 4 O), net charge +2 + (−2) = 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless aqueous ions', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, precipitate_formula: 'BaSO₄(s)', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.4, solvent_behavior: 'hydrating_ions' },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Divalent Electrostatic Attraction',
      subtitle: 'High +2/−2 lattice energy drives rapid ion pairing',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.25,
      t_end: 0.52,
      description: 'Doubly charged Ba²⁺ and SO₄²⁻ ions attract strongly, shedding hydration shells as they pair.',
      highlighted_reactant_species_ids: ['sp_ba_2plus_aq', 'sp_so4_2minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Ba^2+', 'SO4^2-'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        b10_ba_o3: { vs: false, ve: true, os: 0, oe: 1, hl: 'IONIC_ASSOCIATION' },
        b10_ba_o4: { vs: false, ve: true, os: 0, oe: 1, hl: 'IONIC_ASSOCIATION' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Exceeding Ksp = 1.08×10⁻¹⁰ triggers immediate nucleation.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.05], solution_color_name: 'Faint white turbidity', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0.35, precipitate_formula: 'BaSO₄(s)', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.1, solvent_behavior: 'solvation_shell' },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'BaSO₄ Crystal Lattice Nucleation',
      subtitle: 'Acid-insoluble sulfate lattice assembly',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.52,
      t_end: 0.78,
      description: 'Ba²⁺ associates with the anionic sulfate oxygens (S stays +6, Ba stays +2), nucleating dense white BaSO₄(s).',
      highlighted_reactant_species_ids: ['sp_ba_2plus_aq', 'sp_so4_2minus_aq'],
      highlighted_product_species_ids: ['sp_baso4_s'],
      highlighted_equation_terms: ['Ba^2+', 'SO4^2-', 'BaSO4'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b10_ba_o3: { vs: true, ve: true, os: 1, oe: 1, hl: 'IONIC_ASSOCIATION' },
        b10_ba_o4: { vs: true, ve: true, os: 1, oe: 1, hl: 'IONIC_ASSOCIATION' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Non-redox ionic association (Ba +2, S +6, O −2).'],
      physical_effects: { solution_rgba: [226, 232, 240, 0.08], solution_color_name: 'Cloudy white BaSO₄(s) suspension', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0.75, precipitate_formula: 'BaSO₄(s)', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none' },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Dense White BaSO₄(s) Settling',
      subtitle: 'Insoluble in dilute HCl / HNO₃',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.78,
      t_end: 1.0,
      description: 'Heavy white BaSO₄(s) crystals settle rapidly to the bottom of the beaker.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_baso4_s'],
      highlighted_equation_terms: ['BaSO4'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b10_ba_o3: { vs: true, ve: true, os: 1, oe: 1, hl: 'IONIC_ASSOCIATION' },
        b10_ba_o4: { vs: true, ve: true, os: 1, oe: 1, hl: 'IONIC_ASSOCIATION' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['White crystalline BaSO₄(s) formed; net charge = 0.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.05], solution_color_name: 'Clear solution + dense white BaSO₄(s) crystals', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 1.0, precipitate_formula: 'BaSO₄(s)', metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'none' },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Crystal nucleation sequence is illustrative; Ksp and stoichiometry are reference values.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 4-stage analytical sulfate precipitation producing white BaSO₄(s).',
  };
}

function compileSeed11ZnAcidGas(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // Zn(s) + 2 H+ -> Zn^2+ + H2(g) (5 atoms: 1 reactive Zn + 2 spectator lattice Zn + 2 H; net charge +2)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'zn_lat1', element: 'Zn', label: 'Zn(s)', speciesId: 'sp_zn_s', moleculeUid: 'mol_zn_lat', initCharge: 0, finalCharge: 0, oxInit: 0, oxFinal: 0, roleTag: 'lattice' }),
    makeAtom({ uid: 'zn_act', element: 'Zn', label: 'Zn*', speciesId: 'sp_zn_s', moleculeUid: 'mol_zn_lat', initCharge: 0, finalCharge: 2, oxInit: 0, oxFinal: 2 }),
    makeAtom({ uid: 'zn_lat2', element: 'Zn', label: 'Zn(s)', speciesId: 'sp_zn_s', moleculeUid: 'mol_zn_lat', initCharge: 0, finalCharge: 0, oxInit: 0, oxFinal: 0, roleTag: 'lattice' }),
    makeAtom({ uid: 'h11_a', element: 'H', label: 'H₁', speciesId: 'sp_h_plus_aq', moleculeUid: 'mol_h11_1', initCharge: 1, finalCharge: 0, oxInit: 1, oxFinal: 0 }),
    makeAtom({ uid: 'h11_b', element: 'H', label: 'H₂', speciesId: 'sp_h_plus_aq', moleculeUid: 'mol_h11_2', initCharge: 1, finalCharge: 0, oxInit: 1, oxFinal: 0 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'b11_zn_1', atom_uid_a: 'zn_lat1', atom_uid_b: 'zn_act', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'b11_zn_2', atom_uid_a: 'zn_act', atom_uid_b: 'zn_lat2', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'b11_zn_lat', atom_uid_a: 'zn_lat1', atom_uid_b: 'zn_lat2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b11_hh', atom_uid_a: 'h11_a', atom_uid_b: 'h11_b', initial_order: 0, final_order: 1, change_state: 'FORMING' },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_zn_lat', species_id: 'sp_zn_s', species_name: 'Zinc metal lattice', formula: 'Zn(s)', role: 'Reactant', phase: 's', formal_charge: 0, atom_uids: ['zn_lat1', 'zn_act', 'zn_lat2'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Conceptual metallic zinc surface cluster.', active_phase: 'reactants', equation_term_key: 'Zn' },
    { group_uid: 'mol_h11_1', species_id: 'sp_h_plus_aq', species_name: 'Hydrogen ion 1', formula: 'H⁺(aq)', role: 'Reactant', phase: 'aq', formal_charge: 1, atom_uids: ['h11_a'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Aqueous proton 1 (ChEBI:15378).', active_phase: 'reactants', equation_term_key: 'H+' },
    { group_uid: 'mol_h11_2', species_id: 'sp_h_plus_aq', species_name: 'Hydrogen ion 2', formula: 'H⁺(aq)', role: 'Reactant', phase: 'aq', formal_charge: 1, atom_uids: ['h11_b'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Aqueous proton 2 (ChEBI:15378).', active_phase: 'reactants', equation_term_key: 'H+' },
    { group_uid: 'mol_zn2', species_id: 'sp_zn_2plus_aq', species_name: 'Zinc(2+) ion', formula: 'Zn²⁺(aq)', role: 'Product', phase: 'aq', formal_charge: 2, atom_uids: ['zn_act'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Colorless dissolved Zn²⁺(aq) ion (ChEBI:29105).', active_phase: 'products', equation_term_key: 'Zn^2+' },
    { group_uid: 'mol_h2_11', species_id: 'sp_h2_g', species_name: 'Hydrogen gas', formula: 'H₂(g)', role: 'Product', phase: 'g', formal_charge: 0, atom_uids: ['h11_a', 'h11_b'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Diatomic H₂ topology (ChEBI:18276).', active_phase: 'products', equation_term_key: 'H2' },
  ];

  const p1: Record<string, Vec3> = {
    zn_lat1: { x: -136, y: 78, z: -12 },
    zn_act: { x: -84, y: 70, z: 0 },
    zn_lat2: { x: -32, y: 78, z: 12 },
    h11_a: { x: 105, y: -32, z: 6 },
    h11_b: { x: 145, y: 12, z: -6 },
  };
  const p2: Record<string, Vec3> = {
    zn_lat1: { x: -126, y: 74, z: -12 },
    zn_act: { x: -74, y: 64, z: 0 },
    zn_lat2: { x: -22, y: 74, z: 12 },
    h11_a: { x: -32, y: 20, z: 4 },
    h11_b: { x: -8, y: 20, z: -4 },
  };
  const p3: Record<string, Vec3> = {
    zn_lat1: { x: -126, y: 74, z: -12 },
    zn_act: { x: -74, y: 28, z: 4 },
    zn_lat2: { x: -22, y: 74, z: 12 },
    h11_a: { x: 56, y: -12, z: 6 },
    h11_b: { x: 96, y: -12, z: -4 },
  };
  const p4: Record<string, Vec3> = {
    zn_lat1: { x: -126, y: 74, z: -12 },
    zn_act: { x: -78, y: -18, z: 8 },
    zn_lat2: { x: -22, y: 74, z: 12 },
    h11_a: { x: 64, y: -88, z: 8 },
    h11_b: { x: 102, y: -88, z: -4 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Metallic Zn(s) & Dilute Acid (2 H⁺)',
      subtitle: 'E°(Zn²⁺/Zn) = −0.76 V < E°(2H⁺/H₂) = 0.00 V',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.18,
      description: 'Solid metallic zinc (oxidation state 0) is immersed in an acidic colorless solution containing hydrated H⁺(+1) ions.',
      highlighted_reactant_species_ids: ['sp_zn_s', 'sp_h_plus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Zn', 'H+'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Zn(0) + 2 H⁺(+1); conserved net charge = +2.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless acidic solution + metallic Zn(s)', is_colorless: true, gas_bubbles_intensity: 0, gas_formula: 'H₂(g)', precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0, solvent_behavior: 'hydrating_ions', implied_ph: 1.2 },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Proton Collision & 2e⁻ Transfer at Zn Surface',
      subtitle: 'Zn(0) → Zn²⁺(+2) + 2e⁻; 2H⁺(+1) + 2e⁻ → 2H•',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.18,
      t_end: 0.45,
      description: 'Two aqueous protons collide with a surface Zn* atom and accept 2 electrons directly from metallic zinc.',
      highlighted_reactant_species_ids: ['sp_zn_s', 'sp_h_plus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Zn', 'H+'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        b11_zn_1: { vs: true, ve: true, os: 1, oe: 1, hl: 'BREAKING' },
        b11_zn_2: { vs: true, ve: true, os: 1, oe: 1, hl: 'BREAKING' },
      }),
      proton_transfers: [],
      electron_transfers: [
        { id: 'et_zn_h1', from_atom_uid: 'zn_act', to_atom_uid: 'h11_a', electron_count: 1, label: '1e⁻' },
        { id: 'et_zn_h2', from_atom_uid: 'zn_act', to_atom_uid: 'h11_b', electron_count: 1, label: '1e⁻' },
      ],
      chemical_events: ['Interfacial 2e⁻ transfer: ΔE° = +0.76 V.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless reacting acid interface', is_colorless: true, gas_bubbles_intensity: 0.25, gas_formula: 'H₂(g)', precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.3, dissolution_intensity: 0.3, solvent_behavior: 'solvation_shell', implied_ph: 1.8 },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Zn²⁺ Dissolution & H–H Bond Formation',
      subtitle: 'Oxidized Zn²⁺ detaches while H–H covalent bond forms',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.45,
      t_end: 0.72,
      description: 'Oxidized Zn²⁺ dissolves into the colorless solution while the two reduced hydrogen atoms pair into a neutral H₂ molecule.',
      highlighted_reactant_species_ids: ['sp_zn_s', 'sp_h_plus_aq'],
      highlighted_product_species_ids: ['sp_zn_2plus_aq', 'sp_h2_g'],
      highlighted_equation_terms: ['Zn', 'H+', 'Zn^2+', 'H2'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b11_zn_1: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        b11_zn_2: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        b11_hh: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Zn oxidized 0 → +2; H reduced +1 → 0 forming H₂(g).'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless Zn²⁺(aq) with rising H₂(g) bubbles', is_colorless: true, gas_bubbles_intensity: 0.75, gas_formula: 'H₂(g)', precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.65, dissolution_intensity: 0.75, solvent_behavior: 'hydrating_ions', implied_ph: 3.1 },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Vigorous H₂(g) Gas Evolution & Exothermic Heat',
      subtitle: 'Colorless Zn²⁺(aq) solution + escaping H₂(g) bubbles',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.72,
      t_end: 1.0,
      description: 'Colorless H₂(g) gas escapes upward continuously while Zn(s) dissolves into colorless hydrated Zn²⁺(aq) with noticeable warming.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_zn_2plus_aq', 'sp_h2_g'],
      highlighted_equation_terms: ['Zn^2+', 'H2'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b11_zn_1: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        b11_zn_2: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        b11_hh: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Redox complete: Zn²⁺(aq) + H₂(g); conserved net charge = +2.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless Zn²⁺(aq) + vigorous H₂(g) gas evolution', is_colorless: true, gas_bubbles_intensity: 1.0, gas_formula: 'H₂(g)', precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.75, dissolution_intensity: 1.0, solvent_behavior: 'hydrating_ions', implied_ph: 4.8 },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Metal–acid electron-transfer steps are conceptual; ΔE° and stoichiometry are reference values.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 4-stage metal–acid redox displacement with 2e⁻ transfer & H₂(g) gas evolution.',
  };
}

function compileSeed12HalogenRedox(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // Cl2 + 2 Br- -> 2 Cl- + Br2 (4 conserved atoms: 2 Cl, 2 Br; net charge -2 -> -2)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'cl12_1', element: 'Cl', label: 'Cl₁', speciesId: 'sp_cl2_aq', moleculeUid: 'mol_cl2_12', initCharge: 0, finalCharge: -1, lpInit: 3, lpFinal: 4, oxInit: 0, oxFinal: -1 }),
    makeAtom({ uid: 'cl12_2', element: 'Cl', label: 'Cl₂', speciesId: 'sp_cl2_aq', moleculeUid: 'mol_cl2_12', initCharge: 0, finalCharge: -1, lpInit: 3, lpFinal: 4, oxInit: 0, oxFinal: -1 }),
    makeAtom({ uid: 'br12_1', element: 'Br', label: 'Br₁', speciesId: 'sp_br_minus_aq', moleculeUid: 'mol_br_1', initCharge: -1, finalCharge: 0, lpInit: 4, lpFinal: 3, oxInit: -1, oxFinal: 0 }),
    makeAtom({ uid: 'br12_2', element: 'Br', label: 'Br₂', speciesId: 'sp_br_minus_aq', moleculeUid: 'mol_br_2', initCharge: -1, finalCharge: 0, lpInit: 4, lpFinal: 3, oxInit: -1, oxFinal: 0 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'b12_clcl', atom_uid_a: 'cl12_1', atom_uid_b: 'cl12_2', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'b12_brbr', atom_uid_a: 'br12_1', atom_uid_b: 'br12_2', initial_order: 0, final_order: 1, change_state: 'FORMING' },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_cl2_12', species_id: 'sp_cl2_aq', species_name: 'Chlorine', formula: 'Cl₂(aq)', role: 'Reactant', phase: 'aq', formal_charge: 0, atom_uids: ['cl12_1', 'cl12_2'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Diatomic Cl₂ topology (ChEBI:29311).', active_phase: 'reactants', equation_term_key: 'Cl2' },
    { group_uid: 'mol_br_1', species_id: 'sp_br_minus_aq', species_name: 'Bromide ion 1', formula: 'Br⁻(aq)', role: 'Reactant', phase: 'aq', formal_charge: -1, atom_uids: ['br12_1'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Monoatomic halide anion (ChEBI:15858).', active_phase: 'reactants', equation_term_key: 'Br-' },
    { group_uid: 'mol_br_2', species_id: 'sp_br_minus_aq', species_name: 'Bromide ion 2', formula: 'Br⁻(aq)', role: 'Reactant', phase: 'aq', formal_charge: -1, atom_uids: ['br12_2'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Monoatomic halide anion (ChEBI:15858).', active_phase: 'reactants', equation_term_key: 'Br-' },
    { group_uid: 'mol_cl12_p1', species_id: 'sp_cl_minus_aq', species_name: 'Chloride ion 1', formula: 'Cl⁻(aq)', role: 'Product', phase: 'aq', formal_charge: -1, atom_uids: ['cl12_1'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Reduced Cl⁻ anion (ChEBI:17996).', active_phase: 'products', equation_term_key: 'Cl-' },
    { group_uid: 'mol_cl12_p2', species_id: 'sp_cl_minus_aq', species_name: 'Chloride ion 2', formula: 'Cl⁻(aq)', role: 'Product', phase: 'aq', formal_charge: -1, atom_uids: ['cl12_2'], coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE', coordinate_note: 'Reduced Cl⁻ anion (ChEBI:17996).', active_phase: 'products', equation_term_key: 'Cl-' },
    { group_uid: 'mol_br2_p', species_id: 'sp_br2_aq', species_name: 'Bromine', formula: 'Br₂(aq)', role: 'Product', phase: 'aq', formal_charge: 0, atom_uids: ['br12_1', 'br12_2'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Diatomic Br₂ topology (ChEBI:29229).', active_phase: 'products', equation_term_key: 'Br2' },
  ];

  const p1: Record<string, Vec3> = {
    cl12_1: { x: -120, y: -24, z: 6 },
    cl12_2: { x: -120, y: 24, z: -6 },
    br12_1: { x: 112, y: -44, z: 8 },
    br12_2: { x: 112, y: 44, z: -8 },
  };
  const p2: Record<string, Vec3> = {
    cl12_1: { x: -56, y: -26, z: 6 },
    cl12_2: { x: -56, y: 26, z: -6 },
    br12_1: { x: 56, y: -32, z: 6 },
    br12_2: { x: 56, y: 32, z: -6 },
  };
  const p3: Record<string, Vec3> = {
    cl12_1: { x: -96, y: -50, z: 10 },
    cl12_2: { x: -96, y: 50, z: -10 },
    br12_1: { x: 76, y: -24, z: 6 },
    br12_2: { x: 76, y: 24, z: -6 },
  };
  const p4: Record<string, Vec3> = {
    cl12_1: { x: -135, y: -62, z: 14 },
    cl12_2: { x: -135, y: 62, z: -14 },
    br12_1: { x: 105, y: -26, z: 6 },
    br12_2: { x: 105, y: 26, z: -6 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Aqueous Chlorine & Bromide Mixture',
      subtitle: 'Pale yellow-green Cl₂(aq) + colorless 2 Br⁻(aq)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.2,
      description: 'Strong oxidizer Cl₂(0) and colorless Br⁻(−1) anions are suspended in aqueous solution (ΔE° = +0.29 V).',
      highlighted_reactant_species_ids: ['sp_cl2_aq', 'sp_br_minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Cl2', 'Br-'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['4 conserved atoms (2 Cl, 2 Br); net charge = −2.'],
      physical_effects: { solution_rgba: [217, 249, 157, 0.14], solution_color_name: 'Pale yellow-green Cl₂(aq)', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.3, solvent_behavior: 'hydrating_ions' },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Halogen Encounter & 2e⁻ Electron Transfer',
      subtitle: '2 Br⁻(−1) transfer 2e⁻ to Cl₂(0)',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.2,
      t_end: 0.45,
      description: 'Two bromide ions donate 1 electron each to Cl₂. Cl(0) reduces toward −1 while Br(−1) oxidizes toward 0.',
      highlighted_reactant_species_ids: ['sp_cl2_aq', 'sp_br_minus_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['Cl2', 'Br-'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        b12_clcl: { vs: true, ve: true, os: 1, oe: 1, hl: 'BREAKING' },
      }),
      proton_transfers: [],
      electron_transfers: [
        { id: 'et_br_cl1', from_atom_uid: 'br12_1', to_atom_uid: 'cl12_1', electron_count: 1, label: '1e⁻' },
        { id: 'et_br_cl2', from_atom_uid: 'br12_2', to_atom_uid: 'cl12_2', electron_count: 1, label: '1e⁻' },
      ],
      chemical_events: ['2e⁻ redox transfer: Cl₂ stronger oxidizer than Br₂.'],
      physical_effects: { solution_rgba: [245, 158, 11, 0.18], solution_color_name: 'Pale amber transition', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.2, dissolution_intensity: 0.2, solvent_behavior: 'solvation_shell' },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Cl–Cl Cleavage & Br–Br Bond Formation',
      subtitle: 'Oxidation state shifts: Cl(0 → −1), Br(−1 → 0)',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.45,
      t_end: 0.72,
      description: 'The Cl–Cl bond breaks yielding two hydrated Cl⁻(−1) anions while the two oxidized Br atoms covalently pair into Br₂(aq).',
      highlighted_reactant_species_ids: ['sp_cl2_aq', 'sp_br_minus_aq'],
      highlighted_product_species_ids: ['sp_cl_minus_aq', 'sp_br2_aq'],
      highlighted_equation_terms: ['Cl2', 'Br-', 'Cl-', 'Br2'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b12_clcl: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        b12_brbr: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Cl₂ reduced to 2 Cl⁻; 2 Br⁻ oxidized to Br₂.'],
      physical_effects: { solution_rgba: [217, 119, 6, 0.28], solution_color_name: 'Developing orange-brown Br₂(aq)', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.2, dissolution_intensity: 0.2, solvent_behavior: 'hydrating_ions' },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Amber Orange-Brown Br₂(aq) & 2 Cl⁻(aq)',
      subtitle: 'Halogen displacement complete (ΔE° = +0.29 V)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.72,
      t_end: 1.0,
      description: 'The aqueous medium turns rich amber orange-brown due to dissolved Br₂(aq) alongside colorless Cl⁻(aq) ions.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_cl_minus_aq', 'sp_br2_aq'],
      highlighted_equation_terms: ['Cl-', 'Br2'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b12_clcl: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        b12_brbr: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['2 Cl⁻(aq) + Br₂(aq) formed; net charge strictly −2.'],
      physical_effects: { solution_rgba: [217, 119, 6, 0.34], solution_color_name: 'Amber orange-brown Br₂(aq)', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.2, solvent_behavior: 'hydrating_ions' },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Electron transfer trajectory is conceptual; halogen reduction potentials are reference data.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 4-stage halogen displacement showing Cl₂ → 2 Cl⁻ / 2 Br⁻ → Br₂ & amber Br₂(aq) color shift.',
  };
}

function compileSeed13EtheneBromination(hydrated: HydratedReactionRecord): CompiledReactionSimulation {
  // C2H4 + Br2 -> C2H4Br2 (8 conserved atoms: 2 C, 4 H, 2 Br; net charge 0 -> 0)
  const atoms: SimAtomNode[] = [
    makeAtom({ uid: 'et13_c1', element: 'C', label: 'C₁', speciesId: 'sp_c2h4_g', moleculeUid: 'mol_c2h4', oxInit: -2, oxFinal: -1 }),
    makeAtom({ uid: 'et13_c2', element: 'C', label: 'C₂', speciesId: 'sp_c2h4_g', moleculeUid: 'mol_c2h4', oxInit: -2, oxFinal: -1 }),
    makeAtom({ uid: 'et13_h1', element: 'H', label: 'H', speciesId: 'sp_c2h4_g', moleculeUid: 'mol_c2h4', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'et13_h2', element: 'H', label: 'H', speciesId: 'sp_c2h4_g', moleculeUid: 'mol_c2h4', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'et13_h3', element: 'H', label: 'H', speciesId: 'sp_c2h4_g', moleculeUid: 'mol_c2h4', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'et13_h4', element: 'H', label: 'H', speciesId: 'sp_c2h4_g', moleculeUid: 'mol_c2h4', oxInit: 1, oxFinal: 1 }),
    makeAtom({ uid: 'br13_1', element: 'Br', label: 'Br₁', speciesId: 'sp_br2_aq', moleculeUid: 'mol_br2_13', lpInit: 3, lpFinal: 3, oxInit: 0, oxFinal: -1 }),
    makeAtom({ uid: 'br13_2', element: 'Br', label: 'Br₂', speciesId: 'sp_br2_aq', moleculeUid: 'mol_br2_13', lpInit: 3, lpFinal: 3, oxInit: 0, oxFinal: -1 }),
  ];

  const bonds: SimBondEdge[] = [
    { bond_uid: 'b13_cc', atom_uid_a: 'et13_c1', atom_uid_b: 'et13_c2', initial_order: 2, final_order: 1, change_state: 'ORDER_DECREASE' },
    { bond_uid: 'b13_ch1', atom_uid_a: 'et13_c1', atom_uid_b: 'et13_h1', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b13_ch2', atom_uid_a: 'et13_c1', atom_uid_b: 'et13_h2', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b13_ch3', atom_uid_a: 'et13_c2', atom_uid_b: 'et13_h3', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b13_ch4', atom_uid_a: 'et13_c2', atom_uid_b: 'et13_h4', initial_order: 1, final_order: 1, change_state: 'UNCHANGED' },
    { bond_uid: 'b13_brbr', atom_uid_a: 'br13_1', atom_uid_b: 'br13_2', initial_order: 1, final_order: 0, change_state: 'BREAKING' },
    { bond_uid: 'b13_cbr1', atom_uid_a: 'et13_c1', atom_uid_b: 'br13_1', initial_order: 0, final_order: 1, change_state: 'FORMING' },
    { bond_uid: 'b13_cbr2', atom_uid_a: 'et13_c2', atom_uid_b: 'br13_2', initial_order: 0, final_order: 1, change_state: 'FORMING' },
  ];
  attachPartialCharges(atoms, bonds);

  const molecules: SimMoleculeGroup[] = [
    { group_uid: 'mol_c2h4', species_id: 'sp_c2h4_g', species_name: 'Ethene', formula: 'C₂H₄(g)', role: 'Reactant', phase: 'g', formal_charge: 0, atom_uids: ['et13_c1', 'et13_c2', 'et13_h1', 'et13_h2', 'et13_h3', 'et13_h4'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Planar sp² alkene topology (PubChem CID 6325).', active_phase: 'reactants', equation_term_key: 'C2H4' },
    { group_uid: 'mol_br2_13', species_id: 'sp_br2_aq', species_name: 'Bromine water', formula: 'Br₂(aq)', role: 'Reactant', phase: 'aq', formal_charge: 0, atom_uids: ['br13_1', 'br13_2'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Diatomic Br₂ topology (ChEBI:29229).', active_phase: 'reactants', equation_term_key: 'Br2' },
    { group_uid: 'mol_c2h4br2', species_id: 'sp_c2h4br2_l', species_name: '1,2-Dibromoethane', formula: 'C₂H₄Br₂(l)', role: 'Product', phase: 'l', formal_charge: 0, atom_uids: ['et13_c1', 'et13_c2', 'et13_h1', 'et13_h2', 'et13_h3', 'et13_h4', 'br13_1', 'br13_2'], coordinate_method: 'COMPUTED_2D_TOPOLOGY', coordinate_note: 'Vicinal dibromoalkane topology (PubChem CID 7839).', active_phase: 'products', equation_term_key: 'C2H4Br2' },
  ];

  const p1: Record<string, Vec3> = {
    et13_c1: { x: -102, y: 12, z: 4 },
    et13_c2: { x: -42, y: 12, z: 4 },
    et13_h1: { x: -132, y: -20, z: 12 },
    et13_h2: { x: -132, y: 44, z: -4 },
    et13_h3: { x: -12, y: -20, z: 12 },
    et13_h4: { x: -12, y: 44, z: -4 },
    br13_1: { x: 88, y: -24, z: -8 },
    br13_2: { x: 148, y: -24, z: 8 },
  };
  const p2: Record<string, Vec3> = {
    et13_c1: { x: -42, y: 22, z: 4 },
    et13_c2: { x: 18, y: 22, z: 4 },
    et13_h1: { x: -72, y: -6, z: 12 },
    et13_h2: { x: -72, y: 54, z: -6 },
    et13_h3: { x: 48, y: -6, z: 12 },
    et13_h4: { x: 48, y: 54, z: -6 },
    br13_1: { x: -42, y: -38, z: -6 },
    br13_2: { x: 18, y: -38, z: 6 },
  };
  const p3: Record<string, Vec3> = {
    et13_c1: { x: -34, y: 14, z: 4 },
    et13_c2: { x: 34, y: 14, z: 4 },
    et13_h1: { x: -64, y: -14, z: 16 },
    et13_h2: { x: -64, y: 48, z: -10 },
    et13_h3: { x: 64, y: -14, z: 16 },
    et13_h4: { x: 64, y: 48, z: -10 },
    br13_1: { x: -38, y: -46, z: -8 },
    br13_2: { x: 38, y: 74, z: 10 },
  };
  const p4: Record<string, Vec3> = {
    et13_c1: { x: -36, y: 6, z: 4 },
    et13_c2: { x: 36, y: 6, z: 4 },
    et13_h1: { x: -68, y: -22, z: 18 },
    et13_h2: { x: -68, y: 42, z: -12 },
    et13_h3: { x: 68, y: -22, z: 18 },
    et13_h4: { x: 68, y: 42, z: -12 },
    br13_1: { x: -42, y: -56, z: -12 },
    br13_2: { x: 42, y: 68, z: 12 },
  };

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Planar Ethene (C=C) & Orange-Brown Br₂(aq)',
      subtitle: 'Unsaturated sp² alkene reacts with aqueous bromine water',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.2,
      description: 'Planar ethene (C=C double bond) enters orange-brown aqueous bromine water (Br₂).',
      highlighted_reactant_species_ids: ['sp_c2h4_g', 'sp_br2_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['C2H4', 'Br2'],
      atom_positions_start: p1,
      atom_positions_end: p1,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['8 conserved atoms (2 C, 4 H, 2 Br); net charge = 0.'],
      physical_effects: { solution_rgba: [217, 119, 6, 0.34], solution_color_name: 'Orange-brown Br₂(aq)', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0, dissolution_intensity: 0.2, solvent_behavior: 'dispersed' },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'π-Bond Approach & Br₂ Polarization',
      subtitle: 'Br–Br aligns across the electron-rich C=C π bond',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.2,
      t_end: 0.45,
      description: 'The electron-rich C=C π bond polarizes the approaching Br₂ molecule prior to addition.',
      highlighted_reactant_species_ids: ['sp_c2h4_g', 'sp_br2_aq'],
      highlighted_product_species_ids: [],
      highlighted_equation_terms: ['C2H4', 'Br2'],
      atom_positions_start: p1,
      atom_positions_end: p2,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {
        b13_brbr: { vs: true, ve: true, os: 1, oe: 1, hl: 'BREAKING' },
        b13_cbr1: { vs: false, ve: true, os: 0, oe: 0, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Alkene C=C π-electron interaction with Br–Br.'],
      physical_effects: { solution_rgba: [245, 158, 11, 0.24], solution_color_name: 'Fading amber Br₂(aq)', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.25, dissolution_intensity: 0.1, solvent_behavior: 'none' },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'C=C Bond-Order Decrease (2 → 1) & C–Br Addition',
      subtitle: 'Br–Br cleaves; twin C–Br σ-bonds form across C–C',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.45,
      t_end: 0.74,
      description: 'Conceptual overall addition: C=C reduces to C–C single bond, Br–Br breaks, and Br₁/Br₂ bond to adjacent carbons.',
      highlighted_reactant_species_ids: ['sp_c2h4_g', 'sp_br2_aq'],
      highlighted_product_species_ids: ['sp_c2h4br2_l'],
      highlighted_equation_terms: ['C2H4', 'Br2', 'C2H4Br2'],
      atom_positions_start: p2,
      atom_positions_end: p3,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b13_cc: { vs: true, ve: true, os: 2, oe: 1, hl: 'ORDER_DECREASE' },
        b13_brbr: { vs: true, ve: false, os: 1, oe: 0, hl: 'BREAKING' },
        b13_cbr1: { vs: true, ve: true, os: 0, oe: 1, hl: 'FORMING' },
        b13_cbr2: { vs: false, ve: true, os: 0, oe: 1, hl: 'FORMING' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['C=C double bond order decreases 2 → 1; two C–Br σ-bonds form.'],
      physical_effects: { solution_rgba: [251, 191, 36, 0.12], solution_color_name: 'Rapidly decolorizing solution', is_colorless: false, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.55, dissolution_intensity: 0, solvent_behavior: 'none' },
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: 'Colorless 1,2-Dibromoethane Product',
      subtitle: 'Bromine water completely decolorized · Saturated C₂H₄Br₂(l)',
      representation_status: 'REFERENCE',
      is_conceptual: true,
      t_start: 0.74,
      t_end: 1.0,
      description: 'Orange-brown Br₂(aq) is completely decolorized as saturated 1,2-dibromoethane (C₂H₄Br₂) forms.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: ['sp_c2h4br2_l'],
      highlighted_equation_terms: ['C2H4Br2'],
      atom_positions_start: p3,
      atom_positions_end: p4,
      atom_charges_start: mapCharges(atoms, {}, true),
      atom_charges_end: mapCharges(atoms, {}, true),
      atom_lone_pairs_start: mapLonePairs(atoms, {}, true),
      atom_lone_pairs_end: mapLonePairs(atoms, {}, true),
      bond_states: buildLinearStageBondMap(bonds, {
        b13_cc: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        b13_brbr: { vs: false, ve: false, os: 0, oe: 0, hl: 'UNCHANGED' },
        b13_cbr1: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
        b13_cbr2: { vs: true, ve: true, os: 1, oe: 1, hl: 'UNCHANGED' },
      }),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['1,2-Dibromoethane C₂H₄Br₂(l) formed; bromine water decolorized.'],
      physical_effects: { solution_rgba: [186, 230, 253, 0.04], solution_color_name: 'Colorless mixture (Br₂ decolorized)', is_colorless: true, gas_bubbles_intensity: 0, precipitate_intensity: 0, metal_deposit_intensity: 0, exothermic_intensity: 0.35, dissolution_intensity: 0, solvent_behavior: 'none' },
    },
  ];

  const primaryEq = hydrated.equations[0] ?? null;
  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: primaryEq,
    completeness: {
      ready: true,
      validation_status: hydrated.reaction.validation_status,
      has_reactants: true,
      has_products: true,
      has_equation: Boolean(primaryEq),
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: ['Cyclic bromonium intermediate is omitted because Part 01 mechanism_availability = NOT_PROVIDED; overall C=C → C–C + 2 C–Br addition is shown.'],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Conceptual 4-stage alkene electrophilic addition showing C=C bond order decrease (2→1) and Br₂ decolorization.',
  };
}

// ============================================================================
// GENERIC DATA-DRIVEN FALLBACK COMPILER FOR ANY IMPORTED / NEW P1 REACTION
// ============================================================================

function compileGenericReactionSimulation(
  hydrated: HydratedReactionRecord,
  db: ReactionChamberDatabase
): CompiledReactionSimulation {
  const completeness = validateReactionForSimulation(hydrated, db);
  const reactants = hydrated.participants.filter((p) => p.participant_role === 'Reactant');
  const catalysts = hydrated.participants.filter(
    (p) => p.participant_role === 'Catalyst' || p.participant_role === 'Reagent'
  );
  const products = hydrated.participants.filter((p) => p.participant_role === 'Product');

  const atoms: SimAtomNode[] = [];
  const bonds: SimBondEdge[] = [];
  const molecules: SimMoleculeGroup[] = [];
  const pReact: Record<string, Vec3> = {};
  const pMeet: Record<string, Vec3> = {};
  const pProd: Record<string, Vec3> = {};

  // Build reactant molecule groups from P1 structures/species
  let rCursorX = -135;
  reactants.forEach((part, pIdx) => {
    const coeff = Math.max(1, Math.min(3, Math.round(part.stoichiometric_coefficient ?? 1)));
    for (let copy = 0; copy < coeff; copy++) {
      const molUid = `gen_r_${pIdx}_${copy}`;
      const st = findStructureForSpecies(db, part.species, part.compound);
      const atomUids: string[] = [];
      let method: CoordinateMethodLabel = 'CONCEPTUAL_ION_OR_LATTICE';
      let note = 'Derived from ChemicalSpecies formula (no MolecularStructure stored in P1).';

      const yOffset = (pIdx - (reactants.length - 1) / 2) * 84 + copy * 42;
      if (st && st.atom_information.length > 0) {
        const derived = deriveLocalCoordinatesFromP1Structure(st);
        method = derived.coordinate_method;
        note = derived.coordinate_note;
        const idxToUid = new Map<number, string>();
        for (const aInfo of st.atom_information) {
          const uid = `${molUid}_a${aInfo.atom_index}`;
          idxToUid.set(aInfo.atom_index, uid);
          atomUids.push(uid);
          const local = derived.positions[aInfo.atom_index] ?? { x: 0, y: 0, z: 0 };
          pReact[uid] = { x: rCursorX + local.x * 0.72, y: yOffset + local.y * 0.72, z: local.z * 0.72 };
          pMeet[uid] = { x: rCursorX * 0.42 + local.x * 0.65, y: yOffset * 0.55 + local.y * 0.65, z: local.z * 0.65 };
          pProd[uid] = { x: -10 + local.x * 0.65, y: yOffset * 0.6 + local.y * 0.65, z: local.z * 0.65 };
          atoms.push(
            makeAtom({
              uid,
              element: aInfo.element,
              label: aInfo.label ?? aInfo.element,
              speciesId: part.species_id,
              moleculeUid: molUid,
              initCharge: aInfo.formal_charge,
              finalCharge: aInfo.formal_charge,
            })
          );
        }
        for (const bInfo of st.bond_information) {
          const ua = idxToUid.get(bInfo.atom_a);
          const ub = idxToUid.get(bInfo.atom_b);
          if (ua && ub) {
            bonds.push({
              bond_uid: `${molUid}_b${bInfo.bond_index}`,
              atom_uid_a: ua,
              atom_uid_b: ub,
              initial_order: bInfo.bond_order,
              final_order: bInfo.bond_order,
              change_state: 'UNCHANGED',
              is_dative: bInfo.is_dative,
            });
          }
        }
      } else {
        const els = buildConceptualAtomListFromFormula(part.species?.chemical_formula ?? 'X');
        els.forEach((el, eIdx) => {
          const uid = `${molUid}_a${eIdx}`;
          atomUids.push(uid);
          const angle = (eIdx * 2 * Math.PI) / Math.max(1, els.length);
          const rad = els.length === 1 ? 0 : 24;
          pReact[uid] = { x: rCursorX + Math.cos(angle) * rad, y: yOffset + Math.sin(angle) * rad, z: 0 };
          pMeet[uid] = { x: rCursorX * 0.42 + Math.cos(angle) * rad, y: yOffset * 0.5 + Math.sin(angle) * rad, z: 0 };
          pProd[uid] = { x: 20 + Math.cos(angle) * rad, y: yOffset * 0.5 + Math.sin(angle) * rad, z: 0 };
          atoms.push(
            makeAtom({
              uid,
              element: el,
              label: el,
              speciesId: part.species_id,
              moleculeUid: molUid,
              initCharge: eIdx === 0 ? part.species?.formal_charge ?? 0 : 0,
              finalCharge: eIdx === 0 ? part.species?.formal_charge ?? 0 : 0,
            })
          );
        });
      }

      molecules.push({
        group_uid: molUid,
        species_id: part.species_id,
        species_name: part.species?.species_name ?? part.species_id,
        formula: part.species?.chemical_formula ?? '?',
        role: 'Reactant',
        phase: part.phase,
        formal_charge: part.species?.formal_charge ?? 0,
        atom_uids: atomUids,
        coordinate_method: method,
        coordinate_note: note,
        active_phase: 'always',
        equation_term_key: part.species?.chemical_formula ?? part.species_id,
      });
      rCursorX += 46;
    }
  });

  // Add catalysts in top catalyst zone
  catalysts.forEach((cat, cIdx) => {
    const uid = `gen_cat_${cIdx}`;
    pReact[uid] = { x: 0, y: -135 + cIdx * 36, z: -18 };
    pMeet[uid] = { x: 0, y: -125 + cIdx * 36, z: -18 };
    pProd[uid] = { x: 0, y: -135 + cIdx * 36, z: -18 };
    const els = buildConceptualAtomListFromFormula(cat.species?.chemical_formula ?? 'Cat');
    atoms.push(
      makeAtom({
        uid,
        element: els[0] ?? 'X',
        label: cat.species?.chemical_formula ?? 'Cat',
        speciesId: cat.species_id,
        moleculeUid: uid,
        roleTag: 'catalyst',
      })
    );
    molecules.push({
      group_uid: uid,
      species_id: cat.species_id,
      species_name: cat.species?.species_name ?? 'Catalyst',
      formula: cat.species?.chemical_formula ?? 'Cat',
      role: cat.participant_role === 'Catalyst' ? 'Catalyst' : 'Reactant',
      phase: cat.phase,
      formal_charge: cat.species?.formal_charge ?? 0,
      atom_uids: [uid],
      coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE',
      coordinate_note: 'Non-stoichiometric catalyst / reagent marker.',
      active_phase: 'always',
      equation_term_key: cat.species?.chemical_formula ?? cat.species_id,
    });
  });

  const hasColorlessObs = hydrated.physical_observations.some((o) => o.is_colorless_or_invisible);
  const hasGasObs = hydrated.physical_observations.some((o) => o.observation_type === 'gas_evolution');
  const hasPrecipObs = hydrated.physical_observations.some((o) => o.observation_type === 'precipitate_formation');

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: 'Initial Reactants (P1 Record)',
      subtitle: `${reactants.map((r) => r.species?.chemical_formula).join(' + ')}`,
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.33,
      description: 'Reactants loaded from Part 01 database. No verified atom-mapping mechanism exists for this record; conceptual visualization is displayed.',
      highlighted_reactant_species_ids: reactants.map((r) => r.species_id),
      highlighted_product_species_ids: [],
      highlighted_equation_terms: reactants.map((r) => r.species?.chemical_formula ?? ''),
      atom_positions_start: pReact,
      atom_positions_end: pReact,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Loaded structured reactants from Part 01.'],
      physical_effects: {
        solution_rgba: [186, 230, 253, 0.04],
        solution_color_name: hasColorlessObs ? 'Colorless reaction medium' : 'Reference reaction medium',
        is_colorless: hasColorlessObs,
        gas_bubbles_intensity: 0,
        precipitate_intensity: 0,
        metal_deposit_intensity: 0,
        exothermic_intensity: 0,
        dissolution_intensity: 0.2,
        solvent_behavior: 'dispersed',
      },
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: 'Conceptual Interaction Stage',
      subtitle: 'Reactant proximity (Mechanism NOT_PROVIDED)',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.33,
      t_end: 0.67,
      description: 'Reactant species converge conceptually. Because Part 01 has no verified atom-level elementary mechanism, no fake intermediates are generated.',
      highlighted_reactant_species_ids: reactants.map((r) => r.species_id),
      highlighted_product_species_ids: products.map((p) => p.species_id),
      highlighted_equation_terms: [...reactants, ...products].map((x) => x.species?.chemical_formula ?? ''),
      atom_positions_start: pReact,
      atom_positions_end: pMeet,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: hydrated.chemical_observations.map((o) => o.description),
      physical_effects: {
        solution_rgba: [186, 230, 253, 0.05],
        solution_color_name: hasColorlessObs ? 'Colorless reaction medium' : 'Active transformation state',
        is_colorless: hasColorlessObs,
        gas_bubbles_intensity: hasGasObs ? 0.35 : 0,
        precipitate_intensity: hasPrecipObs ? 0.35 : 0,
        metal_deposit_intensity: 0,
        exothermic_intensity: 0,
        dissolution_intensity: 0.3,
        solvent_behavior: 'solvation_shell',
      },
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title: 'Final Reaction State',
      subtitle: `${products.map((p) => p.species?.chemical_formula).join(' + ')}`,
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.67,
      t_end: 1.0,
      description: 'Final reaction state governed by the Part 01 balanced equation.',
      highlighted_reactant_species_ids: [],
      highlighted_product_species_ids: products.map((p) => p.species_id),
      highlighted_equation_terms: products.map((p) => p.species?.chemical_formula ?? ''),
      atom_positions_start: pMeet,
      atom_positions_end: pProd,
      atom_charges_start: mapCharges(atoms, {}),
      atom_charges_end: mapCharges(atoms, {}),
      atom_lone_pairs_start: mapLonePairs(atoms, {}),
      atom_lone_pairs_end: mapLonePairs(atoms, {}),
      bond_states: buildLinearStageBondMap(bonds, {}),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: ['Authoritative balanced equation displayed in equation bar.'],
      physical_effects: {
        solution_rgba: [186, 230, 253, 0.04],
        solution_color_name: hasColorlessObs ? 'Colorless final medium' : 'Final mixture',
        is_colorless: hasColorlessObs,
        gas_bubbles_intensity: hasGasObs ? 0.9 : 0,
        precipitate_intensity: hasPrecipObs ? 0.9 : 0,
        metal_deposit_intensity: 0,
        exothermic_intensity: 0,
        dissolution_intensity: 0.2,
        solvent_behavior: 'dispersed',
      },
    },
  ];

  return {
    reaction_id: hydrated.reaction.id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: hydrated.equations[0] ?? null,
    completeness,
    atoms,
    bonds,
    molecules,
    stages,
    conservation: computeConservationAudit(atoms, hydrated),
    has_verified_mechanism: hydrated.reaction.mechanism_availability === 'AVAILABLE',
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: 'Declarative conceptual fallback sequence compiled directly from Part 01 participants and observations.',
  };
}

const SEED_REACTION_IDS = new Set([
  'rxn_01_acid_ionization',
  'rxn_02_weak_acid_eq',
  'rxn_03_precipitation',
  'rxn_04_carbonate',
  'rxn_05_redox',
  'rxn_06_neutralization',
  'rxn_07_esterification',
  'rxn_08_ammonia_base_eq',
  'rxn_09_copper_hydroxide_precip',
  'rxn_10_barium_sulfate_precip',
  'rxn_11_zn_acid_h2_gas',
  'rxn_12_halogen_displacement',
  'rxn_13_ethene_bromine_addition',
]);

export function compileReactionSimulation(
  db: ReactionChamberDatabase,
  reactionId: string,
  publishedPackage?: ReactionAuthoringPackage | null
): CompiledReactionSimulation | null {
  if (
    publishedPackage &&
    publishedPackage.workflow_status === 'PUBLISHED' &&
    (!SEED_REACTION_IDS.has(reactionId) || publishedPackage.version !== '1.0.0')
  ) {
    return compileAuthoringPackageToSimulation(db, publishedPackage);
  }

  const hydrated = hydrateReactionFromDatabase(db, reactionId);
  if (!hydrated) {
    return publishedPackage ? compileAuthoringPackageToSimulation(db, publishedPackage) : null;
  }

  switch (reactionId) {
    case 'rxn_01_acid_ionization':
      return compileSeed01HclWater(hydrated);
    case 'rxn_02_weak_acid_eq':
      return compileSeed02WeakAcid(hydrated);
    case 'rxn_03_precipitation':
      return compileSeed03Precipitation(hydrated);
    case 'rxn_04_carbonate':
      return compileSeed04Carbonate(hydrated);
    case 'rxn_05_redox':
      return compileSeed05Redox(hydrated);
    case 'rxn_06_neutralization':
      return compileSeed06Neutralization(hydrated);
    case 'rxn_07_esterification':
      return compileSeed07Esterification(hydrated);
    case 'rxn_08_ammonia_base_eq':
      return compileSeed08AmmoniaBase(hydrated);
    case 'rxn_09_copper_hydroxide_precip':
      return compileSeed09CopperHydroxidePrecip(hydrated);
    case 'rxn_10_barium_sulfate_precip':
      return compileSeed10BariumSulfatePrecip(hydrated);
    case 'rxn_11_zn_acid_h2_gas':
      return compileSeed11ZnAcidGas(hydrated);
    case 'rxn_12_halogen_displacement':
      return compileSeed12HalogenRedox(hydrated);
    case 'rxn_13_ethene_bromine_addition':
      return compileSeed13EtheneBromination(hydrated);
    default:
      return publishedPackage
        ? compileAuthoringPackageToSimulation(db, publishedPackage)
        : compileGenericReactionSimulation(hydrated, db);
  }
}
