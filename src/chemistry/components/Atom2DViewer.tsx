import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Radio, RotateCcw, ZoomIn } from 'lucide-react';
import type { AtomicElementFull, AtomIsotope } from '../atomicData';

const SHELL_NAMES = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];

interface NucleonDot {
  x: number;
  y: number;
  kind: 'p' | 'n';
}

function buildNucleusDots(protons: number, neutrons: number, maxR: number): NucleonDot[] {
  const total = Math.max(1, protons + neutrons);
  const capped = Math.min(total, 96);
  const pTarget = Math.round((protons / total) * capped);
  const items: Array<'p' | 'n'> = [];
  for (let i = 0; i < capped; i++) {
    // Interleave protons & neutrons evenly via deterministic Bresenham-like mix
    const nextP = Math.floor(((i + 1) * pTarget) / capped) > Math.floor((i * pTarget) / capped);
    items.push(nextP ? 'p' : 'n');
  }

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  return items.map((kind, idx) => {
    if (idx === 0) return { x: 0, y: 0, kind };
    const r = maxR * Math.sqrt(idx / capped);
    const theta = idx * goldenAngle;
    return {
      x: Math.cos(theta) * r,
      y: Math.sin(theta) * r,
      kind,
    };
  });
}

interface Atom2DViewerProps {
  element: AtomicElementFull;
  isotope: AtomIsotope;
  isLight: boolean;
  shellsOverride?: number[];
  electronCountOverride?: number;
  speciesLabelOverride?: string;
}

