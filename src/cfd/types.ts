export type CfdLabId =
  | 'flow'
  | 'pressure'
  | 'laminar'
  | 'turbulence'
  | 'obstacles'
  | 'viscosity';

export type CfdObstacleShape = 'none' | 'cylinder' | 'square' | 'airfoil';
export type CfdBoundaryMode = 'noslip_walls' | 'freeslip_walls';
export type CfdFieldView = 'speed' | 'pressure' | 'vorticity';

export interface CfdParams {
  labId: CfdLabId;
  inflowSpeed: number; // m/s
  kinematicViscosity: number; // m^2/s
  density: number; // kg/m^3
  boundaryMode: CfdBoundaryMode;
  obstacleShape: CfdObstacleShape;
  obstacleX: number; // normalized 0.18..0.65 of domain length
  obstacleY: number; // normalized 0.25..0.75 of channel height
  obstacleRadius: number; // m (0.06..0.22)
  perturbation: number; // 0..0.35 inflow shear/perturbation for CFD-04
}

export interface CfdParticle {
  x: number;
  y: number;
  age: number;
  life: number;
}

export interface CfdProfilePoint {
  y: number;
  uNumeric: number;
  uPoiseuille: number;
}

export interface CfdTelemetry {
  simTime: number;
  steps: number;
  reynolds: number;
  cfl: number;
  maxDiv: number;
  maxSpeed: number;
  pMin: number;
  pMax: number;
  pressureDrop: number;
  dragForce: number; // N per unit span (N/m)
  liftForce: number; // N/m
  dragCoeff: number;
  regimeVi: string;
  regimeEn: string;
}

export interface CfdSimulationState {
  nx: number;
  ny: number;
  lx: number;
  hy: number;
  dx: number;
  dy: number;
  params: CfdParams;
  u: Float64Array;
  v: Float64Array;
  uPrev: Float64Array;
  vPrev: Float64Array;
  p: Float64Array;
  pPhys: Float64Array;
  div: Float64Array;
  curl: Float64Array;
  dye: Float64Array;
  dyePrev: Float64Array;
  solidMask: Uint8Array;
  particles: CfdParticle[];
  telemetry: CfdTelemetry;
  history: Array<{ t: number; maxSpeed: number; dragForce: number; pressureDrop: number; maxDiv: number }>;
}

export interface CfdLabModeInfo {
  id: CfdLabId;
  code: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  defaultFieldView: CfdFieldView;
  defaults: Partial<CfdParams>;
}

export interface CfdViscositySnapshot {
  id: string;
  labelVi: string;
  labelEn: string;
  nu: number;
  mu: number;
  reynolds: number;
  dragForce: number;
  dragCoeff: number;
  pressureDrop: number;
}

export interface CfdProbeSample {
  x: number;
  y: number;
  u: number;
  v: number;
  speed: number;
  pressure: number;
  vorticity: number;
  inSolid: boolean;
}

export type CfdValidationGate = 'alpha' | 'beta' | 'stress';

export interface CfdValidationAssertion {
  id: string;
  gate: CfdValidationGate;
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

export interface CfdValidationReport {
  labId: CfdLabId;
  titleVi: string;
  titleEn: string;
  alphaPassed: boolean;
  betaPassed: boolean;
  stressPassed: boolean;
  overallStatus: 'PASSED' | 'FAILED';
  durationMs: number;
  maxRelError: number;
  assertions: CfdValidationAssertion[];
}
