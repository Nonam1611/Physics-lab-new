import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server/app.ts';
import vercelHandler from '../api/index.ts';
import pubchemHandler from '../api/chem/pubchem.ts';
import rcsbHandler from '../api/chem/rcsb.ts';
import verifyHandler from '../api/chem/verify.ts';
import {
  getEnvAuditInventory,
  isAllowedApiOrigin,
  resolveAppBaseUrl,
} from '../server/runtimeConfig.ts';

interface HttpResult {
  status: number;
  headers: http.IncomingHttpHeaders;
  text: string;
  json<T = Record<string, unknown>>(): T;
}

async function reqHttp(
  baseUrl: string,
  pathStr: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
): Promise<HttpResult> {
  const res = await fetch(`${baseUrl}${pathStr}`, {
    method: init?.method ?? 'GET',
    headers: init?.headers,
    body: init?.body,
    redirect: 'manual',
  });
  const text = await res.text();
  const headers: http.IncomingHttpHeaders = {};
  res.headers.forEach((v, k) => {
    headers[k.toLowerCase()] = v;
  });
  return {
    status: res.status,
    headers,
    text,
    json<T = Record<string, unknown>>(): T {
      return JSON.parse(text) as T;
    },
  };
}

async function listenServer(
  handler: http.RequestListener
): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  return {
    url: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed++;
  console.log(`PASS  ${name}`);
}

