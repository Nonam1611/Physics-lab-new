import { VERIFIED_MOLECULE_PRESETS } from '../presets.ts';
import { parseChemicalFormulaScientific } from './formulaParser.ts';
import {
  createAmbiguityRecordIfNeeded,
  detectDuplicateReaction,
  findExistingCompoundMatch,
  findExistingSpeciesMatch,
} from './normalizationService.ts';
import { createInitialReactionChamberDatabase } from './seedDataset.ts';
import type {
  MolecularStructure,
  ReactionChamberDatabase,
  ReactionParticipant,
} from './types.ts';
import {
  validateChemicalReactionRecord,
  validateMolecularStructure,
  validateRawEquationString,
  validateSourceReference,
} from './validationEngine.ts';

export interface AcceptanceTestCase {
  id: string;
  category:
    | 'COMPOUND DATABASE'
    | 'REACTION DATABASE'
    | 'SCIENTIFIC VALIDATION'
    | 'DATA INTEGRITY'
    | 'INTEGRATION';
  title: string;
  passed: boolean;
  detail: string;
}

export interface AcceptanceTestReport {
  total: number;
  passed: number;
  failed: number;
  executedAt: string;
  results: AcceptanceTestCase[];
}

export function runReactionChamberAcceptanceTests(
  liveDb?: ReactionChamberDatabase
): AcceptanceTestReport {
  const db = liveDb ?? createInitialReactionChamberDatabase();
  const sourceMap = new Map(db.data_sources.map((s) => [s.source_id, s]));
  const speciesMap = new Map(db.species.map((s) => [s.id, s]));
  const results: AcceptanceTestCase[] = [];

  const add = (
    id: string,
    category: AcceptanceTestCase['category'],
    title: string,
    passed: boolean,
    detail: string
  ) => {
    results.push({ id, category, title, passed, detail });
  };

  // =========================================================================
  // 1. COMPOUND DATABASE
  // =========================================================================
  const acetic = db.compounds.find((c) => c.identifiers.pubchem_cid === 176);
  add(
    'CMP-01',
    'COMPOUND DATABASE',
    'Retrieve known compounds with external identifiers',
    Boolean(acetic && acetic.identifiers.inchikey === 'QTBSBXVTEAMEQO-UHFFFAOYSA-N'),
    acetic
      ? `Found ${acetic.canonical_name} (${acetic.chemical_formula}, CID:${acetic.identifiers.pubchem_cid}, ChEBI:${acetic.identifiers.chebi_id}).`
      : 'Acetic acid record missing.'
  );

  const parsedCarbonate = parseChemicalFormulaScientific('CO3^2-(aq)');
  const parsedHydrate = parseChemicalFormulaScientific('CuSO4.5H2O');
  const parsedInvalid = parseChemicalFormulaScientific('Xz2O9');
  add(
    'CMP-02',
    'COMPOUND DATABASE',
    'Parse chemical formulas, ionic charges, hydrates & reject invalid elements',
    parsedCarbonate.valid &&
      parsedCarbonate.formalCharge === -2 &&
      parsedCarbonate.phase === 'aq' &&
      parsedCarbonate.elementCounts.C === 1 &&
      parsedCarbonate.elementCounts.O === 3 &&
      parsedHydrate.valid &&
      parsedHydrate.elementCounts.H === 10 &&
      !parsedInvalid.valid,
    `CO3^2-(aq) -> charge=${parsedCarbonate.formalCharge}, phase=${parsedCarbonate.phase}; CuSO4.5H2O H=${parsedHydrate.elementCounts.H}; invalid Xz2O9 rejected=${!parsedInvalid.valid}.`
  );

  const ambig = createAmbiguityRecordIfNeeded('C2H6O', 'pubchem', [
    {
      candidate_id: 'c1',
      source: 'pubchem',
      external_id: '702',
      name: 'Ethanol',
      formula: 'C2H6O',
      charge: 0,
      inchikey: 'LFQSCWFLJHTTHZ-UHFFFAOYSA-N',
      url: 'https://pubchem.ncbi.nlm.nih.gov/compound/702',
      reason: 'Isomer 1',
    },
    {
      candidate_id: 'c2',
      source: 'pubchem',
      external_id: '8254',
      name: 'Dimethyl ether',
      formula: 'C2H6O',
      charge: 0,
      inchikey: 'LCGLNKUTAGEVQW-UHFFFAOYSA-N',
      url: 'https://pubchem.ncbi.nlm.nih.gov/compound/8254',
      reason: 'Isomer 2',
    },
  ]);
  add(
    'CMP-03',
    'COMPOUND DATABASE',
    'Detect ambiguous multi-candidate matches without silent selection',
    Boolean(ambig && ambig.candidates.length === 2 && !ambig.resolved),
    ambig
      ? `Preserved ${ambig.candidates.length} disambiguation candidates for C2H6O with resolved=${ambig.resolved}.`
      : 'Ambiguity handler failed.'
  );

  const hclStruct = db.structures.find((s) => s.compound_id === 'cmp_hcl');
  add(
    'CMP-04',
    'COMPOUND DATABASE',
    'Handle missing 3D conformer records without fabricating coordinates',
    Boolean(
      hclStruct &&
        !hclStruct.coordinate_provenance.has_3d &&
        hclStruct.coordinate_provenance.fabricated === false &&
        hclStruct.coordinate_records.every((r) => r.dimension !== '3D')
    ),
    hclStruct
      ? `HCl structure has_3d=${hclStruct.coordinate_provenance.has_3d}, fabricated=${hclStruct.coordinate_provenance.fabricated}, topology atoms=${hclStruct.atom_information.length}.`
      : 'HCl structure missing.'
  );

  const allCompoundsHaveSource = db.compounds.every(
    (c) => c.source_records.length > 0 && c.source_records.every((sid) => sourceMap.has(sid))
  );
  add(
    'CMP-05',
    'COMPOUND DATABASE',
    'Preserve traceable source attribution on all compound records',
    allCompoundsHaveSource,
    `Verified ${db.compounds.length} compounds carry valid DataSource provenance links.`
  );

  // =========================================================================
  // 2. REACTION DATABASE
  // =========================================================================
  const has7SeedCategories = [
    'ACID IONIZATION',
    'WEAK ACID EQUILIBRIUM',
    'PRECIPITATION',
    'CARBONATE REACTION',
    'REDOX REACTION',
    'NEUTRALIZATION',
    'ESTERIFICATION',
  ].every((cat) => db.reactions.some((r) => r.reaction_category === cat));
  add(
    'RXN-01',
    'REACTION DATABASE',
    'Store all 7 verified educational reaction categories with structured reactants & products',
    has7SeedCategories && db.reactions.length >= 7,
    `Stored ${db.reactions.length} reactions covering all 7 required curriculum categories.`
  );

  const esterRxn = db.reactions.find((r) => r.reaction_category === 'ESTERIFICATION');
  const esterCatalyst = esterRxn
    ? db.participants.find(
        (p) => p.reaction_id === esterRxn.id && p.participant_role === 'Catalyst'
      )
    : undefined;
  add(
    'RXN-02',
    'REACTION DATABASE',
    'Separate Catalysts/Solvents from ordinary stoichiometric Reactants',
    Boolean(esterCatalyst && esterCatalyst.stoichiometric_coefficient === null && esterCatalyst.reaction_side === 'condition'),
    esterCatalyst
      ? `Esterification H2SO4 stored as role=${esterCatalyst.participant_role}, coeff=${esterCatalyst.stoichiometric_coefficient}, side=${esterCatalyst.reaction_side}.`
      : 'Catalyst separation check failed.'
  );

  const redoxObs = db.physical_observations.filter((o) => o.reaction_id === 'rxn_05_redox');
  const colorlessFlagged = db.physical_observations.some(
    (o) => o.reaction_id === 'rxn_01_acid_ionization' && o.is_colorless_or_invisible === true
  );
  add(
    'RXN-03',
    'REACTION DATABASE',
    'Store conditions, observations & distinguish colorless ions from colored species',
    redoxObs.length > 0 && colorlessFlagged && db.conditions.length >= 7,
    `Verified redox observations (${redoxObs.length}) and explicit colorless solution annotation for HCl/H3O+/Cl-.`
  );

  const dupTestParts: ReactionParticipant[] = db.participants.filter(
    (p) => p.reaction_id === 'rxn_01_acid_ionization'
  );
  const dupFound = detectDuplicateReaction(db, dupTestParts, 'irreversible');
  add(
    'RXN-04',
    'REACTION DATABASE',
    'Detect duplicated reaction entries by canonical participant signature',
    Boolean(dupFound && dupFound.id === 'rxn_01_acid_ionization'),
    dupFound
      ? `Duplicate detector correctly identified existing reaction ${dupFound.id}.`
      : 'Duplicate reaction detection failed.'
  );

  // =========================================================================
  // 3. SCIENTIFIC VALIDATION
  // =========================================================================
  const unbalancedRep = validateRawEquationString('H2 + O2 -> H2O');
  add(
    'VAL-01',
    'SCIENTIFIC VALIDATION',
    'Detect unbalanced chemical equations without silently modifying them',
    unbalancedRep.validation_result === 'FAILED' &&
      unbalancedRep.errors.some((e) => e.toLowerCase().includes('atom imbalance')),
    `Rejected "H2 + O2 -> H2O" with result=${unbalancedRep.validation_result}: ${unbalancedRep.errors[0] ?? ''}`
  );

  const chargeImbalRep = validateRawEquationString('Fe + Cu^2+ -> Fe^3+ + Cu');
  add(
    'VAL-02',
    'SCIENTIFIC VALIDATION',
    'Detect charge conservation imbalance across reaction sides',
    chargeImbalRep.validation_result === 'FAILED' &&
      chargeImbalRep.errors.some((e) => e.toLowerCase().includes('charge imbalance')),
    `Rejected "Fe + Cu^2+ -> Fe^3+ + Cu" with result=${chargeImbalRep.validation_result}: ${chargeImbalRep.errors[0] ?? ''}`
  );

  const badStoichRxn = db.reactions[0];
  const badStoichRep = validateChemicalReactionRecord({
    reaction: badStoichRxn,
    participants: [
      {
        id: 'bad_p',
        reaction_id: badStoichRxn.id,
        species_id: 'sp_hcl_aq',
        participant_role: 'Reactant',
        stoichiometric_coefficient: -1,
        phase: 'aq',
        reaction_side: 'reactant',
        source_reference: 'src_pubchem_313',
      },
    ],
    equations: [],
    speciesMap,
    sourceMap,
  });
  add(
    'VAL-03',
    'SCIENTIFIC VALIDATION',
    'Validate positive stoichiometric coefficients and required products',
    badStoichRep.validation_result === 'FAILED',
    `Rejected negative coefficient / missing product (${badStoichRep.errors.length} error(s)).`
  );

  const badStruct: MolecularStructure = {
    id: 'str_bad_test',
    compound_id: 'cmp_h2o',
    smiles: 'O',
    isomeric_smiles: 'O',
    inchi: null,
    inchikey: 'BADKEY',
    molecular_topology: { atom_count: 1, bond_count: 1, connectivity_verified: false },
    atom_information: [{ atom_index: 0, element: 'C', atomic_number: 6, formal_charge: 0 }],
    bond_information: [{ bond_index: 0, atom_a: 0, atom_b: 99, bond_order: 1 }],
    formal_charges: [],
    stereochemistry: null,
    coordinate_records: [],
    coordinate_provenance: {
      has_2d: false,
      has_3d: false,
      conformer_source: 'test',
      method_note: 'test',
      fabricated: false,
    },
    structure_source: 'src_missing',
  };
  const badStructRep = validateMolecularStructure(badStruct, undefined, sourceMap);
  add(
    'VAL-04',
    'SCIENTIFIC VALIDATION',
    'Validate molecular structure connectivity, bond endpoints & source provenance',
    badStructRep.validation_result === 'FAILED',
    `Rejected dangling bond & missing source (${badStructRep.errors.length} error(s), ${badStructRep.warnings.length} warning(s)).`
  );

  const missingSrcCheck = validateSourceReference('src_nonexistent', sourceMap);
  add(
    'VAL-05',
    'SCIENTIFIC VALIDATION',
    'Detect missing source metadata or untraceable provenance',
    !missingSrcCheck.passed,
    missingSrcCheck.summary
  );

  const seedReactions = db.reactions.filter((r) => r.reaction_code.startsWith('SEED-'));
  const unknownMechOk = seedReactions.every((r) => r.mechanism_availability === 'NOT_PROVIDED');
  add(
    'VAL-06',
    'SCIENTIFIC VALIDATION',
    'Explicitly mark unavailable mechanisms as NOT_PROVIDED without fabrication',
    unknownMechOk,
    `All ${seedReactions.length} seed reactions report mechanism_availability = NOT_PROVIDED.`
  );

  // =========================================================================
  // 4. DATA INTEGRITY
  // =========================================================================
  const dmeMatch = findExistingCompoundMatch(db, {
    canonical_name: 'Dimethyl ether',
    chemical_formula: 'C2H6O',
    molecular_charge: 0,
    inchikey: 'LCGLNKUTAGEVQW-UHFFFAOYSA-N',
  });
  add(
    'INT-01',
    'DATA INTEGRITY',
    'Prevent merging distinct isomers sharing the same formula (Ethanol vs Dimethyl ether)',
    dmeMatch === null,
    'Dimethyl ether (C2H6O) was NOT merged with Ethanol (C2H6O).'
  );

  const hclIonMatch = findExistingSpeciesMatch(db, 'Cl-', -1, 'aq');
  const hclNeutralMatch = findExistingSpeciesMatch(db, 'HCl', 0, 'aq');
  const h3oMatch = findExistingSpeciesMatch(db, 'H3O+', 1, 'aq');
  const h2oMatch = findExistingSpeciesMatch(db, 'H2O', 0, 'l');
  add(
    'INT-02',
    'DATA INTEGRITY',
    'Prevent merging species with different formal charges (H2O vs H3O+, HCl vs Cl-)',
    Boolean(
      hclIonMatch &&
        hclNeutralMatch &&
        h3oMatch &&
        h2oMatch &&
        hclIonMatch.id !== hclNeutralMatch.id &&
        h3oMatch.id !== h2oMatch.id
    ),
    'Species identities strictly partitioned by formula + formal_charge + phase.'
  );

  // =========================================================================
  // 5. INTEGRATION
  // =========================================================================
  const reusedWater = db.structures.find((s) => s.id === 'str_h2o');
  const presetWater = VERIFIED_MOLECULE_PRESETS.find((p) => p.id === 'water');
  add(
    'SY-01',
    'INTEGRATION',
    'Reuse existing ChemLab VERIFIED_MOLECULE_PRESETS without duplicating or mutating presets',
    Boolean(
      reusedWater &&
        presetWater &&
        reusedWater.atom_information.length === presetWater.atoms.length &&
        reusedWater.coordinate_provenance.has_3d
    ),
    `Linked ChemLab preset "water" (${presetWater?.atoms.length ?? 0} atoms) directly into MolecularStructure str_h2o.`
  );

  const passed = results.filter((r) => r.passed).length;
  return {
    total: results.length,
    passed,
    failed: results.length - passed,
    executedAt: new Date().toISOString(),
    results,
  };
}
