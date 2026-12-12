import { useEffect, useRef, useState } from 'react';
import type { Fea2DElementResult, FeaFieldMap, FeaParams, FeaSolution } from '../types';

interface FeaCanvas25DProps {
  params: FeaParams;
  solution: FeaSolution;
  fieldMap: FeaFieldMap;
  warpScale: number;
  showUndeformed: boolean;
  showMesh: boolean;
  showGrid: boolean;
  lang: 'vi' | 'en';
}

function stressRamp(t: number): string {
  // Light-paper calibrated Viridis/Thermal structural ramp: sky -> teal -> amber -> crimson
  const c = Math.max(0, Math.min(1, t));
  let r = 0,
    g = 0,
    b = 0;
  if (c < 0.35) {
    const k = c / 0.35;
    r = 219 - k * 190;
    g = 234 - k * 82;
    b = 254 - k * 36;
  } else if (c < 0.7) {
    const k = (c - 0.35) / 0.35;
    r = 29 + k * 212;
    g = 152 + k * 12;
    b = 218 - k * 190;
  } else {
    const k = (c - 0.7) / 0.3;
    r = 241 - k * 21;
    g = 164 - k * 126;
    b = 28 + k * 10;
  }
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

export function FeaCanvas25D({
  params,
  solution,
  fieldMap,
  warpScale,
  showUndeformed,
  showMesh,
  showGrid,
  lang,
}: FeaCanvas25DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredEl, setHoveredEl] = useState<Fea2DElementResult | null>(null);

  const getElementScalar = (el: Fea2DElementResult): number => {
    if (fieldMap === 'displacement') return el.dispMag * 1000;
    if (fieldMap === 'sigmaX') return Math.abs(el.sigmaX) / 1e6;
    if (fieldMap === 'tauXY') return Math.abs(el.tauXY) / 1e6;
    if (fieldMap === 'strain') return el.strainEq * 1000; // milli-strain
    return el.vonMises / 1e6;
  };

  const maxScalar = (() => {
    if (solution.kind === 'plate2d') {
      return Math.max(1e-6, ...solution.elements2D.map(getElementScalar));
    }
    if (fieldMap === 'displacement') return Math.max(1e-6, solution.maxDisplacementMm);
    if (fieldMap === 'strain') return Math.max(1e-6, solution.maxStrain * 1000);
    return Math.max(1e-6, solution.maxStressMpa);
  })();

  useEffect(() => {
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
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = '#FAF9F5';
    ctx.fillRect(0, 0, width, height);

    const padX = 72;
    const padY = 64;
    const L = params.lengthM;
    const H = params.heightM;
    const scale = Math.min((width - 2 * padX) / L, (height - 2 * padY) / Math.max(H, L * 0.34));
    const originX = (width - L * scale) * 0.5;
    const originY = height * 0.54 + (H * scale) * 0.5;

    const toPx = (x: number) => originX + x * scale;
    const toPy = (y: number) => originY - y * scale;

    if (showGrid) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= width; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy <= height; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }
    }

    // Auto-normalize visual exaggeration so small elastic deformations remain clear
    const maxDispM = Math.max(1e-7, solution.maxDisplacementMm * 1e-3);
    const autoGain = Math.min(1800, (0.14 * L) / maxDispM);
    const effWarp = autoGain * (warpScale / 25);

    if (solution.kind === 'bar1d') {
      const barH = 44;
      const midY = height * 0.5;
      const x0 = toPx(0);

      // Fixed wall hatch on left
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, midY - barH * 0.9);
      ctx.lineTo(x0, midY + barH * 0.9);
      ctx.stroke();
      for (let k = -3; k <= 3; k++) {
        ctx.beginPath();
        ctx.moveTo(x0 - 10, midY + k * 10 + 6);
        ctx.lineTo(x0, midY + k * 10);
        ctx.stroke();
      }

      if (showUndeformed) {
        ctx.strokeStyle = '#94A3B8';
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(x0, midY - barH * 0.5, L * scale, barH);
        ctx.setLineDash([]);
      }

      // Draw 1D elements with 2.5D top extrusion and color stress fill
      const st = solution.stations1D;
      for (let i = 0; i < st.length - 1; i++) {
        const sA = st[i];
        const sB = st[i + 1];
        const pxA = toPx(sA.x + (sA.uMm * 1e-3) * effWarp);
        const pxB = toPx(sB.x + (sB.uMm * 1e-3) * effWarp);
        const w = Math.max(4, pxB - pxA);
        const val =
          fieldMap === 'displacement'
            ? Math.abs(sB.uMm)
            : fieldMap === 'strain'
              ? Math.abs(sB.strain) * 1000
              : Math.abs(sB.stressMpa);

        // 2.5D top depth face
        ctx.fillStyle = '#CBD5E1';
        ctx.beginPath();
        ctx.moveTo(pxA, midY - barH * 0.5);
        ctx.lineTo(pxA + 8, midY - barH * 0.5 - 8);
        ctx.lineTo(pxA + w + 8, midY - barH * 0.5 - 8);
        ctx.lineTo(pxA + w, midY - barH * 0.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = stressRamp(val / maxScalar);
        ctx.fillRect(pxA, midY - barH * 0.5, w, barH);
        if (showMesh) {
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
          ctx.strokeRect(pxA, midY - barH * 0.5, w, barH);
        }
      }

      // Axial Force P arrow at tip
      const last = st[st.length - 1];
      const tipX = toPx(last.x + (last.uMm * 1e-3) * effWarp);
      ctx.strokeStyle = '#B45309';
      ctx.fillStyle = '#B45309';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(tipX + 6, midY);
      ctx.lineTo(tipX + 48, midY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tipX + 54, midY);
      ctx.lineTo(tipX + 44, midY - 5);
      ctx.lineTo(tipX + 44, midY + 5);
      ctx.closePath();
      ctx.fill();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillText(`P = ${params.forceKn.toFixed(1)} kN`, tipX + 8, midY - 12);
    } else if (solution.kind === 'beam') {
      const st = solution.stations1D;
      const beamY = height * 0.44;
      const thicknessPx = Math.max(16, Math.min(34, H * scale * 0.55));

      if (showUndeformed) {
        ctx.strokeStyle = '#94A3B8';
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(toPx(0), beamY - thicknessPx * 0.5, L * scale, thicknessPx);
        ctx.setLineDash([]);
      }

      // Support markers
      if (params.beamSupport === 'cantilever') {
        const x0 = toPx(0);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, beamY - 34);
        ctx.lineTo(x0, beamY + 34);
        ctx.stroke();
      } else {
        // Pin & Roller under beam ends
        [toPx(0), toPx(L)].forEach((sx, idx) => {
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.moveTo(sx, beamY + thicknessPx * 0.5);
          ctx.lineTo(sx - 9, beamY + thicknessPx * 0.5 + 14);
          ctx.lineTo(sx + 9, beamY + thicknessPx * 0.5 + 14);
          ctx.closePath();
          ctx.fill();
          if (idx === 1) {
            ctx.beginPath();
            ctx.arc(sx - 5, beamY + thicknessPx * 0.5 + 18, 3, 0, Math.PI * 2);
            ctx.arc(sx + 5, beamY + thicknessPx * 0.5 + 18, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }

      // Draw deformed Euler-Bernoulli segments
      for (let i = 0; i < st.length - 1; i++) {
        const sA = st[i];
        const sB = st[i + 1];
        const xA = toPx(sA.x);
        const xB = toPx(sB.x);
        const yA = beamY - (sA.uMm * 1e-3) * effWarp * scale;
        const yB = beamY - (sB.uMm * 1e-3) * effWarp * scale;
        const val =
          fieldMap === 'displacement'
            ? Math.max(Math.abs(sA.uMm), Math.abs(sB.uMm))
            : Math.max(Math.abs(sA.stressMpa), Math.abs(sB.stressMpa));

        ctx.fillStyle = stressRamp(val / maxScalar);
        ctx.beginPath();
        ctx.moveTo(xA, yA - thicknessPx * 0.5);
        ctx.lineTo(xB, yB - thicknessPx * 0.5);
        ctx.lineTo(xB, yB + thicknessPx * 0.5);
        ctx.lineTo(xA, yA + thicknessPx * 0.5);
        ctx.closePath();
        ctx.fill();
        if (showMesh) {
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
          ctx.stroke();
        }
      }

      // Downward Load Arrow
      const loadX = params.beamSupport === 'cantilever' ? toPx(L) : toPx(L * 0.5);
      const loadNode = params.beamSupport === 'cantilever' ? st[st.length - 1] : st[Math.floor(st.length / 2)];
      const loadY = beamY - (loadNode.uMm * 1e-3) * effWarp * scale - thicknessPx * 0.5;
      ctx.strokeStyle = '#DC2626';
      ctx.fillStyle = '#DC2626';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(loadX, loadY - 38);
      ctx.lineTo(loadX, loadY - 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(loadX, loadY);
      ctx.lineTo(loadX - 5, loadY - 9);
      ctx.lineTo(loadX + 5, loadY - 9);
      ctx.closePath();
      ctx.fill();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillText(`P=${params.forceKn.toFixed(1)} kN`, loadX + 8, loadY - 22);
    } else {
      // 2D Continuum Plate (CST / Q4)
      // 2.5D shadow plate behind undeformed region
      ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.fillRect(toPx(0) + 8, toPy(H) + 8, L * scale, H * scale);

      if (showUndeformed) {
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        for (const el of solution.elements2D) {
          ctx.beginPath();
          el.nodeIds.forEach((nid, idx) => {
            const n = solution.nodes2D[nid];
            const px = toPx(n.x);
            const py = toPy(n.y);
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.closePath();
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      // Draw deformed contour elements
      for (const el of solution.elements2D) {
        const val = getElementScalar(el);
        ctx.fillStyle = stressRamp(val / maxScalar);
        ctx.beginPath();
        el.nodeIds.forEach((nid, idx) => {
          const n = solution.nodes2D[nid];
          const px = toPx(n.x + n.ux * effWarp);
          const py = toPy(n.y + n.uy * effWarp);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fill();

        if (showMesh || hoveredEl?.id === el.id) {
          ctx.strokeStyle = hoveredEl?.id === el.id ? '#0F172A' : 'rgba(15, 23, 42, 0.25)';
          ctx.lineWidth = hoveredEl?.id === el.id ? 2 : 0.8;
          ctx.stroke();
        }
      }

      // Boundary Condition glyphs
      for (const n of solution.nodes2D) {
        if (!n.fixedX && !n.fixedY) continue;
        const px = toPx(n.x + n.ux * effWarp);
        const py = toPy(n.y + n.uy * effWarp);
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(px - 3, py - 3, 6, 6);
      }
    }

    ctx.fillStyle = '#475569';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(
      `${solution.elementCount} ${params.elementType.toUpperCase()} · ${solution.dofCount} DOF · ${lang === 'en' ? 'Warp scale' : 'Phóng đại biến dạng'} ${warpScale}×`,
      14,
      height - 12
    );

    ctx.restore();
  }, [params, solution, fieldMap, warpScale, showUndeformed, showMesh, showGrid, hoveredEl, maxScalar, lang]);

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-xl border border-border bg-[#FAF9F5]">
        <canvas
          ref={canvasRef}
          className="h-[360px] w-full cursor-crosshair sm:h-[400px]"
          onPointerMove={(e) => {
            if (solution.kind !== 'plate2d' || solution.elements2D.length === 0) {
              setHoveredEl(null);
              return;
            }
            const canvas = canvasRef.current;
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            const padX = 72;
            const padY = 64;
            const L = params.lengthM;
            const H = params.heightM;
            const scale = Math.min((rect.width - 2 * padX) / L, (rect.height - 2 * padY) / Math.max(H, L * 0.34));
            const originX = (rect.width - L * scale) * 0.5;
            const originY = rect.height * 0.54 + (H * scale) * 0.5;
            const wx = (e.clientX - rect.left - originX) / scale;
            const wy = (originY - (e.clientY - rect.top)) / scale;

            let best: Fea2DElementResult | null = null;
            let bestDist = Infinity;
            for (const el of solution.elements2D) {
              const d = Math.hypot(el.cx - wx, el.cy - wy);
              if (d < bestDist && d < Math.max(L, H) * 0.14) {
                bestDist = d;
                best = el;
              }
            }
            setHoveredEl(best);
          }}
          onPointerLeave={() => setHoveredEl(null)}
        />

        {hoveredEl && (
          <div className="pointer-events-none absolute right-3 top-3 rounded-lg border border-border bg-card/95 px-3 py-2 font-mono text-[11px] tabular text-foreground shadow-sm">
            <div>
              El #{hoveredEl.id + 1} · ({hoveredEl.cx.toFixed(2)}m, {hoveredEl.cy.toFixed(2)}m)
            </div>
            <div className="mt-0.5 space-y-0.5 text-muted-foreground">
              <div>
                σ_vm=<span className="text-lab-accel font-medium">{(hoveredEl.vonMises / 1e6).toFixed(2)}</span> MPa · σ_x={(hoveredEl.sigmaX / 1e6).toFixed(1)} MPa
              </div>
              <div>
                τ_xy={(hoveredEl.tauXY / 1e6).toFixed(1)} MPa · |u|={(hoveredEl.dispMag * 1000).toFixed(3)} mm
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Explicit Colorbar Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-medium text-foreground">
            {fieldMap === 'vonMises'
              ? 'Von Mises σ_vm (MPa)'
              : fieldMap === 'displacement'
                ? lang === 'en'
                  ? 'Displacement |u| (mm)'
                  : 'Chuyển vị |u| (mm)'
                : fieldMap === 'sigmaX'
                  ? 'Normal Stress |σ_xx| (MPa)'
                  : fieldMap === 'tauXY'
                    ? 'Shear Stress |τ_xy| (MPa)'
                    : 'Strain ε (‰)'}
          </span>
          <div
            className="h-2.5 w-36 rounded-sm border border-border"
            style={{
              background: 'linear-gradient(90deg, #DBEAFE, #1D98DA, #F1A41C, #DC2626)',
            }}
          />
        </div>
        <div className="flex items-center gap-4 font-mono text-[11px] tabular text-muted-foreground">
          <span>0.00</span>
          <span>{(maxScalar * 0.5).toFixed(2)}</span>
          <span>{maxScalar.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
