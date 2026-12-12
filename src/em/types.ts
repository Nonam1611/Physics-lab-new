import type {
  FormulaItem,
  GraphDef,
  ParamSpec,
  PresetSpec,
  QuantityItem,
  SimSample,
  SummaryMetric,
  TableCol,
  VectorArrow,
} from '../physics/types';

export type EMLabId = 'circuit' | 'magnetic' | 'induction';

export type CircuitTopology = 'series' | 'parallel' | 'mixed';
export type CircuitLoadType = 'resistor' | 'lamp';
export type CircuitProbeTarget = 'source' | 'load1' | 'load2' | 'load3';

export interface CircuitComponentConfig {
  id: 'load1' | 'load2' | 'load3';
  label: string;
  type: CircuitLoadType;
  resistance: number; // Ohm
  closed: boolean; // switch state for that element/branch
  ratedVoltage: number; // nominal lamp voltage for glow scaling
}

export interface CircuitInput {
  topology: CircuitTopology;
  emf: number; // V
  internalR: number; // Ohm
  mainSwitchClosed: boolean;
  probeTarget: CircuitProbeTarget;
  durationSec: number;
  loads: [CircuitComponentConfig, CircuitComponentConfig, CircuitComponentConfig];
}

export interface CircuitBranchReadout {
  id: 'load1' | 'load2' | 'load3';
  label: string;
  type: CircuitLoadType;
  closed: boolean;
  resistance: number;
  current: number; // A
  voltage: number; // V
  power: number; // W
  glowFraction: number; // 0..1.5
}

export type CircuitFaultStatus = 'nominal' | 'open_circuit' | 'partial_open' | 'short_circuit';

export interface CircuitSolution {
  topology: CircuitTopology;
  status: CircuitFaultStatus;
  statusReasonVi: string;
  statusReasonEn: string;
  mainSwitchClosed: boolean;
  rEqExternal: number; // Infinity when open, 0 when short
  totalCurrent: number; // A
  terminalVoltage: number; // V
  internalDrop: number; // V
  sourcePower: number; // W
  loadPowerTotal: number; // W
  internalLossPower: number; // W
  efficiency: number; // 0..1
  kclResidual: number; // A
  kvlResidual: number; // V
  branches: [CircuitBranchReadout, CircuitBranchReadout, CircuitBranchReadout];
  probed: {
    target: CircuitProbeTarget;
    ammeterA: number;
    voltmeterV: number;
    powerW: number;
  };
  derivationStepsVi: string[];
  derivationStepsEn: string[];
}

export type MagneticSourceMode = 'bar_magnet' | 'straight_wire' | 'circular_loop' | 'solenoid';

export interface MagneticFieldInput {
  mode: MagneticSourceMode;
  currentA: number; // signed A (-20..+20)
  dipoleMoment: number; // A·m^2 for bar magnet
  radiusM: number; // m for loop/solenoid
  turnsN: number; // turns for solenoid/loop
  lengthM: number; // m for solenoid / pole separation
  probeX: number; // m
  probeY: number; // m
  showRightHandRule: boolean;
}

export interface MagneticVector2D {
  x: number;
  y: number;
  bx: number;
  by: number;
  mag: number;
}

export interface MagneticStreamline {
  points: Array<{ x: number; y: number }>;
  closed: boolean;
}

export interface MagneticFieldSolution {
  mode: MagneticSourceMode;
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number };
  probe: MagneticVector2D;
  characteristicB: number; // T at reference point
  characteristicLabelVi: string;
  characteristicLabelEn: string;
  lattice: MagneticVector2D[];
  streamlines: MagneticStreamline[];
  distanceCurve: Array<{ r: number; bMagT: number; bMagMt: number }>;
  assumptionsVi: string[];
  assumptionsEn: string[];
  formulas: FormulaItem[];
}

export type InductionMode = 'moving_magnet' | 'moving_coil' | 'varying_field' | 'ac_generator';

export interface InductionInput {
  mode: InductionMode;
  turnsN: number;
  areaM2: number; // m^2
  fieldB0: number; // T
  speedOrOmega: number; // m/s (linear) or rad/s (angular/oscillation)
  resistanceR: number; // Ohm
  polarity: 1 | -1; // +1 = N pole leading / +B, -1 = S pole leading / -B
}

export interface EMFrame extends SimSample {
  /** Primary scalar readout for circuit / magnetic / induction */
  voltage?: number;
  current?: number;
  power?: number;
  energyJ?: number;
  fluxWb?: number;
  emfV?: number;
  bFieldT?: number;
  bInducedT?: number;
  lenzForceN?: number;
  actorX?: number;
  actorAngleRad?: number;
  regimeLabel?: string;
}

export interface EMOutput {
  labId: EMLabId;
  duration: number;
  dtFixed: number;
  frames: EMFrame[];
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number };
  vectorsAt: (idx: number) => VectorArrow[];
  summary: SummaryMetric[];
  graphs: GraphDef[];
  tableCols: TableCol[];
  formulas: FormulaItem[];
  quantities: QuantityItem[];
  assumptionsVi: string[];
  assumptionsEn: string[];
  analysisStepsVi: string[];
  analysisStepsEn: string[];
  circuitSolution?: CircuitSolution;
  magneticSolution?: MagneticFieldSolution;
  meta?: Record<string, number | string | boolean>;
}

export interface EMPreset<T> {
  id: string;
  nameVi: string;
  nameEn: string;
  input: T;
}

export interface EMLabDefinitionInfo {
  id: EMLabId;
  index: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  params: ParamSpec[];
  presets: PresetSpec[];
}

export type EMValidationGate = 'alpha' | 'beta' | 'stress';

export interface EMValidationAssertion {
  id: string;
  gate: EMValidationGate;
  nameVi: string;
  nameEn: string;
  formulaOrRule: string;
  expected: number;
  actual: number;
  unit: string;
  relError: number;
  tol: number;
  passed: boolean;
  detail: string;
}

export interface EMValidationReport {
  labId: EMLabId;
  titleVi: string;
  titleEn: string;
  alphaPassed: boolean;
  betaPassed: boolean;
  stressPassed: boolean;
  overallStatus: 'PASSED' | 'FAILED';
  durationMs: number;
  maxRelError: number;
  assertions: EMValidationAssertion[];
}
