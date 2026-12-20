import { randomUUID } from 'node:crypto';
import { MODELS_CATALOG } from '../../src/data/catalog.ts';
import { getDefaultParams, getSimDefinition, resolveModelId, SIM_REGISTRY } from '../../src/physics/models.ts';
import {
  LAB_INDICATORS,
  LAB_PRESETS,
  REAGENT_LIBRARY,
  addReagentToVessel,
  computeVesselMetrics,
  createEmptyVessel,
  mixBatchInVessel,
  type LabIndicatorId,
} from '../../src/chemistry/lab3d/lab3dEngine.ts';
import {
  TITRATION_INDICATORS,
  TITRATION_PRESETS,
  generateTitrationCurve,
  type IndicatorId,
  type TitrationPresetId,
} from '../../src/chemistry/titration/titrationEngine.ts';
import { simulateGeneticCross } from '../../src/biology/geneticsEngine.ts';
import type { ReactionChamberStore } from '../reactionChamber/reactionChamberStore.ts';
import type { InteractionStudioStore } from '../interactionStudio/interactionStudioStore.ts';
import type { McpOAuthManager, McpScope } from './oauthServer.ts';

export interface UiSnapshotPayload {
  tabId: string;
  route: string;
  title: string;
  lang: 'vi' | 'en';
  updatedAt: string;
  headings: string[];
  readouts: Array<{ label: string; value: string }>;
  buttons: Array<{ id: string; label: string; disabled?: boolean }>;
  controls: Array<{ id: string; label: string; type: string; value?: string }>;
  visibleTextExcerpt: string;
}

export interface UiBridgeCommand {
  id: string;
  type: 'navigate' | 'click_button' | 'set_language';
  target: string;
  createdAt: number;
}

export interface SiteMapEntry {
  route: string;
  domain: 'physics' | 'chemistry' | 'biology' | 'propulsion' | 'validation' | 'system';
  titleVi: string;
  titleEn: string;
  capabilities: string[];
}

