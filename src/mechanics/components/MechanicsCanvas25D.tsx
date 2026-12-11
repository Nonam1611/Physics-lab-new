import { useEffect, useMemo, useRef, useState } from 'react';
import type { VectorArrow } from '../../physics/types';
import { ENERGY_TRACK_CURVATURE } from '../engines/energyEngine';
import type { MechanicsBounds, MechanicsFrame, MechanicsLabId, MechanicsOutput } from '../types';

export interface MechanicsCanvas25DProps {
  labId: MechanicsLabId;
  output: MechanicsOutput;
  frameIdx: number;
  params: Record<string, number>;
  showVectors: boolean;
  showComponents: boolean;
  showTrail: boolean;
  showGrid: boolean;
  lang: 'vi' | 'en';
}

const LOGICAL_W = 680;
const LOGICAL_H = 430;
const PAD = { left: 54, right: 24, top: 24, bottom: 42 };

interface ViewportTransform {
  scale: number;
  ox: number;
  oy: number;
  worldW: number;
  worldH: number;
  bounds: MechanicsBounds;
}

function buildViewport(bounds: MechanicsBounds): ViewportTransform {
  const iw = LOGICAL_W - PAD.left - PAD.right;
  const ih = LOGICAL_H - PAD.top - PAD.bottom;
  const worldW = Math.max(1e-3, bounds.xMax - bounds.xMin);
  const worldH = Math.max(1e-3, bounds.yMax - bounds.yMin);
  const scale = Math.min(iw / worldW, ih / worldH);
  const usedW = worldW * scale;
  const usedH = worldH * scale;
  const ox = PAD.left + (iw - usedW) * 0.5;
  const oy = PAD.top + (ih - usedH) * 0.5;
  return { scale, ox, oy, worldW, worldH, bounds };
}

function toPx(vp: ViewportTransform, wx: number): number {
  return vp.ox + (wx - vp.bounds.xMin) * vp.scale;
}

function toPy(vp: ViewportTransform, wy: number): number {
  return vp.oy + (vp.bounds.yMax - wy) * vp.scale;
}

function niceTicks(min: number, max: number, target = 6): number[] {
  const span = max - min;
  if (span <= 0 || !Number.isFinite(span)) return [0];
  const raw = span / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm < 1.5 ? 1 * mag : norm < 3.5 ? 2 * mag : norm < 7.5 ? 5 * mag : 10 * mag;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 1e-6; v += step) {
    ticks.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toFixed(6)));
  }
  return ticks;
}

function formatTick(v: number): string {
  if (Math.abs(v) < 1e-9) return '0';
  if (Math.abs(v) >= 100 || Number.isInteger(v)) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(1);
  return v.toFixed(2).replace(/\.?0+$/, '');
}

/** 2.5D extruded prism helper on Canvas 2D */
function drawExtrudedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
  frontFill: string | CanvasGradient,
  topFill: string,
  sideFill: string,
  strokeColor: string
) {
  // Top face
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineTo(x + w + dx, y + dy);
  ctx.lineTo(x + w, y);
  ctx.closePath();
  ctx.fillStyle = topFill;
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Right depth face
  ctx.beginPath();
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + w + dx, y + dy);
  ctx.lineTo(x + w + dx, y + h + dy);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fillStyle = sideFill;
  ctx.fill();
  ctx.stroke();

  // Front face
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.fillStyle = frontFill;
  ctx.fill();
  ctx.stroke();
}

