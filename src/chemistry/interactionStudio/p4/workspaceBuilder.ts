import { getElementBySymbol } from '../../elements.ts';
import { presetToMolecularObject } from '../p2/demonstrators.ts';
import {
  DEFAULT_TILT_25D_CAMERA,
  loadPersistedCustomLabels,
  loadPersistedObservations,
} from '../p2/stateManager.ts';
import type {
  IonicSceneObject,
  LabAtomNode,
  LabBondEdge,
  LabInteractionLink,
  LabParameterValue,
  LabSceneObject,
  LabTimelineStage,
  LabVisualState,
  LabWorkspaceState,
  MolecularSceneObject,
  PhysicalSceneObject,
  VisualizationLayerKey,
} from '../p2/types.ts';
import { adaptP4SimulationToMacroscopicState } from './chemicalModelAdapters.ts';
import { P4_MODULES_BY_ID } from './modulesRegistry.ts';
import { CHEMICAL_REACTIONS_BY_ID, CHEMICAL_REACTIONS_LIBRARY } from './reactionLibrary.ts';
import type {
  P4ModuleId,
  P4ParameterMap,
  P4SimulationResult,
  P4VisualLayerId,
} from './types.ts';

function makeBenchSubstrate(): PhysicalSceneObject {
  return {
    id: 'p4_bench_surface',
    kind: 'physical',
    name: 'Mặt bàn Thí nghiệm Hóa học 2.5D',
    position: [0, -1.55, 0],
    rotationEuler: [0, 0, 0],
    scale: 1,
    layerDepthZ: 0,
    visible: true,
    protectedScientific: true,
    editableTransform: 'none',
    sourceProvenance: 'P2/P4 Shared 2.5D Lab Stage',
    physicalShape: 'surface_plate',
    phaseOrMedium: 'Mặt bàn phòng thí nghiệm',
    colorHex: '#0D172B',
    dimensions: [14.0, 0.16, 9.0],
  };
}

function makeTopologyMolecularObject(opts: {
  objectId: string;
  name: string;
  formula: string;
  canonicalRefId: string;
  molecularCharge: number;
  position: [number, number, number];
  rotationEuler?: [number, number, number];
  atoms: Array<{
    element: string;
    pos: [number, number, number];
    charge?: number;
    partial?: number;
    label: string;
    role?: LabAtomNode['donorAcceptorRole'];
  }>;
  bonds: Array<[number, number, 1 | 2 | 3, LabBondEdge['changeType']?]>;
}): MolecularSceneObject {
  const nodes: LabAtomNode[] = opts.atoms.map((a, idx) => {
    const el = getElementBySymbol(a.element);
    return {
      id: idx,
      element: a.element,
      atomicNumber: el.atomicNumber,
      localPosition: a.pos,
      formalCharge: a.charge ?? 0,
      partialCharge: a.partial ?? null,
      label: a.label,
      donorAcceptorRole: a.role ?? 'none',
    };
  });
  const edges: LabBondEdge[] = opts.bonds.map(([a, b, order, changeType], idx) => ({
    id: `${opts.objectId}_b${idx}`,
    molecularObjectId: opts.objectId,
    atomA: a,
    atomB: b,
    order,
    changeType,
    modelProvidedChange: Boolean(changeType),
  }));

  return {
    id: opts.objectId,
    kind: 'molecular',
    name: opts.name,
    position: opts.position,
    rotationEuler: opts.rotationEuler ?? [0, 0, 0],
    scale: 1,
    layerDepthZ: 0,
    visible: true,
    protectedScientific: true,
    editableTransform: 'position_and_rotation',
    sourceProvenance: `ReactionChamber ${opts.canonicalRefId}`,
    formula: opts.formula,
    canonicalRefId: opts.canonicalRefId,
    presetId: null,
    molecularCharge: opts.molecularCharge,
    atoms: nodes,
    bonds: edges,
    has3DCoordinates: false,
    partialChargesAvailable: opts.atoms.some((a) => a.partial !== undefined),
    dipoleAvailable: false,
  };
}