export const SITE_MAP: SiteMapEntry[] = [
  { route: '/', domain: 'physics', titleVi: 'Trang chủ Physics Lab', titleEn: 'Physics Lab Home', capabilities: ['overview', 'catalog'] },
  { route: '/dashboard', domain: 'physics', titleVi: 'Bảng điều khiển mô phỏng Vật lý', titleEn: 'Physics Simulation Dashboard', capabilities: ['browse', 'filter', 'launch'] },
  { route: '/sims/projectile', domain: 'physics', titleVi: 'Phòng mô phỏng 142 mô hình Vật lý', titleEn: '142 Physics Simulation Models', capabilities: ['simulate', 'parameters', 'graphs', 'table', 'validation'] },
  { route: '/mechanics', domain: 'physics', titleVi: 'Phòng Cơ học chuyên sâu', titleEn: 'Mechanics Lab', capabilities: ['projectile', 'pendulum', 'friction', 'collision', 'simulate'] },
  { route: '/em', domain: 'physics', titleVi: 'Phòng Điện – Từ học', titleEn: 'Electricity & Magnetism Lab', capabilities: ['circuit', 'field', 'induction', 'simulate'] },
  { route: '/cfd', domain: 'physics', titleVi: 'Phòng CFD Thủy khí động lực học', titleEn: 'CFD Fluid Dynamics Lab', capabilities: ['flow', 'simulate'] },
  { route: '/nbody', domain: 'physics', titleVi: 'Phòng N-Body Thiên văn', titleEn: 'N-Body Orbital Lab', capabilities: ['twobody', 'threebody', 'simulate'] },
  { route: '/fea', domain: 'physics', titleVi: 'Phòng FEA Cơ học kết cấu', titleEn: 'FEA Structural Lab', capabilities: ['beam', 'truss', 'simulate'] },
  { route: '/propulsion', domain: 'propulsion', titleVi: 'Phòng Động lực học Propulsion 3D', titleEn: 'Propulsion 3D Studio', capabilities: ['vcr_engine', 'wankel', 'stirling', 'turbofan', 'ion', 'simulate'] },
  { route: '/graphs', domain: 'physics', titleVi: 'Phòng Đồ thị & Phân tích hàm số', titleEn: 'Graphs & Analysis', capabilities: ['plot', 'analyze'] },
  { route: '/validation', domain: 'validation', titleVi: 'Trung tâm kiểm chứng toán học', titleEn: 'Validation Center', capabilities: ['models', 'cfd', 'nbody', 'fea', 'em', 'mechanics'] },
  { route: '/chemistry', domain: 'chemistry', titleVi: 'Tổng quan Chemistry Lab', titleEn: 'Chemistry Lab Dashboard', capabilities: ['overview', 'navigation'] },
  { route: '/chemistry/lab-3d', domain: 'chemistry', titleVi: 'Phòng Thí Nghiệm Hóa Học 3D Đa Năng (Đợt 2)', titleEn: '3D Virtual Chemistry Workbench (Wave 2)', capabilities: ['batch_mix', 'redox_hno3', 'complexation', 'metal_plating', 'gas_jar', 'spirit_burner', 'safety_alerts'] },
  { route: '/chemistry/titration', domain: 'chemistry', titleVi: 'Chuẩn độ Acid–Base & Đường cong pH 3D', titleEn: 'Acid–Base Titration & 3D pH Lab', capabilities: ['titration', 'charge_balance', 'indicators', 'csv'] },
  { route: '/chemistry/molecules', domain: 'chemistry', titleVi: 'Studio Phân tử 3D', titleEn: '3D Molecular Studio', capabilities: ['pubchem', 'rcsb', 'vsepr', '3d_builder'] },
  { route: '/chemistry/atoms', domain: 'chemistry', titleVi: 'Phòng Nguyên tử', titleEn: 'Atoms Lab', capabilities: ['bohr', 'periodic'] },
  { route: '/chemistry/orbitals', domain: 'chemistry', titleVi: 'Phòng Orbital lượng tử', titleEn: 'Quantum Orbitals Lab', capabilities: ['wavefunction', '3d_clouds'] },
  { route: '/chemistry/compounds', domain: 'chemistry', titleVi: 'Phòng Hợp chất & Liên kết', titleEn: 'Compounds Lab', capabilities: ['bonding', 'properties'] },
  { route: '/chemistry/microworld', domain: 'chemistry', titleVi: 'Thế giới Vi mô', titleEn: 'MicroWorld Lab', capabilities: ['particles', 'kinetics'] },
  { route: '/chemistry/nuclear', domain: 'chemistry', titleVi: 'Mô phỏng Hạt nhân', titleEn: 'Nuclear Simulator', capabilities: ['decay', 'fission', 'fusion'] },
  { route: '/chemistry/radiation', domain: 'chemistry', titleVi: 'Tương tác Bức xạ', titleEn: 'Radiation Interaction Lab', capabilities: ['compton', 'photoelectric', 'attenuation'] },
  { route: '/chemistry/radiation/quarks', domain: 'chemistry', titleVi: 'Vật lý Quark', titleEn: 'Quark Physics Lab', capabilities: ['qcd', 'hadrons'] },
  { route: '/chemistry/reaction-chamber', domain: 'chemistry', titleVi: 'Buồng phản ứng & CSDL Hóa học', titleEn: 'Molecular Reaction Chamber', capabilities: ['validate_equation', 'dataset', 'adapters', 'tests'] },
  { route: '/chemistry/interaction-studio', domain: 'chemistry', titleVi: 'Interaction Studio (Vật lý & Hóa học)', titleEn: 'Interaction Studio', capabilities: ['physical_lab', 'chemical_lab', 'equations', 'constants'] },
  { route: '/biology', domain: 'biology', titleVi: 'Phòng Tế bào & Virus', titleEn: 'Cells & Viruses Lab', capabilities: ['virology', 'organelles'] },
  { route: '/biology/genetics', domain: 'biology', titleVi: 'Phòng Di truyền học & Phả hệ', titleEn: 'Genetics & Pedigree Lab', capabilities: ['mendelian_cross', 'chi_square', 'hardy_weinberg'] },
  { route: '/biology/engineering', domain: 'biology', titleVi: 'Kỹ thuật Gen (CRISPR, PCR)', titleEn: 'Genetic Engineering Lab', capabilities: ['crispr', 'pcr', 'restriction'] },
  { route: '/biology/protein', domain: 'biology', titleVi: 'Phòng Protein 3D', titleEn: 'Protein Lab', capabilities: ['rcsb', 'alphafold', 'uniprot'] },
  { route: '/biology/neuro-virology', domain: 'biology', titleVi: 'Thần kinh & Động học Virus', titleEn: 'Neuro & Virology Lab', capabilities: ['action_potential', 'kinetics'] },
  { route: '/mcp', domain: 'system', titleVi: 'Kết nối MCP & OAuth 2.1 cho ChatGPT', titleEn: 'MCP & OAuth 2.1 Settings', capabilities: ['oauth_status', 'live_ui_bridge', 'tool_tester', 'audit_log'] },
];

const SAFE_INTERNAL_ROUTE_RE = /^\/[a-zA-Z0-9/_-]{0,120}(\?[a-zA-Z0-9=&_-]{0,120})?$/;
const DANGEROUS_UI_ACTION_RE =
  /(password|passcode|mật khẩu|secret|bí mật|revoke|thu hồi|delete|xóa|logout|đăng xuất|login|đăng nhập|setup|thiết lập|sign.?out|sign.?in)/i;

function isSafeInternalRoute(route: string): boolean {
  if (!SAFE_INTERNAL_ROUTE_RE.test(route)) return false;
  if (route.startsWith('//') || route.includes('..') || route.includes('\\')) return false;
  return true;
}

export class McpUiBridgeStore {
  private latestSnapshot: UiSnapshotPayload | null = null;
  private commandQueue: UiBridgeCommand[] = [];
  private maxCommands = 30;

  saveSnapshot(payload: Partial<UiSnapshotPayload>): UiSnapshotPayload {
    const cleanStr = (v: unknown, max = 160): string =>
      typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max) : '';

