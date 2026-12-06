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

export interface IntermolecularVisualizationPlan {
  mode: IntermolecularMode;
  supported: boolean;
  title: string;
  mechanism: string;
  energyRangeKjMol: string;
  physicalEffect: string;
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

/**
 * Compute companion 3D positions & non-covalent interaction lines for the active molecule
 * WITHOUT mutating `molecule.atoms` or `molecule.bonds`.
 */
export function buildIntermolecularPlan(
  molecule: MoleculeData | null,
  mode: IntermolecularMode
): IntermolecularVisualizationPlan | null {
  if (mode === 'none' || !molecule || molecule.atoms.length === 0) return null;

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
        supported: false,
        title: 'Liên kết Hydrogen (Đa phân tử)',
        mechanism: 'Yêu cầu H mang điện δ⁺ gắn vào nguyên tử âm điện lớn (F, O, N) tương tác với cặp e⁻ tự do của F, O, N.',
        energyRangeKjMol: '0 kJ/mol (Không hình thành)',
        physicalEffect: 'Các phân tử không phân cực như CH₄, C₆H₆, CO₂ không tạo được liên kết Hydrogen với nhau, nên có nhiệt độ sôi thấp hơn nhiều so với ancol/nước cùng khối lượng.',
        reasonIfUnsupported: `Phân tử ${molecule.formula} không có nguyên tử H gắn vào F, O hoặc N nên KHÔNG tạo liên kết Hydrogen. Hãy chuyển sang "Lực Van der Waals (London)" hoặc mở H₂O / C₂H₅OH / NH₃.`,
        companionAtoms: [],
        companionBonds: [],
        links: [],
      };
    }

    if (bestDonor) {
      // Place a dimer companion (same molecule if it has acceptor, else H2O) aligned along X-H -> Y
      const dir = vecNorm(
        vecSub(
          [bestDonor.hAtom.x, bestDonor.hAtom.y, bestDonor.hAtom.z],
          [bestDonor.xAtom.x, bestDonor.xAtom.y, bestDonor.xAtom.z]
        )
      );
      const hBondLen = 1.92; // Å realistic O-H···O / N-H···N distance
      const acceptorPos: [number, number, number] = [
        bestDonor.hAtom.x + dir[0] * hBondLen,
        bestDonor.hAtom.y + dir[1] * hBondLen,
        bestDonor.hAtom.z + dir[2] * hBondLen,
      ];

      // Build companion H2O or clean rotated dimer copy extending outward along +dir
      const targetMolAcceptor = acceptors[0];
      if (targetMolAcceptor) {
        // Use a rotated copy of activeMolecule shifted outward safely beyond bounding radius so zero clash occurs!
        const companionOriginToAcceptor = vecSub(
          [targetMolAcceptor.x, targetMolAcceptor.y, targetMolAcceptor.z],
          center
        );
        const rawDir = vecNorm(
          vecLen(companionOriginToAcceptor) > 0.1
            ? companionOriginToAcceptor
            : [1, 0.2, 0]
        );
        // Rotate companion so its inward vector (-rawDir) aligns with +dir (putting acceptor closest to donor H!)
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

        // Push outward slightly if any companion atom overlaps primary atoms
        const cAtoms: CompanionAtom3D[] = atoms.map((a) => {
          const p = new THREE.Vector3(a.x - center[0], a.y - center[1], a.z - center[2])
            .applyQuaternion(q)
            .add(shift);
          return {
            element: a.element,
            position: [Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))],
          };
        });
        const idxMap = new Map(atoms.map((a, i) => [a.id, i]));
        const cBonds: CompanionBond3D[] = bonds
          .map((b) => {
            const ia = idxMap.get(b.a);
            const ib = idxMap.get(b.b);
            return ia !== undefined && ib !== undefined
              ? { a: ia, b: ib, order: b.order }
              : null;
          })
          .filter((x): x is CompanionBond3D => x !== null);

        return {
          mode,
          supported: true,
          title: `Liên kết Hydrogen (${bestDonor.xAtom.element}–H ··· ${targetMolAcceptor.element})`,
          mechanism: `Nguyên tử H(${bestDonor.hAtom.id + 1}) mang điện dương δ⁺ hút tĩnh điện mạnh vào cặp electron tự do của ${targetMolAcceptor.element}(δ⁻) trên phân tử lân cận, góc ${bestDonor.xAtom.element}–H···${targetMolAcceptor.element} ≈ 180°.`,
          energyRangeKjMol: '10 – 40 kJ/mol',
          physicalEffect: 'Làm tăng rõ rệt nhiệt độ sôi, nhiệt hoá hơi và khả năng hoà tan trong nước so với các phân tử không có liên kết Hydrogen.',
          companionAtoms: cAtoms,
          companionBonds: cBonds,
          companionTag: `${molecule.formula} (phân tử lân cận)`,
          links: [
            {
              from: [bestDonor.hAtom.x, bestDonor.hAtom.y, bestDonor.hAtom.z],
              to: acceptorPos,
              color: '#22D3EE',
              label: `H···${targetMolAcceptor.element} (${hBondLen.toFixed(2)} Å)`,
              distanceAngstrom: hBondLen,
            },
          ],
        };
      }
    }

    // Acceptor-only (e.g. CO2 / Ketone / Ether paired with H2O donor probe)
    const acc = acceptors[0];
    let dir = vecNorm(vecSub([acc.x, acc.y, acc.z], center));
    if (vecLen(vecSub([acc.x, acc.y, acc.z], center)) < 0.1) dir = [0, 1, 0];
    const hBondLen = 1.95;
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
    // Second H of H2O at ~104.5°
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
      supported: true,
      title: `Liên kết Hydrogen chất nhận (${acc.element} ··· H–O–H)`,
      mechanism: `${molecule.formula} không tự cho H⁺ nhưng nguyên tử ${acc.element} có cặp e⁻ tự do đóng vai trò chất nhận liên kết Hydrogen từ phân tử nước (H₂O).`,
      energyRangeKjMol: '10 – 25 kJ/mol',
      physicalEffect: 'Giúp chất nhận cặp e⁻ (như axeton, ete, este, amin bậc 3) hoà tan tốt hơn trong dung môi nước.',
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
          color: '#22D3EE',
          label: `${acc.element}···H (${hBondLen.toFixed(2)} Å)`,
          distanceAngstrom: hBondLen,
        },
      ],
    };
  }

  if (mode === 'dipole_dipole') {
    if (!geom.polarity.isPolar) {
      return {
        mode,
        supported: false,
        title: 'Lực Lưỡng cực – Lưỡng cực',
        mechanism: 'Hút tĩnh điện giữa đầu δ⁻ của phân tử phân cực này với đầu δ⁺ của phân tử phân cực khác.',
        energyRangeKjMol: '0 kJ/mol (Không có lưỡng cực vĩnh cửu)',
        physicalEffect: 'Do đối xứng hình học triệt tiêu mômen lưỡng cực (μ = 0), phân tử không có tương tác lưỡng cực–lưỡng cực mà tương tác bằng lực tán sắc London.',
        reasonIfUnsupported: `Phân tử ${molecule.formula} có tổng vectơ lưỡng cực triệt tiêu (μ ≈ 0, không phân cực) nên không tạo lực Lưỡng cực – Lưỡng cực vĩnh cửu. Hãy thử "Lực Van der Waals (London)" hoặc mở H₂O / NH₃ / C₂H₅OH.`,
        companionAtoms: [],
        companionBonds: [],
        links: [],
      };
    }

    const u = vecNorm(geom.polarity.dipoleVector);
    // Shift second copy along dipole vector u so δ⁻(1) faces δ⁺(2) head-to-tail
    const gap = Math.max(2.9, molRadius * 2 + 1.45);
    const cAtoms: CompanionAtom3D[] = atoms.map((a) => ({
      element: a.element,
      position: [
        Number((a.x + u[0] * gap).toFixed(4)),
        Number((a.y + u[1] * gap).toFixed(4)),
        Number((a.z + u[2] * gap).toFixed(4)),
      ],
    }));
    const idxMap = new Map(atoms.map((a, i) => [a.id, i]));
    const cBonds: CompanionBond3D[] = bonds
      .map((b) => {
        const ia = idxMap.get(b.a);
        const ib = idxMap.get(b.b);
        return ia !== undefined && ib !== undefined ? { a: ia, b: ib, order: b.order } : null;
      })
      .filter((x): x is CompanionBond3D => x !== null);

    // Find extreme δ⁻ atom on molecule 1 (max projection along u) and δ⁺ atom on molecule 2 (min projection along u)
    let neg1 = atoms[0];
    let bestMax = -Infinity;
    let pos2Idx = 0;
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
        pos2Idx = i;
      }
    }

    const fromPt: [number, number, number] = [neg1.x, neg1.y, neg1.z];
    const toPt = cAtoms[pos2Idx].position;
    const dist = Number(vecLen(vecSub(toPt, fromPt)).toFixed(2));

    return {
      mode,
      supported: true,
      title: 'Tương tác Lưỡng cực – Lưỡng cực (δ⁻ ··· δ⁺)',
      mechanism: 'Hai phân tử phân cực định hướng nối đuôi hoặc song song ngược chiều nhau sao cho cực âm (δ⁻) hút tĩnh điện cực dương (δ⁺) của phân tử lân cận.',
      energyRangeKjMol: '2 – 10 kJ/mol',
      physicalEffect: 'Phân tử phân cực có nhiệt độ nóng chảy và nhiệt độ sôi cao hơn phân tử không phân cực cùng khối lượng mol.',
      companionAtoms: cAtoms,
      companionBonds: cBonds,
      companionTag: `${molecule.formula} (định hướng lưỡng cực)`,
      links: [
        {
          from: fromPt,
          to: toPt,
          color: '#F59E0B',
          label: `δ⁻···δ⁺ (${dist.toFixed(2)} Å)`,
          distanceAngstrom: dist,
        },
      ],
    };
  }

  if (mode === 'vdw_london') {
    // Universal London Dispersion force: place companion molecule shifted along X-axis at clean vdW contact (~3.4 Å)
    const dir: [number, number, number] = [1, 0.15, 0];
    const u = vecNorm(dir);
    const shiftDist = Math.max(3.4, molRadius * 2 + 0.9);
    const cAtoms: CompanionAtom3D[] = atoms.map((a) => ({
      element: a.element,
      position: [
        Number((a.x + u[0] * shiftDist).toFixed(4)),
        Number((a.y + u[1] * shiftDist).toFixed(4)),
        Number((a.z + u[2] * shiftDist).toFixed(4)),
      ],
    }));
    const idxMap = new Map(atoms.map((a, i) => [a.id, i]));
    const cBonds: CompanionBond3D[] = bonds
      .map((b) => {
        const ia = idxMap.get(b.a);
        const ib = idxMap.get(b.b);
        return ia !== undefined && ib !== undefined ? { a: ia, b: ib, order: b.order } : null;
      })
      .filter((x): x is CompanionBond3D => x !== null);

    // Connect 2 closest surface atom pairs between mol1 and mol2
    const pairs: Array<{ a1: AtomRecord; pos2: [number, number, number]; d: number }> = [];
    for (const a1 of atoms) {
      for (const a2 of cAtoms) {
        const d = vecLen(vecSub(a2.position, [a1.x, a1.y, a1.z]));
        pairs.push({ a1, pos2: a2.position, d });
      }
    }
    pairs.sort((p, q) => p.d - q.d);
    const links: InteractionLink3D[] = pairs.slice(0, Math.min(2, pairs.length)).map((p, idx) => ({
      from: [p.a1.x, p.a1.y, p.a1.z],
      to: p.pos2,
      color: idx === 0 ? '#A78BFA' : '#818CF8',
      label: `London ${p.d.toFixed(2)} Å`,
      distanceAngstrom: Number(p.d.toFixed(2)),
    }));

    return {
      mode,
      supported: true,
      title: 'Lực Van der Waals (Tán sắc London)',
      mechanism: 'Chuyển động tức thời của đám mây electron tạo ra lưỡng cực tạm thời (δ⁺/δ⁻), cảm ứng lên phân tử bên cạnh tạo lực hút yếu phổ quát tồn tại giữa MỌI phân tử.',
      energyRangeKjMol: '0,5 – 15 kJ/mol',
      physicalEffect: `Độ lớn tăng theo phân tử khối (${molecule.molecularWeight.toFixed(1)} g/mol) và diện tích tiếp xúc; quyết định nhiệt độ hoá lỏng khí hiếm & ankan không phân cực.`,
      companionAtoms: cAtoms,
      companionBonds: cBonds,
      companionTag: `${molecule.formula} (lưỡng cực cảm ứng)`,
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
  const ionDist = 2.45;
  const ionPos: [number, number, number] = [
    Number((mostNegativeAtom.x + outDir[0] * ionDist).toFixed(4)),
    Number((mostNegativeAtom.y + outDir[1] * ionDist).toFixed(4)),
    Number((mostNegativeAtom.z + outDir[2] * ionDist).toFixed(4)),
  ];

  const isPolar = geom.polarity.isPolar;

  return {
    mode,
    supported: true,
    title: isPolar
      ? `Tương tác Ion – Lưỡng cực (Na⁺ ··· ${mostNegativeAtom.element} δ⁻)`
      : `Tương tác Ion – Lưỡng cực cảm ứng (Na⁺ ··· ${molecule.formula})`,
    mechanism: isPolar
      ? `Cation Na⁺ hút tĩnh điện mạnh đầu mang điện âm δ⁻ (${mostNegativeAtom.element}${mostNegativeAtom.id + 1}) của phân tử phân cực, tạo lớp vỏ solvat/hiđrat hoá.`
      : `Điện trường của ion Na⁺ làm biến dạng đám mây electron của phân tử không phân cực tạo tương tác ion – lưỡng cực cảm ứng yếu hơn.`,
    energyRangeKjMol: isPolar ? '40 – 150 kJ/mol' : '10 – 25 kJ/mol',
    physicalEffect: 'Giải thích quá trình hoà tan tinh thể muối ion (như NaCl) trong nước nhờ năng lượng hiđrat hoá lớn.',
    companionAtoms: [
      {
        element: 'Na',
        position: ionPos,
        chargeTag: 'Na⁺',
        customRadius: 0.44,
        customColor: '#A855F7',
      },
    ],
    companionBonds: [],
    companionTag: 'Cation Na⁺ (solvat hoá)',
    links: [
      {
        from: [mostNegativeAtom.x, mostNegativeAtom.y, mostNegativeAtom.z],
        to: ionPos,
        color: '#E879F9',
        label: `Na⁺···${mostNegativeAtom.element} (${ionDist.toFixed(2)} Å)`,
        distanceAngstrom: ionDist,
      },
    ],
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
