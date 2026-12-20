import { createHash, createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';

export const MCP_SCOPES = [
  'mcp:read',
  'mcp:ui',
  'mcp:simulate',
  'mcp:experiment',
  'offline_access',
] as const;

export type McpScope = (typeof MCP_SCOPES)[number];

export const SCOPE_DESCRIPTIONS: Record<McpScope, { vi: string; en: string }> = {
  'mcp:read': {
    vi: 'Đọc danh mục mô phỏng, sơ đồ trang, dữ liệu khoa học và nhật ký kiểm thử MCP.',
    en: 'Read simulation catalogs, site map, scientific datasets, and MCP audit logs.',
  },
  'mcp:ui': {
    vi: 'Đọc giao diện trang web đang mở (tiêu đề, route, thông số hiển thị và nút bấm an toàn).',
    en: 'Read the active web page UI state (route, headings, readouts, and safe controls).',
  },
  'mcp:simulate': {
    vi: 'Chạy tính toán mô phỏng Vật lý (142 mô hình), Hóa học 3D, Chuẩn độ pH và Sinh học.',
    en: 'Execute Physics (142 models), 3D Chemistry, pH Titration, and Biology simulations.',
  },
  'mcp:experiment': {
    vi: 'Điều hướng trang web, thao tác UI an toàn qua Live UI Bridge và chạy bộ kiểm thử thử nghiệm.',
    en: 'Navigate pages, dispatch allowlisted UI actions via Live UI Bridge, and run validation tests.',
  },
  offline_access: {
    vi: 'Duy trì kết nối lâu dài qua refresh token xoay vòng (tự động thu hồi nếu phát hiện dùng lại).',
    en: 'Maintain long-lived access via rotating refresh tokens (with reuse detection).',
  },
};

export interface OAuthClientRecord {
  client_id: string;
  client_secret_salt?: string;
  client_secret_hash?: string;
  client_name: string;
  redirect_uris: string[];
  token_endpoint_auth_method: 'none' | 'client_secret_post' | 'client_secret_basic';
  grant_types: string[];
  response_types: string[];
  scope: string;
  created_at: string;
}

interface AuthCodeRecord {
  code_hash: string;
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  code_challenge_method: 'S256';
  scope: McpScope[];
  resource: string;
  sub: string;
  expires_at: number;
}

interface RefreshTokenRecord {
  token_hash: string;
  family_id: string;
  client_id: string;
  scope: string[];
  resource: string;
  sub: string;
  used: boolean;
  revoked: boolean;
  created_at: string;
  expires_at: number;
}

interface AccessTokenClaims {
  iss: string;
  aud: string;
  sub: string;
  client_id: string;
  scope: string;
  jti: string;
  iat: number;
  exp: number;
  typ: 'mcp_access';
}

interface OwnerSessionClaims {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
  typ: 'mcp_owner';
}

export interface McpAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  clientId?: string;
  action: string;
  target: string;
  outcome: 'success' | 'denied' | 'error';
  detail: string;
}

interface PersistedMcpOAuthState {
  ownerCred?: {
    salt: string;
    hash: string;
    label: string;
    createdAt: string;
  };
  clients: Record<string, OAuthClientRecord>;
  refreshTokens: Record<string, RefreshTokenRecord>;
  revokedJtis: Record<string, number>;
  audit: McpAuditEntry[];
}

const MAX_CLIENTS = 200;
const MAX_AUTH_CODES = 500;
const MAX_REFRESH_TOKENS = 1000;
const MAX_AUDIT = 250;
const AUTH_CODE_TTL_MS = 5 * 60 * 1000;
const ACCESS_TOKEN_TTL_SEC = 3600;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CSRF_TTL_MS = 15 * 60 * 1000;
const MAX_CSRF_TOKENS = 500;

export function getAppBaseUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getMcpResourceUrl(): string {
  return `${getAppBaseUrl()}/mcp`;
}

export function isAllowedMcpOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  try {
    const parsed = new URL(originHeader);
    const appOrigin = new URL(getAppBaseUrl()).origin;
    if (parsed.origin === appOrigin) return true;
    const allowedHosts = new Set([
      'chatgpt.com',
      'chat.openai.com',
      'platform.openai.com',
    ]);
    return parsed.protocol === 'https:' && allowedHosts.has(parsed.hostname);
  } catch {
    return false;
  }
}

