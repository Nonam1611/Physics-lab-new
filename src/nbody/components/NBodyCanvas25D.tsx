import { useCallback, useEffect, useRef, useState } from 'react';
import type { NBodyBody, NBodyState } from '../types';

interface NBodyCanvas25DProps {
  simRef: React.MutableRefObject<NBodyState>;
  tickVersion: number;
  viewRadius: number;
  showTrails: boolean;
  showVectors: boolean;
  showAccel: boolean;
  showCom: boolean;
  showGrid: boolean;
  selectedBodyId: string | null;
  lang: 'vi' | 'en';
  drawFrameRef?: React.MutableRefObject<(() => void) | null>;
  onSelectBody?: (id: string) => void;
  onDragBody?: (id: string, x: number, y: number) => void;
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  label: string
) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 6) return;
  const ang = Math.atan2(y1 - y0, x1 - x0);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;

  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - 7 * Math.cos(ang - 0.42), y1 - 7 * Math.sin(ang - 0.42));
  ctx.lineTo(x1 - 7 * Math.cos(ang + 0.42), y1 - 7 * Math.sin(ang + 0.42));
  ctx.closePath();
  ctx.fill();

  ctx.font = 'italic 12px "Fraunces", serif';
  ctx.fillText(label, x1 + 6 * Math.cos(ang), y1 + 6 * Math.sin(ang) + 3);
}

