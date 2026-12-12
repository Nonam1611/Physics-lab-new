import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CircuitInput,
  CircuitProbeTarget,
  EMLabId,
  EMOutput,
  InductionInput,
  MagneticFieldInput,
} from '../types';
import {
  drawBattery25D,
  drawCopperCoil25D,
  drawExtrudedRect25D,
  drawLamp25D,
  drawMagnet25D,
  drawResistor25D,
  drawSwitch25D,
} from './VisualEffects2_5D';

interface PhysicsRenderer2DProps {
  labId: EMLabId;
  output: EMOutput;
  frameIdx: number;
  circuitInput: CircuitInput;
  magneticInput: MagneticFieldInput;
  inductionInput: InductionInput;
  showVectors: boolean;
  showGrid: boolean;
  lang: 'vi' | 'en';
  onToggleCircuitSwitch?: (target: 'main' | 'load1' | 'load2' | 'load3') => void;
  onSelectCircuitProbe?: (target: CircuitProbeTarget) => void;
  onMoveMagneticProbe?: (x: number, y: number) => void;
}

const LOGICAL_W = 680;
const LOGICAL_H = 430;
const PAD = { left: 48, right: 24, top: 24, bottom: 38 };

function toPx(
  wx: number,
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number }
): number {
  const iw = LOGICAL_W - PAD.left - PAD.right;
  const ih = LOGICAL_H - PAD.top - PAD.bottom;
  const scale = Math.min(iw / (bounds.xMax - bounds.xMin), ih / (bounds.yMax - bounds.yMin));
  const ox = PAD.left + (iw - (bounds.xMax - bounds.xMin) * scale) * 0.5;
  return ox + (wx - bounds.xMin) * scale;
}

function toPy(
  wy: number,
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number }
): number {
  const iw = LOGICAL_W - PAD.left - PAD.right;
  const ih = LOGICAL_H - PAD.top - PAD.bottom;
  const scale = Math.min(iw / (bounds.xMax - bounds.xMin), ih / (bounds.yMax - bounds.yMin));
  const oy = PAD.top + (ih - (bounds.yMax - bounds.yMin) * scale) * 0.5;
  return oy + (bounds.yMax - wy) * scale;
}

