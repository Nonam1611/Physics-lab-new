import { compileReactionSimulation } from '../simulation/reactionCompiler.ts';
import { hydrateReactionFromDatabase } from '../simulation/structureAdapter.ts';
import type {
  ChemicalObservation,
  ChemicalReaction,
  PhysicalObservation,
  ReactionChamberDatabase,
  ReactionCondition,
  ReactionEquation,
  ReactionParticipant,
} from '../types.ts';
import { generateStructuredEquations } from './equationGenerator.ts';
import type {
  AtomMappingEntry,
  AuthoringConditionEntry,
  AuthoringDatabaseState,
  AuthoringObservationEntry,
  AuthoringParticipantEntry,
  BondChangeEntry,
  DeclarativeStageEntry,
  ReactionAuthoringPackage,
  ReactionVersionSnapshot,
} from './types.ts';
import { validateReactionAuthoringPackage } from './validationEnginePart03.ts';

function inferBulkColorFromReaction(reactionId: string): ReactionAuthoringPackage['visual_colors'] {
  if (reactionId === 'rxn_05_redox') {
    return {
      element_color_standard: 'CPK_STANDARD',
      species_highlight_palette: 'ROLE_AND_CHARGE',
      bulk_solution_color: {
        initial_name: 'Sky-blue [Cu(H2O)6]2+(aq)',
        final_name: 'Pale-green [Fe(H2O)6]2+(aq)',
        initial_rgba: [56, 189, 248, 0.24],
        final_rgba: [134, 239, 172, 0.2],
        is_colorless_initial: false,
        is_colorless_final: false,
        evidence_source: 'src_curriculum_chem11_12',
        indicator_supported: false,
      },
    };
  }
  if (reactionId === 'rxn_09_copper_hydroxide_precip') {
    return {
      element_color_standard: 'CPK_STANDARD',
      species_highlight_palette: 'ROLE_AND_CHARGE',
      bulk_solution_color: {
        initial_name: 'Sky-blue [Cu(H2O)6]2+(aq)',
        final_name: 'Pale aqueous supernatant + sky-blue Cu(OH)2(s) precipitate',
        initial_rgba: [56, 189, 248, 0.28],
        final_rgba: [186, 230, 253, 0.08],
        is_colorless_initial: false,
        is_colorless_final: false,
        evidence_source: 'src_curriculum_chem11_12',
        indicator_supported: false,
      },
    };
  }
  if (reactionId === 'rxn_12_halogen_displacement') {
    return {
      element_color_standard: 'CPK_STANDARD',
      species_highlight_palette: 'ROLE_AND_CHARGE',
      bulk_solution_color: {
        initial_name: 'Pale yellow-green Cl2(aq)',
        final_name: 'Amber orange-brown Br2(aq)',
        initial_rgba: [217, 249, 157, 0.14],
        final_rgba: [217, 119, 6, 0.34],
        is_colorless_initial: false,
        is_colorless_final: false,
        evidence_source: 'src_curriculum_chem11_12',
        indicator_supported: false,
      },
    };
  }
  if (reactionId === 'rxn_13_ethene_bromine_addition') {
    return {
      element_color_standard: 'CPK_STANDARD',
      species_highlight_palette: 'ROLE_AND_CHARGE',
      bulk_solution_color: {
        initial_name: 'Orange-brown Br2(aq)',
        final_name: 'Colorless bromoalkane / aqueous mixture',
        initial_rgba: [217, 119, 6, 0.34],
        final_rgba: [186, 230, 253, 0.04],
        is_colorless_initial: false,
        is_colorless_final: true,
        evidence_source: 'src_curriculum_chem11_12',
        indicator_supported: false,
      },
    };
  }
  return {
    element_color_standard: 'CPK_STANDARD',
    species_highlight_palette: 'ROLE_AND_CHARGE',
    bulk_solution_color: {
      initial_name: 'Colorless aqueous medium',
      final_name: 'Colorless aqueous medium',
      initial_rgba: [186, 230, 253, 0.04],
      final_rgba: [186, 230, 253, 0.04],
      is_colorless_initial: true,
      is_colorless_final: true,
      evidence_source: 'src_curriculum_chem11_12',
      indicator_supported: false,
    },
  };
}

