import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  getAllInteractionCategories,
} from '../../src/chemistry/interactionStudio/categoriesCatalog.ts';
import { SCIENTIFIC_CONSTANTS_REGISTRY } from '../../src/chemistry/interactionStudio/constantsRegistry.ts';
import { SCIENTIFIC_EQUATIONS_REGISTRY } from '../../src/chemistry/interactionStudio/equationsRegistry.ts';
import {
  INITIAL_EXPERIMENT_RECORDS,
  SUPPLEMENTARY_CHEMICAL_ENTITIES,
} from '../../src/chemistry/interactionStudio/experimentsSeed.ts';
import { SCIENTIFIC_REFERENCES_REGISTRY } from '../../src/chemistry/interactionStudio/referencesRegistry.ts';
import type {
  ExperimentRecord,
  HydratedExperimentRecord,
  InteractionCategory,
  InteractionStudioDatabase,
  PublicationStatus,
  ValidationQualityStatus,
  ValidationRecord,
} from '../../src/chemistry/interactionStudio/types.ts';
import {
  filterExperiments,
  hydrateExperimentRecord,
  validateExperimentRecord,
  validateInteractionStudioSystem,
  type ExperimentFilterQuery,
  type GlobalIntegrityReport,
} from '../../src/chemistry/interactionStudio/validation.ts';
import type { ReactionChamberStore } from '../reactionChamber/reactionChamberStore.ts';

export class InteractionStudioStore {
  private readonly dbPath: string;
  private readonly reactionChamberStore: ReactionChamberStore;
  private db: InteractionStudioDatabase;

  constructor(
    reactionChamberStore: ReactionChamberStore,
    dbPath = path.resolve(process.cwd(), 'data', 'interaction-studio-db.json')
  ) {
    this.reactionChamberStore = reactionChamberStore;
    this.dbPath = dbPath;
    this.db = this.loadOrInitialize();
  }

  private createSeedDatabase(): InteractionStudioDatabase {
    const now = new Date().toISOString();
    const base: InteractionStudioDatabase = {
      schemaVersion: 'p1-1.0.0',
      updatedAt: now,
      experiments: INITIAL_EXPERIMENT_RECORDS.map((e) => structuredClone(e)),
      supplementaryEntities: SUPPLEMENTARY_CHEMICAL_ENTITIES.map((s) => structuredClone(s)),
      validationRecords: [],
      customCategories: [],
      cachedReferences: [],
    };
    const rcDb = this.reactionChamberStore.getDatabase();
    const report = validateInteractionStudioSystem(base, rcDb);
    base.validationRecords = report.experimentValidations;
    // Sync each experiment's validationStatus strictly from validator output
    for (const val of report.experimentValidations) {
      const target = base.experiments.find((e) => e.id === val.experimentId);
      if (target) {
        target.validationStatus = val.overallStatus;
      }
    }
    return base;
  }

