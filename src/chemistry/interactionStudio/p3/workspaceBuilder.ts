import { getElementBySymbol } from '../../elements.ts';
import { presetToMolecularObject } from '../p2/demonstrators.ts';
import {
  DEFAULT_TILT_25D_CAMERA,
  loadPersistedCustomLabels,
  loadPersistedObservations,
} from '../p2/stateManager.ts';
import type {
  IonicSceneObject,
  LabFieldVector,
  LabInteractionLink,
  LabParameterValue,
  LabSceneObject,
  LabTimelineStage,
  LabVisualState,
  LabWorkspaceState,
  PhysicalSceneObject,
  VisualizationLayerKey,
} from '../p2/types.ts';
import { PHYSICAL_MODULES_BY_ID } from './modulesRegistry.ts';
import type {
  P3ModuleId,
  P3ParameterMap,
  P3SimulationResult,
  P3VisualViewId,
} from './types.ts';

function makeBenchSubstrate(): PhysicalSceneObject {
  return {
    id: 'phys_bench_surface',
    kind: 'physical',
    name: 'Laboratory Optical Reference Bench',
    position: [0, -1.55, 0],
    rotationEuler: [0, 0, 0],
    scale: 1,
    layerDepthZ: 0,
    visible: true,
    protectedScientific: true,
    editableTransform: 'none',
    sourceProvenance: 'P2/P3 Shared 2.5D Lab Stage',
    physicalShape: 'surface_plate',
    phaseOrMedium: 'Laboratory Bench',
    colorHex: '#0D172B',
    dimensions: [13.5, 0.16, 8.8],
  };
}

export function layersForP3View(view: P3VisualViewId): Record<VisualizationLayerKey, boolean> {
  switch (view) {
    case 'electric_field':
      return {
        L1_MACROSCOPIC: false,
        L2_MOLECULAR: true,
        L3_ELECTRONIC: true,
        L4_FIELD: true,
        L5_ANNOTATIONS: true,
      };
    case 'energy_view':
      return {
        L1_MACROSCOPIC: false,
        L2_MOLECULAR: true,
        L3_ELECTRONIC: true,
        L4_FIELD: true,
        L5_ANNOTATIONS: true,
      };
    case 'diffusion_view':
    case 'temperature_field':
    case 'surface_interaction':
    case 'particle_interaction':
      return {
        L1_MACROSCOPIC: true,
        L2_MOLECULAR: true,
        L3_ELECTRONIC: false,
        L4_FIELD: true,
        L5_ANNOTATIONS: true,
      };
    case 'molecular_structure':
    default:
      return {
        L1_MACROSCOPIC: false,
        L2_MOLECULAR: true,
        L3_ELECTRONIC: true,
        L4_FIELD: false,
        L5_ANNOTATIONS: true,
      };
  }
}

