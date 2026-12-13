import { ELEMENTS } from '../../elements.ts';
import { parseChemicalFormulaScientific } from '../formulaParser.ts';
import type {
  ChemicalCompound,
  ChemicalSpecies,
  HydratedReactionRecord,
  MolecularStructure,
  ReactionChamberDatabase,
} from '../types.ts';
import type {
  CoordinateMethodLabel,
  IndicatorKind,
  ReactionCompletenessCheck,
  Vec3,
} from './types.ts';

export interface ElementVisualSpec {
  symbol: string;
  atomicNumber: number;
  cpkColor: string;
  radiusPx: number;
  electronegativity?: number;
  nameEn: string;
  nameVi: string;
}

const FALLBACK_COLORS: Record<string, string> = {
  Ag: '#CBD5E1',
  Fe: '#B45309',
  Cu: '#D97706',
  Cl: '#22C55E',
  O: '#EF4444',
  C: '#52525B',
  H: '#F8FAFC',
  S: '#EAB308',
  N: '#3B82F6',
};

export function getElementVisualSpec(symbol: string): ElementVisualSpec {
  const clean = symbol.trim();
  const key = clean.length > 0 ? clean[0].toUpperCase() + clean.slice(1).toLowerCase() : '';
  const found = key ? ELEMENTS[key] : undefined;
  if (found) {
    // Visual 2.5D ball radius scaled cleanly from covalent radius while staying legible
    const radiusPx = Math.max(13, Math.min(27, Math.round(11 + found.covalentRadius * 10)));
    return {
      symbol: found.symbol,
      atomicNumber: found.atomicNumber,
      cpkColor: found.cpkColor,
      radiusPx,
      electronegativity: found.electronegativity,
      nameEn: found.nameEn,
      nameVi: found.nameVi,
    };
  }
  return {
    symbol: clean || 'X',
    atomicNumber: 0,
    cpkColor: FALLBACK_COLORS[clean] ?? '#94A3B8',
    radiusPx: 18,
    nameEn: clean || 'Unknown',
    nameVi: clean || 'Không rõ',
  };
}

export interface DerivedStructureGeometry {
  positions: Record<number, Vec3>;
  coordinate_method: CoordinateMethodLabel;
  coordinate_note: string;
}

/**
 * Derive 2.5D-ready local coordinates strictly from Part 01 MolecularStructure records.
 * NEVER fabricates 3D coordinates when absent: uses verified 3D projection, 2D depiction,
 * or deterministic 2D topology graph layout explicitly labeled COMPUTED_2D_TOPOLOGY.
 */
