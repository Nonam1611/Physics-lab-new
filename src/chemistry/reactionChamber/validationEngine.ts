import { getElementBySymbol } from '../elements.ts';
import {
  parseChemicalEquationString,
  parseChemicalFormulaScientific,
} from './formulaParser.ts';
import type {
  ChemicalCompound,
  ChemicalReaction,
  ChemicalSpecies,
  DataSource,
  MolecularStructure,
  ReactionEquation,
  ReactionParticipant,
  ValidationCheckDetail,
  ValidationReport,
  ValidationResultStatus,
} from './types.ts';

function makeValidationId(prefix: string, entityId: string): string {
  return `val_${prefix}_${entityId}`;
}

function finalizeStatus(errors: string[], warnings: string[]): ValidationResultStatus {
  if (errors.length > 0) return 'FAILED';
  if (warnings.length > 0) return 'WARNING';
  return 'PASSED';
}

// =========================================================================
// A. FORMULA VALIDATION
// =========================================================================

export function validateFormulaCheck(formula: string): ValidationCheckDetail {
  const parsed = parseChemicalFormulaScientific(formula);
  if (!parsed.valid) {
    return {
      check_name: 'formula_validation',
      passed: false,
      summary: `Formula "${formula}" failed scientific parsing: ${parsed.errors.join('; ')}`,
      details: { errors: parsed.errors },
    };
  }
  return {
    check_name: 'formula_validation',
    passed: true,
    summary: `Valid chemical formula "${parsed.normalizedFormula}" (charge ${parsed.formalCharge >= 0 ? '+' : ''}${parsed.formalCharge}, MM ${parsed.molarMass.toFixed(3)} g/mol).`,
    details: {
      elementCounts: parsed.elementCounts,
      formalCharge: parsed.formalCharge,
      phase: parsed.phase,
    },
  };
}

// =========================================================================
// E. STRUCTURE VALIDATION (Topology, Valence, Connectivity, Coordinates)
// =========================================================================

