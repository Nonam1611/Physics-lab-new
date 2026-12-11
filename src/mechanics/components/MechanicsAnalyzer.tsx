import { useState } from 'react';
import { Download } from 'lucide-react';
import { SynchronizedChart } from '../../components/SynchronizedChart';
import { useI18n } from '../../i18n/translations';
import { getSampleValue } from '../../physics/solvers';
import type { MechanicsFrame, MechanicsLabDefinition, MechanicsOutput } from '../types';

interface MechanicsAnalyzerProps {
  def: MechanicsLabDefinition;
  output: MechanicsOutput;
  frameIdx: number;
  onSelectFrame: (idx: number) => void;
}

type AnalyzerTab = 'graphs' | 'equations' | 'table';

function readCell(frame: MechanicsFrame, key: string): number {
  if (key === 'Q_loss') return frame.Q_loss ?? 0;
  if (key === 'p1') return frame.p1 ?? 0;
  if (key === 'p2') return frame.p2 ?? 0;
  if (key === 'pTotal') return frame.pTotal ?? 0;
  if (key === 'sPos') return frame.sPos ?? 0;
  return getSampleValue(frame, key);
}

export function MechanicsLiveReadout({
  def,
  output,
  frameIdx,
}: Pick<MechanicsAnalyzerProps, 'def' | 'output' | 'frameIdx'>) {
  const { lang } = useI18n();
  const frame = output.frames[Math.max(0, Math.min(frameIdx, output.frames.length - 1))];
  if (!frame) return null;

  const regimeLabel =
    frame.regime === 'static'
      ? lang === 'en'
        ? 'Static Equilibrium'
        : 'Đứng yên (ma sát nghỉ)'
      : frame.regime === 'post_impact'
        ? lang === 'en'
          ? 'Post-Impact'
          : 'Sau va chạm'
        : frame.regime === 'pre_impact'
          ? lang === 'en'
            ? 'Pre-Impact'
            : 'Trước va chạm'
          : frame.regime === 'flight'
            ? lang === 'en'
              ? 'Trajectory Flight'
              : 'Đang bay'
            : lang === 'en'
              ? 'Active Motion'
              : 'Đang chuyển động';

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {lang === 'en' ? 'Instantaneous SI Telemetry' : 'Trạng thái SI tức thời'}
        </h3>
        <span className="font-mono text-[11px] font-medium text-foreground">
          ● {regimeLabel}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <dt className="text-[11px] text-muted-foreground">t</dt>
          <dd className="font-mono text-sm font-medium tabular text-foreground">
            {frame.t.toFixed(2)} s
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-muted-foreground">(x, y)</dt>
          <dd className="font-mono text-sm font-medium tabular text-foreground">
            {frame.x.toFixed(2)}, {frame.y.toFixed(2)} m
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-muted-foreground">|v|</dt>
          <dd className="font-mono text-sm font-medium tabular text-lab-velocity">
            {frame.speed.toFixed(2)} m/s
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-muted-foreground">K</dt>
          <dd className="font-mono text-sm font-medium tabular text-foreground">
            {(frame.K ?? 0).toFixed(2)} J
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-muted-foreground">U</dt>
          <dd className="font-mono text-sm font-medium tabular text-lab-normal">
            {(frame.U ?? 0).toFixed(2)} J
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-muted-foreground">Q_loss</dt>
          <dd className="font-mono text-sm font-medium tabular text-lab-force">
            {frame.Q_loss.toFixed(2)} J
          </dd>
        </div>
      </dl>

      {/* Run summary metrics */}
      <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-border/70 pt-3 sm:grid-cols-4">
        {output.summary.map((s) => (
          <div key={s.labelEn}>
            <dt className="text-[11px] text-muted-foreground">
              {lang === 'en' ? s.labelEn : s.label}
            </dt>
            <dd className="font-mono text-sm font-semibold tabular text-foreground">
              {s.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-2 text-[11px] text-muted-foreground">
        {lang === 'en' ? def.subtitleEn : def.subtitleVi}
      </div>
    </div>
  );
}

export function MechanicsAnalyzer({
  def,
  output,
  frameIdx,
  onSelectFrame,
}: MechanicsAnalyzerProps) {
  const { lang } = useI18n();
  const [tab, setTab] = useState<AnalyzerTab>('graphs');

  const exportCsv = () => {
    const header = def.tableCols
      .map((c) => `${c.label}${c.unit ? ` (${c.unit})` : ''}`)
      .join(',');
    const rows = output.frames.map((f) =>
      def.tableCols.map((c) => readCell(f, c.key).toFixed(c.digits ?? 3)).join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${def.id}-mechanics-data.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
        <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5">
          {(
            [
              { id: 'graphs', vi: 'Đồ thị', en: 'Graphs' },
              { id: 'equations', vi: 'Công thức & Giả định', en: 'Equations' },
              { id: 'table', vi: 'Bảng số liệu', en: 'Data Table' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {lang === 'en' ? item.en : item.vi}
            </button>
          ))}
        </div>

        {tab === 'table' && (
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/50 px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-secondary whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
        )}
      </div>

      {tab === 'graphs' && (
        <div className="mt-4 space-y-3.5">
          {def.graphs.map((g) => (
            <SynchronizedChart
              key={g.id}
              graph={g}
              samples={output.frames}
              sampleIdx={frameIdx}
              lang={lang}
            />
          ))}
        </div>
      )}

      {tab === 'equations' && (
        <div className="mt-4 space-y-4">
          <div className="divide-y divide-border/60">
            {def.formulas.map((f) => (
              <div key={f.expr} className="py-2.5 first:pt-0 last:pb-0">
                <div className="font-mono text-xs font-semibold text-foreground">
                  {f.expr}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {lang === 'en' ? f.descEn : f.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="border-t border-border/70 pt-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {lang === 'en' ? 'SI Quantities' : 'Đại lượng SI'}
            </h4>
            <dl className="mt-2 divide-y divide-border/50">
              {def.quantities.map((q) => (
                <div key={q.symbol} className="flex items-baseline justify-between gap-2 py-1.5 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-foreground">{q.symbol}</span>
                    <span className="ml-2 text-muted-foreground">
                      {lang === 'en' ? q.nameEn : q.name}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">{q.unit}</span>
                </div>
              ))}
            </dl>
          </div>

          <div className="border-t border-border/70 pt-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {lang === 'en' ? 'Physical Assumptions' : 'Giả định mô hình'}
            </h4>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
              {(lang === 'en' ? def.assumptionsEn : def.assumptionsVi).map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'table' && (
        <div className="mt-4 max-h-96 overflow-auto rounded-xl border border-border">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-border bg-secondary text-muted-foreground">
              <tr>
                {def.tableCols.map((col) => (
                  <th key={col.key} className="px-3 py-2 font-mono font-medium whitespace-nowrap">
                    {col.label}
                    {col.unit ? ` (${col.unit})` : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {output.frames.map((frame, idx) => {
                const isActive = idx === frameIdx;
                return (
                  <tr
                    key={`${frame.t}-${idx}`}
                    onClick={() => onSelectFrame(idx)}
                    className={`cursor-pointer transition-colors ${
                      isActive ? 'bg-secondary font-semibold text-foreground' : 'hover:bg-secondary/40'
                    }`}
                  >
                    {def.tableCols.map((col) => (
                      <td key={col.key} className="px-3 py-1.5 font-mono tabular">
                        {readCell(frame, col.key).toFixed(col.digits ?? 2)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
