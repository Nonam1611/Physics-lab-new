import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type DeploymentEnvironment = 'production' | 'preview' | 'development' | 'test';

export type StorageMode = 'local_filesystem' | 'ephemeral_tmp' | 'memory_only';

export interface EnvVarDescriptor {
  name: string;
  required: boolean;
  category: 'session_secret' | 'auth_passcode' | 'app_url' | 'runtime';
  module: string;
  configured: boolean;
  valid: boolean;
  minLength?: number;
  note?: string;
}

export interface SecretStatus {
  configured: boolean;
  strong: boolean;
  source: 'env' | 'ephemeral_random';
  minLength: number;
  warning?: string;
}

const warnedKeys = new Set<string>();
const ephemeralSecretFlags = new Map<string, SecretStatus>();
let lastWriteFailure: { at: string; code: string } | null = null;
let storageModeCache: StorageMode | null = null;

function warnOnce(key: string, message: string): void {
  if (warnedKeys.has(key)) return;
  warnedKeys.add(key);
  console.warn(`[runtime-config] ${message}`);
}

export function isServerlessRuntime(): boolean {
  return (
    process.env.VERCEL === '1' ||
    Boolean(process.env.VERCEL_ENV) ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) ||
    Boolean(process.env.LAMBDA_TASK_ROOT)
  );
}

export function getDeploymentEnvironment(): DeploymentEnvironment {
  if (process.env.NODE_ENV === 'test') return 'test';
  if (process.env.VERCEL_ENV === 'production') return 'production';
  if (process.env.VERCEL_ENV === 'preview') return 'preview';
  if (process.env.NODE_ENV === 'production') return 'production';
  return 'development';
}

export function isProductionStrictMode(): boolean {
  return (
    process.env.VERCEL_ENV === 'production' ||
    process.env.REQUIRE_DURABLE_SECRETS === 'true'
  );
}

export function resolveAppBaseUrl(): string {
  const explicit = (process.env.APP_URL || '').trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }
  const vercelProd = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
  if (process.env.VERCEL_ENV === 'production' && vercelProd) {
    const normalized = vercelProd.startsWith('http') ? vercelProd : `https://${vercelProd}`;
    return normalized.replace(/\/+$/, '');
  }
  const vercelUrl = (process.env.VERCEL_URL || '').trim();
  if (vercelUrl) {
    const normalized = vercelUrl.startsWith('http') ? vercelUrl : `https://${vercelUrl}`;
    return normalized.replace(/\/+$/, '');
  }
  const port = Number(process.env.PORT || 3000);
  return `http://localhost:${Number.isFinite(port) && port > 0 ? port : 3000}`;
}

