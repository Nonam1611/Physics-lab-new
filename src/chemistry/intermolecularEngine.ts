import * as THREE from 'three';
import { getElementBySymbol } from './elements';
import { analyzeMoleculeGeometry, type MeasuredBondAngleItem } from './geometryAnalytics';
import type { AtomRecord, BondRecord, MoleculeData } from './types';

export type IntermolecularMode =
  | 'none'
  | 'hydrogen_bond'
  | 'dipole_dipole'
  | 'vdw_london'
  | 'ion_dipole';

export interface InteractionLink3D {
  from: [number, number, number];
  to: [number, number, number];
  color: string;
  label: string;
  distanceAngstrom: number;
}

export interface CompanionAtom3D {
  element: string;
  position: [number, number, number];
  chargeTag?: string;
  customRadius?: number;
  customColor?: string;
}

export interface CompanionBond3D {
  a: number;
  b: number;
  order: 1 | 2 | 3;
}

export type IntermolecularArrangement = 'pair' | 'cluster';

export interface IntermolecularVisualizationPlan {
  mode: IntermolecularMode;
  arrangement: IntermolecularArrangement;
  distanceOffset: number;
  potentialRegime: 'repulsive' | 'equilibrium' | 'weak_attractive';
  potentialNote: string;
  supported: boolean;
  title: string;
  mechanism: string;
  energyRangeKjMol: string;
  physicalEffect: string;
  structureImpact: string;
  reasonIfUnsupported?: string;
  companionAtoms: CompanionAtom3D[];
  companionBonds: CompanionBond3D[];
  links: InteractionLink3D[];
  companionTag?: string;
}

function vecSub(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function vecLen(v: [number, number, number]): number {
  return Math.hypot(v[0], v[1], v[2]);
}

function vecNorm(v: [number, number, number]): [number, number, number] {
  const l = vecLen(v);
  if (l < 1e-6) return [1, 0, 0];
  return [v[0] / l, v[1] / l, v[2] / l];
}

function centroidOf(atoms: AtomRecord[]): [number, number, number] {
  if (atoms.length === 0) return [0, 0, 0];
  let x = 0;
  let y = 0;
  let z = 0;
  for (const a of atoms) {
    x += a.x;
    y += a.y;
    z += a.z;
  }
  return [x / atoms.length, y / atoms.length, z / atoms.length];
}

function boundingRadiusOf(atoms: AtomRecord[], center: [number, number, number]): number {
  let r = 0.8;
  for (const a of atoms) {
    const d = vecLen(vecSub([a.x, a.y, a.z], center)) + getElementBySymbol(a.element).vdwRadius;
    if (d > r) r = d;
  }
  return r;
}

function isHBondElectronegative(el: string): boolean {
  return el === 'O' || el === 'N' || el === 'F';
}

function evalPotentialRegime(distanceOffset: number): {
  regime: 'repulsive' | 'equilibrium' | 'weak_attractive';
  note: string;
} {
  if (distanceOffset <= -0.25) {
    return {
      regime: 'repulsive',
      note: `Ép gần (${distanceOffset.toFixed(2)} Å): Đám mây electron xen phủ gây lực ĐẨY tĩnh điện tăng vọt (r < r_cân bằng).`,
    };
  }
  if (distanceOffset >= 0.45) {
    return {
      regime: 'weak_attractive',
      note: `Kéo xa (+${distanceOffset.toFixed(2)} Å): Thế năng hút giảm nhanh theo khoảng cách (1/r³ hoặc 1/r⁶), dễ bay hơi khi gia nhiệt.`,
    };
  }
  return {
    regime: 'equilibrium',
    note: `Vùng cực tiểu thế năng cân bằng (${distanceOffset >= 0 ? `+${distanceOffset.toFixed(2)}` : distanceOffset.toFixed(2)} Å): Lực hút và đẩy cân bằng tạo cấu trúc bền nhất.`,
  };
}

function appendRotatedClone(
  targetAtoms: CompanionAtom3D[],
  targetBonds: CompanionBond3D[],
  sourceAtoms: AtomRecord[],
  sourceBonds: BondRecord[],
  center: [number, number, number],
  quat: THREE.Quaternion,
  shift: THREE.Vector3
) {
  const baseIdx = targetAtoms.length;
  const idxMap = new Map(sourceAtoms.map((a, i) => [a.id, baseIdx + i]));
  for (const a of sourceAtoms) {
    const p = new THREE.Vector3(a.x - center[0], a.y - center[1], a.z - center[2])
      .applyQuaternion(quat)
      .add(shift);
    targetAtoms.push({
      element: a.element,
      position: [Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))],
    });
  }
  for (const b of sourceBonds) {
    const ia = idxMap.get(b.a);
    const ib = idxMap.get(b.b);
    if (ia !== undefined && ib !== undefined) {
      targetBonds.push({ a: ia, b: ib, order: b.order });
    }
  }
}

/**
 * Compute companion 3D positions & non-covalent interaction lines for the active molecule
 * WITHOUT mutating `molecule.atoms` or `molecule.bonds`.
 */
