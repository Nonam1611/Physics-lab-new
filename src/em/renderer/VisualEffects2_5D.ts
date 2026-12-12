/**
 * Pure 2.5D Canvas 2D visual primitives (oblique depth extrusions, gradients, contact shadows,
 * lighting glow). Strictly 2D Canvas API only — zero 3D geometry.
 */

export function drawExtrudedRect25D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
  frontFill: string | CanvasGradient,
  topFill: string,
  sideFill: string,
  strokeColor = '#475569'
) {
  // Cast ground shadow first
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 5, w + dx * 0.4, h + 3, 4);
  ctx.fill();
  ctx.restore();

  // Top depth bevel
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineTo(x + w + dx, y + dy);
  ctx.lineTo(x + w, y);
  ctx.closePath();
  ctx.fillStyle = topFill;
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Right depth face
  ctx.beginPath();
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + w + dx, y + dy);
  ctx.lineTo(x + w + dx, y + h + dy);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fillStyle = sideFill;
  ctx.fill();
  ctx.stroke();

  // Front face
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.fillStyle = frontFill;
  ctx.fill();
  ctx.stroke();
}

export function drawBattery25D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  emfV: number
) {
  const w = 44;
  const h = 58;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;

  // Copper top cell + dark slate body
  drawExtrudedRect25D(ctx, x, y + 16, w, h - 16, 7, -4, '#1E293B', '#475569', '#0F172A', '#0F172A');
  drawExtrudedRect25D(ctx, x, y, w, 16, 7, -4, '#D97706', '#FCD34D', '#B45309', '#78350F');

  // Positive terminal cap
  ctx.fillStyle = '#94A3B8';
  ctx.strokeStyle = '#334155';
  ctx.fillRect(cx - 8, y - 7, 16, 7);
  ctx.strokeRect(cx - 8, y - 7, 16, 7);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('+', cx, y + 12);
  ctx.fillText('−', cx, y + h - 8);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillText(`${emfV.toFixed(0)}V`, cx, y + 34);
}

export function drawResistor25D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
  ohms: number,
  active: boolean,
  isSelectedProbe: boolean
) {
  const w = 58;
  const h = 22;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;

  if (isSelectedProbe) {
    ctx.save();
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x - 6, y - 8, w + 18, h + 16);
    ctx.restore();
  }

  drawExtrudedRect25D(
    ctx,
    x,
    y,
    w,
    h,
    6,
    -4,
    active ? '#FEF3C7' : '#F1F5F9',
    '#FFFBEB',
    active ? '#FDE68A' : '#CBD5E1',
    active ? '#B45309' : '#64748B'
  );

  // Color bands
  const bands = ['#DC2626', '#7C3AED', '#B45309'];
  bands.forEach((col, i) => {
    ctx.fillStyle = active ? col : '#94A3B8';
    ctx.fillRect(x + 12 + i * 11, y + 1, 4, h - 2);
  });

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${label} (${ohms.toFixed(1)}Ω)`, cx, y + h + 15);
}

export function drawLamp25D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
  ohms: number,
  glowFraction: number,
  isSelectedProbe: boolean
) {
  const r = 18;
  if (isSelectedProbe) {
    ctx.save();
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(cx - r - 8, cy - r - 8, r * 2 + 16, r * 2 + 24);
    ctx.restore();
  }

  // Halo radial lighting when illuminated
  if (glowFraction > 0.02) {
    const glowR = r + 18 + glowFraction * 20;
    const halo = ctx.createRadialGradient(cx, cy - 2, 4, cx, cy - 2, glowR);
    halo.addColorStop(0, `rgba(251, 191, 36, ${Math.min(0.65, 0.25 + glowFraction * 0.38).toFixed(2)})`);
    halo.addColorStop(0.55, `rgba(245, 158, 11, ${Math.min(0.28, glowFraction * 0.18).toFixed(2)})`);
    halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.beginPath();
    ctx.arc(cx, cy - 2, glowR, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();
  }

  // Contact shadow & brass base
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.ellipse(cx + 3, cy + r + 5, 16, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  drawExtrudedRect25D(ctx, cx - 10, cy + 10, 20, 10, 4, -3, '#94A3B8', '#CBD5E1', '#64748B', '#334155');

  // Glass bulb sphere
  const bulbGrad = ctx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy - 2, r);
  if (glowFraction > 0.03) {
    bulbGrad.addColorStop(0, '#FFFFFF');
    bulbGrad.addColorStop(0.5, '#FDE68A');
    bulbGrad.addColorStop(1, '#F59E0B');
  } else {
    bulbGrad.addColorStop(0, '#FFFFFF');
    bulbGrad.addColorStop(0.65, '#F8FAFC');
    bulbGrad.addColorStop(1, '#CBD5E1');
  }
  ctx.beginPath();
  ctx.arc(cx, cy - 2, r, 0, Math.PI * 2);
  ctx.fillStyle = bulbGrad;
  ctx.fill();
  ctx.strokeStyle = glowFraction > 0.03 ? '#B45309' : '#64748B';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Filament coil
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy + 8);
  ctx.lineTo(cx - 4, cy - 4);
  ctx.lineTo(cx, cy + 1);
  ctx.lineTo(cx + 4, cy - 4);
  ctx.lineTo(cx + 6, cy + 8);
  ctx.strokeStyle = glowFraction > 0.03 ? '#B45309' : '#64748B';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${label} (${ohms.toFixed(1)}Ω)`, cx, cy + r + 17);
}

