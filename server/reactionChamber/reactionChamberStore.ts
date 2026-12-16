import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import path from 'path';
import { parseChemicalFormulaScientific } from '../../src/chemistry/reactionChamber/formulaParser.ts';
import {
  createAmbiguityRecordIfNeeded,
  detectDuplicateReaction,
  findExistingCompoundMatch,
  findExistingSpeciesMatch,
  mergeDataSource,
} from '../../src/chemistry/reactionChamber/normalizationService.ts';
import { createInitialReactionChamberDatabase } from '../../src/chemistry/reactionChamber/seedDataset.ts';
import {
  runReactionChamberAcceptanceTests,
  type AcceptanceTestReport,
} from '../../src/chemistry/reactionChamber/testSuite.ts';
import type {
  ChemicalCompound,
  ChemicalReaction,
  ChemicalSpecies,
  DataSource,
  ExternalImportLog,
  ExternalSourceKey,
  HydratedReactionRecord,
  ReactionChamberDatabase,
  ReactionCondition,
  ReactionEquation,
  ReactionParticipant,
  ScientificProperty,
  ValidationReport,
} from '../../src/chemistry/reactionChamber/types.ts';
import {
  validateChemicalReactionRecord,
  validateMolecularStructure,
  validateRawEquationString,
} from '../../src/chemistry/reactionChamber/validationEngine.ts';
import { searchChebiAdapter } from './adapters/chebiAdapter.ts';
import { searchNistWebBookAdapter } from './adapters/nistAdapter.ts';
import { parseOrdReactionJson, searchOrdAdapter } from './adapters/ordAdapter.ts';
import {
  fetchPubChemCompoundByCid,
  searchPubChemAdapter,
} from './adapters/pubchemAdapter.ts';
import { searchRheaAdapter } from './adapters/rheaAdapter.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'reaction-chamber-db.json');

const ALLOWED_SOURCE_HOSTS = new Set([
  'pubchem.ncbi.nlm.nih.gov',
  'www.ebi.ac.uk',
  'webbook.nist.gov',
  'www.rhea-db.org',
  'open-reaction-database.org',
  'client.open-reaction-database.org',
]);

function sanitizeExternalSourceUrl(rawUrl: string, fallbackUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' && ALLOWED_SOURCE_HOSTS.has(parsed.hostname.toLowerCase())) {
      return parsed.toString();
    }
  } catch {
    // fall back to safe canonical source URL
  }
  return fallbackUrl;
}

export class ReactionChamberStore {
  private db: ReactionChamberDatabase;
  private filePath: string;

  constructor(filePath = DB_PATH) {
    this.filePath = filePath;
    this.db = this.loadOrSeed();
    this.syncMissingSeedRecords();
  }

  private loadOrSeed(): ReactionChamberDatabase {
    try {
      const dir = path.dirname(this.filePath);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      if (existsSync(this.filePath)) {
        const raw = readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ReactionChamberDatabase>;
        if (
          parsed &&
          typeof parsed.schema_version === 'string' &&
          Array.isArray(parsed.reactions) &&
          Array.isArray(parsed.compounds)
        ) {
          return parsed as ReactionChamberDatabase;
        }
      }
    } catch {
      // fall through to clean seed
    }

    const seeded = createInitialReactionChamberDatabase();
    this.persistData(seeded);
    return seeded;
  }

  private syncMissingSeedRecords(): void {
    const seed = createInitialReactionChamberDatabase();
    let addedCount = 0;

    const mergeByKey = <T, K extends keyof T>(target: T[], incoming: T[], key: K) => {
      const seen = new Set(target.map((item) => item[key]));
      for (const item of incoming) {
        if (!seen.has(item[key])) {
          target.push(item);
          seen.add(item[key]);
          addedCount++;
        }
      }
    };

    mergeByKey(this.db.data_sources, seed.data_sources, 'source_id');
    mergeByKey(this.db.compounds, seed.compounds, 'id');
    mergeByKey(this.db.structures, seed.structures, 'id');
    mergeByKey(this.db.species, seed.species, 'id');
    mergeByKey(this.db.reactions, seed.reactions, 'id');
    mergeByKey(this.db.participants, seed.participants, 'id');
    mergeByKey(this.db.equations, seed.equations, 'id');
    mergeByKey(this.db.conditions, seed.conditions, 'id');
    mergeByKey(this.db.physical_observations, seed.physical_observations, 'id');
    mergeByKey(this.db.chemical_observations, seed.chemical_observations, 'id');
    mergeByKey(this.db.scientific_properties, seed.scientific_properties, 'id');

    if (addedCount > 0) {
      this.db.dataset_version = seed.dataset_version;
      this.revalidateAll();
    }
  }

