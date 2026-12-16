import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { getElementBySymbol } from '../../../chemistry/elements';
import {
  createCameraController,
  type CameraController,
} from '../../../chemistry/viewport/cameraModule';
import type {
  IonicSceneObject,
  LabBondEdge,
  LabMeasurementPoint,
  LabSceneObject,
  LabWorkspaceState,
  MolecularSceneObject,
  PhysicalSceneObject,
} from '../../../chemistry/interactionStudio/p2/types';
import {
  createStudioEnvironment,
  detectRendererSoftwareGl,
  disposeObject3DTree,
} from '../../../shared/threeUtils';
import type { LabWorkspaceAction } from '../../../chemistry/interactionStudio/p2/stateManager';

export interface LabViewport25DHandle {
  fitToScene: () => void;
  focusSelected: () => void;
  resetCamera25D: () => void;
  setPreset: (preset: 'tilt25d' | 'top' | 'front' | 'side') => void;
  toggleProjection: () => void;
  exportPng: () => void;
}

interface LabViewport25DProps {
  state: LabWorkspaceState;
  dispatch: React.Dispatch<LabWorkspaceAction>;
  onOpenQuickLabel?: (targetObjectId: string, targetAtomId?: number) => void;
  onOpenQuickObserve?: () => void;
}

interface ProjectedHudTag {
  id: string;
  x: number;
  y: number;
  text: string;
  tone: 'element' | 'charge' | 'link' | 'field' | 'measure' | 'custom' | 'macro';
}

type HitUserData =
  | { hitKind: 'atom'; objectId: string; atomId: number; worldPos: [number, number, number]; label: string }
  | { hitKind: 'bond'; objectId: string; bondId: string; label: string }
  | { hitKind: 'object'; objectId: string; worldPos: [number, number, number]; label: string }
  | { hitKind: 'link'; linkId: string; fromId: string; toId: string; label: string };

const _up = new THREE.Vector3(0, 1, 0);
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _sA = new THREE.Vector3();
const _sB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _perp = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _euler = new THREE.Euler();
const _posTmp = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _sclTmp = new THREE.Vector3();
const _cTmp = new THREE.Color();
const _hitPoint = new THREE.Vector3();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4);

function markCached<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T): T {
  item.userData.__cached = true;
  return item;
}

