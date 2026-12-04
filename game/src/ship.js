// The survey ship: its state and one step of flight (thrust, turn, boost, drag, fuel burn).
import { BOOST, FUEL, SHIP } from './config.js';

export function createShip(x, y, angle) {
  return {
    x, y, vx: 0, vy: 0, angle,
    fuel: FUEL.max, hull: 100, boost: BOOST.max, boostMax: BOOST.max,
    thrusting: 0, boosting: false, hitT: 0, docked: true, undockT: 0,
    wake: [],
  };
}

export const speedOf = (ship) => Math.hypot(ship.vx, ship.vy);

/** Advance the ship by one step of controls {thrust -1..1, turn -1..1, boost}. */
export function flyShip(ship, ctl, dt) {
  ship.angle += ctl.turn * SHIP.turn * dt;
  const hasFuel = ship.fuel > 0;
  const boosting = ctl.boost && ctl.thrust > 0 && ship.boost > 1 && hasFuel;
  let power = ctl.thrust > 0 ? SHIP.thrust * ctl.thrust : SHIP.reverse * ctl.thrust;
  if (boosting) power *= SHIP.boostMul;
  if (!hasFuel) power *= SHIP.emergency;
  ship.vx += Math.cos(ship.angle) * power * dt;
  ship.vy += Math.sin(ship.angle) * power * dt;
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = speedOf(ship), cap = boosting ? SHIP.boostSpeed : SHIP.maxSpeed;
  if (speed > cap) {
    const k = Math.max(cap / speed, 1 - 1.5 * dt);
    ship.vx *= k;
    ship.vy *= k;
  }
  if (hasFuel) ship.fuel = Math.max(0, ship.fuel - (Math.abs(ctl.thrust) * FUEL.burn + (boosting ? FUEL.boostBurn : 0)) * dt);
  ship.boost = boosting ? Math.max(0, ship.boost - BOOST.drain * dt) : Math.min(ship.boostMax, ship.boost + BOOST.regen * dt);
  ship.thrusting = ctl.thrust;
  ship.boosting = boosting;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.hitT = Math.max(0, ship.hitT - dt);
}
