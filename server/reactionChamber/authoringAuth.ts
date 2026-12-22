import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { existsSync, readFileSync } from 'fs';
import path from 'path';
import {
  resolveSigningKey,
  resolveStorageDir,
  safeEnsureDir,
  safeWriteJsonAtomic,
} from '../runtimeConfig.ts';
import type { AuthoringRole } from '../../src/chemistry/reactionChamber/authoring/types.ts';

type PrivilegedRole = Exclude<AuthoringRole, 'VIEWER'>;

interface RoleCredentialEntry {
  salt: string;
  hash: string;
  updatedAt: string;
}

interface RoleCredentialsFile {
  roles: Partial<Record<PrivilegedRole, RoleCredentialEntry>>;
}

export interface AuthoringTokenClaims {
  sub: string;
  role: AuthoringRole;
  jti: string;
  iat: number;
  exp: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const ROLE_ORDER: Record<AuthoringRole, number> = {
  VIEWER: 0,
  EDITOR: 1,
  REVIEWER: 2,
  ADMIN: 3,
};

/**
 * Server-side Role Session Manager adapted directly from AlphaAuthManager:
 * - VIEWER is read-only for published records (no sign-in required).
 * - EDITOR, REVIEWER, ADMIN authenticate with scrypt-hashed passcodes (or env secrets)
 *   and receive HMAC-SHA256 Bearer tokens held only in client memory.
 * - First-run claim bootstrap allows configuring initial role passcodes when env secrets are unset.
 */
export class AuthoringAuthManager {
  private authFilePath: string;
  private signingKey: Buffer;
  private revokedJtis = new Map<string, number>();
  private rateLimits = new Map<string, RateBucket>();

  constructor(dataDir = resolveStorageDir()) {
    safeEnsureDir(dataDir);
    this.authFilePath = path.join(dataDir, 'reaction-authoring-auth.json');
    const resolved = resolveSigningKey(
      ['CHEM_AUTHORING_SESSION_SECRET', 'ALPHA_SESSION_SECRET'],
      'chem_authoring_session'
    );
    this.signingKey = resolved.key;
  }

  private readFile(): RoleCredentialsFile {
    if (!existsSync(this.authFilePath)) return { roles: {} };
    try {
      const parsed = JSON.parse(readFileSync(this.authFilePath, 'utf8')) as RoleCredentialsFile;
      return parsed && typeof parsed === 'object' && parsed.roles ? parsed : { roles: {} };
    } catch {
      return { roles: {} };
    }
  }

  private writeFile(data: RoleCredentialsFile): { ok: boolean; errorCode?: string } {
    return safeWriteJsonAtomic(this.authFilePath, data, { mode: 0o600 });
  }

  private getEnvSecretForRole(role: PrivilegedRole): string {
    if (role === 'EDITOR') {
      return (process.env.CHEM_EDITOR_PASSCODE || '').trim();
    }
    if (role === 'REVIEWER') {
      return (process.env.CHEM_REVIEWER_PASSCODE || '').trim();
    }
    const adminPrimary = (process.env.CHEM_ADMIN_PASSCODE || '').trim();
    if (adminPrimary.length >= 6) return adminPrimary;
    return (
      process.env.ALPHA_ADMIN_CODE ||
      process.env.ALPHA_ADMIN_PASSCODE ||
      ''
    ).trim();
  }

  isRoleEnvManaged(role: PrivilegedRole): boolean {
    return this.getEnvSecretForRole(role).length >= 6;
  }

  isRoleConfigured(role: PrivilegedRole): boolean {
    if (this.isRoleEnvManaged(role)) return true;
    const file = this.readFile();
    return Boolean(file.roles[role]?.hash && file.roles[role]?.salt);
  }

  getConfigurationStatus() {
    return {
      EDITOR: { configured: this.isRoleConfigured('EDITOR'), envManaged: this.isRoleEnvManaged('EDITOR') },
      REVIEWER: { configured: this.isRoleConfigured('REVIEWER'), envManaged: this.isRoleEnvManaged('REVIEWER') },
      ADMIN: { configured: this.isRoleConfigured('ADMIN'), envManaged: this.isRoleEnvManaged('ADMIN') },
    };
  }

  setupInitialRolePasscode(
    role: PrivilegedRole,
    passcode: string
  ): { ok: boolean; error?: string } {
    if (this.isRoleConfigured(role)) {
      return { ok: false, error: `${role} credentials are already configured.` };
    }
    const clean = passcode.trim();
    if (clean.length < 8) {
      return { ok: false, error: 'Passcode must be at least 8 characters.' };
    }
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(clean, salt, 64).toString('hex');
    const file = this.readFile();
    file.roles[role] = {
      salt,
      hash,
      updatedAt: new Date().toISOString(),
    };
    const written = this.writeFile(file);
    if (!written.ok) {
      return {
        ok: false,
        error: `Unable to persist ${role} credentials (${written.errorCode || 'storage_unavailable'}). Set CHEM_${role}_PASSCODE in environment variables.`,
      };
    }
    return { ok: true };
  }

