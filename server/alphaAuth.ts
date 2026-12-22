import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { existsSync, readFileSync } from 'fs';
import path from 'path';
import {
  resolveSigningKey,
  resolveStorageDir,
  safeEnsureDir,
  safeWriteJsonAtomic,
} from './runtimeConfig.ts';

interface AuthCredentialsFile {
  salt: string;
  hash: string;
  createdAt: string;
}

interface TokenClaims {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export class AlphaAuthManager {
  private authFilePath: string;
  private signingKey: Buffer;
  private revokedJtis = new Map<string, number>();
  private rateLimits = new Map<string, RateBucket>();

  constructor(dataDir = resolveStorageDir()) {
    safeEnsureDir(dataDir);
    this.authFilePath = path.join(dataDir, 'alpha-auth.json');
    const resolved = resolveSigningKey(['ALPHA_SESSION_SECRET'], 'alpha_session');
    this.signingKey = resolved.key;
  }

  private getEnvAdminSecret(): string {
    const primary = process.env.ALPHA_ADMIN_CODE;
    if (typeof primary === 'string' && primary.trim().length > 0) {
      return primary.trim();
    }
    const fallback = process.env.ALPHA_ADMIN_PASSCODE;
    if (typeof fallback === 'string' && fallback.trim().length > 0) {
      return fallback.trim();
    }
    return '';
  }

  isEnvManaged(): boolean {
    return this.getEnvAdminSecret().length >= 6;
  }

  isConfigured(): boolean {
    return this.isEnvManaged() || existsSync(this.authFilePath);
  }

  setupInitialPasscode(passcode: string): { ok: boolean; error?: string } {
    if (this.isConfigured()) {
      return { ok: false, error: 'Admin access is already configured.' };
    }
    const clean = passcode.trim();
    if (clean.length < 8) {
      return { ok: false, error: 'Passcode must be at least 8 characters.' };
    }
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(clean, salt, 64).toString('hex');
    const payload: AuthCredentialsFile = {
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };
    const writeRes = safeWriteJsonAtomic(this.authFilePath, payload, { mode: 0o600 });
    if (!writeRes.ok) {
      return {
        ok: false,
        error: `Unable to persist admin credentials (${writeRes.errorCode || 'storage_unavailable'}). Set ALPHA_ADMIN_CODE in environment variables.`,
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
    if (bucket.count >= 10) {
      return false;
    }
    bucket.count++;
    return true;
  }

  resetRateLimit(clientKey: string) {
    this.rateLimits.delete(clientKey);
  }

  verifyPasscode(candidate: string): boolean {
    if (!candidate || typeof candidate !== 'string') return false;
    const trimmed = candidate.trim();

    if (this.isEnvManaged()) {
      const target = this.getEnvAdminSecret();
      const a = createHmac('sha256', this.signingKey).update(trimmed).digest();
      const b = createHmac('sha256', this.signingKey).update(target).digest();
      return timingSafeEqual(a, b);
    }

    if (!existsSync(this.authFilePath)) return false;
    try {
      const creds = JSON.parse(readFileSync(this.authFilePath, 'utf8')) as AuthCredentialsFile;
      if (!creds.salt || !creds.hash) return false;
      const derived = scryptSync(trimmed, creds.salt, 64);
      const expected = Buffer.from(creds.hash, 'hex');
      if (derived.length !== expected.length) return false;
      return timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  issueToken(actor = 'alpha-admin'): { token: string; expiresAt: string } {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + 8 * 3600;
    const claims: TokenClaims = {
      sub: actor,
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

  verifyToken(token: string | undefined): TokenClaims | null {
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
      const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenClaims;
      if (!claims.jti || !claims.exp || !claims.sub) return null;
      const nowSec = Math.floor(Date.now() / 1000);
      if (this.revokedJtis.has(claims.jti)) return null;
      if (nowSec >= claims.exp) return null;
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

  middleware(onDenied?: (path: string) => void) {
    return (req: Request, res: Response, next: NextFunction) => {
      const token = this.extractBearer(req);
      const claims = this.verifyToken(token);
      if (!claims) {
        onDenied?.(req.path);
        res.status(401).json({ error: 'Unauthorized: valid Alpha admin Bearer token required.' });
        return;
      }
      (req as Request & { alphaAdmin?: TokenClaims }).alphaAdmin = claims;
      next();
    };
  }
}