export const LabViewport25D = forwardRef<LabViewport25DHandle, LabViewport25DProps>(
  function LabViewport25D({ state, dispatch, onOpenQuickLabel, onOpenQuickObserve }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const stateRef = useRef(state);
    stateRef.current = state;
    const dispatchRef = useRef(dispatch);
    dispatchRef.current = dispatch;
    const labelCbRef = useRef(onOpenQuickLabel);
    labelCbRef.current = onOpenQuickLabel;
    const observeCbRef = useRef(onOpenQuickObserve);
    observeCbRef.current = onOpenQuickObserve;

    const [hudTags, setHudTags] = useState<ProjectedHudTag[]>([]);
    const [webglUnavailable, setWebglUnavailable] = useState(false);
    const [contextLost, setContextLost] = useState(false);

    const engineRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      cameraCtrl: CameraController;
      isSoftwareGl: boolean;
      labGroup: THREE.Group;
      macroGroup: THREE.Group;
      molecularGroup: THREE.Group;
      electronicGroup: THREE.Group;
      fieldGroup: THREE.Group;
      measureGroup: THREE.Group;
      gasBubbles: Array<{ x: number; y: number; z: number; baseX: number; baseZ: number; speed: number; scale: number }>;
      bubbleInst: THREE.InstancedMesh | null;
      requestRender: () => void;
      rebuildScene: () => void;
      projectOverlays: () => void;
      sharedGeos: THREE.BufferGeometry[];
      envDispose: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      fitToScene() {
        const eng = engineRef.current;
        if (!eng) return;
        eng.cameraCtrl.fitToObject(eng.molecularGroup.children.length ? eng.molecularGroup : eng.labGroup);
      },
      focusSelected() {
        const eng = engineRef.current;
        if (!eng) return;
        const selId = stateRef.current.interaction.selectedObjectId;
        if (!selId) {
          eng.cameraCtrl.fitToObject(eng.molecularGroup);
          return;
        }
        const target = eng.molecularGroup.getObjectByName(`obj_${selId}`);
        if (target) {
          eng.cameraCtrl.fitToObject(target);
        } else {
          eng.cameraCtrl.fitToObject(eng.molecularGroup);
        }
      },
      resetCamera25D() {
        const eng = engineRef.current;
        if (!eng) return;
        eng.cameraCtrl.restoreSnapshot({
          position: [6.8, 5.2, 8.2],
          target: [0, 0.25, 0],
          projection: stateRef.current.visual.camera.projection,
        });
        dispatchRef.current({
          type: 'UPDATE_CAMERA',
          camera: { position: [6.8, 5.2, 8.2], target: [0, 0.25, 0], activePreset: 'tilt25d' },
        });
      },
      setPreset(preset) {
        const eng = engineRef.current;
        if (!eng) return;
        if (preset === 'tilt25d') {
          eng.cameraCtrl.setPreset('iso', 3.4);
        } else {
          eng.cameraCtrl.setPreset(preset, 3.4);
        }
        dispatchRef.current({ type: 'UPDATE_CAMERA', camera: { activePreset: preset } });
      },
      toggleProjection() {
        const eng = engineRef.current;
        if (!eng) return;
        const nextMode =
          eng.cameraCtrl.getProjection() === 'perspective' ? 'orthographic' : 'perspective';
        eng.cameraCtrl.setProjection(nextMode);
        dispatchRef.current({ type: 'UPDATE_CAMERA', camera: { projection: nextMode } });
      },
      exportPng() {
        const eng = engineRef.current;
        if (!eng) return;
        eng.renderer.render(eng.scene, eng.cameraCtrl.getActiveCamera());
        const url = eng.renderer.domElement.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = url;
        link.download = `${stateRef.current.scientific.experimentId}_25d_view.png`;
        link.click();
      },
    }));

    // Initialize WebGL renderer, scene, Studio PBR environment, camera, and input listeners once
    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      const isSoftwareGl = detectRendererSoftwareGl(renderer);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(Math.max(mount.clientWidth, 320), Math.max(mount.clientHeight, 320), false);
      renderer.domElement.style.position = 'absolute';
      renderer.domElement.style.inset = '0';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.touchAction = 'none';
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#070B14');
      scene.fog = new THREE.FogExp2('#070B14', 0.018);

      const { envTarget, envTexture } = createStudioEnvironment(renderer, isSoftwareGl, 0.04);
      if (envTexture) scene.environment = envTexture;

      // Calibrated warm key + cool hemisphere + rim light
      const hemi = new THREE.HemisphereLight('#E0F2FE', '#0B1120', 0.9);
      const key = new THREE.DirectionalLight('#FFF7ED', 1.65);
      key.position.set(7, 10, 8);
      if (!isSoftwareGl) {
        key.castShadow = true;
        key.shadow.mapSize.set(512, 512);
        key.shadow.camera.left = -8;
        key.shadow.camera.right = 8;
        key.shadow.camera.top = 8;
        key.shadow.camera.bottom = -8;
        key.shadow.bias = -0.0005;
        key.shadow.normalBias = 0.02;
      }
      const rim = new THREE.DirectionalLight('#38BDF8', 0.65);
      rim.position.set(-7, 4, -7);
      scene.add(hemi, key, rim);

      const grid = new THREE.GridHelper(22, 22, '#0E7490', '#162238');
      grid.position.y = -1.63;
      const gridMat = grid.material as THREE.Material;
      gridMat.transparent = true;
      gridMat.opacity = 0.4;
      scene.add(grid);

      const labGroup = new THREE.Group();
      const macroGroup = new THREE.Group();
      const molecularGroup = new THREE.Group();
      const electronicGroup = new THREE.Group();
      const fieldGroup = new THREE.Group();
      const measureGroup = new THREE.Group();
      labGroup.add(macroGroup, molecularGroup, electronicGroup, fieldGroup, measureGroup);
      scene.add(labGroup);

      // Pooled unit geometries & materials (prevents repeated allocation leaks across slider ticks)
      const segs = isSoftwareGl ? 12 : 20;
      const sphereHi = markCached(new THREE.SphereGeometry(1, segs, segs));
      const sphereLo = markCached(new THREE.SphereGeometry(1, 10, 10));
      const cylHi = markCached(new THREE.CylinderGeometry(1, 1, 1, isSoftwareGl ? 10 : 14));
      const cylLo = markCached(new THREE.CylinderGeometry(1, 1, 1, 7));
      const coneGeo = markCached(new THREE.ConeGeometry(1, 1, 12));
      const ringGeo = markCached(new THREE.TorusGeometry(1, 0.045, 8, 36));
      const unitBoxGeo = markCached(new THREE.BoxGeometry(1, 1, 1));
      const sharedGeos = [sphereHi, sphereLo, cylHi, cylLo, coneGeo, ringGeo, unitBoxGeo];

      const matCache = new Map<string, THREE.Material>();
      const getCachedStandardMat = (opts: {
        color: string;
        roughness?: number;
        metalness?: number;
        wireframe?: boolean;
        transparent?: boolean;
        opacity?: number;
        emissive?: string;
        emissiveIntensity?: number;
        depthWrite?: boolean;
      }): THREE.MeshStandardMaterial => {
        const roughness = opts.roughness ?? 0.32;
        const metalness = opts.metalness ?? 0.08;
        const wireframe = opts.wireframe ?? false;
        const transparent = opts.transparent ?? false;
        const opacity = opts.opacity ?? 1;
        const emissive = opts.emissive ?? '#000000';
        const emissiveIntensity = opts.emissiveIntensity ?? 0;
        const depthWrite = opts.depthWrite ?? true;
        const keyStr = `std:${opts.color}:${roughness}:${metalness}:${wireframe ? 1 : 0}:${transparent ? 1 : 0}:${opacity}:${emissive}:${emissiveIntensity}:${depthWrite ? 1 : 0}`;
        let m = matCache.get(keyStr) as THREE.MeshStandardMaterial | undefined;
        if (!m) {
          m = markCached(
            new THREE.MeshStandardMaterial({
              color: opts.color,
              roughness,
              metalness,
              wireframe,
              transparent,
              opacity,
              emissive,
              emissiveIntensity,
              depthWrite,
            })
          );
          matCache.set(keyStr, m);
        }
        return m;
      };

      const getCachedBasicMat = (opts: {
        color: string;
        transparent?: boolean;
        opacity?: number;
      }): THREE.MeshBasicMaterial => {
        const transparent = opts.transparent ?? false;
        const opacity = opts.opacity ?? 1;
        const keyStr = `bas:${opts.color}:${transparent ? 1 : 0}:${opacity}`;
        let m = matCache.get(keyStr) as THREE.MeshBasicMaterial | undefined;
        if (!m) {
          m = markCached(
            new THREE.MeshBasicMaterial({
              color: opts.color,
              transparent,
              opacity,
            })
          );
          matCache.set(keyStr, m);
        }
        return m;
      };

      // Equipotential offscreen canvas & texture cache
      let potCanvas: HTMLCanvasElement | null = null;
      let potImg: ImageData | null = null;
      let potTex: THREE.CanvasTexture | null = null;
      let potLastSig = '';

      let disposed = false;
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let overlayDirty = true;
      let lastHudSig = '';
      let lastTickMs = performance.now();
      let lastOverlayProjMs = 0;
      const gasBubbles: Array<{ x: number; y: number; z: number; baseX: number; baseZ: number; speed: number; scale: number }> = [];
      let bubbleInst: THREE.InstancedMesh | null = null;

      const afterDraw = (cb: () => void) => {
        try {
          const gl = renderer.getContext() as WebGL2RenderingContext;
          if (typeof gl.fenceSync === 'function') {
            const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush();
            const poll = () => {
              if (disposed) return;
              const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
              if (status === gl.UNSIGNALED) {
                frameId = window.setTimeout(poll, 5);
              } else {
                if (sync) gl.deleteSync(sync);
                frameId = window.setTimeout(cb, 80);
              }
            };
            frameId = window.setTimeout(poll, 5);
            return;
          }
        } catch {
          // fallback if WebGL1 context
        }
        frameId = window.setTimeout(cb, 80);
      };

      const projectOverlays = () => {
        const eng = engineRef.current;
        if (!eng || !mount) return;
        const w = mount.clientWidth;
        const h = mount.clientHeight;
        if (w <= 0 || h <= 0) return;

        const st = stateRef.current;
        const cam = eng.cameraCtrl.getActiveCamera();
        cam.updateMatrixWorld();

        const nextTags: ProjectedHudTag[] = [];
        const pushProjected = (
          id: string,
          wx: number,
          wy: number,
          wz: number,
          text: string,
          tone: ProjectedHudTag['tone']
        ) => {
          _proj.set(wx, wy, wz).project(cam);
          if (_proj.z < -1 || _proj.z > 1 || _proj.x < -1.03 || _proj.x > 1.03 || _proj.y < -1.03 || _proj.y > 1.03) {
            return;
          }
          nextTags.push({
            id,
            x: (_proj.x * 0.5 + 0.5) * w,
            y: (-_proj.y * 0.5 + 0.5) * h,
            text,
            tone,
          });
        };

        const showElementTags =
          st.visual.layers.L5_ANNOTATIONS &&
          (st.visual.molecularDisplayMode === 'element-labels' ||
            st.visual.molecularDisplayMode === 'charge-visualization');

        // Object & atom annotations
        for (const id of st.scientific.objectOrder) {
          if (st.visual.hiddenObjectIds.includes(id)) continue;
          const obj = st.scientific.objects[id];
          if (!obj || !obj.visible) continue;
          if (obj.id === 'phys_bench_surface') continue;

          if (st.visual.layers.L2_MOLECULAR && obj.kind === 'molecular') {
            if (st.visual.layers.L5_ANNOTATIONS) {
              pushProjected(
                `obj_lbl_${obj.id}`,
                obj.position[0],
                obj.position[1] + 1.15,
                obj.position[2],
                obj.formula,
                'element'
              );
            }
            if (showElementTags || st.interaction.selectedAtomKey?.objectId === obj.id) {
              const molObj = obj as MolecularSceneObject;
              _euler.set(molObj.rotationEuler[0], molObj.rotationEuler[1], molObj.rotationEuler[2]);
              for (const atom of molObj.atoms) {
                if (!st.visual.showHydrogens && atom.element === 'H') continue;
                const showThisAtom =
                  showElementTags ||
                  (st.interaction.selectedAtomKey?.objectId === obj.id &&
                    st.interaction.selectedAtomKey?.atomId === atom.id);
                if (!showThisAtom) continue;

                _pA
                  .set(atom.localPosition[0], atom.localPosition[1], atom.localPosition[2])
                  .applyEuler(_euler)
                  .multiplyScalar(molObj.scale);
                _pA.x += molObj.position[0];
                _pA.y += molObj.position[1];
                _pA.z += molObj.position[2];

                const chargeText =
                  st.visual.molecularDisplayMode === 'charge-visualization' && atom.partialCharge !== null && atom.partialCharge !== undefined
                    ? `${atom.element} (${atom.partialCharge >= 0 ? 'δ+' : 'δ−'}${Math.abs(atom.partialCharge).toFixed(2)})`
                    : `${atom.element}${atom.id + 1}`;
                pushProjected(`atom_${obj.id}_${atom.id}`, _pA.x, _pA.y + 0.34, _pA.z, chargeText, 'element');
              }
            }
          }

          if (obj.kind === 'ionic' && (st.visual.layers.L2_MOLECULAR || st.visual.layers.L3_ELECTRONIC) && st.visual.layers.L5_ANNOTATIONS) {
            const ion = obj as IonicSceneObject;
            pushProjected(`ion_${ion.id}`, ion.position[0], ion.position[1] + 0.85, ion.position[2], ion.formula, 'charge');
          }

          if (obj.kind === 'physical' && st.visual.layers.L5_ANNOTATIONS) {
            const phys = obj as PhysicalSceneObject;
            if (phys.physicalShape === 'charged_sphere' && phys.chargeCoulombs !== undefined) {
              const microC = phys.chargeCoulombs * 1e6;
              pushProjected(
                `phys_${phys.id}`,
                phys.position[0],
                phys.position[1] + 0.72,
                phys.position[2],
                `${phys.id === 'phys_charge_1' ? 'q₁' : 'q₂'} = ${microC >= 0 ? '+' : ''}${microC.toFixed(1)} μC`,
                'charge'
              );
            } else if (phys.physicalShape === 'observation_marker') {
              pushProjected(`marker_${phys.id}`, phys.position[0], phys.position[1] + 0.58, phys.position[2], phys.name, 'custom');
            }
          }
        }

        // Interaction link badges
        if (st.visual.layers.L5_ANNOTATIONS) {
          for (const lnk of st.scientific.interactionLinks) {
            const a = st.scientific.objects[lnk.fromObjectId];
            const b = st.scientific.objects[lnk.toObjectId];
            if (!a || !b) continue;
            pushProjected(
              `lnk_${lnk.id}`,
              (a.position[0] + b.position[0]) * 0.5,
              (a.position[1] + b.position[1]) * 0.5 + 0.52,
              (a.position[2] + b.position[2]) * 0.5,
              lnk.distanceLabel ? `${lnk.label}` : lnk.label,
              'link'
            );
          }

          // Field vector readouts (Layer 4)
          if (st.visual.layers.L4_FIELD && st.scientific.fieldOverlay.available) {
            for (const vec of st.scientific.fieldOverlay.vectors) {
              if (!vec.label.trim()) continue;
              pushProjected(
                `fld_${vec.id}`,
                vec.origin[0] + vec.direction[0] * vec.magnitudeScaled,
                vec.origin[1] + vec.direction[1] * vec.magnitudeScaled + 0.3,
                vec.origin[2] + vec.direction[2] * vec.magnitudeScaled,
                vec.label,
                'field'
              );
            }
          }

          // P3 Distance / Geometric Indicator badges
          if (st.scientific.p3SceneOverlay?.distanceIndicators) {
            st.scientific.p3SceneOverlay.distanceIndicators.forEach((ind, idx) => {
              pushProjected(
                `p3_ind_${idx}`,
                (ind.from[0] + ind.to[0]) * 0.5,
                (ind.from[1] + ind.to[1]) * 0.5 + 0.72,
                (ind.from[2] + ind.to[2]) * 0.5,
                ind.label,
                'field'
              );
            });
          }

          // Measurement readout
          if (st.interaction.measuredReadout) {
            const pts = st.interaction.measuredReadout.points;
            if (pts.length >= 2) {
              const anchor =
                st.interaction.measuredReadout.kind === 'angle'
                  ? pts[1]
                  : [
                      (pts[0][0] + pts[1][0]) * 0.5,
                      (pts[0][1] + pts[1][1]) * 0.5 + 0.35,
                      (pts[0][2] + pts[1][2]) * 0.5,
                    ];
              pushProjected(
                'measure_tag',
                anchor[0],
                anchor[1],
                anchor[2],
                `${st.interaction.measuredReadout.value} ${st.interaction.measuredReadout.unit}`,
                'measure'
              );
            }
          }

          // Custom user labels
          for (const cl of st.visual.customLabels) {
            const obj = st.scientific.objects[cl.targetObjectId];
            if (!obj || st.visual.hiddenObjectIds.includes(obj.id)) continue;
            let wx = obj.position[0];
            let wy = obj.position[1] + 0.75;
            let wz = obj.position[2];
            if (cl.targetAtomId !== undefined && obj.kind === 'molecular') {
              const atom = obj.atoms.find((a) => a.id === cl.targetAtomId);
              if (atom) {
                _euler.set(obj.rotationEuler[0], obj.rotationEuler[1], obj.rotationEuler[2]);
                _posTmp
                  .set(atom.localPosition[0], atom.localPosition[1], atom.localPosition[2])
                  .applyEuler(_euler);
                wx = _posTmp.x + obj.position[0];
                wy = _posTmp.y + obj.position[1] + 0.48;
                wz = _posTmp.z + obj.position[2];
              }
            }
            pushProjected(`cl_${cl.id}`, wx, wy, wz, cl.text, 'custom');
          }
        }

        let sig = '';
        for (let i = 0; i < nextTags.length; i++) {
          const t = nextTags[i];
          sig += `${t.id}:${Math.round(t.x)},${Math.round(t.y)}:${t.text}|`;
        }
        if (sig !== lastHudSig) {
          lastHudSig = sig;
          setHudTags(nextTags);
        }
      };

      const renderFrame = (nowMs: number) => {
        frameId = 0;
        if (disposed || document.hidden) {
          renderBusy = false;
          return;
        }

        const dt = Math.min(0.1, Math.max(0.001, (nowMs - lastTickMs) / 1000));
        lastTickMs = nowMs;

        const st = stateRef.current;
        if (st.timeline.playbackStatus === 'playing') {
          dispatchRef.current({ type: 'TICK_TIMELINE', dtSeconds: dt });
        }

        // Subtle gas bubble rise animation via single InstancedMesh
        if (st.visual.layers.L1_MACROSCOPIC && bubbleInst && gasBubbles.length > 0) {
          for (let i = 0; i < gasBubbles.length; i++) {
            const b = gasBubbles[i];
            b.y += dt * b.speed;
            if (b.y > 0.75) {
              b.y = -1.25;
              b.x = b.baseX;
              b.z = b.baseZ;
            }
            _posTmp.set(b.x, b.y, b.z);
            _sclTmp.setScalar(b.scale);
            _quat.identity();
            _m4.compose(_posTmp, _quat, _sclTmp);
            bubbleInst.setMatrixAt(i, _m4);
          }
          bubbleInst.instanceMatrix.needsUpdate = true;
        }

        const camMoving = engineRef.current?.cameraCtrl.step(dt) ?? false;
        const activeCam = engineRef.current?.cameraCtrl.getActiveCamera();
        if (activeCam) {
          renderer.render(scene, activeCam);
        }

        if (camMoving) {
          overlayDirty = true;
          if (nowMs - lastOverlayProjMs > 45) {
            lastOverlayProjMs = nowMs;
            projectOverlays();
          }
        } else if (overlayDirty) {
          overlayDirty = false;
          lastOverlayProjMs = nowMs;
          projectOverlays();
        }

        const shouldContinue =
          camMoving ||
          st.timeline.playbackStatus === 'playing' ||
          (st.visual.layers.L1_MACROSCOPIC && gasBubbles.length > 0);

        const done = () => {
          renderBusy = false;
          if ((renderDirty || shouldContinue) && !document.hidden) {
            renderDirty = false;
            scheduleFrame();
          }
        };

        if (isSoftwareGl) {
          if (shouldContinue || renderDirty) {
            afterDraw(done);
          } else {
            renderBusy = false;
          }
        } else {
          done();
        }
      };

      const scheduleFrame = () => {
        if (disposed || frameId !== 0 || document.hidden) return;
        frameId = window.requestAnimationFrame(renderFrame);
      };

      const requestRender = () => {
        if (disposed || document.hidden) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        scheduleFrame();
      };

      const cameraCtrl = createCameraController(
        renderer.domElement,
        mount.clientWidth,
        mount.clientHeight,
        {
          position: stateRef.current.visual.camera.position,
          target: stateRef.current.visual.camera.target,
          projection: stateRef.current.visual.camera.projection,
        },
        requestRender
      );

      const rebuildScene = () => {
        const st = stateRef.current;
        const lowComplex = st.visual.reducedComplexity || isSoftwareGl;
        const atomGeo = lowComplex ? sphereLo : sphereHi;
        const bondGeo = lowComplex ? cylLo : cylHi;

        disposeObject3DTree(macroGroup);
        disposeObject3DTree(molecularGroup);
        disposeObject3DTree(electronicGroup);
        disposeObject3DTree(fieldGroup);
        disposeObject3DTree(measureGroup);
        macroGroup.clear();
        molecularGroup.clear();
        electronicGroup.clear();
        fieldGroup.clear();
        measureGroup.clear();
        gasBubbles.length = 0;
        bubbleInst = null;
        if (engineRef.current) {
          engineRef.current.bubbleInst = null;
        }
        overlayDirty = true;

        // 1. Bench substrate (always drawn unless hidden)
        const bench = st.scientific.objects['phys_bench_surface'] as PhysicalSceneObject | undefined;
        if (bench && !st.visual.hiddenObjectIds.includes(bench.id)) {
          const benchMat = getCachedStandardMat({
            color: '#0D172B',
            roughness: 0.78,
            metalness: 0.22,
          });
          const benchMesh = new THREE.Mesh(unitBoxGeo, benchMat);
          benchMesh.scale.set(bench.dimensions[0], bench.dimensions[1], bench.dimensions[2]);
          benchMesh.position.set(...bench.position);
          benchMesh.receiveShadow = !isSoftwareGl;
          macroGroup.add(benchMesh);
        }

        // 2. LAYER 1: Macroscopic View (Vessel, solution tint, precipitate, gas bubbles)
        if (st.visual.layers.L1_MACROSCOPIC && st.scientific.macroscopicState.vesselVisible) {
          const macro = st.scientific.macroscopicState;
          const glassMat = isSoftwareGl
            ? getCachedStandardMat({
                color: '#BAE6FD',
                transparent: true,
                opacity: 0.24,
                roughness: 0.2,
                metalness: 0.1,
                depthWrite: false,
              })
            : new THREE.MeshPhysicalMaterial({
                color: '#E0F2FE',
                transparent: true,
                opacity: 0.28,
                roughness: 0.12,
                metalness: 0.05,
                transmission: 0.55,
                ior: 1.48,
                depthWrite: false,
              });
          const vesselMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 2.8, 32, 1, true), glassMat);
          vesselMesh.position.set(0, -0.05, 0);
          vesselMesh.renderOrder = 4;
          macroGroup.add(vesselMesh);

          const liquidMat = getCachedStandardMat({
            color: macro.solutionColorHex,
            transparent: true,
            opacity: macro.solutionOpacity,
            roughness: 0.25,
            metalness: 0.05,
            depthWrite: false,
          });
          const liquidMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.28, 3.28, 2.25, 28), liquidMat);
          liquidMesh.position.set(0, -0.32, 0);
          liquidMesh.renderOrder = 3;
          macroGroup.add(liquidMesh);

          if (macro.precipitateVisible && macro.precipitateFraction > 0.02) {
            const count = lowComplex ? 14 : 26;
            const precipMat = getCachedStandardMat({
              color: macro.precipitateColorHex,
              roughness: 0.85,
              metalness: 0.05,
            });
            const precipInst = new THREE.InstancedMesh(atomGeo, precipMat, count);
            _quat.identity();
            for (let i = 0; i < count; i++) {
              const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.4;
              const rad = ((i * 37) % 100) / 100 * 2.2;
              const s = (0.12 + ((i * 19) % 10) * 0.015) * (0.4 + macro.precipitateFraction * 0.8);
              _posTmp.set(Math.cos(ang) * rad, -1.38 + (i % 3) * 0.06, Math.sin(ang) * rad);
              _sclTmp.setScalar(s);
              _m4.compose(_posTmp, _quat, _sclTmp);
              precipInst.setMatrixAt(i, _m4);
            }
            precipInst.instanceMatrix.needsUpdate = true;
            precipInst.computeBoundingSphere();
            macroGroup.add(precipInst);
          }

          if (macro.gasBubblesVisible) {
            const bubbleMat = getCachedStandardMat({
              color: '#E0F2FE',
              transparent: true,
              opacity: 0.55,
              roughness: 0.1,
              metalness: 0.05,
            });
            const bCount = lowComplex ? 6 : 12;
            const inst = new THREE.InstancedMesh(atomGeo, bubbleMat, bCount);
            _quat.identity();
            for (let i = 0; i < bCount; i++) {
              const bx = Math.cos(i * 1.4) * (0.5 + (i % 4) * 0.45);
              const by = -1.2 + (i / bCount) * 1.8;
              const bz = Math.sin(i * 1.9) * (0.5 + (i % 3) * 0.45);
              const scl = 0.08 + (i % 3) * 0.03;
              gasBubbles.push({
                x: bx,
                y: by,
                z: bz,
                baseX: bx,
                baseZ: bz,
                speed: 0.45 + (i % 3) * 0.2,
                scale: scl,
              });
              _posTmp.set(bx, by, bz);
              _sclTmp.setScalar(scl);
              _m4.compose(_posTmp, _quat, _sclTmp);
              inst.setMatrixAt(i, _m4);
            }
            inst.instanceMatrix.needsUpdate = true;
            inst.computeBoundingSphere();
            bubbleInst = inst;
            if (engineRef.current) engineRef.current.bubbleInst = inst;
            macroGroup.add(inst);
          }
        }

        // Helper for cylinder connection between two vectors
        const addCylinderSegment = (
          parent: THREE.Group,
          p1: THREE.Vector3,
          p2: THREE.Vector3,
          radius: number,
          material: THREE.Material,
          hitData?: HitUserData
        ) => {
          _dir.subVectors(p2, p1);
          const len = _dir.length();
          if (len < 1e-4) return;
          _mid.addVectors(p1, p2).multiplyScalar(0.5);
          _dir.multiplyScalar(1 / len);
          _quat.setFromUnitVectors(_up, _dir);
          const mesh = new THREE.Mesh(bondGeo, material);
          mesh.position.copy(_mid);
          mesh.quaternion.copy(_quat);
          mesh.scale.set(radius, len, radius);
          if (hitData) {
            mesh.layers.enable(1);
            mesh.userData = hitData;
          }
          parent.add(mesh);
        };

        const addWireframeOrSolidMode = st.visual.molecularDisplayMode;

        // 3. LAYER 2: Molecular, Atomic, Ionic & Physical Objects
        for (const objId of st.scientific.objectOrder) {
          if (objId === 'phys_bench_surface') continue;
          if (st.visual.hiddenObjectIds.includes(objId)) continue;
          const obj = st.scientific.objects[objId];
          if (!obj || !obj.visible) continue;

          const isSelected = st.interaction.selectedObjectId === obj.id || st.interaction.selectedGroupIds.includes(obj.id);
          const isHighlighted = st.visual.highlightedObjectIds.includes(obj.id);
          const anyHighlighted = st.visual.highlightedObjectIds.length > 0;
          const dimmed = anyHighlighted && !isHighlighted && !isSelected;

          const objGroup = new THREE.Group();
          objGroup.name = `obj_${obj.id}`;
          objGroup.position.set(...obj.position);
          objGroup.rotation.set(...obj.rotationEuler);
          objGroup.scale.setScalar(obj.scale);

          if (obj.kind === 'molecular' && st.visual.layers.L2_MOLECULAR) {
            const mol = obj as MolecularSceneObject;
            const atomMap = new Map(mol.atoms.map((a) => [a.id, a]));

            // Render atoms
            for (const atom of mol.atoms) {
              if (!st.visual.showHydrogens && atom.element === 'H') continue;
              const el = getElementBySymbol(atom.element);
              const isAtomSelected =
                st.interaction.selectedAtomKey?.objectId === mol.id &&
                st.interaction.selectedAtomKey?.atomId === atom.id;

              const radius =
                addWireframeOrSolidMode === 'space-filling'
                  ? el.vdwRadius * 0.72
                  : addWireframeOrSolidMode === 'stick'
                    ? 0.14
                    : addWireframeOrSolidMode === 'wireframe'
                      ? 0.08
                      : Math.max(0.18, el.covalentRadius * 0.36);

              const mat = getCachedStandardMat({
                color: el.cpkColor,
                roughness: 0.32,
                metalness: 0.08,
                wireframe: addWireframeOrSolidMode === 'wireframe',
                transparent: dimmed,
                opacity: dimmed ? 0.3 : 1,
                emissive: isAtomSelected ? '#06B6D4' : isHighlighted ? '#F59E0B' : '#000000',
                emissiveIntensity: isAtomSelected ? 0.55 : isHighlighted ? 0.35 : 0,
              });

              const mesh = new THREE.Mesh(atomGeo, mat);
              mesh.position.set(...atom.localPosition);
              mesh.scale.setScalar(radius);
              mesh.castShadow = !isSoftwareGl;
              mesh.layers.enable(1);
              const worldApprox: [number, number, number] = [
                mol.position[0] + atom.localPosition[0],
                mol.position[1] + atom.localPosition[1],
                mol.position[2] + atom.localPosition[2],
              ];
              mesh.userData = {
                hitKind: 'atom',
                objectId: mol.id,
                atomId: atom.id,
                worldPos: worldApprox,
                label: `${mol.name} · ${atom.label}`,
              } satisfies HitUserData;
              objGroup.add(mesh);

              // Layer 3 Electronic polarity halo for verified partial charges
              if (
                st.visual.layers.L3_ELECTRONIC &&
                atom.partialCharge !== null &&
                atom.partialCharge !== undefined
              ) {
                const polColor = atom.partialCharge < 0 ? '#EF4444' : '#38BDF8';
                const polRing = new THREE.Mesh(
                  ringGeo,
                  getCachedBasicMat({
                    color: polColor,
                    transparent: true,
                    opacity: 0.6,
                  })
                );
                polRing.position.set(...atom.localPosition);
                polRing.scale.setScalar(radius * 1.42);
                polRing.rotation.x = Math.PI / 2;
                objGroup.add(polRing);
              }
            }

            // Render covalent bonds
            for (const bond of mol.bonds) {
              const a = atomMap.get(bond.atomA);
              const b = atomMap.get(bond.atomB);
              if (!a || !b) continue;
              if (!st.visual.showHydrogens && (a.element === 'H' || b.element === 'H')) continue;

              const isBondSel = st.interaction.selectedBondId === bond.id;
              const bondColor = isBondSel
                ? '#06B6D4'
                : bond.modelProvidedChange
                  ? '#F59E0B'
                  : '#94A3B8';
              const bondMat = getCachedStandardMat({
                color: bondColor,
                roughness: 0.4,
                metalness: 0.15,
                wireframe: addWireframeOrSolidMode === 'wireframe',
                transparent: dimmed,
                opacity: dimmed ? 0.25 : 1,
                emissive: isBondSel ? '#0891B2' : '#000000',
                emissiveIntensity: isBondSel ? 0.5 : 0,
              });

              _pA.set(...a.localPosition);
              _pB.set(...b.localPosition);
              const bondRadius = addWireframeOrSolidMode === 'wireframe' ? 0.03 : 0.065;
              const hitData: HitUserData = {
                hitKind: 'bond',
                objectId: mol.id,
                bondId: bond.id,
                label: `${mol.formula} Bond (${a.label}–${b.label}, order ${bond.order})`,
              };

              if (bond.order === 1) {
                addCylinderSegment(objGroup, _pA, _pB, bondRadius, bondMat, hitData);
              } else {
                _dir.subVectors(_pB, _pA).normalize();
                _perp.set(-_dir.z, 0, _dir.x);
                if (_perp.lengthSq() < 1e-4) _perp.set(0, 1, 0);
                _perp.normalize();
                const offsets = bond.order === 2 ? [-0.075, 0.075] : [-0.1, 0, 0.1];
                for (const off of offsets) {
                  _sA.copy(_pA).addScaledVector(_perp, off);
                  _sB.copy(_pB).addScaledVector(_perp, off);
                  addCylinderSegment(objGroup, _sA, _sB, bondRadius * 0.72, bondMat, hitData);
                }
              }
            }

            // Dipole visual marker in Layer 3 when available
            if (st.visual.layers.L3_ELECTRONIC && mol.dipoleAvailable && mol.dipoleVector) {
              const dDir = _dir.set(...mol.dipoleVector).normalize().clone();
              const arrow = new THREE.ArrowHelper(dDir, new THREE.Vector3(0, 0.45, 0), 0.95, 0x38bdf8, 0.24, 0.14);
              objGroup.add(arrow);
            }
          } else if (obj.kind === 'ionic' && st.visual.layers.L2_MOLECULAR) {
            const ion = obj as IonicSceneObject;
            const el = getElementBySymbol(ion.element);
            const mat = getCachedStandardMat({
              color: el.cpkColor,
              roughness: 0.28,
              metalness: 0.35,
              transparent: dimmed,
              opacity: dimmed ? 0.3 : 1,
              emissive: isSelected ? '#06B6D4' : isHighlighted ? '#F59E0B' : '#000000',
              emissiveIntensity: isSelected ? 0.5 : isHighlighted ? 0.35 : 0,
            });
            const ionMesh = new THREE.Mesh(atomGeo, mat);
            ionMesh.scale.setScalar(ion.radiusVis);
            ionMesh.layers.enable(1);
            ionMesh.userData = {
              hitKind: 'object',
              objectId: ion.id,
              worldPos: ion.position,
              label: ion.name,
            } satisfies HitUserData;
            objGroup.add(ionMesh);

            if (ion.showHydrationShell || st.visual.layers.L3_ELECTRONIC) {
              const ringColor = ion.charge >= 0 ? '#38BDF8' : '#F59E0B';
              const shellMat = getCachedBasicMat({
                color: ringColor,
                transparent: true,
                opacity: ion.showHydrationShell ? 0.55 : 0.25,
              });
              const rMesh = new THREE.Mesh(ringGeo, shellMat);
              rMesh.scale.setScalar(ion.radiusVis * 1.85);
              rMesh.rotation.x = Math.PI / 2;
              objGroup.add(rMesh);
            }
          } else if (obj.kind === 'atomic' && st.visual.layers.L2_MOLECULAR) {
            const el = getElementBySymbol(obj.element);
            const mat = getCachedStandardMat({
              color: el.cpkColor,
              roughness: 0.32,
              metalness: 0.18,
              emissive: isSelected ? '#06B6D4' : '#000000',
              emissiveIntensity: isSelected ? 0.45 : 0,
            });
            const m = new THREE.Mesh(atomGeo, mat);
            m.scale.setScalar(obj.radiusVis);
            m.layers.enable(1);
            m.userData = {
              hitKind: 'object',
              objectId: obj.id,
              worldPos: obj.position,
              label: obj.name,
            } satisfies HitUserData;
            objGroup.add(m);
          } else if (obj.kind === 'physical') {
            const phys = obj as PhysicalSceneObject;
            const mat = getCachedStandardMat({
              color: phys.colorHex,
              roughness: 0.3,
              metalness: phys.physicalShape === 'charged_sphere' ? 0.45 : 0.15,
              transparent: dimmed,
              opacity: dimmed ? 0.35 : 1,
              emissive: isSelected ? '#06B6D4' : isHighlighted ? '#F59E0B' : '#000000',
              emissiveIntensity: isSelected ? 0.45 : isHighlighted ? 0.35 : 0,
            });
            const m =
              phys.physicalShape === 'observation_marker'
                ? new THREE.Mesh(coneGeo, mat)
                : new THREE.Mesh(atomGeo, mat);
            m.scale.set(phys.dimensions[0], phys.dimensions[1], phys.dimensions[2]);
            m.castShadow = !isSoftwareGl;
            m.layers.enable(1);
            m.userData = {
              hitKind: 'object',
              objectId: phys.id,
              worldPos: phys.position,
              label: phys.name,
            } satisfies HitUserData;
            objGroup.add(m);
          }

          if (isSelected) {
            const selRing = new THREE.Mesh(
              ringGeo,
              getCachedBasicMat({ color: '#06B6D4', transparent: true, opacity: 0.85 })
            );
            selRing.rotation.x = Math.PI / 2;
            selRing.position.y = -0.35;
            selRing.scale.setScalar(obj.kind === 'molecular' ? 1.45 : 0.82);
            objGroup.add(selRing);
          }

          molecularGroup.add(objGroup);
        }

        // 4. Interaction Links (Hydrogen bond, Ion-dipole, Electrostatic)
        if (st.visual.layers.L2_MOLECULAR || st.visual.layers.L4_FIELD) {
          for (const lnk of st.scientific.interactionLinks) {
            const fromObj = st.scientific.objects[lnk.fromObjectId];
            const toObj = st.scientific.objects[lnk.toObjectId];
            if (!fromObj || !toObj || !fromObj.visible || !toObj.visible) continue;
            if (st.visual.hiddenObjectIds.includes(fromObj.id) || st.visual.hiddenObjectIds.includes(toObj.id)) continue;

            _pA.set(...fromObj.position);
            _pB.set(...toObj.position);
            if (lnk.fromAtomId !== undefined && fromObj.kind === 'molecular') {
              const a = fromObj.atoms.find((x) => x.id === lnk.fromAtomId);
              if (a) {
                _pA
                  .set(...a.localPosition)
                  .applyEuler(new THREE.Euler(...fromObj.rotationEuler))
                  .add(new THREE.Vector3(...fromObj.position));
              }
            }
            if (lnk.toAtomId !== undefined && toObj.kind === 'molecular') {
              const a = toObj.atoms.find((x) => x.id === lnk.toAtomId);
              if (a) {
                _pB
                  .set(...a.localPosition)
                  .applyEuler(new THREE.Euler(...toObj.rotationEuler))
                  .add(new THREE.Vector3(...toObj.position));
              }
            }

            const lineGeo = new THREE.BufferGeometry().setFromPoints([_pA.clone(), _pB.clone()]);
            const lineMat = new THREE.LineDashedMaterial({
              color: lnk.colorHex,
              dashSize: 0.2,
              gapSize: 0.12,
              linewidth: 2,
            });
            const line = new THREE.Line(lineGeo, lineMat);
            line.computeLineDistances();
            line.layers.enable(1);
            line.userData = {
              hitKind: 'link',
              linkId: lnk.id,
              fromId: lnk.fromObjectId,
              toId: lnk.toObjectId,
              label: lnk.label,
            } satisfies HitUserData;
            molecularGroup.add(line);
          }
        }

        // 5. LAYER 4: Analytical Force / Electric Field Vectors
        if (st.visual.layers.L4_FIELD && st.scientific.fieldOverlay.available) {
          for (const vec of st.scientific.fieldOverlay.vectors) {
            const dir = new THREE.Vector3(...vec.direction).normalize();
            const origin = new THREE.Vector3(...vec.origin);
            const arrow = new THREE.ArrowHelper(
              dir,
              origin,
              vec.magnitudeScaled,
              new THREE.Color(vec.colorHex).getHex(),
              0.28,
              0.16
            );
            fieldGroup.add(arrow);
          }
        }

        // 5B. P3 Physical Interaction Overlays (Equipotential contours, Particle ensembles, Thermal bar, Langmuir lattice)
        const p3Ov = st.scientific.p3SceneOverlay;
        if (p3Ov) {
          if (p3Ov.potentialPlane && st.visual.layers.L4_FIELD) {
            const pp = p3Ov.potentialPlane;
            const texW = 140;
            const texH = 140;
            if (!potCanvas) {
              potCanvas = document.createElement('canvas');
              potCanvas.width = texW;
              potCanvas.height = texH;
            }
            const ctx2d = potCanvas.getContext('2d');
            if (ctx2d) {
              const vals = pp.values;
              const vLen = vals.length;
              const sig = `${pp.cols}x${pp.rows}:${pp.maxAbsValue.toFixed(2)}:${vLen}:${vals[0]?.toFixed(2) ?? 0}:${vals[Math.floor(vLen * 0.5)]?.toFixed(2) ?? 0}:${vals[vLen - 1]?.toFixed(2) ?? 0}`;
              if (!potTex || sig !== potLastSig) {
                potLastSig = sig;
                if (!potImg) potImg = ctx2d.createImageData(texW, texH);
                const imgData = potImg.data;
                const cap = Math.max(1, pp.maxAbsValue * 0.42);
                for (let py = 0; py < texH; py++) {
                  const gy = Math.min(pp.rows - 1, Math.floor((py / texH) * pp.rows));
                  const rowOff = gy * pp.cols;
                  for (let px = 0; px < texW; px++) {
                    const gx = Math.min(pp.cols - 1, Math.floor((px / texW) * pp.cols));
                    const val = vals[rowOff + gx] ?? 0;
                    const norm = Math.max(-1, Math.min(1, val / cap));
                    const contourBand = Math.abs((norm * 7) % 1);
                    const onContour = contourBand < 0.08 || contourBand > 0.92;
                    let rC = 14;
                    let gC = 22;
                    let bC = 42;
                    if (norm > 0) {
                      rC = Math.round(14 + norm * 42);
                      gC = Math.round(36 + norm * 165);
                      bC = Math.round(68 + norm * 182);
                    } else {
                      const aN = -norm;
                      rC = Math.round(20 + aN * 225);
                      gC = Math.round(28 + aN * 125);
                      bC = Math.round(52 - aN * 20);
                    }
                    if (onContour) {
                      rC = Math.min(255, rC + 45);
                      gC = Math.min(255, gC + 45);
                      bC = Math.min(255, bC + 45);
                    }
                    const off = (py * texW + px) * 4;
                    imgData[off] = rC;
                    imgData[off + 1] = gC;
                    imgData[off + 2] = bC;
                    imgData[off + 3] = 200;
                  }
                }
                ctx2d.putImageData(potImg, 0, 0);
                if (!potTex) {
                  potTex = markCached(new THREE.CanvasTexture(potCanvas));
                  potTex.colorSpace = THREE.SRGBColorSpace;
                }
                potTex.needsUpdate = true;
              }

              const planeGeo = new THREE.PlaneGeometry(pp.sizeX, pp.sizeZ);
              const planeMat = new THREE.MeshBasicMaterial({
                map: potTex,
                transparent: true,
                opacity: 0.78,
                side: THREE.DoubleSide,
                depthWrite: false,
              });
              const planeMesh = new THREE.Mesh(planeGeo, planeMat);
              planeMesh.rotation.x = -Math.PI / 2;
              planeMesh.position.set(0, pp.yLevel, 0);
              fieldGroup.add(planeMesh);
            }
          }

          if (p3Ov.particleCloud) {
            const pc = p3Ov.particleCloud;
            const [hx, hy, hz] = pc.boxHalfExtent;
            const boxGeo = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2);
            const edges = new THREE.EdgesGeometry(boxGeo);
            boxGeo.dispose();
            const edgeMat = new THREE.LineBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.48 });
            const wireBox = new THREE.LineSegments(edges, edgeMat);
            wireBox.position.set(0, 0.25, 0);
            macroGroup.add(wireBox);

            const nP = pc.positions.length;
            if (nP > 0) {
              const partMat = new THREE.MeshStandardMaterial({
                color: '#FFFFFF',
                roughness: 0.28,
                metalness: 0.15,
              });
              const inst = new THREE.InstancedMesh(atomGeo, partMat, nP);
              const dummyMat = new THREE.Matrix4();
              const dummyQuat = new THREE.Quaternion();
              const dummyPos = new THREE.Vector3();
              const dummyScale = new THREE.Vector3(0.095, 0.095, 0.095);
              const cTmp = new THREE.Color();
              const cSlow = new THREE.Color('#38BDF8');
              const cMid = new THREE.Color('#22D3EE');
              const cFast = new THREE.Color('#F59E0B');

              for (let i = 0; i < nP; i++) {
                const pos = pc.positions[i];
                dummyPos.set(pos[0], pos[1], pos[2]);
                dummyMat.compose(dummyPos, dummyQuat, dummyScale);
                inst.setMatrixAt(i, dummyMat);
                const sN = Math.max(0, Math.min(1, pc.speedsNormalized[i] ?? 0.5));
                if (sN < 0.5) {
                  cTmp.copy(cSlow).lerp(cMid, sN * 2);
                } else {
                  cTmp.copy(cMid).lerp(cFast, (sN - 0.5) * 2);
                }
                inst.setColorAt(i, cTmp);
              }
              inst.instanceMatrix.needsUpdate = true;
              if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
              inst.computeBoundingSphere();
              macroGroup.add(inst);
            }

            if (pc.trails && pc.trails.length > 0) {
              const trailColors = ['#22D3EE', '#F59E0B', '#34D399', '#A78BFA'];
              pc.trails.forEach((tr, ti) => {
                if (tr.length < 2) return;
                const pts = tr.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
                const tGeo = new THREE.BufferGeometry().setFromPoints(pts);
                const tMat = new THREE.LineBasicMaterial({
                  color: trailColors[ti % trailColors.length],
                  transparent: true,
                  opacity: 0.85,
                });
                fieldGroup.add(new THREE.Line(tGeo, tMat));
              });
            }
          }

          if (p3Ov.thermalBar) {
            const tb = p3Ov.thermalBar;
            const count = tb.nodeTemperaturesK.length;
            if (count > 0) {
              const segW = tb.lengthWorld / count;
              const spanT = Math.max(1, tb.maxTempK - tb.minTempK);
              const cCold = new THREE.Color('#0284C7');
              const cMid = new THREE.Color('#22D3EE');
              const cHot = new THREE.Color('#F97316');

              const barMat = getCachedStandardMat({
                color: '#FFFFFF',
                roughness: 0.35,
                metalness: 0.25,
              });
              const barInst = new THREE.InstancedMesh(unitBoxGeo, barMat, count);
              _quat.identity();
              _sclTmp.set(segW * 1.01, 0.72, 1.05);
              for (let i = 0; i < count; i++) {
                const tNorm = Math.max(0, Math.min(1, (tb.nodeTemperaturesK[i] - tb.minTempK) / spanT));
                if (tNorm < 0.5) {
                  _cTmp.copy(cCold).lerp(cMid, tNorm * 2);
                } else {
                  _cTmp.copy(cMid).lerp(cHot, (tNorm - 0.5) * 2);
                }
                _posTmp.set(-tb.lengthWorld * 0.5 + (i + 0.5) * segW, 0.2, 0);
                _m4.compose(_posTmp, _quat, _sclTmp);
                barInst.setMatrixAt(i, _m4);
                barInst.setColorAt(i, _cTmp);
              }
              barInst.instanceMatrix.needsUpdate = true;
              if (barInst.instanceColor) barInst.instanceColor.needsUpdate = true;
              barInst.computeBoundingSphere();
              macroGroup.add(barInst);

              if (tb.fluxDirectionSign !== 0 && st.visual.layers.L4_FIELD) {
                const qDir = new THREE.Vector3(tb.fluxDirectionSign, 0, 0);
                for (const xo of [-1.4, 0, 1.4]) {
                  const qArrow = new THREE.ArrowHelper(
                    qDir,
                    new THREE.Vector3(xo - tb.fluxDirectionSign * 0.45, 0.92, 0),
                    0.95,
                    0xf59e0b,
                    0.26,
                    0.15
                  );
                  fieldGroup.add(qArrow);
                }
              }
            }
          }

          if (p3Ov.surfaceLattice) {
            const sl = p3Ov.surfaceLattice;
            const plateSize = 5.4;
            const plateGeo = new THREE.BoxGeometry(plateSize, 0.2, plateSize);
            const plateMat = new THREE.MeshStandardMaterial({
              color: sl.substrateColorHex,
              roughness: 0.55,
              metalness: 0.35,
            });
            const plate = new THREE.Mesh(plateGeo, plateMat);
            plate.position.set(0, -0.35, 0);
            macroGroup.add(plate);

            const latGrid = new THREE.GridHelper(plateSize, sl.cols, '#38BDF8', '#1E3A5F');
            latGrid.position.set(0, -0.24, 0);
            macroGroup.add(latGrid);

            const cellStep = plateSize / sl.cols;
            const occIndices: number[] = [];
            for (let idx = 0; idx < sl.occupied.length; idx++) {
              if (sl.occupied[idx] === 1) occIndices.push(idx);
            }
            if (occIndices.length > 0) {
              const adsMat = new THREE.MeshStandardMaterial({
                color: sl.adsorbateColorHex,
                roughness: 0.25,
                metalness: 0.15,
                emissive: '#0891B2',
                emissiveIntensity: 0.25,
              });
              const adsInst = new THREE.InstancedMesh(atomGeo, adsMat, occIndices.length);
              const dMat = new THREE.Matrix4();
              const dQuat = new THREE.Quaternion();
              const dPos = new THREE.Vector3();
              const dScl = new THREE.Vector3(0.16, 0.16, 0.16);
              occIndices.forEach((cellIdx, k) => {
                const r = Math.floor(cellIdx / sl.cols);
                const c = cellIdx % sl.cols;
                const wx = -plateSize * 0.5 + (c + 0.5) * cellStep;
                const wz = -plateSize * 0.5 + (r + 0.5) * cellStep;
                dPos.set(wx, -0.05, wz);
                dMat.compose(dPos, dQuat, dScl);
                adsInst.setMatrixAt(k, dMat);
              });
              adsInst.instanceMatrix.needsUpdate = true;
              adsInst.computeBoundingSphere();
              macroGroup.add(adsInst);
            }
          }

          if (p3Ov.distanceIndicators && p3Ov.distanceIndicators.length > 0) {
            for (const ind of p3Ov.distanceIndicators) {
              const g = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(...ind.from),
                new THREE.Vector3(...ind.to),
              ]);
              const m = new THREE.LineDashedMaterial({
                color: ind.colorHex,
                dashSize: 0.18,
                gapSize: 0.1,
              });
              const ln = new THREE.Line(g, m);
              ln.computeLineDistances();
              fieldGroup.add(ln);
            }
          }
        }

        // 6. Measurement Lines
        if (st.interaction.measureSelections.length >= 2) {
          const pts = st.interaction.measureSelections.map((m) => new THREE.Vector3(...m.worldPos));
          const mGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const mMat = new THREE.LineBasicMaterial({ color: '#F59E0B' });
          measureGroup.add(new THREE.Line(mGeo, mMat));
          for (const pt of pts) {
            const dot = new THREE.Mesh(atomGeo, getCachedBasicMat({ color: '#F59E0B' }));
            dot.position.copy(pt);
            dot.scale.setScalar(0.11);
            measureGroup.add(dot);
          }
        }

        projectOverlays();
        requestRender();
      };

      // Pointer & Touch Interaction (Selection, Drag-to-Move, Drag-to-Rotate, Measure, Label)
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      raycaster.params.Line.threshold = 0.25;
      const ndc = new THREE.Vector2();

      let activePointerDrag:
        | null
        | {
            mode: 'move' | 'rotate';
            objectIds: string[];
            startX: number;
            startY: number;
            startPositions: Record<string, [number, number, number]>;
            startHitWorld: THREE.Vector3;
            startRotation: [number, number, number];
            moved: boolean;
          } = null;

      const computeNdc = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const onPointerDown = (ev: PointerEvent) => {
        if (ev.button !== 0 && ev.pointerType === 'mouse') return;
        const st = stateRef.current;
        const tool = st.interaction.activeTool;

        if (tool === 'zoom_pan') return;

        computeNdc(ev.clientX, ev.clientY);
        const cam = cameraCtrl.getActiveCamera();
        raycaster.setFromCamera(ndc, cam);
        const hits = raycaster.intersectObjects(molecularGroup.children, true);
        if (hits.length === 0) {
          if (tool === 'select') {
            dispatchRef.current({ type: 'SELECT_OBJECT', objectId: null });
          }
          return;
        }

        const hit = hits[0];
        const ud = hit.object.userData as HitUserData | undefined;
        if (!ud) return;

        if (tool === 'move' && (ud.hitKind === 'atom' || ud.hitKind === 'object')) {
          const primaryId = ud.objectId;
          const groupIds =
            st.interaction.selectedGroupIds.includes(primaryId) && st.interaction.selectedGroupIds.length > 1
              ? st.interaction.selectedGroupIds
              : [primaryId];
          const startPositions: Record<string, [number, number, number]> = {};
          for (const oid of groupIds) {
            const obj = st.scientific.objects[oid];
            if (obj) startPositions[oid] = [...obj.position];
          }
          const primaryObj = st.scientific.objects[primaryId];
          _dragPlane.set(new THREE.Vector3(0, 1, 0), -(primaryObj?.position[1] ?? 0.4));
          const startHitWorld = new THREE.Vector3();
          if (raycaster.ray.intersectPlane(_dragPlane, startHitWorld)) {
            cameraCtrl.setEnabled(false);
            activePointerDrag = {
              mode: 'move',
              objectIds: groupIds,
              startX: ev.clientX,
              startY: ev.clientY,
              startPositions,
              startHitWorld,
              startRotation: [0, 0, 0],
              moved: false,
            };
          }
          return;
        }

        if (tool === 'rotate' && (ud.hitKind === 'atom' || ud.hitKind === 'object')) {
          const obj = st.scientific.objects[ud.objectId];
          if (obj) {
            cameraCtrl.setEnabled(false);
            activePointerDrag = {
              mode: 'rotate',
              objectIds: [obj.id],
              startX: ev.clientX,
              startY: ev.clientY,
              startPositions: {},
              startHitWorld: new THREE.Vector3(),
              startRotation: [...obj.rotationEuler],
              moved: false,
            };
          }
          return;
        }

        // Click-mode tools
        if (tool === 'measure' && (ud.hitKind === 'atom' || ud.hitKind === 'object')) {
          const point: LabMeasurementPoint = {
            objectId: ud.objectId,
            atomId: ud.hitKind === 'atom' ? ud.atomId : undefined,
            worldPos: ud.worldPos,
            label: ud.label,
          };
          dispatchRef.current({ type: 'ADD_MEASURE_POINT', point });
          return;
        }

        if (tool === 'label' && (ud.hitKind === 'atom' || ud.hitKind === 'object')) {
          dispatchRef.current({
            type: ud.hitKind === 'atom' ? 'SELECT_ATOM' : 'SELECT_OBJECT',
            objectId: ud.objectId,
            atomId: ud.hitKind === 'atom' ? ud.atomId : (undefined as never),
          } as LabWorkspaceAction);
          labelCbRef.current?.(ud.objectId, ud.hitKind === 'atom' ? ud.atomId : undefined);
          return;
        }

        if (tool === 'highlight' && (ud.hitKind === 'atom' || ud.hitKind === 'object')) {
          dispatchRef.current({ type: 'TOGGLE_HIGHLIGHT', objectId: ud.objectId });
          return;
        }

        if (tool === 'observe') {
          if (ud.hitKind === 'atom') {
            dispatchRef.current({ type: 'SELECT_ATOM', objectId: ud.objectId, atomId: ud.atomId });
          } else if (ud.hitKind === 'object') {
            dispatchRef.current({ type: 'SELECT_OBJECT', objectId: ud.objectId });
          }
          observeCbRef.current?.();
          return;
        }

        if (tool === 'inspect_connection') {
          if (ud.hitKind === 'bond') {
            dispatchRef.current({ type: 'SELECT_OBJECT', objectId: ud.objectId });
            dispatchRef.current({ type: 'SELECT_BOND', bondId: ud.bondId });
          } else if (ud.hitKind === 'link') {
            dispatchRef.current({ type: 'TOGGLE_HIGHLIGHT', objectId: ud.fromId });
            dispatchRef.current({ type: 'SELECT_OBJECT', objectId: ud.toId });
          }
          return;
        }

        // Default select behavior (also works when dragging wasn't triggered)
        if (ud.hitKind === 'atom') {
          dispatchRef.current({ type: 'SELECT_ATOM', objectId: ud.objectId, atomId: ud.atomId });
        } else if (ud.hitKind === 'bond') {
          dispatchRef.current({ type: 'SELECT_OBJECT', objectId: ud.objectId });
          dispatchRef.current({ type: 'SELECT_BOND', bondId: ud.bondId });
        } else if (ud.hitKind === 'object') {
          dispatchRef.current({
            type: 'SELECT_OBJECT',
            objectId: ud.objectId,
            appendGroup: ev.shiftKey,
          });
        }
      };

      const onPointerMove = (ev: PointerEvent) => {
        if (!activePointerDrag) return;
        const dx = ev.clientX - activePointerDrag.startX;
        const dy = ev.clientY - activePointerDrag.startY;
        if (Math.hypot(dx, dy) > 4) activePointerDrag.moved = true;

        if (activePointerDrag.mode === 'move') {
          computeNdc(ev.clientX, ev.clientY);
          raycaster.setFromCamera(ndc, cameraCtrl.getActiveCamera());
          if (raycaster.ray.intersectPlane(_dragPlane, _hitPoint)) {
            const deltaX = _hitPoint.x - activePointerDrag.startHitWorld.x;
            const deltaZ = _hitPoint.z - activePointerDrag.startHitWorld.z;
            const updates = activePointerDrag.objectIds.map((id) => {
              const base = activePointerDrag!.startPositions[id] ?? [0, 0.4, 0];
              return {
                objectId: id,
                position: [
                  Math.max(-5.2, Math.min(5.2, base[0] + deltaX)),
                  base[1],
                  Math.max(-3.5, Math.min(3.5, base[2] + deltaZ)),
                ] as [number, number, number],
              };
            });
            dispatchRef.current({ type: 'MOVE_OBJECTS', updates });
          }
        } else if (activePointerDrag.mode === 'rotate') {
          const oid = activePointerDrag.objectIds[0];
          const [rx, ry, rz] = activePointerDrag.startRotation;
          dispatchRef.current({
            type: 'ROTATE_OBJECT',
            objectId: oid,
            rotationEuler: [rx + dy * 0.012, ry + dx * 0.012, rz],
          });
        }
      };

      const onPointerUp = () => {
        if (!activePointerDrag) return;
        const wasRotateOrMove = activePointerDrag;
        activePointerDrag = null;
        cameraCtrl.setEnabled(!stateRef.current.visual.camera.orbitLocked);
        if (!wasRotateOrMove.moved && wasRotateOrMove.objectIds[0]) {
          dispatchRef.current({ type: 'SELECT_OBJECT', objectId: wasRotateOrMove.objectIds[0] });
        }
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onContextRestored = () => {
        setContextLost(false);
        rebuildScene();
      };

      const onVisibilityChange = () => {
        if (!document.hidden) {
          lastTickMs = performance.now();
          requestRender();
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);
      document.addEventListener('visibilitychange', onVisibilityChange);

      let resizeRafId = 0;
      let lastObsW = Math.max(mount.clientWidth, 280);
      let lastObsH = Math.max(mount.clientHeight, 260);
      const resizeObs = new ResizeObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry || !mount || disposed) return;
        const w = Math.max(Math.round(entry.contentRect.width), 280);
        const h = Math.max(Math.round(entry.contentRect.height), 260);
        if (w === lastObsW && h === lastObsH) return;
        lastObsW = w;
        lastObsH = h;
        if (resizeRafId) window.cancelAnimationFrame(resizeRafId);
        resizeRafId = window.requestAnimationFrame(() => {
          resizeRafId = 0;
          if (disposed) return;
          renderer.setSize(w, h, false);
          cameraCtrl.resize(w, h);
          overlayDirty = true;
          projectOverlays();
          requestRender();
        });
      });
      resizeObs.observe(mount);

      engineRef.current = {
        renderer,
        scene,
        cameraCtrl,
        isSoftwareGl,
        labGroup,
        macroGroup,
        molecularGroup,
        electronicGroup,
        fieldGroup,
        measureGroup,
        gasBubbles,
        bubbleInst,
        requestRender,
        rebuildScene,
        projectOverlays,
        sharedGeos,
        envDispose: () => {
          envTarget?.dispose();
          envTexture?.dispose();
        },
      };

      rebuildScene();
      if (!isSoftwareGl) {
        try {
          renderer.compile(scene, cameraCtrl.getActiveCamera());
        } catch {
          // safe skip if shader prewarm unsupported
        }
      }

      return () => {
        disposed = true;
        window.cancelAnimationFrame(frameId);
        window.cancelAnimationFrame(resizeRafId);
        window.clearTimeout(frameId);
        resizeObs.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        disposeObject3DTree(scene);
        sharedGeos.forEach((g) => g.dispose());
        matCache.forEach((m) => m.dispose());
        matCache.clear();
        potTex?.dispose();
        grid.geometry.dispose();
        gridMat.dispose();
        envTarget?.dispose();
        envTexture?.dispose();
        cameraCtrl.dispose();
        renderer.dispose();
        if (renderer.domElement.parentElement === mount) {
          mount.removeChild(renderer.domElement);
        }
        engineRef.current = null;
      };
    }, []);

    // Synchronize orbit lock and rebuild scene when scientific or visual layers change
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.cameraCtrl.setEnabled(!state.visual.camera.orbitLocked);
      eng.rebuildScene();
    }, [
      state.scientific,
      state.visual.layers,
      state.visual.molecularDisplayMode,
      state.visual.showHydrogens,
      state.visual.hiddenObjectIds,
      state.visual.highlightedObjectIds,
      state.visual.reducedComplexity,
      state.visual.customLabels,
      state.visual.camera.orbitLocked,
      state.interaction.selectedObjectId,
      state.interaction.selectedAtomKey,
      state.interaction.selectedBondId,
      state.interaction.selectedGroupIds,
      state.interaction.measureSelections,
    ]);

    // Kick off loop whenever playback resumes
    useEffect(() => {
      if (state.timeline.playbackStatus === 'playing') {
        engineRef.current?.requestRender();
      }
    }, [state.timeline.playbackStatus]);

    if (webglUnavailable) {
      return (
        <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-xl border border-amber-400/30 bg-[#050A14] p-6 text-center text-sm text-slate-300">
          <div className="font-mono text-xs uppercase tracking-wider text-amber-300">
            WebGL Context Unavailable
          </div>
          <p className="mt-2 max-w-md text-xs text-slate-400">
            The 2.5D Three.js WebGL context could not be initialized in this environment. You can still inspect scientific parameters, stage definitions, and observations in the side panels.
          </p>
        </div>
      );
    }

    return (
      <div className="relative h-full w-full min-h-[360px] overflow-hidden rounded-xl border border-cyan-500/20 bg-[#070B14]">
        <div ref={mountRef} className="relative h-full w-full" />

        {/* Projected Semantic DOM Annotations (No backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {hudTags.map((tag) => {
            const toneClass =
              tag.tone === 'measure'
                ? 'border-amber-400/70 bg-[#141106]/90 text-amber-200'
                : tag.tone === 'field'
                  ? 'border-cyan-400/70 bg-[#041424]/90 text-cyan-200'
                  : tag.tone === 'custom'
                    ? 'border-amber-300/60 bg-[#0F172A]/90 text-amber-100'
                    : tag.tone === 'charge'
                      ? 'border-cyan-500/50 bg-[#071226]/90 text-cyan-200'
                      : tag.tone === 'link'
                        ? 'border-cyan-400/40 bg-[#061121]/85 text-cyan-300'
                        : 'border-slate-600/50 bg-[#091122]/85 text-slate-100';

            return (
              <div
                key={tag.id}
                style={{
                  transform: `translate(${Math.round(tag.x)}px, ${Math.round(tag.y)}px) translate(-50%, -50%)`,
                }}
                className={`absolute left-0 top-0 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[10px] leading-tight tabular-nums ${toneClass}`}
              >
                {tag.text}
              </div>
            );
          })}
        </div>

        {/* Non-intrusive top-left Layer 4 notice when enabled without a calculated field solver */}
        {state.visual.layers.L4_FIELD && !state.scientific.fieldOverlay.available && (
          <div className="pointer-events-none absolute left-3 top-3 rounded border border-amber-400/35 bg-[#0A1224]/92 px-2.5 py-1 font-mono text-[11px] text-amber-200">
            Layer 4 (Energy &amp; Field): No active numerical field solver for this record
          </div>
        )}

        {/* Active interaction feedback banner (e.g., blocked protected deletion or measure hint) */}
        {state.interaction.feedbackBanner && (
          <div
            className={`pointer-events-auto absolute bottom-3 left-3 right-3 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs sm:right-auto sm:max-w-lg ${
              state.interaction.feedbackBanner.kind === 'blocked'
                ? 'border-rose-400/50 bg-[#1B0912]/95 text-rose-200'
                : state.interaction.feedbackBanner.kind === 'warning'
                  ? 'border-amber-400/50 bg-[#191206]/95 text-amber-200'
                  : 'border-cyan-400/50 bg-[#071528]/95 text-cyan-100'
            }`}
          >
            <span>{state.interaction.feedbackBanner.message}</span>
            <button
              type="button"
              onClick={() => dispatch({ type: 'CLEAR_FEEDBACK' })}
              className="shrink-0 font-mono text-[11px] underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#070B14]/90 text-xs font-mono text-amber-300">
            WebGL context paused — waiting for restoration…
          </div>
        )}
      </div>
    );
  }
);
