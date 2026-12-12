export type NBodyLabId =
  | 'twobody'
  | 'orbital'
  | 'multibody'
  | 'vectors'
  | 'conservation'
  | 'custom';

export type NBodyIntegrator = 'verlet' | 'rk4';
export type OrbitConicPreset = 'circular' | 'elliptical' | 'escape';

export interface NBodyBody {
  id: string;
  name: string;
  mass: number;
  radius: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  fx: number;
  fy: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

export interface NBodyInvariants {
  time: number;
  kinetic: number;
  potential: number;
  totalEnergy: number;
  initialEnergy: number;
  energyDriftRel: number;
  px: number;
  py: number;
  momentumMag: number;
  angularMomentum: number;
  comX: number;
  comY: number;
  comVx: number;
  comVy: number;
}

export interface NBodyState {
  labId: NBodyLabId;
  G: number;
  softening: number;
  dt: number;
  integrator: NBodyIntegrator;
  bodies: NBodyBody[];
  invariants: NBodyInvariants;
  history: Array<{
    t: number;
    K: number;
    U: number;
    E: number;
    drift: number;
    Lz: number;
  }>;
}

export interface NBodyModeInfo {
  id: NBodyLabId;
  code: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
}

export interface SavedNBodyPreset {
  id: string;
  name: string;
  createdAt: string;
  G: number;
  softening: number;
  dt: number;
  bodies: Array<Pick<NBodyBody, 'id' | 'name' | 'mass' | 'radius' | 'x' | 'y' | 'vx' | 'vy' | 'color'>>;
}

export type NBodyValidationGate = 'alpha' | 'beta' | 'stress';

export interface NBodyValidationAssertion {
  id: string;
  gate: NBodyValidationGate;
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

export interface NBodyValidationReport {
  labId: NBodyLabId;
  titleVi: string;
  titleEn: string;
  alphaPassed: boolean;
  betaPassed: boolean;
  stressPassed: boolean;
  overallStatus: 'PASSED' | 'FAILED';
  durationMs: number;
  maxRelError: number;
  assertions: NBodyValidationAssertion[];
}
