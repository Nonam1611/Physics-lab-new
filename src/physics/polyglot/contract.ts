import { MODELS_CATALOG } from '../../data/catalog.ts';
import { getDefaultParams, getSimDefinition } from '../models.ts';
import type {
  CheckItem,
  SimBadge,
  SimDefinition,
  SimOutput,
  SimSample,
  SummaryMetric,
  VectorArrow,
} from '../types.ts';

export type EngineLanguage = 'typescript' | 'python' | 'cpp' | 'rust_wasm';

export type WorkloadClass =
  | 'closed_form'
  | 'rk4_ode'
  | 'nonlinear_chaotic'
  | 'multi_body';

export type GovernanceRecommendation =
  | 'TS_SUFFICIENT'
  | 'VERIFY_PYTHON'
  | 'CANDIDATE_NATIVE';

export interface UnifiedPhysicsResult {
  contractVersion: '1.0';
  modelId: string;
  engine: EngineLanguage;
  solverName: string;
  duration: number;
  steps: number;
  elapsedMs: number;
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number };
  samples: SimSample[];
  vectorFrames: VectorArrow[][];
  checks: CheckItem[];
  badges?: SimBadge[];
  summary: SummaryMetric[];
  meta?: Record<string, number | string | boolean>;
}

export interface PolyglotSolveRequest {
  modelId: string;
  params: Record<string, number>;
  steps?: number;
}

export interface EngineRuntimeStatus {
  language: EngineLanguage;
  displayName: string;
  available: boolean;
  statusLabel: 'READY' | 'UNAVAILABLE' | 'DEGRADED';
  toolchainVersion: string | null;
  supportedModels: string[];
  role: string;
  diagnostics: string;
}

export interface PhysicsEngineAdapter {
  readonly language: EngineLanguage;
  readonly displayName: string;
  getStatus: () => Promise<EngineRuntimeStatus> | EngineRuntimeStatus;
  supportsModel: (modelId: string) => boolean;
  solve: (req: PolyglotSolveRequest) => Promise<UnifiedPhysicsResult>;
}

export interface WorkloadAuditEntry {
  modelId: string;
  index: string;
  nameEn: string;
  categoryEn: string;
  workloadClass: WorkloadClass;
  tsLatencyMs: number;
  sampleCount: number;
  primaryEngine: 'typescript';
  recommendedVerification: 'python' | 'typescript';
  nativeCandidateEngine: 'cpp' | 'none';
  recommendation: GovernanceRecommendation;
  rule5Rationale: string;
}

export interface CoreAuditSummary {
  totalModels: number;
  closedFormCount: number;
  rk4OdeCount: number;
  nonlinearCount: number;
  multiBodyCount: number;
  tsSufficientCount: number;
  nativeCandidateCount: number;
  avgTsLatencyMs: number;
  maxTsLatencyMs: number;
  rulesEnforced: string[];
  entries: WorkloadAuditEntry[];
}

const NONLINEAR_PRIORITY_IDS = new Set([
  'double_pendulum',
  'pendulum',
  'r03_physical_pendulum',
  'drag2',
  'hemisphere',
  'vertical_loop',
]);

const MULTIBODY_PRIORITY_IDS = new Set([
  'orbit',
  'a01_kepler_solar_system',
  'a02_nbody_three_body',
  'm09_multi_body',
  'two_projectiles',
  'oblique_collision',
]);

const PYTHON_VERIFIED_SET = new Set([
  'double_pendulum',
  'orbit',
  'pendulum',
  'projectile',
  'spring',
  'f03_reynolds_flow',
  'f04_flow_obstacle',
  't01_kinetic_theory',
  't02_carnot_second_law',
  't03_heat_conduction',
  'a01_kepler_solar_system',
  'a02_nbody_three_body',
  'q05_special_relativity',
  'q06_quantum_orbital',
]);

export const NATIVE_CPP_SUPPORTED_MODELS = [
  'double_pendulum',
  'orbit',
  'a02_nbody_three_body',
] as const;

