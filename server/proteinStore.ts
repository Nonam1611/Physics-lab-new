import { existsSync, readFileSync, statSync } from 'fs';
import path from 'path';
import {
  fetchWithAllowlist,
  resolveStorageDir,
  safeEnsureDir,
  safeWriteJsonAtomic,
} from './runtimeConfig.ts';

const MAX_PROTEIN_RESPONSE_BYTES = 16 * 1024 * 1024;
const MAX_PROTEIN_SEARCH_BYTES = 2 * 1024 * 1024;

const getProteinCacheDir = () => resolveStorageDir('protein-cache');
const PUBLIC_PROTEINS_DIR = path.resolve(process.cwd(), 'public', 'proteins');

const FETCH_HEADERS = {
  'User-Agent': 'BiologyLab-ProteinExplorer/1.0 (educational-visualization)',
  Accept: 'application/json, text/plain, */*',
};

function writeCacheAtomic(filePath: string, payload: unknown): void {
  safeEnsureDir(path.dirname(filePath));
  safeWriteJsonAtomic(filePath, payload, { pretty: false, mode: 0o600 });
}

function readCacheWithAge<T>(filePath: string): { data: T; retrievedAt: string; cacheAgeSeconds: number } | null {
  try {
    if (!existsSync(filePath)) return null;
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as { retrievedAt?: string; data?: T };
    if (!parsed || parsed.data === undefined) return null;
    const mtimeMs = statSync(filePath).mtimeMs;
    const retrievedAt = parsed.retrievedAt || new Date(mtimeMs).toISOString();
    const ageSec = Math.max(0, Math.round((Date.now() - new Date(retrievedAt).getTime()) / 1000));
    return { data: parsed.data, retrievedAt, cacheAgeSeconds: ageSec };
  } catch {
    return null;
  }
}

const ALLOWED_PROTEIN_HOSTS = new Set([
  'data.rcsb.org',
  'files.rcsb.org',
  'search.rcsb.org',
  'alphafold.ebi.ac.uk',
  'rest.uniprot.org',
  'www.ebi.ac.uk',
]);

// Outbound URLs are validated on every hop via fetchWithAllowlist(..., ALLOWED_PROTEIN_HOSTS)

function resolveConfinedPath(baseDir: string, fileName: string): string {
  const resolved = path.resolve(baseDir, fileName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid confined cache path.');
  }
  return resolved;
}

async function fetchText(url: string, timeoutMs = 10000): Promise<{ ok: boolean; status: number; text: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const { res, text } = await fetchWithAllowlist(
      url,
      ALLOWED_PROTEIN_HOSTS,
      { signal: ctrl.signal, headers: FETCH_HEADERS },
      MAX_PROTEIN_RESPONSE_BYTES
    );
    return { ok: res.ok, status: res.status, text };
  } catch {
    return { ok: false, status: 0, text: '' };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson<T>(url: string, timeoutMs = 9000): Promise<{ ok: boolean; status: number; data: T | null }> {
  const res = await fetchText(url, timeoutMs);
  if (!res.ok || !res.text) return { ok: false, status: res.status, data: null };
  try {
    return { ok: true, status: res.status, data: JSON.parse(res.text) as T };
  } catch {
    return { ok: false, status: res.status, data: null };
  }
}

export function sanitizePdbId(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(clean)) {
    throw new Error('PDB ID must be exactly 4 alphanumeric characters (e.g. 1MBN, 2HHB).');
  }
  return clean;
}

export function sanitizeUniProtAcc(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{4,16}$/.test(clean)) {
    throw new Error('UniProt accession format invalid (e.g. P02185, P01308).');
  }
  return clean;
}

export interface RcsbProteinResponse {
  pdbId: string;
  format: 'cif' | 'pdb';
  coordinateText: string;
  entryMeta: {
    title?: string;
    method?: string;
    resolution?: number | null;
    organism?: string;
    depositDate?: string;
  };
  retrievedAt: string;
  isCachedFallback: boolean;
  cacheAgeSeconds?: number;
}