function makeIonObject(opts: {
  id: string;
  name: string;
  formula: string;
  element: string;
  charge: number;
  position: [number, number, number];
  radiusVis?: number;
  showHydrationShell?: boolean;
}): IonicSceneObject {
  const el = getElementBySymbol(opts.element);
  return {
    id: opts.id,
    kind: 'ionic',
    name: opts.name,
    position: opts.position,
    rotationEuler: [0, 0, 0],
    scale: 1,
    layerDepthZ: 0,
    visible: true,
    protectedScientific: true,
    editableTransform: 'position',
    sourceProvenance: 'ChemLab P1 / ReactionChamber Ion Entity',
    formula: opts.formula,
    element: opts.element,
    atomicNumber: el.atomicNumber,
    charge: opts.charge,
    radiusVis: opts.radiusVis ?? 0.56,
    hydrationShellCount: opts.showHydrationShell ? 4 : 0,
    showHydrationShell: opts.showHydrationShell ?? true,
  };
}

export function p4LayersToP2Layers(
  layers: Record<P4VisualLayerId, boolean>
): Record<VisualizationLayerKey, boolean> {
  return {
    L1_MACROSCOPIC: layers.L1_MACROSCOPIC,
    L2_MOLECULAR: layers.L2_MOLECULAR,
    L3_ELECTRONIC: layers.L3_ELECTRONIC,
    L4_FIELD: layers.L4_ENERGY,
    L5_ANNOTATIONS: layers.L5_OBSERVATION,
  };
}

