import { findVerifiedPreset } from '../presets.ts';
import type { MoleculeData } from '../types.ts';
import { parseChemicalFormulaScientific } from './formulaParser.ts';
import type {
  AmbiguousMatchRecord,
  ChemicalCompound,
  ChemicalReaction,
  ChemicalSpecies,
  CoordinateRecord,
  DataSource,
  DisambiguationCandidate,
  ExternalSourceKey,
  MolecularStructure,
  ParticipantRole,
  PhysicalPhase,
  ReactionChamberDatabase,
  ReactionParticipant,
} from './types.ts';

/**
 * Common Normalization Layer (Section V):
 * - Normalizes formulas, units, and participant roles
 * - Deduplicates compounds strictly via InChIKey or exact (formula + formal_charge + name/isomer)
 * - Never merges distinct isomers that happen to share a molecular formula
 * - Never merges species with different formal charges (e.g. HCl vs Cl-, Fe vs Fe2+, H2O vs H3O+)
 * - Preserves ambiguous external matches as explicit disambiguation candidates
 */

export function normalizeParticipantRole(rawRole: string): ParticipantRole {
  const s = rawRole.trim().toLowerCase();
  if (s.includes('reactant') || s.includes('substrate') || s.includes('starting')) return 'Reactant';
  if (s.includes('product') || s.includes('outcome')) return 'Product';
  if (s.includes('catalyst')) return 'Catalyst';
  if (s.includes('solvent')) return 'Solvent';
  if (s.includes('reagent')) return 'Reagent';
  if (s.includes('intermediate')) return 'Intermediate';
  return 'Other';
}

export function normalizePhase(rawPhase?: string | null): PhysicalPhase {
  if (!rawPhase) return 'unknown';
  const p = rawPhase.trim().toLowerCase().replace(/[()]/g, '');
  if (p === 's' || p === 'solid') return 's';
  if (p === 'l' || p === 'liquid') return 'l';
  if (p === 'g' || p === 'gas') return 'g';
  if (p === 'aq' || p === 'aqueous' || p === 'dd') return 'aq';
  return 'unknown';
}

export function normalizeMeasurementUnit(
  value: number,
  rawUnit: string
): { value: number; unit: string; originalUnit: string } {
  const u = rawUnit.trim();
  const low = u.toLowerCase();
  if (low === 'j/mol' || low === 'j mol-1') {
    return { value: Number((value / 1000).toFixed(4)), unit: 'kJ/mol', originalUnit: u };
  }
  if (low === 'kcal/mol') {
    return { value: Number((value * 4.184).toFixed(4)), unit: 'kJ/mol', originalUnit: u };
  }
  if (low === 'c' || low === '°c' || low === 'degc') {
    return { value: Number((value + 273.15).toFixed(2)), unit: 'K', originalUnit: u };
  }
  return { value, unit: u, originalUnit: u };
}

/**
 * Reuse existing ChemLab verified 3D presets without duplicating molecule geometry tables.
 */
export function buildStructureFromExistingPreset(
  preset: MoleculeData,
  compoundId: string,
  structureId: string,
  sourceId: string,
  identifiers: {
    smiles?: string | null;
    isomeric_smiles?: string | null;
    inchi?: string | null;
    inchikey?: string | null;
    stereochemistry?: string | null;
  }
): MolecularStructure {
  const atom_information = preset.atoms.map((a) => ({
    atom_index: a.id,
    element: a.element,
    atomic_number: a.atomicNumber,
    formal_charge: a.charge ?? 0,
    label: a.label,
  }));

  const bond_information = preset.bonds.map((b) => ({
    bond_index: b.id,
    atom_a: b.a,
    atom_b: b.b,
    bond_order: b.order,
    is_aromatic: Boolean(b.aromatic),
  }));

  const formal_charges = atom_information
    .filter((a) => a.formal_charge !== 0)
    .map((a) => ({ atom_index: a.atom_index, charge: a.formal_charge }));

  const coord3d: CoordinateRecord = {
    coordinate_id: `coord3d_${structureId}`,
    dimension: '3D',
    conformer_id: `preset_${preset.id}`,
    coordinates: preset.atoms.map((a) => ({
      atom_index: a.id,
      x: a.x,
      y: a.y,
      z: a.z,
    })),
    units: 'Angstrom',
    generation_method: preset.sourceDetail,
    provenance_source_id: sourceId,
    available: true,
    notes: 'Reused directly from ChemLab VERIFIED_MOLECULE_PRESETS (no duplicate geometry).',
  };

  return {
    id: structureId,
    compound_id: compoundId,
    smiles: identifiers.smiles ?? null,
    isomeric_smiles: identifiers.isomeric_smiles ?? null,
    inchi: identifiers.inchi ?? null,
    inchikey: identifiers.inchikey ?? null,
    molecular_topology: {
      atom_count: atom_information.length,
      bond_count: bond_information.length,
      connectivity_verified: true,
    },
    atom_information,
    bond_information,
    formal_charges,
    stereochemistry: identifiers.stereochemistry ?? null,
    coordinate_records: [coord3d],
    coordinate_provenance: {
      has_2d: false,
      has_3d: true,
      conformer_source: `ChemLab Preset (${preset.id}) · ${preset.sourceDetail}`,
      method_note: 'Experimental / reference 3D coordinates linked from existing ChemLab preset library.',
      fabricated: false,
    },
    structure_source: sourceId,
  };
}

