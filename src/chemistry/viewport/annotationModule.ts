import * as THREE from 'three';
import type { MeasuredBondAngleItem } from '../geometryAnalytics';
import type { IntermolecularVisualizationPlan } from '../intermolecularEngine';
import type { AtomRecord, MeasurementReadout, MolecularSceneAnnotation } from '../types';

export interface ProjectedLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  kind: 'atom-label' | 'annotation' | 'measurement' | 'interaction';
  atomId?: number;
}

const _proj = new THREE.Vector3();

function projectPoint(
  worldX: number,
  worldY: number,
  worldZ: number,
  camera: THREE.Camera,
  width: number,
  height: number
): { x: number; y: number; visible: boolean } {
  _proj.set(worldX, worldY, worldZ).project(camera);
  const visible =
    _proj.z >= -1 &&
    _proj.z <= 1 &&
    _proj.x >= -1.05 &&
    _proj.x <= 1.05 &&
    _proj.y >= -1.05 &&
    _proj.y <= 1.05;

  return {
    x: (_proj.x * 0.5 + 0.5) * width,
    y: (-_proj.y * 0.5 + 0.5) * height,
    visible,
  };
}

export function projectViewportOverlays(params: {
  atoms: AtomRecord[];
  showLabels: boolean;
  showHydrogens: boolean;
  hiddenAtomIds: Set<number>;
  isolatedAtomIds: Set<number> | null;
  annotations: MolecularSceneAnnotation[];
  measurement: MeasurementReadout | null;
  intermolecularPlan?: IntermolecularVisualizationPlan | null;
  selectedAngleHighlight?: MeasuredBondAngleItem | null;
  camera: THREE.Camera;
  width: number;
  height: number;
}): ProjectedLabel[] {
  const {
    atoms,
    showLabels,
    showHydrogens,
    hiddenAtomIds,
    isolatedAtomIds,
    annotations,
    measurement,
    intermolecularPlan,
    selectedAngleHighlight,
    camera,
    width,
    height,
  } = params;

  if (width <= 0 || height <= 0 || atoms.length === 0) return [];
  camera.updateMatrixWorld();

  const atomById = new Map(atoms.map((a) => [a.id, a]));
  const isAtomVisible = (atom: AtomRecord) => {
    if (!showHydrogens && atom.element === 'H') return false;
    if (hiddenAtomIds.has(atom.id)) return false;
    if (isolatedAtomIds && isolatedAtomIds.size > 0 && !isolatedAtomIds.has(atom.id)) return false;
    return true;
  };

  const out: ProjectedLabel[] = [];

  if (showLabels) {
    for (const atom of atoms) {
      if (!isAtomVisible(atom)) continue;
      const p = projectPoint(atom.x, atom.y, atom.z, camera, width, height);
      if (!p.visible) continue;
      out.push({
        id: `lbl_${atom.id}`,
        text: atom.label || `${atom.element}${atom.id + 1}`,
        x: p.x,
        y: p.y,
        kind: 'atom-label',
        atomId: atom.id,
      });
    }
  }

  for (const note of annotations) {
    const atom = atomById.get(note.atomId);
    if (!atom || !isAtomVisible(atom)) continue;
    const p = projectPoint(atom.x, atom.y + 0.25, atom.z, camera, width, height);
    if (!p.visible) continue;
    out.push({
      id: note.id,
      text: note.text,
      x: p.x,
      y: p.y - 16,
      kind: 'annotation',
      atomId: atom.id,
    });
  }

  if (measurement && measurement.atomIds.length >= 2) {
    if (measurement.kind === 'distance') {
      const a = atomById.get(measurement.atomIds[0]);
      const b = atomById.get(measurement.atomIds[1]);
      if (a && b) {
        const p = projectPoint(
          (a.x + b.x) * 0.5,
          (a.y + b.y) * 0.5 + 0.14,
          (a.z + b.z) * 0.5,
          camera,
          width,
          height
        );
        if (p.visible) {
          out.push({
            id: 'measure_dist',
            text: `${measurement.value.toFixed(3)} Å`,
            x: p.x,
            y: p.y,
            kind: 'measurement',
          });
        }
      }
    } else if (measurement.kind === 'angle' && measurement.atomIds.length === 3) {
      const vertex = atomById.get(measurement.atomIds[1]);
      if (vertex) {
        const p = projectPoint(vertex.x, vertex.y + 0.26, vertex.z, camera, width, height);
        if (p.visible) {
          out.push({
            id: 'measure_angle',
            text: `${measurement.value.toFixed(1)}°`,
            x: p.x,
            y: p.y,
            kind: 'measurement',
          });
        }
      }
    }
  }

  if (selectedAngleHighlight) {
    const center = atomById.get(selectedAngleHighlight.centerId);
    const a = atomById.get(selectedAngleHighlight.atomAId);
    const b = atomById.get(selectedAngleHighlight.atomBId);
    if (center && a && b) {
      const midX = center.x + ((a.x - center.x) + (b.x - center.x)) * 0.28;
      const midY = center.y + ((a.y - center.y) + (b.y - center.y)) * 0.28;
      const midZ = center.z + ((a.z - center.z) + (b.z - center.z)) * 0.28;
      const p = projectPoint(midX, midY, midZ, camera, width, height);
      if (p.visible) {
        out.push({
          id: `vsepr_ang_${selectedAngleHighlight.id}`,
          text: `${selectedAngleHighlight.actualDeg.toFixed(1)}°`,
          x: p.x,
          y: p.y,
          kind: 'measurement',
        });
      }
    }
  }

  if (intermolecularPlan && intermolecularPlan.supported) {
    intermolecularPlan.links.forEach((lnk, idx) => {
      const mx = (lnk.from[0] + lnk.to[0]) * 0.5;
      const my = (lnk.from[1] + lnk.to[1]) * 0.5 + 0.16;
      const mz = (lnk.from[2] + lnk.to[2]) * 0.5;
      const p = projectPoint(mx, my, mz, camera, width, height);
      if (p.visible) {
        out.push({
          id: `inter_lnk_${idx}`,
          text: lnk.label,
          x: p.x,
          y: p.y,
          kind: 'interaction',
        });
      }
    });
    intermolecularPlan.companionAtoms.forEach((ca, idx) => {
      if (!ca.chargeTag) return;
      const p = projectPoint(ca.position[0], ca.position[1] + 0.35, ca.position[2], camera, width, height);
      if (p.visible) {
        out.push({
          id: `inter_ion_${idx}`,
          text: ca.chargeTag,
          x: p.x,
          y: p.y,
          kind: 'interaction',
        });
      }
    });
  }

  return out;
}