/** 2.5D shaded metallic/ceramic sphere with specular highlight */
function drawSphere25D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  lightColor: string,
  midColor: string,
  darkColor: string
) {
  const grad = ctx.createRadialGradient(
    cx - r * 0.34,
    cy - r * 0.36,
    r * 0.12,
    cx,
    cy,
    r * 1.05
  );
  grad.addColorStop(0, lightColor);
  grad.addColorStop(0.55, midColor);
  grad.addColorStop(1, darkColor);

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = darkColor;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Crisp specular glint
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.3, cy - r * 0.32, r * 0.22, r * 0.13, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fill();
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseRx: number,
  elevation: number
) {
  const factor = Math.max(0.35, 1 / (1 + Math.max(0, elevation) * 0.16));
  const rx = baseRx * factor;
  const ry = Math.max(2.5, rx * 0.28);
  const alpha = 0.26 * factor;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
  grad.addColorStop(0, `rgba(15, 23, 42, ${alpha.toFixed(3)})`);
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

function draw25DScene(
  ctx: CanvasRenderingContext2D,
  labId: MechanicsLabId,
  output: MechanicsOutput,
  frameIdx: number,
  params: Record<string, number>,
  vp: ViewportTransform,
  showTrail: boolean,
  lang: 'vi' | 'en'
) {
  ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Clean paper stage backdrop inside margin
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  const frames = output.frames;
  const curIdx = Math.max(0, Math.min(frameIdx, frames.length - 1));
  const frame: MechanicsFrame | undefined = frames[curIdx];
  if (!frame) return;

  const plotLeft = PAD.left;
  const plotRight = LOGICAL_W - PAD.right;
  const plotTop = PAD.top;
  const plotBottom = LOGICAL_H - PAD.bottom;

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotLeft - 8, plotTop - 8, plotRight - plotLeft + 16, plotBottom - plotTop + 16);
  ctx.clip();

  if (labId === 'projectile') {
    const groundY = toPy(vp, 0);
    const h0 = Math.max(0, Number(params.h0 ?? 2));
    const angleDeg = Number(params.angle ?? 45);
    const x0px = toPx(vp, 0);
    const y0px = toPy(vp, h0);

    // 2.5D ground slab with perspective bench depth
    const slabH = 14;
    const dx = 12;
    const dy = -7;
    ctx.beginPath();
    ctx.moveTo(plotLeft, groundY);
    ctx.lineTo(plotLeft + dx, groundY + dy);
    ctx.lineTo(plotRight, groundY + dy);
    ctx.lineTo(plotRight, groundY);
    ctx.closePath();
    ctx.fillStyle = '#EAE6DB';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#F3F0E8';
    ctx.fillRect(plotLeft, groundY, plotRight - plotLeft, slabH);
    ctx.strokeRect(plotLeft, groundY, plotRight - plotLeft, slabH);

    // Launch pedestal when h0 > 0.1
    if (h0 > 0.1) {
      const pedW = 24;
      const pedH = Math.max(4, groundY - y0px);
      drawExtrudedBox(
        ctx,
        x0px - pedW * 0.5,
        y0px,
        pedW,
        pedH,
        9,
        -5,
        '#E2E8F0',
        '#F8FAFC',
        '#CBD5E1',
        '#64748B'
      );
    }

    // Ideal vacuum dashed trajectory reference
    if (output.referencePath && output.referencePath.length > 1) {
      ctx.save();
      ctx.beginPath();
      output.referencePath.forEach((pt, idx) => {
        const px = toPx(vp, pt.x);
        const py = toPy(vp, pt.y);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Active swept trail
    if (showTrail && curIdx > 0) {
      ctx.beginPath();
      for (let i = 0; i <= curIdx; i++) {
        const pt = frames[i];
        const px = toPx(vp, pt.x);
        const py = toPy(vp, pt.y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // 2.5D cannon barrel at launch origin
    ctx.save();
    ctx.translate(x0px, y0px);
    ctx.rotate((-angleDeg * Math.PI) / 180);
    const barrelGrad = ctx.createLinearGradient(0, -6, 0, 6);
    barrelGrad.addColorStop(0, '#94A3B8');
    barrelGrad.addColorStop(0.45, '#475569');
    barrelGrad.addColorStop(1, '#1E293B');
    ctx.fillStyle = barrelGrad;
    ctx.beginPath();
    ctx.roundRect(-6, -5.5, 28, 11, 3);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Pivot hub
    drawSphere25D(ctx, x0px, y0px, 6.5, '#F8FAFC', '#64748B', '#1E293B');

    // Ground shadow directly beneath projectile
    const projX = toPx(vp, frame.x);
    const projY = toPy(vp, frame.y);
    drawGroundShadow(ctx, projX + 3, groundY - 2, 16, frame.elevation);

    // Impact ripple when close to ground at end of flight
    if (frame.y <= 0.06 && curIdx > 3) {
      ctx.beginPath();
      ctx.ellipse(projX, groundY - 1, 14, 4, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 2.5D Projectile sphere
    drawSphere25D(ctx, projX, projY, 9.5, '#DBEAFE', '#1D4ED8', '#1E3A8A');
  } else if (labId === 'collision') {
    const railY = toPy(vp, 0);
    const m1 = Math.max(0.2, Number(params.m1 ?? 2.5));
    const m2 = Math.max(0.2, Number(params.m2 ?? 1.5));
    const tImpact = Number(output.meta?.tImpact ?? -1);

    // 2.5D extruded optical track rail
    drawExtrudedBox(
      ctx,
      plotLeft + 8,
      railY,
      plotRight - plotLeft - 16,
      16,
      10,
      -6,
      '#ECE8DD',
      '#F7F5EE',
      '#D6D1C4',
      '#94A3B8'
    );

    // Subtle distance tick notches along top rail
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    for (let wx = Math.ceil(vp.bounds.xMin); wx <= Math.floor(vp.bounds.xMax); wx += 1) {
      const tx = toPx(vp, wx);
      if (tx >= plotLeft + 14 && tx <= plotRight - 14) {
        ctx.beginPath();
        ctx.moveTo(tx, railY);
        ctx.lineTo(tx + 4, railY - 3);
        ctx.stroke();
      }
    }

    // Motion trails along rail
    if (showTrail && curIdx > 0) {
      ctx.beginPath();
      ctx.moveTo(toPx(vp, frames[0].x), railY - 2);
      ctx.lineTo(toPx(vp, frame.x), railY - 2);
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(toPx(vp, frames[0].x2 ?? 0), railY - 2);
      ctx.lineTo(toPx(vp, frame.x2 ?? 0), railY - 2);
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    const w1 = Math.max(30, Math.min(54, 24 + m1 * 3.8));
    const h1 = Math.max(24, Math.min(44, 20 + m1 * 3.0));
    const w2 = Math.max(30, Math.min(54, 24 + m2 * 3.8));
    const h2 = Math.max(24, Math.min(44, 20 + m2 * 3.0));

    const c1x = toPx(vp, frame.x);
    const c2x = toPx(vp, frame.x2 ?? 0);

    // Impact flash / compression ring near tImpact
    if (tImpact > 0 && Math.abs(frame.t - tImpact) < output.duration * 0.06) {
      const contactX = 0.5 * (c1x + w1 * 0.5 + c2x - w2 * 0.5);
      ctx.beginPath();
      ctx.ellipse(contactX, railY - 14, 10, 22, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Shadows under carts
    drawGroundShadow(ctx, c1x + 4, railY - 1, w1 * 0.52, 0);
    drawGroundShadow(ctx, c2x + 4, railY - 1, w2 * 0.52, 0);

    // Cart 1 (cobalt)
    drawExtrudedBox(
      ctx,
      c1x - w1 * 0.5,
      railY - h1 - 4,
      w1,
      h1,
      9,
      -5,
      '#3B82F6',
      '#93C5FD',
      '#1D4ED8',
      '#1E3A8A'
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`m₁ ${m1.toFixed(1)}kg`, c1x, railY - h1 * 0.42);

    // Cart 2 (crimson)
    drawExtrudedBox(
      ctx,
      c2x - w2 * 0.5,
      railY - h2 - 4,
      w2,
      h2,
      9,
      -5,
      '#EF4444',
      '#FCA5A5',
      '#B91C1C',
      '#7F1D1D'
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`m₂ ${m2.toFixed(1)}kg`, c2x, railY - h2 * 0.42);
  } else if (labId === 'pendulum') {
    const L = Math.max(0.3, Number(params.L ?? 2.2));
    const m = Math.max(0.1, Number(params.m ?? 1.5));
    const pivotPx = toPx(vp, 0);
    const pivotPy = toPy(vp, 0);
    const floorPy = toPy(vp, -L * 1.15);
    const bobPx = toPx(vp, frame.x);
    const bobPy = toPy(vp, frame.y);

    // Reference floor plane for 2.5D depth shadow
    ctx.beginPath();
    ctx.moveTo(plotLeft + 24, floorPy);
    ctx.lineTo(plotLeft + 36, floorPy - 7);
    ctx.lineTo(plotRight - 24, floorPy - 7);
    ctx.lineTo(plotRight - 36, floorPy);
    ctx.closePath();
    ctx.fillStyle = '#F3F0E8';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Vertical equilibrium plumb line
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pivotPx, pivotPy);
    ctx.lineTo(pivotPx, floorPy - 4);
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.restore();

    // 2.5D ceiling bracket
    drawExtrudedBox(
      ctx,
      pivotPx - 36,
      pivotPy - 16,
      72,
      14,
      8,
      -5,
      '#E2E8F0',
      '#F8FAFC',
      '#CBD5E1',
      '#475569'
    );

    // Swept swing arc trail
    if (showTrail && curIdx > 0) {
      ctx.beginPath();
      const startTrail = Math.max(0, curIdx - 65);
      for (let i = startTrail; i <= curIdx; i++) {
        const pt = frames[i];
        const px = toPx(vp, pt.x);
        const py = toPy(vp, pt.y);
        if (i === startTrail) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = 'rgba(14, 126, 102, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Angle arc at pivot
    const theta = frame.thetaRad ?? 0;
    if (Math.abs(theta) > 0.03) {
      const arcR = Math.min(48, Math.hypot(bobPx - pivotPx, bobPy - pivotPy) * 0.35);
      const startA = Math.PI * 0.5;
      const endA = Math.PI * 0.5 - theta;
      ctx.beginPath();
      ctx.arc(pivotPx, pivotPy, arcR, Math.min(startA, endA), Math.max(startA, endA));
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Metallic rod
    ctx.beginPath();
    ctx.moveTo(pivotPx, pivotPy);
    ctx.lineTo(bobPx, bobPy);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Pivot pin
    drawSphere25D(ctx, pivotPx, pivotPy, 4.5, '#F8FAFC', '#64748B', '#0F172A');

    // Projected bob shadow on floor plane (scales with height above bottom)
    drawGroundShadow(ctx, bobPx + 4, floorPy - 3, 18, frame.elevation);

    // Brass / cobalt pendulum bob
    const bobR = Math.max(10, Math.min(18, 9 + m * 1.4));
    drawSphere25D(ctx, bobPx, bobPy, bobR, '#D1FAE5', '#0E7E66', '#064E3B');
  } else if (labId === 'energy') {
    const c = ENERGY_TRACK_CURVATURE;
    const xStart = vp.bounds.xMin;
    const xEnd = vp.bounds.xMax;
    const sampleCount = 90;
    const dx = 11;
    const dy = -6;

    // 2.5D extruded parabolic track ribbon
    const topPts: Array<{ x: number; y: number }> = [];
    const frontPts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= sampleCount; i++) {
      const wx = xStart + (i / sampleCount) * (xEnd - xStart);
      const wy = c * wx * wx;
      const clampedY = Math.min(vp.bounds.yMax * 0.98, wy);
      frontPts.push({ x: toPx(vp, wx), y: toPy(vp, clampedY) });
      topPts.push({ x: toPx(vp, wx) + dx, y: toPy(vp, clampedY) + dy });
    }

    // Back wall ribbon
    ctx.beginPath();
    frontPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    for (let i = topPts.length - 1; i >= 0; i--) {
      ctx.lineTo(topPts[i].x, topPts[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = '#EAE6DB';
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Front thickness band
    ctx.beginPath();
    frontPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    for (let i = frontPts.length - 1; i >= 0; i--) {
      ctx.lineTo(frontPts[i].x, frontPts[i].y + 10);
    }
    ctx.closePath();
    ctx.fillStyle = '#D6D1C4';
    ctx.fill();
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Swept motion trail along track
    if (showTrail && curIdx > 0) {
      ctx.beginPath();
      const startTrail = Math.max(0, curIdx - 55);
      for (let i = startTrail; i <= curIdx; i++) {
        const pt = frames[i];
        const px = toPx(vp, pt.x);
        const py = toPy(vp, pt.y) - 3;
        if (i === startTrail) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Oriented rolling cart
    const cx = toPx(vp, frame.x);
    const cy = toPy(vp, frame.y);
    const slopeAngle = Math.atan(2 * c * frame.x);

    drawGroundShadow(ctx, cx + 4, cy + 1, 16, 0.1);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-slopeAngle);
    drawExtrudedBox(
      ctx,
      -16,
      -20,
      32,
      18,
      8,
      -5,
      '#2563EB',
      '#93C5FD',
      '#1E40AF',
      '#1E3A8A'
    );
    // Wheels
    drawSphere25D(ctx, -10, -2, 4, '#F8FAFC', '#475569', '#0F172A');
    drawSphere25D(ctx, 10, -2, 4, '#F8FAFC', '#475569', '#0F172A');
    ctx.restore();

    // Compact live mechanical energy column HUD (top-right inside stage)
    const eTotal = Math.max(1e-6, (frame.K ?? 0) + (frame.U ?? 0) + (frame.Q_loss ?? 0));
    const kFrac = (frame.K ?? 0) / eTotal;
    const uFrac = (frame.U ?? 0) / eTotal;
    const qFrac = (frame.Q_loss ?? 0) / eTotal;

    const hudX = plotRight - 134;
    const hudY = plotTop + 8;
    const barW = 24;
    const barMaxH = 62;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(hudX, hudY, 126, 94, 8);
    ctx.fill();
    ctx.stroke();

    const cols = [
      { label: 'K', frac: kFrac, color: '#1D4ED8' },
      { label: 'U', frac: uFrac, color: '#0E7E66' },
      { label: 'Q', frac: qFrac, color: '#B45309' },
    ];
    cols.forEach((col, i) => {
      const bx = hudX + 16 + i * 35;
      const by = hudY + 14;
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(bx, by, barW, barMaxH);
      const fillH = Math.max(0, Math.min(barMaxH, col.frac * barMaxH));
      ctx.fillStyle = col.color;
      ctx.fillRect(bx, by + barMaxH - fillH, barW, fillH);
      ctx.strokeStyle = '#CBD5E1';
      ctx.strokeRect(bx, by, barW, barMaxH);
      ctx.fillStyle = '#0F172A';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(col.label, bx + barW * 0.5, by + barMaxH + 13);
    });
  } else if (labId === 'friction') {
    const angleDeg = Math.max(0, Math.min(60, Number(params.angle ?? 22)));
    const rad = (angleDeg * Math.PI) / 180;
    const rampLen = 10.0;
    const baseX = toPx(vp, 0);
    const baseY = toPy(vp, 0);
    const topX = toPx(vp, rampLen * Math.cos(rad));
    const topY = toPy(vp, rampLen * Math.sin(rad));
    const dx = 14;
    const dy = -8;

    // 2.5D extruded wedge ramp
    // Top inclined face (depth extrusion)
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(topX, topY);
    ctx.lineTo(topX + dx, topY + dy);
    ctx.lineTo(baseX + dx, baseY + dy);
    ctx.closePath();
    ctx.fillStyle = '#F7F5EE';
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Right vertical depth face
    ctx.beginPath();
    ctx.moveTo(topX, baseY);
    ctx.lineTo(topX, topY);
    ctx.lineTo(topX + dx, topY + dy);
    ctx.lineTo(topX + dx, baseY + dy);
    ctx.closePath();
    ctx.fillStyle = '#D6D1C4';
    ctx.fill();
    ctx.stroke();

    // Front triangular wedge face
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(topX, baseY);
    ctx.lineTo(topX, topY);
    ctx.closePath();
    ctx.fillStyle = '#EAE6DB';
    ctx.fill();
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Angle arc at base
    if (angleDeg > 1) {
      ctx.beginPath();
      ctx.arc(baseX, baseY, 34, -rad, 0);
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#B45309';
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${angleDeg.toFixed(0)}°`, baseX + 38, baseY - 6);
    }

    // Motion trail along slope
    if (showTrail && curIdx > 0) {
      ctx.beginPath();
      ctx.moveTo(toPx(vp, frames[0].x), toPy(vp, frames[0].y));
      ctx.lineTo(toPx(vp, frame.x), toPy(vp, frame.y));
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.55)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Block on ramp
    const bx = toPx(vp, frame.x);
    const by = toPy(vp, frame.y);
    const isStatic = frame.regime === 'static';

    drawGroundShadow(ctx, bx + 4, by + 1, 20, 0);

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-rad);
    drawExtrudedBox(
      ctx,
      -22,
      -28,
      44,
      28,
      10,
      -6,
      isStatic ? '#0E7E66' : '#D97706',
      isStatic ? '#6EE7B7' : '#FCD34D',
      isStatic ? '#065F46' : '#B45309',
      '#0F172A'
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      isStatic ? (lang === 'en' ? 'HOLD' : 'NGHỈ') : lang === 'en' ? 'SLIP' : 'TRƯỢT',
      0,
      -10
    );
    ctx.restore();
  }

  ctx.restore();
}

export function MechanicsCanvas25D({
  labId,
  output,
  frameIdx,
  params,
  showVectors,
  showComponents,
  showTrail,
  showGrid,
  lang,
}: MechanicsCanvas25DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(null);

  const vp = useMemo(() => buildViewport(output.bounds), [output.bounds]);

  // Draw Canvas 2.5D scene on every frame or parameter/layer change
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
    draw25DScene(ctx, labId, output, frameIdx, params, vp, showTrail, lang);
    ctx.restore();
  }, [labId, output, frameIdx, params, vp, showTrail, lang]);

  const xTicks = useMemo(() => niceTicks(vp.bounds.xMin, vp.bounds.xMax, 7), [vp.bounds]);
  const yTicks = useMemo(() => niceTicks(vp.bounds.yMin, vp.bounds.yMax, 6), [vp.bounds]);

  const vectors: VectorArrow[] = useMemo(() => {
    if (!showVectors) return [];
    return output.vectorsAt(frameIdx, params);
  }, [showVectors, output, frameIdx, params]);

  // Normalize vector arrow pixel lengths smoothly while keeping physical relative scale
  const renderedArrows = useMemo(() => {
    const maxMag = vectors.reduce((acc, v) => Math.max(acc, Math.hypot(v.dx, v.dy)), 1e-6);
    const targetMaxPx = 76;
    const rawScale = vp.scale * 0.45;
    const clampedScale = maxMag * rawScale > targetMaxPx ? targetMaxPx / maxMag : Math.max(rawScale, 4.5);

    return vectors.map((v, i) => {
      const ox = toPx(vp, v.originX);
      const oy = toPy(vp, v.originY);
      const pxDx = v.dx * clampedScale;
      const pxDy = -v.dy * clampedScale; // SVG y points down
      return {
        ...v,
        id: `${v.kind}-${v.label}-${i}`,
        ox,
        oy,
        ex: ox + pxDx,
        ey: oy + pxDy,
        pxDx,
        pxDy,
      };
    });
  }, [vectors, vp]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const lx = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const ly = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
    const wx = vp.bounds.xMin + (lx - vp.ox) / vp.scale;
    const wy = vp.bounds.yMax - (ly - vp.oy) / vp.scale;
    setCursorWorld({ x: wx, y: wy });
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setCursorWorld(null)}
      className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-border bg-card shadow-sm cursor-crosshair select-none"
    >
      {/* Layer 1: High-DPI 2.5D Canvas Renderer */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full block" />

      {/* Layer 2: Aligned Vector & Cartesian Coordinate SVG Overlay */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${LOGICAL_W} ${LOGICAL_H}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          {['#1D4ED8', '#DC2626', '#B45309', '#0E7E66', '#475569'].map((hex) => (
            <marker
              key={hex}
              id={`mech-arrow-${hex.slice(1)}`}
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

        {/* Cartesian Grid & Tick Labels */}
        {showGrid && (
          <g>
            {xTicks.map((tx) => {
              const px = toPx(vp, tx);
              if (px < PAD.left - 2 || px > LOGICAL_W - PAD.right + 2) return null;
              return (
                <g key={`gx-${tx}`}>
                  <line
                    x1={px}
                    y1={PAD.top}
                    x2={px}
                    y2={LOGICAL_H - PAD.bottom}
                    stroke={Math.abs(tx) < 1e-6 ? '#94A3B8' : '#E2E8F0'}
                    strokeWidth={Math.abs(tx) < 1e-6 ? 1.15 : 0.8}
                    strokeDasharray={Math.abs(tx) < 1e-6 ? undefined : '2 3'}
                  />
                  <text
                    x={px}
                    y={LOGICAL_H - PAD.bottom + 15}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill="#64748B"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatTick(tx)}
                  </text>
                </g>
              );
            })}
            {yTicks.map((ty) => {
              const py = toPy(vp, ty);
              if (py < PAD.top - 2 || py > LOGICAL_H - PAD.bottom + 2) return null;
              return (
                <g key={`gy-${ty}`}>
                  <line
                    x1={PAD.left}
                    y1={py}
                    x2={LOGICAL_W - PAD.right}
                    y2={py}
                    stroke={Math.abs(ty) < 1e-6 ? '#94A3B8' : '#E2E8F0'}
                    strokeWidth={Math.abs(ty) < 1e-6 ? 1.15 : 0.8}
                    strokeDasharray={Math.abs(ty) < 1e-6 ? undefined : '2 3'}
                  />
                  <text
                    x={PAD.left - 7}
                    y={py + 3}
                    textAnchor="end"
                    fontSize="9.5"
                    fill="#64748B"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatTick(ty)}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* Frame border & axis unit captions */}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={LOGICAL_W - PAD.left - PAD.right}
          height={LOGICAL_H - PAD.top - PAD.bottom}
          fill="none"
          stroke="#CBD5E1"
          strokeWidth="1"
        />
        <text
          x={LOGICAL_W - PAD.right}
          y={LOGICAL_H - 10}
          textAnchor="end"
          fontSize="10"
          fill="#64748B"
          fontFamily="JetBrains Mono, monospace"
        >
          x (m)
        </text>
        <text
          x={14}
          y={PAD.top + 8}
          textAnchor="start"
          fontSize="10"
          fill="#64748B"
          fontFamily="JetBrains Mono, monospace"
        >
          y (m)
        </text>

        {/* Dynamic Vector Arrows & Optional Component Projections */}
        {renderedArrows.map((v) => {
          const magPx = Math.hypot(v.pxDx, v.pxDy);
          if (magPx < 2) return null;
          const markerId = `url(#mech-arrow-${v.color.replace('#', '')})`;
          const hasComps =
            showComponents &&
            Math.abs(v.pxDx) > 7 &&
            Math.abs(v.pxDy) > 7;
          return (
            <g key={v.id}>
              {hasComps && (
                <g opacity="0.65">
                  <line
                    x1={v.ox}
                    y1={v.oy}
                    x2={v.ex}
                    y2={v.oy}
                    stroke={v.color}
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={v.ex}
                    y1={v.oy}
                    x2={v.ex}
                    y2={v.ey}
                    stroke={v.color}
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                </g>
              )}
              <line
                x1={v.ox}
                y1={v.oy}
                x2={v.ex}
                y2={v.ey}
                stroke={v.color}
                strokeWidth="2.1"
                markerEnd={markerId}
              />
              <text
                x={v.ex + (v.pxDx >= 0 ? 6 : -6)}
                y={v.ey + (v.pxDy >= 0 ? 11 : -6)}
                textAnchor={v.pxDx >= 0 ? 'start' : 'end'}
                fontSize="11"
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

      {/* Bottom-right live Cartesian coordinate readout */}
      {cursorWorld && (
        <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-border bg-card/95 px-2.5 py-1 font-mono text-[10.5px] tabular text-foreground shadow-sm">
          x = {cursorWorld.x.toFixed(2)} m · y = {cursorWorld.y.toFixed(2)} m
        </div>
      )}
    </div>
  );
}
