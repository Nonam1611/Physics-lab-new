import { SlidersHorizontal } from 'lucide-react';
import { useI18n } from '../../i18n/translations';
import { CIRCUIT_PRESETS } from '../engines/CircuitEngine';
import { INDUCTION_PRESETS } from '../engines/InductionEngine';
import { MAGNETIC_PRESETS } from '../engines/MagneticFieldEngine';
import type {
  CircuitInput,
  CircuitProbeTarget,
  CircuitTopology,
  EMLabId,
  InductionInput,
  InductionMode,
  MagneticFieldInput,
  MagneticSourceMode,
} from '../types';

interface EMParameterPanelProps {
  labId: EMLabId;
  circuitInput: CircuitInput;
  onChangeCircuit: (next: CircuitInput) => void;
  magneticInput: MagneticFieldInput;
  onChangeMagnetic: (next: MagneticFieldInput) => void;
  inductionInput: InductionInput;
  onChangeInduction: (next: InductionInput) => void;
  onResetDefaults: () => void;
}

export function EMParameterPanel({
  labId,
  circuitInput,
  onChangeCircuit,
  magneticInput,
  onChangeMagnetic,
  inductionInput,
  onChangeInduction,
  onResetDefaults,
}: EMParameterPanelProps) {
  const { lang } = useI18n();

  const updateLoad = (
    idx: 0 | 1 | 2,
    patch: Partial<CircuitInput['loads'][0]>
  ) => {
    const loads: CircuitInput['loads'] = [
      { ...circuitInput.loads[0] },
      { ...circuitInput.loads[1] },
      { ...circuitInput.loads[2] },
    ];
    loads[idx] = { ...loads[idx], ...patch };
    onChangeCircuit({ ...circuitInput, loads });
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/70">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">
            {lang === 'en' ? 'Experiment Controls & Parameters' : 'Điều khiển & Thông số'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onResetDefaults}
          className="text-xs font-medium text-muted-foreground hover:text-foreground whitespace-nowrap shrink-0"
        >
          {lang === 'en' ? 'Defaults' : 'Mặc định'}
        </button>
      </div>

      {labId === 'circuit' && (
        <div className="mt-3 space-y-4">
          {/* Presets */}
          <div className="flex flex-wrap gap-1.5">
            {CIRCUIT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onChangeCircuit({
                    ...p.input,
                    loads: [{ ...p.input.loads[0] }, { ...p.input.loads[1] }, { ...p.input.loads[2] }],
                  })
                }
                className="rounded-md border border-border bg-secondary/45 px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-secondary whitespace-nowrap shrink-0"
              >
                {lang === 'en' ? p.nameEn : p.nameVi}
              </button>
            ))}
          </div>

          {/* Topology Selector */}
          <div>
            <span className="text-[11px] font-medium text-muted-foreground">
              {lang === 'en' ? 'Circuit Topology' : 'Sơ đồ mắc mạch'}
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg border border-border bg-secondary/40 p-1">
              {(
                [
                  { id: 'series', vi: 'Nối tiếp', en: 'Series' },
                  { id: 'parallel', vi: 'Song song', en: 'Parallel' },
                  { id: 'mixed', vi: 'Hỗn hợp', en: 'Mixed' },
                ] as Array<{ id: CircuitTopology; vi: string; en: string }>
              ).map((top) => (
                <button
                  key={top.id}
                  type="button"
                  onClick={() => onChangeCircuit({ ...circuitInput, topology: top.id })}
                  className={`rounded-md py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    circuitInput.topology === top.id
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'en' ? top.en : top.vi}
                </button>
              ))}
            </div>
          </div>

          {/* Battery EMF & Internal Resistance + Main Switch */}
          <div className="space-y-3 border-t border-border/60 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                {lang === 'en' ? 'Main Switch (K) & Source' : 'Khoá chính (K) & Nguồn điện'}
              </span>
              <button
                type="button"
                onClick={() =>
                  onChangeCircuit({
                    ...circuitInput,
                    mainSwitchClosed: !circuitInput.mainSwitchClosed,
                  })
                }
                className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold whitespace-nowrap ${
                  circuitInput.mainSwitchClosed
                    ? 'border-lab-normal/40 bg-emerald-50 text-lab-normal'
                    : 'border-lab-accel/40 bg-red-50 text-lab-accel'
                }`}
              >
                {circuitInput.mainSwitchClosed
                  ? lang === 'en'
                    ? 'K: CLOSED'
                    : 'K: ĐÓNG'
                  : lang === 'en'
                    ? 'K: OPEN'
                    : 'K: MỞ'}
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span>{lang === 'en' ? 'Battery EMF (E)' : 'Suất điện động (E)'}</span>
                <span className="font-mono tabular font-medium">{circuitInput.emf.toFixed(1)} V</span>
              </div>
              <input
                type="range"
                min={0}
                max={36}
                step={0.5}
                value={circuitInput.emf}
                onChange={(e) => onChangeCircuit({ ...circuitInput, emf: Number(e.target.value) })}
                className="lab-range mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span>{lang === 'en' ? 'Internal Resistance (r)' : 'Điện trở trong (r)'}</span>
                <span className="font-mono tabular font-medium">{circuitInput.internalR.toFixed(2)} Ω</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={circuitInput.internalR}
                onChange={(e) =>
                  onChangeCircuit({ ...circuitInput, internalR: Number(e.target.value) })
                }
                className="lab-range mt-1 w-full"
              />
            </div>
          </div>

          {/* 3 Interactive Loads */}
          <div className="divide-y divide-border/60 border-t border-border/60 pt-2">
            {([0, 1, 2] as const).map((idx) => {
              const item = circuitInput.loads[idx];
              return (
                <div key={item.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {item.label} ({item.resistance.toFixed(1)} Ω)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateLoad(idx, {
                            type: item.type === 'resistor' ? 'lamp' : 'resistor',
                          })
                        }
                        className="rounded border border-border bg-secondary/50 px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-secondary whitespace-nowrap"
                      >
                        {item.type === 'lamp'
                          ? lang === 'en'
                            ? 'Lamp'
                            : 'Đèn'
                          : lang === 'en'
                            ? 'Resistor'
                            : 'Điện trở'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateLoad(idx, { closed: !item.closed })}
                        className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap ${
                          item.closed
                            ? 'border-lab-normal/40 bg-emerald-50 text-lab-normal'
                            : 'border-lab-accel/40 bg-red-50 text-lab-accel'
                        }`}
                      >
                        {item.closed ? 'ON' : 'OPEN'}
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={0.5}
                    value={item.resistance}
                    onChange={(e) => updateLoad(idx, { resistance: Number(e.target.value) })}
                    className="lab-range mt-1.5 w-full"
                  />
                </div>
              );
            })}
          </div>

          {/* Ammeter & Voltmeter Probe Target */}
          <div className="border-t border-border/60 pt-3">
            <span className="text-[11px] font-medium text-muted-foreground">
              {lang === 'en' ? 'Ammeter & Voltmeter Probe Target' : 'Vị trí đo Ampe kế & Vôn kế'}
            </span>
            <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg border border-border bg-secondary/40 p-1">
              {(
                [
                  { id: 'source', label: lang === 'en' ? 'Source' : 'Nguồn' },
                  { id: 'load1', label: 'Load 1' },
                  { id: 'load2', label: 'Load 2' },
                  { id: 'load3', label: 'Load 3' },
                ] as Array<{ id: CircuitProbeTarget; label: string }>
              ).map((tItem) => (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => onChangeCircuit({ ...circuitInput, probeTarget: tItem.id })}
                  className={`rounded-md py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    circuitInput.probeTarget === tItem.id
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tItem.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {labId === 'magnetic' && (
        <div className="mt-3 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {MAGNETIC_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeMagnetic({ ...p.input })}
                className="rounded-md border border-border bg-secondary/45 px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-secondary whitespace-nowrap shrink-0"
              >
                {lang === 'en' ? p.nameEn : p.nameVi}
              </button>
            ))}
          </div>

          <div>
            <span className="text-[11px] font-medium text-muted-foreground">
              {lang === 'en' ? 'Field Source Geometry' : 'Nguồn sinh từ trường'}
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-border bg-secondary/40 p-1">
              {(
                [
                  { id: 'bar_magnet', vi: 'Nam châm thẳng', en: 'Bar Magnet' },
                  { id: 'straight_wire', vi: 'Dây thẳng', en: 'Straight Wire' },
                  { id: 'circular_loop', vi: 'Vòng dây tròn', en: 'Circular Loop' },
                  { id: 'solenoid', vi: 'Ống dây Solenoid', en: 'Solenoid' },
                ] as Array<{ id: MagneticSourceMode; vi: string; en: string }>
              ).map((mItem) => (
                <button
                  key={mItem.id}
                  type="button"
                  onClick={() => onChangeMagnetic({ ...magneticInput, mode: mItem.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    magneticInput.mode === mItem.id
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'en' ? mItem.en : mItem.vi}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-border/60 pt-3">
            {magneticInput.mode === 'bar_magnet' ? (
              <div>
                <div className="flex justify-between text-xs">
                  <span>{lang === 'en' ? 'Dipole Moment (m)' : 'Mô-men từ lưỡng cực (m)'}</span>
                  <span className="font-mono tabular">{magneticInput.dipoleMoment.toFixed(2)} A·m²</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={5.0}
                  step={0.1}
                  value={magneticInput.dipoleMoment}
                  onChange={(e) =>
                    onChangeMagnetic({ ...magneticInput, dipoleMoment: Number(e.target.value) })
                  }
                  className="lab-range mt-1 w-full"
                />
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span>{lang === 'en' ? 'Current I (signed)' : 'Dòng điện I (có dấu)'}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular font-medium">
                      {magneticInput.currentA >= 0 ? '+' : ''}
                      {magneticInput.currentA.toFixed(1)} A
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeMagnetic({
                          ...magneticInput,
                          currentA: -magneticInput.currentA,
                        })
                      }
                      className="rounded border border-border bg-secondary/50 px-2 py-0.5 text-[10.5px] font-medium hover:bg-secondary"
                    >
                      {lang === 'en' ? 'Reverse' : 'Đảo chiều'}
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={-20}
                  max={20}
                  step={0.5}
                  value={magneticInput.currentA}
                  onChange={(e) =>
                    onChangeMagnetic({ ...magneticInput, currentA: Number(e.target.value) })
                  }
                  className="lab-range mt-1 w-full"
                />
              </div>
            )}

            {(magneticInput.mode === 'circular_loop' || magneticInput.mode === 'solenoid') && (
              <div>
                <div className="flex justify-between text-xs">
                  <span>{lang === 'en' ? 'Coil Radius (R)' : 'Bán kính vòng dây (R)'}</span>
                  <span className="font-mono tabular">{magneticInput.radiusM.toFixed(2)} m</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.55}
                  step={0.02}
                  value={magneticInput.radiusM}
                  onChange={(e) =>
                    onChangeMagnetic({ ...magneticInput, radiusM: Number(e.target.value) })
                  }
                  className="lab-range mt-1 w-full"
                />
              </div>
            )}

            {magneticInput.mode === 'solenoid' && (
              <>
                <div>
                  <div className="flex justify-between text-xs">
                    <span>{lang === 'en' ? 'Number of Turns (N)' : 'Số vòng dây (N)'}</span>
                    <span className="font-mono tabular">{magneticInput.turnsN}</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={150}
                    step={5}
                    value={magneticInput.turnsN}
                    onChange={(e) =>
                      onChangeMagnetic({ ...magneticInput, turnsN: Number(e.target.value) })
                    }
                    className="lab-range mt-1 w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs">
                    <span>{lang === 'en' ? 'Solenoid Length (L)' : 'Chiều dài ống dây (L)'}</span>
                    <span className="font-mono tabular">{magneticInput.lengthM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.4}
                    step={0.05}
                    value={magneticInput.lengthM}
                    onChange={(e) =>
                      onChangeMagnetic({ ...magneticInput, lengthM: Number(e.target.value) })
                    }
                    className="lab-range mt-1 w-full"
                  />
                </div>
              </>
            )}

            <div className="flex items-center justify-between border-t border-border/60 pt-2.5">
              <span className="text-xs font-medium text-foreground">
                {lang === 'en' ? 'Right-Hand Rule Guide' : 'Hiển thị Quy tắc nắm tay phải'}
              </span>
              <button
                type="button"
                onClick={() =>
                  onChangeMagnetic({
                    ...magneticInput,
                    showRightHandRule: !magneticInput.showRightHandRule,
                  })
                }
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                  magneticInput.showRightHandRule
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-secondary/40 text-muted-foreground'
                }`}
              >
                {magneticInput.showRightHandRule ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </div>
      )}

      {labId === 'induction' && (
        <div className="mt-3 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {INDUCTION_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeInduction({ ...p.input })}
                className="rounded-md border border-border bg-secondary/45 px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-secondary whitespace-nowrap shrink-0"
              >
                {lang === 'en' ? p.nameEn : p.nameVi}
              </button>
            ))}
          </div>

          <div>
            <span className="text-[11px] font-medium text-muted-foreground">
              {lang === 'en' ? 'Induction Mode' : 'Chế độ cảm ứng điện từ'}
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-border bg-secondary/40 p-1">
              {(
                [
                  { id: 'moving_magnet', vi: 'Nam châm chạy', en: 'Moving Magnet' },
                  { id: 'moving_coil', vi: 'Cuộn dây chạy', en: 'Moving Coil' },
                  { id: 'varying_field', vi: 'B(t) biến thiên', en: 'Varying B(t)' },
                  { id: 'ac_generator', vi: 'Máy phát AC', en: 'AC Generator' },
                ] as Array<{ id: InductionMode; vi: string; en: string }>
              ).map((mItem) => (
                <button
                  key={mItem.id}
                  type="button"
                  onClick={() => onChangeInduction({ ...inductionInput, mode: mItem.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    inductionInput.mode === mItem.id
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {lang === 'en' ? mItem.en : mItem.vi}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-border/60 pt-3">
            <div>
              <div className="flex justify-between text-xs">
                <span>
                  {inductionInput.mode === 'moving_magnet' || inductionInput.mode === 'moving_coil'
                    ? lang === 'en'
                      ? 'Peak Linear Speed (v)'
                      : 'Tốc độ chuyển động (v)'
                    : lang === 'en'
                      ? 'Angular Frequency (ω)'
                      : 'Tần số góc (ω)'}
                </span>
                <span className="font-mono tabular">
                  {inductionInput.speedOrOmega.toFixed(2)}{' '}
                  {inductionInput.mode === 'moving_magnet' || inductionInput.mode === 'moving_coil'
                    ? 'm/s'
                    : 'rad/s'}
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={inductionInput.mode === 'moving_magnet' || inductionInput.mode === 'moving_coil' ? 2.5 : 15}
                step={0.1}
                value={inductionInput.speedOrOmega}
                onChange={(e) =>
                  onChangeInduction({ ...inductionInput, speedOrOmega: Number(e.target.value) })
                }
                className="lab-range mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span>{lang === 'en' ? 'Coil Turns (N)' : 'Số vòng dây (N)'}</span>
                <span className="font-mono tabular">{inductionInput.turnsN}</span>
              </div>
              <input
                type="range"
                min={20}
                max={500}
                step={10}
                value={inductionInput.turnsN}
                onChange={(e) =>
                  onChangeInduction({ ...inductionInput, turnsN: Number(e.target.value) })
                }
                className="lab-range mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span>{lang === 'en' ? 'Coil Cross Area (S)' : 'Tiết diện khung (S)'}</span>
                <span className="font-mono tabular">{inductionInput.areaM2.toFixed(3)} m²</span>
              </div>
              <input
                type="range"
                min={0.005}
                max={0.08}
                step={0.005}
                value={inductionInput.areaM2}
                onChange={(e) =>
                  onChangeInduction({ ...inductionInput, areaM2: Number(e.target.value) })
                }
                className="lab-range mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span>{lang === 'en' ? 'Magnetic Field (B₀)' : 'Cảm ứng từ cực đại (B₀)'}</span>
                <span className="font-mono tabular">{inductionInput.fieldB0.toFixed(2)} T</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1.5}
                step={0.05}
                value={inductionInput.fieldB0}
                onChange={(e) =>
                  onChangeInduction({ ...inductionInput, fieldB0: Number(e.target.value) })
                }
                className="lab-range mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <span>{lang === 'en' ? 'Load Resistance (R)' : 'Điện trở mạch (R)'}</span>
                <span className="font-mono tabular">{inductionInput.resistanceR.toFixed(1)} Ω</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={25}
                step={0.5}
                value={inductionInput.resistanceR}
                onChange={(e) =>
                  onChangeInduction({ ...inductionInput, resistanceR: Number(e.target.value) })
                }
                className="lab-range mt-1 w-full"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
