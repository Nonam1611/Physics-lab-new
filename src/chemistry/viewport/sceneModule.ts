import * as THREE from 'three';
import type { BackgroundPreset, LightingPreset } from '../types';

export interface SceneEnvironmentState {
  background: BackgroundPreset;
  grid: boolean;
  axes: boolean;
  boundingBox: boolean;
}

export interface StudioSceneController {
  scene: THREE.Scene;
  modelGroup: THREE.Group;
  measureOverlayGroup: THREE.Group;
  intermolecularGroup: THREE.Group;
  applyEnvironment: (env: SceneEnvironmentState) => void;
  applyLighting: (preset: LightingPreset) => void;
  refreshBoundingBox: (visible: boolean) => void;
  dispose: () => void;
}

const BG_HEX: Record<BackgroundPreset, string> = {
  'dark-navy': '#070B14',
  'slate-deep': '#0F172A',
  'light-lab': '#F1F5F9',
};

export function createStudioScene(
  initialEnv: SceneEnvironmentState,
  initialLight: LightingPreset
): StudioSceneController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_HEX[initialEnv.background] || '#070B14');

  const modelGroup = new THREE.Group();
  modelGroup.name = 'MolecularModelGroup';
  scene.add(modelGroup);

  const measureOverlayGroup = new THREE.Group();
  measureOverlayGroup.name = 'MeasureOverlayGroup';
  scene.add(measureOverlayGroup);

  const intermolecularGroup = new THREE.Group();
  intermolecularGroup.name = 'IntermolecularGroup';
  scene.add(intermolecularGroup);

  const helpersGroup = new THREE.Group();
  helpersGroup.name = 'LabHelpersGroup';
  scene.add(helpersGroup);

  // Subtle coordinate grid + axes helpers
  let gridHelper: THREE.GridHelper | null = null;
  let lastGridBg: BackgroundPreset | null = null;
  let lastSceneBg: BackgroundPreset | null = null;
  const axesHelper = new THREE.AxesHelper(3.4);
  axesHelper.position.set(0, 0.002, 0);
  helpersGroup.add(axesHelper);

  let boxHelper: THREE.Box3Helper | null = null;
  const currentBox = new THREE.Box3();

  const rebuildGrid = (bg: BackgroundPreset, visible: boolean) => {
    if (gridHelper && lastGridBg === bg) {
      gridHelper.visible = visible;
      return;
    }

    if (gridHelper) {
      helpersGroup.remove(gridHelper);
      gridHelper.geometry.dispose();
      if (Array.isArray(gridHelper.material)) {
        gridHelper.material.forEach((m) => m.dispose());
      } else {
        gridHelper.material.dispose();
      }
      gridHelper = null;
    }

    lastGridBg = bg;
    const isLight = bg === 'light-lab';
    gridHelper = new THREE.GridHelper(
      24,
      24,
      isLight ? '#0891B2' : '#0E7490',
      isLight ? '#CBD5E1' : '#162238'
    );
    gridHelper.position.y = -2.2;
    gridHelper.visible = visible;
    const mat = gridHelper.material as THREE.Material;
    if (mat) {
      mat.transparent = true;
      mat.opacity = isLight ? 0.55 : 0.42;
    }
    helpersGroup.add(gridHelper);
  };

  // Studio 3-point + hemisphere scientific lighting rig
  const hemiLight = new THREE.HemisphereLight('#E0F2FE', '#0F172A', 0.85);
  const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.65);
  keyLight.position.set(6, 9, 7);
  keyLight.castShadow = false;

  const fillLight = new THREE.DirectionalLight('#67E8F9', 0.55);
  fillLight.position.set(-7, 2, -5);

  const rimLight = new THREE.DirectionalLight('#38BDF8', 0.45);
  rimLight.position.set(0, -6, -6);

  scene.add(hemiLight, keyLight, fillLight, rimLight);

  const refreshBoundingBox = (visible: boolean) => {
    if (!visible || modelGroup.children.length === 0) {
      if (boxHelper) boxHelper.visible = false;
      return;
    }
    currentBox.setFromObject(modelGroup);
    if (currentBox.isEmpty()) {
      if (boxHelper) boxHelper.visible = false;
      return;
    }
    currentBox.expandByScalar(0.18);
    if (boxHelper) {
      boxHelper.box.copy(currentBox);
      boxHelper.visible = true;
      return;
    }
    boxHelper = new THREE.Box3Helper(currentBox, new THREE.Color('#06B6D4'));
    helpersGroup.add(boxHelper);
  };

  const applyEnvironment = (env: SceneEnvironmentState) => {
    if (lastSceneBg !== env.background) {
      lastSceneBg = env.background;
      if (scene.background instanceof THREE.Color) {
        scene.background.set(BG_HEX[env.background] || '#070B14');
      } else {
        scene.background = new THREE.Color(BG_HEX[env.background] || '#070B14');
      }
    }
    rebuildGrid(env.background, env.grid);
    axesHelper.visible = env.axes;
    refreshBoundingBox(env.boundingBox);
  };

  const applyLighting = (preset: LightingPreset) => {
    if (preset === 'high-contrast') {
      hemiLight.intensity = 0.42;
      keyLight.intensity = 2.35;
      fillLight.intensity = 0.25;
      rimLight.intensity = 0.95;
    } else if (preset === 'soft-clinical') {
      hemiLight.intensity = 1.25;
      keyLight.intensity = 1.1;
      fillLight.intensity = 0.78;
      rimLight.intensity = 0.35;
    } else {
      // studio-lab
      hemiLight.intensity = 0.85;
      keyLight.intensity = 1.65;
      fillLight.intensity = 0.55;
      rimLight.intensity = 0.48;
    }
  };

  applyEnvironment(initialEnv);
  applyLighting(initialLight);

  return {
    scene,
    modelGroup,
    measureOverlayGroup,
    intermolecularGroup,
    applyEnvironment,
    applyLighting,
    refreshBoundingBox,
    dispose() {
      if (gridHelper) {
        gridHelper.geometry.dispose();
        if (Array.isArray(gridHelper.material)) {
          gridHelper.material.forEach((m) => m.dispose());
        } else {
          gridHelper.material.dispose();
        }
      }
      axesHelper.geometry.dispose();
      (axesHelper.material as THREE.Material).dispose();
      if (boxHelper) {
        boxHelper.geometry.dispose();
        (boxHelper.material as THREE.Material).dispose();
      }
      scene.clear();
    },
  };
}