export async function fetchRcsbProtein(rawPdbId: string): Promise<RcsbProteinResponse> {
  const pdbId = sanitizePdbId(rawPdbId);
  const cachePath = resolveConfinedPath(getProteinCacheDir(), `rcsb_${pdbId}.json`);

  // Check bundled static file first for zero-latency offline resilience if live fails
  const bundledCifPath = resolveConfinedPath(PUBLIC_PROTEINS_DIR, `${pdbId}.cif`);

  try {
    const [entryRes, cifRes] = await Promise.all([
      fetchJson<Record<string, unknown>>(`https://data.rcsb.org/rest/v1/core/entry/${pdbId}`),
      fetchText(`https://files.rcsb.org/download/${pdbId}.cif`, 12000),
    ]);

    if (cifRes.ok && cifRes.text.includes('_atom_site.')) {
      const structObj = (entryRes.data?.struct as { title?: string } | undefined) ?? {};
      const exptl = Array.isArray(entryRes.data?.exptl)
        ? (entryRes.data?.exptl as Array<{ method?: string }>)[0]
        : undefined;
      const info = (entryRes.data?.rcsb_entry_info as { resolution_combined?: number[] } | undefined) ?? {};
      const accessionInfo = (entryRes.data?.rcsb_accession_info as { deposit_date?: string } | undefined) ?? {};

      const payload: RcsbProteinResponse = {
        pdbId,
        format: 'cif',
        coordinateText: cifRes.text,
        entryMeta: {
          title: structObj.title,
          method: exptl?.method,
          resolution: Array.isArray(info.resolution_combined) ? info.resolution_combined[0] : null,
          depositDate: accessionInfo.deposit_date,
        },
        retrievedAt: new Date().toISOString(),
        isCachedFallback: false,
      };
      writeCacheAtomic(cachePath, { retrievedAt: payload.retrievedAt, data: payload });
      return payload;
    }
  } catch {
    // Fall through to cache/bundled fallback
  }

  const cached = readCacheWithAge<RcsbProteinResponse>(cachePath);
  if (cached) {
    return {
      ...cached.data,
      retrievedAt: cached.retrievedAt,
      isCachedFallback: true,
      cacheAgeSeconds: cached.cacheAgeSeconds,
    };
  }

  if (existsSync(bundledCifPath)) {
    const cifText = readFileSync(bundledCifPath, 'utf8');
    const mtimeIso = statSync(bundledCifPath).mtime.toISOString();
    const ageSec = Math.max(0, Math.round((Date.now() - statSync(bundledCifPath).mtimeMs) / 1000));
    return {
      pdbId,
      format: 'cif',
      coordinateText: cifText,
      entryMeta: {},
      retrievedAt: mtimeIso,
      isCachedFallback: true,
      cacheAgeSeconds: ageSec,
    };
  }

  throw new Error(`Unable to retrieve RCSB PDB structure ${pdbId} and no valid local cache exists.`);
}

export interface AlphaFoldProteinResponse {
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
}

function downsamplePaeMatrix(rawPae: number[][], targetDim = 24): number[][] {
  const n = rawPae.length;
  if (n === 0) return [];
  if (n <= targetDim) return rawPae.map((row) => row.map((v) => Number(v.toFixed(1))));
  const out: number[][] = [];
  const step = n / targetDim;
  for (let r = 0; r < targetDim; r++) {
    const rowArr: number[] = [];
    const sr = Math.min(n - 1, Math.floor(r * step));
    for (let c = 0; c < targetDim; c++) {
      const sc = Math.min(n - 1, Math.floor(c * step));
      rowArr.push(Number((rawPae[sr]?.[sc] ?? 0).toFixed(1)));
    }
    out.push(rowArr);
  }
  return out;
}