export function buildIntermolecularPlan(
  molecule: MoleculeData | null,
  mode: IntermolecularMode,
  options?: { arrangement?: IntermolecularArrangement; distanceOffset?: number }
): IntermolecularVisualizationPlan | null {
  if (mode === 'none' || !molecule || molecule.atoms.length === 0) return null;

  const arrangement: IntermolecularArrangement = options?.arrangement ?? 'pair';
  const distanceOffset = Math.max(-0.5, Math.min(1.5, options?.distanceOffset ?? 0));
  const pot = evalPotentialRegime(distanceOffset);

  const atoms = molecule.atoms;
  const bonds = molecule.bonds;
  const atomById = new Map(atoms.map((a) => [a.id, a]));
  const center = centroidOf(atoms);
  const molRadius = boundingRadiusOf(atoms, center);
  const geom = analyzeMoleculeGeometry(molecule);

  if (mode === 'hydrogen_bond') {
    // 1. Find best X-H donor (X = O, N, F) pointing furthest outward
    let bestDonor: { xAtom: AtomRecord; hAtom: AtomRecord; score: number } | null = null;
    for (const b of bonds) {
      const a = atomById.get(b.a);
      const c = atomById.get(b.b);
      if (!a || !c) continue;
      if (a.element === 'H' && isHBondElectronegative(c.element)) {
        const dir = vecNorm(vecSub([a.x, a.y, a.z], [c.x, c.y, c.z]));
        const out = vecSub([a.x, a.y, a.z], center);
        const score = dir[0] * out[0] + dir[1] * out[1] + dir[2] * out[2];
        if (!bestDonor || score > bestDonor.score) {
          bestDonor = { xAtom: c, hAtom: a, score };
        }
      } else if (c.element === 'H' && isHBondElectronegative(a.element)) {
        const dir = vecNorm(vecSub([c.x, c.y, c.z], [a.x, a.y, a.z]));
        const out = vecSub([c.x, c.y, c.z], center);
        const score = dir[0] * out[0] + dir[1] * out[1] + dir[2] * out[2];
        if (!bestDonor || score > bestDonor.score) {
          bestDonor = { xAtom: a, hAtom: c, score };
        }
      }
    }

    // 2. Find best acceptor Y (O, N, F)
    const acceptors = atoms.filter((a) => isHBondElectronegative(a.element));

    if (!bestDonor && acceptors.length === 0) {
      return {
        mode,
        arrangement,
        distanceOffset,
        potentialRegime: pot.regime,
        potentialNote: pot.note,
        supported: false,
        title: 'Liên kết Hydrogen (Đa phân tử)',
        mechanism: 'Yêu cầu H mang điện δ⁺ gắn vào nguyên tử âm điện lớn (F, O, N) tương tác với cặp e⁻ tự do của F, O, N.',
        energyRangeKjMol: '0 kJ/mol (Không hình thành)',
        physicalEffect: 'Các phân tử không phân cực như CH₄, C₆H₆, CO₂ không tạo được liên kết Hydrogen với nhau, nên có nhiệt độ sôi thấp hơn nhiều so với ancol/nước cùng khối lượng.',
        structureImpact: 'Chỉ tương tác qua lực tán sắc London không định hướng → sắp xếp xếp khít theo hình khối đối xứng.',
        reasonIfUnsupported: `Phân tử ${molecule.formula} không có nguyên tử H gắn vào F, O hoặc N nên KHÔNG tạo liên kết Hydrogen. Hãy chuyển sang "Lực Van der Waals (London)" hoặc mở H₂O / C₂H₅OH / NH₃.`,
        companionAtoms: [],
        companionBonds: [],
        links: [],
      };
    }

    if (bestDonor) {
      const donorList: Array<{ xAtom: AtomRecord; hAtom: AtomRecord }> = [];
      for (const b of bonds) {
        const a = atomById.get(b.a);
        const c = atomById.get(b.b);
        if (!a || !c) continue;
        if (a.element === 'H' && isHBondElectronegative(c.element)) donorList.push({ xAtom: c, hAtom: a });
        else if (c.element === 'H' && isHBondElectronegative(a.element)) donorList.push({ xAtom: a, hAtom: c });
      }
      const targetMolAcceptor = acceptors[0];
      if (targetMolAcceptor) {
        const cAtoms: CompanionAtom3D[] = [];
        const cBonds: CompanionBond3D[] = [];
        const links: InteractionLink3D[] = [];
        const activeDonors = arrangement === 'cluster' ? donorList.slice(0, 3) : [bestDonor];
        const hBondLen = Math.max(1.35, 1.92 + distanceOffset);

        for (const dn of activeDonors) {
          const dir = vecNorm(vecSub([dn.hAtom.x, dn.hAtom.y, dn.hAtom.z], [dn.xAtom.x, dn.xAtom.y, dn.xAtom.z]));
          const acceptorPos: [number, number, number] = [
            dn.hAtom.x + dir[0] * hBondLen,
            dn.hAtom.y + dir[1] * hBondLen,
            dn.hAtom.z + dir[2] * hBondLen,
          ];
          const companionOriginToAcceptor = vecSub(
            [targetMolAcceptor.x, targetMolAcceptor.y, targetMolAcceptor.z],
            center
          );
          const rawDir = vecNorm(
            vecLen(companionOriginToAcceptor) > 0.1 ? companionOriginToAcceptor : [1, 0.2, 0]
          );
          const q = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(-rawDir[0], -rawDir[1], -rawDir[2]),
            new THREE.Vector3(dir[0], dir[1], dir[2])
          );
          const rotAcc = new THREE.Vector3(
            targetMolAcceptor.x - center[0],
            targetMolAcceptor.y - center[1],
            targetMolAcceptor.z - center[2]
          ).applyQuaternion(q);

          const shift = new THREE.Vector3(
            acceptorPos[0] - rotAcc.x,
            acceptorPos[1] - rotAcc.y,
            acceptorPos[2] - rotAcc.z
          );
          appendRotatedClone(cAtoms, cBonds, atoms, bonds, center, q, shift);
          links.push({
            from: [dn.hAtom.x, dn.hAtom.y, dn.hAtom.z],
            to: acceptorPos,
            color: pot.regime === 'repulsive' ? '#F43F5E' : '#22D3EE',
            label: `H···${targetMolAcceptor.element} (${hBondLen.toFixed(2)} Å)`,
            distanceAngstrom: Number(hBondLen.toFixed(2)),
          });
        }

        // In cluster mode, also coordinate 1 extra H-bond onto primary acceptor if H2O/NH3
        if (arrangement === 'cluster' && acceptors.length > 0 && donorList.length < 3) {
          const acc = acceptors[0];
          const outAcc = vecNorm(vecSub([acc.x, acc.y, acc.z], center));
          const accDir: [number, number, number] =
            vecLen(vecSub([acc.x, acc.y, acc.z], center)) > 0.15 ? outAcc : [0, -1, 0];
          const hTargetPos: [number, number, number] = [
            acc.x + accDir[0] * hBondLen,
            acc.y + accDir[1] * hBondLen,
            acc.z + accDir[2] * hBondLen,
          ];
          const rawHDir = vecNorm(
            vecSub([bestDonor.hAtom.x, bestDonor.hAtom.y, bestDonor.hAtom.z], center)
          );
          const q = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(rawHDir[0], rawHDir[1], rawHDir[2]),
            new THREE.Vector3(-accDir[0], -accDir[1], -accDir[2])
          );
          const rotH = new THREE.Vector3(
            bestDonor.hAtom.x - center[0],
            bestDonor.hAtom.y - center[1],
            bestDonor.hAtom.z - center[2]
          ).applyQuaternion(q);
          const shift = new THREE.Vector3(
            hTargetPos[0] - rotH.x,
            hTargetPos[1] - rotH.y,
            hTargetPos[2] - rotH.z
          );
          appendRotatedClone(cAtoms, cBonds, atoms, bonds, center, q, shift);
          links.push({
            from: [acc.x, acc.y, acc.z],
            to: hTargetPos,
            color: pot.regime === 'repulsive' ? '#F43F5E' : '#22D3EE',
            label: `${acc.element}···H (${hBondLen.toFixed(2)} Å)`,
            distanceAngstrom: Number(hBondLen.toFixed(2)),
          });
        }

        return {
          mode,
          arrangement,
          distanceOffset,
          potentialRegime: pot.regime,
          potentialNote: pot.note,
          supported: true,
          title: `Liên kết Hydrogen (${bestDonor.xAtom.element}–H ··· ${targetMolAcceptor.element})`,
          mechanism: `Nguyên tử H(${bestDonor.hAtom.id + 1}) mang điện dương δ⁺ hút tĩnh điện định hướng vào cặp electron tự do của ${targetMolAcceptor.element}(δ⁻) trên phân tử lân cận, góc ${bestDonor.xAtom.element}–H···${targetMolAcceptor.element} ≈ 180°.`,
          energyRangeKjMol: '10 – 40 kJ/mol',
          physicalEffect: 'Làm tăng rõ rệt nhiệt độ sôi, nhiệt hoá hơi và khả năng hoà tan trong nước so với các phân tử không có liên kết Hydrogen.',
          structureImpact:
            molecule.canonicalFormula === 'H2O'
              ? 'Mỗi phân tử H₂O tạo tới 4 liên kết Hydrogen theo kiểu tứ diện mở → tạo mạng lưới rỗng trong tinh thể nước đá (giải thích tại sao nước đá có khối lượng riêng nhỏ hơn nước lỏng).'
              : 'Liên kết Hydrogen định hướng thẳng kéo các phân tử thành mạch liên kết (dimer hoặc chuỗi zig-zag), hạn chế chuyển động tự do nên tăng độ nhớt và nhiệt độ sôi.',
          companionAtoms: cAtoms,
          companionBonds: cBonds,
          companionTag:
            arrangement === 'cluster'
              ? `Cụm mạng ${molecule.formula} (${links.length + 1} phân tử)`
              : `${molecule.formula} (phân tử lân cận)`,
          links,
        };
      }
    }

    // Acceptor-only (e.g. CO2 / Ketone / Ether paired with H2O donor probe)
    const acc = acceptors[0];
    let dir = vecNorm(vecSub([acc.x, acc.y, acc.z], center));
    if (vecLen(vecSub([acc.x, acc.y, acc.z], center)) < 0.1) dir = [0, 1, 0];
    const hBondLen = Math.max(1.35, 1.95 + distanceOffset);
    const hPos: [number, number, number] = [
      acc.x + dir[0] * hBondLen,
      acc.y + dir[1] * hBondLen,
      acc.z + dir[2] * hBondLen,
    ];
    const rOH = 0.96;
    const oPos: [number, number, number] = [
      hPos[0] + dir[0] * rOH,
      hPos[1] + dir[1] * rOH,
      hPos[2] + dir[2] * rOH,
    ];
    const perp = new THREE.Vector3(dir[0], dir[1], dir[2]).cross(new THREE.Vector3(0, 1, 0));
    if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0);
    perp.normalize();
    const angRad = (104.5 * Math.PI) / 180;
    const h2Dir = new THREE.Vector3(-dir[0], -dir[1], -dir[2])
      .multiplyScalar(Math.cos(angRad))
      .addScaledVector(perp, Math.sin(angRad))
      .multiplyScalar(rOH);

    return {
      mode,
      arrangement,
      distanceOffset,
      potentialRegime: pot.regime,
      potentialNote: pot.note,
      supported: true,
      title: `Liên kết Hydrogen chất nhận (${acc.element} ··· H–O–H)`,
      mechanism: `${molecule.formula} không tự cho H⁺ nhưng nguyên tử ${acc.element} có cặp e⁻ tự do đóng vai trò chất nhận liên kết Hydrogen từ phân tử nước (H₂O).`,
      energyRangeKjMol: '10 – 25 kJ/mol',
      physicalEffect: 'Giúp chất nhận cặp e⁻ (như axeton, ete, este, amin bậc 3) hoà tan tốt hơn trong dung môi nước.',
      structureImpact: 'Các phân tử dung môi phân cực H₂O tự sắp xếp bao quanh tâm giàu mật độ electron (O/N/F) theo định hướng cầu nối H.',
      companionAtoms: [
        { element: 'O', position: oPos },
        { element: 'H', position: hPos },
        {
          element: 'H',
          position: [
            Number((oPos[0] + h2Dir.x).toFixed(4)),
            Number((oPos[1] + h2Dir.y).toFixed(4)),
            Number((oPos[2] + h2Dir.z).toFixed(4)),
          ],
        },
      ],
      companionBonds: [
        { a: 0, b: 1, order: 1 },
        { a: 0, b: 2, order: 1 },
      ],
      companionTag: 'Phân tử thử H₂O',
      links: [
        {
          from: [acc.x, acc.y, acc.z],
          to: hPos,
          color: pot.regime === 'repulsive' ? '#F43F5E' : '#22D3EE',
          label: `${acc.element}···H (${hBondLen.toFixed(2)} Å)`,
          distanceAngstrom: Number(hBondLen.toFixed(2)),
        },
      ],
    };
  }

  if (mode === 'dipole_dipole') {
    if (!geom.polarity.isPolar) {
      return {
        mode,
        arrangement,
        distanceOffset,
        potentialRegime: pot.regime,
        potentialNote: pot.note,
        supported: false,
        title: 'Lực Lưỡng cực – Lưỡng cực',
        mechanism: 'Hút tĩnh điện giữa đầu δ⁻ của phân tử phân cực này với đầu δ⁺ của phân tử phân cực khác.',
        energyRangeKjMol: '0 kJ/mol (Không có lưỡng cực vĩnh cửu)',
        physicalEffect: 'Do đối xứng hình học triệt tiêu mômen lưỡng cực (μ = 0), phân tử không có tương tác lưỡng cực–lưỡng cực mà tương tác bằng lực tán sắc London.',
        structureImpact: 'Không ưu tiên định hướng đầu–đuôi theo trục điện trường vĩnh cửu; sự sắp xếp do lực tán sắc London và hình dạng không gian quyết định.',
        reasonIfUnsupported: `Phân tử ${molecule.formula} có tổng vectơ lưỡng cực triệt tiêu (μ ≈ 0, không phân cực) nên không tạo lực Lưỡng cực – Lưỡng cực vĩnh cửu. Hãy thử "Lực Van der Waals (London)" hoặc mở H₂O / NH₃ / C₂H₅OH.`,
        companionAtoms: [],
        companionBonds: [],
        links: [],
      };
    }

    const u = vecNorm(geom.polarity.dipoleVector);
    const gap = Math.max(2.15, molRadius * 2 + 1.45 + distanceOffset);
    const cAtoms: CompanionAtom3D[] = [];
    const cBonds: CompanionBond3D[] = [];
    const links: InteractionLink3D[] = [];

    const idQ = new THREE.Quaternion();
    // Mol 2: Head-to-tail along +u
    appendRotatedClone(
      cAtoms,
      cBonds,
      atoms,
      bonds,
      center,
      idQ,
      new THREE.Vector3(center[0] + u[0] * gap, center[1] + u[1] * gap, center[2] + u[2] * gap)
    );

    let neg1 = atoms[0];
    let bestMax = -Infinity;
    let pos1 = atoms[0];
    let bestMin = Infinity;
    for (let i = 0; i < atoms.length; i++) {
      const a = atoms[i];
      const proj = (a.x - center[0]) * u[0] + (a.y - center[1]) * u[1] + (a.z - center[2]) * u[2];
      if (proj > bestMax) {
        bestMax = proj;
        neg1 = a;
      }
      if (proj < bestMin) {
        bestMin = proj;
        pos1 = a;
      }
    }

    const posIdx = atoms.findIndex((a) => a.id === pos1.id);
    const toPt = cAtoms[Math.max(0, posIdx)].position;
    const fromPt: [number, number, number] = [neg1.x, neg1.y, neg1.z];
    const dist = Number(vecLen(vecSub(toPt, fromPt)).toFixed(2));
    links.push({
      from: fromPt,
      to: toPt,
      color: pot.regime === 'repulsive' ? '#F43F5E' : '#F59E0B',
      label: `δ⁻···δ⁺ (${dist.toFixed(2)} Å)`,
      distanceAngstrom: dist,
    });

    // Cluster mode: add antiparallel 3rd molecule sideways (head-to-tail antiparallel pair packing)
    if (arrangement === 'cluster') {
      const sideDir = new THREE.Vector3(u[0], u[1], u[2]).cross(new THREE.Vector3(0, 1, 0));
      if (sideDir.lengthSq() < 1e-4) sideDir.set(0, 0, 1);
      sideDir.normalize();
      const sideDist = Math.max(2.6, molRadius * 2 + 1.05 + distanceOffset * 0.7);
      const flipQ = new THREE.Quaternion().setFromAxisAngle(sideDir, Math.PI);
      const base3 = cAtoms.length;
      appendRotatedClone(
        cAtoms,
        cBonds,
        atoms,
        bonds,
        center,
        flipQ,
        new THREE.Vector3(
          center[0] + sideDir.x * sideDist,
          center[1] + sideDir.y * sideDist,
          center[2] + sideDir.z * sideDist
        )
      );
      const negIdx = atoms.findIndex((a) => a.id === neg1.id);
      const m3Pos = cAtoms[base3 + Math.max(0, negIdx)].position;
      const dSide = Number(vecLen(vecSub(m3Pos, [pos1.x, pos1.y, pos1.z])).toFixed(2));
      links.push({
        from: [pos1.x, pos1.y, pos1.z],
        to: m3Pos,
        color: pot.regime === 'repulsive' ? '#F43F5E' : '#FBBF24',
        label: `Đối cực ${dSide.toFixed(2)} Å`,
        distanceAngstrom: dSide,
      });
    }

    return {
      mode,
      arrangement,
      distanceOffset,
      potentialRegime: pot.regime,
      potentialNote: pot.note,
      supported: true,
      title: 'Tương tác Lưỡng cực – Lưỡng cực (δ⁻ ··· δ⁺)',
      mechanism: 'Hai phân tử phân cực định hướng nối đuôi hoặc song song ngược chiều nhau sao cho cực âm (δ⁻) hút tĩnh điện cực dương (δ⁺) của phân tử lân cận.',
      energyRangeKjMol: '2 – 10 kJ/mol',
      physicalEffect: 'Phân tử phân cực có nhiệt độ nóng chảy và nhiệt độ sôi cao hơn phân tử không phân cực cùng khối lượng mol.',
      structureImpact:
        arrangement === 'cluster'
          ? 'Trong pha lỏng và tinh thể phân tử, các lưỡng cực tự định hướng theo hàng nối đuôi (δ⁻···δ⁺) hoặc cặp song song ngược chiều để cực tiểu hoá thế năng tĩnh điện.'
          : 'Các phân tử phân cực tự xoay chỉnh trục để cực trái dấu tiến gần nhau hơn cực cùng dấu, tạo trật tự định hướng cục bộ.',
      companionAtoms: cAtoms,
      companionBonds: cBonds,
      companionTag:
        arrangement === 'cluster'
          ? `Mạng sắp xếp lưỡng cực (${molecule.formula})`
          : `${molecule.formula} (định hướng lưỡng cực)`,
      links,
    };
  }

  if (mode === 'vdw_london') {
    const dir: [number, number, number] = [1, 0.15, 0];
    const u = vecNorm(dir);
    const shiftDist = Math.max(2.6, molRadius * 2 + 0.9 + distanceOffset);
    const cAtoms: CompanionAtom3D[] = [];
    const cBonds: CompanionBond3D[] = [];
    const idQ = new THREE.Quaternion();

    appendRotatedClone(
      cAtoms,
      cBonds,
      atoms,
      bonds,
      center,
      idQ,
      new THREE.Vector3(center[0] + u[0] * shiftDist, center[1] + u[1] * shiftDist, center[2] + u[2] * shiftDist)
    );

    const links: InteractionLink3D[] = [];
    const pairs: Array<{ a1: AtomRecord; pos2: [number, number, number]; d: number }> = [];
    for (const a1 of atoms) {
      for (const a2 of cAtoms) {
        const d = vecLen(vecSub(a2.position, [a1.x, a1.y, a1.z]));
        pairs.push({ a1, pos2: a2.position, d });
      }
    }
    pairs.sort((p, q) => p.d - q.d);
    for (const p of pairs.slice(0, Math.min(2, pairs.length))) {
      links.push({
        from: [p.a1.x, p.a1.y, p.a1.z],
        to: p.pos2,
        color: pot.regime === 'repulsive' ? '#F43F5E' : '#A78BFA',
        label: `London ${p.d.toFixed(2)} Å`,
        distanceAngstrom: Number(p.d.toFixed(2)),
      });
    }

    if (arrangement === 'cluster') {
      // Hexagonal close-packed 3rd neighbor at 60 deg in XY plane
      const dir3 = vecNorm([0.5, 0.866, 0.1]);
      const base3 = cAtoms.length;
      appendRotatedClone(
        cAtoms,
        cBonds,
        atoms,
        bonds,
        center,
        idQ,
        new THREE.Vector3(
          center[0] + dir3[0] * shiftDist,
          center[1] + dir3[1] * shiftDist,
          center[2] + dir3[2] * shiftDist
        )
      );
      let bestPair: { a1: AtomRecord; pos3: [number, number, number]; d: number } | null = null;
      for (const a1 of atoms) {
        for (let k = base3; k < cAtoms.length; k++) {
          const d = vecLen(vecSub(cAtoms[k].position, [a1.x, a1.y, a1.z]));
          if (!bestPair || d < bestPair.d) bestPair = { a1, pos3: cAtoms[k].position, d };
        }
      }
      if (bestPair) {
        links.push({
          from: [bestPair.a1.x, bestPair.a1.y, bestPair.a1.z],
          to: bestPair.pos3,
          color: pot.regime === 'repulsive' ? '#F43F5E' : '#818CF8',
          label: `London ${bestPair.d.toFixed(2)} Å`,
          distanceAngstrom: Number(bestPair.d.toFixed(2)),
        });
      }
    }

    return {
      mode,
      arrangement,
      distanceOffset,
      potentialRegime: pot.regime,
      potentialNote: pot.note,
      supported: true,
      title: 'Lực Van der Waals (Tán sắc London)',
      mechanism: 'Chuyển động tức thời của đám mây electron tạo ra lưỡng cực tạm thời (δ⁺/δ⁻), cảm ứng lên phân tử bên cạnh tạo lực hút yếu phổ quát tồn tại giữa MỌI phân tử.',
      energyRangeKjMol: '0,5 – 15 kJ/mol',
      physicalEffect: `Độ lớn tăng theo phân tử khối (${molecule.molecularWeight.toFixed(1)} g/mol) và diện tích tiếp xúc; quyết định nhiệt độ hoá lỏng khí hiếm & ankan không phân cực.`,
      structureImpact:
        'Vì lực tán sắc London không định hướng, các phân tử có xu hướng xếp khít tối đa (hình lục giác hoặc lập phương tâm diện) để tối đa hoá số điểm tiếp xúc bề mặt van der Waals.',
      companionAtoms: cAtoms,
      companionBonds: cBonds,
      companionTag:
        arrangement === 'cluster'
          ? `Lớp xếp khít London (${molecule.formula})`
          : `${molecule.formula} (lưỡng cực cảm ứng)`,
      links,
    };
  }

  // ion_dipole
  const mostNegativeAtom = [...atoms].sort((a, b) => {
    const enA = getElementBySymbol(a.element).electronegativity ?? 2.0;
    const enB = getElementBySymbol(b.element).electronegativity ?? 2.0;
    return enB - enA;
  })[0];

  let outDir = vecNorm(vecSub([mostNegativeAtom.x, mostNegativeAtom.y, mostNegativeAtom.z], center));
  if (vecLen(vecSub([mostNegativeAtom.x, mostNegativeAtom.y, mostNegativeAtom.z], center)) < 0.1) {
    outDir = [0, -1, 0];
  }
  const ionDist = Math.max(1.8, 2.45 + distanceOffset);
  const ionPos: [number, number, number] = [
    Number((mostNegativeAtom.x + outDir[0] * ionDist).toFixed(4)),
    Number((mostNegativeAtom.y + outDir[1] * ionDist).toFixed(4)),
    Number((mostNegativeAtom.z + outDir[2] * ionDist).toFixed(4)),
  ];

  const isPolar = geom.polarity.isPolar;
  const cAtoms: CompanionAtom3D[] = [
    {
      element: 'Na',
      position: ionPos,
      chargeTag: 'Na⁺',
      customRadius: 0.44,
      customColor: '#A855F7',
    },
  ];
  const cBonds: CompanionBond3D[] = [];
  const links: InteractionLink3D[] = [
    {
      from: [mostNegativeAtom.x, mostNegativeAtom.y, mostNegativeAtom.z],
      to: ionPos,
      color: pot.regime === 'repulsive' ? '#F43F5E' : '#E879F9',
      label: `Na⁺···${mostNegativeAtom.element} (${ionDist.toFixed(2)} Å)`,
      distanceAngstrom: Number(ionDist.toFixed(2)),
    },
  ];

  if (arrangement === 'cluster') {
    // Place 2 additional solvating molecules oriented toward the Na+ ion to form a 3D solvation shell
    const orthoA = new THREE.Vector3(outDir[0], outDir[1], outDir[2])
      .cross(new THREE.Vector3(0, 1, 0));
    if (orthoA.lengthSq() < 1e-4) orthoA.set(1, 0, 0);
    orthoA.normalize();
    const orthoB = new THREE.Vector3().crossVectors(
      new THREE.Vector3(outDir[0], outDir[1], outDir[2]),
      orthoA
    ).normalize();

    const radialDist = Math.max(ionDist + 0.35, molRadius + 1.5 + distanceOffset * 0.5);
    const inDirBase = vecNorm(
      vecSub([mostNegativeAtom.x, mostNegativeAtom.y, mostNegativeAtom.z], center)
    );
    const safeInDir =
      vecLen(vecSub([mostNegativeAtom.x, mostNegativeAtom.y, mostNegativeAtom.z], center)) > 0.1
        ? inDirBase
        : [0, 1, 0];

    for (const dirVec of [orthoA, orthoB]) {
      const targetOut = new THREE.Vector3(
        ionPos[0] + dirVec.x * radialDist,
        ionPos[1] + dirVec.y * radialDist,
        ionPos[2] + dirVec.z * radialDist
      );
      const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(safeInDir[0], safeInDir[1], safeInDir[2]),
        dirVec.clone().negate()
      );
      const baseIdx = cAtoms.length;
      appendRotatedClone(cAtoms, cBonds, atoms, bonds, center, q, targetOut);
      const negOrigIdx = atoms.findIndex((a) => a.id === mostNegativeAtom.id);
      const shellNegPos = cAtoms[baseIdx + Math.max(0, negOrigIdx)].position;
      const dIon = Number(vecLen(vecSub(shellNegPos, ionPos)).toFixed(2));
      links.push({
        from: ionPos,
        to: shellNegPos,
        color: pot.regime === 'repulsive' ? '#F43F5E' : '#C084FC',
        label: `Solvat ${dIon.toFixed(2)} Å`,
        distanceAngstrom: dIon,
      });
    }
  }

  return {
    mode,
    arrangement,
    distanceOffset,
    potentialRegime: pot.regime,
    potentialNote: pot.note,
    supported: true,
    title: isPolar
      ? `Tương tác Ion – Lưỡng cực (Na⁺ ··· ${mostNegativeAtom.element} δ⁻)`
      : `Tương tác Ion – Lưỡng cực cảm ứng (Na⁺ ··· ${molecule.formula})`,
    mechanism: isPolar
      ? `Cation Na⁺ hút tĩnh điện mạnh đầu mang điện âm δ⁻ (${mostNegativeAtom.element}${mostNegativeAtom.id + 1}) của phân tử phân cực, tạo lớp vỏ solvat/hiđrat hoá.`
      : `Điện trường của ion Na⁺ làm biến dạng đám mây electron của phân tử không phân cực tạo tương tác ion – lưỡng cực cảm ứng yếu hơn.`,
    energyRangeKjMol: isPolar ? '40 – 150 kJ/mol' : '10 – 25 kJ/mol',
    physicalEffect: 'Giải thích quá trình hoà tan tinh thể muối ion (như NaCl) trong nước nhờ năng lượng hiđrat hoá lớn.',
    structureImpact:
      arrangement === 'cluster'
        ? 'Các phân tử dung môi phân cực quay toàn bộ đầu δ⁻ hướng tâm vào ion Na⁺ tạo lớp vỏ phối trí (hiđrat hoá) bền vững tách rời ion khỏi mạng tinh thể muối.'
        : 'Ion trung tâm làm định hướng mạnh các lưỡng cực lân cận hướng cực trái dấu về phía mình.',
    companionAtoms: cAtoms,
    companionBonds: cBonds,
    companionTag:
      arrangement === 'cluster' ? 'Lớp vỏ solvat hoá quanh Na⁺' : 'Cation Na⁺ (solvat hoá)',
    links,
  };
}

