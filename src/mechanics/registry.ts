import { COLLISION_LAB_DEF } from './engines/collisionEngine';
import { ENERGY_LAB_DEF } from './engines/energyEngine';
import { FRICTION_LAB_DEF } from './engines/frictionEngine';
import { PENDULUM_LAB_DEF } from './engines/pendulumEngine';
import { PROJECTILE_LAB_DEF } from './engines/projectileEngine';
import type { MechanicsLabDefinition, MechanicsLabId } from './types';

export const MECHANICS_LABS: MechanicsLabDefinition[] = [
  PROJECTILE_LAB_DEF,
  COLLISION_LAB_DEF,
  PENDULUM_LAB_DEF,
  ENERGY_LAB_DEF,
  FRICTION_LAB_DEF,
];

export const MECHANICS_LAB_BY_ID: Record<MechanicsLabId, MechanicsLabDefinition> = {
  projectile: PROJECTILE_LAB_DEF,
  collision: COLLISION_LAB_DEF,
  pendulum: PENDULUM_LAB_DEF,
  energy: ENERGY_LAB_DEF,
  friction: FRICTION_LAB_DEF,
};

export function getDefaultLabParams(def: MechanicsLabDefinition): Record<string, number> {
  return def.params.reduce<Record<string, number>>((acc, p) => {
    acc[p.key] = p.default;
    return acc;
  }, {});
}
