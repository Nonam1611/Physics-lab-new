import type { CorrosionModeId, ElectrolysisSystemId, IndustrialSectorId } from './grade12Engines';
import type { Hno3ProductKey } from './grade11Engines';

// =========================================================================
// SYNCHRONIZED DYNAMIC LABORATORY APPARATUS RIGS (SVG 60FPS PARAMETERIZED)
// All animations are cleanly driven by `timeline ∈ [0, 1]` from bottom bar
// =========================================================================

export function TitrationBuretRig({
  timeline,
  isPlaying,
  vBaseAddedMl,
  eqVolMl,
  currentPh,
  indicatorKind,
  onStepMl,
}: {
  timeline: number;
  isPlaying: boolean;
  vBaseAddedMl: number;
  eqVolMl: number;
  currentPh: number;
  indicatorKind: 'phenolphthalein' | 'litmus' | 'methyl_orange';
  onStepMl: (deltaMl: number) => void;
}) {
  // Authentic indicator solution colors
  const solutionColor = (() => {
    if (indicatorKind === 'phenolphthalein') {
      if (currentPh < 8.0) return 'rgba(203, 213, 225, 0.22)';
      if (currentPh < 9.2) return 'rgba(244, 114, 182, 0.55)';
      return 'rgba(219, 39, 119, 0.78)';
    }
    if (indicatorKind === 'litmus') {
      if (currentPh < 6.0) return 'rgba(239, 68, 68, 0.55)';
      if (currentPh <= 8.0) return 'rgba(139, 92, 246, 0.55)';
      return 'rgba(37, 99, 235, 0.68)';
    }
    // methyl orange
    if (currentPh < 3.2) return 'rgba(239, 68, 68, 0.65)';
    if (currentPh < 4.4) return 'rgba(249, 115, 22, 0.65)';
    return 'rgba(250, 204, 21, 0.58)';
  })();

  const liquidHeightPx = 30 + Math.min(28, timeline * 28);
  const buretLiquidTop = 26 + timeline * 84;
  const dropY = 148 + ((timeline * 900) % 42);
  const nearEq = Math.abs(vBaseAddedMl - eqVolMl) <= 1.2;

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3">
      <div className="flex items-center justify-between text-xs font-mono mb-2">
        <span className="text-cyan-300 font-semibold">BURET CHUẨN ĐỘ ĐỘNG</span>
        <span className={`tabular-nums ${nearEq ? 'text-amber-300 font-bold' : 'text-slate-300'}`}>
          V(NaOH) = {vBaseAddedMl.toFixed(1)} mL
        </span>
      </div>

      <svg viewBox="0 0 240 250" className="w-full h-56 mx-auto">
        {/* Stand & Clamp */}
        <rect x="24" y="18" width="6" height="222" fill="#334155" />
        <rect x="14" y="234" width="110" height="7" rx="2" fill="#475569" />
        <rect x="30" y="76" width="76" height="5" fill="#475569" />

        {/* Buret Tube */}
        <rect x="108" y="16" width="22" height="122" rx="3" fill="rgba(15, 23, 42, 0.85)" stroke="#67E8F9" strokeWidth="1.4" />
        {/* Buret liquid level */}
        <rect
          x="110"
          y={buretLiquidTop}
          width="18"
          height={Math.max(4, 136 - buretLiquidTop)}
          fill="rgba(56, 189, 248, 0.35)"
        />
        {/* Graduations */}
        {[30, 50, 70, 90, 110, 130].map((gy, idx) => (
          <line key={idx} x1="122" y1={gy} x2="130" y2={gy} stroke="#94A3B8" strokeWidth="1" />
        ))}
        {/* Stopcock & tip */}
        <rect x="103" y="138" width="32" height="6" rx="2" fill="#22D3EE" />
        <polygon points="115,144 123,144 120,156 118,156" fill="#67E8F9" />

        {/* Falling droplet when playing or scrubbing */}
        {(isPlaying || timeline > 0.01) && timeline < 0.99 && (
          <circle cx="119" cy={dropY} r="3.2" fill="#38BDF8" />
        )}

        {/* Erlenmeyer Flask */}
        <path
          d="M104,174 L104,186 L74,230 L164,230 L134,186 L134,174 Z"
          fill="rgba(15, 23, 42, 0.65)"
          stroke="#94A3B8"
          strokeWidth="1.6"
        />
        {/* Colored solution inside flask */}
        <path
          d={`M${95 - timeline * 10},${230 - liquidHeightPx} L${143 + timeline * 10},${230 - liquidHeightPx} L161,228 L77,228 Z`}
          fill={solutionColor}
        />
        {/* Magnetic Stir Bar */}
        <rect x="111" y="223" width="16" height="3.5" rx="1.5" fill="#E2E8F0" />

        {/* Live Readout Label on Flask */}
        <text x="174" y="198" fill="#E2E8F0" fontSize="11" fontFamily="monospace">
          pH {currentPh.toFixed(2)}
        </text>
        <text x="174" y="214" fill={nearEq ? '#FBBF24' : '#94A3B8'} fontSize="9.5" fontFamily="monospace">
          {nearEq ? 'ĐIỂM TĐ!' : `ĐTD: ${eqVolMl.toFixed(1)}mL`}
        </text>
      </svg>

      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-mono">
        <button
          type="button"
          onClick={() => onStepMl(0.5)}
          className="flex-1 rounded border border-cyan-500/35 bg-[#0A1224] py-1.5 text-cyan-200 hover:border-cyan-400"
        >
          +1 Giọt (0,5 mL)
        </button>
        <button
          type="button"
          onClick={() => onStepMl(2.5)}
          className="flex-1 rounded border border-cyan-500/35 bg-[#0A1224] py-1.5 text-cyan-200 hover:border-cyan-400"
        >
          +2,5 mL
        </button>
      </div>
    </div>
  );
}