/**
 * Find matching compound strictly by InChIKey, PubChem CID, ChEBI ID, or exact (isomer-safe) name + charge.
 * NEVER merges compounds solely because they share a molecular formula (protects isomers like ethanol vs dimethyl ether).
 */
export function findExistingCompoundMatch(
  db: ReactionChamberDatabase,
  candidate: {
    canonical_name: string;
    chemical_formula: string;
    molecular_charge: number;
    inchikey?: string | null;
    pubchem_cid?: number;
    chebi_id?: string;
  }
): ChemicalCompound | null {
  if (candidate.inchikey) {
    const byInchiKey = db.compounds.find(
      (c) =>
        c.identifiers.inchikey &&
        c.identifiers.inchikey.toUpperCase() === candidate.inchikey!.toUpperCase() &&
        c.molecular_charge === candidate.molecular_charge
    );
    if (byInchiKey) return byInchiKey;
  }

  if (typeof candidate.pubchem_cid === 'number') {
    const byCid = db.compounds.find(
      (c) =>
        c.identifiers.pubchem_cid === candidate.pubchem_cid &&
        c.molecular_charge === candidate.molecular_charge
    );
    if (byCid) return byCid;
  }

  if (candidate.chebi_id) {
    const byChebi = db.compounds.find(
      (c) =>
        c.identifiers.chebi_id &&
        c.identifiers.chebi_id.toUpperCase() === candidate.chebi_id!.toUpperCase() &&
        c.molecular_charge === candidate.molecular_charge
    );
    if (byChebi) return byChebi;
  }

  // Exact name + exact formula + exact charge match (prevents merging isomers or ions!)
  const normName = candidate.canonical_name.trim().toLowerCase();
  const parsedCand = parseChemicalFormulaScientific(candidate.chemical_formula);

  return (
    db.compounds.find((c) => {
      if (c.molecular_charge !== candidate.molecular_charge) return false;
      const names = [c.canonical_name, ...c.alternative_names].map((n) => n.trim().toLowerCase());
      if (!names.includes(normName)) return false;
      const parsedExisting = parseChemicalFormulaScientific(c.chemical_formula);
      return parsedExisting.hillFormula === parsedCand.hillFormula;
    }) ?? null
  );
}

/**
 * Species identity check: strictly preserves (formula + formal_charge + phase).
 * Never merges HCl with Cl-, H2O with H3O+, Fe(s) with Fe^2+, etc.
 */
export function findExistingSpeciesMatch(
  db: ReactionChamberDatabase,
  formula: string,
  formalCharge: number,
  phase: PhysicalPhase
): ChemicalSpecies | null {
  const parsed = parseChemicalFormulaScientific(formula);
  return (
    db.species.find((sp) => {
      if (sp.formal_charge !== formalCharge) return false;
      if (sp.phase !== phase) return false;
      const spParsed = parseChemicalFormulaScientific(sp.chemical_formula);
      return spParsed.hillFormula === parsed.hillFormula;
    }) ?? null
  );
}

/**
 * Detect duplicate reactions by canonical signature of:
 * (sorted reactant species keys + sorted product species keys + reversibility)
 */
export function computeReactionSignature(
  participants: Array<{ species_id: string; participant_role: ParticipantRole; stoichiometric_coefficient: number | null }>,
  speciesMap: Map<string, ChemicalSpecies>,
  reversibility: ChemicalReaction['reaction_reversibility']
): string {
  const formatSide = (role: 'Reactant' | 'Product') =>
    participants
      .filter((p) => p.participant_role === role)
      .map((p) => {
        const sp = speciesMap.get(p.species_id);
        const key = sp ? `${sp.chemical_formula}|q=${sp.formal_charge}|ph=${sp.phase}` : p.species_id;
        return `${p.stoichiometric_coefficient ?? 1}*${key}`;
      })
      .sort()
      .join('+');

  return `${formatSide('Reactant')}::${reversibility}::${formatSide('Product')}`;
}

export function detectDuplicateReaction(
  db: ReactionChamberDatabase,
  candidateParticipants: ReactionParticipant[],
  reversibility: ChemicalReaction['reaction_reversibility']
): ChemicalReaction | null {
  const speciesMap = new Map(db.species.map((s) => [s.id, s]));
  const targetSig = computeReactionSignature(candidateParticipants, speciesMap, reversibility);

  for (const rxn of db.reactions) {
    const rxnParts = db.participants.filter((p) => p.reaction_id === rxn.id);
    const sig = computeReactionSignature(rxnParts, speciesMap, rxn.reaction_reversibility);
    if (sig === targetSig) return rxn;
  }
  return null;
}

export function createAmbiguityRecordIfNeeded(
  query: string,
  source: ExternalSourceKey,
  candidates: DisambiguationCandidate[]
): AmbiguousMatchRecord | null {
  if (candidates.length <= 1) return null;
  return {
    ambiguity_id: `amb_${source}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    query,
    source,
    created_at: new Date().toISOString(),
    resolved: false,
    candidates,
    note: `Source "${source}" returned ${candidates.length} distinct candidates for "${query}". Disambiguation is required rather than silently merging or picking one.`,
  };
}

export function mergeDataSource(db: ReactionChamberDatabase, source: DataSource): DataSource {
  const existing = db.data_sources.find((s) => s.source_id === source.source_id);
  if (existing) return existing;
  db.data_sources.push(source);
  return source;
}

export function findReusableChemLabPreset(nameOrFormula: string): MoleculeData | null {
  return findVerifiedPreset(nameOrFormula);
}
