import { MODELS_CATALOG } from '../data/catalog.ts';
import { CONSERVATION_ENERGY_MODELS } from './families/conservationEnergy.ts';
import { DYNAMICS_MODELS } from './families/dynamics.ts';
import { EM_OPTICS_MODELS } from './families/emOptics.ts';
import { FLUIDS_THERMO_WAVES_MODELS } from './families/fluidsThermoWaves.ts';
import { KINEMATICS_1D_MODELS } from './families/kinematics1d.ts';
import { MECHANICS_2D_MODELS } from './families/mechanics2d.ts';
import { ADVANCED_POLYGLOT_MODELS } from './families/advancedPolyglotModels.ts';
import { COMPUTATIONAL_LABS_MODELS } from './families/computationalLabs.ts';
import { MODERN_FLUIDS_RIGID_MODELS } from './families/modernFluidsRigid.ts';
import type { ParamSpec, SimDefinition } from './types.ts';

export const LEGACY_MODEL_ALIASES: Record<string, string> = {
  p41_uniform_circular: 'circular',
  p47_nonuniform_circular: 'circular_variable',
  p44_centripetal_force: 'turntable',
  p56_archimedes: 'buoyancy',
  e02_work_force: 'e01_work',
  e03_work_angle: 'e01_work',
  m05_elastic: 'collision',
  m06_inelastic: 'collision',
  m07_perfectly_inelastic: 'collision',
  m02_impulse: 'impulse',
  m03_impulse_theorem: 'impulse',
  p78_wave: 'p78_traveling_wave',
  p89_magnetic: 'p89_magnetic_force',
  p812_ac: 'p812_rlc',
  p95_snell: 'p95_refraction',
};

export const SIM_REGISTRY: Record<string, SimDefinition> = {
  ...MECHANICS_2D_MODELS,
  ...KINEMATICS_1D_MODELS,
  ...DYNAMICS_MODELS,
  ...CONSERVATION_ENERGY_MODELS,
  ...FLUIDS_THERMO_WAVES_MODELS,
  ...EM_OPTICS_MODELS,
  ...MODERN_FLUIDS_RIGID_MODELS,
  ...ADVANCED_POLYGLOT_MODELS,
  ...COMPUTATIONAL_LABS_MODELS,
};

export function resolveModelId(id: string): string {
  return LEGACY_MODEL_ALIASES[id] ?? id;
}

export function getSimDefinition(id: string): SimDefinition {
  const resolved = resolveModelId(id);
  if (SIM_REGISTRY[resolved]) return SIM_REGISTRY[resolved];
  const fallback = SIM_REGISTRY.projectile;
  return { ...fallback, id: resolved };
}

export function getDefaultParams(def: SimDefinition): Record<string, number> {
  return def.params.reduce<Record<string, number>>((acc, p) => {
    acc[p.key] = p.default;
    return acc;
  }, {});
}

export function clampCustomParamValue(spec: ParamSpec, raw: number): number {
  if (!Number.isFinite(raw)) return spec.default;
  const lo = spec.customMin ?? (spec.min > 0 ? Math.min(spec.min, 0.01) : -1e5);
  const hi = spec.customMax ?? Math.max(spec.max * 5, spec.max + 100);
  return Math.max(lo, Math.min(hi, raw));
}

export function verifyCatalogCoverage() {
  const missing = MODELS_CATALOG.filter((m) => !SIM_REGISTRY[resolveModelId(m.id)]).map((m) => m.id);
  return { total: MODELS_CATALOG.length, covered: MODELS_CATALOG.length - missing.length, missing };
}
