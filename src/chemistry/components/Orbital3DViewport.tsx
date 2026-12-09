import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  buildHybridLobeGeometry,
  buildOrbitalCloudPositions,
  buildSphericalHarmonicLobeGeometries,
  evaluateOverlapState,
  type OrbitalDefinition,
  type OverlapScenario,
} from '../orbitalEngine';

export interface Orbital3DViewportProps {
  mode: 'orbital' | 'overlap';
  orbitalDef: OrbitalDefinition;
  showNodes: boolean;
  showCloud: boolean;
  showAxes: boolean;
  overlapScenario: OverlapScenario;
  distanceR: number;
  antibonding: boolean;
  isLight: boolean;
}

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createAxisLabelSprite(text: string, colorHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colorHex;
    ctx.fillText(text, 64, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.75, 0.375, 1);
  return sprite;
}

function addAxesWithLabels(group: THREE.Group, length: number, isLight: boolean) {
  const axisSpecs: Array<{ dir: [number, number, number]; color: string; label: string }> = [
    { dir: [1, 0, 0], color: isLight ? '#DC2626' : '#F87171', label: '+X' },
    { dir: [0, 1, 0], color: isLight ? '#16A34A' : '#4ADE80', label: '+Y' },
    { dir: [0, 0, 1], color: isLight ? '#0284C7' : '#38BDF8', label: '+Z' },
  ];

  for (const ax of axisSpecs) {
    const [dx, dy, dz] = ax.dir;
    const pts = [
      new THREE.Vector3(-dx * length, -dy * length, -dz * length),
      new THREE.Vector3(dx * length, dy * length, dz * length),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: ax.color, transparent: true, opacity: 0.72 });
    group.add(new THREE.Line(geo, mat));

    const sprite = createAxisLabelSprite(ax.label, ax.color);
    sprite.position.set(dx * (length + 0.38), dy * (length + 0.38), dz * (length + 0.38));
    group.add(sprite);
  }
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.Line | THREE.Points | THREE.Sprite;
    if ('geometry' in mesh && mesh.geometry) {
      mesh.geometry.dispose();
    }
    if ('material' in mesh && mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if ('map' in m && m.map) {
          (m.map as THREE.Texture).dispose();
        }
        m.dispose();
      }
    }
  });
}

