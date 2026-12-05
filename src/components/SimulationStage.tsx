import { SimOutput, SimVisualMode, VectorArrow } from '../physics/types';

interface SimulationStageProps {
  visualMode: SimVisualMode;
  output: SimOutput;
  sampleIdx: number;
  params: Record<string, number>;
  showVectors: boolean;
  showComponents?: boolean;
  showTrail: boolean;
  showGrid: boolean;
  accent: string;
  compareOutput?: SimOutput | null;
  compareSampleIdx?: number;
}

const W = 680;
const H = 430;
const PAD = { left: 58, right: 28, top: 28, bottom: 44 };

function niceTicks(min: number, max: number, count = 5): number[] {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) return [min];
  const raw = span / count;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / pow;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * pow;
  const start = Math.ceil(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + step * 1e-6; v += step) {
    out.push(Number(v.toFixed(6)));
  }
  return out;
}

export function SimulationStage({
  visualMode,
  output,
  sampleIdx,
  params,
  showVectors,
  showComponents = true,
  showTrail,
  showGrid,
  accent,
  compareOutput,
  compareSampleIdx,
}: SimulationStageProps) {
  const { samples, bounds, meta } = output;
  const s = samples[Math.min(sampleIdx, samples.length - 1)] || samples[0];
  const samplesB = compareOutput?.samples ?? [];
  const sB =
    samplesB.length > 0
      ? samplesB[Math.min(compareSampleIdx ?? sampleIdx, samplesB.length - 1)] || samplesB[0]
      : null;

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  // Keep uniform aspect for circular / pendulum / double_pendulum / orbit
  const forceEqualAspect =
    visualMode === 'circular' ||
    visualMode === 'pendulum' ||
    visualMode === 'double_pendulum' ||
    visualMode === 'orbit';

  let xMin = Number.isFinite(bounds.xMin) ? bounds.xMin : -10;
  let xMax = Number.isFinite(bounds.xMax) ? bounds.xMax : 10;
  let yMin = Number.isFinite(bounds.yMin) ? bounds.yMin : -10;
  let yMax = Number.isFinite(bounds.yMax) ? bounds.yMax : 10;
  if (compareOutput) {
    const cb = compareOutput.bounds;
    if (Number.isFinite(cb.xMin)) xMin = Math.min(xMin, cb.xMin);
    if (Number.isFinite(cb.xMax)) xMax = Math.max(xMax, cb.xMax);
    if (Number.isFinite(cb.yMin)) yMin = Math.min(yMin, cb.yMin);
    if (Number.isFinite(cb.yMax)) yMax = Math.max(yMax, cb.yMax);
  }
  if (xMax <= xMin) {
    xMin -= 1;
    xMax += 1;
  }
  if (yMax <= yMin) {
    yMin -= 1;
    yMax += 1;
  }

  if (forceEqualAspect) {
    const cx = (xMin + xMax) / 2;
    const cy = (yMin + yMax) / 2;
    const rx = (xMax - xMin) / 2;
    const ry = (yMax - yMin) / 2;
    const aspect = innerW / innerH;
    const halfY = Math.max(ry, rx / aspect);
    const halfX = halfY * aspect;
    xMin = cx - halfX;
    xMax = cx + halfX;
    yMin = cy - halfY;
    yMax = cy + halfY;
  }

  const toPx = (x: number) => {
    const safe = Number.isFinite(x) ? x : (xMin + xMax) / 2;
    const val = PAD.left + ((safe - xMin) / Math.max(1e-9, xMax - xMin)) * innerW;
    return Number.isFinite(val) ? val : PAD.left + innerW / 2;
  };
  const toPy = (y: number) => {
    const safe = Number.isFinite(y) ? y : (yMin + yMax) / 2;
    const val = PAD.top + innerH - ((safe - yMin) / Math.max(1e-9, yMax - yMin)) * innerH;
    return Number.isFinite(val) ? val : PAD.top + innerH / 2;
  };

  const xTicks = niceTicks(xMin, xMax, 6);
  const yTicks = niceTicks(yMin, yMax, 5);

  // Specialized full-canvas scientific diagrams for Wave, Optics, Circuit, Thermo, Field
  if (visualMode === 'wave') {
    const A = Number(meta?.A ?? 0.8);
    const lam = Math.max(0.2, Number(meta?.lam ?? 4));
    const f = Number(meta?.f ?? 1.5);
    const standing = meta?.mode === 'standing';
    const showTypes = meta?.mode === 'types';
    const k = (2 * Math.PI) / lam;
    const w = 2 * Math.PI * f;
    const t = s.t;
    const pts: string[] = [];
    const dots: { x: number; y: number; vy: number }[] = [];
    for (let i = 0; i <= 140; i++) {
      const wx = (i / 140) * 16;
      const wy = standing
        ? A * Math.sin(k * wx) * Math.cos(w * t)
        : A * Math.cos(k * wx - w * t);
      const vy = standing
        ? -A * w * Math.sin(k * wx) * Math.sin(w * t)
        : A * w * Math.sin(k * wx - w * t);
      const px = toPx(wx);
      const py = showTypes ? toPy(wy * 0.45 + (yMax - yMin) * 0.16) : toPy(wy);
      pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
      if (i % 10 === 0) dots.push({ x: px, y: py, vy });
    }
    const ptsB: string[] = [];
    if (compareOutput && sB) {
      const aB = Number(compareOutput.meta?.A ?? 0.8);
      const lamB = Math.max(0.2, Number(compareOutput.meta?.lam ?? 4));
      const fB = Number(compareOutput.meta?.f ?? 1.5);
      const standingB = compareOutput.meta?.mode === 'standing';
      const kB = (2 * Math.PI) / lamB;
      const wB = 2 * Math.PI * fB;
      for (let i = 0; i <= 140; i++) {
        const wx = (i / 140) * 16;
        const wy = standingB
          ? aB * Math.sin(kB * wx) * Math.cos(wB * sB.t)
          : aB * Math.cos(kB * wx - wB * sB.t);
        const px = toPx(wx);
        const py = showTypes ? toPy(wy * 0.45 + (yMax - yMin) * 0.16) : toPy(wy);
        ptsB.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
      }
    }
    const baseLongY = toPy(-(yMax - yMin) * 0.24);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full select-none">
        <defs>
          <marker id="wave-vec-v" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#1D4ED8" />
          </marker>
          <marker id="wave-vec-c" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#0E7E66" />
          </marker>
        </defs>
        {showGrid && (
          <g>
            {xTicks.map((tVal) => (
              <line key={`wx-${tVal}`} x1={toPx(tVal)} y1={PAD.top} x2={toPx(tVal)} y2={H - PAD.bottom} stroke="#E4E7EC" strokeWidth="0.8" />
            ))}
            {yTicks.map((tVal) => (
              <line key={`wy-${tVal}`} x1={PAD.left} y1={toPy(tVal)} x2={W - PAD.right} y2={toPy(tVal)} stroke="#E4E7EC" strokeWidth="0.8" />
            ))}
          </g>
        )}
        <line x1={PAD.left} y1={showTypes ? toPy((yMax - yMin) * 0.16) : toPy(0)} x2={W - PAD.right} y2={showTypes ? toPy((yMax - yMin) * 0.16) : toPy(0)} stroke="#94A3B8" strokeWidth="1.2" />
        <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={H - PAD.bottom} stroke="#94A3B8" strokeWidth="1.2" />
        {ptsB.length > 0 && (
          <path d={ptsB.join(' ')} fill="none" stroke="#0E7E66" strokeWidth="2.1" strokeDasharray="6 4" opacity="0.9" />
        )}
        <path d={pts.join(' ')} fill="none" stroke="#1D4ED8" strokeWidth="2.4" />
        {ptsB.length > 0 && (
          <text x={PAD.left + 10} y={PAD.top + 16} fontSize="10.5" fill="#0F172A" fontFamily="JetBrains Mono, monospace">
            A: solid (#1D4ED8) · B: dashed (#0E7E66)
          </text>
        )}
        {dots.map((d, i) => {
          const arrowDy = showVectors ? Math.max(-28, Math.min(28, -d.vy * 4)) : 0;
          return (
            <g key={i}>
              {showVectors && Math.abs(arrowDy) > 3 && (
                <line
                  x1={d.x}
                  y1={d.y}
                  x2={d.x}
                  y2={d.y + arrowDy}
                  stroke="#1D4ED8"
                  strokeWidth="1.5"
                  strokeDasharray={showComponents ? '3 2' : undefined}
                  markerEnd="url(#wave-vec-v)"
                />
              )}
              <circle cx={d.x} cy={d.y} r="3.2" fill="#0F172A" />
            </g>
          );
        })}
        {showTypes && (
          <g>
            <line x1={PAD.left} y1={baseLongY} x2={W - PAD.right} y2={baseLongY} stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3 3" />
            <text x={PAD.left + 8} y={PAD.top + 16} fontSize="10.5" fill="#1D4ED8" fontFamily="JetBrains Mono, monospace">
              Sóng ngang: u ⊥ v
            </text>
            <text x={PAD.left + 8} y={baseLongY - 18} fontSize="10.5" fill="#B45309" fontFamily="JetBrains Mono, monospace">
              Sóng dọc: u ∥ v (nén / giãn)
            </text>
            {Array.from({ length: 34 }, (_, i) => {
              const x0 = (i / 33) * 16;
              const disp = 0.45 * A * Math.cos(k * x0 - w * t);
              const px = toPx(Math.max(0, Math.min(16, x0 + disp)));
              return <circle key={`lg-${i}`} cx={px} cy={baseLongY} r="3.6" fill="#B45309" opacity="0.88" />;
            })}
          </g>
        )}
        {!standing && showVectors && (
          <g>
            <line x1={W - 165} y1={PAD.top + 18} x2={W - 95} y2={PAD.top + 18} stroke="#0E7E66" strokeWidth="2.2" markerEnd="url(#wave-vec-c)" />
            <text x={W - 88} y={PAD.top + 22} fontSize="11" fill="#0E7E66" fontFamily="Fraunces, serif" fontStyle="italic">
              v = λf
            </text>
          </g>
        )}
        {xTicks.map((v) => (
          <text key={`xl-${v}`} x={toPx(v)} y={H - PAD.bottom + 18} textAnchor="middle" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
            {v.toFixed(1)}
          </text>
        ))}
        {yTicks.map((v) => (
          <text key={`yl-${v}`} x={PAD.left - 8} y={toPy(v) + 3} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
            {v.toFixed(1)}
          </text>
        ))}
        <text x={W - PAD.right} y={H - 10} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
          x (m) · t = {t.toFixed(2)} s
        </text>
      </svg>
    );
  }

  if (visualMode === 'optics_refraction') {
    const th1Raw = Number(meta?.th1 ?? 40);
    const th2Raw = Number(meta?.th2 ?? 25);
    const th1 = Number.isFinite(th1Raw) ? th1Raw : 40;
    const th2 = Number.isFinite(th2Raw) ? th2Raw : 25;
    const tir = Boolean(meta?.tir);
    const cx = W / 2;
    const cy = H / 2;
    const Lray = 150;
    const r1 = (th1 * Math.PI) / 180;
    const r2 = (th2 * Math.PI) / 180;
    const ix = cx - Lray * Math.sin(r1);
    const iy = cy - Lray * Math.cos(r1);
    const rx = cx + Lray * Math.sin(r1);
    const ry = cy - Lray * Math.cos(r1);
    const tx = cx + Lray * Math.sin(r2);
    const ty = cy + Lray * Math.cos(r2);

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full select-none">
        <defs>
          <marker id="ray-inc" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#DC2626" />
          </marker>
          <marker id="ray-ref" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#B45309" />
          </marker>
          <marker id="ray-trans" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#1D4ED8" />
          </marker>
        </defs>
        <rect x={PAD.left} y={cy} width={innerW} height={H - PAD.bottom - cy} fill="rgba(29,78,216,0.06)" />
        <line x1={PAD.left} y1={cy} x2={W - PAD.right} y2={cy} stroke="#475569" strokeWidth="1.5" />
        <line x1={cx} y1={PAD.top} x2={cx} y2={H - PAD.bottom} stroke="#94A3B8" strokeWidth="1" strokeDasharray="4 4" />
        <line x1={ix} y1={iy} x2={cx} y2={cy} stroke="#DC2626" strokeWidth="2.4" markerEnd={showVectors ? 'url(#ray-inc)' : undefined} />
        <line x1={cx} y1={cy} x2={rx} y2={ry} stroke="#B45309" strokeWidth={tir ? 2.4 : 1.4} strokeDasharray={tir ? undefined : '4 3'} markerEnd={showVectors ? 'url(#ray-ref)' : undefined} />
        {!tir && <line x1={cx} y1={cy} x2={tx} y2={ty} stroke="#1D4ED8" strokeWidth="2.4" markerEnd={showVectors ? 'url(#ray-trans)' : undefined} />}
        <text x={PAD.left + 12} y={cy - 12} fontSize="11" fill="#475569" fontFamily="JetBrains Mono, monospace">
          n₁ = {Number(meta?.n1 ?? 1).toFixed(2)} · θ₁ = {th1.toFixed(1)}°
        </text>
        <text x={PAD.left + 12} y={cy + 22} fontSize="11" fill="#1D4ED8" fontFamily="JetBrains Mono, monospace">
          n₂ = {Number(meta?.n2 ?? 1.5).toFixed(2)} · {tir ? 'TIR (Phản xạ toàn phần)' : `θ₂ = ${th2.toFixed(1)}°`}
        </text>
        <text x={cx + 8} y={PAD.top + 14} fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
          N (pháp tuyến)
        </text>
      </svg>
    );
  }

  if (visualMode === 'optics_lens') {
    const fRaw = Number(meta?.f ?? 20);
    const dObjRaw = Number(meta?.do ?? 35);
    const dImgRaw = Number(meta?.di ?? 46);
    const hoRaw = Number(meta?.ho ?? 6);
    const hiRaw = Number(meta?.hi ?? -8);
    const f = Number.isFinite(fRaw) ? fRaw : 20;
    const dObj = Number.isFinite(dObjRaw) ? dObjRaw : 35;
    const dImg = Number.isFinite(dImgRaw) ? dImgRaw : 95;
    const ho = Number.isFinite(hoRaw) ? hoRaw : 6;
    const hi = Number.isFinite(hiRaw) ? hiRaw : -18;
    const div = Boolean(meta?.diverging);
    const cx = W / 2;
    const cy = H / 2;
    const scaleX = 3.2;
    const scaleY = 7.5;
    const ox = cx - Math.max(-95, Math.min(95, dObj)) * scaleX;
    const oyTop = cy - Math.max(-18, Math.min(18, ho)) * scaleY;
    const clampedDi = Math.max(-95, Math.min(95, dImg));
    const ix = cx + clampedDi * scaleX;
    const iyTop = cy - Math.max(-18, Math.min(18, hi)) * scaleY;
    const fPx = Math.min(240, Math.abs(f) * scaleX);

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full select-none">
        <defs>
          <marker id="lens-ray-b" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#1D4ED8" />
          </marker>
          <marker id="lens-ray-r" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#DC2626" />
          </marker>
        </defs>
        <line x1={PAD.left} y1={cy} x2={W - PAD.right} y2={cy} stroke="#94A3B8" strokeWidth="1.2" />
        {/* Lens */}
        <line x1={cx} y1={45} x2={cx} y2={H - 45} stroke="#0E7E66" strokeWidth="2.6" />
        <text x={cx + 8} y={56} fontSize="11" fill="#0E7E66" fontFamily="JetBrains Mono, monospace">
          {div ? 'f < 0' : 'f > 0'}
        </text>
        {/* Focal points */}
        <circle cx={cx - fPx} cy={cy} r="3.5" fill="#B45309" />
        <text x={cx - fPx} y={cy + 16} textAnchor="middle" fontSize="10" fill="#B45309" fontFamily="JetBrains Mono, monospace">F</text>
        <circle cx={cx + fPx} cy={cy} r="3.5" fill="#B45309" />
        <text x={cx + fPx} y={cy + 16} textAnchor="middle" fontSize="10" fill="#B45309" fontFamily="JetBrains Mono, monospace">F&apos;</text>
        {/* Object */}
        <line x1={ox} y1={cy} x2={ox} y2={oyTop} stroke="#151A24" strokeWidth="3" />
        <circle cx={ox} cy={oyTop} r="4" fill="#151A24" />
        <text x={ox - 6} y={oyTop - 8} textAnchor="end" fontSize="10.5" fill="#151A24" fontFamily="JetBrains Mono, monospace">AB</text>
        {/* Principal rays */}
        <line x1={ox} y1={oyTop} x2={cx} y2={oyTop} stroke="#1D4ED8" strokeWidth="1.6" markerEnd={showVectors ? 'url(#lens-ray-b)' : undefined} />
        <line x1={cx} y1={oyTop} x2={ix} y2={iyTop} stroke="#1D4ED8" strokeWidth="1.6" strokeDasharray={dImg < 0 ? '4 3' : undefined} markerEnd={showVectors ? 'url(#lens-ray-b)' : undefined} />
        <line x1={ox} y1={oyTop} x2={ix} y2={iyTop} stroke="#DC2626" strokeWidth="1.6" strokeDasharray={dImg < 0 ? '4 3' : undefined} markerEnd={showVectors ? 'url(#lens-ray-r)' : undefined} />
        {/* Image */}
        <line x1={ix} y1={cy} x2={ix} y2={iyTop} stroke="#B45309" strokeWidth="2.8" strokeDasharray={dImg < 0 ? '4 3' : undefined} />
        <circle cx={ix} cy={iyTop} r="4" fill="#B45309" />
        <text x={ix + 6} y={iyTop + (hi >= 0 ? -8 : 14)} fontSize="10.5" fill="#B45309" fontFamily="JetBrains Mono, monospace">A&apos;B&apos;</text>
      </svg>
    );
  }

  if (visualMode === 'optics_interference') {
    const color = String(meta?.color ?? '#16A34A');
    const iMm = Number(meta?.iMm ?? 1);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full select-none">
        {/* Double slit screen visualization */}
        <rect x={PAD.left} y={PAD.top} width={innerW} height={150} rx="10" fill="#0F172A" />
        {Array.from({ length: 120 }, (_, i) => {
          const frac = i / 120;
          const xPos = -4 * iMm + 8 * iMm * frac;
          const intensity = Math.pow(Math.cos((Math.PI * xPos) / iMm), 2);
          return (
            <rect
              key={i}
              x={PAD.left + frac * innerW}
              y={PAD.top + 14}
              width={innerW / 118}
              height={122}
              fill={color}
              opacity={intensity * 0.92}
            />
          );
        })}
        {/* Intensity plot below */}
        <line x1={PAD.left} y1={H - 46} x2={W - PAD.right} y2={H - 46} stroke="#94A3B8" strokeWidth="1.2" />
        <path
          d={samples
            .map((pt, idx) => {
              const px = PAD.left + (idx / Math.max(1, samples.length - 1)) * innerW;
              const py = H - 46 - pt.y * 165;
              return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke={color}
          strokeWidth="2.2"
        />
        <text x={PAD.left} y={H - 18} fontSize="11" fill="#64748B" fontFamily="JetBrains Mono, monospace">
          I(x) = I₀·cos²(πx/i) · i = {iMm.toFixed(2)} mm
        </text>
      </svg>
    );
  }

  if (visualMode === 'circuit') {
    const rawR = Number(meta?.R ?? 50);
    const rawXL = Number(meta?.XL ?? 47);
    const rawXC = Number(meta?.XC ?? 79);
    const rawZ = Number(meta?.Z ?? 60);
    const R = Number.isFinite(rawR) ? rawR : 50;
    const XL = Number.isFinite(rawXL) ? rawXL : 47;
    const XC = Number.isFinite(rawXC) ? rawXC : 79;
    const Z = Number.isFinite(rawZ) ? rawZ : 60;
    const scale = 110 / Math.max(R, XL, XC, Z, 1);
    const cx = 190;
    const cy = H / 2;
    const zEndX = cx + R * scale;
    const zEndY = cy - (XL - XC) * scale;
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full select-none">
        <defs>
          <marker id="phasor-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#0E7E66" />
          </marker>
          <marker id="phasor-xl" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#1D4ED8" />
          </marker>
          <marker id="phasor-xc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#B45309" />
          </marker>
          <marker id="phasor-z" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#DC2626" />
          </marker>
        </defs>
        {/* Impedance phasor diagram on left */}
        <line x1={50} y1={cy} x2={330} y2={cy} stroke="#CBD5E1" strokeWidth="1" />
        <line x1={cx} y1={50} x2={cx} y2={H - 50} stroke="#CBD5E1" strokeWidth="1" />
        {showComponents && (
          <>
            <line x1={zEndX} y1={cy} x2={zEndX} y2={zEndY} stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="4 3" />
            <line x1={cx} y1={zEndY} x2={zEndX} y2={zEndY} stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="4 3" />
          </>
        )}
        <line x1={cx} y1={cy} x2={zEndX} y2={cy} stroke="#0E7E66" strokeWidth="2.5" markerEnd={showVectors ? 'url(#phasor-r)' : undefined} />
        <text x={zEndX + 6} y={cy + 4} fontSize="11" fill="#0E7E66" fontFamily="JetBrains Mono, monospace">R</text>
        <line x1={cx} y1={cy} x2={cx} y2={cy - XL * scale} stroke="#1D4ED8" strokeWidth="2.2" markerEnd={showVectors ? 'url(#phasor-xl)' : undefined} />
        <text x={cx + 6} y={cy - XL * scale} fontSize="11" fill="#1D4ED8" fontFamily="JetBrains Mono, monospace">X_L</text>
        <line x1={cx} y1={cy} x2={cx} y2={cy + XC * scale} stroke="#B45309" strokeWidth="2.2" markerEnd={showVectors ? 'url(#phasor-xc)' : undefined} />
        <text x={cx + 6} y={cy + XC * scale} fontSize="11" fill="#B45309" fontFamily="JetBrains Mono, monospace">X_C</text>
        <line x1={cx} y1={cy} x2={zEndX} y2={zEndY} stroke="#DC2626" strokeWidth="2.6" markerEnd={showVectors ? 'url(#phasor-z)' : undefined} />
        <text x={zEndX + 6} y={zEndY} fontSize="11" fill="#DC2626" fontFamily="JetBrains Mono, monospace">Z = {Z.toFixed(1)}Ω</text>

        {/* Oscilloscope waveform on right */}
        <rect x={355} y={60} width={295} height={310} rx="12" fill="#FFFFFF" stroke="#E2E8F0" />
        <line x1={370} y1={cy} x2={635} y2={cy} stroke="#CBD5E1" strokeWidth="1" />
        <text x={372} y={80} fontSize="10" fill="#DC2626" fontFamily="JetBrains Mono, monospace">— u(t) / V</text>
        <text x={455} y={80} fontSize="10" fill="#1D4ED8" fontFamily="JetBrains Mono, monospace">— i(t) / Q</text>
        <path
          d={samples
            .map((pt, idx) => {
              const px = 370 + (idx / Math.max(1, samples.length - 1)) * 265;
              const py = cy - Math.max(-120, Math.min(120, (pt.y / 110) * 110));
              return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="#DC2626"
          strokeWidth="2"
        />
        <path
          d={samples
            .map((pt, idx) => {
              const px = 370 + (idx / Math.max(1, samples.length - 1)) * 265;
              const py = cy - Math.max(-120, Math.min(120, ((pt.y2 ?? 0) / 110) * 110));
              return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="#1D4ED8"
          strokeWidth="2"
        />
        <circle cx={370 + (sampleIdx / Math.max(1, samples.length - 1)) * 265} cy={cy - Math.max(-120, Math.min(120, (s.y / 110) * 110))} r="4.5" fill="#DC2626" />
      </svg>
    );
  }

  if (visualMode === 'thermo') {
    const rawV = Number(s.extra?.V ?? 15);
    const rawP = Number(s.extra?.P ?? 150);
    const V = Number.isFinite(rawV) ? rawV : 15;
    const P = Number.isFinite(rawP) ? rawP : 150;
    const pistonX = 110 + Math.max(0, Math.min(200, (V / 60) * 200));
    const forceLen = Math.max(18, Math.min(72, P * 0.25));
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full select-none">
        <defs>
          <marker id="thermo-f" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L10 5 L0 10 z" fill="#B45309" />
          </marker>
        </defs>
        {/* Cylinder + Piston */}
        <rect x={70} y={130} width={270} height={150} fill="rgba(29,78,216,0.06)" stroke="#334155" strokeWidth="2.5" />
        <rect x={pistonX} y={132} width={16} height={146} fill="#334155" />
        <line x1={pistonX + 16} y1={205} x2={360} y2={205} stroke="#334155" strokeWidth="5" />
        {showVectors && (
          <g>
            <line
              x1={pistonX}
              y1={170}
              x2={pistonX + forceLen}
              y2={170}
              stroke="#B45309"
              strokeWidth="2.2"
              markerEnd="url(#thermo-f)"
            />
            <text x={pistonX + forceLen + 6} y={174} fontSize="11" fill="#B45309" fontFamily="Fraunces, serif" fontStyle="italic">
              F_p = P·S
            </text>
          </g>
        )}
        <text x={85} y={115} fontSize="11" fill="#475569" fontFamily="JetBrains Mono, monospace">
          V = {V.toFixed(1)} L · P = {P.toFixed(1)} kPa
        </text>
        {/* P-V curve on right */}
        <rect x={380} y={60} width={270} height={290} rx="12" fill="#FFFFFF" stroke="#E2E8F0" />
        <path
          d={samples
            .map((pt, idx) => {
              const px = 405 + ((pt.x - xMin) / Math.max(1e-6, xMax - xMin)) * 225;
              const py = 320 - ((pt.y - yMin) / Math.max(1e-6, yMax - yMin)) * 230;
              return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="#DC2626"
          strokeWidth="2.2"
        />
        <circle
          cx={405 + ((s.x - xMin) / Math.max(1e-6, xMax - xMin)) * 225}
          cy={320 - ((s.y - yMin) / Math.max(1e-6, yMax - yMin)) * 230}
          r="5"
          fill="#0F172A"
        />
      </svg>
    );
  }

  // Standard 2D Cartesian coordinate plane (handles projectile, 1D, circular, incline, spring, pendulum, double_pendulum, orbit, collision, field)
  const pathAll = samples
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toPx(pt.x).toFixed(1)} ${toPy(pt.y).toFixed(1)}`)
    .join(' ');
  const pathSwept = samples
    .slice(0, sampleIdx + 1)
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toPx(pt.x).toFixed(1)} ${toPy(pt.y).toFixed(1)}`)
    .join(' ');

  const idxB = sB ? Math.min(compareSampleIdx ?? sampleIdx, samplesB.length - 1) : 0;
  const pathAllB =
    samplesB.length > 0
      ? samplesB.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toPx(pt.x).toFixed(1)} ${toPy(pt.y).toFixed(1)}`).join(' ')
      : '';
  const pathSweptB =
    samplesB.length > 0
      ? samplesB
          .slice(0, idxB + 1)
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toPx(pt.x).toFixed(1)} ${toPy(pt.y).toFixed(1)}`)
          .join(' ')
      : '';

  const vectors: VectorArrow[] = showVectors
    ? output.vectorsAt(sampleIdx, params).filter((v) => showComponents || !v.isComponent)
    : [];
  const pxSpan = xMax - xMin;
  const pySpan = yMax - yMin;
  const vecScaleX = innerW / Math.max(1e-6, pxSpan);
  const vecScaleY = innerH / Math.max(1e-6, pySpan);
  const commonScale = Math.min(vecScaleX, vecScaleY) * 0.72;
  const baseVecScale = Number.isFinite(commonScale) ? Math.min(22, Math.max(4, commonScale * 0.45)) : 8;
  const maxRawPx = vectors.reduce((mx, v) => {
    const len = Math.hypot(v.dx, v.dy) * baseVecScale;
    return Number.isFinite(len) ? Math.max(mx, len) : mx;
  }, 0);
  const vecScale = maxRawPx > 140 ? baseVecScale * (140 / maxRawPx) : baseVecScale;

  const curPx = toPx(s.x);
  const curPy = toPy(s.y);
  const curPxB = sB ? toPx(sB.x) : 0;
  const curPyB = sB ? toPy(sB.y) : 0;

  // Spring coil generator for visualMode === 'spring'
  const renderSpring = () => {
    const wallX = toPx(xMin * 0.88);
    const blockX = curPx;
    const cy = toPy(0);
    const coils = 12;
    const pts: string[] = [`M ${wallX} ${cy}`];
    for (let i = 1; i < coils; i++) {
      const frac = i / coils;
      const sx = wallX + (blockX - wallX) * frac;
      const sy = cy + (i % 2 === 0 ? -12 : 12);
      pts.push(`L ${sx.toFixed(1)} ${sy.toFixed(1)}`);
    }
    pts.push(`L ${blockX.toFixed(1)} ${cy}`);
    return (
      <g>
        <line x1={wallX} y1={cy - 34} x2={wallX} y2={cy + 34} stroke="#334155" strokeWidth="3" />
        <path d={pts.join(' ')} fill="none" stroke="#475569" strokeWidth="1.8" />
      </g>
    );
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full select-none">
      <defs>
        <marker id="vec-velocity" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="#1D4ED8" />
        </marker>
        <marker id="vec-accel" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="#DC2626" />
        </marker>
        <marker id="vec-force" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="#B45309" />
        </marker>
        <marker id="vec-normal" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="#0E7E66" />
        </marker>
      </defs>

      {/* Grid lines */}
      {showGrid && (
        <g>
          {xTicks.map((v) => (
            <line key={`gx-${v}`} x1={toPx(v)} y1={PAD.top} x2={toPx(v)} y2={H - PAD.bottom} stroke="#E4E7EC" strokeWidth="0.75" />
          ))}
          {yTicks.map((v) => (
            <line key={`gy-${v}`} x1={PAD.left} y1={toPy(v)} x2={W - PAD.right} y2={toPy(v)} stroke="#E4E7EC" strokeWidth="0.75" />
          ))}
        </g>
      )}

      {/* Zero axes if inside bounds */}
      {yMin <= 0 && yMax >= 0 && (
        <line x1={PAD.left} y1={toPy(0)} x2={W - PAD.right} y2={toPy(0)} stroke="#94A3B8" strokeWidth="1.2" />
      )}
      {xMin <= 0 && xMax >= 0 && (
        <line x1={toPx(0)} y1={PAD.top} x2={toPx(0)} y2={H - PAD.bottom} stroke="#94A3B8" strokeWidth="1.2" />
      )}

      {/* Frame border */}
      <rect x={PAD.left} y={PAD.top} width={innerW} height={innerH} fill="none" stroke="#CBD5E1" strokeWidth="1" />

      {/* Circular reference ring */}
      {visualMode === 'circular' && (
        <circle
          cx={toPx(0)}
          cy={toPy(0)}
          r={Math.abs(toPx(Math.hypot(samples[0]?.x ?? 1, samples[0]?.y ?? 0)) - toPx(0))}
          fill="none"
          stroke="#CBD5E1"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
      )}

      {/* Orbit central planet (hidden for free 3-body ZMF systems) */}
      {visualMode === 'orbit' && !meta?.hideCentralBody && (
        <circle cx={toPx(0)} cy={toPy(0)} r="14" fill="#1D4ED8" opacity="0.85" />
      )}

      {/* Optional cylindrical flow obstacle around origin */}
      {meta?.obstacleRadius !== undefined && Number(meta.obstacleRadius) > 0 && (
        <circle
          cx={toPx(0)}
          cy={toPy(0)}
          r={Math.max(8, Math.abs(toPx(Number(meta.obstacleRadius)) - toPx(0)))}
          fill="rgba(51, 65, 85, 0.16)"
          stroke="#334155"
          strokeWidth="2"
        />
      )}

      {/* Incline ramp wedge */}
      {visualMode === 'incline' && (() => {
        const L = Number(meta?.L ?? 12);
        const aRad = (Number(meta?.angle ?? meta?.alpha ?? 30) * Math.PI) / 180;
        const xEnd = L * Math.cos(aRad);
        const yTop = L * Math.sin(aRad);
        return (
          <polygon
            points={`${toPx(0)},${toPy(0)} ${toPx(xEnd)},${toPy(0)} ${toPx(0)},${toPy(yTop)}`}
            fill="rgba(148,163,184,0.16)"
            stroke="#64748B"
            strokeWidth="1.5"
          />
        );
      })()}

      {/* Spring coils */}
      {visualMode === 'spring' && renderSpring()}

      {/* Scenario B dashed comparison trail */}
      {compareOutput && showTrail && visualMode !== 'pendulum' && visualMode !== 'double_pendulum' && pathAllB && (
        <>
          <path d={pathAllB} fill="none" stroke="#0E7E66" strokeWidth="1.3" opacity="0.32" strokeDasharray="3 4" />
          <path d={pathSweptB} fill="none" stroke="#0E7E66" strokeWidth="2.0" strokeDasharray="6 4" opacity="0.92" />
        </>
      )}

      {/* Trajectory trail (Scenario A solid + secondary/tertiary body trails for orbit) */}
      {showTrail && visualMode !== 'pendulum' && visualMode !== 'double_pendulum' && (
        <>
          <path d={pathAll} fill="none" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 5" />
          <path d={pathSwept} fill="none" stroke={accent} strokeWidth="2.1" opacity="0.85" />
          {visualMode === 'orbit' && s.x2 !== undefined && s.y2 !== undefined && (
            <path
              d={samples
                .slice(0, sampleIdx + 1)
                .filter((pt) => pt.x2 !== undefined && pt.y2 !== undefined)
                .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toPx(pt.x2 ?? 0).toFixed(1)} ${toPy(pt.y2 ?? 0).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#B45309"
              strokeWidth="1.6"
              opacity="0.75"
            />
          )}
          {visualMode === 'orbit' && s.x3 !== undefined && s.y3 !== undefined && (
            <path
              d={samples
                .slice(0, sampleIdx + 1)
                .filter((pt) => pt.x3 !== undefined && pt.y3 !== undefined)
                .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toPx(pt.x3 ?? 0).toFixed(1)} ${toPy(pt.y3 ?? 0).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#0E7E66"
              strokeWidth="1.6"
              opacity="0.75"
            />
          )}
        </>
      )}

      {/* Pendulum rod */}
      {visualMode === 'pendulum' && (
        <g>
          <line x1={toPx(0) - 24} y1={toPy(0)} x2={toPx(0) + 24} y2={toPy(0)} stroke="#334155" strokeWidth="3" />
          {showTrail && <path d={pathSwept} fill="none" stroke="#CBD5E1" strokeWidth="1.4" strokeDasharray="3 4" />}
          {compareOutput && sB && (
            <line x1={toPx(0)} y1={toPy(0)} x2={curPxB} y2={curPyB} stroke="#0E7E66" strokeWidth="1.8" strokeDasharray="5 4" opacity="0.85" />
          )}
          <line x1={toPx(0)} y1={toPy(0)} x2={curPx} y2={curPy} stroke="#334155" strokeWidth="2" />
        </g>
      )}

      {/* Double pendulum rods + trail */}
      {visualMode === 'double_pendulum' && (
        <g>
          <line x1={toPx(0) - 24} y1={toPy(0)} x2={toPx(0) + 24} y2={toPy(0)} stroke="#334155" strokeWidth="3" />
          {showTrail && (
            <path
              d={samples
                .slice(0, sampleIdx + 1)
                .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toPx(pt.x2 ?? 0).toFixed(1)} ${toPy(pt.y2 ?? 0).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#B45309"
              strokeWidth="1.4"
              opacity="0.65"
            />
          )}
          <line x1={toPx(0)} y1={toPy(0)} x2={curPx} y2={curPy} stroke="#334155" strokeWidth="2" />
          <line x1={curPx} y1={curPy} x2={toPx(s.x2 ?? 0)} y2={toPy(s.y2 ?? 0)} stroke="#334155" strokeWidth="2" />
        </g>
      )}

      {/* Field charges */}
      {visualMode === 'field' && (
        <g>
          <circle cx={toPx(-(Number(meta?.r ?? 0.8)) / 2)} cy={toPy(0)} r="11" fill={Number(meta?.q1 ?? 4) >= 0 ? '#DC2626' : '#1D4ED8'} />
          <circle cx={toPx((Number(meta?.r ?? 0.8)) / 2)} cy={toPy(0)} r="11" fill={Number(meta?.q2 ?? -3) >= 0 ? '#DC2626' : '#1D4ED8'} />
        </g>
      )}

      {/* Scenario B ghost body marker */}
      {compareOutput && sB && visualMode !== 'field' && (
        <g>
          {visualMode === 'kinematics1d' || visualMode === 'spring' || visualMode === 'collision' ? (
            <rect
              x={curPxB - 12}
              y={curPyB - 12}
              width="24"
              height="24"
              rx="5"
              fill="rgba(14,126,102,0.16)"
              stroke="#0E7E66"
              strokeWidth="2"
              strokeDasharray="4 2"
            />
          ) : (
            <circle
              cx={curPxB}
              cy={curPyB}
              r="7.5"
              fill="rgba(14,126,102,0.16)"
              stroke="#0E7E66"
              strokeWidth="2"
              strokeDasharray="3 2"
            />
          )}
          <text
            x={curPxB + 11}
            y={curPyB - 9}
            fontSize="10"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            fill="#0E7E66"
          >
            B
          </text>
        </g>
      )}

      {/* Moving bodies (Scenario A solid) */}
      {visualMode !== 'field' && (
        <>
          {visualMode === 'kinematics1d' || visualMode === 'spring' || visualMode === 'collision' ? (
            <rect x={curPx - 12} y={curPy - 12} width="24" height="24" rx="5" fill="#0F172A" />
          ) : (
            <circle cx={curPx} cy={curPy} r="7" fill="#0F172A" />
          )}
          {compareOutput && (
            <text
              x={curPx - 14}
              y={curPy - 9}
              fontSize="10"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              fill="#0F172A"
            >
              A
            </text>
          )}

          {s.x2 !== undefined && s.y2 !== undefined && Number.isFinite(s.x2) && Number.isFinite(s.y2) && (
            visualMode === 'collision' ? (
              <rect x={toPx(s.x2) - 12} y={toPy(s.y2) - 12} width="24" height="24" rx="5" fill="#DC2626" />
            ) : (
              <circle cx={toPx(s.x2)} cy={toPy(s.y2)} r="6.5" fill="#B45309" />
            )
          )}

          {s.x3 !== undefined && s.y3 !== undefined && Number.isFinite(s.x3) && Number.isFinite(s.y3) && (
            <circle cx={toPx(s.x3)} cy={toPy(s.y3)} r="6" fill="#0E7E66" />
          )}
        </>
      )}

      {/* Vectors (primary solid, component projections dashed) */}
      {vectors.map((v, i) => {
        if (
          !Number.isFinite(v.originX) ||
          !Number.isFinite(v.originY) ||
          !Number.isFinite(v.dx) ||
          !Number.isFinite(v.dy)
        ) {
          return null;
        }
        const ox = toPx(v.originX);
        const oy = toPy(v.originY);
        const tx = ox + v.dx * vecScale;
        const ty = oy - v.dy * vecScale;
        if (!Number.isFinite(ox) || !Number.isFinite(oy) || !Number.isFinite(tx) || !Number.isFinite(ty)) {
          return null;
        }
        if (Math.hypot(tx - ox, ty - oy) < 3) return null;
        return (
          <g key={`${v.label}-${i}`} opacity={v.isComponent ? 0.85 : 1}>
            <line
              x1={ox}
              y1={oy}
              x2={tx}
              y2={ty}
              stroke={v.color}
              strokeWidth={v.isComponent ? '1.6' : '2.1'}
              strokeDasharray={v.isComponent ? '4 3' : undefined}
              markerEnd={`url(#vec-${v.kind})`}
            />
            <text
              x={tx + 6}
              y={ty + 4}
              fontSize={v.isComponent ? '11.5' : '13'}
              fontStyle="italic"
              fontFamily="Fraunces, serif"
              fill={v.color}
            >
              {v.label}
            </text>
          </g>
        );
      })}

      {/* Axis tick labels */}
      {xTicks.map((v) => (
        <text
          key={`xt-${v}`}
          x={toPx(v)}
          y={H - PAD.bottom + 18}
          textAnchor="middle"
          fontSize="10"
          fill="#64748B"
          fontFamily="JetBrains Mono, monospace"
        >
          {Math.abs(v) < 1e-6 ? '0' : Number(v.toFixed(1))}
        </text>
      ))}
      {yTicks.map((v) => (
        <text
          key={`yt-${v}`}
          x={PAD.left - 8}
          y={toPy(v) + 3}
          textAnchor="end"
          fontSize="10"
          fill="#64748B"
          fontFamily="JetBrains Mono, monospace"
        >
          {Math.abs(v) < 1e-6 ? '0' : Number(v.toFixed(1))}
        </text>
      ))}

      <text x={W - PAD.right} y={H - 8} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
        x
      </text>
      <text x={PAD.left - 12} y={PAD.top - 8} textAnchor="end" fontSize="10" fill="#64748B" fontFamily="JetBrains Mono, monospace">
        y
      </text>
    </svg>
  );
}