export function deriveLocalCoordinatesFromP1Structure(
  structure: MolecularStructure
): DerivedStructureGeometry {
  const coord3d = structure.coordinate_records.find((r) => r.available && r.dimension === '3D');
  if (coord3d && coord3d.coordinates.length >= structure.atom_information.length) {
    const positions: Record<number, Vec3> = {};
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const pt of coord3d.coordinates) {
      cx += pt.x;
      cy += pt.y;
      cz += pt.z ?? 0;
    }
    const n = coord3d.coordinates.length || 1;
    cx /= n;
    cy /= n;
    cz /= n;
    const scale = 38;
    for (const pt of coord3d.coordinates) {
      positions[pt.atom_index] = {
        x: (pt.x - cx) * scale,
        y: (pt.y - cy) * scale,
        z: ((pt.z ?? 0) - cz) * scale,
      };
    }
    return {
      positions,
      coordinate_method: 'REFERENCE_3D_PROJECTION',
      coordinate_note: `Projected from verified Part 01 3D conformer (${coord3d.generation_method}).`,
    };
  }

  const coord2d = structure.coordinate_records.find((r) => r.available && r.dimension === '2D');
  if (coord2d && coord2d.coordinates.length >= structure.atom_information.length) {
    const positions: Record<number, Vec3> = {};
    let cx = 0;
    let cy = 0;
    for (const pt of coord2d.coordinates) {
      cx += pt.x;
      cy += pt.y;
    }
    const n = coord2d.coordinates.length || 1;
    cx /= n;
    cy /= n;
    const scale = 40;
    for (const pt of coord2d.coordinates) {
      positions[pt.atom_index] = {
        x: (pt.x - cx) * scale,
        y: (pt.y - cy) * scale,
        z: 0,
      };
    }
    return {
      positions,
      coordinate_method: 'REFERENCE_2D_DEPICTION',
      coordinate_note: `2D layout loaded from Part 01 depiction (${coord2d.generation_method}). No 3D conformer claimed.`,
    };
  }

  // Deterministic 2D planar graph layout from P1 topology (z = 0, never fabricates 3D)
  const positions: Record<number, Vec3> = {};
  const atoms = structure.atom_information;
  const bonds = structure.bond_information;
  if (atoms.length === 0) {
    return {
      positions,
      coordinate_method: 'COMPUTED_2D_TOPOLOGY',
      coordinate_note: 'Empty atom topology.',
    };
  }
  if (atoms.length === 1) {
    positions[atoms[0].atom_index] = { x: 0, y: 0, z: 0 };
    return {
      positions,
      coordinate_method: 'COMPUTED_2D_TOPOLOGY',
      coordinate_note: 'Single-atom species placed at local origin (2D topology).',
    };
  }

  // Build adjacency for deterministic radial/BFS layout
  const adj = new Map<number, number[]>();
  for (const a of atoms) adj.set(a.atom_index, []);
  for (const b of bonds) {
    adj.get(b.atom_a)?.push(b.atom_b);
    adj.get(b.atom_b)?.push(b.atom_a);
  }

  // Choose highest-degree heavy atom as root
  const sortedByDegree = [...atoms].sort((a, b) => {
    const degDiff = (adj.get(b.atom_index)?.length ?? 0) - (adj.get(a.atom_index)?.length ?? 0);
    if (degDiff !== 0) return degDiff;
    return (b.atomic_number === 1 ? 0 : 1) - (a.atomic_number === 1 ? 0 : 1);
  });

  const root = sortedByDegree[0].atom_index;
  positions[root] = { x: 0, y: 0, z: 0 };
  const visited = new Set<number>([root]);
  const queue: Array<{ idx: number; parentAngle: number | null }> = [
    { idx: root, parentAngle: null },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const neighbors = (adj.get(cur.idx) ?? []).filter((n) => !visited.has(n));
    const curPos = positions[cur.idx];
    const count = neighbors.length;
    if (count === 0) continue;

    neighbors.forEach((nIdx, k) => {
      visited.add(nIdx);
      const isH = atoms.find((a) => a.atom_index === nIdx)?.element === 'H';
      const len = isH ? 38 : 52;
      let angle: number;
      if (cur.parentAngle === null) {
        angle = (k * 2 * Math.PI) / count - Math.PI / 6;
      } else {
        const spread = count === 1 ? 0 : Math.PI * 0.78;
        const offset = count === 1 ? 0 : (k / (count - 1) - 0.5) * spread;
        angle = cur.parentAngle + offset;
      }
      positions[nIdx] = {
        x: curPos.x + Math.cos(angle) * len,
        y: curPos.y + Math.sin(angle) * len,
        z: 0,
      };
      queue.push({ idx: nIdx, parentAngle: angle });
    });
  }

  // Any disconnected atoms placed cleanly beside
  let disconnectedOffset = 0;
  for (const a of atoms) {
    if (!positions[a.atom_index]) {
      positions[a.atom_index] = { x: 64 + disconnectedOffset * 38, y: 0, z: 0 };
      disconnectedOffset += 1;
    }
  }

  // Recenter to origin
  let sx = 0;
  let sy = 0;
  const keys = Object.keys(positions).map(Number);
  for (const k of keys) {
    sx += positions[k].x;
    sy += positions[k].y;
  }
  const m = keys.length || 1;
  for (const k of keys) {
    positions[k] = {
      x: positions[k].x - sx / m,
      y: positions[k].y - sy / m,
      z: 0,
    };
  }

  return {
    positions,
    coordinate_method: 'COMPUTED_2D_TOPOLOGY',
    coordinate_note:
      '2D coordinates deterministically computed from validated Part 01 topology graph (no 3D conformer fabricated).',
  };
}

/**
 * Estimate approximate partial charge from Pauling electronegativity difference across bonded neighbors.
 */
