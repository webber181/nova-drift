// Planet art: each world's surface, terminator shading and atmosphere are painted once into a canvas;
// rings and moons are drawn live around it every frame.
import { createRng } from './rng.js';
import { glow, makeCanvas, rgba } from './paint.js';
import { TAU } from './config.js';

const PAD = 0.42;

function blobs(g, rng, R, n, color, alpha, size) {
  for (let i = 0; i < n; i++) {
    let x = rng.range(-R, R), y = rng.range(-R, R);
    g.fillStyle = rgba(color, alpha);
    for (let k = rng.int(5, 14); k > 0; k--) {
      g.beginPath();
      g.arc(x, y, rng.range(size * 0.4, size), 0, TAU);
      g.fill();
      x += rng.range(-size, size);
      y += rng.range(-size, size) * 0.7;
    }
  }
}

function bands(g, rng, R, cols, storm) {
  let y = -R;
  while (y < R) {
    const h = rng.range(R * 0.04, R * 0.16), amp = rng.range(1, R * 0.03), f = rng.range(0.02, 0.06), ph = rng.range(0, TAU);
    g.fillStyle = rgba(rng.pick(cols), rng.range(0.25, 0.7));
    g.beginPath();
    for (let x = -R; x <= R; x += 6) g.lineTo(x, y + Math.sin(x * f + ph) * amp);
    for (let x = R; x >= -R; x -= 6) g.lineTo(x, y + h + Math.sin(x * f + ph + 1) * amp);
    g.fill();
    y += h * rng.range(0.6, 1);
  }
  if (storm) {
    const sx = rng.range(-R * 0.4, R * 0.3), sy = rng.range(-R * 0.4, R * 0.4);
    g.save();
    g.translate(sx, sy);
    g.scale(1, 0.55);
    glow(g, 0, 0, R * 0.26, storm, 0.9);
    g.strokeStyle = rgba('#fff2dc', 0.35);
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, R * 0.14, 0, TAU);
    g.stroke();
    g.restore();
  }
}

function clouds(g, rng, R, n) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    g.strokeStyle = `rgba(255,255,255,${rng.range(0.15, 0.45)})`;
    g.lineWidth = rng.range(R * 0.03, R * 0.08);
    const r = rng.range(R * 0.2, R * 1.1), a = rng.range(0, TAU);
    g.beginPath();
    g.ellipse(rng.range(-R, R) * 0.5, rng.range(-R, R) * 0.5, r, r * 0.35, rng.range(-0.3, 0.3), a, a + rng.range(0.5, 1.6));
    g.stroke();
  }
}

function craters(g, rng, R, n, dark, light) {
  for (let i = 0; i < n; i++) {
    const x = rng.range(-R, R), y = rng.range(-R, R), r = rng.range(R * 0.03, R * 0.12);
    g.fillStyle = rgba(dark, 0.45);
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.strokeStyle = rgba(light, 0.35);
    g.lineWidth = r * 0.25;
    g.beginPath();
    g.arc(x - r * 0.1, y - r * 0.1, r, Math.PI * 0.9, Math.PI * 1.9);
    g.stroke();
  }
}

const SURFACE = {
  gas: (g, rng, R, c) => bands(g, rng, R, c, '#c4562c'),
  ice: (g, rng, R, c) => bands(g, rng, R, [c[1], c[2], '#3a9ac0'], null),
  ocean(g, rng, R, c) {
    blobs(g, rng, R, 5, '#3f8a4a', 0.85, R * 0.1);
    blobs(g, rng, R, 3, '#d8c27c', 0.6, R * 0.05);
    clouds(g, rng, R, 22);
  },
  jungle(g, rng, R, c) {
    blobs(g, rng, R, 4, '#0f3f72', 0.9, R * 0.14);
    blobs(g, rng, R, 6, c[2], 0.35, R * 0.07);
    clouds(g, rng, R, 16);
  },
  lava(g, rng, R, c) {
    blobs(g, rng, R, 5, '#3a0c06', 0.8, R * 0.12);
    g.strokeStyle = c[2];
    g.shadowColor = '#ff5a00';
    g.shadowBlur = 10;
    for (let i = 0; i < 14; i++) {
      g.lineWidth = rng.range(1.5, 4);
      let x = rng.range(-R, R), y = rng.range(-R, R);
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) g.lineTo((x += rng.range(-R, R) * 0.2), (y += rng.range(-R, R) * 0.2));
      g.stroke();
    }
    g.shadowBlur = 0;
    blobs(g, rng, R, 4, '#ffb347', 0.5, R * 0.04);
  },
  desert(g, rng, R, c) {
    bands(g, rng, R, [c[0], c[2]], null);
    craters(g, rng, R, 18, c[0], c[2]);
  },
  crystal(g, rng, R, c) {
    for (let i = 0; i < 46; i++) {
      const x = rng.range(-R, R), y = rng.range(-R, R), s = rng.range(R * 0.1, R * 0.35);
      g.fillStyle = rgba(rng.pick(c), rng.range(0.25, 0.6));
      g.beginPath();
      g.moveTo(x, y - s);
      g.lineTo(x + s * rng.range(0.4, 0.9), y + s * rng.range(-0.2, 0.6));
      g.lineTo(x - s * rng.range(0.4, 0.9), y + s * rng.range(0, 0.7));
      g.fill();
    }
    for (let i = 0; i < 30; i++) glow(g, rng.range(-R, R), rng.range(-R, R), rng.range(3, 9), '#ffffff', 0.8);
  },
  toxic(g, rng, R, c) {
    bands(g, rng, R, c, null);
    blobs(g, rng, R, 6, '#4a5a10', 0.5, R * 0.1);
    clouds(g, rng, R, 12);
  },
};

