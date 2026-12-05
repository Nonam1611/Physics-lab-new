export interface ParamSpec {
  key: string;
  label: string;
  labelEn: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  default: number;
  desc?: string;
  descEn?: string;
  customMin?: number;
  customMax?: number;
}

export interface QuantityItem {
  symbol: string;
  name: string;
  nameEn: string;
  unit: string;
  desc?: string;
  descEn?: string;
}

export interface PresetSpec {
  name: string;
  nameEn: string;
  params: Record<string, number>;
}

export interface FormulaItem {
  expr: string;
  desc: string;
  descEn: string;
}

export interface CheckItem {
  label: string;
  labelEn: string;
  formula: string;
  analytic: number;
  numeric: number;
  unit: string;
  tol: number;
  relError: number;
  passed: boolean;
}

export interface SimSample {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  speed: number;
  K?: number;
  U?: number;
  E?: number;
  x2?: number;
  y2?: number;
  vx2?: number;
  vy2?: number;
  x3?: number;
  y3?: number;
  extra?: Record<string, number>;
}

export interface VectorArrow {
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  label: string;
  color: string;
  kind: 'velocity' | 'accel' | 'force' | 'normal';
  isComponent?: boolean;
}

export interface GraphLine {
  key: string;
  label: string;
  color: string;
}

export interface GraphDef {
  id: string;
  title: string;
  titleEn: string;
  xKey: string;
  xLabel: string;
  yUnit: string;
  lines: GraphLine[];
}

export interface TableCol {
  key: string;
  label: string;
  unit: string;
  digits: number;
}

export type SimVisualMode =
  | 'cartesian'
  | 'kinematics1d'
  | 'circular'
  | 'incline'
  | 'spring'
  | 'pendulum'
  | 'double_pendulum'
  | 'collision'
  | 'orbit'
  | 'wave'
  | 'thermo'
  | 'field'
  | 'circuit'
  | 'optics_lens'
  | 'optics_refraction'
  | 'optics_interference';

export interface SimBadge {
  label: string;
  labelEn: string;
  tone: 'ok' | 'warn';
}

export interface SummaryMetric {
  label: string;
  labelEn: string;
  value: number;
  unit: string;
  digits?: number;
}

export interface SimOutput {
  duration: number;
  samples: SimSample[];
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number };
  vectorsAt: (idx: number, params: Record<string, number>) => VectorArrow[];
  checks: CheckItem[];
  badges: SimBadge[];
  summary: SummaryMetric[];
  meta?: Record<string, number | string | boolean>;
}

export interface SimDefinition {
  id: string;
  visualMode: SimVisualMode;
  params: ParamSpec[];
  presets: PresetSpec[];
  formulas: FormulaItem[];
  quantities?: QuantityItem[];
  assumptions: string[];
  assumptionsEn: string[];
  graphs: GraphDef[];
  table: TableCol[];
  compute: (params: Record<string, number>) => SimOutput;
}
