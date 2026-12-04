// Full-screen states drawn over the scene: title, countdown, pause, mission complete and mission lost.
import { NEED, SECTOR_R, STATION_NAME, VALUE } from './config.js';
import { clock, scoreOf } from './world.js';
import { drawStarMap } from './hud.js';
import { FONT, MONO, panel, rgba, roundRect, text } from './paint.js';

const CONTROLS = [
  ['W / S', 'Thrust forward / brake'],
  ['A / D', 'Turn (arrow keys work too)'],
  ['SHIFT', 'Boost (meter + extra fuel)'],
  ['E', 'Hold near a world to scan it'],
  ['F', 'Refine 1 gas into fuel'],
  ['T / G', 'Autopilot: nearest world / home'],
  ['CLICK', 'Star map planet = waypoint'],
  ['H', 'Rescue tug when stranded'],
  ['P / M', 'Pause · mute'],
];

function logo(ctx, x, y, size, align) {
  ctx.save();
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${size * 0.08}px`;
  const wdt = ctx.measureText('NOVA DRIFT').width, x0 = align === 'center' ? x - wdt / 2 : x;
  const g = ctx.createLinearGradient(x0, 0, x0 + wdt, 0);
  g.addColorStop(0, '#7fe7ff');
  g.addColorStop(0.5, '#c79bff');
  g.addColorStop(1, '#ffb36a');
  ctx.shadowColor = 'rgba(127,200,255,0.8)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = g;
  ctx.fillText('NOVA DRIFT', x, y);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeText('NOVA DRIFT', x, y);
  ctx.restore();
}

function keyChip(ctx, label, x, y) {
  ctx.font = `800 12px ${MONO}`;
  const w = Math.max(30, ctx.measureText(label).width + 16);
  roundRect(ctx, x, y - 11, w, 22, 5);
  ctx.fillStyle = 'rgba(127,231,255,0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,231,255,0.6)';
  ctx.stroke();
  text(ctx, label, x + w / 2, y, 12, '#e8f8ff', 'center', 800, MONO);
}

function drawTitle(ctx, s, W, H, view) {
  const sec = s.sector, t = view.time;
  const g = ctx.createLinearGradient(0, 0, W * 0.45, 0);
  g.addColorStop(0, 'rgba(2,4,14,0.78)');
  g.addColorStop(1, 'rgba(2,4,14,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W * 0.45, H);
  logo(ctx, 52, 104, 84, 'left');
  text(ctx, `A SURVEY FLIGHT THROUGH THE ${sec.name.toUpperCase()}`, 56, 160, 15, '#7fe7ff', 'left', 800);
  text(ctx, 'Chart six worlds. Haul ore, gas and relics. Outrun the flares.', 56, 186, 15, '#d8e0ff', 'left', 600);

  panel(ctx, 48, 214, 400, 300);
  text(ctx, 'FLIGHT CONTROLS', 66, 236, 12, '#7fe7ff', 'left', 900);
  CONTROLS.forEach(([k, a], i) => {
    const y = 266 + i * 27;
    keyChip(ctx, k, 66, y);
    text(ctx, a, 150, y, 14, '#e6ecff', 'left', 600);
  });

  const bx = W - 392, bw = 352;
  panel(ctx, bx, 32, bw, H - 150, '#ffe28a');
  text(ctx, 'MISSION BRIEF', bx + 18, 54, 12, '#ffe28a', 'left', 900);
  text(ctx, STATION_NAME.toUpperCase(), bx + bw - 18, 54, 11, '#7fe7ff', 'right', 800);
  const goals = [
    ['◆', `Survey all ${sec.planets.length} worlds: fly close, hold E`, '#ffffff'],
    ['◆', `Haul ORE ${NEED.ore} · GAS ${NEED.gas} · RELIC ${NEED.relic}`, '#ffcf8a'],
    ['◆', 'Dock at home to finish. Faster = bigger bonus', '#ffffff'],
    ['!', 'Thrust burns fuel. Flares sweep the sector.', '#ffb36a'],
  ];
  goals.forEach(([b, line, c], i) => {
    text(ctx, b, bx + 20, 82 + i * 24, 13, c, 'left', 900);
    text(ctx, line, bx + 38, 82 + i * 24, 13, c, 'left', 600);
  });
  const mr = Math.min(150, (H - 430) / 2), mcx = bx + bw / 2, mcy = 186 + mr;
  drawStarMap(ctx, s, mcx, mcy, mr / (SECTOR_R + 250), t, true);
  text(ctx, `${sec.planets.filter((p) => p.charted).length} charted · ${sec.planets.filter((p) => !p.charted).length} unknown signals (?)`, mcx, mcy + mr + 16, 12, '#b9c8ff', 'center', 700);
  text(ctx, 'BEST SCORE', bx + 18, H - 146, 12, '#9fb0d8', 'left', 800);
  text(ctx, view.best ? view.best.toLocaleString('en-US') : '—', bx + bw - 18, H - 146, 22, '#ffe28a', 'right', 900, MONO);

  const pulse = 0.65 + 0.35 * Math.sin(t * 4);
  panel(ctx, W / 2 - 230, H - 92, 460, 54, '#7fe7ff', 0.7);
  text(ctx, 'PRESS ENTER OR CLICK TO LAUNCH', W / 2, H - 65, 20, rgba('#ffffff', pulse), 'center', 900);
  text(ctx, `seed ${sec.seed} · [N] new sector · [M] mute`, 56, H - 24, 12, '#8fa0c8', 'left', 600, MONO);
}

function drawCountdown(ctx, W, H, view) {
  const n = Math.ceil(view.countdown), frac = view.countdown - Math.floor(view.countdown);
  ctx.fillStyle = 'rgba(2,4,14,0.35)';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = 0.4 + frac * 0.6;
  text(ctx, String(n), W / 2, H / 2 - 20, 120 + (1 - frac) * 40, '#ffffff', 'center', 900);
  ctx.restore();
  text(ctx, 'SYSTEMS CHECK · RELEASING DOCKING CLAMPS', W / 2, H / 2 + 70, 16, '#7fe7ff', 'center', 800);
}

function scoreRows(s) {
  return [
    [`Worlds surveyed ${s.scanned}/${s.sector.planets.length}`, s.survey],
    [`Ore ${s.ore} × ${VALUE.ore}`, s.ore * VALUE.ore],
    [`Gas ${s.gas} × ${VALUE.gas}`, s.gas * VALUE.gas],
    [`Relics ${s.relic} × ${VALUE.relic}`, s.relic * VALUE.relic],
    [`Time bonus (${clock(s.t)})`, s.bonus],
    [`Rescue tugs ×${s.rescues}`, -s.penalty],
  ];
}

function drawOver(ctx, s, W, H, view) {
  const won = s.status === 'complete', sec = s.sector;
  ctx.fillStyle = 'rgba(2,4,14,0.5)';
  ctx.fillRect(0, 0, W, H);
  const pw = 880, ph = 580, px = (W - pw) / 2, py = (H - ph) / 2;
  const accent = won ? '#ffe28a' : '#ff7a6a';
  panel(ctx, px, py, pw, ph, accent, 0.86);
  const title = won ? 'MISSION COMPLETE' : s.status === 'fuel' ? 'LOST IN THE DRIFT' : 'SHIP DESTROYED';
  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 24;
  text(ctx, title, px + 32, py + 46, 40, accent, 'left', 900);
  ctx.restore();
  text(ctx, won ? `${sec.name} charted in ${clock(s.t)}` : s.reason, px + 34, py + 84, 15, '#dfe6ff', 'left', 700);
  scoreRows(s).forEach(([label, v], i) => {
    const y = py + 128 + i * 32;
    text(ctx, label, px + 34, y, 15, '#c9d6ff', 'left', 600);
    text(ctx, `${v < 0 ? '−' : '+'}${Math.abs(v).toLocaleString('en-US')}`, px + 420, y, 16, v < 0 ? '#ff8a7a' : '#ffffff', 'right', 800, MONO);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(px + 34, y + 15, 386, 1);
  });
  const score = scoreOf(s);
  text(ctx, 'FINAL SCORE', px + 34, py + 340, 14, '#9fb0d8', 'left', 900);
  text(ctx, score.toLocaleString('en-US'), px + 420, py + 344, 46, accent, 'right', 900, MONO);
  const newBest = score >= view.best && score > 0;
  text(ctx, newBest ? '★ NEW BEST SCORE' : `BEST ${view.best.toLocaleString('en-US')}`, px + 34, py + 390, 15, newBest ? '#7dffb0' : '#9fb0d8', 'left', 800);
  // Last discoveries.
  text(ctx, 'FINAL LOG', px + 34, py + 428, 12, '#e2c4ff', 'left', 900);
  s.log.slice(-4).forEach((e, i) => {
    text(ctx, clock(e.t), px + 34, py + 452 + i * 20, 11, '#8fa0c8', 'left', 600, MONO);
    text(ctx, e.text, px + 82, py + 452 + i * 20, 13, e.color, 'left', 650);
  });
  // Flight record and the worlds charted.
  const mr = 128, mcx = px + pw - 210, mcy = py + 196;
  text(ctx, 'FLIGHT RECORD', mcx, py + 50, 12, '#7fe7ff', 'center', 900);
  drawStarMap(ctx, s, mcx, mcy, mr / (SECTOR_R + 250), view.time, true);
  text(ctx, `${clock(s.t)} flown · ${s.log.length} log entries`, mcx, mcy + mr + 18, 12, '#b9c8ff', 'center', 700);
  sec.planets.forEach((p, i) => {
    const x = px + pw - 380 + (i % 2) * 180, y = py + 372 + Math.floor(i / 2) * 40;
    ctx.fillStyle = p.scanned ? p.c[1] : 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.arc(x + 10, y, 9, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, p.scanned ? p.name : 'unsurveyed', x + 26, y - 7, 13, p.scanned ? '#ffffff' : '#7a86a8', 'left', 800);
    text(ctx, p.scanned ? `${p.label} · +${p.points}` : '—', x + 26, y + 9, 11, p.scanned ? p.atmo : '#7a86a8', 'left', 600);
  });
  panel(ctx, px + pw - 380, py + ph - 66, 346, 44, '#7fe7ff', 0.6);
  text(ctx, '[R] FLY AGAIN · [N] NEW SECTOR', px + pw - 207, py + ph - 44, 15, '#ffffff', 'center', 900);
}

export function drawScreen(ctx, s, W, H, view) {
  if (view.screen === 'title') drawTitle(ctx, s, W, H, view);
  else if (view.screen === 'countdown') drawCountdown(ctx, W, H, view);
  else if (view.screen === 'paused') {
    ctx.fillStyle = 'rgba(2,4,14,0.6)';
    ctx.fillRect(0, 0, W, H);
    logo(ctx, W / 2, H / 2 - 70, 56, 'center');
    text(ctx, 'PAUSED', W / 2, H / 2, 30, '#ffffff', 'center', 900);
    text(ctx, '[P] resume · [R] restart · [M] mute', W / 2, H / 2 + 44, 16, '#b9c8ff', 'center', 700);
  } else if (view.screen === 'over') drawOver(ctx, s, W, H, view);
  if (view.go > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, view.go * 2);
    ctx.shadowColor = '#7fe7ff';
    ctx.shadowBlur = 30;
    text(ctx, 'GO', W / 2, H / 2 - 20, 150, '#7fe7ff', 'center', 900);
    ctx.restore();
  }
}
