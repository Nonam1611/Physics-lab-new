import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RotateCcw, ShieldCheck } from 'lucide-react';
import { FeaCanvas25D } from '../fea/components/FeaCanvas25D';
import {
  FEA_BY_ID,
  FEA_MATERIALS,
  FEA_MODES,
  getDefaultFeaParams,
  runMeshConvergenceSweep,
  solveFeaModel,
} from '../fea/engine/FeaSolver';
import type {
  FeaBeamSupport,
  FeaBoundaryType,
  FeaElementType,
  FeaFieldMap,
  FeaLabId,
  FeaLoadType,
  FeaParams,
} from '../fea/types';
import { useI18n } from '../i18n/translations';

interface FeaLabPageProps {
  initialLabId?: string;
  onNavigate: (path: string) => void;
}

function resolveFeaLabId(raw?: string): FeaLabId {
  if (raw && raw in FEA_BY_ID) return raw as FeaLabId;
  return 'beam';
}

export function FeaLabPage({ initialLabId, onNavigate }: FeaLabPageProps) {
  const { lang, t } = useI18n();
  const labId = resolveFeaLabId(initialLabId);
  const mode = FEA_BY_ID[labId];

  const [params, setParams] = useState<FeaParams>(() => getDefaultFeaParams(labId));
  const [fieldMap, setFieldMap] = useState<FeaFieldMap>('vonMises');
  const [warpScale, setWarpScale] = useState(25);
  const [showUndeformed, setShowUndeformed] = useState(true);
  const [showMesh, setShowMesh] = useState(true);
  const [showGrid, setShowGrid] = useState(true);

  useEffect(() => {
    setParams(getDefaultFeaParams(labId));
  }, [labId]);

  const solution = useMemo(() => solveFeaModel(params), [params]);

  const convergence = useMemo(() => {
    if (labId !== 'mesh') return [];
    return runMeshConvergenceSweep(params);
  }, [labId, params]);

  const updateParam = (patch: Partial<FeaParams>) =>
    setParams((prev) => ({ ...prev, ...patch }));

  const selectMaterial = (matId: string) => {
    const mat = FEA_MATERIALS.find((m) => m.id === matId);
    if (!mat) return;
    updateParam({
      materialId: mat.id,
      youngGpa: mat.youngGpa,
      poisson: mat.poisson,
      density: mat.density,
      yieldMpa: mat.yieldMpa,
    });
  };

  return (
    <main className="mx-auto max-w-7xl px-5 pt-8 pb-16 sm:px-8">
      {/* Header */}
      <div className="flex flex-col gap-5 border-b border-border pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.12em] text-muted-foreground">
            {t('fea.eyebrow')}
          </p>
          <h1 className="mt-1.5 font-display text-[clamp(1.85rem,3.6vw,2.6rem)] font-medium leading-tight text-foreground">
            {t('fea.title')}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {t('fea.lead')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/validation/fea')}
          className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-border bg-card px-4 text-xs font-medium text-foreground shadow-sm hover:bg-secondary/60 whitespace-nowrap shrink-0"
        >
          <ShieldCheck className="h-4 w-4 text-lab-normal" />
          <span>{t('fea.openValidation')}</span>
        </button>
      </div>

      {/* Mode Switcher (FEA-01 .. FEA-07) */}
      <div className="mt-6 flex flex-wrap gap-1.5 rounded-xl border border-border bg-secondary/50 p-1.5">
        {FEA_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onNavigate(`/fea/${m.id}`)}
            className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              m.id === labId
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <span className="font-mono text-[11px] opacity-70 mr-1.5">{m.code}</span>
            {lang === 'en' ? m.titleEn : m.titleVi}
          </button>
        ))}
      </div>

      {/* Visualization Toolbar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary/40 p-0.5">
            {(
              [
                ['vonMises', 'Von Mises'],
                ['displacement', lang === 'en' ? 'Displacement' : 'Chuyển vị'],
                ['sigmaX', 'σ_xx'],
                ['tauXY', 'τ_xy'],
                ['strain', lang === 'en' ? 'Strain ε' : 'Biến dạng ε'],
              ] as Array<[FeaFieldMap, string]>
            ).map(([fm, label]) => (
              <button
                key={fm}
                type="button"
                onClick={() => setFieldMap(fm)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                  fieldMap === fm ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setParams(getDefaultFeaParams(labId))}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-secondary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t('sim.reset')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              ['undef', showUndeformed, () => setShowUndeformed((v) => !v), lang === 'en' ? 'Undeformed Overlay' : 'Lưới ban đầu'],
              ['mesh', showMesh, () => setShowMesh((v) => !v), lang === 'en' ? 'Mesh Edges' : 'Lưới phần tử'],
              ['grid', showGrid, () => setShowGrid((v) => !v), t('sim.grid')],
            ] as const
          ).map(([key, on, toggle, label]) => (
            <button
              key={key}
              type="button"
              onClick={toggle}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                on
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Split Console */}
      <div className="mt-5 grid gap-6 lg:grid-cols-[350px_1fr]">
        <aside className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div>
            <div className="text-xs text-muted-foreground">
              {mode.code} · {solution.elementCount} {lang === 'en' ? 'Elements' : 'Phần tử'} · {solution.dofCount} DOF
            </div>
            <h2 className="mt-1 font-display text-lg font-medium text-foreground">
              {lang === 'en' ? mode.titleEn : mode.titleVi}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {lang === 'en' ? mode.subtitleEn : mode.subtitleVi}
            </p>
          </div>

          {solution.yieldExceeded && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-[11px] leading-relaxed text-rose-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-lab-accel mt-0.5" />
              <div>
                {lang === 'en'
                  ? `Von Mises peak (${solution.maxStressMpa.toFixed(1)} MPa) exceeds yield limit (${params.yieldMpa} MPa). Linear-elastic model assumes no plastic flow.`
                  : `Ứng suất Von Mises (${solution.maxStressMpa.toFixed(1)} MPa) vượt giới hạn chảy (${params.yieldMpa} MPa). Mô hình đàn hồi tuyến tính chỉ mô phỏng trước điểm chảy dẻo.`}
              </div>
            </div>
          )}

          {/* Material Preset & Sliders */}
          <div className="space-y-3 border-t border-border pt-4">
            <span className="block text-xs text-muted-foreground">
              {lang === 'en' ? 'Material Library' : 'Vật liệu kỹ thuật'}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {FEA_MATERIALS.map((mat) => (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => selectMaterial(mat.id)}
                  className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium truncate ${
                    params.materialId === mat.id
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'en' ? mat.nameEn.split(' ')[0] : mat.nameVi.split('(')[0]} ({mat.youngGpa} GPa)
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Young&apos;s Modulus E</span>
                <span className="font-mono tabular">{params.youngGpa.toFixed(1)} GPa</span>
              </div>
              <input
                type="range"
                min={2}
                max={300}
                step={1}
                value={params.youngGpa}
                onChange={(e) => updateParam({ materialId: 'custom', youngGpa: Number(e.target.value) })}
                className="lab-range mt-1"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Poisson Ratio ν</span>
                <span className="font-mono tabular">{params.poisson.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.45}
                step={0.01}
                value={params.poisson}
                onChange={(e) => updateParam({ materialId: 'custom', poisson: Number(e.target.value) })}
                className="lab-range mt-1"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  {lang === 'en' ? 'Yield Limit σ_y' : 'Giới hạn chảy σ_y'}
                </span>
                <span className="font-mono tabular">{params.yieldMpa.toFixed(0)} MPa</span>
              </div>
              <input
                type="range"
                min={40}
                max={950}
                step={10}
                value={params.yieldMpa}
                onChange={(e) => updateParam({ materialId: 'custom', yieldMpa: Number(e.target.value) })}
                className="lab-range mt-1"
              />
            </div>
          </div>

          {/* Geometry & Boundary Conditions */}
          <div className="space-y-3 border-t border-border pt-4">
            {labId === 'beam' ? (
              <div>
                <span className="block text-xs text-muted-foreground">
                  {lang === 'en' ? 'Beam Support Condition' : 'Điều kiện liên kết dầm'}
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['cantilever', lang === 'en' ? 'Cantilever' : 'Dầm công-xôn'],
                      ['simply_supported', lang === 'en' ? 'Simply Supported' : 'Gối tựa 2 đầu'],
                    ] as Array<[FeaBeamSupport, string]>
                  ).map(([bs, lbl]) => (
                    <button
                      key={bs}
                      type="button"
                      onClick={() => updateParam({ beamSupport: bs })}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                        params.beamSupport === bs
                          ? 'border-foreground bg-foreground text-background'
                          : 'border-border bg-background text-muted-foreground'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            ) : labId !== 'bar1d' ? (
              <>
                <div>
                  <span className="block text-xs text-muted-foreground">
                    {lang === 'en' ? 'Support Boundary Condition' : 'Điều kiện biên gối tựa'}
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1">
                    {(
                      [
                        ['cantilever_left', lang === 'en' ? 'Fixed Wall' : 'Ngàm trái'],
                        ['pin_roller', lang === 'en' ? 'Pin-Roller' : 'Gối Pin/Con lăn'],
                        ['patch_tension', lang === 'en' ? 'Patch Test' : 'Kéo đều'],
                      ] as Array<[FeaBoundaryType, string]>
                    ).map(([bc, lbl]) => (
                      <button
                        key={bc}
                        type="button"
                        onClick={() => updateParam({ boundaryType: bc })}
                        className={`rounded-lg border px-2 py-1.5 text-[10px] font-medium ${
                          params.boundaryType === bc
                            ? 'border-foreground bg-foreground text-background'
                            : 'border-border bg-background text-muted-foreground'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs text-muted-foreground">
                    {lang === 'en' ? 'Element Formulation' : 'Loại phần tử lưới'}
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {(['cst', 'q4'] as FeaElementType[]).map((et) => (
                      <button
                        key={et}
                        type="button"
                        onClick={() => updateParam({ elementType: et })}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-mono ${
                          params.elementType === et
                            ? 'border-foreground bg-foreground text-background'
                            : 'border-border bg-background text-muted-foreground'
                        }`}
                      >
                        {et === 'cst' ? 'CST (Triangle)' : 'Q4 (Bilinear Quad)'}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : null}

            <div>
              <span className="block text-xs text-muted-foreground">
                {lang === 'en' ? 'Load Case' : 'Dạng tải trọng'}
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['tip_point', lang === 'en' ? 'Point Force P' : 'Lực tập trung P'],
                    ['distributed_top', lang === 'en' ? 'Distributed q' : 'Tải phân bố q'],
                    ...(solution.kind === 'plate2d'
                      ? ([
                          ['axial_pull', lang === 'en' ? 'Axial Traction' : 'Kéo dọc trục'],
                          ['prescribed_disp', lang === 'en' ? 'Prescribed δ' : 'Chuyển vị δ'],
                        ] as Array<[FeaLoadType, string]>)
                      : []),
                  ] as Array<[FeaLoadType, string]>
                ).map(([lt, lbl]) => (
                  <button
                    key={lt}
                    type="button"
                    onClick={() => updateParam({ loadType: lt })}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                      params.loadType === lt
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-background text-muted-foreground'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {params.loadType === 'distributed_top' ? (
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Distributed Load q</span>
                  <span className="font-mono tabular">{params.udlKnPerM.toFixed(1)} kN/m</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={60}
                  step={1}
                  value={params.udlKnPerM}
                  onChange={(e) => updateParam({ udlKnPerM: Number(e.target.value) })}
                  className="lab-range mt-1"
                />
              </div>
            ) : params.loadType === 'prescribed_disp' ? (
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Prescribed δ_y</span>
                  <span className="font-mono tabular">{params.prescribedMm.toFixed(1)} mm</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={10}
                  step={0.2}
                  value={params.prescribedMm}
                  onChange={(e) => updateParam({ prescribedMm: Number(e.target.value) })}
                  className="lab-range mt-1"
                />
              </div>
            ) : (
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Applied Force P</span>
                  <span className="font-mono tabular">{params.forceKn.toFixed(1)} kN</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={120}
                  step={1}
                  value={params.forceKn}
                  onChange={(e) => updateParam({ forceKn: Number(e.target.value) })}
                  className="lab-range mt-1"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted-foreground">Mesh nx</span>
                  <span className="font-mono tabular">{params.nx}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={14}
                  step={1}
                  value={params.nx}
                  onChange={(e) => updateParam({ nx: Number(e.target.value) })}
                  className="lab-range mt-1"
                />
              </div>
              {solution.kind === 'plate2d' && (
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">Mesh ny</span>
                    <span className="font-mono tabular">{params.ny}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    step={1}
                    value={params.ny}
                    onChange={(e) => updateParam({ ny: Number(e.target.value) })}
                    className="lab-range mt-1"
                  />
                </div>
              )}
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  {lang === 'en' ? 'Visual Deformation Scale' : 'Phóng đại biến dạng'}
                </span>
                <span className="font-mono tabular">{warpScale}×</span>
              </div>
              <input
                type="range"
                min={1}
                max={80}
                step={1}
                value={warpScale}
                onChange={(e) => setWarpScale(Number(e.target.value))}
                className="lab-range mt-1"
              />
            </div>
          </div>
        </aside>

        {/* Right Stage & Structural Telemetry */}
        <div className="space-y-5">
          <FeaCanvas25D
            params={params}
            solution={solution}
            fieldMap={fieldMap}
            warpScale={warpScale}
            showUndeformed={showUndeformed}
            showMesh={showMesh}
            showGrid={showGrid}
            lang={lang}
          />

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              [lang === 'en' ? 'Max Disp |u|' : 'Chuyển vị cực đại', solution.maxDisplacementMm.toFixed(4), 'mm'],
              [lang === 'en' ? 'Peak Stress' : 'Ứng suất cực đại', solution.maxStressMpa.toFixed(2), 'MPa'],
              [lang === 'en' ? 'Max Strain' : 'Biến dạng cực đại', (solution.maxStrain * 1000).toFixed(3), '‰'],
              [lang === 'en' ? 'Safety Factor' : 'Hệ số an toàn', solution.minSafetyFactor > 99 ? '>99' : solution.minSafetyFactor.toFixed(2), '-'],
              [lang === 'en' ? 'Total Reaction' : 'Phản lực gối tựa', solution.reactionForceKn.toFixed(2), 'kN'],
              ['||Ku−F||/||F||', solution.residualRel.toExponential(1), '-'],
            ].map(([label, val, unit]) => (
              <div key={label} className="rounded-xl border border-border bg-card p-3">
                <dt className="text-[11px] text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-mono text-base font-semibold tabular text-foreground">
                  {val} <span className="text-[10px] font-normal text-muted-foreground">{unit}</span>
                </dd>
              </div>
            ))}
          </dl>

          {/* Bottom Engineering Diagrams: Beam V(x)/M(x), Mesh Convergence, or Analytic Check */}
          <div className="grid gap-5 md:grid-cols-2">
            {labId === 'beam' ? (
              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <h3 className="font-display text-base font-medium text-foreground">
                  {lang === 'en' ? 'Bending Moment M(x) & Shear V(x)' : 'Biểu đồ Mômen uốn M(x) & Lực cắt V(x)'}
                </h3>
                <svg viewBox="0 0 360 170" className="mt-3 w-full">
                  <line x1={34} y1={85} x2={342} y2={85} stroke="#CBD5E1" strokeWidth="1" />
                  {(() => {
                    const st = solution.stations1D;
                    const maxM = Math.max(1e-3, ...st.map((s) => Math.abs(s.momentKnm)));
                    const maxV = Math.max(1e-3, ...st.map((s) => Math.abs(s.shearKn)));
                    const ptsM = st
                      .map((s, i) => `${34 + (i / (st.length - 1)) * 304},${85 - (s.momentKnm / maxM) * 60}`)
                      .join(' ');
                    const ptsV = st
                      .map((s, i) => `${34 + (i / (st.length - 1)) * 304},${85 - (s.shearKn / maxV) * 48}`)
                      .join(' ');
                    return (
                      <>
                        <polyline fill="none" stroke="#DC2626" strokeWidth="2" points={ptsM} />
                        <polyline fill="none" stroke="#1D4ED8" strokeWidth="1.6" strokeDasharray="4 3" points={ptsV} />
                      </>
                    );
                  })()}
                  <text x={40} y={20} fontSize="10" fill="#DC2626" fontFamily="JetBrains Mono, monospace">
                    — M(x) kN·m
                  </text>
                  <text x={150} y={20} fontSize="10" fill="#1D4ED8" fontFamily="JetBrains Mono, monospace">
                    -- V(x) kN
                  </text>
                </svg>
              </div>
            ) : labId === 'mesh' ? (
              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <h3 className="font-display text-base font-medium text-foreground">
                  {lang === 'en' ? 'Mesh Refinement Convergence' : 'Bảng hội tụ theo mật độ lưới'}
                </h3>
                <table className="mt-3 w-full text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-2 font-medium">Mesh</th>
                      <th className="py-2 pr-2 text-right font-medium">Elements</th>
                      <th className="py-2 pr-2 text-right font-medium">max |u| (mm)</th>
                      <th className="py-2 text-right font-medium">max σ_vm (MPa)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {convergence.map((c) => (
                      <tr key={c.label} className="border-t border-border/60">
                        <td className="py-2 pr-2 font-mono">{c.label}</td>
                        <td className="py-2 pr-2 text-right font-mono tabular">{c.elementCount}</td>
                        <td className="py-2 pr-2 text-right font-mono tabular text-lab-velocity font-medium">
                          {c.maxDispMm.toFixed(4)}
                        </td>
                        <td className="py-2 text-right font-mono tabular text-lab-accel">
                          {c.maxVonMisesMpa.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <h3 className="font-display text-base font-medium text-foreground">
                  {lang === 'en' ? 'Analytical Reference & Equilibrium' : 'Đối chiếu Giải tích & Cân bằng Tĩnh học'}
                </h3>
                {solution.analyticRef ? (
                  <div className="mt-3 space-y-2 text-xs">
                    <div className="font-medium text-foreground">
                      {lang === 'en' ? solution.analyticRef.labelEn : solution.analyticRef.labelVi}
                    </div>
                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-secondary/45 p-3 font-mono">
                      <div>
                        <span className="text-muted-foreground">Analytic |u|_max:</span>
                        <div className="font-semibold text-foreground">{solution.analyticRef.expectedMaxDispMm.toFixed(4)} mm</div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">FEM |u|_max:</span>
                        <div className="font-semibold text-lab-normal">{solution.maxDisplacementMm.toFixed(4)} mm</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    {lang === 'en'
                      ? `2D continuum stiffness matrix Ku = F solved with zero static force imbalance (residual = ${solution.equilibriumResidualN.toExponential(2)} N). Switch Boundary Condition to "Patch Test" for closed-form stress verification.`
                      : `Hệ phương trình phần tử hữu hạn Ku = F giải trực tiếp với sai lệch cân bằng tĩnh học = ${solution.equilibriumResidualN.toExponential(2)} N. Chuyển sang "Kéo đều (Patch Test)" để đối chiếu giải tích trực tiếp.`}
                  </p>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <h3 className="font-display text-base font-medium text-foreground">
                {lang === 'en' ? 'FEM Formulation & Assumptions' : 'Phương trình Phần tử Hữu hạn & Giả thiết'}
              </h3>
              <div className="mt-3 space-y-2 font-mono text-xs text-foreground">
                <div className="rounded-lg bg-secondary/50 px-3 py-2">
                  [K] {'{u}'} = {'{F}'} · K_e = t ∫ Bᵀ D B dA
                </div>
                <div className="rounded-lg bg-secondary/50 px-3 py-2">
                  σ_vm = √(σ_x² − σ_x σ_y + σ_y² + 3 τ_xy²)
                </div>
                <div className="rounded-lg bg-secondary/50 px-3 py-2">
                  SF = σ_y / σ_vm,max · Mass = {(solution.totalMassKg).toFixed(2)} kg
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {lang === 'en'
                  ? 'Assumes small linear-elastic isotropic deformations (Hookean [D]). Yield threshold σ_y triggers structural safety warnings without plastic hardening.'
                  : 'Giả thiết biến dạng nhỏ đàn hồi tuyến tính đẳng hướng. Khi ứng suất Von Mises vượt σ_y, hệ thống cảnh báo vượt giới hạn đàn hồi.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