async function main() {
  const secretCanary = 'SUPER_SECRET_CANARY_VALUE_9876543210';
  const prevSecret = process.env.ALPHA_SESSION_SECRET;
  process.env.ALPHA_SESSION_SECRET = secretCanary;

  const ctx = createApp();
  const mainSrv = await listenServer(ctx.app);
  const vercelSrv = await listenServer(vercelHandler);

  try {
    // 1. Health & secret-leak prevention
    await check('GET /api/health returns structured readiness payload without leaking secrets', async () => {
      const r = await reqHttp(mainSrv.url, '/api/health');
      assert.equal(r.status, 200);
      assert.match(String(r.headers['content-type']), /application\/json/);
      assert.equal(r.headers['cache-control'], 'no-store');
      assert.equal(r.headers['x-content-type-options'], 'nosniff');
      assert.equal(r.text.includes(secretCanary), false, 'Health endpoint MUST never leak secret values');
      const body = r.json<{
        status: string;
        application: { available: boolean; version: string };
        readiness: { dependenciesReady: boolean; storageDurable: boolean };
        storage: { mode: string; durable: boolean };
        subsystems: Record<string, unknown>;
      }>();
      assert.ok(body.status === 'ok' || body.status === 'degraded');
      assert.equal(body.application.available, true);
      assert.ok(body.subsystems.alpha);
      assert.ok(body.subsystems.chemStudio);
      assert.ok(body.subsystems.reactionChamber);
      assert.ok(body.subsystems.reactionAuthoring);
      assert.ok(body.subsystems.interactionStudio);
      assert.ok(body.subsystems.mcpOAuth);
    });

    // 2. Priority routes via Express AND Vercel adapter (api/index.ts)
    const priorityGetRoutes = [
      '/api/health',
      '/api/alpha/auth/status',
      '/api/chem/models',
      '/api/chem/interaction-studio/overview',
      '/api/chem/reaction-chamber/dataset',
      '/api/chem/reaction-chamber/authoring/auth/status',
      '/api/mcp/auth/status',
      '/.well-known/oauth-authorization-server',
      '/.well-known/oauth-protected-resource',
    ];

    for (const route of priorityGetRoutes) {
      await check(`Vercel adapter (api/index.ts) serves 200 JSON on ${route}`, async () => {
        const r = await reqHttp(vercelSrv.url, route);
        assert.equal(r.status, 200, `${route} returned ${r.status}`);
        assert.match(String(r.headers['content-type']), /application\/json/);
        assert.ok(r.json());
      });
    }

    // 3. Protein search empty query contract (fast deterministic 200 JSON without network)
    await check('GET /api/bio/protein/search?q= returns 200 { items: [] }', async () => {
      const r = await reqHttp(vercelSrv.url, '/api/bio/protein/search?q=');
      assert.equal(r.status, 200);
      assert.deepEqual(r.json(), { items: [] });
    });

    // 4. OAuth 2.1 & MCP protocol checks
    await check('GET /oauth/authorize rejects missing client_id with 400 (protocol-correct)', async () => {
      const r = await reqHttp(vercelSrv.url, '/oauth/authorize');
      assert.equal(r.status, 400);
      assert.match(r.text, /client_id/i);
    });

    await check('POST /oauth/token rejects missing client with 401 JSON', async () => {
      const r = await reqHttp(vercelSrv.url, '/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=authorization_code&code=fake',
      });
      assert.equal(r.status, 401);
      assert.equal(r.json().error, 'invalid_client');
    });

    await check('POST /mcp without Bearer token returns 401 with WWW-Authenticate challenge', async () => {
      const r = await reqHttp(vercelSrv.url, '/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      assert.equal(r.status, 401);
      assert.match(String(r.headers['www-authenticate']), /Bearer realm="mcp"/);
    });

    // 5. Auth & RBAC enforcement (401/403)
    await check('Protected Alpha, Authoring, and MCP admin routes return 401 when unauthenticated', async () => {
      assert.equal((await reqHttp(mainSrv.url, '/api/alpha/overview')).status, 401);
      assert.equal((await reqHttp(mainSrv.url, '/api/alpha/models')).status, 401);
      assert.equal((await reqHttp(mainSrv.url, '/api/mcp/admin/overview')).status, 401);
      assert.equal(
        (
          await reqHttp(mainSrv.url, '/api/chem/reaction-chamber/reset-seed', {
            method: 'POST',
          })
        ).status,
        401
      );
      assert.equal(
        (
          await reqHttp(mainSrv.url, '/api/chem/reaction-chamber/authoring/packages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reaction_name: 'Unauth test' }),
          })
        ).status,
        401
      );
    });

    await check('Reaction Authoring RBAC returns 403 when EDITOR tries ADMIN publish route', async () => {
      const editorToken = ctx.authoringAuth.issueToken('EDITOR', 'test-editor').token;
      const r = await reqHttp(mainSrv.url, '/api/chem/reaction-chamber/authoring/packages/fake/publish', {
        method: 'POST',
        headers: { Authorization: `Bearer ${editorToken}` },
      });
      assert.equal(r.status, 403);
    });

    // 6. Error handling & body parser ordering
    await check('Malformed JSON returns structured 400 JSON (not HTML)', async () => {
      const r = await reqHttp(mainSrv.url, '/api/telemetry/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{bad json',
      });
      assert.equal(r.status, 400);
      assert.match(String(r.headers['content-type']), /application\/json/);
      assert.equal(r.json().error, 'Invalid JSON request body.');
    });

    await check('Default JSON route enforces 256kb limit with 413 JSON', async () => {
      const oversized = JSON.stringify({ pad: 'a'.repeat(300 * 1024) });
      const r = await reqHttp(mainSrv.url, '/api/telemetry/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: oversized,
      });
      assert.equal(r.status, 413);
      assert.match(String(r.headers['content-type']), /application\/json/);
    });

    await check('Chem JSON route accepts 300kb payload (512kb chemJsonParser not shadowed by 256kb)', async () => {
      const largeChem = JSON.stringify({
        name: 'Large test model',
        model_type: 'molecule_3d',
        configuration_json: '{}',
        scene_data_json: JSON.stringify({ pad: 'x'.repeat(290 * 1024) }),
        generator_version: '1.0.0',
      });
      // Send invalid JSON marker check: we want 400/201, NOT 413! Wait: clean up created model right after
      const r = await reqHttp(mainSrv.url, '/api/chem/models', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Chem-Client-Key': 'test-client-key-0123456789abcdef',
        },
        body: largeChem,
      });
      assert.equal(r.status, 201, `Expected 201 for 300kb chem payload, got ${r.status}`);
      const createdId = (r.json<{ model: { id: string } }>().model).id;
      await reqHttp(mainSrv.url, `/api/chem/models/${encodeURIComponent(createdId)}`, {
        method: 'DELETE',
        headers: { 'X-Chem-Client-Key': 'test-client-key-0123456789abcdef' },
      });
    });

    await check('Unknown /api/* route returns 404 JSON', async () => {
      const r = await reqHttp(vercelSrv.url, '/api/does-not-exist');
      assert.equal(r.status, 404);
      assert.match(String(r.headers['content-type']), /application\/json/);
    });

    // 7. CORS allowlist & preflight (never wildcard *)
    await check('CORS allows localhost origin, handles OPTIONS 204, blocks untrusted origin', async () => {
      const okPre = await reqHttp(mainSrv.url, '/api/health', {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:5173' },
      });
      assert.equal(okPre.status, 204);
      assert.equal(okPre.headers['access-control-allow-origin'], 'http://localhost:5173');
      assert.notEqual(okPre.headers['access-control-allow-origin'], '*');

      const badOrigin = await reqHttp(mainSrv.url, '/api/health', {
        headers: { Origin: 'https://evil-attacker.example' },
      });
      assert.equal(badOrigin.status, 200);
      assert.equal(badOrigin.headers['access-control-allow-origin'], undefined);
      assert.equal(isAllowedApiOrigin('https://evil-attacker.example'), false);
    });

    // 8. Standalone Vercel api/chem/* handlers
    await check('api/chem/pubchem, rcsb, verify enforce method checks, OPTIONS, and strict JSON errors', async () => {
      const pubSrv = await listenServer((req, res) => void pubchemHandler(req, res));
      const rcsbSrv = await listenServer((req, res) => void rcsbHandler(req, res));
      const verSrv = await listenServer((req, res) => void verifyHandler(req, res));
      try {
        assert.equal((await reqHttp(pubSrv.url, '/api/chem/pubchem', { method: 'OPTIONS' })).status, 204);
        assert.equal((await reqHttp(pubSrv.url, '/api/chem/pubchem', { method: 'POST' })).status, 405);
        assert.equal((await reqHttp(pubSrv.url, '/api/chem/pubchem?q=')).status, 200);

        assert.equal((await reqHttp(rcsbSrv.url, '/api/chem/rcsb', { method: 'OPTIONS' })).status, 204);
        assert.equal((await reqHttp(rcsbSrv.url, '/api/chem/rcsb', { method: 'POST' })).status, 405);
        assert.equal((await reqHttp(rcsbSrv.url, '/api/chem/rcsb?q=')).status, 200);

        assert.equal((await reqHttp(verSrv.url, '/api/chem/verify', { method: 'OPTIONS' })).status, 204);
        assert.equal((await reqHttp(verSrv.url, '/api/chem/verify', { method: 'GET' })).status, 405);
        const badJson = await reqHttp(verSrv.url, '/api/chem/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{invalid',
        });
        assert.equal(badJson.status, 400);
        assert.match(String(badJson.json().error), /Invalid JSON/i);
      } finally {
        await Promise.all([pubSrv.close(), rcsbSrv.close(), verSrv.close()]);
      }
    });

    // 9. Environment config & VERCEL_URL fallback
    await check('resolveAppBaseUrl falls back to VERCEL_URL and env inventory exposes zero values', () => {
      const prevApp = process.env.APP_URL;
      const prevVercel = process.env.VERCEL_URL;
      const prevVercelEnv = process.env.VERCEL_ENV;
      try {
        delete process.env.APP_URL;
        process.env.VERCEL_ENV = 'preview';
        process.env.VERCEL_URL = 'physics-lab-preview.vercel.app';
        assert.equal(resolveAppBaseUrl(), 'https://physics-lab-preview.vercel.app');

        const inv = getEnvAuditInventory();
        assert.ok(inv.length >= 10);
        assert.equal(JSON.stringify(inv).includes(secretCanary), false);
      } finally {
        if (prevApp === undefined) delete process.env.APP_URL;
        else process.env.APP_URL = prevApp;
        if (prevVercel === undefined) delete process.env.VERCEL_URL;
        else process.env.VERCEL_URL = prevVercel;
        if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
        else process.env.VERCEL_ENV = prevVercelEnv;
      }
    });

    console.log(`\nALL P1 BACKEND STABILIZATION TESTS PASSED (${passed}/${passed})`);
  } finally {
    if (prevSecret === undefined) delete process.env.ALPHA_SESSION_SECRET;
    else process.env.ALPHA_SESSION_SECRET = prevSecret;
    ctx.flushPendingTelemetry();
    await Promise.all([mainSrv.close(), vercelSrv.close()]);
  }
}

main().catch((err) => {
  console.error('P1 backend stabilization test failed:', err);
  process.exit(1);
});
