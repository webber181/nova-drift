// Flight instruments: gauges, survey counter and objective, star map, cargo and credits, discovery log, prompts and alerts.
import { NEED, SCAN, SECTOR_R, STATION_NAME, TAU } from './config.js';
import { clock, needsMet, scoreOf } from './world.js';
import { speedOf } from './ship.js';
import { FONT, MONO, bar, glow, panel, rgba, roundRect, text } from './paint.js';

const MAP = 224;
const CARGO = [['ore', 'ORE', '#ffb347'], ['gas', 'GAS', '#5ff0e0'], ['relic', 'RELIC', '#d89bff']];

const mapBox = (W) => ({ x: W - MAP - 16, y: 16, cx: W - MAP / 2 - 16, cy: 16 + 30 + MAP / 2, k: (MAP / 2 - 10) / (SECTOR_R + 250) });

/** The current objective, one line. */
export function objective(s) {
  const sec = s.sector, sh = s.ship;
  if (s.stranded) return `STRANDED ${Math.ceil(s.strandT)}s: [F] refine gas or [H] call rescue`;
  const todo = sec.planets.filter((p) => !p.scanned && p.charted);
  if (s.scanned < sec.planets.length) {
    if (!todo.length) return 'Chart the unknown signals (?) on the star map';
    const p = todo.reduce((a, b) => (Math.hypot(a.x - sh.x, a.y - sh.y) < Math.hypot(b.x - sh.x, b.y - sh.y) ? a : b));
    return `Survey ${p.name} (${p.label}) · ${(Math.hypot(p.x - sh.x, p.y - sh.y) / 1000).toFixed(1)}k`;
  }
  if (!needsMet(s)) return `Fill the hold: ORE ${s.ore}/${NEED.ore} · GAS ${s.gas}/${NEED.gas} · RELIC ${s.relic}/${NEED.relic}`;
  return `Return to ${STATION_NAME} to complete the mission`;
}

