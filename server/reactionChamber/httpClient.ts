import type { ExternalSourceKey } from '../../src/chemistry/reactionChamber/types.ts';

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'pubchem.ncbi.nlm.nih.gov',
  'www.ebi.ac.uk',
  'www.rhea-db.org',
  'client.open-reaction-database.org',
  'raw.githubusercontent.com',
  'webbook.nist.gov',
]);

interface CacheEntry {
  expiresAt: number;
  status: number;
  text: string;
}

const RESPONSE_CACHE = new Map<string, CacheEntry>();
const LAST_REQUEST_BY_SOURCE = new Map<ExternalSourceKey, number>();

const MIN_INTERVAL_MS: Record<ExternalSourceKey, number> = {
  pubchem: 350, // Respect NCBI PubChem max 5 req/sec policy
  chebi: 250,
  rhea: 300,
  ord: 300,
  nist: 400,
  local_preset: 0,
  curriculum: 0,
};

function assertAllowlistedUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error(`Blocked non-HTTPS external request: ${parsed.protocol}`);
  }
  if (!ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Blocked unallowlisted external host: ${parsed.hostname}`);
  }
  return parsed;
}

async function throttleSource(source: ExternalSourceKey): Promise<void> {
  const minGap = MIN_INTERVAL_MS[source] ?? 250;
  if (minGap <= 0) return;
  const now = Date.now();
  const last = LAST_REQUEST_BY_SOURCE.get(source) ?? 0;
  const waitMs = last + minGap - now;
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }
  LAST_REQUEST_BY_SOURCE.set(source, Date.now());
}

export interface AdapterFetchResult {
  ok: boolean;
  status: number;
  text: string;
  cached: boolean;
  durationMs: number;
  error?: string;
}

export async function fetchExternalWithPolicy(
  source: ExternalSourceKey,
  url: string,
  options?: {
    accept?: string;
    timeoutMs?: number;
    maxRetries?: number;
    cacheTtlMs?: number;
  }
): Promise<AdapterFetchResult> {
  const start = Date.now();
  const safeUrl = assertAllowlistedUrl(url).toString();
  const cacheTtlMs = options?.cacheTtlMs ?? 15 * 60 * 1000;
  const timeoutMs = options?.timeoutMs ?? 8000;
  const maxRetries = options?.maxRetries ?? 2;

  const cached = RESPONSE_CACHE.get(safeUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ok: cached.status >= 200 && cached.status < 300,
      status: cached.status,
      text: cached.text,
      cached: true,
      durationMs: Date.now() - start,
    };
  }

  let lastStatus = 0;
  let lastError = '';

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    await throttleSource(source);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);

    try {
      const res = await fetch(safeUrl, {
        method: 'GET',
        signal: ctrl.signal,
        headers: {
          Accept: options?.accept ?? 'application/json, text/plain, */*',
          'User-Agent': 'ScienceLabPlatform-ChemLab-P1/1.0 (Educational Scientific Knowledge Engine)',
        },
      });
      lastStatus = res.status;
      const text = await res.text();

      if (res.status >= 200 && res.status < 300) {
        const now = Date.now();
        if (RESPONSE_CACHE.size >= 400) {
          for (const [k, v] of RESPONSE_CACHE.entries()) {
            if (v.expiresAt <= now) RESPONSE_CACHE.delete(k);
          }
          while (RESPONSE_CACHE.size >= 400) {
            const oldestKey = RESPONSE_CACHE.keys().next().value;
            if (!oldestKey) break;
            RESPONSE_CACHE.delete(oldestKey);
          }
        }
        RESPONSE_CACHE.set(safeUrl, {
          expiresAt: now + cacheTtlMs,
          status: res.status,
          text,
        });
        return {
          ok: true,
          status: res.status,
          text,
          cached: false,
          durationMs: Date.now() - start,
        };
      }

      // Do not retry 404 / 400
      if (res.status === 400 || res.status === 404) {
        return {
          ok: false,
          status: res.status,
          text,
          cached: false,
          durationMs: Date.now() - start,
          error: `HTTP ${res.status} from ${source}`,
        };
      }

      lastError = `HTTP ${res.status} from ${source}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }

    if (attempt < maxRetries) {
      const backoffMs = 450 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }

  return {
    ok: false,
    status: lastStatus,
    text: '',
    cached: false,
    durationMs: Date.now() - start,
    error: lastError || `Failed to reach ${source}`,
  };
}
