import { getIndicatorSolutionColor } from './structureAdapter.ts';
import type {
  BondChangeState,
  CompiledReactionSimulation,
  EvaluatedAtomFrame,
  EvaluatedBondFrame,
  EvaluatedSimulationFrame,
  IndicatorKind,
  PhysicalStageEffects,
  SimStageDefinition,
  Vec3,
} from './types.ts';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

export function findStageAtProgress(
  stages: SimStageDefinition[],
  progress: number
): SimStageDefinition {
  const p = clamp01(progress);
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    if (p <= s.t_end || i === stages.length - 1) {
      return s;
    }
  }
  return stages[0];
}

export function evaluateSimulationFrame(
  sim: CompiledReactionSimulation,
  rawProgress: number,
  clockSec = 0,
  indicator: IndicatorKind = 'none'
): EvaluatedSimulationFrame {
  const progress = clamp01(rawProgress);
  const stage = findStageAtProgress(sim.stages, progress);
  const span = Math.max(0.0001, stage.t_end - stage.t_start);
  let localT = clamp01((progress - stage.t_start) / span);

  // Reversible equilibrium oscillation in final equilibrium stage (e.g. CH3COOH <=> or Esterification <=>)
  if (stage.physical_effects.reversible_oscillation && progress >= stage.t_start + 0.01) {
    localT = 0.5 - 0.5 * Math.cos(clockSec * 1.45);
  }

  const eased = easeInOutCubic(localT);

  // Map transferred proton arcs cleanly so proton jumps along a curved 2.5D bridge
  const protonTransferUids = new Set(stage.proton_transfers.map((pt) => pt.proton_atom_uid));

  const atoms: EvaluatedAtomFrame[] = sim.atoms.map((atom) => {
    const startPos = stage.atom_positions_start[atom.atom_uid] ?? { x: 0, y: 0, z: 0 };
    const endPos = stage.atom_positions_end[atom.atom_uid] ?? startPos;
    const pos = lerpVec3(startPos, endPos, eased);

    if (protonTransferUids.has(atom.atom_uid)) {
      // Gentle parabolic arc in Y & Z during proton handoff
      const arc = Math.sin(Math.PI * eased);
      pos.y -= arc * 16;
      pos.z += arc * 18;
    }

    const cStart = stage.atom_charges_start[atom.atom_uid] ?? atom.initial_formal_charge;
    const cEnd = stage.atom_charges_end[atom.atom_uid] ?? cStart;
    const formal_charge = eased >= 0.55 ? cEnd : cStart;

    const lpStart = stage.atom_lone_pairs_start[atom.atom_uid] ?? atom.lone_pairs_initial;
    const lpEnd = stage.atom_lone_pairs_end[atom.atom_uid] ?? lpStart;
    const lone_pairs = eased >= 0.55 ? lpEnd : lpStart;

    const oxidation_state =
      atom.oxidation_state_initial !== null && atom.oxidation_state_final !== null
        ? eased >= 0.55
          ? atom.oxidation_state_final
          : atom.oxidation_state_initial
        : atom.oxidation_state_initial;

    return {
      atom,
      pos,
      formal_charge,
      lone_pairs,
      oxidation_state,
    };
  });

  const bonds: EvaluatedBondFrame[] = sim.bonds.map((bond) => {
    const bs = stage.bond_states[bond.bond_uid];
    if (!bs) {
      return {
        bond,
        visible: bond.initial_order > 0,
        order: bond.initial_order,
        opacity: bond.initial_order > 0 ? 1 : 0,
        highlight: 'UNCHANGED',
      };
    }

    let visible = bs.visible_start || bs.visible_end;
    let opacity = 1;
    let order = bs.order_start;
    const highlight: BondChangeState = bs.highlight;

    if (bs.visible_start && !bs.visible_end) {
      // Breaking bond fades & stretches out smoothly
      opacity = clamp01(1 - eased * 1.15);
      visible = opacity > 0.04;
      order = bs.order_start;
    } else if (!bs.visible_start && bs.visible_end) {
      // Forming bond fades in smoothly
      opacity = clamp01(eased * 1.2);
      visible = opacity > 0.04;
      order = Math.max(1, bs.order_end) as 0 | 1 | 2 | 3;
    } else if (!bs.visible_start && !bs.visible_end) {
      visible = false;
      opacity = 0;
      order = 0;
    } else {
      order = eased >= 0.5 ? bs.order_end : bs.order_start;
      opacity = 1;
    }

    return {
      bond,
      visible,
      order,
      opacity,
      highlight,
    };
  });

  // Interpolate physical effects from previous stage if transitioning
  const stageIdx = sim.stages.indexOf(stage);
  const prevStage = stageIdx > 0 ? sim.stages[stageIdx - 1] : stage;
  const peStart = prevStage.physical_effects;
  const peEnd = stage.physical_effects;

  const rgba: [number, number, number, number] = [
    Math.round(lerp(peStart.solution_rgba[0], peEnd.solution_rgba[0], eased)),
    Math.round(lerp(peStart.solution_rgba[1], peEnd.solution_rgba[1], eased)),
    Math.round(lerp(peStart.solution_rgba[2], peEnd.solution_rgba[2], eased)),
    Number(lerp(peStart.solution_rgba[3], peEnd.solution_rgba[3], eased).toFixed(3)),
  ];

  const implied_ph =
    peStart.implied_ph !== undefined && peEnd.implied_ph !== undefined
      ? lerp(peStart.implied_ph, peEnd.implied_ph, eased)
      : peEnd.implied_ph;

  let solution_rgba = rgba;
  let solution_color_name = peEnd.solution_color_name;
  let is_colorless = peEnd.is_colorless;

  if (indicator !== 'none' && implied_ph !== undefined) {
    const ind = getIndicatorSolutionColor(indicator, implied_ph);
    if (ind) {
      solution_rgba = ind.rgba;
      solution_color_name = ind.label;
      is_colorless = false;
    }
  }

  const physical_effects: PhysicalStageEffects = {
    ...peEnd,
    solution_rgba,
    solution_color_name,
    is_colorless,
    gas_bubbles_intensity: lerp(peStart.gas_bubbles_intensity, peEnd.gas_bubbles_intensity, eased),
    precipitate_intensity: lerp(peStart.precipitate_intensity, peEnd.precipitate_intensity, eased),
    metal_deposit_intensity: lerp(peStart.metal_deposit_intensity, peEnd.metal_deposit_intensity, eased),
    exothermic_intensity: lerp(peStart.exothermic_intensity, peEnd.exothermic_intensity, eased),
    dissolution_intensity: lerp(peStart.dissolution_intensity, peEnd.dissolution_intensity, eased),
    implied_ph,
  };

  // Determine which molecule groups are currently active in the chamber
  const isRepMode = sim.molecules.some((m) => m.group_uid.startsWith('eq_rep_'));
  const activeSet = new Set<string>();
  for (const m of sim.molecules) {
    if (m.active_phase === 'always') {
      activeSet.add(m.group_uid);
    } else if (m.active_phase === 'reactants' && progress < (isRepMode ? 0.57 : 0.65)) {
      activeSet.add(m.group_uid);
    } else if (m.active_phase === 'products' && progress >= (isRepMode ? 0.57 : 0.45)) {
      activeSet.add(m.group_uid);
    }
  }

  return {
    progress,
    effective_progress: progress,
    stage,
    stage_local_t: localT,
    atoms,
    bonds,
    active_molecule_group_uids: Array.from(activeSet),
    physical_effects,
  };
}
