import { buildP1RecordsFromAuthoringPackage } from '../authoring/p1Adapter.ts';
import type { ReactionAuthoringPackage } from '../authoring/types.ts';
import type { HydratedReactionRecord, ReactionChamberDatabase } from '../types.ts';
import {
  buildConceptualAtomListFromFormula,
  computeApproximatePartialCharges,
  deriveLocalCoordinatesFromP1Structure,
  findStructureForSpecies,
  getElementVisualSpec,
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

function buildHydratedFromPackage(
  db: ReactionChamberDatabase,
  pkg: ReactionAuthoringPackage
): HydratedReactionRecord {
  const speciesMap = new Map(db.species.map((s) => [s.id, s]));
  const compoundMap = new Map(db.compounds.map((c) => [c.id, c]));
  const p1Recs = buildP1RecordsFromAuthoringPackage(pkg);

  const participants = p1Recs.participants.map((p) => {
    const sp = speciesMap.get(p.species_id) ?? null;
    const cmp = sp?.compound_id ? compoundMap.get(sp.compound_id) ?? null : null;
    return { ...p, species: sp, compound: cmp };
  });

  const sourceIds = new Set<string>(pkg.info.source_records);
  return {
    reaction: p1Recs.reaction,
    equations: [p1Recs.equation],
    participants,
    conditions: [p1Recs.condition],
    physical_observations: p1Recs.physical_observations,
    chemical_observations: p1Recs.chemical_observations,
    properties: db.scientific_properties.filter(
      (pr) => pr.entity_type === 'reaction' && pr.entity_id === pkg.reaction_id
    ),
    sources: db.data_sources.filter((s) => sourceIds.has(s.source_id)),
    validation_reports: db.validation_reports.filter(
      (v) => v.entity_type === 'reaction' && v.entity_id === pkg.reaction_id
    ),
  };
}

/**
 * Compiles any Part 03 ReactionAuthoringPackage (draft preview or published release)
 * directly into a Part 02 CompiledReactionSimulation using purely declarative stage data.
 */
export function compileAuthoringPackageToSimulation(
  db: ReactionChamberDatabase,
  pkg: ReactionAuthoringPackage
): CompiledReactionSimulation {
  const hydrated = buildHydratedFromPackage(db, pkg);
  const completeness = validateReactionForSimulation(hydrated, db);
  const reactants = hydrated.participants.filter((p) => p.participant_role === 'Reactant');
  const catalysts = hydrated.participants.filter(
    (p) => p.participant_role === 'Catalyst' || p.participant_role === 'Reagent'
  );

  const atoms: SimAtomNode[] = [];
  const bonds: SimBondEdge[] = [];
  const molecules: SimMoleculeGroup[] = [];
  const speciesToAtoms = new Map<string, string[]>();
  const localOffsetsByAtom = new Map<string, Vec3>();

  reactants.forEach((part, pIdx) => {
    const coeff = Math.max(1, Math.min(3, Math.round(part.stoichiometric_coefficient ?? 1)));
    for (let copy = 0; copy < coeff; copy++) {
      const molUid = `p3_r_${pIdx}_${copy}`;
      const st = findStructureForSpecies(db, part.species, part.compound);
      const atomUids: string[] = [];
      let method: CoordinateMethodLabel = 'CONCEPTUAL_ION_OR_LATTICE';
      let note = 'Derived from ChemicalSpecies formula (Part 03 declarative author).';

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
          localOffsetsByAtom.set(uid, { x: local.x * 0.72, y: local.y * 0.72, z: local.z * 0.72 });
          const spec = getElementVisualSpec(aInfo.element);
          atoms.push({
            atom_uid: uid,
            element: spec.symbol,
            atomic_number: spec.atomicNumber,
            cpk_color: spec.cpkColor,
            radius: spec.radiusPx,
            label: aInfo.label ?? spec.symbol,
            originating_species_id: part.species_id,
            originating_molecule_uid: molUid,
            initial_formal_charge: aInfo.formal_charge,
            final_formal_charge: aInfo.formal_charge,
            partial_charge: null,
            lone_pairs_initial: aInfo.element === 'O' ? 2 : aInfo.element === 'N' ? 1 : 0,
            lone_pairs_final: aInfo.element === 'O' ? 2 : aInfo.element === 'N' ? 1 : 0,
            oxidation_state_initial: null,
            oxidation_state_final: null,
            role_tag: 'reactant',
          });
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
          const rad = els.length === 1 ? 0 : 22;
          localOffsetsByAtom.set(uid, {
            x: Math.cos(angle) * rad,
            y: Math.sin(angle) * rad,
            z: 0,
          });
          const spec = getElementVisualSpec(el);
          const chg = eIdx === 0 ? part.species?.formal_charge ?? 0 : 0;
          atoms.push({
            atom_uid: uid,
            element: spec.symbol,
            atomic_number: spec.atomicNumber,
            cpk_color: spec.cpkColor,
            radius: spec.radiusPx,
            label: spec.symbol,
            originating_species_id: part.species_id,
            originating_molecule_uid: molUid,
            initial_formal_charge: chg,
            final_formal_charge: chg,
            partial_charge: null,
            lone_pairs_initial: el === 'O' ? 2 : el === 'Cl' ? 3 : 0,
            lone_pairs_final: el === 'O' ? 2 : el === 'Cl' ? 3 : 0,
            oxidation_state_initial: null,
            oxidation_state_final: null,
            role_tag: 'reactant',
          });
        });
      }

      const prevList = speciesToAtoms.get(part.species_id) ?? [];
      speciesToAtoms.set(part.species_id, [...prevList, ...atomUids]);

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
    }
  });

  // Catalysts remain intact across stages
  catalysts.forEach((cat, cIdx) => {
    const els = buildConceptualAtomListFromFormula(cat.species?.chemical_formula ?? 'X');
    const molUid = `p3_cat_${cIdx}`;
    const atomUids: string[] = [];
    els.forEach((el, eIdx) => {
      const uid = `${molUid}_a${eIdx}`;
      atomUids.push(uid);
      localOffsetsByAtom.set(uid, { x: eIdx * 16 - 8, y: 0, z: -18 });
      const spec = getElementVisualSpec(el);
      atoms.push({
        atom_uid: uid,
        element: spec.symbol,
        atomic_number: spec.atomicNumber,
        cpk_color: spec.cpkColor,
        radius: spec.radiusPx,
        label: spec.symbol,
        originating_species_id: cat.species_id,
        originating_molecule_uid: molUid,
        initial_formal_charge: 0,
        final_formal_charge: 0,
        partial_charge: null,
        lone_pairs_initial: 0,
        lone_pairs_final: 0,
        oxidation_state_initial: null,
        oxidation_state_final: null,
        role_tag: 'catalyst',
      });
    });
    speciesToAtoms.set(cat.species_id, atomUids);
    molecules.push({
      group_uid: molUid,
      species_id: cat.species_id,
      species_name: cat.species?.species_name ?? cat.species_id,
      formula: cat.species?.chemical_formula ?? '?',
      role: 'Catalyst',
      phase: cat.phase,
      formal_charge: 0,
      atom_uids: atomUids,
      coordinate_method: 'CONCEPTUAL_ION_OR_LATTICE',
      coordinate_note: 'Catalyst/reagent stays conserved.',
      active_phase: 'always',
      equation_term_key: cat.species?.chemical_formula ?? cat.species_id,
    });
  });

  // Approximate partial charges from Pauling EN
  const partials = computeApproximatePartialCharges(
    atoms.map((a) => ({ uid: a.atom_uid, element: a.element, formal_charge: a.initial_formal_charge })),
    bonds.map((b) => ({ a: b.atom_uid_a, b: b.atom_uid_b, order: b.initial_order }))
  );
  for (const a of atoms) {
    const val = partials[a.atom_uid];
    a.partial_charge = Math.abs(val - a.initial_formal_charge) >= 0.05 ? val : null;
  }

  // Fallback stage if author hasn't added declarative stages yet
  const rawStages =
    pkg.declarative_stages.length > 0
      ? pkg.declarative_stages
      : [
          {
            stage_id: 'st_default_1',
            stage_code: 'STATE 01',
            stage_kind: 'initial_mixture' as const,
            display_name: 'Initial Authored Mixture',
            description:
              pkg.info.description || 'Initial state of reactants from Part 03 authoring record.',
            duration_sec: 4,
            active_species_ids: reactants.map((r) => r.species_id),
            species_layouts: {},
            highlighted_bond_change_ids: [],
            observation_effects: {
              solution_color_name: pkg.visual_colors.bulk_solution_color.initial_name,
              solution_rgba: pkg.visual_colors.bulk_solution_color.initial_rgba,
              is_colorless: pkg.visual_colors.bulk_solution_color.is_colorless_initial,
              gas_bubbles_intensity: 0,
              precipitate_intensity: 0,
              metal_deposit_intensity: 0,
              exothermic_intensity: 0,
              dissolution_intensity: 0,
              solvent_behavior: 'dispersed' as const,
            },
            scientific_classification: 'APPROXIMATE' as const,
          },
          {
            stage_id: 'st_default_2',
            stage_code: 'STATE 02',
            stage_kind: 'final_mixture' as const,
            display_name: 'Product Transformation',
            description: `${pkg.equation.molecular_equation || pkg.info.reaction_name}`,
            duration_sec: 4,
            active_species_ids: hydrated.participants.map((p) => p.species_id),
            species_layouts: {},
            highlighted_bond_change_ids: [],
            observation_effects: {
              solution_color_name: pkg.visual_colors.bulk_solution_color.final_name,
              solution_rgba: pkg.visual_colors.bulk_solution_color.final_rgba,
              is_colorless: pkg.visual_colors.bulk_solution_color.is_colorless_final,
              gas_bubbles_intensity: pkg.observations.some(
                (o) => o.observation_type === 'gas_evolution'
              )
                ? 0.85
                : 0,
              precipitate_intensity: pkg.observations.some(
                (o) => o.observation_type === 'precipitate_formation'
              )
                ? 0.85
                : 0,
              metal_deposit_intensity: 0,
              exothermic_intensity: pkg.observations.some(
                (o) => o.observation_type === 'temperature_change'
              )
                ? 0.6
                : 0,
              dissolution_intensity: 0,
              solvent_behavior: 'dispersed' as const,
            },
            scientific_classification: 'APPROXIMATE' as const,
          },
        ];

  const totalDur = Math.max(
    1,
    rawStages.reduce((acc, s) => acc + Math.max(0.5, s.duration_sec || 3), 0)
  );
  let cursor = 0;

  const computeStagePositions = (
    stageIdx: number,
    layoutOverrides: Record<string, { x: number; y: number; z: number }>
  ): Record<string, Vec3> => {
    const out: Record<string, Vec3> = {};
    const tFrac = rawStages.length <= 1 ? 0 : stageIdx / (rawStages.length - 1);

    molecules.forEach((mol, mIdx) => {
      const ov = layoutOverrides[mol.species_id];
      const defaultX =
        mol.role === 'Catalyst'
          ? 0
          : -120 + mIdx * 85 + tFrac * (mol.role === 'Reactant' ? 60 : 0);
      const defaultY = mol.role === 'Catalyst' ? -130 : (mIdx % 2 === 0 ? -1 : 1) * 42 * (1 - tFrac * 0.45);
      const anchor = ov ?? { x: defaultX, y: defaultY, z: 0 };

      for (const aUid of mol.atom_uids) {
        const local = localOffsetsByAtom.get(aUid) ?? { x: 0, y: 0, z: 0 };
        out[aUid] = {
          x: anchor.x + local.x,
          y: anchor.y + local.y,
          z: anchor.z + local.z,
        };
      }
    });
    return out;
  };

  const stages: SimStageDefinition[] = rawStages.map((st, idx) => {
    const startT = cursor;
    const dur = Math.max(0.5, st.duration_sec || 3);
    const endT = idx === rawStages.length - 1 ? 1.0 : Math.min(1.0, startT + dur / totalDur);
    cursor = endT;

    const prevStage = idx > 0 ? rawStages[idx - 1] : st;
    const posStart = computeStagePositions(Math.max(0, idx - 1), prevStage.species_layouts);
    const posEnd = computeStagePositions(idx, st.species_layouts);

    const charges: Record<string, number> = {};
    const lonePairs: Record<string, number> = {};
    for (const a of atoms) {
      charges[a.atom_uid] =
        idx === rawStages.length - 1 ? a.final_formal_charge : a.initial_formal_charge;
      lonePairs[a.atom_uid] =
        idx === rawStages.length - 1 ? a.lone_pairs_final : a.lone_pairs_initial;
    }

    const bondStates: SimStageDefinition['bond_states'] = {};
    for (const b of bonds) {
      const hl: BondChangeState = st.highlighted_bond_change_ids.length > 0 ? 'ORDER_DECREASE' : 'UNCHANGED';
      bondStates[b.bond_uid] = {
        visible_start: true,
        visible_end: true,
        order_start: b.initial_order,
        order_end: b.final_order,
        highlight: hl,
      };
    }

    return {
      stage_index: idx,
      stage_code: st.stage_code || `STATE 0${idx + 1}`,
      title: st.display_name,
      subtitle: `${pkg.mechanism.classification} · ${pkg.version}`,
      representation_status: st.scientific_classification,
      is_conceptual: pkg.mechanism.mechanism_availability !== 'AVAILABLE',
      t_start: Number(startT.toFixed(4)),
      t_end: Number(endT.toFixed(4)),
      description: st.description,
      highlighted_reactant_species_ids: idx < rawStages.length - 1 ? reactants.map((r) => r.species_id) : [],
      highlighted_product_species_ids:
        idx === rawStages.length - 1
          ? hydrated.participants
              .filter((p) => p.participant_role === 'Product')
              .map((p) => p.species_id)
          : [],
      highlighted_equation_terms: hydrated.participants
        .filter((p) => p.participant_role === 'Reactant' || p.participant_role === 'Product')
        .map((p) => p.species?.chemical_formula ?? '')
        .filter(Boolean),
      atom_positions_start: posStart,
      atom_positions_end: posEnd,
      atom_charges_start: charges,
      atom_charges_end: charges,
      atom_lone_pairs_start: lonePairs,
      atom_lone_pairs_end: lonePairs,
      bond_states: bondStates,
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: [
        ...pkg.bond_changes.map((bc) => `${bc.change_type}: ${bc.notes || bc.change_id}`),
        ...(pkg.mechanism.steps[idx]?.reactive_events ?? []),
      ].slice(0, 4),
      physical_effects: {
        ...st.observation_effects,
      },
    };
  });

  const reactantCounts: Record<string, number> = {};
  const productCounts: Record<string, number> = {};
  let chargeReactant = 0;
  let chargeProduct = 0;
  for (const a of atoms) {
    if (a.role_tag === 'catalyst') continue;
    reactantCounts[a.element] = (reactantCounts[a.element] ?? 0) + 1;
    productCounts[a.element] = (productCounts[a.element] ?? 0) + 1;
    chargeReactant += a.initial_formal_charge;
    chargeProduct += a.final_formal_charge;
  }

  const conservation: ConservationAudit = {
    atom_counts_reactant: reactantCounts,
    atom_counts_product: productCounts,
    atoms_conserved: pkg.last_validation?.atom_balance.conserved ?? true,
    charge_reactant: chargeReactant,
    charge_product: chargeProduct,
    charge_conserved: pkg.last_validation?.charge_balance.conserved ?? true,
    mapped_atom_count: atoms.length,
  };

  return {
    reaction_id: pkg.reaction_id,
    reaction: hydrated.reaction,
    hydrated,
    primary_equation: hydrated.equations[0] ?? null,
    completeness,
    atoms,
    bonds,
    molecules,
    stages,
    conservation,
    has_verified_mechanism: pkg.mechanism.mechanism_availability === 'AVAILABLE',
    overall_representation_status:
      pkg.mechanism.classification === 'REFERENCE_SUPPORTED'
        ? 'REFERENCE'
        : pkg.mechanism.classification === 'COMPUTATION_SUPPORTED'
          ? 'COMPUTED'
          : 'APPROXIMATE',
    sequence_note:
      pkg.simplification_label ??
      pkg.mechanism.rationale ??
      'Compiled directly from Part 03 declarative authoring package.',
  };
}
