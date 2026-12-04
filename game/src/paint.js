// Shared drawing helpers: colour, fonts, glows, HUD panels, bars and text.
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, "Helvetica Neue", Arial, sans-serif';
export const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace';

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Soft additive glow disc. */
export function glow(ctx, x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(0.4, rgba(color, a * 0.35));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Dark translucent instrument panel with a lit top edge. */
export function panel(ctx, x, y, w, h, accent = '#5fd4ff', alpha = 0.72) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `rgba(14,22,44,${alpha})`);
  g.addColorStop(1, `rgba(6,10,24,${alpha + 0.08})`);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba(accent, 0.35);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 0.5);
  ctx.lineTo(x + w - 12, y + 0.5);
  ctx.strokeStyle = rgba(accent, 0.9);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function text(ctx, str, x, y, size, color, align = 'left', weight = 600, font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

/** Labelled gauge: LABEL [=====    ] value. */
export function bar(ctx, x, y, w, label, frac, color, value, warn) {
  text(ctx, label, x, y, 13, warn ? '#ff8a7a' : '#c9d6ff', 'left', 700);
  const bx = x + 56, bw = w - 56 - 44, h = 12;
  roundRect(ctx, bx, y - h / 2, bw, h, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  const f = Math.max(0, Math.min(1, frac));
  if (f > 0) {
    roundRect(ctx, bx, y - h / 2, Math.max(8, bw * f), h, 4);
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, rgba(color, 0.75));
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 1; i < 10; i++) ctx.fillRect(bx + (bw * i) / 10, y - h / 2, 1, h);
  text(ctx, value, x + w, y, 14, '#ffffff', 'right', 700, MONO);
}
