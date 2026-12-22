import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.ts';
import { AlphaAuthManager } from '../server/alphaAuth.ts';
import { ChemModelStore } from '../server/chemStore.ts';
import { isValidRedirectUri, McpOAuthManager } from '../server/mcp/oauthServer.ts';
import { sanitizePdbId, sanitizeUniProtAcc } from '../server/proteinStore.ts';
import { AuthoringAuthManager } from '../server/reactionChamber/authoringAuth.ts';
import {
  assertAllowedHttpsUrl,
  fetchWithAllowlist,
  isAllowedApiOrigin,
  safeWriteJsonAtomic,
} from '../server/runtimeConfig.ts';

interface TestResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`PASS  ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, detail: msg });
    console.error(`FAIL  ${name}: ${msg}`);
  }
}

async function startTempApp() {
  const ctx = createApp();
  const server: Server = createServer(ctx.app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind temporary HTTP server');
  }
  return {
    ...ctx,
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url');
}

async function main() {
  const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'physlab-p3-test-'));
  const origCwd = process.cwd();
  const origVercelEnv = process.env.VERCEL_ENV;
  const origAppUrl = process.env.APP_URL;

  let srv: Awaited<ReturnType<typeof startTempApp>> | null = null;
  try {
    // Isolate all runtime storage writes under tmpRoot/data
    mkdirSync(path.join(tmpRoot, 'data'), { recursive: true });
    process.chdir(tmpRoot);
    process.env.APP_URL = 'https://physics-lab-2d.vercel.app';
    delete process.env.VERCEL_ENV;

    srv = await startTempApp();
    const { baseUrl, auth, authoringAuth, mcpOAuth } = srv;

    // 1. Unauthenticated requests rejected on protected routes
    await runTest('Unauthenticated access returns 401 on Alpha, Authoring, adapter import, and MCP admin', async () => {
      const checks: Array<{ method: string; url: string; body?: unknown }> = [
        { method: 'GET', url: '/api/alpha/overview' },
        { method: 'POST', url: '/api/alpha/verify/projectile' },
        { method: 'POST', url: '/api/chem/reaction-chamber/adapters/import', body: { source: 'pubchem', payload: { cid: 962 } } },
        { method: 'POST', url: '/api/chem/reaction-chamber/authoring/packages', body: { reaction_name: 'Unauth' } },
        { method: 'POST', url: '/api/chem/reaction-chamber/reset-seed' },
        { method: 'GET', url: '/api/mcp/admin/overview' },
        { method: 'POST', url: '/api/mcp/ui-bridge/snapshot', body: { route: '/' } },
      ];
      for (const c of checks) {
        const res = await fetch(`${baseUrl}${c.url}`, {
          method: c.method,
          headers: c.body ? { 'Content-Type': 'application/json' } : undefined,
          body: c.body ? JSON.stringify(c.body) : undefined,
        });
        assert.equal(res.status, 401, `${c.method} ${c.url} expected 401, got ${res.status}`);
      }
    });

    // 2. RBAC enforcement across VIEWER / EDITOR / REVIEWER / ADMIN
    await runTest('RBAC blocks privilege escalation on authoring and Reaction Chamber import endpoints', async () => {
      const editorToken = authoringAuth.issueToken('EDITOR', 'test-editor').token;
      const reviewerToken = authoringAuth.issueToken('REVIEWER', 'test-reviewer').token;
      const adminToken = authoringAuth.issueToken('ADMIN', 'test-admin').token;

      // REVIEWER cannot import into shared Reaction Chamber DB
      const revImport = await fetch(`${baseUrl}/api/chem/reaction-chamber/adapters/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${reviewerToken}`,
        },
        body: JSON.stringify({ source: 'chebi', payload: { chebi_id: 'CHEBI:15377', name: 'Water' } }),
      });
      assert.equal(revImport.status, 403, `REVIEWER import expected 403, got ${revImport.status}`);

      // EDITOR cannot publish or reset seed
      const edReset = await fetch(`${baseUrl}/api/chem/reaction-chamber/reset-seed`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${editorToken}` },
      });
      assert.equal(edReset.status, 403, `EDITOR reset-seed expected 403, got ${edReset.status}`);

      const edPublish = await fetch(`${baseUrl}/api/chem/reaction-chamber/authoring/packages/fake/publish`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${editorToken}` },
      });
      assert.equal(edPublish.status, 403, `EDITOR publish expected 403, got ${edPublish.status}`);

      // EDITOR passes auth check on adapters/import (payload validation runs instead of 401/403)
      const edImportBad = await fetch(`${baseUrl}/api/chem/reaction-chamber/adapters/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${editorToken}`,
        },
        body: JSON.stringify({ source: 'pubchem', payload: { cid: -1 } }),
      });
      assert.equal(edImportBad.status, 400, `EDITOR import validation expected 400, got ${edImportBad.status}`);

      // ADMIN passes auth check on reset-seed
      const admReset = await fetch(`${baseUrl}/api/chem/reaction-chamber/reset-seed`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(admReset.status, 200, `ADMIN reset-seed expected 200, got ${admReset.status}`);
    });

    // 3. Tampered/revoked tokens rejected & revocation map stays bounded
    await runTest('Tampered and revoked tokens rejected; revocation store stays bounded', () => {
      const localAlpha = new AlphaAuthManager(path.join(tmpRoot, 'alpha-unit'));
      const issued = localAlpha.issueToken('tester');
      assert.ok(localAlpha.verifyToken(issued.token));
      assert.equal(localAlpha.verifyToken(`${issued.token}x`), null);
      assert.equal(localAlpha.verifyToken('invalid.token'), null);
      localAlpha.revokeToken(issued.token);
      assert.equal(localAlpha.verifyToken(issued.token), null);

      for (let i = 0; i < 1050; i++) {
        const t = localAlpha.issueToken(`u-${i}`).token;
        localAlpha.revokeToken(t);
      }
      const internalSize = (localAlpha as unknown as { revokedJtis: Map<string, number> }).revokedJtis.size;
      assert.ok(internalSize <= 1000, `revokedJtis grew unbounded: ${internalSize}`);

      const localAuthoring = new AuthoringAuthManager(path.join(tmpRoot, 'authoring-unit'));
      const at = localAuthoring.issueToken('EDITOR', 'ed-1').token;
      assert.ok(localAuthoring.verifyToken(at));
      localAuthoring.revokeToken(at);
      assert.equal(localAuthoring.verifyToken(at), null);
      for (let i = 0; i < 1050; i++) {
        const t = localAuthoring.issueToken('EDITOR', `ed-${i}`).token;
        localAuthoring.revokeToken(t);
      }
      const authSize = (localAuthoring as unknown as { revokedJtis: Map<string, number> }).revokedJtis.size;
      assert.ok(authSize <= 1000, `authoring revokedJtis grew unbounded: ${authSize}`);
    });

    // 4. Authoring login validates role before rate-limit keying
    await runTest('Authoring login rejects invalid role strings cleanly and rate-limits valid role attempts', async () => {
      const setup = authoringAuth.setupInitialRolePasscode('EDITOR', 'StrongEditorPass!2026');
      assert.equal(setup.ok, true);

      // Rotating bogus roles returns 400 and does not pollute auth rate-limit buckets
      for (let i = 0; i < 3; i++) {
        const badRole = await fetch(`${baseUrl}/api/chem/reaction-chamber/authoring/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: `BOGUS_${i}`, passcode: 'wrong' }),
        });
        assert.equal(badRole.status, 400);
      }

      // Repeated bad passwords on EDITOR hit 429
      let saw429 = false;
      for (let i = 0; i < 12; i++) {
        const res = await fetch(`${baseUrl}/api/chem/reaction-chamber/authoring/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'EDITOR', passcode: 'wrong-passcode' }),
        });
        if (res.status === 429) {
          saw429 = true;
          break;
        }
      }
      assert.equal(saw429, true, 'Expected HTTP 429 rate-limit response on repeated failed logins');
    });

    // 5. CORS origin restriction in production strict mode
    await runTest('isAllowedApiOrigin blocks untrusted origins and localhost in strict production', () => {
      assert.equal(isAllowedApiOrigin('https://evil.example'), false);
      assert.equal(isAllowedApiOrigin('https://physics-lab-2d.vercel.app'), true);
      delete process.env.VERCEL_ENV;
      assert.equal(isAllowedApiOrigin('http://localhost:3000'), true);
      process.env.VERCEL_ENV = 'production';
      assert.equal(isAllowedApiOrigin('http://localhost:3000'), false);
      assert.equal(isAllowedApiOrigin('http://127.0.0.1:5173'), false);
      delete process.env.VERCEL_ENV;
    });

    // 6. ChemModelStore ownership isolation and secret-hash stripping
    await runTest('ChemModelStore isolates model ownership and hides owner_key_hash', () => {
      const cs = new ChemModelStore();
      const saved = cs.save({
        name: 'Water Test',
        model_type: 'molecule',
        configuration_json: '{"mode":"3d"}',
        scene_data_json: '{"atoms":[]}',
        generator_version: '1.0.0',
        clientKey: 'owner_workspace_key_1234567890',
      });
      assert.equal(saved.ok, true);
      if (!saved.ok) return;

      const listed = cs.list();
      assert.equal(listed.length, 1);
      assert.equal('owner_key_hash' in listed[0], false, 'owner_key_hash must never be exposed');

      const hijackSave = cs.save({
        id: saved.model.id,
        name: 'Hijacked',
        model_type: 'molecule',
        configuration_json: '{}',
        scene_data_json: '{}',
        generator_version: '1.0.0',
        clientKey: 'other_workspace_key_9999999999',
      });
      assert.equal(hijackSave.ok, false);
      if (!hijackSave.ok) assert.equal(hijackSave.status, 403);

      const hijackDelete = cs.delete(saved.model.id, 'other_workspace_key_9999999999', false);
      assert.equal(hijackDelete.ok, false);
      if (!hijackDelete.ok) assert.equal(hijackDelete.status, 403);

      const ownerDelete = cs.delete(saved.model.id, 'owner_workspace_key_1234567890', false);
      assert.equal(ownerDelete.ok, true);
    });

    // 7. safeWriteJsonAtomic cleans up .tmp files on failure & preserves original JSON
    await runTest('safeWriteJsonAtomic preserves original file and leaves zero .tmp files on failure', () => {
      const targetDir = path.join(tmpRoot, 'atomic-test');
      mkdirSync(targetDir, { recursive: true });
      const filePath = path.join(targetDir, 'state.json');
      writeFileSync(filePath, '{"ok":true}', 'utf8');

      // Circular JSON triggers write/serialization failure after tmp path construction
      const circular: Record<string, unknown> = {};
      circular.self = circular;
      const failRes = safeWriteJsonAtomic(filePath, circular);
      assert.equal(failRes.ok, false);
      assert.equal(readFileSync(filePath, 'utf8'), '{"ok":true}');
      const leftovers = readdirSync(targetDir).filter((f) => f.endsWith('.tmp'));
      assert.equal(leftovers.length, 0, `Expected no leftover .tmp files, found: ${leftovers.join(', ')}`);

      // Directory target makes renameSync fail AFTER tmp file is written
      const dirAsTarget = path.join(targetDir, 'cannot-replace-dir');
      mkdirSync(dirAsTarget, { recursive: true });
      const failRename = safeWriteJsonAtomic(dirAsTarget, { test: 123 });
      assert.equal(failRename.ok, false);
      const leftoversAfterRenameFail = readdirSync(targetDir).filter((f) => f.endsWith('.tmp'));
      assert.equal(leftoversAfterRenameFail.length, 0, `Expected .tmp cleanup after rename failure, found: ${leftoversAfterRenameFail.join(', ')}`);
      assert.equal(existsSync(dirAsTarget), true);
    });

    // 8. Outbound URL allowlist & redirect / byte-cap enforcement
    await runTest('assertAllowedHttpsUrl and fetchWithAllowlist block SSRF, redirects, and oversized bodies', async () => {
      const allowed = new Set(['pubchem.ncbi.nlm.nih.gov']);
      assert.throws(() => assertAllowedHttpsUrl('http://pubchem.ncbi.nlm.nih.gov/test', allowed));
      assert.throws(() => assertAllowedHttpsUrl('https://user:pass@pubchem.ncbi.nlm.nih.gov/test', allowed));
      assert.throws(() => assertAllowedHttpsUrl('https://169.254.169.254/latest/meta-data', allowed));
      assert.throws(() => assertAllowedHttpsUrl('https://evil.example/payload', allowed));

      const origFetch = globalThis.fetch;
      try {
        // Simulate malicious 302 redirect from allowlisted host to metadata endpoint
        globalThis.fetch = (async () =>
          new Response(null, {
            status: 302,
            headers: { location: 'https://169.254.169.254/latest/meta-data' },
          })) as typeof fetch;

        await assert.rejects(
          () => fetchWithAllowlist('https://pubchem.ncbi.nlm.nih.gov/rest/test', allowed, {}, 1024),
          /Blocked unallowlisted external host/
        );

        // Simulate oversized response body
        globalThis.fetch = (async () =>
          new Response('x'.repeat(2048), {
            status: 200,
            headers: { 'content-length': '2048' },
          })) as typeof fetch;

        await assert.rejects(
          () => fetchWithAllowlist('https://pubchem.ncbi.nlm.nih.gov/rest/big', allowed, {}, 512),
          /exceeds 512 byte limit/
        );
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    // 9. OAuth 2.1 validation, consent security headers, PKCE, code reuse & refresh reuse
    await runTest('OAuth 2.1 blocks unsafe redirects, enforces PKCE/CSRF, and revokes reused refresh families', async () => {
      assert.equal(isValidRedirectUri('https://user:pass@client.example/cb'), false);
      assert.equal(isValidRedirectUri('https://client.example/cb#frag'), false);
      assert.equal(isValidRedirectUri('javascript:alert(1)'), false);
      assert.equal(isValidRedirectUri('https://169.254.169.254/cb'), false);
      assert.equal(isValidRedirectUri('http://evil.example/cb'), false);
      assert.equal(isValidRedirectUri('https://chatgpt.com/connector_platform_oauth_redirect'), true);

      const dcr = mcpOAuth.registerClient({
        client_name: 'P3 Test Client',
        redirect_uris: ['https://client.example/callback'],
        token_endpoint_auth_method: 'none',
      });
      assert.equal(dcr.ok, true);
      if (!dcr.ok || !dcr.data) return;
      const clientId = String(dcr.data.client_id);
      const client = mcpOAuth.getClient(clientId);
      assert.ok(client);

      // Consent page headers defend against framing/script injection
      const verifier = 'v'.repeat(48);
      const challenge = pkceChallenge(verifier);
      const authPage = await fetch(
        `${baseUrl}/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent('https://client.example/callback')}&code_challenge=${challenge}&code_challenge_method=S256&state=safe_state_123`
      );
      assert.equal(authPage.status, 200);
      assert.equal(authPage.headers.get('x-frame-options'), 'DENY');
      assert.ok((authPage.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'"));

      // CSRF mismatch rejected
      const csrfCheck = mcpOAuth.consumeCsrfToken('bad.token', 'bad_nonce');
      assert.equal(csrfCheck, false);

      // Code issuance + PKCE mismatch + single-use + refresh rotation & reuse detection
      const code = mcpOAuth.issueAuthorizationCode({
        client_id: clientId,
        redirect_uri: 'https://client.example/callback',
        code_challenge: challenge,
        scope: ['mcp:read'],
        resource: 'https://physics-lab-2d.vercel.app/mcp',
      });
      const wrongPkce = mcpOAuth.exchangeAuthorizationCode({
        code,
        client,
        redirect_uri: 'https://client.example/callback',
        code_verifier: 'w'.repeat(48),
      });
      assert.equal(wrongPkce.ok, false);

      const code2 = mcpOAuth.issueAuthorizationCode({
        client_id: clientId,
        redirect_uri: 'https://client.example/callback',
        code_challenge: challenge,
        scope: ['mcp:read', 'offline_access'],
        resource: 'https://physics-lab-2d.vercel.app/mcp',
      });
      const okEx = mcpOAuth.exchangeAuthorizationCode({
        code: code2,
        client,
        redirect_uri: 'https://client.example/callback',
        code_verifier: verifier,
      });
      assert.equal(okEx.ok, true);
      assert.ok(okEx.tokens?.refresh_token);

      // Reusing authorization code fails
      const reusedCode = mcpOAuth.exchangeAuthorizationCode({
        code: code2,
        client,
        redirect_uri: 'https://client.example/callback',
        code_verifier: verifier,
      });
      assert.equal(reusedCode.ok, false);

      // Rotate refresh token once, then reuse old refresh token -> family revoked
      const firstRt = okEx.tokens!.refresh_token!;
      const rotated = mcpOAuth.exchangeRefreshToken({ refresh_token: firstRt, client });
      assert.equal(rotated.ok, true);
      const secondRt = rotated.tokens!.refresh_token!;

      const reusedRt = mcpOAuth.exchangeRefreshToken({ refresh_token: firstRt, client });
      assert.equal(reusedRt.ok, false);
      const afterFamilyRevoke = mcpOAuth.exchangeRefreshToken({ refresh_token: secondRt, client });
      assert.equal(afterFamilyRevoke.ok, false);
    });

    // 10. Global headers, malformed JSON, and oversized payload handling
    await runTest('Security headers present; malformed JSON (400) and oversized body (413) never leak stack traces', async () => {
      const health = await fetch(`${baseUrl}/api/health`);
      assert.equal(health.status, 200);
      assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(health.headers.get('cross-origin-resource-policy'), 'same-site');
      assert.ok((health.headers.get('permissions-policy') || '').includes('camera=()'));

      const badJson = await fetch(`${baseUrl}/api/alpha/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{not-valid-json',
      });
      assert.equal(badJson.status, 400);
      const badBody = await badJson.text();
      assert.equal(badBody.includes('SyntaxError'), false);
      assert.equal(badBody.includes('/app/'), false);

      const bigJson = await fetch(`${baseUrl}/api/telemetry/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pad: 'a'.repeat(300 * 1024) }),
      });
      assert.equal(bigJson.status, 413);
    });

    // 11. Path traversal / identifier sanitization in protein store
    await runTest('Protein identifiers reject path traversal and invalid formats', () => {
      assert.throws(() => sanitizePdbId('../../etc/passwd'));
      assert.throws(() => sanitizePdbId('1MBN/..'));
      assert.equal(sanitizePdbId('1mbn'), '1MBN');
      assert.throws(() => sanitizeUniProtAcc('../secret'));
      assert.equal(sanitizeUniProtAcc('p04637'), 'P04637');
    });

    // Avoid unused variable warning
    void auth;
  } finally {
    if (srv) await srv.close();
    process.chdir(origCwd);
    if (origVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = origVercelEnv;
    if (origAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = origAppUrl;
    rmSync(tmpRoot, { recursive: true, force: true });
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nP3 Security & Data Integrity Suite: ${passed}/${results.length} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal P3 test error:', err);
  process.exit(1);
});
