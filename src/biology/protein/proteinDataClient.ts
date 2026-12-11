import {
  buildAssemblyProteinRecord,
  parseMmCifToProteinRecord,
  parsePdbToProteinRecord,
  type ParseStructureOptions,
} from './mmcifPdbParser';
import type { AssemblyViewMode, ProteinRecord } from './proteinTypes';

export interface ClientProteinSearchHit {
  source: 'RCSB PDB' | 'UniProt';
  id: string;
  title: string;
  organism?: string;
  method?: string;
  resolution?: number | null;
  pdbIds?: string[];
}

export interface ClientUniProtSummary {
  accession: string;
  entryId: string;
  proteinName: string;
  alternativeNames: string[];
  geneNames: string[];
  organism: string;
  sequence: string;
  sequenceLength: number;
  functionSummary: string;
  pdbRefs: Array<{ pdbId: string; method?: string; resolution?: string; chains?: string }>;
  alphafoldId?: string;
  domains: Array<{ type: string; description: string; start: number; end: number }>;
  retrievedAt: string;
  isCachedFallback: boolean;
  cacheAgeSeconds?: number;
}

const recordCache = new Map<string, ProteinRecord>();

export function applyAssemblyViewMode(baseRecord: ProteinRecord, mode: AssemblyViewMode): ProteinRecord {
  if (mode === 'asymmetric_unit') return baseRecord;
  return buildAssemblyProteinRecord(baseRecord, 0);
}

export async function loadBundledOrRemoteRcsb(
  pdbId: string,
  opts: ParseStructureOptions = {}
): Promise<ProteinRecord> {
  const upper = pdbId.trim().toUpperCase();
  const cacheKey = `rcsb:${upper}:${opts.proteinId || ''}`;
  const existing = recordCache.get(cacheKey);
  if (existing) return existing;

  // Prefer bundled verified snapshot when available for instant zero-latency hydration,
  // while still supporting live /api/bio/protein/rcsb/:pdbId for any PDB ID.
  const bundledIds = new Set(['1MBN', '2HHB', '1LYZ', '1BKV', '1J4N', '3I40', '1KX5']);
  if (bundledIds.has(upper)) {
    try {
      const localRes = await fetch(`/proteins/${upper}.cif`);
      if (localRes.ok) {
        const cifText = await localRes.text();
        if (cifText.includes('_atom_site.')) {
          const parsed = parseMmCifToProteinRecord(cifText, {
            ...opts,
            pdbId: upper,
            dataSource: 'RCSB PDB',
            isCachedFallback: false,
          });
          recordCache.set(cacheKey, parsed);
          return parsed;
        }
      }
    } catch {
      // Fall through to live backend adapter
    }
  }

  const res = await fetch(`/api/bio/protein/rcsb/${encodeURIComponent(upper)}`);
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Could not load PDB structure ${upper}`);
  }
  const payload = (await res.json()) as {
    pdbId: string;
    format: 'cif' | 'pdb';
    coordinateText: string;
    entryMeta?: { title?: string; method?: string; resolution?: number | null };
    retrievedAt: string;
    isCachedFallback: boolean;
    cacheAgeSeconds?: number;
  };

  const parsed =
    payload.format === 'pdb'
      ? parsePdbToProteinRecord(payload.coordinateText, {
          ...opts,
          pdbId: upper,
          nameEn: opts.nameEn || payload.entryMeta?.title,
          nameVi: opts.nameVi || payload.entryMeta?.title,
          retrievedAt: payload.retrievedAt,
          isCachedFallback: payload.isCachedFallback,
          cacheAgeSeconds: payload.cacheAgeSeconds,
        })
      : parseMmCifToProteinRecord(payload.coordinateText, {
          ...opts,
          pdbId: upper,
          nameEn: opts.nameEn || payload.entryMeta?.title,
          nameVi: opts.nameVi || payload.entryMeta?.title,
          retrievedAt: payload.retrievedAt,
          isCachedFallback: payload.isCachedFallback,
          cacheAgeSeconds: payload.cacheAgeSeconds,
        });

  recordCache.set(cacheKey, parsed);
  return parsed;
}

export async function loadAlphaFoldStructure(
  uniprotAccession: string,
  opts: ParseStructureOptions = {}
): Promise<ProteinRecord> {
  const acc = uniprotAccession.trim().toUpperCase();
  const cacheKey = `af:${acc}`;
  const existing = recordCache.get(cacheKey);
  if (existing) return existing;

  const res = await fetch(`/api/bio/protein/alphafold/${encodeURIComponent(acc)}`);
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `No AlphaFold DB prediction available for ${acc}`);
  }
  const payload = (await res.json()) as {
    uniprotAccession: string;
    modelEntityId: string;
    modelVersion: string;
    organism: string;
    gene?: string;
    uniprotDescription?: string;
    meanPlddt: number | null;
    cifText: string;
    paeMatrixSample: number[][] | null;
    retrievedAt: string;
    isCachedFallback: boolean;
    cacheAgeSeconds?: number;
  };

  const parsed = parseMmCifToProteinRecord(payload.cifText, {
    ...opts,
    proteinId: `af_${acc.toLowerCase()}`,
    nameEn: opts.nameEn || payload.uniprotDescription || `AlphaFold Model ${acc}`,
    nameVi: opts.nameVi || payload.uniprotDescription || `Mô hình dự đoán AlphaFold ${acc}`,
    organism: opts.organism || payload.organism,
    geneId: opts.geneId || payload.gene,
    uniprotAccession: acc,
    structureModelId: payload.modelEntityId,
    dataSource: 'AlphaFold DB',
    forcePredicted: true,
    paeMatrixSample: payload.paeMatrixSample,
    retrievedAt: payload.retrievedAt,
    isCachedFallback: payload.isCachedFallback,
    cacheAgeSeconds: payload.cacheAgeSeconds,
  });

  if (payload.meanPlddt !== null && parsed.provenance.meanPLDDT === null) {
    parsed.provenance.meanPLDDT = payload.meanPlddt;
  }
  recordCache.set(cacheKey, parsed);
  return parsed;
}

export async function fetchUniProtSummary(uniprotAccession: string): Promise<ClientUniProtSummary> {
  const acc = uniprotAccession.trim().toUpperCase();
  const res = await fetch(`/api/bio/protein/uniprot/${encodeURIComponent(acc)}`);
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Could not fetch UniProt entry ${acc}`);
  }
  return (await res.json()) as ClientUniProtSummary;
}

export async function searchProteinsCatalogRemote(query: string): Promise<ClientProteinSearchHit[]> {
  if (!query.trim()) return [];
  const res = await fetch(`/api/bio/protein/search?q=${encodeURIComponent(query.trim())}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { items?: ClientProteinSearchHit[] };
  return Array.isArray(data.items) ? data.items : [];
}
