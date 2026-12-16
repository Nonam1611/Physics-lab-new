import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Box,
  Compass,
  Eye,
  EyeOff,
  Focus,
  Link2,
  Maximize2,
  MousePointerClick,
  Move,
  Pin,
  RotateCcw,
  Ruler,
  Trash2,
  Triangle,
  AlertTriangle,
} from 'lucide-react';
import {
  applyFastMolecularDisplayState,
  disposeObject3DResources,
  getModelAdapter,
  syncMolecularPositionsInPlace,
} from '../registry/adapterRegistry';
import type {
  AtomRecord,
  CameraPresetKind,
  InteractionToolMode,
  MeasurementReadout,
  MolecularSceneDocument,
  MoleculeData,
  SceneBuildStats,
} from '../types';
import type { MeasuredBondAngleItem } from '../geometryAnalytics';
import {
  renderIntermolecularAndAngleGroup,
  type IntermolecularVisualizationPlan,
} from '../intermolecularEngine';
import { projectViewportOverlays, type ProjectedLabel } from '../viewport/annotationModule';
import { createCameraController, type CameraController, type CameraSnapshot } from '../viewport/cameraModule';
import {
  exportGroupGlb,
  exportGroupObj,
  exportGroupStl,
  exportSceneJson,
  exportViewportPng,
} from '../viewport/exportModule';
import {
  createInteractionController,
  type DragSnapPreview,
  type InteractionController,
  type RaycastSelectionPayload,
} from '../viewport/interactionModule';
import { createStudioRenderer, type StudioRendererController } from '../viewport/rendererModule';
import { createStudioScene, type StudioSceneController } from '../viewport/sceneModule';

export interface MolecularViewportHandle {
  setPreset: (preset: CameraPresetKind) => void;
  fitToView: () => void;
  resetCamera: () => void;
  restoreCamera: (snap: CameraSnapshot) => void;
  getCameraSnapshot: () => CameraSnapshot | null;
  exportPng: (fileBase: string) => Promise<void>;
  exportGlb: (fileBase: string) => Promise<number>;
  exportObj: (fileBase: string) => number;
  exportStl: (fileBase: string) => number;
  exportJson: (sceneDoc: MolecularSceneDocument, fileBase: string) => number;
}

interface MolecularViewportProps {
  sceneDoc: MolecularSceneDocument;
  molecule: MoleculeData | null;
  emptyNoticeText?: string | null;
  toolMode: InteractionToolMode;
  onToolModeChange: (mode: InteractionToolMode) => void;
  autoBondOnDrag?: boolean;
  bondDraftAtomId?: number | null;
  selectedAtomIds: number[];
  measureAtomIds: number[];
  hiddenAtomIds: Set<number>;
  isolatedAtomIds: Set<number> | null;
  measurement: MeasurementReadout | null;
  onSelectPayload: (payload: RaycastSelectionPayload) => void;
  onAtomDragCommit?: (
    atomId: number,
    position: [number, number, number],
    snapTargetAtomId: number | null
  ) => void;
  onDeleteSelectedAtoms?: () => void;
  onHideSelection: () => void;
  onIsolateSelection: () => void;
  onRestoreVisibility: () => void;
  onCameraCommit: (snap: CameraSnapshot) => void;
  onToggleProjection: () => void;
  onStatsChange?: (stats: SceneBuildStats) => void;
  skipNextAutoFitRef?: React.MutableRefObject<boolean>;
  intermolecularPlan?: IntermolecularVisualizationPlan | null;
  selectedAngleHighlight?: MeasuredBondAngleItem | null;
}

