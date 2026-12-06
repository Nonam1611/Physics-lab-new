import { computeAtomLewisStats } from './formulaEngine';
import { getElementBySymbol } from './elements';
import { computeBondAngleDegrees } from './presets';
import type { AtomRecord, BondRecord, MoleculeData } from './types';

export interface MeasuredBondAngleItem {
  id: string;
  atomAId: number;
  centerId: number;
  atomBId: number;
  label: string; // e.g. "H2 – O1 – H3"
  actualDeg: number;
  idealVseprDeg: number | null;
  deviationNote: string;
}

export interface VseprCenterReport {
  centerAtomId: number;
  centerLabel: string;
  bondingRegions: number;
  lonePairs: number;
  stericNumber: number;
  vseprNotation: string; // e.g. "AX₂E₂"
  electronGeometry: string;
  molecularGeometry: string;
  idealAngleDeg: number;
  hybridization: string;
  explanationVi: string;
}

export interface MolecularPolarityReport {
  dipoleMagnitudeApprox: number; // scaled Δχ vector magnitude
  isPolar: boolean;
  polarityLabel: string;
  explanationVi: string;
  dipoleVector: [number, number, number]; // unit or scaled direction δ⁺ -> δ⁻
}

export interface MoleculeGeometryAnalysis {
  centers: VseprCenterReport[];
  angles: MeasuredBondAngleItem[];
  polarity: MolecularPolarityReport;
}

function classifyVsepr(
  bondingRegions: number,
  lonePairs: number,
  symbol: string
): {
  electronGeometry: string;
  molecularGeometry: string;
  idealAngleDeg: number;
  hybridization: string;
  explanationVi: string;
} {
  const sn = bondingRegions + lonePairs;

  if (sn <= 1) {
    return {
      electronGeometry: 'Đầu mút (1 miền)',
      molecularGeometry: 'Hai nguyên tử / Đầu nhánh',
      idealAngleDeg: 180,
      hybridization: symbol === 'H' ? '1s' : 'AO hoá trị',
      explanationVi: 'Nguyên tử biên liên kết với một nguyên tử lân cận.',
    };
  }

  if (sn === 2) {
    return {
      electronGeometry: 'Đường thẳng (Linear)',
      molecularGeometry: 'Đường thẳng (Linear)',
      idealAngleDeg: 180,
      hybridization: 'sp',
      explanationVi: '2 miền mật độ electron đẩy nhau về hai phía đối diện (180°) theo mô hình VSEPR AX₂.',
    };
  }

  if (sn === 3) {
    if (lonePairs === 0) {
      return {
        electronGeometry: 'Tam giác phẳng',
        molecularGeometry: 'Tam giác phẳng (Trigonal Planar)',
        idealAngleDeg: 120,
        hybridization: 'sp²',
        explanationVi: '3 cặp liên kết phân bố đều trên một mặt phẳng tạo các góc 120° (AX₃).',
      };
    }
    return {
      electronGeometry: 'Tam giác phẳng',
      molecularGeometry: 'Gấp khúc (Bent, ~117°)',
      idealAngleDeg: 120,
      hybridization: 'sp²',
      explanationVi: '1 cặp electron tự do đẩy mạnh hơn cặp liên kết khiến góc liên kết khép nhẹ dưới 120°.',
    };
  }

  if (sn === 4) {
    if (lonePairs === 0) {
      return {
        electronGeometry: 'Tứ diện đều',
        molecularGeometry: 'Tứ diện (Tetrahedral)',
        idealAngleDeg: 109.5,
        hybridization: 'sp³',
        explanationVi: '4 cặp electron liên kết hướng về 4 đỉnh tứ diện đều với góc chuẩn 109,5° (AX₄).',
      };
    }
    if (lonePairs === 1) {
      return {
        electronGeometry: 'Tứ diện',
        molecularGeometry: 'Chóp tam giác (Trigonal Pyramidal)',
        idealAngleDeg: 107.0,
        hybridization: 'sp³',
        explanationVi: '1 cặp electron tự do (LP) chiếm không gian lớn hơn cặp liên kết (BP), nén góc xuống ~107° (như NH₃).',
      };
    }
    return {
      electronGeometry: 'Tứ diện',
      molecularGeometry: 'Gấp khúc / Chữ V (Bent)',
      idealAngleDeg: 104.5,
      hybridization: 'sp³',
      explanationVi: '2 cặp electron tự do đẩy mạnh hai cặp liên kết lại gần nhau, thu hẹp góc còn ~104,5° (như H₂O).',
    };
  }

  if (sn === 5) {
    if (lonePairs === 0) {
      return {
        electronGeometry: 'Lưỡng tháp tam giác',
        molecularGeometry: 'Lưỡng tháp tam giác',
        idealAngleDeg: 90,
        hybridization: 'sp³d',
        explanationVi: 'Gồm góc xích đạo 120° và góc trục 90°/180° (AX₅).',
      };
    }
    if (lonePairs === 1) {
      return {
        electronGeometry: 'Lưỡng tháp tam giác',
        molecularGeometry: 'Bập bênh (Seesaw)',
        idealAngleDeg: 102,
        hybridization: 'sp³d',
        explanationVi: '1 cặp tự do chiếm vị trí xích đạo tạo hình bập bênh (AX₄E).',
      };
    }
    if (lonePairs === 2) {
      return {
        electronGeometry: 'Lưỡng tháp tam giác',
        molecularGeometry: 'Chữ T (T-shaped)',
        idealAngleDeg: 90,
        hybridization: 'sp³d',
        explanationVi: '2 cặp tự do nằm ở mặt phẳng xích đạo tạo hình chữ T (AX₃E₂).',
      };
    }
    return {
      electronGeometry: 'Lưỡng tháp tam giác',
      molecularGeometry: 'Đường thẳng',
      idealAngleDeg: 180,
      hybridization: 'sp³d',
      explanationVi: '3 cặp tự do ở mặt phẳng xích đạo triệt tiêu nhau, trục thẳng 180° (AX₂E₃).',
    };
  }

  // sn >= 6
  if (lonePairs === 0) {
    return {
      electronGeometry: 'Bát diện',
      molecularGeometry: 'Bát diện (Octahedral)',
      idealAngleDeg: 90,
      hybridization: 'sp³d²',
      explanationVi: '6 cặp liên kết đối xứng theo 3 trục vuông góc 90° / 180° (AX₆).',
    };
  }
  if (lonePairs === 1) {
    return {
      electronGeometry: 'Bát diện',
      molecularGeometry: 'Chóp vuông',
      idealAngleDeg: 90,
      hybridization: 'sp³d²',
      explanationVi: '5 liên kết và 1 cặp tự do tạo chóp đáy vuông (AX₅E).',
    };
  }
  return {
    electronGeometry: 'Bát diện',
    molecularGeometry: 'Vuông phẳng (Square Planar)',
    idealAngleDeg: 90,
    hybridization: 'sp³d²',
    explanationVi: '2 cặp tự do nằm đối diện nhau trên trục z, 4 liên kết đồng phẳng góc 90° (AX₄E₂).',
  };
}

