// Sector generation: one seed rolls the star, home station, six planets, asteroid fields and resource nodes.
import { createRng, hashSeed } from './rng.js';
import { SECTOR_R, STAR_HEAT, TAU } from './config.js';

const SYL = [
  ['Ve', 'Ka', 'Or', 'Tha', 'Is', 'Mi', 'Za', 'Co', 'Ul', 'Ny', 'Pe', 'Ae', 'Rho', 'Sei', 'To', 'Lu', 'Es', 'Vo', 'Que', 'Dra', 'Ix', 'Hal', 'Bry', 'Fen'],
  ['ra', 'li', 've', 'do', 'sa', 'the', 'mi', 'ro', 'ae', 'ku', 'ne', 'ri', 'va', 'lo', 'sen'],
  ['n', 'th', 'ra', 'is', 'on', 'ys', 'ex', 'ar', 'une', 'ia', 'os', 'el', 'ka', 'dor', 'wen'],
];
const REGIONS = ['Reach', 'Expanse', 'Drift', 'Verge', 'Hollow', 'Shoal', 'Deep'];
const SUFFIX = ['', '', '', ' Prime', ' II', ' IV', ' b', ' Minor', ' VII', ' c'];

/** Planet archetypes: palette (dark, mid, light), atmosphere tint, size, and what a survey yields. */
export const KINDS = {
  ocean: { label: 'ocean world', c: ['#08306e', '#1f78d0', '#bfe9ff'], atmo: '#6ccbff', size: [85, 110], perk: 'fuel', gain: 'Ice skimmed to propellant: FUEL +40', text: 'One endless sea under drifting storm cloud.' },
  lava: { label: 'molten world', c: ['#1e0604', '#6e160a', '#ff7b2e'], atmo: '#ff6a2a', size: [70, 95], perk: 'hull', gain: 'Smelted plating: HULL +35', text: 'A crust split by slow rivers of fire.' },
  gas: { label: 'gas giant', c: ['#6e3f1f', '#d39a5e', '#f6e3c0'], atmo: '#ffd08a', size: [150, 180], perk: 'gas', rings: 1, gain: 'Scoops skimmed the bands: GAS +3', text: 'Storm belts wider than whole worlds.' },
  ice: { label: 'ice giant', c: ['#164f72', '#5fc4de', '#e9fdff'], atmo: '#aef4ff', size: [120, 145], perk: 'fuel', rings: 1, gain: 'Frost cracked into fuel: FUEL +40', text: 'Methane blue and frozen to the core.' },
  jungle: { label: 'living world', c: ['#0b3524', '#2f8f4e', '#c8f59a'], atmo: '#8dffb0', size: [80, 105], perk: 'chart', gain: 'Native beacons: ALL SIGNALS CHARTED', text: 'Biosignals bloom on every continent.' },
  crystal: { label: 'crystal world', c: ['#251247', '#7b4fd6', '#f0d8ff'], atmo: '#cf9bff', size: [75, 100], perk: 'relic', gain: 'Resonance map: RELIC CACHES MARKED', text: 'Glass spires ring when the sensors touch them.' },
  desert: { label: 'dune world', c: ['#4f240e', '#c47a3c', '#ffe0a8'], atmo: '#ffc47a', size: [75, 100], perk: 'ore', gain: 'Surface drones lifted ORE +3', text: 'Iron dunes and canyons dry for an age.' },
  toxic: { label: 'acid world', c: ['#263208', '#8fae22', '#efff9a'], atmo: '#d6ff4a', size: [80, 105], perk: 'boost', gain: 'Charged haze: BOOST CAPACITY +40%', text: 'Caustic haze crackles with static.' },
};

function makeName(rng, used, suffix) {
  for (;;) {
    let n = rng.pick(SYL[0]) + (rng.chance(0.5) ? rng.pick(SYL[1]) : '') + rng.pick(SYL[2]);
    if (suffix) n += rng.pick(SUFFIX);
    if (!used.has(n)) {
      used.add(n);
      return n;
    }
  }
}

const dist = (a, x, y) => Math.hypot(a.x - x, a.y - y);

