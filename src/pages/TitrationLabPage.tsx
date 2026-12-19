import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Droplets,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { Titration3DViewport } from '../chemistry/titration/Titration3DViewport';
import {
  TitrationCharts,
  type TitrationChartTab,
} from '../chemistry/titration/TitrationCharts';
import {
  TITRATION_INDICATORS,
  TITRATION_PRESETS,
  buildTitrationCsv,
  evaluateTitrationAtVolume,
  generateTitrationCurve,
  getIndicatorById,
  getPresetById,
  type IndicatorId,
  type TitrationPresetId,
} from '../chemistry/titration/titrationEngine';
import { useI18n } from '../i18n/translations';

interface TitrationLabPageProps {
  onNavigate: (path: string) => void;
}

function formatSci(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '0';
  if (val >= 0.001 && val < 10) return val.toFixed(4);
  const exp = Math.floor(Math.log10(val));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(2)}×10^${exp}`;
}

export function TitrationLabPage({ onNavigate }: TitrationLabPageProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  const initialPreset = TITRATION_PRESETS[1]; // CH3COOH + NaOH showcases buffer + indicator error clearly
  const [presetId, setPresetId] = useState<TitrationPresetId>(initialPreset.id);
  const [analyteMolarity, setAnalyteMolarity] = useState<number>(initialPreset.defaultAnalyteMolarity);
  const [analyteVolMl, setAnalyteVolMl] = useState<number>(initialPreset.defaultAnalyteVolMl);
  const [titrantMolarity, setTitrantMolarity] = useState<number>(initialPreset.defaultTitrantMolarity);
  const [indicatorId, setIndicatorId] = useState<IndicatorId>(initialPreset.recommendedIndicator);
  const [customPka1, setCustomPka1] = useState<number | undefined>(undefined);

  const [volumeMl, setVolumeMl] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [stirring, setStirring] = useState<boolean>(true);
  const [dripSpeedMlPerSec, setDripSpeedMlPerSec] = useState<number>(1.8);
  const [dropPulseNonce, setDropPulseNonce] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<TitrationChartTab>('ph');

  const preset = useMemo(() => getPresetById(presetId), [presetId]);
  const indicator = useMemo(() => getIndicatorById(indicatorId), [indicatorId]);

  const params = useMemo(
    () => ({
      presetId,
      analyteMolarity,
      analyteVolMl,
      titrantMolarity,
      indicatorId,
      customPka1: preset.pKas.length === 1 ? customPka1 : undefined,
    }),
    [presetId, analyteMolarity, analyteVolMl, titrantMolarity, indicatorId, customPka1, preset.pKas.length]
  );

  const curve = useMemo(() => generateTitrationCurve(params), [params]);

  const safeVolumeMl = Math.min(volumeMl, curve.maxVolMl);

  const snapshot = useMemo(
    () =>
      evaluateTitrationAtVolume(
        params,
        safeVolumeMl,
        curve.equivalencePoints,
        curve.bufferWindows
      ),
    [params, safeVolumeMl, curve.equivalencePoints, curve.bufferWindows]
  );

  // Playback timer advancing volume smoothly at dripSpeedMlPerSec
  const maxVolRef = useRef(curve.maxVolMl);
  maxVolRef.current = curve.maxVolMl;
  const speedRef = useRef(dripSpeedMlPerSec);
  speedRef.current = dripSpeedMlPerSec;

  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
      last = now;
      setVolumeMl((prev) => {
        const next = prev + speedRef.current * dt;
        if (next >= maxVolRef.current) {
          setIsPlaying(false);
          return maxVolRef.current;
        }
        return next;
      });
    }, 33);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const handleSelectPreset = (nextId: TitrationPresetId) => {
    const next = getPresetById(nextId);
    setPresetId(next.id);
    setAnalyteMolarity(next.defaultAnalyteMolarity);
    setAnalyteVolMl(next.defaultAnalyteVolMl);
    setTitrantMolarity(next.defaultTitrantMolarity);
    setIndicatorId(next.recommendedIndicator);
    setCustomPka1(undefined);
    setVolumeMl(0);
    setIsPlaying(false);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setVolumeMl(0);
    setAnalyteMolarity(preset.defaultAnalyteMolarity);
    setAnalyteVolMl(preset.defaultAnalyteVolMl);
    setTitrantMolarity(preset.defaultTitrantMolarity);
    setCustomPka1(undefined);
  };

  const handleAddDrop = () => {
    setDropPulseNonce((n) => n + 1);
    setVolumeMl((v) => Math.min(curve.maxVolMl, Number((v + 0.05).toFixed(3))));
  };

  const handleTogglePlay = () => {
    if (!isPlaying && safeVolumeMl >= curve.maxVolMl - 0.01) {
      setVolumeMl(0);
    }
    setIsPlaying((p) => !p);
  };

  const handleExportCsv = () => {
    const csv = buildTitrationCsv(curve);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `titration-${preset.id}-${analyteMolarity}M-${analyteVolMl}mL.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const activePka1 = customPka1 ?? preset.pKas[0] ?? 4.76;
  const firstEq = curve.equivalencePoints[0];

  const isIndicatorWellMatched = useMemo(() => {
    if (indicator.id === 'universal') return true;
    return curve.equivalencePoints.some(
      (eq) => eq.pH >= indicator.range[0] - 0.8 && eq.pH <= indicator.range[1] + 0.8
    );
  }, [curve.equivalencePoints, indicator]);

  return (
    <div
      className="min-h-[calc(100vh-4rem)] bg-[#040814] text-slate-100"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(34,211,238,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.035) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
      }}
    >
      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        {/* Top Header / Telemetry Ribbon */}
        <header className="mb-5 flex flex-col gap-4 border-b border-cyan-500/20 pb-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <button
              type="button"
              onClick={() => onNavigate('/chemistry')}
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 transition-colors hover:text-cyan-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isEn ? 'Back to Chemistry Lab' : 'Quay lại Chemistry Lab'}</span>
            </button>
            <h1 className="font-display text-2xl font-medium tracking-tight text-cyan-50 sm:text-3xl">
              {isEn ? 'Acid–Base Titration & 3D pH Lab' : 'Phòng Chuẩn Độ Acid–Base & Đường Cong pH 3D'}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-300">
              <span className="text-cyan-300">{preset.equation}</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span>
                {isEn
                  ? 'Exact charge-balance solver (25 °C, Kw = 10⁻¹⁴)'
                  : 'Bộ giải cân bằng điện tích chính xác (25 °C, Kw = 10⁻¹⁴)'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-500/25 bg-[#0A1224] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-200 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isEn ? 'Reset' : 'Đặt lại'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/15 px-3 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/25 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isEn ? 'Export CSV' : 'Xuất CSV'}</span>
            </button>
          </div>
        </header>

        {/* Main Asymmetric Split Console */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Left Control Rail */}
          <aside className="w-full shrink-0 space-y-4 lg:w-[344px]">
            {/* System Selection */}
            <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-400">
                {isEn ? 'Titration System' : 'Hệ phản ứng chuẩn độ'}
              </h2>
              <select
                value={presetId}
                onChange={(e) => handleSelectPreset(e.target.value as TitrationPresetId)}
                aria-label={isEn ? 'Titration system preset' : 'Chọn hệ chuẩn độ'}
                className="mt-2.5 h-10 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-3 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                {TITRATION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isEn ? p.title.en : p.title.vi}
                  </option>
                ))}
              </select>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300/90">
                {isEn ? preset.notes.en : preset.notes.vi}
              </p>
            </section>

            {/* Concentration & Volume Parameters */}
            <section className="space-y-3.5 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-400">
                {isEn ? 'Solution Parameters' : 'Thông số dung dịch'}
              </h2>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    {isEn ? `Analyte [${preset.analyteFormula}]` : `Nồng độ mẫu [${preset.analyteFormula}]`}
                  </span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    {analyteMolarity.toFixed(2)} M
                  </span>
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={0.25}
                  step={0.01}
                  value={analyteMolarity}
                  onChange={(e) => setAnalyteMolarity(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    {isEn ? `Analyte Volume V₀` : `Thể tích mẫu V₀`}
                  </span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    {analyteVolMl.toFixed(0)} mL
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={50}
                  step={5}
                  value={analyteVolMl}
                  onChange={(e) => setAnalyteVolMl(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    {isEn ? `Titrant [${preset.titrantFormula}]` : `Chất chuẩn [${preset.titrantFormula}]`}
                  </span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    {titrantMolarity.toFixed(2)} M
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.3}
                  step={0.01}
                  value={titrantMolarity}
                  onChange={(e) => setTitrantMolarity(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>

              {preset.pKas.length === 1 && (
                <label className="block border-t border-cyan-500/15 pt-3">
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-slate-300">
                      {isEn ? 'Explore pKa (acid strength)' : 'Thử nghiệm pKa (độ mạnh acid)'}
                    </span>
                    <span className="font-mono tabular-nums text-amber-300">
                      {activePka1.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={11.0}
                    step={0.05}
                    value={activePka1}
                    onChange={(e) => setCustomPka1(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                </label>
              )}
            </section>

            {/* Buret Flow & Playback Controls */}
            <section className="space-y-3.5 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-400">
                  {isEn ? 'Buret Control' : 'Điều khiển Buret'}
                </h2>
                <span className="font-mono text-xs tabular-nums text-slate-300">
                  {safeVolumeMl.toFixed(2)} / {curve.maxVolMl} mL
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={curve.maxVolMl}
                step={0.05}
                value={safeVolumeMl}
                onChange={(e) => {
                  setIsPlaying(false);
                  setVolumeMl(Number(e.target.value));
                }}
                aria-label={isEn ? 'Added titrant volume in milliliters' : 'Thể tích chất chuẩn thêm vào (mL)'}
                className="w-full accent-cyan-400"
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-3 text-xs font-semibold text-[#040814] transition-colors hover:bg-cyan-300 whitespace-nowrap"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>
                    {isPlaying
                      ? isEn ? 'Pause' : 'Tạm dừng'
                      : isEn ? 'Auto Drip' : 'Nhỏ tự động'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleAddDrop}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#040814] px-3 text-xs font-medium text-cyan-200 transition-colors hover:border-cyan-400/60 hover:bg-cyan-500/10 whitespace-nowrap"
                >
                  <Droplets className="h-3.5 w-3.5" />
                  <span>{isEn ? '+1 Drop' : '+1 Giọt'}</span>
                </button>
              </div>

              {/* Quick jump buttons */}
              <div className="flex flex-wrap gap-1.5">
                {firstEq && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setVolumeMl(firstEq.halfVolumeMl);
                    }}
                    className="rounded-md border border-cyan-500/20 bg-[#040814] px-2.5 py-1 font-mono text-[11px] text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-cyan-200"
                  >
                    ½ Veq1 ({firstEq.halfVolumeMl.toFixed(1)})
                  </button>
                )}
                {curve.equivalencePoints.map((eq) => (
                  <button
                    key={eq.index}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setVolumeMl(eq.volumeMl);
                    }}
                    className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-[11px] text-amber-200 transition-colors hover:border-amber-300 hover:bg-amber-400/20"
                  >
                    Veq{eq.index} ({eq.volumeMl.toFixed(1)})
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-cyan-500/15 pt-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={stirring}
                    onChange={(e) => setStirring(e.target.checked)}
                    className="h-3.5 w-3.5 accent-cyan-400"
                  />
                  <span>{isEn ? 'Magnetic stir' : 'Khuấy từ'}</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span>{isEn ? 'Speed' : 'Tốc độ'}</span>
                  <input
                    type="range"
                    min={0.5}
                    max={6}
                    step={0.5}
                    value={dripSpeedMlPerSec}
                    onChange={(e) => setDripSpeedMlPerSec(Number(e.target.value))}
                    className="w-20 accent-cyan-400"
                  />
                </label>
              </div>
            </section>

            {/* Indicator Selection & Endpoint Error */}
            <section className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-400">
                  {isEn ? 'Color Indicator' : 'Chất chỉ thị màu'}
                </h2>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  pKIn {indicator.pKIn.toFixed(1)} · [{indicator.range[0]}–{indicator.range[1]}]
                </span>
              </div>

              <select
                value={indicatorId}
                onChange={(e) => setIndicatorId(e.target.value as IndicatorId)}
                aria-label={isEn ? 'Acid-base indicator' : 'Chọn chất chỉ thị màu'}
                className="h-9 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-3 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                {TITRATION_INDICATORS.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {isEn ? ind.name.en : ind.name.vi} ({ind.range[0]}–{ind.range[1]})
                  </option>
                ))}
              </select>

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border border-white/20" style={{ backgroundColor: indicator.acidColorHex }} />
                  {isEn ? 'Acid' : 'Acid'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border border-white/20" style={{ backgroundColor: indicator.midColorHex }} />
                  {isEn ? 'Transition' : 'Chuyển'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border border-white/20" style={{ backgroundColor: indicator.baseColorHex }} />
                  {isEn ? 'Base' : 'Base'}
                </span>
              </div>

              {indicator.id !== 'universal' && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    isIndicatorWellMatched
                      ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200'
                      : 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-medium">
                    <span>
                      {isIndicatorWellMatched
                        ? isEn ? 'Matched indicator' : 'Chỉ thị phù hợp'
                        : isEn ? 'Noticeable endpoint error' : 'Sai số điểm dừng lớn'}
                    </span>
                    {curve.indicatorEndpointVolMl !== null && (
                      <span className="font-mono tabular-nums">
                        V_ep {curve.indicatorEndpointVolMl.toFixed(2)} mL
                      </span>
                    )}
                  </div>
                  {curve.indicatorErrorMl !== null && curve.indicatorErrorPct !== null ? (
                    <p className="mt-1 font-mono text-[11px] tabular-nums opacity-90">
                      ΔV = {curve.indicatorErrorMl >= 0 ? '+' : ''}
                      {curve.indicatorErrorMl.toFixed(2)} mL ({curve.indicatorErrorPct >= 0 ? '+' : ''}
                      {curve.indicatorErrorPct.toFixed(2)}%)
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] opacity-85">
                      {isEn
                        ? 'Curve never crosses pKIn in this range.'
                        : 'Đường cong không cắt pKIn trong khoảng này.'}
                    </p>
                  )}
                </div>
              )}
            </section>
          </aside>

          {/* Right Main Stage: 3D Bench + Live Telemetry + Analytical Charts */}
          <div className="min-w-0 flex-1 space-y-4">
            <Titration3DViewport
              snapshot={snapshot}
              maxVolMl={curve.maxVolMl}
              titrantFormula={preset.titrantFormula}
              analyteFormula={preset.analyteFormula}
              isPlaying={isPlaying}
              stirring={stirring}
              dripSpeedMlPerSec={dripSpeedMlPerSec}
              isEn={isEn}
              dropPulseNonce={dropPulseNonce}
            />

            {/* Crisp Numeric Readout Strip */}
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-cyan-500/20 bg-[#0A1224] px-4 py-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <dt className="text-[11px] text-slate-400">pH</dt>
                <dd className="font-mono text-lg font-medium tabular-nums text-cyan-300">
                  {snapshot.pH.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">pOH</dt>
                <dd className="font-mono text-lg font-medium tabular-nums text-slate-100">
                  {snapshot.pOH.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">[H⁺] (M)</dt>
                <dd className="font-mono text-sm font-medium tabular-nums text-slate-100 pt-1">
                  {formatSci(snapshot.hConc)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">[OH⁻] (M)</dt>
                <dd className="font-mono text-sm font-medium tabular-nums text-slate-100 pt-1">
                  {formatSci(snapshot.ohConc)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">|dpH/dV|</dt>
                <dd className="font-mono text-lg font-medium tabular-nums text-amber-300">
                  {Math.abs(snapshot.dpHdV).toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">
                  {isEn ? 'Total V (mL)' : 'Tổng V (mL)'}
                </dt>
                <dd className="font-mono text-lg font-medium tabular-nums text-slate-100">
                  {snapshot.totalVolMl.toFixed(1)}
                </dd>
              </div>
            </dl>

            {/* Analytical Chart Tray */}
            <TitrationCharts
              curve={curve}
              snapshot={snapshot}
              activeTab={activeTab}
              onChangeTab={setActiveTab}
              onSeekVolume={(vol) => {
                setIsPlaying(false);
                setVolumeMl(vol);
              }}
              isEn={isEn}
            />

            {/* Equivalence Points Summary Strip */}
            <section className="rounded-xl border border-cyan-500/20 bg-[#0A1224] px-4 py-3">
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                {isEn ? 'Analytical Equivalence Points' : 'Điểm tương đương lý thuyết'}
              </h3>
              <div className="flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs tabular-nums">
                {curve.equivalencePoints.map((eq) => (
                  <div key={eq.index} className="flex items-center gap-2 text-slate-200">
                    <span className="text-amber-300">Veq{eq.index}</span>
                    <span>{eq.volumeMl.toFixed(2)} mL</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span>pH {eq.pH.toFixed(2)}</span>
                    {eq.targetPka !== null && (
                      <>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-cyan-300">
                          ½V: pH {eq.halfPH.toFixed(2)} (pKa {eq.targetPka.toFixed(2)})
                        </span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
