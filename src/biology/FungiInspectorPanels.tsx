import {
  FUNGI_PARTS,
  FUNGI_PERTURBATIONS,
  type FungiEnvironmentParams,
  type FungiMorphTraits,
  type FungiPerturbationId,
  type FungiZoomLevel,
} from './fungiCatalog';
import type { FungiComputedState, FungiCurvePoint } from './fungiEngine';

export type FungiInspectorTab = 'anatomy' | 'environment' | 'perturbation';

interface FungiInspectorPanelsProps {
  activeTab: FungiInspectorTab;
  onChangeTab: (tab: FungiInspectorTab) => void;
  zoomLevel: FungiZoomLevel;
  selectedPartId: string;
  onSelectPart: (partId: string) => void;
  env: FungiEnvironmentParams;
  onChangeEnv: (next: FungiEnvironmentParams) => void;
  traits: FungiMorphTraits;
  onChangeTraits: (next: FungiMorphTraits) => void;
  computed: FungiComputedState;
  isEn: boolean;
}

function MiniResponseCurve({
  title,
  points,
  minX,
  maxX,
  currentX,
  currentY,
  unit,
  accentHex,
}: {
  title: string;
  points: FungiCurvePoint[];
  minX: number;
  maxX: number;
  currentX: number;
  currentY: number;
  unit: string;
  accentHex: string;
}) {
  const W = 280;
  const H = 68;
  const padX = 10;
  const padY = 10;
  const mapX = (x: number) => padX + ((x - minX) / (maxX - minX)) * (W - padX * 2);
  const mapY = (y: number) => H - padY - y * (H - padY * 2);
  const polyline = points.map((p) => `${mapX(p.x).toFixed(1)},${mapY(p.y).toFixed(1)}`).join(' ');
  const cx = mapX(currentX);
  const cy = mapY(currentY);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
        <span>{title}</span>
        <span className="text-slate-200">
          {currentX} {unit} · {Math.round(currentY * 100)}%
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg border border-slate-800 bg-[#050a16]">
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="#1e293b" strokeWidth="1" />
        <line x1={padX} y1={mapY(0.5)} x2={W - padX} y2={mapY(0.5)} stroke="#1e293b" strokeDasharray="3 3" strokeWidth="0.8" />
        <polyline fill="none" stroke={accentHex} strokeWidth="2" points={polyline} />
        <line x1={cx} y1={padY} x2={cx} y2={H - padY} stroke={accentHex} strokeWidth="1" strokeDasharray="2 3" opacity="0.5" />
        <circle cx={cx} cy={cy} r="4" fill="#040814" stroke={accentHex} strokeWidth="2" />
      </svg>
    </div>
  );
}

