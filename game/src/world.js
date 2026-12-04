// The rules of a run: flight, collisions, scanning, pickups, solar flares, fuel, docking, rescue and score.
import { CHART_RANGE, DOCK, FLARE, FUEL, NEED, SCAN, SECTOR_R, SHIP, STAR_HEAT, STATION_NAME, STRANDED_SECONDS, VALUE } from './config.js';
import { createRng, hashSeed } from './rng.js';
import { generateSector } from './sector.js';
import { createShip, flyShip, speedOf } from './ship.js';
import { burst, createFx, exhaust, floatText, ring, updateFx } from './fx.js';
import { dockPoint, parkPoint, steer } from './autopilot.js';

const LABEL = { ore: 'ORE', gas: 'GAS', relic: 'RELIC' };
const NODE_COLOR = { ore: '#ffb347', gas: '#5ff0e0', relic: '#d89bff' };

export const scoreOf = (s) => s.survey + s.ore * VALUE.ore + s.gas * VALUE.gas + s.relic * VALUE.relic + s.bonus - s.penalty;
export const timeBonus = (t) => Math.max(0, Math.round(3000 - t * 5));
export const needsMet = (s) => s.ore >= NEED.ore && s.gas >= NEED.gas && s.relic >= NEED.relic;
export const clock = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Is the ship behind a planet as seen from the star (safe from a flare)? */
function shadowOf(s) {
  const sh = s.ship, d = Math.hypot(sh.x, sh.y) || 1;
  for (const p of s.sector.planets) {
    const along = (p.x * sh.x + p.y * sh.y) / d;
    if (along <= 0 || along >= d) continue;
    if (Math.abs(p.x * sh.y - p.y * sh.x) / d < p.r * 1.2) return p;
  }
  return null;
}