/** Paint planet p (lit from the star at the origin) into its own canvas. */
export function buildPlanetArt(p) {
  const R = p.r, half = R * (1 + PAD), c = makeCanvas(half * 2, half * 2), g = c.getContext('2d');
  const rng = createRng(p.art);
  g.translate(half, half);
  // Atmosphere halo.
  const halo = g.createRadialGradient(0, 0, R * 0.9, 0, 0, R * (1 + PAD));
  halo.addColorStop(0, rgba(p.atmo, 0.55));
  halo.addColorStop(0.25, rgba(p.atmo, 0.22));
  halo.addColorStop(1, rgba(p.atmo, 0));
  g.fillStyle = halo;
  g.fillRect(-half, -half, half * 2, half * 2);
  g.save();
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.clip();
  const base = g.createLinearGradient(-R, -R, R, R);
  base.addColorStop(0, p.c[1]);
  base.addColorStop(1, p.c[0]);
  g.fillStyle = base;
  g.fillRect(-R, -R, R * 2, R * 2);
  g.rotate(rng.range(-0.4, 0.4));
  SURFACE[p.kind](g, rng, R, p.c);
  g.setTransform(1, 0, 0, 1, half, half);
  // Day/night terminator: light from the star.
  const d = Math.hypot(p.x, p.y) || 1, lx = (-p.x / d) * R * 0.5, ly = (-p.y / d) * R * 0.5;
  const sh = g.createRadialGradient(lx, ly, R * 0.05, lx, ly, R * 1.6);
  sh.addColorStop(0, 'rgba(255,248,230,0.22)');
  sh.addColorStop(0.4, 'rgba(0,0,0,0)');
  sh.addColorStop(0.72, 'rgba(2,3,14,0.62)');
  sh.addColorStop(1, 'rgba(2,3,14,0.94)');
  g.fillStyle = sh;
  g.fillRect(-R, -R, R * 2, R * 2);
  // Lit rim.
  g.strokeStyle = rgba(p.atmo, 0.55);
  g.lineWidth = R * 0.07;
  g.beginPath();
  g.arc(0, 0, R, Math.atan2(ly, lx) - 1.3, Math.atan2(ly, lx) + 1.3);
  g.stroke();
  g.restore();
  const ringRng = createRng(p.art ^ 0x5bd1e995);
  const ringBands = p.rings ? Array.from({ length: 9 }, () => ringRng.range(0.08, 0.6)) : null;
  return { canvas: c, half, ringBands };
}

function drawRings(ctx, p, art, front) {
  const rg = p.rings, R = p.r, n = art.ringBands.length;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(rg.tilt);
  ctx.scale(1, 0.3);
  const w = ((rg.outer - rg.inner) * R) / n;
  for (let i = 0; i < n; i++) {
    ctx.strokeStyle = rgba(i % 3 ? p.c[2] : p.atmo, art.ringBands[i]);
    ctx.lineWidth = w * 0.92;
    ctx.beginPath();
    ctx.arc(0, 0, rg.inner * R + w * (i + 0.5), front ? 0 : Math.PI, front ? Math.PI : TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMoons(ctx, p, t, front) {
  for (const m of p.moons) {
    const a = m.ph + t * m.sp, s = Math.sin(a);
    if (s >= 0 !== front) continue;
    const x = p.x + Math.cos(a) * m.d, y = p.y + s * m.d * 0.38;
    const g = ctx.createRadialGradient(x - m.r * 0.4, y - m.r * 0.4, 1, x, y, m.r);
    g.addColorStop(0, '#e8e4f0');
    g.addColorStop(0.6, '#8a8698');
    g.addColorStop(1, '#2a2834');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, m.r, 0, TAU);
    ctx.fill();
  }
}

/** Draw a planet in world space: wide atmospheric glow, back ring and moons, body, front ring and moons. */
export function drawPlanet(ctx, p, art, t) {
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, p.x, p.y, p.r * 2.3, p.atmo, 0.2);
  ctx.globalCompositeOperation = 'source-over';
  if (p.rings) drawRings(ctx, p, art, false);
  drawMoons(ctx, p, t, false);
  ctx.drawImage(art.canvas, p.x - art.half, p.y - art.half);
  if (p.rings) drawRings(ctx, p, art, true);
  drawMoons(ctx, p, t, true);
}