function buildModuleSceneObjects(
  moduleId: P3ModuleId,
  params: P3ParameterMap,
  sim: P3SimulationResult
): {
  objects: Record<string, LabSceneObject>;
  objectOrder: string[];
  interactionLinks: LabInteractionLink[];
  fieldVectors: LabFieldVector[];
  fieldSummary: string;
} {
  const bench = makeBenchSubstrate();
  const objects: Record<string, LabSceneObject> = { [bench.id]: bench };
  const objectOrder: string[] = [bench.id];
  const interactionLinks: LabInteractionLink[] = [];
  const fieldVectors: LabFieldVector[] = [];
  let fieldSummary = 'No external field overlay active.';

  if (moduleId === 'mod_01_hbond') {
    const pairKey = String(params.pairKey ?? 'H2O_H2O');
    const dXY = Number(params.donorAcceptorDistA ?? 2.82);
    const angleDeg = Number(params.angleDeg ?? 172);
    const donorPreset =
      pairKey === 'C2H5OH_H2O'
        ? 'c2h5oh'
        : pairKey === 'NH3_H2O'
          ? 'nh3'
          : pairKey === 'CH3OH_H2O'
            ? 'ch3oh'
            : 'water';

    const half = dXY * 0.52;
    const tiltRad = ((180 - angleDeg) * Math.PI) / 180;
    const donor = presetToMolecularObject({
      objectId: 'mol_p3_donor',
      presetId: donorPreset,
      position: [-half, 0.45, 0],
      rotationEuler: [0, 0, -Math.PI / 2 + 0.35],
      partialChargeMap: { O: -0.7, N: -0.65, H: 0.35, C: 0.05 },
      dipoleVector: [1, 0, 0],
    });
    const acceptor = presetToMolecularObject({
      objectId: 'mol_p3_acceptor',
      presetId: 'water',
      position: [half, 0.45, 0],
      rotationEuler: [0.1, tiltRad, 0.35],
      partialChargeMap: { O: -0.82, H: 0.41 },
      dipoleVector: [Math.cos(tiltRad), Math.sin(tiltRad), 0],
    });
    if (donor) {
      objects[donor.id] = donor;
      objectOrder.push(donor.id);
    }
    if (acceptor) {
      objects[acceptor.id] = acceptor;
      objectOrder.push(acceptor.id);
    }
    const isActive = sim.p2Patch.validationStatus === 'PASSED';
    if (donor && acceptor) {
      interactionLinks.push({
        id: 'p3_hbond_link',
        kind: 'hydrogen_bond',
        fromObjectId: donor.id,
        toObjectId: acceptor.id,
        label: isActive
          ? `IUPAC H-Bond (${dXY.toFixed(2)} Å, ${angleDeg.toFixed(0)}°)`
          : `Outside H-Bond Cutoff (${dXY.toFixed(2)} Å)`,
        source: 'ANALYTICAL',
        colorHex: isActive ? '#22D3EE' : '#F59E0B',
        distanceLabel: `${dXY.toFixed(2)} Å`,
      });
    }
    fieldSummary = `Geometric IUPAC criteria evaluated on ${donorPreset.toUpperCase()}···H2O pair.`;
  } else if (moduleId === 'mod_02_imf') {
    const pairKey = String(params.pairKey ?? 'CH4_CH4');
    const rA = Number(params.separationA ?? 4.19);
    const presetId =
      pairKey === 'CO2_CO2'
        ? 'co2'
        : pairKey === 'NH3_NH3'
          ? 'nh3'
          : pairKey === 'H2O_H2O'
            ? 'water'
            : pairKey === 'C6H6_C6H6'
              ? 'c6h6'
              : 'ch4';

    const half = Math.max(1.2, rA * 0.48);
    const left = presetToMolecularObject({
      objectId: 'mol_p3_imf_1',
      presetId,
      position: [-half, 0.45, 0],
      rotationEuler: [0.2, 0.3, 0],
      partialChargeMap: presetId === 'water' || presetId === 'nh3' ? { O: -0.7, N: -0.6, H: 0.32 } : undefined,
    });
    const right = presetToMolecularObject({
      objectId: 'mol_p3_imf_2',
      presetId,
      position: [half, 0.45, 0],
      rotationEuler: [-0.15, -0.4, 0.25],
      partialChargeMap: presetId === 'water' || presetId === 'nh3' ? { O: -0.7, N: -0.6, H: 0.32 } : undefined,
    });
    if (left && right) {
      objects[left.id] = left;
      objects[right.id] = right;
      objectOrder.push(left.id, right.id);
      const uVal = Number(sim.contract.outputData[0]?.value ?? 0);
      interactionLinks.push({
        id: 'p3_lj_pair_link',
        kind: 'electrostatic',
        fromObjectId: left.id,
        toObjectId: right.id,
        label: `r = ${rA.toFixed(2)} Å · U = ${uVal.toFixed(2)} kJ/mol`,
        source: 'ANALYTICAL',
        colorHex: uVal > 0 ? '#F59E0B' : '#22D3EE',
        distanceLabel: `${rA.toFixed(2)} Å`,
      });
    }
    fieldSummary = 'Lennard–Jones 12-6 + Keesom pair radial interaction.';
  } else if (moduleId === 'mod_03_ion_dipole') {
    const ionKey = String(params.ionKey ?? 'Na+');
    const rNm = Number(params.distanceNm ?? 0.24);
    const thetaDeg = Number(params.orientationDeg ?? 0);
    const ionSpec: Record<string, { elem: string; z: number; rad: number }> = {
      'Na+': { elem: 'Na', z: 1, rad: 0.48 },
      'K+': { elem: 'K', z: 1, rad: 0.56 },
      'Mg2+': { elem: 'Mg', z: 2, rad: 0.42 },
      'Ca2+': { elem: 'Ca', z: 2, rad: 0.5 },
      'Cl-': { elem: 'Cl', z: -1, rad: 0.62 },
      'F-': { elem: 'F', z: -1, rad: 0.5 },
    };
    const spec = ionSpec[ionKey] ?? ionSpec['Na+'];
    const el = getElementBySymbol(spec.elem);
    const ionObj: IonicSceneObject = {
      id: 'ion_p3_central',
      kind: 'ionic',
      name: `${ionKey} Central Ion`,
      position: [0, 0.42, 0],
      rotationEuler: [0, 0, 0],
      scale: 1,
      layerDepthZ: 0,
      visible: true,
      protectedScientific: true,
      editableTransform: 'none',
      sourceProvenance: 'P3 Analytical Ion–Dipole Solver',
      formula: ionKey,
      element: spec.elem,
      atomicNumber: el.atomicNumber,
      charge: spec.z,
      radiusVis: spec.rad,
      hydrationShellCount: 4,
      showHydrationShell: true,
    };
    objects[ionObj.id] = ionObj;
    objectOrder.push(ionObj.id);

    const shellDistWorld = Math.max(1.85, Math.min(4.6, rNm * 9.5));
    const angles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    const extraYaw = ((thetaDeg - (spec.z > 0 ? 0 : 180)) * Math.PI) / 180;
    angles.forEach((ang, idx) => {
      const wx = Math.cos(ang) * shellDistWorld;
      const wz = Math.sin(ang) * shellDistWorld;
      // Rotate water molecule around Y so O points inward (+z at theta=0 for cation, or H inward at 180 for anion)
      const baseRot = Math.atan2(-wx, -wz) + (spec.z < 0 ? Math.PI : 0) + extraYaw * 0.25;
      const wMol = presetToMolecularObject({
        objectId: `mol_p3_shell_${idx + 1}`,
        presetId: 'water',
        nameOverride: `Shell H₂O #${idx + 1}`,
        position: [wx, 0.42, wz],
        rotationEuler: [Math.PI / 2, baseRot, 0],
        editableTransform: 'none',
        partialChargeMap: { O: -0.82, H: 0.41 },
        dipoleVector: [0, 1, 0],
      });
      if (wMol) {
        objects[wMol.id] = wMol;
        objectOrder.push(wMol.id);
        interactionLinks.push({
          id: `p3_id_link_${idx}`,
          kind: 'ion_dipole',
          fromObjectId: ionObj.id,
          toObjectId: wMol.id,
          label: `Ion–Dipole (${rNm.toFixed(2)} nm)`,
          source: 'ANALYTICAL',
          colorHex: spec.z > 0 ? '#38BDF8' : '#F59E0B',
        });
      }
    });
    fieldSummary = `Continuum point-dipole hydration around ${ionKey} (r = ${rNm.toFixed(2)} nm).`;
  } else if (moduleId === 'mod_04_electrostatics' && sim.sceneOverlay.charges) {
    const nodes = sim.sceneOverlay.charges;
    nodes.forEach((nd) => {
      const phys: PhysicalSceneObject = {
        id: nd.id,
        kind: 'physical',
        name: nd.label,
        position: nd.position,
        rotationEuler: [0, 0, 0],
        scale: 1,
        layerDepthZ: nd.position[2],
        visible: true,
        protectedScientific: true,
        editableTransform: 'none',
        sourceProvenance: 'P3 Multi-Charge Electrostatics Solver',
        physicalShape: 'charged_sphere',
        phaseOrMedium: `εᵣ = ${Number(params.epsR ?? 1).toFixed(1)}`,
        chargeCoulombs: nd.chargeMicroC * 1e-6,
        colorHex: nd.colorHex,
        dimensions: [0.36, 0.36, 0.36],
      };
      objects[phys.id] = phys;
      objectOrder.push(phys.id);
    });

    // Generate clean 2D vector field arrows E(x,z) across a 5x5 sampling grid away from spheres
    const epsR = Math.max(1, Number(params.epsR ?? 1));
    const keEff = 8.9875517862e9 / epsR;
    for (let gx = -3.4; gx <= 3.41; gx += 1.7) {
      for (let gz = -3.4; gz <= 3.41; gz += 1.7) {
        let ex = 0;
        let ez = 0;
        let tooClose = false;
        for (const nd of nodes) {
          const dxM = (gx - nd.position[0]) * 0.1;
          const dzM = (gz - nd.position[2]) * 0.1;
          const r2 = dxM * dxM + dzM * dzM;
          if (r2 < 0.008) {
            tooClose = true;
            break;
          }
          const r = Math.sqrt(r2);
          const coef = (keEff * nd.chargeMicroC * 1e-6) / (r2 * r);
          ex += coef * dxM;
          ez += coef * dzM;
        }
        const eMag = Math.hypot(ex, ez);
        if (tooClose || eMag < 1e-2) continue;
        fieldVectors.push({
          id: `efield_${gx.toFixed(1)}_${gz.toFixed(1)}`,
          origin: [gx, -0.32, gz],
          direction: [ex / eMag, 0, ez / eMag],
          magnitudeScaled: Math.max(0.45, Math.min(1.05, 0.32 + Math.log10(eMag + 1) * 0.13)),
          label: '',
          colorHex: '#22D3EE',
        });
      }
    }
    fieldSummary = `Multi-charge vector E(x,z) and 2D scalar potential equipotential plane (εᵣ = ${epsR.toFixed(1)}).`;
  }

  return { objects, objectOrder, interactionLinks, fieldVectors, fieldSummary };
}