export function generateSector(seed) {
  const rng = createRng(hashSeed(seed, 11));
  const used = new Set();
  const star = { x: 0, y: 0, r: 240, name: makeName(rng, used, false) };
  const name = `${makeName(rng, used, false)} ${rng.pick(REGIONS)}`;
  const others = rng.shuffle(['ocean', 'lava', 'ice', 'jungle', 'desert', 'toxic']);
  const kinds = ['gas', 'crystal', ...others.slice(0, 4)];
  rng.shuffle(kinds);

  const planets = [];
  const base = rng.range(0, TAU);
  kinds.forEach((kind, i) => {
    const k = KINDS[kind];
    const r = rng.range(k.size[0], k.size[1]);
    let x = 0, y = 0;
    for (let tries = 0; tries < 80; tries++) {
      const d = 1450 + i * 640 + rng.range(-160, 160);
      const a = base + i * 2.25 + rng.range(-0.5, 0.5);
      x = Math.cos(a) * d;
      y = Math.sin(a) * d;
      if (planets.every((p) => dist(p, x, y) > p.r + r + 1050)) break;
    }
    planets.push({
      id: i, name: makeName(rng, used, true), kind, label: k.label, c: k.c, atmo: k.atmo, r, x, y,
      perk: k.perk, gain: k.gain, text: k.text,
      rings: k.rings || rng.chance(0.3) ? { tilt: rng.range(-0.55, 0.55), inner: rng.range(1.3, 1.45), outer: rng.range(1.9, 2.35) } : null,
      moons: Array.from({ length: rng.int(kind === 'gas' ? 1 : 0, 2) }, () => ({ d: r * rng.range(1.8, 2.7), r: rng.range(8, 16), sp: rng.range(0.12, 0.35) * (rng.chance(0.5) ? 1 : -1), ph: rng.range(0, TAU) })),
      points: 150 + 10 * Math.round(Math.hypot(x, y) / 200),
      scanned: false, charted: false, art: rng.int(1, 1e9),
    });
  });
  // Guarantee at least two ringed worlds.
  for (const p of [...planets].sort((a, b) => b.r - a.r)) {
    if (planets.filter((q) => q.rings).length >= 2) break;
    if (!p.rings) p.rings = { tilt: rng.range(-0.5, 0.5), inner: 1.35, outer: 2.1 };
  }

  // Home station sits a short hop from the innermost world.
  const home = planets[0];
  const station = { x: 0, y: 0, r: 60 };
  for (let tries = 0; tries < 60; tries++) {
    const a = tries < 30 ? -Math.PI / 2 + rng.range(-0.6, 0.6) : rng.range(0, TAU);
    station.x = home.x + Math.cos(a) * (home.r + 560);
    station.y = home.y + Math.sin(a) * (home.r + 560);
    if (Math.hypot(station.x, station.y) > STAR_HEAT + 600 && planets.every((p) => p === home || dist(p, station.x, station.y) > p.r + 900)) break;
  }

  const clear = (x, y, pad) => Math.hypot(x, y) > STAR_HEAT + 250 && dist(station, x, y) > 600 + pad && planets.every((p) => dist(p, x, y) > p.r + pad);
  const spot = (dMin, dMax, pad, extra = () => true) => {
    for (let tries = 0; tries < 300; tries++) {
      const a = rng.range(0, TAU), d = rng.range(dMin, dMax);
      const x = Math.cos(a) * d, y = Math.sin(a) * d;
      if (clear(x, y, pad) && extra(x, y)) return { x, y };
    }
    return { x: Math.cos(dMin) * dMax, y: Math.sin(dMin) * dMax };
  };

  const fields = [];
  for (let f = 0; f < 4; f++) {
    const r = rng.range(420, 600);
    const at = spot(1700, 4700, r + 380, (x, y) => dist(station, x, y) > r + 800 && fields.every((o) => dist(o, x, y) > o.r + r + 500));
    fields.push({ x: at.x, y: at.y, r });
  }
  const asteroids = [];
  fields.forEach((f, fi) => {
    const n = rng.int(20, 28);
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * f.r;
      const r = rng.chance(0.15) ? rng.range(44, 62) : rng.range(14, 38);
      asteroids.push({
        x: f.x + Math.cos(a) * d, y: f.y + Math.sin(a) * d, r, field: fi,
        vx: rng.range(-16, 16), vy: rng.range(-16, 16), rot: rng.range(0, TAU), spin: rng.range(-0.7, 0.7),
        shape: Array.from({ length: 10 }, () => rng.range(0.72, 1.12)), tone: rng.range(0.75, 1.15),
      });
    }
  });

  const nodes = [];
  const add = (type, p) => nodes.push({ type, hx: p.x, hy: p.y, x: p.x, y: p.y, ph: rng.range(0, TAU), amp: rng.range(18, 55), taken: false, known: type !== 'relic' });
  const near = (c, dMin, dMax) => {
    const a = rng.range(0, TAU), d = rng.range(dMin, dMax);
    return { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
  };
  for (const f of fields) for (let i = 0; i < 6; i++) add('ore', near(f, f.r * 0.35, f.r + 260));
  for (let i = 0; i < 6; i++) add('ore', spot(1300, SECTOR_R - 300, 220));
  for (const p of planets) if (p.kind === 'gas' || p.kind === 'ice') for (let i = 0; i < 4; i++) add('gas', near(p, p.r * (p.rings ? p.rings.outer : 1) + 140, p.r * 2.4 + 320));
  for (let i = 0; i < 7; i++) add('gas', spot(1300, SECTOR_R - 300, 260));
  for (let i = 0; i < 5; i++) add('relic', spot(3700, SECTOR_R - 200, 320, (x, y) => fields.every((f) => dist(f, x, y) > f.r + 150)));

  return { seed, name, star, station, planets, fields, asteroids, nodes };
}
