import { MODELS_CATALOG } from '../data/catalog';
import { CONSERVATION_ENERGY_MODELS } from './families/conservationEnergy';
import { DYNAMICS_MODELS } from './families/dynamics';
import { EM_OPTICS_MODELS } from './families/emOptics';
import { FLUIDS_THERMO_WAVES_MODELS } from './families/fluidsThermoWaves';
import { KINEMATICS_1D_MODELS } from './families/kinematics1d';
import { MECHANICS_2D_MODELS } from './families/mechanics2d';
import { SimDefinition } from './types';

export const SIM_REGISTRY: Record<string, SimDefinition> = {
  ...MECHANICS_2D_MODELS,
  ...KINEMATICS_1D_MODELS,
  ...DYNAMICS_MODELS,
  ...CONSERVATION_ENERGY_MODELS,
  ...FLUIDS_THERMO_WAVES_MODELS,
  ...EM_OPTICS_MODELS,
};

export function getSimDefinition(id: string): SimDefinition {
  if (SIM_REGISTRY[id]) return SIM_REGISTRY[id];
  const fallback = SIM_REGISTRY.projectile;
  return { ...fallback, id };
}

export function getDefaultParams(def: SimDefinition): Record<string, number> {
  return def.params.reduce<Record<string, number>>((acc, p) => {
    acc[p.key] = p.default;
    return acc;
  }, {});
}

export function verifyCatalogCoverage() {
  const missing = MODELS_CATALOG.filter((m) => !SIM_REGISTRY[m.id]).map((m) => m.id);
  return { total: MODELS_CATALOG.length, covered: MODELS_CATALOG.length - missing.length, missing };
}