export function getAppBaseUrlSource(): 'APP_URL' | 'VERCEL_PROJECT_PRODUCTION_URL' | 'VERCEL_URL' | 'localhost_default' {
  if ((process.env.APP_URL || '').trim()) return 'APP_URL';
  if (process.env.VERCEL_ENV === 'production' && (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim()) {
    return 'VERCEL_PROJECT_PRODUCTION_URL';
  }
  if ((process.env.VERCEL_URL || '').trim()) return 'VERCEL_URL';
  return 'localhost_default';
}

export function isAllowedApiOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;

    const appOrigin = new URL(resolveAppBaseUrl()).origin;
    if (parsed.origin === appOrigin) return true;

    const vercelUrl = (process.env.VERCEL_URL || '').trim();
    if (vercelUrl) {
      const candidate = new URL(vercelUrl.startsWith('http') ? vercelUrl : `https://${vercelUrl}`);
      if (parsed.origin === candidate.origin) return true;
    }

    const vercelProd = (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim();
    if (vercelProd) {
      const candidate = new URL(vercelProd.startsWith('http') ? vercelProd : `https://${vercelProd}`);
      if (parsed.origin === candidate.origin) return true;
    }

    if (
      !isProductionStrictMode() &&
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export function getReadOnlySeedDir(): string {
  return path.resolve(process.cwd(), 'data');
}

export function resolveStorageDir(subdir = ''): string {
  if (isServerlessRuntime()) {
    const base = path.join(os.tmpdir(), 'physics-lab-data');
    storageModeCache = safeEnsureDir(base) ? 'ephemeral_tmp' : 'memory_only';
    return subdir ? path.join(base, subdir) : base;
  }
  const localBase = path.resolve(process.cwd(), 'data');
  if (safeEnsureDir(localBase)) {
    storageModeCache = 'local_filesystem';
    return subdir ? path.join(localBase, subdir) : localBase;
  }
  const tmpFallback = path.join(os.tmpdir(), 'physics-lab-data');
  storageModeCache = safeEnsureDir(tmpFallback) ? 'ephemeral_tmp' : 'memory_only';
  return subdir ? path.join(tmpFallback, subdir) : tmpFallback;
}

export function getStorageMode(): StorageMode {
  if (storageModeCache) return storageModeCache;
  resolveStorageDir();
  return storageModeCache ?? 'memory_only';
}

export function safeEnsureDir(dir: string): boolean {
  try {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code || 'MKDIR_FAILED';
    lastWriteFailure = { at: new Date().toISOString(), code };
    warnOnce(`mkdir:${code}`, `Writable storage directory unavailable (${code}); continuing in degraded/memory mode.`);
    return false;
  }
}

export function safeWriteJsonAtomic(
  filePath: string,
  data: unknown,
  options?: { pretty?: boolean; mode?: number }
): { ok: boolean; errorCode?: string } {
  const dir = path.dirname(filePath);
  if (!safeEnsureDir(dir)) {
    return { ok: false, errorCode: lastWriteFailure?.code || 'DIR_UNAVAILABLE' };
  }
  const tmp = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  try {
    const payload = options?.pretty === false ? JSON.stringify(data) : JSON.stringify(data, null, 2);
    writeFileSync(tmp, payload, { encoding: 'utf8', mode: options?.mode ?? 0o600 });
    renameSync(tmp, filePath);
    return { ok: true };
  } catch (err) {
    try {
      if (existsSync(tmp)) unlinkSync(tmp);
    } catch {
      // ignore cleanup failure
    }
    const code = (err as NodeJS.ErrnoException)?.code || 'WRITE_FAILED';
    lastWriteFailure = { at: new Date().toISOString(), code };
    warnOnce(`write:${code}`, `Unable to persist state file (${code}); operating with in-memory state.`);
    return { ok: false, errorCode: code };
  }
}

/**
 * Validates an outbound external URL strictly against HTTPS + an explicit hostname allowlist.
 * Rejects embedded credentials and non-HTTPS schemes.
 */
export function assertAllowedHttpsUrl(rawUrl: string, allowedHosts: ReadonlySet<string>): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error(`Blocked non-HTTPS external request: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('Blocked external URL with embedded credentials.');
  }
  if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Blocked unallowlisted external host: ${parsed.hostname}`);
  }
  return parsed;
}

/**
 * Reads a fetch Response body up to maxBytes to prevent unbounded memory growth.
 */
export async function readResponseTextWithLimit(res: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(res.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    try {
      await res.body?.cancel();
    } catch {
      // ignore
    }
    throw new Error(`External response exceeds ${maxBytes} byte limit.`);
  }
  if (!res.body) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error(`External response exceeds ${maxBytes} byte limit.`);
    }
    return text;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      throw new Error(`External response exceeds ${maxBytes} byte limit.`);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).toString('utf8');
}

/**
 * Executes an outbound fetch with manual redirect handling so every redirect hop
 * is re-validated against allowedHosts and HTTPS, plus a hard response byte cap.
 */
