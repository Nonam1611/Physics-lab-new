import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n/translations';
import { VECTOR_TOOLS } from '../physics/vectorTools';

interface VectorsPageProps {
  toolId?: string;
  onNavigate: (path: string) => void;
}

export function VectorsPage({ toolId, onNavigate }: VectorsPageProps) {
  const { lang, t } = useI18n();
  const activeTool =
    VECTOR_TOOLS.find((vt) => vt.id === toolId) || VECTOR_TOOLS[0];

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
  const B = Number.isFinite(result.bound) && result.bound > 0 ? result.bound : 10;
  const W = 520;
  const H = 400;
  const toPx = (x: number) => {
    const safe = Number.isFinite(x) ? x : 0;
    return W / 2 + (safe / B) * (W / 2 - 36);
  };
  const toPy = (y: number) => {
    const safe = Number.isFinite(y) ? y : 0;
    return H / 2 - (safe / B) * (H / 2 - 36);
  };

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground">
          {t('vectors.eyebrow')}
        </p>
        <h1 className="mt-2 font-display text-[clamp(1.9rem,4vw,2.8rem)] font-medium leading-tight text-foreground">
          {t('vectors.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
          {t('vectors.lead')}
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[0.34fr_0.66fr]">
        {/* Tool sidebar list */}
        <aside className="space-y-1.5 rounded-2xl border border-border bg-card p-3">
          {VECTOR_TOOLS.map((vt) => {
            const active = vt.id === activeTool.id;
            return (
              <button
                key={vt.id}
                type="button"
                onClick={() => onNavigate(`/vectors/${vt.id}`)}
                className={`flex w-full items-baseline justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition-colors ${
                  active
                    ? 'bg-foreground text-background font-medium'
                    : 'text-foreground hover:bg-secondary'
                }`}
              >
                <span className="truncate">
                  <span className="mr-2 font-mono opacity-70">{vt.index}</span>
                  {lang === 'en' ? vt.nameEn : vt.name}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Active vector workspace */}
        <div className="flex flex-col gap-5">
          <div className="grid-paper rounded-2xl border border-border bg-lab-paper p-3">
            <div className="overflow-hidden rounded-xl bg-white">
              <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full">
                <defs>
                  {result.vectors.map((v, i) => (
                    <marker
                      key={`mk-${i}`}
                      id={`vmark-${i}`}
                      viewBox="0 0 10 10"
                      refX="8.5"
                      refY="5"
                      markerWidth="5.5"
                      markerHeight="5.5"
                      orient="auto"
                    >
                      <path d="M0 0 L10 5 L0 10 z" fill={v.color} />
                    </marker>
                  ))}
                </defs>

                {Array.from({ length: 9 }, (_, i) => -B + (i * B) / 4).map((v) => (
                  <g key={`g-${v}`}>
                    <line x1={toPx(v)} y1={24} x2={toPx(v)} y2={H - 24} stroke="#E4E7EC" strokeWidth="0.8" />
                    <line x1={24} y1={toPy(v)} x2={W - 24} y2={toPy(v)} stroke="#E4E7EC" strokeWidth="0.8" />
                  </g>
                ))}

                <line x1={24} y1={H / 2} x2={W - 24} y2={H / 2} stroke="#94A3B8" strokeWidth="1.2" />
                <line x1={W / 2} y1={24} x2={W / 2} y2={H - 24} stroke="#94A3B8" strokeWidth="1.2" />

                {result.vectors.map((v, i) => {
                  const x1 = toPx(v.ox);
                  const y1 = toPy(v.oy);
                  const x2 = toPx(v.ox + v.dx);
                  const y2 = toPy(v.oy + v.dy);
                  if (
                    !Number.isFinite(x1) ||
                    !Number.isFinite(y1) ||
                    !Number.isFinite(x2) ||
                    !Number.isFinite(y2)
                  ) {
                    return null;
                  }
                  return (
                    <g key={`vec-${i}`}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={v.color}
                        strokeWidth={v.dashed ? '1.6' : '2.4'}
                        strokeDasharray={v.dashed ? '4 4' : undefined}
                        markerEnd={`url(#vmark-${i})`}
                      />
                      <text
                        x={(x1 + x2) / 2 + 6}
                        y={(y1 + y2) / 2 - 6}
                        fontSize="13"
                        fontStyle="italic"
                        fontFamily="Fraunces, serif"
                        fill={v.color}
                      >
                        {v.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Controls + Readouts */}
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
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {lang === 'en' ? result.noteEn : result.note}
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
