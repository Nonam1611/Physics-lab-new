import {
  IUPAC_GOLD_BOOK_CURATED_TERMS,
  SCIENTIFIC_REFERENCES_REGISTRY,
  type IupacTermEntry,
} from '../../src/chemistry/interactionStudio/referencesRegistry.ts';
import type { ReferenceSourceType, ScientificReference } from '../../src/chemistry/interactionStudio/types.ts';
import { searchChebiAdapter } from '../reactionChamber/adapters/chebiAdapter.ts';
import { searchNistWebBookAdapter } from '../reactionChamber/adapters/nistAdapter.ts';
import { searchPubChemAdapter } from '../reactionChamber/adapters/pubchemAdapter.ts';

export interface UnifiedReferenceLookupResult {
  source: ReferenceSourceType;
  query: string;
  ok: boolean;
  cached: boolean;
  retrievedAt: string;
  integrationStatus: ScientificReference['integrationStatus'];
  attribution: string;
  license: string;
  items: Array<Record<string, unknown>>;
  warnings: string[];
  error?: string;
}

const IUPAC_CACHE = new Map<string, { expiresAt: number; result: UnifiedReferenceLookupResult }>();
const IUPAC_CACHE_TTL_MS = 30 * 60 * 1000;

export async function lookupIupacGoldBook(rawQuery: string): Promise<UnifiedReferenceLookupResult> {
  const query = rawQuery.trim();
  const refMeta = SCIENTIFIC_REFERENCES_REGISTRY.find((r) => r.id === 'ref_iupac_goldbook')!;

  if (!query || query.length > 80) {
    return {
      source: 'iupac',
      query,
      ok: false,
      cached: false,
      retrievedAt: new Date().toISOString(),
      integrationStatus: 'ACTIVE_CURATED',
      attribution: refMeta.attribution,
      license: refMeta.license,
      items: [],
      warnings: [],
      error: 'IUPAC terminology query must be 1–80 characters.',
    };
  }

  const cacheKey = query.toLowerCase();
  const cached = IUPAC_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.result, cached: true };
  }

  const qLower = query.toLowerCase();
  const matches: IupacTermEntry[] = IUPAC_GOLD_BOOK_CURATED_TERMS.filter(
    (entry) =>
      entry.term.toLowerCase().includes(qLower) ||
      entry.slug.toLowerCase().includes(qLower) ||
      entry.definition.toLowerCase().includes(qLower) ||
      entry.goldBookId.toLowerCase().includes(qLower)
  );

  const result: UnifiedReferenceLookupResult = {
    source: 'iupac',
    query,
    ok: matches.length > 0,
    cached: false,
    retrievedAt: new Date().toISOString(),
    integrationStatus: 'ACTIVE_CURATED',
    attribution: refMeta.attribution,
    license: refMeta.license,
    items: matches.map((m) => ({ ...m })),
    warnings:
      matches.length === 0
        ? [
            'No match in local curated IUPAC Gold Book term cache; live scraping of goldbook.iupac.org is intentionally omitted to avoid brittle HTML assumptions.',
          ]
        : [],
    error: matches.length === 0 ? `No curated IUPAC Gold Book entry matched "${query}".` : undefined,
  };

  IUPAC_CACHE.set(cacheKey, {
    expiresAt: Date.now() + IUPAC_CACHE_TTL_MS,
    result,
  });

  return result;
}

export async function lookupExternalScientificReference(
  source: ReferenceSourceType,
  query: string
): Promise<UnifiedReferenceLookupResult> {
  const now = new Date().toISOString();
  const refMeta =
    SCIENTIFIC_REFERENCES_REGISTRY.find((r) => r.sourceType === source) ??
    SCIENTIFIC_REFERENCES_REGISTRY[0];

  if (source === 'rdkit' || source === 'cantera' || source === 'openmm' || source === 'lammps') {
    return {
      source,
      query,
      ok: false,
      cached: false,
      retrievedAt: now,
      integrationStatus: 'UNAVAILABLE_IN_RUNTIME',
      attribution: refMeta.attribution,
      license: refMeta.license,
      items: [],
      warnings: [
        refMeta.notes ??
          `${source.toUpperCase()} is not installed in the current runtime environment.`,
      ],
      error: `${source.toUpperCase()} adapter is a documented P2–P5 boundary only and is unavailable in the current runtime.`,
    };
  }

  if (source === 'iupac') {
    return lookupIupacGoldBook(query);
  }

  if (source === 'pubchem') {
    const out = await searchPubChemAdapter(query);
    const items: Array<Record<string, unknown>> = out.selectedRecord
      ? [
          {
            name: out.selectedRecord.compound.canonical_name,
            formula: out.selectedRecord.compound.chemical_formula,
            molecularWeight: out.selectedRecord.compound.molecular_weight,
            smiles: out.selectedRecord.compound.identifiers.smiles,
            inchiKey: out.selectedRecord.compound.identifiers.inchikey,
            pubchemCid: out.selectedRecord.compound.identifiers.pubchem_cid,
            url: out.selectedRecord.dataSource.source_url,
          },
        ]
      : out.candidates.map((c) => ({ ...c }));

    return {
      source: 'pubchem',
      query,
      ok: !out.error && items.length > 0,
      cached: out.cached,
      retrievedAt: now,
      integrationStatus: 'ACTIVE_API_CACHED',
      attribution: refMeta.attribution,
      license: refMeta.license,
      items,
      warnings: [
        ...out.warnings,
        'External PubChem data is returned read-only for review and never silently overwrites curated P1 records.',
      ],
      error: out.error,
    };
  }

  if (source === 'chebi') {
    const out = await searchChebiAdapter(query);
    return {
      source: 'chebi',
      query,
      ok: !out.error && out.candidates.length > 0,
      cached: out.cached,
      retrievedAt: now,
      integrationStatus: 'ACTIVE_API_CACHED',
      attribution: refMeta.attribution,
      license: refMeta.license,
      items: out.candidates.map((c) => ({ ...c })),
      warnings: [
        ...out.warnings,
        'External ChEBI data is cached read-only and requires curator review before linking.',
      ],
      error: out.error,
    };
  }

  if (source === 'nist') {
    const out = await searchNistWebBookAdapter(query);
    return {
      source: 'nist',
      query,
      ok: !out.error && out.records.length > 0,
      cached: out.cached,
      retrievedAt: now,
      integrationStatus: 'ACTIVE_API_CACHED',
      attribution: refMeta.attribution,
      license: refMeta.license,
      items: out.records.map((r) => ({ ...r })),
      warnings: [
        ...out.warnings,
        'NIST Chemistry WebBook HTML parsing only exposes verifiable thermochemical fields and spectra links.',
      ],
      error: out.error,
    };
  }

  return {
    source,
    query,
    ok: false,
    cached: false,
    retrievedAt: now,
    integrationStatus: refMeta.integrationStatus,
    attribution: refMeta.attribution,
    license: refMeta.license,
    items: [],
    warnings: [],
    error: `Interactive lookup is not supported for static registry source "${source}".`,
  };
}

export function getReferenceIntegrationStatuses() {
  return SCIENTIFIC_REFERENCES_REGISTRY.map((ref) => ({
    id: ref.id,
    sourceType: ref.sourceType,
    title: ref.title,
    url: ref.url,
    license: ref.license,
    attribution: ref.attribution,
    integrationStatus: ref.integrationStatus,
    notes: ref.notes ?? '',
  }));
}
