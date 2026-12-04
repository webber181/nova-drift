// Steering: the waypoint autopilot (click a planet on the star map) and the demo pilot that flies the ?shot scenes.
import { NEED, SCAN, SHIP, STAR_HEAT } from './config.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Where to park beside planet p: the point inside scan range on the ship's side. */
export function parkPoint(ship, p) {
  const dx = ship.x - p.x, dy = ship.y - p.y, d = Math.hypot(dx, dy) || 1, k = p.r + SCAN.range * 0.55;
  return { x: p.x + (dx / d) * k, y: p.y + (dy / d) * k };
}

export const dockPoint = (station) => ({ x: station.x, y: station.y - station.r - 34 });

/** Controls that fly the ship to (tx, ty), braking to stop `arrive` short and swerving around rocks, planets and the star. */
export function steer(state, tx, ty, arrive = 30) {
  const s = state.ship, sec = state.sector;
  const dx = tx - s.x, dy = ty - s.y, dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist, uy = dy / dist;
  const want = Math.min(SHIP.maxSpeed * 0.95, Math.sqrt(2 * SHIP.reverse * 0.7 * Math.max(0, dist - arrive)));
  let vx = ux * want, vy = uy * want;
  const look = Math.min(dist, 560);
  const avoid = (o, pad) => {
    const ox = o.x - s.x, oy = o.y - s.y, along = ox * ux + oy * uy;
    if (along < -o.r || along > look + o.r) return;
    const lat = -ox * uy + oy * ux, clearR = o.r + pad;
    if (Math.abs(lat) > clearR) return;
    const k = ((clearR - Math.abs(lat)) / clearR) * Math.max(want, 160) * 1.3 * (lat >= 0 ? -1 : 1);
    vx += -uy * k;
    vy += ux * k;
  };
  for (const a of sec.asteroids) if (Math.abs(a.x - s.x) < 700 && Math.abs(a.y - s.y) < 700) avoid(a, 46);
  for (const p of sec.planets) avoid(p, 60);
  avoid({ x: 0, y: 0, r: STAR_HEAT }, 80);
  const ex = vx - s.vx, ey = vy - s.vy, err = Math.hypot(ex, ey);
  const ctl = { thrust: 0, turn: 0, boost: false };
  if (err < 10) return ctl;
  let diff = wrap(Math.atan2(ey, ex) - s.angle);
  if (Math.abs(diff) > 2.3 && err < 260) {
    diff = wrap(diff + Math.PI);
    ctl.thrust = Math.abs(diff) < 0.6 ? -Math.min(1, err / 80) : 0;
  } else ctl.thrust = Math.abs(diff) < 0.45 ? Math.min(1, err / 70) : 0;
  ctl.turn = clamp(diff * 4, -1, 1);
  ctl.boost = dist > 2600 && Math.abs(diff) < 0.15 && s.boost > 50;
  return ctl;
}

const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** One step of the demo pilot: survey the nearest world, grab what is needed on the way, refuel, go home. */
export function demoPilot(state) {
  const s = state.ship, sec = state.sector, st = sec.station;
  const ctl = { thrust: 0, turn: 0, boost: false, scan: false, refine: false, rescue: false };
  if (state.stranded && state.gas === 0) return { ...ctl, rescue: true };
  if (s.fuel < 28 && state.gas > 0) ctl.refine = true;
  const need = { ore: state.ore < NEED.ore + 1, gas: state.gas < NEED.gas + 1, relic: state.relic < NEED.relic };
  const todo = sec.planets.filter((p) => !p.scanned);
  const wanting = (todo.length ? false : need.ore || need.gas || need.relic);
  if (s.docked && (s.fuel < 96 || s.hull < 94) && (todo.length || wanting)) return ctl;
  const homeward = (s.fuel < 24 && state.gas === 0) || s.hull < 35 || (!todo.length && !wanting);
  const go = (p, arrive) => Object.assign(ctl, steer(state, p.x, p.y, arrive));
  if (homeward) return go(dockPoint(st), 10);
  // Grab a nearby needed node on the way.
  const pool = sec.nodes.filter((n) => !n.taken && need[n.type] && (n.known || n.type !== 'relic' || !sec.nodes.some((m) => m.type === 'relic' && m.known && !m.taken)));
  let best = null, bd = todo.length ? 650 * 650 : Infinity;
  for (const n of pool) {
    const d = d2(n, s);
    if (d < bd) { bd = d; best = n; }
  }
  if (best) return go(best, -60);
  if (!todo.length) return go(dockPoint(st), 10);
  let p = todo[0];
  for (const q of todo) if (d2(q, s) < d2(p, s)) p = q;
  const pp = parkPoint(s, p);
  go(pp, 10);
  ctl.scan = Math.hypot(s.x - p.x, s.y - p.y) - p.r < SCAN.range;
  return ctl;
}
