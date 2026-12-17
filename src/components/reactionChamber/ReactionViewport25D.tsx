import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Maximize2, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  BondChangeState,
  ChamberCameraState,
  ChamberViewSettings,
  CompiledReactionSimulation,
  EvaluatedAtomFrame,
  EvaluatedBondFrame,
  EvaluatedSimulationFrame,
  SimMoleculeGroup,
  Vec3,
} from '../../chemistry/reactionChamber/simulation/types';

interface ReactionViewport25DProps {
  simulation: CompiledReactionSimulation;
  frame: EvaluatedSimulationFrame;
  camera: ChamberCameraState;
  onCameraChange: (next: ChamberCameraState) => void;
  onResetCamera: () => void;
  viewSettings: ChamberViewSettings;
  selectedAtomUid: string | null;
  selectedBondUid: string | null;
  selectedMoleculeUid: string | null;
  onSelectAtom: (atomUid: string | null) => void;
  onSelectBond: (bondUid: string | null) => void;
  onSelectMolecule: (moleculeUid: string | null) => void;
  clockSec: number;
}

interface ProjectedPoint {
  sx: number;
  sy: number;
  sz: number;
  scale: number;
}

function project25D(
  pos: Vec3,
  camera: ChamberCameraState,
  width: number,
  height: number,
  visualOffset?: { dx: number; dy: number }
): ProjectedPoint {
  const vx = pos.x + (visualOffset?.dx ?? 0);
  const vy = pos.y + (visualOffset?.dy ?? 0);
  const vz = pos.z;

  const yaw = (camera.yawDeg * Math.PI) / 180;
  const tilt = (camera.tiltDeg * Math.PI) / 180;

  // Rotate around Y (yaw)
  const x1 = vx * Math.cos(yaw) + vz * Math.sin(yaw);
  const z1 = -vx * Math.sin(yaw) + vz * Math.cos(yaw);

  // Rotate around X (2.5D tilt)
  const y2 = vy * Math.cos(tilt) - z1 * Math.sin(tilt);
  const z2 = vy * Math.sin(tilt) + z1 * Math.cos(tilt);

  // Perspective scale
  const focal = 720;
  const persp = focal / Math.max(220, focal - z2);
  const scale = camera.zoom * persp;

  return {
    sx: width * 0.5 + camera.panX + x1 * scale,
    sy: height * 0.5 + camera.panY + y2 * scale,
    sz: z2,
    scale,
  };
}

function formatChargeBadge(charge: number): string {
  if (charge === 0) return '';
  if (charge === 1) return '+';
  if (charge === -1) return '−';
  return charge > 0 ? `${charge}+` : `${Math.abs(charge)}−`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [148, 163, 184];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [Number.isFinite(r) ? r : 148, Number.isFinite(g) ? g : 163, Number.isFinite(b) ? b : 184];
}

function shadeColor(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  if (factor >= 1) {
    const t = factor - 1;
    return `rgb(${clamp(r + (255 - r) * t)}, ${clamp(g + (255 - g) * t)}, ${clamp(b + (255 - b) * t)})`;
  }
  return `rgb(${clamp(r * factor)}, ${clamp(g * factor)}, ${clamp(b * factor)})`;
}

// Cached 2.5D shaded CPK sphere sprites keyed by hex color (eliminates per-atom createRadialGradient every frame)
const SPRITE_SIZE = 128;
const SPRITE_RADIUS = 56;
const SPRITE_RATIO = SPRITE_SIZE / (SPRITE_RADIUS * 2);
const _atomSpriteCache = new Map<string, HTMLCanvasElement>();

function getAtomSprite(cpkColor: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  let sprite = _atomSpriteCache.get(cpkColor);
  if (sprite) return sprite;

  sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (!sctx) return null;

  const cx = SPRITE_SIZE * 0.5;
  const cy = SPRITE_SIZE * 0.5;
  const grad = sctx.createRadialGradient(
    cx - SPRITE_RADIUS * 0.34,
    cy - SPRITE_RADIUS * 0.34,
    SPRITE_RADIUS * 0.08,
    cx,
    cy,
    SPRITE_RADIUS
  );
  grad.addColorStop(0, shadeColor(cpkColor, 1.55));
  grad.addColorStop(0.55, cpkColor);
  grad.addColorStop(1, shadeColor(cpkColor, 0.42));

  sctx.beginPath();
  sctx.arc(cx, cy, SPRITE_RADIUS, 0, Math.PI * 2);
  sctx.fillStyle = grad;
  sctx.fill();
  sctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
  sctx.lineWidth = 2.2;
  sctx.stroke();

  if (_atomSpriteCache.size >= 64) {
    const oldest = _atomSpriteCache.keys().next().value;
    if (oldest !== undefined) _atomSpriteCache.delete(oldest);
  }
  _atomSpriteCache.set(cpkColor, sprite);
  return sprite;
}

function bondStrokeColor(highlight: BondChangeState): string {
  switch (highlight) {
    case 'BREAKING':
      return '#FB7185'; // Rose highlight for breaking bond
    case 'FORMING':
      return '#34D399'; // Emerald highlight for newly forming bond
    case 'ORDER_INCREASE':
    case 'ORDER_DECREASE':
      return '#FBBF24'; // Amber highlight for bond order change
    case 'IONIC_ASSOCIATION':
      return '#38BDF8'; // Sky cyan for ionic lattice association
    default:
      return '#94A3B8';
  }
}

