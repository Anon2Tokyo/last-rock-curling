// Last Rock — rendering: arena, pebbled ice, house, stones, brush trail,
// scoreboard and overlays. Everything is drawn with canvas paths; the game
// ships no image files, so screenshots are pure renders of this code.

import { VIEW, SHEET, TEAMS, WEIGHT_ZONES } from './config.js';
import { distanceToButton } from './physics.js';

const FONT = '"Segoe UI", system-ui, sans-serif';
let icePattern = null;

export function drawGame(ctx, state) {
  drawArena(ctx, state.time);
  drawScoreboard(ctx, state);
  drawSheet(ctx);
  drawTrails(ctx, state);
  if (state.phase === 'aim' || state.phase === 'charging') drawAimPreview(ctx, state);
  drawStones(ctx, state);
  if (state.sweeping) drawBrush(ctx, state);
  drawControlBar(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'endSummary') drawEndSummary(ctx, state);
  if (state.phase === 'matchEnd') drawMatchEnd(ctx, state);
  if (state.showHelp) drawHelp(ctx);
  if (state.paused) drawPaused(ctx);
}

// ---- arena ---------------------------------------------------------------

function drawArena(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0b1e33');
  grad.addColorStop(0.55, '#081627');
  grad.addColorStop(1, '#050e1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Aurora ribbons over the far boards — the rink's namesake.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const ribbons = [
    { y: 26, amp: 16, colour: 'rgba(64, 224, 160, 0.16)', speed: 0.00021 },
    { y: 48, amp: 22, colour: 'rgba(80, 160, 255, 0.13)', speed: 0.00016 },
    { y: 12, amp: 11, colour: 'rgba(180, 110, 255, 0.10)', speed: 0.00027 },
  ];
  for (const ribbon of ribbons) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 16) {
      const y = ribbon.y + Math.sin(x / 190 + time * ribbon.speed * 1000) * ribbon.amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW.width, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = ribbon.colour;
    ctx.fill();
  }
  ctx.restore();
}

// ---- scoreboard ----------------------------------------------------------

function drawScoreboard(ctx, state) {
  panel(ctx, 46, 58, VIEW.width - 92, 92, 14);
  const midX = VIEW.width / 2;

  // Team blocks with big scores.
  drawTeamBlock(ctx, state, 0, 78, 'left');
  drawTeamBlock(ctx, state, 1, VIEW.width - 78, 'right');

  // Centre: end, hammer and who is counting.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eaf5fd';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(`END ${state.end} OF ${state.totalEnds}`, midX, 98);
  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = '#9fc3dd';
  const hammerTeam = TEAMS[state.hammer];
  ctx.fillText(`${hammerTeam.name} HAS THE HAMMER — LAST STONE`, midX, 124);
  drawHammer(ctx, midX - 218, 116, hammerTeam.stone);
  drawHammer(ctx, midX + 218, 116, hammerTeam.stone);

  if (state.counting.team !== -1 && state.stones.some((s) => !s.out)) {
    const team = TEAMS[state.counting.team];
    ctx.font = `800 16px ${FONT}`;
    ctx.fillStyle = team.accent;
    ctx.fillText(`${team.name} COUNTING ${state.counting.points}`, midX, 144);
  } else {
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = '#7fa5c0';
    ctx.fillText(state.message, midX, 144);
  }
}