export async function fetchWithAllowlist(
  rawUrl: string,
  allowedHosts: ReadonlySet<string>,
  init: RequestInit,
  maxBytes: number,
  maxRedirects = 3
): Promise<{ res: Response; text: string; finalUrl: string }> {
  let currentUrl = assertAllowedHttpsUrl(rawUrl, allowedHosts).toString();
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === maxRedirects) {
        throw new Error(`External redirect blocked or exceeded limit (HTTP ${res.status}).`);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = assertAllowedHttpsUrl(nextUrl, allowedHosts).toString();
      continue;
    }
    const text = await readResponseTextWithLimit(res, maxBytes);
    return { res, text, finalUrl: currentUrl };
  }
  throw new Error('External redirect limit exceeded.');
}

/**
 * Resolves a session/token signing key from environment variables.
 * - Never falls back to hardcoded literal strings.
 * - Rejects weak env secrets (< 16 bytes) and records readiness status.
 * - Uses strong randomBytes(32) in memory when unset so local previews stay usable
 *   while exposing non-durable status via /api/health.
 */
export function resolveSigningKey(
  envNames: string[],
  subsystemLabel: string,
  minLength = 16,
  recommendedLength = 32
): { key: Buffer; status: SecretStatus } {
  for (const name of envNames) {
    const raw = process.env[name];
    if (typeof raw === 'string' && raw.length >= minLength) {
      const strong = raw.length >= recommendedLength;
      const status: SecretStatus = {
        configured: true,
        strong,
        source: 'env',
        minLength,
        warning: strong
          ? undefined
          : `${name} is shorter than recommended ${recommendedLength} characters.`,
      };
      if (!strong) {
        warnOnce(
          `weak_secret:${name}`,
          `${name} is configured but shorter than ${recommendedLength} characters.`
        );
      }
      ephemeralSecretFlags.set(subsystemLabel, status);
      return { key: Buffer.from(raw, 'utf8'), status };
    }
    if (typeof raw === 'string' && raw.trim().length > 0) {
      warnOnce(
        `short_secret:${name}`,
        `${name} is too short (<${minLength} chars) and was ignored; set a 32+ char random secret.`
      );
    }
  }

  const status: SecretStatus = {
    configured: false,
    strong: false,
    source: 'ephemeral_random',
    minLength,
    warning: isServerlessRuntime() || isProductionStrictMode()
      ? `${envNames[0]} is unset; sessions signed with ephemeral key will not persist across restarts or serverless instances.`
      : undefined,
  };
  if (isServerlessRuntime() || isProductionStrictMode()) {
    warnOnce(
      `missing_secret:${subsystemLabel}`,
      `${subsystemLabel}: ${envNames.join(' / ')} not configured. Configure a 32+ char secret in environment variables for stable production sessions.`
    );
  }
  ephemeralSecretFlags.set(subsystemLabel, status);
  return { key: randomBytes(32), status };
}

