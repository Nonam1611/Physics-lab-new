export type PropulsionGroupId = 'thermo' | 'em_control' | 'jet_plasma';

export type PropulsionEngineId =
  | 'vcr_engine'
  | 'wankel_rotary'
  | 'stirling_multistage'
  | 'sync_excited'
  | 'servo_microstep'
  | 'linear_srm'
  | 'turbofan_scramjet'
  | 'ion_hall'
  | 'fusion_mhd';

export interface VcrParams {
  compressionRatio: number; // 8.0 .. 14.0
  boostBar: number; // 0.0 .. 1.8 bar
  rpm: number; // 1200 .. 6800
  throttlePct: number; // 20 .. 100
  fuelOctane: 92 | 95 | 98 | 100;
  cylinders: 4 | 5;
}

export interface WankelParams {
  eccentricityMm: number; // 12 .. 18
  generatingRadiusMm: number; // 95 .. 125
  rpm: number; // 1500 .. 8500
  throttlePct: number; // 25 .. 100
  apexSealLeakagePct: number; // 0 .. 12
}

export interface StirlingParams {
  hotTempK: number; // 650 .. 1150
  coldTempK: number; // 280 .. 420
  meanPressureBar: number; // 5 .. 60
  regeneratorEffPct: number; // 50 .. 98
  phaseAngleDeg: number; // 60 .. 120
  rpm: number; // 400 .. 3200
}

export interface ThermoCyclePoint {
  angleDeg: number; // 0..720 (VCR/Wankel) or 0..360 (Stirling)
  volumeCc: number;
  pressureBar: number;
  temperatureK: number;
  entropyIndex: number; // Normalized specific entropy delta (kJ/kg·K relative)
  strokeLabelVi: string;
  strokeLabelEn: string;
}

export interface ThermoEngineResult {
  engineId: 'vcr_engine' | 'wankel_rotary' | 'stirling_multistage';
  cyclePoints: ThermoCyclePoint[];
  thermalEfficiencyPct: number;
  carnotLimitPct?: number;
  indicatedWorkJPerCycle: number;
  brakePowerKw: number;
  torqueNm: number;
  peakPressureBar: number;
  peakTempK: number;
  specificFuelOrHeatMetric: number; // BSFC (g/kWh) for IC, Heat Input (kW) for Stirling
  knockMarginPct?: number; // VCR knock safety margin (<0 indicates knock risk)
  torqueRipplePct: number;
  clearanceVolumeCc: number;
  sweptVolumeCc: number;
  summaryVi: string;
  summaryEn: string;
}

export interface SavedPropulsionRun {
  id: string;
  engineId: PropulsionEngineId;
  title: string;
  summaryVi: string;
  summaryEn: string;
  createdAt: string;
}

// ============================================================
// Phase 2: Electromagnetics & Closed-Loop Control Motors
// ============================================================

export interface SyncExcitedParams {
  fieldCurrentA: number; // 1.0 .. 8.0 A (adjustable rotor excitation)
  frequencyHz: number; // 25 .. 90 Hz
  loadTorqueNm: number; // 15 .. 160 N·m
  statorVoltageV: number; // 180 .. 260 V (L-N RMS)
  poles: 4 | 6;
}

export interface ServoMicrostepParams {
  microstepDivisor: 1 | 2 | 4 | 8 | 16 | 32;
  kp: number; // 1.0 .. 18.0
  ki: number; // 0.0 .. 20.0
  kd: number; // 0.05 .. 1.5
  targetAngleDeg: number; // 30 .. 360 deg
  loadInertiaGcm2: number; // 5 .. 45 (×10^-4 kg·m^2)
  loadTorqueNm: number; // 0.0 .. 3.5 N·m
}

export interface LinearSrmParams {
  topology: 'rotary_srm' | 'linear_srm';
  phaseCurrentA: number; // 4 .. 24 A
  turnOnAngleDeg: number; // -15 .. +15 deg
  dwellAngleDeg: number; // 15 .. 42 deg
  speedRpmOrDmPerSec: number; // 300 .. 3600 (RPM) or 3..36 (0.1 m/s)
}

export interface EmCurvePoint {
  x: number; // Angle (deg), Time (ms), or Excitation Current (A)
  primary: number; // Main trace (Torque, Angle, or Stator Current Ia)
  secondary: number; // Reference/secondary trace (Target, Inductance L, or Power Factor)
  tertiary?: number; // Extra trace (Phase Current or Power)
}

export interface EmEngineResult {
  engineId: 'sync_excited' | 'servo_microstep' | 'linear_srm';
  primaryCurve: EmCurvePoint[];
  secondaryCurve: EmCurvePoint[];
  efficiencyPct: number;
  mechanicalPowerKw: number;
  torqueOrForceValue: number; // N·m or N
  torqueOrForceUnit: 'N·m' | 'N';
  metricA: { labelVi: string; labelEn: string; value: string };
  metricB: { labelVi: string; labelEn: string; value: string };
  metricC: { labelVi: string; labelEn: string; value: string };
  metricD: { labelVi: string; labelEn: string; value: string };
  stabilityAlert: boolean;
  torqueRipplePct: number;
  summaryVi: string;
  summaryEn: string;
}

// ============================================================
// Phase 3: Jet, Space & Applied Plasma Propulsion
// ============================================================

export interface TurbofanScramjetParams {
  mode: 'turbofan' | 'ramjet_scramjet';
  machNumber: number; // 0.0..0.92 (Turbofan) or 2.0..8.5 (Scramjet)
  altitudeKm: number; // 0..14 (Turbofan) or 15..38 (Scramjet)
  bypassRatio: number; // 2.0..11.0 (Turbofan)
  overallPressureRatio: number; // 15..45 (Turbofan)
  combustorTempK: number; // 1250..2200 K
  equivalenceRatio: number; // 0.3..1.2 (Scramjet)
  rampAngleDeg: number; // 8..22 deg (Scramjet oblique shock wedge)
}

export interface IonHallParams {
  thrusterType: 'hall_het' | 'gridded_ion';
  propellant: 'xenon' | 'krypton';
  dischargeVoltageV: number; // 250..2200 V
  massFlowMgPerSec: number; // 2..24 mg/s
  magneticFieldMt: number; // 10..45 mT
}

export interface FusionMhdParams {
  concept: 'fusion_mirror' | 'mhd_channel';
  magneticFieldT: number; // 1.5..14.0 T
  plasmaTempKevOrCond: number; // 10..45 keV (Fusion) or 20..300 S/m (MHD)
  densityOrCurrent: number; // 0.5..6.0 (1e20 m^-3) or 4..30 (A/cm^2)
  nozzleExpansionRatio: number; // 4..25
}

export interface AeroPlasmaPoint {
  x: number;
  primary: number;
  secondary: number;
  label?: string;
}

export interface AeroPlasmaResult {
  engineId: 'turbofan_scramjet' | 'ion_hall' | 'fusion_mhd';
  primaryCurve: AeroPlasmaPoint[];
  secondaryCurve: AeroPlasmaPoint[];
  thrustValue: number;
  thrustUnit: 'kN' | 'mN';
  specificImpulseSec: number;
  exhaustVelocityKmS: number;
  efficiencyPct: number;
  metricA: { labelVi: string; labelEn: string; value: string };
  metricB: { labelVi: string; labelEn: string; value: string };
  metricC: { labelVi: string; labelEn: string; value: string };
  metricD: { labelVi: string; labelEn: string; value: string };
  stabilityAlert: boolean;
  summaryVi: string;
  summaryEn: string;
}


