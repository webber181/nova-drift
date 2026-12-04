// Scene renderer: camera, backdrop, star and flares, planets, station, asteroids, resource nodes, ship and effects.
// The HUD and the title/pause/end screens are painted on top by hud.js and screens.js.
import { DOCK, SCAN, STATION_NAME, TAU } from './config.js';
import { buildBackdrop, drawBackdrop } from './nebula.js';
import { buildPlanetArt, drawPlanet } from './planets.js';
import { dockPoint } from './autopilot.js';
import { speedOf } from './ship.js';
import { FONT, MONO, glow, makeCanvas, rgba } from './paint.js';
import { drawHud, minimapHit } from './hud.js';
import { drawScreen } from './screens.js';

const NODE_COLOR = { ore: '#ffb347', gas: '#5ff0e0', relic: '#d89bff' };
const dots = {};

/** Soft spark sprite per colour, painted once. */
function dot(color) {
  if (!dots[color]) {
    const c = makeCanvas(32, 32), g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.25, color);
    gr.addColorStop(1, rgba(color, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    dots[color] = c;
  }
  return dots[color];
}

function drawStar(ctx, star, flare, t) {
  const warn = flare.warn ? 0.5 + 0.5 * Math.sin(t * 9) : 0, R = star.r;
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 0, 0, R * 7, '#ff7a2a', 0.22 + warn * 0.15);
  glow(ctx, 0, 0, R * 3.2, '#ffb347', 0.4 + warn * 0.2);
  ctx.save();
  ctx.rotate(t * 0.05);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(TAU / 12);
    const len = R * (2.2 + 0.5 * Math.sin(t * 1.3 + i * 2.1));
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, 'rgba(255,220,150,0.35)');
    g.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -R * 0.18);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, R * 0.18);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
  const core = ctx.createRadialGradient(-R * 0.2, -R * 0.2, R * 0.1, 0, 0, R);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.35, '#fff2b8');
  core.addColorStop(0.8, warn ? '#ff8a3a' : '#ffb347');
  core.addColorStop(1, '#ff6a20');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.fill();
  if (flare.r > 0) {
    const g = ctx.createRadialGradient(0, 0, Math.max(0, flare.r - 220), 0, 0, flare.r + 30);
    g.addColorStop(0, 'rgba(255,120,40,0)');
    g.addColorStop(0.7, 'rgba(255,140,60,0.22)');
    g.addColorStop(0.95, 'rgba(255,236,190,0.55)');
    g.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, flare.r + 30, 0, TAU);
    ctx.fill();
  }
}

function drawStation(ctx, st, t) {
  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 0, 0, 200, '#4fd8ff', 0.16);
  ctx.globalCompositeOperation = 'source-over';
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1d3f9a';
    ctx.fillRect(side > 0 ? 64 : -134, -14, 70, 28);
    ctx.strokeStyle = '#7fb0ff';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) ctx.strokeRect((side > 0 ? 64 : -134) + i * 14, -14, 14, 28);
    ctx.fillStyle = '#9aa6bb';
    ctx.fillRect(side > 0 ? 18 : -64, -3, 46, 6);
  }
  ctx.rotate(t * 0.25);
  ctx.strokeStyle = '#a9b6cc';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#4a5670';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(TAU / 4);
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(46, 0);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, on = Math.sin(t * 3 + i) > 0;
    ctx.fillStyle = on ? '#ffe9a0' : '#5a6a88';
    ctx.fillRect(Math.cos(a) * 50 - 2, Math.sin(a) * 50 - 2, 4, 4);
  }
  ctx.restore();
  const hub = ctx.createRadialGradient(st.x - 5, st.y - 5, 2, st.x, st.y, 20);
  hub.addColorStop(0, '#f2f6ff');
  hub.addColorStop(1, '#5a6a88');
  ctx.fillStyle = hub;
  ctx.beginPath();
  ctx.arc(st.x, st.y, 20, 0, TAU);
  ctx.fill();
  const dp = dockPoint(st), pulse = (t * 0.8) % 1;
  ctx.strokeStyle = rgba('#5fffc8', 0.8 * (1 - pulse));
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(dp.x, dp.y, 14 + pulse * 30, 0, TAU);
  ctx.stroke();
}

