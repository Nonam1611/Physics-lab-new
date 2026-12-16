import { ALL_118_ELEMENTS } from '../atomicData.ts';
import { VERIFIED_MOLECULE_PRESETS } from '../presets.ts';
import type { ReactionChamberDatabase } from '../reactionChamber/types.ts';
import { PHYSICAL_CONSTANTS } from '../../radiation/data/radiationData.ts';
import { buildCategoryLookup } from './categoriesCatalog.ts';
import {
  SCIENTIFIC_CONSTANTS_BY_ID,
  SCIENTIFIC_CONSTANTS_REGISTRY,
} from './constantsRegistry.ts';
import {
  SCIENTIFIC_EQUATIONS_BY_ID,
  SCIENTIFIC_EQUATIONS_REGISTRY,
} from './equationsRegistry.ts';
import { SCIENTIFIC_REFERENCES_BY_ID } from './referencesRegistry.ts';
import type {
  EducationLevel,
  ExperimentRecord,
  HydratedExperimentRecord,
  InteractionCategory,
  InteractionDomain,
  InteractionStudioDatabase,
  ModelType,
  ResolvedEntitySummary,
  ScientificConstant,
  ScientificEquation,
  ScientificReference,
  SupplementaryChemicalEntity,
  ValidationCheckItem,
  ValidationCheckStatus,
  ValidationQualityStatus,
  ValidationRecord,
} from './types.ts';

export const P1_VALIDATOR_VERSION = 'p1-validator-1.0.0';

const PRESET_BY_ID = new Map(VERIFIED_MOLECULE_PRESETS.map((p) => [p.id, p]));
const ELEMENT_BY_Z = new Map(ALL_118_ELEMENTS.map((el) => [el.z, el]));

export interface ValidationContext {
  reactionChamberDb: ReactionChamberDatabase;
  supplementaryEntities: readonly SupplementaryChemicalEntity[];
  customCategories?: readonly InteractionCategory[];
  allExperiments?: readonly ExperimentRecord[];
}

export interface ExperimentFilterQuery {
  q?: string;
  domain?: InteractionDomain | 'ALL';
  category?: string;
  educationLevel?: EducationLevel | 'ALL';
  mechanism?: string;
  modelType?: ModelType | 'ALL';
  validationStatus?: ValidationCheckStatus | 'ALL';
  accuracyLevel?: ValidationQualityStatus | 'ALL';
  page?: number;
  pageSize?: number;
}

