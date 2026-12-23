import { useMemo, useRef, useState } from 'react';
import { FUNGI_GATE_POSITION, type EvolutionStageId } from './evolutionCatalog';
import { isStageNextUp, type EvolutionSummary } from './evolutionStore';

interface EvolutionTree25DProps {
  summary: EvolutionSummary;
  selectedId: EvolutionStageId | 'fungi_gate';
  onSelect: (id: EvolutionStageId | 'fungi_gate') => void;
  isEn: boolean;
}

function hexPoints(cx: number, cy: number, rx: number, ry: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    pts.push(`${(cx + rx * Math.cos(angle)).toFixed(1)},${(cy + ry * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function hexSideWall(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  depth: number,
  startIdx: number,
  endIdx: number
): string {
  const p = (idx: number) => {
    const angle = (Math.PI / 3) * idx - Math.PI / 6;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)] as const;
  };
  const [x1, y1] = p(startIdx);
  const [x2, y2] = p(endIdx);
  return `${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${(
    y2 + depth
  ).toFixed(1)} ${x1.toFixed(1)},${(y1 + depth).toFixed(1)}`;
}

function StageGlyph({
  stageId,
  x,
  y,
  color,
}: {
  stageId: EvolutionStageId;
  x: number;
  y: number;
  color: string;
}) {
  if (stageId === 'stage_gene') {
    return (
      <g transform={`translate(${x}, ${y})`} stroke={color} fill="none" strokeWidth="1.9" strokeLinecap="round">
        <path d="M-12 -11 C-4 -11, 4 11, 12 11" />
        <path d="M-12 11 C-4 11, 4 -11, 12 -11" opacity="0.72" />
        <line x1="-8" y1="-6" x2="8" y2="-6" strokeWidth="1.2" opacity="0.7" />
        <line x1="-5" y1="0" x2="5" y2="0" strokeWidth="1.2" opacity="0.85" />
        <line x1="-8" y1="6" x2="8" y2="6" strokeWidth="1.2" opacity="0.7" />
      </g>
    );
  }
  if (stageId === 'stage_cell') {
    return (
      <g transform={`translate(${x}, ${y})`} stroke={color} fill="none" strokeWidth="1.7">
        <ellipse cx="0" cy="0" rx="14" ry="10.5" />
        <ellipse cx="0" cy="0" rx="10.5" ry="7.4" strokeDasharray="3 2" opacity="0.55" />
        <circle cx="-1" cy="-0.5" r="4.2" fill={color} fillOpacity="0.18" />
        <circle cx="7" cy="2" r="1.4" fill={color} stroke="none" opacity="0.8" />
      </g>
    );
  }
  if (stageId === 'stage_function') {
    return (
      <g transform={`translate(${x}, ${y})`} stroke={color} fill="none" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-12 4 C-7 -4, -3 -4, 2 4 C7 10, 10 8, 12 2" />
        <circle cx="-11" cy="4" r="2.2" fill={color} fillOpacity="0.3" />
        <circle cx="0" cy="-6" r="2.2" fill={color} fillOpacity="0.45" />
        <circle cx="11" cy="-3" r="2.6" fill={color} fillOpacity="0.65" />
        <path d="M-7 -3 L-2 -6" strokeDasharray="2 2" opacity="0.75" />
        <path d="M3 -5 L8 -3" strokeDasharray="2 2" opacity="0.75" />
      </g>
    );
  }
  if (stageId === 'stage_growth') {
    return (
      <g transform={`translate(${x}, ${y})`} stroke={color} fill="none" strokeWidth="1.7" strokeLinecap="round">
        <path d="M-13 0 L-2 0 L8 -9" />
        <path d="M-2 0 L8 9" />
        <path d="M2 -4 L12 -4" strokeDasharray="2 2" opacity="0.7" />
        <path d="M2 4 L12 4" strokeDasharray="2 2" opacity="0.7" />
        <circle cx="-2" cy="0" r="2.5" fill={color} fillOpacity="0.35" />
      </g>
    );
  }
  return (
    <g transform={`translate(${x}, ${y})`} stroke={color} fill="none" strokeWidth="1.6">
      <circle cx="-6" cy="-4" r="5" fill={color} fillOpacity="0.16" />
      <circle cx="6" cy="-4" r="5" fill={color} fillOpacity="0.16" />
      <circle cx="-5" cy="7" r="3.4" />
      <circle cx="5" cy="7" r="3.4" />
      <path d="M-4 1 L-4 3.6 M4 1 L4 3.6" opacity="0.65" />
    </g>
  );
}

export function EvolutionTree25D({
  summary,
  selectedId,
  onSelect,
  isEn,
}: EvolutionTree25DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 6, ry: -3 });

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: 6 - ny * 6.5,
      ry: nx * 8.5 - 1.5,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 6, ry: -3 });
  };

  const connections = useMemo(() => {
    const items: Array<{
      id: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      active: boolean;
      color: string;
    }> = [];

    for (let i = 0; i < summary.stages.length - 1; i += 1) {
      const a = summary.stages[i];
      const b = summary.stages[i + 1];
      items.push({
        id: `${a.stage.id}-${b.stage.id}`,
        x1: a.stage.boardX,
        y1: a.stage.boardY - a.stage.elevationZ,
        x2: b.stage.boardX,
        y2: b.stage.boardY - b.stage.elevationZ,
        active: a.completed,
        color: a.completed ? a.stage.accentHex : '#334155',
      });
    }

    const last = summary.stages[summary.stages.length - 1];
    if (last) {
      items.push({
        id: 'last-fungi',
        x1: last.stage.boardX,
        y1: last.stage.boardY - last.stage.elevationZ,
        x2: FUNGI_GATE_POSITION.boardX,
        y2: FUNGI_GATE_POSITION.boardY - FUNGI_GATE_POSITION.elevationZ,
        active: last.completed && summary.fungiUnlocked,
        color: summary.fungiUnlocked ? '#10b981' : '#334155',
      });
    }
    return items;
  }, [summary]);

  const fungiCx = FUNGI_GATE_POSITION.boardX;
  const fungiTopY = FUNGI_GATE_POSITION.boardY - FUNGI_GATE_POSITION.elevationZ;

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full overflow-hidden rounded-xl border border-slate-800 bg-[#050a16] select-none"
      style={{ perspective: '1150px' }}
    >
      {/* Top quiet overlay legend */}
      <div className="pointer-events-none relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#060c1a]/90 px-4 py-2.5 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-200">
            {isEn ? 'Evolutionary Map (2.5D)' : 'Bản đồ Tiến hóa (2.5D)'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {isEn
              ? 'Select any pedestal to inspect practice requirements'
              : 'Chọn từng bệ để xem nhiệm vụ thực hành'}
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
          <span className="text-emerald-300">
            {isEn ? 'Completed' : 'Hoàn thành'}: {summary.completedStageCount}/{summary.totalStageCount}
          </span>
          <span aria-hidden="true" className="text-slate-700">|</span>
          <span className="text-cyan-300">
            {summary.completedTaskCount}/{summary.totalTaskCount} {isEn ? 'tasks' : 'nhiệm vụ'}
          </span>
        </div>
      </div>

      {/* Tilted 2.5D Stage Plane */}
      <div
        className="relative w-full transition-transform duration-300 ease-out will-change-transform"
        style={{
          transform: reducedMotion
            ? undefined
            : `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        <svg
          viewBox="0 0 1020 500"
          className="block h-auto w-full min-h-[340px]"
          role="img"
          aria-label={
            isEn
              ? 'Interactive 2.5D evolutionary progression tree leading to Fungi'
              : 'Cây tiến hóa 2.5D tương tác dẫn tới nhánh Nấm'
          }
        >
          <defs>
            <radialGradient id="evoStageGlow" cx="50%" cy="42%" r="60%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.14" />
              <stop offset="55%" stopColor="#0ea5e9" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#050a16" stopOpacity="0" />
            </radialGradient>

            <linearGradient id="fungiUnlockedCap" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="55%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>

            <linearGradient id="conduitGlow" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.9" />
            </linearGradient>

            <pattern id="isoGrid" width="48" height="28" patternUnits="userSpaceOnUse">
              <path
                d="M24 0 L48 14 L24 28 L0 14 Z"
                fill="none"
                stroke="#1e293b"
                strokeWidth="0.65"
                opacity="0.55"
              />
            </pattern>
          </defs>

          {/* Deep background atmosphere */}
          <rect x="0" y="0" width="1020" height="500" fill="#050a16" />
          <rect x="0" y="0" width="1020" height="500" fill="url(#evoStageGlow)" />

          {/* Tilted floor grid sheet */}
          <g opacity="0.72">
            <polygon
              points="40,340 530,85 985,220 495,475"
              fill="url(#isoGrid)"
              stroke="#1e293b"
              strokeWidth="1"
            />
            {/* Evolutionary stratum arcs */}
            <path
              d="M95,405 Q320,300 620,255 T955,175"
              fill="none"
              stroke="#0f766e"
              strokeWidth="1"
              strokeDasharray="4 6"
              opacity="0.38"
            />
            <ellipse
              cx={fungiCx}
              cy={FUNGI_GATE_POSITION.boardY + 12}
              rx="86"
              ry="42"
              fill={summary.fungiUnlocked ? '#10b981' : '#0f172a'}
              fillOpacity={summary.fungiUnlocked ? '0.12' : '0.45'}
              stroke={summary.fungiUnlocked ? '#10b981' : '#1e293b'}
              strokeWidth="1"
              strokeDasharray="4 4"
            />
          </g>

          {/* Floor shadows and anchor lines for each stage */}
          {summary.stages.map((st) => {
            const { boardX, boardY, elevationZ } = st.stage;
            const topY = boardY - elevationZ;
            return (
              <g key={`base-${st.stage.id}`} opacity="0.85">
                <ellipse
                  cx={boardX + 4}
                  cy={boardY + 26}
                  rx="48"
                  ry="20"
                  fill="#020617"
                  opacity="0.75"
                />
                <polygon
                  points={hexPoints(boardX, boardY + 16, 40, 17)}
                  fill="none"
                  stroke={st.completed ? st.stage.accentHex : '#1e293b'}
                  strokeWidth="1"
                  opacity={st.completed ? 0.55 : 0.45}
                />
                <line
                  x1={boardX}
                  y1={topY + 20}
                  x2={boardX}
                  y2={boardY + 16}
                  stroke={st.completed ? st.stage.accentHex : '#334155'}
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                  opacity="0.55"
                />
              </g>
            );
          })}

          {/* Fungi Gate floor anchor */}
          <line
            x1={fungiCx}
            y1={fungiTopY + 32}
            x2={fungiCx}
            y2={FUNGI_GATE_POSITION.boardY + 12}
            stroke={summary.fungiUnlocked ? '#10b981' : '#334155'}
            strokeWidth="1.4"
            strokeDasharray="3 3"
            opacity="0.7"
          />

          {/* Elevated conduits connecting stages */}
          {connections.map((c) => {
            const midX = (c.x1 + c.x2) / 2;
            const curveY = Math.min(c.y1, c.y2) - 24;
            const d = `M${c.x1},${c.y1} Q${midX},${curveY} ${c.x2},${c.y2}`;
            return (
              <g key={c.id}>
                <path
                  d={d}
                  fill="none"
                  stroke="#020617"
                  strokeWidth="7"
                  strokeLinecap="round"
                  opacity="0.5"
                  transform="translate(0, 10)"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={c.active ? c.color : '#1e293b'}
                  strokeWidth={c.active ? '3.2' : '2.2'}
                  strokeLinecap="round"
                  opacity={c.active ? 0.9 : 0.85}
                />
                {c.active && !reducedMotion && (
                  <path
                    d={d}
                    fill="none"
                    stroke="#ecfeff"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray="8 22"
                    opacity="0.85"
                  >
                    <animate
                      attributeName="stroke-dashoffset"
                      from="30"
                      to="0"
                      dur="2.2s"
                      repeatCount="indefinite"
                    />
                  </path>
                )}
              </g>
            );
          })}

          {/* 5 Extruded 2.5D Hexagonal Pedestals */}
          {summary.stages.map((st) => {
            const { id, boardX, boardY, elevationZ, accentHex, order } = st.stage;
            const topY = boardY - elevationZ;
            const selected = selectedId === id;
            const nextUp = isStageNextUp(summary, id);
            const depth = 19;
            const rx = 50;
            const ry = 29;
            const strokeColor = selected
              ? '#f8fafc'
              : st.completed
                ? accentHex
                : nextUp
                  ? '#38bdf8'
                  : '#334155';
            const topFill = st.completed
              ? '#0b2220'
              : selected
                ? '#111d33'
                : nextUp
                  ? '#0c182c'
                  : '#09101f';

            return (
              <g
                key={id}
                role="button"
                tabIndex={0}
                aria-label={`${isEn ? st.stage.titleEn : st.stage.titleVi} — ${st.completedTaskCount}/${st.totalTaskCount}`}
                onClick={() => onSelect(id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(id);
                  }
                }}
                className="cursor-pointer outline-none focus-visible:opacity-100"
                style={{
                  transform: selected ? 'translateY(-6px)' : 'translateY(0px)',
                  transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {/* Selection outer halo */}
                {selected && (
                  <polygon
                    points={hexPoints(boardX, topY, rx + 7, ry + 5)}
                    fill="none"
                    stroke={accentHex}
                    strokeWidth="1.6"
                    opacity="0.7"
                  />
                )}

                {/* Left, front-center, and right extruded bevel walls */}
                <polygon
                  points={hexSideWall(boardX, topY, rx, ry, depth, 2, 3)}
                  fill="#050b16"
                  stroke="#1e293b"
                  strokeWidth="0.8"
                />
                <polygon
                  points={hexSideWall(boardX, topY, rx, ry, depth, 1, 2)}
                  fill="#081224"
                  stroke="#1e293b"
                  strokeWidth="0.8"
                />
                <polygon
                  points={hexSideWall(boardX, topY, rx, ry, depth, 0, 1)}
                  fill={st.completed ? '#0b2926' : '#0b172c'}
                  stroke="#1e293b"
                  strokeWidth="0.8"
                />

                {/* Top hexagonal face */}
                <polygon
                  points={hexPoints(boardX, topY, rx, ry)}
                  fill={topFill}
                  stroke={strokeColor}
                  strokeWidth={selected ? '2.4' : st.completed ? '1.8' : '1.3'}
                />

                {/* Inner recessed bevel */}
                <polygon
                  points={hexPoints(boardX, topY, rx - 8, ry - 5)}
                  fill="none"
                  stroke={st.completed ? accentHex : '#1e293b'}
                  strokeWidth="0.9"
                  opacity={st.completed ? 0.45 : 0.65}
                />

                {/* Domain Glyph */}
                <StageGlyph
                  stageId={id}
                  x={boardX}
                  y={topY - 2}
                  color={st.completed ? accentHex : nextUp ? '#cbd5e1' : '#64748b'}
                />

                {/* Small task progress segmented pips on front bevel */}
                {st.tasks.map((t, idx) => {
                  const total = st.tasks.length;
                  const gap = 16;
                  const startX = boardX - ((total - 1) * gap) / 2;
                  return (
                    <rect
                      key={t.task.id}
                      x={startX + idx * gap - 5.5}
                      y={topY + ry + 6}
                      width="11"
                      height="4"
                      rx="1.5"
                      fill={t.completed ? accentHex : '#1e293b'}
                      stroke={t.completed ? '#a7f3d0' : '#334155'}
                      strokeWidth="0.6"
                    />
                  );
                })}

                {/* Label plate directly below pedestal */}
                <text
                  x={boardX}
                  y={topY + ry + 34}
                  textAnchor="middle"
                  className="fill-slate-100 text-[12px] font-semibold"
                >
                  {order}. {isEn ? st.stage.shortTitleEn : st.stage.shortTitleVi}
                </text>
                <text
                  x={boardX}
                  y={topY + ry + 50}
                  textAnchor="middle"
                  className="font-mono text-[10px] tabular-nums"
                  fill={st.completed ? '#34d399' : '#94a3b8'}
                >
                  {st.completed
                    ? isEn
                      ? 'COMPLETE · 2/2'
                      : 'HOÀN THÀNH · 2/2'
                    : `${st.completedTaskCount}/${st.totalTaskCount} ${isEn ? 'DONE' : 'XONG'}`}
                </text>
              </g>
            );
          })}

          {/* Apex 2.5D Fungi Gate Pedestal */}
          <g
            role="button"
            tabIndex={0}
            aria-label={
              summary.fungiUnlocked
                ? isEn
                  ? 'Fungi Kingdom unlocked'
                  : 'Nhánh Nấm đã mở khóa'
                : isEn
                  ? `Fungi Kingdom locked (${summary.completedStageCount}/5 stages)`
                  : `Nhánh Nấm đang khóa (${summary.completedStageCount}/5 chặng)`
            }
            onClick={() => onSelect('fungi_gate')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect('fungi_gate');
              }
            }}
            className="cursor-pointer outline-none"
            style={{
              transform: selectedId === 'fungi_gate' ? 'translateY(-6px)' : 'translateY(0px)',
              transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Outer progress ring around apex gate */}
            <ellipse
              cx={fungiCx}
              cy={fungiTopY + 12}
              rx="66"
              ry="34"
              fill="none"
              stroke={summary.fungiUnlocked ? '#10b981' : '#1e293b'}
              strokeWidth={selectedId === 'fungi_gate' ? '2.2' : '1.4'}
              strokeDasharray={summary.fungiUnlocked ? undefined : '6 5'}
            />

            {/* Pedestal extrusion */}
            <polygon
              points={hexSideWall(fungiCx, fungiTopY + 12, 56, 31, 22, 2, 3)}
              fill="#050b16"
              stroke="#1e293b"
              strokeWidth="0.9"
            />
            <polygon
              points={hexSideWall(fungiCx, fungiTopY + 12, 56, 31, 22, 1, 2)}
              fill="#091526"
              stroke="#1e293b"
              strokeWidth="0.9"
            />
            <polygon
              points={hexSideWall(fungiCx, fungiTopY + 12, 56, 31, 22, 0, 1)}
              fill={summary.fungiUnlocked ? '#064e3b' : '#0f172a'}
              stroke={summary.fungiUnlocked ? '#10b981' : '#1e293b'}
              strokeWidth="0.9"
            />
            <polygon
              points={hexPoints(fungiCx, fungiTopY + 12, 56, 31)}
              fill={summary.fungiUnlocked ? '#062820' : '#0b1220'}
              stroke={
                selectedId === 'fungi_gate'
                  ? '#f8fafc'
                  : summary.fungiUnlocked
                    ? '#34d399'
                    : '#475569'
              }
              strokeWidth="2"
            />

            {/* Layered 2.5D Mushroom Silhouette */}
            <g transform={`translate(${fungiCx}, ${fungiTopY - 2})`}>
              {/* Subtle mycelium root filaments */}
              <path
                d="M-6,18 Q-14,22 -22,20 M0,18 Q0,24 -4,27 M6,18 Q15,23 24,21"
                fill="none"
                stroke={summary.fungiUnlocked ? '#6ee7b7' : '#334155'}
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              {/* Stipe (stem) */}
              <path
                d="M-7,-2 C-7,5 -9,14 -10,18 L10,18 C9,14 7,5 7,-2 Z"
                fill={summary.fungiUnlocked ? '#e2e8f0' : '#1e293b'}
                stroke={summary.fungiUnlocked ? '#a7f3d0' : '#475569'}
                strokeWidth="1.2"
              />
              {/* Gill underside */}
              <ellipse
                cx="0"
                cy="-2"
                rx="22"
                ry="6.5"
                fill={summary.fungiUnlocked ? '#0f766e' : '#0f172a'}
                stroke={summary.fungiUnlocked ? '#34d399' : '#475569'}
                strokeWidth="1"
              />
              {/* Cap (pileus) */}
              <path
                d="M-24,-2 C-24,-20 -11,-28 0,-28 C11,-28 24,-20 24,-2 C15,2 -15,2 -24,-2 Z"
                fill={summary.fungiUnlocked ? 'url(#fungiUnlockedCap)' : '#1e293b'}
                stroke={summary.fungiUnlocked ? '#d1fae5' : '#64748b'}
                strokeWidth="1.4"
              />
              {/* Tiny cap speckles */}
              {summary.fungiUnlocked && (
                <g fill="#ecfdf5" opacity="0.72">
                  <circle cx="-8" cy="-16" r="2" />
                  <circle cx="6" cy="-18" r="1.5" />
                  <circle cx="11" cy="-9" r="1.8" />
                </g>
              )}
              {/* Lock overlay if not unlocked */}
              {!summary.fungiUnlocked && (
                <g transform="translate(0, -10)">
                  <rect
                    x="-7"
                    y="-1"
                    width="14"
                    height="11"
                    rx="2"
                    fill="#020617"
                    stroke="#94a3b8"
                    strokeWidth="1.3"
                  />
                  <path
                    d="M-4,-1 V-5 A4,4 0 0 1 4,-5 V-1"
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="1.3"
                  />
                </g>
              )}
            </g>

            {/* Apex label */}
            <text
              x={fungiCx}
              y={fungiTopY + 62}
              textAnchor="middle"
              className="text-[12px] font-semibold"
              fill={summary.fungiUnlocked ? '#6ee7b7' : '#cbd5e1'}
            >
              {isEn ? 'Fungi Kingdom (2.5D)' : 'Giới Nấm (2.5D)'}
            </text>
            <text
              x={fungiCx}
              y={fungiTopY + 78}
              textAnchor="middle"
              className="font-mono text-[10px] tabular-nums"
              fill={summary.fungiUnlocked ? '#34d399' : '#94a3b8'}
            >
              {summary.fungiUnlocked
                ? isEn
                  ? 'UNLOCKED · READY'
                  : 'ĐÃ MỞ KHÓA'
                : `${summary.completedStageCount}/5 ${isEn ? 'STAGES' : 'CHẶNG'}`}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}
