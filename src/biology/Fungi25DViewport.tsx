import { useMemo, useRef, useState } from 'react';
import type {
  FungiEnvironmentParams,
  FungiMorphTraits,
  FungiZoomLevel,
} from './fungiCatalog';
import type { FungiComputedState } from './fungiEngine';

interface Fungi25DViewportProps {
  zoomLevel: FungiZoomLevel;
  env: FungiEnvironmentParams;
  traits: FungiMorphTraits;
  computed: FungiComputedState;
  progress: number;
  selectedPartId: string;
  onSelectPart: (partId: string) => void;
  isEn: boolean;
}

export function Fungi25DViewport({
  zoomLevel,
  env,
  traits,
  computed,
  progress,
  selectedPartId,
  onSelectPart,
  isEn,
}: Fungi25DViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 3.5, ry: -1.5 });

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
      rx: 3.5 - ny * 5.2,
      ry: nx * 6.8 - 0.5,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 3.5, ry: -1.5 });
  };

  const pickableProps = (partId: string, label: string) => ({
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': label,
    onClick: () => onSelectPart(partId),
    onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectPart(partId);
      }
    },
    className: 'cursor-pointer outline-none',
  });

  const isSelected = (partId: string) => selectedPartId === partId;

  // Derived growth curve across lifecycle progress 0..1 for macro specimen
  const fruitingGrowth = Math.max(0, Math.min(1, (progress - 0.45) / 0.45));
  const primordiumGrowth = Math.max(0, Math.min(1, (progress - 0.38) / 0.2));
  const myceliumSpread = Math.max(0.18, Math.min(1, progress / 0.52));

  const effectiveStipeH = (36 + fruitingGrowth * 158) * computed.stipeHeightRatio;
  const effectiveStipeW = (18 + fruitingGrowth * 22) * computed.stipeThicknessRatio;
  const effectiveCapRx = (20 + fruitingGrowth * 102) * computed.capRadiusRatio;
  const capOpenNorm = Math.max(0, Math.min(1, (computed.capOpenAngleDeg - 10) / 80));
  const capHeight = (24 + fruitingGrowth * 54) * (1.12 - capOpenNorm * 0.42);
  const gillRy = 8 + capOpenNorm * 18;
  const leanDeg = computed.phototropismDeg * fruitingGrowth;
  const groundY = 392;
  const sporeReleaseActive = progress >= 0.78 && env.perturbation !== 'chitin_inhibitor';

  const statusText =
    computed.statusTone === 'critical'
      ? isEn
        ? 'Inhibited'
        : 'Bị ức chế'
      : computed.statusTone === 'warning'
        ? isEn
          ? 'Stressed'
          : 'Biến đổi'
        : isEn
          ? 'Optimal'
          : 'Thuận lợi';

  const statusClass =
    computed.statusTone === 'critical'
      ? 'text-rose-300'
      : computed.statusTone === 'warning'
        ? 'text-amber-300'
        : 'text-emerald-300';

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full overflow-hidden rounded-xl border border-slate-800 bg-[#050a16] select-none"
      style={{ perspective: '1200px' }}
    >
      {/* Top quiet instrument strip */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#060c1a]/95 px-4 py-2 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-200">
            {isEn ? computed.stage.titleEn : computed.stage.titleVi}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] tabular-nums text-cyan-300">
            {computed.stage.ploidyLabel}
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
          <span className={statusClass}>{statusText}</span>
          <span aria-hidden="true" className="text-slate-700">|</span>
          <span className="text-slate-300">
            {isEn ? 'Turgor' : 'Turgor'}: {computed.turgorMpa.toFixed(2)} MPa
          </span>
          <span aria-hidden="true" className="text-slate-700">|</span>
          <span className="text-emerald-300">
            {isEn ? 'Rate' : 'Tốc độ'}: {computed.growthRatePct}%
          </span>
        </div>
      </div>

      {/* 2.5D Tilted SVG Canvas */}
      <div
        className="w-full transition-transform duration-300 ease-out will-change-transform"
        style={{
          transform: reducedMotion
            ? undefined
            : `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        <svg
          viewBox="0 0 920 520"
          className="block h-auto w-full min-h-[360px]"
          role="img"
          aria-label={isEn ? 'Interactive 2.5D fungal anatomy viewport' : 'Mô hình giải phẫu nấm 2.5D tương tác'}
        >
          <defs>
            <radialGradient id="fungiStudioBg" cx="50%" cy="38%" r="65%">
              <stop offset="0%" stopColor="#0f2035" stopOpacity="0.65" />
              <stop offset="60%" stopColor="#060c1a" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#040814" stopOpacity="1" />
            </radialGradient>

            <linearGradient id="capGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={env.perturbation === 'chitin_inhibitor' ? '#fb7185' : env.perturbation === 'ergosterol_inhibitor' ? '#fbbf24' : '#34d399'} />
              <stop offset="55%" stopColor={env.perturbation === 'chitin_inhibitor' ? '#be123c' : env.perturbation === 'ergosterol_inhibitor' ? '#b45309' : '#0f766e'} />
              <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>

            <linearGradient id="capCutInterior" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>

            <linearGradient id="stipeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="40%" stopColor="#e2e8f0" />
              <stop offset="78%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>

            <linearGradient id="soilSlabTop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#162235" />
              <stop offset="100%" stopColor="#0b1322" />
            </linearGradient>

            <linearGradient id="soilSlabFront" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#0e1726" />
              <stop offset="100%" stopColor="#050a14" />
            </linearGradient>

            <linearGradient id="lightBeam" x1="100%" y1="0%" x2="35%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>

            <pattern id="microGrid" width="36" height="36" patternUnits="userSpaceOnUse">
              <path d="M36 0 L0 0 0 36" fill="none" stroke="#1e293b" strokeWidth="0.6" opacity="0.45" />
            </pattern>
          </defs>

          <rect x="0" y="0" width="920" height="520" fill="url(#fungiStudioBg)" />
          <rect x="0" y="0" width="920" height="520" fill="url(#microGrid)" />

          {/* ================================================================= */}
          {/* LEVEL 1: MACRO BASIDIOCARP & SUBTERRANEAN MYCELIUM                */}
          {/* ================================================================= */}
          {zoomLevel === 'macro' && (
            <g>
              {/* Directional blue light cue for phototropism */}
              {env.lightPct > 15 && (
                <g opacity={0.3 + (env.lightPct / 100) * 0.7}>
                  <polygon points="840,20 920,115 470,415 390,320" fill="url(#lightBeam)" />
                  <circle cx="852" cy="54" r="13" fill="#38bdf8" fillOpacity="0.16" stroke="#38bdf8" strokeWidth="1.2" />
                  <text x="852" y="84" textAnchor="middle" className="fill-sky-300 font-mono text-[10px]">
                    {env.lightPct}% {isEn ? 'Light' : 'Sáng'}
                  </text>
                </g>
              )}

              {/* 2.5D Substrate Block Cutaway */}
              <g {...pickableProps('mycelium', isEn ? 'Mycelium Network' : 'Hệ sợi nấm')}>
                <polygon
                  points="135,392 460,348 785,392 460,434"
                  fill="url(#soilSlabTop)"
                  stroke={isSelected('mycelium') ? '#22d3ee' : '#23324a'}
                  strokeWidth={isSelected('mycelium') ? '2' : '1.2'}
                />
                <polygon
                  points="135,392 460,434 460,502 135,456"
                  fill="url(#soilSlabFront)"
                  stroke="#1e293b"
                  strokeWidth="1"
                />
                <polygon
                  points="460,434 785,392 785,456 460,502"
                  fill="#09111f"
                  stroke="#1e293b"
                  strokeWidth="1"
                />

                {/* Subterranean Mycelium web scaling with colonization progress and C/N density */}
                <g
                  fill="none"
                  stroke="#22d3ee"
                  strokeLinecap="round"
                  opacity={0.28 + computed.myceliumDensity * 0.65 * myceliumSpread}
                >
                  {[
                    `M460,398 Q420,425 ${460 - 190 * myceliumSpread},${440 + 18 * myceliumSpread}`,
                    `M460,398 Q495,430 ${460 + 205 * myceliumSpread},${436 + 14 * myceliumSpread}`,
                    `M460,400 Q370,418 ${460 - 255 * myceliumSpread},${426}`,
                    `M460,400 Q540,422 ${460 + 245 * myceliumSpread},${428}`,
                    `M460,402 Q435,452 ${460 - 95 * myceliumSpread},${478}`,
                    `M460,402 Q488,450 ${460 + 115 * myceliumSpread},${472}`,
                    `M402,420 Q365,445 ${330 - 30 * myceliumSpread},462`,
                    `M522,422 Q565,446 ${600 + 25 * myceliumSpread},460`,
                    `M352,414 Q315,435 280,450`,
                    `M572,414 Q620,432 650,448`,
                  ].map((d, idx) => (
                    <path
                      key={idx}
                      d={d}
                      strokeWidth={idx < 4 ? 2.1 : 1.25}
                      strokeDasharray={computed.polarityIndexPct < 50 ? '5 4' : undefined}
                    />
                  ))}
                  {computed.myceliumDensity > 0.55 &&
                    myceliumSpread > 0.4 &&
                    [310, 360, 420, 505, 560, 615].map((cx, i) => (
                      <circle key={i} cx={cx} cy={432 + (i % 3) * 14} r="2.2" fill="#67e8f9" stroke="none" opacity="0.65" />
                    ))}
                </g>

                {/* Surface leader label */}
                <g opacity="0.88">
                  <line x1="252" y1="435" x2="188" y2="435" stroke="#22d3ee" strokeWidth="1" opacity="0.7" />
                  <text x="180" y="439" textAnchor="end" className="fill-cyan-200 font-mono text-[11px]">
                    {isEn ? 'Mycelium' : 'Hệ sợi nấm'}
                  </text>
                </g>
              </g>

              {/* Early Spore / Primordium before fruiting body matures */}
              {progress < 0.48 && (
                <g transform={`translate(460, ${groundY - 4})`}>
                  {progress < 0.25 ? (
                    <g>
                      <ellipse
                        cx="0"
                        cy="-6"
                        rx={8 + progress * 16}
                        ry={6 + progress * 8}
                        fill="#f59e0b"
                        fillOpacity="0.85"
                        stroke="#fde68a"
                        strokeWidth="1.2"
                      />
                      {progress > 0.12 && (
                        <path
                          d={`M0,-6 Q12,6 ${28 + (progress - 0.12) * 160},${10}`}
                          fill="none"
                          stroke="#34d399"
                          strokeWidth="3"
                          strokeLinecap="round"
                        />
                      )}
                      <text x="0" y="-28" textAnchor="middle" className="fill-amber-300 font-mono text-[11px]">
                        {progress < 0.125
                          ? isEn ? 'Haploid spore (n)' : 'Bào tử đơn bội (n)'
                          : isEn ? 'Germ tube elongating' : 'Nảy mầm ống mầm'}
                      </text>
                    </g>
                  ) : (
                    <g>
                      <ellipse
                        cx="0"
                        cy={-10 - primordiumGrowth * 16}
                        rx={14 + primordiumGrowth * 18}
                        ry={12 + primordiumGrowth * 18}
                        fill="#cbd5e1"
                        stroke="#10b981"
                        strokeWidth="1.5"
                      />
                      <text x="0" y={-40 - primordiumGrowth * 18} textAnchor="middle" className="fill-emerald-300 font-mono text-[11px]">
                        {isEn ? 'Mycelial knot / Primordium' : 'Nụ nấm đang hình thành'}
                      </text>
                    </g>
                  )}
                </g>
              )}

              {/* Mature / Growing Mushroom tilted by phototropism */}
              {progress >= 0.45 && (
                <g transform={`translate(460, ${groundY}) rotate(${leanDeg})`}>
                  {/* Ground cast shadow */}
                  <ellipse cx="10" cy="4" rx={effectiveCapRx * 0.58} ry="12" fill="#020617" opacity="0.65" />

                  {/* Optional Volva cup */}
                  {traits.hasVolva && (
                    <g {...pickableProps('volva', isEn ? 'Volva Cup' : 'Bao gốc')}>
                      <path
                        d={`M${-effectiveStipeW * 0.95},-4 C${-effectiveStipeW * 1.15},-30 ${-effectiveStipeW * 0.72},-42 ${-effectiveStipeW * 0.42},-36 L${-effectiveStipeW * 0.15},-24 L0,-34 L${effectiveStipeW * 0.25},-24 L${effectiveStipeW * 0.52},-38 C${effectiveStipeW * 0.92},-38 ${effectiveStipeW * 1.18},-28 ${effectiveStipeW * 0.95},-4 Q0,10 ${-effectiveStipeW * 0.95},-4 Z`}
                        fill="#1e1b4b"
                        fillOpacity="0.88"
                        stroke={isSelected('volva') ? '#f8fafc' : '#a78bfa'}
                        strokeWidth={isSelected('volva') ? '2.2' : '1.4'}
                      />
                      <line x1={effectiveStipeW * 0.92} y1="-22" x2={effectiveStipeW * 0.92 + 58} y2="-22" stroke="#a78bfa" strokeWidth="1" opacity="0.7" />
                      <text x={effectiveStipeW * 0.92 + 64} y="-18" className="fill-violet-200 font-mono text-[11px]">
                        {isEn ? 'Volva' : 'Bao gốc'}
                      </text>
                    </g>
                  )}

                  {/* Stipe (stalk) */}
                  <g {...pickableProps('stipe', isEn ? 'Stipe' : 'Cuống nấm')}>
                    <path
                      d={`M${-effectiveStipeW * 0.62},0 C${-effectiveStipeW * 0.68},${-effectiveStipeH * 0.35} ${-effectiveStipeW * 0.46},${-effectiveStipeH * 0.78} ${-effectiveStipeW * 0.42},${-effectiveStipeH} L${effectiveStipeW * 0.42},${-effectiveStipeH} C${effectiveStipeW * 0.46},${-effectiveStipeH * 0.78} ${effectiveStipeW * 0.68},${-effectiveStipeH * 0.35} ${effectiveStipeW * 0.62},0 Z`}
                      fill="url(#stipeGrad)"
                      stroke={isSelected('stipe') ? '#f8fafc' : '#64748b'}
                      strokeWidth={isSelected('stipe') ? '2.4' : '1.2'}
                    />
                    {/* Cutaway internal vertical hyphal bundles */}
                    {traits.cutawayMode && (
                      <g stroke="#334155" strokeWidth="1" opacity="0.55">
                        <path d={`M0,${-effectiveStipeH + 6} L0,-8`} />
                        <path d={`M${-effectiveStipeW * 0.2},${-effectiveStipeH + 6} C${-effectiveStipeW * 0.24},${-effectiveStipeH * 0.5} ${-effectiveStipeW * 0.26},-24 ${-effectiveStipeW * 0.24},-8`} />
                        <path d={`M${effectiveStipeW * 0.2},${-effectiveStipeH + 6} C${effectiveStipeW * 0.24},${-effectiveStipeH * 0.5} ${effectiveStipeW * 0.26},-24 ${effectiveStipeW * 0.24},-8`} />
                      </g>
                    )}
                    {/* Label */}
                    <line x1={effectiveStipeW * 0.56} y1={-effectiveStipeH * 0.42} x2={effectiveStipeW * 0.56 + 70} y2={-effectiveStipeH * 0.42} stroke="#cbd5e1" strokeWidth="1" opacity="0.7" />
                    <text x={effectiveStipeW * 0.56 + 76} y={-effectiveStipeH * 0.42 + 4} className="fill-slate-200 font-mono text-[11px]">
                      {isEn ? 'Stipe' : 'Cuống nấm'}
                    </text>
                  </g>

                  {/* Optional Annulus ring */}
                  {traits.hasAnnulus && fruitingGrowth > 0.35 && (
                    <g {...pickableProps('annulus', isEn ? 'Annulus Ring' : 'Vòng nấm')}>
                      <path
                        d={`M${-effectiveStipeW * 0.52},${-effectiveStipeH * 0.66} Q0,${-effectiveStipeH * 0.59} ${effectiveStipeW * 0.52},${-effectiveStipeH * 0.66} L${effectiveStipeW * 0.85},${-effectiveStipeH * 0.56} Q0,${-effectiveStipeH * 0.48} ${-effectiveStipeW * 0.85},${-effectiveStipeH * 0.56} Z`}
                        fill="#cbd5e1"
                        fillOpacity="0.88"
                        stroke={isSelected('annulus') ? '#f8fafc' : '#64748b'}
                        strokeWidth={isSelected('annulus') ? '2' : '1'}
                      />
                      <line x1={-effectiveStipeW * 0.85} y1={-effectiveStipeH * 0.57} x2={-effectiveStipeW * 0.85 - 52} y2={-effectiveStipeH * 0.57} stroke="#94a3b8" strokeWidth="1" opacity="0.75" />
                      <text x={-effectiveStipeW * 0.85 - 58} y={-effectiveStipeH * 0.57 + 4} textAnchor="end" className="fill-slate-300 font-mono text-[11px]">
                        {isEn ? 'Annulus' : 'Vòng nấm'}
                      </text>
                    </g>
                  )}

                  {/* Underside Gills (Lamellae) */}
                  <g {...pickableProps('lamellae', isEn ? 'Gills / Lamellae' : 'Phiến nấm')}>
                    <ellipse
                      cx="0"
                      cy={-effectiveStipeH + 4}
                      rx={effectiveCapRx * 0.94}
                      ry={gillRy}
                      fill="#1f1712"
                      stroke={isSelected('lamellae') ? '#fbbf24' : '#78350f'}
                      strokeWidth={isSelected('lamellae') ? '2.2' : '1'}
                    />
                    {Array.from({ length: 17 }).map((_, i) => {
                      const angle = (i / 16) * Math.PI;
                      const gx = Math.cos(angle) * effectiveCapRx * 0.92;
                      const gy = -effectiveStipeH + 4 + Math.sin(angle) * gillRy * 0.96;
                      return (
                        <line
                          key={i}
                          x1="0"
                          y1={-effectiveStipeH + 2}
                          x2={gx}
                          y2={gy}
                          stroke={isSelected('lamellae') ? '#fcd34d' : '#d97706'}
                          strokeWidth="1.25"
                          opacity="0.78"
                        />
                      );
                    })}
                    {/* Gill leader label */}
                    <line x1={-effectiveCapRx * 0.68} y1={-effectiveStipeH + 8} x2={-effectiveCapRx - 46} y2={-effectiveStipeH + 26} stroke="#f59e0b" strokeWidth="1" opacity="0.8" />
                    <text x={-effectiveCapRx - 52} y={-effectiveStipeH + 30} textAnchor="end" className="fill-amber-300 font-mono text-[11px]">
                      {isEn ? 'Lamellae (Gills)' : 'Phiến nấm'}
                    </text>
                  </g>

                  {/* Cap (Pileus) with optional longitudinal cutaway exposing context flesh */}
                  <g {...pickableProps('pileus', isEn ? 'Cap / Pileus' : 'Mũ nấm')}>
                    <path
                      d={`M${-effectiveCapRx},${-effectiveStipeH + 4} C${-effectiveCapRx * 0.92},${-effectiveStipeH - capHeight * 1.1} ${effectiveCapRx * 0.92},${-effectiveStipeH - capHeight * 1.1} ${effectiveCapRx},${-effectiveStipeH + 4} Q0,${-effectiveStipeH + 4 - gillRy * 0.62} ${-effectiveCapRx},${-effectiveStipeH + 4} Z`}
                      fill="url(#capGrad)"
                      stroke={isSelected('pileus') ? '#f8fafc' : '#34d399'}
                      strokeWidth={isSelected('pileus') ? '2.4' : '1.4'}
                    />
                    {traits.cutawayMode && (
                      <path
                        d={`M0,${-effectiveStipeH - capHeight * 0.82} C${effectiveCapRx * 0.45},${-effectiveStipeH - capHeight * 0.78} ${effectiveCapRx * 0.82},${-effectiveStipeH - 4} ${effectiveCapRx * 0.88},${-effectiveStipeH + 2} L0,${-effectiveStipeH + 2} Z`}
                        fill="url(#capCutInterior)"
                        opacity="0.72"
                        stroke="#334155"
                        strokeWidth="1"
                      />
                    )}
                    {traits.hasCapScales && fruitingGrowth > 0.3 && (
                      <g fill="#ecfdf5" opacity="0.7">
                        <ellipse cx={-effectiveCapRx * 0.42} cy={-effectiveStipeH - capHeight * 0.45} rx="5.5" ry="2.8" />
                        <ellipse cx={-effectiveCapRx * 0.14} cy={-effectiveStipeH - capHeight * 0.64} rx="6.2" ry="3" />
                        <ellipse cx={effectiveCapRx * 0.18} cy={-effectiveStipeH - capHeight * 0.56} rx="5" ry="2.6" />
                        <ellipse cx={effectiveCapRx * 0.48} cy={-effectiveStipeH - capHeight * 0.32} rx="4.5" ry="2.3" />
                      </g>
                    )}
                    {/* Cap leader label */}
                    <line x1={effectiveCapRx * 0.55} y1={-effectiveStipeH - capHeight * 0.5} x2={effectiveCapRx + 52} y2={-effectiveStipeH - capHeight * 0.68} stroke="#34d399" strokeWidth="1" opacity="0.8" />
                    <text x={effectiveCapRx + 58} y={-effectiveStipeH - capHeight * 0.68 + 4} className="fill-emerald-200 font-mono text-[11px]">
                      {isEn ? 'Pileus (Cap)' : 'Mũ nấm'}
                    </text>
                  </g>

                  {/* Falling basidiospores in sporulation stage */}
                  {sporeReleaseActive && (
                    <g fill="#fbbf24" opacity={0.45 + (computed.sporeYieldIndex / 100) * 0.5}>
                      {[-0.65, -0.35, 0.25, 0.52, 0.72].map((f, idx) => (
                        <circle key={idx} cx={effectiveCapRx * f} cy={-effectiveStipeH + 16} r="2.6">
                          {!reducedMotion && (
                            <animateTransform
                              attributeName="transform"
                              type="translate"
                              values={`0,0; ${idx % 2 === 0 ? -18 : 22},${Math.min(180, effectiveStipeH - 18)}`}
                              dur={`${2.6 + idx * 0.35}s`}
                              repeatCount="indefinite"
                            />
                          )}
                          {!reducedMotion && (
                            <animate
                              attributeName="opacity"
                              values="0.9;0.15"
                              dur={`${2.6 + idx * 0.35}s`}
                              repeatCount="indefinite"
                            />
                          )}
                        </circle>
                      ))}
                    </g>
                  )}
                </g>
              )}

              {/* Bottom left micro telemetry summary */}
              <g transform="translate(28, 36)" className="font-mono text-[11px] tabular-nums">
                <text x="0" y="0" className="fill-slate-400">
                  {isEn ? 'Stipe / Cap Ratio' : 'Tỉ lệ Cuống / Mũ'}:{' '}
                  <tspan className="fill-slate-100">
                    {(computed.stipeHeightRatio / computed.capRadiusRatio).toFixed(2)}×
                  </tspan>
                </text>
                <text x="0" y="18" className="fill-slate-400">
                  {isEn ? 'Cap Opening' : 'Góc mở mũ'}:{' '}
                  <tspan className="fill-emerald-300">{computed.capOpenAngleDeg}°</tspan>
                </text>
                <text x="0" y="36" className="fill-slate-400">
                  {isEn ? 'Phototropism' : 'Hướng quang'}:{' '}
                  <tspan className="fill-sky-300">{computed.phototropismDeg > 0 ? `+${computed.phototropismDeg}` : computed.phototropismDeg}°</tspan>
                </text>
              </g>
            </g>
          )}

          {/* ================================================================= */}
          {/* LEVEL 2: HYMENIUM, BASIDIUM, STERIGMATA & BULLER DROP SPORES      */}
          {/* ================================================================= */}
          {zoomLevel === 'hymenium' && (
            <g>
              <text x="32" y="42" className="fill-slate-300 text-[13px] font-medium">
                {isEn
                  ? 'Gill Surface Cross-Section · Hymenium & Ballistospore Release'
                  : 'Cắt lớp phiến nấm · Tế bào Đảm (Basidium) & Phóng bào tử'}
              </text>

              {/* Subhymenium tissue bed */}
              <g {...pickableProps('subhymenium', isEn ? 'Subhymenium Layer' : 'Lớp dưới đảm')}>
                <rect
                  x="70"
                  y="360"
                  width="780"
                  height="112"
                  rx="16"
                  fill="#0b1528"
                  stroke={isSelected('subhymenium') ? '#f8fafc' : '#334155'}
                  strokeWidth={isSelected('subhymenium') ? '2.2' : '1.4'}
                />
                {Array.from({ length: 9 }).map((_, i) => (
                  <ellipse
                    key={i}
                    cx={120 + i * 85}
                    cy={416 + (i % 2) * 10}
                    rx="38"
                    ry="24"
                    fill="#162238"
                    stroke="#334155"
                    strokeWidth="1"
                  />
                ))}
                <text x="94" y="458" className="fill-slate-300 font-mono text-[11px]">
                  {isEn ? 'Subhymenium (water & sugar feed layer)' : 'Lớp dưới đảm (cấp nước & đường áp suất cao)'}
                </text>
              </g>

              {/* Three Basidia in developmental sequence left-to-right */}
              {[
                { cx: 245, labelVi: 'n + n (trước dung hợp)', labelEn: 'n + n (dikaryon)', stage: 'dikaryon' as const },
                { cx: 460, labelVi: '2n → Giảm phân', labelEn: '2n → Meiosis', stage: 'meiosis' as const },
                { cx: 675, labelVi: '4 đảm bào tử (n)', labelEn: '4 basidiospores (n)', stage: 'mature' as const },
              ].map((b) => (
                <g key={b.cx} transform={`translate(${b.cx}, 360)`}>
                  {/* Basidium club body */}
                  <g {...pickableProps('basidium', isEn ? 'Basidium Cell' : 'Tế bào đảm')}>
                    <path
                      d="M-24,0 C-26,-62 -56,-116 -46,-172 C-38,-212 38,-212 46,-172 C56,-116 26,-62 24,0 Z"
                      fill="#0b2824"
                      stroke={isSelected('basidium') ? '#f8fafc' : '#10b981'}
                      strokeWidth={isSelected('basidium') ? '2.4' : '1.8'}
                    />
                    {/* Nuclei state inside basidium */}
                    {b.stage === 'dikaryon' && (
                      <g>
                        <circle cx="-13" cy="-120" r="11" fill="#a78bfa" fillOpacity="0.82" stroke="#ede9fe" strokeWidth="1.2" />
                        <circle cx="13" cy="-120" r="11" fill="#22d3ee" fillOpacity="0.82" stroke="#cffafe" strokeWidth="1.2" />
                      </g>
                    )}
                    {b.stage === 'meiosis' && (
                      <g>
                        <circle cx="0" cy="-148" r="15" fill="#10b981" fillOpacity="0.72" stroke="#d1fae5" strokeWidth="1.4" />
                        <text x="0" y="-144" textAnchor="middle" className="fill-white font-mono text-[10px]">2n</text>
                        <circle cx="-22" cy="-98" r="7" fill="#a78bfa" />
                        <circle cx="-7" cy="-98" r="7" fill="#22d3ee" />
                        <circle cx="8" cy="-98" r="7" fill="#a78bfa" />
                        <circle cx="23" cy="-98" r="7" fill="#22d3ee" />
                      </g>
                    )}
                    {b.stage === 'mature' && (
                      <g fill="#22d3ee" opacity="0.28">
                        <rect x="-12" y="-160" width="24" height="110" rx="12" />
                      </g>
                    )}
                  </g>

                  {/* Sterigmata + Basidiospores on mature & meiosis cells */}
                  {(b.stage === 'mature' || progress >= 0.72) && (
                    <g>
                      {[-30, -10, 10, 30].map((sx, idx) => (
                        <g key={sx}>
                          <g {...pickableProps('sterigmata', isEn ? 'Sterigmata' : 'Cuống bào tử')}>
                            <path
                              d={`M${sx * 0.85},-198 Q${sx * 1.1},-216 ${sx * 1.15},-232`}
                              fill="none"
                              stroke={isSelected('sterigmata') ? '#f8fafc' : '#22d3ee'}
                              strokeWidth="3"
                              strokeLinecap="round"
                            />
                          </g>
                          {b.stage === 'mature' && (
                            <g {...pickableProps('basidiospore', isEn ? 'Basidiospore' : 'Đảm bào tử')}>
                              <ellipse
                                cx={sx * 1.2}
                                cy={-246}
                                rx="9.5"
                                ry="12.5"
                                fill="#f59e0b"
                                stroke={isSelected('basidiospore') ? '#f8fafc' : '#fde68a'}
                                strokeWidth="1.4"
                              />
                              {/* Buller water droplet */}
                              <circle cx={sx * 1.2 + 8} cy={-236} r="3.4" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="0.7" />
                              {sporeReleaseActive && idx >= 2 && !reducedMotion && (
                                <animateTransform
                                  attributeName="transform"
                                  type="translate"
                                  values="0,0; 65,-38; 110,40"
                                  dur="2.8s"
                                  repeatCount="indefinite"
                                />
                              )}
                            </g>
                          )}
                        </g>
                      ))}
                    </g>
                  )}

                  <text x="0" y="-278" textAnchor="middle" className="fill-slate-200 font-mono text-[11px]">
                    {isEn ? b.labelEn : b.labelVi}
                  </text>
                </g>
              ))}

              {/* Key annotations */}
              <g transform="translate(80, 118)" className="font-mono text-[11px]">
                <text x="0" y="0" className="fill-cyan-300">
                  {isEn ? 'Buller Drop = water film launch' : 'Giọt Buller = phóng bào tử ngang'}
                </text>
                <text x="0" y="18" className="fill-amber-300">
                  {isEn ? `Spore yield index: ${computed.sporeYieldIndex}%` : `Chỉ số bào tử: ${computed.sporeYieldIndex}%`}
                </text>
              </g>
            </g>
          )}

          {/* ================================================================= */}
          {/* LEVEL 3: DIKARYOTIC HYPHA, CHITIN WALL, DOLIPORE & CLAMP          */}
          {/* ================================================================= */}
          {zoomLevel === 'hypha' && (
            <g>
              <text x="32" y="42" className="fill-slate-300 text-[13px] font-medium">
                {isEn
                  ? 'Secondary Dikaryotic Hypha (n + n) · Chitin Wall & Dolipore Septum'
                  : 'Tế bào Sợi nấm Song hạch (n + n) · Thành Chitin & Vách ngăn Dolipore'}
              </text>

              {/* Outer Chitin–Glucan Wall & Ergosterol Inner Membrane */}
              <g {...pickableProps('chitin_wall', isEn ? 'Chitin Wall & Ergosterol' : 'Thành Chitin & Màng Ergosterol')}>
                <rect
                  x="76"
                  y="176"
                  width="768"
                  height="176"
                  rx="82"
                  fill="#061426"
                  stroke={
                    isSelected('chitin_wall')
                      ? '#f8fafc'
                      : env.perturbation === 'chitin_inhibitor'
                        ? '#f43f5e'
                        : '#10b981'
                  }
                  strokeWidth={env.perturbation === 'chitin_inhibitor' ? '5' : '11'}
                  strokeDasharray={env.perturbation === 'chitin_inhibitor' ? '14 8' : undefined}
                />
                {/* Inner Ergosterol Plasma Membrane */}
                <rect
                  x="92"
                  y="192"
                  width="736"
                  height="144"
                  rx="68"
                  fill="#091a30"
                  stroke={env.perturbation === 'ergosterol_inhibitor' ? '#f59e0b' : '#22d3ee'}
                  strokeWidth="2.8"
                  strokeDasharray={env.perturbation === 'ergosterol_inhibitor' ? '6 5' : undefined}
                />
                <text x="150" y="156" className="fill-emerald-300 font-mono text-[11px]">
                  {isEn
                    ? `Chitin–β-glucan wall (${computed.wallIntegrityPct}%) · Ergosterol (${computed.membraneIntegrityPct}%)`
                    : `Thành Chitin–β-glucan (${computed.wallIntegrityPct}%) · Ergosterol (${computed.membraneIntegrityPct}%)`}
                </text>
              </g>

              {/* Clamp Connection arching backward over septum */}
              <g {...pickableProps('clamp_connection', isEn ? 'Clamp Connection' : 'Mối nối khóa')}>
                <path
                  d="M498,176 C498,108 422,108 422,176"
                  fill="none"
                  stroke={isSelected('clamp_connection') ? '#f8fafc' : '#f59e0b'}
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <path
                  d="M498,176 C498,118 422,118 422,176"
                  fill="none"
                  stroke="#091a30"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <circle cx="460" cy="128" r="7.5" fill="#22d3ee" stroke="#e0f2fe" strokeWidth="1" />
                <text x="460" y="96" textAnchor="middle" className="fill-amber-300 font-mono text-[11px]">
                  {isEn ? 'Clamp connection (keeps n+n paired)' : 'Mối nối khóa (giữ đúng cặp n+n)'}
                </text>
              </g>

              {/* Dolipore Septum + Parenthesome Caps */}
              <g {...pickableProps('dolipore_septum', isEn ? 'Dolipore Septum' : 'Vách ngăn Dolipore')}>
                {/* Top septum wall */}
                <path
                  d="M454,192 L466,192 L466,244 C476,244 476,252 466,252 L454,252 C444,252 444,244 454,244 Z"
                  fill="#0f766e"
                  stroke={isSelected('dolipore_septum') ? '#f8fafc' : '#34d399'}
                  strokeWidth="1.6"
                />
                {/* Bottom septum wall */}
                <path
                  d="M454,336 L466,336 L466,284 C476,284 476,276 466,276 L454,276 C444,276 444,284 454,284 Z"
                  fill="#0f766e"
                  stroke={isSelected('dolipore_septum') ? '#f8fafc' : '#34d399'}
                  strokeWidth="1.6"
                />
                {/* Parenthesome perforated ER caps */}
                <path d="M442,238 C430,252 430,276 442,290" fill="none" stroke="#22d3ee" strokeWidth="2.8" strokeDasharray="5 3" />
                <path d="M478,238 C490,252 490,276 478,290" fill="none" stroke="#22d3ee" strokeWidth="2.8" strokeDasharray="5 3" />
                {/* Streaming nutrient particle through dolipore pore */}
                {!reducedMotion && (
                  <circle cx="430" cy="264" r="3.5" fill="#67e8f9">
                    <animate attributeName="cx" values="415;505" dur="2.1s" repeatCount="indefinite" />
                  </circle>
                )}
                <line x1="460" y1="352" x2="460" y2="394" stroke="#22d3ee" strokeWidth="1.1" />
                <text x="460" y="414" textAnchor="middle" className="fill-cyan-200 font-mono text-[11px]">
                  {isEn ? 'Dolipore pore + Parenthesome' : 'Lỗ vách Dolipore + Mũ Parenthesome'}
                </text>
              </g>

              {/* Paired Dikaryotic Nuclei (n + n) in left and right compartments */}
              <g {...pickableProps('dikaryon_nuclei', isEn ? 'Dikaryotic Nuclei' : 'Cặp nhân song hạch')}>
                {[225, 290, 625, 690].map((nx, idx) => (
                  <g key={nx}>
                    <circle
                      cx={nx}
                      cy="264"
                      r="20"
                      fill={idx % 2 === 0 ? '#a78bfa' : '#22d3ee'}
                      fillOpacity="0.28"
                      stroke={isSelected('dikaryon_nuclei') ? '#f8fafc' : idx % 2 === 0 ? '#a78bfa' : '#22d3ee'}
                      strokeWidth="2"
                    />
                    <circle cx={nx} cy="264" r="6.5" fill={idx % 2 === 0 ? '#ddd6fe' : '#a5f3fc'} />
                    <text x={nx} y="302" textAnchor="middle" className="fill-slate-300 font-mono text-[10px]">
                      {idx % 2 === 0 ? 'n (A)' : 'n (B)'}
                    </text>
                  </g>
                ))}
              </g>
            </g>
          )}

          {/* ================================================================= */}
          {/* LEVEL 4: APICAL TIP & SPITZENKÖRPER POLARIZED GROWTH              */}
          {/* ================================================================= */}
          {zoomLevel === 'apical_tip' && (
            <g>
              <text x="32" y="42" className="fill-slate-300 text-[13px] font-medium">
                {isEn
                  ? 'Apical Growth Dome · Spitzenkörper & Chitin Vesicle Trafficking'
                  : 'Đỉnh sinh trưởng sợi nấm · Thể Spitzenkörper & Dòng túi tiết Chitin'}
              </text>

              {/* Tip Tube Shape morphs dramatically under perturbation */}
              <g>
                <path
                  d={
                    env.perturbation === 'chitin_inhibitor'
                      ? 'M90,190 L520,190 C610,120 770,120 800,264 C770,408 610,408 520,338 L90,338 Z'
                      : env.perturbation === 'spitzenkorper_disrupt'
                        ? 'M90,195 L420,195 C490,130 610,165 650,150 C760,180 790,280 740,340 C650,395 540,340 490,330 L90,330 Z'
                        : 'M90,192 L540,192 C680,192 758,224 776,264 C758,304 680,336 540,336 L90,336 Z'
                  }
                  fill="#07182c"
                  stroke={
                    env.perturbation === 'chitin_inhibitor'
                      ? '#f43f5e'
                      : env.perturbation === 'ergosterol_inhibitor'
                        ? '#f59e0b'
                        : '#10b981'
                  }
                  strokeWidth={env.perturbation === 'chitin_inhibitor' ? '5' : '9'}
                  strokeDasharray={env.perturbation === 'chitin_inhibitor' ? '12 9' : undefined}
                />
                {/* Inner membrane line */}
                <path
                  d="M90,206 L535,206 C666,206 738,233 754,264 C738,295 666,322 535,322 L90,322"
                  fill="none"
                  stroke={env.perturbation === 'ergosterol_inhibitor' ? '#f59e0b' : '#22d3ee'}
                  strokeWidth="2.4"
                  strokeDasharray={env.perturbation === 'ergosterol_inhibitor' ? '5 6' : undefined}
                />
              </g>

              {/* Cytoskeleton Microtubule & Actin Tracks */}
              <g {...pickableProps('cytoskeleton_tracks', isEn ? 'Microtubules & Actin' : 'Vi ống & Sợi Actin')}>
                {[232, 264, 296].map((ry, idx) => (
                  <path
                    key={ry}
                    d={
                      env.perturbation === 'spitzenkorper_disrupt'
                        ? `M110,${ry} Q280,${ry + (idx - 1) * 28} 440,${ry + (idx % 2 === 0 ? -24 : 26)}`
                        : `M110,${ry} L630,${264 + (ry - 264) * 0.6}`
                    }
                    fill="none"
                    stroke={isSelected('cytoskeleton_tracks') ? '#f8fafc' : '#f59e0b'}
                    strokeWidth="2.2"
                    strokeDasharray={env.perturbation === 'spitzenkorper_disrupt' ? '7 9' : '10 4'}
                    opacity="0.72"
                  />
                ))}
                <text x="148" y="370" className="fill-amber-300 font-mono text-[11px]">
                  {isEn ? 'Microtubule rails (kinesin transport)' : 'Đường ray vi ống (vận chuyển túi tiết)'}
                </text>
              </g>

              {/* Flowing Secretory Chitin Vesicles */}
              <g {...pickableProps('vesicle_stream', isEn ? 'Secretory Vesicles' : 'Túi tiết Chitin')}>
                {[0, 1, 2, 3, 4].map((vIdx) => (
                  <circle
                    key={vIdx}
                    cx={210 + vIdx * 78}
                    cy={238 + (vIdx % 3) * 26}
                    r="8"
                    fill="#10b981"
                    fillOpacity="0.82"
                    stroke={isSelected('vesicle_stream') ? '#f8fafc' : '#a7f3d0'}
                    strokeWidth="1.2"
                  >
                    {!reducedMotion && env.perturbation !== 'spitzenkorper_disrupt' && (
                      <animate
                        attributeName="cx"
                        values="140;640"
                        begin={`${vIdx * 0.45}s`}
                        dur="2.6s"
                        repeatCount="indefinite"
                      />
                    )}
                  </circle>
                ))}
              </g>

              {/* Spitzenkörper Body */}
              <g
                {...pickableProps('spitzenkorper', isEn ? 'Spitzenkörper' : 'Thể đỉnh Spitzenkörper')}
                transform={`translate(${env.perturbation === 'spitzenkorper_disrupt' ? 580 : 668}, ${env.perturbation === 'spitzenkorper_disrupt' ? 235 : 264})`}
              >
                <circle
                  cx="0"
                  cy="0"
                  r={env.perturbation === 'spitzenkorper_disrupt' ? '44' : '32'}
                  fill={env.perturbation === 'spitzenkorper_disrupt' ? '#a78bfa' : '#22d3ee'}
                  fillOpacity={env.perturbation === 'spitzenkorper_disrupt' ? '0.16' : '0.28'}
                  stroke={
                    isSelected('spitzenkorper')
                      ? '#f8fafc'
                      : env.perturbation === 'spitzenkorper_disrupt'
                        ? '#a78bfa'
                        : '#22d3ee'
                  }
                  strokeWidth="2.2"
                  strokeDasharray={env.perturbation === 'spitzenkorper_disrupt' ? '4 5' : undefined}
                />
                {[-12, 0, 12, -6, 8].map((dx, i) => (
                  <circle
                    key={i}
                    cx={dx * (env.perturbation === 'spitzenkorper_disrupt' ? 2.1 : 1)}
                    cy={((i % 3) - 1) * 12}
                    r="5.5"
                    fill="#67e8f9"
                    opacity="0.88"
                  />
                ))}
                <line x1="0" y1="-40" x2="0" y2="-96" stroke="#22d3ee" strokeWidth="1.2" />
                <text x="0" y="-108" textAnchor="middle" className="fill-cyan-200 font-mono text-[11px]">
                  {env.perturbation === 'spitzenkorper_disrupt'
                    ? isEn ? 'Spitzenkörper (fragmented)' : 'Spitzenkörper (tan rã)'
                    : isEn ? 'Spitzenkörper (polarity core)' : 'Spitzenkörper (tâm cực tính)'}
                </text>
              </g>

              {/* Growth direction vector arrow */}
              <g transform="translate(792, 264)">
                <line
                  x1="0"
                  y1="0"
                  x2={Math.max(24, Math.round(computed.growthRatePct * 0.72))}
                  y2="0"
                  stroke="#34d399"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <text x="12" y="24" className="fill-emerald-300 font-mono text-[10px]">
                  {isEn ? `v = ${computed.growthRatePct}%` : `v = ${computed.growthRatePct}%`}
                </text>
              </g>

              {/* Apical warning readout when perturbed */}
              {env.perturbation !== 'none' && (
                <text x="460" y="458" textAnchor="middle" className="fill-rose-300 font-mono text-[12px]">
                  {isEn ? computed.diagnosisEn : computed.diagnosisVi}
                </text>
              )}
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
