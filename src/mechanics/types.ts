import type {
  FormulaItem,
  GraphDef,
  ParamSpec,
  PresetSpec,
  QuantityItem,
  SimBadge,
  SimSample,
  SummaryMetric,
  TableCol,
  VectorArrow,
} from '../physics/types';

export type MechanicsLabId =
  | 'projectile'
  | 'collision'
  | 'pendulum'
  | 'energy'
  | 'friction';

export interface MechanicsFrame extends SimSample {
  /** Height above ground reference plane for 2.5D shadow scale */
  elevation: number;
  /** Cumulative dissipated thermal energy (J) */
  Q_loss: number;
  /** Secondary body velocity & momenta (used in collision) */
  p1?: number;
  p2?: number;
  pTotal?: number;
  /** Angular displacement (rad) & angular velocity (rad/s) for pendulum */
  thetaRad?: number;
  omega?: number;
  /** Track / ramp tangential position & angle */
  sPos?: number;
  slopeAngleDeg?: number;
  /** Discrete mechanics regime */
  regime?: 'flight' | 'pre_impact' | 'post_impact' | 'swing' | 'static' | 'kinetic';
}

export interface MechanicsBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface MechanicsOutput {
  labId: MechanicsLabId;
  duration: number;
  frames: MechanicsFrame[];
  bounds: MechanicsBounds;
  vectorsAt: (idx: number, params: Record<string, number>) => VectorArrow[];
  summary: SummaryMetric[];
  badges: SimBadge[];
  /** Optional vacuum/ideal comparison curve points for 2.5D overlay */
  referencePath?: Array<{ x: number; y: number }>;
  meta?: Record<string, number | string | boolean>;
}

export interface MechanicsLabDefinition {
  id: MechanicsLabId;
  index: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  accent: string;
  params: ParamSpec[];
  presets: PresetSpec[];
  formulas: FormulaItem[];
  quantities: QuantityItem[];
  assumptionsVi: string[];
  assumptionsEn: string[];
  graphs: GraphDef[];
  tableCols: TableCol[];
  compute: (params: Record<string, number>) => MechanicsOutput;
}

export type ValidationGateLevel = 'alpha' | 'beta' | 'stress';

export interface ValidationAssertion {
  id: string;
  level: ValidationGateLevel;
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

export interface LabValidationReport {
  labId: MechanicsLabId;
  titleVi: string;
  titleEn: string;
  alphaPassed: boolean;
  betaPassed: boolean;
  stressPassed: boolean;
  /** Strictly 'PASSED' only when alphaPassed && betaPassed && stressPassed */
  overallStatus: 'PASSED' | 'FAILED';
  durationMs: number;
  maxRelError: number;
  assertions: ValidationAssertion[];
}