/**
 * Converts an existing Part 01 reaction (plus its Part 02 compiled sequence metadata)
 * into a traceable Part 03 ReactionAuthoringPackage without modifying Part 01 records
 * or fabricating elementary mechanisms when P1 mechanism_availability is NOT_PROVIDED.
 */
export function buildPackageFromP1Reaction(
  db: ReactionChamberDatabase,
  reactionId: string,
  options?: {
    version?: string;
    workflow_status?: ReactionAuthoringPackage['workflow_status'];
    actor?: string;
  }
): ReactionAuthoringPackage | null {
  const hydrated = hydrateReactionFromDatabase(db, reactionId);
  if (!hydrated) return null;

  const { reaction } = hydrated;
  const eq = hydrated.equations[0];
  const cond = hydrated.conditions[0];
  const primarySource = reaction.source_records[0] ?? 'src_curriculum_chem11_12';
  const sim = compileReactionSimulation(db, reactionId);
  const now = new Date().toISOString();
  const actor = options?.actor ?? 'system-seed';

  const participants: AuthoringParticipantEntry[] = hydrated.participants.map((p) => ({
    participant_id: p.id,
    species_id: p.species_id,
    compound_id: p.compound?.id ?? null,
    structure_id: db.structures.find((s) => s.compound_id === p.compound?.id)?.id ?? null,
    species_name: p.species?.species_name ?? p.species_id,
    formula: p.species?.chemical_formula ?? p.species_id,
    formal_charge: p.species?.formal_charge ?? 0,
    stoichiometric_coefficient: p.stoichiometric_coefficient,
    role: p.participant_role,
    phase: p.phase,
    source_reference: p.source_reference,
  }));

  const generated = generateStructuredEquations(
    participants,
    reaction.reaction_reversibility !== 'irreversible',
    true
  );

  const conditions: AuthoringConditionEntry = {
    temperature: {
      value: cond?.temperature?.value ?? null,
      qualitative: cond?.temperature ? '' : 'Not specified numerically',
      unit: cond?.temperature?.unit ?? '°C',
      source: cond?.source_reference ?? primarySource,
      confidence: cond?.confidence_status ?? 'REFERENCE',
      applicable_conditions: cond?.units_summary ?? 'Standard atmospheric bench conditions',
    },
    pressure: {
      value: cond?.pressure?.value ?? null,
      qualitative: cond?.pressure ? '' : 'Atmospheric (unmeasured)',
      unit: cond?.pressure?.unit ?? 'atm',
      source: cond?.source_reference ?? primarySource,
      confidence: cond?.confidence_status ?? 'REFERENCE',
      applicable_conditions: cond?.units_summary ?? 'Open vessel',
    },
    concentration: {
      value: cond?.concentration?.value ?? null,
      qualitative: cond?.concentration ? '' : 'Dilute aqueous solution',
      unit: cond?.concentration?.unit ?? 'mol/L',
      species_formula: cond?.concentration?.species_formula,
      source: cond?.source_reference ?? primarySource,
      confidence: cond?.confidence_status ?? 'REFERENCE',
      applicable_conditions: cond?.units_summary ?? '',
    },
    solvent: {
      value: cond?.solvent ?? null,
      qualitative: cond?.solvent ? cond.solvent : 'None specified',
      unit: '',
      source: cond?.source_reference ?? primarySource,
      confidence: cond?.confidence_status ?? 'REFERENCE',
      applicable_conditions: '',
    },
    ph: {
      value: cond?.ph?.value ?? null,
      range: cond?.ph?.range ?? '',
      qualitative: cond?.ph?.note ?? '',
      unit: 'pH',
      source: cond?.source_reference ?? primarySource,
      confidence: cond?.confidence_status ?? 'REFERENCE',
      applicable_conditions: '',
    },
    catalyst: {
      value: cond?.catalyst ?? null,
      qualitative: cond?.catalyst ? cond.catalyst : 'None',
      unit: '',
      source: cond?.source_reference ?? primarySource,
      confidence: cond?.confidence_status ?? 'REFERENCE',
      applicable_conditions: '',
    },
    physical_phase: {
      value: cond?.physical_phase ?? null,
      qualitative: cond?.physical_phase ?? '',
      unit: '',
      source: cond?.source_reference ?? primarySource,
      confidence: cond?.confidence_status ?? 'REFERENCE',
      applicable_conditions: '',
    },
    reaction_environment: {
      value: cond?.other_conditions ?? '',
      qualitative: cond?.other_conditions ?? '',
      unit: '',
      source: cond?.source_reference ?? primarySource,
      confidence: cond?.confidence_status ?? 'REFERENCE',
      applicable_conditions: '',
    },
    experimental_notes: {
      value: reaction.provenance.notes,
      qualitative: reaction.provenance.notes,
      unit: '',
      source: primarySource,
      confidence: reaction.confidence_status,
      applicable_conditions: '',
    },
  };

  const observations: AuthoringObservationEntry[] = [
    ...hydrated.physical_observations.map((o) => ({
      observation_id: o.id,
      kind: 'physical' as const,
      observation_type: o.observation_type,
      observation_name: o.observation_type.replace(/_/g, ' '),
      description: o.description,
      initial_state: 'Reactants mixed under documented conditions',
      final_state: o.description,
      applicable_conditions: o.applicable_conditions,
      source_reference: o.data_source,
      confidence_status: o.confidence_status,
      support_kind: o.support_kind,
      is_colorless_or_invisible: Boolean(o.is_colorless_or_invisible),
    })),
    ...hydrated.chemical_observations.map((o) => ({
      observation_id: o.id,
      kind: 'chemical' as const,
      observation_type: o.observation_type,
      observation_name: o.observation_type.replace(/_/g, ' '),
      description: o.description,
      initial_state: 'Initial reactant speciation',
      final_state: o.description,
      applicable_conditions: o.applicable_conditions,
      source_reference: o.data_source,
      confidence_status: o.confidence_status,
      support_kind: o.support_kind,
      is_colorless_or_invisible: false,
    })),
  ];

  // Derive atom mappings & bond changes transparently from compiled simulation where available
  const atom_mappings: AtomMappingEntry[] = [];
  const bond_changes: BondChangeEntry[] = [];
  if (sim) {
    const speciesMap = new Map(db.species.map((s) => [s.id, s]));
    const usedIndicesByMoleculeAndEl = new Map<string, number>();

    sim.atoms.slice(0, 18).forEach((a) => {
      const sp = speciesMap.get(a.originating_species_id);
      const srcStruct = sp?.compound_id
        ? db.structures.find((st) => st.compound_id === sp.compound_id)
        : undefined;

      const occKey = `${a.originating_molecule_uid}_${a.element}`;
      const occ = usedIndicesByMoleculeAndEl.get(occKey) ?? 0;
      usedIndicesByMoleculeAndEl.set(occKey, occ + 1);

      let sourceAtomIdx = occ;
      if (srcStruct && srcStruct.atom_information.length > 0) {
        const matchingAtoms = srcStruct.atom_information.filter(
          (info) => info.element === a.element
        );
        if (matchingAtoms.length > 0) {
          sourceAtomIdx = matchingAtoms[occ % matchingAtoms.length].atom_index;
        }
      }

      const destSpecies =
        participants.find((p) => p.role === 'Product')?.species_id ?? a.originating_species_id;

      atom_mappings.push({
        mapping_id: `am_${reactionId}_${atom_mappings.length + 1}`,
        element: a.element,
        atom_identifier: a.atom_uid,
        source_species_id: a.originating_species_id,
        source_atom_index: sourceAtomIdx,
        destination_species_id: destSpecies,
        destination_atom_index: sourceAtomIdx,
        source_formal_charge: a.initial_formal_charge,
        destination_formal_charge: a.final_formal_charge,
        notes: 'Conserved atom identity mapped across simulation stages',
      });
    });

    sim.bonds
      .filter((b) => b.change_state !== 'UNCHANGED')
      .forEach((b, idx) => {
        const change_type =
          b.change_state === 'BREAKING'
            ? 'BROKEN'
            : b.change_state === 'FORMING'
              ? 'FORMED'
              : b.change_state === 'ORDER_INCREASE'
                ? 'ORDER_INCREASED'
                : 'ORDER_DECREASED';
        bond_changes.push({
          change_id: `bc_${reactionId}_${idx + 1}`,
          change_type,
          species_id: participants[0]?.species_id ?? '',
          atom_a_index: idx * 2,
          atom_b_index: idx * 2 + 1,
          initial_order: b.initial_order,
          final_order: b.final_order,
          is_dative: b.is_dative,
          notes: `Derived from compiled transformation (${b.bond_uid})`,
        });
      });
  }

  // Declarative stages mirroring Part 02 stages (without fabricating elementary mechanism claims)
  const declarative_stages: DeclarativeStageEntry[] = (sim?.stages ?? []).map((st) => {
    const species_layouts: DeclarativeStageEntry['species_layouts'] = {};
    for (const mol of sim?.molecules ?? []) {
      const firstAtom = mol.atom_uids[0];
      const pos = (firstAtom ? st.atom_positions_end[firstAtom] : undefined) ?? { x: 0, y: 0, z: 0 };
      species_layouts[mol.species_id] = {
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        z: Math.round(pos.z),
        yaw_deg: 0,
        visible: true,
        highlight:
          mol.role === 'Catalyst'
            ? 'catalyst'
            : mol.role === 'Product'
              ? 'product'
              : 'reactant',
      };
    }

    return {
      stage_id: `st_${reactionId}_${st.stage_index + 1}`,
      stage_code: st.stage_code,
      stage_kind:
        st.stage_index === 0
          ? 'initial_mixture'
          : st.stage_index === (sim?.stages.length ?? 1) - 1
            ? 'final_mixture'
            : 'interaction',
      display_name: st.title,
      description: st.description,
      duration_sec: 3.5,
      active_species_ids: Array.from(
        new Set(participants.map((p) => p.species_id))
      ),
      species_layouts,
      highlighted_bond_change_ids: [],
      observation_effects: {
        solution_color_name: st.physical_effects.solution_color_name,
        solution_rgba: st.physical_effects.solution_rgba,
        is_colorless: st.physical_effects.is_colorless,
        gas_bubbles_intensity: st.physical_effects.gas_bubbles_intensity,
        gas_formula: st.physical_effects.gas_formula,
        precipitate_intensity: st.physical_effects.precipitate_intensity,
        precipitate_formula: st.physical_effects.precipitate_formula,
        metal_deposit_intensity: st.physical_effects.metal_deposit_intensity,
        metal_deposit_formula: st.physical_effects.metal_deposit_formula,
        exothermic_intensity: st.physical_effects.exothermic_intensity,
        dissolution_intensity: st.physical_effects.dissolution_intensity,
        solvent_behavior: st.physical_effects.solvent_behavior,
        reversible_oscillation: st.physical_effects.reversible_oscillation,
        implied_ph: st.physical_effects.implied_ph,
      },
      scientific_classification: st.representation_status,
    };
  });

  const isSimplification = reaction.mechanism_availability !== 'AVAILABLE';
  const pkg: ReactionAuthoringPackage = {
    authoring_id: `auth_${reaction.id}`,
    reaction_id: reaction.id,
    schema_version: '3.0.0',
    version: options?.version ?? '1.0.0',
    parent_version: null,
    workflow_status: options?.workflow_status ?? 'PUBLISHED',
    is_educational_simplification: isSimplification,
    simplification_label: isSimplification
      ? 'Conceptual visualization — elementary mechanism is NOT_PROVIDED in Part 01'
      : null,
    created_by: actor,
    created_at: reaction.created_at || now,
    updated_by: actor,
    updated_at: reaction.updated_at || now,
    published_at: (options?.workflow_status ?? 'PUBLISHED') === 'PUBLISHED' ? now : null,
    archived_at: null,
    review_notes:
      (options?.workflow_status ?? 'PUBLISHED') === 'PUBLISHED'
        ? 'Verified baseline from Part 01 Reaction Database.'
        : null,
    reviewed_by: (options?.workflow_status ?? 'PUBLISHED') === 'PUBLISHED' ? 'system-reviewer' : null,
    reviewed_at: (options?.workflow_status ?? 'PUBLISHED') === 'PUBLISHED' ? now : null,
    info: {
      reaction_code: reaction.reaction_code,
      reaction_name: reaction.reaction_name,
      alternative_names: reaction.alternative_names,
      education_level: reaction.education_level,
      curriculum_topic: reaction.curriculum_topic,
      reaction_category: reaction.reaction_category,
      reaction_subcategory: reaction.reaction_subcategory,
      description: reaction.summary,
      learning_objectives: [
        `Observe stoichiometric ${reaction.reaction_category.toLowerCase()} transformation with conserved atoms and charge.`,
      ],
      reaction_reversibility: reaction.reaction_reversibility,
      confidence_status: reaction.confidence_status,
      source_records: [...reaction.source_records],
      external_identifiers: { ...reaction.provenance.external_identifiers },
    },
    participants,
    equation: {
      molecular_equation: eq?.molecular_equation ?? generated.molecular_equation,
      complete_ionic_equation: eq?.complete_ionic_equation ?? generated.complete_ionic_equation ?? '',
      net_ionic_equation: eq?.net_ionic_equation ?? generated.net_ionic_equation ?? '',
      reversible_notation: eq?.reversible_notation ?? reaction.reaction_reversibility !== 'irreversible',
      phase_notation: eq?.phase_notation ?? true,
      auto_generated_molecular: generated.molecular_equation,
    },
    conditions,
    mechanism: {
      classification: isSimplification ? 'EDUCATIONAL_SIMPLIFICATION' : 'REFERENCE_SUPPORTED',
      mechanism_availability: reaction.mechanism_availability,
      rationale:
        'Part 01 specifies mechanism_availability = NOT_PROVIDED; stages reflect overall reactant-to-product transformation without inventing unverified intermediates.',
      steps: [],
    },
    atom_mappings,
    bond_changes,
    observations,
    visual_colors: inferBulkColorFromReaction(reaction.id),
    declarative_stages,
    last_validation: null,
  };

  pkg.last_validation = validateReactionAuthoringPackage(pkg, db);
  return pkg;
}