export function isValidRedirectUri(uri: string): boolean {
  if (!uri || uri.length > 500) return false;
  try {
    const parsed = new URL(uri);
    if (parsed.hash) return false;
    if (parsed.protocol === 'https:') {
      const host = parsed.hostname.toLowerCase();
      // Reject literal loopback/link-local metadata over https
      if (host === '169.254.169.254' || host === '0.0.0.0') return false;
      return true;
    }
    if (parsed.protocol === 'http:') {
      const host = parsed.hostname.toLowerCase();
      return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    }
    return false;
  } catch {
    return false;
  }
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function sha256Base64Url(value: string): string {
  return createHash('sha256').update(value, 'ascii').digest('base64url');
}

function safeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function sanitizeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeScopes(raw: string | undefined, fallbackAll = false): McpScope[] {
  const allowed = new Set<string>(MCP_SCOPES);
  const tokens = (raw ?? '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => allowed.has(s)) as McpScope[];
  if (tokens.length > 0) {
    return Array.from(new Set(tokens));
  }
  return fallbackAll ? [...MCP_SCOPES] : ['mcp:read', 'mcp:ui'];
}

export class McpOAuthManager {
  private storePath: string;
  private signingKey: Buffer;
  private state: PersistedMcpOAuthState;
  private authCodes = new Map<string, AuthCodeRecord>();
  private csrfTokens = new Map<string, { nonceHash: string; expiresAt: number }>();
  private rateBuckets = new Map<string, { count: number; resetAt: number }>();

  constructor(dataDir = path.resolve(process.cwd(), 'data')) {
    if (!existsSync(dataDir)) {
      mkdirSync(dataDir, { recursive: true });
    }
    this.storePath = path.join(dataDir, 'mcp-oauth.json');
    const envSecret = process.env['MCP_OAUTH_SIGNING_SECRET'];
    this.signingKey =
      envSecret && envSecret.length >= 16
        ? Buffer.from(envSecret, 'utf8')
        : randomBytes(32);
    this.state = this.loadState();
  }

  private loadState(): PersistedMcpOAuthState {
    if (!existsSync(this.storePath)) {
      return { clients: {}, refreshTokens: {}, revokedJtis: {}, audit: [] };
    }
    try {
      const parsed = JSON.parse(readFileSync(this.storePath, 'utf8')) as Partial<PersistedMcpOAuthState>;
      return {
        ownerCred: parsed.ownerCred,
        clients: parsed.clients && typeof parsed.clients === 'object' ? parsed.clients : {},
        refreshTokens:
          parsed.refreshTokens && typeof parsed.refreshTokens === 'object'
            ? parsed.refreshTokens
            : {},
        revokedJtis:
          parsed.revokedJtis && typeof parsed.revokedJtis === 'object' ? parsed.revokedJtis : {},
        audit: Array.isArray(parsed.audit) ? parsed.audit.slice(0, MAX_AUDIT) : [],
      };
    } catch {
      return { clients: {}, refreshTokens: {}, revokedJtis: {}, audit: [] };
    }
  }

  private persist(): void {
    const nowSec = Math.floor(Date.now() / 1000);
    for (const [jti, exp] of Object.entries(this.state.revokedJtis)) {
      if (exp <= nowSec) delete this.state.revokedJtis[jti];
    }
    const nowMs = Date.now();
    for (const [hash, rt] of Object.entries(this.state.refreshTokens)) {
      if (rt.expires_at <= nowMs || rt.revoked) {
        if (rt.expires_at <= nowMs) delete this.state.refreshTokens[hash];
      }
    }
    const tmp = `${this.storePath}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2), { encoding: 'utf8', mode: 0o600 });
    renameSync(tmp, this.storePath);
  }

  private getEnvPasscode(): string {
    const raw = process.env['MCP_ADMIN_PASSCODE'];
    return typeof raw === 'string' && raw.trim().length >= 6 ? raw.trim() : '';
  }

  isEnvManaged(): boolean {
    return this.getEnvPasscode().length >= 6;
  }

  isOwnerConfigured(): boolean {
    return this.isEnvManaged() || Boolean(this.state.ownerCred?.hash);
  }

  setupInitialOwner(passcode: string, label = 'mcp-owner'): { ok: boolean; error?: string } {
    if (this.isOwnerConfigured()) {
      return { ok: false, error: 'MCP owner passcode is already configured.' };
    }
    const clean = passcode.trim();
    if (clean.length < 8) {
      return { ok: false, error: 'Passcode must be at least 8 characters.' };
    }
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(clean, salt, 64).toString('hex');
    this.state.ownerCred = {
      salt,
      hash,
      label: label.trim().slice(0, 64) || 'mcp-owner',
      createdAt: new Date().toISOString(),
    };
    this.persist();
    this.appendAudit({
      actor: this.state.ownerCred.label,
      action: 'owner_setup',
      target: 'mcp-oauth',
      outcome: 'success',
      detail: 'Initial MCP OAuth owner credentials configured.',
    });
    return { ok: true };
  }

  verifyOwnerPasscode(candidate: string): boolean {
    if (!candidate || typeof candidate !== 'string') return false;
    const clean = candidate.trim();
    if (this.isEnvManaged()) {
      const target = this.getEnvPasscode();
      const a = createHmac('sha256', this.signingKey).update(clean).digest();
      const b = createHmac('sha256', this.signingKey).update(target).digest();
      return timingSafeEqual(a, b);
    }
    if (!this.state.ownerCred) return false;
    try {
      const derived = scryptSync(clean, this.state.ownerCred.salt, 64);
      const expected = Buffer.from(this.state.ownerCred.hash, 'hex');
      return derived.length === expected.length && timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  getOwnerLabel(): string {
    return this.state.ownerCred?.label || 'mcp-owner';
  }

  checkRateLimit(key: string, max = 12, windowMs = 15 * 60_000): boolean {
    const now = Date.now();
    const bucket = this.rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      if (this.rateBuckets.size >= 2000) {
        for (const [k, b] of this.rateBuckets.entries()) {
          if (now > b.resetAt) this.rateBuckets.delete(k);
        }
        while (this.rateBuckets.size >= 2000) {
          const oldest = this.rateBuckets.keys().next().value;
          if (!oldest) break;
          this.rateBuckets.delete(oldest);
        }
      }
      this.rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (bucket.count >= max) return false;
    bucket.count++;
    return true;
  }

  resetRateLimit(key: string): void {
    this.rateBuckets.delete(key);
  }

  private signPayload(payload: object): string {
    const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.signingKey).update(b64).digest('base64url');
    return `${b64}.${sig}`;
  }

  private verifySignedPayload<T extends { jti?: string; exp?: number; typ?: string }>(
    token: string | undefined,
    expectedTyp: string
  ): T | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [b64, sig] = parts;
    const expectedSig = createHmac('sha256', this.signingKey).update(b64).digest('base64url');
    if (!safeEqualStr(sig, expectedSig)) return null;
    try {
      const claims = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as T;
      if (claims.typ !== expectedTyp || !claims.jti || !claims.exp) return null;
      if (this.state.revokedJtis[claims.jti]) return null;
      if (Math.floor(Date.now() / 1000) >= claims.exp) return null;
      return claims;
    } catch {
      return null;
    }
  }

  issueOwnerSessionToken(actor?: string): { token: string; expiresAt: string } {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + 8 * 3600;
    const claims: OwnerSessionClaims = {
      sub: actor || this.getOwnerLabel(),
      jti: randomUUID(),
      iat: now,
      exp,
      typ: 'mcp_owner',
    };
    return {
      token: this.signPayload(claims),
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  verifyOwnerSessionToken(token: string | undefined): OwnerSessionClaims | null {
    return this.verifySignedPayload<OwnerSessionClaims>(token, 'mcp_owner');
  }

  extractBearer(req: Request): string | undefined {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return undefined;
    const val = auth.slice(7).trim();
    return val || undefined;
  }

  // RFC 8414 Authorization Server Metadata
  getAuthorizationServerMetadata() {
    const base = getAppBaseUrl();
    return {
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      revocation_endpoint: `${base}/oauth/revoke`,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
      code_challenge_methods_supported: ['S256'],
      scopes_supported: [...MCP_SCOPES],
      service_documentation: `${base}/#/mcp`,
      ui_locales_supported: ['vi', 'en'],
    };
  }

  // RFC 9728 Protected Resource Metadata
  getProtectedResourceMetadata() {
    const base = getAppBaseUrl();
    return {
      resource: getMcpResourceUrl(),
      authorization_servers: [base],
      scopes_supported: [...MCP_SCOPES],
      bearer_methods_supported: ['header'],
      resource_documentation: `${base}/#/mcp`,
    };
  }

  // RFC 7591 Dynamic Client Registration
  registerClient(body: Record<string, unknown>): {
    ok: boolean;
    status: number;
    data?: Record<string, unknown>;
    error?: string;
    error_description?: string;
  } {
    const rawRedirects = body['redirect_uris'];
    if (!Array.isArray(rawRedirects) || rawRedirects.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'invalid_redirect_uri',
        error_description: 'redirect_uris must be a non-empty array of valid URLs.',
      };
    }
    const redirectUris: string[] = [];
    for (const u of rawRedirects.slice(0, 10)) {
      if (typeof u !== 'string' || !isValidRedirectUri(u.trim())) {
        return {
          ok: false,
          status: 400,
          error: 'invalid_redirect_uri',
          error_description: 'Each redirect URI must use HTTPS (or http://localhost for local tools).',
        };
      }
      redirectUris.push(u.trim());
    }

    const clientName =
      typeof body['client_name'] === 'string' && body['client_name'].trim()
        ? body['client_name'].trim().slice(0, 120)
        : 'MCP OAuth Client';

    const authMethodRaw = body['token_endpoint_auth_method'];
    const tokenEndpointAuthMethod: OAuthClientRecord['token_endpoint_auth_method'] =
      authMethodRaw === 'client_secret_post' || authMethodRaw === 'client_secret_basic'
        ? authMethodRaw
        : 'none';

    const clientCount = Object.keys(this.state.clients).length;
    if (clientCount >= MAX_CLIENTS) {
      const oldestId = Object.keys(this.state.clients)[0];
      if (oldestId) delete this.state.clients[oldestId];
    }

    const clientId = `mcp_${randomBytes(12).toString('hex')}`;
    let clientSecretPlain: string | undefined;
    let clientSecretSalt: string | undefined;
    let clientSecretHash: string | undefined;

    if (tokenEndpointAuthMethod !== 'none') {
      clientSecretPlain = `mcs_${randomBytes(24).toString('base64url')}`;
      clientSecretSalt = randomBytes(16).toString('hex');
      clientSecretHash = scryptSync(clientSecretPlain, clientSecretSalt, 64).toString('hex');
    }

    const scopes = normalizeScopes(
      typeof body['scope'] === 'string' ? body['scope'] : undefined,
      true
    );

    const record: OAuthClientRecord = {
      client_id: clientId,
      client_secret_salt: clientSecretSalt,
      client_secret_hash: clientSecretHash,
      client_name: clientName,
      redirect_uris: redirectUris,
      token_endpoint_auth_method: tokenEndpointAuthMethod,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      scope: scopes.join(' '),
      created_at: new Date().toISOString(),
    };
    this.state.clients[clientId] = record;
    this.persist();

    this.appendAudit({
      actor: clientName,
      clientId,
      action: 'oauth_register_client',
      target: 'oauth/register',
      outcome: 'success',
      detail: `Registered OAuth 2.1 client (${tokenEndpointAuthMethod}) with ${redirectUris.length} redirect URI(s).`,
    });

    const response: Record<string, unknown> = {
      client_id: clientId,
      client_name: clientName,
      redirect_uris: redirectUris,
      token_endpoint_auth_method: tokenEndpointAuthMethod,
      grant_types: record.grant_types,
      response_types: record.response_types,
      scope: record.scope,
      client_id_issued_at: Math.floor(Date.now() / 1000),
    };
    if (clientSecretPlain) {
      response['client_secret'] = clientSecretPlain;
      response['client_secret_expires_at'] = 0;
    }
    return { ok: true, status: 201, data: response };
  }

  getClient(clientId: string | undefined): OAuthClientRecord | null {
    if (!clientId || typeof clientId !== 'string') return null;
    return this.state.clients[clientId] ?? null;
  }

  verifyClientCredentials(
    client: OAuthClientRecord,
    clientSecret: string | undefined
  ): boolean {
    if (client.token_endpoint_auth_method === 'none') {
      return true;
    }
    if (!clientSecret || !client.client_secret_salt || !client.client_secret_hash) {
      return false;
    }
    try {
      const derived = scryptSync(clientSecret, client.client_secret_salt, 64);
      const expected = Buffer.from(client.client_secret_hash, 'hex');
      return derived.length === expected.length && timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  createCsrfToken(): { token: string; nonce: string } {
    const now = Date.now();
    for (const [k, v] of this.csrfTokens.entries()) {
      if (v.expiresAt <= now) this.csrfTokens.delete(k);
    }
    while (this.csrfTokens.size >= MAX_CSRF_TOKENS) {
      const first = this.csrfTokens.keys().next().value;
      if (!first) break;
      this.csrfTokens.delete(first);
    }
    const token = randomBytes(24).toString('hex');
    const nonce = randomBytes(24).toString('hex');
    this.csrfTokens.set(token, { nonceHash: sha256Hex(nonce), expiresAt: now + CSRF_TTL_MS });
    return { token, nonce };
  }

  consumeCsrfToken(token: string | undefined, cookieNonce: string | undefined): boolean {
    if (!token || !cookieNonce) return false;
    const entry = this.csrfTokens.get(token);
    if (!entry) return false;
    this.csrfTokens.delete(token);
    if (entry.expiresAt <= Date.now()) return false;
    return safeEqualStr(entry.nonceHash, sha256Hex(cookieNonce));
  }

  issueAuthorizationCode(params: {
    client_id: string;
    redirect_uri: string;
    code_challenge: string;
    scope: McpScope[];
    resource?: string;
    sub?: string;
  }): string {
    const now = Date.now();
    for (const [k, v] of this.authCodes.entries()) {
      if (v.expires_at <= now) this.authCodes.delete(k);
    }
    while (this.authCodes.size >= MAX_AUTH_CODES) {
      const oldest = this.authCodes.keys().next().value;
      if (!oldest) break;
      this.authCodes.delete(oldest);
    }
    const code = randomBytes(32).toString('base64url');
    const codeHash = sha256Hex(code);
    this.authCodes.set(codeHash, {
      code_hash: codeHash,
      client_id: params.client_id,
      redirect_uri: params.redirect_uri,
      code_challenge: params.code_challenge,
      code_challenge_method: 'S256',
      scope: params.scope,
      resource: params.resource || getMcpResourceUrl(),
      sub: params.sub || this.getOwnerLabel(),
      expires_at: now + AUTH_CODE_TTL_MS,
    });
    return code;
  }

  exchangeAuthorizationCode(params: {
    code: string;
    client: OAuthClientRecord;
    redirect_uri: string;
    code_verifier: string;
  }): {
    ok: boolean;
    error?: string;
    error_description?: string;
    tokens?: {
      access_token: string;
      token_type: 'Bearer';
      expires_in: number;
      refresh_token?: string;
      scope: string;
    };
  } {
    const codeHash = sha256Hex(params.code);
    const record = this.authCodes.get(codeHash);
    if (!record) {
      return { ok: false, error: 'invalid_grant', error_description: 'Authorization code invalid or already used.' };
    }
    // Single-use code consumption
    this.authCodes.delete(codeHash);

    if (record.expires_at <= Date.now()) {
      return { ok: false, error: 'invalid_grant', error_description: 'Authorization code has expired.' };
    }
    if (record.client_id !== params.client.client_id) {
      return { ok: false, error: 'invalid_grant', error_description: 'Client mismatch.' };
    }
    if (record.redirect_uri !== params.redirect_uri) {
      return { ok: false, error: 'invalid_grant', error_description: 'redirect_uri mismatch.' };
    }
    if (!params.code_verifier || params.code_verifier.length < 43 || params.code_verifier.length > 128) {
      return { ok: false, error: 'invalid_grant', error_description: 'Invalid PKCE code_verifier.' };
    }
    const computedChallenge = sha256Base64Url(params.code_verifier);
    if (!safeEqualStr(computedChallenge, record.code_challenge)) {
      return { ok: false, error: 'invalid_grant', error_description: 'PKCE S256 verification failed.' };
    }

    const tokens = this.mintTokenPair({
      client_id: record.client_id,
      scope: record.scope,
      resource: record.resource,
      sub: record.sub,
      issueRefresh: record.scope.includes('offline_access'),
    });

    this.appendAudit({
      actor: record.sub,
      clientId: record.client_id,
      action: 'oauth_token_issued',
      target: 'oauth/token',
      outcome: 'success',
      detail: `Issued Bearer token with scopes: ${record.scope.join(' ')}`,
    });

    return { ok: true, tokens };
  }

  exchangeRefreshToken(params: {
    refresh_token: string;
    client: OAuthClientRecord;
  }): {
    ok: boolean;
    error?: string;
    error_description?: string;
    tokens?: {
      access_token: string;
      token_type: 'Bearer';
      expires_in: number;
      refresh_token?: string;
      scope: string;
    };
  } {
    const hash = sha256Hex(params.refresh_token);
    const entry = this.state.refreshTokens[hash];
    if (!entry) {
      return { ok: false, error: 'invalid_grant', error_description: 'Refresh token invalid.' };
    }
    if (entry.client_id !== params.client.client_id) {
      return { ok: false, error: 'invalid_grant', error_description: 'Client mismatch.' };
    }
    // Reuse detection: revoke entire token family immediately!
    if (entry.used || entry.revoked) {
      for (const rt of Object.values(this.state.refreshTokens)) {
        if (rt.family_id === entry.family_id) {
          rt.revoked = true;
        }
      }
      this.persist();
      this.appendAudit({
        actor: entry.sub,
        clientId: entry.client_id,
        action: 'oauth_refresh_reuse_detected',
        target: 'oauth/token',
        outcome: 'denied',
        detail: 'Revoked refresh token family after detecting token reuse.',
      });
      return { ok: false, error: 'invalid_grant', error_description: 'Refresh token has been revoked.' };
    }
    if (entry.expires_at <= Date.now()) {
      delete this.state.refreshTokens[hash];
      this.persist();
      return { ok: false, error: 'invalid_grant', error_description: 'Refresh token expired.' };
    }

    entry.used = true;
    const tokens = this.mintTokenPair({
      client_id: entry.client_id,
      scope: entry.scope as McpScope[],
      resource: entry.resource,
      sub: entry.sub,
      family_id: entry.family_id,
      issueRefresh: true,
    });
    this.persist();
    return { ok: true, tokens };
  }

  private mintTokenPair(params: {
    client_id: string;
    scope: McpScope[];
    resource: string;
    sub: string;
    family_id?: string;
    issueRefresh: boolean;
  }) {
    const now = Math.floor(Date.now() / 1000);
    const claims: AccessTokenClaims = {
      iss: getAppBaseUrl(),
      aud: params.resource || getMcpResourceUrl(),
      sub: params.sub,
      client_id: params.client_id,
      scope: params.scope.join(' '),
      jti: randomUUID(),
      iat: now,
      exp: now + ACCESS_TOKEN_TTL_SEC,
      typ: 'mcp_access',
    };
    const accessToken = this.signPayload(claims);

    let refreshToken: string | undefined;
    if (params.issueRefresh) {
      const rtKeys = Object.keys(this.state.refreshTokens);
      if (rtKeys.length >= MAX_REFRESH_TOKENS) {
        const oldest = rtKeys[0];
        if (oldest) delete this.state.refreshTokens[oldest];
      }
      refreshToken = `mcr_${randomBytes(32).toString('base64url')}`;
      const rtHash = sha256Hex(refreshToken);
      this.state.refreshTokens[rtHash] = {
        token_hash: rtHash,
        family_id: params.family_id || randomUUID(),
        client_id: params.client_id,
        scope: params.scope,
        resource: params.resource || getMcpResourceUrl(),
        sub: params.sub,
        used: false,
        revoked: false,
        created_at: new Date().toISOString(),
        expires_at: Date.now() + REFRESH_TOKEN_TTL_MS,
      };
      this.persist();
    }

    return {
      access_token: accessToken,
      token_type: 'Bearer' as const,
      expires_in: ACCESS_TOKEN_TTL_SEC,
      ...(refreshToken ? { refresh_token: refreshToken } : {}),
      scope: claims.scope,
    };
  }

  verifyAccessToken(token: string | undefined): {
    sub: string;
    client_id: string;
    scopes: McpScope[];
    jti: string;
    aud: string;
    exp: number;
  } | null {
    const claims = this.verifySignedPayload<AccessTokenClaims>(token, 'mcp_access');
    if (!claims) return null;
    if (claims.iss !== getAppBaseUrl()) return null;
    const expectedAud = getMcpResourceUrl();
    if (claims.aud !== expectedAud && claims.aud !== getAppBaseUrl()) return null;
    return {
      sub: claims.sub,
      client_id: claims.client_id,
      scopes: normalizeScopes(claims.scope, false),
      jti: claims.jti,
      aud: claims.aud,
      exp: claims.exp,
    };
  }

  revokeToken(token: string | undefined): boolean {
    if (!token) return false;
    const ownerClaims = this.verifyOwnerSessionToken(token);
    if (ownerClaims) {
      this.state.revokedJtis[ownerClaims.jti] = ownerClaims.exp;
      this.persist();
      return true;
    }
    const accessClaims = this.verifySignedPayload<AccessTokenClaims>(token, 'mcp_access');
    if (accessClaims) {
      this.state.revokedJtis[accessClaims.jti] = accessClaims.exp;
      this.persist();
      return true;
    }
    const rtHash = sha256Hex(token);
    const rt = this.state.refreshTokens[rtHash];
    if (rt) {
      for (const item of Object.values(this.state.refreshTokens)) {
        if (item.family_id === rt.family_id) item.revoked = true;
      }
      this.persist();
      return true;
    }
    return false;
  }

  revokeClient(clientId: string): boolean {
    if (!this.state.clients[clientId]) return false;
    delete this.state.clients[clientId];
    for (const rt of Object.values(this.state.refreshTokens)) {
      if (rt.client_id === clientId) rt.revoked = true;
    }
    this.persist();
    this.appendAudit({
      actor: this.getOwnerLabel(),
      clientId,
      action: 'oauth_revoke_client',
      target: clientId,
      outcome: 'success',
      detail: 'Deleted OAuth client and revoked its refresh tokens.',
    });
    return true;
  }

  listClientsSummary() {
    const activeRefreshByClient: Record<string, number> = {};
    const nowMs = Date.now();
    for (const rt of Object.values(this.state.refreshTokens)) {
      if (!rt.revoked && !rt.used && rt.expires_at > nowMs) {
        activeRefreshByClient[rt.client_id] = (activeRefreshByClient[rt.client_id] ?? 0) + 1;
      }
    }
    return Object.values(this.state.clients).map((c) => ({
      client_id: c.client_id,
      client_name: c.client_name,
      redirect_uris: c.redirect_uris,
      token_endpoint_auth_method: c.token_endpoint_auth_method,
      scope: c.scope,
      created_at: c.created_at,
      active_grants: activeRefreshByClient[c.client_id] ?? 0,
    }));
  }

  appendAudit(entry: Omit<McpAuditEntry, 'id' | 'timestamp'>): void {
    this.state.audit.unshift({
      id: `mcpa_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (this.state.audit.length > MAX_AUDIT) {
      this.state.audit = this.state.audit.slice(0, MAX_AUDIT);
    }
    this.persist();
  }

  getAuditLogs(limit = 80): McpAuditEntry[] {
    return this.state.audit.slice(0, Math.max(1, Math.min(200, limit)));
  }

  renderConsentHtml(params: {
    clientName: string;
    clientId: string;
    redirectUri: string;
    state: string;
    codeChallenge: string;
    codeChallengeMethod: string;
    resource: string;
    requestedScopes: McpScope[];
    csrfToken: string;
    needsInitialSetup: boolean;
    errorMessage?: string;
  }): string {
    const scopeCheckboxes = MCP_SCOPES.map((sc) => {
      const checked = params.requestedScopes.includes(sc) ? 'checked' : '';
      const desc = SCOPE_DESCRIPTIONS[sc];
      return `<label class="scope-item">
        <input type="checkbox" name="scopes" value="${sanitizeHtml(sc)}" ${checked} />
        <div>
          <div class="scope-name">${sanitizeHtml(sc)}</div>
          <div class="scope-desc">${sanitizeHtml(desc.vi)}</div>
        </div>
      </label>`;
    }).join('\n');

    const errorHtml = params.errorMessage
      ? `<div class="error-box" role="alert">${sanitizeHtml(params.errorMessage)}</div>`
      : '';

    const setupNotice = params.needsInitialSetup
      ? `<div class="info-box">Lần thiết lập đầu tiên: tạo mật khẩu chủ sở hữu (tối thiểu 8 ký tự) để bảo vệ quyền cấp phép OAuth 2.1 cho ChatGPT.</div>`
      : '';

    return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Ủy quyền OAuth 2.1 — MCP Server</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: #040814;
      color: #e2e8f0;
      font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
    }
    .card {
      width: 100%;
      max-width: 520px;
      background: #0a1224;
      border: 1px solid rgba(34, 211, 238, 0.28);
      border-radius: 16px;
      padding: 28px;
    }
    .badge {
      display: inline-block;
      font-family: ui-monospace, monospace;
      font-size: 11px;
      color: #67e8f9;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 8px;
    }
    h1 { margin: 0 0 8px; font-size: 22px; color: #f0f9ff; }
    .sub { margin: 0 0 18px; font-size: 13px; line-height: 1.5; color: #94a3b8; }
    .client { color: #22d3ee; font-weight: 600; }
    .scope-list { display: flex; flex-direction: column; gap: 10px; margin: 16px 0 20px; }
    .scope-item {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      background: #040814;
      border: 1px solid rgba(34, 211, 238, 0.16);
      border-radius: 10px;
      padding: 10px 12px;
      cursor: pointer;
    }
    .scope-item input { margin-top: 3px; accent-color: #22d3ee; }
    .scope-name { font-family: ui-monospace, monospace; font-size: 12px; color: #67e8f9; font-weight: 600; }
    .scope-desc { font-size: 12px; color: #cbd5e1; margin-top: 2px; line-height: 1.4; }
    label.field { display: block; margin-bottom: 16px; font-size: 12px; color: #cbd5e1; }
    input[type="password"], input[type="text"] {
      width: 100%;
      margin-top: 6px;
      height: 40px;
      padding: 0 12px;
      border-radius: 8px;
      border: 1px solid rgba(34, 211, 238, 0.3);
      background: #040814;
      color: #f8fafc;
      font-size: 14px;
    }
    .error-box {
      margin-bottom: 14px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid rgba(248, 113, 113, 0.45);
      background: rgba(127, 29, 29, 0.35);
      color: #fecaca;
      font-size: 12px;
    }
    .info-box {
      margin-bottom: 14px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid rgba(56, 189, 248, 0.35);
      background: rgba(12, 74, 110, 0.3);
      color: #bae6fd;
      font-size: 12px;
      line-height: 1.45;
    }
    .actions { display: flex; gap: 10px; }
    button {
      flex: 1;
      height: 42px;
      border-radius: 10px;
      border: 1px solid transparent;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-allow { background: #22d3ee; color: #040814; }
    .btn-allow:hover { background: #67e8f9; }
    .btn-deny { background: #040814; border-color: rgba(148, 163, 184, 0.3); color: #cbd5e1; }
    .meta { margin-top: 14px; font-family: ui-monospace, monospace; font-size: 11px; color: #64748b; word-break: break-all; }
  </style>
</head>
<body>
  <main class="card">
    <div class="badge">OAuth 2.1 · PKCE S256 · MCP</div>
    <h1>Ủy quyền kết nối AI</h1>
    <p class="sub">
      Ứng dụng <span class="client">${sanitizeHtml(params.clientName)}</span> yêu cầu quyền kết nối tới MCP Server của phòng thí nghiệm khoa học (Đọc giao diện, Chạy mô phỏng &amp; Thử nghiệm).
    </p>
    ${setupNotice}
    ${errorHtml}
    <form method="POST" action="/oauth/authorize">
      <input type="hidden" name="csrf_token" value="${sanitizeHtml(params.csrfToken)}" />
      <input type="hidden" name="client_id" value="${sanitizeHtml(params.clientId)}" />
      <input type="hidden" name="redirect_uri" value="${sanitizeHtml(params.redirectUri)}" />
      <input type="hidden" name="state" value="${sanitizeHtml(params.state)}" />
      <input type="hidden" name="code_challenge" value="${sanitizeHtml(params.codeChallenge)}" />
      <input type="hidden" name="code_challenge_method" value="${sanitizeHtml(params.codeChallengeMethod)}" />
      <input type="hidden" name="resource" value="${sanitizeHtml(params.resource)}" />

      <div class="scope-list">
        ${scopeCheckboxes}
      </div>

      <label class="field">
        ${params.needsInitialSetup ? 'Tạo mật khẩu chủ sở hữu MCP (≥ 8 ký tự)' : 'Mật khẩu chủ sở hữu MCP để xác nhận'}
        <input type="password" name="passcode" required minlength="${params.needsInitialSetup ? '8' : '1'}" autocomplete="current-password" />
      </label>

      <div class="actions">
        <button type="submit" name="decision" value="deny" class="btn-deny" formnovalidate>Từ chối</button>
        <button type="submit" name="decision" value="approve" class="btn-allow">Cho phép kết nối</button>
      </div>
    </form>
    <div class="meta">Redirect: ${sanitizeHtml(params.redirectUri)}</div>
  </main>
</body>
</html>`;
  }
}
