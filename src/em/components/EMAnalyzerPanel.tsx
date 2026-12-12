import { useState } from 'react';
import { Download } from 'lucide-react';
import { SynchronizedChart } from '../../components/SynchronizedChart';
import { useI18n } from '../../i18n/translations';
import { getSampleValue } from '../../physics/solvers';
import type { EMOutput } from '../types';

interface EMAnalyzerPanelProps {
  output: EMOutput;
  frameIdx: number;
  onSelectFrame: (idx: number) => void;
}

type AnalyzerTab = 'graphs' | 'analysis' | 'table';

export function EMLiveTelemetry({
  output,
  frameIdx,
}: {
  output: EMOutput;
  frameIdx: number;
}) {
  const { lang } = useI18n();
  const frame = output.frames[Math.max(0, Math.min(frameIdx, output.frames.length - 1))];
  const circuit = output.circuitSolution;

  let statusText = lang === 'en' ? '● Nominal' : '● Hoạt động chuẩn';
  let statusColor = 'text-lab-normal';

  if (circuit) {
    if (circuit.status === 'short_circuit') {
      statusText = lang === 'en' ? '✖ Short Circuit Fault' : '✖ Cảnh báo ngắn mạch';
      statusColor = 'text-lab-accel';
    } else if (circuit.status === 'open_circuit') {
      statusText = lang === 'en' ? '▲ Open Circuit (I = 0)' : '▲ Mạch hở (I = 0)';
      statusColor = 'text-lab-force';
    } else if (circuit.status === 'partial_open') {
      statusText = lang === 'en' ? '▲ Partial Branch Open' : '▲ Ngắt nhánh cục bộ';
      statusColor = 'text-lab-force';
    }
  } else if (output.labId === 'induction' && frame) {
    const emf = frame.emfV ?? 0;
    statusText =
      Math.abs(emf) < 1e-3
        ? lang === 'en'
          ? '● Zero Flux Rate (e ≈ 0)'
          : '● Điểm đảo cực từ thông (e ≈ 0)'
        : emf > 0
          ? lang === 'en'
            ? '● Positive Induced EMF (+e)'
            : '● Suất điện động dương (+e)'
          : lang === 'en'
            ? '● Negative Induced EMF (−e)'
            : '● Suất điện động âm (−e)';
    statusColor = Math.abs(emf) < 1e-3 ? 'text-muted-foreground' : 'text-lab-velocity';
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {lang === 'en' ? 'Physics Telemetry & Instrument Readout' : 'Số liệu đo & Vật lý tức thời'}
        </h3>
        <span className={`font-mono text-[11px] font-semibold ${statusColor}`}>
          {statusText}
        </span>
      </div>

      {circuit && (
        <p className="mt-2.5 text-xs text-muted-foreground">
          {lang === 'en' ? circuit.statusReasonEn : circuit.statusReasonVi}
        </p>
      )}

      {/* Summary KPIs */}
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {output.summary.map((s) => (
          <div key={s.labelEn}>
            <dt className="text-[11px] text-muted-foreground">
              {lang === 'en' ? s.labelEn : s.label}
            </dt>
            <dd className="font-mono text-base font-semibold tabular text-foreground">
              {typeof s.value === 'number' ? s.value.toFixed(s.digits ?? 2) : s.value}{' '}
              <span className="text-[11px] font-normal text-muted-foreground">{s.unit}</span>
            </dd>
          </div>
        ))}
      </dl>

      {/* Dynamic time-frame slice for Induction / Circuit */}
      {frame && output.labId === 'induction' && (
        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-border/70 pt-3 sm:grid-cols-4">
          <div>
            <dt className="text-[11px] text-muted-foreground">t</dt>
            <dd className="font-mono text-sm font-medium tabular">{frame.t.toFixed(2)} s</dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">Φ(t)</dt>
            <dd className="font-mono text-sm font-medium tabular text-lab-normal">
              {((frame.fluxWb ?? 0) * 1e3).toFixed(2)} mWb
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">e(t)</dt>
            <dd className="font-mono text-sm font-medium tabular text-lab-accel">
              {(frame.emfV ?? 0).toFixed(3)} V
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">I(t)</dt>
            <dd className="font-mono text-sm font-medium tabular text-lab-velocity">
              {((frame.current ?? 0) * 1e3).toFixed(2)} mA
            </dd>
          </div>
        </dl>
      )}

      {circuit && (
        <div className="mt-3 overflow-x-auto border-t border-border/70 pt-3">
          <table className="w-full text-left text-xs">
            <thead className="text-[11px] text-muted-foreground">
              <tr>
                <th className="pb-1.5 font-medium">{lang === 'en' ? 'Element' : 'Phần tử'}</th>
                <th className="pb-1.5 font-medium text-right">R (Ω)</th>
                <th className="pb-1.5 font-medium text-right">I (A)</th>
                <th className="pb-1.5 font-medium text-right">V (V)</th>
                <th className="pb-1.5 font-medium text-right">P (W)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 font-mono tabular">
              {circuit.branches.map((b) => (
                <tr key={b.id}>
                  <td className="py-1 font-semibold text-foreground">
                    {b.label} {!b.closed && `(${lang === 'en' ? 'open' : 'hở'})`}
                  </td>
                  <td className="py-1 text-right">{b.resistance.toFixed(1)}</td>
                  <td className="py-1 text-right text-lab-velocity">{b.current.toFixed(3)}</td>
                  <td className="py-1 text-right text-lab-normal">{b.voltage.toFixed(2)}</td>
                  <td className="py-1 text-right text-lab-force">{b.power.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function EMAnalyzerPanel({
  output,
  frameIdx,
  onSelectFrame,
}: EMAnalyzerPanelProps) {
  const { lang } = useI18n();
  const [tab, setTab] = useState<AnalyzerTab>('graphs');

  const exportCsv = () => {
    const header = output.tableCols
      .map((c) => `${c.label}${c.unit ? ` (${c.unit})` : ''}`)
      .join(',');
    const rows = output.frames.map((f) =>
      output.tableCols
        .map((c) => getSampleValue(f, c.key).toFixed(c.digits ?? 3))
        .join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${output.labId}-em-data.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
        <div className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5">
          {(
            [
              { id: 'graphs', vi: 'Đồ thị', en: 'Graphs' },
              { id: 'analysis', vi: 'Phân tích & Công thức', en: 'Analysis' },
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
          {output.graphs.map((g) => (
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

      {tab === 'analysis' && (
        <div className="mt-4 space-y-4">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {lang === 'en' ? 'Step-by-Step Physical Analysis' : 'Phân tích từng bước'}
            </h4>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-foreground">
              {(lang === 'en' ? output.analysisStepsEn : output.analysisStepsVi).map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>

          <div className="border-t border-border/70 pt-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {lang === 'en' ? 'Governing Equations' : 'Phương trình chi phối'}
            </h4>
            <div className="mt-2 divide-y divide-border/60">
              {output.formulas.map((f) => (
                <div key={f.expr} className="py-2 first:pt-0 last:pb-0">
                  <div className="font-mono text-xs font-semibold text-foreground">{f.expr}</div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {lang === 'en' ? f.descEn : f.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-border/70 pt-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {lang === 'en' ? 'Assumptions & Scope' : 'Giả định & Điều kiện áp dụng'}
            </h4>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
              {(lang === 'en' ? output.assumptionsEn : output.assumptionsVi).map((a) => (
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
                {output.tableCols.map((col) => (
                  <th key={col.key} className="px-3 py-2 font-mono font-medium whitespace-nowrap">
                    {col.label}
                    {col.unit ? ` (${col.unit})` : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {output.frames.map((frame, idx) => {
                const active = idx === frameIdx;
                return (
                  <tr
                    key={`${frame.t}-${idx}`}
                    onClick={() => onSelectFrame(idx)}
                    className={`cursor-pointer transition-colors ${
                      active ? 'bg-secondary font-semibold text-foreground' : 'hover:bg-secondary/40'
                    }`}
                  >
                    {output.tableCols.map((col) => (
                      <td key={col.key} className="px-3 py-1.5 font-mono tabular">
                        {getSampleValue(frame, col.key).toFixed(col.digits ?? 2)}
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
