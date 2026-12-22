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

export interface ClientUniProtFeatureItem {
  type: string;
  description: string;
  start: number;
  end: number;
  evidenceCode?: string;
  alternativeSequence?: string;
  originalSequence?: string;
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
  ecNumbers?: string[];
  subcellularLocations?: string[];
  pdbRefs: Array<{ pdbId: string; method?: string; resolution?: string; chains?: string }>;
  alphafoldId?: string;
  domains: Array<{ type: string; description: string; start: number; end: number }>;
  ptmFeatures?: ClientUniProtFeatureItem[];
  functionalSites?: ClientUniProtFeatureItem[];
  variantFeatures?: ClientUniProtFeatureItem[];
  interproRefs?: Array<{ id: string; name: string; type?: string }>;
  retrievedAt: string;
  isCachedFallback: boolean;
  cacheAgeSeconds?: number;
}

export interface ClientInterProEntry {
  accession: string;
  name: string;
  type: string;
  sourceDatabase: string;
  fragments: Array<{ start: number; end: number }>;
  goTerms: Array<{ id: string; name: string; category: string }>;
}

export interface ClientInterProResponse {
  uniprotAccession: string;
  entries: ClientInterProEntry[];
  retrievedAt: string;
  isCachedFallback: boolean;
  cacheAgeSeconds?: number;
}

const BUNDLED_PDB_IDS = new Set([
  '1MBN', '2HHB', '1LYZ', '1BKV', '1J4N', '3I40', '1KX5',
  '1QQW', '1HNY', '1DP0', '1CA2', '1BMF', '5F9N', '4PO2', '2CG9', '1PCQ',
]);

// Bounded LRU caches prevent retaining unlimited parsed 6 MB+ protein structures in browser RAM
const MAX_RECORD_CACHE = 6;
const MAX_META_CACHE = 30;

function lruGet<K, V>(cache: Map<K, V>, key: K): V | undefined {
  const val = cache.get(key);
  if (val === undefined) return undefined;
  cache.delete(key);
  cache.set(key, val);
  return val;
}

function lruSet<K, V>(cache: Map<K, V>, key: K, val: V, maxEntries: number): void {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, val);
  while (cache.size > maxEntries) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

const recordCache = new Map<string, ProteinRecord>();
const uniprotCache = new Map<string, ClientUniProtSummary>();
const interproCache = new Map<string, ClientInterProResponse>();
const assemblyCache = new WeakMap<ProteinRecord, ProteinRecord>();

const inFlightRecords = new Map<string, Promise<ProteinRecord>>();
const inFlightUniProt = new Map<string, Promise<ClientUniProtSummary>>();
const inFlightInterPro = new Map<string, Promise<ClientInterProResponse>>();

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

/**
 * Lets a caller cancel awaiting a shared in-flight request without aborting
 * other concurrent consumers awaiting the same underlying promise.
 */
