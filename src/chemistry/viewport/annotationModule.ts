import * as THREE from 'three';
import type { AtomRecord, MeasurementReadout, MolecularSceneAnnotation } from '../types';

export interface ProjectedLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  kind: 'atom-label' | 'annotation' | 'measurement';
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

  return out;
}