export async function fetchAlphaFoldProtein(rawAcc: string): Promise<AlphaFoldProteinResponse> {
  const acc = sanitizeUniProtAcc(rawAcc);
  const cachePath = resolveConfinedPath(getProteinCacheDir(), `af_${acc}.json`);

  try {
    const apiRes = await fetchJson<Array<Record<string, unknown>>>(
      `https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(acc)}`,
      10000
    );

    if (apiRes.ok && Array.isArray(apiRes.data) && apiRes.data.length > 0) {
      const entry = apiRes.data[0];
      const cifUrl = typeof entry.cifUrl === 'string' ? entry.cifUrl : '';
      const paeUrl = typeof entry.paeDocUrl === 'string' ? entry.paeDocUrl : '';
      if (cifUrl) {
        const [cifRes, paeRes] = await Promise.all([
          fetchText(cifUrl, 12000),
          paeUrl ? fetchJson<Array<{ predicted_aligned_error?: number[][] }>>(paeUrl, 8000) : Promise.resolve({ ok: false, status: 0, data: null }),
        ]);

        if (cifRes.ok && cifRes.text.includes('_atom_site.')) {
          const rawPae =
            paeRes.ok && Array.isArray(paeRes.data) && Array.isArray(paeRes.data[0]?.predicted_aligned_error)
              ? paeRes.data[0].predicted_aligned_error
              : null;
          const payload: AlphaFoldProteinResponse = {
            uniprotAccession: acc,
            modelEntityId: String(entry.modelEntityId || `AF-${acc}-F1`),
            modelVersion: `v${String(entry.latestVersion ?? '4')}`,
            organism: String(entry.organismScientificName || ''),
            gene: typeof entry.gene === 'string' ? entry.gene : undefined,
            uniprotDescription: typeof entry.uniprotDescription === 'string' ? entry.uniprotDescription : undefined,
            meanPlddt: typeof entry.globalMetricValue === 'number' ? entry.globalMetricValue : null,
            cifText: cifRes.text,
            paeMatrixSample: rawPae ? downsamplePaeMatrix(rawPae, 24) : null,
            retrievedAt: new Date().toISOString(),
            isCachedFallback: false,
          };
          writeCacheAtomic(cachePath, { retrievedAt: payload.retrievedAt, data: payload });
          return payload;
        }
      }
    }
  } catch {
    // Fall back to cache
  }

  const cached = readCacheWithAge<AlphaFoldProteinResponse>(cachePath);
  if (cached) {
    return {
      ...cached.data,
      retrievedAt: cached.retrievedAt,
      isCachedFallback: true,
      cacheAgeSeconds: cached.cacheAgeSeconds,
    };
  }

  throw new Error(`Unable to retrieve AlphaFold DB prediction for ${acc}.`);
}

export interface UniProtFeatureItem {
  type: string;
  description: string;
  start: number;
  end: number;
  evidenceCode?: string;
  alternativeSequence?: string;
  originalSequence?: string;
}

export interface UniProtSummaryResponse {
  accession: string;
  entryId: string;
  proteinName: string;
  alternativeNames: string[];
  geneNames: string[];
  organism: string;
  sequence: string;
  sequenceLength: number;
  functionSummary: string;
  ecNumbers: string[];
  subcellularLocations: string[];
  pdbRefs: Array<{ pdbId: string; method?: string; resolution?: string; chains?: string }>;
  alphafoldId?: string;
  domains: Array<{ type: string; description: string; start: number; end: number }>;
  ptmFeatures: UniProtFeatureItem[];
  functionalSites: UniProtFeatureItem[];
  variantFeatures: UniProtFeatureItem[];
  interproRefs: Array<{ id: string; name: string; type?: string }>;
  retrievedAt: string;
  isCachedFallback: boolean;
  cacheAgeSeconds?: number;
}

