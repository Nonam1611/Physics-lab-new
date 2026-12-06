import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Atom,
  Eye,
  Layers,
  Moon,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  ORBITAL_DEFINITIONS,
  OVERLAP_SCENARIOS,
  evaluateOverlapState,
  type OrbitalFamily,
} from '../chemistry/orbitalEngine';
import { Orbital3DViewport } from '../chemistry/components/Orbital3DViewport';
import { Button } from '../components/ui/button';

const FAMILY_LABELS: Array<{ id: 'all' | OrbitalFamily; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 's', label: 'Họ s' },
  { id: 'p', label: 'Họ p' },
  { id: 'd', label: 'Họ d' },
  { id: 'f', label: 'Họ f' },
  { id: 'hybrid', label: 'Lai hoá' },
];

export function OrbitalsLabPage() {
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');
  const [labMode, setLabMode] = useState<'orbital' | 'overlap'>('orbital');

  // Orbital inspector state (default 3d_z² matching hydrogenic reference)
  const [familyFilter, setFamilyFilter] = useState<'all' | OrbitalFamily>('all');
  const [selectedOrbitalId, setSelectedOrbitalId] = useState<string>('3dz2');
  const [showNodes, setShowNodes] = useState<boolean>(true);
  const [showCloud, setShowCloud] = useState<boolean>(false);
  const [showAxes, setShowAxes] = useState<boolean>(true);

  // Overlap & bond formation simulation state
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('pp_pi');
  const [antibonding, setAntibonding] = useState<boolean>(false);
  const [distanceR, setDistanceR] = useState<number>(1.34);
  const [animatingApproach, setAnimatingApproach] = useState<boolean>(false);
  const animDirRef = useRef<-1 | 1>(-1);

  const isLight = themeMode === 'light';

  const filteredOrbitals = useMemo(
    () =>
      ORBITAL_DEFINITIONS.filter((o) => familyFilter === 'all' || o.family === familyFilter),
    [familyFilter]
  );

  const orbitalDef = useMemo(
    () => ORBITAL_DEFINITIONS.find((o) => o.id === selectedOrbitalId) ?? ORBITAL_DEFINITIONS[7],
    [selectedOrbitalId]
  );

  const overlapScenario = useMemo(
    () => OVERLAP_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? OVERLAP_SCENARIOS[3],
    [selectedScenarioId]
  );

  const handleSelectScenario = (id: string) => {
    const next = OVERLAP_SCENARIOS.find((s) => s.id === id);
    setSelectedScenarioId(id);
    setAnimatingApproach(false);
    if (next) {
      setDistanceR(next.rEqAngstrom);
    }
  };

  // Smooth bond formation approach animation
  useEffect(() => {
    if (!animatingApproach || labMode !== 'overlap') return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setDistanceR((prev) => {
        const minR = overlapScenario.rEqAngstrom * 0.85;
        const maxR = overlapScenario.rMaxAngstrom;
        let next = prev + animDirRef.current * dt * 1.15;
        if (next <= minR) {
          next = minR;
          animDirRef.current = 1;
        } else if (next >= maxR) {
          next = maxR;
          animDirRef.current = -1;
        }
        return Number(next.toFixed(3));
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animatingApproach, labMode, overlapScenario]);

  const overlapEval = useMemo(
    () => evaluateOverlapState(overlapScenario, distanceR, antibonding),
    [overlapScenario, distanceR, antibonding]
  );

  // Precompute Morse Potential SVG polyline
  const morseCurveSvg = useMemo(() => {
    const width = 300;
    const height = 152;
    const padL = 34;
    const padR = 14;
    const padT = 16;
    const padB = 24;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const rMin = overlapScenario.rMinAngstrom;
    const rMax = overlapScenario.rMaxAngstrom;
    const eMin = -overlapScenario.dissociationKjMol * 1.12;
    const eMax = overlapScenario.dissociationKjMol * 0.72;

    const toX = (r: number) => padL + ((r - rMin) / (rMax - rMin)) * plotW;
    const toY = (e: number) => {
      const clamped = Math.max(eMin, Math.min(eMax, e));
      return padT + ((eMax - clamped) / (eMax - eMin)) * plotH;
    };

    const bondingPts: string[] = [];
    const antiPts: string[] = [];
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const r = rMin + ((rMax - rMin) * i) / steps;
      const bVal = evaluateOverlapState(overlapScenario, r, false).energyKjMol;
      const aVal = evaluateOverlapState(overlapScenario, r, true).energyKjMol;
      bondingPts.push(`${toX(r).toFixed(1)},${toY(bVal).toFixed(1)}`);
      antiPts.push(`${toX(r).toFixed(1)},${toY(aVal).toFixed(1)}`);
    }

    const zeroY = toY(0);
    const curX = toX(distanceR);
    const curY = toY(overlapEval.energyKjMol);
    const eqX = toX(overlapScenario.rEqAngstrom);
    const eqY = toY(-overlapScenario.dissociationKjMol);

    return {
      width,
      height,
      padL,
      padR,
      zeroY,
      curX,
      curY,
      eqX,
      eqY,
      bondingPath: bondingPts.join(' '),
      antiPath: antiPts.join(' '),
    };
  }, [overlapScenario, distanceR, overlapEval.energyKjMol]);

  const panelBg = isLight
    ? 'border-slate-300 bg-white text-slate-900'
    : 'border-cyan-500/20 bg-[#0B1220] text-slate-100';
  const subBox = isLight
    ? 'border-slate-200 bg-slate-50'
    : 'border-slate-800 bg-[#080F1D]';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  return (
    <div
      className={`min-h-[calc(100vh-4rem)] transition-colors ${
        isLight ? 'bg-[#F1F5F9] text-slate-900' : 'bg-[#070B14] text-slate-100'
      }`}
      style={{
        backgroundImage: isLight
          ? 'linear-gradient(to right, rgba(15,23,42,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.04) 1px, transparent 1px)'
          : 'linear-gradient(to right, rgba(34,211,238,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.045) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <main className="mx-auto max-w-[1600px] space-y-4 px-4 py-4 sm:px-6">
        {/* Top Mode & Theme Strip */}
        <section className={`rounded-xl border p-3 ${panelBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-cyan-500/30 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setLabMode('orbital');
                    setAnimatingApproach(false);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    labMode === 'orbital'
                      ? 'bg-cyan-500 text-slate-950'
                      : mutedText
                  }`}
                >
                  <Orbit className="h-3.5 w-3.5" />
                  <span>Hình dạng Orbital (s, p, d, f)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLabMode('overlap')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    labMode === 'overlap'
                      ? 'bg-cyan-500 text-slate-950'
                      : mutedText
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Xen phủ Orbital &amp; Liên kết (σ, π, δ)</span>
                </button>
              </div>
              <span className={`hidden text-xs md:inline ${mutedText}`}>
                {labMode === 'orbital'
                  ? 'Hàm sóng thực cầu điều hoà · Mặt nút & Đám mây xác suất |ψ|²'
                  : 'Mô phỏng quá trình 2 orbital tiến lại gần tạo liên kết σ, π, δ theo đường cong Morse'}
              </span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setThemeMode((t) => (t === 'dark' ? 'light' : 'dark'))}
              className={
                isLight
                  ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
              }
            >
              {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-cyan-300" />}
              <span>{isLight ? 'Navy tối' : 'Nền sáng'}</span>
            </Button>
          </div>
        </section>

        {/* Main 3-Column Orbital Workspace */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[290px_minmax(0,1fr)_350px]">
          {/* LEFT: Orbital or Overlap Selector */}
          <aside className={`flex flex-col gap-3 rounded-xl border p-3.5 ${panelBg}`}>
            {labMode === 'orbital' ? (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  Thư viện Orbital nguyên tử (22)
                </div>
                <div className="flex flex-wrap gap-1">
                  {FAMILY_LABELS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFamilyFilter(f.id)}
                      className={`rounded border px-2 py-1 text-[11px] font-medium ${
                        familyFilter === f.id
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                          : isLight
                            ? 'border-slate-300 bg-white text-slate-700'
                            : 'border-slate-700 bg-[#080F1D] text-slate-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="max-h-[520px] space-y-1.5 overflow-y-auto pr-1">
                  {filteredOrbitals.map((orb) => {
                    const active = orb.id === selectedOrbitalId;
                    return (
                      <button
                        key={orb.id}
                        type="button"
                        onClick={() => setSelectedOrbitalId(orb.id)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/15'
                            : isLight
                              ? 'border-slate-200 bg-slate-50 hover:border-cyan-400'
                              : 'border-slate-800 bg-[#080F1D] hover:border-cyan-500/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono">
                          <span className="font-bold text-cyan-300">{orb.label}</span>
                          <span className={`text-[10px] ${mutedText}`}>
                            {orb.radialNodes}R + {orb.angularNodes}A
                          </span>
                        </div>
                        <div className={`mt-0.5 text-[10.5px] ${mutedText}`}>
                          n={orb.n}, ℓ={orb.l}, {orb.mlLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  Các kiểu xen phủ &amp; Liên kết (7)
                </div>
                <div className="space-y-1.5">
                  {OVERLAP_SCENARIOS.map((sc) => {
                    const active = sc.id === selectedScenarioId;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => handleSelectScenario(sc.id)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-cyan-400 bg-cyan-500/15'
                            : isLight
                              ? 'border-slate-200 bg-slate-50 hover:border-cyan-400'
                              : 'border-slate-800 bg-[#080F1D] hover:border-cyan-500/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-cyan-300">{sc.shortTag}</span>
                          <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                            {sc.exampleFormula.split(' ')[0]}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium">{sc.bondLabel}</div>
                        <div className={`mt-0.5 text-[10px] ${mutedText}`}>
                          Mặt nút chứa trục: {sc.nodalPlanesContainingAxis} · Dₑ = {sc.dissociationKjMol} kJ/mol
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </aside>

          {/* CENTER: 3D WebGL Viewport + Bottom Control Bar */}
          <section className="flex flex-col gap-3">
            <Orbital3DViewport
              mode={labMode}
              orbitalDef={orbitalDef}
              showNodes={showNodes}
              showCloud={showCloud}
              showAxes={showAxes}
              overlapScenario={overlapScenario}
              distanceR={distanceR}
              antibonding={antibonding}
              isLight={isLight}
            />

            {/* Interactive Bottom Controls Dock */}
            <div className={`rounded-xl border p-3 ${panelBg}`}>
              {labMode === 'orbital' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNodes((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-medium ${
                        showNodes
                          ? 'border-rose-400/60 bg-rose-500/15 text-rose-300'
                          : isLight
                            ? 'border-slate-300 bg-white'
                            : 'border-slate-700 bg-[#080F1D]'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Mặt nút / Nón nút</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCloud((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-medium ${
                        showCloud
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                          : isLight
                            ? 'border-slate-300 bg-white'
                            : 'border-slate-700 bg-[#080F1D]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Đám mây xác suất |ψ|²</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAxes((v) => !v)}
                      className={`rounded-md border px-3 py-1.5 font-medium ${
                        showAxes
                          ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-300'
                          : isLight
                            ? 'border-slate-300 bg-white'
                            : 'border-slate-700 bg-[#080F1D]'
                      }`}
                    >
                      Trục toạ độ (+X/+Y/+Z)
                    </button>
                  </div>
                  <span className={`font-mono text-[11px] ${mutedText}`}>
                    Eₙ = {orbitalDef.energyEv.toFixed(2)} eV
                  </span>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!animatingApproach && distanceR <= overlapScenario.rEqAngstrom * 1.05) {
                            setDistanceR(overlapScenario.rMaxAngstrom);
                            animDirRef.current = -1;
                          }
                          setAnimatingApproach((v) => !v);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400"
                      >
                        {animatingApproach ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        <span>{animatingApproach ? 'Tạm dừng' : 'Mô phỏng tiến lại gần'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAnimatingApproach(false);
                          setDistanceR(overlapScenario.rEqAngstrom);
                        }}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 font-medium ${
                          isLight
                            ? 'border-slate-300 bg-white hover:bg-slate-100'
                            : 'border-slate-700 bg-[#080F1D] hover:bg-slate-800'
                        }`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Tại R cân bằng ({overlapScenario.rEqAngstrom} Å)</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAntibonding(false)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                          !antibonding
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                            : isLight
                              ? 'border-slate-300 text-slate-700'
                              : 'border-slate-700 text-slate-400'
                        }`}
                      >
                        Cùng pha (Liên kết)
                      </button>
                      <button
                        type="button"
                        onClick={() => setAntibonding(true)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                          antibonding
                            ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                            : isLight
                              ? 'border-slate-300 text-slate-700'
                              : 'border-slate-700 text-slate-400'
                        }`}
                      >
                        Ngược pha (Phản liên kết *)
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNodes((v) => !v)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] ${
                          showNodes
                            ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-300'
                            : isLight
                              ? 'border-slate-300'
                              : 'border-slate-700'
                        }`}
                      >
                        Mặt nút
                      </button>
                    </div>
                  </div>

                  {/* Internuclear Distance Slider */}
                  <div>
                    <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
                      <span>Khoảng cách 2 hạt nhân R:</span>
                      <span className="font-bold text-cyan-300">
                        {distanceR.toFixed(2)} Å (R_eq = {overlapScenario.rEqAngstrom.toFixed(2)} Å)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={overlapScenario.rMinAngstrom}
                      max={overlapScenario.rMaxAngstrom}
                      step={0.02}
                      value={distanceR}
                      onChange={(e) => {
                        setAnimatingApproach(false);
                        setDistanceR(Number(e.target.value));
                      }}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* RIGHT: Quantum Inspector or Overlap Physics & Morse Curve */}
          <aside className={`flex flex-col gap-3 rounded-xl border p-3.5 ${panelBg}`}>
            {labMode === 'orbital' ? (
              <>
                <div className={`rounded-lg border p-3 text-xs ${subBox}`}>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      <Atom className="h-3.5 w-3.5" />
                      <span>Thông số lượng tử</span>
                    </span>
                    <span className="font-mono text-xs font-bold text-cyan-300">
                      {orbitalDef.symbolTag}
                    </span>
                  </div>
                  <p className={`mt-2 text-[11.5px] leading-relaxed ${mutedText}`}>
                    {orbitalDef.descriptionVi}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[11px]">
                    <div className="rounded border border-slate-700/50 p-2">
                      <span className={`block text-[10px] ${mutedText}`}>Số lượng tử chính (n)</span>
                      <strong className="text-sm text-cyan-300">n = {orbitalDef.n}</strong>
                    </div>
                    <div className="rounded border border-slate-700/50 p-2">
                      <span className={`block text-[10px] ${mutedText}`}>Số lượng tử phụ (ℓ)</span>
                      <strong className="text-sm text-cyan-300">
                        ℓ = {orbitalDef.l} ({orbitalDef.family === 'hybrid' ? 'lai hoá' : `họ ${orbitalDef.family}`})
                      </strong>
                    </div>
                    <div className="rounded border border-slate-700/50 p-2">
                      <span className={`block text-[10px] ${mutedText}`}>Số lượng tử từ (mₗ)</span>
                      <strong>{orbitalDef.mlLabel}</strong>
                    </div>
                    <div className="rounded border border-slate-700/50 p-2">
                      <span className={`block text-[10px] ${mutedText}`}>Nút sóng (R + A)</span>
                      <strong className="text-rose-300">
                        {orbitalDef.radialNodes} xuyên tâm + {orbitalDef.angularNodes} góc
                      </strong>
                    </div>
                  </div>
                </div>

                <div className={`rounded-lg border p-3 text-xs ${subBox}`}>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Quy ước dấu pha &amp; Mặt nút
                  </span>
                  <div className="mt-2 space-y-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-[#67E8F9]" />
                      <span>
                        <strong>Vùng dương (+ψ):</strong> pha dương của hàm sóng nguyên tử.
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm bg-[#FACC15]" />
                      <span>
                        <strong>Vùng âm (−ψ):</strong> pha âm (đảo dấu qua mặt phẳng/nón nút).
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-sm border border-rose-400 bg-rose-900/60" />
                      <span>
                        <strong>Mặt nút (ψ = 0):</strong> xác suất tìm thấy electron bằng 0 (nút cầu, mặt phẳng hoặc nón nút 54,74° ở 3d_z²).
                      </span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className={`rounded-lg border p-3 text-xs ${subBox}`}>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Phân tích xen phủ &amp; Liên kết
                  </span>
                  <h2 className="mt-1 text-sm font-bold text-cyan-300">
                    {overlapScenario.titleVi}
                  </h2>
                  <p className={`mt-1 text-[11px] leading-relaxed ${mutedText}`}>
                    {overlapScenario.mechanismVi}
                  </p>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-[11px]">
                    <div className="rounded border border-slate-700/50 p-2">
                      <span className={`block text-[10px] ${mutedText}`}>Nguyên tử tham gia</span>
                      <strong>
                        {overlapScenario.leftAtomLabel} + {overlapScenario.rightAtomLabel}
                      </strong>
                    </div>
                    <div className="rounded border border-slate-700/50 p-2">
                      <span className={`block text-[10px] ${mutedText}`}>Độ xen phủ S(R)</span>
                      <strong className="text-cyan-300">
                        {Math.round(overlapEval.overlapIntegral * 100)}%
                      </strong>
                    </div>
                    <div className="rounded border border-slate-700/50 p-2">
                      <span className={`block text-[10px] ${mutedText}`}>Thế năng E(R)</span>
                      <strong
                        className={
                          overlapEval.energyKjMol < 0 ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        {overlapEval.energyKjMol > 0 ? '+' : ''}
                        {overlapEval.energyKjMol} kJ/mol
                      </strong>
                    </div>
                    <div className="rounded border border-slate-700/50 p-2">
                      <span className={`block text-[10px] ${mutedText}`}>Xoay quanh trục</span>
                      <strong>
                        {overlapScenario.freeRotation ? 'Tự do (σ)' : 'Bị khoá (π / δ)'}
                      </strong>
                    </div>
                  </div>

                  <div
                    className={`mt-2.5 rounded border px-2.5 py-2 text-[11px] ${
                      antibonding || overlapEval.energyKjMol > 40
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                        : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    }`}
                  >
                    {overlapEval.regimeLabelVi}
                  </div>
                </div>

                {/* Morse Potential Energy Curve E(R) */}
                <div className={`rounded-lg border p-3 text-xs ${subBox}`}>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Đường cong thế năng Morse E(R)
                  </span>
                  <svg
                    viewBox={`0 0 ${morseCurveSvg.width} ${morseCurveSvg.height}`}
                    className="mt-2 w-full rounded border border-slate-700/40 bg-[#050912]"
                  >
                    <line
                      x1={morseCurveSvg.padL}
                      y1={morseCurveSvg.zeroY}
                      x2={morseCurveSvg.width - morseCurveSvg.padR}
                      y2={morseCurveSvg.zeroY}
                      stroke="#475569"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <polyline
                      fill="none"
                      stroke="#F43F5E"
                      strokeWidth="1.3"
                      strokeDasharray="3 2"
                      opacity="0.7"
                      points={morseCurveSvg.antiPath}
                    />
                    <polyline
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="2"
                      points={morseCurveSvg.bondingPath}
                    />
                    <circle
                      cx={morseCurveSvg.eqX}
                      cy={morseCurveSvg.eqY}
                      r="3"
                      fill="#10B981"
                    />
                    <circle
                      cx={morseCurveSvg.curX}
                      cy={morseCurveSvg.curY}
                      r="5"
                      fill={antibonding ? '#F43F5E' : '#FACC15'}
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                    <text x="6" y={morseCurveSvg.zeroY + 3} fontSize="8.5" fill="#94A3B8" fontFamily="monospace">
                      E=0
                    </text>
                    <text
                      x={morseCurveSvg.eqX - 18}
                      y={morseCurveSvg.height - 6}
                      fontSize="8.5"
                      fill="#34D399"
                      fontFamily="monospace"
                    >
                      R_eq={overlapScenario.rEqAngstrom}Å
                    </text>
                  </svg>
                  <div className={`mt-1.5 flex items-center justify-between font-mono text-[10px] ${mutedText}`}>
                    <span className="text-cyan-400">— Liên kết (cùng pha)</span>
                    <span className="text-rose-400">- - Phản liên kết (*)</span>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
