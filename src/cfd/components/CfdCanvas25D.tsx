import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeStreamlines,
  getScalarValueAt,
  probeCfdField,
  sampleCfdVelocityInto,
} from '../engine/NavierStokes2D';
import type { CfdFieldView, CfdProbeSample, CfdSimulationState } from '../types';

interface CfdCanvas25DProps {
  simRef: React.MutableRefObject<CfdSimulationState>;
  tickVersion: number;
  fieldView: CfdFieldView;
  showParticles: boolean;
  showVectors: boolean;
  showStreamlines: boolean;
  showGrid: boolean;
  lang: 'vi' | 'en';
  drawFrameRef?: React.MutableRefObject<(() => void) | null>;
  onMoveObstacle?: (nx: number, ny: number) => void;
}

function colorRampSpeed(t: number): [number, number, number] {
  // Light-paper friendly calibrated telemetry ramp: deep sky -> cobalt -> teal -> amber -> crimson
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.25) {
    const k = c / 0.25;
    return [240 - k * 54, 245 - k * 25, 252 - k * 4];
  }
  if (c < 0.55) {
    const k = (c - 0.25) / 0.3;
    return [186 - k * 150, 220 - k * 90, 248 - k * 24];
  }
  if (c < 0.8) {
    const k = (c - 0.55) / 0.25;
    return [36 + k * 202, 130 + k * 26, 224 - k * 195];
  }
  const k = (c - 0.8) / 0.2;
  return [238 - k * 18, 156 - k * 116, 29 + k * 10];
}

function colorRampDiverging(tSigned: number): [number, number, number] {
  // Coolwarm centered at 0: cobalt negative, crisp off-white zero, crimson positive
  const s = Math.max(-1, Math.min(1, tSigned));
  if (s >= 0) {
    return [
      Math.round(248 - s * 28),
      Math.round(249 - s * 188),
      Math.round(251 - s * 204),
    ];
  }
  const a = -s;
  return [
    Math.round(248 - a * 214),
    Math.round(249 - a * 168),
    Math.round(251 - a * 35),
  ];
}