export async function fetchUniProtEntry(rawAcc: string): Promise<UniProtSummaryResponse> {
  const acc = sanitizeUniProtAcc(rawAcc);
  const cachePath = resolveConfinedPath(getProteinCacheDir(), `uniprot_v2_${acc}.json`);

  try {
    const res = await fetchJson<Record<string, unknown>>(
      `https://rest.uniprot.org/uniprotkb/${encodeURIComponent(acc)}.json`,
      9000
    );

    if (res.ok && res.data) {
      const d = res.data;
      const protDesc = d.proteinDescription as {
        recommendedName?: {
          fullName?: { value?: string };
          ecNumbers?: Array<{ value?: string }>;
        };
        alternativeNames?: Array<{ fullName?: { value?: string } }>;
      } | undefined;
      const genes = Array.isArray(d.genes)
        ? (d.genes as Array<{ geneName?: { value?: string } }>).map((g) => g.geneName?.value).filter((x): x is string => Boolean(x))
        : [];
      const org = (d.organism as { scientificName?: string } | undefined)?.scientificName || '';
      const seqObj = (d.sequence as { value?: string; length?: number } | undefined) ?? {};
      const comments = Array.isArray(d.comments)
        ? (d.comments as Array<{
            commentType?: string;
            texts?: Array<{ value?: string }>;
            subcellularLocations?: Array<{ location?: { value?: string } }>;
          }>)
        : [];
      const funcText =
        comments.find((c) => c.commentType === 'FUNCTION')?.texts?.[0]?.value || '';

      const subcellularLocations: string[] = [];
      for (const c of comments) {
        if (c.commentType === 'SUBCELLULAR LOCATION' && Array.isArray(c.subcellularLocations)) {
          for (const sl of c.subcellularLocations) {
            const val = sl.location?.value;
            if (val && !subcellularLocations.includes(val)) subcellularLocations.push(val);
          }
        }
      }

      const ecNumbers = (protDesc?.recommendedName?.ecNumbers ?? [])
        .map((e) => e.value)
        .filter((x): x is string => Boolean(x));

      const xrefs = Array.isArray(d.uniProtKBCrossReferences)
        ? (d.uniProtKBCrossReferences as Array<{
            database?: string;
            id?: string;
            properties?: Array<{ key?: string; value?: string }>;
          }>)
        : [];

      const pdbRefs = xrefs
        .filter((x) => x.database === 'PDB' && x.id)
        .slice(0, 12)
        .map((x) => ({
          pdbId: x.id as string,
          method: x.properties?.find((p) => p.key === 'Method')?.value,
          resolution: x.properties?.find((p) => p.key === 'Resolution')?.value,
          chains: x.properties?.find((p) => p.key === 'Chains')?.value,
        }));

      const interproRefs = xrefs
        .filter((x) => x.database === 'InterPro' && x.id)
        .slice(0, 20)
        .map((x) => ({
          id: x.id as string,
          name: x.properties?.find((p) => p.key === 'EntryName')?.value || (x.id as string),
        }));

      const afRef = xrefs.find((x) => x.database === 'AlphaFoldDB')?.id;

      const features = Array.isArray(d.features)
        ? (d.features as Array<{
            type?: string;
            description?: string;
            location?: { start?: { value?: number }; end?: { value?: number } };
            evidences?: Array<{ evidenceCode?: string }>;
            alternativeSequence?: { originalSequence?: string; alternativeSequences?: string[] };
          }>)
        : [];

      const mapFeature = (f: (typeof features)[number]): UniProtFeatureItem => ({
        type: f.type || 'Site',
        description: f.description || f.type || '',
        start: Number(f.location?.start?.value) || 0,
        end: Number(f.location?.end?.value) || Number(f.location?.start?.value) || 0,
        evidenceCode: f.evidences?.[0]?.evidenceCode,
        originalSequence: f.alternativeSequence?.originalSequence,
        alternativeSequence: f.alternativeSequence?.alternativeSequences?.[0],
      });

      const domains = features
        .filter((f) => f.type === 'Domain' || f.type === 'Region' || f.type === 'Topological domain' || f.type === 'Motif' || f.type === 'Repeat')
        .map((f) => ({
          type: f.type || 'Domain',
          description: f.description || f.type || 'Domain',
          start: Number(f.location?.start?.value) || 0,
          end: Number(f.location?.end?.value) || 0,
        }))
        .filter((dom) => dom.start > 0 && dom.end >= dom.start)
        .slice(0, 24);

      const ptmTypes = new Set([
        'Modified residue',
        'Glycosylation',
        'Lipidation',
        'Cross-link',
        'Disulfide bond',
        'Propeptide',
        'Signal peptide',
        'Chain',
        'Transit peptide',
      ]);
      const ptmFeatures = features
        .filter((f) => f.type && ptmTypes.has(f.type))
        .map(mapFeature)
        .filter((x) => x.start > 0)
        .slice(0, 40);

      const siteTypes = new Set(['Active site', 'Binding site', 'Site', 'Metal binding', 'Transmembrane']);
      const functionalSites = features
        .filter((f) => f.type && siteTypes.has(f.type))
        .map(mapFeature)
        .filter((x) => x.start > 0)
        .slice(0, 32);

      const variantFeatures = features
        .filter((f) => f.type === 'Natural variant' || f.type === 'Mutagenesis')
        .map(mapFeature)
        .filter((x) => x.start > 0)
        .slice(0, 32);

      const payload: UniProtSummaryResponse = {
        accession: acc,
        entryId: String(d.uniProtkbId || acc),
        proteinName: protDesc?.recommendedName?.fullName?.value || acc,
        alternativeNames: (protDesc?.alternativeNames ?? [])
          .map((a) => a.fullName?.value)
          .filter((x): x is string => Boolean(x))
          .slice(0, 5),
        geneNames: genes,
        organism: org,
        sequence: seqObj.value || '',
        sequenceLength: seqObj.length || (seqObj.value?.length ?? 0),
        functionSummary: funcText,
        ecNumbers,
        subcellularLocations,
        pdbRefs,
        alphafoldId: afRef,
        domains,
        ptmFeatures,
        functionalSites,
        variantFeatures,
        interproRefs,
        retrievedAt: new Date().toISOString(),
        isCachedFallback: false,
      };
      writeCacheAtomic(cachePath, { retrievedAt: payload.retrievedAt, data: payload });
      return payload;
    }
  } catch {
    // Fall back to cache
  }

  const cached = readCacheWithAge<UniProtSummaryResponse>(cachePath);
  if (cached) {
    return {
      ...cached.data,
      retrievedAt: cached.retrievedAt,
      isCachedFallback: true,
      cacheAgeSeconds: cached.cacheAgeSeconds,
    };
  }

  throw new Error(`Unable to fetch UniProt record ${acc}.`);
}