export function GalvanicCellDynamicRig({
  timeline,
  isPlaying,
  anodeSymbol,
  cathodeSymbol,
  anodeIon,
  cathodeIon,
  eNernstVolt,
}: {
  timeline: number;
  isPlaying: boolean;
  anodeSymbol: string;
  cathodeSymbol: string;
  anodeIon: string;
  cathodeIon: string;
  eNernstVolt: number;
}) {
  // Anode dissolves up to 35% width, Cathode gains copper/silver deposit up to +7px
  const anodeWear = timeline * 5.5;
  const cathodeDeposit = timeline * 5.5;
  const ePhase = (timeline * 6) % 1;

  return (
    <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
      <svg viewBox="0 0 380 165" className="w-full h-44">
        {/* Left & Right Beakers */}
        <rect x="26" y="62" width="112" height="84" rx="6" fill="rgba(14, 116, 144, 0.12)" stroke="#22D3EE" strokeWidth="1.2" />
        <rect x="242" y="62" width="112" height="84" rx="6" fill="rgba(37, 99, 235, 0.22)" stroke="#22D3EE" strokeWidth="1.2" />
        <text x="82" y="138" textAnchor="middle" fill="#7DD3FC" fontSize="9.5" fontFamily="monospace">
          dd {anodeIon}
        </text>
        <text x="298" y="138" textAnchor="middle" fill="#93C5FD" fontSize="9.5" fontFamily="monospace">
          dd {cathodeIon}
        </text>

        {/* Salt Bridge (KNO3) + Migrating K+ / NO3- */}
        <path
          d="M110,88 L110,48 L270,48 L270,88"
          fill="none"
          stroke="#A78BFA"
          strokeWidth="12"
          strokeLinecap="round"
          opacity="0.35"
        />
        <text x="190" y="51" textAnchor="middle" fill="#DDD6FE" fontSize="8.5" fontFamily="monospace">
          Cầu muối K⁺ → | ← NO₃⁻
        </text>
        {/* Migrating anions NO3- to Anode (left), cations K+ to Cathode (right) */}
        <circle cx={190 - ePhase * 70} cy="48" r="3" fill="#F472B6" />
        <circle cx={190 + ePhase * 70} cy="48" r="3" fill="#34D399" />

        {/* Dissolving Anode Plate */}
        <rect
          x={50 + anodeWear * 0.5}
          y="38"
          width={Math.max(6, 16 - anodeWear)}
          height="84"
          fill="#94A3B8"
        />
        <text x="58" y="31" textAnchor="middle" fill="#F87171" fontSize="10" fontFamily="monospace">
          {anodeSymbol} (−)
        </text>

        {/* Growing Cathode Plate */}
        <rect x="314" y="38" width="14" height="84" fill="#B45309" />
        {cathodeDeposit > 0.2 && (
          <rect
            x={314 - cathodeDeposit * 0.5}
            y="64"
            width={14 + cathodeDeposit}
            height="58"
            fill="#F59E0B"
            opacity="0.72"
          />
        )}
        <text x="321" y="31" textAnchor="middle" fill="#34D399" fontSize="10" fontFamily="monospace">
          {cathodeSymbol} (+)
        </text>

        {/* External Wire + Animated Electron Dots + Voltmeter */}
        <path d="M58,38 L58,16 L160,16 M220,16 L321,16 L321,38" fill="none" stroke="#FACC15" strokeWidth="1.8" />
        {[0, 0.33, 0.66].map((off, idx) => {
          const p = (ePhase + off) % 1;
          const ex = 58 + p * 263;
          if (ex > 162 && ex < 218) return null;
          return <circle key={idx} cx={ex} cy="16" r="3.2" fill="#FEF08A" />;
        })}
        <rect x="160" y="3" width="60" height="26" rx="6" fill="#0A1224" stroke="#22D3EE" strokeWidth="1.4" />
        <text x="190" y="20" textAnchor="middle" fill="#22D3EE" fontSize="11" fontWeight="bold" fontFamily="monospace">
          {eNernstVolt.toFixed(2)}V
        </text>
        <text x="95" y="12" fill="#FDE047" fontSize="8.5" fontFamily="monospace">
          {isPlaying ? 'e⁻ đang chạy →' : 'e⁻ →'}
        </text>
      </svg>
    </div>
  );
}

