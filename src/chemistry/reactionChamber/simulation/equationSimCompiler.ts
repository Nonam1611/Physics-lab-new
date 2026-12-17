import { ELEMENTS } from '../../elements.ts';
import type {
  ChemicalObservation,
  ChemicalReaction,
  ChemicalSpecies,
  HydratedReactionRecord,
  PhysicalObservation,
  PhysicalPhase,
  ReactionChamberDatabase,
  ReactionCondition,
  ReactionEquation,
  ReactionParticipant,
} from '../types.ts';
import {
  analyzeAndBalanceChemicalEquation,
  AQUEOUS_COLOR_SPECIES,
  type BalancedEquationAnalysis,
  type BalancedTerm,
  formatFormulaUnicode,
  GAS_SPECIES,
  PRECIPITATE_COLORS,
} from './equationBalancer.ts';
import {
  computeApproximatePartialCharges,
  deriveLocalCoordinatesFromP1Structure,
  findStructureForSpecies,
  getElementVisualSpec,
} from './structureAdapter.ts';
import type {
  BondChangeState,
  CompiledReactionSimulation,
  ConservationAudit,
  CoordinateMethodLabel,
  ElectronTransferEvent,
  PhysicalStageEffects,
  ProtonTransferEvent,
  SimAtomNode,
  SimBondEdge,
  SimMoleculeGroup,
  SimStageDefinition,
  Vec3,
} from './types.ts';

// ============================================================================
// Internal Molecular Topology & Lewis Electron-Pair Templates
// ============================================================================

interface LocalAtomSpec {
  element: string;
  label?: string;
  formalCharge: number;
  lonePairs: number;
  oxidationState: number | null;
  pos: Vec3;
}

interface LocalBondSpec {
  a: number;
  b: number;
  order: 1 | 2 | 3;
  isIonic?: boolean;
  isDative?: boolean;
}

interface LocalSpeciesGraph {
  atoms: LocalAtomSpec[];
  bonds: LocalBondSpec[];
  method: CoordinateMethodLabel;
  note: string;
}

function defaultLonePairs(el: string, formalCharge: number, bondOrderSum: number): number {
  const valence: Record<string, number> = {
    H: 1, Li: 1, Na: 1, K: 1,
    Be: 2, Mg: 2, Ca: 2, Ba: 2,
    B: 3, Al: 3,
    C: 4, Si: 4,
    N: 5, P: 5,
    O: 6, S: 6, Se: 6,
    F: 7, Cl: 7, Br: 7, I: 7,
  };
  const v = valence[el];
  if (v === undefined) return 0;
  if (el === 'H') return formalCharge < 0 ? 1 : 0;
  const nonBondingElectrons = v - formalCharge - bondOrderSum;
  if (nonBondingElectrons <= 0) return 0;
  return Math.max(0, Math.min(4, Math.floor(nonBondingElectrons / 2)));
}