function drawAsteroid(ctx, a) {
  const n = a.shape.length;
  ctx.save();
  ctx.translate(a.x, a.y);
  const d = Math.hypot(a.x, a.y) || 1, lx = (-a.x / d) * a.r * 0.5, ly = (-a.y / d) * a.r * 0.5;
  const g = ctx.createRadialGradient(lx, ly, a.r * 0.1, 0, 0, a.r * 1.15);
  g.addColorStop(0, `hsl(28,14%,${58 * a.tone}%)`);
  g.addColorStop(0.6, `hsl(25,12%,${30 * a.tone}%)`);
  g.addColorStop(1, '#14100e');
  ctx.rotate(a.rot);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU;
    ctx.lineTo(Math.cos(ang) * a.r * a.shape[i], Math.sin(ang) * a.r * a.shape[i]);
  }
  ctx.closePath();
  ctx.rotate(-a.rot);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawNode(ctx, n, t) {
  const c = NODE_COLOR[n.type];
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, n.x, n.y, 60, c, 0.45 + 0.15 * Math.sin(t * 3 + n.ph));
  ctx.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.translate(n.x, n.y);
  if (n.type === 'ore') {
    ctx.fillStyle = '#ffcf7a';
    ctx.strokeStyle = '#7a3a10';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      ctx.rotate(TAU / 3 + t * 0.2);
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(6, 2);
      ctx.lineTo(0, 8);
      ctx.lineTo(-6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (n.type === 'gas') {
    ctx.rotate(t * 0.6 + n.ph);
    for (let i = 0; i < 3; i++) glow(ctx, Math.cos((i * TAU) / 3) * 10, Math.sin((i * TAU) / 3) * 10, 18, '#aefff4', 0.55);
    glow(ctx, 0, 0, 10, '#ffffff', 0.9);
  } else {
    ctx.rotate(t * 0.8);
    ctx.strokeStyle = '#f0d8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, TAU * 0.8);
    ctx.stroke();
    ctx.fillStyle = '#c27dff';
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 13);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2, -5, 4, 10);
  }
  ctx.restore();
}

const HULL = [[27, 0], [10, -6], [-2, -8], [-13, -21], [-19, -19], [-13, -7], [-17, -5], [-17, 5], [-13, 7], [-19, 19], [-13, 21], [-2, 8], [10, 6]];

