import { CIRCUIT_PRESETS, computeCircuitLab } from './engines/CircuitEngine';
import { INDUCTION_PRESETS, computeInductionLab } from './engines/InductionEngine';
import { MAGNETIC_PRESETS, computeMagneticFieldLab } from './engines/MagneticFieldEngine';
import type {
  CircuitInput,
  EMLabId,
  InductionInput,
  MagneticFieldInput,
} from './types';

export interface EMTabMeta {
  id: EMLabId;
  index: string;
  shortTitle: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
}

export const EM_LABS: EMTabMeta[] = [
  {
    id: 'circuit',
    index: '01',
    shortTitle: 'Circuit Lab',
    titleVi: 'P2.1 Circuit Lab (Mạch điện 2.5D)',
    titleEn: 'P2.1 Circuit Lab',
    subtitleVi: 'Mạch nối tiếp, song song, hỗn hợp, định luật Ohm, Kirchhoff & đo đầu dò',
    subtitleEn: 'Series, parallel & mixed circuits, Ohm & Kirchhoff laws, and live probes',
  },
  {
    id: 'magnetic',
    index: '02',
    shortTitle: 'Magnetic Field Lab',
    titleVi: 'P2.2 Magnetic Field Lab (Từ trường 2.5D)',
    titleEn: 'P2.2 Magnetic Field Lab',
    subtitleVi: 'Đường sức từ, véc-tơ B và quy tắc nắm tay phải cho nam châm, dây thẳng, vòng tròn & ống dây',
    subtitleEn: 'Field lines, B vectors, and right-hand rule for bar magnet, wire, loop & solenoid',
  },
  {
    id: 'induction',
    index: '03',
    shortTitle: 'Induction Lab',
    titleVi: 'P2.3 Electromagnetic Induction Lab (Faraday–Lenz)',
    titleEn: 'P2.3 Electromagnetic Induction Lab',
    subtitleVi: 'Từ thông Φ(t), suất điện động cảm ứng e = −dΦ/dt, định luật Lenz & máy phát điện',
    subtitleEn: 'Magnetic flux Φ(t), Faraday EMF e = −dΦ/dt, Lenz opposition & AC generator',
  },
];

export const EM_LAB_BY_ID: Record<EMLabId, EMTabMeta> = {
  circuit: EM_LABS[0],
  magnetic: EM_LABS[1],
  induction: EM_LABS[2],
};

export function cloneCircuitInput(src: CircuitInput): CircuitInput {
  return {
    ...src,
    loads: [
      { ...src.loads[0] },
      { ...src.loads[1] },
      { ...src.loads[2] },
    ],
  };
}

export function getDefaultCircuitInput(): CircuitInput {
  return cloneCircuitInput(CIRCUIT_PRESETS[0].input);
}

export function getDefaultMagneticInput(): MagneticFieldInput {
  return { ...MAGNETIC_PRESETS[0].input };
}

export function getDefaultInductionInput(): InductionInput {
  return { ...INDUCTION_PRESETS[0].input };
}

export { computeCircuitLab, computeMagneticFieldLab, computeInductionLab };