export function validateMolecularStructure(
  structure: MolecularStructure,
  compound?: ChemicalCompound,
  sourceMap?: Map<string, DataSource>
): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checks: ValidationCheckDetail[] = [];

  const atoms = structure.atom_information ?? [];
  const bonds = structure.bond_information ?? [];

  // 1. Topology check: atom identities, bond endpoints, valence bounds
  const atomIds = new Set<number>();
  const bondOrderSum = new Map<number, number>();
  const elementTotals: Record<string, number> = {};

  for (const atom of atoms) {
    if (atomIds.has(atom.atom_index)) {
      errors.push(`Duplicate atom_index ${atom.atom_index} in structure ${structure.id}.`);
    }
    atomIds.add(atom.atom_index);
    const elInfo = getElementBySymbol(atom.element);
    if (elInfo.symbol !== atom.element || elInfo.atomicNumber <= 0) {
      errors.push(`Invalid element symbol "${atom.element}" at atom_index ${atom.atom_index}.`);
    }
    elementTotals[atom.element] = (elementTotals[atom.element] ?? 0) + 1;
    bondOrderSum.set(atom.atom_index, 0);
  }

  for (const bond of bonds) {
    if (!atomIds.has(bond.atom_a) || !atomIds.has(bond.atom_b)) {
      errors.push(`Bond ${bond.bond_index} references missing atom index (${bond.atom_a} - ${bond.atom_b}).`);
      continue;
    }
    if (bond.atom_a === bond.atom_b) {
      errors.push(`Self-loop bond detected on atom_index ${bond.atom_a}.`);
      continue;
    }
    if (![1, 2, 3].includes(bond.bond_order)) {
      errors.push(`Invalid bond order ${bond.bond_order} on bond ${bond.bond_index}.`);
    }
    const orderVal = bond.is_aromatic ? 1.5 : bond.bond_order;
    bondOrderSum.set(bond.atom_a, (bondOrderSum.get(bond.atom_a) ?? 0) + orderVal);
    bondOrderSum.set(bond.atom_b, (bondOrderSum.get(bond.atom_b) ?? 0) + orderVal);
  }

  // Valence sanity check (accounting for implicit hydrogens if topology omits explicit Hs)
  for (const atom of atoms) {
    const bSum = bondOrderSum.get(atom.atom_index) ?? 0;
    const maxOctetValence: Record<string, number> = {
      H: 1,
      C: 4,
      N: 4,
      O: 3,
      F: 1,
      Cl: 7,
      Br: 7,
      I: 7,
      S: 6,
      P: 5,
    };
    const limit = maxOctetValence[atom.element];
    if (limit !== undefined && bSum - Math.abs(atom.formal_charge) > limit + 0.5) {
      errors.push(
        `Valence violation at ${atom.element}${atom.atom_index}: bond order sum ${bSum} exceeds maximum allowed ${limit}.`
      );
    }
  }

  // Topology counts vs metadata consistency
  if (structure.molecular_topology.atom_count !== atoms.length) {
    errors.push(
      `Topology atom_count (${structure.molecular_topology.atom_count}) does not match atom_information length (${atoms.length}).`
    );
  }
  if (structure.molecular_topology.bond_count !== bonds.length) {
    errors.push(
      `Topology bond_count (${structure.molecular_topology.bond_count}) does not match bond_information length (${bonds.length}).`
    );
  }

  // Identifier consistency check
  if (!structure.smiles && !structure.inchi && !structure.inchikey && atoms.length === 0) {
    errors.push(`Structure ${structure.id} lacks SMILES, InChI, InChIKey, and explicit atom topology.`);
  }
  if (structure.inchikey && !/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(structure.inchikey)) {
    warnings.push(`InChIKey "${structure.inchikey}" does not match standard 27-character format.`);
  }

  // Check coordinate records & strict separation of 2D vs 3D provenance
  for (const cr of structure.coordinate_records) {
    if (cr.available && cr.coordinates.length !== atoms.length && atoms.length > 0) {
      errors.push(
        `Coordinate record ${cr.coordinate_id} has ${cr.coordinates.length} points but topology has ${atoms.length} atoms.`
      );
    }
    if (cr.dimension === '3D' && cr.available) {
      const missingZ = cr.coordinates.some((pt) => typeof pt.z !== 'number' || !Number.isFinite(pt.z));
      if (missingZ) {
        errors.push(`3D coordinate record ${cr.coordinate_id} is missing valid Z coordinates.`);
      }
    }
  }
  if (!structure.coordinate_provenance.has_3d) {
    warnings.push(
      '3D conformer coordinates are not available from source; geometry is not fabricated.'
    );
  }

  // Check compound formula consistency if explicit atoms include hydrogens
  if (compound && atoms.length > 0) {
    const parsedComp = parseChemicalFormulaScientific(compound.chemical_formula);
    if (parsedComp.valid) {
      const totalFormulaAtoms = Object.values(parsedComp.elementCounts).reduce((a, b) => a + b, 0);
      if (atoms.length === totalFormulaAtoms) {
        for (const [el, cnt] of Object.entries(parsedComp.elementCounts)) {
          if ((elementTotals[el] ?? 0) !== cnt) {
            errors.push(
              `Structure element count for ${el} (${elementTotals[el] ?? 0}) mismatches compound formula (${cnt}).`
            );
          }
        }
      }
    }
  }

  checks.push({
    check_name: 'structure_validation',
    passed: errors.length === 0,
    summary:
      errors.length === 0
        ? `Structure topology (${atoms.length} atoms, ${bonds.length} bonds) and coordinate provenance verified.`
        : `Structure validation failed with ${errors.length} error(s).`,
    details: {
      atomCount: atoms.length,
      bondCount: bonds.length,
      has2D: structure.coordinate_provenance.has_2d,
      has3D: structure.coordinate_provenance.has_3d,
    },
  });

  // Source check
  const srcCheck = validateSourceReference(structure.structure_source, sourceMap);
  checks.push(srcCheck);
  if (!srcCheck.passed) errors.push(srcCheck.summary);

  return {
    validation_id: makeValidationId('struct', structure.id),
    entity_type: 'structure',
    entity_id: structure.id,
    validation_method: 'Topology, Valence, Identifier & Coordinate Provenance Validator v1.0',
    validation_result: finalizeStatus(errors, warnings),
    errors,
    warnings,
    checks,
    validation_timestamp: new Date().toISOString(),
  };
}

// =========================================================================
// F. SOURCE VALIDATION
// =========================================================================