export function Atom2DViewer({
  element,
  isotope,
  isLight,
  shellsOverride,
  electronCountOverride,
  speciesLabelOverride,
}: Atom2DViewerProps) {
  const activeShells = shellsOverride ?? element.shells;
  const activeElectronCount = electronCountOverride ?? isotope.electrons;
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [showShellLabels, setShowShellLabels] = useState(true);
  const [zoomNucleus, setZoomNucleus] = useState(false);
  const [phase, setPhase] = useState(0);
  const rafRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!playing || prefersReduced) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      return;
    }
    let last = performance.now();
    let lastCommit = last;
    let inView = true;
    const shouldRun = () => playing && inView && !document.hidden;

    const loop = (now: number) => {
      rafRef.current = null;
      if (!shouldRun()) return;
      if (now - lastCommit >= 34) {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        lastCommit = now;
        setPhase((p) => (p + dt * speed * 0.9) % (Math.PI * 200));
      }
      rafRef.current = requestAnimationFrame(loop);
    };

    const syncLoop = () => {
      if (shouldRun()) {
        if (rafRef.current === null) {
          last = performance.now();
          lastCommit = last;
          rafRef.current = requestAnimationFrame(loop);
        }
      } else if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const io = containerRef.current
      ? new IntersectionObserver(
          (entries) => {
            inView = entries[0]?.isIntersecting ?? true;
            syncLoop();
          },
          { threshold: 0.05 }
        )
      : null;
    if (io && containerRef.current) io.observe(containerRef.current);
    document.addEventListener('visibilitychange', syncLoop);
    syncLoop();

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      io?.disconnect();
      document.removeEventListener('visibilitychange', syncLoop);
    };
  }, [playing, speed]);

  const shellCount = activeShells.length;
  const cx = 280;
  const cy = 260;
  const minR = zoomNucleus ? 105 : 64;
  const maxR = 232;

  const shellRadii = useMemo(() => {
    if (shellCount <= 1) return [minR + 55];
    return activeShells.map((_, idx) => minR + ((maxR - minR) * idx) / (shellCount - 1));
  }, [activeShells, shellCount, minR, maxR]);

  const nucleusRadius = zoomNucleus ? 58 : Math.min(34, 12 + Math.cbrt(isotope.massNumber) * 3.2);
  const nucleonDots = useMemo(
    () => buildNucleusDots(isotope.protons, isotope.neutrons, nucleusRadius * 0.78),
    [isotope.protons, isotope.neutrons, nucleusRadius]
  );

  const nucleonR = zoomNucleus
    ? Math.max(4.5, Math.min(9.5, 42 / Math.sqrt(Math.min(isotope.massNumber, 96))))
    : Math.max(2.4, Math.min(5.2, 22 / Math.sqrt(Math.min(isotope.massNumber, 96))));

  const hasRadiation = isotope.radiationKind !== 'none';
  const radT = (phase * 0.65) % 1;

  const nucleusSvg = useMemo(
    () => (
      <g>
        <circle
          cx={cx}
          cy={cy}
          r={nucleusRadius}
          fill={isLight ? '#F1F5F9' : '#0E1729'}
          stroke={hasRadiation ? '#F59E0B' : '#38BDF8'}
          strokeWidth="1.2"
        />
        {nucleonDots.map((dot, idx) => (
          <circle
            key={idx}
            cx={cx + dot.x}
            cy={cy + dot.y}
            r={nucleonR}
            fill={dot.kind === 'p' ? '#EF4444' : '#64748B'}
            stroke={isLight ? '#FFFFFF' : '#070B14'}
            strokeWidth="0.55"
          />
        ))}
      </g>
    ),
    [cx, cy, nucleusRadius, isLight, hasRadiation, nucleonDots, nucleonR]
  );

  return (
    <div
      ref={containerRef}
      className={`flex flex-col overflow-hidden rounded-xl border ${
        isLight
          ? 'border-slate-300 bg-white text-slate-900'
          : 'border-cyan-500/25 bg-[#070B14] text-slate-100'
      }`}
    >
      {/* Top 2D HUD Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs ${
          isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#0B1220]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 font-bold text-cyan-400">
            {speciesLabelOverride ?? isotope.symbol}
          </span>
          <span>p⁺ = {isotope.protons}</span>
          <span className="opacity-40">·</span>
          <span>n⁰ = {isotope.neutrons}</span>
          <span className="opacity-40">·</span>
          <span>e⁻ = {activeElectronCount}</span>
          <span className="opacity-40">·</span>
          <span>Họ {element.block}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
              isLight
                ? 'border-slate-300 bg-white hover:bg-slate-100'
                : 'border-slate-700 bg-[#080F1D] hover:bg-slate-800'
            }`}
          >
            {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{playing ? 'Tạm dừng' : 'Chạy'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))}
            className={`rounded border px-2 py-1 font-mono text-[11px] ${
              isLight
                ? 'border-slate-300 bg-white hover:bg-slate-100'
                : 'border-slate-700 bg-[#080F1D] hover:bg-slate-800'
            }`}
          >
            {speed}×
          </button>
          <button
            type="button"
            onClick={() => setZoomNucleus((z) => !z)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
              zoomNucleus
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                : isLight
                  ? 'border-slate-300 bg-white hover:bg-slate-100'
                  : 'border-slate-700 bg-[#080F1D] hover:bg-slate-800'
            }`}
          >
            <ZoomIn className="h-3 w-3" />
            <span>Phóng hạt nhân</span>
          </button>
          <button
            type="button"
            onClick={() => setShowShellLabels((v) => !v)}
            className={`rounded border px-2 py-1 text-[11px] ${
              showShellLabels
                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-300'
                : isLight
                  ? 'border-slate-300 bg-white'
                  : 'border-slate-700 bg-[#080F1D]'
            }`}
          >
            Nhãn lớp
          </button>
          <button
            type="button"
            onClick={() => setPhase(0)}
            title="Đặt lại pha"
            className={`rounded border p-1 ${
              isLight
                ? 'border-slate-300 bg-white hover:bg-slate-100'
                : 'border-slate-700 bg-[#080F1D] hover:bg-slate-800'
            }`}
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Main 2D Bohr + Nucleus SVG Viewport */}
      <div className="relative flex min-h-[450px] flex-1 items-center justify-center p-3 sm:min-h-[510px]">
        <svg viewBox="0 0 560 520" className="h-full max-h-[510px] w-full select-none">
          <defs>
            <radialGradient id="nucGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={hasRadiation ? '#F59E0B' : '#38BDF8'} stopOpacity="0.35" />
              <stop offset="100%" stopColor={hasRadiation ? '#F59E0B' : '#38BDF8'} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Background Subtle Coordinate Grid */}
          <g opacity={isLight ? 0.08 : 0.12} stroke={isLight ? '#0F172A' : '#22D3EE'} strokeWidth="0.6">
            <line x1={cx} y1="16" x2={cx} y2="504" strokeDasharray="4 4" />
            <line x1="20" y1={cy} x2="540" y2={cy} strokeDasharray="4 4" />
          </g>

          {/* Electron Shells (Bohr Orbits) */}
          {activeShells.map((eCount, sIdx) => {
            const r = shellRadii[sIdx];
            const isOutermost = sIdx === activeShells.length - 1;
            const omega = (1.15 - sIdx * 0.12) * (sIdx % 2 === 0 ? 1 : -1);
            const electrons = [];
            for (let k = 0; k < eCount; k++) {
              const theta = (k / Math.max(1, eCount)) * Math.PI * 2 + phase * omega;
              const ex = cx + Math.cos(theta) * r;
              const ey = cy + Math.sin(theta) * r;
              electrons.push(
                <g key={k}>
                  <circle
                    cx={ex}
                    cy={ey}
                    r={isOutermost ? 6.2 : 4.8}
                    fill={isOutermost ? '#22D3EE' : '#38BDF8'}
                    opacity={0.28}
                  />
                  <circle
                    cx={ex}
                    cy={ey}
                    r={isOutermost ? 3.8 : 3.0}
                    fill={isOutermost ? '#67E8F9' : '#38BDF8'}
                    stroke={isLight ? '#0F172A' : '#082F49'}
                    strokeWidth="0.8"
                  />
                </g>
              );
            }

            return (
              <g key={sIdx}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={isOutermost ? '#22D3EE' : isLight ? '#94A3B8' : '#334155'}
                  strokeWidth={isOutermost ? 1.5 : 1.05}
                  strokeDasharray={isOutermost ? undefined : '4 3'}
                />
                {showShellLabels && (
                  <g transform={`translate(${cx}, ${cy - r})`}>
                    <rect
                      x="-20"
                      y="-9"
                      width="40"
                      height="16"
                      rx="4"
                      fill={isLight ? '#F8FAFC' : '#0B1220'}
                      stroke={isOutermost ? '#22D3EE' : isLight ? '#CBD5E1' : '#334155'}
                      strokeWidth="0.8"
                    />
                    <text
                      textAnchor="middle"
                      y="2.5"
                      fontSize="9.5"
                      fontFamily="monospace"
                      fontWeight="600"
                      fill={isOutermost ? '#06B6D4' : isLight ? '#334155' : '#94A3B8'}
                    >
                      {SHELL_NAMES[sIdx]}:{eCount}
                    </text>
                  </g>
                )}
                {electrons}
              </g>
            );
          })}

          {/* Nucleus Glow Halo */}
          <circle cx={cx} cy={cy} r={nucleusRadius * 1.9} fill="url(#nucGlow)" />

          {/* Nuclear Radiation Emission Visualization for Radioactive Isotopes */}
          {hasRadiation && (
            <g>
              {(() => {
                const startX = cx + nucleusRadius * 0.9;
                const startY = cy - nucleusRadius * 0.6;
                const endX = cx + 190 * radT + 25;
                const endY = cy - 125 * radT - 18;
                const opacity = Math.max(0, 1 - radT * 0.9);

                if (isotope.radiationKind === 'alpha') {
                  return (
                    <g opacity={opacity} transform={`translate(${endX}, ${endY})`}>
                      <line
                        x1={startX - endX}
                        y1={startY - endY}
                        x2="0"
                        y2="0"
                        stroke="#F59E0B"
                        strokeWidth="1.3"
                        strokeDasharray="3 3"
                      />
                      <circle cx="-3" cy="-2" r="4" fill="#EF4444" />
                      <circle cx="3" cy="2" r="4" fill="#EF4444" />
                      <circle cx="3" cy="-3" r="4" fill="#94A3B8" />
                      <circle cx="-3" cy="3" r="4" fill="#94A3B8" />
                      <text x="10" y="3" fontSize="11" fontWeight="700" fill="#FBBF24">
                        α (⁴He)
                      </text>
                    </g>
                  );
                }

                if (isotope.radiationKind === 'beta_minus' || isotope.radiationKind === 'beta_plus') {
                  const isPlus = isotope.radiationKind === 'beta_plus';
                  return (
                    <g opacity={opacity} transform={`translate(${endX}, ${endY})`}>
                      <line
                        x1={startX - endX}
                        y1={startY - endY}
                        x2="0"
                        y2="0"
                        stroke={isPlus ? '#EC4899' : '#22D3EE'}
                        strokeWidth="1.2"
                        strokeDasharray="2 3"
                      />
                      <circle r="4.5" fill={isPlus ? '#F472B6' : '#22D3EE'} />
                      <text x="9" y="4" fontSize="11" fontWeight="700" fill={isPlus ? '#F472B6' : '#67E8F9'}>
                        {isPlus ? 'β⁺ (e⁺)' : 'β⁻ (e⁻)'}
                      </text>
                    </g>
                  );
                }

                // Gamma or Spontaneous Fission
                return (
                  <g opacity={opacity} transform={`translate(${endX}, ${endY})`}>
                    <line
                      x1={startX - endX}
                      y1={startY - endY}
                      x2="0"
                      y2="0"
                      stroke="#A855F7"
                      strokeWidth="1.6"
                      strokeDasharray="4 2"
                    />
                    <circle r="5" fill="#C084FC" />
                    <text x="9" y="4" fontSize="11" fontWeight="700" fill="#C084FC">
                      {isotope.radiationKind === 'sf' ? 'SF (Phân hạch)' : 'γ (Photon)'}
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* Central Nucleus (Protons + Neutrons) */}
          {nucleusSvg}

          {/* Corner Legend: Nucleons & Electron Subshells */}
          <g transform="translate(14, 14)">
            <rect
              width="148"
              height="68"
              rx="8"
              fill={isLight ? '#F8FAFC' : '#0B1220'}
              fillOpacity="0.92"
              stroke={isLight ? '#CBD5E1' : '#1E293B'}
            />
            <circle cx="14" cy="18" r="5" fill="#EF4444" />
            <text x="25" y="21.5" fontSize="10.5" fill={isLight ? '#0F172A' : '#E2E8F0'}>
              Proton (p⁺): {isotope.protons}
            </text>
            <circle cx="14" cy="36" r="5" fill="#64748B" />
            <text x="25" y="39.5" fontSize="10.5" fill={isLight ? '#0F172A' : '#E2E8F0'}>
              Neutron (n⁰): {isotope.neutrons}
            </text>
            <circle cx="14" cy="54" r="4" fill="#22D3EE" />
            <text x="25" y="57.5" fontSize="10.5" fill={isLight ? '#0F172A' : '#E2E8F0'}>
              Electron (e⁻): {activeElectronCount}
            </text>
          </g>
        </svg>

        {/* Bottom Radiation Badge Overlay inside 2D Frame */}
        <div
          className={`absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
            hasRadiation
              ? 'border-amber-500/50 bg-amber-950/90 text-amber-200'
              : isLight
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-emerald-500/40 bg-emerald-950/80 text-emerald-300'
          }`}
        >
          <Radio className="h-3.5 w-3.5" />
          <span>{isotope.radiationLabel}</span>
        </div>
      </div>
    </div>
  );
}