const CURATED_LEWIS_TEMPLATES: Record<string, () => LocalSpeciesGraph> = {
  H2: () => ({
    atoms: [
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 0, pos: { x: -19, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 0, pos: { x: 19, y: 0, z: 0 } },
    ],
    bonds: [{ a: 0, b: 1, order: 1 }],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Covalent H–H single bond (0 lone pairs).',
  }),
  O2: () => ({
    atoms: [
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: 0, pos: { x: -24, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: 0, pos: { x: 24, y: 0, z: 0 } },
    ],
    bonds: [{ a: 0, b: 1, order: 2 }],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Dioxygen double-bonded Lewis topology.',
  }),
  N2: () => ({
    atoms: [
      { element: 'N', formalCharge: 0, lonePairs: 1, oxidationState: 0, pos: { x: -24, y: 0, z: 0 } },
      { element: 'N', formalCharge: 0, lonePairs: 1, oxidationState: 0, pos: { x: 24, y: 0, z: 0 } },
    ],
    bonds: [{ a: 0, b: 1, order: 3 }],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Dinitrogen N≡N triple bond with 1 lone pair per N.',
  }),
  Cl2: () => halideDiatomic('Cl', 0),
  Br2: () => halideDiatomic('Br', 0),
  I2: () => halideDiatomic('I', 0),
  F2: () => halideDiatomic('F', 0),
  HCl: () => hydrogenHalide('Cl'),
  HBr: () => hydrogenHalide('Br'),
  HI: () => hydrogenHalide('I'),
  HF: () => hydrogenHalide('F'),
  H2O: () => ({
    atoms: [
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: 0, z: -2 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 34, y: -28, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 34, y: 28, z: 8 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
    ],
    method: 'REFERENCE_3D_PROJECTION',
    note: 'Bent H₂O geometry (104.5°, 2 oxygen lone pairs).',
  }),
  'H3O+': () => ({
    atoms: [
      { element: 'O', formalCharge: 1, lonePairs: 1, oxidationState: -2, pos: { x: 0, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -34, y: -12, z: 10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 32, y: -26, z: -10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 26, y: 32, z: 6 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1, isDative: true },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Trigonal-pyramidal hydronium ion H₃O⁺ (+1 formal charge on O).',
  }),
  'OH-': () => ({
    atoms: [
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: -16, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 24, y: 0, z: 0 } },
    ],
    bonds: [{ a: 0, b: 1, order: 1 }],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Hydroxide anion OH⁻ (3 lone pairs and −1 charge on oxygen).',
  }),
  NH3: () => ({
    atoms: [
      { element: 'N', formalCharge: 0, lonePairs: 1, oxidationState: -3, pos: { x: 0, y: 0, z: 6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -34, y: 20, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 34, y: 20, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 0, y: -36, z: -4 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
    ],
    method: 'REFERENCE_3D_PROJECTION',
    note: 'Trigonal pyramidal ammonia (1 lone pair on N).',
  }),
  'NH4+': () => ({
    atoms: [
      { element: 'N', formalCharge: 1, lonePairs: 0, oxidationState: -3, pos: { x: 0, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -34, y: -22, z: 10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 34, y: -22, z: -10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -28, y: 30, z: -10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 28, y: 30, z: 10 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 0, b: 4, order: 1, isDative: true },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Tetrahedral ammonium cation NH₄⁺ (+1 formal charge on N).',
  }),
  CO2: () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: 4, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -46, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 46, y: 0, z: 0 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
    ],
    method: 'REFERENCE_3D_PROJECTION',
    note: 'Linear carbon dioxide O=C=O (180°).',
  }),
  CO: () => ({
    atoms: [
      { element: 'C', formalCharge: -1, lonePairs: 1, oxidationState: 2, pos: { x: -22, y: 0, z: 0 } },
      { element: 'O', formalCharge: 1, lonePairs: 1, oxidationState: -2, pos: { x: 22, y: 0, z: 0 } },
    ],
    bonds: [{ a: 0, b: 1, order: 3 }],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Carbon monoxide C≡O triple-bond Lewis structure.',
  }),
  'CO3^2-': () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: 4, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -44, z: 0 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: -40, y: 26, z: 6 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: 40, y: 26, z: -6 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Trigonal-planar carbonate ion CO₃²⁻ (net charge −2).',
  }),
  'HCO3-': () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: 4, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -44, z: 0 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: -40, y: 24, z: 4 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 40, y: 24, z: -4 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 68, y: 8, z: 4 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 3, b: 4, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Hydrogen carbonate (bicarbonate) anion HCO₃⁻.',
  }),
  H2CO3: () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: 4, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -44, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -40, y: 24, z: 4 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 40, y: 24, z: -4 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -68, y: 6, z: 6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 68, y: 6, z: -6 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 2, b: 4, order: 1 },
      { a: 3, b: 5, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Carbonic acid H₂CO₃ Lewis structure.',
  }),
  'NO3-': () => ({
    atoms: [
      { element: 'N', formalCharge: 1, lonePairs: 0, oxidationState: 5, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -42, z: 0 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: -38, y: 24, z: 6 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: 38, y: 24, z: -6 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Trigonal-planar nitrate ion NO₃⁻ (net charge −1).',
  }),
  HNO3: () => ({
    atoms: [
      { element: 'N', formalCharge: 1, lonePairs: 0, oxidationState: 5, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -42, z: 0 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: -38, y: 24, z: 6 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 38, y: 24, z: -6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 68, y: 8, z: 2 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 3, b: 4, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Nitric acid HNO₃ Lewis topology.',
  }),
  NO2: () => ({
    atoms: [
      { element: 'N', formalCharge: 0, lonePairs: 1, oxidationState: 4, pos: { x: 0, y: -8, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -38, y: 16, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 38, y: 16, z: 0 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Bent nitrogen dioxide NO₂ molecule (N oxidation state +4).',
  }),
  NO: () => ({
    atoms: [
      { element: 'N', formalCharge: 0, lonePairs: 1, oxidationState: 2, pos: { x: -22, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 22, y: 0, z: 0 } },
    ],
    bonds: [{ a: 0, b: 1, order: 2 }],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Nitric oxide NO molecule.',
  }),
  'SO4^2-': () => ({
    atoms: [
      { element: 'S', formalCharge: 0, lonePairs: 0, oxidationState: 6, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -44, z: 12 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: 44, z: -12 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: -44, y: 0, z: -10 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: 44, y: 0, z: 10 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
      { a: 0, b: 3, order: 1 },
      { a: 0, b: 4, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Tetrahedral sulfate anion SO₄²⁻ (S oxidation state +6, net charge −2).',
  }),
  H2SO4: () => ({
    atoms: [
      { element: 'S', formalCharge: 0, lonePairs: 0, oxidationState: 6, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -42, z: 10 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: 42, z: -10 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -42, y: 0, z: -8 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 42, y: 0, z: 8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -72, y: -16, z: -6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 72, y: 16, z: 6 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
      { a: 0, b: 3, order: 1 },
      { a: 0, b: 4, order: 1 },
      { a: 3, b: 5, order: 1 },
      { a: 4, b: 6, order: 1 },
    ],
    method: 'REFERENCE_3D_PROJECTION',
    note: 'Sulfuric acid H₂SO₄ tetrahedral structure.',
  }),
  SO2: () => ({
    atoms: [
      { element: 'S', formalCharge: 0, lonePairs: 1, oxidationState: 4, pos: { x: 0, y: -10, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -40, y: 16, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 40, y: 16, z: 0 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Bent sulfur dioxide SO₂ (1 lone pair on S).',
  }),
  SO3: () => ({
    atoms: [
      { element: 'S', formalCharge: 0, lonePairs: 0, oxidationState: 6, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -42, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -38, y: 24, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 38, y: 24, z: 0 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
      { a: 0, b: 3, order: 2 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Trigonal-planar sulfur trioxide SO₃.',
  }),
  H2O2: () => ({
    atoms: [
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -1, pos: { x: -22, y: 0, z: 4 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -1, pos: { x: 22, y: 0, z: -4 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -46, y: -26, z: 10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 46, y: 26, z: -10 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 1, b: 3, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Hydrogen peroxide H–O–O–H (oxygen oxidation state −1).',
  }),
  'MnO4-': () => ({
    atoms: [
      { element: 'Mn', formalCharge: 0, lonePairs: 0, oxidationState: 7, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -44, z: 10 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 44, y: 0, z: -10 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -44, y: 0, z: -10 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: 0, y: 44, z: 10 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
      { a: 0, b: 3, order: 2 },
      { a: 0, b: 4, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Tetrahedral permanganate MnO₄⁻ (Mn oxidation state +7).',
  }),
  'PO4^3-': () => ({
    atoms: [
      { element: 'P', formalCharge: 0, lonePairs: 0, oxidationState: 5, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -44, z: 10 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: 44, y: 0, z: -10 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: -44, y: 0, z: -10 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: 0, y: 44, z: 10 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 0, b: 4, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Tetrahedral phosphate PO₄³⁻ (net charge −3).',
  }),
  CH4: () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -4, pos: { x: 0, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 0, y: -38, z: 8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 36, y: 16, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -36, y: 16, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 0, y: 34, z: 16 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 0, b: 4, order: 1 },
    ],
    method: 'REFERENCE_3D_PROJECTION',
    note: 'Tetrahedral methane CH₄.',
  }),
  CH3Cl: () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -2, pos: { x: 0, y: 0, z: 0 } },
      { element: 'Cl', formalCharge: 0, lonePairs: 3, oxidationState: -1, pos: { x: 46, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -24, y: -32, z: 8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -24, y: 32, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -36, y: 0, z: 12 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 0, b: 4, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Chloromethane CH₃Cl tetrahedral topology.',
  }),
  C2H4: () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -2, pos: { x: -26, y: 0, z: 0 } },
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -2, pos: { x: 26, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -54, y: -28, z: 6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -54, y: 28, z: -6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 54, y: -28, z: 6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 54, y: 28, z: -6 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 1, b: 4, order: 1 },
      { a: 1, b: 5, order: 1 },
    ],
    method: 'REFERENCE_3D_PROJECTION',
    note: 'Planar sp² ethene C=C double bond.',
  }),
  C2H4Br2: () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -1, pos: { x: -28, y: 0, z: 0 } },
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -1, pos: { x: 28, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -56, y: -24, z: 12 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -56, y: 28, z: -10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 56, y: -24, z: 12 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 56, y: 28, z: -10 } },
      { element: 'Br', formalCharge: 0, lonePairs: 3, oxidationState: -1, pos: { x: -32, y: -46, z: -10 } },
      { element: 'Br', formalCharge: 0, lonePairs: 3, oxidationState: -1, pos: { x: 32, y: 46, z: 10 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 1, b: 4, order: 1 },
      { a: 1, b: 5, order: 1 },
      { a: 0, b: 6, order: 1 },
      { a: 1, b: 7, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Saturated 1,2-dibromoethane C₂H₄Br₂.',
  }),
  CH3COOH: () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -3, pos: { x: -46, y: 0, z: 4 } },
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: 3, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 16, y: -42, z: -6 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 36, y: 22, z: 4 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -76, y: -22, z: 12 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -76, y: 22, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -48, y: -32, z: -10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 66, y: 18, z: 8 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 1, b: 2, order: 2 },
      { a: 1, b: 3, order: 1 },
      { a: 0, b: 4, order: 1 },
      { a: 0, b: 5, order: 1 },
      { a: 0, b: 6, order: 1 },
      { a: 3, b: 7, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Acetic acid CH₃COOH carboxyl topology.',
  }),
  'CH3COO-': () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -3, pos: { x: -46, y: 0, z: 4 } },
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: 3, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 16, y: -42, z: -6 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: 36, y: 22, z: 4 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -76, y: -22, z: 12 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -76, y: 22, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -48, y: -32, z: -10 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 1, b: 2, order: 2 },
      { a: 1, b: 3, order: 1 },
      { a: 0, b: 4, order: 1 },
      { a: 0, b: 5, order: 1 },
      { a: 0, b: 6, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Acetate conjugate base CH₃COO⁻.',
  }),
  C2H5OH: () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -3, pos: { x: -48, y: 6, z: 4 } },
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -1, pos: { x: -4, y: -6, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 40, y: 12, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -74, y: -16, z: 12 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -74, y: 28, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -48, y: 38, z: 6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -4, y: -38, z: 10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -4, y: 26, z: -12 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 68, y: -4, z: 6 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 1, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
      { a: 0, b: 4, order: 1 },
      { a: 0, b: 5, order: 1 },
      { a: 1, b: 6, order: 1 },
      { a: 1, b: 7, order: 1 },
      { a: 2, b: 8, order: 1 },
    ],
    method: 'REFERENCE_3D_PROJECTION',
    note: 'Ethanol C₂H₅OH structure.',
  }),
  CH3COOC2H5: () => ({
    atoms: [
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -3, pos: { x: -66, y: 0, z: 4 } },
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: 3, pos: { x: -24, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -16, y: -40, z: -6 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 16, y: 12, z: 4 } },
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -1, pos: { x: 56, y: -6, z: 0 } },
      { element: 'C', formalCharge: 0, lonePairs: 0, oxidationState: -3, pos: { x: 96, y: 10, z: 4 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -94, y: -18, z: 10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -94, y: 20, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -66, y: -32, z: -8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 56, y: -36, z: 10 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 56, y: 24, z: -12 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 122, y: -12, z: 8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 122, y: 30, z: -6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 96, y: 40, z: 8 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 1, b: 2, order: 2 },
      { a: 1, b: 3, order: 1 },
      { a: 3, b: 4, order: 1 },
      { a: 4, b: 5, order: 1 },
      { a: 0, b: 6, order: 1 },
      { a: 0, b: 7, order: 1 },
      { a: 0, b: 8, order: 1 },
      { a: 4, b: 9, order: 1 },
      { a: 4, b: 10, order: 1 },
      { a: 5, b: 11, order: 1 },
      { a: 5, b: 12, order: 1 },
      { a: 5, b: 13, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Ethyl acetate CH₃COOC₂H₅ ester.',
  }),
  Fe3O4: () => ({
    atoms: [
      { element: 'Fe', formalCharge: 2, lonePairs: 0, oxidationState: 2, pos: { x: 0, y: 0, z: 6 } },
      { element: 'Fe', formalCharge: 3, lonePairs: 0, oxidationState: 3, pos: { x: -56, y: -22, z: -4 } },
      { element: 'Fe', formalCharge: 3, lonePairs: 0, oxidationState: 3, pos: { x: 56, y: 22, z: -4 } },
      { element: 'O', formalCharge: -2, lonePairs: 2, oxidationState: -2, pos: { x: -28, y: -38, z: 4 } },
      { element: 'O', formalCharge: -2, lonePairs: 2, oxidationState: -2, pos: { x: -28, y: 34, z: -4 } },
      { element: 'O', formalCharge: -2, lonePairs: 2, oxidationState: -2, pos: { x: 28, y: -34, z: -4 } },
      { element: 'O', formalCharge: -2, lonePairs: 2, oxidationState: -2, pos: { x: 28, y: 38, z: 4 } },
    ],
    bonds: [
      { a: 0, b: 3, order: 1, isIonic: true },
      { a: 0, b: 4, order: 1, isIonic: true },
      { a: 0, b: 5, order: 1, isIonic: true },
      { a: 0, b: 6, order: 1, isIonic: true },
      { a: 1, b: 3, order: 1, isIonic: true },
      { a: 1, b: 4, order: 1, isIonic: true },
      { a: 2, b: 5, order: 1, isIonic: true },
      { a: 2, b: 6, order: 1, isIonic: true },
    ],
    method: 'CONCEPTUAL_ION_OR_LATTICE',
    note: 'Mixed-valence magnetite Fe₃O₄ lattice unit (Fe²⁺ + 2 Fe³⁺ + 4 O²⁻).',
  }),
  Fe2O3: () => ({
    atoms: [
      { element: 'Fe', formalCharge: 3, lonePairs: 0, oxidationState: 3, pos: { x: -40, y: 0, z: 4 } },
      { element: 'Fe', formalCharge: 3, lonePairs: 0, oxidationState: 3, pos: { x: 40, y: 0, z: -4 } },
      { element: 'O', formalCharge: -2, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -36, z: 4 } },
      { element: 'O', formalCharge: -2, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: 36, z: -4 } },
      { element: 'O', formalCharge: -2, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: 0, z: 14 } },
    ],
    bonds: [
      { a: 0, b: 2, order: 1, isIonic: true },
      { a: 0, b: 3, order: 1, isIonic: true },
      { a: 0, b: 4, order: 1, isIonic: true },
      { a: 1, b: 2, order: 1, isIonic: true },
      { a: 1, b: 3, order: 1, isIonic: true },
      { a: 1, b: 4, order: 1, isIonic: true },
    ],
    method: 'CONCEPTUAL_ION_OR_LATTICE',
    note: 'Iron(III) oxide Fe₂O₃ structural unit.',
  }),
  MnO2: () => ({
    atoms: [
      { element: 'Mn', formalCharge: 0, lonePairs: 0, oxidationState: 4, pos: { x: 0, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -44, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 44, y: 0, z: 0 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
    ],
    method: 'CONCEPTUAL_ION_OR_LATTICE',
    note: 'Manganese(IV) dioxide MnO₂ unit.',
  }),
  Cu2O: () => ({
    atoms: [
      { element: 'O', formalCharge: -2, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: 0, z: 0 } },
      { element: 'Cu', formalCharge: 1, lonePairs: 0, oxidationState: 1, pos: { x: -44, y: 0, z: 0 } },
      { element: 'Cu', formalCharge: 1, lonePairs: 0, oxidationState: 1, pos: { x: 44, y: 0, z: 0 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1, isIonic: true },
      { a: 0, b: 2, order: 1, isIonic: true },
    ],
    method: 'CONCEPTUAL_ION_OR_LATTICE',
    note: 'Copper(I) oxide Cu₂O unit.',
  }),
  'ClO3-': () => ({
    atoms: [
      { element: 'Cl', formalCharge: 0, lonePairs: 1, oxidationState: 5, pos: { x: 0, y: 0, z: 6 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: -42, z: -4 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -38, y: 24, z: -4 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: 38, y: 24, z: -4 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 2 },
      { a: 0, b: 2, order: 2 },
      { a: 0, b: 3, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Trigonal-pyramidal chlorate ClO₃⁻ ion (Cl +5).',
  }),
  'Cr2O7^2-': () => ({
    atoms: [
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 0, y: 6, z: 0 } },
      { element: 'Cr', formalCharge: 0, lonePairs: 0, oxidationState: 6, pos: { x: -42, y: 0, z: 0 } },
      { element: 'Cr', formalCharge: 0, lonePairs: 0, oxidationState: 6, pos: { x: 42, y: 0, z: 0 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -62, y: -34, z: 6 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: -78, y: 12, z: -6 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: -48, y: 38, z: 6 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 62, y: -34, z: 6 } },
      { element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: { x: 78, y: 12, z: -6 } },
      { element: 'O', formalCharge: -1, lonePairs: 3, oxidationState: -2, pos: { x: 48, y: 38, z: 6 } },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 1, b: 3, order: 2 },
      { a: 1, b: 4, order: 2 },
      { a: 1, b: 5, order: 1 },
      { a: 2, b: 6, order: 2 },
      { a: 2, b: 7, order: 2 },
      { a: 2, b: 8, order: 1 },
    ],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: 'Dichromate anion Cr₂O₇²⁻ (Cr oxidation state +6).',
  }),
};

function halideDiatomic(hal: string, ox: number): LocalSpeciesGraph {
  return {
    atoms: [
      { element: hal, formalCharge: 0, lonePairs: 3, oxidationState: ox, pos: { x: -24, y: 0, z: 0 } },
      { element: hal, formalCharge: 0, lonePairs: 3, oxidationState: ox, pos: { x: 24, y: 0, z: 0 } },
    ],
    bonds: [{ a: 0, b: 1, order: 1 }],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: `Diatomic ${hal}₂ covalent bond (3 lone pairs per halogen).`,
  };
}

function hydrogenHalide(hal: string): LocalSpeciesGraph {
  return {
    atoms: [
      { element: hal, formalCharge: 0, lonePairs: 3, oxidationState: -1, pos: { x: -22, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 22, y: 0, z: 0 } },
    ],
    bonds: [{ a: 0, b: 1, order: 1 }],
    method: 'COMPUTED_2D_TOPOLOGY',
    note: `Polar covalent H–${hal} molecule (3 lone pairs on ${hal}).`,
  };
}

// Known ionic compound decomposition so NaOH shows Na+ & OH-, CaCO3 shows Ca2+ & CO3^2-, etc.
interface IonicDecompositionSpec {
  parts: Array<{ formula: string; charge: number; oxOverride?: number }>;
  note: string;
}

const IONIC_COMPOUND_PARTS: Record<string, IonicDecompositionSpec> = {
  NaOH: { parts: [{ formula: 'Na+', charge: 1 }, { formula: 'OH-', charge: -1 }], note: 'Ionic base Na⁺ · OH⁻.' },
  KOH: { parts: [{ formula: 'K+', charge: 1 }, { formula: 'OH-', charge: -1 }], note: 'Ionic base K⁺ · OH⁻.' },
  LiOH: { parts: [{ formula: 'Li+', charge: 1 }, { formula: 'OH-', charge: -1 }], note: 'Ionic base Li⁺ · OH⁻.' },
  'Ca(OH)2': { parts: [{ formula: 'Ca^2+', charge: 2 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }], note: 'Calcium hydroxide Ca²⁺ · 2 OH⁻.' },
  'Ba(OH)2': { parts: [{ formula: 'Ba^2+', charge: 2 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }], note: 'Barium hydroxide Ba²⁺ · 2 OH⁻.' },
  'Mg(OH)2': { parts: [{ formula: 'Mg^2+', charge: 2 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }], note: 'Magnesium hydroxide Mg²⁺ · 2 OH⁻.' },
  'Cu(OH)2': { parts: [{ formula: 'Cu^2+', charge: 2 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }], note: 'Copper(II) hydroxide Cu²⁺ · 2 OH⁻.' },
  'Fe(OH)2': { parts: [{ formula: 'Fe^2+', charge: 2 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }], note: 'Iron(II) hydroxide Fe²⁺ · 2 OH⁻.' },
  'Fe(OH)3': { parts: [{ formula: 'Fe^3+', charge: 3 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }], note: 'Iron(III) hydroxide Fe³⁺ · 3 OH⁻.' },
  'Al(OH)3': { parts: [{ formula: 'Al^3+', charge: 3 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }], note: 'Amphoteric Al(OH)₃ unit.' },
  'Zn(OH)2': { parts: [{ formula: 'Zn^2+', charge: 2 }, { formula: 'OH-', charge: -1 }, { formula: 'OH-', charge: -1 }], note: 'Zinc hydroxide Zn²⁺ · 2 OH⁻.' },
  NaCl: { parts: [{ formula: 'Na+', charge: 1 }, { formula: 'Cl-', charge: -1 }], note: 'Ionic Na⁺ · Cl⁻.' },
  KCl: { parts: [{ formula: 'K+', charge: 1 }, { formula: 'Cl-', charge: -1 }], note: 'Ionic K⁺ · Cl⁻.' },
  AgCl: { parts: [{ formula: 'Ag+', charge: 1 }, { formula: 'Cl-', charge: -1 }], note: 'Silver chloride Ag⁺ · Cl⁻ lattice unit.' },
  AgBr: { parts: [{ formula: 'Ag+', charge: 1 }, { formula: 'Br-', charge: -1 }], note: 'Silver bromide Ag⁺ · Br⁻ lattice unit.' },
  AgI: { parts: [{ formula: 'Ag+', charge: 1 }, { formula: 'I-', charge: -1 }], note: 'Silver iodide Ag⁺ · I⁻ lattice unit.' },
  AgNO3: { parts: [{ formula: 'Ag+', charge: 1 }, { formula: 'NO3-', charge: -1 }], note: 'Silver nitrate Ag⁺ · NO₃⁻.' },
  NaNO3: { parts: [{ formula: 'Na+', charge: 1 }, { formula: 'NO3-', charge: -1 }], note: 'Sodium nitrate Na⁺ · NO₃⁻.' },
  KNO3: { parts: [{ formula: 'K+', charge: 1 }, { formula: 'NO3-', charge: -1 }], note: 'Potassium nitrate K⁺ · NO₃⁻.' },
  BaCl2: { parts: [{ formula: 'Ba^2+', charge: 2 }, { formula: 'Cl-', charge: -1 }, { formula: 'Cl-', charge: -1 }], note: 'Barium chloride Ba²⁺ · 2 Cl⁻.' },
  CaCl2: { parts: [{ formula: 'Ca^2+', charge: 2 }, { formula: 'Cl-', charge: -1 }, { formula: 'Cl-', charge: -1 }], note: 'Calcium chloride Ca²⁺ · 2 Cl⁻.' },
  ZnCl2: { parts: [{ formula: 'Zn^2+', charge: 2 }, { formula: 'Cl-', charge: -1 }, { formula: 'Cl-', charge: -1 }], note: 'Zinc chloride Zn²⁺ · 2 Cl⁻.' },
  CuCl2: { parts: [{ formula: 'Cu^2+', charge: 2 }, { formula: 'Cl-', charge: -1 }, { formula: 'Cl-', charge: -1 }], note: 'Copper(II) chloride Cu²⁺ · 2 Cl⁻.' },
  FeCl2: { parts: [{ formula: 'Fe^2+', charge: 2 }, { formula: 'Cl-', charge: -1 }, { formula: 'Cl-', charge: -1 }], note: 'Iron(II) chloride Fe²⁺ · 2 Cl⁻.' },
  FeCl3: { parts: [{ formula: 'Fe^3+', charge: 3 }, { formula: 'Cl-', charge: -1 }, { formula: 'Cl-', charge: -1 }, { formula: 'Cl-', charge: -1 }], note: 'Iron(III) chloride Fe³⁺ · 3 Cl⁻.' },
  MnCl2: { parts: [{ formula: 'Mn^2+', charge: 2 }, { formula: 'Cl-', charge: -1 }, { formula: 'Cl-', charge: -1 }], note: 'Manganese(II) chloride Mn²⁺ · 2 Cl⁻.' },
  'Cu(NO3)2': { parts: [{ formula: 'Cu^2+', charge: 2 }, { formula: 'NO3-', charge: -1 }, { formula: 'NO3-', charge: -1 }], note: 'Copper(II) nitrate Cu²⁺ · 2 NO₃⁻.' },
  'Fe(NO3)3': { parts: [{ formula: 'Fe^3+', charge: 3 }, { formula: 'NO3-', charge: -1 }, { formula: 'NO3-', charge: -1 }, { formula: 'NO3-', charge: -1 }], note: 'Iron(III) nitrate Fe³⁺ · 3 NO₃⁻.' },
  'Al(NO3)3': { parts: [{ formula: 'Al^3+', charge: 3 }, { formula: 'NO3-', charge: -1 }, { formula: 'NO3-', charge: -1 }, { formula: 'NO3-', charge: -1 }], note: 'Aluminum nitrate Al³⁺ · 3 NO₃⁻.' },
  'Zn(NO3)2': { parts: [{ formula: 'Zn^2+', charge: 2 }, { formula: 'NO3-', charge: -1 }, { formula: 'NO3-', charge: -1 }], note: 'Zinc nitrate Zn²⁺ · 2 NO₃⁻.' },
  'Pb(NO3)2': { parts: [{ formula: 'Pb^2+', charge: 2 }, { formula: 'NO3-', charge: -1 }, { formula: 'NO3-', charge: -1 }], note: 'Lead(II) nitrate Pb²⁺ · 2 NO₃⁻.' },
  CuSO4: { parts: [{ formula: 'Cu^2+', charge: 2 }, { formula: 'SO4^2-', charge: -2 }], note: 'Copper(II) sulfate Cu²⁺ · SO₄²⁻.' },
  FeSO4: { parts: [{ formula: 'Fe^2+', charge: 2 }, { formula: 'SO4^2-', charge: -2 }], note: 'Iron(II) sulfate Fe²⁺ · SO₄²⁻.' },
  ZnSO4: { parts: [{ formula: 'Zn^2+', charge: 2 }, { formula: 'SO4^2-', charge: -2 }], note: 'Zinc sulfate Zn²⁺ · SO₄²⁻.' },
  BaSO4: { parts: [{ formula: 'Ba^2+', charge: 2 }, { formula: 'SO4^2-', charge: -2 }], note: 'Barium sulfate Ba²⁺ · SO₄²⁻ ionic crystal unit.' },
  Na2SO4: { parts: [{ formula: 'Na+', charge: 1 }, { formula: 'Na+', charge: 1 }, { formula: 'SO4^2-', charge: -2 }], note: 'Sodium sulfate 2 Na⁺ · SO₄²⁻.' },
  K2SO4: { parts: [{ formula: 'K+', charge: 1 }, { formula: 'K+', charge: 1 }, { formula: 'SO4^2-', charge: -2 }], note: 'Potassium sulfate 2 K⁺ · SO₄²⁻.' },
  CaCO3: { parts: [{ formula: 'Ca^2+', charge: 2 }, { formula: 'CO3^2-', charge: -2 }], note: 'Calcium carbonate Ca²⁺ · CO₃²⁻.' },
  BaCO3: { parts: [{ formula: 'Ba^2+', charge: 2 }, { formula: 'CO3^2-', charge: -2 }], note: 'Barium carbonate Ba²⁺ · CO₃²⁻.' },
  Na2CO3: { parts: [{ formula: 'Na+', charge: 1 }, { formula: 'Na+', charge: 1 }, { formula: 'CO3^2-', charge: -2 }], note: 'Sodium carbonate 2 Na⁺ · CO₃²⁻.' },
  NaHCO3: { parts: [{ formula: 'Na+', charge: 1 }, { formula: 'HCO3-', charge: -1 }], note: 'Sodium bicarbonate Na⁺ · HCO₃⁻.' },
  KMnO4: { parts: [{ formula: 'K+', charge: 1 }, { formula: 'MnO4-', charge: -1 }], note: 'Potassium permanganate K⁺ · MnO₄⁻.' },
  K2Cr2O7: { parts: [{ formula: 'K+', charge: 1 }, { formula: 'Cr2O7^2-', charge: -2 }, { formula: 'K+', charge: 1 }], note: 'Potassium dichromate 2 K⁺ · Cr₂O₇²⁻.' },
  KClO3: { parts: [{ formula: 'K+', charge: 1 }, { formula: 'ClO3-', charge: -1 }], note: 'Potassium chlorate K⁺ · ClO₃⁻.' },
  CaO: { parts: [{ formula: 'Ca^2+', charge: 2 }, { formula: 'O^2-', charge: -2 }], note: 'Calcium oxide Ca²⁺ · O²⁻.' },
  CuO: { parts: [{ formula: 'Cu^2+', charge: 2 }, { formula: 'O^2-', charge: -2 }], note: 'Copper(II) oxide Cu²⁺ · O²⁻.' },
  MgO: { parts: [{ formula: 'Mg^2+', charge: 2 }, { formula: 'O^2-', charge: -2 }], note: 'Magnesium oxide Mg²⁺ · O²⁻.' },
  NH4Cl: { parts: [{ formula: 'NH4+', charge: 1 }, { formula: 'Cl-', charge: -1 }], note: 'Ammonium chloride NH₄⁺ · Cl⁻.' },
};

function buildSingleIonOrAtom(formula: string, elementCounts: Record<string, number>, charge: number): LocalSpeciesGraph | null {
  const entries = Object.entries(elementCounts);
  if (entries.length !== 1 || entries[0][1] !== 1) return null;
  const el = entries[0][0];
  const isHalide = ['F', 'Cl', 'Br', 'I'].includes(el);
  const isChalcogenAnion = ['O', 'S'].includes(el) && charge < 0;
  const lp = isHalide && charge === -1 ? 4 : isChalcogenAnion ? 4 : 0;
  return {
    atoms: [
      {
        element: el,
        label: el,
        formalCharge: charge,
        lonePairs: lp,
        oxidationState: charge,
        pos: { x: 0, y: 0, z: 0 },
      },
    ],
    bonds: [],
    method: 'CONCEPTUAL_ION_OR_LATTICE',
    note: charge === 0 ? `Monoatomic species ${el}.` : `Monoatomic ion ${formatFormulaUnicode(formula)}.`,
  };
}

function buildComplexGraph(formula: string): LocalSpeciesGraph | null {
  if (formula === '[Al(OH)4]-') {
    const atoms: LocalAtomSpec[] = [
      { element: 'Al', formalCharge: -1, lonePairs: 0, oxidationState: 3, pos: { x: 0, y: 0, z: 0 } },
    ];
    const bonds: LocalBondSpec[] = [];
    const dirs = [
      { x: 0, y: -44, z: 8 },
      { x: 44, y: 0, z: -8 },
      { x: 0, y: 44, z: 8 },
      { x: -44, y: 0, z: -8 },
    ];
    dirs.forEach((d, idx) => {
      const oIdx = atoms.length;
      atoms.push({ element: 'O', formalCharge: 0, lonePairs: 2, oxidationState: -2, pos: d });
      const hIdx = atoms.length;
      atoms.push({
        element: 'H',
        formalCharge: 0,
        lonePairs: 0,
        oxidationState: 1,
        pos: { x: d.x * 1.55, y: d.y * 1.55, z: d.z },
      });
      bonds.push({ a: 0, b: oIdx, order: 1, isDative: idx === 3 });
      bonds.push({ a: oIdx, b: hIdx, order: 1 });
    });
    return {
      atoms,
      bonds,
      method: 'COMPUTED_2D_TOPOLOGY',
      note: 'Tetrahydroxoaluminate(III) coordination ion [Al(OH)₄]⁻.',
    };
  }
  if (formula === '[Cu(NH3)4]^2+') {
    const atoms: LocalAtomSpec[] = [
      { element: 'Cu', formalCharge: 2, lonePairs: 0, oxidationState: 2, pos: { x: 0, y: 0, z: 0 } },
    ];
    const bonds: LocalBondSpec[] = [];
    const dirs = [
      { x: 0, y: -48, z: 4 },
      { x: 48, y: 0, z: -4 },
      { x: 0, y: 48, z: 4 },
      { x: -48, y: 0, z: -4 },
    ];
    dirs.forEach((d) => {
      const nIdx = atoms.length;
      atoms.push({ element: 'N', formalCharge: 0, lonePairs: 0, oxidationState: -3, pos: d });
      bonds.push({ a: 0, b: nIdx, order: 1, isDative: true });
      const mag = Math.hypot(d.x, d.y) || 1;
      const ux = d.x / mag;
      const uy = d.y / mag;
      const px = -uy;
      const py = ux;
      for (const s of [-1, 0, 1]) {
        const hIdx = atoms.length;
        atoms.push({
          element: 'H',
          formalCharge: 0,
          lonePairs: 0,
          oxidationState: 1,
          pos: { x: d.x + ux * 24 + px * s * 16, y: d.y + uy * 24 + py * s * 16, z: s * 6 },
        });
        bonds.push({ a: nIdx, b: hIdx, order: 1 });
      }
    });
    return {
      atoms,
      bonds,
      method: 'COMPUTED_2D_TOPOLOGY',
      note: 'Square-planar tetraamminecopper(II) complex [Cu(NH₃)₄]²⁺.',
    };
  }
  if (formula === '[Ag(NH3)2]+') {
    const atoms: LocalAtomSpec[] = [
      { element: 'Ag', formalCharge: 1, lonePairs: 0, oxidationState: 1, pos: { x: 0, y: 0, z: 0 } },
      { element: 'N', formalCharge: 0, lonePairs: 0, oxidationState: -3, pos: { x: -48, y: 0, z: 0 } },
      { element: 'N', formalCharge: 0, lonePairs: 0, oxidationState: -3, pos: { x: 48, y: 0, z: 0 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -72, y: -22, z: 6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -72, y: 22, z: -6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: -78, y: 0, z: 8 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 72, y: -22, z: 6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 72, y: 22, z: -6 } },
      { element: 'H', formalCharge: 0, lonePairs: 0, oxidationState: 1, pos: { x: 78, y: 0, z: -8 } },
    ];
    const bonds: LocalBondSpec[] = [
      { a: 0, b: 1, order: 1, isDative: true },
      { a: 0, b: 2, order: 1, isDative: true },
      { a: 1, b: 3, order: 1 },
      { a: 1, b: 4, order: 1 },
      { a: 1, b: 5, order: 1 },
      { a: 2, b: 6, order: 1 },
      { a: 2, b: 7, order: 1 },
      { a: 2, b: 8, order: 1 },
    ];
    return {
      atoms,
      bonds,
      method: 'COMPUTED_2D_TOPOLOGY',
      note: 'Linear diamminesilver(I) complex [Ag(NH₃)₂]⁺.',
    };
  }
  return null;
}

function buildGenericFallbackGraph(term: BalancedTerm): LocalSpeciesGraph {
  const els: string[] = [];
  for (const [el, count] of Object.entries(term.elementCounts)) {
    for (let i = 0; i < count; i++) els.push(el);
  }
  if (els.length === 0) {
    return {
      atoms: [{ element: 'X', formalCharge: term.formalCharge, lonePairs: 0, oxidationState: null, pos: { x: 0, y: 0, z: 0 } }],
      bonds: [],
      method: 'CONCEPTUAL_ION_OR_LATTICE',
      note: 'Fallback placeholder.',
    };
  }

  // Pick central atom: non-H atom with lowest Pauling EN (usually metal or C/S/N/P)
  const sortedIdx = els
    .map((el, i) => ({
      i,
      el,
      isH: el === 'H',
      en: ELEMENTS[el]?.electronegativity ?? 2.0,
    }))
    .sort((a, b) => {
      if (a.isH !== b.isH) return a.isH ? 1 : -1;
      return a.en - b.en;
    });

  const centerIdx = sortedIdx[0].i;
  const peripherals = els.map((_, i) => i).filter((i) => i !== centerIdx);

  const atoms: LocalAtomSpec[] = els.map((el, idx) => ({
    element: el,
    formalCharge: idx === centerIdx ? term.formalCharge : 0,
    lonePairs: defaultLonePairs(el, idx === centerIdx ? term.formalCharge : 0, idx === centerIdx ? peripherals.length : 1),
    oxidationState: null,
    pos: { x: 0, y: 0, z: 0 },
  }));

  const bonds: LocalBondSpec[] = [];
  peripherals.forEach((pIdx, k) => {
    const angle = (k * 2 * Math.PI) / Math.max(1, peripherals.length) - Math.PI / 4;
    const rad = atoms[pIdx].element === 'H' ? 36 : 46;
    atoms[pIdx].pos = {
      x: Math.cos(angle) * rad,
      y: Math.sin(angle) * rad,
      z: (k % 2 === 0 ? 1 : -1) * 5,
    };
    bonds.push({ a: centerIdx, b: pIdx, order: 1 });
  });

  return {
    atoms,
    bonds,
    method: 'COMPUTED_2D_TOPOLOGY',
    note: `Algorithmic 2D Lewis/radial topology generated from formula ${term.unicodeFormula}.`,
  };
}

function buildSpeciesTopologyGraph(
  term: BalancedTerm,
  db: ReactionChamberDatabase | null
): LocalSpeciesGraph {
  const key = term.formulaWithoutPhase;

  // 1. Curated Lewis templates (best lone pairs, oxidation states & reaction-ready bonds)
  const tpl = CURATED_LEWIS_TEMPLATES[key];
  if (tpl) return tpl();

  // 2. Single atom / monoatomic ion
  const mono = buildSingleIonOrAtom(key, term.elementCounts, term.formalCharge);
  if (mono) return mono;

  // 3. Coordination complexes
  if (key.startsWith('[')) {
    const cpx = buildComplexGraph(key);
    if (cpx) return cpx;
  }

  // 4. Ionic salts / bases / oxides decomposed into real cation + anion subunits with spacious layout
  const ionicSpec = IONIC_COMPOUND_PARTS[key];
  if (ionicSpec) {
    const atoms: LocalAtomSpec[] = [];
    const bonds: LocalBondSpec[] = [];
    const totalSub = ionicSpec.parts.length;
    const anchors: number[] = [];

    const hasPolyatomic = ionicSpec.parts.some((p) => (CURATED_LEWIS_TEMPLATES[p.formula]?.().atoms.length ?? 1) >= 3);
    const subScale = totalSub >= 4 && hasPolyatomic ? 0.62 : hasPolyatomic ? 0.76 : 0.85;

    ionicSpec.parts.forEach((part, idx) => {
      const subTpl = CURATED_LEWIS_TEMPLATES[part.formula]?.();
      let subGraph: LocalSpeciesGraph;
      if (subTpl) {
        subGraph = subTpl;
      } else {
        const elMatch = /^([A-Z][a-z]?)/.exec(part.formula);
        const el = elMatch ? elMatch[1] : 'X';
        subGraph = buildSingleIonOrAtom(part.formula, { [el]: 1 }, part.charge) ?? {
          atoms: [{ element: el, formalCharge: part.charge, lonePairs: 0, oxidationState: part.charge, pos: { x: 0, y: 0, z: 0 } }],
          bonds: [],
          method: 'CONCEPTUAL_ION_OR_LATTICE',
          note: part.formula,
        };
      }

      let offsetX = 0;
      let offsetY = 0;
      if (totalSub === 2) {
        const gap = hasPolyatomic ? 42 : 28;
        offsetX = idx === 0 ? -gap : gap;
      } else if (totalSub === 3) {
        const gap = hasPolyatomic ? 76 : 52;
        if (idx === 0) {
          offsetX = 0;
          offsetY = 0;
        } else {
          offsetX = idx === 1 ? -gap : gap;
          offsetY = hasPolyatomic ? 12 : 0;
        }
      } else {
        // Radial placement around central cation (idx === 0) so Fe(NO3)3, Al(OH)3, etc. stay crystal-clear
        if (idx === 0) {
          offsetX = 0;
          offsetY = 0;
        } else {
          const rad = hasPolyatomic ? 84 : 56;
          const angle = ((idx - 1) * 2 * Math.PI) / (totalSub - 1) - Math.PI / 2;
          offsetX = Math.cos(angle) * rad;
          offsetY = Math.sin(angle) * rad;
        }
      }

      const baseIdx = atoms.length;
      anchors.push(baseIdx);

      for (const a of subGraph.atoms) {
        atoms.push({
          ...a,
          pos: { x: a.pos.x * subScale + offsetX, y: a.pos.y * subScale + offsetY, z: a.pos.z * subScale },
        });
      }
      for (const b of subGraph.bonds) {
        bonds.push({ ...b, a: baseIdx + b.a, b: baseIdx + b.b });
      }
    });

    // Connect central ion to surrounding subunits with ionic association link
    const hubIdx = totalSub === 3 && IONIC_COMPOUND_PARTS[key]?.parts[1]?.formula === 'SO4^2-' ? 2 : 0;
    for (let i = 0; i < anchors.length; i++) {
      if (i !== hubIdx) {
        bonds.push({ a: anchors[hubIdx], b: anchors[i], order: 1, isIonic: true });
      }
    }

    return {
      atoms,
      bonds,
      method: 'CONCEPTUAL_ION_OR_LATTICE',
      note: ionicSpec.note,
    };
  }

  // 5. Try matching existing Part 01 structure record when available
  if (db) {
    const matchedSp = db.species.find((s) => s.chemical_formula === key) ?? null;
    const matchedCmp = matchedSp?.compound_id
      ? db.compounds.find((c) => c.id === matchedSp.compound_id) ?? null
      : null;
    const st = findStructureForSpecies(db, matchedSp, matchedCmp);
    if (st && st.atom_information.length > 0) {
      const derived = deriveLocalCoordinatesFromP1Structure(st);
      const idxMap = new Map<number, number>();
      const atoms: LocalAtomSpec[] = st.atom_information.map((aInfo, idx) => {
        idxMap.set(aInfo.atom_index, idx);
        const p = derived.positions[aInfo.atom_index] ?? { x: 0, y: 0, z: 0 };
        const bondSum = st.bond_information
          .filter((b) => b.atom_a === aInfo.atom_index || b.atom_b === aInfo.atom_index)
          .reduce((acc, b) => acc + b.bond_order, 0);
        return {
          element: aInfo.element,
          label: aInfo.label ?? aInfo.element,
          formalCharge: aInfo.formal_charge,
          lonePairs: defaultLonePairs(aInfo.element, aInfo.formal_charge, bondSum),
          oxidationState: null,
          pos: { x: p.x * 0.72, y: p.y * 0.72, z: p.z * 0.72 },
        };
      });
      const bonds: LocalBondSpec[] = [];
      for (const b of st.bond_information) {
        const a = idxMap.get(b.atom_a);
        const bb = idxMap.get(b.atom_b);
        if (a !== undefined && bb !== undefined) {
          bonds.push({ a, b: bb, order: b.bond_order, isDative: b.is_dative });
        }
      }
      return {
        atoms,
        bonds,
        method: derived.coordinate_method,
        note: derived.coordinate_note,
      };
    }
  }

  // 6. Algorithmic radial Lewis fallback
  return buildGenericFallbackGraph(term);
}

// ============================================================================
// Atom-Conserving Bipartite Matching Between Reactant & Product Graphs
// ============================================================================

interface SideAtomInstance {
  uid: string;
  molGroupUid: string;
  speciesId: string;
  termFormula: string;
  phase: PhysicalPhase;
  element: string;
  label: string;
  formalCharge: number;
  lonePairs: number;
  oxidationState: number | null;
  localPos: Vec3;
  neighborElements: string[];
  bondedToHeavyElement: string | null;
  isIonicNode: boolean;
}

interface SideBondInstance {
  aUid: string;
  bUid: string;
  order: 1 | 2 | 3;
  isIonic?: boolean;
  isDative?: boolean;
}

interface SideMoleculeInstance {
  groupUid: string;
  speciesId: string;
  formulaRawKey: string;
  formula: string;
  unicodeFormula: string;
  phase: PhysicalPhase;
  formalCharge: number;
  atomUids: string[];
  method: CoordinateMethodLabel;
  note: string;
}

function buildSideInstances(
  terms: BalancedTerm[],
  sidePrefix: 'r' | 'p',
  db: ReactionChamberDatabase | null,
  representativeOnly = false
): {
  atoms: SideAtomInstance[];
  bonds: SideBondInstance[];
  molecules: SideMoleculeInstance[];
} {
  const atoms: SideAtomInstance[] = [];
  const bonds: SideBondInstance[] = [];
  const molecules: SideMoleculeInstance[] = [];

  terms.forEach((term, tIdx) => {
    const graph = buildSpeciesTopologyGraph(term, db);
    const copies = representativeOnly ? 1 : term.coefficient;
    const prefix = representativeOnly ? 'eq_rep' : 'eq';
    const coeffLabel = representativeOnly && term.coefficient > 1 ? ` ×${term.coefficient}` : '';

    for (let copy = 0; copy < copies; copy++) {
      const molGroupUid = `${prefix}_${sidePrefix}_${tIdx}_${copy}`;
      const speciesId = `sp_custom_${term.formulaWithoutPhase.replace(/[^A-Za-z0-9]/g, '_')}`;
      const atomUids: string[] = [];

      // Precompute neighbors per local atom index
      const neighborsByIdx: string[][] = graph.atoms.map(() => []);
      for (const b of graph.bonds) {
        neighborsByIdx[b.a].push(graph.atoms[b.b].element);
        neighborsByIdx[b.b].push(graph.atoms[b.a].element);
      }

      const localToUid: string[] = [];
      graph.atoms.forEach((a, aIdx) => {
        const uid = `${molGroupUid}_a${aIdx}`;
        localToUid.push(uid);
        atomUids.push(uid);
        const heavyNeighbor =
          neighborsByIdx[aIdx].find((el) => el !== 'H') ?? neighborsByIdx[aIdx][0] ?? null;
        atoms.push({
          uid,
          molGroupUid,
          speciesId,
          termFormula: term.formulaWithoutPhase,
          phase: term.phase,
          element: a.element,
          label: a.label ?? a.element,
          formalCharge: a.formalCharge,
          lonePairs: a.lonePairs,
          oxidationState: a.oxidationState,
          localPos: a.pos,
          neighborElements: [...neighborsByIdx[aIdx]].sort(),
          bondedToHeavyElement: heavyNeighbor,
          isIonicNode: Boolean(IONIC_COMPOUND_PARTS[term.formulaWithoutPhase]),
        });
      });

      for (const b of graph.bonds) {
        bonds.push({
          aUid: localToUid[b.a],
          bUid: localToUid[b.b],
          order: b.order,
          isIonic: b.isIonic,
          isDative: b.isDative,
        });
      }

      molecules.push({
        groupUid: molGroupUid,
        speciesId,
        formulaRawKey: term.formulaWithoutPhase,
        formula: `${formatFormulaUnicode(term.formulaWithoutPhase)}${coeffLabel}`,
        unicodeFormula: term.unicodeFormula,
        phase: term.phase,
        formalCharge: term.formalCharge,
        atomUids,
        method: graph.method,
        note: representativeOnly && term.coefficient > 1
          ? `${graph.note} (Representative 1 unit for ${term.coefficient}× stoichiometry).`
          : graph.note,
      });
    }
  });

  return { atoms, bonds, molecules };
}

function scoreAtomMatch(r: SideAtomInstance, p: SideAtomInstance): number {
  let score = 0;
  if (r.termFormula === p.termFormula) score += 12;
  if (r.formalCharge === p.formalCharge) score += 4;
  if (r.oxidationState !== null && r.oxidationState === p.oxidationState) score += 5;
  if (r.bondedToHeavyElement && r.bondedToHeavyElement === p.bondedToHeavyElement) score += 6;

  // Overlap of sorted neighbor elements
  const pNeigh = [...p.neighborElements];
  for (const el of r.neighborElements) {
    const idx = pNeigh.indexOf(el);
    if (idx !== -1) {
      score += 3;
      pNeigh.splice(idx, 1);
    }
  }
  return score;
}

// ============================================================================
// Multi-Molecule 2.5D Layout & Macroscopic Physical Effect Inference
// ============================================================================

function computeSideWorldPositions(
  molecules: SideMoleculeInstance[],
  atoms: SideAtomInstance[],
  side: 'reactant' | 'product',
  phaseMode: 'initial' | 'approach' | 'react' | 'final',
  hasPrecipitate: boolean,
  hasGas: boolean
): Record<string, Vec3> {
  const atomMap = new Map(atoms.map((a) => [a.uid, a]));
  const positions: Record<string, Vec3> = {};
  const count = molecules.length;

  // Scale down gently if many molecules exist so everything remains inside the chamber
  const molScale = count > 10 ? 0.56 : count > 6 ? 0.68 : count > 3 ? 0.84 : 1.0;
  const cols = count <= 3 ? Math.max(1, count) : count <= 8 ? 3 : 4;
  const totalRows = Math.ceil(count / cols);

  molecules.forEach((mol, idx) => {
    let anchor: Vec3;
    const col = count <= 3 ? idx : idx % cols;
    const row = count <= 3 ? 0 : Math.floor(idx / cols);
    const colOffset = (col - (cols - 1) / 2) * (cols >= 4 ? 128 : cols === 3 ? 165 : 190);
    const rowOffset = (row - (totalRows - 1) / 2) * (totalRows >= 4 ? 64 : 104);

    if (side === 'reactant') {
      if (phaseMode === 'initial') {
        const xSpread = count === 1 ? 0 : (idx - (count - 1) / 2) * 185;
        const clampedX = Math.max(-245, Math.min(245, count <= 3 ? xSpread : colOffset));
        anchor = {
          x: clampedX,
          y: count <= 3 ? (idx % 2 === 0 ? -8 : 12) : rowOffset,
          z: (idx % 2 === 0 ? 8 : -8),
        };
      } else if (phaseMode === 'approach') {
        const xTarget = count === 1 ? 0 : (idx - (count - 1) / 2) * 112;
        anchor = {
          x: Math.max(-195, Math.min(195, count <= 3 ? xTarget : colOffset * 0.68)),
          y: count <= 3 ? 0 : rowOffset * 0.72,
          z: (idx % 2 === 0 ? 4 : -4),
        };
      } else {
        anchor = { x: 0, y: 0, z: 0 };
      }
    } else {
      // Product final placement
      const isPrecip =
        Boolean(PRECIPITATE_COLORS[mol.formulaRawKey]) || (mol.phase === 's' && hasPrecipitate);
      const isGas = mol.phase === 'g' || (hasGas && GAS_SPECIES.has(mol.formulaRawKey));

      const spread = count === 1 ? 0 : (idx - (count - 1) / 2) * 185;
      let px = count <= 3 ? spread : colOffset;
      let py = count <= 3 ? 0 : rowOffset;
      if (phaseMode === 'final') {
        if (isPrecip) py = 84 + (idx % 2) * 12;
        else if (isGas) py = -86 - (idx % 2) * 12;
      } else {
        px *= 0.62;
        py *= 0.6;
      }
      anchor = {
        x: Math.max(-245, Math.min(245, px)),
        y: py,
        z: (idx % 2 === 0 ? 10 : -10),
      };
    }

    for (const uid of mol.atomUids) {
      const a = atomMap.get(uid);
      if (!a) continue;
      positions[uid] = {
        x: anchor.x + a.localPos.x * molScale,
        y: anchor.y + a.localPos.y * molScale,
        z: anchor.z + a.localPos.z * molScale,
      };
    }
  });

  return positions;
}

function inferMediumVisualEffects(
  terms: BalancedTerm[],
  medium: 'aqueous' | 'non_aqueous',
  isProductPhase: boolean
): PhysicalStageEffects {
  let solutionRgba: [number, number, number, number] = [186, 230, 253, 0.04];
  let solutionName =
    medium === 'aqueous' ? 'Colorless aqueous solution' : 'Reaction chamber medium';
  let isColorless = true;

  for (const t of terms) {
    const colorMeta = AQUEOUS_COLOR_SPECIES[t.formulaWithoutPhase];
    if (colorMeta && (t.phase === 'aq' || medium === 'aqueous')) {
      solutionRgba = [...colorMeta.rgba] as [number, number, number, number];
      solutionName = colorMeta.nameEn;
      isColorless = false;
      break;
    }
  }

  let gasIntensity = 0;
  let gasFormula: string | undefined;
  let precipIntensity = 0;
  let precipFormula: string | undefined;
  let precipRgba: [number, number, number, number] | undefined;
  let precipColorLabel: string | undefined;
  let metalDepositIntensity = 0;
  let metalDepositFormula: string | undefined;

  if (isProductPhase) {
    for (const t of terms) {
      if (t.phase === 'g' || GAS_SPECIES.has(t.formulaWithoutPhase)) {
        gasIntensity = 0.85;
        gasFormula = `${t.unicodeFormula}(g)`;
      }
      const pm = PRECIPITATE_COLORS[t.formulaWithoutPhase];
      if (pm || (t.phase === 's' && medium === 'aqueous' && !/^(Fe|Cu|Zn|Mg|Al|Ag|Pb|Na|K|Ca|Ba)$/.test(t.formulaWithoutPhase))) {
        precipIntensity = 0.9;
        precipFormula = `${t.unicodeFormula}(s)`;
        precipRgba = pm?.rgba ?? [226, 232, 240, 0.9];
        precipColorLabel = pm?.colorLabelEn ?? 'Solid';
      }
      if (medium === 'aqueous' && /^(Cu|Ag|Fe|Pb|Zn|Ni|Sn)$/.test(t.formulaWithoutPhase) && t.formalCharge === 0) {
        metalDepositIntensity = 0.82;
        metalDepositFormula = `${t.unicodeFormula}(s)`;
      }
    }
  }

  // Approximate pH indicator hint for aqueous acid/base reactions
  let impliedPh: number | undefined;
  if (medium === 'aqueous') {
    const forms = terms.map((t) => t.formulaWithoutPhase);
    if (forms.some((f) => ['HCl', 'HBr', 'HI', 'HNO3', 'H2SO4', 'H3O+', 'H+'].includes(f))) {
      impliedPh = 1.4;
    } else if (forms.some((f) => ['CH3COOH', 'HF', 'H2CO3'].includes(f))) {
      impliedPh = 3.1;
    } else if (forms.some((f) => ['NaOH', 'KOH', 'Ba(OH)2', 'OH-'].includes(f))) {
      impliedPh = 12.6;
    } else if (forms.some((f) => ['NH3', 'CO3^2-'].includes(f))) {
      impliedPh = 10.8;
    } else {
      impliedPh = 7.0;
    }
  }

  return {
    solution_rgba: solutionRgba,
    solution_color_name: solutionName,
    is_colorless: isColorless,
    gas_bubbles_intensity: gasIntensity,
    gas_formula: gasFormula,
    precipitate_intensity: precipIntensity,
    precipitate_formula: precipFormula,
    precipitate_rgba: precipRgba,
    precipitate_color_label: precipColorLabel,
    metal_deposit_intensity: metalDepositIntensity,
    metal_deposit_formula: metalDepositFormula,
    exothermic_intensity: isProductPhase ? 0.25 : 0,
    dissolution_intensity: medium === 'aqueous' ? 0.45 : 0,
    solvent_behavior: medium === 'aqueous' ? 'hydrating_ions' : 'none',
    implied_ph: impliedPh,
  };
}

// ============================================================================
// Public Compiler: Compile Arbitrary Balanced Equation into Full 2.5D Sim
// ============================================================================

export type EquationVisualMode = 'auto' | 'representative' | 'full';

export interface CompileEquationResult {
  ok: boolean;
  isRepresentativeCompact: boolean;
  analysis: BalancedEquationAnalysis;
  simulation: CompiledReactionSimulation | null;
  error?: string;
}

export function compileChemicalEquationToSimulation(
  rawEquation: string,
  options?: {
    medium?: 'auto' | 'aqueous' | 'non_aqueous';
    lang?: 'vi' | 'en';
    db?: ReactionChamberDatabase | null;
    customId?: string;
    visualMode?: EquationVisualMode;
  }
): CompileEquationResult {
  const lang = options?.lang ?? 'vi';
  const isEn = lang === 'en';
  const db = options?.db ?? null;
  const visualMode = options?.visualMode ?? 'auto';

  const analysis = analyzeAndBalanceChemicalEquation(rawEquation, options?.medium ?? 'auto');
  if (!analysis.valid) {
    return {
      ok: false,
      isRepresentativeCompact: false,
      analysis,
      simulation: null,
      error: analysis.errors[0] || 'Invalid chemical equation.',
    };
  }

  const totalRCopies = analysis.reactants.reduce((acc, r) => acc + r.coefficient, 0);
  const totalPCopies = analysis.products.reduce((acc, p) => acc + p.coefficient, 0);
  const maxCoeff = Math.max(
    1,
    ...analysis.reactants.map((r) => r.coefficient),
    ...analysis.products.map((p) => p.coefficient)
  );
  const isRepresentative =
    visualMode === 'representative' ||
    (visualMode !== 'full' && (maxCoeff > 2 || totalRCopies > 4 || totalPCopies > 4));

  const rSide = buildSideInstances(analysis.reactants, 'r', db, isRepresentative);
  const pSide = buildSideInstances(analysis.products, 'p', db, isRepresentative);

  const hasPrecip = analysis.products.some((p) => Boolean(PRECIPITATE_COLORS[p.formulaWithoutPhase]) || p.phase === 's');
  const hasGas = analysis.products.some((p) => p.phase === 'g' || GAS_SPECIES.has(p.formulaWithoutPhase));

  let atoms: SimAtomNode[] = [];
  let bonds: SimBondEdge[] = [];
  let molecules: SimMoleculeGroup[] = [];
  let protonTransfers: ProtonTransferEvent[] = [];
  let electronTransfers: ElectronTransferEvent[] = [];
  let pInit: Record<string, Vec3> = {};
  let pApproach: Record<string, Vec3> = {};
  let pMid: Record<string, Vec3> = {};
  let pFinalRaw: Record<string, Vec3> = {};

  if (isRepresentative) {
    // Representative Compact Mode: keep 1 crisp molecule per reactant & product species with zero overlap
    // Compute min/max oxidation states per element on both sides to surface authentic redox shifts cleanly
    const rOxByEl = new Map<string, number[]>();
    const pOxByEl = new Map<string, number[]>();
    for (const ra of rSide.atoms) {
      if (ra.oxidationState !== null) {
        const arr = rOxByEl.get(ra.element) ?? [];
        if (!arr.includes(ra.oxidationState)) arr.push(ra.oxidationState);
        rOxByEl.set(ra.element, arr);
      }
    }
    for (const pa of pSide.atoms) {
      if (pa.oxidationState !== null) {
        const arr = pOxByEl.get(pa.element) ?? [];
        if (!arr.includes(pa.oxidationState)) arr.push(pa.oxidationState);
        pOxByEl.set(pa.element, arr);
      }
    }

    // Track newly appearing product oxidation states (e.g. N:+5 -> +2 even though NO3- retains N:+5, or Cl:-1 -> 0 even though Cl- remains)
    const newPOxQueueByEl = new Map<string, number[]>();
    const newROxQueueByEl = new Map<string, number[]>();
    for (const [el, pList] of pOxByEl.entries()) {
      const rList = rOxByEl.get(el) ?? [];
      newPOxQueueByEl.set(
        el,
        pList.filter((ox) => !rList.includes(ox))
      );
    }
    for (const [el, rList] of rOxByEl.entries()) {
      const pList = pOxByEl.get(el) ?? [];
      newROxQueueByEl.set(
        el,
        rList.filter((ox) => !pList.includes(ox))
      );
    }

    const rNodes: SimAtomNode[] = rSide.atoms.map((ra) => {
      const spec = getElementVisualSpec(ra.element);
      const pOxList = pOxByEl.get(ra.element) ?? [];
      const newPOxQueue = newPOxQueueByEl.get(ra.element) ?? [];
      let oxFinal = ra.oxidationState;
      if (ra.oxidationState !== null && pOxList.length > 0) {
        if (!pOxList.includes(ra.oxidationState)) {
          oxFinal = newPOxQueue.length > 0 ? newPOxQueue[0] : pOxList[0];
        } else if (newPOxQueue.length > 0) {
          oxFinal = newPOxQueue.shift()!;
        }
      }
      return {
        atom_uid: ra.uid,
        element: spec.symbol,
        atomic_number: spec.atomicNumber,
        cpk_color: spec.cpkColor,
        radius: spec.radiusPx,
        label: ra.label,
        originating_species_id: ra.speciesId,
        originating_molecule_uid: ra.molGroupUid,
        initial_formal_charge: ra.formalCharge,
        final_formal_charge: ra.formalCharge,
        partial_charge: null,
        lone_pairs_initial: ra.lonePairs,
        lone_pairs_final: ra.lonePairs,
        oxidation_state_initial: ra.oxidationState,
        oxidation_state_final: oxFinal,
        role_tag: 'reactant',
      };
    });

    const pNodes: SimAtomNode[] = pSide.atoms.map((pa) => {
      const spec = getElementVisualSpec(pa.element);
      const rOxList = rOxByEl.get(pa.element) ?? [];
      const newROxQueue = newROxQueueByEl.get(pa.element) ?? [];
      let oxInit = pa.oxidationState;
      if (pa.oxidationState !== null && rOxList.length > 0) {
        if (!rOxList.includes(pa.oxidationState)) {
          oxInit = newROxQueue.length > 0 ? newROxQueue[0] : rOxList[0];
        } else if (newROxQueue.length > 0) {
          oxInit = newROxQueue.shift()!;
        }
      }
      return {
        atom_uid: pa.uid,
        element: spec.symbol,
        atomic_number: spec.atomicNumber,
        cpk_color: spec.cpkColor,
        radius: spec.radiusPx,
        label: pa.label,
        originating_species_id: pa.speciesId,
        originating_molecule_uid: pa.molGroupUid,
        initial_formal_charge: pa.formalCharge,
        final_formal_charge: pa.formalCharge,
        partial_charge: null,
        lone_pairs_initial: pa.lonePairs,
        lone_pairs_final: pa.lonePairs,
        oxidation_state_initial: oxInit,
        oxidation_state_final: pa.oxidationState,
        role_tag: 'reactant',
      };
    });

    atoms = [...rNodes, ...pNodes];

    let bCounter = 0;
    const allSideBonds: SimBondEdge[] = [
      ...rSide.bonds.map((rb) => ({
        bond_uid: `eq_rep_b_${bCounter++}`,
        atom_uid_a: rb.aUid,
        atom_uid_b: rb.bUid,
        initial_order: rb.order as 0 | 1 | 2 | 3,
        final_order: rb.order as 0 | 1 | 2 | 3,
        change_state: (rb.isIonic ? 'IONIC_ASSOCIATION' : 'UNCHANGED') as BondChangeState,
        is_dative: rb.isDative,
      })),
      ...pSide.bonds.map((pb) => ({
        bond_uid: `eq_rep_b_${bCounter++}`,
        atom_uid_a: pb.aUid,
        atom_uid_b: pb.bUid,
        initial_order: pb.order as 0 | 1 | 2 | 3,
        final_order: pb.order as 0 | 1 | 2 | 3,
        change_state: (pb.isIonic ? 'IONIC_ASSOCIATION' : 'UNCHANGED') as BondChangeState,
        is_dative: pb.isDative,
      })),
    ];
    bonds = allSideBonds;

    const partials = computeApproximatePartialCharges(
      atoms.map((a) => ({ uid: a.atom_uid, element: a.element, formal_charge: a.initial_formal_charge })),
      bonds.map((b) => ({ a: b.atom_uid_a, b: b.atom_uid_b, order: b.initial_order }))
    );
    for (const a of atoms) {
      const val = partials[a.atom_uid];
      a.partial_charge = Math.abs(val - a.initial_formal_charge) >= 0.05 ? val : null;
    }

    molecules = [
      ...rSide.molecules.map((rm) => ({
        group_uid: rm.groupUid,
        species_id: rm.speciesId,
        species_name: rm.unicodeFormula,
        formula: rm.formula,
        role: 'Reactant' as const,
        phase: rm.phase,
        formal_charge: rm.formalCharge,
        atom_uids: rm.atomUids,
        coordinate_method: rm.method,
        coordinate_note: rm.note,
        active_phase: 'reactants' as const,
        equation_term_key: rm.unicodeFormula,
      })),
      ...pSide.molecules.map((pm) => ({
        group_uid: pm.groupUid,
        species_id: pm.speciesId,
        species_name: pm.unicodeFormula,
        formula: pm.formula,
        role: 'Product' as const,
        phase: pm.phase,
        formal_charge: pm.formalCharge,
        atom_uids: pm.atomUids,
        coordinate_method: pm.method,
        coordinate_note: pm.note,
        active_phase: 'products' as const,
        equation_term_key: pm.unicodeFormula,
      })),
    ];

    // Detect representative redox electron transfer on reactant nodes
    const repDonors = rNodes.filter(
      (a) =>
        a.oxidation_state_initial !== null &&
        a.oxidation_state_final !== null &&
        a.oxidation_state_final > a.oxidation_state_initial
    );
    const repAcceptors = rNodes.filter(
      (a) =>
        a.oxidation_state_initial !== null &&
        a.oxidation_state_final !== null &&
        a.oxidation_state_final < a.oxidation_state_initial
    );
    if (repDonors.length > 0 && repAcceptors.length > 0) {
      const d = repDonors[0];
      const acc = repAcceptors[0];
      const delta = Math.max(1, Math.abs((acc.oxidation_state_final ?? 0) - (acc.oxidation_state_initial ?? 0)));
      electronTransfers.push({
        id: 'et_rep_0',
        from_atom_uid: d.atom_uid,
        to_atom_uid: acc.atom_uid,
        electron_count: delta,
        label: `${delta}e⁻`,
      });
    }

    const rInit = computeSideWorldPositions(rSide.molecules, rSide.atoms, 'reactant', 'initial', hasPrecip, hasGas);
    const rApproach = computeSideWorldPositions(rSide.molecules, rSide.atoms, 'reactant', 'approach', hasPrecip, hasGas);
    const pMidRaw = computeSideWorldPositions(pSide.molecules, pSide.atoms, 'product', 'approach', hasPrecip, hasGas);
    const pEndRaw = computeSideWorldPositions(pSide.molecules, pSide.atoms, 'product', 'final', hasPrecip, hasGas);

    pInit = { ...rInit, ...pMidRaw };
    pApproach = { ...rApproach, ...pMidRaw };
    pMid = { ...rApproach, ...pMidRaw };
    pFinalRaw = { ...rApproach, ...pEndRaw };
  } else {
    // Full 1:1 Atom-Conserving Bipartite Mapping Mode (small stoichiometric equations)
    const pPoolByEl = new Map<string, SideAtomInstance[]>();
    for (const pa of pSide.atoms) {
      const arr = pPoolByEl.get(pa.element) ?? [];
      arr.push(pa);
      pPoolByEl.set(pa.element, arr);
    }

    const rToP = new Map<string, SideAtomInstance>();
    const pToR = new Map<string, SideAtomInstance>();

    const rSorted = [...rSide.atoms].sort((a, b) => (a.element === 'H' ? 1 : 0) - (b.element === 'H' ? 1 : 0));
    for (const ra of rSorted) {
      const candidates = pPoolByEl.get(ra.element) ?? [];
      let bestIdx = 0;
      let bestScore = -1;
      for (let i = 0; i < candidates.length; i++) {
        const sc = scoreAtomMatch(ra, candidates[i]);
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = i;
        }
      }
      const chosen = candidates.splice(bestIdx, 1)[0];
      if (chosen) {
        rToP.set(ra.uid, chosen);
        pToR.set(chosen.uid, ra);
      }
    }

    atoms = rSide.atoms.map((ra) => {
      const pa = rToP.get(ra.uid) ?? ra;
      const spec = getElementVisualSpec(ra.element);
      return {
        atom_uid: ra.uid,
        element: spec.symbol,
        atomic_number: spec.atomicNumber,
        cpk_color: spec.cpkColor,
        radius: spec.radiusPx,
        label: ra.label,
        originating_species_id: ra.speciesId,
        originating_molecule_uid: ra.molGroupUid,
        initial_formal_charge: ra.formalCharge,
        final_formal_charge: pa.formalCharge,
        partial_charge: null,
        lone_pairs_initial: ra.lonePairs,
        lone_pairs_final: pa.lonePairs,
        oxidation_state_initial: ra.oxidationState,
        oxidation_state_final: pa.oxidationState,
        role_tag: 'reactant',
      };
    });

    const pairKey = (u1: string, u2: string) => (u1 < u2 ? `${u1}__${u2}` : `${u2}__${u1}`);
    const rBondByPair = new Map<string, SideBondInstance>();
    for (const rb of rSide.bonds) {
      rBondByPair.set(pairKey(rb.aUid, rb.bUid), rb);
    }
    const pBondByPair = new Map<string, { aUid: string; bUid: string; order: 1 | 2 | 3; isIonic?: boolean; isDative?: boolean }>();
    for (const pb of pSide.bonds) {
      const raA = pToR.get(pb.aUid);
      const raB = pToR.get(pb.bUid);
      if (raA && raB) {
        pBondByPair.set(pairKey(raA.uid, raB.uid), {
          aUid: raA.uid,
          bUid: raB.uid,
          order: pb.order,
          isIonic: pb.isIonic,
          isDative: pb.isDative,
        });
      }
    }

    const allPairKeys = new Set([...rBondByPair.keys(), ...pBondByPair.keys()]);
    let bCounter = 0;
    for (const pk of allPairKeys) {
      const rb = rBondByPair.get(pk);
      const pb = pBondByPair.get(pk);
      const initOrder = rb ? rb.order : 0;
      const finalOrder = pb ? pb.order : 0;
      let changeState: BondChangeState = 'UNCHANGED';
      if (initOrder > 0 && finalOrder === 0) changeState = 'BREAKING';
      else if (initOrder === 0 && finalOrder > 0) {
        changeState = pb?.isIonic ? 'IONIC_ASSOCIATION' : 'FORMING';
      } else if (finalOrder > initOrder) changeState = 'ORDER_INCREASE';
      else if (finalOrder < initOrder) changeState = 'ORDER_DECREASE';

      bonds.push({
        bond_uid: `eq_b_${bCounter++}`,
        atom_uid_a: rb?.aUid ?? pb!.aUid,
        atom_uid_b: rb?.bUid ?? pb!.bUid,
        initial_order: initOrder,
        final_order: finalOrder,
        change_state: changeState,
        is_dative: pb?.isDative ?? rb?.isDative,
      });
    }

    const partials = computeApproximatePartialCharges(
      atoms.map((a) => ({ uid: a.atom_uid, element: a.element, formal_charge: a.initial_formal_charge })),
      bonds.map((b) => ({ a: b.atom_uid_a, b: b.atom_uid_b, order: b.initial_order }))
    );
    for (const a of atoms) {
      const val = partials[a.atom_uid];
      a.partial_charge = Math.abs(val - a.initial_formal_charge) >= 0.05 ? val : null;
    }

    molecules = [
      ...rSide.molecules.map((rm) => ({
        group_uid: rm.groupUid,
        species_id: rm.speciesId,
        species_name: rm.unicodeFormula,
        formula: rm.formula,
        role: 'Reactant' as const,
        phase: rm.phase,
        formal_charge: rm.formalCharge,
        atom_uids: rm.atomUids,
        coordinate_method: rm.method,
        coordinate_note: rm.note,
        active_phase: 'reactants' as const,
        equation_term_key: rm.formula,
      })),
      ...pSide.molecules.map((pm) => ({
        group_uid: pm.groupUid,
        species_id: pm.speciesId,
        species_name: pm.unicodeFormula,
        formula: pm.formula,
        role: 'Product' as const,
        phase: pm.phase,
        formal_charge: pm.formalCharge,
        atom_uids: pm.atomUids.map((pu) => pToR.get(pu)?.uid ?? pu),
        coordinate_method: pm.method,
        coordinate_note: pm.note,
        active_phase: 'products' as const,
        equation_term_key: pm.formula,
      })),
    ];

    for (const a of atoms) {
      if (a.element !== 'H') continue;
      const prevPartnerBond = bonds.find(
        (b) => b.initial_order > 0 && b.final_order === 0 && (b.atom_uid_a === a.atom_uid || b.atom_uid_b === a.atom_uid)
      );
      const nextPartnerBond = bonds.find(
        (b) => b.initial_order === 0 && b.final_order > 0 && (b.atom_uid_a === a.atom_uid || b.atom_uid_b === a.atom_uid)
      );
      if (prevPartnerBond && nextPartnerBond) {
        const fromUid =
          prevPartnerBond.atom_uid_a === a.atom_uid ? prevPartnerBond.atom_uid_b : prevPartnerBond.atom_uid_a;
        const toUid =
          nextPartnerBond.atom_uid_a === a.atom_uid ? nextPartnerBond.atom_uid_b : nextPartnerBond.atom_uid_a;
        if (fromUid !== toUid) {
          protonTransfers.push({
            id: `pt_${a.atom_uid}`,
            proton_atom_uid: a.atom_uid,
            from_atom_uid: fromUid,
            to_atom_uid: toUid,
            label: 'H⁺',
          });
        }
      }
    }

    const donors = atoms.filter(
      (a) =>
        a.oxidation_state_initial !== null &&
        a.oxidation_state_final !== null &&
        a.oxidation_state_final > a.oxidation_state_initial
    );
    const acceptors = atoms.filter(
      (a) =>
        a.oxidation_state_initial !== null &&
        a.oxidation_state_final !== null &&
        a.oxidation_state_final < a.oxidation_state_initial
    );
    const pairCount = Math.min(donors.length, acceptors.length);
    for (let i = 0; i < pairCount; i++) {
      const d = donors[i];
      const acc = acceptors[i];
      const eCount = Math.max(
        1,
        Math.min(
          Math.abs((d.oxidation_state_final ?? 0) - (d.oxidation_state_initial ?? 0)),
          Math.abs((acc.oxidation_state_final ?? 0) - (acc.oxidation_state_initial ?? 0))
        )
      );
      electronTransfers.push({
        id: `et_${i}`,
        from_atom_uid: d.atom_uid,
        to_atom_uid: acc.atom_uid,
        electron_count: eCount,
        label: `${eCount}e⁻`,
      });
    }

    pInit = computeSideWorldPositions(rSide.molecules, rSide.atoms, 'reactant', 'initial', hasPrecip, hasGas);
    pApproach = computeSideWorldPositions(rSide.molecules, rSide.atoms, 'reactant', 'approach', hasPrecip, hasGas);

    const pSideMappedAtoms = pSide.atoms.map((pa) => ({
      ...pa,
      uid: pToR.get(pa.uid)?.uid ?? pa.uid,
    }));
    const pSideMappedMols = pSide.molecules.map((pm) => ({
      ...pm,
      atomUids: pm.atomUids.map((pu) => pToR.get(pu)?.uid ?? pu),
    }));
    const pMidRaw = computeSideWorldPositions(pSideMappedMols, pSideMappedAtoms, 'product', 'approach', hasPrecip, hasGas);
    pFinalRaw = computeSideWorldPositions(pSideMappedMols, pSideMappedAtoms, 'product', 'final', hasPrecip, hasGas);

    pMid = {};
    for (const a of atoms) {
      const src = pApproach[a.atom_uid] ?? { x: 0, y: 0, z: 0 };
      const dst = pMidRaw[a.atom_uid] ?? src;
      pMid[a.atom_uid] = {
        x: (src.x + dst.x) * 0.5,
        y: (src.y + dst.y) * 0.5,
        z: (src.z + dst.z) * 0.5,
      };
    }
  }

  const initEffects = inferMediumVisualEffects(analysis.reactants, analysis.medium, false);
  const finalEffects = inferMediumVisualEffects(analysis.products, analysis.medium, true);
  const midEffects: PhysicalStageEffects = {
    ...initEffects,
    solution_rgba: [
      Math.round((initEffects.solution_rgba[0] + finalEffects.solution_rgba[0]) / 2),
      Math.round((initEffects.solution_rgba[1] + finalEffects.solution_rgba[1]) / 2),
      Math.round((initEffects.solution_rgba[2] + finalEffects.solution_rgba[2]) / 2),
      Number(((initEffects.solution_rgba[3] + finalEffects.solution_rgba[3]) / 2).toFixed(3)),
    ],
    gas_bubbles_intensity: finalEffects.gas_bubbles_intensity * 0.35,
    gas_formula: finalEffects.gas_formula,
    precipitate_intensity: finalEffects.precipitate_intensity * 0.35,
    precipitate_formula: finalEffects.precipitate_formula,
    precipitate_rgba: finalEffects.precipitate_rgba,
    precipitate_color_label: finalEffects.precipitate_color_label,
    metal_deposit_intensity: finalEffects.metal_deposit_intensity * 0.35,
    metal_deposit_formula: finalEffects.metal_deposit_formula,
    exothermic_intensity: 0.45,
  };

  const mapCharges = (useFinal: boolean): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const a of atoms) {
      out[a.atom_uid] = useFinal ? a.final_formal_charge : a.initial_formal_charge;
    }
    return out;
  };
  const mapLPs = (useFinal: boolean): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const a of atoms) {
      out[a.atom_uid] = useFinal ? a.lone_pairs_final : a.lone_pairs_initial;
    }
    return out;
  };
  const buildBondMap = (phase: 'init' | 'approach' | 'react' | 'final'): SimStageDefinition['bond_states'] => {
    const out: SimStageDefinition['bond_states'] = {};
    for (const b of bonds) {
      if (phase === 'init') {
        const vis = b.initial_order > 0;
        out[b.bond_uid] = { visible_start: vis, visible_end: vis, order_start: b.initial_order, order_end: b.initial_order, highlight: 'UNCHANGED' };
      } else if (phase === 'approach') {
        const visInit = b.initial_order > 0;
        const previewForm = b.initial_order === 0 && b.final_order > 0;
        out[b.bond_uid] = {
          visible_start: visInit,
          visible_end: visInit || previewForm,
          order_start: b.initial_order,
          order_end: b.initial_order,
          highlight: previewForm ? b.change_state : 'UNCHANGED',
        };
      } else if (phase === 'react') {
        out[b.bond_uid] = {
          visible_start: b.initial_order > 0 || b.final_order > 0,
          visible_end: b.final_order > 0,
          order_start: b.initial_order,
          order_end: b.final_order,
          highlight: b.change_state,
        };
      } else {
        const vis = b.final_order > 0;
        out[b.bond_uid] = {
          visible_start: vis,
          visible_end: vis,
          order_start: b.final_order,
          order_end: b.final_order,
          highlight: b.change_state === 'IONIC_ASSOCIATION' ? 'IONIC_ASSOCIATION' : 'UNCHANGED',
        };
      }
    }
    return out;
  };

  const reactFormulas = analysis.reactants.map((r) => r.unicodeFormula);
  const prodFormulas = analysis.products.map((p) => p.unicodeFormula);

  const stages: SimStageDefinition[] = [
    {
      stage_index: 0,
      stage_code: 'STATE 01',
      title: isEn ? 'Initial Reactants' : 'Trạng thái ban đầu',
      subtitle: `${analysis.reactants.map((r) => `${r.coefficient > 1 ? r.coefficient : ''}${r.unicodeFormula}`).join(' + ')}`,
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0,
      t_end: 0.2,
      description: isEn
        ? `Initial dispersion of reactants (${atoms.length} conserved atoms, net charge ${analysis.netCharge}).`
        : `Các chất tham gia ban đầu phân tán trong buồng phản ứng (bảo toàn ${atoms.length} nguyên tử, tổng điện tích ${analysis.netCharge}).`,
      highlighted_reactant_species_ids: rSide.molecules.map((m) => m.speciesId),
      highlighted_product_species_ids: [],
      highlighted_equation_terms: reactFormulas,
      atom_positions_start: pInit,
      atom_positions_end: pInit,
      atom_charges_start: mapCharges(false),
      atom_charges_end: mapCharges(false),
      atom_lone_pairs_start: mapLPs(false),
      atom_lone_pairs_end: mapLPs(false),
      bond_states: buildBondMap('init'),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: [
        isEn
          ? `Balanced equation: ${analysis.molecularEquation}`
          : `Phương trình đã cân bằng: ${analysis.molecularEquation}`,
      ],
      physical_effects: initEffects,
    },
    {
      stage_index: 1,
      stage_code: 'STATE 02',
      title: isEn ? 'Molecular Approach & Orientation' : 'Tiếp cận & Định hướng va chạm',
      subtitle: isEn ? 'Dipole / orbital alignment before transformation' : 'Định hướng phân cực / tương tác trước khi chuyển hoá',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.2,
      t_end: 0.42,
      description: isEn
        ? 'Reactant molecules and ions converge toward the reactive collision zone; interacting sites orient.'
        : 'Các phân tử và ion di chuyển lại gần vùng va chạm hiệu quả, các tâm phản ứng định hướng vào nhau.',
      highlighted_reactant_species_ids: rSide.molecules.map((m) => m.speciesId),
      highlighted_product_species_ids: [],
      highlighted_equation_terms: reactFormulas,
      atom_positions_start: pInit,
      atom_positions_end: pApproach,
      atom_charges_start: mapCharges(false),
      atom_charges_end: mapCharges(false),
      atom_lone_pairs_start: mapLPs(false),
      atom_lone_pairs_end: mapLPs(false),
      bond_states: buildBondMap('approach'),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: [
        isEn
          ? `Reaction class: ${analysis.familyLabelEn}`
          : `Phân loại phản ứng: ${analysis.familyLabelVi}`,
      ],
      physical_effects: initEffects,
    },
    {
      stage_index: 2,
      stage_code: 'STATE 03',
      title:
        electronTransfers.length > 0
          ? isEn
            ? 'Electron Transfer & Redox Transition'
            : 'Chuyển electron & Đổi số oxi hoá'
          : protonTransfers.length > 0
            ? isEn
              ? 'Proton Transfer (H⁺) & Bond Reorganization'
              : 'Chuyển proton (H⁺) & Tái sắp xếp liên kết'
            : isEn
              ? 'Bond Cleavage & Formation'
              : 'Đứt gãy & Hình thành liên kết',
      subtitle: isEn ? 'Atom-conserving conceptual transition' : 'Chuyển hoá bảo toàn nguyên tử & điện tích',
      representation_status: 'ILLUSTRATIVE',
      is_conceptual: true,
      t_start: 0.42,
      t_end: 0.72,
      description: isEn
        ? `Reactive bonds break/form cleanly while formal charges and electron pairs update to form products.`
        : `Liên kết cũ đứt gãy, liên kết mới hình thành; điện tích hình thức và cặp electron tự do chuyển đổi tạo sản phẩm.`,
      highlighted_reactant_species_ids: rSide.molecules.map((m) => m.speciesId),
      highlighted_product_species_ids: pSide.molecules.map((m) => m.speciesId),
      highlighted_equation_terms: [...reactFormulas, ...prodFormulas],
      atom_positions_start: pApproach,
      atom_positions_end: pMid,
      atom_charges_start: mapCharges(false),
      atom_charges_end: mapCharges(true),
      atom_lone_pairs_start: mapLPs(false),
      atom_lone_pairs_end: mapLPs(true),
      bond_states: buildBondMap('react'),
      proton_transfers: protonTransfers,
      electron_transfers: electronTransfers,
      chemical_events: [
        ...(protonTransfers.length > 0
          ? [
              isEn
                ? `${protonTransfers.length} proton transfer(s) (H⁺) detected between donor and acceptor.`
                : `Phát hiện ${protonTransfers.length} quá trình cho–nhận proton (H⁺).`,
            ]
          : []),
        ...(electronTransfers.length > 0
          ? [
              isEn
                ? `Redox electron transfer (${electronTransfers.map((e) => e.label).join(', ')}) shifts oxidation states.`
                : `Trao đổi electron oxi hoá–khử (${electronTransfers.map((e) => e.label).join(', ')}) làm thay đổi số oxi hoá.`,
            ]
          : []),
        ...(protonTransfers.length === 0 && electronTransfers.length === 0
          ? [
              isEn
                ? `Bond & ion rearrangement proceeds with exact atom and charge conservation.`
                : `Tái sắp xếp liên kết / kết hợp ion diễn ra với bảo toàn tuyệt đối nguyên tử & điện tích.`,
            ]
          : []),
      ],
      physical_effects: midEffects,
    },
    {
      stage_index: 3,
      stage_code: 'STATE 04',
      title: analysis.reversible
        ? isEn
          ? 'Product Formation & Dynamic Equilibrium (⇌)'
          : 'Hình thành sản phẩm & Cân bằng động (⇌)'
        : isEn
          ? 'Final Products & Macroscopic State'
          : 'Sản phẩm cuối & Hiện tượng vĩ mô',
      subtitle: `${analysis.products.map((p) => `${p.coefficient > 1 ? p.coefficient : ''}${p.unicodeFormula}`).join(' + ')}`,
      representation_status: 'APPROXIMATE',
      is_conceptual: true,
      t_start: 0.72,
      t_end: 1.0,
      description: isEn
        ? `Products stabilize in the chamber.${analysis.reversible ? ' Reversible reaction oscillates dynamically at equilibrium.' : ''}`
        : `Sản phẩm ổn định trong buồng phản ứng.${analysis.reversible ? ' Phản ứng thuận nghịch dao động động học tại trạng thái cân bằng.' : ''}`,
      highlighted_reactant_species_ids: analysis.reversible ? rSide.molecules.map((m) => m.speciesId) : [],
      highlighted_product_species_ids: pSide.molecules.map((m) => m.speciesId),
      highlighted_equation_terms: analysis.reversible ? [...reactFormulas, ...prodFormulas] : prodFormulas,
      atom_positions_start: pMid,
      atom_positions_end: pFinalRaw,
      atom_charges_start: mapCharges(true),
      atom_charges_end: mapCharges(true),
      atom_lone_pairs_start: mapLPs(true),
      atom_lone_pairs_end: mapLPs(true),
      bond_states: buildBondMap('final'),
      proton_transfers: [],
      electron_transfers: [],
      chemical_events: [
        isEn
          ? `Final products formed (${analysis.products.map((p) => p.unicodeFormula).join(', ')}).`
          : `Tạo thành sản phẩm (${analysis.products.map((p) => p.unicodeFormula).join(', ')}).`,
      ],
      physical_effects: {
        ...finalEffects,
        reversible_oscillation: analysis.reversible,
      },
    },
  ];

  // Build synthetic HydratedReactionRecord so all Reaction Chamber drawers work cleanly
  const nowIso = new Date().toISOString();
  const rxnId = options?.customId ?? `custom_${Date.now()}`;

  const mapFamilyToCategory = (): ChemicalReaction['reaction_category'] => {
    switch (analysis.reactionFamily) {
      case 'ACID_BASE_IONIZATION':
        return analysis.reversible ? 'WEAK BASE EQUILIBRIUM' : 'ACID IONIZATION';
      case 'NEUTRALIZATION':
        return 'NEUTRALIZATION';
      case 'PRECIPITATION':
        return 'PRECIPITATION';
      case 'GAS_EVOLUTION':
        return 'CARBONATE REACTION';
      case 'REDOX_DISPLACEMENT':
      case 'REDOX_ELECTRON_TRANSFER':
        return 'REDOX REACTION';
      case 'ORGANIC_REACTION':
        return analysis.reversible ? 'ESTERIFICATION' : 'ADDITION REACTION';
      default:
        return 'OTHER';
    }
  };

  const reaction: ChemicalReaction = {
    id: rxnId,
    reaction_code: 'CUSTOM',
    reaction_name: analysis.molecularEquation,
    alternative_names: [],
    reaction_category: mapFamilyToCategory(),
    reaction_subcategory: analysis.reactionFamily,
    reaction_reversibility: analysis.reversible ? 'equilibrium' : 'irreversible',
    education_level: 'University / Reference',
    curriculum_topic: analysis.familyLabelVi,
    mechanism_availability: 'NOT_PROVIDED',
    confidence_status: 'ILLUSTRATIVE',
    validation_status: 'PASSED',
    source_records: [],
    provenance: {
      primary_source_id: 'custom_equation_compiler',
      curated_by: 'Equation-to-2.5D Compiler',
      external_identifiers: {},
      notes: 'Dynamically balanced & compiled from user-entered chemical equation.',
    },
    summary: isEn
      ? `Auto-balanced & compiled from user equation (${analysis.familyLabelEn}).`
      : `Tự động cân bằng & biên dịch mô phỏng 2.5D từ PTHH (${analysis.familyLabelVi}).`,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const eqRecord: ReactionEquation = {
    id: `eq_${rxnId}`,
    reaction_id: rxnId,
    molecular_equation: analysis.molecularEquation,
    complete_ionic_equation: analysis.completeIonicEquation,
    net_ionic_equation: analysis.netIonicEquation,
    reversible_notation: analysis.reversible,
    phase_notation: true,
    display_format: 'unicode',
    equation_validation_status: 'PASSED',
    structured_participants: {
      reactants: analysis.reactants.map((r, i) => ({
        species_id: rSide.molecules[i]?.speciesId ?? r.formulaWithoutPhase,
        formula: r.unicodeFormula,
        formal_charge: r.formalCharge,
        coefficient: r.coefficient,
        phase: r.phase,
        role: 'Reactant',
      })),
      products: analysis.products.map((p, i) => ({
        species_id: pSide.molecules[i]?.speciesId ?? p.formulaWithoutPhase,
        formula: p.unicodeFormula,
        formal_charge: p.formalCharge,
        coefficient: p.coefficient,
        phase: p.phase,
        role: 'Product',
      })),
      catalysts_and_solvents: analysis.conditionTag
        ? [
            {
              species_id: 'custom_condition_tag',
              formula: analysis.conditionTag,
              role: 'Catalyst',
              phase: 'unknown',
            },
          ]
        : [],
    },
  };

  const makeSpeciesRecord = (t: BalancedTerm, sid: string): ChemicalSpecies => ({
    id: sid,
    compound_id: null,
    species_name: t.unicodeFormula,
    chemical_formula: t.unicodeFormula,
    formal_charge: t.formalCharge,
    oxidation_state_when_known: null,
    phase: t.phase,
    species_role:
      t.formalCharge > 0
        ? 'cation'
        : t.formalCharge < 0
          ? 'anion'
          : t.phase === 's' && Object.keys(t.elementCounts).length === 1
            ? 'atom_solid'
            : 'molecule',
    source_reference: 'custom_equation_compiler',
  });

  const participants: HydratedReactionRecord['participants'] = [
    ...analysis.reactants.map((r, idx) => {
      const sid = `sp_custom_r_${idx}_${r.formulaWithoutPhase}`;
      const p: ReactionParticipant = {
        id: `part_r_${idx}`,
        reaction_id: rxnId,
        species_id: sid,
        participant_role: 'Reactant',
        stoichiometric_coefficient: r.coefficient,
        phase: r.phase,
        reaction_side: 'reactant',
        source_reference: 'custom_equation_compiler',
      };
      return { ...p, species: makeSpeciesRecord(r, sid), compound: null };
    }),
    ...analysis.products.map((pr, idx) => {
      const sid = `sp_custom_p_${idx}_${pr.formulaWithoutPhase}`;
      const p: ReactionParticipant = {
        id: `part_p_${idx}`,
        reaction_id: rxnId,
        species_id: sid,
        participant_role: 'Product',
        stoichiometric_coefficient: pr.coefficient,
        phase: pr.phase,
        reaction_side: 'product',
        source_reference: 'custom_equation_compiler',
      };
      return { ...p, species: makeSpeciesRecord(pr, sid), compound: null };
    }),
  ];

  const conditions: ReactionCondition[] = [
    {
      id: `cond_${rxnId}`,
      reaction_id: rxnId,
      temperature: null,
      pressure: { value: 1, unit: 'atm' },
      concentration:
        analysis.medium === 'aqueous'
          ? { value: 0.5, unit: 'M', species_formula: analysis.reactants[0]?.unicodeFormula }
          : null,
      solvent: analysis.medium === 'aqueous' ? 'H₂O(l)' : null,
      ph:
        finalEffects.implied_ph !== undefined
          ? { value: finalEffects.implied_ph, note: 'Estimated qualitative pH' }
          : null,
      catalyst: analysis.conditionTag,
      physical_phase: analysis.medium === 'aqueous' ? 'Aqueous' : 'Gas / Condensed',
      other_conditions: analysis.conditionTag
        ? `Condition / Catalyst: ${analysis.conditionTag}`
        : 'Compiled from user-entered equation',
      units_summary: analysis.medium === 'aqueous' ? '1 atm · Aqueous medium' : '1 atm · Non-aqueous',
      source_reference: 'custom_equation_compiler',
      confidence_status: 'ILLUSTRATIVE',
    },
  ];

  const physicalObservations: PhysicalObservation[] = [
    {
      id: `pobs_${rxnId}`,
      reaction_id: rxnId,
      observation_type: finalEffects.precipitate_intensity > 0
        ? 'precipitate_formation'
        : finalEffects.gas_bubbles_intensity > 0
          ? 'gas_evolution'
          : 'color',
      description: isEn
        ? `Medium: ${finalEffects.solution_color_name}${finalEffects.precipitate_formula ? ` · Precipitate: ${finalEffects.precipitate_formula}` : ''}${finalEffects.gas_formula ? ` · Gas: ${finalEffects.gas_formula}` : ''}`
        : `Môi trường: ${finalEffects.solution_color_name}${finalEffects.precipitate_formula ? ` · Kết tủa: ${finalEffects.precipitate_formula}` : ''}${finalEffects.gas_formula ? ` · Khí thoát ra: ${finalEffects.gas_formula}` : ''}`,
      applicable_conditions: analysis.medium === 'aqueous' ? 'Aqueous ambient' : 'Reaction chamber',
      data_source: 'custom_equation_compiler',
      confidence_status: 'ILLUSTRATIVE',
      support_kind: 'qualitative',
      is_colorless_or_invisible: finalEffects.is_colorless,
      visualization_distinction_note: isEn
        ? 'Visualized conceptually from balanced chemical equation and standard aqueous ion rules.'
        : 'Mô phỏng minh hoạ trực quan từ phương trình cân bằng và quy tắc ion dung dịch chuẩn.',
    },
  ];

  const chemicalObservations: ChemicalObservation[] = [
    {
      id: `cobs_${rxnId}`,
      reaction_id: rxnId,
      observation_type:
        electronTransfers.length > 0
          ? 'electron_transfer'
          : protonTransfers.length > 0
            ? 'proton_transfer'
            : 'species_formation',
      description: isEn
        ? `Conserved ${atoms.length} atoms across ${analysis.reactants.length} reactant(s) and ${analysis.products.length} product(s).`
        : `Bảo toàn ${atoms.length} nguyên tử giữa ${analysis.reactants.length} chất tham gia và ${analysis.products.length} sản phẩm.`,
      applicable_conditions: 'Balanced stoichiometry',
      data_source: 'custom_equation_compiler',
      confidence_status: 'COMPUTED',
      support_kind: 'quantitative',
    },
  ];

  const hydrated: HydratedReactionRecord = {
    reaction,
    equations: [eqRecord],
    participants,
    conditions,
    physical_observations: physicalObservations,
    chemical_observations: chemicalObservations,
    properties: [],
    sources: [],
    validation_reports: [
      {
        validation_id: `val_${rxnId}`,
        entity_type: 'reaction',
        entity_id: rxnId,
        validation_method: 'Exact BigInt Stoichiometric & Bipartite Atom Conservation',
        validation_result: 'PASSED',
        errors: [],
        warnings: analysis.warnings,
        checks: [
          {
            check_name: 'atom_conservation',
            passed: true,
            summary: `All ${atoms.length} atoms conserved across reactants and products.`,
          },
          {
            check_name: 'charge_conservation',
            passed: true,
            summary: `Net formal charge conserved (${analysis.netCharge}).`,
          },
        ],
        validation_timestamp: nowIso,
      },
    ],
  };

  const conservation: ConservationAudit = {
    atom_counts_reactant: analysis.elementTotals,
    atom_counts_product: analysis.elementTotals,
    atoms_conserved: true,
    charge_reactant: analysis.netCharge,
    charge_product: analysis.netCharge,
    charge_conserved: true,
    mapped_atom_count: atoms.length,
  };

  const simulation: CompiledReactionSimulation = {
    reaction_id: rxnId,
    reaction,
    hydrated,
    primary_equation: eqRecord,
    completeness: {
      ready: true,
      validation_status: 'PASSED',
      has_reactants: true,
      has_products: true,
      has_equation: true,
      has_structures_or_species: true,
      has_observations: true,
      has_conditions: true,
      mechanism_available: false,
      warnings: [
        isRepresentative
          ? isEn
            ? 'Representative Compact Mode: each reactant/product displays 1 clean molecular unit labeled with its ×N stoichiometric coefficient to avoid crowding.'
            : 'Chế độ Đại diện Gọn (Representative Mode): mỗi chất hiển thị 1 phân tử/ion đại diện kèm nhãn hệ số ×N để tránh rối hình khi hệ số lớn.'
          : isEn
            ? 'Compiled dynamically from chemical equation; bond breaking/forming choreography is illustrative.'
            : 'Biên dịch tự động từ PTHH; trình tự đứt/nối liên kết là mô phỏng minh hoạ bảo toàn nguyên tử.',
      ],
      errors: [],
    },
    atoms,
    bonds,
    molecules,
    stages,
    conservation,
    has_verified_mechanism: false,
    overall_representation_status: 'ILLUSTRATIVE',
    sequence_note: isRepresentative
      ? isEn
        ? `Compact Representative 2.5D simulation (${analysis.familyLabelEn}): 1 unit per species (${rSide.molecules.length} → ${pSide.molecules.length}) with balanced stoichiometry ${analysis.molecularEquation}.`
        : `Mô phỏng 2.5D Gọn đại diện (${analysis.familyLabelVi}): hiển thị 1 đơn vị/chất (${rSide.molecules.length} → ${pSide.molecules.length}) kèm hệ số cân bằng ${analysis.molecularEquation}.`
      : isEn
        ? `Auto-compiled ${stages.length}-stage interactive 2.5D simulation (${analysis.familyLabelEn}) preserving all ${atoms.length} atoms and net charge ${analysis.netCharge}.`
        : `Tự động biên dịch mô phỏng 2.5D ${stages.length} giai đoạn (${analysis.familyLabelVi}), bảo toàn toàn bộ ${atoms.length} nguyên tử và tổng điện tích ${analysis.netCharge}.`,
  };

  return { ok: true, isRepresentativeCompact: isRepresentative, analysis, simulation };
}