/** Near-field dust: seeded specks on a world grid, stretched along the ship's velocity so drift reads at a glance. */
function drawDust(ctx, sh, cam, w, h, z) {
  const CELL = 170, hw = w / 2 / z, hh = h / 2 / z, sp = Math.hypot(sh.vx, sh.vy);
  const L = Math.min(70, sp * 0.07), sx = sp > 1 ? (sh.vx / sp) * L : 0, sy = sp > 1 ? (sh.vy / sp) * L : 0;
  ctx.lineCap = 'round';
  for (let gx = Math.floor((cam.x - hw) / CELL); gx <= Math.floor((cam.x + hw) / CELL); gx++) {
    for (let gy = Math.floor((cam.y - hh) / CELL); gy <= Math.floor((cam.y + hh) / CELL); gy++) {
      let n = Math.imul(gx, 73856093) ^ Math.imul(gy, 19349663);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      const x = (gx + ((n >>> 8) & 255) / 256) * CELL, y = (gy + ((n >>> 16) & 255) / 256) * CELL, a = 0.12 + (n & 63) / 300;
      ctx.strokeStyle = `rgba(190,215,255,${a.toFixed(3)})`;
      ctx.lineWidth = (1 + (n & 3) * 0.4) / z;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - sx - 0.5, y - sy);
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}

/** The survey ship: swept hull, cockpit, orange wing stripes, twin engine flames and nav lights. */
export function drawShip(ctx, sh, t) {
  ctx.save();
  ctx.translate(sh.x, sh.y);
  ctx.rotate(sh.angle);
  ctx.scale(1.3, 1.3);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 0, 0, 56, '#7fd8ff', 0.2);
  if (sh.thrusting > 0) {
    const len = (sh.boosting ? 46 : 26) * (0.85 + 0.15 * Math.sin(t * 47)) * Math.max(0.4, sh.thrusting);
    for (const y of [-5, 5]) {
      const g = ctx.createLinearGradient(-17, 0, -17 - len, 0);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.3, sh.boosting ? '#8fd6ff' : '#ffc060');
      g.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-17, y - 3.5);
      ctx.lineTo(-17 - len, y);
      ctx.lineTo(-17, y + 3.5);
      ctx.fill();
    }
    glow(ctx, -20, 0, 26, sh.boosting ? '#8fd6ff' : '#ff9a3a', 0.5);
  } else if (sh.thrusting < 0) {
    // Retro jets: two short blue puffs at the nose when braking.
    const len = 12 * (0.8 + 0.2 * Math.sin(t * 53)) * -sh.thrusting;
    for (const y of [-6, 6]) {
      const g = ctx.createLinearGradient(10, y, 10 + len, y * 1.6);
      g.addColorStop(0, 'rgba(220,245,255,0.9)');
      g.addColorStop(1, 'rgba(120,200,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(10, y - 2);
      ctx.lineTo(10 + len, y * 1.6);
      ctx.lineTo(10, y + 2);
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  const body = ctx.createLinearGradient(0, -20, 0, 20);
  body.addColorStop(0, '#f4f8ff');
  body.addColorStop(0.5, '#b9c6dc');
  body.addColorStop(1, '#5d6a84');
  ctx.beginPath();
  for (const [x, y] of HULL) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = '#18202e';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = '#ff9f2e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-5, -9);
  ctx.lineTo(-13, -17);
  ctx.moveTo(-5, 9);
  ctx.lineTo(-13, 17);
  ctx.stroke();
  ctx.fillStyle = '#2a3346';
  ctx.fillRect(-19, -7.5, 4, 5);
  ctx.fillRect(-19, 2.5, 4, 5);
  const cp = ctx.createLinearGradient(4, -3, 14, 3);
  cp.addColorStop(0, '#d8fbff');
  cp.addColorStop(1, '#1f8fc0');
  ctx.fillStyle = cp;
  ctx.beginPath();
  ctx.ellipse(8, 0, 7, 3.4, 0, 0, TAU);
  ctx.fill();
  const blink = Math.sin(t * 6) > 0.3;
  ctx.fillStyle = blink ? '#ff4a4a' : '#5a1a1a';
  ctx.fillRect(-17, -21, 3, 3);
  ctx.fillStyle = blink ? '#4aff8a' : '#1a5a2a';
  ctx.fillRect(-17, 18, 3, 3);
  if (sh.hitT > 0) {
    ctx.strokeStyle = rgba('#8fe0ff', sh.hitT * 1.6);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/** How far below its centre (world units) a planet's art reaches: body, rings, moons and an active scan ring. */
function labelDrop(s, p) {
  let d = p.r * 1.06;
  if (p.rings) {
    const a = p.rings.outer * p.r, b = a * 0.3;
    d = Math.max(d, Math.hypot(a * Math.sin(p.rings.tilt), b * Math.cos(p.rings.tilt)));
  }
  for (const m of p.moons) d = Math.max(d, m.d * 0.38 + m.r);
  if (s.scanId === p.id && s.scanT > 0) d = Math.max(d, p.r + 44);
  return d;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const cam = { x: 0, y: 0, zoom: 1 };
  let built = null, w = 1, h = 1, dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth || window.innerWidth;
    h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  function prepare(sec) {
    if (built && built.sec === sec) return;
    built = { sec, backdrop: buildBackdrop(sec.seed), arts: sec.planets.map(buildPlanetArt) };
  }

  const uiScale = () => Math.max(0.7, Math.min(2, w / 1280, h / 720));

  function updateCamera(s, view, dt) {
    const base = Math.min(w, h) / 860;
    const sec = s.sector, sh = s.ship;
    let tx, ty, tz;
    if (view.screen === 'title') {
      // Frame the docked ship, the station and the nearest world in the gap between the title panels.
      const p = sec.planets[0], top = Math.min(sec.station.y - 150, p.y - p.r * 1.2), bottom = Math.max(sec.station.y + 110, p.y + p.r * 1.2);
      tz = Math.min(base * 0.95, (h * 0.66) / (bottom - top));
      tx = (sec.station.x + p.x) / 2 - (28 * uiScale()) / tz;
      ty = (top + bottom) / 2 + (40 * uiScale()) / tz;
    } else {
      tx = sh.x + sh.vx * 0.35;
      ty = sh.y + sh.vy * 0.35;
      tz = base * (1 - Math.min(0.22, speedOf(sh) / 2400));
    }
    const k = dt > 0 ? 1 - Math.exp(-4 * dt) : 1;
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    cam.zoom += (tz - cam.zoom) * k;
  }

  const toScreen = (x, y) => [(x - cam.x) * cam.zoom + w / 2, (y - cam.y) * cam.zoom + h / 2];

  function drawWorld(s, view) {
    const sec = s.sector, sh = s.ship, t = view.time, z = cam.zoom;
    const hw = w / 2 / z + 300, hh = h / 2 / z + 300;
    const vis = (x, y, r) => Math.abs(x - cam.x) < hw + r && Math.abs(y - cam.y) < hh + r;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (w / 2 - cam.x * z), dpr * (h / 2 - cam.y * z));
    for (const f of sec.fields) if (vis(f.x, f.y, f.r)) glow(ctx, f.x, f.y, f.r * 1.5, '#8a7a6a', 0.08);
    if (vis(0, 0, sec.star.r * 7) || s.flare.r > 0) drawStar(ctx, sec.star, s.flare, t);
    sec.planets.forEach((p, i) => vis(p.x, p.y, p.r * 2.8) && drawPlanet(ctx, p, built.arts[i], t));
    if (s.scanId >= 0 && s.scanT > 0) {
      const p = sec.planets[s.scanId], prog = s.scanT / SCAN.time;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(sh.x, sh.y, p.x, p.y);
      g.addColorStop(0, 'rgba(120,255,230,0.75)');
      g.addColorStop(1, 'rgba(120,255,230,0.05)');
      ctx.fillStyle = g;
      const a = Math.atan2(p.y - sh.y, p.x - sh.x), spread = Math.asin(Math.min(1, p.r / Math.hypot(p.x - sh.x, p.y - sh.y)));
      const L = Math.hypot(p.x - sh.x, p.y - sh.y);
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.arc(sh.x, sh.y, L, a - spread * 0.9, a + spread * 0.9);
      ctx.closePath();
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 20);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -t * 40;
      ctx.strokeStyle = 'rgba(120,255,230,0.6)';
      ctx.lineWidth = 3 / z;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 26, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#7dffe6';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 40, -Math.PI / 2, -Math.PI / 2 + prog * TAU);
      ctx.stroke();
    }
    if (vis(sec.station.x, sec.station.y, 200)) drawStation(ctx, sec.station, t);
    if (view.screen !== 'title') drawDust(ctx, sh, cam, w, h, z);
    for (const n of sec.nodes) if (!n.taken && vis(n.x, n.y, 60)) drawNode(ctx, n, t);
    for (const a of sec.asteroids) if (vis(a.x, a.y, a.r)) drawAsteroid(ctx, a);
    if (s.waypoint && view.screen !== 'title') {
      const p = s.waypoint.station ? dockPoint(sec.station) : sec.planets[s.waypoint.planet];
      ctx.setLineDash([10 / z, 12 / z]);
      ctx.strokeStyle = 'rgba(127,231,255,0.55)';
      ctx.lineWidth = 2 / z;
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Wake, particles, ship, shock rings, floating text.
    ctx.globalCompositeOperation = 'lighter';
    const wk = sh.wake;
    for (let i = 2; i < wk.length; i += 2) {
      ctx.strokeStyle = `rgba(110,200,255,${(i / wk.length) * 0.35})`;
      ctx.lineWidth = (i / wk.length) * 6;
      ctx.beginPath();
      ctx.moveTo(wk[i - 2], wk[i - 1]);
      ctx.lineTo(wk[i], wk[i + 1]);
      ctx.stroke();
    }
    for (const p of s.fx.parts) {
      const f = p.life / p.max;
      const r = p.size * (0.6 + f) * 2;
      ctx.globalAlpha = f;
      ctx.drawImage(dot(p.color), p.x - r, p.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    for (const r of s.fx.rings) {
      ctx.strokeStyle = rgba(r.color, r.life / r.max);
      ctx.lineWidth = 4 / z;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    if (s.status !== 'destroyed' && s.status !== 'fuel') drawShip(ctx, sh, t);
    for (const tx of s.fx.texts) {
      ctx.globalAlpha = Math.min(1, tx.life / 0.5);
      ctx.font = `800 ${17 / z}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.text, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawLabels(s, view) {
    const sec = s.sector;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of sec.planets) {
      const [x, py] = toScreen(p.x, p.y), y = py + labelDrop(s, p) * cam.zoom + 18;
      if (x < -100 || x > w + 100 || y < -60 || y > h + 60) continue;
      ctx.shadowColor = 'rgba(0,0,10,0.9)';
      ctx.shadowBlur = 6;
      ctx.font = `800 15px ${FONT}`;
      ctx.fillStyle = p.charted ? '#ffffff' : '#9aa4c0';
      ctx.fillText(p.charted ? p.name.toUpperCase() : 'UNKNOWN SIGNAL', x, y);
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = p.scanned ? '#7dffb0' : rgba(p.atmo, 0.95);
      ctx.fillText(p.scanned ? `✓ SURVEYED · ${p.label}` : p.charted ? `${p.label} · ${p.points} pts` : '? ? ?', x, y + 17);
      ctx.shadowBlur = 0;
    }
    const st = sec.station, [sx, sy] = toScreen(st.x, st.y + 90);
    if (sx > -100 && sx < w + 100 && sy > -40 && sy < h + 40) {
      ctx.font = `800 13px ${FONT}`;
      ctx.fillStyle = '#7fe7ff';
      ctx.fillText(STATION_NAME.toUpperCase(), sx, sy);
      ctx.font = `600 11px ${FONT}`;
      ctx.fillStyle = '#b8c6e8';
      ctx.fillText(s.ship.docked ? 'DOCKED · REFUELLING' : `DOCK: SLOW BELOW ${DOCK.speed}`, sx, sy + 15);
    }
    if (view.screen === 'title') return;
    // Edge markers for targets off screen.
    const marks = sec.planets.filter((p) => p.charted && !p.scanned).map((p) => [p.x, p.y, p.atmo, p.name]);
    marks.push([st.x, st.y, '#7fe7ff', 'HOME']);
    // Keep markers inside the band the HUD panels leave free.
    const u = uiScale(), L = 40 * u, R = w - 256 * u, T = 176 * u, B = h - 196 * u, cx = (L + R) / 2, cy = (T + B) / 2;
    for (const [px, py, col, name] of marks) {
      const [x, y] = toScreen(px, py);
      if (x > 0 && x < w && y > 0 && y < h) continue;
      const dx = x - cx, dy = y - cy, k = Math.min((R - cx) / Math.abs(dx || 1), (B - cy) / Math.abs(dy || 1));
      const ex = cx + dx * k, ey = cy + dy * k, a = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-6, -8);
      ctx.lineTo(-6, 8);
      ctx.fill();
      ctx.restore();
      const dist = Math.hypot(px - s.ship.x, py - s.ship.y) / 1000;
      ctx.font = `700 11px ${MONO}`;
      ctx.fillStyle = col;
      ctx.fillText(`${name} ${dist.toFixed(1)}k`, ex - Math.cos(a) * 30, ey - Math.sin(a) * 18);
    }
  }

  function draw(s, view, dt) {
    prepare(s.sector);
    updateCamera(s, view, dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackdrop(ctx, built.backdrop, cam.x, cam.y, w, h);
    drawWorld(s, view);
    drawLabels(s, view);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,8,0)');
    vg.addColorStop(1, 'rgba(0,0,8,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    if (s.ship.hitT > 0.3 || (s.flare.r > 0 && Math.abs(s.flare.r - Math.hypot(s.ship.x, s.ship.y)) < 300)) {
      ctx.fillStyle = s.ship.hitT > 0.3 ? 'rgba(255,60,40,0.12)' : 'rgba(255,170,80,0.18)';
      ctx.fillRect(0, 0, w, h);
    }
    const u = uiScale(), W = w / u, H = h / u;
    ctx.setTransform(dpr * u, 0, 0, dpr * u, 0, 0);
    if (view.screen !== 'title' && view.screen !== 'over') drawHud(ctx, s, W, H, view);
    drawScreen(ctx, s, W, H, view);
  }

  /** Map a click to a waypoint: the star map first, then a planet or the station in the view. */
  function pick(s, x, y) {
    const u = uiScale(), hit = minimapHit(s, w / u, h / u, x / u, y / u);
    if (hit) return hit;
    const wx = (x - w / 2) / cam.zoom + cam.x, wy = (y - h / 2) / cam.zoom + cam.y;
    for (const p of s.sector.planets) if (Math.hypot(p.x - wx, p.y - wy) < p.r + 70) return { planet: p.id };
    if (Math.hypot(s.sector.station.x - wx, s.sector.station.y - wy) < 140) return { station: true };
    return null;
  }

  resize();
  return { resize, draw, pick };
}