export function resolveMolecularEntityRefs(
  exp: ExperimentRecord,
  context: ValidationContext
): ResolvedEntitySummary[] {
  const compoundById = new Map(context.reactionChamberDb.compounds.map((c) => [c.id, c]));
  const speciesById = new Map(context.reactionChamberDb.species.map((s) => [s.id, s]));
  const suppById = new Map(context.supplementaryEntities.map((s) => [s.id, s]));
  const structureByCompoundId = new Set(
    context.reactionChamberDb.structures
      .filter((st) => st.coordinate_records && st.coordinate_records.length > 0)
      .map((st) => st.compound_id)
  );

  return exp.participatingEntities.molecularRefs.map((ref) => {
    const cmp = ref.reactionChamberCompoundId
      ? compoundById.get(ref.reactionChamberCompoundId)
      : undefined;
    const sp = ref.reactionChamberSpeciesId
      ? speciesById.get(ref.reactionChamberSpeciesId)
      : undefined;
    const preset = ref.localPresetId ? PRESET_BY_ID.get(ref.localPresetId) : undefined;
    const supp = ref.supplementaryEntityId ? suppById.get(ref.supplementaryEntityId) : undefined;
    const elem = typeof ref.atomicNumberZ === 'number' ? ELEMENT_BY_Z.get(ref.atomicNumberZ) : undefined;

    if (cmp || sp) {
      const targetCmp = cmp ?? (sp?.compound_id ? compoundById.get(sp.compound_id) : undefined);
      return {
        refId: ref.id,
        displayName: ref.displayName,
        formula: targetCmp?.chemical_formula ?? sp?.chemical_formula ?? ref.formula,
        role: ref.role,
        phase: ref.phase,
        formalCharge: targetCmp?.molecular_charge ?? sp?.formal_charge ?? ref.formalCharge,
        resolvedSource: 'reaction_chamber',
        canonicalId: targetCmp?.id ?? sp?.id ?? null,
        pubchemCid: targetCmp?.identifiers.pubchem_cid ?? null,
        chebiId: targetCmp?.identifiers.chebi_id ?? null,
        smiles: targetCmp?.identifiers.smiles ?? null,
        inchiKey: targetCmp?.identifiers.inchikey ?? null,
        molecularWeightGmol: targetCmp?.molecular_weight ?? preset?.molecularWeight ?? null,
        has3DCoordinates: Boolean(
          preset?.atoms.length || (targetCmp && structureByCompoundId.has(targetCmp.id))
        ),
      };
    }

    if (preset) {
      return {
        refId: ref.id,
        displayName: ref.displayName,
        formula: preset.formula,
        role: ref.role,
        phase: ref.phase,
        formalCharge: ref.formalCharge,
        resolvedSource: 'verified_preset',
        canonicalId: preset.id,
        pubchemCid: null,
        chebiId: null,
        smiles: null,
        inchiKey: null,
        molecularWeightGmol: preset.molecularWeight,
        has3DCoordinates: preset.atoms.length > 0,
      };
    }

    if (supp) {
      return {
        refId: ref.id,
        displayName: ref.displayName,
        formula: supp.formula,
        role: ref.role,
        phase: ref.phase,
        formalCharge: supp.charge,
        resolvedSource: 'supplementary_p1',
        canonicalId: supp.id,
        pubchemCid: supp.pubchemCid,
        chebiId: supp.chebiId,
        smiles: supp.smiles,
        inchiKey: supp.inchiKey,
        molecularWeightGmol: supp.molecularWeightGmol,
        has3DCoordinates: false,
      };
    }

    if (elem) {
      return {
        refId: ref.id,
        displayName: ref.displayName,
        formula: elem.symbol,
        role: ref.role,
        phase: ref.phase,
        formalCharge: ref.formalCharge,
        resolvedSource: 'periodic_table',
        canonicalId: `Z:${elem.z}`,
        pubchemCid: null,
        chebiId: null,
        smiles: null,
        inchiKey: null,
        molecularWeightGmol: elem.atomicMass,
        has3DCoordinates: false,
      };
    }

    return {
      refId: ref.id,
      displayName: ref.displayName,
      formula: ref.formula,
      role: ref.role,
      phase: ref.phase,
      formalCharge: ref.formalCharge,
      resolvedSource: 'unresolved',
      canonicalId: null,
      pubchemCid: null,
      chebiId: null,
      smiles: null,
      inchiKey: null,
      molecularWeightGmol: null,
      has3DCoordinates: false,
    };
  });
}

export function hydrateExperimentRecord(
  exp: ExperimentRecord,
  context: ValidationContext,
  latestValidation: ValidationRecord | null = null
): HydratedExperimentRecord {
  const categoryMap = buildCategoryLookup(context.customCategories);
  const resolvedEntities = resolveMolecularEntityRefs(exp, context);
  const resolvedEquations = exp.equations
    .map((id) => SCIENTIFIC_EQUATIONS_BY_ID.get(id))
    .filter((eq): eq is ScientificEquation => Boolean(eq));
  const resolvedConstants = exp.constantIds
    .map((id) => SCIENTIFIC_CONSTANTS_BY_ID.get(id))
    .filter((c): c is ScientificConstant => Boolean(c));
  const resolvedReferences = exp.scientificReferences
    .map((id) => SCIENTIFIC_REFERENCES_BY_ID.get(id))
    .filter((r): r is ScientificReference => Boolean(r));

  return {
    ...exp,
    categoryMeta: categoryMap.get(exp.category) ?? null,
    resolvedEntities,
    resolvedEquations,
    resolvedConstants,
    resolvedReferences,
    latestValidation,
  };
}