/**
 * Render companion molecules, dashed intermolecular interaction links, and optional 3D angle arc
 * inside `targetGroup` cleanly (separately from `modelGroup`!).
 */
export function renderIntermolecularAndAngleGroup(
  targetGroup: THREE.Group,
  plan: IntermolecularVisualizationPlan | null,
  selectedAngle: MeasuredBondAngleItem | null,
  molecule: MoleculeData | null,
  isSoftwareGl: boolean
): void {
  // Dispose previous geometries & materials cleanly
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  targetGroup.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    const mat = (m as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) mat.forEach((x) => mats.add(x));
    else if (mat) mats.add(mat);
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  while (targetGroup.children.length > 0) targetGroup.remove(targetGroup.children[0]);

  const seg = isSoftwareGl ? 14 : 24;

  // 1. Companion molecule / ion + dashed interaction segments
  if (plan && plan.supported) {
    const sphereGeo = new THREE.SphereGeometry(1, seg, Math.max(10, Math.floor(seg * 0.75)));
    const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1);

    for (const cAtom of plan.companionAtoms) {
      const el = getElementBySymbol(cAtom.element);
      const r = cAtom.customRadius ?? Math.max(0.16, el.covalentRadius * 0.52);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(cAtom.customColor ?? el.cpkColor),
        roughness: 0.4,
        metalness: 0.08,
        transparent: true,
        opacity: cAtom.customRadius ? 0.92 : 0.72,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.set(cAtom.position[0], cAtom.position[1], cAtom.position[2]);
      mesh.scale.setScalar(r);
      targetGroup.add(mesh);

      // Subtle glowing halo ring around solvated ion
      if (cAtom.customRadius) {
        const haloMat = new THREE.MeshBasicMaterial({
          color: '#E879F9',
          transparent: true,
          opacity: 0.25,
          wireframe: true,
        });
        const halo = new THREE.Mesh(sphereGeo, haloMat);
        halo.position.copy(mesh.position);
        halo.scale.setScalar(r * 1.45);
        targetGroup.add(halo);
      }
    }

    const up = new THREE.Vector3(0, 1, 0);
    const bondMat = new THREE.MeshStandardMaterial({
      color: '#94A3B8',
      roughness: 0.5,
      transparent: true,
      opacity: 0.65,
    });
    for (const cb of plan.companionBonds) {
      const a = plan.companionAtoms[cb.a];
      const b = plan.companionAtoms[cb.b];
      if (!a || !b) continue;
      const pA = new THREE.Vector3(...a.position);
      const pB = new THREE.Vector3(...b.position);
      const dir = new THREE.Vector3().subVectors(pB, pA);
      const len = dir.length();
      if (len < 1e-4) continue;
      dir.normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(up, dir);
      const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);

      const mesh = new THREE.Mesh(cylGeo, bondMat);
      mesh.position.copy(mid);
      mesh.quaternion.copy(quat);
      mesh.scale.set(0.065, len, 0.065);
      targetGroup.add(mesh);
    }

    // Crisp 3D dashed cylinder interaction bridges (e.g. O-H···O)
    for (const link of plan.links) {
      const pA = new THREE.Vector3(...link.from);
      const pB = new THREE.Vector3(...link.to);
      const dir = new THREE.Vector3().subVectors(pB, pA);
      const totalLen = dir.length();
      if (totalLen < 1e-4) continue;
      dir.normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(up, dir);

      const dashMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(link.color),
        emissive: new THREE.Color(link.color),
        emissiveIntensity: 0.55,
        roughness: 0.25,
      });

      const dashCount = Math.max(4, Math.min(10, Math.round(totalLen * 3)));
      const step = totalLen / dashCount;
      const dashLen = step * 0.48;

      for (let i = 0; i < dashCount; i++) {
        const t = (i + 0.5) * step;
        // leave tiny clearance around atom spheres
        if (t < 0.28 || t > totalLen - 0.28) continue;
        const pos = new THREE.Vector3().copy(pA).addScaledVector(dir, t);
        const dash = new THREE.Mesh(cylGeo, dashMat);
        dash.position.copy(pos);
        dash.quaternion.copy(quat);
        dash.scale.set(0.045, dashLen, 0.045);
        targetGroup.add(dash);
      }
    }
  }

  // 2. Highlighted 3D Bond Angle Arc (V.10)
  if (selectedAngle && molecule) {
    const atomA = molecule.atoms.find((a) => a.id === selectedAngle.atomAId);
    const center = molecule.atoms.find((a) => a.id === selectedAngle.centerId);
    const atomB = molecule.atoms.find((a) => a.id === selectedAngle.atomBId);
    if (atomA && center && atomB) {
      const pC = new THREE.Vector3(center.x, center.y, center.z);
      const vA = new THREE.Vector3(atomA.x, atomA.y, atomA.z).sub(pC);
      const vB = new THREE.Vector3(atomB.x, atomB.y, atomB.z).sub(pC);
      const lA = vA.length();
      const lB = vB.length();
      if (lA > 1e-4 && lB > 1e-4) {
        const uA = vA.clone().normalize();
        const uB = vB.clone().normalize();
        const arcR = Math.min(lA, lB) * 0.55;
        const dot = Math.max(-1, Math.min(1, uA.dot(uB)));
        const angleRad = Math.acos(dot);

        // Slerp-like interpolation across vectors for clean 3D angle arc
        let axis = new THREE.Vector3().crossVectors(uA, uB);
        if (axis.lengthSq() < 1e-6) {
          axis = new THREE.Vector3(0, 1, 0).cross(uA);
          if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
        }
        axis.normalize();

        const arcPts: THREE.Vector3[] = [];
        const steps = 28;
        const qStep = new THREE.Quaternion();
        for (let k = 0; k <= steps; k++) {
          const theta = (k / steps) * angleRad;
          qStep.setFromAxisAngle(axis, theta);
          const dir = uA.clone().applyQuaternion(qStep).multiplyScalar(arcR);
          arcPts.push(pC.clone().add(dir));
        }

        const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
        const arcMat = new THREE.LineBasicMaterial({
          color: '#FBBF24',
          transparent: true,
          opacity: 0.95,
          depthTest: false,
        });
        const arcLine = new THREE.Line(arcGeo, arcMat);
        arcLine.renderOrder = 12;
        targetGroup.add(arcLine);

        // Radial guide rays from center to arc endpoints
        const legGeo = new THREE.BufferGeometry().setFromPoints([
          arcPts[0],
          pC,
          arcPts[arcPts.length - 1],
        ]);
        const legMat = new THREE.LineBasicMaterial({
          color: '#F59E0B',
          transparent: true,
          opacity: 0.75,
          depthTest: false,
        });
        const legLine = new THREE.Line(legGeo, legMat);
        legLine.renderOrder = 11;
        targetGroup.add(legLine);
      }
    }
  }
}