function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(createAbortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

export function clearProteinDataCaches(): void {
  recordCache.clear();
  uniprotCache.clear();
  interproCache.clear();
  inFlightRecords.clear();
  inFlightUniProt.clear();
  inFlightInterPro.clear();
}

export function getProteinCacheStats(): {
  records: number;
  maxRecords: number;
  uniprot: number;
  interpro: number;
  maxMeta: number;
  inFlightRecords: number;
} {
  return {
    records: recordCache.size,
    maxRecords: MAX_RECORD_CACHE,
    uniprot: uniprotCache.size,
    interpro: interproCache.size,
    maxMeta: MAX_META_CACHE,
    inFlightRecords: inFlightRecords.size,
  };
}

export function applyAssemblyViewMode(baseRecord: ProteinRecord, mode: AssemblyViewMode): ProteinRecord {
  if (mode === 'asymmetric_unit') return baseRecord;
  const cached = assemblyCache.get(baseRecord);
  if (cached) return cached;
  const expanded = buildAssemblyProteinRecord(baseRecord, 0);
  assemblyCache.set(baseRecord, expanded);
  return expanded;
}

export async function loadBundledOrRemoteRcsb(
  pdbId: string,
  opts: ParseStructureOptions = {},
  signal?: AbortSignal
): Promise<ProteinRecord> {
  if (signal?.aborted) throw createAbortError();
  const upper = pdbId.trim().toUpperCase();
  const cacheKey = `rcsb:${upper}:${opts.proteinId || ''}`;
  const existing = lruGet(recordCache, cacheKey);
  if (existing) return existing;

  const existingInFlight = inFlightRecords.get(cacheKey);
  if (existingInFlight) {
    return raceWithAbort(existingInFlight, signal);
  }

  const job = (async (): Promise<ProteinRecord> => {
    // Prefer bundled verified snapshot when available for instant hydration,
    // while still supporting live /api/bio/protein/rcsb/:pdbId for any PDB ID.
    if (BUNDLED_PDB_IDS.has(upper)) {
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
            lruSet(recordCache, cacheKey, parsed, MAX_RECORD_CACHE);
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

    lruSet(recordCache, cacheKey, parsed, MAX_RECORD_CACHE);
    return parsed;
  })();

  inFlightRecords.set(cacheKey, job);
  try {
    return await raceWithAbort(job, signal);
  } finally {
    if (inFlightRecords.get(cacheKey) === job) {
      inFlightRecords.delete(cacheKey);
    }
  }
}

export async function loadAlphaFoldStructure(
  uniprotAccession: string,
  opts: ParseStructureOptions = {},
  signal?: AbortSignal
): Promise<ProteinRecord> {
  if (signal?.aborted) throw createAbortError();
  const acc = uniprotAccession.trim().toUpperCase();
  const cacheKey = `af:${acc}`;
  const existing = lruGet(recordCache, cacheKey);
  if (existing) return existing;

  const existingInFlight = inFlightRecords.get(cacheKey);
  if (existingInFlight) {
    return raceWithAbort(existingInFlight, signal);
  }

  const job = (async (): Promise<ProteinRecord> => {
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
    lruSet(recordCache, cacheKey, parsed, MAX_RECORD_CACHE);
    return parsed;
  })();

  inFlightRecords.set(cacheKey, job);
  try {
    return await raceWithAbort(job, signal);
  } finally {
    if (inFlightRecords.get(cacheKey) === job) {
      inFlightRecords.delete(cacheKey);
    }
  }
}

export async function fetchUniProtSummary(
  uniprotAccession: string,
  signal?: AbortSignal
): Promise<ClientUniProtSummary> {
  if (signal?.aborted) throw createAbortError();
  const acc = uniprotAccession.trim().toUpperCase();
  const cached = lruGet(uniprotCache, acc);
  if (cached) return cached;

  const existingInFlight = inFlightUniProt.get(acc);
  if (existingInFlight) {
    return raceWithAbort(existingInFlight, signal);
  }

  const job = (async (): Promise<ClientUniProtSummary> => {
    const res = await fetch(`/api/bio/protein/uniprot/${encodeURIComponent(acc)}`);
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Could not fetch UniProt entry ${acc}`);
    }
    const data = (await res.json()) as ClientUniProtSummary;
    lruSet(uniprotCache, acc, data, MAX_META_CACHE);
    return data;
  })();

  inFlightUniProt.set(acc, job);
  try {
    return await raceWithAbort(job, signal);
  } finally {
    if (inFlightUniProt.get(acc) === job) {
      inFlightUniProt.delete(acc);
    }
  }
}

export async function fetchInterProSummary(
  uniprotAccession: string,
  signal?: AbortSignal
): Promise<ClientInterProResponse> {
  if (signal?.aborted) throw createAbortError();
  const acc = uniprotAccession.trim().toUpperCase();
  const cached = lruGet(interproCache, acc);
  if (cached) return cached;

  const existingInFlight = inFlightInterPro.get(acc);
  if (existingInFlight) {
    return raceWithAbort(existingInFlight, signal);
  }

  const job = (async (): Promise<ClientInterProResponse> => {
    const res = await fetch(`/api/bio/protein/interpro/${encodeURIComponent(acc)}`);
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Could not fetch InterPro classifications for ${acc}`);
    }
    const data = (await res.json()) as ClientInterProResponse;
    lruSet(interproCache, acc, data, MAX_META_CACHE);
    return data;
  })();

  inFlightInterPro.set(acc, job);
  try {
    return await raceWithAbort(job, signal);
  } finally {
    if (inFlightInterPro.get(acc) === job) {
      inFlightInterPro.delete(acc);
    }
  }
}

export async function searchProteinsCatalogRemote(
  query: string,
  signal?: AbortSignal
): Promise<ClientProteinSearchHit[]> {
  if (!query.trim()) return [];
  if (signal?.aborted) return [];
  const res = await fetch(`/api/bio/protein/search?q=${encodeURIComponent(query.trim())}`, {
    signal,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { items?: ClientProteinSearchHit[] };
  return Array.isArray(data.items) ? data.items : [];
}
