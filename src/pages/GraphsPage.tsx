import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n/translations';
import { GRAPH_TOOLS } from '../physics/graphTools';

interface GraphsPageProps {
  toolId?: string;
  onNavigate: (path: string) => void;
}

export function GraphsPage({ toolId, onNavigate }: GraphsPageProps) {
  const { lang, t } = useI18n();
  const activeTool =
    GRAPH_TOOLS.find((g) => g.id === toolId) || GRAPH_TOOLS[0];

  const getDefaults = (tool: typeof activeTool) =>
    tool.params.reduce((a, p) => ({ ...a, [p.key]: p.default }), {} as Record<string, number>);

  const [paramsState, setParamsState] = useState<{
    toolId: string;
    values: Record<string, number>;
  }>(() => ({
    toolId: activeTool.id,
    values: getDefaults(activeTool),
  }));

  const effectiveParams = useMemo(
    () =>
      paramsState.toolId === activeTool.id
        ? paramsState.values
        : getDefaults(activeTool),
    [paramsState, activeTool]
  );

  useEffect(() => {
    setParamsState({
      toolId: activeTool.id,
      values: getDefaults(activeTool),
    });
  }, [activeTool]);

  const result = useMemo(
    () => activeTool.compute(effectiveParams),
    [activeTool, effectiveParams]
  );

  const W = 560;
  const H = 340;
  const PAD = { left: 48, right: 20, top: 24, bottom: 38 };
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;

  const allPts = [
    ...result.curves.flatMap((c) => c.points),
    ...(result.scatter ?? []),
  ].filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  const xMin = allPts.length ? Math.min(...allPts.map((p) => p.x)) : 0;
  const rawXMax = allPts.length ? Math.max(...allPts.map((p) => p.x)) : 10;
  const xMax = rawXMax <= xMin ? xMin + 1 : rawXMax;
  let yMin = allPts.length ? Math.min(0, ...allPts.map((p) => p.y)) : 0;
  let yMax = allPts.length ? Math.max(1, ...allPts.map((p) => p.y)) : 1;
  const yPad = (yMax - yMin) * 0.12;
  yMin -= yPad;
  yMax += yPad;

  const toPx = (x: number) => {
    const safe = Number.isFinite(x) ? x : xMin;
    return PAD.left + ((safe - xMin) / Math.max(1e-6, xMax - xMin)) * iw;
  };
  const toPy = (y: number) => {
    const safe = Number.isFinite(y) ? y : 0;
    return PAD.top + ih - ((safe - yMin) / Math.max(1e-6, yMax - yMin)) * ih;
  };

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground">
          {t('graphs.eyebrow')}
        </p>
        <h1 className="mt-2 font-display text-[clamp(1.9rem,4vw,2.8rem)] font-medium leading-tight text-foreground">
          {t('graphs.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
          {t('graphs.lead')}
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[0.34fr_0.66fr]">
        <aside className="space-y-1.5 rounded-2xl border border-border bg-card p-3">
          {GRAPH_TOOLS.map((gt) => {
            const active = gt.id === activeTool.id;
            return (
              <button
                key={gt.id}
                type="button"
                onClick={() => onNavigate(`/graphs/${gt.id}`)}
                className={`flex w-full items-baseline justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition-colors ${
                  active
                    ? 'bg-foreground text-background font-medium'
                    : 'text-foreground hover:bg-secondary'
                }`}
              >
                <span className="truncate">
                  <span className="mr-2 font-mono opacity-70">{gt.index}</span>
                  {lang === 'en' ? gt.nameEn : gt.name}
                </span>
              </button>
            );
          })}
        </aside>

        <div className="flex flex-col gap-5">
          <div className="grid-paper rounded-2xl border border-border bg-lab-paper p-3">
            <div className="overflow-hidden rounded-xl bg-white">
              <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full">
                <rect x={PAD.left} y={PAD.top} width={iw} height={ih} fill="none" stroke="#CBD5E1" strokeWidth="1" />
                {yMin <= 0 && yMax >= 0 && (
                  <line x1={PAD.left} y1={toPy(0)} x2={W - PAD.right} y2={toPy(0)} stroke="#94A3B8" strokeWidth="1.2" />
                )}

                {result.shaded && result.shaded.points.length > 1 && (
                  <path
                    d={`${result.shaded.points
                      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toPx(pt.x).toFixed(1)} ${toPy(pt.y).toFixed(1)}`)
                      .join(' ')} L ${toPx(result.shaded.x1).toFixed(1)} ${toPy(0).toFixed(1)} L ${toPx(result.shaded.x0).toFixed(1)} ${toPy(0).toFixed(1)} Z`}
                    fill={result.shaded.color}
                  />
                )}

                {result.curves.map((c) => (
                  <path
                    key={c.label}
                    d={c.points
                      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toPx(pt.x).toFixed(1)} ${toPy(pt.y).toFixed(1)}`)
                      .join(' ')}
                    fill="none"
                    stroke={c.color}
                    strokeWidth="2.4"
                  />
                ))}

                {result.secant && (
                  <g>
                    <line
                      x1={toPx(result.secant.x0)}
                      y1={toPy(result.secant.y0)}
                      x2={toPx(result.secant.x1)}
                      y2={toPy(result.secant.y1)}
                      stroke="#B45309"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                    />
                    <circle cx={toPx(result.secant.x0)} cy={toPy(result.secant.y0)} r="4.5" fill="#B45309" />
                    <circle cx={toPx(result.secant.x1)} cy={toPy(result.secant.y1)} r="4.5" fill="#B45309" />
                  </g>
                )}

                {result.scatter?.map((pt, i) => (
                  <circle key={i} cx={toPx(pt.x)} cy={toPy(pt.y)} r="4" fill="#DC2626" />
                ))}

                <text x={W - PAD.right} y={H - 10} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
                  {activeTool.xLabel}
                </text>
                <text x={PAD.left - 8} y={PAD.top - 8} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
                  {activeTool.yLabel}
                </text>
              </svg>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-5">
              <h2 className="font-display text-lg font-medium text-foreground">
                {lang === 'en' ? activeTool.nameEn : activeTool.name}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {lang === 'en' ? activeTool.taglineEn : activeTool.tagline}
              </p>
              <div className="mt-4 space-y-3">
                {activeTool.params.map((pm) => {
                  const val = effectiveParams[pm.key] ?? pm.default;
                  const customLo = pm.min < 0 ? -1e4 : 0;
                  const customHi = Math.max(pm.max * 5, pm.max + 100);
                  return (
                    <div key={pm.key}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-foreground">
                          {lang === 'en' ? pm.labelEn : pm.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={customLo}
                            max={customHi}
                            step={pm.step}
                            value={val}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              if (!Number.isFinite(parsed)) return;
                              const nextVal = Math.max(customLo, Math.min(customHi, parsed));
                              setParamsState((prev) => ({
                                toolId: activeTool.id,
                                values: {
                                  ...(prev.toolId === activeTool.id
                                    ? prev.values
                                    : getDefaults(activeTool)),
                                  [pm.key]: nextVal,
                                },
                              }));
                            }}
                            aria-label={`${lang === 'en' ? pm.labelEn : pm.label} numeric input`}
                            className="w-20 rounded-lg border border-border bg-lab-paper px-2 py-0.5 text-right font-mono text-xs tabular text-foreground focus:border-foreground focus:outline-none"
                          />
                          <span className="font-mono text-[11px] text-muted-foreground">{pm.unit}</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={pm.min}
                        max={pm.max}
                        step={pm.step}
                        value={Math.max(pm.min, Math.min(pm.max, val))}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value);
                          setParamsState((prev) => ({
                            toolId: activeTool.id,
                            values: {
                              ...(prev.toolId === activeTool.id
                                ? prev.values
                                : getDefaults(activeTool)),
                              [pm.key]: nextVal,
                            },
                          }));
                        }}
                        className="lab-range mt-1"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="rounded-xl border border-border bg-lab-paper p-3 font-mono text-xs text-foreground">
                {activeTool.formula}
              </div>
              <dl className="mt-4 space-y-2.5">
                {result.readouts.map((r) => (
                  <div key={r.label} className="flex items-baseline justify-between border-b border-border/60 pb-2 text-xs">
                    <dt className="text-muted-foreground">
                      {lang === 'en' ? r.labelEn : r.label}
                    </dt>
                    <dd className="font-mono font-medium tabular text-foreground">
                      {r.value} {r.unit}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