export function validateExperimentRecord(
  exp: ExperimentRecord,
  context: ValidationContext
): ValidationRecord {
  const checks: ValidationCheckItem[] = [];
  const categoryMap = buildCategoryLookup(context.customCategories);
  const rxnById = new Map(context.reactionChamberDb.reactions.map((r) => [r.id, r]));

  // 1. Required metadata & schema completeness
  const missingRequired: string[] = [];
  if (!exp.id.trim()) missingRequired.push('id');
  if (!exp.slug.trim()) missingRequired.push('slug');
  if (!exp.title.trim()) missingRequired.push('title');
  if (!exp.scientificPrinciple.trim()) missingRequired.push('scientificPrinciple');
  if (!exp.interactionMechanism.trim()) missingRequired.push('interactionMechanism');
  if (!exp.initialState.summary.trim()) missingRequired.push('initialState');
  if (!exp.finalState.summary.trim()) missingRequired.push('finalState');
  if (!exp.version.trim()) missingRequired.push('version');

  checks.push({
    checkId: 'chk_schema_required',
    label: 'ExperimentRecord Schema Completeness',
    category: 'SCHEMA',
    status: missingRequired.length === 0 ? 'PASSED' : 'FAILED',
    message:
      missingRequired.length === 0
        ? 'All core scientific, state, and version fields present.'
        : `Missing required fields: ${missingRequired.join(', ')}.`,
  });

  // 2. Category linkage
  const cat = categoryMap.get(exp.category);
  checks.push({
    checkId: 'chk_category_ref',
    label: 'Interaction Category Registry Link',
    category: 'SCHEMA',
    status: cat ? 'PASSED' : 'FAILED',
    message: cat
      ? `Linked to ${cat.domain} category "${cat.name}" (${cat.id}).`
      : `Unknown category ID "${exp.category}".`,
  });

  // 3. Entity & Reaction reference resolution
  const resolvedEntities = resolveMolecularEntityRefs(exp, context);
  const unresolvedEntities = resolvedEntities.filter((e) => e.resolvedSource === 'unresolved');
  const unresolvedReactions = exp.participatingEntities.reactionRefs.filter(
    (r) => r.reactionChamberReactionId && !rxnById.has(r.reactionChamberReactionId)
  );

  checks.push({
    checkId: 'chk_entity_resolution',
    label: 'ChemLab Entity & Reaction Cross-Reference Integrity',
    category: 'ENTITY_REFERENCE',
    status:
      unresolvedEntities.length === 0 && unresolvedReactions.length === 0 ? 'PASSED' : 'FAILED',
    message:
      unresolvedEntities.length === 0 && unresolvedReactions.length === 0
        ? `Resolved ${resolvedEntities.length} molecular/ion refs and ${exp.participatingEntities.reactionRefs.length} reaction refs without duplication.`
        : `Unresolved entity refs (${unresolvedEntities.map((e) => e.refId).join(', ') || 'none'}), reaction refs (${unresolvedReactions.map((r) => r.id).join(', ') || 'none'}).`,
  });

  // 4. Constant & Equation integrity
  const missingConstants = exp.constantIds.filter((id) => !SCIENTIFIC_CONSTANTS_BY_ID.has(id));
  const missingEquations = exp.equations.filter((id) => !SCIENTIFIC_EQUATIONS_BY_ID.has(id));
  const missingRefs = exp.scientificReferences.filter((id) => !SCIENTIFIC_REFERENCES_BY_ID.has(id));

  checks.push({
    checkId: 'chk_constants_equations',
    label: 'Constants, Equations & Source Reference Integrity',
    category: 'EQUATION_INTEGRITY',
    status:
      missingConstants.length === 0 && missingEquations.length === 0 && missingRefs.length === 0
        ? 'PASSED'
        : 'FAILED',
    message:
      missingConstants.length === 0 && missingEquations.length === 0 && missingRefs.length === 0
        ? `Verified ${exp.equations.length} equations, ${exp.constantIds.length} constants, and ${exp.scientificReferences.length} references.`
        : `Missing constants=[${missingConstants.join(',')}], equations=[${missingEquations.join(',')}], refs=[${missingRefs.join(',')}].`,
  });

  // 5. Duplicate detection across sibling experiments
  let duplicateIssueCount = 0;
  if (context.allExperiments && context.allExperiments.length > 1) {
    const idMatches = context.allExperiments.filter((other) => other.id === exp.id).length;
    const slugMatches = context.allExperiments.filter((other) => other.slug === exp.slug).length;
    if (idMatches > 1 || slugMatches > 1) {
      duplicateIssueCount += (idMatches > 1 ? idMatches - 1 : 0) + (slugMatches > 1 ? slugMatches - 1 : 0);
    }
  }
  checks.push({
    checkId: 'chk_duplicate_record',
    label: 'Duplicate Experiment Detection',
    category: 'DUPLICATE_CHECK',
    status: duplicateIssueCount === 0 ? 'PASSED' : 'FAILED',
    message:
      duplicateIssueCount === 0
        ? `Unique experiment ID (${exp.id}) and slug (${exp.slug}).`
        : `Detected ${duplicateIssueCount} duplicate ID or slug collision(s).`,
  });

  // 6. Missing data & honest unverified status check
  const nullParams = exp.parameters.filter((p) => p.defaultValue === null);
  const missingCount = exp.missingDataItems.length + nullParams.length;
  checks.push({
    checkId: 'chk_missing_data',
    label: 'Missing Parameters & Unverified Data Audit',
    category: 'MISSING_DATA',
    status: missingCount === 0 ? 'PASSED' : 'WARNING',
    message:
      missingCount === 0
        ? 'No missing parameterization items flagged for P1 scope.'
        : `${missingCount} incomplete/unparameterized item(s) explicitly documented (not masked as verified).`,
  });

  // 7. P2-P5 Readiness Compatibility Check
  const hasStages = exp.visualizationRequirements.interactionStages.length >= 2;
  const hasConservation = exp.analysisRequirements.conservationChecks.length >= 1;
  checks.push({
    checkId: 'chk_p2_p5_compat',
    label: 'P2–P5 Downstream Architecture Readiness',
    category: 'P2_P5_COMPATIBILITY',
    status: hasStages && hasConservation ? 'PASSED' : 'WARNING',
    message:
      hasStages && hasConservation
        ? `P2 stages (${exp.visualizationRequirements.interactionStages.length}), layer visibility, and P5 checks (${exp.analysisRequirements.conservationChecks.join(', ')}) structured.`
        : 'Partial P2–P5 readiness specification.',
  });

  const hasFailed = checks.some((c) => c.status === 'FAILED');
  const hasWarning = checks.some((c) => c.status === 'WARNING');
  const overallStatus: ValidationCheckStatus = hasFailed
    ? 'FAILED'
    : hasWarning
      ? 'WARNING'
      : 'PASSED';

  return {
    id: `val_${exp.id}_${exp.version}`,
    experimentId: exp.id,
    version: exp.version,
    validatedAt: new Date().toISOString(),
    validatorVersion: P1_VALIDATOR_VERSION,
    overallStatus,
    checks,
    missingDataCount: missingCount,
    duplicateIssueCount,
  };
}