/** The star map: star, flare front, fields, planets (or ? signals), relics, station, ship and course. */
export function drawStarMap(ctx, s, cx, cy, k, t, big) {
  const sec = s.sector, at = (x, y) => [cx + x * k, cy + y * k], R = (SECTOR_R + 250) * k, names = [];
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.fillStyle = 'rgba(4,8,22,0.65)';
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgba(120,160,255,0.14)';
  ctx.lineWidth = 1;
  for (let r = 1000; r <= SECTOR_R; r += 1000) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * k, 0, TAU);
    ctx.stroke();
  }
  glow(ctx, cx, cy, 16, '#ffb347', 0.9);
  if (s.flare.r > 0) {
    ctx.strokeStyle = 'rgba(255,170,90,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, s.flare.r * k, 0, TAU);
    ctx.stroke();
  }
  for (const f of sec.fields) {
    const [x, y] = at(f.x, f.y);
    ctx.fillStyle = 'rgba(190,170,150,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, f.r * k, 0, TAU);
    ctx.fill();
  }
  for (const n of sec.nodes) {
    if (n.taken || !n.known || (n.type !== 'relic' && !big)) continue;
    const [x, y] = at(n.x, n.y);
    ctx.fillStyle = n.type === 'relic' ? '#d89bff' : n.type === 'ore' ? 'rgba(255,179,71,0.7)' : 'rgba(95,240,224,0.7)';
    ctx.fillRect(x - 2, y - 2, 4, 4);
  }
  if (s.path.length > 3) {
    ctx.strokeStyle = big ? 'rgba(127,231,255,0.8)' : 'rgba(127,231,255,0.45)';
    ctx.lineWidth = big ? 2 : 1.2;
    ctx.beginPath();
    for (let i = 0; i < s.path.length; i += 2) ctx.lineTo(...at(s.path[i], s.path[i + 1]));
    ctx.stroke();
  }
  for (const p of sec.planets) {
    const [x, y] = at(p.x, p.y), r = Math.max(4, p.r * k * 2.2);
    if (!p.charted) {
      ctx.fillStyle = `rgba(170,180,210,${0.5 + 0.3 * Math.sin(t * 3 + p.id)})`;
      text(ctx, '?', x, y, 13, ctx.fillStyle, 'center', 800);
      continue;
    }
    glow(ctx, x, y, r * 2.6, p.atmo, 0.5);
    ctx.fillStyle = p.c[1];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    if (p.rings) {
      ctx.strokeStyle = rgba(p.c[2], 0.8);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.9, r * 0.6, p.rings.tilt, 0, TAU);
      ctx.stroke();
    }
    if (p.scanned) text(ctx, '✓', x + r + 5, y - r, 11, '#7dffb0', 'center', 900);
    if (big) names.push([p.name, x, y, r]);
  }
  const [stx, sty] = at(sec.station.x, sec.station.y);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(stx - 4, sty - 4, 8, 8);
  const sh = s.ship, [x, y] = at(sh.x, sh.y);
  if (s.waypoint) {
    const p = s.waypoint.station ? sec.station : sec.planets[s.waypoint.planet];
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = '#7fe7ff';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(...at(p.x, p.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.translate(x, y);
  ctx.rotate(sh.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-5, 5);
  ctx.fill();
  ctx.restore();
  for (const [name, x, y, r] of names) mapLabel(ctx, name, x, y, r, cx, cy, R);
}

/** A world's name on the big map, kept inside the map disc: below the dot, above it near the rim, nudged in from the sides. */
function mapLabel(ctx, name, x, y, r, cx, cy, R) {
  ctx.font = `700 10px ${FONT}`;
  const half = ctx.measureText(name).width / 2 + 2, inner = R - 4;
  const fits = (ty) => Math.hypot(Math.abs(x - cx) + half, Math.abs(ty - cy) + 6) <= inner;
  let ly = y + r + 9;
  if (!fits(ly) && fits(y - r - 9)) ly = y - r - 9;
  ly = Math.max(cy - inner + 8, Math.min(cy + inner - 8, ly));
  const dy = Math.abs(ly - cy) + 6, span = Math.sqrt(Math.max(0, inner * inner - dy * dy)) - half;
  const lx = span > 0 ? Math.max(cx - span, Math.min(cx + span, x)) : cx;
  text(ctx, name, lx, ly, 10, '#dfe6ff', 'center', 700);
}

function cargoIcon(ctx, type, x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  if (type === 'ore') {
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x + 6, y + 1);
    ctx.lineTo(x, y + 7);
    ctx.lineTo(x - 6, y + 1);
  } else if (type === 'gas') ctx.arc(x, y, 7, 0, TAU);
  else {
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x + 7, y);
    ctx.lineTo(x, y + 8);
    ctx.lineTo(x - 7, y);
  }
  ctx.fill();
}

