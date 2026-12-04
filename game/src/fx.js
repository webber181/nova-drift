// Particles, shock rings and floating text. They live in the world state and roll the world's
// seeded rng, so a replayed run (and every ?shot scene) paints the same sparks.
import { TAU } from './config.js';

const MAX_PARTS = 800;

export const createFx = () => ({ parts: [], rings: [], texts: [] });

export function burst(fx, rng, x, y, color, n, speed, life, size = 3) {
  for (let i = 0; i < n && fx.parts.length < MAX_PARTS; i++) {
    const a = rng.range(0, TAU), v = speed * rng.range(0.2, 1);
    const l = life * rng.range(0.5, 1);
    fx.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: l, max: l, color, size: size * rng.range(0.6, 1.4) });
  }
}

/** Engine plume from the two nozzles (or nose jets when braking). */
export function exhaust(fx, rng, ship) {
  if (fx.parts.length >= MAX_PARTS) return;
  const fwd = ship.thrusting > 0, back = ship.angle + (fwd ? Math.PI : 0);
  const n = ship.boosting ? 3 : fwd ? 2 : 1;
  const cx = Math.cos(ship.angle), cy = Math.sin(ship.angle);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, off = fwd ? -20 : 18;
    const a = back + rng.range(-0.18, 0.18), sp = rng.range(150, 260) * (ship.boosting ? 1.7 : fwd ? 1 : 0.6);
    const l = rng.range(0.35, 0.6) * (ship.boosting ? 1.4 : 1);
    fx.parts.push({
      x: ship.x + cx * off - cy * 7 * side, y: ship.y + cy * off + cx * 7 * side,
      vx: ship.vx * 0.4 + Math.cos(a) * sp, vy: ship.vy * 0.4 + Math.sin(a) * sp,
      life: l, max: l, color: ship.boosting ? '#8fd6ff' : fwd ? '#ffad42' : '#ffe2a8', size: ship.boosting ? 4.5 : 3.4,
    });
  }
}

export const ring = (fx, x, y, color, maxR, life) => fx.rings.push({ x, y, color, r: 0, maxR, life, max: life });
export const floatText = (fx, x, y, text, color) => fx.texts.push({ x, y, text, color, life: 1.9, max: 1.9 });

export function updateFx(fx, dt) {
  const drag = Math.exp(-1.2 * dt);
  let j = 0;
  for (const p of fx.parts) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= drag;
    p.vy *= drag;
    fx.parts[j++] = p;
  }
  fx.parts.length = j;
  fx.rings = fx.rings.filter((r) => (r.life -= dt) > 0 && ((r.r = r.maxR * (1 - r.life / r.max)), true));
  fx.texts = fx.texts.filter((t) => (t.life -= dt) > 0 && ((t.y -= 34 * dt), true));
}