export interface GlobalIntegrityReport {
  constantIntegrity: {
    passed: boolean;
    totalConstants: number;
    duplicateSymbols: string[];
    avogadroAlignedWithRadiationData: boolean;
  };
  equationIntegrity: {
    passed: boolean;
    totalEquations: number;
    issues: string[];
  };
  antiDuplicationCheck: {
    passed: boolean;
    duplicatedFromReactionChamber: string[];
  };
  experimentValidations: ValidationRecord[];
}

export function validateInteractionStudioSystem(
  db: InteractionStudioDatabase,
  reactionChamberDb: ReactionChamberDatabase
): GlobalIntegrityReport {
  // 1. Check constants uniqueness + Avogadro alignment
  const seenConstIds = new Set<string>();
  const seenConstSymbols = new Set<string>();
  const duplicateSymbols: string[] = [];

  for (const c of SCIENTIFIC_CONSTANTS_REGISTRY) {
    if (seenConstIds.has(c.id)) duplicateSymbols.push(c.id);
    seenConstIds.add(c.id);
    if (seenConstSymbols.has(c.symbol)) duplicateSymbols.push(c.symbol);
    seenConstSymbols.add(c.symbol);
  }
  const radNa = PHYSICAL_CONSTANTS.find((c) => c.id === 'c_na')?.value;
  const regNa = SCIENTIFIC_CONSTANTS_BY_ID.get('const_na')?.value;
  const avogadroAlignedWithRadiationData =
    typeof radNa === 'number' && typeof regNa === 'number' && radNa === regNa;

  // 2. Check equations completeness
  const eqIssues: string[] = [];
  for (const eq of SCIENTIFIC_EQUATIONS_REGISTRY) {
    if (!eq.latex.trim()) eqIssues.push(`${eq.id}: empty LaTeX`);
    if (eq.variables.length === 0) eqIssues.push(`${eq.id}: missing variables`);
    if (eq.assumptions.length === 0) eqIssues.push(`${eq.id}: missing assumptions`);
    if (!eq.applicableConditions.trim()) eqIssues.push(`${eq.id}: missing applicableConditions`);
    for (const cid of eq.constantIds) {
      if (!SCIENTIFIC_CONSTANTS_BY_ID.has(cid)) eqIssues.push(`${eq.id}: unknown constant ${cid}`);
    }
    for (const rid of eq.referenceIds) {
      if (!SCIENTIFIC_REFERENCES_BY_ID.has(rid)) eqIssues.push(`${eq.id}: unknown ref ${rid}`);
    }
  }

  // 3. Ensure supplementary entities do NOT duplicate existing ReactionChamber compounds
  const rcInchiKeys = new Set(
    reactionChamberDb.compounds
      .map((c) => c.identifiers.inchikey?.toUpperCase())
      .filter((k): k is string => Boolean(k))
  );
  const rcCids = new Set(
    reactionChamberDb.compounds
      .map((c) => c.identifiers.pubchem_cid)
      .filter((cid): cid is number => typeof cid === 'number')
  );
  const duplicatedFromReactionChamber: string[] = [];
  for (const supp of db.supplementaryEntities) {
    if (supp.inchiKey && rcInchiKeys.has(supp.inchiKey.toUpperCase())) {
      duplicatedFromReactionChamber.push(`${supp.id} duplicates InChIKey ${supp.inchiKey}`);
    }
    if (supp.pubchemCid && rcCids.has(supp.pubchemCid)) {
      duplicatedFromReactionChamber.push(`${supp.id} duplicates PubChem CID ${supp.pubchemCid}`);
    }
  }

  // 4. Validate all experiments
  const context: ValidationContext = {
    reactionChamberDb,
    supplementaryEntities: db.supplementaryEntities,
    customCategories: db.customCategories,
    allExperiments: db.experiments,
  };
  const experimentValidations = db.experiments.map((exp) =>
    validateExperimentRecord(exp, context)
  );

  return {
    constantIntegrity: {
      passed: duplicateSymbols.length === 0 && avogadroAlignedWithRadiationData,
      totalConstants: SCIENTIFIC_CONSTANTS_REGISTRY.length,
      duplicateSymbols,
      avogadroAlignedWithRadiationData,
    },
    equationIntegrity: {
      passed: eqIssues.length === 0,
      totalEquations: SCIENTIFIC_EQUATIONS_REGISTRY.length,
      issues: eqIssues,
    },
    antiDuplicationCheck: {
      passed: duplicatedFromReactionChamber.length === 0,
      duplicatedFromReactionChamber,
    },
    experimentValidations,
  };
}