export interface InterProEntryItem {
  accession: string;
  name: string;
  type: 'family' | 'homologous_superfamily' | 'domain' | 'repeat' | 'conserved_site' | 'active_site' | 'binding_site' | string;
  sourceDatabase: string;
  fragments: Array<{ start: number; end: number }>;
  goTerms: Array<{ id: string; name: string; category: string }>;
}

export interface InterProProteinResponse {
  uniprotAccession: string;
  entries: InterProEntryItem[];
  retrievedAt: string;
  isCachedFallback: boolean;
  cacheAgeSeconds?: number;
}

export async function fetchInterProEntries(rawAcc: string): Promise<InterProProteinResponse> {
  const acc = sanitizeUniProtAcc(rawAcc);
  const cachePath = resolveConfinedPath(getProteinCacheDir(), `interpro_${acc}.json`);

  try {
    const res = await fetchJson<{
      results?: Array<{
        metadata?: {
          accession?: string;
          name?: string;
          type?: string;
          source_database?: string;
          go_terms?: Array<{ identifier?: string; name?: string; category?: { name?: string } }>;
        };
        proteins?: Array<{
          entry_protein_locations?: Array<{
            fragments?: Array<{ start?: number; end?: number }>;
          }>;
        }>;
      }>;
    }>(`https://www.ebi.ac.uk/interpro/api/entry/interpro/protein/uniprot/${encodeURIComponent(acc)}/`, 9000);

    if (res.ok && Array.isArray(res.data?.results)) {
      const entries: InterProEntryItem[] = res.data.results.map((r) => {
        const meta = r.metadata ?? {};
        const frags: Array<{ start: number; end: number }> = [];
        for (const p of r.proteins ?? []) {
          for (const loc of p.entry_protein_locations ?? []) {
            for (const f of loc.fragments ?? []) {
              if (typeof f.start === 'number' && typeof f.end === 'number') {
                frags.push({ start: f.start, end: f.end });
              }
            }
          }
        }
        return {
          accession: String(meta.accession || ''),
          name: String(meta.name || meta.accession || ''),
          type: String(meta.type || 'domain'),
          sourceDatabase: String(meta.source_database || 'interpro'),
          fragments: frags,
          goTerms: (meta.go_terms ?? [])
            .map((g) => ({
              id: String(g.identifier || ''),
              name: String(g.name || ''),
              category: String(g.category?.name || ''),
            }))
            .filter((g) => g.id && g.name)
            .slice(0, 6),
        };
      });

      const payload: InterProProteinResponse = {
        uniprotAccession: acc,
        entries,
        retrievedAt: new Date().toISOString(),
        isCachedFallback: false,
      };
      writeCacheAtomic(cachePath, { retrievedAt: payload.retrievedAt, data: payload });
      return payload;
    }
  } catch {
    // Fall back to cache
  }

  const cached = readCacheWithAge<InterProProteinResponse>(cachePath);
  if (cached) {
    return {
      ...cached.data,
      retrievedAt: cached.retrievedAt,
      isCachedFallback: true,
      cacheAgeSeconds: cached.cacheAgeSeconds,
    };
  }

  throw new Error(`Unable to fetch InterPro classifications for ${acc}.`);
}

export interface ProteinSearchHit {
  source: 'RCSB PDB' | 'UniProt';
  id: string;
  title: string;
  organism?: string;
  method?: string;
  resolution?: number | null;
  pdbIds?: string[];
}