export function FungiInspectorPanels({
  activeTab,
  onChangeTab,
  zoomLevel,
  selectedPartId,
  onSelectPart,
  env,
  onChangeEnv,
  traits,
  onChangeTraits,
  computed,
  isEn,
}: FungiInspectorPanelsProps) {
  const partsInZoom = FUNGI_PARTS.filter((p) => p.zoomLevel === zoomLevel);
  const activePart =
    FUNGI_PARTS.find((p) => p.id === selectedPartId) ?? partsInZoom[0] ?? FUNGI_PARTS[0];

  const updateEnv = <K extends keyof FungiEnvironmentParams>(
    key: K,
    val: FungiEnvironmentParams[K]
  ) => {
    onChangeEnv({ ...env, [key]: val });
  };

  const toggleTrait = (key: keyof FungiMorphTraits) => {
    onChangeTraits({ ...traits, [key]: !traits[key] });
  };

  const setPerturbation = (id: FungiPerturbationId) => {
    onChangeEnv({ ...env, perturbation: id });
  };

  return (
    <aside className="rounded-xl border border-slate-800 bg-[#0A1224] p-4 space-y-4">
      {/* Segmented Inspector Tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#050a16] p-1 border border-slate-800">
        {(
          [
            { id: 'anatomy', vi: 'Cấu tạo', en: 'Anatomy' },
            { id: 'environment', vi: 'Môi trường', en: 'Environment' },
            { id: 'perturbation', vi: 'Ức chế', en: 'Inhibition' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeTab(tab.id)}
            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-emerald-500 text-[#040814] font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {isEn ? tab.en : tab.vi}
          </button>
        ))}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: ANATOMY & SPECIES TRAITS                                   */}
      {/* ================================================================= */}
      {activeTab === 'anatomy' && (
        <div className="space-y-4">
          {/* Selectable parts in current zoom level */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-slate-400">
              {isEn ? 'Structures in current view' : 'Bộ phận trong góc nhìn hiện tại'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {partsInZoom.map((part) => {
                const active = part.id === activePart.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => onSelectPart(part.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100 font-medium'
                        : 'border-slate-800 bg-[#050a16] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {isEn ? part.nameEn.split(' (')[0] : part.nameVi.split(' (')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Part Scientific Readout */}
          <div className="border-t border-slate-800 pt-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
              <span>{isEn ? activePart.roleLabelEn : activePart.roleLabelVi}</span>
              <span className="font-mono tabular-nums text-cyan-300 shrink-0">
                {activePart.scaleLabel}
              </span>
            </div>
            <h3 className="text-base font-semibold text-slate-100">
              {isEn ? activePart.nameEn : activePart.nameVi}
            </h3>
            {activePart.ploidyNoteVi && (
              <div className="font-mono text-[11px] text-emerald-300">
                {isEn ? activePart.ploidyNoteEn : activePart.ploidyNoteVi}
              </div>
            )}
            <div className="space-y-2 pt-1 text-xs leading-relaxed">
              <div>
                <span className="font-medium text-slate-200">
                  {isEn ? 'Composition: ' : 'Thành phần: '}
                </span>
                <span className="text-slate-400">
                  {isEn ? activePart.compositionEn : activePart.compositionVi}
                </span>
              </div>
              <div>
                <span className="font-medium text-emerald-300">
                  {isEn ? 'Link to growth: ' : 'Liên hệ sinh trưởng: '}
                </span>
                <span className="text-slate-300">
                  {isEn ? activePart.growthLinkEn : activePart.growthLinkVi}
                </span>
              </div>
            </div>
          </div>

          {/* Optional Species Morphology Toggles */}
          <div className="border-t border-slate-800 pt-3.5 space-y-2">
            <div className="text-xs font-medium text-slate-200">
              {isEn ? 'Species trait toggles' : 'Bật/tắt đặc điểm loài'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { key: 'hasAnnulus', vi: 'Vòng nấm (Annulus)', en: 'Annulus ring' },
                  { key: 'hasVolva', vi: 'Bao gốc (Volva)', en: 'Volva cup' },
                  { key: 'hasCapScales', vi: 'Vảy mũ (Scales)', en: 'Cap scales' },
                  { key: 'cutawayMode', vi: 'Mặt cắt dọc', en: 'Cutaway view' },
                ] as const
              ).map((item) => {
                const enabled = traits[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleTrait(item.key)}
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      enabled
                        ? 'border-emerald-500/50 bg-[#081d1a] text-emerald-200'
                        : 'border-slate-800 bg-[#050a16] text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <span className="font-mono text-[10px] mr-1.5">
                      {enabled ? '[ON]' : '[OFF]'}
                    </span>
                    {isEn ? item.en : item.vi}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ENVIRONMENTAL MORPHOGENESIS SLIDERS & CURVES               */}
      {/* ================================================================= */}
      {activeTab === 'environment' && (
        <div className="space-y-4">
          {/* Quantitative Readout Strip */}
          <div className="grid grid-cols-3 gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="text-[11px] text-slate-400">
                {isEn ? 'Growth' : 'Tốc độ'}
              </div>
              <div className="font-mono text-lg font-semibold tabular-nums text-emerald-300">
                {computed.growthRatePct}%
              </div>
              <div className="font-mono text-[10px] tabular-nums text-slate-500">
                {computed.baselineDeltaGrowthPct >= 0
                  ? `+${computed.baselineDeltaGrowthPct}%`
                  : `${computed.baselineDeltaGrowthPct}%`}{' '}
                vs opt
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Turgor</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-cyan-300">
                {computed.turgorMpa.toFixed(2)}
              </div>
              <div className="font-mono text-[10px] text-slate-500">MPa</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">
                {isEn ? 'Spore yield' : 'Bào tử'}
              </div>
              <div className="font-mono text-lg font-semibold tabular-nums text-amber-300">
                {computed.sporeYieldIndex}%
              </div>
              <div className="font-mono text-[10px] text-slate-500">index</div>
            </div>
          </div>

          {/* 5 Labeled Sliders */}
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between font-mono tabular-nums">
                <span className="font-sans text-slate-300">{isEn ? 'Humidity' : 'Độ ẩm'}</span>
                <span className="text-cyan-300">{env.humidityPct}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={98}
                step={1}
                value={env.humidityPct}
                onChange={(e) => updateEnv('humidityPct', Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-mono tabular-nums">
                <span className="font-sans text-slate-300">{isEn ? 'Temperature' : 'Nhiệt độ'}</span>
                <span className="text-emerald-300">{env.temperatureC}°C</span>
              </div>
              <input
                type="range"
                min={8}
                max={38}
                step={1}
                value={env.temperatureC}
                onChange={(e) => updateEnv('temperatureC', Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-mono tabular-nums">
                <span className="font-sans text-slate-300">CO₂</span>
                <span className="text-amber-300">{env.co2Ppm} ppm</span>
              </div>
              <input
                type="range"
                min={400}
                max={4000}
                step={50}
                value={env.co2Ppm}
                onChange={(e) => updateEnv('co2Ppm', Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-mono tabular-nums">
                <span className="font-sans text-slate-300">{isEn ? 'Light intensity' : 'Ánh sáng'}</span>
                <span className="text-sky-300">{env.lightPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={env.lightPct}
                onChange={(e) => updateEnv('lightPct', Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-mono tabular-nums">
                <span className="font-sans text-slate-300">{isEn ? 'Substrate C/N ratio' : 'Tỉ lệ C/N cơ chất'}</span>
                <span className="text-slate-200">{env.substrateCN}:1</span>
              </div>
              <input
                type="range"
                min={15}
                max={80}
                step={1}
                value={env.substrateCN}
                onChange={(e) => updateEnv('substrateCN', Number(e.target.value))}
                className="w-full accent-slate-300"
              />
            </label>
          </div>

          {/* Response Curves */}
          <div className="border-t border-slate-800 pt-3 space-y-3">
            <MiniResponseCurve
              title={isEn ? 'Temperature response' : 'Đường cong nhiệt độ'}
              points={computed.tempCurve}
              minX={8}
              maxX={38}
              currentX={env.temperatureC}
              currentY={computed.tempFactor}
              unit="°C"
              accentHex="#10b981"
            />
            <MiniResponseCurve
              title={isEn ? 'CO₂ cap-opening factor' : 'Hệ số mở mũ theo CO₂'}
              points={computed.co2Curve}
              minX={400}
              maxX={4000}
              currentX={env.co2Ppm}
              currentY={computed.co2MorphFactor}
              unit="ppm"
              accentHex="#f59e0b"
            />
          </div>

          {/* Diagnosis note */}
          <p className="border-t border-slate-800 pt-3 text-xs leading-relaxed text-slate-300">
            {isEn ? computed.diagnosisEn : computed.diagnosisVi}
          </p>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: MOLECULAR PERTURBATIONS (CHITIN / ERGOSTEROL / TIP)        */}
      {/* ================================================================= */}
      {activeTab === 'perturbation' && (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-slate-400">
            {isEn
              ? 'Select a molecular target to inhibit and watch how structural failure propagates across the fruiting body and hyphal tip.'
              : 'Chọn đích phân tử cần ức chế để quan sát trực tiếp biến dạng ở đầu sợi nấm, màng và toàn bộ thể quả 2.5D.'}
          </p>

          <div className="space-y-2">
            {FUNGI_PERTURBATIONS.map((p) => {
              const active = env.perturbation === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPerturbation(p.id)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-emerald-400/70 bg-[#0d1d34] text-slate-100'
                      : 'border-slate-800 bg-[#050a16] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-100">
                      {isEn ? p.nameEn : p.nameVi}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {p.exampleAgent}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {isEn ? p.targetEn : p.targetVi}
                  </div>
                  {active && (
                    <div className="mt-2 space-y-1.5 border-t border-slate-800 pt-2 text-[11px] leading-relaxed">
                      <div className="text-slate-300">
                        {isEn ? p.mechanismEn : p.mechanismVi}
                      </div>
                      <div style={{ color: p.accentHex }}>
                        {isEn ? p.growthEffectEn : p.growthEffectVi}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Structural integrity meters */}
          <div className="border-t border-slate-800 pt-3 space-y-2 text-[11px] font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-400">{isEn ? 'Chitin Wall' : 'Thành Chitin'}</span>
              <span className={computed.wallIntegrityPct < 50 ? 'text-rose-300' : 'text-emerald-300'}>
                {computed.wallIntegrityPct}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{isEn ? 'Ergosterol Membrane' : 'Màng Ergosterol'}</span>
              <span className={computed.membraneIntegrityPct < 50 ? 'text-amber-300' : 'text-cyan-300'}>
                {computed.membraneIntegrityPct}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{isEn ? 'Tip Polarity' : 'Cực tính Spitzenkörper'}</span>
              <span className={computed.polarityIndexPct < 50 ? 'text-violet-300' : 'text-emerald-300'}>
                {computed.polarityIndexPct}%
              </span>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