export function getEnvAuditInventory(): EnvVarDescriptor[] {
  const checkLen = (name: string, minLen: number) => {
    const raw = process.env[name];
    const configured = typeof raw === 'string' && raw.trim().length > 0;
    const valid = configured && raw.trim().length >= minLen;
    return { configured, valid };
  };

  const alphaCode = checkLen('ALPHA_ADMIN_CODE', 6);
  const alphaPass = checkLen('ALPHA_ADMIN_PASSCODE', 6);
  const alphaSecret = checkLen('ALPHA_SESSION_SECRET', 16);
  const chemSecret = checkLen('CHEM_AUTHORING_SESSION_SECRET', 16);
  const chemEd = checkLen('CHEM_EDITOR_PASSCODE', 6);
  const chemRev = checkLen('CHEM_REVIEWER_PASSCODE', 6);
  const chemAdm = checkLen('CHEM_ADMIN_PASSCODE', 6);
  const mcpPass = checkLen('MCP_ADMIN_PASSCODE', 6);
  const mcpSecret = checkLen('MCP_OAUTH_SIGNING_SECRET', 16);
  const appUrlRaw = (process.env.APP_URL || '').trim();
  const appUrlValid = (() => {
    if (!appUrlRaw) return false;
    try {
      const u = new URL(appUrlRaw);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  })();

  return [
    {
      name: 'APP_URL',
      required: isProductionStrictMode(),
      category: 'app_url',
      module: 'server/mcp/oauthServer.ts, server/runtimeConfig.ts',
      configured: Boolean(appUrlRaw),
      valid: appUrlValid,
      note: appUrlRaw ? undefined : `Using fallback source: ${getAppBaseUrlSource()}`,
    },
    {
      name: 'ALPHA_SESSION_SECRET',
      required: isProductionStrictMode(),
      category: 'session_secret',
      module: 'server/alphaAuth.ts, server/reactionChamber/authoringAuth.ts',
      ...alphaSecret,
      minLength: 16,
    },
    {
      name: 'ALPHA_ADMIN_CODE',
      required: false,
      category: 'auth_passcode',
      module: 'server/alphaAuth.ts',
      ...alphaCode,
      minLength: 6,
      note: 'Optional; falls back to ALPHA_ADMIN_PASSCODE or first-run setup claim.',
    },
    {
      name: 'ALPHA_ADMIN_PASSCODE',
      required: false,
      category: 'auth_passcode',
      module: 'server/alphaAuth.ts',
      ...alphaPass,
      minLength: 6,
    },
    {
      name: 'CHEM_AUTHORING_SESSION_SECRET',
      required: isProductionStrictMode(),
      category: 'session_secret',
      module: 'server/reactionChamber/authoringAuth.ts',
      ...chemSecret,
      minLength: 16,
      note: 'Falls back to ALPHA_SESSION_SECRET when unset.',
    },
    {
      name: 'CHEM_EDITOR_PASSCODE',
      required: false,
      category: 'auth_passcode',
      module: 'server/reactionChamber/authoringAuth.ts',
      ...chemEd,
      minLength: 6,
    },
    {
      name: 'CHEM_REVIEWER_PASSCODE',
      required: false,
      category: 'auth_passcode',
      module: 'server/reactionChamber/authoringAuth.ts',
      ...chemRev,
      minLength: 6,
    },
    {
      name: 'CHEM_ADMIN_PASSCODE',
      required: false,
      category: 'auth_passcode',
      module: 'server/reactionChamber/authoringAuth.ts',
      ...chemAdm,
      minLength: 6,
    },
    {
      name: 'MCP_OAUTH_SIGNING_SECRET',
      required: isProductionStrictMode(),
      category: 'session_secret',
      module: 'server/mcp/oauthServer.ts',
      ...mcpSecret,
      minLength: 16,
    },
    {
      name: 'MCP_ADMIN_PASSCODE',
      required: false,
      category: 'auth_passcode',
      module: 'server/mcp/oauthServer.ts',
      ...mcpPass,
      minLength: 6,
    },
  ];
}

export function getHealthConfigurationReport() {
  const storageMode = getStorageMode();
  const durableStorage = storageMode === 'local_filesystem' && !isServerlessRuntime();
  const secretEntries = Object.fromEntries(
    Array.from(ephemeralSecretFlags.entries()).map(([k, v]) => [
      k,
      {
        configured: v.configured,
        strong: v.strong,
        source: v.source,
      },
    ])
  );
  const missingProductionSecrets = Array.from(ephemeralSecretFlags.entries())
    .filter(([, v]) => !v.configured)
    .map(([k]) => k);

  return {
    deploymentEnvironment: getDeploymentEnvironment(),
    serverless: isServerlessRuntime(),
    storage: {
      mode: storageMode,
      durable: durableStorage,
      lastWriteErrorCode: lastWriteFailure?.code ?? null,
    },
    appUrlSource: getAppBaseUrlSource(),
    secrets: secretEntries,
    configurationWarnings: [
      ...(!durableStorage
        ? ['Mutable file storage is ephemeral in serverless mode; connect a persistent database for multi-instance durability.']
        : []),
      ...(isServerlessRuntime() && missingProductionSecrets.length > 0
        ? [`Signing secrets unset for: ${missingProductionSecrets.join(', ')}.`]
        : []),
    ],
  };
}