export function computeApproximatePartialCharges(
  atoms: Array<{ uid: string; element: string; formal_charge: number }>,
  bonds: Array<{ a: string; b: string; order: number }>
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const a of atoms) result[a.uid] = a.formal_charge;

  const byUid = new Map(atoms.map((a) => [a.uid, a]));
  for (const bond of bonds) {
    if (bond.order <= 0) continue;
    const atomA = byUid.get(bond.a);
    const atomB = byUid.get(bond.b);
    if (!atomA || !atomB) continue;
    const enA = getElementVisualSpec(atomA.element).electronegativity;
    const enB = getElementVisualSpec(atomB.element).electronegativity;
    if (enA === undefined || enB === undefined) continue;
    const diff = enB - enA;
    if (Math.abs(diff) < 0.35) continue;
    const shift = Math.max(-0.38, Math.min(0.38, diff * 0.18));
    result[atomA.uid] = Number((result[atomA.uid] + shift).toFixed(2));
    result[atomB.uid] = Number((result[atomB.uid] - shift).toFixed(2));
  }
  return result;
}

/**
 * Validates that a Part 01 HydratedReactionRecord has everything needed for Part 02 playback.
 */
export function validateReactionForSimulation(
  hydrated: HydratedReactionRecord,
  db: ReactionChamberDatabase
): ReactionCompletenessCheck {
  const reactants = hydrated.participants.filter((p) => p.participant_role === 'Reactant');
  const products = hydrated.participants.filter((p) => p.participant_role === 'Product');
  const hasEquation = hydrated.equations.length > 0;
  const hasObservations =
    hydrated.physical_observations.length > 0 || hydrated.chemical_observations.length > 0;
  const hasConditions = hydrated.conditions.length > 0;

  const speciesSet = new Set(db.species.map((s) => s.id));
  const missingSpecies = hydrated.participants.filter((p) => !speciesSet.has(p.species_id));
  const warnings: string[] = [];
  const errors: string[] = [];

  if (reactants.length === 0) errors.push('Reaction has no Reactant participant records.');
  if (products.length === 0) errors.push('Reaction has no Product participant records.');
  if (!hasEquation) errors.push('Reaction has no authoritative Part 01 ReactionEquation.');
  if (missingSpecies.length > 0) {
    errors.push(`Missing ChemicalSpecies records for ${missingSpecies.length} participant(s).`);
  }
  if (!hasObservations) {
    warnings.push('No physical or chemical observations stored in Part 01 for this reaction.');
  }
  if (!hasConditions) {
    warnings.push('No experimental condition metadata stored in Part 01.');
  }
  if (hydrated.reaction.mechanism_availability === 'NOT_PROVIDED') {
    warnings.push(
      'Elementary mechanism is NOT_PROVIDED in Part 01; simulation displays an explicitly labeled conceptual sequence.'
    );
  }

  return {
    ready: errors.length === 0,
    validation_status: hydrated.reaction.validation_status,
    has_reactants: reactants.length > 0,
    has_products: products.length > 0,
    has_equation: hasEquation,
    has_structures_or_species: missingSpecies.length === 0,
    has_observations: hasObservations,
    has_conditions: hasConditions,
    mechanism_available: hydrated.reaction.mechanism_availability === 'AVAILABLE',
    warnings,
    errors,
  };
}

/**
 * Hydrates a single Reaction from the full P1 ReactionChamberDatabase on the client side.
 */
export function hydrateReactionFromDatabase(
  db: ReactionChamberDatabase,
  reactionId: string
): HydratedReactionRecord | null {
  const reaction = db.reactions.find((r) => r.id === reactionId);
  if (!reaction) return null;

  const speciesMap = new Map(db.species.map((s) => [s.id, s]));
  const compoundMap = new Map(db.compounds.map((c) => [c.id, c]));

  const participants = db.participants
    .filter((p) => p.reaction_id === reactionId)
    .map((p) => {
      const sp = speciesMap.get(p.species_id) ?? null;
      const cmp = sp?.compound_id ? compoundMap.get(sp.compound_id) ?? null : null;
      return { ...p, species: sp, compound: cmp };
    });

  const equations = db.equations.filter((e) => e.reaction_id === reactionId);
  const conditions = db.conditions.filter((c) => c.reaction_id === reactionId);
  const physical_observations = db.physical_observations.filter((o) => o.reaction_id === reactionId);
  const chemical_observations = db.chemical_observations.filter((o) => o.reaction_id === reactionId);
  const properties = db.scientific_properties.filter(
    (pr) => pr.entity_type === 'reaction' && pr.entity_id === reactionId
  );

  const sourceIds = new Set<string>(reaction.source_records);
  for (const c of conditions) sourceIds.add(c.source_reference);
  for (const o of physical_observations) sourceIds.add(o.data_source);
  for (const o of chemical_observations) sourceIds.add(o.data_source);
  const sources = db.data_sources.filter((s) => sourceIds.has(s.source_id));
  const validation_reports = db.validation_reports.filter(
    (v) => v.entity_type === 'reaction' && v.entity_id === reactionId
  );

  return {
    reaction,
    equations,
    participants,
    conditions,
    physical_observations,
    chemical_observations,
    properties,
    sources,
    validation_reports,
  };
}