export function validateSourceReference(
  sourceId: string | undefined,
  sourceMap?: Map<string, DataSource>
): ValidationCheckDetail {
  if (!sourceId) {
    return {
      check_name: 'source_validation',
      passed: false,
      summary: 'Missing data source reference ID.',
    };
  }
  if (!sourceMap) {
    return {
      check_name: 'source_validation',
      passed: true,
      summary: `Source ID "${sourceId}" present.`,
    };
  }
  const src = sourceMap.get(sourceId);
  if (!src) {
    return {
      check_name: 'source_validation',
      passed: false,
      summary: `Referenced DataSource "${sourceId}" not found in source registry.`,
    };
  }
  const missingFields: string[] = [];
  if (!src.external_record_id) missingFields.push('external_record_id');
  if (!src.source_url || !/^https?:\/\//i.test(src.source_url)) missingFields.push('source_url');
  if (!src.retrieved_at) missingFields.push('retrieved_at');
  if (!src.license) missingFields.push('license');
  if (!src.attribution) missingFields.push('attribution');

  if (missingFields.length > 0) {
    return {
      check_name: 'source_validation',
      passed: false,
      summary: `Source "${src.source_name}" (${src.source_id}) missing required metadata: ${missingFields.join(', ')}.`,
      details: { missingFields },
    };
  }

  return {
    check_name: 'source_validation',
    passed: true,
    summary: `Source "${src.source_name}" verified (${src.external_record_id}, ${src.license}).`,
    details: {
      source_id: src.source_id,
      source_url: src.source_url,
      retrieved_at: src.retrieved_at,
    },
  };
}

// =========================================================================
// B, C, D. EQUATION & REACTION CONSERVATION / STOICHIOMETRY VALIDATOR
// =========================================================================

export function validateRawEquationString(equationStr: string): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checks: ValidationCheckDetail[] = [];

  const parsedEq = parseChemicalEquationString(equationStr);
  if (!parsedEq.valid) {
    errors.push(...parsedEq.errors);
    checks.push({
      check_name: 'formula_validation',
      passed: false,
      summary: parsedEq.errors.join('; '),
    });
    return {
      validation_id: makeValidationId('eqraw', String(Date.now())),
      entity_type: 'equation',
      entity_id: equationStr,
      validation_method: 'Scientific Conservation & Stoichiometry Validator v1.0',
      validation_result: 'FAILED',
      errors,
      warnings,
      checks,
      validation_timestamp: new Date().toISOString(),
    };
  }

  checks.push({
    check_name: 'formula_validation',
    passed: true,
    summary: `Parsed ${parsedEq.reactants.length} reactant(s) and ${parsedEq.products.length} product(s).`,
  });

  // Atom conservation
  const lhsAtoms: Record<string, number> = {};
  const rhsAtoms: Record<string, number> = {};
  let lhsCharge = 0;
  let rhsCharge = 0;

  for (const r of parsedEq.reactants) {
    for (const [el, cnt] of Object.entries(r.parsed.elementCounts)) {
      lhsAtoms[el] = (lhsAtoms[el] ?? 0) + cnt * r.coefficient;
    }
    lhsCharge += r.parsed.formalCharge * r.coefficient;
  }
  for (const p of parsedEq.products) {
    for (const [el, cnt] of Object.entries(p.parsed.elementCounts)) {
      rhsAtoms[el] = (rhsAtoms[el] ?? 0) + cnt * p.coefficient;
    }
    rhsCharge += p.parsed.formalCharge * p.coefficient;
  }

  const allElements = new Set([...Object.keys(lhsAtoms), ...Object.keys(rhsAtoms)]);
  const atomMismatches: string[] = [];
  for (const el of allElements) {
    const l = lhsAtoms[el] ?? 0;
    const r = rhsAtoms[el] ?? 0;
    if (Math.abs(l - r) > 1e-6) {
      atomMismatches.push(`${el}: reactants=${l}, products=${r}`);
    }
  }

  if (atomMismatches.length > 0) {
    errors.push(`Atom imbalance detected: ${atomMismatches.join('; ')}`);
    checks.push({
      check_name: 'atom_conservation',
      passed: false,
      summary: `Atom conservation failed: ${atomMismatches.join('; ')}`,
      details: { lhsAtoms, rhsAtoms },
    });
  } else {
    checks.push({
      check_name: 'atom_conservation',
      passed: true,
      summary: `All ${allElements.size} element(s) conserved across reactants and products.`,
      details: { elementTotals: lhsAtoms },
    });
  }

  // Charge conservation
  if (Math.abs(lhsCharge - rhsCharge) > 1e-6) {
    errors.push(`Charge imbalance detected: reactants=${lhsCharge}, products=${rhsCharge}.`);
    checks.push({
      check_name: 'charge_conservation',
      passed: false,
      summary: `Charge conservation failed (LHS=${lhsCharge}, RHS=${rhsCharge}).`,
      details: { lhsCharge, rhsCharge },
    });
  } else {
    checks.push({
      check_name: 'charge_conservation',
      passed: true,
      summary: `Total formal charge conserved (LHS=${lhsCharge}, RHS=${rhsCharge}).`,
      details: { lhsCharge, rhsCharge },
    });
  }

  return {
    validation_id: makeValidationId('eqraw', String(Date.now())),
    entity_type: 'equation',
    entity_id: equationStr,
    validation_method: 'Scientific Conservation & Stoichiometry Validator v1.0',
    validation_result: finalizeStatus(errors, warnings),
    errors,
    warnings,
    checks,
    validation_timestamp: new Date().toISOString(),
  };
}

