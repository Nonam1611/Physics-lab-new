import { useI18n } from '../i18n/translations';
import type { PedigreeIndividual } from './types';

interface PedigreeInteractiveCanvasProps {
  members: PedigreeIndividual[];
  selectedId: string;
  onSelectMember: (id: string) => void;
}

const NODE_COORDS: Record<string, { x: number; y: number }> = {
  'I-1': { x: 200, y: 74 },
  'I-2': { x: 340, y: 74 },
  'II-1': { x: 110, y: 206 },
  'II-2': { x: 215, y: 206 },
  'II-3': { x: 330, y: 206 },
  'II-4': { x: 470, y: 206 },
  'III-1': { x: 345, y: 342 },
  'III-2': { x: 455, y: 342 },
};

export function PedigreeInteractiveCanvas({
  members,
  selectedId,
  onSelectMember,
}: PedigreeInteractiveCanvasProps) {
  const { lang } = useI18n();
  const isEn = lang === 'en';

  return (
    <div className="flex h-full w-full flex-col justify-between bg-[#040814] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-emerald-400">
            {isEn ? '3-GENERATION CLINICAL PEDIGREE TREE' : 'SƠ ĐỒ PHẢ HỆ 3 THẾ HỆ (TƯƠNG TÁC)'}
          </div>
          <div className="text-[11px] text-slate-400">
            {isEn
              ? 'Click any individual node to change Sex or Affected / Carrier status'
              : 'Nhấn vào từng cá thể để thay đổi Giới tính hoặc Trạng thái bệnh'}
          </div>
        </div>
        <div className="font-mono text-[11px] text-slate-400">Gen I · II · III</div>
      </div>

      <svg
        viewBox="0 0 580 410"
        className="my-auto w-full max-h-[395px]"
        role="img"
        aria-label={isEn ? 'Interactive family pedigree chart' : 'Biểu đồ phả hệ gia đình'}
      >
        {/* Generation Roman Numerals */}
        {[
          ['I', 74],
          ['II', 206],
          ['III', 342],
        ].map(([gen, gy]) => (
          <g key={String(gen)}>
            <line
              x1="44"
              y1={Number(gy)}
              x2="550"
              y2={Number(gy)}
              stroke="#0F172A"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text
              x="24"
              y={Number(gy) + 5}
              textAnchor="middle"
              fontSize="13"
              fontWeight="600"
              fill="#64748B"
              fontFamily="JetBrains Mono, monospace"
            >
              {gen}
            </text>
          </g>
        ))}

        {/* Marriage & Descent Connectors */}
        {/* I-1 x I-2 -> II-1, II-2, II-3 */}
        <line x1="200" y1="74" x2="340" y2="74" stroke="#475569" strokeWidth="2" />
        <line x1="270" y1="74" x2="270" y2="142" stroke="#475569" strokeWidth="2" />
        <line x1="110" y1="142" x2="330" y2="142" stroke="#475569" strokeWidth="2" />
        <line x1="110" y1="142" x2="110" y2="206" stroke="#475569" strokeWidth="2" />
        <line x1="215" y1="142" x2="215" y2="206" stroke="#475569" strokeWidth="2" />
        <line x1="330" y1="142" x2="330" y2="206" stroke="#475569" strokeWidth="2" />

        {/* II-3 x II-4 -> III-1, III-2 */}
        <line x1="330" y1="206" x2="470" y2="206" stroke="#475569" strokeWidth="2" />
        <line x1="400" y1="206" x2="400" y2="274" stroke="#475569" strokeWidth="2" />
        <line x1="345" y1="274" x2="455" y2="274" stroke="#475569" strokeWidth="2" />
        <line x1="345" y1="274" x2="345" y2="342" stroke="#475569" strokeWidth="2" />
        <line x1="455" y1="274" x2="455" y2="342" stroke="#475569" strokeWidth="2" />

        {/* Individual Nodes */}
        {members.map((m) => {
          const pt = NODE_COORDS[m.id];
          if (!pt) return null;
          const isSel = m.id === selectedId;
          const isAff = m.status === 'affected';
          const isCar = m.status === 'carrier';
          const fillCol = isAff ? '#FB7185' : '#0A1224';
          const strokeCol = isSel ? '#34D399' : isAff ? '#FDA4AF' : isCar ? '#22D3EE' : '#94A3B8';

          return (
            <g
              key={m.id}
              onClick={() => onSelectMember(m.id)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectMember(m.id);
                }
              }}
            >
              {isSel && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="30"
                  fill="none"
                  stroke="#10B981"
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              )}

              {m.sex === 'M' ? (
                <rect
                  x={pt.x - 20}
                  y={pt.y - 20}
                  width="40"
                  height="40"
                  rx="4"
                  fill={fillCol}
                  stroke={strokeCol}
                  strokeWidth={isSel ? 3 : 2}
                />
              ) : (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="20"
                  fill={fillCol}
                  stroke={strokeCol}
                  strokeWidth={isSel ? 3 : 2}
                />
              )}

              {isCar && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="7"
                  fill="#22D3EE"
                />
              )}

              <text
                x={pt.x}
                y={pt.y + 36}
                textAnchor="middle"
                fontSize="11"
                fontWeight={isSel ? '700' : '500'}
                fill={isSel ? '#6EE7B7' : '#CBD5E1'}
                fontFamily="JetBrains Mono, monospace"
              >
                {m.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Pedigree Symbol Key */}
      <div className="flex flex-wrap items-center justify-center gap-4 border-t border-slate-800 pt-2.5 font-mono text-[11px] text-slate-300">
        <span>□ {isEn ? 'Male (XY)' : 'Nam (XY)'}</span>
        <span>○ {isEn ? 'Female (XX)' : 'Nữ (XX)'}</span>
        <span className="text-rose-300">■ {isEn ? 'Affected' : 'Mắc bệnh'}</span>
        <span className="text-cyan-300">◉ {isEn ? 'Carrier' : 'Mang alen'}</span>
        <span className="text-slate-400">▫ {isEn ? 'Normal' : 'Bình thường'}</span>
      </div>
    </div>
  );
}