export function drawHud(ctx, s, W, H, view) {
  const sh = s.ship, sec = s.sector, t = view.time;
  // Gauges.
  panel(ctx, 16, 16, 300, 140);
  text(ctx, 'NOVA DRIFT', 30, 34, 13, '#7fe7ff', 'left', 900);
  text(ctx, sec.name.toUpperCase(), 302, 34, 11, '#9fb0d8', 'right', 700);
  const blinkFuel = sh.fuel < 25 && Math.sin(t * 8) > 0;
  bar(ctx, 30, 58, 272, 'FUEL', sh.fuel / 100, blinkFuel ? '#ff5a4a' : '#ffc94a', `${Math.ceil(sh.fuel)}`, sh.fuel < 25);
  bar(ctx, 30, 82, 272, 'HULL', sh.hull / 100, sh.hull < 35 ? '#ff5a4a' : '#5dff9a', `${Math.ceil(sh.hull)}`, sh.hull < 35);
  bar(ctx, 30, 106, 272, 'BOOST', sh.boost / sh.boostMax, '#5fd4ff', `${Math.round(sh.boost)}`);
  text(ctx, `SPD ${Math.round(speedOf(sh))}`, 30, 136, 13, '#dfe6ff', 'left', 700, MONO);
  text(ctx, sh.docked ? 'DOCKED' : s.waypoint ? 'AUTOPILOT' : 'MANUAL', 160, 136, 12, sh.docked ? '#5fffc8' : s.waypoint ? '#7fe7ff' : '#9fb0d8', 'center', 800);
  text(ctx, `T+${clock(s.t)}`, 302, 136, 13, '#dfe6ff', 'right', 700, MONO);

  // Survey counter and objective.
  const ow = 520, ox = (W - ow) / 2;
  panel(ctx, ox, 16, ow, 70, '#ffe28a');
  text(ctx, `SURVEYED ${s.scanned}/${sec.planets.length}`, ox + 18, 38, 22, '#ffffff', 'left', 900);
  sec.planets.forEach((p, i) => {
    const x = ox + 232 + i * 22;
    ctx.beginPath();
    ctx.arc(x, 38, 7, 0, TAU);
    ctx.fillStyle = p.scanned ? p.atmo : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = p.charted ? rgba(p.atmo, 0.9) : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  const fl = s.flare, flareTxt = fl.r > 0 ? 'FLARE ACTIVE' : `FLARE ${Math.ceil(fl.timer)}s`;
  text(ctx, flareTxt, ox + ow - 18, 38, 15, fl.warn || fl.r > 0 ? '#ff9a5a' : '#ffcf8a', 'right', 800, MONO);
  text(ctx, `▸ ${objective(s)}`, ox + 18, 66, 14, '#cfe0ff', 'left', 600);

  // Star map.
  const mb = mapBox(W);
  panel(ctx, mb.x, mb.y, MAP, MAP + 34);
  text(ctx, 'STAR MAP', mb.x + 14, mb.y + 16, 12, '#7fe7ff', 'left', 900);
  text(ctx, 'click to set course', mb.x + MAP - 12, mb.y + 16, 10, '#8fa0c8', 'right', 600);
  drawStarMap(ctx, s, mb.cx, mb.cy, mb.k, t, false);

  // Cargo and credits.
  panel(ctx, 16, H - 132, 300, 116, '#ffb347');
  text(ctx, 'CARGO HOLD', 30, H - 114, 12, '#ffcf8a', 'left', 900);
  text(ctx, '[F] gas → fuel', 302, H - 114, 11, '#9fb0d8', 'right', 600);
  CARGO.forEach(([key, label, col], i) => {
    const x = 30 + i * 92, y = H - 80, have = s[key], need = NEED[key];
    cargoIcon(ctx, key, x + 8, y, col);
    text(ctx, label, x + 22, y - 8, 11, col, 'left', 800);
    text(ctx, `${have}/${need}`, x + 22, y + 9, 19, have >= need ? '#7dffb0' : '#ffffff', 'left', 800, MONO);
  });
  text(ctx, 'SCORE', 30, H - 38, 12, '#9fb0d8', 'left', 800);
  text(ctx, scoreOf(s).toLocaleString('en-US'), 302, H - 38, 24, '#ffe28a', 'right', 900, MONO);

  // Discovery log.
  const lw = 420, lh = 170, lx = W - lw - 16, ly = H - lh - 16;
  panel(ctx, lx, ly, lw, lh, '#d89bff');
  text(ctx, 'DISCOVERY LOG', lx + 14, ly + 17, 12, '#e2c4ff', 'left', 900);
  text(ctx, `${s.log.length} entries`, lx + lw - 14, ly + 17, 10, '#8fa0c8', 'right', 600);
  const rows = s.log.slice(-6);
  ctx.save();
  roundRect(ctx, lx, ly, lw, lh, 10);
  ctx.clip();
  rows.forEach((e, i) => {
    const y = ly + 42 + i * 21, fade = 0.55 + (0.45 * (i + 1)) / rows.length;
    ctx.globalAlpha = fade;
    text(ctx, clock(e.t), lx + 14, y, 11, '#8fa0c8', 'left', 600, MONO);
    text(ctx, e.text, lx + 62, y, 13, e.color, 'left', 650);
  });
  ctx.restore();

  // Context prompt.
  const pw = 380, px = (W - pw) / 2, py = H - 66;
  let prompt = '[T] nearest world · [G] home · click map', pc = '#9fb0d8';
  if (s.scanId >= 0 && !sec.planets[s.scanId].scanned) {
    prompt = `HOLD [E] TO SCAN ${sec.planets[s.scanId].name.toUpperCase()}`;
    pc = '#7dffe6';
  } else if (sh.docked) prompt = `DOCKED · press [W] to launch`;
  else if (s.waypoint) prompt = `AUTOPILOT → ${s.waypoint.station ? 'HOME' : sec.planets[s.waypoint.planet].name.toUpperCase()} · steer to cancel`, (pc = '#7fe7ff');
  panel(ctx, px, py, pw, 46, pc, 0.62);
  text(ctx, prompt, W / 2, py + (s.scanT > 0 ? 17 : 23), 14, pc, 'center', 800);
  if (s.scanT > 0) {
    roundRect(ctx, px + 20, py + 31, pw - 40, 7, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fill();
    roundRect(ctx, px + 20, py + 31, (pw - 40) * Math.min(1, s.scanT / SCAN.time), 7, 3);
    ctx.fillStyle = '#7dffe6';
    ctx.fill();
  }

  // Alerts.
  const f = s.flare, ds = Math.hypot(sh.x, sh.y);
  let alert = null;
  if (s.stranded) alert = [`⚠ TANKS DRY · LIFE SUPPORT ${Math.ceil(s.strandT)}s · [F] REFINE · [H] RESCUE (-600)`, '#ff6a5a'];
  else if (f.warn) alert = [`⚠ SOLAR FLARE IN ${Math.ceil(f.timer)}s · ${s.shelter ? 'SHELTERED BY ' + s.shelter.name.toUpperCase() : 'HIDE BEHIND A PLANET'}`, s.shelter ? '#9fffc0' : '#ffb36a'];
  else if (f.r > 0 && f.r < ds) alert = [`⚠ FLARE FRONT ${((ds - f.r) / 1000).toFixed(1)}k OUT · ${s.shelter ? 'SHELTERED' : 'TAKE COVER'}`, s.shelter ? '#9fffc0' : '#ff9a5a'];
  else if (s.heat) alert = ['⚠ HULL HEATING · TOO CLOSE TO THE STAR', '#ff6a5a'];
  else if (s.outside) alert = ['⚠ LEAVING THE SECTOR', '#ffcf5a'];
  else if (sh.fuel < 25 && !sh.docked) alert = ['⚠ LOW FUEL · [F] REFINE GAS OR RETURN HOME', '#ffcf5a'];
  if (alert && Math.sin(t * 7) > -0.6) {
    ctx.font = `800 15px ${FONT}`;
    const aw = ctx.measureText(alert[0]).width + 40;
    panel(ctx, (W - aw) / 2, 96, aw, 34, alert[1], 0.7);
    text(ctx, alert[0], W / 2, 113, 15, alert[1], 'center', 800);
  }

  // Discovery card after a scan.
  if (s.card) {
    const p = sec.planets[s.card.id], a = Math.min(1, s.card.t * 2, (5 - s.card.t) * 4);
    const cw = 460, cx = (W - cw) / 2, cy = 142;
    ctx.globalAlpha = a;
    panel(ctx, cx, cy, cw, 104, p.atmo, 0.8);
    glow(ctx, cx + 52, cy + 52, 46, p.atmo, 0.6);
    ctx.fillStyle = p.c[1];
    ctx.beginPath();
    ctx.arc(cx + 52, cy + 52, 24, 0, TAU);
    ctx.fill();
    text(ctx, 'NEW WORLD SURVEYED', cx + 96, cy + 20, 11, p.atmo, 'left', 900);
    text(ctx, `${p.name} · ${p.label}`, cx + 96, cy + 42, 20, '#ffffff', 'left', 900);
    text(ctx, p.text, cx + 96, cy + 64, 13, '#cfd8f0', 'left', 600);
    text(ctx, `+${p.points} pts · ${p.gain}`, cx + 96, cy + 86, 13, '#ffe28a', 'left', 800);
    ctx.globalAlpha = 1;
  }
}

/** A click on the star map: the planet or station under it, else null. */
export function minimapHit(s, W, H, x, y) {
  const mb = mapBox(W);
  if (x < mb.x || x > mb.x + MAP || y < mb.y || y > mb.y + MAP + 34) return null;
  let best = null, bd = 18;
  for (const p of s.sector.planets) {
    const d = Math.hypot(mb.cx + p.x * mb.k - x, mb.cy + p.y * mb.k - y);
    if (d < bd) [best, bd] = [{ planet: p.id }, d];
  }
  const st = s.sector.station;
  if (Math.hypot(mb.cx + st.x * mb.k - x, mb.cy + st.y * mb.k - y) < bd) best = { station: true };
  return best || { none: true };
}