export function Orbital3DViewport(props: Orbital3DViewportProps) {
  const {
    mode,
    orbitalDef,
    showNodes,
    showCloud,
    showAxes,
    overlapScenario,
    distanceR,
    antibonding,
    isLight,
  } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Scene graph refs so prop updates rebuild content smoothly without recreating WebGLRenderer
  const sceneRef = useRef<THREE.Scene | null>(null);
  const contentGroupRef = useRef<THREE.Group | null>(null);
  const axesGroupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const isLightRef = useRef(isLight);
  isLightRef.current = isLight;

  // Initialize WebGLRenderer once
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === 'undefined') return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Không khởi tạo được WebGL 3D.');
      return;
    }
    setWebglError(null);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 460);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRenderRef.current();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isLightRef.current ? '#F1F5F9' : '#070B14');

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 150);
    camera.position.set(4.8, 3.2, 5.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.0;
    controls.maxDistance = 18.0;

    // Three-point studio lighting
    const hemi = new THREE.HemisphereLight('#E0F2FE', '#0F172A', 0.9);
    const keyLight = new THREE.DirectionalLight('#FFFBEB', 1.45);
    keyLight.position.set(6, 8, 7);
    const rimLight = new THREE.DirectionalLight('#38BDF8', 0.85);
    rimLight.position.set(-6, -4, -5);
    scene.add(hemi, keyLight, rimLight);

    const axesGroup = new THREE.Group();
    const contentGroup = new THREE.Group();
    scene.add(axesGroup, contentGroup);

    sceneRef.current = scene;
    axesGroupRef.current = axesGroup;
    contentGroupRef.current = contentGroup;
    cameraRef.current = camera;
    controlsRef.current = controls;

    // Coalesced render-on-demand with Software-WebGL pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    let resizeRafId = 0;
    let lastObsW = 0;
    let lastObsH = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const nw = Math.max(Math.floor(entry.contentRect.width), 240);
      const nh = Math.max(Math.floor(entry.contentRect.height), 260);
      if (nw === lastObsW && nh === lastObsH) return;
      lastObsW = nw;
      lastObsH = nh;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh, false);
        requestRender();
      });
    });
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(resizeRafId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      disposeObjectTree(axesGroup);
      disposeObjectTree(contentGroup);
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update background & scene meshes whenever props change
  useEffect(() => {
    const scene = sceneRef.current;
    const contentGroup = contentGroupRef.current;
    const axesGroup = axesGroupRef.current;
    if (!scene || !contentGroup || !axesGroup) return;

    scene.background = new THREE.Color(isLight ? '#F1F5F9' : '#070B14');

    // Rebuild Axes
    disposeObjectTree(axesGroup);
    axesGroup.clear();
    if (showAxes) {
      addAxesWithLabels(axesGroup, mode === 'orbital' ? 3.1 : 3.5, isLight);
    }

    // Rebuild Content
    disposeObjectTree(contentGroup);
    contentGroup.clear();

    const posMat = new THREE.MeshPhysicalMaterial({
      color: '#67E8F9',
      emissive: '#0891B2',
      emissiveIntensity: 0.25,
      roughness: 0.24,
      metalness: 0.05,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });
    const negMat = new THREE.MeshPhysicalMaterial({
      color: '#FACC15',
      emissive: '#CA8A04',
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.05,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });
    const nodeMat = new THREE.MeshStandardMaterial({
      color: '#7F1D1D',
      emissive: '#991B1B',
      emissiveIntensity: 0.12,
      roughness: 0.65,
      transparent: true,
      opacity: isLight ? 0.16 : 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    if (mode === 'orbital') {
      // Glowing tiny nucleus marker at origin
      const nucMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 18, 16),
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          emissive: '#FDE047',
          emissiveIntensity: 0.8,
        })
      );
      contentGroup.add(nucMesh);

      if (orbitalDef.family === 'hybrid') {
        const { majorGeo, minorGeo } = buildHybridLobeGeometry(2.05, 0.45);
        const dirs: THREE.Vector3[] = [];
        if (orbitalDef.id === 'sp') {
          dirs.push(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1));
        } else if (orbitalDef.id === 'sp2') {
          for (let k = 0; k < 3; k++) {
            const a = (k * Math.PI * 2) / 3;
            dirs.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
          }
        } else {
          // sp3 tetrahedral
          dirs.push(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(Math.sqrt(8 / 9), -1 / 3, 0),
            new THREE.Vector3(-Math.sqrt(2 / 9), -1 / 3, Math.sqrt(2 / 3)),
            new THREE.Vector3(-Math.sqrt(2 / 9), -1 / 3, -Math.sqrt(2 / 3))
          );
        }

        const zAxis = new THREE.Vector3(0, 0, 1);
        for (const dir of dirs) {
          const lobeWrap = new THREE.Group();
          const q = new THREE.Quaternion().setFromUnitVectors(zAxis, dir.clone().normalize());
          lobeWrap.quaternion.copy(q);
          lobeWrap.add(new THREE.Mesh(majorGeo.clone(), posMat));
          lobeWrap.add(new THREE.Mesh(minorGeo.clone(), negMat));
          contentGroup.add(lobeWrap);
        }
        majorGeo.dispose();
        minorGeo.dispose();
      } else {
        const baseScale =
          orbitalDef.family === 's' ? 2.15 : orbitalDef.family === 'p' ? 2.3 : orbitalDef.family === 'd' ? 2.35 : 2.3;
        const { posGeo, negGeo } = buildSphericalHarmonicLobeGeometries(orbitalDef.id, baseScale);

        if (orbitalDef.id === '2s') {
          // Outer (+ψ) transparent shell + inner (-ψ) core
          if (posGeo) {
            const outerMat = posMat.clone();
            outerMat.opacity = 0.56;
            outerMat.depthWrite = false;
            contentGroup.add(new THREE.Mesh(posGeo, outerMat));
          }
          const coreGeo = new THREE.SphereGeometry(0.75, 28, 22);
          contentGroup.add(new THREE.Mesh(coreGeo, negMat));
        } else if (orbitalDef.id === '3s') {
          if (posGeo) {
            const outerMat = posMat.clone();
            outerMat.opacity = 0.42;
            outerMat.depthWrite = false;
            contentGroup.add(new THREE.Mesh(posGeo, outerMat));
          }
          const midMat = negMat.clone();
          midMat.opacity = 0.52;
          midMat.depthWrite = false;
          contentGroup.add(new THREE.Mesh(new THREE.SphereGeometry(1.18, 28, 22), midMat));
          contentGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 18), posMat));
        } else if (orbitalDef.id === '3pz') {
          if (posGeo) {
            const outerPosMat = posMat.clone();
            outerPosMat.opacity = 0.62;
            outerPosMat.depthWrite = false;
            contentGroup.add(new THREE.Mesh(posGeo, outerPosMat));
          }
          if (negGeo) {
            const outerNegMat = negMat.clone();
            outerNegMat.opacity = 0.62;
            outerNegMat.depthWrite = false;
            contentGroup.add(new THREE.Mesh(negGeo, outerNegMat));
          }
          const { posGeo: innerPos, negGeo: innerNeg } = buildSphericalHarmonicLobeGeometries('2pz', 0.92);
          if (innerPos) contentGroup.add(new THREE.Mesh(innerPos, negMat));
          if (innerNeg) contentGroup.add(new THREE.Mesh(innerNeg, posMat));
        } else {
          if (posGeo) contentGroup.add(new THREE.Mesh(posGeo, posMat));
          if (negGeo) contentGroup.add(new THREE.Mesh(negGeo, negMat));
        }

        // Nodal surfaces (cones / planes / radial spheres)
        if (showNodes) {
          if (orbitalDef.id === '2s' || orbitalDef.id === '3pz') {
            contentGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 24), nodeMat));
          } else if (orbitalDef.id === '3s') {
            contentGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.75, 28, 20), nodeMat));
            contentGroup.add(new THREE.Mesh(new THREE.SphereGeometry(1.42, 32, 24), nodeMat));
          }

          if (orbitalDef.id === '2pz' || orbitalDef.id === '3pz') {
            const pl = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), nodeMat);
            contentGroup.add(pl);
          } else if (orbitalDef.id === '2px') {
            const pl = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), nodeMat);
            pl.rotation.y = Math.PI / 2;
            contentGroup.add(pl);
          } else if (orbitalDef.id === '2py') {
            const pl = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), nodeMat);
            pl.rotation.x = Math.PI / 2;
            contentGroup.add(pl);
          } else if (orbitalDef.id === '3dz2') {
            // Double cone at θ = arccos(1/sqrt(3)) ≈ 54.7356° along Z axis
            const hCone = 2.05;
            const rCone = hCone * Math.SQRT2;
            const coneGeoTop = new THREE.ConeGeometry(rCone, hCone, 48, 1, true);
            coneGeoTop.translate(0, -hCone / 2, 0);
            coneGeoTop.rotateX(-Math.PI / 2);
            const coneGeoBot = new THREE.ConeGeometry(rCone, hCone, 48, 1, true);
            coneGeoBot.translate(0, -hCone / 2, 0);
            coneGeoBot.rotateX(Math.PI / 2);
            contentGroup.add(new THREE.Mesh(coneGeoTop, nodeMat), new THREE.Mesh(coneGeoBot, nodeMat));
          } else if (
            orbitalDef.id === '3dxz' ||
            orbitalDef.id === '3dyz' ||
            orbitalDef.id === '3dxy' ||
            orbitalDef.id === '3dx2y2'
          ) {
            const p1 = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), nodeMat);
            const p2 = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), nodeMat);
            if (orbitalDef.id === '3dxz') {
              p1.rotation.y = Math.PI / 2;
            } else if (orbitalDef.id === '3dyz') {
              p1.rotation.x = Math.PI / 2;
            } else if (orbitalDef.id === '3dxy') {
              p1.rotation.y = Math.PI / 2;
              p2.rotation.x = Math.PI / 2;
            } else {
              // x^2 - y^2 nodal planes: y = x and y = -x
              p1.rotation.y = Math.PI / 2;
              p1.rotation.x = Math.PI / 4;
              p2.rotation.y = Math.PI / 2;
              p2.rotation.x = -Math.PI / 4;
            }
            contentGroup.add(p1, p2);
          } else if (orbitalDef.id === '4fz3') {
            // XY plane + cones at cos^2(theta) = 3/5 => tan(theta) = sqrt(2/3)
            contentGroup.add(new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), nodeMat));
            const hCone = 2.1;
            const rCone = hCone * Math.sqrt(2 / 3);
            const cTop = new THREE.ConeGeometry(rCone, hCone, 48, 1, true);
            cTop.translate(0, -hCone / 2, 0);
            cTop.rotateX(-Math.PI / 2);
            const cBot = new THREE.ConeGeometry(rCone, hCone, 48, 1, true);
            cBot.translate(0, -hCone / 2, 0);
            cBot.rotateX(Math.PI / 2);
            contentGroup.add(new THREE.Mesh(cTop, nodeMat), new THREE.Mesh(cBot, nodeMat));
          } else if (orbitalDef.family === 'f') {
            // Representative angular nodal plane highlight for f orbitals
            const p1 = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), nodeMat);
            const p2 = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), nodeMat);
            const p3 = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), nodeMat);
            p2.rotation.y = Math.PI / 2;
            p3.rotation.x = Math.PI / 2;
            contentGroup.add(p1, p2, p3);
          }
        }
      }

      // Optional Probability Density Cloud |ψ|²
      if (showCloud) {
        const { positions, colors } = buildOrbitalCloudPositions(orbitalDef, 2000);
        const cloudGeo = new THREE.BufferGeometry();
        cloudGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        cloudGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const cloudMat = new THREE.PointsMaterial({
          size: 0.055,
          vertexColors: true,
          transparent: true,
          opacity: 0.82,
        });
        contentGroup.add(new THREE.Points(cloudGeo, cloudMat));
      }
    } else {
      // OVERLAP & BOND FORMATION MODE (along Z axis: Atom A at -z, Atom B at +z)
      // Scale Angstrom distance nicely to Three.js scene units
      const halfSep = Math.max(0.32, distanceR * 0.92);
      const { overlapIntegral } = evaluateOverlapState(overlapScenario, distanceR, antibonding);

      const nucGeo = new THREE.SphereGeometry(0.18, 22, 18);
      const nucMatLeft = new THREE.MeshStandardMaterial({ color: '#F43F5E', roughness: 0.35 });
      const nucMatRight = new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.35 });

      const leftGroup = new THREE.Group();
      leftGroup.position.set(0, 0, -halfSep);
      const rightGroup = new THREE.Group();
      rightGroup.position.set(0, 0, halfSep);

      leftGroup.add(new THREE.Mesh(nucGeo, nucMatLeft));
      rightGroup.add(new THREE.Mesh(nucGeo, nucMatRight));

      const leftMatPos = posMat.clone();
      const leftMatNeg = negMat.clone();
      // When antibonding is active, invert phase of Right atom so opposite signs meet!
      const rightMatPos = antibonding ? negMat.clone() : posMat.clone();
      const rightMatNeg = antibonding ? posMat.clone() : negMat.clone();

      const addOrbitalToAtom = (
        targetGroup: THREE.Group,
        kind: OverlapScenario['leftOrbitalKind'],
        isRightSide: boolean,
        matPos: THREE.MeshPhysicalMaterial,
        matNeg: THREE.MeshPhysicalMaterial
      ) => {
        if (kind === 's') {
          const sGeo = new THREE.SphereGeometry(1.18, 36, 28);
          targetGroup.add(new THREE.Mesh(sGeo, matPos));
          return;
        }
        if (kind === 'pz') {
          const { posGeo, negGeo } = buildSphericalHarmonicLobeGeometries('2pz', 1.65, 52, 36);
          if (isRightSide) {
            // Right p_z points +ψ inward (-Z) toward left atom
            if (posGeo) targetGroup.add(new THREE.Mesh(posGeo, matNeg));
            if (negGeo) targetGroup.add(new THREE.Mesh(negGeo, matPos));
          } else {
            if (posGeo) targetGroup.add(new THREE.Mesh(posGeo, matPos));
            if (negGeo) targetGroup.add(new THREE.Mesh(negGeo, matNeg));
          }
          return;
        }
        if (kind === 'px') {
          const { posGeo, negGeo } = buildSphericalHarmonicLobeGeometries('2px', 1.68, 52, 36);
          if (posGeo) targetGroup.add(new THREE.Mesh(posGeo, matPos));
          if (negGeo) targetGroup.add(new THREE.Mesh(negGeo, matNeg));
          return;
        }
        if (kind === 'dxy') {
          const { posGeo, negGeo } = buildSphericalHarmonicLobeGeometries('3dxy', 1.75, 58, 40);
          if (posGeo) targetGroup.add(new THREE.Mesh(posGeo, matPos));
          if (negGeo) targetGroup.add(new THREE.Mesh(negGeo, matNeg));
          return;
        }
        if (kind === 'sp2_plus_p') {
          // Sigma sp2 lobe pointing toward bond center + lateral pi px orbital
          const { majorGeo, minorGeo } = buildHybridLobeGeometry(1.45, 0.35);
          const sigmaWrap = new THREE.Group();
          if (isRightSide) sigmaWrap.rotation.y = Math.PI;
          sigmaWrap.add(new THREE.Mesh(majorGeo, matPos), new THREE.Mesh(minorGeo, matNeg));
          targetGroup.add(sigmaWrap);

          const piPosMat = matPos.clone();
          piPosMat.color.set(antibonding ? '#F472B6' : '#34D399');
          piPosMat.opacity = 0.62;
          const piNegMat = matNeg.clone();
          piNegMat.color.set('#FB923C');
          piNegMat.opacity = 0.62;
          const { posGeo, negGeo } = buildSphericalHarmonicLobeGeometries('2px', 1.62, 48, 34);
          if (posGeo) targetGroup.add(new THREE.Mesh(posGeo, piPosMat));
          if (negGeo) targetGroup.add(new THREE.Mesh(negGeo, piNegMat));
          return;
        }
        if (kind === 'sp_plus_2p') {
          const { majorGeo, minorGeo } = buildHybridLobeGeometry(1.38, 0.32);
          const sigmaWrap = new THREE.Group();
          if (isRightSide) sigmaWrap.rotation.y = Math.PI;
          sigmaWrap.add(new THREE.Mesh(majorGeo, matPos), new THREE.Mesh(minorGeo, matNeg));
          targetGroup.add(sigmaWrap);

          const piXPos = matPos.clone();
          piXPos.color.set('#34D399');
          piXPos.opacity = 0.52;
          const piXNeg = matNeg.clone();
          piXNeg.color.set('#FB923C');
          piXNeg.opacity = 0.52;
          const { posGeo: px1, negGeo: px2 } = buildSphericalHarmonicLobeGeometries('2px', 1.55, 44, 30);
          if (px1) targetGroup.add(new THREE.Mesh(px1, piXPos));
          if (px2) targetGroup.add(new THREE.Mesh(px2, piXNeg));

          const piYPos = matPos.clone();
          piYPos.color.set('#A78BFA');
          piYPos.opacity = 0.52;
          const piYNeg = matNeg.clone();
          piYNeg.color.set('#F472B6');
          piYNeg.opacity = 0.52;
          const { posGeo: py1, negGeo: py2 } = buildSphericalHarmonicLobeGeometries('2py', 1.55, 44, 30);
          if (py1) targetGroup.add(new THREE.Mesh(py1, piYPos));
          if (py2) targetGroup.add(new THREE.Mesh(py2, piYNeg));
        }
      };

      addOrbitalToAtom(leftGroup, overlapScenario.leftOrbitalKind, false, leftMatPos, leftMatNeg);
      addOrbitalToAtom(rightGroup, overlapScenario.rightOrbitalKind, true, rightMatPos, rightMatNeg);
      contentGroup.add(leftGroup, rightGroup);

      // Internuclear bond axis guide line
      const axisPts = [
        new THREE.Vector3(0, 0, -halfSep - 1.2),
        new THREE.Vector3(0, 0, halfSep + 1.2),
      ];
      const axisGeo = new THREE.BufferGeometry().setFromPoints(axisPts);
      contentGroup.add(
        new THREE.Line(
          axisGeo,
          new THREE.LineDashedMaterial({
            color: isLight ? '#475569' : '#94A3B8',
            dashSize: 0.16,
            gapSize: 0.1,
          })
        )
      );

      // Constructive overlap bridge glow OR destructive antibonding nodal plane
      if (overlapIntegral > 0.12) {
        if (antibonding) {
          const antiNode = new THREE.Mesh(
            new THREE.PlaneGeometry(3.2, 3.2),
            new THREE.MeshStandardMaterial({
              color: '#EF4444',
              transparent: true,
              opacity: 0.28,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
          );
          contentGroup.add(antiNode);
        } else {
          const bridgeMat = new THREE.MeshPhysicalMaterial({
            color: '#22D3EE',
            emissive: '#06B6D4',
            emissiveIntensity: 0.75 * overlapIntegral,
            transparent: true,
            opacity: 0.35 * overlapIntegral,
            depthWrite: false,
            roughness: 0.2,
          });
          if (overlapScenario.bondType === 'sigma' || overlapScenario.bondType === 'double' || overlapScenario.bondType === 'triple') {
            const coreBridge = new THREE.Mesh(
              new THREE.SphereGeometry(0.68 * Math.min(1, 0.45 + overlapIntegral * 0.75), 24, 18),
              bridgeMat
            );
            coreBridge.scale.set(0.85, 0.85, 1.35);
            contentGroup.add(coreBridge);
          }
          if (overlapScenario.bondType === 'pi' || overlapScenario.bondType === 'double' || overlapScenario.bondType === 'triple') {
            const topBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, halfSep * 1.15, 8, 16), bridgeMat);
            topBridge.rotation.x = Math.PI / 2;
            topBridge.position.set(0.95, 0, 0);
            const botBridge = topBridge.clone();
            botBridge.position.set(-0.95, 0, 0);
            contentGroup.add(topBridge, botBridge);
          }
          if (overlapScenario.bondType === 'delta') {
            for (const [ox, oy] of [
              [0.85, 0.85],
              [-0.85, 0.85],
              [0.85, -0.85],
              [-0.85, -0.85],
            ]) {
              const dBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, halfSep * 1.1, 6, 12), bridgeMat);
              dBridge.rotation.x = Math.PI / 2;
              dBridge.position.set(ox, oy, 0);
              contentGroup.add(dBridge);
            }
          }
        }
      }

      // Nodal planes along bond axis for pi and delta overlaps
      if (showNodes && !antibonding) {
        if (overlapScenario.nodalPlanesContainingAxis >= 1) {
          const nPlane1 = new THREE.Mesh(new THREE.PlaneGeometry(3.4, halfSep * 2 + 2.4), nodeMat);
          nPlane1.rotation.y = Math.PI / 2;
          contentGroup.add(nPlane1);
        }
        if (overlapScenario.nodalPlanesContainingAxis >= 2) {
          const nPlane2 = new THREE.Mesh(new THREE.PlaneGeometry(3.4, halfSep * 2 + 2.4), nodeMat);
          nPlane2.rotation.x = Math.PI / 2;
          contentGroup.add(nPlane2);
        }
      }
    }

    posMat.dispose();
    negMat.dispose();
    nodeMat.dispose();
    requestRenderRef.current();
  }, [
    mode,
    orbitalDef,
    showNodes,
    showCloud,
    showAxes,
    overlapScenario,
    distanceR,
    antibonding,
    isLight,
  ]);

  return (
    <div
      className={`relative overflow-hidden rounded-xl border ${
        isLight ? 'border-slate-300 bg-slate-100' : 'border-cyan-500/25 bg-[#070B14]'
      }`}
    >
      {/* Top Floating Quantum Telemetry Readout */}
      <div className="pointer-events-none absolute left-3 right-3 top-2.5 z-10 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
        <div
          className={`rounded px-2 py-0.5 ${
            isLight ? 'bg-white/85 text-slate-800' : 'bg-[#070B14]/80 text-slate-200'
          }`}
        >
          {mode === 'orbital'
            ? `${orbitalDef.symbolTag} · ${orbitalDef.mlLabel} · ${orbitalDef.occupancyText}`
            : `${overlapScenario.shortTag} · ${overlapScenario.exampleFormula} · R = ${distanceR.toFixed(2)} Å`}
        </div>
        <div className={isLight ? 'text-slate-600' : 'text-slate-400'}>
          Kéo xoay · Chuột phải pan · Cuộn zoom
        </div>
      </div>

      {/* Dedicated Empty Mount Container for WebGL Canvas */}
      <div ref={containerRef} className="h-[480px] w-full sm:h-[540px]" />

      {/* Bottom Floating Phase / Node Readout */}
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
        <div
          className={`rounded px-2 py-0.5 ${
            isLight ? 'bg-white/85 text-slate-800' : 'bg-[#070B14]/80 text-slate-300'
          }`}
        >
          <span>Pha: </span>
          <span className="font-bold text-cyan-400">+ψ</span>
          <span> / </span>
          <span className="font-bold text-amber-400">−ψ</span>
          <span className="mx-2 opacity-40">·</span>
          {mode === 'orbital' ? (
            <span className="text-rose-400">
              Nút: {orbitalDef.radialNodes}R + {orbitalDef.angularNodes}A
            </span>
          ) : (
            <span className={antibonding ? 'text-rose-400' : 'text-emerald-400'}>
              {antibonding
                ? 'Phản liên kết (*)'
                : `Mặt nút chứa trục: ${overlapScenario.nodalPlanesContainingAxis}`}
            </span>
          )}
        </div>
        <div className={isLight ? 'text-slate-600' : 'text-slate-400'}>
          {mode === 'orbital'
            ? `Hàm sóng Hydro n=${orbitalDef.n}, ℓ=${orbitalDef.l}`
            : 'Mô phỏng xen phủ 3D & thế năng Morse'}
        </div>
      </div>

      {(webglError || contextLost) && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#070B14]/90 p-6 text-center text-xs text-amber-300">
          {webglError || 'Ngữ cảnh WebGL tạm gián đoạn — đang chờ khôi phục.'}
        </div>
      )}
    </div>
  );
}