export function CfdCanvas25D({
  simRef,
  tickVersion,
  fieldView,
  showParticles,
  showVectors,
  showStreamlines,
  showGrid,
  lang,
  drawFrameRef,
  onMoveObstacle,
}: CfdCanvas25DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const imageDataRef = useRef<{ nx: number; ny: number; img: ImageData } | null>(null);
  const streamlinesCacheRef = useRef<{
    steps: number;
    labId: string;
    lines: Array<Array<{ x: number; y: number }>>;
  }>({ steps: -1, labId: '', lines: [] });
  const velTupleRef = useRef<[number, number]>([0, 0]);
  const [probe, setProbe] = useState<CfdProbeSample | null>(null);
  const [draggingObstacle, setDraggingObstacle] = useState(false);

  const state = simRef.current;

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 760;
    const height = canvas.clientHeight || 390;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Margins for 2.5D extruded pipe walls and calibrated coordinate ticks
    const padL = 44;
    const padR = 24;
    const padT = 22;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    ctx.clearRect(0, 0, width, height);

    // Paper canvas backdrop
    ctx.fillStyle = '#FAF9F5';
    ctx.fillRect(0, 0, width, height);

    // 2.5D isometric pipe wall bevel (top & bottom depth thickness)
    ctx.fillStyle = '#E6E9EF';
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL + 10, padT - 9);
    ctx.lineTo(padL + plotW + 10, padT - 9);
    ctx.lineTo(padL + plotW, padT);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#DCE1EA';
    ctx.beginPath();
    ctx.moveTo(padL + plotW, padT);
    ctx.lineTo(padL + plotW + 10, padT - 9);
    ctx.lineTo(padL + plotW + 10, padT + plotH - 9);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.closePath();
    ctx.fill();

    // Offscreen scalar field rasterization with smooth bilinear canvas stretch
    const s = simRef.current;
    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement('canvas');
    }
    const off = offscreenRef.current;
    off.width = s.nx;
    off.height = s.ny;
    const octx = off.getContext('2d');

    // Compute dynamic field range for legend and color ramp
    let maxMag = 1e-6;
    if (fieldView === 'speed') {
      maxMag = Math.max(s.params.inflowSpeed * 1.9, s.telemetry.maxSpeed, 0.5);
    } else if (fieldView === 'pressure') {
      maxMag = Math.max(
        Math.abs(s.telemetry.pMin),
        Math.abs(s.telemetry.pMax),
        0.5 * s.params.density * s.params.inflowSpeed * s.params.inflowSpeed * 0.6,
        50
      );
    } else {
      for (let k = 0; k < s.nx * s.ny; k++) {
        const av = Math.abs(s.curl[k]);
        if (av > maxMag) maxMag = av;
      }
      maxMag = Math.max(maxMag, 6);
    }

    if (octx) {
      let cached = imageDataRef.current;
      if (!cached || cached.nx !== s.nx || cached.ny !== s.ny) {
        cached = { nx: s.nx, ny: s.ny, img: octx.createImageData(s.nx, s.ny) };
        imageDataRef.current = cached;
      }
      const img = cached.img;
      const data = img.data;
      for (let j = 0; j < s.ny; j++) {
        // Canvas y=0 is top => invert j so physics y=0 is bottom
        const canvasRow = s.ny - 1 - j;
        for (let i = 0; i < s.nx; i++) {
          const k = j * s.nx + i;
          const pIdx = (canvasRow * s.nx + i) * 4;

          if (s.solidMask[k] === 1) {
            data[pIdx] = 52;
            data[pIdx + 1] = 61;
            data[pIdx + 2] = 78;
            data[pIdx + 3] = 255;
            continue;
          }
          if (s.solidMask[k] === 2) {
            data[pIdx] = 212;
            data[pIdx + 1] = 218;
            data[pIdx + 2] = 228;
            data[pIdx + 3] = 255;
            continue;
          }

          const val = getScalarValueAt(s, k, fieldView);
          const [r, g, b] =
            fieldView === 'speed'
              ? colorRampSpeed(val / maxMag)
              : colorRampDiverging(val / maxMag);
          data[pIdx] = r;
          data[pIdx + 1] = g;
          data[pIdx + 2] = b;
          data[pIdx + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, padL, padT, plotW, plotH);
      ctx.restore();
    }

    const toPx = (x: number) => padL + (x / s.lx) * plotW;
    const toPy = (y: number) => padT + plotH - (y / s.hy) * plotH;

    // Optional coordinate grid overlay
    if (showGrid) {
      ctx.strokeStyle = 'rgba(21, 25, 33, 0.10)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= 8; gx++) {
        const xPix = padL + (gx / 8) * plotW;
        ctx.beginPath();
        ctx.moveTo(xPix, padT);
        ctx.lineTo(xPix, padT + plotH);
        ctx.stroke();
      }
      for (let gy = 0; gy <= 4; gy++) {
        const yPix = padT + (gy / 4) * plotH;
        ctx.beginPath();
        ctx.moveTo(padL, yPix);
        ctx.lineTo(padL + plotW, yPix);
        ctx.stroke();
      }
    }

    // Streamlines (cached across nearby solver steps to cut tracing overhead by ~3x)
    if (showStreamlines) {
      const cache = streamlinesCacheRef.current;
      if (
        cache.labId !== s.params.labId ||
        cache.lines.length === 0 ||
        Math.abs(s.telemetry.steps - cache.steps) >= 3
      ) {
        cache.lines = computeStreamlines(s, 10);
        cache.steps = s.telemetry.steps;
        cache.labId = s.params.labId;
      }
      const lines = cache.lines;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 1.2;
      for (const path of lines) {
        ctx.beginPath();
        path.forEach((pt, idx) => {
          const px = toPx(pt.x);
          const py = toPy(pt.y);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
    }

    // Velocity vector lattice
    if (showVectors) {
      const stepI = 4;
      const stepJ = 3;
      const scaleArrow = Math.min(20, (plotW / s.nx) * 2.1);
      ctx.strokeStyle = '#0F172A';
      ctx.fillStyle = '#0F172A';
      ctx.lineWidth = 1.15;

      for (let j = 2; j < s.ny - 2; j += stepJ) {
        for (let i = 2; i < s.nx - 2; i += stepI) {
          const k = j * s.nx + i;
          if (s.solidMask[k] !== 0) continue;
          const vx = s.u[k];
          const vy = s.v[k];
          const mag = Math.hypot(vx, vy);
          if (mag < 0.02) continue;

          const x0 = toPx((i + 0.5) * s.dx);
          const y0 = toPy((j + 0.5) * s.dy);
          const norm = Math.min(1.4, mag / Math.max(0.2, s.params.inflowSpeed));
          const len = scaleArrow * norm;
          const dxPx = (vx / mag) * len;
          const dyPx = -(vy / mag) * len;
          const x1 = x0 + dxPx;
          const y1 = y0 + dyPx;

          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          // Crisp arrowhead
          const ang = Math.atan2(dyPx, dxPx);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x1 - 4.2 * Math.cos(ang - 0.45), y1 - 4.2 * Math.sin(ang - 0.45));
          ctx.lineTo(x1 - 4.2 * Math.cos(ang + 0.45), y1 - 4.2 * Math.sin(ang + 0.45));
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Lagrangian tracer particles with tail streaks (zero-allocation velocity sampling)
    if (showParticles) {
      const vel = velTupleRef.current;
      for (const pt of s.particles) {
        if (!sampleCfdVelocityInto(s, pt.x, pt.y, vel)) continue;
        const px = toPx(pt.x);
        const py = toPy(pt.y);
        const sp = Math.hypot(vel[0], vel[1]);
        const tailLen = Math.min(14, sp * 5.2);
        const norm = Math.max(0.01, sp);
        const tx = px - (vel[0] / norm) * tailLen;
        const ty = py + (vel[1] / norm) * tailLen;

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.fillStyle = '#1D4ED8';
        ctx.beginPath();
        ctx.arc(px, py, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2.5D Obstacle silhouette + oblique cast shadow for depth perception
    if (s.params.obstacleShape !== 'none') {
      const cx = toPx(s.params.obstacleX * s.lx);
      const cy = toPy(s.params.obstacleY * s.hy);
      const rx = (s.params.obstacleRadius / s.lx) * plotW;
      const ry = (s.params.obstacleRadius / s.hy) * plotH;

      // Cast 2.5D floor shadow
      ctx.save();
      ctx.translate(6, 7);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      if (s.params.obstacleShape === 'cylinder') {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.params.obstacleShape === 'square') {
        ctx.fillRect(cx - rx * 0.92, cy - ry * 0.92, rx * 1.84, ry * 1.84);
      } else {
        ctx.beginPath();
        ctx.ellipse(cx + rx * 0.2, cy, rx * 1.65, ry * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Solid obstacle body with subtle metallic shading
      const grad = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
      grad.addColorStop(0, '#64748B');
      grad.addColorStop(0.5, '#334155');
      grad.addColorStop(1, '#1E293B');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.4;

      if (s.params.obstacleShape === 'cylinder') {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (s.params.obstacleShape === 'square') {
        ctx.fillRect(cx - rx * 0.92, cy - ry * 0.92, rx * 1.84, ry * 1.84);
        ctx.strokeRect(cx - rx * 0.92, cy - ry * 0.92, rx * 1.84, ry * 1.84);
      } else {
        // Streamlined foil
        const chordPx = rx * 3.2;
        const x0Px = cx - rx * 1.3;
        ctx.beginPath();
        for (let k = 0; k <= 24; k++) {
          const xi = k / 24;
          const ht =
            5 *
            (0.28 * ry * 2.2) *
            (0.2969 * Math.sqrt(xi) -
              0.126 * xi -
              0.3516 * xi * xi +
              0.2843 * xi * xi * xi -
              0.1015 * xi * xi * xi * xi);
          const px = x0Px + xi * chordPx;
          const py = cy - ht;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        for (let k = 24; k >= 0; k--) {
          const xi = k / 24;
          const ht =
            5 *
            (0.28 * ry * 2.2) *
            (0.2969 * Math.sqrt(xi) -
              0.126 * xi -
              0.3516 * xi * xi +
              0.2843 * xi * xi * xi -
              0.1015 * xi * xi * xi * xi);
          ctx.lineTo(x0Px + xi * chordPx, cy + ht);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Channel frame & axis ticks
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(padL, padT, plotW, plotH);

    ctx.fillStyle = '#475569';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let tx = 0; tx <= 4; tx++) {
      const valX = (tx / 4) * s.lx;
      ctx.fillText(`${valX.toFixed(1)}m`, padL + (tx / 4) * plotW, padT + plotH + 15);
    }
    ctx.textAlign = 'right';
    for (let ty = 0; ty <= 2; ty++) {
      const valY = (ty / 2) * s.hy;
      ctx.fillText(`${valY.toFixed(1)}`, padL - 6, padT + plotH - (ty / 2) * plotH + 3);
    }
    ctx.textAlign = 'left';
    ctx.fillText(
      lang === 'en'
        ? `Inlet U₀=${s.params.inflowSpeed.toFixed(2)} m/s (${s.params.boundaryMode === 'noslip_walls' ? 'No-Slip Walls' : 'Free-Slip Walls'})`
        : `Đầu vào U₀=${s.params.inflowSpeed.toFixed(2)} m/s (${s.params.boundaryMode === 'noslip_walls' ? 'Thành không trượt' : 'Thành trượt tự do'})`,
      padL,
      padT - 7
    );

    ctx.restore();
  }, [fieldView, showParticles, showVectors, showStreamlines, showGrid, lang, simRef]);

  useEffect(() => {
    if (drawFrameRef) {
      drawFrameRef.current = drawFrame;
    }
    return () => {
      if (drawFrameRef && drawFrameRef.current === drawFrame) {
        drawFrameRef.current = null;
      }
    };
  }, [drawFrame, drawFrameRef]);

  useEffect(() => {
    drawFrame();
  }, [drawFrame, tickVersion]);

  const toPhysicsCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const padL = 44;
    const padR = 24;
    const padT = 22;
    const padB = 34;
    const plotW = rect.width - padL - padR;
    const plotH = rect.height - padT - padB;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const nx = (mx - padL) / plotW;
    const ny = 1 - (my - padT) / plotH;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
    return {
      nx,
      ny,
      x: nx * state.lx,
      y: ny * state.hy,
    };
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-xl border border-border bg-[#FAF9F5]">
        <canvas
          ref={canvasRef}
          className="h-[360px] w-full cursor-crosshair sm:h-[400px]"
          onPointerDown={(e) => {
            const coords = toPhysicsCoords(e);
            if (!coords) return;
            const s = simRef.current;
            if (s.params.obstacleShape !== 'none' && onMoveObstacle) {
              const dx = coords.x - s.params.obstacleX * s.lx;
              const dy = coords.y - s.params.obstacleY * s.hy;
              if (Math.hypot(dx, dy) <= s.params.obstacleRadius * 1.7) {
                setDraggingObstacle(true);
                e.currentTarget.setPointerCapture(e.pointerId);
                return;
              }
            }
            setProbe(probeCfdField(s, coords.x, coords.y));
          }}
          onPointerMove={(e) => {
            const coords = toPhysicsCoords(e);
            if (!coords) {
              setProbe(null);
              return;
            }
            if (draggingObstacle && onMoveObstacle) {
              onMoveObstacle(
                Math.max(0.18, Math.min(0.65, coords.nx)),
                Math.max(0.22, Math.min(0.78, coords.ny))
              );
            }
            setProbe(probeCfdField(simRef.current, coords.x, coords.y));
          }}
          onPointerUp={() => setDraggingObstacle(false)}
          onPointerLeave={() => {
            setDraggingObstacle(false);
            setProbe(null);
          }}
        />

        {probe && (
          <div className="pointer-events-none absolute right-3 top-3 rounded-lg border border-border bg-card/95 px-3 py-2 font-mono text-[11px] tabular text-foreground shadow-sm">
            <div>
              x={probe.x.toFixed(2)}m · y={probe.y.toFixed(2)}m
            </div>
            {probe.inSolid ? (
              <div className="text-muted-foreground">
                {lang === 'en' ? 'Solid Boundary' : 'Vật cản / Thành ống'}
              </div>
            ) : (
              <div className="mt-0.5 space-y-0.5 text-muted-foreground">
                <div>
                  |u|=<span className="text-lab-velocity font-medium">{probe.speed.toFixed(3)}</span> m/s (u={probe.u.toFixed(2)}, v={probe.v.toFixed(2)})
                </div>
                <div>
                  p=<span className="text-lab-force font-medium">{probe.pressure.toFixed(1)}</span> Pa · ω={probe.vorticity.toFixed(2)} s⁻¹
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Explicit Colormap Ramp Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-medium text-foreground">
            {fieldView === 'speed'
              ? lang === 'en'
                ? 'Speed |u| (m/s)'
                : 'Tốc độ |u| (m/s)'
              : fieldView === 'pressure'
                ? lang === 'en'
                  ? 'Gauge Pressure p (Pa)'
                  : 'Áp suất tương đối p (Pa)'
                : lang === 'en'
                  ? 'Vorticity ω (s⁻¹)'
                  : 'Độ xoáy ω (s⁻¹)'}
          </span>
          <div
            className="h-2.5 w-36 rounded-sm border border-border"
            style={{
              background:
                fieldView === 'speed'
                  ? 'linear-gradient(90deg, #F0F5FC, #1D4ED8, #D97706, #DC2626)'
                  : 'linear-gradient(90deg, #1D4ED8, #F8FAFC, #DC2626)',
            }}
          />
        </div>
        <div className="flex items-center gap-4 font-mono text-[11px] tabular text-muted-foreground">
          {fieldView === 'speed' ? (
            <>
              <span>0.00</span>
              <span>{(state.telemetry.maxSpeed * 0.5).toFixed(2)}</span>
              <span>{state.telemetry.maxSpeed.toFixed(2)} m/s</span>
            </>
          ) : fieldView === 'pressure' ? (
            <>
              <span>{state.telemetry.pMin.toFixed(0)} Pa</span>
              <span>0 Pa</span>
              <span>+{state.telemetry.pMax.toFixed(0)} Pa</span>
            </>
          ) : (
            <>
              <span>−ω (CW)</span>
              <span>0 s⁻¹</span>
              <span>+ω (CCW)</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