export function buildP3LabWorkspaceState(params: {
  moduleId: P3ModuleId;
  paramMap: P3ParameterMap;
  simulation: P3SimulationResult;
  activeView: P3VisualViewId;
  previousVisual?: LabVisualState;
}): LabWorkspaceState {
  const { moduleId, paramMap, simulation, activeView, previousVisual } = params;
  const mod = PHYSICAL_MODULES_BY_ID.get(moduleId)!;
  const sceneParts = buildModuleSceneObjects(moduleId, paramMap, simulation);

  const p2Params: Record<string, LabParameterValue> = {};
  for (const spec of mod.parameterSpecs) {
    if (spec.kind === 'number') {
      p2Params[spec.key] = {
        key: spec.key,
        label: spec.label,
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

  const stages: LabTimelineStage[] = simulation.stageSummaries.map((st, idx) => ({
    stageId: st.stageId,
    order: idx + 1,
    label: st.label,
    title: st.title,
    startProgress: idx / Math.max(1, simulation.stageSummaries.length),
    endProgress: (idx + 1) / Math.max(1, simulation.stageSummaries.length),
    scientificExplanation: st.scientificExplanation,
    evidenceSource: simulation.contract.modelType,
    validationStatus: simulation.contract.validationStatus,
    isConceptualTransition: st.isConceptualTransition,
    participatingIds: sceneParts.objectOrder,
  }));

  const layers = layersForP3View(activeView);
  const expId = `P3_${moduleId}`;

  const scientific = {
    stateVersion: 'p3-1.0.0',
    experimentId: expId,
    experimentTitle: `${mod.code} · ${mod.title}`,
    modelType: 'Electrostatic' as const,
    adapterId: simulation.contract.modelId,
    adapterKind: 'ANALYTICAL_MODEL_ADAPTER' as const,
    accuracyLevel: simulation.p2Patch.accuracyLevel,
    validationStatus: simulation.p2Patch.validationStatus,
    timeDependent: moduleId === 'mod_05_diffusion' || moduleId === 'mod_07_heat_transfer' || moduleId === 'mod_08_adsorption',
    limitations: simulation.contract.knownLimitations,
    objects: sceneParts.objects,
    objectOrder: sceneParts.objectOrder,
    interactionLinks: sceneParts.interactionLinks,
    fieldOverlay: {
      available: sceneParts.fieldVectors.length > 0 || Boolean(simulation.sceneOverlay.potentialPlane),
      source: 'ANALYTICAL' as const,
      summary: sceneParts.fieldSummary,
      vectors: sceneParts.fieldVectors,
      potentialEnergyJ: null,
      forceMagnitudeN: null,
    },
    macroscopicState: {
      vesselVisible: false,
      solutionColorHex: '#0F2942',
      solutionOpacity: 0.25,
      precipitateVisible: false,
      precipitateColorHex: '#E2E8F0',
      precipitateFraction: 0,
      gasBubblesVisible: false,
      gasBubbleRate: 0,
      temperatureK: Number(paramMap.temperatureK ?? 298.15),
      phaseSummary: simulation.contract.modelType,
      caption: simulation.equationText,
    },
    parameters: p2Params,
    calculatedVariables: simulation.p2Patch.calculatedVariables,
    activeEquationText: simulation.p2Patch.activeEquationText,
    bondChangesProvenanceNote: 'Physical Interaction Lab (P3): no covalent bond breaking or chemical rearrangements occur.',
    p3SceneOverlay: {
      ...simulation.sceneOverlay,
      activeView,
    },
  };

  return {
    sourceKind: 'p1_experiment',
    sourceId: expId,
    hydratedExperiment: null,
    initialScientificSnapshot: structuredClone(scientific),
    scientific,
    visual: previousVisual
      ? {
          ...previousVisual,
          layers,
          customLabels: loadPersistedCustomLabels(expId),
        }
      : {
          camera: { ...DEFAULT_TILT_25D_CAMERA },
          layers,
          molecularDisplayMode: 'ball-and-stick',
          showHydrogens: true,
          hiddenObjectIds: [],
          highlightedObjectIds: [],
          reducedComplexity: false,
          customLabels: loadPersistedCustomLabels(expId),
        },
    interaction: {
      activeTool: 'select',
      selectedObjectId: sceneParts.objectOrder.find((id) => id !== 'phys_bench_surface') ?? null,
      selectedAtomKey: null,
      selectedBondId: null,
      selectedGroupIds: [],
      measureSelections: [],
      measuredReadout: null,
      feedbackBanner: null,
    },
    timeline: {
      stages: stages.length
        ? stages
        : [
            {
              stageId: 'p3_default',
              order: 1,
              label: simulation.contract.modelType,
              title: mod.title,
              startProgress: 0,
              endProgress: 1,
              scientificExplanation: simulation.equationText,
              evidenceSource: simulation.contract.modelType,
              validationStatus: simulation.p2Patch.validationStatus,
              isConceptualTransition: false,
              participatingIds: [],
            },
          ],
      currentStageIndex: 0,
      progress: 0,
      playbackStatus: 'stopped',
      playbackSpeed: 1,
    },
    observations: loadPersistedObservations(expId),
    undoStack: [],
    redoStack: [],
  };
}