export function drawSwitch25D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  closed: boolean,
  label: string
) {
  // Terminal posts
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;

  const x1 = x - 14;
  const x2 = x + 14;
  ctx.beginPath();
  ctx.arc(x1, y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x2, y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Blade
  ctx.beginPath();
  ctx.moveTo(x1, y);
  if (closed) {
    ctx.lineTo(x2, y);
    ctx.strokeStyle = '#0E7E66';
  } else {
    ctx.lineTo(x2 - 3, y - 16);
    ctx.strokeStyle = '#DC2626';
  }
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = closed ? '#0E7E66' : '#DC2626';
  ctx.font = '700 9.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - 19);
}

export function drawMagnet25D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  polarity: 1 | -1 = 1
) {
  const half = w * 0.5;
  const xLeft = cx - half;
  const yTop = cy - h * 0.5;
  const dx = 9;
  const dy = -5;

  // Left half (S if polarity = 1, N if polarity = -1)
  const leftNorth = polarity === -1;
  drawExtrudedRect25D(
    ctx,
    xLeft,
    yTop,
    half,
    h,
    dx,
    dy,
    leftNorth ? '#DC2626' : '#1D4ED8',
    leftNorth ? '#FCA5A5' : '#93C5FD',
    leftNorth ? '#991B1B' : '#1E3A8A',
    '#0F172A'
  );
  // Right half
  drawExtrudedRect25D(
    ctx,
    cx,
    yTop,
    half,
    h,
    dx,
    dy,
    leftNorth ? '#1D4ED8' : '#DC2626',
    leftNorth ? '#93C5FD' : '#FCA5A5',
    leftNorth ? '#1E3A8A' : '#991B1B',
    '#0F172A'
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(leftNorth ? 'N' : 'S', xLeft + half * 0.5, cy);
  ctx.fillText(leftNorth ? 'S' : 'N', cx + half * 0.5, cy);
  ctx.textBaseline = 'alphabetic';
}

export function drawCopperCoil25D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  coilW: number,
  coilH: number,
  turnsVis: number,
  currentNorm: number // -1..1 for visual glow/arrow
) {
  const n = Math.max(4, Math.min(12, turnsVis));
  const halfW = coilW * 0.5;
  const halfH = coilH * 0.5;

  // Back arcs first (depth pass)
  for (let i = 0; i < n; i++) {
    const lx = cx - halfW + ((i + 0.5) / n) * coilW;
    ctx.beginPath();
    ctx.ellipse(lx, cy, 7, halfH, 0, Math.PI * 0.5, Math.PI * 1.5);
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }

  // Front copper windings
  for (let i = 0; i < n; i++) {
    const lx = cx - halfW + ((i + 0.5) / n) * coilW;
    ctx.beginPath();
    ctx.ellipse(lx, cy, 7, halfH, 0, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.strokeStyle = Math.abs(currentNorm) > 0.05 ? '#D97706' : '#B45309';
    ctx.lineWidth = 3.8;
    ctx.stroke();
  }

  // Induced current direction indicator chevrons along front coil face
  if (Math.abs(currentNorm) > 0.04) {
    const dirUp = currentNorm > 0;
    const midX = cx;
    ctx.fillStyle = currentNorm > 0 ? '#1D4ED8' : '#DC2626';
    ctx.beginPath();
    if (dirUp) {
      ctx.moveTo(midX, cy - 10);
      ctx.lineTo(midX - 5, cy);
      ctx.lineTo(midX + 5, cy);
    } else {
      ctx.moveTo(midX, cy + 10);
      ctx.lineTo(midX - 5, cy);
      ctx.lineTo(midX + 5, cy);
    }
    ctx.closePath();
    ctx.fill();
  }
}