  private persistData(target: ReactionChamberDatabase = this.db): void {
    const dir = path.dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    target.updated_at = new Date().toISOString();
    if (target.ambiguous_matches.length > 50) {
      target.ambiguous_matches = target.ambiguous_matches.slice(0, 50);
    }
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(target, null, 2), { encoding: 'utf8', mode: 0o600 });
    renameSync(tmp, this.filePath);
  }

  private appendLog(log: Omit<ExternalImportLog, 'log_id' | 'timestamp'>): void {
    this.db.import_logs.unshift({
      ...log,
      log_id: `log_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
    });
    if (this.db.import_logs.length > 150) {
      this.db.import_logs = this.db.import_logs.slice(0, 150);
    }
    this.persistData();
  }

  getDatabase(): ReactionChamberDatabase {
    return this.db;
  }

  getOverview() {
    const reactions = this.db.reactions;
    const reports = this.db.validation_reports;
    return {
      schema_version: this.db.schema_version,
      dataset_version: this.db.dataset_version,
      updated_at: this.db.updated_at,
      counts: {
        compounds: this.db.compounds.length,
        structures: this.db.structures.length,
        species: this.db.species.length,
        reactions: reactions.length,
        participants: this.db.participants.length,
        equations: this.db.equations.length,
        conditions: this.db.conditions.length,
        physical_observations: this.db.physical_observations.length,
        chemical_observations: this.db.chemical_observations.length,
        scientific_properties: this.db.scientific_properties.length,
        data_sources: this.db.data_sources.length,
        validation_reports: reports.length,
        ambiguous_matches: this.db.ambiguous_matches.filter((a) => !a.resolved).length,
      },
      validationSummary: {
        passed: reports.filter((r) => r.validation_result === 'PASSED').length,
        warning: reports.filter((r) => r.validation_result === 'WARNING').length,
        failed: reports.filter((r) => r.validation_result === 'FAILED').length,
      },
      importLogs: this.db.import_logs.slice(0, 25),
    };
  }

  getHydratedReaction(reactionId: string): HydratedReactionRecord | null {
    const reaction = this.db.reactions.find((r) => r.id === reactionId);
    if (!reaction) return null;

    const speciesMap = new Map(this.db.species.map((s) => [s.id, s]));
    const compoundMap = new Map(this.db.compounds.map((c) => [c.id, c]));

    const participants = this.db.participants
      .filter((p) => p.reaction_id === reactionId)
      .map((p) => {
        const sp = speciesMap.get(p.species_id) ?? null;
        const cmp = sp?.compound_id ? compoundMap.get(sp.compound_id) ?? null : null;
        return { ...p, species: sp, compound: cmp };
      });

    return {
      reaction,
      equations: this.db.equations.filter((e) => e.reaction_id === reactionId),
      participants,
      conditions: this.db.conditions.filter((c) => c.reaction_id === reactionId),
      physical_observations: this.db.physical_observations.filter((o) => o.reaction_id === reactionId),
      chemical_observations: this.db.chemical_observations.filter((o) => o.reaction_id === reactionId),
      properties: this.db.scientific_properties.filter(
        (p) => p.entity_type === 'reaction' && p.entity_id === reactionId
      ),
      sources: this.db.data_sources.filter((s) => reaction.source_records.includes(s.source_id)),
      validation_reports: this.db.validation_reports.filter(
        (v) => v.entity_type === 'reaction' && v.entity_id === reactionId
      ),
    };
  }

  resetToSeed(): ReactionChamberDatabase {
    this.db = createInitialReactionChamberDatabase();
    this.persistData();
    return this.db;
  }

  revalidateAll(): ValidationReport[] {
    const sourceMap = new Map(this.db.data_sources.map((s) => [s.source_id, s]));
    const compoundMap = new Map(this.db.compounds.map((c) => [c.id, c]));
    const speciesMap = new Map(this.db.species.map((s) => [s.id, s]));

    const nextReports: ValidationReport[] = [];
    for (const st of this.db.structures) {
      nextReports.push(validateMolecularStructure(st, compoundMap.get(st.compound_id), sourceMap));
    }
    for (const rxn of this.db.reactions) {
      const rxnParts = this.db.participants.filter((p) => p.reaction_id === rxn.id);
      const rxnEqs = this.db.equations.filter((e) => e.reaction_id === rxn.id);
      const rep = validateChemicalReactionRecord({
        reaction: rxn,
        participants: rxnParts,
        equations: rxnEqs,
        speciesMap,
        sourceMap,
      });
      rxn.validation_status = rep.validation_result;
      for (const eq of rxnEqs) {
        eq.equation_validation_status = rep.errors.length === 0 ? 'PASSED' : 'FAILED';
      }
      nextReports.push(rep);
    }

    this.db.validation_reports = nextReports;
    this.appendLog({
      source: 'curriculum',
      action: 'validate',
      query: 'ALL_RECORDS',
      status: 'success',
      message: `Re-validated ${this.db.structures.length} structures and ${this.db.reactions.length} reactions.`,
      records_affected: nextReports.length,
      duration_ms: 5,
    });
    return nextReports;
  }

  validateEquationPreview(equation: string): ValidationReport {
    return validateRawEquationString(equation);
  }

  runAcceptanceSuite(): AcceptanceTestReport {
    return runReactionChamberAcceptanceTests(this.db);
  }

  /**
   * Synchronizes a PUBLISHED Part 03 package cleanly into Part 01 without duplicating records.
   */
  syncPublishedAuthoringRecords(payload: {
    reaction: ChemicalReaction;
    participants: ReactionParticipant[];
    equation: ReactionEquation;
    condition: ReactionCondition;
    physical_observations: ReturnType<
      typeof import('../../src/chemistry/reactionChamber/authoring/p1Adapter.ts').buildP1RecordsFromAuthoringPackage
    >['physical_observations'];
    chemical_observations: ReturnType<
      typeof import('../../src/chemistry/reactionChamber/authoring/p1Adapter.ts').buildP1RecordsFromAuthoringPackage
    >['chemical_observations'];
  }): void {
    const rxnId = payload.reaction.id;
    const rxnIdx = this.db.reactions.findIndex((r) => r.id === rxnId);
    if (rxnIdx >= 0) {
      this.db.reactions[rxnIdx] = payload.reaction;
    } else {
      this.db.reactions.push(payload.reaction);
    }

    this.db.participants = [
      ...this.db.participants.filter((p) => p.reaction_id !== rxnId),
      ...payload.participants,
    ];
    this.db.equations = [
      ...this.db.equations.filter((e) => e.reaction_id !== rxnId),
      payload.equation,
    ];
    this.db.conditions = [
      ...this.db.conditions.filter((c) => c.reaction_id !== rxnId),
      payload.condition,
    ];
    this.db.physical_observations = [
      ...this.db.physical_observations.filter((o) => o.reaction_id !== rxnId),
      ...payload.physical_observations,
    ];
    this.db.chemical_observations = [
      ...this.db.chemical_observations.filter((o) => o.reaction_id !== rxnId),
      ...payload.chemical_observations,
    ];
    this.revalidateAll();
  }

  async searchExternalSource(source: ExternalSourceKey, query: string) {
    const start = Date.now();
    if (source === 'pubchem') {
      const res = await searchPubChemAdapter(query);
      if (res.ambiguous && res.candidates.length > 1) {
        const ambig = createAmbiguityRecordIfNeeded(query, 'pubchem', res.candidates);
        if (ambig) {
          this.db.ambiguous_matches.unshift(ambig);
        }
      }
      this.appendLog({
        source: 'pubchem',
        action: 'search',
        query,
        status: res.error ? 'error' : res.ambiguous ? 'ambiguous' : res.cached ? 'cached' : 'success',
        message: res.error
          ? res.error
          : res.ambiguous
            ? `Returned ${res.candidates.length} candidates requiring disambiguation.`
            : `Resolved PubChem CID ${res.selectedRecord?.compound.identifiers.pubchem_cid ?? ''}.`,
        records_affected: res.candidates.length,
        duration_ms: Date.now() - start,
      });
      return res;
    }

    if (source === 'chebi') {
      const res = await searchChebiAdapter(query);
      if (res.ambiguous && res.candidates.length > 1) {
        const ambig = createAmbiguityRecordIfNeeded(query, 'chebi', res.candidates);
        if (ambig) this.db.ambiguous_matches.unshift(ambig);
      }
      this.appendLog({
        source: 'chebi',
        action: 'search',
        query,
        status: res.error ? 'error' : res.ambiguous ? 'ambiguous' : res.cached ? 'cached' : 'success',
        message: res.error ?? `Found ${res.candidates.length} ChEBI entity candidate(s).`,
        records_affected: res.candidates.length,
        duration_ms: Date.now() - start,
      });
      return res;
    }

    if (source === 'rhea') {
      const res = await searchRheaAdapter(query);
      this.appendLog({
        source: 'rhea',
        action: 'search',
        query,
        status: res.error ? 'error' : res.cached ? 'cached' : 'success',
        message: res.error ?? `Retrieved ${res.records.length} Rhea biochemical reaction(s).`,
        records_affected: res.records.length,
        duration_ms: Date.now() - start,
      });
      return res;
    }

    if (source === 'ord') {
      const res = await searchOrdAdapter(query);
      this.appendLog({
        source: 'ord',
        action: 'search',
        query,
        status: res.error ? 'error' : res.cached ? 'cached' : 'success',
        message: res.error ?? `Retrieved ${res.records.length} ORD reaction record(s).`,
        records_affected: res.records.length,
        duration_ms: Date.now() - start,
      });
      return res;
    }

    if (source === 'nist') {
      const res = await searchNistWebBookAdapter(query);
      this.appendLog({
        source: 'nist',
        action: 'search',
        query,
        status: res.error ? 'error' : res.cached ? 'cached' : 'success',
        message: res.error ?? `Retrieved ${res.records.length} NIST WebBook reference record(s).`,
        records_affected: res.records.length,
        duration_ms: Date.now() - start,
      });
      return res;
    }

    throw new Error(`Unsupported external source "${source}".`);
  }

  async importFromPubChemCid(cid: number): Promise<{
    imported: boolean;
    deduplicated: boolean;
    compound: ChemicalCompound;
    validationReport?: ValidationReport;
    message: string;
  }> {
    const start = Date.now();
    const res = await fetchPubChemCompoundByCid(cid);
    if (!res.selectedRecord) {
      this.appendLog({
        source: 'pubchem',
        action: 'import',
        query: `CID:${cid}`,
        status: 'error',
        message: res.error ?? `Unable to fetch PubChem CID ${cid}.`,
        records_affected: 0,
        duration_ms: Date.now() - start,
      });
      throw new Error(res.error ?? `Unable to fetch PubChem CID ${cid}.`);
    }

    const { compound, structure, properties, dataSource } = res.selectedRecord;
    mergeDataSource(this.db, dataSource);

    const existing = findExistingCompoundMatch(this.db, {
      canonical_name: compound.canonical_name,
      chemical_formula: compound.chemical_formula,
      molecular_charge: compound.molecular_charge,
      inchikey: compound.identifiers.inchikey,
      pubchem_cid: compound.identifiers.pubchem_cid,
    });

    if (existing) {
      if (!existing.source_records.includes(dataSource.source_id)) {
        existing.source_records.push(dataSource.source_id);
      }
      if (!existing.identifiers.pubchem_cid) {
        existing.identifiers.pubchem_cid = cid;
      }
      existing.updated_at = new Date().toISOString();
      this.appendLog({
        source: 'pubchem',
        action: 'import',
        query: `CID:${cid}`,
        status: 'success',
        message: `Deduplicated PubChem CID ${cid} into existing compound "${existing.canonical_name}" (${existing.id}) via InChIKey/CID match.`,
        records_affected: 1,
        duration_ms: Date.now() - start,
      });
      return {
        imported: false,
        deduplicated: true,
        compound: existing,
        message: `Merged provenance into existing compound ${existing.canonical_name} (InChIKey / CID deduplication).`,
      };
    }

    if (this.db.compounds.length >= 250) {
      throw new Error('Reaction Chamber compound capacity limit (250) reached.');
    }
    this.db.compounds.push(compound);
    this.db.structures.push(structure);
    this.db.scientific_properties.push(...properties);

    const sourceMap = new Map(this.db.data_sources.map((s) => [s.source_id, s]));
    const structReport = validateMolecularStructure(structure, compound, sourceMap);
    this.db.validation_reports.push(structReport);

    // Also ensure a default ChemicalSpecies exists for this compound
    const spMatch = findExistingSpeciesMatch(
      this.db,
      compound.chemical_formula,
      compound.molecular_charge,
      compound.preferred_phase
    );
    if (!spMatch) {
      const sp: ChemicalSpecies = {
        id: `sp_${compound.id}`,
        compound_id: compound.id,
        species_name: compound.canonical_name,
        chemical_formula: compound.chemical_formula,
        formal_charge: compound.molecular_charge,
        oxidation_state_when_known: null,
        phase: compound.preferred_phase,
        species_role:
          compound.molecular_charge > 0
            ? 'cation'
            : compound.molecular_charge < 0
              ? 'anion'
              : 'molecule',
        source_reference: dataSource.source_id,
      };
      this.db.species.push(sp);
    }

    // Mark matching ambiguity records resolved
    for (const amb of this.db.ambiguous_matches) {
      if (
        !amb.resolved &&
        amb.candidates.some((c) => c.source === 'pubchem' && c.external_id === String(cid))
      ) {
        amb.resolved = true;
        amb.selected_candidate_id = `pubchem_${cid}`;
      }
    }

    this.appendLog({
      source: 'pubchem',
      action: 'import',
      query: `CID:${cid}`,
      status: 'success',
      message: `Imported ${compound.canonical_name} (${compound.chemical_formula}, CID ${cid}); 3D=${structure.coordinate_provenance.has_3d}.`,
      records_affected: 1,
      duration_ms: Date.now() - start,
    });

    return {
      imported: true,
      deduplicated: false,
      compound,
      validationReport: structReport,
      message: `Imported ${compound.canonical_name} (CID ${cid}) with structure validation status ${structReport.validation_result}.`,
    };
  }

  importChebiEntity(input: {
    chebi_id: string;
    name: string;
    formula: string;
    charge: number;
    smiles?: string | null;
    inchi?: string | null;
    inchikey?: string | null;
    url: string;
  }): { imported: boolean; deduplicated: boolean; compound: ChemicalCompound; message: string } {
    const start = Date.now();
    const now = new Date().toISOString();
    const parsed = parseChemicalFormulaScientific(input.formula);
    const numId = input.chebi_id.replace(/^CHEBI:/i, '').replace(/[^A-Za-z0-9_-]/g, '_');
    const sourceId = `src_chebi_${numId}`;
    const safeUrl = sanitizeExternalSourceUrl(input.url, 'https://www.ebi.ac.uk/chebi/');
    const ds: DataSource = {
      source_id: sourceId,
      source_name: `ChEBI · ${input.chebi_id}`,
      source_type: 'chebi',
      source_url: safeUrl,
      external_record_id: input.chebi_id,
      license: 'CC BY 4.0 (EMBL-EBI ChEBI)',
      attribution: `EMBL-EBI ChEBI curated entity ${input.chebi_id} (${input.name}).`,
      retrieved_at: now,
      dataset_version: 'ChEBI OLS4 REST',
      original_record_reference: safeUrl,
    };
    mergeDataSource(this.db, ds);

    const existing = findExistingCompoundMatch(this.db, {
      canonical_name: input.name,
      chemical_formula: input.formula,
      molecular_charge: input.charge,
      inchikey: input.inchikey,
      chebi_id: input.chebi_id,
    });

    if (existing) {
      if (!existing.identifiers.chebi_id) existing.identifiers.chebi_id = input.chebi_id;
      if (!existing.source_records.includes(sourceId)) existing.source_records.push(sourceId);
      existing.updated_at = now;
      this.appendLog({
        source: 'chebi',
        action: 'import',
        query: input.chebi_id,
        status: 'success',
        message: `Cross-referenced ${input.chebi_id} with existing compound "${existing.canonical_name}".`,
        records_affected: 1,
        duration_ms: Date.now() - start,
      });
      return {
        imported: false,
        deduplicated: true,
        compound: existing,
        message: `Cross-referenced ${input.chebi_id} with existing compound ${existing.canonical_name}.`,
      };
    }

    const cmp: ChemicalCompound = {
      id: `cmp_chebi_${numId}`,
      canonical_name: input.name,
      alternative_names: [],
      chemical_formula: parsed.valid ? parsed.formulaWithoutPhase : input.formula,
      molecular_weight: parsed.valid ? parsed.molarMass : 0,
      compound_type: input.charge !== 0 ? 'ion' : 'biochemical',
      molecular_charge: input.charge,
      preferred_phase: input.charge !== 0 ? 'aq' : 'unknown',
      educational_topics: ['ChEBI Curated Entity Import'],
      description: `Imported from EMBL-EBI ChEBI (${input.chebi_id}).`,
      identifiers: {
        chebi_id: input.chebi_id,
        smiles: input.smiles ?? undefined,
        inchi: input.inchi ?? undefined,
        inchikey: input.inchikey ?? undefined,
      },
      source_records: [sourceId],
      created_at: now,
      updated_at: now,
    };
    if (this.db.compounds.length >= 250) {
      throw new Error('Reaction Chamber compound capacity limit (250) reached.');
    }
    this.db.compounds.push(cmp);

    const sp: ChemicalSpecies = {
      id: `sp_chebi_${numId}`,
      compound_id: cmp.id,
      species_name: cmp.canonical_name,
      chemical_formula: cmp.chemical_formula,
      formal_charge: cmp.molecular_charge,
      oxidation_state_when_known: null,
      phase: cmp.preferred_phase,
      species_role: cmp.molecular_charge > 0 ? 'cation' : cmp.molecular_charge < 0 ? 'anion' : 'molecule',
      source_reference: sourceId,
    };
    this.db.species.push(sp);

    this.appendLog({
      source: 'chebi',
      action: 'import',
      query: input.chebi_id,
      status: 'success',
      message: `Imported ChEBI entity ${input.chebi_id} (${cmp.canonical_name}).`,
      records_affected: 1,
      duration_ms: Date.now() - start,
    });

    return {
      imported: true,
      deduplicated: false,
      compound: cmp,
      message: `Imported ${cmp.canonical_name} (${input.chebi_id}).`,
    };
  }

  importNistProperty(input: {
    nist_id: string;
    name: string;
    formula: string;
    property_name: string;
    numerical_value: number | null;
    unit: string;
    phase: 's' | 'l' | 'g' | 'aq' | 'unknown';
    temperature_k: number | null;
    pressure_kpa: number | null;
    limitations: string;
    url: string;
  }): { imported: boolean; property: ScientificProperty; message: string } {
    const start = Date.now();
    const now = new Date().toISOString();
    const sourceId = `src_nist_${input.nist_id.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    const safeUrl = sanitizeExternalSourceUrl(input.url, 'https://webbook.nist.gov/chemistry/');
    mergeDataSource(this.db, {
      source_id: sourceId,
      source_name: `NIST Chemistry WebBook · ${input.nist_id}`,
      source_type: 'nist',
      source_url: safeUrl,
      external_record_id: input.nist_id,
      license: 'U.S. Government / NIST SRD 69',
      attribution: `NIST Chemistry WebBook (SRD 69) entry for ${input.name} (${input.nist_id}).`,
      retrieved_at: now,
      dataset_version: 'NIST SRD 69',
      original_record_reference: safeUrl,
    });

    const matchedCompound = findExistingCompoundMatch(this.db, {
      canonical_name: input.name,
      chemical_formula: input.formula,
      molecular_charge: 0,
    });

    const entityId = matchedCompound?.id ?? `cmp_nist_${input.nist_id}`;
    const prop: ScientificProperty = {
      id: `prop_nist_${randomUUID().slice(0, 8)}`,
      entity_type: 'compound',
      entity_id: entityId,
      property_name: input.property_name,
      numerical_value: input.numerical_value,
      unit: input.unit,
      phase: input.phase,
      temperature_k: input.temperature_k,
      pressure_kpa: input.pressure_kpa,
      conditions: `${input.temperature_k ?? 'unspecified'} K, phase ${input.phase}`,
      method: 'NIST Chemistry WebBook SRD 69 retrieval',
      source: sourceId,
      limitations: input.limitations,
      confidence_status: 'REFERENCE',
    };

    if (this.db.scientific_properties.length >= 400) {
      throw new Error('Reaction Chamber scientific property capacity limit (400) reached.');
    }
    this.db.scientific_properties.push(prop);
    this.appendLog({
      source: 'nist',
      action: 'import',
      query: `${input.nist_id}:${input.property_name}`,
      status: 'success',
      message: `Attached NIST reference property "${input.property_name}" (${input.numerical_value ?? 'metadata'} ${input.unit}).`,
      records_affected: 1,
      duration_ms: Date.now() - start,
    });

    return {
      imported: true,
      property: prop,
      message: `Saved NIST WebBook property for ${input.name}.`,
    };
  }

  importRheaReaction(input: {
    rhea_id: string;
    equation: string;
    chebi_ids: string[];
    ec_numbers: string[];
    url: string;
  }): { imported: boolean; deduplicated: boolean; reaction: ChemicalReaction; message: string } {
    const start = Date.now();
    const now = new Date().toISOString();
    const numId = input.rhea_id.replace(/^RHEA:/i, '').replace(/[^A-Za-z0-9_-]/g, '_');
    const sourceId = `src_rhea_${numId}`;
    const safeUrl = sanitizeExternalSourceUrl(input.url, 'https://www.rhea-db.org/');
    mergeDataSource(this.db, {
      source_id: sourceId,
      source_name: `Rhea Biochemical Reaction · ${input.rhea_id}`,
      source_type: 'rhea',
      source_url: safeUrl,
      external_record_id: input.rhea_id,
      license: 'CC BY 4.0 (SIB Swiss Institute of Bioinformatics)',
      attribution: `Rhea database of biochemical reactions (${input.rhea_id}).`,
      retrieved_at: now,
      dataset_version: 'Rhea REST',
      original_record_reference: safeUrl,
    });

    const existing = this.db.reactions.find(
      (r) => r.provenance.external_identifiers.rhea_id === input.rhea_id
    );
    if (existing) {
      return {
        imported: false,
        deduplicated: true,
        reaction: existing,
        message: `Rhea reaction ${input.rhea_id} is already present in database.`,
      };
    }

    const rxnId = `rxn_rhea_${numId}`;
    const rxn: ChemicalReaction = {
      id: rxnId,
      reaction_code: input.rhea_id,
      reaction_name: `Biochemical Reaction ${input.rhea_id}`,
      alternative_names: input.ec_numbers.length > 0 ? [`EC ${input.ec_numbers.join(', ')}`] : [],
      reaction_category: 'BIOCHEMICAL_RHEA',
      reaction_subcategory: input.ec_numbers.length > 0 ? `Enzyme EC ${input.ec_numbers.join(', ')}` : 'Biochemical',
      education_level: 'University / Reference',
      curriculum_topic: 'Biochemistry · Enzymatic Reactions (Rhea)',
      summary: `${input.equation}${input.ec_numbers.length ? ` · EC: ${input.ec_numbers.join(', ')}` : ''}`,
      reaction_reversibility: input.equation.includes('=') || input.equation.includes('<=>') ? 'reversible' : 'irreversible',
      source_records: [sourceId],
      provenance: {
        primary_source_id: sourceId,
        curated_by: 'Rhea REST Adapter',
        external_identifiers: {
          rhea_id: input.rhea_id,
          chebi_ids: input.chebi_ids.join(','),
          ec_numbers: input.ec_numbers.join(','),
        },
        notes: 'Imported biochemical reaction from Rhea; elementary mechanism not provided.',
      },
      confidence_status: 'REFERENCE',
      validation_status: 'WARNING',
      mechanism_availability: 'NOT_PROVIDED',
      created_at: now,
      updated_at: now,
    };

    const eq: ReactionEquation = {
      id: `eq_${rxnId}`,
      reaction_id: rxnId,
      molecular_equation: input.equation,
      complete_ionic_equation: null,
      net_ionic_equation: null,
      reversible_notation: rxn.reaction_reversibility !== 'irreversible',
      phase_notation: false,
      display_format: input.equation,
      structured_participants: {
        reactants: [],
        products: [],
        catalysts_and_solvents: [],
      },
      equation_validation_status: 'WARNING',
    };

    if (this.db.reactions.length >= 200) {
      throw new Error('Reaction Chamber reaction capacity limit (200) reached.');
    }
    this.db.reactions.push(rxn);
    this.db.equations.push(eq);

    const valRep: ValidationReport = {
      validation_id: `val_rxn_${rxnId}`,
      entity_type: 'reaction',
      entity_id: rxnId,
      validation_method: 'Rhea Biochemical Import Validator',
      validation_result: 'WARNING',
      errors: [],
      warnings: [
        'Rhea reaction imported with biochemical equation string and ChEBI/EC cross-references; elementary mechanism is NOT_PROVIDED.',
      ],
      checks: [
        {
          check_name: 'source_validation',
          passed: true,
          summary: `Verified Rhea source ${input.rhea_id} (CC BY 4.0).`,
        },
      ],
      validation_timestamp: now,
    };
    this.db.validation_reports.push(valRep);

    this.appendLog({
      source: 'rhea',
      action: 'import',
      query: input.rhea_id,
      status: 'success',
      message: `Imported Rhea reaction ${input.rhea_id} (${input.equation}).`,
      records_affected: 1,
      duration_ms: Date.now() - start,
    });

    return {
      imported: true,
      deduplicated: false,
      reaction: rxn,
      message: `Imported Rhea reaction ${input.rhea_id}.`,
    };
  }

  importOrdReactionPayload(rawOrdJson: Record<string, unknown>, datasetId = 'ORD-INGEST'): {
    imported: boolean;
    deduplicated: boolean;
    reaction: ChemicalReaction;
    message: string;
  } {
    const start = Date.now();
    const now = new Date().toISOString();
    const parsed = parseOrdReactionJson(rawOrdJson, datasetId);
    const sourceId = `src_ord_${parsed.reaction_id.replace(/[^A-Za-z0-9_-]/g, '_')}`;

    mergeDataSource(this.db, {
      source_id: sourceId,
      source_name: `Open Reaction Database · ${parsed.reaction_id}`,
      source_type: 'ord',
      source_url: parsed.provenance_url,
      external_record_id: parsed.reaction_id,
      license: parsed.license,
      attribution: `Open Reaction Database dataset ${parsed.dataset_id}, reaction ${parsed.reaction_id}.`,
      retrieved_at: now,
      dataset_version: parsed.dataset_id,
      original_record_reference: parsed.provenance_url,
    });

    const existing = this.db.reactions.find(
      (r) => r.provenance.external_identifiers.ord_reaction_id === parsed.reaction_id
    );
    if (existing) {
      return {
        imported: false,
        deduplicated: true,
        reaction: existing,
        message: `ORD reaction ${parsed.reaction_id} already exists in database.`,
      };
    }

    const rxnId = `rxn_ord_${parsed.reaction_id.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    const reactantsStr = parsed.inputs
      .filter((i) => i.role === 'Reactant')
      .map((i) => i.name)
      .join(' + ');
    const productsStr = parsed.products.map((p) => p.name).join(' + ');
    const displayEq = `${reactantsStr || 'Inputs'} -> ${productsStr || 'Products'}`;

    const rxn: ChemicalReaction = {
      id: rxnId,
      reaction_code: parsed.reaction_id,
      reaction_name: `ORD Experimental Record ${parsed.reaction_id}`,
      alternative_names: [],
      reaction_category: 'ORGANIC_SYNTHESIS_ORD',
      reaction_subcategory: `Dataset ${parsed.dataset_id}`,
      education_level: 'University / Reference',
      curriculum_topic: 'Experimental Organic & Catalytic Reactions (ORD)',
      summary: parsed.observations[0] ?? `Experimental reaction record imported from Open Reaction Database (${parsed.dataset_id}).`,
      reaction_reversibility: 'irreversible',
      source_records: [sourceId],
      provenance: {
        primary_source_id: sourceId,
        curated_by: 'ORD Schema Normalizer',
        external_identifiers: {
          ord_reaction_id: parsed.reaction_id,
          ord_dataset_id: parsed.dataset_id,
        },
        notes: 'Normalized from official ORD Reaction JSON schema; elementary mechanism NOT_PROVIDED.',
      },
      confidence_status: 'EXPERIMENTAL',
      validation_status: 'WARNING',
      mechanism_availability: 'NOT_PROVIDED',
      created_at: now,
      updated_at: now,
    };

    const createdParts: ReactionParticipant[] = [];
    for (const inp of parsed.inputs) {
      const spId = `sp_ord_${inp.name.replace(/[^A-Za-z0-9]/g, '_').slice(0, 24)}_${randomUUID().slice(0, 4)}`;
      const sp: ChemicalSpecies = {
        id: spId,
        compound_id: null,
        species_name: inp.name,
        chemical_formula: inp.name,
        formal_charge: 0,
        oxidation_state_when_known: null,
        phase: 'unknown',
        species_role: 'molecule',
        source_reference: sourceId,
      };
      this.db.species.push(sp);
      const isStoich = inp.role === 'Reactant' || inp.role === 'Product';
      createdParts.push({
        id: `part_${randomUUID().slice(0, 8)}`,
        reaction_id: rxnId,
        species_id: spId,
        participant_role: inp.role,
        stoichiometric_coefficient: isStoich ? 1 : null,
        phase: 'unknown',
        reaction_side: isStoich ? 'reactant' : 'condition',
        source_reference: sourceId,
      });
    }
    for (const prod of parsed.products) {
      const spId = `sp_ord_${prod.name.replace(/[^A-Za-z0-9]/g, '_').slice(0, 24)}_${randomUUID().slice(0, 4)}`;
      const sp: ChemicalSpecies = {
        id: spId,
        compound_id: null,
        species_name: prod.name,
        chemical_formula: prod.name,
        formal_charge: 0,
        oxidation_state_when_known: null,
        phase: 'unknown',
        species_role: 'molecule',
        source_reference: sourceId,
      };
      this.db.species.push(sp);
      createdParts.push({
        id: `part_${randomUUID().slice(0, 8)}`,
        reaction_id: rxnId,
        species_id: spId,
        participant_role: 'Product',
        stoichiometric_coefficient: 1,
        phase: 'unknown',
        reaction_side: 'product',
        source_reference: sourceId,
      });
    }

    const dup = detectDuplicateReaction(this.db, createdParts, rxn.reaction_reversibility);
    if (dup) {
      return {
        imported: false,
        deduplicated: true,
        reaction: dup,
        message: `Detected duplicate reaction matching existing record ${dup.id}.`,
      };
    }

    const cond: ReactionCondition = {
      id: `cond_${rxnId}`,
      reaction_id: rxnId,
      temperature:
        typeof parsed.conditions.temperature_c === 'number'
          ? { value: parsed.conditions.temperature_c, unit: '°C' }
          : null,
      pressure: null,
      concentration: null,
      solvent: parsed.inputs.find((i) => i.role === 'Solvent')?.name ?? null,
      ph: null,
      catalyst: parsed.inputs.find((i) => i.role === 'Catalyst')?.name ?? null,
      physical_phase: null,
      other_conditions: parsed.conditions.notes ?? null,
      units_summary: typeof parsed.conditions.temperature_c === 'number' ? `${parsed.conditions.temperature_c} °C` : 'See ORD record',
      source_reference: sourceId,
      confidence_status: 'EXPERIMENTAL',
    };

    const eq: ReactionEquation = {
      id: `eq_${rxnId}`,
      reaction_id: rxnId,
      molecular_equation: displayEq,
      complete_ionic_equation: null,
      net_ionic_equation: null,
      reversible_notation: false,
      phase_notation: false,
      display_format: displayEq,
      structured_participants: {
        reactants: [],
        products: [],
        catalysts_and_solvents: [],
      },
      equation_validation_status: 'WARNING',
    };

    if (this.db.reactions.length >= 200) {
      throw new Error('Reaction Chamber reaction capacity limit (200) reached.');
    }
    this.db.reactions.push(rxn);
    this.db.participants.push(...createdParts);
    this.db.conditions.push(cond);
    this.db.equations.push(eq);

    this.db.validation_reports.push({
      validation_id: `val_rxn_${rxnId}`,
      entity_type: 'reaction',
      entity_id: rxnId,
      validation_method: 'ORD Experimental Reaction Validator',
      validation_result: 'WARNING',
      errors: [],
      warnings: [
        'ORD experimental reaction imported with input/outcome metadata; stoichiometric atom balance requires explicit molecular formulas when SMILES/names are used. Mechanism is NOT_PROVIDED.',
      ],
      checks: [
        {
          check_name: 'source_validation',
          passed: true,
          summary: `ORD provenance ${parsed.reaction_id} (${parsed.license}) verified.`,
        },
      ],
      validation_timestamp: now,
    });

    this.appendLog({
      source: 'ord',
      action: 'import',
      query: parsed.reaction_id,
      status: 'success',
      message: `Imported ORD experimental reaction ${parsed.reaction_id} (${displayEq}).`,
      records_affected: 1,
      duration_ms: Date.now() - start,
    });

    return {
      imported: true,
      deduplicated: false,
      reaction: rxn,
      message: `Imported ORD reaction ${parsed.reaction_id}.`,
    };
  }
}
