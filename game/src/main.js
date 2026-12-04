// Boot and the main loop: input each frame, fixed 1/60 s world steps, sound from world events, and the
// screen flow title → countdown → play ⇄ paused → over. ?shot=start|play|end&seed=N stages a still scene instead.
import { BEST_KEY, COUNTDOWN, SEED_KEY, STEP } from './config.js';
import { createWorld, scoreOf } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { speedOf } from './ship.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

const store = {
  get(key) {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  },
  set(key, v) {
    try {
      localStorage.setItem(key, String(v));
    } catch {
      /* storage blocked: keep playing */
    }
  },
};

const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
let seed = Number.isInteger(seedParam) && seedParam >= 0 ? seedParam : store.get(SEED_KEY) || 1;
let world = createWorld(seed);

function runShot(name) {
  const view = stageShot(name, world);
  renderer.resize();
  renderer.draw(world.state, view, 0);
  requestAnimationFrame(() => {
    renderer.draw(world.state, view, 0);
    window.__shotReady = true;
  });
}

function runGame() {
  const input = createInput(canvas), audio = createAudio();
  const view = { screen: 'title', best: store.get(BEST_KEY), time: 0, countdown: 0, go: 0 };
  let acc = 0, last = performance.now();
  const say = (msg) => (status.textContent = msg);

  function launch(newSeed) {
    if (newSeed !== undefined) {
      seed = newSeed;
      store.set(SEED_KEY, seed);
      world = createWorld(seed);
    } else world.reset();
    view.screen = 'countdown';
    view.countdown = COUNTDOWN;
    acc = 0;
    audio.count(false);
    say('Launching in 3.');
  }

  function sounds(events) {
    for (const e of events) {
      if (e === 'scan') audio.ping();
      else if (e === 'dock') audio.dock();
      else if (e === 'refine') audio.refine();
      else if (e === 'flareWarn' || e === 'lowFuel') audio.warn();
      else if (e === 'flare' || e === 'flareHit') audio.flare();
      else if (e === 'complete') audio.fanfare();
      else if (e === 'destroyed' || e === 'fuel') audio.boom();
      else if (e.pickup) audio.chime(e.pickup);
      else if (e.crash !== undefined) audio.thud(e.crash);
      else if (e.tick !== undefined) audio.scanTick(e.tick);
    }
  }

  function endRun() {
    const s = world.state, score = scoreOf(s);
    view.screen = 'over';
    audio.silence();
    if (score > view.best) {
      view.best = score;
      store.set(BEST_KEY, score);
    }
    say(`${s.status === 'complete' ? 'Mission complete' : s.reason}. Score ${score}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    view.time += dt;
    view.go = Math.max(0, view.go - dt);
    const { actions, clicks } = input.take();
    if (actions.size || clicks.length) audio.unlock();
    if (actions.has('mute')) say(audio.toggleMute() ? 'Muted.' : 'Sound on.');
    const s = world.state;
    if (view.screen === 'title') {
      if (actions.has('newSector')) {
        seed += 1;
        store.set(SEED_KEY, seed);
        world = createWorld(seed);
      } else if (actions.has('confirm') || clicks.length) launch();
    } else if (view.screen === 'countdown') {
      const before = Math.ceil(view.countdown);
      view.countdown -= dt;
      if (view.countdown <= 0) {
        view.screen = 'play';
        view.go = 0.8;
        audio.count(true);
        say('Go. Survey six worlds.');
      } else if (Math.ceil(view.countdown) !== before) audio.count(false);
    } else if (view.screen === 'play') {
      if (actions.has('pause')) {
        view.screen = 'paused';
        audio.silence();
      }
      if (actions.has('course')) {
        const sh = s.ship, todo = s.sector.planets.filter((p) => !p.scanned);
        const p = todo.sort((a, b) => Math.hypot(a.x - sh.x, a.y - sh.y) - Math.hypot(b.x - sh.x, b.y - sh.y))[0];
        world.setWaypoint(p ? { planet: p.id } : { station: true });
      }
      if (actions.has('home')) world.setWaypoint({ station: true });
      for (const c of clicks) {
        const hit = renderer.pick(s, c.x, c.y);
        if (hit && !hit.none) world.setWaypoint(hit);
      }
      acc += dt;
      let once = { refine: actions.has('refine'), rescue: actions.has('rescue') };
      while (acc >= STEP && view.screen === 'play') {
        acc -= STEP;
        sounds(world.step(STEP, { ...input.controls(), ...once }));
        once = {};
        if (s.status !== 'play') endRun();
      }
      if (view.screen === 'play') audio.engine(s.ship.thrusting, speedOf(s.ship), s.ship.boosting);
    } else if (view.screen === 'paused') {
      if (actions.has('pause') || actions.has('confirm')) view.screen = 'play';
      else if (actions.has('restart')) launch();
    } else if (view.screen === 'over') {
      world.step(dt, {});
      if (actions.has('restart') || actions.has('confirm')) launch();
      else if (actions.has('newSector')) launch(seed + 1);
    }
    renderer.draw(world.state, view, dt);
  }

  window.addEventListener('resize', renderer.resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && view.screen === 'play') {
      view.screen = 'paused';
      audio.silence();
    }
  });
  say('NOVA DRIFT. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