export function FaradayElectrolysisDynamicRig({
  systemId,
  timeline,
  cathodeMassG,
  gasTotalLiter,
}: {
  systemId: ElectrolysisSystemId;
  timeline: number;
  cathodeMassG: number;
  gasTotalLiter: number;
}) {
  // Blue color of CuSO4/CuCl2 fades cleanly as Cu2+ deposits onto cathode
  const hasCu = systemId === 'cuso4_inert' || systemId === 'cucl2_inert';
  const blueOpacity = hasCu ? Math.max(0.08, 0.42 - timeline * 0.32) : 0.14;
  const bubblePhase = (timeline * 8) % 1;
  const cuThickness = hasCu || systemId === 'agno3_inert' ? Math.min(7, timeline * 7) : 0;

  return (
    <div className="rounded-lg border border-cyan-500/20 bg-[#040814] p-2">
      <svg viewBox="0 0 340 150" className="w-full h-36">
        {/* DC Power Source */}
        <rect x="135" y="4" width="70" height="22" rx="4" fill="#0A1224" stroke="#38BDF8" strokeWidth="1.2" />
        <text x="170" y="18" textAnchor="middle" fill="#38BDF8" fontSize="9.5" fontFamily="monospace">
          NGUỒN DC (− | +)
        </text>
        <path d="M135,15 L88,15 L88,42" fill="none" stroke="#38BDF8" strokeWidth="1.5" />
        <path d="M205,15 L252,15 L252,42" fill="none" stroke="#F87171" strokeWidth="1.5" />

        {/* Electrolysis Tank & Solution */}
        <rect x="44" y="48" width="252" height="90" rx="6" fill={hasCu ? `rgba(37, 99, 235, ${blueOpacity})` : 'rgba(34, 211, 238, 0.12)'} stroke="#67E8F9" strokeWidth="1.2" />

        {/* Inert Graphite Electrodes */}
        <rect x="80" y="42" width="16" height="80" fill="#475569" />
        {cuThickness > 0.1 && (
          <rect
            x={80 - cuThickness * 0.4}
            y="62"
            width={16 + cuThickness * 0.8}
            height="60"
            fill={systemId === 'agno3_inert' ? '#E2E8F0' : '#D97706'}
            opacity="0.85"
          />
        )}
        <rect x="244" y="42" width="16" height="80" fill="#475569" />

        {/* Rising Gas Bubbles at Anode (always O2 or Cl2) & Cathode (when NaCl or excess) */}
        {[0, 0.25, 0.5, 0.75].map((off, i) => {
          const p = (bubblePhase + off) % 1;
          const y = 118 - p * 68;
          return (
            <g key={i}>
              <circle cx={240 + (i % 2) * 22} cy={y} r="2.6" fill="#A7F3D0" opacity={1 - p * 0.6} />
              {systemId === 'nacl_inert' && (
                <circle cx={76 + (i % 2) * 22} cy={y} r="2.6" fill="#67E8F9" opacity={1 - p * 0.6} />
              )}
            </g>
          );
        })}

        <text x="88" y="132" textAnchor="middle" fill="#67E8F9" fontSize="9.5" fontFamily="monospace">
          Catot (−): {cathodeMassG > 0 ? `${(cathodeMassG * timeline).toFixed(2)}g` : 'H₂↑'}
        </text>
        <text x="252" y="132" textAnchor="middle" fill="#FDA4AF" fontSize="9.5" fontFamily="monospace">
          Anot (+): {(gasTotalLiter * timeline).toFixed(2)}L khí
        </text>
      </svg>
    </div>
  );
}