export function ReactionViewport25D({
  simulation,
  frame,
  camera,
  onCameraChange,
  onResetCamera,
  viewSettings,
  selectedAtomUid,
  selectedBondUid,
  selectedMoleculeUid,
  onSelectAtom,
  onSelectBond,
  onSelectMolecule,
  clockSec,
}: ReactionViewport25DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 780, height: 500 });
  const [dragMode, setDragMode] = useState<'pan' | 'visual_move'>('pan');
  const [visualOffsets, setVisualOffsets] = useState<Record<string, { dx: number; dy: number }>>({});
  const [hoverWorld, setHoverWorld] = useState<{ x: number; y: number } | null>(null);

  const pointerDragRef = useRef<{
    active: boolean;
    mode: 'pan' | 'molecule';
    targetMoleculeUid: string | null;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    startDx: number;
    startDy: number;
    moved: boolean;
  } | null>(null);

  // Clear visual offsets whenever switching reactions
  useEffect(() => {
    setVisualOffsets({});
  }, [simulation.reaction_id]);

  // Measure viewport cleanly (deferred to rAF to prevent ResizeObserver loop errors)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let rafId = 0;
    let lastW = 0;
    let lastH = 0;
    const applyMeasure = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w > 80 && h > 80 && (w !== lastW || h !== lastH)) {
        lastW = w;
        lastH = h;
        setSize({ width: w, height: h });
      }
    };
    applyMeasure();
    const ro = new ResizeObserver(() => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        applyMeasure();
      });
    });
    ro.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Build projected atom & molecule coordinates shared identically between Canvas 2D and SVG Overlay
  const projectedAtoms = useMemo(() => {
    const map = new Map<
      string,
      { atomFrame: EvaluatedAtomFrame; proj: ProjectedPoint; molecule: SimMoleculeGroup | null }
    >();
    const molByAtom = new Map<string, SimMoleculeGroup>();
    const activeGroups = simulation.molecules.filter((m) =>
      frame.active_molecule_group_uids.includes(m.group_uid)
    );
    // Prefer product grouping once products are active so labels reflect newly formed species
    const orderedGroups = [...activeGroups].sort((a, b) => {
      const score = (m: SimMoleculeGroup) => (m.active_phase === 'products' ? 2 : m.active_phase === 'always' ? 1 : 0);
      return score(a) - score(b);
    });
    for (const m of orderedGroups) {
      for (const uid of m.atom_uids) molByAtom.set(uid, m);
    }

    const isRepMode = simulation.molecules.some((m) => m.group_uid.startsWith('eq_rep_'));
    for (const af of frame.atoms) {
      const mol = molByAtom.get(af.atom.atom_uid) ?? null;
      if (isRepMode && !mol) continue;
      const offsetKey = mol?.group_uid ?? af.atom.originating_molecule_uid;
      const proj = project25D(af.pos, camera, size.width, size.height, visualOffsets[offsetKey]);
      map.set(af.atom.atom_uid, { atomFrame: af, proj, molecule: mol });
    }
    return map;
  }, [frame, camera, size.width, size.height, visualOffsets, simulation.molecules]);

  const sortedAtomEntries = useMemo(() => {
    return Array.from(projectedAtoms.values()).sort((a, b) => a.proj.sz - b.proj.sz);
  }, [projectedAtoms]);

  const moleculeBadges = useMemo(() => {
    const activeGroups = simulation.molecules.filter((m) =>
      frame.active_molecule_group_uids.includes(m.group_uid)
    );
    return activeGroups
      .map((mol) => {
        const pts = mol.atom_uids
          .map((uid) => projectedAtoms.get(uid)?.proj)
          .filter((p): p is ProjectedPoint => Boolean(p));
        if (pts.length === 0) return null;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const p of pts) {
          minX = Math.min(minX, p.sx);
          maxX = Math.max(maxX, p.sx);
          minY = Math.min(minY, p.sy);
          maxY = Math.max(maxY, p.sy);
        }
        return {
          mol,
          cx: (minX + maxX) / 2,
          topY: minY - 26,
          bottomY: maxY + 28,
          width: Math.max(54, maxX - minX + 46),
          height: Math.max(54, maxY - minY + 46),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [simulation.molecules, frame.active_molecule_group_uids, projectedAtoms]);

  const bgCacheRef = useRef<{ width: number; height: number; dpr: number; canvas: HTMLCanvasElement } | null>(null);
  const hoverWorldRef = useRef<{ x: number; y: number } | null>(null);
  const lastHoverEmitRef = useRef(0);
  const ambientClockRef = useRef(clockSec);
  const dprRef = useRef(1);

  const drawStateRef = useRef({
    size,
    frame,
    sortedAtomEntries,
    projectedAtoms,
    viewSettings,
    selectedAtomUid,
    selectedBondUid,
    selectedMoleculeUid,
    clockSec,
  });
  drawStateRef.current = {
    size,
    frame,
    sortedAtomEntries,
    projectedAtoms,
    viewSettings,
    selectedAtomUid,
    selectedBondUid,
    selectedMoleculeUid,
    clockSec,
  };

  // Resize canvas backing store ONLY when container size changes (cap DPR <= 1.5)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    dprRef.current = dpr;
    const targetW = Math.max(1, Math.round(size.width * dpr));
    const targetH = Math.max(1, Math.round(size.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }, [size.width, size.height]);

  // =========================================================================
  // CANVAS 2D RENDER FUNCTION (2.5D sprites, cached backdrop, depth shadows)
  // =========================================================================
  const drawCanvas = (effectiveClock: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const {
      size: curSize,
      frame: curFrame,
      sortedAtomEntries: curSortedAtoms,
      projectedAtoms: curProjectedAtoms,
      viewSettings: curSettings,
      selectedAtomUid: curSelAtom,
      selectedBondUid: curSelBond,
      selectedMoleculeUid: curSelMol,
    } = drawStateRef.current;
    const dpr = dprRef.current;

    // 1. Static grid + vessel outline cached in offscreen canvas per (width, height, dpr)
    const vesselLeft = 34;
    const vesselRight = curSize.width - 34;
    const vesselTop = 58;
    const vesselBottom = curSize.height - 26;
    const meniscusY = vesselTop + 34;
    const vesselW = vesselRight - vesselLeft;
    const vesselH = vesselBottom - vesselTop;

    let bgCache = bgCacheRef.current;
    if (
      !bgCache ||
      bgCache.width !== curSize.width ||
      bgCache.height !== curSize.height ||
      bgCache.dpr !== dpr
    ) {
      const bgCanvas = document.createElement('canvas');
      bgCanvas.width = Math.max(1, Math.round(curSize.width * dpr));
      bgCanvas.height = Math.max(1, Math.round(curSize.height * dpr));
      const bctx = bgCanvas.getContext('2d');
      if (bctx) {
        bctx.scale(dpr, dpr);
        bctx.strokeStyle = 'rgba(34, 211, 238, 0.045)';
        bctx.lineWidth = 1;
        const gridStep = 32;
        bctx.beginPath();
        for (let x = 0; x < curSize.width; x += gridStep) {
          bctx.moveTo(x, 0);
          bctx.lineTo(x, curSize.height);
        }
        for (let y = 0; y < curSize.height; y += gridStep) {
          bctx.moveTo(0, y);
          bctx.lineTo(curSize.width, y);
        }
        bctx.stroke();

        bctx.beginPath();
        bctx.roundRect(vesselLeft, vesselTop, vesselW, vesselH, 18);
        bctx.fillStyle = 'rgba(7, 14, 31, 0.55)';
        bctx.fill();
        bctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
        bctx.lineWidth = 1.25;
        bctx.stroke();
      }
      bgCache = { width: curSize.width, height: curSize.height, dpr, canvas: bgCanvas };
      bgCacheRef.current = bgCache;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, curSize.width, curSize.height);
    ctx.drawImage(bgCache.canvas, 0, 0, curSize.width, curSize.height);

    // 2. Reaction Chamber Vessel Bulk Solution Color Layer
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(vesselLeft, vesselTop, vesselW, vesselH, 18);
    ctx.clip();

    // Solution color fill below meniscus
    const [sr, sg, sb, sa] = curFrame.physical_effects.solution_rgba;
    const solGrad = ctx.createLinearGradient(0, meniscusY, 0, vesselBottom);
    solGrad.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, ${Math.max(0.02, sa * 0.78)})`);
    solGrad.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, ${Math.min(0.45, sa * 1.25)})`);
    ctx.fillStyle = solGrad;
    ctx.fillRect(vesselLeft, meniscusY, vesselW, vesselBottom - meniscusY);

    // Subtle 2.5D floor plane shadow band
    const floorGrad = ctx.createLinearGradient(0, vesselBottom - 62, 0, vesselBottom);
    floorGrad.addColorStop(0, 'rgba(4, 8, 20, 0)');
    floorGrad.addColorStop(1, 'rgba(4, 8, 20, 0.45)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(vesselLeft, vesselBottom - 62, vesselW, 62);

    // Meniscus highlight
    ctx.beginPath();
    ctx.moveTo(vesselLeft, meniscusY);
    ctx.quadraticCurveTo(curSize.width * 0.5, meniscusY + 7, vesselRight, meniscusY);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 3. Solvent H2O background layer (when toggled on and reaction involves aqueous medium)
    if (curSettings.showSolvent && curFrame.physical_effects.solvent_behavior !== 'none') {
      const solventCount = 12;
      for (let i = 0; i < solventCount; i++) {
        const seedX = ((i * 197 + 83) % 100) / 100;
        const seedY = ((i * 313 + 47) % 100) / 100;
        const driftX = Math.sin(effectiveClock * 0.6 + i * 1.3) * 14;
        const driftY = Math.cos(effectiveClock * 0.5 + i * 1.9) * 10;
        const sx = vesselLeft + 44 + seedX * Math.max(80, vesselW - 88) + driftX;
        const sy = meniscusY + 34 + seedY * Math.max(80, vesselBottom - meniscusY - 76) + driftY;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.sin(effectiveClock * 0.4 + i) * 0.4 + i * 0.5);
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-8, 6);
        ctx.lineTo(0, 0);
        ctx.lineTo(8, 6);
        ctx.stroke();
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.arc(-8, 6, 2.8, 0, Math.PI * 2);
        ctx.arc(8, 6, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 4. Physical Observation Visual FX (when toggled on)
    if (curSettings.showObservations) {
      const exo = curFrame.physical_effects.exothermic_intensity;
      if (exo > 0.05) {
        for (let r = 0; r < 3; r++) {
          const wave = (effectiveClock * 0.65 + r * 0.33) % 1;
          const rad = 40 + wave * 185;
          ctx.beginPath();
          ctx.arc(curSize.width * 0.5, curSize.height * 0.52, rad, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(251, 146, 60, ${(1 - wave) * 0.22 * exo})`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      const precip = curFrame.physical_effects.precipitate_intensity;
      if (precip > 0.05) {
        const pr = curFrame.physical_effects.precipitate_rgba ?? [248, 250, 252, 0.85];
        const count = Math.round(28 * precip);
        ctx.fillStyle = `rgba(${pr[0]}, ${pr[1]}, ${pr[2]}, ${pr[3]})`;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.lineWidth = 0.8;
        for (let i = 0; i < count; i++) {
          const px = curSize.width * 0.5 + Math.sin(i * 2.37) * 115 + Math.cos(effectiveClock + i) * 4;
          const settleY = lerpNum(meniscusY + 90 + (i % 7) * 18, vesselBottom - 18 - (i % 4) * 7, precip);
          const py = settleY + Math.sin(effectiveClock * 1.3 + i) * (1 - precip * 0.7) * 4;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(i * 0.7);
          ctx.fillRect(-4, -4, 8, 8);
          ctx.strokeRect(-4, -4, 8, 8);
          ctx.restore();
        }
      }

      const cuDep = curFrame.physical_effects.metal_deposit_intensity;
      if (cuDep > 0.05) {
        const latCenter = curProjectedAtoms.get('fe_lat2')?.proj;
        if (latCenter) {
          const depGrad = ctx.createRadialGradient(
            latCenter.sx,
            latCenter.sy - 14 * latCenter.scale,
            4,
            latCenter.sx,
            latCenter.sy - 6 * latCenter.scale,
            68 * latCenter.scale
          );
          depGrad.addColorStop(0, `rgba(217, 119, 6, ${0.38 * cuDep})`);
          depGrad.addColorStop(1, 'rgba(217, 119, 6, 0)');
          ctx.fillStyle = depGrad;
          ctx.beginPath();
          ctx.arc(latCenter.sx, latCenter.sy - 10 * latCenter.scale, 68 * latCenter.scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const gas = curFrame.physical_effects.gas_bubbles_intensity;
      if (gas > 0.05) {
        const bubbleCount = Math.round(18 * gas);
        for (let i = 0; i < bubbleCount; i++) {
          const cycle = (effectiveClock * 0.55 + i * 0.17) % 1;
          const bx = curSize.width * 0.42 + Math.sin(i * 3.1 + cycle * 4) * 58;
          const by = lerpNum(curSize.height * 0.56, vesselTop + 10, cycle);
          const br = 3.5 + (i % 4) * 2.2;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(224, 242, 254, ${0.14 * (1 - cycle * 0.4)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(186, 230, 253, ${0.55 * (1 - cycle * 0.35)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }
    }

    // 5. Ambient 2.5D Floor Shadows under atoms (batched path)
    ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
    ctx.beginPath();
    for (const entry of curSortedAtoms) {
      const { atomFrame, proj } = entry;
      const r = atomFrame.atom.radius * proj.scale;
      const shadowY = Math.min(vesselBottom - 10, proj.sy + 38 * proj.scale);
      ctx.moveTo(proj.sx + r * 0.9, shadowY);
      ctx.ellipse(proj.sx, shadowY, r * 0.9, r * 0.32, 0, 0, Math.PI * 2);
    }
    ctx.fill();

    // 6. Depth-sorted 2.5D Bonds (when toggled on)
    if (curSettings.showBonds) {
      const bondDrawList = curFrame.bonds
        .filter((bf) => bf.visible && bf.opacity > 0.02)
        .map((bf) => {
          const a = curProjectedAtoms.get(bf.bond.atom_uid_a);
          const b = curProjectedAtoms.get(bf.bond.atom_uid_b);
          if (!a || !b) return null;
          return { bf, a, b, avgZ: (a.proj.sz + b.proj.sz) * 0.5 };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((u, v) => u.avgZ - v.avgZ);

      for (const item of bondDrawList) {
        const { bf, a, b } = item;
        const ax = a.proj.sx;
        const ay = a.proj.sy;
        const bx = b.proj.sx;
        const by = b.proj.sy;
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const isSelected = curSelBond === bf.bond.bond_uid;
        const color = isSelected ? '#22D3EE' : bondStrokeColor(bf.highlight);

        ctx.save();
        ctx.globalAlpha = bf.opacity;
        if (bf.highlight === 'BREAKING' || bf.highlight === 'IONIC_ASSOCIATION' || bf.bond.is_dative) {
          ctx.setLineDash([6, 5]);
        }

        const drawCylinder = (ox: number, oy: number, width: number) => {
          if (bf.highlight !== 'UNCHANGED' || isSelected) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width + 5;
            ctx.globalAlpha = bf.opacity * 0.25;
            ctx.beginPath();
            ctx.moveTo(ax + ox, ay + oy);
            ctx.lineTo(bx + ox, by + oy);
            ctx.stroke();
            ctx.globalAlpha = bf.opacity;
          }
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ax + ox, ay + oy);
          ctx.lineTo(bx + ox, by + oy);
          ctx.stroke();
        };

        const avgScale = (a.proj.scale + b.proj.scale) * 0.5;
        if (bf.order >= 2) {
          const sep = 4.2 * avgScale;
          drawCylinder(nx * sep, ny * sep, 3.2 * avgScale);
          drawCylinder(-nx * sep, -ny * sep, 3.2 * avgScale);
          if (bf.order >= 3) {
            drawCylinder(0, 0, 2.8 * avgScale);
          }
        } else {
          drawCylinder(0, 0, (bf.highlight === 'UNCHANGED' ? 4.4 : 5.0) * avgScale);
        }
        ctx.restore();
      }
    }

    // 7. Depth-sorted 2.5D Shaded CPK Atom Spheres (pre-rendered sprite drawImage)
    for (const entry of curSortedAtoms) {
      const { atomFrame, proj, molecule } = entry;
      const r = Math.max(8, atomFrame.atom.radius * proj.scale);
      const isAtomSelected = curSelAtom === atomFrame.atom.atom_uid;
      const isMolSelected =
        Boolean(curSelMol) && molecule?.group_uid === curSelMol;

      if (curSettings.showSpeciesHighlight || isAtomSelected || isMolSelected) {
        let haloColor = 'rgba(34, 211, 238, 0.55)';
        if (isAtomSelected) haloColor = '#FDE047';
        else if (isMolSelected) haloColor = '#22D3EE';
        else if (atomFrame.formal_charge > 0) haloColor = 'rgba(56, 189, 248, 0.72)';
        else if (atomFrame.formal_charge < 0) haloColor = 'rgba(167, 139, 250, 0.72)';
        else if (molecule?.role === 'Catalyst') haloColor = 'rgba(251, 191, 36, 0.72)';
        else if (molecule?.role === 'Product') haloColor = 'rgba(52, 211, 153, 0.62)';

        ctx.beginPath();
        ctx.arc(proj.sx, proj.sy, r + (isAtomSelected ? 6 : 4), 0, Math.PI * 2);
        ctx.strokeStyle = haloColor;
        ctx.lineWidth = isAtomSelected ? 2.5 : 1.75;
        ctx.stroke();
      }

      const sprite = getAtomSprite(atomFrame.atom.cpk_color);
      if (sprite) {
        const halfDraw = r * SPRITE_RATIO;
        ctx.drawImage(
          sprite,
          proj.sx - halfDraw,
          proj.sy - halfDraw,
          halfDraw * 2,
          halfDraw * 2
        );
      } else {
        ctx.beginPath();
        ctx.arc(proj.sx, proj.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = atomFrame.atom.cpk_color;
        ctx.fill();
      }
    }

    ctx.restore(); // clip vessel
    ctx.restore(); // dpr scale
  };

  useEffect(() => {
    ambientClockRef.current = Math.max(ambientClockRef.current, clockSec);
    drawCanvas(clockSec > 0 ? clockSec : ambientClockRef.current);
  }, [
    size,
    frame,
    sortedAtomEntries,
    projectedAtoms,
    viewSettings,
    selectedAtomUid,
    selectedBondUid,
    selectedMoleculeUid,
    clockSec,
  ]);

  // Self-contained throttled ambient Canvas loop (~30 FPS, pauses on document.hidden)
  // Animates solvent drift / bubbles / precipitate shimmer without triggering parent React re-renders
  const hasVisibleAmbientMotion =
    (viewSettings.showSolvent && frame.physical_effects.solvent_behavior !== 'none') ||
    (viewSettings.showObservations &&
      (frame.physical_effects.exothermic_intensity > 0.05 ||
        frame.physical_effects.precipitate_intensity > 0.05 ||
        frame.physical_effects.gas_bubbles_intensity > 0.05));

  useEffect(() => {
    if (!hasVisibleAmbientMotion) return;
    let rafId = 0;
    let lastTime = performance.now();
    let accum = 0;

    const step = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      accum += dt;
      if (accum >= 0.033) {
        ambientClockRef.current += accum;
        accum = 0;
        drawCanvas(ambientClockRef.current);
      }
      rafId = window.requestAnimationFrame(step);
    };

    const syncVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(step);
      }
    };

    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [hasVisibleAmbientMotion]);

  // Pointer & Wheel Handlers for Zoom / Pan / Visual Offset
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    onCameraChange({
      ...camera,
      zoom: Math.max(0.45, Math.min(2.6, Number((camera.zoom * factor).toFixed(3)))),
    });
  };

  const handlePointerDownCanvas = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointerDragRef.current = {
      active: true,
      mode: 'pan',
      targetMoleculeUid: null,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: camera.panX,
      startPanY: camera.panY,
      startDx: 0,
      startDy: 0,
      moved: false,
    };
  };

  const handlePointerDownAtom = (
    e: React.PointerEvent,
    atomUid: string,
    moleculeUid: string
  ) => {
    e.stopPropagation();
    if (dragMode === 'visual_move') {
      const existing = visualOffsets[moleculeUid] ?? { dx: 0, dy: 0 };
      pointerDragRef.current = {
        active: true,
        mode: 'molecule',
        targetMoleculeUid: moleculeUid,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: camera.panX,
        startPanY: camera.panY,
        startDx: existing.dx,
        startDy: existing.dy,
        moved: false,
      };
    } else {
      onSelectAtom(atomUid);
      onSelectBond(null);
      onSelectMolecule(moleculeUid);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = pointerDragRef.current;
    if (!drag?.active) {
      const now = performance.now();
      if (now - lastHoverEmitRef.current >= 32) {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          const wx = Math.round((e.clientX - rect.left - size.width * 0.5 - camera.panX) / camera.zoom);
          const wy = Math.round((e.clientY - rect.top - size.height * 0.5 - camera.panY) / camera.zoom);
          const prev = hoverWorldRef.current;
          if (!prev || prev.x !== wx || prev.y !== wy) {
            const nextHover = { x: wx, y: wy };
            hoverWorldRef.current = nextHover;
            lastHoverEmitRef.current = now;
            setHoverWorld(nextHover);
          }
        }
      }
      return;
    }

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.hypot(dx, dy) > 3) drag.moved = true;

    if (drag.mode === 'pan') {
      onCameraChange({
        ...camera,
        panX: drag.startPanX + dx,
        panY: drag.startPanY + dy,
      });
    } else if (drag.mode === 'molecule' && drag.targetMoleculeUid) {
      const targetUid = drag.targetMoleculeUid;
      setVisualOffsets((prev) => ({
        ...prev,
        [targetUid]: {
          dx: drag.startDx + dx / camera.zoom,
          dy: drag.startDy + dy / camera.zoom,
        },
      }));
    }
  };

  const handlePointerUp = () => {
    pointerDragRef.current = null;
  };

  const hasVisualOffsets = Object.keys(visualOffsets).length > 0;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        if (hoverWorldRef.current !== null) {
          hoverWorldRef.current = null;
          setHoverWorld(null);
        }
        handlePointerUp();
      }}
      className="relative h-full min-h-[460px] w-full overflow-hidden rounded-xl border border-cyan-500/20 bg-[#040814] select-none"
    >
      {/* Layer 1: HTML5 Canvas 2D */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full block cursor-crosshair"
        onPointerDown={handlePointerDownCanvas}
      />

      {/* Layer 2: Interactive Vector SVG Overlay (synced 1:1 with project25D) */}
      <svg
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        className="pointer-events-none absolute inset-0"
      >
        <defs>
          <marker
            id="rc-arrow-proton"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 8 5 L 0 9 z" fill="#34D399" />
          </marker>
          <marker
            id="rc-arrow-electron"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 8 5 L 0 9 z" fill="#FBBF24" />
          </marker>
        </defs>

        {/* Proton Transfer Curved Vector Arcs */}
        {frame.stage.proton_transfers.map((pt) => {
          const from = projectedAtoms.get(pt.from_atom_uid)?.proj;
          const to = projectedAtoms.get(pt.to_atom_uid)?.proj;
          if (!from || !to) return null;
          const mx = (from.sx + to.sx) / 2;
          const my = Math.min(from.sy, to.sy) - 42;
          return (
            <g key={pt.id}>
              <path
                d={`M ${from.sx} ${from.sy} Q ${mx} ${my} ${to.sx} ${to.sy}`}
                fill="none"
                stroke="#34D399"
                strokeWidth={1.75}
                strokeDasharray="5 4"
                markerEnd="url(#rc-arrow-proton)"
              />
              <text
                x={mx}
                y={my - 6}
                textAnchor="middle"
                className="fill-emerald-300 font-mono text-[10px] font-semibold"
              >
                {pt.label}
              </text>
            </g>
          );
        })}

        {/* Electron Transfer Vector Arcs */}
        {frame.stage.electron_transfers.map((et) => {
          const from = projectedAtoms.get(et.from_atom_uid)?.proj;
          const to = projectedAtoms.get(et.to_atom_uid)?.proj;
          if (!from || !to) return null;
          const mx = (from.sx + to.sx) / 2;
          const my = Math.min(from.sy, to.sy) - 48;
          return (
            <g key={et.id}>
              <path
                d={`M ${from.sx} ${from.sy} Q ${mx} ${my} ${to.sx} ${to.sy}`}
                fill="none"
                stroke="#FBBF24"
                strokeWidth={2}
                strokeDasharray="4 3"
                markerEnd="url(#rc-arrow-electron)"
              />
              <text
                x={mx}
                y={my - 6}
                textAnchor="middle"
                className="fill-amber-300 font-mono text-[11px] font-semibold"
              >
                {et.label}
              </text>
            </g>
          );
        })}

        {/* Bond Interactive Hit Targets */}
        {viewSettings.showBonds &&
          frame.bonds
            .filter((bf) => bf.visible && bf.opacity > 0.1)
            .map((bf) => {
              const a = projectedAtoms.get(bf.bond.atom_uid_a)?.proj;
              const b = projectedAtoms.get(bf.bond.atom_uid_b)?.proj;
              if (!a || !b) return null;
              return (
                <line
                  key={`hit_${bf.bond.bond_uid}`}
                  x1={a.sx}
                  y1={a.sy}
                  x2={b.sx}
                  y2={b.sy}
                  stroke="transparent"
                  strokeWidth={16}
                  className="pointer-events-auto cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBond(bf.bond.bond_uid);
                    onSelectAtom(null);
                  }}
                />
              );
            })}

        {/* Atom Labels, Charges, Lone Pairs, Oxidation States & Hit Targets */}
        {sortedAtomEntries.map(({ atomFrame, proj, molecule }) => {
          const r = Math.max(8, atomFrame.atom.radius * proj.scale);
          const chargeLabel = formatChargeBadge(atomFrame.formal_charge);
          const isDarkBall =
            atomFrame.atom.element === 'C' ||
            atomFrame.atom.element === 'N' ||
            atomFrame.atom.element === 'Fe';
          const molUid = molecule?.group_uid ?? atomFrame.atom.originating_molecule_uid;

          return (
            <g key={`svg_${atomFrame.atom.atom_uid}`}>
              {/* Element Symbol */}
              <text
                x={proj.sx}
                y={proj.sy + 3.5}
                textAnchor="middle"
                className={`font-mono text-[11px] font-bold pointer-events-none ${
                  isDarkBall ? 'fill-slate-100' : 'fill-slate-950'
                }`}
              >
                {atomFrame.atom.element}
              </text>

              {/* Formal Charge + Approximate Partial Charge */}
              {viewSettings.showCharges && (
                <>
                  {chargeLabel && (
                    <g transform={`translate(${proj.sx + r * 0.85}, ${proj.sy - r * 0.85})`}>
                      <circle
                        r={8.5}
                        fill={atomFrame.formal_charge > 0 ? '#0284C7' : '#7C3AED'}
                        stroke="#040814"
                        strokeWidth={1.2}
                      />
                      <text
                        y={3}
                        textAnchor="middle"
                        className="fill-white font-mono text-[9.5px] font-bold"
                      >
                        {chargeLabel}
                      </text>
                    </g>
                  )}
                  {!chargeLabel && atomFrame.atom.partial_charge !== null && (
                    <text
                      x={proj.sx + r * 0.88}
                      y={proj.sy - r * 0.62}
                      className={`font-mono text-[9.5px] font-semibold ${
                        atomFrame.atom.partial_charge > 0 ? 'fill-sky-300' : 'fill-rose-300'
                      }`}
                    >
                      {atomFrame.atom.partial_charge > 0 ? 'δ+' : 'δ−'}
                    </text>
                  )}
                  {atomFrame.oxidation_state !== null &&
                    atomFrame.atom.oxidation_state_initial !== atomFrame.atom.oxidation_state_final && (
                      <text
                        x={proj.sx}
                        y={proj.sy + r + 13}
                        textAnchor="middle"
                        className="fill-amber-300 font-mono text-[9.5px] font-semibold"
                      >
                        ox:{atomFrame.oxidation_state >= 0 ? `+${atomFrame.oxidation_state}` : atomFrame.oxidation_state}
                      </text>
                    )}
                </>
              )}

              {/* Electron Lone Pairs (where chemically supported) */}
              {viewSettings.showLonePairs && atomFrame.lone_pairs > 0 && (
                <g className="pointer-events-none">
                  {Array.from({ length: Math.min(4, atomFrame.lone_pairs) }).map((_, lpIdx) => {
                    const angle = (lpIdx * Math.PI) / 2 - Math.PI / 2;
                    const dist = r + 6.5;
                    const lx = proj.sx + Math.cos(angle) * dist;
                    const ly = proj.sy + Math.sin(angle) * dist;
                    const px = -Math.sin(angle) * 2.5;
                    const py = Math.cos(angle) * 2.5;
                    return (
                      <g key={lpIdx}>
                        <circle cx={lx + px} cy={ly + py} r={1.8} fill="#FDE047" />
                        <circle cx={lx - px} cy={ly - py} r={1.8} fill="#FDE047" />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* Clickable Atom Hit Target */}
              <circle
                cx={proj.sx}
                cy={proj.sy}
                r={r + 5}
                fill="transparent"
                className={`pointer-events-auto ${
                  dragMode === 'visual_move' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                }`}
                onPointerDown={(e) => handlePointerDownAtom(e, atomFrame.atom.atom_uid, molUid)}
              />
            </g>
          );
        })}

        {/* Molecular Formula & Role Labels */}
        {viewSettings.showLabels &&
          moleculeBadges.map(({ mol, cx, topY }) => {
            const isSelected = selectedMoleculeUid === mol.group_uid;
            const roleColor =
              mol.role === 'Catalyst'
                ? 'fill-amber-300'
                : mol.role === 'Product'
                  ? 'fill-emerald-300'
                  : 'fill-cyan-200';
            return (
              <g
                key={`lbl_${mol.group_uid}`}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMolecule(mol.group_uid);
                }}
              >
                <text
                  x={cx}
                  y={Math.max(76, topY)}
                  textAnchor="middle"
                  className={`font-mono text-[11px] font-semibold ${
                    isSelected ? 'fill-yellow-300' : roleColor
                  }`}
                >
                  {mol.formula} · {mol.role}
                </text>
              </g>
            );
          })}
      </svg>

      {/* Top-Left Scientific Status & Solution Legend Overlay */}
      <div className="pointer-events-none absolute left-4 top-3 flex flex-wrap items-center gap-x-3 gap-y-1 pr-64 font-mono text-[11px] lg:pr-72">
        <span className="font-semibold text-cyan-300">
          {frame.stage.stage_code} · {frame.stage.representation_status}
        </span>
        <span className="text-slate-500">·</span>
        <span className="text-slate-300">
          {simulation.has_verified_mechanism
            ? 'Verified Mechanism'
            : simulation.reaction_id.startsWith('custom_')
              ? 'Auto-Compiled Equation Sequence (ILLUSTRATIVE)'
              : 'Conceptual Sequence (Mechanism NOT_PROVIDED in P1)'}
        </span>
        <span className="text-slate-500">·</span>
        <span className={frame.physical_effects.is_colorless ? 'text-slate-300' : 'text-sky-300'}>
          Medium: {frame.physical_effects.solution_color_name}
        </span>
      </div>

      {/* Top-Right Compact Camera & Drag HUD */}
      <div className="absolute right-3 top-2.5 flex items-center gap-1.5 rounded-lg border border-cyan-500/25 bg-[#0A1224]/90 px-2 py-1">
        <button
          type="button"
          onClick={() => setDragMode((m) => (m === 'pan' ? 'visual_move' : 'pan'))}
          title={
            dragMode === 'pan'
              ? 'Switch to visual molecule drag (preserves topology)'
              : 'Switch to camera pan mode'
          }
          className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[10px] transition-colors whitespace-nowrap ${
            dragMode === 'visual_move'
              ? 'bg-amber-400/20 text-amber-300'
              : 'text-slate-300 hover:bg-white/5 hover:text-cyan-200'
          }`}
        >
          <Move className="h-3 w-3" />
          <span>{dragMode === 'visual_move' ? 'Visual Drag' : 'Pan'}</span>
        </button>

        {hasVisualOffsets && (
          <button
            type="button"
            onClick={() => setVisualOffsets({})}
            className="rounded px-2 py-1 font-mono text-[10px] text-amber-300 hover:bg-amber-400/15 whitespace-nowrap"
          >
            Snap Positions
          </button>
        )}

        <button
          type="button"
          aria-label="Zoom out"
          onClick={() =>
            onCameraChange({ ...camera, zoom: Math.max(0.45, Number((camera.zoom - 0.15).toFixed(2))) })
          }
          className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/5 hover:text-cyan-200"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="font-mono text-[10px] text-cyan-300 tabular-nums w-10 text-center">
          {Math.round(camera.zoom * 100)}%
        </span>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() =>
            onCameraChange({ ...camera, zoom: Math.min(2.6, Number((camera.zoom + 0.15).toFixed(2))) })
          }
          className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/5 hover:text-cyan-200"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onResetCamera}
          title="Reset camera"
          className="inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[10px] text-slate-300 hover:bg-white/5 hover:text-cyan-200 whitespace-nowrap"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset Cam</span>
        </button>
      </div>

      {/* Bottom-Left 2.5D Perspective Angle & Crosshair Telemetry */}
      <div className="absolute bottom-3 left-4 flex flex-wrap items-center gap-4 rounded-lg border border-cyan-500/20 bg-[#0A1224]/90 px-3 py-1.5 text-[10px] font-mono text-slate-300">
        <label className="flex items-center gap-2">
          <Eye className="h-3 w-3 text-cyan-400" />
          <span>Pitch {camera.tiltDeg}°</span>
          <input
            type="range"
            min={-24}
            max={28}
            step={1}
            value={camera.tiltDeg}
            onChange={(e) => onCameraChange({ ...camera, tiltDeg: Number(e.target.value) })}
            className="w-16 accent-cyan-400"
          />
        </label>
        <label className="flex items-center gap-2">
          <Maximize2 className="h-3 w-3 text-cyan-400" />
          <span>Yaw {camera.yawDeg}°</span>
          <input
            type="range"
            min={-24}
            max={24}
            step={1}
            value={camera.yawDeg}
            onChange={(e) => onCameraChange({ ...camera, yawDeg: Number(e.target.value) })}
            className="w-16 accent-cyan-400"
          />
        </label>
        {hoverWorld && (
          <span className="text-slate-400 tabular-nums">
            x:{hoverWorld.x} y:{hoverWorld.y}
          </span>
        )}
      </div>

      {/* Bottom-Right Active Physical Event Badges (text-first, zero pills) */}
      <div className="pointer-events-none absolute bottom-3 right-4 flex flex-col items-end gap-0.5 font-mono text-[10px] text-slate-300">
        {frame.physical_effects.gas_bubbles_intensity > 0.15 && (
          <span className="text-sky-300">
            ↑ Gas evolution: {frame.physical_effects.gas_formula ?? 'Gas'} ({Math.round(frame.physical_effects.gas_bubbles_intensity * 100)}%)
          </span>
        )}
        {frame.physical_effects.precipitate_intensity > 0.15 && (
          <span className="text-slate-100">
            ↓ {frame.physical_effects.precipitate_color_label ?? 'White'} precipitate: {frame.physical_effects.precipitate_formula ?? 'Solid'} ({Math.round(frame.physical_effects.precipitate_intensity * 100)}%)
          </span>
        )}
        {frame.physical_effects.metal_deposit_intensity > 0.15 && (
          <span className="text-amber-300">
            ● Metal deposit: {frame.physical_effects.metal_deposit_formula ?? 'Cu(s)'} ({Math.round(frame.physical_effects.metal_deposit_intensity * 100)}%)
          </span>
        )}
        {frame.physical_effects.exothermic_intensity > 0.15 && (
          <span className="text-orange-300">
            ΔT Exothermic release ({Math.round(frame.physical_effects.exothermic_intensity * 100)}%)
          </span>
        )}
      </div>
    </div>
  );
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