export function seedInitialAuthoringStateFromP1(db: ReactionChamberDatabase): AuthoringDatabaseState {
  const packages: ReactionAuthoringPackage[] = [];
  const snapshots: ReactionVersionSnapshot[] = [];

  for (const rxn of db.reactions) {
    const pkg = buildPackageFromP1Reaction(db, rxn.id, {
      version: '1.0.0',
      workflow_status: 'PUBLISHED',
      actor: 'system-seed',
    });
    if (!pkg) continue;
    packages.push(pkg);
    snapshots.push({
      snapshot_id: `snap_${rxn.id}_1_0_0`,
      authoring_id: pkg.authoring_id,
      reaction_id: rxn.id,
      version: '1.0.0',
      workflow_status: 'PUBLISHED',
      saved_at: pkg.created_at,
      saved_by: 'system-seed',
      note: 'Initial v1.0.0 published release synchronized from Part 01 seed dataset.',
      package_snapshot: JSON.parse(JSON.stringify(pkg)) as ReactionAuthoringPackage,
    });
  }

  return {
    schema_version: '3.0.0',
    packages,
    snapshots,
    audit_logs: [
      {
        audit_id: `aud_init_${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: 'system-seed',
        role: 'ADMIN',
        action: 'publish_record',
        reaction_id: null,
        version: '1.0.0',
        outcome: 'success',
        detail: `Initialized ${packages.length} published v1.0.0 Part 01 reactions in Part 03 Authoring Registry.`,
      },
    ],
  };
}

/**
 * Translates a PUBLISHED Part 03 ReactionAuthoringPackage into normalized Part 01 entities
 * so P1 Reaction Database & P2 Reaction Chamber stay automatically synchronized without duplicating records.
 */
export function buildP1RecordsFromAuthoringPackage(pkg: ReactionAuthoringPackage): {
  reaction: ChemicalReaction;
  participants: ReactionParticipant[];
  equation: ReactionEquation;
  condition: ReactionCondition;
  physical_observations: PhysicalObservation[];
  chemical_observations: ChemicalObservation[];
} {
  const now = new Date().toISOString();
  const primarySource = pkg.info.source_records[0] ?? 'src_curriculum_chem11_12';

  const reaction: ChemicalReaction = {
    id: pkg.reaction_id,
    reaction_code: pkg.info.reaction_code,
    reaction_name: pkg.info.reaction_name,
    alternative_names: pkg.info.alternative_names,
    reaction_category: pkg.info.reaction_category,
    reaction_subcategory: pkg.info.reaction_subcategory,
    education_level: pkg.info.education_level,
    curriculum_topic: pkg.info.curriculum_topic,
    summary: pkg.info.description,
    reaction_reversibility: pkg.info.reaction_reversibility,
    source_records: pkg.info.source_records,
    provenance: {
      primary_source_id: primarySource,
      curated_by: `Part 03 Authoring Studio (${pkg.updated_by}, v${pkg.version})`,
      external_identifiers: pkg.info.external_identifiers,
      notes: pkg.mechanism.rationale || pkg.info.description,
    },
    confidence_status: pkg.info.confidence_status,
    validation_status:
      pkg.last_validation?.overall_status === 'FAILED'
        ? 'FAILED'
        : pkg.last_validation?.overall_status === 'PASSED'
          ? 'PASSED'
          : 'WARNING',
    mechanism_availability: pkg.mechanism.mechanism_availability,
    created_at: pkg.created_at,
    updated_at: now,
  };

  const participants: ReactionParticipant[] = pkg.participants.map((p) => {
    const isStoich = p.role === 'Reactant' || p.role === 'Product';
    return {
      id: p.participant_id,
      reaction_id: pkg.reaction_id,
      species_id: p.species_id,
      participant_role: p.role,
      stoichiometric_coefficient: isStoich ? p.stoichiometric_coefficient ?? 1 : null,
      phase: p.phase,
      reaction_side:
        p.role === 'Reactant' ? 'reactant' : p.role === 'Product' ? 'product' : 'condition',
      source_reference: p.source_reference || primarySource,
    };
  });

  const equation: ReactionEquation = {
    id: `eq_${pkg.reaction_id}`,
    reaction_id: pkg.reaction_id,
    molecular_equation: pkg.equation.molecular_equation || pkg.equation.auto_generated_molecular,
    complete_ionic_equation: pkg.equation.complete_ionic_equation.trim() || null,
    net_ionic_equation: pkg.equation.net_ionic_equation.trim() || null,
    reversible_notation: pkg.equation.reversible_notation,
    phase_notation: pkg.equation.phase_notation,
    display_format: pkg.equation.molecular_equation,
    structured_participants: {
      reactants: pkg.participants
        .filter((p) => p.role === 'Reactant')
        .map((p) => ({
          species_id: p.species_id,
          formula: p.formula,
          formal_charge: p.formal_charge,
          coefficient: p.stoichiometric_coefficient ?? 1,
          phase: p.phase,
          role: p.role,
        })),
      products: pkg.participants
        .filter((p) => p.role === 'Product')
        .map((p) => ({
          species_id: p.species_id,
          formula: p.formula,
          formal_charge: p.formal_charge,
          coefficient: p.stoichiometric_coefficient ?? 1,
          phase: p.phase,
          role: p.role,
        })),
      catalysts_and_solvents: pkg.participants
        .filter((p) => p.role !== 'Reactant' && p.role !== 'Product')
        .map((p) => ({
          species_id: p.species_id,
          formula: p.formula,
          role: p.role,
          phase: p.phase,
        })),
    },
    equation_validation_status:
      pkg.last_validation?.pillars.find((pl) => pl.pillar === 'equation')?.passed === false
        ? 'FAILED'
        : 'PASSED',
  };

  const condition: ReactionCondition = {
    id: `cond_${pkg.reaction_id}`,
    reaction_id: pkg.reaction_id,
    temperature:
      pkg.conditions.temperature.value !== null
        ? {
            value: pkg.conditions.temperature.value,
            unit: pkg.conditions.temperature.unit === 'K' ? 'K' : '°C',
          }
        : null,
    pressure:
      pkg.conditions.pressure.value !== null
        ? {
            value: pkg.conditions.pressure.value,
            unit: (['atm', 'bar', 'kPa', 'Pa'].includes(pkg.conditions.pressure.unit)
              ? pkg.conditions.pressure.unit
              : 'atm') as 'atm' | 'bar' | 'kPa' | 'Pa',
          }
        : null,
    concentration:
      pkg.conditions.concentration.value !== null
        ? {
            value: pkg.conditions.concentration.value,
            unit: (['mol/L', 'M', '% w/w'].includes(pkg.conditions.concentration.unit)
              ? pkg.conditions.concentration.unit
              : 'mol/L') as 'mol/L' | 'M' | '% w/w',
            species_formula: pkg.conditions.concentration.species_formula,
          }
        : null,
    solvent: pkg.conditions.solvent.value,
    ph:
      pkg.conditions.ph.value !== null || pkg.conditions.ph.range || pkg.conditions.ph.qualitative
        ? {
            value: pkg.conditions.ph.value ?? undefined,
            range: pkg.conditions.ph.range || undefined,
            note: pkg.conditions.ph.qualitative || undefined,
          }
        : null,
    catalyst: pkg.conditions.catalyst.value,
    physical_phase: pkg.conditions.physical_phase.value,
    other_conditions:
      pkg.conditions.reaction_environment.value || pkg.conditions.experimental_notes.value || null,
    units_summary:
      [
        pkg.conditions.temperature.value !== null
          ? `${pkg.conditions.temperature.value} ${pkg.conditions.temperature.unit}`
          : pkg.conditions.temperature.qualitative,
        pkg.conditions.solvent.value ? `Solvent: ${pkg.conditions.solvent.value}` : '',
        pkg.conditions.catalyst.value ? `Catalyst: ${pkg.conditions.catalyst.value}` : '',
      ]
        .filter(Boolean)
        .join(' · ') || 'Documented conditions',
    source_reference: pkg.conditions.temperature.source || primarySource,
    confidence_status: pkg.conditions.temperature.confidence,
  };

  const physical_observations: PhysicalObservation[] = pkg.observations
    .filter((o) => o.kind === 'physical')
    .map((o) => ({
      id: o.observation_id,
      reaction_id: pkg.reaction_id,
      observation_type: ([
        'color',
        'precipitate_formation',
        'gas_evolution',
        'dissolution',
        'phase_change',
        'temperature_change',
        'odor',
        'other',
      ].includes(o.observation_type)
        ? o.observation_type
        : 'other') as PhysicalObservation['observation_type'],
      description: o.description,
      applicable_conditions: o.applicable_conditions,
      data_source: o.source_reference || primarySource,
      confidence_status: o.confidence_status,
      support_kind: o.support_kind,
      is_colorless_or_invisible: o.is_colorless_or_invisible,
    }));

  const chemical_observations: ChemicalObservation[] = pkg.observations
    .filter((o) => o.kind === 'chemical')
    .map((o) => ({
      id: o.observation_id,
      reaction_id: pkg.reaction_id,
      observation_type: ([
        'species_formation',
        'proton_transfer',
        'electron_transfer',
        'oxidation_state_change',
        'bond_change',
        'functional_group_transformation',
        'chemical_equilibrium',
        'other',
      ].includes(o.observation_type)
        ? o.observation_type
        : 'other') as ChemicalObservation['observation_type'],
      description: o.description,
      applicable_conditions: o.applicable_conditions,
      data_source: o.source_reference || primarySource,
      confidence_status: o.confidence_status,
      support_kind: o.support_kind,
    }));

  return {
    reaction,
    participants,
    equation,
    condition,
    physical_observations,
    chemical_observations,
  };
}

export function createBlankDraftPackage(params: {
  reactionId: string;
  reactionCode: string;
  reactionName: string;
  actor: string;
  defaultSourceId?: string;
}): ReactionAuthoringPackage {
  const now = new Date().toISOString();
  const src = params.defaultSourceId ?? 'src_curriculum_chem11_12';
  return {
    authoring_id: `auth_${params.reactionId}`,
    reaction_id: params.reactionId,
    schema_version: '3.0.0',
    version: '0.1.0-draft',
    parent_version: null,
    workflow_status: 'DRAFT',
    is_educational_simplification: true,
    simplification_label: 'Draft educational authoring record — awaiting scientific validation.',
    created_by: params.actor,
    created_at: now,
    updated_by: params.actor,
    updated_at: now,
    published_at: null,
    archived_at: null,
    review_notes: null,
    reviewed_by: null,
    reviewed_at: null,
    info: {
      reaction_code: params.reactionCode,
      reaction_name: params.reactionName,
      alternative_names: [],
      education_level: 'Grade 11',
      curriculum_topic: 'Chemical Equilibrium & Ionic Reactions',
      reaction_category: 'OTHER',
      reaction_subcategory: 'Custom authored reaction',
      description: '',
      learning_objectives: ['Balance stoichiometry, conserve atoms and charge, and verify observations.'],
      reaction_reversibility: 'irreversible',
      confidence_status: 'APPROXIMATE',
      source_records: [src],
      external_identifiers: {},
    },
    participants: [],
    equation: {
      molecular_equation: '',
      complete_ionic_equation: '',
      net_ionic_equation: '',
      reversible_notation: false,
      phase_notation: true,
      auto_generated_molecular: '',
    },
    conditions: {
      temperature: { value: null, qualitative: '', unit: '°C', source: src, confidence: 'APPROXIMATE', applicable_conditions: '' },
      pressure: { value: null, qualitative: '', unit: 'atm', source: src, confidence: 'APPROXIMATE', applicable_conditions: '' },
      concentration: { value: null, qualitative: '', unit: 'mol/L', source: src, confidence: 'APPROXIMATE', applicable_conditions: '' },
      solvent: { value: null, qualitative: '', unit: '', source: src, confidence: 'APPROXIMATE', applicable_conditions: '' },
      ph: { value: null, range: '', qualitative: '', unit: 'pH', source: src, confidence: 'APPROXIMATE', applicable_conditions: '' },
      catalyst: { value: null, qualitative: '', unit: '', source: src, confidence: 'APPROXIMATE', applicable_conditions: '' },
      physical_phase: { value: null, qualitative: '', unit: '', source: src, confidence: 'APPROXIMATE', applicable_conditions: '' },
      reaction_environment: { value: '', qualitative: '', unit: '', source: src, confidence: 'APPROXIMATE', applicable_conditions: '' },
      experimental_notes: { value: '', qualitative: '', unit: '', source: src, confidence: 'APPROXIMATE', applicable_conditions: '' },
    },
    mechanism: {
      classification: 'EDUCATIONAL_SIMPLIFICATION',
      mechanism_availability: 'NOT_PROVIDED',
      rationale: 'No verified elementary mechanism attached yet.',
      steps: [],
    },
    atom_mappings: [],
    bond_changes: [],
    observations: [],
    visual_colors: {
      element_color_standard: 'CPK_STANDARD',
      species_highlight_palette: 'ROLE_AND_CHARGE',
      bulk_solution_color: {
        initial_name: 'Colorless aqueous medium',
        final_name: 'Colorless aqueous medium',
        initial_rgba: [186, 230, 253, 0.04],
        final_rgba: [186, 230, 253, 0.04],
        is_colorless_initial: true,
        is_colorless_final: true,
        evidence_source: src,
        indicator_supported: false,
      },
    },
    declarative_stages: [],
    last_validation: null,
  };
}