export function filterExperiments(
  experiments: readonly ExperimentRecord[],
  filters: ExperimentFilterQuery,
  customCategories: readonly InteractionCategory[] = []
): {
  items: ExperimentRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  const categoryMap = buildCategoryLookup(customCategories);
  const q = filters.q?.trim().toLowerCase() ?? '';

  const matched = experiments.filter((exp) => {
    if (filters.domain && filters.domain !== 'ALL' && exp.domain !== filters.domain) {
      return false;
    }
    if (filters.category && filters.category !== 'ALL' && exp.category !== filters.category) {
      return false;
    }
    if (
      filters.educationLevel &&
      filters.educationLevel !== 'ALL' &&
      exp.educationLevel !== filters.educationLevel
    ) {
      return false;
    }
    if (filters.modelType && filters.modelType !== 'ALL' && exp.modelType !== filters.modelType) {
      return false;
    }
    if (
      filters.validationStatus &&
      filters.validationStatus !== 'ALL' &&
      exp.validationStatus !== filters.validationStatus
    ) {
      return false;
    }
    if (
      filters.accuracyLevel &&
      filters.accuracyLevel !== 'ALL' &&
      exp.accuracyLevel !== filters.accuracyLevel
    ) {
      return false;
    }
    if (filters.mechanism && filters.mechanism.trim()) {
      const mechQ = filters.mechanism.trim().toLowerCase();
      const catName = categoryMap.get(exp.category)?.name.toLowerCase() ?? '';
      if (
        !exp.interactionMechanism.toLowerCase().includes(mechQ) &&
        !exp.scientificPrinciple.toLowerCase().includes(mechQ) &&
        !exp.subcategory.toLowerCase().includes(mechQ) &&
        !catName.includes(mechQ)
      ) {
        return false;
      }
    }

    if (!q) return true;

    const cat = categoryMap.get(exp.category);
    const haystack = [
      exp.id,
      exp.slug,
      exp.title,
      ...exp.alternativeNames,
      exp.subcategory,
      exp.description,
      exp.scientificPrinciple,
      exp.interactionMechanism,
      cat?.name ?? '',
      ...(cat?.extensibleTags ?? []),
      ...exp.participatingEntities.molecularRefs.flatMap((m) => [m.displayName, m.formula]),
      ...exp.participatingEntities.physicalEntities.map((p) => p.name),
      ...exp.participatingEntities.reactionRefs.map((r) => r.balancedEquation),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });

  const pageSize = Math.min(Math.max(filters.pageSize ?? 24, 1), 100);
  const total = matched.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(filters.page ?? 1, 1), totalPages);
  const start = (page - 1) * pageSize;

  return {
    items: matched.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}