    const snapshot: UiSnapshotPayload = {
      tabId: cleanStr(payload.tabId, 64) || 'default',
      route: cleanStr(payload.route, 160) || '/',
      title: cleanStr(payload.title, 160),
      lang: payload.lang === 'en' ? 'en' : 'vi',
      updatedAt: new Date().toISOString(),
      headings: Array.isArray(payload.headings)
        ? payload.headings.map((h) => cleanStr(h, 120)).filter(Boolean).slice(0, 24)
        : [],
      readouts: Array.isArray(payload.readouts)
        ? payload.readouts
            .map((r) => ({ label: cleanStr(r?.label, 80), value: cleanStr(r?.value, 120) }))
            .filter((r) => r.label || r.value)
            .slice(0, 32)
        : [],
      buttons: Array.isArray(payload.buttons)
        ? payload.buttons
            .map((b) => ({
              id: cleanStr(b?.id, 64),
              label: cleanStr(b?.label, 100),
              disabled: Boolean(b?.disabled),
            }))
            .filter((b) => b.label)
            .slice(0, 40)
        : [],
      controls: Array.isArray(payload.controls)
        ? payload.controls
            .map((c) => ({
              id: cleanStr(c?.id, 64),
              label: cleanStr(c?.label, 100),
              type: cleanStr(c?.type, 32),
              value: cleanStr(c?.value, 80),
            }))
            .filter((c) => c.label || c.id)
            .slice(0, 30)
        : [],
      visibleTextExcerpt: cleanStr(payload.visibleTextExcerpt, 2400),
    };
    this.latestSnapshot = snapshot;
    return snapshot;
  }

  getLatestSnapshot(): UiSnapshotPayload | null {
    return this.latestSnapshot;
  }

  enqueueCommand(type: UiBridgeCommand['type'], target: string): UiBridgeCommand {
    const now = Date.now();
    this.commandQueue = this.commandQueue.filter((c) => now - c.createdAt < 60_000);
    while (this.commandQueue.length >= this.maxCommands) {
      this.commandQueue.shift();
    }
    const cmd: UiBridgeCommand = {
      id: `cmd_${randomUUID().slice(0, 8)}`,
      type,
      target: target.slice(0, 160),
      createdAt: now,
    };
    this.commandQueue.push(cmd);
    return cmd;
  }

  drainCommands(): UiBridgeCommand[] {
    const now = Date.now();
    const pending = this.commandQueue.filter((c) => now - c.createdAt < 60_000);
    this.commandQueue = [];
    return pending;
  }
}