function drawWirePath(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  powered: boolean,
  shortFault: boolean,
  animPhase: number,
  currentMag: number
) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.strokeStyle = shortFault
    ? '#DC2626'
    : powered
      ? '#1D4ED8'
      : '#94A3B8';
  ctx.lineWidth = powered || shortFault ? 3.2 : 2.2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Animated current flow arrows along powered wire segments
  if ((powered || shortFault) && currentMag > 1e-4) {
    const speedFactor = Math.min(3.5, 0.5 + currentMag * 0.55);
    const offset = (animPhase * speedFactor) % 36;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 16) continue;
      const ux = (x2 - x1) / len;
      const uy = (y2 - y1) / len;
      for (let d = offset; d < len - 6; d += 36) {
        const ax = x1 + ux * d;
        const ay = y1 + uy * d;
        ctx.fillStyle = shortFault ? '#DC2626' : '#1E40AF';
        ctx.beginPath();
        ctx.moveTo(ax + ux * 5, ay + uy * 5);
        ctx.lineTo(ax - ux * 3 - uy * 3.5, ay - uy * 3 + ux * 3.5);
        ctx.lineTo(ax - ux * 3 + uy * 3.5, ay - uy * 3 - ux * 3.5);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawCircuitScene(
  ctx: CanvasRenderingContext2D,
  output: EMOutput,
  circuitInput: CircuitInput,
  animPhase: number,
  lang: 'vi' | 'en'
) {
  const sol = output.circuitSolution;
  if (!sol) return;

  // Extruded lab breadboard panel
  drawExtrudedRect25D(
    ctx,
    58,
    40,
    564,
    344,
    10,
    -6,
    '#FAF9F5',
    '#FFFFFF',
    '#E2E8F0',
    '#CBD5E1'
  );

  const isShort = sol.status === 'short_circuit';
  const mainPowered = sol.totalCurrent > 1e-4;
  const b1 = sol.branches[0];
  const b2 = sol.branches[1];
  const b3 = sol.branches[2];

  const batX = 116;
  const batY = 216;
  const swMainX = 216;
  const swMainY = 82;

  if (sol.topology === 'series') {
    const p1 = { x: 345, y: 82 };
    const p2 = { x: 540, y: 216 };
    const p3 = { x: 345, y: 340 };

    // Continuous loop wires
    drawWirePath(
      ctx,
      [
        [batX, batY - 32],
        [batX, 82],
        [swMainX - 14, 82],
      ],
      mainPowered,
      isShort,
      animPhase,
      sol.totalCurrent
    );
    drawWirePath(
      ctx,
      [
        [swMainX + 14, 82],
        [p1.x - 32, 82],
      ],
      mainPowered,
      isShort,
      animPhase,
      sol.totalCurrent
    );
    drawWirePath(
      ctx,
      [
        [p1.x + 32, 82],
        [540, 82],
        [540, p2.y - 30],
      ],
      mainPowered,
      isShort,
      animPhase,
      sol.totalCurrent
    );
    drawWirePath(
      ctx,
      [
        [540, p2.y + 30],
        [540, 340],
        [p3.x + 32, 340],
      ],
      mainPowered,
      isShort,
      animPhase,
      sol.totalCurrent
    );
    drawWirePath(
      ctx,
      [
        [p3.x - 32, 340],
        [batX, 340],
        [batX, batY + 32],
      ],
      mainPowered,
      isShort,
      animPhase,
      sol.totalCurrent
    );

    drawSwitch25D(ctx, swMainX, swMainY, circuitInput.mainSwitchClosed, 'K');

    // Load 1 (top), Load 2 (right), Load 3 (bottom)
    const drawLoad = (
      b: typeof b1,
      lx: number,
      ly: number,
      target: CircuitProbeTarget
    ) => {
      if (b.type === 'lamp') {
        drawLamp25D(ctx, lx, ly, b.label, b.resistance, b.glowFraction, circuitInput.probeTarget === target);
      } else {
        drawResistor25D(ctx, lx, ly, b.label, b.resistance, mainPowered, circuitInput.probeTarget === target);
      }
      drawSwitch25D(ctx, lx + 46, ly - 24, b.closed, `S${target.slice(-1)}`);
    };

    drawLoad(b1, p1.x, p1.y, 'load1');
    drawLoad(b2, p2.x, p2.y, 'load2');
    drawLoad(b3, p3.x, p3.y, 'load3');
  } else if (sol.topology === 'parallel') {
    const ys = [110, 214, 318];
    const branches = [b1, b2, b3];
    const targets: CircuitProbeTarget[] = ['load1', 'load2', 'load3'];

    // Left trunk + main switch
    drawWirePath(
      ctx,
      [
        [batX, batY - 32],
        [batX, 80],
        [swMainX - 14, 80],
      ],
      mainPowered,
      isShort,
      animPhase,
      sol.totalCurrent
    );
    drawWirePath(
      ctx,
      [
        [swMainX + 14, 80],
        [256, 80],
        [256, 318],
      ],
      mainPowered,
      isShort,
      animPhase,
      sol.totalCurrent
    );
    drawWirePath(
      ctx,
      [
        [548, 110],
        [548, 348],
        [batX, 348],
        [batX, batY + 32],
      ],
      mainPowered,
      isShort,
      animPhase,
      sol.totalCurrent
    );

    drawSwitch25D(ctx, swMainX, 80, circuitInput.mainSwitchClosed, 'K');

    branches.forEach((b, idx) => {
      const by = ys[idx];
      const active = mainPowered && b.closed && b.current > 1e-4;
      const shortBranch = isShort && b.closed && b.resistance <= 1e-4;
      drawWirePath(ctx, [[256, by], [312, by]], active, shortBranch, animPhase, b.current);
      drawWirePath(ctx, [[340, by], [372, by]], active, shortBranch, animPhase, b.current);
      drawWirePath(ctx, [[440, by], [548, by]], active, shortBranch, animPhase, b.current);

      drawSwitch25D(ctx, 326, by, b.closed, `S${idx + 1}`);
      if (b.type === 'lamp') {
        drawLamp25D(ctx, 406, by, b.label, b.resistance, b.glowFraction, circuitInput.probeTarget === targets[idx]);
      } else {
        drawResistor25D(ctx, 406, by, b.label, b.resistance, active, circuitInput.probeTarget === targets[idx]);
      }
    });
  } else {
    // Mixed: load1 on top trunk, (load2 || load3) on right block
    const b1Active = mainPowered && b1.current > 1e-4;
    drawWirePath(
      ctx,
      [
        [batX, batY - 32],
        [batX, 84],
        [swMainX - 14, 84],
      ],
      b1Active,
      isShort,
      animPhase,
      sol.totalCurrent
    );
    drawWirePath(
      ctx,
      [
        [swMainX + 14, 84],
        [278, 84],
      ],
      b1Active,
      isShort,
      animPhase,
      sol.totalCurrent
    );
    drawWirePath(
      ctx,
      [
        [342, 84],
        [410, 84],
        [410, 152],
      ],
      b1Active,
      isShort,
      animPhase,
      sol.totalCurrent
    );
    // Split junction at x=410
    const b2Active = mainPowered && b2.closed && b2.current > 1e-4;
    const b3Active = mainPowered && b3.closed && b3.current > 1e-4;
    drawWirePath(ctx, [[410, 152], [442, 152]], b2Active, isShort && b2.resistance <= 1e-4, animPhase, b2.current);
    drawWirePath(ctx, [[510, 152], [568, 152], [568, 224]], b2Active, isShort && b2.resistance <= 1e-4, animPhase, b2.current);

    drawWirePath(ctx, [[410, 152], [410, 296], [442, 296]], b3Active, isShort && b3.resistance <= 1e-4, animPhase, b3.current);
    drawWirePath(ctx, [[510, 296], [568, 296], [568, 224]], b3Active, isShort && b3.resistance <= 1e-4, animPhase, b3.current);

    drawWirePath(
      ctx,
      [
        [568, 224],
        [568, 344],
        [batX, 344],
        [batX, batY + 32],
      ],
      b1Active,
      isShort,
      animPhase,
      sol.totalCurrent
    );

    drawSwitch25D(ctx, swMainX, 84, circuitInput.mainSwitchClosed, 'K');
    if (b1.type === 'lamp') {
      drawLamp25D(ctx, 310, 84, b1.label, b1.resistance, b1.glowFraction, circuitInput.probeTarget === 'load1');
    } else {
      drawResistor25D(ctx, 310, 84, b1.label, b1.resistance, b1Active, circuitInput.probeTarget === 'load1');
    }
    drawSwitch25D(ctx, 310, 52, b1.closed, 'S1');

    if (b2.type === 'lamp') {
      drawLamp25D(ctx, 476, 152, b2.label, b2.resistance, b2.glowFraction, circuitInput.probeTarget === 'load2');
    } else {
      drawResistor25D(ctx, 476, 152, b2.label, b2.resistance, b2Active, circuitInput.probeTarget === 'load2');
    }
    drawSwitch25D(ctx, 476, 118, b2.closed, 'S2');

    if (b3.type === 'lamp') {
      drawLamp25D(ctx, 476, 296, b3.label, b3.resistance, b3.glowFraction, circuitInput.probeTarget === 'load3');
    } else {
      drawResistor25D(ctx, 476, 296, b3.label, b3.resistance, b3Active, circuitInput.probeTarget === 'load3');
    }
    drawSwitch25D(ctx, 476, 262, b3.closed, 'S3');
  }

  // Draw battery
  drawBattery25D(ctx, batX, batY, circuitInput.emf);

  // On-board Ammeter & Voltmeter 2.5D Digital Probe Instruments (bottom-left inside board)
  drawExtrudedRect25D(ctx, 162, 260, 114, 62, 5, -3, '#FFFFFF', '#F8FAFC', '#E2E8F0', '#94A3B8');
  ctx.fillStyle = '#64748B';
  ctx.font = '600 9.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(
    `${lang === 'en' ? 'PROBE' : 'ĐẦU DÒ'}: ${sol.probed.target.toUpperCase()}`,
    170,
    276
  );
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText(`A: ${sol.probed.ammeterA.toFixed(3)} A`, 170, 294);
  ctx.fillStyle = '#0E7E66';
  ctx.fillText(`V: ${sol.probed.voltmeterV.toFixed(2)} V`, 170, 311);
}

