import type {
  CompoundStructuralDiagram,
  DiagramAtomNode,
  DiagramBondEdge,
  IonicBlockSpec,
} from '../compoundAnalytics';

interface IonicStructuralDiagramProps {
  diagram: CompoundStructuralDiagram;
  isLight?: boolean;
}

function renderLonePairDots(
  x: number,
  y: number,
  count: number,
  dotColor: string
) {
  if (!count || count <= 0) return null;
  const offsets: Array<[number, number, number, number]> = [
    [0, -16, -3.5, 0], // top pair
    [0, 16, -3.5, 0],  // bottom pair
    [17, 0, 0, -3.5],  // right pair
    [-17, 0, 0, -3.5], // left pair
  ];
  return offsets.slice(0, Math.min(4, count)).map(([ox, oy, dx, dy], idx) => (
    <g key={idx}>
      <circle cx={x + ox + dx} cy={y + oy + dy} r={1.8} fill={dotColor} />
      <circle cx={x + ox - dx} cy={y + oy - dy} r={1.8} fill={dotColor} />
    </g>
  ));
}

function renderBonds(
  bonds: DiagramBondEdge[],
  nodesById: Map<string, DiagramAtomNode>,
  strokeColor: string,
  offsetX = 0,
  offsetY = 0
) {
  return bonds.map((b, idx) => {
    const a = nodesById.get(b.from);
    const c = nodesById.get(b.to);
    if (!a || !c) return null;

    const x1 = a.x + offsetX;
    const y1 = a.y + offsetY;
    const x2 = c.x + offsetX;
    const y2 = c.y + offsetY;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    // Trim endpoints cleanly around atom symbols
    const pad = 12;
    const sx = x1 + ux * pad;
    const sy = y1 + uy * pad;
    const ex = x2 - ux * pad;
    const ey = y2 - uy * pad;

    if (b.isDative) {
      const mx = ex - ux * 5;
      const my = ey - uy * 5;
      return (
        <g key={idx}>
          <line
            x1={sx}
            y1={sy}
            x2={ex}
            y2={ey}
            stroke="#38BDF8"
            strokeWidth={1.8}
          />
          <polygon
            points={`${ex},${ey} ${mx + nx * 3.5},${my + ny * 3.5} ${mx - nx * 3.5},${my - ny * 3.5}`}
            fill="#38BDF8"
          />
        </g>
      );
    }

    if (b.order === 2) {
      const sep = 2.6;
      return (
        <g key={idx}>
          <line
            x1={sx + nx * sep}
            y1={sy + ny * sep}
            x2={ex + nx * sep}
            y2={ey + ny * sep}
            stroke={strokeColor}
            strokeWidth={1.7}
          />
          <line
            x1={sx - nx * sep}
            y1={sy - ny * sep}
            x2={ex - nx * sep}
            y2={ey - ny * sep}
            stroke={strokeColor}
            strokeWidth={1.7}
            strokeDasharray={b.aromatic ? '3 2.5' : undefined}
          />
        </g>
      );
    }

    if (b.order === 3) {
      const sep = 3.2;
      return (
        <g key={idx}>
          <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={strokeColor} strokeWidth={1.6} />
          <line
            x1={sx + nx * sep}
            y1={sy + ny * sep}
            x2={ex + nx * sep}
            y2={ey + ny * sep}
            stroke={strokeColor}
            strokeWidth={1.5}
          />
          <line
            x1={sx - nx * sep}
            y1={sy - ny * sep}
            x2={ex - nx * sep}
            y2={ey - ny * sep}
            stroke={strokeColor}
            strokeWidth={1.5}
          />
        </g>
      );
    }

    return (
      <line
        key={idx}
        x1={sx}
        y1={sy}
        x2={ex}
        y2={ey}
        stroke={strokeColor}
        strokeWidth={1.8}
      />
    );
  });
}

function renderNodes(
  nodes: DiagramAtomNode[],
  textBg: string,
  textFg: string,
  dotColor: string,
  offsetX = 0,
  offsetY = 0
) {
  return nodes.map((n) => {
    const cx = n.x + offsetX;
    const cy = n.y + offsetY;
    const symbolColor = n.symbol === 'H' || n.symbol === 'C' || n.symbol.startsWith('CH')
      ? textFg
      : n.color;

    return (
      <g key={n.id}>
        <circle cx={cx} cy={cy} r={11.5} fill={textBg} />
        {n.lonePairs ? renderLonePairDots(cx, cy, n.lonePairs, dotColor) : null}
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          fontSize={n.symbol.length > 2 ? 11 : 13}
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fill={symbolColor}
        >
          {n.symbol}
        </text>
        {n.chargeLabel ? (
          <text
            x={cx + 10}
            y={cy - 6}
            fontSize={10}
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fill="#F59E0B"
          >
            {n.chargeLabel}
          </text>
        ) : null}
      </g>
    );
  });
}