export function classifyModelWorkload(modelId: string, def: SimDefinition): WorkloadClass {
  if (MULTIBODY_PRIORITY_IDS.has(modelId)) return 'multi_body';
  if (NONLINEAR_PRIORITY_IDS.has(modelId)) return 'nonlinear_chaotic';
  const src = def.compute.toString();
  if (src.includes('integrateRK4') || src.includes('rk4Step')) return 'rk4_ode';
  return 'closed_form';
}

export function serializeSimOutputToContract(
  modelId: string,
  def: SimDefinition,
  params: Record<string, number>,
  output: SimOutput,
  elapsedMs: number,
  engine: EngineLanguage = 'typescript',
  solverName = 'TypeScript Primary Solver'
): UnifiedPhysicsResult {
  const vectorFrames: VectorArrow[][] = output.samples.map((_, idx) => output.vectorsAt(idx, params));
  return {
    contractVersion: '1.0',
    modelId,
    engine,
    solverName,
    duration: output.duration,
    steps: output.samples.length,
    elapsedMs,
    bounds: output.bounds,
    samples: output.samples,
    vectorFrames,
    checks: output.checks,
    badges: output.badges,
    summary: output.summary,
    meta: output.meta,
  };
}

export function hydrateUnifiedResult(contract: UnifiedPhysicsResult, def: SimDefinition): SimOutput {
  return {
    duration: contract.duration,
    samples: contract.samples,
    bounds: contract.bounds,
    vectorsAt: (idx: number) => contract.vectorFrames[idx] ?? [],
    checks: contract.checks,
    badges:
      contract.badges && contract.badges.length > 0
        ? contract.badges
        : [
            {
              label: `${def.id} · ${contract.solverName} (${contract.engine})`,
              labelEn: `${def.id} · ${contract.solverName} (${contract.engine})`,
              tone: contract.checks.every((c) => c.passed) ? 'ok' : 'warn',
            },
          ],
    summary: contract.summary,
    meta: {
      ...(contract.meta ?? {}),
      contractEngine: contract.engine,
      contractVersion: contract.contractVersion,
    },
  };
}

export function validateUnifiedResult(
  raw: unknown
): { ok: true; value: UnifiedPhysicsResult } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'UnifiedPhysicsResult payload is not an object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.contractVersion !== '1.0') {
    return { ok: false, error: `Unsupported contractVersion: ${String(obj.contractVersion)}` };
  }
  if (typeof obj.modelId !== 'string' || !obj.modelId) {
    return { ok: false, error: 'Missing modelId in UnifiedPhysicsResult.' };
  }
  if (!Array.isArray(obj.samples) || obj.samples.length < 2) {
    return { ok: false, error: 'UnifiedPhysicsResult.samples must contain at least 2 states.' };
  }
  if (!obj.bounds || typeof obj.bounds !== 'object') {
    return { ok: false, error: 'Missing bounds in UnifiedPhysicsResult.' };
  }
  const b = obj.bounds as Record<string, unknown>;
  for (const k of ['xMin', 'xMax', 'yMin', 'yMax']) {
    if (typeof b[k] !== 'number' || !Number.isFinite(b[k] as number)) {
      return { ok: false, error: `Non-finite bound "${k}" in UnifiedPhysicsResult.` };
    }
  }
  for (let i = 0; i < obj.samples.length; i++) {
    const s = obj.samples[i] as Record<string, unknown>;
    for (const reqKey of ['t', 'x', 'y', 'vx', 'vy', 'speed']) {
      if (typeof s?.[reqKey] !== 'number' || !Number.isFinite(s[reqKey] as number)) {
        return {
          ok: false,
          error: `Sample[${i}].${reqKey} is non-finite (${String(s?.[reqKey])}).`,
        };
      }
    }
  }
  if (!Array.isArray(obj.summary)) {
    return { ok: false, error: 'Missing summary metrics array.' };
  }
  for (const m of obj.summary as Array<Record<string, unknown>>) {
    if (typeof m?.value !== 'number' || !Number.isFinite(m.value)) {
      return { ok: false, error: `Summary metric "${String(m?.labelEn)}" is non-finite.` };
    }
  }
  return { ok: true, value: raw as UnifiedPhysicsResult };
}