function drawTeamBlock(ctx, state, teamIndex, x, align) {
  const team = TEAMS[teamIndex];
  const dir = align === 'left' ? 1 : -1;
  ctx.textAlign = align;
  ctx.fillStyle = team.stone;
  roundRect(ctx, align === 'left' ? x : x - 26, 76, 26, 26, 7);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 25px ${FONT}`;
  const nameX = x + dir * 38;
  ctx.fillText(team.name, nameX, 98);
  const nameWidth = ctx.measureText(team.name).width;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = '#9fc3dd';
  ctx.fillText(team.label, nameX + dir * (nameWidth + 12), 98);

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(String(state.scores[teamIndex]), align === 'left' ? x + 196 : x - 258, 116);
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = '#7fa5c0';
  ctx.fillText('POINTS', align === 'left' ? x + 196 : x - 258, 134);

  // Stones still to throw this end, as pips; the throwing team glows.
  const left = state.stonesLeft[teamIndex];
  for (let i = 0; i < state.stonesPerEnd; i++) {
    const px = align === 'left' ? x + 14 + i * 30 : x - 14 - i * 30;
    ctx.beginPath();
    ctx.arc(px, 130, 10, 0, Math.PI * 2);
    if (i < left) {
      ctx.fillStyle = team.stone;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(160,195,220,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  if (state.turnTeam === teamIndex && (state.phase === 'aim' || state.phase === 'charging' || state.phase === 'sliding')) {
    ctx.font = `800 13px ${FONT}`;
    ctx.fillStyle = team.accent;
    ctx.fillText('THROWING', align === 'left' ? x : x, 70);
  }
}

function drawHammer(ctx, x, y, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = colour;
  roundRect(ctx, -13, -6, 26, 11, 3);
  ctx.fill();
  ctx.fillStyle = '#d8b98a';
  roundRect(ctx, -3, 4, 6, 17, 3);
  ctx.fill();
  ctx.restore();
}

// ---- sheet ---------------------------------------------------------------

function drawSheet(ctx) {
  const { left, right, top, bottom, centreY, teeX } = SHEET;
  // Boards and shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, left - 12, top - 8, right - left + 24, bottom - top + 26, 18);
  ctx.fill();
  const boardGrad = ctx.createLinearGradient(0, top - 14, 0, bottom + 14);
  boardGrad.addColorStop(0, '#274b6d');
  boardGrad.addColorStop(1, '#16324e');
  ctx.fillStyle = boardGrad;
  roundRect(ctx, left - 14, top - 14, right - left + 28, bottom - top + 28, 18);
  ctx.fill();
  ctx.fillStyle = '#f4c542';
  ctx.fillRect(left - 14, bottom + 6, right - left + 28, 5);

  // Ice.
  const iceGrad = ctx.createLinearGradient(left, top, right, bottom);
  iceGrad.addColorStop(0, '#eef7fc');
  iceGrad.addColorStop(0.5, '#dceef8');
  iceGrad.addColorStop(1, '#e8f4fb');
  ctx.fillStyle = iceGrad;
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.fillStyle = getIcePattern(ctx);
  ctx.fillRect(left, top, right - left, bottom - top);

  // Painted lines under the ice.
  ctx.strokeStyle = 'rgba(70, 130, 180, 0.55)';
  ctx.lineWidth = 2;
  line(ctx, left, centreY, right, centreY);
  line(ctx, teeX, top, teeX, bottom);
  // Hog lines, wide and red, with labels a judge can read at a glance.
  ctx.fillStyle = 'rgba(205, 48, 49, 0.85)';
  ctx.fillRect(SHEET.hogX - 5, top, 10, bottom - top);
  ctx.fillRect(SHEET.hackX + 118, top, 10, bottom - top);
  ctx.fillStyle = 'rgba(160, 30, 32, 0.9)';
  ctx.font = `800 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(SHEET.hogX - 16, centreY);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('HOG LINE', 0, 0);
  ctx.restore();
  // Back line.
  ctx.fillStyle = 'rgba(70, 130, 180, 0.8)';
  ctx.fillRect(SHEET.backX, top, 4, bottom - top);
  ctx.fillStyle = 'rgba(50, 100, 150, 0.85)';
  ctx.fillText('BACK', SHEET.backX + 2, top + 22);

  drawFarHouse(ctx);
  drawHouse(ctx);
  drawHack(ctx);
}

