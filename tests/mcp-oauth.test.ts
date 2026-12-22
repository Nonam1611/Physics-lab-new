import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  McpOAuthManager,
  isAllowedMcpOrigin,
  isValidRedirectUri,
} from '../server/mcp/oauthServer.ts';
import { McpServerHandler, McpUiBridgeStore } from '../server/mcp/mcpServer.ts';
import { ReactionChamberStore } from '../server/reactionChamber/reactionChamberStore.ts';
import { InteractionStudioStore } from '../server/interactionStudio/interactionStudioStore.ts';

async function main() {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'mcp-oauth-test-'));
  const prevAppUrl = process.env['APP_URL'];
  const prevPass = process.env['MCP_ADMIN_PASSCODE'];
  delete process.env['MCP_ADMIN_PASSCODE'];
  process.env['APP_URL'] = 'https://lab-example.run.app';

  try {
    const oauth = new McpOAuthManager(tmpDir);
    const uiBridge = new McpUiBridgeStore();
    const reactionChamberStore = new ReactionChamberStore(path.join(tmpDir, 'rc.json'));
    const interactionStudioStore = new InteractionStudioStore(
      reactionChamberStore,
      path.join(tmpDir, 'interaction-studio.json')
    );
    const mcp = new McpServerHandler({
      oauth,
      uiBridge,
      reactionChamberStore,
      interactionStudioStore,
    });

    // 1. Metadata discovery (RFC 8414 & RFC 9728)
    const asMeta = oauth.getAuthorizationServerMetadata();
    assert.equal(asMeta.issuer, 'https://lab-example.run.app');
    assert.deepEqual(asMeta.code_challenge_methods_supported, ['S256']);
    assert.equal(asMeta.authorization_endpoint, 'https://lab-example.run.app/oauth/authorize');

    const prm = oauth.getProtectedResourceMetadata();
    assert.equal(prm.resource, 'https://lab-example.run.app/mcp');
    assert.deepEqual(prm.authorization_servers, ['https://lab-example.run.app']);

    // 2. Origin allowlist & redirect URI validation
    assert.equal(isAllowedMcpOrigin('https://chatgpt.com'), true);
    assert.equal(isAllowedMcpOrigin('https://lab-example.run.app'), true);
    assert.equal(isAllowedMcpOrigin('https://evil.example'), false);
    assert.equal(isAllowedMcpOrigin('http://chatgpt.com'), false);

    assert.equal(isValidRedirectUri('https://chatgpt.com/connector_platform_oauth_redirect'), true);
    assert.equal(isValidRedirectUri('http://localhost:8080/callback'), true);
    assert.equal(isValidRedirectUri('javascript:alert(1)'), false);
    assert.equal(isValidRedirectUri('http://evil.example/callback'), false);
    assert.equal(isValidRedirectUri('https://example.com/cb#frag'), false);
    assert.equal(isValidRedirectUri('https://169.254.169.254/latest/meta-data'), false);

    // 3. RFC 7591 Dynamic Client Registration
    const badReg = oauth.registerClient({ redirect_uris: ['javascript:alert(1)'] });
    assert.equal(badReg.ok, false);
    assert.equal(badReg.status, 400);

    const reg = oauth.registerClient({
      client_name: 'ChatGPT Test Connector',
      redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
      token_endpoint_auth_method: 'none',
    });
    assert.equal(reg.ok, true);
    assert.equal(reg.status, 201);
    const clientId = String(reg.data?.['client_id']);
    const client = oauth.getClient(clientId);
    assert.ok(client);

    // 4. Owner setup & CSRF double-submit token
    assert.equal(oauth.isOwnerConfigured(), false);
    assert.equal(oauth.setupInitialOwner('short').ok, false);
    assert.equal(oauth.setupInitialOwner('StrongPass123!').ok, true);
    assert.equal(oauth.verifyOwnerPasscode('wrong'), false);
    assert.equal(oauth.verifyOwnerPasscode('StrongPass123!'), true);

    const csrf = oauth.createCsrfToken();
    assert.equal(oauth.consumeCsrfToken(csrf.token, 'wrong-nonce'), false);
    const csrf2 = oauth.createCsrfToken();
    assert.equal(oauth.consumeCsrfToken(csrf2.token, csrf2.nonce), true);
    assert.equal(oauth.consumeCsrfToken(csrf2.token, csrf2.nonce), false); // single use

    // 5. OAuth 2.1 PKCE S256 full flow + refresh rotation & reuse detection
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier, 'ascii').digest('base64url');
    const codeBad = oauth.issueAuthorizationCode({
      client_id: clientId,
      redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
      code_challenge: challenge,
      scope: ['mcp:read', 'mcp:ui', 'mcp:simulate', 'mcp:experiment', 'offline_access'],
    });
    const wrongEx = oauth.exchangeAuthorizationCode({
      code: codeBad,
      client,
      redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
      code_verifier: randomBytes(32).toString('base64url'),
    });
    assert.equal(wrongEx.ok, false);
    // Code consumed even on failure (single-use)
    const replayEx = oauth.exchangeAuthorizationCode({
      code: codeBad,
      client,
      redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
      code_verifier: verifier,
    });
    assert.equal(replayEx.ok, false);

    const codeGood = oauth.issueAuthorizationCode({
      client_id: clientId,
      redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
      code_challenge: challenge,
      scope: ['mcp:read', 'mcp:ui', 'mcp:simulate', 'mcp:experiment', 'offline_access'],
    });
    const okEx = oauth.exchangeAuthorizationCode({
      code: codeGood,
      client,
      redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
      code_verifier: verifier,
    });
    assert.equal(okEx.ok, true);
    assert.ok(okEx.tokens?.access_token);
    assert.ok(okEx.tokens?.refresh_token);

    const verified = oauth.verifyAccessToken(okEx.tokens!.access_token);
    assert.ok(verified);
    assert.equal(verified!.scopes.includes('mcp:simulate'), true);

    // Refresh token rotation
    const rt1 = okEx.tokens!.refresh_token!;
    const rot1 = oauth.exchangeRefreshToken({ refresh_token: rt1, client });
    assert.equal(rot1.ok, true);
    const rt2 = rot1.tokens!.refresh_token!;
    assert.notEqual(rt2, rt1);

    // Replaying old refresh token rt1 triggers family revocation -> rt2 also rejected
    const reuse = oauth.exchangeRefreshToken({ refresh_token: rt1, client });
    assert.equal(reuse.ok, false);
    const afterReuse = oauth.exchangeRefreshToken({ refresh_token: rt2, client });
    assert.equal(afterReuse.ok, false);

    // 6. MCP Streamable HTTP JSON-RPC 2.0 + Scope enforcement
    const initRes = await mcp.handleJsonRpc(
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      ['mcp:read'],
      'tester'
    );
    assert.equal(initRes.status, 200);
    assert.equal((initRes.body?.['result'] as Record<string, unknown>)['protocolVersion'], '2025-06-18');

    const readOnlyList = await mcp.handleJsonRpc(
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      ['mcp:read'],
      'tester'
    );
    const readTools = ((readOnlyList.body?.['result'] as { tools: Array<{ name: string }> }).tools).map((t) => t.name);
    assert.equal(readTools.includes('ui_get_sitemap'), true);
    assert.equal(readTools.includes('run_physics_simulation'), false);
    assert.equal(readTools.includes('ui_navigate'), false);

    const deniedCall = await mcp.executeTool('run_physics_simulation', { modelId: 'projectile' }, ['mcp:read'], 'tester');
    assert.equal(deniedCall.isError, true);
    assert.match(deniedCall.content[0].text, /Insufficient OAuth scope/);

    // Full scope tool executions
    const fullScopes = ['mcp:read', 'mcp:ui', 'mcp:simulate', 'mcp:experiment'] as const;

    const sitemap = await mcp.executeTool('ui_get_sitemap', { domain: 'all' }, [...fullScopes], 'tester');
    assert.equal(sitemap.isError, false);
    assert.ok((sitemap.structuredContent as { totalRoutes: number }).totalRoutes >= 20);

    uiBridge.saveSnapshot({
      tabId: 't1',
      route: '/chemistry/lab-3d',
      title: '3D Lab',
      lang: 'vi',
      headings: ['Phòng Thí Nghiệm Hóa Học 3D'],
      buttons: [{ id: 'mix', label: 'Khuấy trộn' }],
    });
    const snapRead = await mcp.executeTool('ui_read_current_page', {}, [...fullScopes], 'tester');
    assert.equal(snapRead.isError, false);
    assert.equal((snapRead.structuredContent as { connected: boolean }).connected, true);

    // Route & button safety checks
    const navBad1 = await mcp.executeTool('ui_navigate', { route: '//evil.com' }, [...fullScopes], 'tester');
    assert.equal(navBad1.isError, true);
    const navBad2 = await mcp.executeTool('ui_navigate', { route: '/chemistry/../../etc' }, [...fullScopes], 'tester');
    assert.equal(navBad2.isError, true);
    const navBad3 = await mcp.executeTool('ui_navigate', { route: 'javascript:alert(1)' }, [...fullScopes], 'tester');
    assert.equal(navBad3.isError, true);
    const navGood = await mcp.executeTool('ui_navigate', { route: '/chemistry/titration' }, [...fullScopes], 'tester');
    assert.equal(navGood.isError, false);

    const badBtn = await mcp.executeTool('ui_dispatch_action', { action: 'click_button', target: 'Thu hồi client' }, [...fullScopes], 'tester');
    assert.equal(badBtn.isError, true);
    const okBtn = await mcp.executeTool('ui_dispatch_action', { action: 'click_button', target: 'Khuấy trộn' }, [...fullScopes], 'tester');
    assert.equal(okBtn.isError, false);

    // Physics simulation
    const phys = await mcp.executeTool('run_physics_simulation', { modelId: 'projectile', maxSamples: 8 }, [...fullScopes], 'tester');
    assert.equal(phys.isError, false);
    assert.ok((phys.structuredContent as { sampledTrajectory: unknown[] }).sampledTrajectory.length > 0);

    // 3D Chemistry Workbench experiment (FeSO4 + H2SO4 + HNO3)
    const chem = await mcp.executeTool('run_chem_lab3d_experiment', { presetId: 'feso4_h2so4_hno3' }, [...fullScopes], 'tester');
    assert.equal(chem.isError, false);
    assert.equal((chem.structuredContent as { presetId: string }).presetId, 'feso4_h2so4_hno3');

    // Titration experiment
    const titr = await mcp.executeTool('run_titration_experiment', { presetId: 'ch3cooh_naoh' }, [...fullScopes], 'tester');
    assert.equal(titr.isError, false);
    assert.ok((titr.structuredContent as { equivalencePoints: unknown[] }).equivalencePoints.length >= 1);

    // Equation validation
    const eq = await mcp.executeTool(
      'validate_chemical_equation',
      { equation: 'Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O' },
      [...fullScopes],
      'tester'
    );
    assert.equal(eq.isError, false);

    // Biology genetics cross
    const bio = await mcp.executeTool(
      'run_biology_genetics_cross',
      { mode: 'monohybrid', paternalGenotype: 'Aa', maternalGenotype: 'Aa' },
      [...fullScopes],
      'tester'
    );
    assert.equal(bio.isError, false);

    console.log('ALL MCP + OAUTH 2.1 TESTS PASSED');
  } finally {
    if (prevAppUrl === undefined) delete process.env['APP_URL'];
    else process.env['APP_URL'] = prevAppUrl;
    if (prevPass === undefined) delete process.env['MCP_ADMIN_PASSCODE'];
    else process.env['MCP_ADMIN_PASSCODE'] = prevPass;
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