export function CorrosionDropletRig({
  mode,
  timeline,
}: {
  mode: CorrosionModeId;
  timeline: number;
}) {
  const ePhase = (timeline * 6) % 1;
  const rustOpacity = mode === 'electrochem_fe_c' ? Math.min(0.85, 0.18 + timeline * 0.7) : mode === 'chemical_fe_hcl' ? 0.15 : 0.04;

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3">
      <svg viewBox="0 0 380 145" className="w-full h-36">
        {/* Base Iron Plate */}
        <rect x="30" y="92" width="320" height="36" rx="4" fill="#64748B" />
        <text x="72" y="114" fill="#F8FAFC" fontSize="11" fontFamily="monospace">Thép (Fe)</text>

        {/* Secondary electrode block (C or Zn) */}
        {mode === 'electrochem_fe_c' && (
          <>
            <rect x="230" y="88" width="44" height="24" rx="2" fill="#1E293B" stroke="#94A3B8" />
            <text x="252" y="104" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontFamily="monospace">C (+)</text>
          </>
        )}
        {mode === 'sacrificial_fe_zn' && (
          <>
            <rect
              x="226"
              y={84 + timeline * 8}
              width={Math.max(24, 56 - timeline * 16)}
              height={Math.max(12, 26 - timeline * 8)}
              rx="2"
              fill="#CBD5E1"
            />
            <text x="252" y="104" textAnchor="middle" fill="#0F172A" fontSize="10" fontWeight="bold" fontFamily="monospace">Zn (−)</text>
          </>
        )}

        {/* Water / Acid Electrolyte Droplet */}
        <path d="M80,92 Q190,14 300,92 Z" fill="rgba(56, 189, 248, 0.2)" stroke="#38BDF8" strokeWidth="1.2" />

        {/* Rust Layer on Fe in Fe-C */}
        {mode === 'electrochem_fe_c' && (
          <rect x="92" y="86" width="90" height="7" rx="3" fill={`rgba(217, 119, 6, ${rustOpacity})`} />
        )}

        {/* Electron arrows inside metal */}
        {mode !== 'chemical_fe_hcl' && (
          <>
            <circle
              cx={mode === 'electrochem_fe_c' ? 120 + ePhase * 115 : 240 - ePhase * 115}
              cy="104"
              r="3.2"
              fill="#FACC15"
            />
            <text x="175" y="120" textAnchor="middle" fill="#FDE047" fontSize="9.5" fontFamily="monospace">
              {mode === 'electrochem_fe_c' ? 'e⁻: Fe → C (Fe bị rỉ)' : 'e⁻: Zn → Fe (Fe được bảo vệ)'}
            </text>
          </>
        )}

        {mode === 'chemical_fe_hcl' && (
          <text x="190" y="72" textAnchor="middle" fill="#A7F3D0" fontSize="10" fontFamily="monospace">
            Fe + 2H⁺ → Fe²⁺ + H₂↑ (trực tiếp, không dòng e⁻)
          </text>
        )}
      </svg>
    </div>
  );
}