export function NBodyCanvas25D({
  simRef,
  tickVersion,
  viewRadius,
  showTrails,
  showVectors,
  showAccel,
  showCom,
  showGrid,
  selectedBodyId,
  lang,
  drawFrameRef,
  onSelectBody,
  onDragBody,
}: NBodyCanvas25DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(null);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 760;
    const height = canvas.clientHeight || 420;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Light Scientific Paper backdrop with subtle radial depth vignette
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      30,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    bg.addColorStop(0, '#FFFFFF');
    bg.addColorStop(1, '#F3F1EA');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.5;
    const scale = Math.min(width, height) / (2 * viewRadius);

    const toPx = (x: number) => cx + x * scale;
    const toPy = (y: number) => cy - y * scale;

    const state = simRef.current;

    // 2.5D perspective reference grid + polar rings
    if (showGrid) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      const step = viewRadius > 6 ? 2 : 1;
      for (let gx = -Math.ceil(viewRadius * 1.6); gx <= Math.ceil(viewRadius * 1.6); gx += step) {
        const px = toPx(gx);
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
        ctx.stroke();
      }
      for (let gy = -Math.ceil(viewRadius); gy <= Math.ceil(viewRadius); gy += step) {
        const py = toPy(gy);
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
        ctx.stroke();
      }

      // Concentric reference radii (2.5D foreshortened rings centered at CoM)
      const comPx = toPx(state.invariants.comX);
      const comPy = toPy(state.invariants.comY);
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.12)';
      ctx.setLineDash([4, 4]);
      for (let r = 1; r <= Math.floor(viewRadius); r += step) {
        ctx.beginPath();
        ctx.ellipse(comPx, comPy, r * scale, r * scale * 0.94, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Axes through origin
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.38)';
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(width, cy);
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.stroke();
    }

    // Center of Mass Reticle (+)
    if (showCom) {
      const mx = toPx(state.invariants.comX);
      const my = toPy(state.invariants.comY);
      ctx.strokeStyle = '#0E7E66';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mx - 8, my);
      ctx.lineTo(mx + 8, my);
      ctx.moveTo(mx, my - 8);
      ctx.lineTo(mx, my + 8);
      ctx.stroke();
      ctx.fillStyle = '#0E7E66';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillText('CoM', mx + 10, my - 6);
    }

    // Orbital Trails
    if (showTrails) {
      for (const b of state.bodies) {
        if (b.trail.length < 2) continue;
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = 0.58;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        b.trail.forEach((pt, idx) => {
          const px = toPx(pt.x);
          const py = toPy(pt.y);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // 2.5D Celestial Bodies (drop shadow onto orbital plane + spherical highlight gradient)
    for (const b of state.bodies) {
      const px = toPx(b.x);
      const py = toPy(b.y);
      const rPx = Math.max(6, Math.min(26, b.radius * scale));

      // Ground-plane 2.5D shadow offset
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath();
      ctx.ellipse(px + 5, py + 7, rPx * 0.95, rPx * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shaded body sphere
      const sphere = ctx.createRadialGradient(
        px - rPx * 0.35,
        py - rPx * 0.35,
        rPx * 0.12,
        px,
        py,
        rPx
      );
      sphere.addColorStop(0, '#FFFFFF');
      sphere.addColorStop(0.32, b.color);
      sphere.addColorStop(1, '#0F172A');

      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(px, py, rPx, 0, Math.PI * 2);
      ctx.fill();

      if (b.id === selectedBodyId) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(px, py, rPx + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Label
      ctx.fillStyle = '#0F172A';
      ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${b.name} (${b.mass.toFixed(1)})`, px + rPx + 6, py - 4);

      // Velocity vector v (Cobalt)
      if (showVectors) {
        const vScale = 14;
        drawArrow(ctx, px, py, px + b.vx * vScale, py - b.vy * vScale, '#1D4ED8', 'v');
      }

      // Gravitational Force F (Amber) and Acceleration a (Crimson)
      if (showAccel || state.labId === 'vectors') {
        const fMag = Math.hypot(b.fx, b.fy);
        const aMag = Math.hypot(b.ax, b.ay);
        if (fMag > 1e-4) {
          const fLen = Math.min(68, 12 * Math.log1p(fMag));
          drawArrow(
            ctx,
            px,
            py,
            px + (b.fx / fMag) * fLen,
            py - (b.fy / fMag) * fLen,
            '#B45309',
            'F'
          );
        }
        if (aMag > 1e-4 && showAccel) {
          const aLen = Math.min(54, 10 * Math.log1p(aMag));
          drawArrow(
            ctx,
            px,
            py,
            px + (b.ax / aMag) * aLen,
            py - (b.ay / aMag) * aLen,
            '#DC2626',
            'a'
          );
        }
      }
    }

    // Scale bar & coordinates
    ctx.fillStyle = '#475569';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(
      `t = ${state.invariants.time.toFixed(2)} · ${state.integrator.toUpperCase()} · ${lang === 'en' ? 'Grid 1 unit = 1 AU*' : '1 ô = 1 đv quỹ đạo'}`,
      14,
      height - 12
    );

    ctx.restore();
  }, [viewRadius, showTrails, showVectors, showAccel, showCom, showGrid, selectedBodyId, lang, simRef]);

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

  const toWorld = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width, rect.height) / (2 * viewRadius);
    const x = (e.clientX - rect.left - rect.width * 0.5) / scale;
    const y = -(e.clientY - rect.top - rect.height * 0.5) / scale;
    return { x, y };
  };

  const findHitBody = (wx: number, wy: number): NBodyBody | null => {
    const state = simRef.current;
    for (const b of state.bodies) {
      if (Math.hypot(wx - b.x, wy - b.y) <= Math.max(0.28, b.radius * 1.8)) {
        return b;
      }
    }
    return null;
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-[#FAF9F5]">
      <canvas
        ref={canvasRef}
        className="h-[400px] w-full cursor-crosshair sm:h-[440px]"
        onPointerDown={(e) => {
          const w = toWorld(e);
          if (!w) return;
          const hit = findHitBody(w.x, w.y);
          if (hit) {
            onSelectBody?.(hit.id);
            if (onDragBody) {
              setDraggingId(hit.id);
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          }
        }}
        onPointerMove={(e) => {
          const w = toWorld(e);
          if (!w) return;
          setCursorWorld(w);
          if (draggingId && onDragBody) {
            onDragBody(draggingId, Number(w.x.toFixed(2)), Number(w.y.toFixed(2)));
          }
        }}
        onPointerUp={() => setDraggingId(null)}
        onPointerLeave={() => {
          setDraggingId(null);
          setCursorWorld(null);
        }}
      />

      {cursorWorld && (
        <div className="pointer-events-none absolute right-3 top-3 rounded-lg border border-border bg-card/95 px-2.5 py-1.5 font-mono text-[11px] tabular text-foreground shadow-sm">
          x={cursorWorld.x.toFixed(2)} · y={cursorWorld.y.toFixed(2)}
        </div>
      )}
    </div>
  );
}