export interface McpToolDef {
  name: string;
  title: string;
  description: string;
  requiredScopes: McpScope[];
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOLS: McpToolDef[] = [
  {
    name: 'ui_get_sitemap',
    title: 'Inspect Web App Sitemap',
    description: 'Returns all pages, routes, and interactive simulation modules available across Physics, Chemistry, Biology, Propulsion, and Validation labs.',
    requiredScopes: ['mcp:read'],
    inputSchema: {
      type: 'object',
      properties: {
        domain: {
          type: 'string',
          enum: ['all', 'physics', 'chemistry', 'biology', 'propulsion', 'validation', 'system'],
          description: 'Optional domain filter.',
        },
      },
    },
  },
  {
    name: 'ui_read_current_page',
    title: 'Read Active Browser UI State',
    description: 'Reads the latest sanitized UI snapshot pushed by the user’s open browser tab (route, title, headings, live numeric readouts, buttons, controls, and visible text excerpt). Requires Live UI Bridge enabled in /#/mcp.',
    requiredScopes: ['mcp:ui'],
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'ui_navigate',
    title: 'Navigate Open Browser Tab',
    description: 'Queues a navigation command for the connected browser tab to open any valid internal route (e.g. /chemistry/lab-3d, /chemistry/titration, /sims/projectile, /biology/genetics).',
    requiredScopes: ['mcp:ui', 'mcp:experiment'],
    inputSchema: {
      type: 'object',
      required: ['route'],
      properties: {
        route: { type: 'string', description: 'Internal app route starting with /, e.g. /chemistry/lab-3d' },
      },
    },
  },
  {
    name: 'ui_dispatch_action',
    title: 'Trigger Safe UI Action',
    description: 'Dispatches an allowlisted action to the connected browser tab: click a visible button by label/id or switch language (vi/en).',
    requiredScopes: ['mcp:ui', 'mcp:experiment'],
    inputSchema: {
      type: 'object',
      required: ['action', 'target'],
      properties: {
        action: { type: 'string', enum: ['click_button', 'set_language'] },
        target: { type: 'string', description: 'Button id/visible label or language code (vi|en).' },
      },
    },
  },
  {
    name: 'list_simulations',
    title: 'Search All Lab Simulations',
    description: 'Lists and filters available Physics (142 models), Chemistry Lab 3D presets/reagents, and Titration systems.',
    requiredScopes: ['mcp:read'],
    inputSchema: {
      type: 'object',
      properties: {
        domain: { type: 'string', enum: ['all', 'physics', 'chemistry_lab3d', 'titration', 'biology'] },
        query: { type: 'string', description: 'Optional keyword search.' },
        limit: { type: 'number', description: 'Maximum results (default 25, max 100).' },
      },
    },
  },
  {
    name: 'run_physics_simulation',
    title: 'Run Physics Simulation Model',
    description: 'Executes any of the 142 deterministic Physics Lab solvers with optional parameter overrides and returns summary metrics, analytical checks, and sampled trajectory data.',
    requiredScopes: ['mcp:simulate'],
    inputSchema: {
      type: 'object',
      required: ['modelId'],
      properties: {
        modelId: { type: 'string', description: 'Model ID from list_simulations, e.g. projectile, pendulum, spring, collision, p812_rlc.' },
        params: { type: 'object', description: 'Optional numeric parameter overrides keyed by parameter name.' },
        maxSamples: { type: 'number', description: 'Max trajectory points returned (default 15, max 40).' },
      },
    },
  },
  {
    name: 'run_chem_lab3d_experiment',
    title: 'Run 3D Chemistry Workbench Experiment',
    description: 'Runs a preset or custom multi-reagent batch mix (e.g. FeSO4 + H2SO4 + HNO3, Cu + conc. HNO3, Fe2O3 + HNO3, CuSO4 + NH3, FeCl3 + KSCN, Fe + CuSO4) using the real chemistry engine. Returns pH, temperature, enthalpy, gas (NO2/NO/CO2/H2), precipitate, plated metal, oxidation-state deltas, and RSC safety alerts.',
    requiredScopes: ['mcp:simulate'],
    inputSchema: {
      type: 'object',
      properties: {
        presetId: { type: 'string', description: 'Optional preset ID from LAB_PRESETS (e.g. feso4_h2so4_hno3, cu_hno3_conc).' },
        reagents: {
          type: 'array',
          description: 'Optional list of 1–5 simultaneous reagents to mix (used if presetId omitted or to override).',
          items: {
            type: 'object',
            required: ['reagentId'],
            properties: {
              reagentId: { type: 'string', description: 'Reagent ID e.g. HNO3, H2SO4, FeSO4, Fe2SO43, FeO, Fe2O3, Cu, Fe, NH3, KSCN, AgNO3, CuSO4, HCl, NaOH, H2O.' },
              volumeMl: { type: 'number' },
              molarity: { type: 'number' },
              grams: { type: 'number' },
            },
          },
        },
        indicator: {
          type: 'string',
          enum: ['none', 'phenolphthalein', 'bromothymol_blue', 'methyl_orange', 'universal'],
        },
        initialTempC: { type: 'number' },
      },
    },
  },
  {
    name: 'run_titration_experiment',
    title: 'Run Acid–Base Titration Curve',
    description: 'Computes exact charge-balance pH titration curve, equivalence points, derivative peaks, and indicator endpoint error for any of the 6 titration systems.',
    requiredScopes: ['mcp:simulate'],
    inputSchema: {
      type: 'object',
      properties: {
        presetId: {
          type: 'string',
          enum: ['hcl_naoh', 'ch3cooh_naoh', 'h2c2o4_naoh', 'h3po4_naoh', 'nh3_hcl', 'na2co3_hcl'],
        },
        analyteMolarity: { type: 'number' },
        analyteVolMl: { type: 'number' },
        titrantMolarity: { type: 'number' },
        indicatorId: {
          type: 'string',
          enum: ['phenolphthalein', 'bromothymol_blue', 'methyl_orange', 'litmus', 'universal'],
        },
        customPka1: { type: 'number' },
      },
    },
  },
  {
    name: 'validate_chemical_equation',
    title: 'Validate Chemical Equation Balance',
    description: 'Parses and validates element & charge balance for any chemical equation using the Reaction Chamber validator.',
    requiredScopes: ['mcp:read'],
    inputSchema: {
      type: 'object',
      required: ['equation'],
      properties: {
        equation: { type: 'string', description: 'Chemical equation, e.g. Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O' },
      },
    },
  },
  {
    name: 'run_biology_genetics_cross',
    title: 'Run Genetics Cross Simulation',
    description: 'Simulates Mendelian, incomplete/codominant, dihybrid/linked, or X-linked genetic crosses returning offspring genotype & phenotype ratios.',
    requiredScopes: ['mcp:simulate'],
    inputSchema: {
      type: 'object',
      required: ['mode', 'paternalGenotype', 'maternalGenotype'],
      properties: {
        mode: { type: 'string', enum: ['monohybrid', 'dihybrid', 'sex_linked', 'abo_blood'] },
        paternalGenotype: { type: 'string', description: 'e.g. Aa, AaBb, XAY, IAi' },
        maternalGenotype: { type: 'string', description: 'e.g. Aa, AaBb, XAXa, IBi' },
        dominance: { type: 'string', enum: ['complete', 'incomplete', 'codominance'] },
        recombinationFreqPct: { type: 'number', description: '0..50 for dihybrid linkage' },
      },
    },
  },
  {
    name: 'run_reaction_chamber_tests',
    title: 'Run Reaction Chamber Test Suite',
    description: 'Executes the built-in Reaction Chamber acceptance suite and returns pass/fail verification results.',
    requiredScopes: ['mcp:experiment'],
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_mcp_audit_log',
    title: 'Read MCP Audit Log',
    description: 'Returns recent OAuth 2.1 authorization events and MCP tool invocations (secrets redacted).',
    requiredScopes: ['mcp:read'],
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Number of records (default 25, max 100).' },
      },
    },
  },
];

export interface McpRuntimeDeps {
  oauth: McpOAuthManager;
  uiBridge: McpUiBridgeStore;
  reactionChamberStore: ReactionChamberStore;
  interactionStudioStore: InteractionStudioStore;
}

export class McpServerHandler {
  private deps: McpRuntimeDeps;

  constructor(deps: McpRuntimeDeps) {
    this.deps = deps;
  }

  private hasScopes(granted: McpScope[], required: McpScope[]): boolean {
    return required.every((sc) => granted.includes(sc));
  }