export function IndustrialFlowRig({
  sector,
  timeline,
}: {
  sector: IndustrialSectorId;
  timeline: number;
}) {
  const phase = (timeline * 6) % 1;
  if (sector === 'chlor_alkali') {
    return (
      <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3">
        <div className="font-mono text-[11px] text-cyan-300 mb-1.5">
          BỂ ĐIỆN PHÂN MÀNG TRAO ĐỔI CATION NAFION (CHLOR–ALKALI)
        </div>
        <svg viewBox="0 0 380 145" className="w-full h-36">
          <rect x="20" y="25" width="160" height="105" fill="rgba(56,189,248,0.12)" stroke="#38BDF8" />
          <rect x="200" y="25" width="160" height="105" fill="rgba(52,211,153,0.12)" stroke="#34D399" />
          {/* Selective Nafion Membrane */}
          <line x1="190" y1="25" x2="190" y2="130" stroke="#FACC15" strokeWidth="4" strokeDasharray="6 3" />
          <text x="190" y="17" textAnchor="middle" fill="#FDE047" fontSize="9" fontFamily="monospace">Màng Nafion (Na⁺ qua)</text>
          {/* Na+ ion moving from left to right */}
          <circle cx={110 + phase * 140} cy="78" r="6" fill="#FBBF24" />
          <text x={103 + phase * 140} y="81" fill="#040814" fontSize="7.5" fontWeight="bold" fontFamily="monospace">Na⁺</text>
          <text x="95" y="45" textAnchor="middle" fill="#FDA4AF" fontSize="10" fontFamily="monospace">ANOT (+): Cl₂↑</text>
          <text x="285" y="45" textAnchor="middle" fill="#67E8F9" fontSize="10" fontFamily="monospace">CATOT (−): H₂↑ + NaOH</text>
        </svg>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3">
      <div className="font-mono text-[11px] text-cyan-300 mb-1.5">
        MÔ PHỎNG DÒNG CHUYỂN HÓA ({sector === 'metallurgy' ? 'LÒ CAO 1500°C' : sector === 'fertilizer' ? 'TỔNG HỢP URÊ' : 'CRACKING HÓA DẦU'})
      </div>
      <svg viewBox="0 0 380 100" className="w-full h-24">
        <rect x="20" y="24" width="90" height="52" rx="6" fill="#0A1224" stroke="#38BDF8" />
        <rect x="145" y="24" width="90" height="52" rx="6" fill="#0A1224" stroke="#F59E0B" />
        <rect x="270" y="24" width="90" height="52" rx="6" fill="#0A1224" stroke="#34D399" />
        <circle cx={110 + phase * 35} cy="50" r="3.5" fill="#22D3EE" />
        <circle cx={235 + phase * 35} cy="50" r="3.5" fill="#34D399" />
        <text x="65" y="54" textAnchor="middle" fill="#E2E8F0" fontSize="10" fontFamily="monospace">Nguyên liệu</text>
        <text x="190" y="54" textAnchor="middle" fill="#FCD34D" fontSize="10" fontFamily="monospace">Phản ứng</text>
        <text x="315" y="54" textAnchor="middle" fill="#6EE7B7" fontSize="10" fontFamily="monospace">Sản phẩm</text>
      </svg>
    </div>
  );
}

export function Hno3GasReactionRig({
  metalSymbol,
  productKey,
  gasLiter,
  timeline,
}: {
  metalSymbol: string;
  productKey: Hno3ProductKey;
  gasLiter: number;
  timeline: number;
}) {
  const bPhase = (timeline * 8) % 1;
  const gasColor =
    productKey === 'NO2'
      ? 'rgba(217, 119, 6, 0.72)'
      : productKey === 'NO'
        ? 'rgba(217, 119, 6, 0.42)'
        : productKey === 'NH4NO3'
          ? 'transparent'
          : 'rgba(226, 232, 240, 0.35)';

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-3">
      <svg viewBox="0 0 360 135" className="w-full h-32">
        {/* Flask */}
        <path d="M58,28 L58,52 L28,118 L112,118 L82,52 L82,28 Z" fill="rgba(14, 116, 144, 0.16)" stroke="#67E8F9" strokeWidth="1.4" />
        {/* Gas cloud above liquid when NO2 or NO */}
        {gasColor !== 'transparent' && (
          <ellipse cx="70" cy="48" rx="18" ry="16" fill={gasColor} />
        )}
        {/* Metal chunk dissolving */}
        <rect x="62" y="106" width={Math.max(4, 16 * (1 - timeline * 0.7))} height="8" rx="2" fill="#CBD5E1" />
        {/* Tube to Gas Syringe */}
        <path d="M76,28 L76,16 L180,16 L180,62" fill="none" stroke="#94A3B8" strokeWidth="2.5" />
        <rect x="180" y="46" width="150" height="32" rx="4" fill="#0A1224" stroke="#38BDF8" strokeWidth="1.2" />
        {/* Gas syringe piston sliding proportionally with gasLiter * timeline */}
        <rect
          x={182 + (productKey === 'NH4NO3' ? 0 : timeline * 105)}
          y="48"
          width="10"
          height="28"
          fill="#22D3EE"
        />
        {productKey !== 'NH4NO3' && (
          <circle cx={68 + (bPhase % 0.5) * 8} cy={104 - bPhase * 50} r="2.6" fill="#E2E8F0" />
        )}
        <text x="255" y="104" textAnchor="middle" fill="#67E8F9" fontSize="10" fontFamily="monospace">
          {productKey === 'NH4NO3'
            ? `${metalSymbol} + HNO₃ → NH₄NO₃ (tan)`
            : `V(${productKey}) = ${(gasLiter * timeline).toFixed(2)} L`}
        </text>
      </svg>
    </div>
  );
}

