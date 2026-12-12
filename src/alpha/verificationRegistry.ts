import { createHash } from 'crypto';
import { MODELS_CATALOG } from '../data/catalog.ts';
import { getDefaultParams, getSimDefinition } from '../physics/models.ts';
import type { ParamSpec, SimDefinition } from '../physics/types.ts';
import { ANALYTICAL_REFS } from './modules/a2Analytical.ts';
import { BETA_SOLVERS } from './modules/a3BetaSolver.ts';
import type {
  AlphaModelVerificationConfig,
  AlphaTestCase,
  AlphaToleranceSpec,
} from './types.ts';

export const ALPHA_SOLVER_VERSION = '2.1.0';
export const ALPHA_TEST_SUITE_VERSION = 'alpha-1.0.0';

const CONSERVATIVE_MODEL_IDS = new Set([
  'projectile',
  'projectile_elevated',
  'pendulum',
  'double_pendulum',
  'spring',
  'shm',
  'orbit',
  'circular',
  'circular_variable',
  'vertical_loop',
  'p71_shm',
  'p72_spring_horiz',
  'p73_spring_vert',
  'p74_pendulum',
  'r01_rolling_incline',
  'r03_physical_pendulum',
  'a01_kepler_solar_system',
  'a02_nbody_three_body',
  'nbody_verlet',
]);

export function computeModelVersion(modelId: string, simDef: SimDefinition): string {
  const cat = MODELS_CATALOG.find((m) => m.id === modelId);
  const fingerprint = JSON.stringify({
    id: modelId,
    index: cat?.index ?? '00',
    visualMode: simDef.visualMode,
    params: simDef.params.map((p) => [p.key, p.min, p.max, p.default, p.unit]),
    formulas: simDef.formulas.map((f) => f.expr),
    computeLen: simDef.compute.toString().length,
    computeHash: createHash('sha256').update(simDef.compute.toString()).digest('hex').slice(0, 12),
  });
  const shortHash = createHash('sha256').update(fingerprint).digest('hex').slice(0, 8);
  return `1.0.${shortHash}`;
}

export function buildControlledTestCases(simDef: SimDefinition): AlphaTestCase[] {
  const base = getDefaultParams(simDef);
  const cases: AlphaTestCase[] = [
    { id: 'default', label: 'Default baseline', params: { ...base } },
  ];

  // Perturbed valid mid-high test case
  const midHigh = { ...base };
  for (const pm of simDef.params) {
    midHigh[pm.key] = Number((pm.min + (pm.max - pm.min) * 0.72).toFixed(4));
  }
  cases.push({ id: 'mid_high', label: 'Mid-high operating point', params: midHigh });

  // Boundary low & high parameter cases (avoiding degenerate singular 0 when step/min allows > 0)
  const lowCase = { ...base };
  const highCase = { ...base };
  simDef.params.forEach((pm: ParamSpec, idx: number) => {
    lowCase[pm.key] = pm.min;
    if (idx === 0) highCase[pm.key] = pm.max;
  });
  cases.push({ id: 'boundary_low', label: 'Lower valid boundary', params: lowCase, isBoundary: true });
  cases.push({ id: 'boundary_max_primary', label: 'Upper valid primary parameter', params: highCase, isExtreme: true });

  return cases;
}

export function defaultToleranceForModel(modelId: string, simDef: SimDefinition): AlphaToleranceSpec {
  const aRef = ANALYTICAL_REFS[modelId];
  const isOde =
    simDef.compute.toString().includes('integrateRK4') ||
    ['double_pendulum', 'pendulum', 'orbit', 'drag2', 'hemisphere', 'vertical_loop'].includes(modelId);

  if (aRef) {
    return {
      absTol: aRef.absTol ?? (isOde ? 0.05 : 1e-3),
      relTol: aRef.relTol ?? (isOde ? 0.02 : 0.005),
      betaRelTol: BETA_SOLVERS[modelId]?.relTol ?? 0.025,
      energyDriftTol: isOde ? 0.02 : 0.005,
      justification: aRef.toleranceReason,
    };
  }

  return {
    absTol: isOde ? 0.05 : 1e-3,
    relTol: isOde ? 0.02 : 0.01,
    betaRelTol: BETA_SOLVERS[modelId]?.relTol ?? 0.025,
    energyDriftTol: isOde ? 0.025 : 0.005,
    justification: isOde
      ? '4th-order Runge-Kutta discretization budget (≤ 2% relative drift across simulated cycles).'
      : 'Closed-form / trapezoidal floating-point and quadrature tolerance (≤ 1%).',
  };
}

export function buildModelVerificationConfig(
  modelId: string,
  simDef: SimDefinition,
  repeatRuns = 5
): AlphaModelVerificationConfig {
  const cat = MODELS_CATALOG.find((m) => m.id === modelId);
  return {
    modelId,
    category: cat?.categoryEn ?? 'Custom / Future Model',
    modelVersion: computeModelVersion(modelId, simDef),
    solverVersion: ALPHA_SOLVER_VERSION,
    solverType: 'deterministic',
    repeatRuns,
    tolerances: defaultToleranceForModel(modelId, simDef),
    hasAnalyticalRef: Boolean(ANALYTICAL_REFS[modelId]),
    hasBetaRef: Boolean(BETA_SOLVERS[modelId]),
    conservationExpectedAtDefault: CONSERVATIVE_MODEL_IDS.has(modelId),
    testCases: buildControlledTestCases(simDef),
    customAnalyticalEnabled: Boolean(ANALYTICAL_REFS[modelId]),
    customBetaEnabled: Boolean(BETA_SOLVERS[modelId]),
  };
}

export function discoverRegisteredModels(repeatRuns = 5): AlphaModelVerificationConfig[] {
  return MODELS_CATALOG.map((item) => {
    const def = getSimDefinition(item.id);
    return buildModelVerificationConfig(item.id, def, repeatRuns);
  });
}