function renderIonicBlock(
  block: IonicBlockSpec,
  xOffset: number,
  maxBlockH: number,
  textBg: string,
  textFg: string,
  bondStroke: string,
  dotColor: string
) {
  const yOffset = (maxBlockH - block.height) / 2 + 12;
  const nodesById = new Map(block.nodes.map((n) => [n.id, n]));
  const coeffW = block.coefficient > 1 ? 16 : 0;
  const bx = xOffset + coeffW;
  const bw = block.width;
  const bh = block.height;
  const isCat = block.role === 'cation';
  const bracketColor = isCat ? '#38BDF8' : '#A78BFA';

  return (
    <g key={`${block.role}_${xOffset}`}>
      {block.coefficient > 1 && (
        <text
          x={xOffset + 4}
          y={yOffset + bh / 2 + 5}
          fontSize={15}
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fill={textFg}
        >
          {block.coefficient}
        </text>
      )}
      {/* Left square bracket */}
      <path
        d={`M ${bx + 8} ${yOffset + 4} L ${bx + 2} ${yOffset + 4} L ${bx + 2} ${yOffset + bh - 4} L ${bx + 8} ${yOffset + bh - 4}`}
        fill="none"
        stroke={bracketColor}
        strokeWidth={1.8}
      />
      {/* Right square bracket */}
      <path
        d={`M ${bx + bw - 8} ${yOffset + 4} L ${bx + bw - 2} ${yOffset + 4} L ${bx + bw - 2} ${yOffset + bh - 4} L ${bx + bw - 8} ${yOffset + bh - 4}`}
        fill="none"
        stroke={bracketColor}
        strokeWidth={1.8}
      />
      {/* Net charge badge at top right of closing bracket */}
      <text
        x={bx + bw + 3}
        y={yOffset + 12}
        fontSize={12}
        fontWeight="700"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        fill={isCat ? '#22D3EE' : '#F472B6'}
      >
        {block.chargeText}
      </text>

      {/* Internal structure inside the bracket */}
      {renderBonds(block.bonds, nodesById, bondStroke, bx, yOffset)}
      {renderNodes(block.nodes, textBg, textFg, dotColor, bx, yOffset)}
    </g>
  );
}

export function IonicStructuralDiagram({ diagram, isLight = false }: IonicStructuralDiagramProps) {
  const textBg = isLight ? '#F8FAFC' : '#080F1D';
  const textFg = isLight ? '#0F172A' : '#E2E8F0';
  const bondStroke = isLight ? '#334155' : '#CBD5E1';
  const dotColor = isLight ? '#0284C7' : '#22D3EE';

  if (diagram.ionicBlocks && diagram.ionicBlocks.length === 2) {
    const [cat, an] = diagram.ionicBlocks;
    const maxH = Math.max(cat.height, an.height);
    const catCoeffW = cat.coefficient > 1 ? 16 : 0;
    const xCat = 12;
    const xAn = xCat + catCoeffW + cat.width + 32;
    const totalW = Math.max(diagram.viewWidth, xAn + (an.coefficient > 1 ? 16 : 0) + an.width + 30);

    return (
      <svg
        viewBox={`0 0 ${totalW} ${maxH + 26}`}
        className="w-full max-h-[210px] select-none"
        role="img"
        aria-label={`Công thức cấu tạo ion của ${diagram.formulaSubscript}`}
      >
        {renderIonicBlock(cat, xCat, maxH, textBg, textFg, bondStroke, dotColor)}
        {/* Electrostatic attraction dotted bridge */}
        <line
          x1={xCat + catCoeffW + cat.width + 10}
          y1={maxH / 2 + 12}
          x2={xAn - 4}
          y2={maxH / 2 + 12}
          stroke="#94A3B8"
          strokeWidth={1.4}
          strokeDasharray="2.5 2.5"
        />
        {renderIonicBlock(an, xAn, maxH, textBg, textFg, bondStroke, dotColor)}
      </svg>
    );
  }

  const nodes = diagram.covalentNodes ?? [];
  const bonds = diagram.covalentBonds ?? [];
  const nodesById = new Map(nodes.map((n) => [n.id, n]));

  return (
    <svg
      viewBox={`0 0 ${diagram.viewWidth} ${diagram.viewHeight}`}
      className="w-full max-h-[210px] select-none"
      role="img"
      aria-label={`Công thức cấu tạo của ${diagram.formulaSubscript}`}
    >
      {renderBonds(bonds, nodesById, bondStroke)}
      {renderNodes(nodes, textBg, textFg, dotColor)}
    </svg>
  );
}
