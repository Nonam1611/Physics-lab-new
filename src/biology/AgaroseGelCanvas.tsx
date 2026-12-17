import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/translations';
import type { GelBandSpec, GelLaneSpec } from './types';

interface AgaroseGelCanvasProps {
  lanes: GelLaneSpec[];
  gelProgress: number; // 0..1
  agarosePct: number;
  voltageV: number;
  selectedBandId: string | null;
  onSelectBand: (selection: { lane: GelLaneSpec; band: GelBandSpec } | null) => void;
}

interface HitBox {
  x: number;
  y: number;
  w: number;
  h: number;
  lane: GelLaneSpec;
  band: GelBandSpec;
}

export function AgaroseGelCanvas({
  lanes,
  gelProgress,
  agarosePct,
  voltageV,
  selectedBandId,
  onSelectBand,
}: AgaroseGelCanvasProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitBoxesRef = useRef<HitBox[]>([]);
  const [hoveredBand, setHoveredBand] = useState<{
    laneLabel: string;
    band: GelBandSpec;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(300, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Outer dark chamber
      ctx.fillStyle = '#040814';
      ctx.fillRect(0, 0, width, height);

      // Gel tray coordinates
      const padX = 56;
      const padTop = 58;
      const padBottom = 38;
      const trayW = width - padX * 2;
      const trayH = height - padTop - padBottom;

      // UV agarose slab
      const grad = ctx.createLinearGradient(0, padTop, 0, padTop + trayH);
      grad.addColorStop(0, '#09152B');
      grad.addColorStop(1, '#050C1B');
      ctx.fillStyle = grad;
      ctx.fillRect(padX, padTop, trayW, trayH);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(padX, padTop, trayW, trayH);

      // Cathode (-) and Anode (+) polarity bars
      ctx.fillStyle = '#FB7185';
      ctx.fillRect(padX, padTop - 10, trayW, 2.5);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(padX, padTop + trayH + 8, trayW, 2.5);

      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#FB7185';
      ctx.textAlign = 'left';
      ctx.fillText('(-) CATHODE / WELLS', padX, padTop - 18);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`${agarosePct.toFixed(1)}% Agarose · ${voltageV}V`, padX + trayW, padTop - 18);

      ctx.fillStyle = '#22D3EE';
      ctx.textAlign = 'left';
      ctx.fillText('(+) ANODE · DNA MIGRATION →', padX, padTop + trayH + 25);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#6EE7B7';
      ctx.fillText(`RUN ${Math.round(gelProgress * 100)}%`, padX + trayW, padTop + trayH + 25);

      // Reference depth tick marks
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = 1;
      for (let t = 1; t <= 4; t++) {
        const ty = padTop + 26 + ((trayH - 42) * t) / 5;
        ctx.beginPath();
        ctx.moveTo(padX + 6, ty);
        ctx.lineTo(padX + trayW - 6, ty);
        ctx.stroke();
      }

      const nextHits: HitBox[] = [];
      const laneCount = Math.max(1, lanes.length);
      const colW = trayW / laneCount;
      const bandW = Math.min(72, colW * 0.64);
      const wellY = padTop + 14;
      const migrateSpan = trayH - 36;

      lanes.forEach((lane, laneIdx) => {
        const centerX = padX + colW * (laneIdx + 0.5);
        const wellX = centerX - bandW / 2;

        // Lane header label
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = lane.sourceKind === 'ladder' ? '#FBBF24' : '#CBD5E1';
        ctx.textAlign = 'center';
        ctx.fillText(lane.label.slice(0, 14), centerX, padTop + 8);

        // Sample loading well
        ctx.fillStyle = '#020611';
        ctx.fillRect(wellX, wellY, bandW, 8);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.strokeRect(wellX, wellY, bandW, 8);

        // Bands migrating down the lane
        lane.bands.forEach((band) => {
          const travel = Math.max(0.02, gelProgress) * band.relativeMigration;
          const bandY = wellY + 12 + travel * migrateSpan;
          const bandH = band.relativeIntensity > 0.85 ? 6 : 4.5;
          const isSelected = selectedBandId === band.id;
          const isLadder = lane.sourceKind === 'ladder';
          const isPcr = lane.sourceKind === 'pcr';
          const isCrispr = lane.sourceKind === 'crispr';

          const baseColor = isLadder
            ? '#FBBF24'
            : isPcr
              ? '#22D3EE'
              : isCrispr
                ? '#A78BFA'
                : '#34D399';

          // UV Glow pass
          ctx.save();
          ctx.shadowColor = baseColor;
          ctx.shadowBlur = isSelected ? 18 : 10;
          ctx.fillStyle = baseColor;
          ctx.globalAlpha = Math.max(0.35, band.relativeIntensity);
          ctx.fillRect(wellX + 2, bandY - bandH / 2, bandW - 4, bandH);
          ctx.restore();

          if (isSelected) {
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(wellX - 2, bandY - bandH / 2 - 2, bandW + 4, bandH + 4);
          }

          // Label ladder bp markers and sample bands cleanly when separated
          if (gelProgress > 0.25 && (isLadder || bandCountReadable(lane.bands.length))) {
            ctx.font = '500 9.5px "JetBrains Mono", monospace';
            ctx.fillStyle = isLadder ? '#FDE68A' : '#E2E8F0';
            ctx.textAlign = 'left';
            const labelX = Math.min(padX + trayW - 46, wellX + bandW + 4);
            if (isLadder && colW > 78) {
              ctx.fillText(`${band.lengthBp}`, labelX, bandY + 3);
            } else if (!isLadder && lane.bands.length <= 4) {
              ctx.textAlign = 'center';
              ctx.fillText(`${band.lengthBp} bp`, centerX, bandY - 7);
            }
          }

          nextHits.push({
            x: wellX - 4,
            y: bandY - 8,
            w: bandW + 8,
            h: 16,
            lane,
            band,
          });
        });
      });

      hitBoxesRef.current = nextHits;
      ctx.restore();
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(container);
    return () => obs.disconnect();
  }, [lanes, gelProgress, agarosePct, voltageV, selectedBandId]);

  const findHit = (clientX: number, clientY: number): { hit: HitBox; lx: number; ly: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const hit = hitBoxesRef.current.find(
      (b) => lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h
    );
    return hit ? { hit, lx, ly } : null;
  };

  return (
    <div ref={containerRef} className="relative h-full w-full select-none">
      <canvas
        ref={canvasRef}
        onClick={(e) => {
          const found = findHit(e.clientX, e.clientY);
          onSelectBand(found ? { lane: found.hit.lane, band: found.hit.band } : null);
        }}
        onMouseMove={(e) => {
          const found = findHit(e.clientX, e.clientY);
          if (found) {
            setHoveredBand({
              laneLabel: found.hit.lane.label,
              band: found.hit.band,
              x: found.lx,
              y: found.ly,
            });
          } else {
            setHoveredBand(null);
          }
        }}
        onMouseLeave={() => setHoveredBand(null)}
        className="h-full w-full cursor-pointer block"
      />

      {hoveredBand && (
        <div
          className="pointer-events-none absolute z-10 rounded border border-emerald-400/50 bg-[#0A1224] px-2.5 py-1.5 font-mono text-[11px] text-slate-100"
          style={{
            left: Math.max(12, hoveredBand.x + 12),
            top: Math.max(12, hoveredBand.y - 38),
          }}
        >
          <div className="text-emerald-300 font-semibold">
            {hoveredBand.laneLabel} · {hoveredBand.band.lengthBp} bp
          </div>
          <div className="text-[10px] text-slate-400">
            Rf = {hoveredBand.band.relativeMigration.toFixed(2)} ·{' '}
            {isEn ? 'Click to inspect' : 'Nhấn để xem chi tiết'}
          </div>
        </div>
      )}
    </div>
  );
}

function bandCountReadable(count: number): boolean {
  return count <= 5;
}