const SUBSCRIPT_CHARS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
function sub(n: number): string {
  return SUBSCRIPT_CHARS[n] ?? String(n);
}

export function analyzeMoleculeGeometry(molecule: MoleculeData | null): MoleculeGeometryAnalysis {
  if (!molecule || molecule.atoms.length === 0) {
    return {
      centers: [],
      angles: [],
      polarity: {
        dipoleMagnitudeApprox: 0,
        isPolar: false,
        polarityLabel: 'Chưa có dữ liệu phân tử',
        explanationVi: 'Hãy chọn hoặc dựng phân tử để phân tích hình học liên kết.',
        dipoleVector: [0, 0, 0],
      },
    };
  }

  const atomById = new Map<number, AtomRecord>(molecule.atoms.map((a) => [a.id, a]));
  const neighborsMap = new Map<number, number[]>();
  for (const a of molecule.atoms) neighborsMap.set(a.id, []);
  for (const b of molecule.bonds) {
    neighborsMap.get(b.a)?.push(b.b);
    neighborsMap.get(b.b)?.push(b.a);
  }

  const centers: VseprCenterReport[] = [];
  const angles: MeasuredBondAngleItem[] = [];

  for (const center of molecule.atoms) {
    const neighborIds = neighborsMap.get(center.id) || [];
    if (neighborIds.length < 2) continue;

    const lewis = computeAtomLewisStats(center, molecule.bonds);
    const bondingRegions = neighborIds.length;
    const lonePairs = lewis.lonePairs;
    const stericNumber = bondingRegions + lonePairs;
    const vsepr = classifyVsepr(bondingRegions, lonePairs, center.element);

    const vseprNotation = `AX${sub(bondingRegions)}${lonePairs > 0 ? `E${lonePairs > 1 ? sub(lonePairs) : ''}` : ''}`;

    centers.push({
      centerAtomId: center.id,
      centerLabel: `${center.element}${center.id + 1}`,
      bondingRegions,
      lonePairs,
      stericNumber,
      vseprNotation,
      electronGeometry: vsepr.electronGeometry,
      molecularGeometry: vsepr.molecularGeometry,
      idealAngleDeg: vsepr.idealAngleDeg,
      hybridization: vsepr.hybridization,
      explanationVi: vsepr.explanationVi,
    });

    // Enumerate unique neighbor pairs (A - center - B)
    for (let i = 0; i < neighborIds.length; i++) {
      for (let j = i + 1; j < neighborIds.length; j++) {
        const atomA = atomById.get(neighborIds[i]);
        const atomB = atomById.get(neighborIds[j]);
        if (!atomA || !atomB) continue;

        const actualDeg = computeBondAngleDegrees(atomA, center, atomB);
        const diff = actualDeg - vsepr.idealAngleDeg;
        let deviationNote = 'Khớp chuẩn hình học VSEPR';
        if (Math.abs(diff) > 3.0) {
          deviationNote =
            diff < 0
              ? `Lệch ${diff.toFixed(1)}° (bị nén bởi lực đẩy cặp tự do / vòng)`
              : `Lệch +${diff.toFixed(1)}° (nhóm thế cồng kềnh hoặc liên kết bội)`;
        }

        angles.push({
          id: `${atomA.id}-${center.id}-${atomB.id}`,
          atomAId: atomA.id,
          centerId: center.id,
          atomBId: atomB.id,
          label: `${atomA.element}${atomA.id + 1} – ${center.element}${center.id + 1} – ${atomB.element}${atomB.id + 1}`,
          actualDeg: Number(actualDeg.toFixed(1)),
          idealVseprDeg: vsepr.idealAngleDeg,
          deviationNote,
        });
      }
    }
  }

  // Approximate 3D net dipole vector from bond electronegativity differences (pointing δ⁺ → δ⁻)
  let dx = 0;
  let dy = 0;
  let dz = 0;
  for (const b of molecule.bonds) {
    const a = atomById.get(b.a);
    const c = atomById.get(b.b);
    if (!a || !c) continue;
    const enA = getElementBySymbol(a.element).electronegativity ?? 2.0;
    const enB = getElementBySymbol(c.element).electronegativity ?? 2.0;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    const len = Math.hypot(vx, vy, vz);
    if (len < 1e-4) continue;
    // Vector from less electronegative (δ⁺) to more electronegative (δ⁻)
    const signedDelta = enB - enA;
    dx += (vx / len) * signedDelta;
    dy += (vy / len) * signedDelta;
    dz += (vz / len) * signedDelta;
  }

  const mag = Math.hypot(dx, dy, dz);
  const isPolar = mag >= 0.25;

  let polarityLabel = 'Phân tử không phân cực (μ ≈ 0 D)';
  let explanationVi =
    molecule.bonds.length === 0
      ? 'Đơn nguyên tử hoặc chưa có liên kết.'
      : 'Các mômen lưỡng cực liên kết có độ lớn bằng 0 hoặc đối xứng triệt tiêu nhau hoàn toàn trong không gian 3D (như CO₂, CH₄, C₆H₆).';

  if (isPolar) {
    polarityLabel = 'Phân tử phân cực (μ ≠ 0)';
    explanationVi =
      'Cấu trúc không đối xứng khiến tổng hợp vectơ các lưỡng cực liên kết không triệt tiêu, hình thành đầu tích điện âm một phần (δ⁻) và đầu dương một phần (δ⁺).';
  }

  return {
    centers,
    angles,
    polarity: {
      dipoleMagnitudeApprox: Number(mag.toFixed(2)),
      isPolar,
      polarityLabel,
      explanationVi,
      dipoleVector: [Number(dx.toFixed(3)), Number(dy.toFixed(3)), Number(dz.toFixed(3))],
    },
  };
}