export const MolecularViewport = forwardRef<MolecularViewportHandle, MolecularViewportProps>(
  function MolecularViewport(props, ref) {
    const {
      sceneDoc,
      molecule,
      emptyNoticeText,
      toolMode,
      onToolModeChange,
      autoBondOnDrag = true,
      bondDraftAtomId = null,
      selectedAtomIds,
      measureAtomIds,
      hiddenAtomIds,
      isolatedAtomIds,
      measurement,
      onSelectPayload,
      onAtomDragCommit,
      onDeleteSelectedAtoms,
      onHideSelection,
      onIsolateSelection,
      onRestoreVisibility,
      onCameraCommit,
      onToggleProjection,
      onStatsChange,
      skipNextAutoFitRef,
      intermolecularPlan = null,
      selectedAngleHighlight = null,
    } = props;

    const mountRef = useRef<HTMLDivElement | null>(null);
    const rendererCtrlRef = useRef<StudioRendererController | null>(null);
    const sceneCtrlRef = useRef<StudioSceneController | null>(null);
    const cameraCtrlRef = useRef<CameraController | null>(null);
    const interactionCtrlRef = useRef<InteractionController | null>(null);

    const [stats, setStats] = useState<SceneBuildStats>({
      objectCount: 0,
      vertexCount: 0,
      triangleCount: 0,
      warning: null,
    });
    const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);
    const [viewportDims, setViewportDims] = useState<{ w: number; h: number }>({ w: 800, h: 520 });
    const [webglError, setWebglError] = useState<string | null>(null);
    const [snapPreview, setSnapPreview] = useState<DragSnapPreview | null>(null);
    const lastOverlaySigRef = useRef<string>('');

    const latestRefs = useRef({
      sceneDoc,
      molecule,
      selectedAtomIds,
      measureAtomIds,
      hiddenAtomIds,
      isolatedAtomIds,
      measurement,
      intermolecularPlan,
      selectedAngleHighlight,
      onSelectPayload,
      onAtomDragCommit,
      onCameraCommit,
      onStatsChange,
    });
    latestRefs.current = {
      sceneDoc,
      molecule,
      selectedAtomIds,
      measureAtomIds,
      hiddenAtomIds,
      isolatedAtomIds,
      measurement,
      intermolecularPlan,
      selectedAngleHighlight,
      onSelectPayload,
      onAtomDragCommit,
      onCameraCommit,
      onStatsChange,
    };

    const syncProjectedOverlays = useCallback(() => {
      const camCtrl = cameraCtrlRef.current;
      const mountEl = mountRef.current;
      if (!camCtrl || !mountEl) return;

      const {
        sceneDoc: doc,
        molecule: mol,
        hiddenAtomIds: hidden,
        isolatedAtomIds: isolated,
        measurement: meas,
        intermolecularPlan: interPlan,
        selectedAngleHighlight: angHi,
      } = latestRefs.current;

      const atoms: AtomRecord[] =
        doc.model_type === 'molecule_3d'
          ? mol?.atoms || []
          : (() => {
              // Extract node records from scene graph for crystal unit cell annotations
              const sceneCtrl = sceneCtrlRef.current;
              if (!sceneCtrl) return [];
              const collected: AtomRecord[] = [];
              sceneCtrl.modelGroup.traverse((o) => {
                if (o.userData?.kind === 'instanced-atoms' && Array.isArray(o.userData.atomRecords)) {
                  for (const rec of o.userData.atomRecords) {
                    if (rec?.atom) collected.push(rec.atom as AtomRecord);
                  }
                } else if (o.userData?.kind === 'atom' && o.userData.atom) {
                  collected.push(o.userData.atom as AtomRecord);
                }
              });
              return collected;
            })();

      const showLabels = Boolean(doc.configuration.showLabels);
      const showHydrogens =
        typeof doc.configuration.showHydrogens === 'boolean'
          ? doc.configuration.showHydrogens
          : true;
      const annotations = doc.annotations || [];

      if (
        !showLabels &&
        annotations.length === 0 &&
        !meas &&
        !angHi &&
        !(interPlan && interPlan.supported)
      ) {
        if (lastOverlaySigRef.current !== '') {
          lastOverlaySigRef.current = '';
          setProjectedLabels([]);
        }
        return;
      }

      const nextLabels = projectViewportOverlays({
        atoms,
        showLabels,
        showHydrogens,
        hiddenAtomIds: hidden,
        isolatedAtomIds: isolated,
        annotations,
        measurement: meas,
        intermolecularPlan: interPlan,
        selectedAngleHighlight: angHi,
        camera: camCtrl.getActiveCamera(),
        width: mountEl.clientWidth,
        height: mountEl.clientHeight,
      });

      const sig = nextLabels
        .map((l) => `${l.id}:${Math.round(l.x)}:${Math.round(l.y)}:${l.text}`)
        .join('|');
      if (sig !== lastOverlaySigRef.current) {
        lastOverlaySigRef.current = sig;
        setProjectedLabels(nextLabels);
      }
    }, []);

    // Mount WebGL renderer, scene, camera, interaction ONCE on client
    useEffect(() => {
      if (typeof window === 'undefined') return;
      const mountEl = mountRef.current;
      if (!mountEl) return;

      let rendererCtrl: StudioRendererController;
      try {
        rendererCtrl = createStudioRenderer(mountEl);
      } catch (err) {
        setWebglError(
          err instanceof Error
            ? `Trình duyệt không khởi tạo được WebGL 3D: ${err.message}`
            : 'Trình duyệt không hỗ trợ WebGL 3D.'
        );
        return;
      }
      setWebglError(null);

      const sceneCtrl = createStudioScene(
        latestRefs.current.sceneDoc.environment,
        latestRefs.current.sceneDoc.lighting.preset
      );
      rendererCtrl.attachEnvironment(sceneCtrl.scene);

      const camCtrl = createCameraController(
        rendererCtrl.renderer.domElement,
        mountEl.clientWidth,
        mountEl.clientHeight,
        latestRefs.current.sceneDoc.camera,
        () => rendererCtrl.requestRender(),
        (snap) => latestRefs.current.onCameraCommit(snap)
      );

      const interactionCtrl = createInteractionController(
        rendererCtrl.renderer.domElement,
        () => camCtrl.getActiveCamera(),
        sceneCtrl.modelGroup,
        sceneCtrl.measureOverlayGroup,
        {
          onSelect: (payload) => latestRefs.current.onSelectPayload(payload),
          setOrbitEnabled: (enabled) => camCtrl.setEnabled(enabled),
          requestRender: () => rendererCtrl.requestRender(),
          onAtomDragCommit: (atomId, pos, snapTarget) =>
            latestRefs.current.onAtomDragCommit?.(atomId, pos, snapTarget),
          onSnapPreviewChange: (snap) => setSnapPreview(snap),
        }
      );

      let lastOverlaySyncMs = 0;
      let wasCamMoving = false;
      rendererCtrl.setRenderTick((dt) => {
        const keepRunning = camCtrl.step(dt);
        rendererCtrl.renderer.render(sceneCtrl.scene, camCtrl.getActiveCamera());
        const nowMs = performance.now();
        if (keepRunning) {
          if (nowMs - lastOverlaySyncMs >= 33) {
            lastOverlaySyncMs = nowMs;
            syncProjectedOverlays();
          }
        } else if (wasCamMoving) {
          lastOverlaySyncMs = nowMs;
          syncProjectedOverlays();
        }
        wasCamMoving = keepRunning;
        return keepRunning;
      });

      rendererCtrlRef.current = rendererCtrl;
      sceneCtrlRef.current = sceneCtrl;
      cameraCtrlRef.current = camCtrl;
      interactionCtrlRef.current = interactionCtrl;

      let resizeTimer = 0;
      let resizeRafId = 0;
      let lastObsW = 0;
      let lastObsH = 0;
      const ro = new ResizeObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        const w = Math.max(Math.floor(entry.contentRect.width), 200);
        const h = Math.max(Math.floor(entry.contentRect.height), 200);
        if (w === lastObsW && h === lastObsH) return;
        lastObsW = w;
        lastObsH = h;
        if (resizeRafId) window.cancelAnimationFrame(resizeRafId);
        resizeRafId = window.requestAnimationFrame(() => {
          resizeRafId = 0;
          rendererCtrl.setSize(w, h);
          camCtrl.resize(w, h);
          rendererCtrl.requestRender();
          window.clearTimeout(resizeTimer);
          resizeTimer = window.setTimeout(() => {
            setViewportDims({ w, h });
          }, 120);
        });
      });
      ro.observe(mountEl);

      rendererCtrl.requestRender();

      return () => {
        window.cancelAnimationFrame(resizeRafId);
        window.clearTimeout(resizeTimer);
        ro.disconnect();
        interactionCtrl.dispose();
        camCtrl.dispose();
        disposeObject3DResources(sceneCtrl.modelGroup);
        disposeObject3DResources(sceneCtrl.intermolecularGroup);
        sceneCtrl.dispose();
        rendererCtrl.dispose();
        rendererCtrlRef.current = null;
        sceneCtrlRef.current = null;
        cameraCtrlRef.current = null;
        interactionCtrlRef.current = null;
      };
    }, [syncProjectedOverlays]);

    // Keep interaction controller synced with active tool mode & bonds
    useEffect(() => {
      interactionCtrlRef.current?.setInteractionConfig({
        toolMode,
        autoBondOnDrag,
        bonds: molecule?.bonds || [],
      });
    }, [toolMode, autoBondOnDrag, molecule?.bonds]);

    // Topology signature (fast in-place coordinate updates when atoms/bonds topology unchanged)
    const topologySig = useMemo(() => {
      if (sceneDoc.model_type !== 'molecule_3d' || !molecule) return '';
      return `${molecule.atoms.map((a) => `${a.id}:${a.element}`).join(',')}|${molecule.bonds.map((b) => `${b.id}:${b.a}-${b.b}:${b.order}`).join(',')}`;
    }, [sceneDoc.model_type, molecule]);

    // Structural rebuild key (debounced ~140ms on schema/preset switches, instant on same-topology updates)
    const structuralKey = useMemo(() => {
      if (sceneDoc.model_type === 'molecule_3d') {
        const coordSig = molecule
          ? `${molecule.atoms.map((a) => `${a.id}:${a.x.toFixed(2)},${a.y.toFixed(2)},${a.z.toFixed(2)}`).join(';')}|${molecule.bonds.map((b) => `${b.a}-${b.b}:${b.order}`).join(';')}`
          : 'empty';
        return JSON.stringify({
          type: 'molecule_3d',
          molId: molecule?.id || 'empty',
          coordSig,
          source: molecule?.source || '',
        });
      }
      return JSON.stringify({
        type: sceneDoc.model_type,
        latticeType: sceneDoc.configuration.latticeType,
        latticeConstant: sceneDoc.configuration.latticeConstant,
        atomScale: sceneDoc.configuration.atomScale,
        transparentMode: sceneDoc.configuration.transparentMode,
        materialPreset: sceneDoc.material.preset,
      });
    }, [
      sceneDoc.model_type,
      sceneDoc.configuration.latticeType,
      sceneDoc.configuration.latticeConstant,
      sceneDoc.configuration.atomScale,
      sceneDoc.configuration.transparentMode,
      sceneDoc.material.preset,
      molecule,
    ]);

    const prevStructureIdentityRef = useRef<string>('');
    const prevTopologySigRef = useRef<string>('');

    useEffect(() => {
      const sceneCtrlImmediate = sceneCtrlRef.current;
      const rendererImmediate = rendererCtrlRef.current;
      if (
        sceneDoc.model_type === 'molecule_3d' &&
        molecule &&
        sceneCtrlImmediate &&
        rendererImmediate &&
        prevTopologySigRef.current === topologySig &&
        topologySig !== '' &&
        sceneCtrlImmediate.modelGroup.children.length > 0 &&
        syncMolecularPositionsInPlace(sceneCtrlImmediate.modelGroup, molecule, sceneDoc.configuration)
      ) {
        sceneCtrlImmediate.refreshBoundingBox(sceneDoc.environment.boundingBox);
        rendererImmediate.requestRender();
        syncProjectedOverlays();
        return;
      }

      const delayMs = molecule?.id.startsWith('custom_') ? 25 : 140;
      const timer = window.setTimeout(() => {
        const sceneCtrl = sceneCtrlRef.current;
        const rendererCtrl = rendererCtrlRef.current;
        const camCtrl = cameraCtrlRef.current;
        if (!sceneCtrl || !rendererCtrl || !camCtrl) return;

        const adapter = getModelAdapter(sceneDoc.model_type);
        const cfg =
          sceneDoc.model_type === 'molecule_3d'
            ? { ...sceneDoc.configuration, molecule }
            : sceneDoc.configuration;

        const validation = adapter.validateInput(cfg);
        if (!validation.valid && sceneDoc.model_type === 'molecule_3d') {
          disposeObject3DResources(sceneCtrl.modelGroup);
          prevTopologySigRef.current = '';
          const emptyStats: SceneBuildStats = {
            objectCount: 0,
            vertexCount: 0,
            triangleCount: 0,
            warning: null,
          };
          setStats(emptyStats);
          latestRefs.current.onStatsChange?.(emptyStats);
          sceneCtrl.refreshBoundingBox(sceneDoc.environment.boundingBox);
          rendererCtrl.requestRender();
          return;
        }

        const nextStats = adapter.build(sceneCtrl.modelGroup, cfg, {
          isSoftwareGl: rendererCtrl.isSoftwareGl,
          hiddenAtomIds: latestRefs.current.hiddenAtomIds,
          isolatedAtomIds: latestRefs.current.isolatedAtomIds,
          selectedAtomIds: latestRefs.current.selectedAtomIds,
          materialPreset: sceneDoc.material.preset,
        });
        prevTopologySigRef.current = sceneDoc.model_type === 'molecule_3d' ? topologySig : '';

        setStats(nextStats);
        latestRefs.current.onStatsChange?.(nextStats);
        sceneCtrl.refreshBoundingBox(sceneDoc.environment.boundingBox);

        const nextIdentity =
          sceneDoc.model_type === 'molecule_3d'
            ? `mol:${molecule?.id || 'empty'}`
            : `lat:${sceneDoc.configuration.latticeType}`;

        const wasCustom = prevStructureIdentityRef.current.startsWith('mol:custom_');
        const isCustom = nextIdentity.startsWith('mol:custom_');

        if (prevStructureIdentityRef.current !== nextIdentity) {
          prevStructureIdentityRef.current = nextIdentity;
          if (skipNextAutoFitRef?.current) {
            skipNextAutoFitRef.current = false;
          } else if (!(wasCustom && isCustom) && sceneCtrl.modelGroup.children.length > 0) {
            camCtrl.resetCamera(sceneCtrl.modelGroup);
          }
        }

        rendererCtrl.requestRender();
        syncProjectedOverlays();
      }, delayMs);

      return () => window.clearTimeout(timer);
    }, [structuralKey, topologySig, molecule, sceneDoc.model_type, syncProjectedOverlays]);

    // Instant in-place display mode & visibility updates (NO rebuild!)
    useEffect(() => {
      const sceneCtrl = sceneCtrlRef.current;
      const rendererCtrl = rendererCtrlRef.current;
      if (!sceneCtrl || !rendererCtrl) return;
      if (sceneDoc.model_type !== 'molecule_3d') return;
      if (sceneCtrl.modelGroup.children.length === 0) return;

      const nextStats = applyFastMolecularDisplayState(
        sceneCtrl.modelGroup,
        sceneDoc.configuration,
        {
          isSoftwareGl: rendererCtrl.isSoftwareGl,
          hiddenAtomIds,
          isolatedAtomIds,
          selectedAtomIds,
          materialPreset: sceneDoc.material.preset,
        }
      );
      setStats(nextStats);
      latestRefs.current.onStatsChange?.(nextStats);
      sceneCtrl.refreshBoundingBox(sceneDoc.environment.boundingBox);
      rendererCtrl.requestRender();
      syncProjectedOverlays();
    }, [
      sceneDoc.model_type,
      sceneDoc.configuration.displayMode,
      sceneDoc.configuration.atomScale,
      sceneDoc.configuration.bondRadius,
      sceneDoc.configuration.showHydrogens,
      sceneDoc.configuration.showLabels,
      sceneDoc.configuration.transparentMode,
      sceneDoc.material.preset,
      sceneDoc.environment.boundingBox,
      selectedAtomIds,
      hiddenAtomIds,
      isolatedAtomIds,
      syncProjectedOverlays,
    ]);

    // Update environment & lighting instantly
    useEffect(() => {
      const sceneCtrl = sceneCtrlRef.current;
      const rendererCtrl = rendererCtrlRef.current;
      if (!sceneCtrl || !rendererCtrl) return;

      sceneCtrl.applyEnvironment(sceneDoc.environment);
      sceneCtrl.applyLighting(sceneDoc.lighting.preset);
      rendererCtrl.requestRender();
    }, [
      sceneDoc.environment.background,
      sceneDoc.environment.grid,
      sceneDoc.environment.axes,
      sceneDoc.environment.boundingBox,
      sceneDoc.lighting.preset,
    ]);

    // Update projection camera toggle
    useEffect(() => {
      const camCtrl = cameraCtrlRef.current;
      if (!camCtrl) return;
      if (camCtrl.getProjection() !== sceneDoc.camera.projection) {
        camCtrl.setProjection(sceneDoc.camera.projection);
      }
    }, [sceneDoc.camera.projection]);

    // Update 3D measurement / bond draft overlays + projected labels
    useEffect(() => {
      const interactionCtrl = interactionCtrlRef.current;
      const rendererCtrl = rendererCtrlRef.current;
      if (!interactionCtrl || !rendererCtrl) return;

      const atomMap = new Map((molecule?.atoms || []).map((a) => [a.id, a]));
      const overlayIds =
        toolMode === 'bond' && typeof bondDraftAtomId === 'number'
          ? [bondDraftAtomId]
          : measureAtomIds;
      interactionCtrl.updateMeasurementOverlays(overlayIds, atomMap, toolMode);
      rendererCtrl.requestRender();
      syncProjectedOverlays();
    }, [measureAtomIds, bondDraftAtomId, toolMode, molecule, sceneDoc.annotations, syncProjectedOverlays]);

    const lastFittedInterKeyRef = useRef<string>('');

    // Update 3D intermolecular companion molecule / dashed links & selected VSEPR angle arc
    useEffect(() => {
      const sceneCtrl = sceneCtrlRef.current;
      const rendererCtrl = rendererCtrlRef.current;
      const camCtrl = cameraCtrlRef.current;
      if (!sceneCtrl || !rendererCtrl) return;

      renderIntermolecularAndAngleGroup(
        sceneCtrl.intermolecularGroup,
        sceneDoc.model_type === 'molecule_3d' ? intermolecularPlan : null,
        sceneDoc.model_type === 'molecule_3d' ? selectedAngleHighlight : null,
        molecule,
        rendererCtrl.isSoftwareGl
      );

      const nextInterKey =
        intermolecularPlan?.supported && sceneCtrl.intermolecularGroup.children.length > 0
          ? `${molecule?.canonicalFormula ?? ''}:${intermolecularPlan.mode}:${intermolecularPlan.arrangement}`
          : '';
      if (nextInterKey && nextInterKey !== lastFittedInterKeyRef.current && camCtrl) {
        camCtrl.fitToObject([sceneCtrl.modelGroup, sceneCtrl.intermolecularGroup]);
      }
      lastFittedInterKeyRef.current = nextInterKey;

      rendererCtrl.requestRender();
      syncProjectedOverlays();
    }, [intermolecularPlan, selectedAngleHighlight, molecule, sceneDoc.model_type, syncProjectedOverlays]);

    useImperativeHandle(ref, () => ({
      setPreset(preset: CameraPresetKind) {
        cameraCtrlRef.current?.setPreset(preset);
      },
      fitToView() {
        const sceneCtrl = sceneCtrlRef.current;
        if (sceneCtrl) {
          cameraCtrlRef.current?.fitToObject([sceneCtrl.modelGroup, sceneCtrl.intermolecularGroup]);
        }
      },
      resetCamera() {
        const sceneCtrl = sceneCtrlRef.current;
        cameraCtrlRef.current?.resetCamera(sceneCtrl?.modelGroup);
      },
      restoreCamera(snap: CameraSnapshot) {
        cameraCtrlRef.current?.restoreSnapshot(snap);
      },
      getCameraSnapshot() {
        return cameraCtrlRef.current?.getSnapshot() ?? null;
      },
      async exportPng(fileBase: string) {
        const r = rendererCtrlRef.current;
        const s = sceneCtrlRef.current;
        const c = cameraCtrlRef.current;
        if (!r || !s || !c) return;
        await exportViewportPng(r.renderer, s.scene, c.getActiveCamera(), fileBase);
      },
      async exportGlb(fileBase: string) {
        const s = sceneCtrlRef.current;
        if (!s) return 0;
        return exportGroupGlb(s.modelGroup, fileBase);
      },
      exportObj(fileBase: string) {
        const s = sceneCtrlRef.current;
        if (!s) return 0;
        return exportGroupObj(s.modelGroup, fileBase);
      },
      exportStl(fileBase: string) {
        const s = sceneCtrlRef.current;
        if (!s) return 0;
        return exportGroupStl(s.modelGroup, fileBase);
      },
      exportJson(doc: MolecularSceneDocument, fileBase: string) {
        return exportSceneJson(doc, fileBase);
      },
    }));

    const isLight = sceneDoc.environment.background === 'light-lab';
    const hasEmptyNotice =
      sceneDoc.model_type === 'molecule_3d' && (!molecule || molecule.atoms.length === 0);

    return (
      <div
        className={`relative flex flex-col overflow-hidden rounded-xl border ${
          isLight
            ? 'border-slate-300 bg-slate-100 text-slate-900'
            : 'border-cyan-500/25 bg-[#070B14] text-slate-100'
        }`}
      >
        {/* Top bar: geometry budget telemetry & camera preset controls */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs ${
            isLight ? 'border-slate-200 bg-white/95' : 'border-slate-800 bg-[#0B1220]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-cyan-500">
              <Box className="h-3.5 w-3.5" />
              <span>{stats.objectCount} đối tượng</span>
            </span>
            <span className="opacity-40">·</span>
            <span>{stats.vertexCount.toLocaleString()} đỉnh</span>
            <span className="opacity-40">·</span>
            <span>{stats.triangleCount.toLocaleString()} tam giác</span>
            <span className="hidden sm:inline opacity-40">·</span>
            <span className="hidden sm:inline opacity-65">
              {viewportDims.w}×{viewportDims.h}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(['front', 'top', 'side', 'iso'] as CameraPresetKind[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => cameraCtrlRef.current?.setPreset(preset)}
                className={`rounded px-2 py-1 text-[11px] font-medium uppercase tracking-wider transition-colors ${
                  isLight
                    ? 'hover:bg-slate-200 text-slate-700'
                    : 'hover:bg-cyan-500/15 text-slate-300 hover:text-cyan-300'
                }`}
              >
                {preset}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-slate-500/30" />
            <button
              type="button"
              onClick={() => {
                const s = sceneCtrlRef.current;
                if (s) cameraCtrlRef.current?.fitToObject([s.modelGroup, s.intermolecularGroup]);
              }}
              title="Vừa khung nhìn (Fit to view)"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                isLight
                  ? 'hover:bg-slate-200 text-slate-700'
                  : 'hover:bg-cyan-500/15 text-slate-300 hover:text-cyan-300'
              }`}
            >
              <Maximize2 className="h-3 w-3" />
              <span>Fit</span>
            </button>
            <button
              type="button"
              onClick={() => cameraCtrlRef.current?.resetCamera(sceneCtrlRef.current?.modelGroup)}
              title="Đặt lại góc nhìn"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                isLight
                  ? 'hover:bg-slate-200 text-slate-700'
                  : 'hover:bg-cyan-500/15 text-slate-300 hover:text-cyan-300'
              }`}
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onToggleProjection}
              title="Chuyển phép chiếu Phối cảnh / Trực giao"
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-mono transition-colors ${
                isLight
                  ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                  : 'border-cyan-500/30 bg-cyan-950/30 text-cyan-300 hover:bg-cyan-500/20'
              }`}
            >
              <Compass className="h-3 w-3" />
              <span>{sceneDoc.camera.projection === 'orthographic' ? 'Ortho' : 'Persp'}</span>
            </button>
          </div>
        </div>

        {/* Performance warning banner */}
        {stats.warning && (
          <div className="flex items-center gap-2 border-b border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{stats.warning}</span>
          </div>
        )}

        {/* Main Three.js WebGL Mount + Crisp Projected HUD Overlay (NO backdrop-filter over canvas) */}
        <div className="relative min-h-[450px] flex-1 sm:min-h-[520px]">
          <div ref={mountRef} className="absolute inset-0 h-full w-full" />

          {/* Projected Element Labels, Pinned Annotations & Measurements */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {projectedLabels.map((lbl) => {
              if (lbl.kind === 'atom-label') {
                return (
                  <span
                    key={lbl.id}
                    style={{
                      transform: `translate(${lbl.x}px, ${lbl.y}px) translate(-50%, -50%)`,
                    }}
                    className={`absolute left-0 top-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold shadow-sm ${
                      isLight
                        ? 'border border-slate-300 bg-white/95 text-slate-900'
                        : 'border border-cyan-500/40 bg-[#0A1324] text-cyan-100'
                    }`}
                  >
                    {lbl.text}
                  </span>
                );
              }
              if (lbl.kind === 'measurement') {
                return (
                  <span
                    key={lbl.id}
                    style={{
                      transform: `translate(${lbl.x}px, ${lbl.y}px) translate(-50%, -100%)`,
                    }}
                    className="absolute left-0 top-0 rounded border border-amber-400 bg-[#091221] px-2 py-0.5 font-mono text-xs font-bold text-amber-300 shadow"
                  >
                    {lbl.text}
                  </span>
                );
              }
              if (lbl.kind === 'interaction') {
                return (
                  <span
                    key={lbl.id}
                    style={{
                      transform: `translate(${lbl.x}px, ${lbl.y}px) translate(-50%, -100%)`,
                    }}
                    className="absolute left-0 top-0 rounded border border-violet-400 bg-[#0D1025] px-2 py-0.5 font-mono text-[11px] font-bold text-violet-200 shadow"
                  >
                    {lbl.text}
                  </span>
                );
              }
              return (
                <span
                  key={lbl.id}
                  style={{
                    transform: `translate(${lbl.x}px, ${lbl.y}px) translate(-50%, -100%)`,
                  }}
                  className="absolute left-0 top-0 max-w-[190px] truncate rounded border border-cyan-400 bg-[#091326] px-2 py-0.5 text-[11px] font-medium text-cyan-200 shadow"
                >
                  📌 {lbl.text}
                </span>
              );
            })}
          </div>

          {/* Live Snap-to-Bond Drag Feedback Pill */}
          {snapPreview && (
            <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-lg border border-emerald-400/70 bg-emerald-950/95 px-3 py-1.5 text-xs font-medium text-emerald-200 shadow-lg">
              Thả chuột để nối liên kết với <strong className="font-mono text-emerald-300">{snapPreview.targetLabel}</strong> ({snapPreview.distance.toFixed(2)} Å)
            </div>
          )}

          {toolMode === 'drag' && !snapPreview && !hasEmptyNotice && (
            <div className="pointer-events-none absolute left-3 top-3 rounded-md border border-cyan-500/30 bg-[#091221]/90 px-2.5 py-1 text-[11px] text-cyan-200">
              Kéo nguyên tử lại gần nhau để nối liên kết · Kéo nền trống để xoay camera
            </div>
          )}

          {toolMode === 'bond' && !hasEmptyNotice && (
            <div className="pointer-events-none absolute left-3 top-3 rounded-md border border-emerald-500/40 bg-[#091221]/90 px-2.5 py-1 text-[11px] text-emerald-200">
              {bondDraftAtomId !== null
                ? `Đã chọn #${bondDraftAtomId + 1} — Click nguyên tử thứ 2 để nối liên kết`
                : 'Click 2 nguyên tử để tạo liên kết · Click que nối để đổi bậc (1→2→3→Xoá)'}
            </div>
          )}

          {/* WebGL Unavailable Fallback */}
          {webglError && (
            <div className="absolute inset-0 flex items-center justify-center p-6">
              <div className="max-w-md rounded-xl border border-amber-500/40 bg-[#0B1424] p-5 text-center text-xs text-amber-200 shadow-lg">
                <p className="font-semibold text-amber-300">Không thể khởi tạo khung 3D WebGL</p>
                <p className="mt-2 leading-relaxed opacity-85">{webglError}</p>
              </div>
            </div>
          )}

          {/* Truthful Empty State when no verified 3D geometry exists */}
          {hasEmptyNotice && !webglError && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <div
                className={`max-w-md rounded-xl border p-5 text-center shadow-lg ${
                  isLight
                    ? 'border-slate-300 bg-white text-slate-800'
                    : 'border-cyan-500/35 bg-[#0B1424] text-slate-100'
                }`}
              >
                <p className="text-sm font-semibold text-cyan-400">
                  {emptyNoticeText || 'Chưa có cấu trúc 3D cho phân tử này'}
                </p>
                <p
                  className={`mt-2 text-xs leading-relaxed ${
                    isLight ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Mở <strong>Bảng nguyên tố & Ghép phân tử</strong> ở phía trên để thêm nguyên tử vào
                  không gian 3D, hoặc chọn một phân tử từ thư viện đã kiểm chứng.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Interaction Toolbar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-xs ${
            isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#0B1220]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'drag', label: 'Kéo & Nối', icon: Move },
                { id: 'bond', label: 'Nối / Đổi bậc', icon: Link2 },
                { id: 'select', label: 'Chọn', icon: MousePointerClick },
                { id: 'distance', label: 'Đo (Å)', icon: Ruler },
                { id: 'angle', label: 'Góc (°)', icon: Triangle },
                { id: 'annotate', label: 'Ghim', icon: Pin },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              const active = toolMode === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onToolModeChange(tool.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                      : isLight
                        ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'border-slate-700 text-slate-300 hover:border-slate-500 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {onDeleteSelectedAtoms && (
              <button
                type="button"
                disabled={selectedAtomIds.length === 0}
                onClick={onDeleteSelectedAtoms}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium disabled:opacity-40 ${
                  isLight
                    ? 'border-red-300 text-red-700 hover:bg-red-50'
                    : 'border-red-500/35 text-red-300 hover:bg-red-950/40'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Xoá nguyên tử</span>
              </button>
            )}
            <button
              type="button"
              disabled={selectedAtomIds.length === 0}
              onClick={onHideSelection}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium disabled:opacity-40 ${
                isLight
                  ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <EyeOff className="h-3.5 w-3.5" />
              <span>Ẩn chọn</span>
            </button>
            <button
              type="button"
              disabled={selectedAtomIds.length === 0}
              onClick={onIsolateSelection}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium disabled:opacity-40 ${
                isLight
                  ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Focus className="h-3.5 w-3.5" />
              <span>Cô lập</span>
            </button>
            <button
              type="button"
              disabled={hiddenAtomIds.size === 0 && !isolatedAtomIds}
              onClick={onRestoreVisibility}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium disabled:opacity-40 ${
                isLight
                  ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Hiện tất cả</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
);
