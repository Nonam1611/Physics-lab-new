import { parseChemicalFormulaScientific } from '../formulaParser.ts';
import type { ReactionChamberDatabase } from '../types.ts';
import {
  validateMolecularStructure,
  validateSourceReference,
} from '../validationEngine.ts';
import type {
  AuthoringValidationReport,
  ReactionAuthoringPackage,
  ValidationPillarResult,
} from './types.ts';

const FORBIDDEN_EXECUTABLE_PATTERN =
  /(\beval\s*\(|\bFunction\s*\(|<script|javascript:|=>\s*\{|__proto__|constructor\b|prototype\b)/i;

function scanForUnsafeExecutablePayload(value: unknown, path = 'root'): string[] {
  const hits: string[] = [];
  if (typeof value === 'string') {
    if (FORBIDDEN_EXECUTABLE_PATTERN.test(value)) {
      hits.push(`Forbidden executable or prototype-pollution token at ${path}.`);
    }
    return hits;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      hits.push(...scanForUnsafeExecutablePayload(item, `${path}[${idx}]`));
    });
    return hits;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
        hits.push(`Forbidden object key "${k}" at ${path}.`);
      }
      hits.push(...scanForUnsafeExecutablePayload(v, `${path}.${k}`));
    }
  }
  return hits;
}

/**
 * Comprehensive 6-Pillar Scientific Validation Engine (Part 03, Section IX A–F):
 *   A. Equation & Conservation Validation
 *   B. Molecular Structure Validation
 *   C. Mechanism & Atom Mapping Validation
 *   D. Observation & 3-Layer Color Consistency Validation
 *   E. Declarative Visualization Soundness Validation
 *   F. Provenance & Scientific Honesty Validation
 */
