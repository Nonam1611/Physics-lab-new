import { OPERATING_STATE_META } from './nuclearData';
import type { LayerId, NuclearSimulationSnapshot } from './types';

interface Nuclear2DViewProps {
  snapshot: NuclearSimulationSnapshot;
  selectedComponentId: string;
  onSelectComponent: (id: string) => void;
  visibleLayers: Record<LayerId, boolean>;
  cutawayDepth: number; // 0..1
  lang?: 'vi' | 'en';
}

export function Nuclear2DView({
  snapshot,
  selectedComponentId,
  onSelectComponent,
  visibleLayers,
  cutawayDepth,
  lang = 'vi',
}: Nuclear2DViewProps) {
  const isChernobyl = snapshot.modelId === 'chernobyl';
  const stateMeta = OPERATING_STATE_META[snapshot.operatingState];
  const phase = (snapshot.progress * 12) % 1;
  const v = snapshot.visual;

  const isSelected = (id: string) => selectedComponentId === id;
  const strokeFor = (id: string, base: string) => (isSelected(id) ? '#FACC15' : base);
  const widthFor = (id: string, base = 1.6) => (isSelected(id) ? 3.2 : base);

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 sm:p-4 bg-[#040814]">
      {/* Schematic Header Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/20 bg-[#0A1224] px-3.5 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 font-mono">
          <span className="font-semibold text-cyan-300">
            {isChernobyl
              ? lang === 'en'
                ? '2D TECHNICAL CROSS-SECTION · CHERNOBYL RBMK-1000'
                : 'MẶT CẮT KỸ THUẬT 2D · LÒ RBMK-1000 (CHERNOBYL)'
              : lang === 'en'
                ? '2D TECHNICAL SCHEMATIC · GENERIC PWR & DEFENCE IN DEPTH'
                : 'SƠ ĐỒ KỸ THUẬT 2D · LÒ PWR & PHÒNG VỆ ĐA TẦNG'}
          </span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-400">
            {lang === 'en' ? 'Click any subsystem to inspect' : 'Nhấp bộ phận bất kỳ để kiểm tra'}
          </span>
        </div>
        <div className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono text-[11px] ${stateMeta.borderClass} ${stateMeta.colorClass}`}>
          <span>{stateMeta.glyph}</span>
          <span>{lang === 'en' ? stateMeta.termEn : `${stateMeta.labelVi} (${stateMeta.termEn})`}</span>
        </div>
      </div>

      {/* Main Engineering SVG Schematic */}
      <div className="rounded-xl border border-cyan-500/20 bg-[#040814] p-2 sm:p-3">
        {isChernobyl ? (
          <svg viewBox="0 0 760 365" className="w-full h-auto max-h-[400px]">
            <defs>
              <pattern id="rbmk-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(34,211,238,0.06)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="760" height="365" fill="url(#rbmk-grid)" />

            {/* Layer: Reactor Hall & Turbine Building */}
            {visibleLayers.building && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('rbmk_building')}
              >
                <rect
                  x="38"
                  y="34"
                  width="342"
                  height="304"
                  rx="6"
                  fill={cutawayDepth > 0.4 ? 'rgba(15, 23, 42, 0.25)' : 'rgba(15, 23, 42, 0.58)'}
                  stroke={strokeFor('rbmk_building', '#475569')}
                  strokeWidth={widthFor('rbmk_building', 1.6)}
                  strokeDasharray={cutawayDepth > 0.65 ? '5 4' : undefined}
                />
                {/* Structural breach opening at roof when disruption rises */}
                {v.structuralDisruption > 0.22 && (
                  <polygon
                    points="120,34 195,18 258,34 295,22 280,44 135,44"
                    fill="#040814"
                    stroke="#F87171"
                    strokeWidth="1.4"
                  />
                )}
                <text x="50" y="54" fill="#94A3B8" fontSize="10" fontFamily="monospace">
                  GIAN LÒ TỔ MÁY 4 (THIẾU VÒM CHỨA KÍN)
                </text>

                {/* Turbine Hall on Right */}
                <rect
                  x="430"
                  y="148"
                  width="292"
                  height="150"
                  rx="6"
                  fill="rgba(15, 23, 42, 0.45)"
                  stroke={strokeFor('rbmk_building', '#334155')}
                  strokeWidth={widthFor('rbmk_building', 1.2)}
                />
                <text x="576" y="168" textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="monospace">
                  NHÀ TUABIN (CHU TRÌNH HƠI TRỰC TIẾP)
                </text>
              </g>
            )}

            {/* Layer: Conceptual Radiation / Shelter Envelope */}
            {visibleLayers.radiation_safety && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('rbmk_confinement')}
              >
                {v.structuralDisruption > 0.25 && !v.confinementActive && (
                  <path
                    d="M150,80 Q208,6 266,80 L330,12 Q210,-10 92,18 Z"
                    fill={`rgba(239, 68, 68, ${0.14 + v.structuralDisruption * 0.22})`}
                    stroke="#F87171"
                    strokeDasharray="4 3"
                  />
                )}
                {v.confinementActive && (
                  <path
                    d="M28,338 L28,62 Q208,-4 388,62 L388,338"
                    fill="rgba(34, 211, 238, 0.08)"
                    stroke={strokeFor('rbmk_confinement', '#22D3EE')}
                    strokeWidth={widthFor('rbmk_confinement', 2.2)}
                    strokeDasharray="6 3"
                  />
                )}
                <text x="208" y="353" textAnchor="middle" fill={v.confinementActive ? '#67E8F9' : '#FDA4AF'} fontSize="9.5" fontFamily="monospace">
                  {v.confinementActive
                    ? 'MÁI CHE CÔ LẬP HẬU SỰ CỐ (SARCOPHAGUS / NSC)'
                    : 'KHÔNG CÓ VÒM NGĂN CHẶN ÁP SUẤT TOÀN PHẦN'}
                </text>
              </g>
            )}

            {/* Layer: Graphite Moderator & Core Fuel Channels */}
            {visibleLayers.core && (
              <g>
                {/* Graphite Stack */}
                <g
                  className="cursor-pointer"
                  onClick={() => onSelectComponent('rbmk_graphite')}
                >
                  <rect
                    x="118"
                    y="156"
                    width="180"
                    height="136"
                    rx="4"
                    fill={`rgba(51, 65, 85, ${0.75})`}
                    stroke={strokeFor('rbmk_graphite', '#64748B')}
                    strokeWidth={widthFor('rbmk_graphite', 1.8)}
                  />
                  {/* Graphite brick lines */}
                  {[0, 1, 2, 3, 4].map((row) => (
                    <line
                      key={row}
                      x1="120"
                      y1={178 + row * 24}
                      x2="296"
                      y2={178 + row * 24}
                      stroke="#1E293B"
                      strokeWidth="1"
                    />
                  ))}
                  <text x="208" y="308" textAnchor="middle" fill="#CBD5E1" fontSize="9.5" fontFamily="monospace">
                    KHỐI ĐIỀU CHẬM GRAPHIT (2.488 CỘT)
                  </text>
                </g>

                {/* Pressure Fuel Channels + Void Bubbles */}
                <g
                  className="cursor-pointer"
                  onClick={() => onSelectComponent('rbmk_channels')}
                >
                  {[138, 166, 194, 222, 250, 278].map((cx, idx) => {
                    const heatHex =
                      v.thermalGlow > 0.72
                        ? '#EF4444'
                        : v.thermalGlow > 0.48
                          ? '#F59E0B'
                          : '#22D3EE';
                    const bubbleY = 280 - ((phase + idx * 0.17) % 1) * 116;
                    return (
                      <g key={cx}>
                        <rect
                          x={cx - 4}
                          y="156"
                          width="8"
                          height="136"
                          fill="rgba(14, 165, 233, 0.22)"
                          stroke={strokeFor('rbmk_channels', heatHex)}
                          strokeWidth={widthFor('rbmk_channels', 1.2)}
                        />
                        {v.voidOrSteamFraction > 0.18 && (
                          <circle
                            cx={cx}
                            cy={bubbleY}
                            r={1.8 + v.voidOrSteamFraction * 2.2}
                            fill="#FDE68A"
                            opacity={0.4 + v.voidOrSteamFraction * 0.55}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              </g>
            )}

            {/* Layer: Upper Biological Shield ("Elena") */}
            {visibleLayers.containment && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('rbmk_ubs')}
                transform={`translate(0, ${-v.structuralDisruption * 34}) rotate(${v.structuralDisruption * 14}, 208, 146)`}
              >
                <rect
                  x="104"
                  y="134"
                  width="208"
                  height="18"
                  rx="3"
                  fill="#334155"
                  stroke={strokeFor('rbmk_ubs', '#94A3B8')}
                  strokeWidth={widthFor('rbmk_ubs', 1.8)}
                />
                <text x="208" y="146" textAnchor="middle" fill="#F1F5F9" fontSize="9" fontFamily="monospace">
                  TẤM CHẮN SINH HỌC TRÊN (UBS)
                </text>
              </g>
            )}

            {/* Layer: Control Rods with Graphite Displacer Tips */}
            {visibleLayers.control_rods && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('rbmk_control_rods')}
              >
                {[152, 180, 208, 236, 264].map((rx) => {
                  const travelY = 72 + v.rodInsertion * 88;
                  return (
                    <g key={rx}>
                      {/* Boron Carbide Absorber Section */}
                      <rect
                        x={rx - 2.5}
                        y={travelY}
                        width="5"
                        height="76"
                        fill="#10B981"
                        stroke={strokeFor('rbmk_control_rods', '#6EE7B7')}
                        strokeWidth={isSelected('rbmk_control_rods') ? 1.8 : 0.8}
                      />
                      {/* Graphite Displacer Tip */}
                      <rect
                        x={rx - 2.5}
                        y={travelY + 76}
                        width="5"
                        height="22"
                        fill="#F59E0B"
                      />
                    </g>
                  );
                })}
                <text x="208" y="66" textAnchor="middle" fill="#6EE7B7" fontSize="9" fontFamily="monospace">
                  THANH B₄C (XANH) + ĐẦU ĐẨY GRAPHIT (VÀNG) · {(v.rodInsertion * 100).toFixed(0)}%
                </text>
              </g>
            )}

            {/* Layer: Steam Separator Drums, Pumps & Direct Turbine Loop */}
            {visibleLayers.cooling && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('rbmk_steam_drums')}
              >
                {/* Steam Drum */}
                <rect
                  x="320"
                  y="92"
                  width="66"
                  height="30"
                  rx="12"
                  fill="#0B1D3A"
                  stroke={strokeFor('rbmk_steam_drums', '#38BDF8')}
                  strokeWidth={widthFor('rbmk_steam_drums', 1.8)}
                />
                <text x="353" y="110" textAnchor="middle" fill="#BAE6FD" fontSize="8.5" fontFamily="monospace">
                  TÁCH HƠI
                </text>
                {/* Piping: Core -> Separator -> Turbine -> Condenser -> Pumps -> Core Bottom */}
                <path
                  d="M298,142 L353,142 L353,122 M386,107 L576,107 L576,178 M576,262 L576,314 L208,314 L208,292"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.4"
                />
                {/* Moving coolant/steam indicator dot */}
                <circle
                  cx={386 + phase * 190}
                  cy="107"
                  r="4"
                  fill={v.voidOrSteamFraction > 0.6 ? '#F59E0B' : '#38BDF8'}
                />
                {/* Turbine Block */}
                <polygon
                  points="520,185 632,175 632,250 520,240"
                  fill="#0F2942"
                  stroke="#38BDF8"
                  strokeWidth="1.5"
                />
                <text x="576" y="216" textAnchor="middle" fill="#E0F2FE" fontSize="10" fontFamily="monospace">
                  TUABIN & MÁY PHÁT
                </text>
                {/* Main Coolant Pump */}
                <circle cx="353" cy="314" r="14" fill="#0B1D3A" stroke="#22D3EE" strokeWidth="1.8" />
                <text x="353" y="317" textAnchor="middle" fill="#67E8F9" fontSize="8.5" fontFamily="monospace">
                  MCP
                </text>
              </g>
            )}
          </svg>
        ) : (
          /* MODERN PWR & DEFENCE IN DEPTH 2D TECHNICAL SCHEMATIC */
          <svg viewBox="0 0 760 365" className="w-full h-auto max-h-[400px]">
            <defs>
              <pattern id="pwr-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(34,211,238,0.06)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="760" height="365" fill="url(#pwr-grid)" />

            {/* Layer: Prestressed Concrete Containment Dome (Level 4 DiD) */}
            {visibleLayers.containment && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('pwr_containment')}
              >
                <path
                  d="M44,330 L44,128 A190,112 0 0,1 424,128 L424,330 Z"
                  fill={cutawayDepth > 0.45 ? 'rgba(15, 23, 42, 0.25)' : 'rgba(15, 23, 42, 0.58)'}
                  stroke={strokeFor('pwr_containment', '#22D3EE')}
                  strokeWidth={widthFor('pwr_containment', 2.8)}
                />
                <text x="234" y="42" textAnchor="middle" fill="#67E8F9" fontSize="10" fontFamily="monospace">
                  VÒM NGĂN CHẶN BÊ TÔNG DỰ ỨNG LỰC LÓT THÉP (TẦNG 4 DiD)
                </text>
              </g>
            )}

            {/* Layer: Reactor Pressure Vessel (RPV) */}
            {visibleLayers.containment && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('pwr_rpv')}
              >
                <rect
                  x="130"
                  y="142"
                  width="112"
                  height="156"
                  rx="24"
                  fill="rgba(30, 58, 95, 0.48)"
                  stroke={strokeFor('pwr_rpv', '#94A3B8')}
                  strokeWidth={widthFor('pwr_rpv', 2.6)}
                />
                <text x="186" y="314" textAnchor="middle" fill="#CBD5E1" fontSize="9.5" fontFamily="monospace">
                  BÌNH ÁP LỰC RPV (NƯỚC LỎNG)
                </text>
              </g>
            )}

            {/* Layer: Core Fuel Assemblies (Negative Feedback) */}
            {visibleLayers.core && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('pwr_core')}
              >
                <rect
                  x="146"
                  y="196"
                  width="80"
                  height="78"
                  rx="4"
                  fill={`rgba(34, 211, 238, ${0.12 + v.thermalGlow * 0.26})`}
                  stroke={strokeFor('pwr_core', v.residualHeatMode ? '#34D399' : '#38BDF8')}
                  strokeWidth={widthFor('pwr_core', 1.8)}
                />
                {[158, 172, 186, 200, 214].map((fx) => (
                  <line
                    key={fx}
                    x1={fx}
                    y1="202"
                    x2={fx}
                    y2="268"
                    stroke={v.residualHeatMode ? '#34D399' : '#38BDF8'}
                    strokeWidth="3"
                  />
                ))}
                <text x="186" y="288" textAnchor="middle" fill="#BAE6FD" fontSize="8.5" fontFamily="monospace">
                  {v.residualHeatMode ? 'NHIỆT PHÂN RÃ (RHR)' : 'PHẢN HỒI ÂM TỰ ỔN ĐỊNH'}
                </text>
              </g>
            )}

            {/* Layer: Gravity-Drop Top-Mounted SCRAM Control Rods */}
            {visibleLayers.control_rods && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('pwr_control_rods')}
              >
                <rect x="150" y="96" width="72" height="26" rx="4" fill="#0F172A" stroke="#64748B" />
                {[158, 172, 186, 200, 214].map((rx) => {
                  const yTop = 122 + v.rodInsertion * 74;
                  return (
                    <rect
                      key={rx}
                      x={rx - 2}
                      y={yTop}
                      width="4"
                      height="68"
                      fill={v.rodInsertion > 0.9 ? '#F43F5E' : '#10B981'}
                      stroke={strokeFor('pwr_control_rods', '#A7F3D0')}
                      strokeWidth={isSelected('pwr_control_rods') ? 1.8 : 0.6}
                    />
                  );
                })}
                <text x="186" y="88" textAnchor="middle" fill={v.rodInsertion > 0.9 ? '#FDA4AF' : '#6EE7B7'} fontSize="9" fontFamily="monospace">
                  {v.rodInsertion > 0.9 ? 'SCRAM TRỌNG LỰC (100%)' : `THANH ĐIỀU KHIỂN ${(v.rodInsertion * 100).toFixed(0)}%`}
                </text>
              </g>
            )}

            {/* Layer: Isolated Primary Loop + Pressurizer + Steam Generator + Secondary Turbine */}
            {visibleLayers.cooling && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('pwr_primary_loop')}
              >
                {/* Primary Hot Leg -> Steam Generator -> Cold Leg */}
                <path
                  d="M242,190 L306,190 L306,258 L242,258"
                  fill="none"
                  stroke={strokeFor('pwr_primary_loop', '#F97316')}
                  strokeWidth={widthFor('pwr_primary_loop', 3.2)}
                />
                {/* Pressurizer */}
                <rect x="266" y="138" width="22" height="44" rx="8" fill="#1E293B" stroke="#FB923C" strokeWidth="1.5" />
                <text x="277" y="132" textAnchor="middle" fill="#FDBA74" fontSize="8" fontFamily="monospace">ĐIỀU ÁP</text>

                {/* Steam Generator inside Containment */}
                <rect
                  x="306"
                  y="112"
                  width="62"
                  height="166"
                  rx="14"
                  fill="#0B1F3A"
                  stroke={strokeFor('pwr_primary_loop', '#38BDF8')}
                  strokeWidth={widthFor('pwr_primary_loop', 2)}
                />
                {/* U-Tube barrier separating primary & secondary water */}
                <path d="M322,255 L322,196 A15,15 0 0,1 352,196 L352,255" fill="none" stroke="#FB923C" strokeWidth="2.5" />
                <text x="337" y="132" textAnchor="middle" fill="#7DD3FC" fontSize="8.5" fontFamily="monospace">SINH HƠI</text>
                <text x="337" y="144" textAnchor="middle" fill="#7DD3FC" fontSize="8.5" fontFamily="monospace">(KÍN KÉP)</text>

                {/* Secondary Clean Steam Loop exiting Containment via Isolation Valves */}
                <path
                  d="M368,140 L585,140 L585,190 M585,260 L585,296 L337,296 L337,278"
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="2.5"
                />
                <circle cx={368 + phase * 215} cy="140" r="3.8" fill="#6EE7B7" />

                {/* Turbine Building outside Containment */}
                <rect x="480" y="168" width="235" height="145" rx="6" fill="rgba(15, 23, 42, 0.45)" stroke="#334155" />
                <polygon points="530,192 652,182 652,258 530,248" fill="#0F2942" stroke="#34D399" strokeWidth="1.5" />
                <text x="592" y="224" textAnchor="middle" fill="#A7F3D0" fontSize="10" fontFamily="monospace">
                  TUABIN HƠI SẠCH (MẠCH 2)
                </text>
              </g>
            )}

            {/* Layer: ECCS Accumulators & Passive RHR Cooling */}
            {visibleLayers.radiation_safety && (
              <g
                className="cursor-pointer"
                onClick={() => onSelectComponent('pwr_safety_systems')}
              >
                <rect
                  x="62"
                  y="186"
                  width="46"
                  height="76"
                  rx="10"
                  fill={v.eccsFlowActive ? 'rgba(34, 211, 238, 0.28)' : 'rgba(15, 23, 42, 0.7)'}
                  stroke={strokeFor('pwr_safety_systems', v.eccsFlowActive ? '#22D3EE' : '#475569')}
                  strokeWidth={widthFor('pwr_safety_systems', 1.8)}
                />
                <path
                  d="M108,224 L130,224"
                  stroke={v.eccsFlowActive || v.residualHeatMode ? '#22D3EE' : '#475569'}
                  strokeWidth="2.6"
                />
                <text x="85" y="220" textAnchor="middle" fill="#67E8F9" fontSize="8.5" fontFamily="monospace">
                  ECCS
                </text>
                <text x="85" y="233" textAnchor="middle" fill="#94A3B8" fontSize="8" fontFamily="monospace">
                  & RHR
                </text>
                <text x="85" y="276" textAnchor="middle" fill={v.eccsFlowActive ? '#22D3EE' : '#94A3B8'} fontSize="8.5" fontFamily="monospace">
                  {v.eccsFlowActive ? 'ĐANG BÙ NƯỚC' : v.residualHeatMode ? 'THẢI NHIỆT DƯ' : 'SẴN SÀNG'}
                </text>
              </g>
            )}
          </svg>
        )}
      </div>

      {/* Bottom 2D Analytical Strip: Cause-Consequence (Chernobyl) OR 5-Layer DiD Matrix (Modern) */}
      <div className="rounded-xl border border-cyan-500/20 bg-[#0A1224] p-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] font-semibold text-cyan-300">
          <span>
            {isChernobyl
              ? 'CHUỖI NGUYÊN NHÂN – HỆ QUẢ KHÁI NIỆM (IAEA INSAG-7)'
              : 'KIẾN TRÚC 5 TẦNG PHÒNG VỆ THEO CHIỀU SÂU (IAEA INSAG-10)'}
          </span>
          <span className="text-slate-400">t = {snapshot.simTimeSec.toFixed(1)}s</span>
        </div>

        <p className="mt-2 leading-relaxed text-slate-200">{snapshot.causeConsequenceStepVi}</p>

        <div className="mt-3 grid gap-2 sm:grid-cols-5">
          {snapshot.defenceLayers.map((layer) => {
            const statusColor =
              layer.status === 'active'
                ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                : layer.status === 'challenged'
                  ? 'border-amber-400/45 bg-amber-500/10 text-amber-200'
                  : 'border-rose-400/50 bg-rose-500/10 text-rose-200';
            const statusGlyph =
              layer.status === 'active' ? '● Sẵn sàng' : layer.status === 'challenged' ? '▲ Thách thức' : '✖ Suy giảm/Mất';
            return (
              <div key={layer.level} className={`rounded-lg border p-2.5 ${statusColor}`}>
                <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                  <span>TẦNG {layer.level}</span>
                  <span>{statusGlyph}</span>
                </div>
                <div className="mt-1 font-medium text-[11px] leading-snug">{layer.termEn.replace(/^Level \d:\s*/, '')}</div>
                <p className="mt-1 text-[10.5px] opacity-85 leading-snug">{layer.statusNoteVi}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
