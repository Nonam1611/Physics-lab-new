export type FeaLabId =
  | 'bar1d'
  | 'beam'
  | 'plate2d'
  | 'mesh'
  | 'materials'
  | 'boundary'
  | 'stressmap';

export type FeaElementType = 'cst' | 'q4';
export type FeaBeamSupport = 'cantilever' | 'simply_supported';
export type FeaBoundaryType = 'cantilever_left' | 'pin_roller' | 'patch_tension';
export type FeaLoadType = 'tip_point' | 'axial_pull' | 'distributed_top' | 'prescribed_disp';
export type FeaFieldMap = 'vonMises' | 'displacement' | 'sigmaX' | 'tauXY' | 'strain';

export interface FeaMaterialPreset {
  id: string;
  nameVi: string;
  nameEn: string;
  youngGpa: number;
  poisson: number;
  density: number; // kg/m^3
  yieldMpa: number;
}

export interface FeaParams {
  labId: FeaLabId;
  lengthM: number;
  heightM: number;
  thicknessM: number;
  areaCm2: number; // for 1D bar
  nx: number;
  ny: number;
  elementType: FeaElementType;
  beamSupport: FeaBeamSupport;
  boundaryType: FeaBoundaryType;
  loadType: FeaLoadType;
  forceKn: number;
  udlKnPerM: number;
  prescribedMm: number;
  materialId: string;
  youngGpa: number;
  poisson: number;
  density: number;
  yieldMpa: number;
}

export interface Fea1DStation {
  x: number;
  uMm: number;
  strain: number;
  stressMpa: number;
  shearKn: number;
  momentKnm: number;
}

export interface Fea2DNode {
  id: number;
  x: number;
  y: number;
  ux: number; // m
  uy: number; // m
  fixedX: boolean;
  fixedY: boolean;
}

export interface Fea2DElementResult {
  id: number;
  nodeIds: number[];
  cx: number;
  cy: number;
  sigmaX: number; // Pa
  sigmaY: number; // Pa
  tauXY: number; // Pa
  vonMises: number; // Pa
  strainEq: number;
  dispMag: number; // m
}

export interface FeaSolution {
  kind: 'bar1d' | 'beam' | 'plate2d';
  dofCount: number;
  elementCount: number;
  residualRel: number;
  equilibriumResidualN: number;
  maxDisplacementMm: number;
  maxStressMpa: number;
  maxShearMpa: number;
  maxStrain: number;
  minSafetyFactor: number;
  yieldExceeded: boolean;
  totalMassKg: number;
  reactionForceKn: number;
  stations1D: Fea1DStation[];
  nodes2D: Fea2DNode[];
  elements2D: Fea2DElementResult[];
  analyticRef?: {
    labelVi: string;
    labelEn: string;
    expectedMaxDispMm: number;
    expectedMaxStressMpa: number;
  };
}

export interface FeaMeshConvergencePoint {
  label: string;
  elementCount: number;
  dofCount: number;
  maxDispMm: number;
  maxVonMisesMpa: number;
}

export interface FeaModeInfo {
  id: FeaLabId;
  code: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
}

export type FeaValidationGate = 'alpha' | 'beta' | 'stress';

export interface FeaValidationAssertion {
  id: string;
  gate: FeaValidationGate;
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

export interface FeaValidationReport {
  labId: FeaLabId;
  titleVi: string;
  titleEn: string;
  alphaPassed: boolean;
  betaPassed: boolean;
  stressPassed: boolean;
  overallStatus: 'PASSED' | 'FAILED';
  durationMs: number;
  maxRelError: number;
  assertions: FeaValidationAssertion[];
}
