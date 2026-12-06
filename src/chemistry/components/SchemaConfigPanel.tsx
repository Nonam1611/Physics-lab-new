import type { Model3DAdapter } from '../registry/adapterRegistry';
import type {
  LightingPreset,
  MaterialPreset,
  MolecularSceneDocument,
} from '../types';
import { Input } from '../../components/ui/input';
import { Slider } from '../../components/ui/slider';
import { Switch } from '../../components/ui/switch';

interface SchemaConfigPanelProps {
  adapter: Model3DAdapter;
  sceneDoc: MolecularSceneDocument;
  isLight: boolean;
  validationErrors: string[];
  onChangeConfig: (fieldId: string, value: string | number | boolean) => void;
  onChangeEnvironment: (patch: Partial<MolecularSceneDocument['environment']>) => void;
  onChangeLighting: (preset: LightingPreset) => void;
  onChangeMaterial: (preset: MaterialPreset) => void;
}

export function SchemaConfigPanel({
  adapter,
  sceneDoc,
  isLight,
  validationErrors,
  onChangeConfig,
  onChangeEnvironment,
  onChangeLighting,
  onChangeMaterial,
}: SchemaConfigPanelProps) {
  const selectCls = `mt-1.5 w-full rounded-md border px-2.5 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-cyan-400/70 ${
    isLight
      ? 'border-slate-300 bg-white text-slate-900'
      : 'border-slate-700 bg-[#070B14] text-slate-100'
  }`;

  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const cardBorder = isLight ? 'border-slate-200 bg-slate-50/80' : 'border-slate-800 bg-[#080F1D]';

  return (
    <div className="space-y-4">
      {/* Schema Metadata Header */}
      <div className={`rounded-lg border p-3 ${cardBorder}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
            Tham số mô hình ({adapter.model_id})
          </span>
          <span className={`font-mono text-[10px] ${mutedCls}`}>v{adapter.version}</span>
        </div>
        <p className={`mt-1 text-[11px] leading-relaxed ${mutedCls}`}>
          Bảng điều khiển được tự sinh trực tiếp từ <code className="font-mono">configuration_schema</code>.
        </p>
      </div>

      {validationErrors.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-300">
          {validationErrors.map((err, idx) => (
            <p key={idx}>{err}</p>
          ))}
        </div>
      )}

      {/* Auto-generated form controls from adapter.configuration_schema */}
      <div className="space-y-3.5">
        {adapter.configuration_schema.map((field) => {
          const rawVal = sceneDoc.configuration[field.id] ?? field.defaultValue;

          if (field.type === 'select') {
            return (
              <div key={field.id} className={`rounded-lg border p-3 ${cardBorder}`}>
                <label className="block text-xs font-medium">{field.label}</label>
                <select
                  value={String(rawVal)}
                  onChange={(e) => {
                    onChangeConfig(field.id, e.target.value);
                    if (field.id === 'materialPreset') {
                      onChangeMaterial(e.target.value as MaterialPreset);
                    }
                  }}
                  className={selectCls}
                >
                  {(field.options || []).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className={`mt-1.5 text-[11px] leading-relaxed ${mutedCls}`}>
                  {field.description}
                </p>
              </div>
            );
          }

          if (field.type === 'range') {
            const numVal = typeof rawVal === 'number' ? rawVal : Number(field.defaultValue) || 0;
            const min = field.min ?? 0;
            const max = field.max ?? 10;
            const step = field.step ?? 0.1;
            return (
              <div key={field.id} className={`rounded-lg border p-3 ${cardBorder}`}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium">{field.label}</label>
                  <span className="font-mono text-xs font-semibold text-cyan-400 tabular">
                    {numVal.toFixed(step < 0.05 ? 2 : step < 1 ? 1 : 0)}
                    {field.unit ? ` ${field.unit}` : ''}
                  </span>
                </div>
                <Slider
                  value={[numVal]}
                  min={min}
                  max={max}
                  step={step}
                  onValueChange={(vals) => {
                    if (typeof vals[0] === 'number') {
                      onChangeConfig(field.id, vals[0]);
                    }
                  }}
                />
                <p className={`mt-1.5 text-[11px] leading-relaxed ${mutedCls}`}>
                  {field.description}
                </p>
              </div>
            );
          }

          if (field.type === 'boolean') {
            const boolVal = Boolean(rawVal);
            return (
              <div
                key={field.id}
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${cardBorder}`}
              >
                <div>
                  <label className="block text-xs font-medium">{field.label}</label>
                  <p className={`mt-1 text-[11px] leading-relaxed ${mutedCls}`}>
                    {field.description}
                  </p>
                </div>
                <Switch
                  checked={boolVal}
                  onCheckedChange={(checked) => onChangeConfig(field.id, checked)}
                />
              </div>
            );
          }

          return (
            <div key={field.id} className={`rounded-lg border p-3 ${cardBorder}`}>
              <label className="block text-xs font-medium">{field.label}</label>
              <Input
                value={String(rawVal ?? '')}
                onChange={(e) => onChangeConfig(field.id, e.target.value)}
                className={`mt-1.5 h-8 text-xs ${
                  isLight ? 'border-slate-300 bg-white text-slate-900' : ''
                }`}
              />
              <p className={`mt-1.5 text-[11px] leading-relaxed ${mutedCls}`}>
                {field.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* Separated Presentation Controls (Environment & Lighting) */}
      <div className={`rounded-lg border p-3 space-y-3 ${cardBorder}`}>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
            Môi trường & Ánh sáng
          </span>
          <span className={`font-mono text-[10px] ${mutedCls}`}>Trình bày</span>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span>Lưới toạ độ (Grid)</span>
            <Switch
              checked={sceneDoc.environment.grid}
              onCheckedChange={(grid) => onChangeEnvironment({ grid })}
            />
          </div>
          <div className="flex items-center justify-between text-xs">
            <span>Hệ trục XYZ</span>
            <Switch
              checked={sceneDoc.environment.axes}
              onCheckedChange={(axes) => onChangeEnvironment({ axes })}
            />
          </div>
          <div className="flex items-center justify-between text-xs">
            <span>Hộp bao (Bounding Box)</span>
            <Switch
              checked={sceneDoc.environment.boundingBox}
              onCheckedChange={(boundingBox) => onChangeEnvironment({ boundingBox })}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium">Chế độ chiếu sáng</label>
          <select
            value={sceneDoc.lighting.preset}
            onChange={(e) => onChangeLighting(e.target.value as LightingPreset)}
            className={selectCls}
          >
            <option value="studio-lab">Studio Lab (Cân bằng 3 điểm)</option>
            <option value="high-contrast">Tương phản cao (High Contrast)</option>
            <option value="soft-clinical">Ánh sáng dịu (Soft Clinical)</option>
          </select>
        </div>
      </div>
    </div>
  );
}