export function findStructureForSpecies(
  db: ReactionChamberDatabase,
  species: ChemicalSpecies | null,
  compound: ChemicalCompound | null
): MolecularStructure | null {
  if (!species && !compound) return null;
  if (compound) {
    const byCompound = db.structures.find((s) => s.compound_id === compound.id);
    if (byCompound) return byCompound;
  }
  return null;
}

/**
 * Fallback molecular builder for monoatomic ions/solids or newly imported species without P1 MolecularStructure.
 */
export function buildConceptualAtomListFromFormula(formula: string): string[] {
  const parsed = parseChemicalFormulaScientific(formula);
  if (!parsed.valid) return [formula.replace(/[^A-Za-z]/g, '').slice(0, 2) || 'X'];
  const list: string[] = [];
  for (const [el, cnt] of Object.entries(parsed.elementCounts)) {
    for (let i = 0; i < cnt; i++) {
      list.push(el);
    }
  }
  return list.length > 0 ? list : ['X'];
}

/**
 * Approximate pH indicator color helper (strictly marked APPROXIMATE when active).
 */
export function getIndicatorSolutionColor(
  indicator: IndicatorKind,
  ph: number | undefined
): { rgba: [number, number, number, number]; label: string } | null {
  if (indicator === 'none' || ph === undefined) return null;
  if (indicator === 'phenolphthalein') {
    if (ph >= 10.0) {
      return { rgba: [236, 72, 153, 0.28], label: 'Phenolphthalein magenta-pink (basic, APPROXIMATE)' };
    }
    if (ph >= 8.2) {
      return { rgba: [244, 114, 182, 0.16], label: 'Phenolphthalein pale pink transition (pH ~8.2–10, APPROXIMATE)' };
    }
    return { rgba: [186, 230, 253, 0.05], label: 'Phenolphthalein colorless (acidic/neutral, pH < 8.2)' };
  }
  if (indicator === 'methyl_orange') {
    if (ph <= 3.1) {
      return { rgba: [239, 68, 68, 0.25], label: 'Methyl orange red (acidic pH ≤ 3.1, APPROXIMATE)' };
    }
    if (ph <= 4.4) {
      return { rgba: [249, 115, 22, 0.23], label: 'Methyl orange transition (pH 3.1–4.4, APPROXIMATE)' };
    }
    return { rgba: [250, 204, 21, 0.2], label: 'Methyl orange yellow (pH > 4.4, APPROXIMATE)' };
  }
  // universal indicator
  if (ph < 3) return { rgba: [239, 68, 68, 0.24], label: `Universal indicator red (pH ~${ph.toFixed(1)}, APPROXIMATE)` };
  if (ph < 5.5) return { rgba: [249, 115, 22, 0.22], label: `Universal indicator orange-amber (pH ~${ph.toFixed(1)}, APPROXIMATE)` };
  if (ph < 6.5) return { rgba: [234, 179, 8, 0.2], label: `Universal indicator yellow (pH ~${ph.toFixed(1)}, APPROXIMATE)` };
  if (ph <= 7.6) return { rgba: [34, 197, 94, 0.2], label: `Universal indicator green (neutral pH ~${ph.toFixed(1)}, APPROXIMATE)` };
  if (ph <= 10) return { rgba: [56, 189, 248, 0.22], label: `Universal indicator teal-blue (pH ~${ph.toFixed(1)}, APPROXIMATE)` };
  return { rgba: [139, 92, 246, 0.25], label: `Universal indicator violet (strongly basic pH ~${ph.toFixed(1)}, APPROXIMATE)` };
}