export function auditTypeScriptCore(): CoreAuditSummary {
  const entries: WorkloadAuditEntry[] = [];

  for (const cat of MODELS_CATALOG) {
    const def = getSimDefinition(cat.id);
    const params = getDefaultParams(def);
    const t0 = performance.now();
    const out = def.compute(params);
    const elapsed = Number((performance.now() - t0).toFixed(3));
    const workloadClass = classifyModelWorkload(cat.id, def);
    const isNativeCandidate =
      (NATIVE_CPP_SUPPORTED_MODELS as readonly string[]).includes(cat.id) ||
      workloadClass === 'nonlinear_chaotic' ||
      workloadClass === 'multi_body';

    const recommendedVerification: 'python' | 'typescript' = PYTHON_VERIFIED_SET.has(cat.id)
      ? 'python'
      : 'typescript';

    let recommendation: GovernanceRecommendation = 'TS_SUFFICIENT';
    let rule5Rationale =
      'Sub-2ms closed-form or standard RK4 in TypeScript — keep TS primary per Rule 5.';

    if ((NATIVE_CPP_SUPPORTED_MODELS as readonly string[]).includes(cat.id)) {
      recommendation = 'CANDIDATE_NATIVE';
      rule5Rationale =
        'High-DOF nonlinear/orbital ODE: native C++ benchmark enabled + Python 3.11 independent verification.';
    } else if (isNativeCandidate) {
      recommendation = 'VERIFY_PYTHON';
      rule5Rationale =
        'Nonlinear/coupled dynamics: keep TS runtime solver, cross-check via Alpha & Python verification.';
    } else if (recommendedVerification === 'python') {
      recommendation = 'VERIFY_PYTHON';
      rule5Rationale =
        'Analytical/thermo/quantum model: TS sub-millisecond UI runtime + Python 3.11 scientific check.';
    }

    entries.push({
      modelId: cat.id,
      index: cat.index,
      nameEn: cat.nameEn,
      categoryEn: cat.categoryEn,
      workloadClass,
      tsLatencyMs: elapsed,
      sampleCount: out.samples.length,
      primaryEngine: 'typescript',
      recommendedVerification,
      nativeCandidateEngine: (NATIVE_CPP_SUPPORTED_MODELS as readonly string[]).includes(cat.id)
        ? 'cpp'
        : 'none',
      recommendation,
      rule5Rationale,
    });
  }

  const totalModels = entries.length;
  const closedFormCount = entries.filter((e) => e.workloadClass === 'closed_form').length;
  const rk4OdeCount = entries.filter((e) => e.workloadClass === 'rk4_ode').length;
  const nonlinearCount = entries.filter((e) => e.workloadClass === 'nonlinear_chaotic').length;
  const multiBodyCount = entries.filter((e) => e.workloadClass === 'multi_body').length;
  const tsSufficientCount = entries.filter((e) => e.recommendation === 'TS_SUFFICIENT').length;
  const nativeCandidateCount = entries.filter((e) => e.nativeCandidateEngine === 'cpp').length;
  const totalLat = entries.reduce((acc, e) => acc + e.tsLatencyMs, 0);
  const maxLat = entries.reduce((mx, e) => Math.max(mx, e.tsLatencyMs), 0);

  return {
    totalModels,
    closedFormCount,
    rk4OdeCount,
    nonlinearCount,
    multiBodyCount,
    tsSufficientCount,
    nativeCandidateCount,
    avgTsLatencyMs: Number((totalLat / Math.max(1, totalModels)).toFixed(3)),
    maxTsLatencyMs: Number(maxLat.toFixed(3)),
    rulesEnforced: [
      'Rule 1: Closed-form & standard classroom models remain pure TypeScript.',
      'Rule 2: Workload-matched language assignment (TS Hub · Python Alpha · Native C++ heavy ODE).',
      'Rule 3: All solvers serialize cleanly into UnifiedPhysicsResult v1.0.',
      'Rule 4: Alpha cross-checks independent implementations across TypeScript, Python 3.11, and C++.',
      'Rule 5: Zero redundant Rust+C++ duplicate rewrites when TypeScript or single native backend suffices.',
    ],
    entries,
  };
}
