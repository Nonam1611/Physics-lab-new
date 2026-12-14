import { useEffect, useMemo, useState } from 'react';
import { Flame, GitFork, Info } from 'lucide-react';
import { evaluateCornellConfinement } from '../engine/qcdPhysics';
import type { QuarkInteractionScenarioId, QuarkVisualizationMode } from '../types';
import { QuarkStatusBadge } from './QuarkStatusBadge';
import { QuarkViewport, type QuarkViewportElementInfo } from './QuarkViewport';

interface ConfinementHadronizationViewProps {
  projectionMode: '3d' | '2d';
  onChangeProjectionMode: (m: '3d' | '2d') => void;
  vizMode: QuarkVisualizationMode;
  onChangeVizMode: (m: QuarkVisualizationMode) => void;
  lang: 'vi' | 'en';
}

export function ConfinementHadronizationView({
  projectionMode,
  onChangeProjectionMode,
  vizMode,
  onChangeVizMode,
  lang,
}: ConfinementHadronizationViewProps) {
  const isEn = lang === 'en';
  const [scenarioId, setScenarioId] = useState<QuarkInteractionScenarioId>('confinement_break');
  const [separationFm, setSeparationFm] = useState<number>(0.75);
  const [timelineProgress, setTimelineProgress] = useState<number>(0.55);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showAnnotations, setShowAnnotations] = useState<boolean>(true);
  const [selectedElement, setSelectedElement] = useState<QuarkViewportElementInfo | null>(null);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - lastTs) / 1000));
      lastTs = now;
      setTimelineProgress((prev) => {
        const next = prev + dt * 0.28;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        if (scenarioId === 'confinement_break') {
          setSeparationFm(Number((0.3 + next * 1.6).toFixed(2)));
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, scenarioId]);

  const cornell = useMemo(() => evaluateCornellConfinement(separationFm), [separationFm]);

  // Sample Cornell curve points (0.2 -> 2.1 fm)
  const cornellCurve = useMemo(() => {
    const pts: Array<{ r: number; v: number; x: number; y: number }> = [];
    for (let i = 0; i <= 48; i++) {
      const r = 0.2 + (i / 48) * 1.9;
      const ev = evaluateCornellConfinement(r);
      const x = 48 + ((r - 0.2) / 1.9) * 485;
      // Map V in [-500, +1300] MeV to SVG y in [185, 22]
      const clampedV = Math.max(-500, Math.min(1300, ev.effectivePotentialMeV));
      const y = 185 - ((clampedV + 500) / 1800) * 160;
      pts.push({ r, v: ev.effectivePotentialMeV, x, y });
    }
    return pts;
  }, []);

  const markerX = 48 + ((Math.max(0.2, Math.min(2.1, separationFm)) - 0.2) / 1.9) * 485;
  const clampedCurV = Math.max(-500, Math.min(1300, cornell.effectivePotentialMeV));
  const markerY = 185 - ((clampedCurV + 500) / 1800) * 160;
  const breakX = 48 + ((1.15 - 0.2) / 1.9) * 485;

  return (
    <div className="space-y-4">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4">
        <div>
          <h2 className="text-base font-semibold text-cyan-100">
            {isEn
              ? 'QP-05 · Quark Confinement, Flux-Tube Breaking & Hadronization Jets'
              : 'QP-05 · Giam cầm Quark, Đứt gãy Dây thông lượng & Hadron hóa'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {isEn
              ? 'Conceptual exploration of why isolated quarks are never observed and how partons fragment into color-neutral hadrons.'
              : 'Khám phá khái niệm vì sao không quan sát được quark tự do cô lập và cách parton chuyển thành các chùm hadron trung hòa màu.'}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-cyan-500/25 bg-[#040814] p-0.5">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setScenarioId('confinement_break');
              setTimelineProgress(0.55);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              scenarioId === 'confinement_break'
                ? 'bg-cyan-400 text-[#040814] font-semibold'
                : 'text-slate-300 hover:text-cyan-200'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>{isEn ? 'Confinement & String Break' : 'Giam cầm & Đứt dây'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setScenarioId('hadronization_jet');
              setTimelineProgress(0.75);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              scenarioId === 'hadronization_jet'
                ? 'bg-cyan-400 text-[#040814] font-semibold'
                : 'text-slate-300 hover:text-cyan-200'
            }`}
          >
            <GitFork className="h-3.5 w-3.5" />
            <span>{isEn ? 'Hadronization & Jets' : 'Hadron hóa & Chùm tia'}</span>
          </button>
        </div>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <QuarkViewport
            scenarioId={scenarioId}
            separationFm={scenarioId === 'confinement_break' ? separationFm : undefined}
            projectionMode={projectionMode}
            onChangeProjectionMode={onChangeProjectionMode}
            vizMode={vizMode}
            onChangeVizMode={onChangeVizMode}
            timelineProgress={timelineProgress}
            onChangeTimeline={(v) => {
              setIsPlaying(false);
              setTimelineProgress(v);
              if (scenarioId === 'confinement_break') {
                setSeparationFm(Number((0.3 + v * 1.6).toFixed(2)));
              }
            }}
            isPlaying={isPlaying}
            onTogglePlay={() => {
              if (!isPlaying && timelineProgress >= 0.99) setTimelineProgress(0);
              setIsPlaying((p) => !p);
            }}
            onResetTimeline={() => {
              setIsPlaying(false);
              setTimelineProgress(0);
              setSeparationFm(0.35);
            }}
            showAnnotations={showAnnotations}
            onToggleAnnotations={() => setShowAnnotations((v) => !v)}
            selectedElement={selectedElement}
            onSelectElement={setSelectedElement}
            lang={lang}
          />
        </div>

        {/* Right Controls & Qualitative Cornell Potential + Jet Concepts */}
        <div className="space-y-4 xl:col-span-5">
          {/* Interactive Separation Slider + Cornell Curve */}
          <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-cyan-100">
                {isEn
                  ? 'Phenomenological Cornell Potential & String Breaking'
                  : 'Thế Cornell Hiện tượng học & Ngưỡng Đứt dây'}
              </h3>
              <QuarkStatusBadge status={cornell.status} />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">
                  {isEn ? 'Quark–Antiquark Separation r' : 'Khoảng cách tách r (q–q̄)'}
                </span>
                <span className="font-mono font-semibold text-amber-300 tabular-nums">
                  {separationFm.toFixed(2)} fm
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={2.05}
                step={0.05}
                value={separationFm}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setIsPlaying(false);
                  setScenarioId('confinement_break');
                  setSeparationFm(val);
                  setTimelineProgress(Math.max(0, Math.min(1, (val - 0.3) / 1.6)));
                }}
                aria-label="Quark separation in femtometers"
                className="h-1.5 w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
              <svg viewBox="0 0 560 205" className="w-full h-auto">
                {/* String broken region r >= 1.15 fm */}
                <rect
                  x={breakX}
                  y="20"
                  width={535 - breakX}
                  height="165"
                  fill="#A855F7"
                  fillOpacity="0.11"
                />
                <line x1={breakX} y1="20" x2={breakX} y2="185" stroke="#C084FC" strokeDasharray="4 3" />
                <text x={breakX + 6} y="34" fill="#E9D5FF" fontSize="9.5" fontFamily="monospace">
                  String Breaking (~1.15 fm)
                </text>

                <line x1="48" y1="185" x2="540" y2="185" stroke="#334155" />
                <line x1="48" y1="20" x2="48" y2="185" stroke="#334155" />
                <text x="48" y="199" fill="#94A3B8" fontSize="9" fontFamily="monospace">0.2 fm</text>
                <text x={breakX - 14} y="199" fill="#C084FC" fontSize="9" fontFamily="monospace">1.15</text>
                <text x="512" y="199" fill="#94A3B8" fontSize="9" fontFamily="monospace">2.1 fm</text>

                <polyline
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="2.5"
                  points={cornellCurve.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                />
                <circle
                  cx={markerX}
                  cy={markerY}
                  r="5.5"
                  fill={cornell.stringBroken ? '#C084FC' : '#22D3EE'}
                  stroke="#040814"
                  strokeWidth="1.5"
                />
              </svg>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
              <div className="rounded border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">Coulomb −4αħc/3r</div>
                <div className="text-cyan-200">{cornell.coulombTermMeV.toFixed(0)} MeV</div>
              </div>
              <div className="rounded border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">String σr</div>
                <div className="text-amber-300">+{cornell.linearStringMeV.toFixed(0)} MeV</div>
              </div>
              <div className="rounded border border-cyan-500/15 bg-[#040814] p-2">
                <div className="text-[10px] text-slate-400">{isEn ? 'Status' : 'Trạng thái'}</div>
                <div className={cornell.stringBroken ? 'text-violet-300 font-semibold' : 'text-emerald-300'}>
                  {cornell.stringBroken
                    ? isEn
                      ? '2 Hadrons'
                      : '2 Hadron mới'
                    : isEn
                      ? 'Confined'
                      : 'Giam cầm'}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {isEn ? cornell.note.en : cornell.note.vi}
            </p>
          </div>

          {/* Partons vs Observable Hadrons Distinction */}
          <div className="rounded-xl border border-cyan-500/25 bg-[#0A1224]/90 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-cyan-300" />
                <h3 className="text-sm font-semibold text-cyan-100">
                  {isEn
                    ? 'Partons (Short-Range) vs. Observable Hadron Jets'
                    : 'Parton (Tầm ngắn) vs. Chùm tia Hadron Quan sát được'}
                </h3>
              </div>
              <QuarkStatusBadge status="CONCEPTUAL" />
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
              <li>
                <span className="font-semibold text-cyan-200">Partons (q, g): </span>
                {isEn
                  ? 'Colored degrees of freedom probed inside nucleons during hard high-Q² scattering; never reach macroscopic detectors individually.'
                  : 'Các bậc tự do mang màu được thăm dò bên trong nucleon ở Q² cao; không bao giờ đi tới đầu dò vĩ mô một cách cô lập.'}
              </li>
              <li>
                <span className="font-semibold text-amber-200">
                  {isEn ? 'Hadronization & Jets: ' : 'Hadron hóa & Jets: '}
                </span>
                {isEn
                  ? 'As outgoing partons separate, QCD vacuum pair production converts color-field energy into collimated sprays of color-neutral π, K, and baryons.'
                  : 'Khi parton tách xa, năng lượng trường màu tạo hàng loạt cặp q–q̄ chân không, kết tụ thành chùm tia chuẩn trực các hadron trung hòa màu (π, K, p).'}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