function drawMagneticScene(
  ctx: CanvasRenderingContext2D,
  output: EMOutput,
  input: MagneticFieldInput,
  showVectors: boolean,
  lang: 'vi' | 'en'
) {
  const sol = output.magneticSolution;
  if (!sol) return;
  const bnds = sol.bounds;

  // Subtle field paper backdrop
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(PAD.left, PAD.top, LOGICAL_W - PAD.left - PAD.right, LOGICAL_H - PAD.top - PAD.bottom);

  // Draw streamlines with directional arrowheads
  for (const sl of sol.streamlines) {
    if (sl.points.length < 2) continue;
    ctx.beginPath();
    sl.points.forEach((p, idx) => {
      const px = toPx(p.x, bnds);
      const py = toPy(p.y, bnds);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    if (sl.closed) ctx.closePath();
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.58)';
    ctx.lineWidth = 1.65;
    ctx.stroke();

    // Directional chevron midway along streamline
    const midIdx = Math.floor(sl.points.length * 0.32);
    const pA = sl.points[midIdx];
    const pB = sl.points[Math.min(sl.points.length - 1, midIdx + 1)];
    if (pA && pB) {
      const ax = toPx(pA.x, bnds);
      const ay = toPy(pA.y, bnds);
      const bx = toPx(pB.x, bnds);
      const by = toPy(pB.y, bnds);
      const ang = Math.atan2(by - ay, bx - ax);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = '#1D4ED8';
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-4, -3.5);
      ctx.lineTo(-4, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Optional B-field lattice arrows
  if (showVectors) {
    for (const v of sol.lattice) {
      if (v.mag < 1e-10) continue;
      const px = toPx(v.x, bnds);
      const py = toPy(v.y, bnds);
      const ux = v.bx / v.mag;
      const uy = v.by / v.mag;
      const len = 14;
      const ex = px + ux * len;
      const ey = py - uy * len;
      const intensity = Math.min(1, Math.log10(1 + v.mag * 1e4) / 3);
      ctx.strokeStyle = `rgba(180, 83, 9, ${(0.3 + intensity * 0.65).toFixed(2)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, ey, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#B45309';
      ctx.fill();
    }
  }

  // Source geometry in 2.5D
  const cx = toPx(0, bnds);
  const cy = toPy(0, bnds);
  if (input.mode === 'bar_magnet') {
    const wPx = Math.max(80, toPx(input.lengthM * 0.5, bnds) - toPx(-input.lengthM * 0.5, bnds));
    drawMagnet25D(ctx, cx, cy, wPx, 36, 1);
  } else if (input.mode === 'straight_wire') {
    // Wire cross-section at origin
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#FCD34D';
    ctx.fill();
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    if (input.currentA >= 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 7);
      ctx.lineTo(cx + 7, cy + 7);
      ctx.moveTo(cx + 7, cy - 7);
      ctx.lineTo(cx - 7, cy + 7);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  } else if (input.mode === 'circular_loop') {
    const rPx = Math.abs(toPy(input.radiusM, bnds) - cy);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 16, rPx, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Current dot/cross at top and bottom of loop cross-section
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(cx, cy - rPx, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy + rPx, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const wPx = Math.abs(toPx(input.lengthM * 0.5, bnds) - toPx(-input.lengthM * 0.5, bnds));
    const hPx = Math.abs(toPy(input.radiusM, bnds) - cy) * 2;
    drawCopperCoil25D(ctx, cx, cy, wPx, Math.max(44, hPx), 10, input.currentA / 12);
  }

  // Probe marker
  const prX = toPx(sol.probe.x, bnds);
  const prY = toPy(sol.probe.y, bnds);
  ctx.beginPath();
  ctx.arc(prX, prY, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Right-Hand Rule HUD badge in top-left of stage
  if (input.showRightHandRule) {
    const rhrText =
      input.mode === 'straight_wire'
        ? input.currentA >= 0
          ? lang === 'en'
            ? 'RHR: I out (⊙) → B counter-clockwise'
            : 'Nắm tay phải: I hướng ra (⊙) ⇒ B ngược chiều KĐH'
          : lang === 'en'
            ? 'RHR: I into page (⊗) → B clockwise'
            : 'Nắm tay phải: I hướng vào (⊗) ⇒ B thuận chiều KĐH'
        : input.mode === 'bar_magnet'
          ? lang === 'en'
            ? 'Field lines exit N (red) and enter S (blue)'
            : 'Đường sức từ đi ra cực Bắc (N) và đi vào cực Nam (S)'
          : input.currentA >= 0
            ? lang === 'en'
              ? 'RHR: Fingers curl with I → Thumb (+x) = North'
              : 'Nắm tay phải: Khum theo I ⇒ Ngón cái chỉ Bắc (+x)'
            : lang === 'en'
              ? 'RHR: Reversed I → Thumb (−x) = North'
              : 'Nắm tay phải: Đảo chiều I ⇒ Ngón cái chỉ Bắc (−x)';

    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(PAD.left + 8, PAD.top + 8, 358, 26, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(rhrText, PAD.left + 16, PAD.top + 25);
  }
}

function drawInductionScene(
  ctx: CanvasRenderingContext2D,
  output: EMOutput,
  frameIdx: number,
  input: InductionInput,
  lang: 'vi' | 'en'
) {
  const frames = output.frames;
  const f = frames[Math.max(0, Math.min(frameIdx, frames.length - 1))];
  if (!f) return;
  const bnds = output.bounds;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(PAD.left, PAD.top, LOGICAL_W - PAD.left - PAD.right, LOGICAL_H - PAD.top - PAD.bottom);

  const curNorm = Math.max(-1, Math.min(1, (f.emfV ?? 0) / Math.max(0.2, input.turnsN * input.fieldB0 * input.areaM2 * 2)));

  if (input.mode === 'moving_magnet' || input.mode === 'moving_coil') {
    const magnetX = input.mode === 'moving_magnet' ? toPx(f.actorX ?? 0, bnds) : toPx(0, bnds);
    const coilX = input.mode === 'moving_coil' ? toPx(f.actorX ?? 0, bnds) : toPx(0, bnds);
    const cy = toPy(0, bnds);

    // Draw coil stationary or moving
    drawCopperCoil25D(ctx, coilX, cy, 88, 118, 7, curNorm);

    // Draw flux lines threading between magnet & coil
    const fluxStrength = Math.abs(f.bFieldT ?? 0) / Math.max(1e-4, input.fieldB0);
    for (const dyOff of [-28, 0, 28]) {
      ctx.beginPath();
      ctx.moveTo(magnetX - 42, cy + dyOff);
      ctx.lineTo(magnetX + 42, cy + dyOff);
      ctx.strokeStyle = `rgba(14, 126, 102, ${(0.25 + fluxStrength * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw bar magnet
    drawMagnet25D(ctx, magnetX, cy, 108, 34, input.polarity);

    // Induced B_Lenz arrow inside coil opposing change
    if (Math.abs(curNorm) > 0.04) {
      const bIndDir = (f.bInducedT ?? 0) >= 0 ? 1 : -1;
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(coilX - bIndDir * 24, cy - 74);
      ctx.lineTo(coilX + bIndDir * 24, cy - 74);
      ctx.stroke();
      ctx.fillStyle = '#DC2626';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `B_Lenz ${bIndDir > 0 ? '→' : '←'}`,
        coilX,
        cy - 82
      );
    }
  } else if (input.mode === 'varying_field') {
    const cx = toPx(0, bnds);
    const cy = toPy(0, bnds);
    const bVal = f.bFieldT ?? 0;
    const density = Math.max(0.15, Math.abs(bVal) / Math.max(1e-4, input.fieldB0));

    // Uniform time-varying B field background symbols (⊙ out or ⊗ into screen)
    const sym = bVal >= 0 ? '⊙' : '⊗';
    ctx.fillStyle = `rgba(29, 78, 216, ${(0.25 + density * 0.7).toFixed(2)})`;
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let gx = -0.65; gx <= 0.65; gx += 0.26) {
      for (let gy = -0.4; gy <= 0.4; gy += 0.26) {
        ctx.fillText(sym, toPx(gx, bnds), toPy(gy, bnds));
      }
    }

    // Circular stationary coil face-on
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(254, 243, 199, 0.28)';
    ctx.fill();

    // Induced current loop direction label
    if (Math.abs(curNorm) > 0.03) {
      ctx.fillStyle = '#DC2626';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(
        curNorm > 0
          ? lang === 'en'
            ? '↺ Induced Current CCW'
            : '↺ Dòng cảm ứng ngược KĐH'
          : lang === 'en'
            ? '↻ Induced Current CW'
            : '↻ Dòng cảm ứng thuận KĐH',
        cx,
        cy + 106
      );
    }
  } else {
    // ac_generator: N & S pole shoes + rotating 2.5D armature coil
    const cx = toPx(0, bnds);
    const cy = toPy(0, bnds);
    const theta = f.actorAngleRad ?? 0;

    drawMagnet25D(ctx, cx - 185, cy, 70, 120, -1);
    drawMagnet25D(ctx, cx + 185, cy, 70, 120, 1);

    // Uniform horizontal field arrows from N to S
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.35)';
    ctx.lineWidth = 1.4;
    for (const dy of [-36, 0, 36]) {
      ctx.beginPath();
      ctx.moveTo(cx - 135, cy + dy);
      ctx.lineTo(cx + 135, cy + dy);
      ctx.stroke();
    }

    // Rotating rectangular coil projected width cos(theta)
    const projH = Math.max(8, Math.abs(Math.cos(theta)) * 66);
    const tiltDx = Math.sin(theta) * 26;
    ctx.beginPath();
    ctx.moveTo(cx - 75 + tiltDx, cy - projH);
    ctx.lineTo(cx + 75 + tiltDx, cy - projH);
    ctx.lineTo(cx + 75 - tiltDx, cy + projH);
    ctx.lineTo(cx - 75 - tiltDx, cy + projH);
    ctx.closePath();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.fill();
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Rotation axis dashed line
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - 110, cy);
    ctx.lineTo(cx + 110, cy);
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  // Live Galvanometer Gauge HUD (top-right inside stage)
  const gx = LOGICAL_W - PAD.right - 136;
  const gy = PAD.top + 8;
  drawExtrudedRect25D(ctx, gx, gy, 128, 76, 4, -3, 'rgba(255,255,255,0.95)', '#FFFFFF', '#E2E8F0', '#CBD5E1');
  ctx.fillStyle = '#64748B';
  ctx.font = '600 9.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GALVANOMETER', gx + 64, gy + 16);

  // Arc & needle
  const dialX = gx + 64;
  const dialY = gy + 56;
  ctx.beginPath();
  ctx.arc(dialX, dialY, 28, Math.PI * 1.1, Math.PI * 1.9);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  const needleAng = -Math.PI * 0.5 + curNorm * 0.9;
  ctx.beginPath();
  ctx.moveTo(dialX, dialY);
  ctx.lineTo(dialX + Math.sin(needleAng) * 24, dialY - Math.cos(needleAng) * 24);
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  ctx.fillText(`e = ${(f.emfV ?? 0).toFixed(2)} V`, dialX, gy + 70);
}

export function PhysicsRenderer2D({
  labId,
  output,
  frameIdx,
  circuitInput,
  magneticInput,
  inductionInput,
  showVectors,
  showGrid,
  lang,
  onToggleCircuitSwitch,
  onSelectCircuitProbe,
  onMoveMagneticProbe,
}: PhysicsRenderer2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [animPhase, setAnimPhase] = useState(0);

  // Subtle steady animation tick for circuit current arrows when circuit is powered
  useEffect(() => {
    if (labId !== 'circuit') return;
    if ((output.circuitSolution?.totalCurrent ?? 0) <= 1e-4) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setAnimPhase((p) => (p + dt * 45) % 3600);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [labId, output.circuitSolution?.totalCurrent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(LOGICAL_W * dpr);
    const targetH = Math.round(LOGICAL_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    if (labId === 'circuit') {
      drawCircuitScene(ctx, output, circuitInput, animPhase, lang);
    } else if (labId === 'magnetic') {
      drawMagneticScene(ctx, output, magneticInput, showVectors, lang);
    } else {
      drawInductionScene(ctx, output, frameIdx, inductionInput, lang);
    }
    ctx.restore();
  }, [
    labId,
    output,
    frameIdx,
    circuitInput,
    magneticInput,
    inductionInput,
    showVectors,
    animPhase,
    lang,
  ]);

  const vectors = useMemo(() => {
    if (!showVectors) return [];
    return output.vectorsAt(frameIdx);
  }, [showVectors, output, frameIdx]);

  const toWorldCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const lx = ((clientX - rect.left) / rect.width) * LOGICAL_W;
    const ly = ((clientY - rect.top) / rect.height) * LOGICAL_H;
    const iw = LOGICAL_W - PAD.left - PAD.right;
    const ih = LOGICAL_H - PAD.top - PAD.bottom;
    const bnds = output.bounds;
    const scale = Math.min(iw / (bnds.xMax - bnds.xMin), ih / (bnds.yMax - bnds.yMin));
    const ox = PAD.left + (iw - (bnds.xMax - bnds.xMin) * scale) * 0.5;
    const oy = PAD.top + (ih - (bnds.yMax - bnds.yMin) * scale) * 0.5;
    return {
      x: bnds.xMin + (lx - ox) / scale,
      y: bnds.yMax - (ly - oy) / scale,
      lx,
      ly,
    };
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const pt = toWorldCoords(e.clientX, e.clientY);
    if (!pt) return;

    if (labId === 'magnetic' && onMoveMagneticProbe) {
      onMoveMagneticProbe(
        Number(Math.max(-1.25, Math.min(1.25, pt.x)).toFixed(2)),
        Number(Math.max(-0.85, Math.min(0.85, pt.y)).toFixed(2))
      );
      return;
    }

    if (labId === 'circuit') {
      // Interactive hit zones for switches and probe targets on the 2.5D schematic
      const lx = pt.lx;
      const ly = pt.ly;
      if (Math.hypot(lx - 216, ly - 82) < 26) {
        onToggleCircuitSwitch?.('main');
      } else if (circuitInput.topology === 'series') {
        if (Math.hypot(lx - 391, ly - 58) < 24) onToggleCircuitSwitch?.('load1');
        else if (Math.hypot(lx - 586, ly - 192) < 24) onToggleCircuitSwitch?.('load2');
        else if (Math.hypot(lx - 391, ly - 316) < 24) onToggleCircuitSwitch?.('load3');
        else if (Math.hypot(lx - 345, ly - 82) < 36) onSelectCircuitProbe?.('load1');
        else if (Math.hypot(lx - 540, ly - 216) < 36) onSelectCircuitProbe?.('load2');
        else if (Math.hypot(lx - 345, ly - 340) < 36) onSelectCircuitProbe?.('load3');
        else if (Math.hypot(lx - 116, ly - 216) < 42) onSelectCircuitProbe?.('source');
      } else if (circuitInput.topology === 'parallel') {
        const ys = [110, 214, 318];
        const loads: Array<'load1' | 'load2' | 'load3'> = ['load1', 'load2', 'load3'];
        ys.forEach((by, i) => {
          if (Math.hypot(lx - 326, ly - by) < 24) onToggleCircuitSwitch?.(loads[i]);
          else if (Math.hypot(lx - 406, ly - by) < 36) onSelectCircuitProbe?.(loads[i]);
        });
        if (Math.hypot(lx - 116, ly - 216) < 42) onSelectCircuitProbe?.('source');
      } else {
        if (Math.hypot(lx - 310, ly - 52) < 24) onToggleCircuitSwitch?.('load1');
        else if (Math.hypot(lx - 476, ly - 118) < 24) onToggleCircuitSwitch?.('load2');
        else if (Math.hypot(lx - 476, ly - 262) < 24) onToggleCircuitSwitch?.('load3');
        else if (Math.hypot(lx - 310, ly - 84) < 36) onSelectCircuitProbe?.('load1');
        else if (Math.hypot(lx - 476, ly - 152) < 36) onSelectCircuitProbe?.('load2');
        else if (Math.hypot(lx - 476, ly - 296) < 36) onSelectCircuitProbe?.('load3');
        else if (Math.hypot(lx - 116, ly - 216) < 42) onSelectCircuitProbe?.('source');
      }
    }
  };

  return (
    <div
      onClick={handleStageClick}
      onPointerMove={(e) => {
        const pt = toWorldCoords(e.clientX, e.clientY);
        if (pt) setHoverPos({ x: pt.x, y: pt.y });
      }}
      onPointerLeave={() => setHoverPos(null)}
      className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-border bg-card shadow-sm cursor-crosshair select-none"
    >
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />

      <svg
        ref={svgRef}
        viewBox={`0 0 ${LOGICAL_W} ${LOGICAL_H}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          {['#1D4ED8', '#DC2626', '#B45309', '#0E7E66'].map((hex) => (
            <marker
              key={hex}
              id={`em-arrow-${hex.slice(1)}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill={hex} />
            </marker>
          ))}
        </defs>

        {/* Coordinate Grid for Field & Induction Labs */}
        {showGrid && labId !== 'circuit' && (
          <g opacity="0.55">
            <line
              x1={toPx(0, output.bounds)}
              y1={PAD.top}
              x2={toPx(0, output.bounds)}
              y2={LOGICAL_H - PAD.bottom}
              stroke="#94A3B8"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <line
              x1={PAD.left}
              y1={toPy(0, output.bounds)}
              x2={LOGICAL_W - PAD.right}
              y2={toPy(0, output.bounds)}
              stroke="#94A3B8"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <text
              x={LOGICAL_W - PAD.right - 4}
              y={LOGICAL_H - 12}
              textAnchor="end"
              fontSize="10"
              fill="#64748B"
              fontFamily="JetBrains Mono, monospace"
            >
              x (m)
            </text>
            <text
              x={14}
              y={PAD.top + 10}
              textAnchor="start"
              fontSize="10"
              fill="#64748B"
              fontFamily="JetBrains Mono, monospace"
            >
              y (m)
            </text>
          </g>
        )}

        <rect
          x={PAD.left}
          y={PAD.top}
          width={LOGICAL_W - PAD.left - PAD.right}
          height={LOGICAL_H - PAD.top - PAD.bottom}
          fill="none"
          stroke="#CBD5E1"
          strokeWidth="1"
        />

        {/* Dynamic SVG Vector Arrows */}
        {vectors.map((v, i) => {
          const ox = toPx(v.originX, output.bounds);
          const oy = toPy(v.originY, output.bounds);
          const ex = toPx(v.originX + v.dx, output.bounds);
          const ey = toPy(v.originY + v.dy, output.bounds);
          if (Math.hypot(ex - ox, ey - oy) < 3) return null;
          return (
            <g key={`${v.label}-${i}`}>
              <line
                x1={ox}
                y1={oy}
                x2={ex}
                y2={ey}
                stroke={v.color}
                strokeWidth="2.2"
                markerEnd={`url(#em-arrow-${v.color.slice(1)})`}
              />
              <text
                x={ex + (ex >= ox ? 6 : -6)}
                y={ey - 5}
                textAnchor={ex >= ox ? 'start' : 'end'}
                fontSize="10.5"
                fontWeight="600"
                fill={v.color}
                fontFamily="JetBrains Mono, monospace"
              >
                {v.label}
              </text>
            </g>
          );
        })}
      </svg>

      {hoverPos && labId !== 'circuit' && (
        <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-border bg-card/95 px-2.5 py-1 font-mono text-[10.5px] tabular text-foreground shadow-sm">
          x = {hoverPos.x.toFixed(2)} m · y = {hoverPos.y.toFixed(2)} m
          {labId === 'magnetic' && (lang === 'en' ? ' (click to place probe)' : ' (nhấp để đặt đầu dò)')}
        </div>
      )}
      {labId === 'circuit' && (
        <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-border bg-card/95 px-2.5 py-1 font-mono text-[10.5px] text-muted-foreground shadow-sm">
          {lang === 'en'
            ? 'Click switches to toggle · Click loads/battery to probe'
            : 'Nhấp khoá K/S để đóng mở · Nhấp tải hoặc nguồn để đo'}
        </div>
      )}
    </div>
  );
}