export function createWorld(seed) {
  const world = { seed, state: null, reset, step, setWaypoint, finish };

  function reset() {
    const sector = generateSector(seed);
    const dp = dockPoint(sector.station);
    const ship = createShip(dp.x, dp.y, -Math.PI / 2);
    for (const p of sector.planets) p.charted = Math.hypot(p.x - dp.x, p.y - dp.y) < CHART_RANGE + 400;
    world.state = {
      sector, ship, t: 0, status: 'play', reason: '',
      ore: 0, gas: 0, relic: 0, survey: 0, bonus: 0, penalty: 0, rescues: 0, scanned: 0,
      scanId: -1, scanT: 0, tickT: 0, shelter: null, stranded: false, strandT: 0, lowFuel: false,
      flare: { timer: FLARE.first, warn: false, r: -1 }, heat: false, outside: false,
      waypoint: null, card: null, log: [], path: [], pathT: 0,
      fx: createFx(), rng: createRng(hashSeed(seed, 77)), events: [],
    };
    log(world.state, `Survey begins in the ${sector.name}. Six worlds to chart.`, '#9fd8ff');
  }

  function log(s, text, color, key) {
    const last = s.log[s.log.length - 1];
    if (key && last && last.key === key && s.t - last.t < 8) {
      last.n += 1;
      last.t = s.t;
      last.text = `Collected ${LABEL[key]} ×${last.n}`;
      return;
    }
    s.log.push({ t: s.t, text, color, key, n: 1 });
    if (s.log.length > 40) s.log.shift();
  }

  /** Waypoint: {planet: id} or {station: true}. */
  function setWaypoint(wp) {
    const s = world.state;
    s.waypoint = wp;
    if (wp) log(s, `Course set: ${wp.station ? STATION_NAME : s.sector.planets[wp.planet].name}`, '#7fe7ff');
  }

  function finish(status, reason) {
    const s = world.state;
    if (s.status !== 'play') return;
    s.status = status;
    s.reason = reason;
    if (status === 'complete') {
      s.bonus = timeBonus(s.t);
      log(s, `Mission complete. Time bonus +${s.bonus}`, '#ffe28a');
    } else {
      burst(s.fx, s.rng, s.ship.x, s.ship.y, '#ff8a3c', 90, 420, 1.6, 5);
      burst(s.fx, s.rng, s.ship.x, s.ship.y, '#fff1c0', 40, 260, 1.0, 3);
      log(s, reason, '#ff7a6a');
    }
    s.events.push(status);
  }

  function hurt(s, dmg, why) {
    const sh = s.ship;
    sh.hull = Math.max(0, sh.hull - dmg);
    sh.hitT = 0.5;
    floatText(s.fx, sh.x, sh.y - 30, `-${Math.round(dmg)} HULL`, '#ff7a6a');
    if (sh.hull <= 0) finish('destroyed', why);
  }

  function collide(s, o, vx, vy, minImpact, why) {
    const sh = s.ship, dx = sh.x - o.x, dy = sh.y - o.y, d = Math.hypot(dx, dy) || 1, min = o.r + SHIP.radius;
    if (d >= min) return;
    const nx = dx / d, ny = dy / d, vn = (sh.vx - vx) * nx + (sh.vy - vy) * ny;
    sh.x = o.x + nx * min;
    sh.y = o.y + ny * min;
    if (vn >= 0) return;
    sh.vx -= 1.6 * vn * nx;
    sh.vy -= 1.6 * vn * ny;
    const impact = -vn;
    burst(s.fx, s.rng, sh.x - nx * SHIP.radius, sh.y - ny * SHIP.radius, '#c9b8a0', 10 + (impact / 20) | 0, impact * 0.6, 0.8, 2.5);
    if (impact > minImpact && sh.hitT <= 0) {
      hurt(s, Math.min(32, 3 + (impact - minImpact) * 0.09), why);
      s.events.push({ crash: Math.min(1, impact / 400) });
    }
  }

  function completeScan(s, p) {
    const sh = s.ship;
    p.scanned = p.charted = true;
    s.scanned += 1;
    s.survey += p.points;
    s.scanT = 0;
    const perk = {
      fuel: () => (sh.fuel = Math.min(FUEL.max, sh.fuel + 40)),
      hull: () => (sh.hull = Math.min(100, sh.hull + 35)),
      gas: () => (s.gas += 3),
      ore: () => (s.ore += 3),
      chart: () => s.sector.planets.forEach((q) => (q.charted = true)),
      relic: () => s.sector.nodes.forEach((n) => n.type === 'relic' && (n.known = true)),
      boost: () => (sh.boost = sh.boostMax = 140),
    };
    perk[p.perk]();
    log(s, `Scanned ${p.name}: ${p.label} +${p.points}`, p.atmo);
    log(s, p.gain, '#e8ecff');
    s.card = { id: p.id, t: 5 };
    ring(s.fx, p.x, p.y, p.atmo, p.r * 3.2, 1.4);
    burst(s.fx, s.rng, p.x, p.y, p.atmo, 70, 380, 1.5, 4);
    floatText(s.fx, p.x, p.y - p.r - 40, `+${p.points} SURVEY`, '#ffe28a');
    s.events.push('scan');
    if (s.waypoint && s.waypoint.planet === p.id) s.waypoint = null;
    if (s.scanned === s.sector.planets.length) log(s, needsMet(s) ? `All worlds surveyed. Return to ${STATION_NAME}.` : 'All worlds surveyed. Fill the cargo hold.', '#ffe28a');
  }

  function dock(s) {
    const sh = s.ship;
    sh.docked = true;
    sh.vx = sh.vy = 0;
    s.stranded = false;
    if (s.waypoint && s.waypoint.station) s.waypoint = null;
    s.events.push('dock');
    if (s.scanned === s.sector.planets.length && needsMet(s)) finish('complete', 'Mission complete');
    else log(s, `Docked at ${STATION_NAME}: refuel and repair`, '#7fe7ff');
  }

  function step(dt, input) {
    const s = world.state, sh = s.ship, sec = s.sector;
    s.events.length = 0;
    updateFx(s.fx, dt);
    if (s.status !== 'play') return s.events;
    s.t += dt;
    if (s.card && (s.card.t -= dt) <= 0) s.card = null;

    let ctl = input;
    if (s.waypoint && (input.thrust || input.turn)) s.waypoint = null;
    if (s.waypoint) {
      const p = s.waypoint.station ? null : sec.planets[s.waypoint.planet];
      const tp = p ? parkPoint(sh, p) : dockPoint(sec.station);
      ctl = { ...input, ...steer(s, tp.x, tp.y, p ? 20 : 8), boost: input.boost };
    }

    if (input.refine && s.gas > 0 && sh.fuel < FUEL.max - 5) {
      s.gas -= 1;
      sh.fuel = Math.min(FUEL.max, sh.fuel + FUEL.refine);
      floatText(s.fx, sh.x, sh.y - 34, `GAS → FUEL +${FUEL.refine}`, '#5ff0e0');
      log(s, `Refined 1 gas into fuel +${FUEL.refine}`, '#5ff0e0');
      s.events.push('refine');
    }
    if (input.rescue && sh.fuel <= 0 && !sh.docked) {
      const dp = dockPoint(sec.station);
      sh.x = dp.x;
      sh.y = dp.y;
      sh.fuel = 60;
      s.penalty += VALUE.rescue;
      s.rescues += 1;
      s.waypoint = null;
      log(s, `Rescue tug towed you home: -${VALUE.rescue}`, '#ff9a6a');
      dock(s);
      s.events.push('rescue');
    }

    if (sh.docked) {
      sh.undockT = 0;
      if (ctl.thrust > 0) {
        sh.docked = false;
        sh.undockT = 2.5;
        log(s, `Undocked from ${STATION_NAME}`, '#7fe7ff');
      } else {
        const dp = dockPoint(sec.station);
        sh.x += (dp.x - sh.x) * Math.min(1, 4 * dt);
        sh.y += (dp.y - sh.y) * Math.min(1, 4 * dt);
        sh.vx = sh.vy = 0;
        sh.angle += ctl.turn * SHIP.turn * dt;
        sh.fuel = Math.min(FUEL.max, sh.fuel + DOCK.refuel * dt);
        sh.hull = Math.min(100, sh.hull + DOCK.repair * dt);
        sh.boost = Math.min(sh.boostMax, sh.boost + 30 * dt);
        sh.thrusting = 0;
        sh.boosting = false;
      }
    }
    if (!sh.docked) {
      flyShip(sh, ctl, dt);
      sh.undockT = Math.max(0, sh.undockT - dt);
      if (sh.thrusting) exhaust(s.fx, s.rng, sh);
    }
    sh.wake.push(sh.x, sh.y);
    if (sh.wake.length > 90) sh.wake.splice(0, 2);

    // Drifting rocks and nodes.
    for (const a of sec.asteroids) {
      const f = sec.fields[a.field];
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.spin * dt;
      const fx = f.x - a.x, fy = f.y - a.y;
      if (fx * fx + fy * fy > (f.r + 60) ** 2) {
        a.vx += Math.sign(fx) * 12 * dt;
        a.vy += Math.sign(fy) * 12 * dt;
      }
      if (!sh.docked && Math.abs(a.x - sh.x) < a.r + 30 && Math.abs(a.y - sh.y) < a.r + 30) collide(s, a, a.vx, a.vy, 70, 'Hull breached in an asteroid field');
    }
    for (const p of sec.planets) if (!sh.docked) collide(s, p, 0, 0, 140, `Crashed into ${p.name}`);
    if (s.status !== 'play') return s.events;

    for (const n of sec.nodes) {
      if (n.taken) continue;
      n.x = n.hx + Math.cos(s.t * 0.3 + n.ph) * n.amp;
      n.y = n.hy + Math.sin(s.t * 0.23 + n.ph * 1.3) * n.amp;
      const d = Math.hypot(n.x - sh.x, n.y - sh.y);
      if (!n.known && d < 900) {
        n.known = true;
        log(s, 'Relic signature detected nearby', NODE_COLOR.relic);
      }
      if (d < 48) {
        n.taken = true;
        s[n.type] += 1;
        burst(s.fx, s.rng, n.x, n.y, NODE_COLOR[n.type], 34, 240, 0.9, 3.5);
        ring(s.fx, n.x, n.y, NODE_COLOR[n.type], 90, 0.6);
        floatText(s.fx, n.x, n.y - 26, `+1 ${LABEL[n.type]}`, NODE_COLOR[n.type]);
        if (n.type === 'relic') log(s, `Recovered a precursor relic +${VALUE.relic}`, NODE_COLOR.relic);
        else log(s, `Collected ${LABEL[n.type]}`, NODE_COLOR[n.type], n.type);
        s.events.push({ pickup: n.type });
      }
    }

    // Scanning: hold E within range of an unsurveyed world.
    let near = null;
    for (const p of sec.planets) if (!p.scanned && Math.hypot(p.x - sh.x, p.y - sh.y) - p.r < SCAN.range) near = p;
    if (!near || (s.scanId !== -1 && near.id !== s.scanId)) s.scanT = 0;
    s.scanId = near ? near.id : -1;
    if (near && ctl.scan) {
      s.scanT += dt;
      if ((s.tickT -= dt) <= 0) {
        s.tickT = 0.3;
        s.events.push({ tick: s.scanT / SCAN.time });
      }
      if (s.scanT >= SCAN.time) completeScan(s, near);
    } else s.scanT = Math.max(0, s.scanT - dt * 2);

    // The star: heat near it, and flares that sweep outward on a timer.
    const ds = Math.hypot(sh.x, sh.y);
    s.heat = ds < STAR_HEAT;
    if (s.heat && !sh.docked) {
      sh.hull = Math.max(0, sh.hull - 14 * (1 - ds / STAR_HEAT) * dt - 2 * dt);
      if (sh.hull <= 0) finish('destroyed', `Burned up near ${sec.star.name}`);
    }
    s.shelter = shadowOf(s);
    const f = s.flare;
    if (f.r < 0) {
      f.timer -= dt;
      if (!f.warn && f.timer <= FLARE.warn) {
        f.warn = true;
        log(s, `${sec.star.name} is flaring. Shelter behind a planet!`, '#ffb36a');
        s.events.push('flareWarn');
      }
      if (f.timer <= 0) {
        f.r = sec.star.r;
        f.warn = false;
        s.events.push('flare');
      }
    } else {
      const prev = f.r;
      f.r += FLARE.speed * dt;
      if (prev < ds && f.r >= ds && s.status === 'play') {
        if (sh.docked || s.shelter) log(s, `Flare passed. Sheltered ${sh.docked ? 'in dock' : 'behind ' + s.shelter.name}`, '#9fffc0');
        else {
          const dmg = Math.round(FLARE.max - (FLARE.max - FLARE.min) * Math.min(1, ds / SECTOR_R));
          sh.boost = 0;
          log(s, `Solar flare struck: hull -${dmg}`, '#ff8a5a');
          s.events.push('flareHit');
          hurt(s, dmg, `Torn apart by a solar flare from ${sec.star.name}`);
        }
      }
      if (f.r > SECTOR_R + 900) {
        f.r = -1;
        f.timer = FLARE.every;
      }
    }

    // Fuel: low warning, stranding, emergency drift.
    if (!s.lowFuel && sh.fuel < FUEL.low) {
      s.lowFuel = true;
      log(s, 'Fuel low. Refine gas (F) or head home.', '#ffcf5a');
      s.events.push('lowFuel');
    } else if (s.lowFuel && sh.fuel > FUEL.low + 10) s.lowFuel = false;
    if (sh.fuel <= 0 && !sh.docked) {
      if (!s.stranded) {
        s.stranded = true;
        s.strandT = STRANDED_SECONDS;
        log(s, 'Tanks dry: emergency drift. H calls a rescue tug.', '#ff9a6a');
        s.events.push('lowFuel');
      }
      s.strandT -= dt;
      if (s.strandT <= 0) finish('fuel', 'Fuel ran dry: life support failed in the drift');
    } else s.stranded = false;

    // Docking, charting, sector edge, flight record.
    const st = sec.station;
    if (!sh.docked && sh.undockT <= 0 && Math.hypot(st.x - sh.x, st.y - sh.y) < DOCK.range && speedOf(sh) < DOCK.speed && ctl.thrust <= 0) dock(s);
    for (const p of sec.planets) {
      if (!p.charted && Math.hypot(p.x - sh.x, p.y - sh.y) < CHART_RANGE) {
        p.charted = true;
        log(s, `Signal resolved: ${p.name}, ${p.label}`, '#b9c8ff');
        s.events.push('chart');
      }
    }
    s.outside = ds > SECTOR_R + 250;
    if (s.outside) {
      sh.vx -= (sh.x / ds) * 260 * dt;
      sh.vy -= (sh.y / ds) * 260 * dt;
    }
    if ((s.pathT -= dt) <= 0) {
      s.pathT = 0.5;
      s.path.push(Math.round(sh.x), Math.round(sh.y));
      if (s.path.length > 6000) s.path.splice(0, 2);
    }
    return s.events;
  }

  reset();
  return world;
}
