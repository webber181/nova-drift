// The ?shot=start|play|end scenes. Each plays the real rules forward from a fresh sector with the demo
// pilot for a fixed number of steps, so the same seed always paints the same frame.
import { SCAN, STEP } from './config.js';
import { demoPilot } from './autopilot.js';
import { scoreOf } from './world.js';

const PLAY_LIMIT = 300 / STEP;
const END_LIMIT = 1500 / STEP;

function flyToEnd(world) {
  const s = world.state;
  for (let i = 0; i < END_LIMIT && s.status === 'play'; i++) world.step(STEP, demoPilot(s));
  if (s.status === 'play') world.finish('complete', 'Mission complete');
  for (let i = 0; i < 90; i++) world.step(STEP, demoPilot(s));
  return scoreOf(s);
}

/** Stage scene `name` in `world`; returns the view to draw it with. */
export function stageShot(name, world) {
  world.reset();
  const s = world.state;
  if (name === 'end') {
    const best = flyToEnd(world);
    return { screen: 'over', best, time: s.t, countdown: 0, go: 0 };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_LIMIT && s.status === 'play'; i++) {
      world.step(STEP, demoPilot(s));
      const p = s.scanId >= 0 ? s.sector.planets[s.scanId] : null;
      if (s.scanned >= 2 && p && p.rings && s.scanT > SCAN.time * 0.6) break;
    }
    return { screen: 'play', best: 0, time: s.t, countdown: 0, go: 0 };
  }
  // Title: the best score is a real demo run of this sector, then the sector is reset to the dock.
  const best = flyToEnd(world);
  world.reset();
  return { screen: 'title', best, time: 11.39, countdown: 0, go: 0 };
}
