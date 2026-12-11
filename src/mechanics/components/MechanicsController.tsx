import { useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  StepForward,
  SlidersHorizontal,
} from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import type { MechanicsLabDefinition } from '../types';

interface MechanicsControllerProps {
  def: MechanicsLabDefinition;
  params: Record<string, number>;
  onChangeParam: (key: string, value: number) => void;
  onApplyPreset: (presetParams: Record<string, number>) => void;
  onResetAll: () => void;
  playing: boolean;
  onTogglePlay: () => void;
  onStep: () => void;
  speed: number;
  onChangeSpeed: (s: number) => void;
  currentTime: number;
  duration: number;
  frameIdx: number;
  maxFrameIdx: number;
  onScrub: (idx: number) => void;
  showVectors: boolean;
  onToggleVectors: () => void;
  showComponents: boolean;
  onToggleComponents: () => void;
  showTrail: boolean;
  onToggleTrail: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 2];

export function MechanicsTransportBar({
  playing,
  onTogglePlay,
  onStep,
  onResetAll,
  speed,
  onChangeSpeed,
  currentTime,
  duration,
  frameIdx,
  maxFrameIdx,
  onScrub,
  showVectors,
  onToggleVectors,
  showComponents,
  onToggleComponents,
  showTrail,
  onToggleTrail,
  showGrid,
  onToggleGrid,
}: Omit<
  MechanicsControllerProps,
  'def' | 'params' | 'onChangeParam' | 'onApplyPreset'
>) {
  const { lang, t } = useI18n();

  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3.5 text-xs font-medium text-background transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? (lang === 'en' ? 'Pause' : 'Tạm dừng') : lang === 'en' ? 'Play' : 'Chạy'}
          </button>

          <button
            type="button"
            onClick={onStep}
            title={lang === 'en' ? 'Advance 1 frame' : 'Tiến 1 bước'}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-secondary/50 px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
          >
            <StepForward className="h-3.5 w-3.5" />
            {lang === 'en' ? 'Step' : 'Bước'}
          </button>

          <button
            type="button"
            onClick={onResetAll}
            title={lang === 'en' ? 'Reset timeline' : 'Đặt lại'}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-secondary/50 px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>

        {/* Speed selector */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-muted-foreground mr-1">
            {lang === 'en' ? 'Speed' : 'Tốc độ'}
          </span>
          <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => onChangeSpeed(sp)}
                className={`rounded-md px-2 py-1 font-mono text-[11px] tabular transition-colors whitespace-nowrap shrink-0 ${
                  Math.abs(speed - sp) < 1e-6
                    ? 'bg-card font-semibold text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {sp}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Timeline scrub */}
      <div className="mt-3 flex items-center gap-3">
        <span className="w-16 font-mono text-xs tabular text-foreground">
          {currentTime.toFixed(2)}s
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(1, maxFrameIdx)}
          step={1}
          value={frameIdx}
          onChange={(e) => onScrub(Number(e.target.value))}
          aria-label="Timeline scrub"
          className="lab-range flex-1"
        />
        <span className="w-14 text-right font-mono text-xs tabular text-muted-foreground">
          {duration.toFixed(2)}s
        </span>
      </div>

      {/* Layer toggles */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-2.5">
        {[
          { active: showVectors, onClick: onToggleVectors, label: t('mechanics.layer.vectors') },
          { active: showComponents, onClick: onToggleComponents, label: t('mechanics.layer.components'), disabled: !showVectors },
          { active: showTrail, onClick: onToggleTrail, label: t('mechanics.layer.trail') },
          { active: showGrid, onClick: onToggleGrid, label: t('mechanics.layer.grid') },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={item.disabled}
            onClick={item.onClick}
            aria-pressed={item.active}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              item.disabled
                ? 'cursor-not-allowed border-border/50 text-muted-foreground/45'
                : item.active
                  ? 'border-foreground/30 bg-foreground text-background'
                  : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MechanicsParamController({
  def,
  params,
  onChangeParam,
  onApplyPreset,
  onResetAll,
}: Pick<
  MechanicsControllerProps,
  'def' | 'params' | 'onChangeParam' | 'onApplyPreset' | 'onResetAll'
>) {
  const { lang } = useI18n();
  const [editingValues, setEditingValues] = useState<Record<string, string>>({});

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/70">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">
            {lang === 'en' ? 'Experiment Parameters' : 'Thông số thí nghiệm'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onResetAll}
          className="text-xs font-medium text-muted-foreground hover:text-foreground whitespace-nowrap shrink-0"
        >
          {lang === 'en' ? 'Defaults' : 'Mặc định'}
        </button>
      </div>

      {/* Presets */}
      {def.presets.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {def.presets.map((p) => (
            <button
              key={p.nameEn}
              type="button"
              onClick={() => {
                setEditingValues({});
                onApplyPreset(p.params);
              }}
              className="rounded-md border border-border bg-secondary/45 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary whitespace-nowrap shrink-0"
            >
              {lang === 'en' ? p.nameEn : p.name}
            </button>
          ))}
        </div>
      )}

      {/* Parameter controls */}
      <div className="mt-4 divide-y divide-border/60">
        {def.params.map((p) => {
          const val = params[p.key] ?? p.default;
          const minBound = p.customMin ?? p.min;
          const maxBound = p.customMax ?? p.max;
          const rawText = editingValues[p.key];

          return (
            <div key={p.key} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`mech-param-${p.key}`} className="text-xs font-medium text-foreground">
                  {lang === 'en' ? p.labelEn : p.label}
                  <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                    ({p.symbol})
                  </span>
                </label>

                <div className="flex items-center gap-1">
                  <input
                    id={`mech-param-${p.key}-num`}
                    type="number"
                    step={p.step}
                    min={minBound}
                    max={maxBound}
                    value={rawText !== undefined ? rawText : Number(val.toFixed(3))}
                    onChange={(e) => {
                      const nextStr = e.target.value;
                      setEditingValues((prev) => ({ ...prev, [p.key]: nextStr }));
                      const parsed = Number(nextStr);
                      if (Number.isFinite(parsed)) {
                        const clamped = Math.max(minBound, Math.min(maxBound, parsed));
                        onChangeParam(p.key, clamped);
                      }
                    }}
                    onBlur={() =>
                      setEditingValues((prev) => {
                        const copy = { ...prev };
                        delete copy[p.key];
                        return copy;
                      })
                    }
                    className="w-18 rounded-md border border-border bg-background px-2 py-0.5 text-right font-mono text-xs tabular text-foreground focus:outline-none focus:ring-1 focus:ring-foreground"
                  />
                  {p.unit && (
                    <span className="min-w-[28px] font-mono text-[11px] text-muted-foreground">
                      {p.unit}
                    </span>
                  )}
                </div>
              </div>

              <input
                id={`mech-param-${p.key}`}
                type="range"
                min={p.min}
                max={p.max}
                step={p.step}
                value={Math.max(p.min, Math.min(p.max, val))}
                onChange={(e) => {
                  setEditingValues((prev) => {
                    const copy = { ...prev };
                    delete copy[p.key];
                    return copy;
                  });
                  onChangeParam(p.key, Number(e.target.value));
                }}
                className="lab-range mt-2 w-full"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
