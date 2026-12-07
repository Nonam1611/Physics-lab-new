import { useState } from 'react';
import type { TrendPoint } from './types';

interface NuclearTrendChartsProps {
  history: TrendPoint[];
  durationSec: number;
  modelId: 'chernobyl' | 'modern';
}

export function NuclearTrendCharts({
  history,
  durationSec,
  modelId,
}: NuclearTrendChartsProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (history.length === 0) return null;

  const activeIdx =
    hoverIdx !== null ? Math.min(history.length - 1, Math.max(0, hoverIdx)) : history.length - 1;
  const pt = history[activeIdx];

  const mapX = (t: number) => 36 + t * 490;
  const mapY = (val: number) => 116 - Math.min(1.5, Math.max(-0.5, val)) * 56;

  const buildPath = (picker: (p: TrendPoint) => number) =>
    history
      .map((item, i) => `${i === 0 ? 'M' : 'L'}${mapX(item.t).toFixed(1)},${mapY(picker(item)).toFixed(1)}`)
      .join(' ');

  const hx = mapX(pt.t);

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <span className="font-semibold text-cyan-300">
          BIỂU ĐỒ XU HƯỚNG CHUẨN HÓA ({modelId === 'chernobyl' ? 'RBMK-1000' : 'PWR AN TOÀN'})
        </span>
        <div className="flex flex-wrap items-center gap-3 tabular-nums text-[11px]">
          <span className="text-amber-300">Nhiệt: {(pt.thermalNorm * 100).toFixed(0)}%</span>
          <span className="text-cyan-300">
            Độ p.ứng: {pt.reactivityNorm >= 0 ? '+' : ''}
            {pt.reactivityNorm.toFixed(2)}
          </span>
          <span className="text-emerald-300">Lưu lượng: {(pt.coolantFlowNorm * 100).toFixed(0)}%</span>
          <span className="text-rose-300">Ứng suất: {(pt.containmentStressNorm * 100).toFixed(0)}%</span>
          <span className="text-slate-400">t = {(pt.t * durationSec).toFixed(1)}s</span>
        </div>
      </div>

      <svg
        viewBox="0 0 550 142"
        className="mt-1.5 w-full h-32 cursor-crosshair"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = Math.max(0, Math.min(1, (e.clientX - rect.left - rect.width * 0.065) / (rect.width * 0.89)));
          setHoverIdx(Math.round(rel * (history.length - 1)));
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Reference horizontal lines (100% and 0%) */}
        <line x1="36" y1="12" x2="36" y2="128" stroke="#1E3A5F" />
        <line x1="36" y1={mapY(0)} x2="532" y2={mapY(0)} stroke="#334155" strokeDasharray="3 3" />
        <line x1="36" y1={mapY(1)} x2="532" y2={mapY(1)} stroke="#1E3A5F" strokeDasharray="3 3" />

        <text x="6" y={mapY(1) + 3} fill="#94A3B8" fontSize="8.5" fontFamily="monospace">100%</text>
        <text x="6" y={mapY(0) + 3} fill="#94A3B8" fontSize="8.5" fontFamily="monospace">0%</text>

        {/* Curves */}
        <path d={buildPath((p) => p.coolantFlowNorm)} fill="none" stroke="#34D399" strokeWidth="1.6" strokeDasharray="4 2" />
        <path d={buildPath((p) => p.containmentStressNorm)} fill="none" stroke="#F87171" strokeWidth="1.8" />
        <path d={buildPath((p) => p.reactivityNorm)} fill="none" stroke="#22D3EE" strokeWidth="1.9" />
        <path d={buildPath((p) => p.thermalNorm)} fill="none" stroke="#FBBF24" strokeWidth="2.3" />

        {/* Crosshair */}
        <line x1={hx} y1="12" x2={hx} y2="128" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="2 2" opacity="0.7" />
        <circle cx={hx} cy={mapY(pt.thermalNorm)} r="3.5" fill="#FBBF24" />
        <circle cx={hx} cy={mapY(pt.reactivityNorm)} r="3.2" fill="#22D3EE" />
        <circle cx={hx} cy={mapY(pt.containmentStressNorm)} r="3.2" fill="#F87171" />
      </svg>
    </div>
  );
}