export function validateReactionAuthoringPackage(
  pkg: ReactionAuthoringPackage,
  p1Db: ReactionChamberDatabase
): AuthoringValidationReport {
  const sourceMap = new Map(p1Db.data_sources.map((s) => [s.source_id, s]));
  const speciesMap = new Map(p1Db.species.map((s) => [s.id, s]));
  const compoundMap = new Map(p1Db.compounds.map((c) => [c.id, c]));
  const structureMap = new Map(p1Db.structures.map((st) => [st.id, st]));

  const reactants = pkg.participants.filter((p) => p.role === 'Reactant');
  const products = pkg.participants.filter((p) => p.role === 'Product');
  const intermediates = pkg.participants.filter((p) => p.role === 'Intermediate');

  // =========================================================================
  // PILLAR A: EQUATION & CONSERVATION VALIDATION
  // =========================================================================
  const eqErrors: string[] = [];
  const eqWarnings: string[] = [];
  const reactantCounts: Record<string, number> = {};
  const productCounts: Record<string, number> = {};
  let reactantCharge = 0;
  let productCharge = 0;

  if (reactants.length === 0) eqErrors.push('At least one Reactant participant is required.');
  if (products.length === 0) eqErrors.push('At least one Product participant is required.');
  if (!pkg.equation.molecular_equation.trim()) {
    eqErrors.push('Molecular equation display string cannot be empty.');
  }

  for (const p of [...reactants, ...products]) {
    if (p.stoichiometric_coefficient === null || p.stoichiometric_coefficient <= 0) {
      eqErrors.push(
        `${p.role} "${p.formula}" must have a positive stoichiometric coefficient.`
      );
    }
    if (p.phase === 'unknown') {
      eqWarnings.push(`${p.role} "${p.formula}" has phase "unknown"; specify (aq/s/l/g) when known.`);
    }
    const parsed = parseChemicalFormulaScientific(p.formula);
    if (!parsed.valid) {
      eqErrors.push(`Invalid formula "${p.formula}": ${parsed.errors.join('; ')}`);
      continue;
    }
    const coeff = p.stoichiometric_coefficient ?? 1;
    for (const [el, cnt] of Object.entries(parsed.elementCounts)) {
      if (p.role === 'Reactant') {
        reactantCounts[el] = (reactantCounts[el] ?? 0) + cnt * coeff;
      } else {
        productCounts[el] = (productCounts[el] ?? 0) + cnt * coeff;
      }
    }
    if (p.role === 'Reactant') {
      reactantCharge += p.formal_charge * coeff;
    } else {
      productCharge += p.formal_charge * coeff;
    }
  }

  const allElements = new Set([
    ...Object.keys(reactantCounts),
    ...Object.keys(productCounts),
  ]);
  let atomsConserved = true;
  for (const el of allElements) {
    const l = reactantCounts[el] ?? 0;
    const r = productCounts[el] ?? 0;
    if (Math.abs(l - r) > 1e-6) {
      atomsConserved = false;
      eqErrors.push(`Element ${el} is unbalanced: reactants=${l}, products=${r}.`);
    }
  }

  const chargeConserved = Math.abs(reactantCharge - productCharge) <= 1e-6;
  if (!chargeConserved) {
    eqErrors.push(
      `Formal charge is unbalanced: reactants=${reactantCharge}, products=${productCharge}.`
    );
  }

  const pillarA: ValidationPillarResult = {
    pillar: 'equation',
    title: 'A. Equation & Stoichiometric Conservation',
    passed: eqErrors.length === 0,
    errors: eqErrors,
    warnings: eqWarnings,
    summary:
      eqErrors.length === 0
        ? `Conserved ${allElements.size} element(s) and net formal charge (${reactantCharge} → ${productCharge}).`
        : `${eqErrors.length} conservation or stoichiometry error(s).`,
  };

  // =========================================================================
  // PILLAR B: MOLECULAR STRUCTURE VALIDATION
  // =========================================================================
  const stErrors: string[] = [];
  const stWarnings: string[] = [];
  let checkedStructures = 0;

  for (const p of pkg.participants) {
    const sp = speciesMap.get(p.species_id);
    if (!sp) {
      stErrors.push(`Participant "${p.formula}" references unknown P1 species "${p.species_id}".`);
    }
    const st =
      (p.structure_id ? structureMap.get(p.structure_id) : undefined) ??
      (p.compound_id
        ? p1Db.structures.find((s) => s.compound_id === p.compound_id)
        : undefined);

    if (st) {
      checkedStructures++;
      const rep = validateMolecularStructure(
        st,
        p.compound_id ? compoundMap.get(p.compound_id) : undefined,
        sourceMap
      );
      if (rep.validation_result === 'FAILED') {
        stErrors.push(...rep.errors.map((e) => `[${p.formula}] ${e}`));
      }
      if (rep.warnings.length > 0) {
        stWarnings.push(`${p.formula}: ${rep.warnings[0]}`);
      }
    } else {
      stWarnings.push(
        `Participant "${p.formula}" uses species formula representation (no MolecularStructure record in P1).`
      );
    }
  }

  const pillarB: ValidationPillarResult = {
    pillar: 'structure',
    title: 'B. Molecular Structure & Connectivity',
    passed: stErrors.length === 0,
    errors: stErrors,
    warnings: stWarnings,
    summary:
      stErrors.length === 0
        ? `Checked ${pkg.participants.length} participant(s) (${checkedStructures} explicit P1 structures).`
        : `${stErrors.length} molecular structure or species integrity error(s).`,
  };

  // =========================================================================
  // PILLAR C: MECHANISM & ATOM MAPPING VALIDATION
  // =========================================================================
  const mechErrors: string[] = [];
  const mechWarnings: string[] = [];
  const participantSpeciesIds = new Set(pkg.participants.map((p) => p.species_id));

  // Verify every atom mapping preserves element identity and references actual participants
  for (const m of pkg.atom_mappings) {
    if (!participantSpeciesIds.has(m.source_species_id)) {
      mechErrors.push(
        `Atom mapping "${m.atom_identifier}" references non-participant source species "${m.source_species_id}".`
      );
    }
    if (!participantSpeciesIds.has(m.destination_species_id)) {
      mechErrors.push(
        `Atom mapping "${m.atom_identifier}" references non-participant destination species "${m.destination_species_id}".`
      );
    }
    if (!m.element.trim()) {
      mechErrors.push(`Atom mapping "${m.mapping_id}" has empty element identity.`);
    }
    const srcStruct = p1Db.structures.find((s) => {
      const sp = speciesMap.get(m.source_species_id);
      return sp?.compound_id && s.compound_id === sp.compound_id;
    });
    if (srcStruct && srcStruct.atom_information.length > 0) {
      const srcAtom = srcStruct.atom_information.find(
        (a) => a.atom_index === m.source_atom_index
      );
      if (!srcAtom) {
        mechErrors.push(
          `Atom mapping "${m.atom_identifier}" source_atom_index ${m.source_atom_index} does not exist in ${srcStruct.id}.`
        );
      } else if (srcAtom.element !== m.element) {
        mechErrors.push(
          `Atom mapping "${m.atom_identifier}" element mismatch: mapped ${m.element}, structure has ${srcAtom.element}.`
        );
      }
    }
  }

  // Verify bond changes reference valid species & valid bond orders
  for (const bc of pkg.bond_changes) {
    if (!participantSpeciesIds.has(bc.species_id)) {
      mechErrors.push(
        `Bond change "${bc.change_id}" references unknown species "${bc.species_id}".`
      );
    }
    if (bc.atom_a_index === bc.atom_b_index) {
      mechErrors.push(`Bond change "${bc.change_id}" connects atom ${bc.atom_a_index} to itself.`);
    }
    if (bc.change_type === 'BROKEN' && bc.final_order !== 0) {
      mechErrors.push(`Bond change "${bc.change_id}" marked BROKEN must have final_order 0.`);
    }
    if (bc.change_type === 'FORMED' && bc.initial_order !== 0) {
      mechErrors.push(`Bond change "${bc.change_id}" marked FORMED must have initial_order 0.`);
    }
  }

  // Verify mechanism steps & scientific honesty rules
  if (
    pkg.mechanism.classification === 'REFERENCE_SUPPORTED' &&
    pkg.mechanism.steps.some((st) => !st.scientific_evidence.trim())
  ) {
    mechErrors.push(
      'Steps classified REFERENCE_SUPPORTED must cite explicit scientific evidence (balanced equation alone does not prove mechanism).'
    );
  }

  if (pkg.mechanism.classification === 'EDUCATIONAL_SIMPLIFICATION' && !pkg.is_educational_simplification) {
    mechWarnings.push(
      'Mechanism is EDUCATIONAL_SIMPLIFICATION; enable explicit simplification label for learner transparency.'
    );
  }

  for (const step of pkg.mechanism.steps) {
    for (const spId of [...step.input_species_ids, ...step.output_species_ids, ...step.intermediate_species_ids]) {
      if (!participantSpeciesIds.has(spId)) {
        mechErrors.push(
          `Mechanism step "${step.title}" references undeclared species "${spId}".`
        );
      }
    }
    for (const intId of step.intermediate_species_ids) {
      if (!intermediates.some((i) => i.species_id === intId)) {
        mechWarnings.push(
          `Intermediate "${intId}" used in step "${step.title}" should be registered with role Intermediate.`
        );
      }
    }
  }

  if (pkg.mechanism.steps.length === 0) {
    mechWarnings.push(
      'No elementary mechanism steps authored (permitted when experimental mechanism is unavailable).'
    );
  }

  const pillarC: ValidationPillarResult = {
    pillar: 'mechanism',
    title: 'C. Mechanism, Atom Mapping & Bond Changes',
    passed: mechErrors.length === 0,
    errors: mechErrors,
    warnings: mechWarnings,
    summary:
      mechErrors.length === 0
        ? `${pkg.atom_mappings.length} atom mapping(s), ${pkg.bond_changes.length} bond change(s), ${pkg.mechanism.steps.length} step(s) (${pkg.mechanism.classification}).`
        : `${mechErrors.length} mechanism or atom mapping validation error(s).`,
  };

  // =========================================================================
  // PILLAR D: OBSERVATION & 3-LAYER COLOR VALIDATION
  // =========================================================================
  const obsErrors: string[] = [];
  const obsWarnings: string[] = [];

  if (pkg.observations.length === 0) {
    obsWarnings.push('No physical or chemical observations attached yet.');
  }

  const hasColorlessNote = pkg.observations.some((o) => o.is_colorless_or_invisible);
  const hasKnownColoredSpecies = pkg.participants.some((p) =>
    /^(Cu\^2\+|Fe\^2\+|Fe\^3\+|MnO4\^-|Cr2O7\^2-|CrO4\^2-|Cu|AgCl|Cu\(OH\)2|Cl2|Br2)$/i.test(p.formula)
  );
  if (
    hasColorlessNote &&
    !hasKnownColoredSpecies &&
    !pkg.visual_colors.bulk_solution_color.is_colorless_final &&
    !pkg.visual_colors.bulk_solution_color.indicator_supported
  ) {
    obsErrors.push(
      'Bulk solution color cannot be tinted on a colorless reaction unless supported by colored species or an explicit pH indicator.'
    );
  }

  const hasGasObs = pkg.observations.some((o) => o.observation_type === 'gas_evolution');
  const hasGasProduct = products.some((p) => p.phase === 'g');
  if (hasGasObs && !hasGasProduct) {
    obsWarnings.push('Gas evolution observation recorded, ensure gaseous product has phase "(g)".');
  }

  const hasPrecipObs = pkg.observations.some((o) => o.observation_type === 'precipitate_formation');
  const hasSolidProduct = products.some((p) => p.phase === 's');
  if (hasPrecipObs && !hasSolidProduct) {
    obsWarnings.push('Precipitate observation recorded, ensure solid product has phase "(s)".');
  }

  for (const obs of pkg.observations) {
    const srcCheck = validateSourceReference(obs.source_reference, sourceMap);
    if (!srcCheck.passed) {
      obsErrors.push(`Observation "${obs.observation_name}": ${srcCheck.summary}`);
    }
  }

  const pillarD: ValidationPillarResult = {
    pillar: 'observation',
    title: 'D. Observations & Physical Color Fidelity',
    passed: obsErrors.length === 0,
    errors: obsErrors,
    warnings: obsWarnings,
    summary:
      obsErrors.length === 0
        ? `Validated ${pkg.observations.length} observation(s) and 3-layer color configuration.`
        : `${obsErrors.length} observation or color consistency error(s).`,
  };

  // =========================================================================
  // PILLAR E: DECLARATIVE VISUALIZATION VALIDATION
  // =========================================================================
  const visErrors: string[] = [];
  const visWarnings: string[] = [];

  // Block any executable JavaScript or prototype-pollution keys
  visErrors.push(...scanForUnsafeExecutablePayload(pkg.declarative_stages, 'declarative_stages'));

  if (pkg.declarative_stages.length === 0) {
    visWarnings.push(
      'No custom declarative stages authored; Part 02 will use its default reaction compiler.'
    );
  }

  const bondChangeIds = new Set(pkg.bond_changes.map((b) => b.change_id));
  for (const st of pkg.declarative_stages) {
    if (!st.stage_id.trim() || !st.display_name.trim()) {
      visErrors.push('Every declarative stage requires stage_id and display_name.');
    }
    if (st.duration_sec <= 0 || st.duration_sec > 60) {
      visErrors.push(`Stage "${st.display_name}" duration (${st.duration_sec}s) must be in (0, 60].`);
    }
    for (const spId of st.active_species_ids) {
      if (!participantSpeciesIds.has(spId)) {
        visErrors.push(
          `Stage "${st.display_name}" displays non-participant species "${spId}".`
        );
      }
    }
    for (const bcId of st.highlighted_bond_change_ids) {
      if (!bondChangeIds.has(bcId)) {
        visErrors.push(
          `Stage "${st.display_name}" highlights unknown bond change "${bcId}".`
        );
      }
    }
  }

  const pillarE: ValidationPillarResult = {
    pillar: 'visualization',
    title: 'E. Declarative 2.5D Visualization Soundness',
    passed: visErrors.length === 0,
    errors: visErrors,
    warnings: visWarnings,
    summary:
      visErrors.length === 0
        ? `Verified ${pkg.declarative_stages.length} pure-declarative stage(s) with zero executable code.`
        : `${visErrors.length} visualization soundness error(s).`,
  };

  // =========================================================================
  // PILLAR F: PROVENANCE & CONFIDENCE VALIDATION
  // =========================================================================
  const provErrors: string[] = [];
  const provWarnings: string[] = [];

  if (pkg.info.source_records.length === 0) {
    provErrors.push('At least one Part 01 DataSource reference is required.');
  }
  for (const sid of pkg.info.source_records) {
    const srcCheck = validateSourceReference(sid, sourceMap);
    if (!srcCheck.passed) {
      provErrors.push(srcCheck.summary);
    }
  }

  if (pkg.info.confidence_status === 'UNVERIFIED') {
    provErrors.push('Records marked UNVERIFIED cannot pass scientific validation for publication.');
  }

  if (
    (pkg.mechanism.classification === 'EDUCATIONAL_SIMPLIFICATION' ||
      pkg.mechanism.classification === 'ILLUSTRATIVE_ONLY') &&
    !pkg.simplification_label?.trim()
  ) {
    provWarnings.push(
      'Simplification or illustrative classification should include a clear learner-facing simplification label.'
    );
  }

  const pillarF: ValidationPillarResult = {
    pillar: 'provenance',
    title: 'F. Source Provenance & Scientific Status',
    passed: provErrors.length === 0,
    errors: provErrors,
    warnings: provWarnings,
    summary:
      provErrors.length === 0
        ? `Verified ${pkg.info.source_records.length} authoritative DataSource reference(s).`
        : `${provErrors.length} provenance error(s).`,
  };

  const pillars = [pillarA, pillarB, pillarC, pillarD, pillarE, pillarF];
  const anyFailed = pillars.some((p) => !p.passed);
  const anyWarning = pillars.some((p) => p.warnings.length > 0);

  return {
    report_id: `val_p3_${pkg.reaction_id}_${Date.now()}`,
    reaction_id: pkg.reaction_id,
    version: pkg.version,
    overall_status: anyFailed ? 'FAILED' : anyWarning ? 'WARNING' : 'PASSED',
    pillars,
    atom_balance: {
      conserved: atomsConserved,
      reactant_counts: reactantCounts,
      product_counts: productCounts,
    },
    charge_balance: {
      conserved: chargeConserved,
      reactant_charge: reactantCharge,
      product_charge: productCharge,
    },
    executed_at: new Date().toISOString(),
  };
}