function buildReactionSceneObjects(
  reactionId: string,
  sim: P4SimulationResult
): {
  objects: Record<string, LabSceneObject>;
  objectOrder: string[];
  interactionLinks: LabInteractionLink[];
} {
  const bench = makeBenchSubstrate();
  const objects: Record<string, LabSceneObject> = { [bench.id]: bench };
  const objectOrder: string[] = [bench.id];
  const links: LabInteractionLink[] = [];

  if (reactionId === 'C-001') {
    const hcl = makeTopologyMolecularObject({
      objectId: 'p4_react_hcl',
      name: 'HCl (Axit cho proton)',
      formula: 'HCl',
      canonicalRefId: 'str_hcl',
      molecularCharge: 0,
      position: [-2.1, 0.55, 0],
      atoms: [
        { element: 'Cl', pos: [-0.65, 0, 0], partial: -0.25, label: 'Cl(δ⁻)', role: 'donor_heavy' },
        { element: 'H', pos: [0.63, 0, 0], partial: 0.25, label: 'H⁺(axit)', role: 'donor_H' },
      ],
      bonds: [[0, 1, 1, 'cleaved']],
    });
    const h2o = presetToMolecularObject({
      objectId: 'p4_react_h2o',
      presetId: 'water',
      position: [1.6, 0.55, 0],
      rotationEuler: [0, 0, 0.4],
      partialChargeMap: { O: -0.82, H: 0.41 },
    });
    const clIon = makeIonObject({
      id: 'p4_prod_cl',
      name: 'Cl⁻(aq) Bazơ liên hợp',
      formula: 'Cl-',
      element: 'Cl',
      charge: -1,
      position: [-2.2, 0.55, 1.9],
      radiusVis: 0.62,
    });
    const h3o = makeTopologyMolecularObject({
      objectId: 'p4_prod_h3o',
      name: 'H₃O⁺(aq) Axit liên hợp',
      formula: 'H3O+',
      canonicalRefId: 'str_h3o_plus',
      molecularCharge: 1,
      position: [1.8, 0.55, 1.9],
      atoms: [
        { element: 'O', pos: [0, 0, 0], charge: 1, partial: 0.2, label: 'O⁺(H₃O⁺)', role: 'acceptor' },
        { element: 'H', pos: [-0.85, 0.42, 0], partial: 0.27, label: 'H1' },
        { element: 'H', pos: [0.85, 0.42, 0], partial: 0.27, label: 'H2' },
        { element: 'H', pos: [0, -0.88, 0.2], partial: 0.27, label: 'H⁺ nhận', role: 'donor_H' },
      ],
      bonds: [
        [0, 1, 1],
        [0, 2, 1],
        [0, 3, 1, 'proton_hop'],
      ],
    });
    objects[hcl.id] = hcl;
    if (h2o) objects[h2o.id] = h2o;
    objects[clIon.id] = clIon;
    objects[h3o.id] = h3o;
    objectOrder.push(hcl.id, ...(h2o ? [h2o.id] : []), clIon.id, h3o.id);

    if (h2o) {
      links.push({
        id: 'p4_c001_proton_link',
        kind: 'proton_transfer',
        fromObjectId: hcl.id,
        toObjectId: h2o.id,
        fromAtomId: 1,
        toAtomId: 0,
        label: 'Chuyển proton khái niệm H⁺ → O(H₂O)',
        source: 'CONCEPTUAL',
        colorHex: '#22D3EE',
      });
    }
  } else if (reactionId === 'C-002') {
    const acoh = makeTopologyMolecularObject({
      objectId: 'p4_react_ch3cooh',
      name: 'CH₃COOH (Axit axetic)',
      formula: 'CH3COOH',
      canonicalRefId: 'str_ch3cooh',
      molecularCharge: 0,
      position: [-2.1, 0.55, 0],
      atoms: [
        { element: 'C', pos: [-1.45, 0, 0], label: 'C1(CH₃)' },
        { element: 'C', pos: [0.0, 0, 0], partial: 0.45, label: 'C2(=O)' },
        { element: 'O', pos: [0.65, 1.05, 0], partial: -0.45, label: 'O(=C)' },
        { element: 'O', pos: [0.72, -1.02, 0], partial: -0.52, label: 'O(–OH)', role: 'donor_heavy' },
        { element: 'H', pos: [-1.85, 0.92, 0], label: 'H(CH₃)' },
        { element: 'H', pos: [-1.85, -0.55, 0.78], label: 'H(CH₃)' },
        { element: 'H', pos: [-1.85, -0.55, -0.78], label: 'H(CH₃)' },
        { element: 'H', pos: [1.68, -0.95, 0], partial: 0.38, label: 'H(axit –OH)', role: 'donor_H' },
      ],
      bonds: [
        [0, 1, 1],
        [1, 2, 2],
        [1, 3, 1],
        [0, 4, 1],
        [0, 5, 1],
        [0, 6, 1],
        [3, 7, 1, 'cleaved'],
      ],
    });
    const h2o = presetToMolecularObject({
      objectId: 'p4_react_h2o',
      presetId: 'water',
      position: [2.0, 0.55, 0],
      partialChargeMap: { O: -0.82, H: 0.41 },
    });
    const h3o = makeTopologyMolecularObject({
      objectId: 'p4_prod_h3o',
      name: 'H₃O⁺(aq) (Tỉ lệ nhỏ α)',
      formula: 'H3O+',
      canonicalRefId: 'str_h3o_plus',
      molecularCharge: 1,
      position: [2.0, 0.55, 2.2],
      atoms: [
        { element: 'O', pos: [0, 0, 0], charge: 1, label: 'O⁺(H₃O⁺)' },
        { element: 'H', pos: [-0.82, 0.45, 0], label: 'H1' },
        { element: 'H', pos: [0.82, 0.45, 0], label: 'H2' },
        { element: 'H', pos: [0, -0.86, 0], label: 'H⁺(axit)' },
      ],
      bonds: [
        [0, 1, 1],
        [0, 2, 1],
        [0, 3, 1, 'proton_hop'],
      ],
    });
    objects[acoh.id] = acoh;
    if (h2o) objects[h2o.id] = h2o;
    objects[h3o.id] = h3o;
    objectOrder.push(acoh.id, ...(h2o ? [h2o.id] : []), h3o.id);
    if (h2o) {
      links.push({
        id: 'p4_c002_proton_eq',
        kind: 'proton_transfer',
        fromObjectId: acoh.id,
        toObjectId: h2o.id,
        fromAtomId: 7,
        toAtomId: 0,
        label: 'Chuyển proton thuận nghịch ⇌ (Ka = 1.75×10⁻⁵)',
        source: 'CONCEPTUAL',
        colorHex: '#F59E0B',
      });
    }
  } else if (reactionId === 'C-003') {
    const ag = makeIonObject({
      id: 'p4_ion_ag',
      name: 'Ag⁺(aq)',
      formula: 'Ag+',
      element: 'Ag',
      charge: 1,
      position: [-1.8, 0.55, -0.4],
      radiusVis: 0.58,
    });
    const cl = makeIonObject({
      id: 'p4_ion_cl',
      name: 'Cl⁻(aq)',
      formula: 'Cl-',
      element: 'Cl',
      charge: -1,
      position: [1.8, 0.55, -0.4],
      radiusVis: 0.64,
    });
    const agcl = makeTopologyMolecularObject({
      objectId: 'p4_solid_agcl',
      name: 'Mạng tinh thể trắng AgCl(s)',
      formula: 'AgCl',
      canonicalRefId: 'cmp_agcl',
      molecularCharge: 0,
      position: [0, -0.65, 1.8],
      atoms: [
        { element: 'Ag', pos: [-0.6, 0, -0.5], charge: 1, label: 'Ag⁺(rắn)' },
        { element: 'Cl', pos: [0.6, 0, -0.5], charge: -1, label: 'Cl⁻(rắn)' },
        { element: 'Cl', pos: [-0.6, 0, 0.6], charge: -1, label: 'Cl⁻(rắn)' },
        { element: 'Ag', pos: [0.6, 0, 0.6], charge: 1, label: 'Ag⁺(rắn)' },
      ],
      bonds: [
        [0, 1, 1, 'coordination'],
        [0, 2, 1, 'coordination'],
        [1, 3, 1, 'coordination'],
        [2, 3, 1, 'coordination'],
      ],
    });
    agcl.visible = sim.visualHints.precipitateVisible;
    objects[ag.id] = ag;
    objects[cl.id] = cl;
    objects[agcl.id] = agcl;
    objectOrder.push(ag.id, cl.id, agcl.id);
    links.push({
      id: 'p4_c003_ion_attr',
      kind: 'electrostatic',
      fromObjectId: ag.id,
      toObjectId: cl.id,
      label: sim.visualHints.precipitateVisible
        ? 'Qsp > Ksp · Hút tĩnh điện tạo kết tủa trắng AgCl(s)'
        : 'Qsp < Ksp · Ion tự do chưa kết tủa',
      source: 'ANALYTICAL',
      colorHex: sim.visualHints.precipitateVisible ? '#F8FAFC' : '#38BDF8',
    });
  } else if (reactionId === 'C-004') {
    const fePlate: PhysicalSceneObject = {
      id: 'p4_fe_electrode',
      kind: 'physical',
      name: 'Thanh Sắt Fe(s) (Chất khử / Anode)',
      position: [-2.2, 0.35, 0],
      rotationEuler: [0, 0, 0],
      scale: 1,
      layerDepthZ: 0,
      visible: true,
      protectedScientific: true,
      editableTransform: 'none',
      sourceProvenance: 'ReactionChamber cmp_fe',
      physicalShape: 'surface_plate',
      phaseOrMedium: 'Kim loại rắn Fe(0)',
      colorHex: '#64748B',
      dimensions: [1.3, 1.8, 1.4],
    };
    const cu2 = makeIonObject({
      id: 'p4_ion_cu2',
      name: 'Cu²⁺(aq) (Chất oxi hóa · Xanh lam)',
      formula: 'Cu^2+',
      element: 'Cu',
      charge: 2,
      position: [1.9, 0.65, -0.5],
      radiusVis: 0.56,
    });
    const fe2 = makeIonObject({
      id: 'p4_ion_fe2',
      name: 'Fe²⁺(aq) (Sản phẩm oxi hóa)',
      formula: 'Fe^2+',
      element: 'Fe',
      charge: 2,
      position: [-0.3, 0.7, 1.7],
      radiusVis: 0.54,
    });
    const cuSolid: PhysicalSceneObject = {
      id: 'p4_cu_deposit',
      kind: 'physical',
      name: 'Lớp Đồng bám bề mặt Cu(s)',
      position: [-1.42, 0.35, 0],
      rotationEuler: [0, 0, 0],
      scale: 1,
      layerDepthZ: 0,
      visible: true,
      protectedScientific: true,
      editableTransform: 'none',
      sourceProvenance: 'ReactionChamber cmp_cu',
      physicalShape: 'surface_plate',
      phaseOrMedium: 'Kim loại Cu(0) màu đỏ cam',
      colorHex: '#D97706',
      dimensions: [0.24, 1.72, 1.38],
    };
    objects[fePlate.id] = fePlate;
    objects[cu2.id] = cu2;
    objects[fe2.id] = fe2;
    objects[cuSolid.id] = cuSolid;
    objectOrder.push(fePlate.id, cuSolid.id, cu2.id, fe2.id);
    links.push({
      id: 'p4_c004_redox_interface',
      kind: 'redox',
      fromObjectId: fePlate.id,
      toObjectId: cu2.id,
      label: 'Kế toán 2e⁻ bề mặt (ΔE° = +0.78 V)',
      source: 'CONCEPTUAL',
      colorHex: '#F59E0B',
    });
  } else if (reactionId === 'C-005') {
    const na = makeIonObject({
      id: 'p4_ion_na',
      name: 'Na⁺(aq) hiđrat hóa',
      formula: 'Na+',
      element: 'Na',
      charge: 1,
      position: [-1.4, 0.55, 0],
      radiusVis: 0.52,
      showHydrationShell: true,
    });
    const cl = makeIonObject({
      id: 'p4_ion_cl',
      name: 'Cl⁻(aq) hiđrat hóa',
      formula: 'Cl-',
      element: 'Cl',
      charge: -1,
      position: [1.6, 0.55, 0],
      radiusVis: 0.64,
      showHydrationShell: true,
    });
    const wTop = presetToMolecularObject({
      objectId: 'p4_h2o_dipole_1',
      presetId: 'water',
      position: [-1.4, 0.55, -2.0],
      rotationEuler: [0, 0, 0],
      partialChargeMap: { O: -0.82, H: 0.41 },
    });
    const wRight = presetToMolecularObject({
      objectId: 'p4_h2o_dipole_2',
      presetId: 'water',
      position: [1.6, 0.55, 2.0],
      rotationEuler: [0, Math.PI, 0],
      partialChargeMap: { O: -0.82, H: 0.41 },
    });
    objects[na.id] = na;
    objects[cl.id] = cl;
    if (wTop) objects[wTop.id] = wTop;
    if (wRight) objects[wRight.id] = wRight;
    objectOrder.push(na.id, cl.id, ...(wTop ? [wTop.id] : []), ...(wRight ? [wRight.id] : []));
    if (wTop) {
      links.push({
        id: 'p4_c005_ion_dip_na',
        kind: 'ion_dipole',
        fromObjectId: na.id,
        toObjectId: wTop.id,
        label: 'Tương tác Ion–Lưỡng cực Na⁺···O(δ⁻)H₂',
        source: 'ANALYTICAL',
        colorHex: '#38BDF8',
      });
    }
    if (wRight) {
      links.push({
        id: 'p4_c005_ion_dip_cl',
        kind: 'ion_dipole',
        fromObjectId: cl.id,
        toObjectId: wRight.id,
        label: 'Tương tác Ion–Lưỡng cực Cl⁻···H(δ⁺)OH',
        source: 'ANALYTICAL',
        colorHex: '#38BDF8',
      });
    }
  } else if (reactionId === 'C-006') {
    const h3o = makeTopologyMolecularObject({
      objectId: 'p4_react_h3o',
      name: 'H₃O⁺(aq) Axit',
      formula: 'H3O+',
      canonicalRefId: 'str_h3o_plus',
      molecularCharge: 1,
      position: [-1.9, 0.55, 0],
      atoms: [
        { element: 'O', pos: [0, 0, 0], charge: 1, label: 'O⁺(H₃O⁺)' },
        { element: 'H', pos: [-0.8, 0.45, 0], label: 'H1' },
        { element: 'H', pos: [0.8, 0.45, 0], label: 'H2' },
        { element: 'H', pos: [0.95, -0.5, 0], label: 'H⁺(chuyển)', role: 'donor_H' },
      ],
      bonds: [
        [0, 1, 1],
        [0, 2, 1],
        [0, 3, 1, 'cleaved'],
      ],
    });
    const oh = makeTopologyMolecularObject({
      objectId: 'p4_react_oh',
      name: 'OH⁻(aq) Bazơ',
      formula: 'OH-',
      canonicalRefId: 'cmp_ion_oh',
      molecularCharge: -1,
      position: [1.9, 0.55, 0],
      atoms: [
        { element: 'O', pos: [-0.2, 0, 0], charge: -1, label: 'O⁻(OH⁻)', role: 'acceptor' },
        { element: 'H', pos: [0.75, 0, 0], label: 'H(OH⁻)' },
      ],
      bonds: [[0, 1, 1]],
    });
    const h2o = presetToMolecularObject({
      objectId: 'p4_prod_h2o',
      presetId: 'water',
      position: [0, 0.55, 2.0],
      partialChargeMap: { O: -0.82, H: 0.41 },
    });
    objects[h3o.id] = h3o;
    objects[oh.id] = oh;
    if (h2o) objects[h2o.id] = h2o;
    objectOrder.push(h3o.id, oh.id, ...(h2o ? [h2o.id] : []));
    links.push({
      id: 'p4_c006_neut_link',
      kind: 'proton_transfer',
      fromObjectId: h3o.id,
      toObjectId: oh.id,
      fromAtomId: 3,
      toAtomId: 0,
      label: 'Trung hòa H₃O⁺ + OH⁻ → 2H₂O',
      source: 'CONCEPTUAL',
      colorHex: '#34D399',
    });
  } else if (reactionId === 'C-007') {
    const co3 = makeTopologyMolecularObject({
      objectId: 'p4_react_co3',
      name: 'CO₃²⁻(aq) Tam giác phẳng',
      formula: 'CO3^2-',
      canonicalRefId: 'str_co3_2minus',
      molecularCharge: -2,
      position: [-2.0, 0.55, 0],
      atoms: [
        { element: 'C', pos: [0, 0, 0], label: 'C(sp²)' },
        { element: 'O', pos: [0, 1.25, 0], label: 'O(=C)' },
        { element: 'O', pos: [-1.1, -0.65, 0], charge: -1, label: 'O⁻' },
        { element: 'O', pos: [1.1, -0.65, 0], charge: -1, label: 'O⁻' },
      ],
      bonds: [
        [0, 1, 2],
        [0, 2, 1],
        [0, 3, 1, 'cleaved'],
      ],
    });
    const co2 = presetToMolecularObject({
      objectId: 'p4_prod_co2',
      presetId: 'co2',
      position: [1.9, 0.85, 0],
      partialChargeMap: { C: 0.65, O: -0.325 },
    });
    const h2o = presetToMolecularObject({
      objectId: 'p4_prod_h2o',
      presetId: 'water',
      position: [1.9, 0.45, 2.1],
      partialChargeMap: { O: -0.82, H: 0.41 },
    });
    objects[co3.id] = co3;
    if (co2) objects[co2.id] = co2;
    if (h2o) objects[h2o.id] = h2o;
    objectOrder.push(co3.id, ...(co2 ? [co2.id] : []), ...(h2o ? [h2o.id] : []));
    if (co2) {
      links.push({
        id: 'p4_c007_co2_link',
        kind: 'proton_transfer',
        fromObjectId: co3.id,
        toObjectId: co2.id,
        label: 'Phân hủy H₂CO₃ → CO₂(g)↑ + H₂O',
        source: 'CONCEPTUAL',
        colorHex: '#22D3EE',
      });
    }
  } else {
    // C-008 Esterification: CH3COOH + C2H5OH <=> CH3COOC2H5 + H2O (plus optional H2SO4 catalyst)
    const acoh = makeTopologyMolecularObject({
      objectId: 'p4_react_ch3cooh',
      name: 'CH₃COOH (Nhóm –COOH)',
      formula: 'CH3COOH',
      canonicalRefId: 'str_ch3cooh',
      molecularCharge: 0,
      position: [-2.4, 0.55, -0.6],
      atoms: [
        { element: 'C', pos: [-1.45, 0, 0], label: 'C1(CH₃)' },
        { element: 'C', pos: [0.0, 0, 0], partial: 0.5, label: 'C2(C=O)' },
        { element: 'O', pos: [0.65, 1.05, 0], partial: -0.45, label: 'O(=C)' },
        { element: 'O', pos: [0.72, -1.02, 0], partial: -0.52, label: 'O(–OH tách H₂O)' },
        { element: 'H', pos: [-1.85, 0.92, 0], label: 'H' },
        { element: 'H', pos: [-1.85, -0.55, 0.78], label: 'H' },
        { element: 'H', pos: [-1.85, -0.55, -0.78], label: 'H' },
        { element: 'H', pos: [1.65, -0.95, 0], label: 'H(–OH)' },
      ],
      bonds: [
        [0, 1, 1],
        [1, 2, 2],
        [1, 3, 1, 'cleaved'],
        [0, 4, 1],
        [0, 5, 1],
        [0, 6, 1],
        [3, 7, 1],
      ],
    });
    const etoh = presetToMolecularObject({
      objectId: 'p4_react_c2h5oh',
      presetId: 'c2h5oh',
      position: [2.2, 0.55, -0.6],
      partialChargeMap: { O: -0.68, H: 0.4 },
    });
    const ester = makeTopologyMolecularObject({
      objectId: 'p4_prod_ester',
      name: 'CH₃COOC₂H₅ (Nhóm –COO–)',
      formula: 'CH3COOC2H5',
      canonicalRefId: 'str_ch3cooc2h5',
      molecularCharge: 0,
      position: [0.0, 0.55, 2.2],
      atoms: [
        { element: 'C', pos: [-2.1, 0, 0], label: 'C1(CH₃)' },
        { element: 'C', pos: [-0.7, 0, 0], label: 'C2(=O)' },
        { element: 'O', pos: [-0.1, 1.1, 0], label: 'O(=C)' },
        { element: 'O', pos: [0.55, -0.4, 0], label: 'O(từ ancol!)' },
        { element: 'C', pos: [1.8, 0.2, 0], label: 'C5(CH₂)' },
        { element: 'C', pos: [3.0, -0.45, 0], label: 'C6(CH₃)' },
      ],
      bonds: [
        [0, 1, 1],
        [1, 2, 2],
        [1, 3, 1, 'formed'],
        [3, 4, 1],
        [4, 5, 1],
      ],
    });
    objects[acoh.id] = acoh;
    if (etoh) objects[etoh.id] = etoh;
    objects[ester.id] = ester;
    objectOrder.push(acoh.id, ...(etoh ? [etoh.id] : []), ester.id);

    if (sim.visualHints.catalystActive) {
      const cat = presetToMolecularObject({
        objectId: 'p4_cat_h2so4',
        presetId: 'h2so4',
        position: [0, 1.95, -1.6],
      });
      if (cat) {
        cat.scale = 0.72;
        cat.name = 'H₂SO₄ (Xúc tác hạ Ea)';
        objects[cat.id] = cat;
        objectOrder.push(cat.id);
      }
    }

    if (etoh) {
      links.push({
        id: 'p4_c008_ester_attack',
        kind: 'hydrogen_bond',
        fromObjectId: acoh.id,
        toObjectId: etoh.id,
        fromAtomId: 1,
        toAtomId: 2,
        label: 'Tấn công ái nhân O(ancol) → C2(=O axit)',
        source: 'CONCEPTUAL',
        colorHex: '#22D3EE',
      });
    }
  }

  return { objects, objectOrder, interactionLinks: links };
}

