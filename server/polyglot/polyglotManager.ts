import { execFile, execFileSync, spawn } from 'child_process';
import { existsSync } from 'fs';
import path from 'path';
import { MODELS_CATALOG } from '../../src/data/catalog.ts';
import { getDefaultParams, getSimDefinition } from '../../src/physics/models.ts';
import {
  auditTypeScriptCore,
  NATIVE_CPP_SUPPORTED_MODELS,
  serializeSimOutputToContract,
  validateUnifiedResult,
  type CoreAuditSummary,
  type EngineLanguage,
  type EngineRuntimeStatus,
  type UnifiedPhysicsResult,
} from '../../src/physics/polyglot/contract.ts';
import { rustWasmAdapter } from '../../src/physics/polyglot/rustWasmAdapter.ts';

const PYTHON_SCRIPT_PATH = path.resolve(process.cwd(), 'server/polyglot/pythonVerifier.py');
const CPP_SOURCE_PATH = path.resolve(process.cwd(), 'server/polyglot/cpp/physics_solver.cpp');
const CPP_BINARY_PATH = '/tmp/alpha_physics_cpp_solver';
const SUBPROCESS_TIMEOUT_MS = 5000;

export interface CrossEngineParityReport {
  modelId: string;
  primaryEngine: 'typescript';
  secondaryEngine: EngineLanguage;
  contractValidated: boolean;
  passed: boolean;
  tsLatencyMs: number;
  secondaryLatencyMs: number;
  speedupVsTs: number;
  sampleCountMatch: boolean;
  maxPositionDiff: number;
  maxEnergyDiff: number;
  summaryComparisons: Array<{
    labelEn: string;
    tsValue: number;
    secondaryValue: number;
    absDiff: number;
    relDiff: number;
    unit: string;
  }>;
  extraMeta?: Record<string, number | string | boolean>;
  error?: string;
}

export interface PolyglotBenchmarkReport {
  modelId: string;
  iterations: number;
  timestamp: string;
  results: Array<{
    engine: EngineLanguage;
    available: boolean;
    statusLabel: 'READY' | 'UNAVAILABLE' | 'DEGRADED';
    avgSolveMs: number | null;
    maxPosDivergenceVsTs: number | null;
    maxEnergyDivergenceVsTs: number | null;
    steps: number | null;
    verdict: string;
  }>;
  rule5Verdict: string;
}

function assertAllowedModelId(modelId: string): void {
  if (!/^[a-z0-9_]+$/i.test(modelId)) {
    throw new Error(`Invalid modelId format: ${modelId}`);
  }
  const exists = MODELS_CATALOG.some((m) => m.id === modelId);
  if (!exists) {
    throw new Error(`Model "${modelId}" is not in canonical MODELS_CATALOG.`);
  }
}