  private loadOrInitialize(): InteractionStudioDatabase {
    const dir = path.dirname(this.dbPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    if (existsSync(this.dbPath)) {
      try {
        const raw = readFileSync(this.dbPath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<InteractionStudioDatabase>;
        if (Array.isArray(parsed.experiments) && parsed.experiments.length > 0) {
          const merged = this.syncMissingSeedRecords({
            schemaVersion: parsed.schemaVersion ?? 'p1-1.0.0',
            updatedAt: parsed.updatedAt ?? new Date().toISOString(),
            experiments: parsed.experiments,
            supplementaryEntities: Array.isArray(parsed.supplementaryEntities)
              ? parsed.supplementaryEntities
              : SUPPLEMENTARY_CHEMICAL_ENTITIES.map((s) => structuredClone(s)),
            validationRecords: Array.isArray(parsed.validationRecords)
              ? parsed.validationRecords
              : [],
            customCategories: Array.isArray(parsed.customCategories)
              ? parsed.customCategories
              : [],
            cachedReferences: Array.isArray(parsed.cachedReferences)
              ? parsed.cachedReferences
              : [],
          });
          return merged;
        }
      } catch {
        // Fall through to clean seed regeneration if JSON is corrupt
      }
    }

    const seeded = this.createSeedDatabase();
    this.persist(seeded);
    return seeded;
  }

  private syncMissingSeedRecords(current: InteractionStudioDatabase): InteractionStudioDatabase {
    let changed = false;
    const existingExpIds = new Set(current.experiments.map((e) => e.id));
    for (const seedExp of INITIAL_EXPERIMENT_RECORDS) {
      if (!existingExpIds.has(seedExp.id)) {
        current.experiments.push(structuredClone(seedExp));
        changed = true;
      }
    }

    const existingSuppIds = new Set(current.supplementaryEntities.map((s) => s.id));
    for (const seedSupp of SUPPLEMENTARY_CHEMICAL_ENTITIES) {
      if (!existingSuppIds.has(seedSupp.id)) {
        current.supplementaryEntities.push(structuredClone(seedSupp));
        changed = true;
      }
    }

    if (changed || current.validationRecords.length === 0) {
      const rcDb = this.reactionChamberStore.getDatabase();
      const report = validateInteractionStudioSystem(current, rcDb);
      current.validationRecords = report.experimentValidations;
      current.updatedAt = new Date().toISOString();
      this.persist(current);
    }

    return current;
  }

  private persist(db: InteractionStudioDatabase = this.db): void {
    const dir = path.dirname(this.dbPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(this.dbPath, JSON.stringify(db, null, 2), { encoding: 'utf-8', mode: 0o600 });
  }

  public getOverviewSummary() {
    const rcDb = this.reactionChamberStore.getDatabase();
    const allCategories = getAllInteractionCategories(this.db.customCategories);
    const physicalCategories = allCategories.filter((c) => c.domain === 'PHYSICAL');
    const chemicalCategories = allCategories.filter((c) => c.domain === 'CHEMICAL');
    const integrity = validateInteractionStudioSystem(this.db, rcDb);

    return {
      schemaVersion: this.db.schemaVersion,
      updatedAt: this.db.updatedAt,
      counts: {
        physicalCategories: physicalCategories.length,
        chemicalCategories: chemicalCategories.length,
        totalCategories: allCategories.length,
        experiments: this.db.experiments.length,
        physicalExperiments: this.db.experiments.filter((e) => e.domain === 'PHYSICAL').length,
        chemicalExperiments: this.db.experiments.filter((e) => e.domain === 'CHEMICAL').length,
        crossDomainExperiments: this.db.experiments.filter((e) => e.domain === 'CROSS_DOMAIN').length,
        equations: SCIENTIFIC_EQUATIONS_REGISTRY.length,
        constants: SCIENTIFIC_CONSTANTS_REGISTRY.length,
        references: SCIENTIFIC_REFERENCES_REGISTRY.length,
        reusedReactionChamberCompounds: rcDb.compounds.length,
        reusedReactionChamberReactions: rcDb.reactions.length,
        supplementaryP1Entities: this.db.supplementaryEntities.length,
      },
      integritySummary: {
        constantsPassed: integrity.constantIntegrity.passed,
        avogadroAligned: integrity.constantIntegrity.avogadroAlignedWithRadiationData,
        equationsPassed: integrity.equationIntegrity.passed,
        antiDuplicationPassed: integrity.antiDuplicationCheck.passed,
        experimentsPassed: integrity.experimentValidations.filter((v) => v.overallStatus === 'PASSED').length,
        experimentsWithWarnings: integrity.experimentValidations.filter((v) => v.overallStatus === 'WARNING').length,
        experimentsFailed: integrity.experimentValidations.filter((v) => v.overallStatus === 'FAILED').length,
      },
    };
  }

  public getCategories(domain?: 'PHYSICAL' | 'CHEMICAL') {
    const all = getAllInteractionCategories(this.db.customCategories);
    return domain ? all.filter((c) => c.domain === domain) : all;
  }

  public registerCustomCategory(category: InteractionCategory): {
    ok: boolean;
    category?: InteractionCategory;
    error?: string;
  } {
    const all = getAllInteractionCategories(this.db.customCategories);
    if (all.some((c) => c.id === category.id || c.slug === category.slug)) {
      return { ok: false, error: `Category ID "${category.id}" or slug "${category.slug}" already exists.` };
    }
    this.db.customCategories.push(category);
    this.db.updatedAt = new Date().toISOString();
    this.persist();
    return { ok: true, category };
  }

  public queryExperiments(filters: ExperimentFilterQuery) {
    const pageResult = filterExperiments(this.db.experiments, filters, this.db.customCategories);
    const valByExpId = new Map(this.db.validationRecords.map((v) => [v.experimentId, v]));

    return {
      ...pageResult,
      items: pageResult.items.map((exp) => ({
        id: exp.id,
        slug: exp.slug,
        title: exp.title,
        alternativeNames: exp.alternativeNames,
        category: exp.category,
        subcategory: exp.subcategory,
        domain: exp.domain,
        educationLevel: exp.educationLevel,
        description: exp.description,
        modelType: exp.modelType,
        accuracyLevel: exp.accuracyLevel,
        validationStatus: exp.validationStatus,
        publicationStatus: exp.publicationStatus,
        version: exp.version,
        renderReadiness: exp.visualizationRequirements.renderReadiness,
        missingDataCount: exp.missingDataItems.length,
        entityCount: exp.participatingEntities.molecularRefs.length + exp.participatingEntities.physicalEntities.length,
        equationCount: exp.equations.length,
        latestValidationAt: valByExpId.get(exp.id)?.validatedAt ?? exp.updatedAt,
      })),
    };
  }

  public getHydratedExperimentByIdOrSlug(idOrSlug: string): HydratedExperimentRecord | null {
    const exp = this.db.experiments.find(
      (e) => e.id.toLowerCase() === idOrSlug.toLowerCase() || e.slug.toLowerCase() === idOrSlug.toLowerCase()
    );
    if (!exp) return null;

    const rcDb = this.reactionChamberStore.getDatabase();
    const latestValidation =
      this.db.validationRecords.find((v) => v.experimentId === exp.id) ?? null;

    return hydrateExperimentRecord(
      exp,
      {
        reactionChamberDb: rcDb,
        supplementaryEntities: this.db.supplementaryEntities,
        customCategories: this.db.customCategories,
        allExperiments: this.db.experiments,
      },
      latestValidation
    );
  }

  public runValidation(experimentId?: string): {
    integrity: GlobalIntegrityReport;
    updatedRecords: ValidationRecord[];
  } {
    const rcDb = this.reactionChamberStore.getDatabase();
    if (experimentId) {
      const target = this.db.experiments.find((e) => e.id === experimentId);
      if (!target) {
        const full = validateInteractionStudioSystem(this.db, rcDb);
        return { integrity: full, updatedRecords: [] };
      }
      const val = validateExperimentRecord(target, {
        reactionChamberDb: rcDb,
        supplementaryEntities: this.db.supplementaryEntities,
        customCategories: this.db.customCategories,
        allExperiments: this.db.experiments,
      });
      target.validationStatus = val.overallStatus;
      this.db.validationRecords = [
        ...this.db.validationRecords.filter((v) => v.experimentId !== target.id),
        val,
      ];
      this.db.updatedAt = new Date().toISOString();
      this.persist();
      const full = validateInteractionStudioSystem(this.db, rcDb);
      return { integrity: full, updatedRecords: [val] };
    }

    const full = validateInteractionStudioSystem(this.db, rcDb);
    this.db.validationRecords = full.experimentValidations;
    for (const val of full.experimentValidations) {
      const target = this.db.experiments.find((e) => e.id === val.experimentId);
      if (target) target.validationStatus = val.overallStatus;
    }
    this.db.updatedAt = new Date().toISOString();
    this.persist();
    return { integrity: full, updatedRecords: full.experimentValidations };
  }

  public updateExperimentVersionAndStatus(params: {
    experimentId: string;
    author: string;
    changeSummary: string;
    publicationStatus?: PublicationStatus;
    accuracyLevel?: ValidationQualityStatus;
    nextVersion?: string;
  }): { ok: boolean; experiment?: HydratedExperimentRecord; error?: string } {
    const target = this.db.experiments.find((e) => e.id === params.experimentId);
    if (!target) {
      return { ok: false, error: `Experiment "${params.experimentId}" not found.` };
    }

    const changedFields: string[] = [];
    if (params.publicationStatus && params.publicationStatus !== target.publicationStatus) {
      target.publicationStatus = params.publicationStatus;
      changedFields.push('publicationStatus');
    }
    if (params.accuracyLevel && params.accuracyLevel !== target.accuracyLevel) {
      target.accuracyLevel = params.accuracyLevel;
      changedFields.push('accuracyLevel');
    }

    const nextVer = params.nextVersion?.trim() || bumpPatchVersion(target.version);
    const now = new Date().toISOString();
    target.version = nextVer;
    target.updatedAt = now;
    target.changeHistory.push({
      version: nextVer,
      timestamp: now,
      author: params.author,
      changeSummary: params.changeSummary,
      publicationStatus: target.publicationStatus,
      accuracyLevel: target.accuracyLevel,
      changedFields: changedFields.length > 0 ? changedFields : ['metadata'],
    });

    this.runValidation(target.id);
    const hydrated = this.getHydratedExperimentByIdOrSlug(target.id);
    return hydrated
      ? { ok: true, experiment: hydrated }
      : { ok: false, error: 'Failed to hydrate updated experiment.' };
  }

  public getEntitiesSummary() {
    const rcDb = this.reactionChamberStore.getDatabase();
    return {
      reusedCompounds: rcDb.compounds.map((c) => ({
        id: c.id,
        canonicalName: c.canonical_name,
        formula: c.chemical_formula,
        molecularWeight: c.molecular_weight,
        charge: c.molecular_charge,
        phase: c.preferred_phase,
        pubchemCid: c.identifiers.pubchem_cid,
        chebiId: c.identifiers.chebi_id,
        smiles: c.identifiers.smiles,
        inchiKey: c.identifiers.inchikey,
        localPresetId: c.identifiers.local_preset_id ?? null,
        source: 'ReactionChamberDatabase',
      })),
      reusedReactions: rcDb.reactions.map((r) => ({
        id: r.id,
        code: r.reaction_code,
        name: r.reaction_name,
        category: r.reaction_category,
        reversibility: r.reaction_reversibility,
        confidenceStatus: r.confidence_status,
        validationStatus: r.validation_status,
        mechanismAvailability: r.mechanism_availability,
        source: 'ReactionChamberDatabase',
      })),
      supplementaryChemicalEntities: this.db.supplementaryEntities,
      physicalEntitiesCount: this.db.experiments.reduce(
        (acc, e) => acc + e.participatingEntities.physicalEntities.length,
        0
      ),
      physicalEntities: this.db.experiments.flatMap((e) =>
        e.participatingEntities.physicalEntities.map((pe) => ({
          ...pe,
          experimentId: e.id,
        }))
      ),
    };
  }
}

function bumpPatchVersion(version: string): string {
  const parts = version.split('.').map((n) => Number(n));
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
  }
  return `${version}.1`;
}