function drawHouse(ctx) {
  const { teeX, centreY, houseRadius } = SHEET;
  const rings = [
    { r: houseRadius, colour: '#2b6cb0' },
    { r: houseRadius * 0.66, colour: '#f7fbfd' },
    { r: houseRadius * 0.38, colour: '#d64541' },
    { r: houseRadius * 0.14, colour: '#f7fbfd' },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(teeX, centreY, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.colour;
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 70, 110, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(teeX, centreY, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#123a5c';
  ctx.fill();
  ctx.font = `800 14px ${FONT}`;
  ctx.fillStyle = 'rgba(18, 58, 92, 0.75)';
  ctx.textAlign = 'center';
  ctx.fillText('HOUSE', teeX, centreY - houseRadius - 12);
  ctx.fillText('BUTTON', teeX, centreY + houseRadius + 24);
}

function drawFarHouse(ctx) {
  // A real sheet has a house at each end; the far one frames the hack and
  // keeps the delivery end from reading as empty ice.
  const cx = SHEET.hackX + 64;
  const cy = SHEET.centreY;
  const rings = [
    { r: SHEET.houseRadius, colour: 'rgba(43, 108, 176, 0.20)' },
    { r: SHEET.houseRadius * 0.66, colour: 'rgba(255, 255, 255, 0.35)' },
    { r: SHEET.houseRadius * 0.38, colour: 'rgba(214, 69, 65, 0.20)' },
    { r: SHEET.houseRadius * 0.14, colour: 'rgba(255, 255, 255, 0.4)' },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.colour;
    ctx.fill();
  }
  ctx.save();
  ctx.font = `900 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(24, 74, 120, 0.30)';
  ctx.fillText('LAST ROCK', 430, SHEET.top + 52);
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText('A U R O R A   S H E E T', 430, SHEET.bottom - 30);
  ctx.restore();
}

function drawHack(ctx) {
  const { hackX, centreY } = SHEET;
  ctx.fillStyle = '#33475c';
  roundRect(ctx, hackX - 34, centreY - 30, 16, 24, 4);
  ctx.fill();
  roundRect(ctx, hackX - 34, centreY + 6, 16, 24, 4);
  ctx.fill();
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = 'rgba(50, 100, 150, 0.85)';
  ctx.textAlign = 'center';
  ctx.fillText('HACK', hackX - 26, centreY - 42);
}

function getIcePattern(ctx) {
  if (icePattern) return icePattern;
  const tile = document.createElement('canvas');
  tile.width = 180;
  tile.height = 180;
  const tctx = tile.getContext('2d');
  // Deterministic pebble speckle: same ice every load, no assets needed.
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 900; i++) {
    const x = rand() * 180;
    const y = rand() * 180;
    const r = 0.6 + rand() * 1.5;
    tctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(140,180,210,0.28)';
    tctx.beginPath();
    tctx.arc(x, y, r, 0, Math.PI * 2);
    tctx.fill();
  }
  icePattern = ctx.createPattern(tile, 'repeat');
  return icePattern;
}

// ---- stones, trails, brush ------------------------------------------------

function drawTrails(ctx, state) {
  for (const stone of state.stones) {
    if (stone.out || stone.trail.length < 2) continue;
    // The polished streak a stone leaves; swept stretches shine brighter —
    // this is the brush trail the brief asks to see.
    for (let i = 1; i < stone.trail.length; i++) {
      const a = stone.trail[i - 1];
      const b = stone.trail[i];
      const fade = i / stone.trail.length;
      ctx.strokeStyle = b.swept
        ? `rgba(255, 255, 255, ${0.25 + fade * 0.55})`
        : `rgba(170, 205, 230, ${fade * 0.30})`;
      ctx.lineWidth = b.swept ? 15 : 9;
      ctx.lineCap = 'round';
      line(ctx, a.x, a.y, b.x, b.y);
    }
  }
}

function drawStones(ctx, state) {
  const shot = state.counting.shot;
  for (const stone of state.stones) {
    if (stone.out) continue;
    drawStone(ctx, stone, shot === stone);
  }
  // The stone waiting in the hack on the player's turn.
  if (state.phase === 'aim' || state.phase === 'charging') {
    drawStone(ctx, { x: SHEET.hackX, y: SHEET.centreY, team: state.turnTeam, angle: -0.4, id: 0 }, false);
  }
}

function drawStone(ctx, stone, isShot) {
  const team = TEAMS[stone.team];
  const r = SHEET.stoneRadius;
  ctx.save();
  ctx.translate(stone.x, stone.y);
  // Shadow.
  ctx.beginPath();
  ctx.ellipse(3, 5, r, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20, 50, 80, 0.30)';
  ctx.fill();
  // Granite body.
  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.2, 0, 0, r);
  body.addColorStop(0, '#f2f5f7');
  body.addColorStop(0.55, '#c3ccd2');
  body.addColorStop(1, '#7e8b94');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 60, 75, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Running band.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(90, 110, 125, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Coloured handle, turning with the stone's rotation.
  ctx.rotate(stone.angle);
  const handle = ctx.createLinearGradient(-r, 0, r, 0);
  handle.addColorStop(0, team.stoneDark);
  handle.addColorStop(0.5, team.stoneLight);
  handle.addColorStop(1, team.stone);
  ctx.fillStyle = handle;
  roundRect(ctx, -r * 0.82, -r * 0.30, r * 1.64, r * 0.60, r * 0.30);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.20, 0, Math.PI * 2);
  ctx.fillStyle = '#e8edf0';
  ctx.fill();
  ctx.restore();

  if (isShot) {
    ctx.save();
    ctx.strokeStyle = '#f4c542';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `800 12px ${FONT}`;
    ctx.fillStyle = '#8a6408';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT', stone.x, stone.y - r - 13);
    ctx.restore();
  }
}

function drawBrush(ctx, state) {
  const stone = state.stones.find((s) => s.delivered && !s.out);
  if (!stone) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  const ux = speed > 1 ? stone.vx / speed : 1;
  const uy = speed > 1 ? stone.vy / speed : 0;
  const wiggle = Math.sin(state.time / 55) * 13;
  const bx = stone.x + ux * 34 - uy * wiggle;
  const by = stone.y + uy * 34 + ux * wiggle;
  const angle = Math.atan2(uy, ux);

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(angle);
  // Brush head with bristles, worked hard in front of the stone.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = -4; i <= 4; i++) {
    ctx.fillRect(6, i * 5 - 1.5, 9, 3);
  }
  const headGrad = ctx.createLinearGradient(0, -26, 0, 26);
  headGrad.addColorStop(0, '#f4c542');
  headGrad.addColorStop(1, '#d99a16');
  ctx.fillStyle = headGrad;
  roundRect(ctx, -8, -27, 15, 54, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,0,0.5)';
  ctx.stroke();
  // Shaft back to the sweeper's hands.
  ctx.strokeStyle = '#5b4632';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  line(ctx, -8, 0, -58, 26);
  ctx.fillStyle = TEAMS[stone.team].stone;
  ctx.beginPath();
  ctx.arc(-58, 26, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-46, 14, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.font = `900 19px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0b3d5c';
  const label = 'SWEEPING — LINE HELD, STONE RUNS FARTHER';
  const w = ctx.measureText(label).width + 28;
  ctx.fillStyle = 'rgba(255, 244, 200, 0.92)';
  roundRect(ctx, stone.x - w / 2, stone.y - 74, w, 30, 15);
  ctx.fill();
  ctx.fillStyle = '#6b4e00';
  ctx.fillText(label, stone.x, stone.y - 53);
  ctx.restore();
}

function drawAimPreview(ctx, state) {
  const { preview, spin } = state.aim;
  if (!preview) return;
  ctx.save();
  ctx.fillStyle = 'rgba(18, 80, 130, 0.75)';
  for (const point of preview.points) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rest marker: where this weight and line would finish, unswept.
  const rest = preview.rest;
  ctx.strokeStyle = preview.hogged ? '#c0392b' : '#127a4a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(rest.x, rest.y, SHEET.stoneRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rest.x - 8, rest.y);
  ctx.lineTo(rest.x + 8, rest.y);
  ctx.moveTo(rest.x, rest.y - 8);
  ctx.lineTo(rest.x, rest.y + 8);
  ctx.stroke();
  ctx.font = `800 14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = preview.hogged ? '#c0392b' : '#0d5c38';
  ctx.fillText(preview.hogged ? 'SHORT — HOGGED' : 'RESTS HERE', rest.x, rest.y - SHEET.stoneRadius - 10);
  ctx.restore();
  void spin;
}

// ---- control bar ----------------------------------------------------------

function drawControlBar(ctx, state) {
  panel(ctx, 46, 660, VIEW.width - 92, 48, 12);
  ctx.textAlign = 'left';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = '#eaf5fd';
  ctx.fillText(state.message, 68, 690);

  // Weight meter with named zones.
  const meterX = 640;
  const meterW = 380;
  const meterY = 676;
  ctx.font = `800 12px ${FONT}`;
  ctx.fillStyle = '#9fc3dd';
  ctx.fillText('WEIGHT', meterX, meterY - 4);
  for (const zone of WEIGHT_ZONES) {
    const zx = meterX + zone.from * meterW;
    const zw = (zone.to - zone.from) * meterW;
    ctx.fillStyle = zone.colour;
    ctx.globalAlpha = 0.55;
    roundRect(ctx, zx + 1, meterY + 2, zw - 2, 16, 4);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#dcebf7';
    ctx.textAlign = 'center';
    ctx.font = `800 11px ${FONT}`;
    ctx.fillText(zone.name, zx + zw / 2, meterY + 14);
  }
  const fraction = state.phase === 'charging' || state.phase === 'aim'
    ? state.aim.weightFraction
    : state.lastWeightFraction;
  if (fraction !== null && fraction !== undefined) {
    const mx = meterX + fraction * meterW;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(mx, meterY - 2);
    ctx.lineTo(mx - 7, meterY - 13);
    ctx.lineTo(mx + 7, meterY - 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(mx - 1.5, meterY, 3, 20);
  }

  // Turn indicator.
  ctx.textAlign = 'left';
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = '#9fc3dd';
  ctx.fillText('TURN', 1052, meterY - 4);
  ctx.font = `900 17px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  const spin = state.aim.spin;
  ctx.fillText(spin > 0 ? 'CLOCKWISE ↻' : 'COUNTER ↺', 1052, meterY + 16);
}

function panel(ctx, x, y, w, h, radius) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 30, 50, 0.88)';
  roundRect(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 180, 225, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// ---- overlays -------------------------------------------------------------

function drawTitle(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 14, 26, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 290, 128, 700, 464, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 64px ${FONT}`;
  ctx.fillText('LAST ROCK', VIEW.width / 2, 218);
  ctx.fillStyle = '#eaf5fd';
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText('Aurora Curling — four ends against the Aurora AI skip', VIEW.width / 2, 256);
  ctx.font = `500 19px ${FONT}`;
  ctx.fillStyle = '#c7deee';
  const lines = [
    'Aim with the mouse. A / D set the turn, so the stone curls.',
    'Hold mouse or SPACE to build weight, release to deliver.',
    'While your stone runs, hold SPACE to sweep: it runs farther',
    'and holds its line. Closest stone to the button scores.',
    'Win an end and the hammer — last stone — passes over.',
  ];
  lines.forEach((text, i) => ctx.fillText(text, VIEW.width / 2, 306 + i * 30));
  ctx.font = `800 20px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`AI level: ${state.difficultyName}   (keys 1 · 2 · 3)`, VIEW.width / 2, 492);
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 26px ${FONT}`;
  ctx.fillText('CLICK OR PRESS ENTER TO PLAY', VIEW.width / 2, 542);
  ctx.restore();
}

function drawEndSummary(ctx, state) {
  ctx.save();
  panel(ctx, 372, 196, 536, 330, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eaf5fd';
  ctx.font = `900 36px ${FONT}`;
  ctx.fillText(`END ${state.end} COMPLETE`, VIEW.width / 2, 252);
  const result = state.lastEndResult;
  ctx.font = `800 24px ${FONT}`;
  if (result && result.team !== -1) {
    ctx.fillStyle = TEAMS[result.team].accent;
    ctx.fillText(`${TEAMS[result.team].name} SCORES ${result.points}`, VIEW.width / 2, 292);
  } else {
    ctx.fillStyle = '#c7deee';
    ctx.fillText('BLANK END — NO SCORE', VIEW.width / 2, 292);
  }
  drawScoreTable(ctx, state, VIEW.width / 2, 330);
  ctx.font = `700 19px ${FONT}`;
  ctx.fillStyle = '#c7deee';
  const nextHammer = TEAMS[state.nextHammer].name;
  ctx.fillText(state.end >= state.totalEnds && state.scores[0] !== state.scores[1]
    ? 'That settles the match.'
    : `${nextHammer} throws last next end.`, VIEW.width / 2, 462);
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 22px ${FONT}`;
  ctx.fillText('CLICK OR PRESS ENTER TO CONTINUE', VIEW.width / 2, 498);
  ctx.restore();
}

function drawMatchEnd(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 14, 26, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 322, 168, 636, 384, 22);
  ctx.textAlign = 'center';
  const winner = state.winner;
  ctx.fillStyle = winner === 0 ? '#f4c542' : '#a8dcff';
  ctx.font = `900 54px ${FONT}`;
  ctx.fillText(winner === 0 ? 'EMBER WINS!' : 'FROST WINS', VIEW.width / 2, 248);
  ctx.fillStyle = '#eaf5fd';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(`EMBER ${state.scores[0]} — ${state.scores[1]} FROST`, VIEW.width / 2, 296);
  drawScoreTable(ctx, state, VIEW.width / 2, 336);
  ctx.font = `600 19px ${FONT}`;
  ctx.fillStyle = '#c7deee';
  ctx.fillText(winner === 0
    ? 'Last rock, well played. The aurora applauds.'
    : 'The Aurora skip keeps the trophy — run it back.', VIEW.width / 2, 472);
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 24px ${FONT}`;
  ctx.fillText('PRESS R FOR A REMATCH', VIEW.width / 2, 518);
  ctx.restore();
}

function drawScoreTable(ctx, state, centreX, topY) {
  const ends = state.endScores.length;
  const colW = 52;
  const startX = centreX - ((ends + 1) * colW) / 2;
  ctx.font = `800 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fc3dd';
  for (let i = 0; i < ends; i++) ctx.fillText(String(i + 1), startX + colW * (i + 1) + colW / 2, topY);
  ctx.fillText('TOTAL', startX + colW * (ends + 1) + colW / 2 - 6, topY);
  TEAMS.forEach((team, teamIndex) => {
    const y = topY + 34 + teamIndex * 36;
    ctx.fillStyle = team.accent;
    ctx.textAlign = 'right';
    ctx.font = `800 17px ${FONT}`;
    ctx.fillText(team.name, startX + colW - 8, y);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    state.endScores.forEach((endScore, i) => {
      ctx.fillText(String(endScore[teamIndex]), startX + colW * (i + 1) + colW / 2, y);
    });
    ctx.font = `900 20px ${FONT}`;
    ctx.fillText(String(state.scores[teamIndex]), startX + colW * (ends + 1) + colW / 2 - 6, y);
  });
}

function drawHelp(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 14, 26, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 120, 600, 480, 20);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText('HOW TO PLAY', 386, 176);
  ctx.font = `500 19px ${FONT}`;
  ctx.fillStyle = '#dcebf7';
  const lines = [
    'Mouse — aim line (the dotted path includes curl)',
    'A / D or Q / E — counter-clockwise / clockwise turn',
    'Hold mouse or SPACE — build weight; release to deliver',
    'Hold SPACE or mouse while sliding — sweep the stone',
    'Arrow keys — fine aim',
    '1 / 2 / 3 — AI level    M — mute    P — pause',
    'R — restart match    H — this help',
    '',
    'Six stones each per end, four ends. The team with the',
    'stone closest to the button scores one per stone nearer',
    'than the rival best. Scoring hands the hammer over;',
    'a blank end keeps it. Tied after four? Extra end.',
  ];
  lines.forEach((text, i) => ctx.fillText(text, 386, 222 + i * 31));
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 14, 26, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 42);
  ctx.restore();
}

export function describeCounting(state) {
  const { team, points, shot } = state.counting;
  if (team === -1 || !shot) return 'No stone counting yet';
  return `${TEAMS[team].name} counting ${points}, shot stone ${Math.round(distanceToButton(shot))}px from the button`;
}