function runPythonWorker(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', [PYTHON_SCRIPT_PATH], {
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        reject(new Error(`Python worker timed out after ${SUBPROCESS_TIMEOUT_MS}ms`));
      }
    }, SUBPROCESS_TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0 && !stdout.trim()) {
        reject(new Error(`Python exited (${code}): ${stderr.trim() || 'no output'}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout.trim()) as Record<string, unknown>);
      } catch (e) {
        reject(new Error(`Invalid JSON from Python worker: ${String(e)} (${stdout.slice(0, 120)})`));
      }
    });

    child.stdin.write(`${JSON.stringify(payload)}\n`);
    child.stdin.end();
  });
}

function ensureCppBinaryCompiled(): { available: boolean; version: string | null; error?: string } {
  try {
    const verRaw = execFileSync('g++', ['--version'], {
      timeout: 3000,
      encoding: 'utf8',
    });
    const firstLine = verRaw.split('\n')[0]?.trim() || 'g++';
    if (!existsSync(CPP_BINARY_PATH)) {
      execFileSync('g++', ['-O2', '-std=c++17', CPP_SOURCE_PATH, '-o', CPP_BINARY_PATH], {
        timeout: 8000,
        encoding: 'utf8',
      });
    }
    return { available: existsSync(CPP_BINARY_PATH), version: firstLine };
  } catch (err) {
    return {
      available: false,
      version: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function runCppBinary(args: string[]): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    execFile(
      CPP_BINARY_PATH,
      args,
      { timeout: SUBPROCESS_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err && !stdout.trim()) {
          reject(new Error(stderr?.trim() || err.message));
          return;
        }
        try {
          resolve(JSON.parse(stdout.trim()) as Record<string, unknown>);
        } catch (e) {
          reject(new Error(`Invalid JSON from C++ solver: ${String(e)}`));
        }
      }
    );
  });
}

function compareContracts(
  tsRes: UnifiedPhysicsResult,
  secRes: UnifiedPhysicsResult
): {
  sampleCountMatch: boolean;
  maxPositionDiff: number;
  maxEnergyDiff: number;
  summaryComparisons: CrossEngineParityReport['summaryComparisons'];
} {
  const n = Math.min(tsRes.samples.length, secRes.samples.length);
  const sampleCountMatch = tsRes.samples.length === secRes.samples.length;
  let maxPosDiff = 0;
  let maxEnergyDiff = 0;

  for (let i = 0; i < n; i++) {
    const a = tsRes.samples[i];
    const b = secRes.samples[i];
    const dPos = Math.hypot(a.x - b.x, a.y - b.y);
    if (dPos > maxPosDiff) maxPosDiff = dPos;
    if (a.E !== undefined && b.E !== undefined) {
      const dE = Math.abs(a.E - b.E);
      if (dE > maxEnergyDiff) maxEnergyDiff = dE;
    }
  }

  const summaryComparisons: CrossEngineParityReport['summaryComparisons'] = [];
  for (const m of tsRes.summary) {
    const match = secRes.summary.find((s) => s.labelEn === m.labelEn);
    if (match) {
      const absDiff = Math.abs(m.value - match.value);
      const relDiff = Math.abs(m.value) < 1e-9 ? absDiff : absDiff / Math.abs(m.value);
      summaryComparisons.push({
        labelEn: m.labelEn,
        tsValue: m.value,
        secondaryValue: match.value,
        absDiff,
        relDiff,
        unit: m.unit,
      });
    }
  }

  return { sampleCountMatch, maxPositionDiff: maxPosDiff, maxEnergyDiff, summaryComparisons };
}

export class PolyglotManager {
  private cachedAudit: CoreAuditSummary | null = null;

  getWorkloadAudit(): CoreAuditSummary {
    if (!this.cachedAudit) {
      this.cachedAudit = auditTypeScriptCore();
    }
    return this.cachedAudit;
  }

  async getEngineStatuses(): Promise<EngineRuntimeStatus[]> {
    const audit = this.getWorkloadAudit();
    const tsStatus: EngineRuntimeStatus = {
      language: 'typescript',
      displayName: 'TypeScript Core Engine',
      available: true,
      statusLabel: 'READY',
      toolchainVersion: `Node ${process.version}`,
      supportedModels: MODELS_CATALOG.map((m) => m.id),
      role: 'Single central hub: 139-model registry, Unified Contract, Stage/Graphs UI & sub-millisecond solvers',
      diagnostics: `${audit.totalModels} models active (avg ${audit.avgTsLatencyMs}ms, max ${audit.maxTsLatencyMs}ms).`,
    };

    let pyStatus: EngineRuntimeStatus;
    try {
      const ping = await runPythonWorker({ action: 'ping' });
      const pyVer = typeof ping.pythonVersion === 'string' ? ping.pythonVersion : '3.11';
      const supported = Array.isArray(ping.supportedModels) ? (ping.supportedModels as string[]) : [];
      pyStatus = {
        language: 'python',
        displayName: 'Python 3.11 Verification Engine',
        available: true,
        statusLabel: 'READY',
        toolchainVersion: `Python ${pyVer} (stdlib JSON stdio)`,
        supportedModels: supported,
        role: 'Alpha scientific cross-checks, analytical parity, ODE verification & Monte Carlo perturbation sweeps',
        diagnostics: `${supported.length} priority reference solvers active over hardened stdin/stdout JSON pipe.`,
      };
    } catch (err) {
      pyStatus = {
        language: 'python',
        displayName: 'Python 3.11 Verification Engine',
        available: false,
        statusLabel: 'UNAVAILABLE',
        toolchainVersion: null,
        supportedModels: [],
        role: 'Alpha scientific verification worker',
        diagnostics: err instanceof Error ? err.message : String(err),
      };
    }

    const cppComp = ensureCppBinaryCompiled();
    const cppStatus: EngineRuntimeStatus = {
      language: 'cpp',
      displayName: 'Native C++17 Solver',
      available: cppComp.available,
      statusLabel: cppComp.available ? 'READY' : 'UNAVAILABLE',
      toolchainVersion: cppComp.version,
      supportedModels: [...NATIVE_CPP_SUPPORTED_MODELS],
      role: 'Conditional native numerical compute backend for chaotic nonlinear & multi-body ODEs',
      diagnostics: cppComp.available
        ? `Compiled binary ready (${CPP_BINARY_PATH}) for double_pendulum, orbit & 3-body gravitation.`
        : cppComp.error || 'g++ compiler unavailable',
    };

    const rustStatus = await rustWasmAdapter.getStatus();
    return [tsStatus, pyStatus, cppStatus, rustStatus];
  }

  solveTypeScriptContract(modelId: string, iterations = 1): UnifiedPhysicsResult {
    assertAllowedModelId(modelId);
    const def = getSimDefinition(modelId);
    const params = getDefaultParams(def);
    const t0 = performance.now();
    let out = def.compute(params);
    for (let i = 1; i < iterations; i++) {
      out = def.compute(params);
    }
    const elapsedMs = (performance.now() - t0) / iterations;
    return serializeSimOutputToContract(modelId, def, params, out, Number(elapsedMs.toFixed(4)));
  }

  async runPythonCrossCheck(modelId: string, iterations = 1): Promise<CrossEngineParityReport> {
    assertAllowedModelId(modelId);
    const def = getSimDefinition(modelId);
    const params = getDefaultParams(def);
    const tsContract = this.solveTypeScriptContract(modelId, 1);

    const raw = await runPythonWorker({ action: 'solve', modelId, params, iterations });
    if (!raw.ok || !raw.result) {
      throw new Error(String(raw.error ?? `Python verification unsupported for ${modelId}`));
    }
    const validation = validateUnifiedResult(raw.result);
    if (!validation.ok) {
      throw new Error(`Contract validation failed for Python output: ${validation.error}`);
    }
    const pyContract = validation.value;
    const parity = compareContracts(tsContract, pyContract);

    const maxRelSummary = parity.summaryComparisons.reduce(
      (mx, c) => Math.max(mx, c.relDiff),
      0
    );
    const passed =
      parity.maxPositionDiff < 1e-3 &&
      parity.maxEnergyDiff < 1e-2 &&
      maxRelSummary < 0.005 &&
      pyContract.checks.every((c) => c.passed);

    return {
      modelId,
      primaryEngine: 'typescript',
      secondaryEngine: 'python',
      contractValidated: true,
      passed,
      tsLatencyMs: tsContract.elapsedMs,
      secondaryLatencyMs: pyContract.elapsedMs,
      speedupVsTs: Number((tsContract.elapsedMs / Math.max(1e-4, pyContract.elapsedMs)).toFixed(2)),
      ...parity,
      extraMeta: pyContract.meta,
    };
  }

  async runCppCrossCheck(modelId: string, iterations = 1): Promise<CrossEngineParityReport> {
    assertAllowedModelId(modelId);
    if (!(NATIVE_CPP_SUPPORTED_MODELS as readonly string[]).includes(modelId)) {
      throw new Error(`Model "${modelId}" does not require native C++ offload (Rule 5: keep in TypeScript).`);
    }
    const cppComp = ensureCppBinaryCompiled();
    if (!cppComp.available) {
      throw new Error(cppComp.error || 'Native C++ solver unavailable');
    }
    const def = getSimDefinition(modelId);
    const params = getDefaultParams(def);
    const tsContract = this.solveTypeScriptContract(modelId, 1);
    const kvArgs = Object.entries(params).map(([k, v]) => `${k}=${v}`);

    const raw = await runCppBinary([modelId, String(iterations), ...kvArgs]);
    if (!raw.ok || !raw.result) {
      throw new Error(String(raw.error ?? `C++ solver error for ${modelId}`));
    }
    const validation = validateUnifiedResult(raw.result);
    if (!validation.ok) {
      throw new Error(`Contract validation failed for C++ output: ${validation.error}`);
    }
    const cppContract = validation.value;
    const parity = compareContracts(tsContract, cppContract);

    const passed =
      parity.maxPositionDiff < 1e-3 &&
      parity.maxEnergyDiff < 1e-2 &&
      cppContract.checks.every((c) => c.passed);

    return {
      modelId,
      primaryEngine: 'typescript',
      secondaryEngine: 'cpp',
      contractValidated: true,
      passed,
      tsLatencyMs: tsContract.elapsedMs,
      secondaryLatencyMs: cppContract.elapsedMs,
      speedupVsTs: Number((tsContract.elapsedMs / Math.max(1e-4, cppContract.elapsedMs)).toFixed(2)),
      ...parity,
    };
  }

  async runBenchmark(modelId: string, iterations = 25): Promise<PolyglotBenchmarkReport> {
    assertAllowedModelId(modelId);
    const clampedIters = Math.max(3, Math.min(100, Math.floor(iterations)));
    const tsContract = this.solveTypeScriptContract(modelId, clampedIters);

    const results: PolyglotBenchmarkReport['results'] = [
      {
        engine: 'typescript',
        available: true,
        statusLabel: 'READY',
        avgSolveMs: tsContract.elapsedMs,
        maxPosDivergenceVsTs: 0,
        maxEnergyDivergenceVsTs: 0,
        steps: tsContract.steps,
        verdict: tsContract.elapsedMs < 2.0 ? 'TS_FAST (<2ms)' : 'TS_HEAVY',
      },
    ];

    try {
      const py = await this.runPythonCrossCheck(modelId, Math.min(20, clampedIters));
      results.push({
        engine: 'python',
        available: true,
        statusLabel: 'READY',
        avgSolveMs: py.secondaryLatencyMs,
        maxPosDivergenceVsTs: py.maxPositionDiff,
        maxEnergyDivergenceVsTs: py.maxEnergyDiff,
        steps: tsContract.steps,
        verdict: py.passed ? 'PARITY_PASS' : 'PARITY_DIVERGED',
      });
    } catch {
      results.push({
        engine: 'python',
        available: false,
        statusLabel: 'UNAVAILABLE',
        avgSolveMs: null,
        maxPosDivergenceVsTs: null,
        maxEnergyDivergenceVsTs: null,
        steps: null,
        verdict: 'NO_PY_SOLVER (closed-form TS)',
      });
    }

    if ((NATIVE_CPP_SUPPORTED_MODELS as readonly string[]).includes(modelId)) {
      try {
        const cpp = await this.runCppCrossCheck(modelId, clampedIters);
        results.push({
          engine: 'cpp',
          available: true,
          statusLabel: 'READY',
          avgSolveMs: cpp.secondaryLatencyMs,
          maxPosDivergenceVsTs: cpp.maxPositionDiff,
          maxEnergyDivergenceVsTs: cpp.maxEnergyDiff,
          steps: tsContract.steps,
          verdict: cpp.passed ? 'NATIVE_PARITY_PASS' : 'NATIVE_DIVERGED',
        });
      } catch {
        results.push({
          engine: 'cpp',
          available: false,
          statusLabel: 'UNAVAILABLE',
          avgSolveMs: null,
          maxPosDivergenceVsTs: null,
          maxEnergyDivergenceVsTs: null,
          steps: null,
          verdict: 'CPP_UNAVAILABLE',
        });
      }
    } else {
      results.push({
        engine: 'cpp',
        available: false,
        statusLabel: 'UNAVAILABLE',
        avgSolveMs: null,
        maxPosDivergenceVsTs: null,
        maxEnergyDivergenceVsTs: null,
        steps: null,
        verdict: 'EXEMPT_BY_RULE_5',
      });
    }

    results.push({
      engine: 'rust_wasm',
      available: false,
      statusLabel: 'UNAVAILABLE',
      avgSolveMs: null,
      maxPosDivergenceVsTs: null,
      maxEnergyDivergenceVsTs: null,
      steps: null,
      verdict: 'UNAVAILABLE (no rustc/wasm-pack)',
    });

    const auditEntry = this.getWorkloadAudit().entries.find((e) => e.modelId === modelId);
    return {
      modelId,
      iterations: clampedIters,
      timestamp: new Date().toISOString(),
      results,
      rule5Verdict: auditEntry?.rule5Rationale ?? 'Keep TypeScript central hub per Rule 5.',
    };
  }
}