export async function searchProteinsExternal(rawQuery: string): Promise<ProteinSearchHit[]> {
  const q = rawQuery.trim().slice(0, 100);
  if (!q) return [];
  const hits: ProteinSearchHit[] = [];

  // Direct PDB ID shortcut
  if (/^[A-Za-z0-9]{4}$/.test(q)) {
    const pdbId = q.toUpperCase();
    const r = await fetchJson<Record<string, unknown>>(`https://data.rcsb.org/rest/v1/core/entry/${pdbId}`, 6000);
    if (r.ok && r.data) {
      const title = (r.data.struct as { title?: string } | undefined)?.title || pdbId;
      const exptl = Array.isArray(r.data.exptl) ? (r.data.exptl as Array<{ method?: string }>)[0]?.method : undefined;
      const res = (r.data.rcsb_entry_info as { resolution_combined?: number[] } | undefined)?.resolution_combined?.[0] ?? null;
      hits.push({ source: 'RCSB PDB', id: pdbId, title, method: exptl, resolution: res });
    }
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7500);
  try {
    const [rcsbRes, uniRes] = await Promise.allSettled([
      fetchWithAllowlist(
        'https://search.rcsb.org/rcsbsearch/v2/query',
        ALLOWED_PROTEIN_HOSTS,
        {
          method: 'POST',
          signal: ctrl.signal,
          headers: { ...FETCH_HEADERS, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: {
              type: 'terminal',
              service: 'full_text',
              parameters: { value: q },
            },
            return_type: 'entry',
            request_options: { paginate: { start: 0, rows: 5 } },
          }),
        },
        MAX_PROTEIN_SEARCH_BYTES
      ).then(({ res, text }) => {
        if (!res.ok) return null;
        try {
          return JSON.parse(text) as { result_set?: Array<{ identifier?: string }> };
        } catch {
          return null;
        }
      }),
      fetchJson<{ results?: Array<Record<string, unknown>> }>(
        `https://rest.uniprot.org/uniprotkb/search?query=${encodeURIComponent(q)}&format=json&size=5&fields=accession,id,protein_name,organism_name,xref_pdb`,
        7500
      ),
    ]);

    if (rcsbRes.status === 'fulfilled' && rcsbRes.value && Array.isArray(rcsbRes.value.result_set)) {
      const ids = (rcsbRes.value.result_set as Array<{ identifier?: string }>)
        .map((x) => x.identifier)
        .filter((x): x is string => typeof x === 'string' && /^[A-Z0-9]{4}$/.test(x))
        .slice(0, 4);

      const metas = await Promise.all(
        ids.map((id) => fetchJson<Record<string, unknown>>(`https://data.rcsb.org/rest/v1/core/entry/${id}`, 5000))
      );
      metas.forEach((m, idx) => {
        const id = ids[idx];
        if (hits.some((h) => h.id === id)) return;
        const title = (m.data?.struct as { title?: string } | undefined)?.title || `PDB ${id}`;
        const exptl = Array.isArray(m.data?.exptl)
          ? (m.data?.exptl as Array<{ method?: string }>)[0]?.method
          : undefined;
        const res =
          (m.data?.rcsb_entry_info as { resolution_combined?: number[] } | undefined)?.resolution_combined?.[0] ?? null;
        hits.push({ source: 'RCSB PDB', id, title, method: exptl, resolution: res });
      });
    }

    if (uniRes.status === 'fulfilled' && uniRes.value.ok && Array.isArray(uniRes.value.data?.results)) {
      for (const item of uniRes.value.data.results) {
        const acc = String(item.primaryAccession || '');
        if (!acc) continue;
        const pname =
          (item.proteinDescription as { recommendedName?: { fullName?: { value?: string } } } | undefined)
            ?.recommendedName?.fullName?.value || String(item.uniProtkbId || acc);
        const org = (item.organism as { scientificName?: string } | undefined)?.scientificName;
        const xrefs = Array.isArray(item.uniProtKBCrossReferences)
          ? (item.uniProtKBCrossReferences as Array<{ database?: string; id?: string }>)
              .filter((x) => x.database === 'PDB' && x.id)
              .map((x) => x.id as string)
              .slice(0, 5)
          : [];
        hits.push({ source: 'UniProt', id: acc, title: pname, organism: org, pdbIds: xrefs });
      }
    }
  } finally {
    clearTimeout(timer);
  }

  return hits;
}