  async executeTool(
    toolName: string,
    args: Record<string, unknown>,
    grantedScopes: McpScope[],
    actor: string,
    clientId?: string
  ): Promise<{ isError: boolean; content: Array<{ type: 'text'; text: string }>; structuredContent?: unknown }> {
    const def = MCP_TOOLS.find((t) => t.name === toolName);
    if (!def) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Unknown MCP tool: ${toolName}` }],
      };
    }

    if (!this.hasScopes(grantedScopes, def.requiredScopes)) {
      const missing = def.requiredScopes.filter((s) => !grantedScopes.includes(s));
      this.deps.oauth.appendAudit({
        actor,
        clientId,
        action: 'mcp_tool_denied',
        target: toolName,
        outcome: 'denied',
        detail: `Missing required OAuth scope(s): ${missing.join(', ')}`,
      });
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Insufficient OAuth scope for ${toolName}. Required: ${def.requiredScopes.join(', ')}. Missing: ${missing.join(', ')}.`,
          },
        ],
      };
    }

    try {
      const data = await this.dispatchToolBody(toolName, args);
      this.deps.oauth.appendAudit({
        actor,
        clientId,
        action: 'mcp_tool_call',
        target: toolName,
        outcome: 'success',
        detail: `Executed ${toolName} successfully.`,
      });
      return {
        isError: false,
        structuredContent: data,
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.deps.oauth.appendAudit({
        actor,
        clientId,
        action: 'mcp_tool_call',
        target: toolName,
        outcome: 'error',
        detail: msg.slice(0, 180),
      });
      return {
        isError: true,
        content: [{ type: 'text', text: `Tool error in ${toolName}: ${msg}` }],
      };
    }
  }

  private async dispatchToolBody(name: string, args: Record<string, unknown>): Promise<unknown> {
    switch (name) {
      case 'ui_get_sitemap': {
        const domain = typeof args['domain'] === 'string' ? args['domain'] : 'all';
        const routes = domain === 'all' ? SITE_MAP : SITE_MAP.filter((s) => s.domain === domain);
        return {
          totalRoutes: routes.length,
          routes,
        };
      }

      case 'ui_read_current_page': {
        const snap = this.deps.uiBridge.getLatestSnapshot();
        if (!snap) {
          return {
            connected: false,
            message:
              'No live browser snapshot received yet. Ask the user to open the app in their browser, go to /#/mcp, and enable "Live UI Bridge".',
          };
        }
        const ageMs = Date.now() - new Date(snap.updatedAt).getTime();
        return {
          connected: ageMs < 60_000,
          ageSeconds: Math.round(ageMs / 1000),
          snapshot: snap,
        };
      }

      case 'ui_navigate': {
        const route = typeof args['route'] === 'string' ? args['route'].trim() : '';
        if (!isSafeInternalRoute(route)) {
          throw new Error('Invalid route. Must be a safe internal path starting with single /.');
        }
        const cmd = this.deps.uiBridge.enqueueCommand('navigate', route);
        return {
          queued: true,
          command: cmd,
          note: 'Command queued for the active browser tab with Live UI Bridge enabled.',
        };
      }

      case 'ui_dispatch_action': {
        const action = args['action'];
        const target = typeof args['target'] === 'string' ? args['target'].trim() : '';
        if (action !== 'click_button' && action !== 'set_language') {
          throw new Error('action must be "click_button" or "set_language".');
        }
        if (action === 'set_language' && target !== 'vi' && target !== 'en') {
          throw new Error('For set_language, target must be "vi" or "en".');
        }
        if (!target || target.length > 100) {
          throw new Error('target must be 1–100 characters.');
        }
        if (action === 'click_button' && DANGEROUS_UI_ACTION_RE.test(target)) {
          throw new Error('Blocked sensitive UI action (auth/destructive controls cannot be clicked remotely).');
        }
        const cmd = this.deps.uiBridge.enqueueCommand(action, target);
        return {
          queued: true,
          command: cmd,
        };
      }

      case 'list_simulations': {
        const domain = typeof args['domain'] === 'string' ? args['domain'] : 'all';
        const q = typeof args['query'] === 'string' ? args['query'].trim().toLowerCase() : '';
        const limit = Math.max(1, Math.min(100, Number(args['limit'] || 25)));
        const matches = (text: string) => !q || text.toLowerCase().includes(q);

        const result: Record<string, unknown> = {};
        if (domain === 'all' || domain === 'physics') {
          const physics = MODELS_CATALOG.filter((m) =>
            matches(`${m.id} ${m.name} ${m.nameEn} ${m.category} ${m.categoryEn}`)
          ).slice(0, limit);
          result['physics'] = physics.map((m) => ({
            id: m.id,
            name: m.name,
            nameEn: m.nameEn,
            category: m.categoryEn,
            route: `/sims/${m.id}`,
          }));
          result['physicsTotal'] = MODELS_CATALOG.length;
        }
        if (domain === 'all' || domain === 'chemistry_lab3d') {
          result['chemistryLab3dPresets'] = LAB_PRESETS.filter((p) =>
            matches(`${p.id} ${p.title.vi} ${p.title.en} ${p.summary.en}`)
          ).map((p) => ({ id: p.id, tier: p.tier, titleVi: p.title.vi, titleEn: p.title.en }));
          result['chemistryLab3dReagents'] = REAGENT_LIBRARY.filter((r) =>
            matches(`${r.id} ${r.formula} ${r.name.vi} ${r.name.en} ${r.category}`)
          ).map((r) => ({ id: r.id, formula: r.formula, category: r.category, phase: r.phase, defaultMolarity: r.defaultMolarity, maxMolarity: r.maxMolarity }));
        }
        if (domain === 'all' || domain === 'titration') {
          result['titrationPresets'] = TITRATION_PRESETS.filter((p) =>
            matches(`${p.id} ${p.title.vi} ${p.title.en} ${p.equation}`)
          ).map((p) => ({ id: p.id, titleEn: p.title.en, equation: p.equation, defaultIndicator: p.recommendedIndicator }));
        }
        if (domain === 'all' || domain === 'biology') {
          result['biologyRoutes'] = SITE_MAP.filter((s) => s.domain === 'biology');
        }
        return result;
      }

      case 'run_physics_simulation': {
        const rawId = typeof args['modelId'] === 'string' ? args['modelId'].trim() : '';
        const resolvedId = resolveModelId(rawId);
        if (!SIM_REGISTRY[resolvedId]) {
          throw new Error(`Physics model "${rawId}" not found. Call list_simulations(domain="physics").`);
        }
        const def = getSimDefinition(resolvedId);
        const defaults = getDefaultParams(def);
        const overrides = (args['params'] && typeof args['params'] === 'object')
          ? (args['params'] as Record<string, unknown>)
          : {};
        const merged: Record<string, number> = { ...defaults };
        for (const p of def.params) {
          const v = overrides[p.key];
          if (typeof v === 'number' && Number.isFinite(v)) {
            merged[p.key] = v;
          }
        }
        const output = def.compute(merged);
        const maxSamples = Math.max(2, Math.min(40, Number(args['maxSamples'] || 15)));
        const stride = Math.max(1, Math.floor(output.samples.length / maxSamples));
        const sampled = output.samples.filter((_, idx) => idx % stride === 0).slice(0, maxSamples);

        return {
          modelId: resolvedId,
          paramsUsed: merged,
          duration: output.duration,
          summary: output.summary,
          checks: output.checks.map((c) => ({
            labelEn: c.labelEn,
            analytic: c.analytic,
            numeric: c.numeric,
            relError: c.relError,
            passed: c.passed,
            unit: c.unit,
          })),
          badges: output.badges,
          sampleCount: output.samples.length,
          sampledTrajectory: sampled,
        };
      }

      case 'run_chem_lab3d_experiment': {
        const indicator = (
          typeof args['indicator'] === 'string' &&
          LAB_INDICATORS.some((i) => i.id === args['indicator'])
            ? args['indicator']
            : 'none'
        ) as LabIndicatorId;
        const initT = typeof args['initialTempC'] === 'number' && Number.isFinite(args['initialTempC'])
          ? Math.max(2, Math.min(95, args['initialTempC']))
          : 25;

        const presetId = typeof args['presetId'] === 'string' ? args['presetId'].trim() : '';
        const reagentsArg = Array.isArray(args['reagents']) ? args['reagents'] : null;

        if (reagentsArg && reagentsArg.length > 0) {
          if (reagentsArg.length > 5) {
            throw new Error('Batch mix supports at most 5 reagents at once.');
          }
          const items = reagentsArg.map((raw) => {
            const obj = (raw ?? {}) as Record<string, unknown>;
            const rid = typeof obj['reagentId'] === 'string' ? obj['reagentId'] : '';
            if (!REAGENT_LIBRARY.some((r) => r.id === rid)) {
              throw new Error(`Unknown reagentId "${rid}".`);
            }
            return {
              reagentId: rid,
              volumeMl: typeof obj['volumeMl'] === 'number' ? obj['volumeMl'] : undefined,
              molarity: typeof obj['molarity'] === 'number' ? obj['molarity'] : undefined,
              grams: typeof obj['grams'] === 'number' ? obj['grams'] : undefined,
            };
          });
          const res = mixBatchInVessel(createEmptyVessel(indicator, initT), items);
          return {
            mode: 'batch',
            reagents: items,
            events: res.events,
            totalEnthalpyKj: res.totalEnthalpyKj,
            deltaTempC: res.deltaTempC,
            metrics: res.metrics,
          };
        }

        const preset = LAB_PRESETS.find((p) => p.id === presetId) ?? LAB_PRESETS[0];
        let state = createEmptyVessel(preset.indicator, preset.initialTempC);
        const allEvents = [];
        for (const step of preset.baseAdditions) {
          const out = addReagentToVessel(state, step.reagentId, step);
          state = out.nextState;
          allEvents.push(...out.events);
        }
        return {
          mode: 'preset',
          presetId: preset.id,
          titleEn: preset.title.en,
          titleVi: preset.title.vi,
          events: allEvents,
          metrics: computeVesselMetrics(state),
          volumeMl: state.volumeMl,
          temperatureC: state.temperatureC,
        };
      }

      case 'run_titration_experiment': {
        const presetId = (
          typeof args['presetId'] === 'string' &&
          TITRATION_PRESETS.some((p) => p.id === args['presetId'])
            ? args['presetId']
            : 'hcl_naoh'
        ) as TitrationPresetId;
        const preset = TITRATION_PRESETS.find((p) => p.id === presetId) ?? TITRATION_PRESETS[0];
        const indicatorId = (
          typeof args['indicatorId'] === 'string' &&
          TITRATION_INDICATORS.some((i) => i.id === args['indicatorId'])
            ? args['indicatorId']
            : preset.recommendedIndicator
        ) as IndicatorId;

        const curve = generateTitrationCurve({
          presetId,
          analyteMolarity: typeof args['analyteMolarity'] === 'number' ? args['analyteMolarity'] : preset.defaultAnalyteMolarity,
          analyteVolMl: typeof args['analyteVolMl'] === 'number' ? args['analyteVolMl'] : preset.defaultAnalyteVolMl,
          titrantMolarity: typeof args['titrantMolarity'] === 'number' ? args['titrantMolarity'] : preset.defaultTitrantMolarity,
          indicatorId,
          customPka1: typeof args['customPka1'] === 'number' ? args['customPka1'] : undefined,
        });
        const stride = Math.max(1, Math.floor(curve.points.length / 20));
        return {
          presetId,
          equation: curve.preset.equation,
          indicator: curve.indicator.name.en,
          equivalencePoints: curve.equivalencePoints,
          indicatorEndpointVolMl: curve.indicatorEndpointVolMl,
          indicatorErrorMl: curve.indicatorErrorMl,
          indicatorErrorPct: curve.indicatorErrorPct,
          samplePoints: curve.points
            .filter((_, i) => i % stride === 0)
            .slice(0, 22)
            .map((pt) => ({ v: pt.volumeMl, pH: pt.pH, dpHdV: pt.dpHdV, hex: pt.solutionHex })),
        };
      }

      case 'validate_chemical_equation': {
        const equation = typeof args['equation'] === 'string' ? args['equation'].trim() : '';
        if (!equation || equation.length > 300) {
          throw new Error('equation must be 1–300 characters.');
        }
        return this.deps.reactionChamberStore.validateEquationPreview(equation);
      }

      case 'run_biology_genetics_cross': {
        const mode = args['mode'];
        if (mode !== 'monohybrid' && mode !== 'dihybrid' && mode !== 'sex_linked' && mode !== 'abo_blood') {
          throw new Error('mode must be monohybrid, dihybrid, sex_linked, or abo_blood.');
        }
        const paternalGenotype = typeof args['paternalGenotype'] === 'string' ? args['paternalGenotype'].trim() : '';
        const maternalGenotype = typeof args['maternalGenotype'] === 'string' ? args['maternalGenotype'].trim() : '';
        if (!paternalGenotype || !maternalGenotype) {
          throw new Error('paternalGenotype and maternalGenotype are required.');
        }
        const dominance = args['dominance'] === 'incomplete' || args['dominance'] === 'codominance'
          ? args['dominance']
          : 'complete';
        const recombinationFreqPct = typeof args['recombinationFreqPct'] === 'number'
          ? Math.max(0, Math.min(50, args['recombinationFreqPct']))
          : 50;

        return simulateGeneticCross({
          mode,
          paternalGenotype,
          maternalGenotype,
          dominance,
          recombinationFreqPct,
        });
      }

      case 'run_reaction_chamber_tests':
        return this.deps.reactionChamberStore.runAcceptanceSuite();

      case 'get_mcp_audit_log': {
        const limit = Math.max(1, Math.min(100, Number(args['limit'] || 25)));
        return { entries: this.deps.oauth.getAuditLogs(limit) };
      }

      default:
        throw new Error(`Unhandled tool: ${name}`);
    }
  }

  private listResources(grantedScopes: McpScope[]) {
    const out: Array<{ uri: string; name: string; description: string; mimeType: string }> = [];
    if (grantedScopes.includes('mcp:read')) {
      out.push(
        { uri: 'lab://ui/sitemap', name: 'Web App Sitemap', description: 'All pages, routes, and lab capabilities.', mimeType: 'application/json' },
        { uri: 'lab://catalog/physics', name: 'Physics Models Catalog', description: 'All 142 Physics Lab simulation models.', mimeType: 'application/json' },
        { uri: 'lab://catalog/chemistry-lab3d', name: 'Chemistry Lab 3D Catalog', description: '27 reagents, 19 presets, indicators.', mimeType: 'application/json' },
        { uri: 'lab://catalog/titration', name: 'Titration Lab Catalog', description: '6 acid–base titration systems & 5 indicators.', mimeType: 'application/json' },
        { uri: 'lab://catalog/reaction-chamber', name: 'Reaction Chamber Overview', description: 'Dataset stats & validation overview.', mimeType: 'application/json' },
        { uri: 'lab://catalog/interaction-studio', name: 'Interaction Studio Overview', description: 'Categories & scientific library summary.', mimeType: 'application/json' }
      );
    }
    if (grantedScopes.includes('mcp:ui')) {
      out.push({
        uri: 'lab://ui/live-snapshot',
        name: 'Active Browser UI Snapshot',
        description: 'Latest sanitized snapshot from the open browser tab.',
        mimeType: 'application/json',
      });
    }
    return out;
  }

  private readResource(uri: string, grantedScopes: McpScope[]): { uri: string; mimeType: string; text: string } {
    if (uri === 'lab://ui/live-snapshot') {
      if (!grantedScopes.includes('mcp:ui')) throw new Error('Missing scope: mcp:ui');
      const snap = this.deps.uiBridge.getLatestSnapshot();
      return { uri, mimeType: 'application/json', text: JSON.stringify(snap ?? { connected: false }, null, 2) };
    }
    if (!grantedScopes.includes('mcp:read')) throw new Error('Missing scope: mcp:read');

    switch (uri) {
      case 'lab://ui/sitemap':
        return { uri, mimeType: 'application/json', text: JSON.stringify(SITE_MAP, null, 2) };
      case 'lab://catalog/physics':
        return { uri, mimeType: 'application/json', text: JSON.stringify(MODELS_CATALOG.map((m) => ({ id: m.id, name: m.name, nameEn: m.nameEn, category: m.categoryEn })), null, 2) };
      case 'lab://catalog/chemistry-lab3d':
        return { uri, mimeType: 'application/json', text: JSON.stringify({ reagents: REAGENT_LIBRARY, presets: LAB_PRESETS, indicators: LAB_INDICATORS }, null, 2) };
      case 'lab://catalog/titration':
        return { uri, mimeType: 'application/json', text: JSON.stringify({ presets: TITRATION_PRESETS, indicators: TITRATION_INDICATORS }, null, 2) };
      case 'lab://catalog/reaction-chamber':
        return { uri, mimeType: 'application/json', text: JSON.stringify(this.deps.reactionChamberStore.getOverview(), null, 2) };
      case 'lab://catalog/interaction-studio':
        return { uri, mimeType: 'application/json', text: JSON.stringify(this.deps.interactionStudioStore.getOverviewSummary(), null, 2) };
      default:
        throw new Error(`Resource not found: ${uri}`);
    }
  }

  async handleJsonRpc(
    rpc: Record<string, unknown>,
    grantedScopes: McpScope[],
    actor: string,
    clientId?: string
  ): Promise<{ status: number; body: Record<string, unknown> | null }> {
    const id = rpc['id'] as string | number | null | undefined;
    const method = typeof rpc['method'] === 'string' ? rpc['method'] : '';
    const params = (rpc['params'] && typeof rpc['params'] === 'object')
      ? (rpc['params'] as Record<string, unknown>)
      : {};

    if (rpc['jsonrpc'] !== '2.0' || !method) {
      return {
        status: 400,
        body: { jsonrpc: '2.0', id: id ?? null, error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' } },
      };
    }

    // Notifications require no JSON body
    if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      return { status: 202, body: null };
    }

    try {
      if (method === 'initialize') {
        const clientVer = typeof params['protocolVersion'] === 'string' ? params['protocolVersion'] : '2025-06-18';
        const supported = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
        const protocolVersion = supported.includes(clientVer) ? clientVer : '2025-06-18';
        return {
          status: 200,
          body: {
            jsonrpc: '2.0',
            id: id ?? null,
            result: {
              protocolVersion,
              capabilities: {
                tools: { listChanged: false },
                resources: { subscribe: false, listChanged: false },
                prompts: { listChanged: false },
              },
              serverInfo: {
                name: 'physics-chemistry-biology-lab-mcp',
                version: '1.0.0',
              },
              instructions:
                'This MCP server connects to the interactive Physics, Chemistry 3D, Titration, and Biology Lab platform. Use ui_get_sitemap and ui_read_current_page to inspect the web UI, ui_navigate/ui_dispatch_action to control the browser tab, and run_physics_simulation / run_chem_lab3d_experiment / run_titration_experiment / run_biology_genetics_cross to execute real simulations.',
            },
          },
        };
      }

      if (method === 'ping') {
        return { status: 200, body: { jsonrpc: '2.0', id: id ?? null, result: {} } };
      }

      if (method === 'tools/list') {
        const visibleTools = MCP_TOOLS.filter((t) => this.hasScopes(grantedScopes, t.requiredScopes)).map((t) => ({
          name: t.name,
          title: t.title,
          description: t.description,
          inputSchema: t.inputSchema,
        }));
        return { status: 200, body: { jsonrpc: '2.0', id: id ?? null, result: { tools: visibleTools } } };
      }

      if (method === 'tools/call') {
        const toolName = typeof params['name'] === 'string' ? params['name'] : '';
        const toolArgs = (params['arguments'] && typeof params['arguments'] === 'object')
          ? (params['arguments'] as Record<string, unknown>)
          : {};
        const out = await this.executeTool(toolName, toolArgs, grantedScopes, actor, clientId);
        return { status: 200, body: { jsonrpc: '2.0', id: id ?? null, result: out } };
      }

      if (method === 'resources/list') {
        return {
          status: 200,
          body: { jsonrpc: '2.0', id: id ?? null, result: { resources: this.listResources(grantedScopes) } },
        };
      }

      if (method === 'resources/read') {
        const uri = typeof params['uri'] === 'string' ? params['uri'] : '';
        const content = this.readResource(uri, grantedScopes);
        return { status: 200, body: { jsonrpc: '2.0', id: id ?? null, result: { contents: [content] } } };
      }

      if (method === 'prompts/list') {
        return {
          status: 200,
          body: {
            jsonrpc: '2.0',
            id: id ?? null,
            result: {
              prompts: [
                {
                  name: 'explore_hno3_redox',
                  description: 'Compare FeSO4 + H2SO4 + HNO3 vs Fe2(SO4)3 + HNO3 vs Fe2O3 + HNO3 and summarize NO2 fumes & safety alerts.',
                },
                {
                  name: 'audit_live_ui',
                  description: 'Read the currently open page via ui_read_current_page and explain active simulation readouts and next experiment options.',
                },
              ],
            },
          },
        };
      }

      if (method === 'prompts/get') {
        const promptName = typeof params['name'] === 'string' ? params['name'] : '';
        const text =
          promptName === 'explore_hno3_redox'
            ? 'Run run_chem_lab3d_experiment on feso4_h2so4_hno3, fe2so43_hno3_none, and fe2o3_hno3_compare, then compare oxidation-state changes, gas volumes, and RSC safety alerts.'
            : 'Call ui_read_current_page and ui_get_sitemap, summarize what the user is currently viewing, and suggest a quantitative simulation to run next.';
        return {
          status: 200,
          body: {
            jsonrpc: '2.0',
            id: id ?? null,
            result: {
              description: promptName,
              messages: [{ role: 'user', content: { type: 'text', text } }],
            },
          },
        };
      }

      return {
        status: 200,
        body: { jsonrpc: '2.0', id: id ?? null, error: { code: -32601, message: `Method not found: ${method}` } },
      };
    } catch (err) {
      return {
        status: 200,
        body: {
          jsonrpc: '2.0',
          id: id ?? null,
          error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
        },
      };
    }
  }
}