  setRolePasscodeAsAdmin(
    role: PrivilegedRole,
    passcode: string
  ): { ok: boolean; error?: string } {
    if (this.isRoleEnvManaged(role)) {
      return { ok: false, error: `${role} passcode is locked by server environment variable.` };
    }
    const clean = passcode.trim();
    if (clean.length < 8) {
      return { ok: false, error: 'Passcode must be at least 8 characters.' };
    }
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(clean, salt, 64).toString('hex');
    const file = this.readFile();
    file.roles[role] = {
      salt,
      hash,
      updatedAt: new Date().toISOString(),
    };
    const written = this.writeFile(file);
    if (!written.ok) {
      return {
        ok: false,
        error: `Unable to persist ${role} credentials (${written.errorCode || 'storage_unavailable'}).`,
      };
    }
    return { ok: true };
  }

  private pruneRateLimits(now: number): void {
    for (const [key, b] of this.rateLimits.entries()) {
      if (now > b.resetAt) this.rateLimits.delete(key);
    }
    while (this.rateLimits.size >= 2000) {
      const oldest = this.rateLimits.keys().next().value;
      if (!oldest) break;
      this.rateLimits.delete(oldest);
    }
  }

  checkRateLimit(clientKey: string): boolean {
    const now = Date.now();
    const bucket = this.rateLimits.get(clientKey);
    if (!bucket || now > bucket.resetAt) {
      if (this.rateLimits.size >= 1500) {
        this.pruneRateLimits(now);
      }
      this.rateLimits.set(clientKey, { count: 1, resetAt: now + 15 * 60_000 });
      return true;
    }
    if (bucket.count >= 10) return false;
    bucket.count++;
    return true;
  }

  resetRateLimit(clientKey: string): void {
    this.rateLimits.delete(clientKey);
  }

  verifyRolePasscode(role: PrivilegedRole, candidate: string): boolean {
    const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
    if (!trimmed) return false;

    if (this.isRoleEnvManaged(role)) {
      const target = this.getEnvSecretForRole(role);
      const a = createHmac('sha256', this.signingKey).update(trimmed).digest();
      const b = createHmac('sha256', this.signingKey).update(target).digest();
      return timingSafeEqual(a, b);
    }

    const file = this.readFile();
    const entry = file.roles[role];
    if (!entry?.salt || !entry?.hash) return false;
    try {
      const derived = scryptSync(trimmed, entry.salt, 64);
      const expected = Buffer.from(entry.hash, 'hex');
      if (derived.length !== expected.length) return false;
      return timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  issueToken(role: AuthoringRole, actor: string): { token: string; expiresAt: string } {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + 8 * 3600;
    const claims: AuthoringTokenClaims = {
      sub: actor,
      role,
      jti: randomUUID(),
      iat: now,
      exp,
    };
    const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.signingKey).update(payloadB64).digest('base64url');
    return {
      token: `${payloadB64}.${sig}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  verifyToken(token: string | undefined): AuthoringTokenClaims | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    const expectedSig = createHmac('sha256', this.signingKey).update(payloadB64).digest('base64url');
    const sigBuf = Buffer.from(sigB64, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const claims = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8')
      ) as AuthoringTokenClaims;
      if (!claims.jti || !claims.exp || !claims.sub || !claims.role) return null;
      if (!['VIEWER', 'EDITOR', 'REVIEWER', 'ADMIN'].includes(claims.role)) return null;
      if (this.revokedJtis.has(claims.jti)) return null;
      if (Math.floor(Date.now() / 1000) >= claims.exp) return null;
      return claims;
    } catch {
      return null;
    }
  }

  revokeToken(token: string | undefined): void {
    const claims = this.verifyToken(token);
    if (claims) {
      const nowSec = Math.floor(Date.now() / 1000);
      if (this.revokedJtis.size >= 1000) {
        for (const [jti, exp] of this.revokedJtis.entries()) {
          if (nowSec >= exp) this.revokedJtis.delete(jti);
        }
        while (this.revokedJtis.size >= 1000) {
          const oldest = this.revokedJtis.keys().next().value;
          if (!oldest) break;
          this.revokedJtis.delete(oldest);
        }
      }
      this.revokedJtis.set(claims.jti, claims.exp);
    }
  }

  extractBearer(req: Request): string | undefined {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return undefined;
    return header.slice(7).trim();
  }

  resolveActor(req: Request): { actor: string; role: AuthoringRole } {
    const claims = this.verifyToken(this.extractBearer(req));
    if (claims) {
      return { actor: claims.sub, role: claims.role };
    }
    return { actor: 'anonymous-viewer', role: 'VIEWER' };
  }

  hasMinimumRole(actual: AuthoringRole, required: AuthoringRole): boolean {
    return ROLE_ORDER[actual] >= ROLE_ORDER[required];
  }

  requireRole(
    allowedRoles: AuthoringRole[],
    onDenied?: (path: string, role: AuthoringRole) => void
  ) {
    return (req: Request, res: Response, next: NextFunction) => {
      const claims = this.verifyToken(this.extractBearer(req));
      const actualRole: AuthoringRole = claims?.role ?? 'VIEWER';
      if (!claims || !allowedRoles.includes(actualRole)) {
        onDenied?.(req.path, actualRole);
        res.status(claims ? 403 : 401).json({
          error: claims
            ? `Forbidden: role ${actualRole} does not have permission for this action (requires ${allowedRoles.join(' or ')}).`
            : `Unauthorized: sign in as ${allowedRoles.join(' or ')} to perform this action.`,
        });
        return;
      }
      (req as Request & { authoringClaims?: AuthoringTokenClaims }).authoringClaims = claims;
      next();
    };
  }
}
