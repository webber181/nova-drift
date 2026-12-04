// Deep-space backdrop: a seeded nebula painted once offscreen, plus three tiled star layers at different parallax depths.
import { createRng, hashSeed } from './rng.js';
import { glow, makeCanvas, rgba } from './paint.js';
import { TAU } from './config.js';

const PALETTES = [
  ['#6a1fa0', '#1b55b8', '#d0367a', '#0c8a9a'],
  ['#0f6a8a', '#7a23a0', '#1d9f7a', '#c0407a'],
  ['#9a2a5a', '#3a2aaa', '#e0703a', '#1a7aaa'],
  ['#2a40b0', '#8a2a9a', '#1a9ab0', '#d06a9a'],
];
const STAR_TINTS = ['#ffffff', '#d6e4ff', '#fff0d0', '#ffd6d0', '#c4ecff'];
const TILE = 1024;
const PARALLAX = [0.1, 0.25, 0.5];
const NEB_PARALLAX = 0.025;

function starTile(rng, layer) {
  const c = makeCanvas(TILE, TILE), g = c.getContext('2d');
  const count = [520, 190, 55][layer];
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, TILE), y = rng.range(0, TILE);
    const r = [rng.range(0.4, 0.9), rng.range(0.7, 1.3), rng.range(1.1, 2)][layer];
    const col = rng.pick(STAR_TINTS);
    g.globalAlpha = rng.range(0.35, 1);
    if (layer === 2) {
      glow(g, x, y, r * 7, col, 0.5);
      if (rng.chance(0.35)) {
        g.fillStyle = rgba(col, 0.5);
        g.fillRect(x - r * 9, y - 0.5, r * 18, 1);
        g.fillRect(x - 0.5, y - r * 9, 1, r * 18);
      }
    }
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  return c;
}

export function buildBackdrop(seed) {
  const rng = createRng(hashSeed(seed, 5));
  const pal = rng.pick(PALETTES);
  const W = 2048, H = 1536;
  const neb = makeCanvas(W, H), g = neb.getContext('2d');
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#060418');
  bg.addColorStop(0.5, '#0b0b24');
  bg.addColorStop(1, '#030714');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const tilt = rng.range(-0.35, 0.35), ph = rng.range(0, TAU);
  const bandY = (x) => H / 2 + Math.sin((x / W) * Math.PI * 1.4 + ph) * H * 0.18 + (x - W / 2) * tilt;
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) {
    const x = rng.range(-150, W + 150), y = bandY(x) + rng.range(-1, 1) * rng.range(0, H * 0.24);
    const r = rng.range(90, 460), col = rng.pick(pal);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, rgba(col, rng.range(0.05, 0.15)));
    grd.addColorStop(0.6, rgba(col, 0.03));
    grd.addColorStop(1, rgba(col, 0));
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 14; i++) {
    const x = rng.range(0, W), y = bandY(x) + rng.range(-60, 60);
    glow(g, x, y, rng.range(40, 120), '#ffe6f6', rng.range(0.05, 0.12));
  }
  // Dark dust lanes cut through the glow.
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 70; i++) {
    const x = rng.range(-100, W + 100), y = bandY(x) + rng.range(-90, 90) + 40;
    const r = rng.range(30, 150), grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(3,2,10,0.35)');
    grd.addColorStop(1, 'rgba(3,2,10,0)');
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Faint far galaxies.
  for (let i = 0; i < 4; i++) {
    const x = rng.range(100, W - 100), y = rng.range(100, H - 100), r = rng.range(18, 34);
    g.save();
    g.translate(x, y);
    g.rotate(rng.range(0, TAU));
    g.scale(1, rng.range(0.3, 0.55));
    glow(g, 0, 0, r, rng.pick(['#ffd8a8', '#c8d8ff']), 0.35);
    g.restore();
  }
  return { neb, layers: [0, 1, 2].map((i) => starTile(rng, i)) };
}

/** Paint the backdrop in screen space for a camera centred on (cx, cy). */
export function drawBackdrop(ctx, bd, cx, cy, w, h) {
  const W = bd.neb.width, H = bd.neb.height;
  const s = Math.max(1, (w + 320) / W, (h + 320) / H);
  ctx.drawImage(bd.neb, (w - W * s) / 2 - cx * NEB_PARALLAX, (h - H * s) / 2 - cy * NEB_PARALLAX, W * s, H * s);
  bd.layers.forEach((tile, i) => {
    const ox = -((((cx * PARALLAX[i]) % TILE) + TILE) % TILE), oy = -((((cy * PARALLAX[i]) % TILE) + TILE) % TILE);
    for (let x = ox; x < w; x += TILE) for (let y = oy; y < h; y += TILE) ctx.drawImage(tile, x, y);
  });
}