export function validateChemicalReactionRecord(input: {
  reaction: ChemicalReaction;
  participants: ReactionParticipant[];
  equations: ReactionEquation[];
  speciesMap: Map<string, ChemicalSpecies>;
  sourceMap: Map<string, DataSource>;
}): ValidationReport {
  const { reaction, participants, equations, speciesMap, sourceMap } = input;
  const errors: string[] = [];
  const warnings: string[] = [];
  const checks: ValidationCheckDetail[] = [];

  const reactants = participants.filter((p) => p.participant_role === 'Reactant');
  const products = participants.filter((p) => p.participant_role === 'Product');
  const nonStoich = participants.filter(
    (p) => p.participant_role === 'Catalyst' || p.participant_role === 'Solvent'
  );

  // D. Stoichiometric Validation
  const stoichIssues: string[] = [];
  if (reactants.length === 0) stoichIssues.push('Reaction has zero Reactant participants.');
  if (products.length === 0) stoichIssues.push('Reaction has zero Product participants.');
  for (const p of [...reactants, ...products]) {
    if (p.stoichiometric_coefficient === null || p.stoichiometric_coefficient <= 0) {
      stoichIssues.push(`Participant ${p.id} must have a positive stoichiometric coefficient.`);
    }
    if (!speciesMap.has(p.species_id)) {
      stoichIssues.push(`Participant ${p.id} references unknown species_id "${p.species_id}".`);
    }
  }
  for (const ns of nonStoich) {
    if (ns.stoichiometric_coefficient !== null && ns.reaction_side !== 'condition') {
      warnings.push(
        `Non-reactant role "${ns.participant_role}" (${ns.species_id}) carries a stoichiometric coefficient; confirm whether it participates stoichiometrically.`
      );
    }
  }

  // Verify equation consistency with structured participants
  for (const eq of equations) {
    if (eq.structured_participants.reactants.length !== reactants.length) {
      stoichIssues.push(
        `Equation ${eq.id} structured reactant count (${eq.structured_participants.reactants.length}) mismatches participant count (${reactants.length}).`
      );
    }
    if (eq.structured_participants.products.length !== products.length) {
      stoichIssues.push(
        `Equation ${eq.id} structured product count (${eq.structured_participants.products.length}) mismatches participant count (${products.length}).`
      );
    }
  }

  if (stoichIssues.length > 0) {
    errors.push(...stoichIssues);
  }
  checks.push({
    check_name: 'stoichiometric_validation',
    passed: stoichIssues.length === 0,
    summary:
      stoichIssues.length === 0
        ? `Verified ${reactants.length} reactant(s), ${products.length} product(s), and ${nonStoich.length} catalyst/solvent role(s).`
        : stoichIssues.join('; '),
  });

  // A, B, C. Formula, Atom & Charge conservation on stoichiometric participants
  const lhsAtoms: Record<string, number> = {};
  const rhsAtoms: Record<string, number> = {};
  let lhsCharge = 0;
  let rhsCharge = 0;
  const formulaErrors: string[] = [];

  for (const r of reactants) {
    const sp = speciesMap.get(r.species_id);
    if (!sp) continue;
    const parsed = parseChemicalFormulaScientific(sp.chemical_formula);
    if (!parsed.valid) {
      formulaErrors.push(`Species ${sp.id} (${sp.chemical_formula}): ${parsed.errors.join(', ')}`);
      continue;
    }
    const coeff = r.stoichiometric_coefficient ?? 0;
    for (const [el, cnt] of Object.entries(parsed.elementCounts)) {
      lhsAtoms[el] = (lhsAtoms[el] ?? 0) + cnt * coeff;
    }
    lhsCharge += sp.formal_charge * coeff;
  }

  for (const p of products) {
    const sp = speciesMap.get(p.species_id);
    if (!sp) continue;
    const parsed = parseChemicalFormulaScientific(sp.chemical_formula);
    if (!parsed.valid) {
      formulaErrors.push(`Species ${sp.id} (${sp.chemical_formula}): ${parsed.errors.join(', ')}`);
      continue;
    }
    const coeff = p.stoichiometric_coefficient ?? 0;
    for (const [el, cnt] of Object.entries(parsed.elementCounts)) {
      rhsAtoms[el] = (rhsAtoms[el] ?? 0) + cnt * coeff;
    }
    rhsCharge += sp.formal_charge * coeff;
  }

  if (formulaErrors.length > 0) {
    errors.push(...formulaErrors);
  }
  checks.push({
    check_name: 'formula_validation',
    passed: formulaErrors.length === 0,
    summary:
      formulaErrors.length === 0
        ? 'All participant species formulas parsed with valid element symbols.'
        : formulaErrors.join('; '),
  });

  const allElements = new Set([...Object.keys(lhsAtoms), ...Object.keys(rhsAtoms)]);
  const atomMismatches: string[] = [];
  for (const el of allElements) {
    const l = lhsAtoms[el] ?? 0;
    const r = rhsAtoms[el] ?? 0;
    if (Math.abs(l - r) > 1e-6) {
      atomMismatches.push(`${el}: LHS=${l}, RHS=${r}`);
    }
  }
  if (atomMismatches.length > 0) {
    errors.push(`Atom conservation imbalance: ${atomMismatches.join('; ')}`);
  }
  checks.push({
    check_name: 'atom_conservation',
    passed: atomMismatches.length === 0,
    summary:
      atomMismatches.length === 0
        ? `Atoms conserved (${Object.entries(lhsAtoms)
            .map(([k, v]) => `${k}:${v}`)
            .join(', ')}).`
        : `Atom imbalance: ${atomMismatches.join('; ')}`,
    details: { lhsAtoms, rhsAtoms },
  });

  if (Math.abs(lhsCharge - rhsCharge) > 1e-6) {
    errors.push(`Charge conservation imbalance: LHS=${lhsCharge}, RHS=${rhsCharge}.`);
  }
  checks.push({
    check_name: 'charge_conservation',
    passed: Math.abs(lhsCharge - rhsCharge) <= 1e-6,
    summary:
      Math.abs(lhsCharge - rhsCharge) <= 1e-6
        ? `Formal charge conserved (${lhsCharge} = ${rhsCharge}).`
        : `Charge imbalance (${lhsCharge} != ${rhsCharge}).`,
    details: { lhsCharge, rhsCharge },
  });

  // F. Source Validation
  const sourceChecks = reaction.source_records.map((sid) => validateSourceReference(sid, sourceMap));
  const failedSources = sourceChecks.filter((c) => !c.passed);
  if (reaction.source_records.length === 0) {
    errors.push('Reaction has zero provenance source records.');
  } else if (failedSources.length > 0) {
    errors.push(...failedSources.map((s) => s.summary));
  }
  checks.push({
    check_name: 'source_validation',
    passed: reaction.source_records.length > 0 && failedSources.length === 0,
    summary:
      reaction.source_records.length > 0 && failedSources.length === 0
        ? `${reaction.source_records.length} provenance source record(s) verified.`
        : failedSources.map((s) => s.summary).join('; ') || 'No source records attached.',
  });

  // Mechanism transparency warning (never fabricate mechanisms)
  if (reaction.mechanism_availability === 'NOT_PROVIDED') {
    warnings.push(
      'Elementary reaction mechanism is NOT_PROVIDED in current reference dataset; no synthetic mechanism generated.'
    );
  }

  return {
    validation_id: makeValidationId('rxn', reaction.id),
    entity_type: 'reaction',
    entity_id: reaction.id,
    validation_method: 'ChemLab Scientific Reaction & Conservation Validator v1.0',
    validation_result: finalizeStatus(errors, warnings),
    errors,
    warnings,
    checks,
    validation_timestamp: new Date().toISOString(),
  };
}