export function OrganicTestTubeBench({
  activeTest,
  onSelectTest,
  timeline,
}: {
  activeTest: 'alkene_br2' | 'aldehyde_ag' | 'polyol_cu' | 'phenol_br2';
  onSelectTest: (t: 'alkene_br2' | 'aldehyde_ag' | 'polyol_cu' | 'phenol_br2') => void;
  timeline: number;
}) {
  const tests = [
    { id: 'alkene_br2' as const, label: 'C₂H₄ + nước Br₂', eq: 'Mất màu da cam Br₂ → trong suốt' },
    { id: 'aldehyde_ag' as const, label: 'R–CHO + Tollens', eq: 'Tráng gương bạc Ag↓ bám thành ống' },
    { id: 'polyol_cu' as const, label: 'Ancol đa + Cu(OH)₂', eq: 'Kết tủa xanh tan → phức xanh lam thẫm' },
    { id: 'phenol_br2' as const, label: 'Phenol + nước Br₂', eq: 'Xuất hiện kết tủa trắng 2,4,6-tribromophenol' },
  ];
  const current = tests.find((x) => x.id === activeTest) ?? tests[0];

  const liquidFill = (() => {
    if (activeTest === 'alkene_br2') {
      const fade = Math.max(0.12, 0.85 - timeline * 0.72);
      return `rgba(249, 115, 22, ${fade})`;
    }
    if (activeTest === 'aldehyde_ag') return 'rgba(203, 213, 225, 0.28)';
    if (activeTest === 'polyol_cu') return timeline > 0.4 ? 'rgba(37, 99, 235, 0.78)' : 'rgba(56, 189, 248, 0.45)';
    return 'rgba(248, 250, 252, 0.48)';
  })();

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-4 text-xs space-y-3">
      <div className="font-mono font-semibold text-cyan-300">
        THÍ NGHIỆM ỐNG NGHIỆM NHẬN BIẾT HÓA HỮU CƠ 11
      </div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {tests.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelectTest(t.id)}
            className={`rounded-lg border px-2 py-1.5 font-mono text-[11px] ${
              activeTest === t.id
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                : 'border-cyan-500/20 bg-[#040814] text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-[130px_1fr] items-center rounded-lg border border-cyan-500/20 bg-[#040814] p-3">
        <svg viewBox="0 0 110 120" className="h-28 w-28 mx-auto">
          <path
            d="M36,12 L36,86 A19,19 0 0,0 74,86 L74,12"
            fill="none"
            stroke={activeTest === 'aldehyde_ag' && timeline > 0.35 ? '#F8FAFC' : '#67E8F9'}
            strokeWidth={activeTest === 'aldehyde_ag' ? 1.8 + timeline * 2.5 : 1.6}
          />
          <path d="M38,48 L72,48 L72,86 A17,17 0 0,1 38,86 Z" fill={liquidFill} />
          {activeTest === 'phenol_br2' && timeline > 0.25 && (
            <ellipse cx="55" cy="96" rx="13" ry="6" fill="#FFFFFF" opacity={Math.min(0.95, timeline)} />
          )}
        </svg>
        <div className="space-y-1">
          <div className="font-semibold text-cyan-100">{current.label}</div>
          <p className="text-emerald-300">{current.eq}</p>
          <p className="text-[11px] text-slate-400">
            Tiến độ phản ứng ống nghiệm: {(timeline * 100).toFixed(0)}% (Kéo Timeline hoặc nhấn Chạy ở thanh dưới).
          </p>
        </div>
      </div>
    </div>
  );
}