export function buildP4LabWorkspaceState(opts: {
  moduleId: P4ModuleId;
  reactionId: string;
  paramMap: P4ParameterMap;
  simulation: P4SimulationResult;
  activeLayers: Record<P4VisualLayerId, boolean>;
  previousVisual?: LabVisualState;
  previousStageIndex?: number;
}): LabWorkspaceState {
  const {
    moduleId,
    reactionId,
    paramMap,
    simulation,
    activeLayers,
    previousVisual,
    previousStageIndex = 0,
  } = opts;
  const moduleMeta = P4_MODULES_BY_ID.get(moduleId)!;
  const reaction =
    CHEMICAL_REACTIONS_BY_ID.get(reactionId) ?? CHEMICAL_REACTIONS_LIBRARY[0];

  const scene = buildReactionSceneObjects(reaction.reactionId, simulation);
  const tempK = Number(paramMap.temperatureK ?? 298.15);

  const labParams: Record<string, LabParameterValue> = {};
  for (const spec of moduleMeta.parameterSpecs) {
    if (spec.kind === 'number') {
      labParams[spec.key] = {
        key: spec.key,
        label: spec.labelVi,
        symbol: spec.symbol,
        value: Number(paramMap[spec.key] ?? spec.defaultValue),
        min: spec.min ?? 0,
        max: spec.max ?? 100,
        step: spec.step ?? 1,
        unit: spec.unit,
        editable: true,
      };
    }
  }

  const macro = adaptP4SimulationToMacroscopicState(simulation, tempK);
  const stages: LabTimelineStage[] = reaction.simulationStages;
  const clampedStageIdx = Math.max(0, Math.min(stages.length - 1, previousStageIndex));
  const stageProgress = stages[clampedStageIdx]?.endProgress ?? 0.5;

  const scientificState = {
    stateVersion: '4.0.0',
    experimentId: `P4_${moduleId}_${reaction.reactionId}`,
    experimentTitle: `${moduleMeta.titleVi} · ${reaction.titleVi}`,
    modelType: reaction.modelType,
    adapterId: `p4_${reaction.adapterKind.toLowerCase()}`,
    adapterKind: 'REACTION_MODEL_ADAPTER' as const,
    accuracyLevel: reaction.accuracyLevel,
    validationStatus: simulation.validationReport.overallStatus,
    timeDependent: moduleId === 'mod_05_kinetics_eq',
    limitations: simulation.limitationsVi,
    objects: scene.objects,
    objectOrder: scene.objectOrder,
    interactionLinks: scene.interactionLinks,
    fieldOverlay: {
      available: false,
      source: 'NONE' as const,
      summary: 'Không gian hóa học P4 hiển thị cấu trúc phân tử, ion, vỏ hiđrat và nhãn phản ứng.',
      vectors: [],
      potentialEnergyJ: null,
      forceMagnitudeN: null,
    },
    macroscopicState: {
      vesselVisible: true,
      solutionColorHex: macro.solutionColorHex ?? '#38BDF8',
      solutionOpacity: macro.solutionOpacity ?? 0.24,
      precipitateVisible: Boolean(macro.precipitateVisible),
      precipitateColorHex: macro.precipitateColorHex ?? '#F8FAFC',
      precipitateFraction: macro.precipitateFraction ?? 0,
      gasBubblesVisible: Boolean(macro.gasBubblesVisible),
      gasBubbleRate: macro.gasBubbleRate ?? 0,
      temperatureK: tempK,
      phaseSummary: reaction.finalState.phasesPresent.join(' · '),
      caption: reaction.finalState.summaryVi,
    },
    parameters: labParams,
    calculatedVariables: simulation.outputs.map((o) => ({
      key: o.key,
      symbol: o.symbol,
      name: o.nameVi,
      value: o.value,
      unit: o.unit,
      isCalculated: o.basis === 'COMPUTED',
      assumptions: o.assumptionsVi,
    })),
    activeEquationText: simulation.activeEquationText,
    bondChangesProvenanceNote:
      'Mọi thay đổi liên kết & bước trung gian gắn nhãn CONCEPTUAL tuân theo dữ liệu chuẩn ChemLab, không nội suy từ khoảng cách hình học.',
  };

  const p2Layers = p4LayersToP2Layers(activeLayers);
  const visualState: LabVisualState = previousVisual
    ? {
        ...previousVisual,
        layers: p2Layers,
      }
    : {
        camera: {
          ...DEFAULT_TILT_25D_CAMERA,
          position: [0, 6.2, 8.6],
          target: [0, 0.25, 0.4],
          activePreset: 'tilt25d',
        },
        layers: p2Layers,
        molecularDisplayMode: 'ball-and-stick',
        showHydrogens: true,
        hiddenObjectIds: [],
        highlightedObjectIds: [],
        reducedComplexity: false,
        customLabels: loadPersistedCustomLabels(`P4_${moduleId}_${reaction.reactionId}`),
      };

  return {
    sourceKind: 'demonstrator',
    sourceId: `P4_${moduleId}_${reaction.reactionId}`,
    hydratedExperiment: null,
    initialScientificSnapshot: scientificState,
    scientific: scientificState,
    visual: visualState,
    interaction: {
      activeTool: 'select',
      selectedObjectId: scene.objectOrder[1] ?? scene.objectOrder[0] ?? null,
      selectedAtomKey: null,
      selectedBondId: null,
      selectedGroupIds: [],
      measureSelections: [],
      measuredReadout: null,
      feedbackBanner: null,
    },
    timeline: {
      stages,
      currentStageIndex: clampedStageIdx,
      progress: stageProgress,
      playbackStatus: 'stopped',
      playbackSpeed: 1,
    },
    observations: loadPersistedObservations(`P4_${moduleId}_${reaction.reactionId}`),
    undoStack: [],
    redoStack: [],
  };
}
