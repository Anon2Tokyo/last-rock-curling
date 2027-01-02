// Last Rock — rendering: arena, pebbled ice, house, stones, brush trail,
// scoreboard, overlays and every game-mode screen.
// Everything is drawn with canvas paths; the game ships no image files,
// so screenshots are pure renders of this code.

import { VIEW, SHEET, TEAMS, WEIGHT_ZONES, ACHIEVEMENTS, DIFFICULTIES } from './config.js';
import { distanceToButton } from './physics.js';

const FONT = '"Segoe UI", system-ui, sans-serif';
let icePattern = null;
let scratchPattern = null;
let standPattern = null;

// Persistent particle systems — confetti, ice chips, aurora motes.
const particles = { chips: [], confetti: [], motes: [] };

export function resetParticles() {
  particles.chips.length = 0;
  particles.confetti.length = 0;
}

export function spawnChips(x, y, count = 6) {
  for (let i = 0; i < count; i++) {
    particles.chips.push({
      x, y,
      vx: (Math.random() - 0.5) * 120,
      vy: (Math.random() - 0.5) * 80 - 40,
      life: 1,
      decay: 1.5 + Math.random(),
      r: 1 + Math.random() * 2,
    });
  }
}

export function spawnConfetti(count = 80) {
  const colours = ['#f4c542', '#e5482e', '#1f7fd1', '#2e9e6b', '#ff8a66', '#a8dcff'];
  for (let i = 0; i < count; i++) {
    particles.confetti.push({
      x: VIEW.width / 2 + (Math.random() - 0.5) * 600,
      y: 80 + Math.random() * 40,
      vx: (Math.random() - 0.5) * 200,
      vy: 60 + Math.random() * 120,
      gravity: 180,
      life: 1,
      decay: 0.35 + Math.random() * 0.3,
      w: 4 + Math.random() * 5,
      h: 8 + Math.random() * 8,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 8,
      colour: colours[(Math.random() * colours.length) | 0],
    });
  }
}

function initMotes() {
  if (particles.motes.length) return;
  for (let i = 0; i < 30; i++) {
    particles.motes.push({
      x: Math.random() * VIEW.width,
      y: Math.random() * 120,
      r: 0.5 + Math.random() * 1.5,
      vx: (Math.random() - 0.5) * 8,
      vy: (Math.random() - 0.5) * 4,
      phase: Math.random() * Math.PI * 2,
      colour: Math.random() > 0.5 ? 'rgba(120,220,180,0.5)' : 'rgba(100,180,255,0.4)',
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.chips.length - 1; i >= 0; i--) {
    const p = particles.chips[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 200 * dt;
    p.life -= p.decay * dt;
    if (p.life <= 0) particles.chips.splice(i, 1);
  }
  for (let i = particles.confetti.length - 1; i >= 0; i--) {
    const p = particles.confetti[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.rot += p.vrot * dt;
    p.life -= p.decay * dt;
    if (p.life <= 0) particles.confetti.splice(i, 1);
  }
  for (const m of particles.motes) {
    m.x += m.vx * dt;
    m.y += m.vy * dt + Math.sin(m.phase) * 0.3;
    m.phase += dt * 2;
    if (m.x < 0) m.x = VIEW.width;
    if (m.x > VIEW.width) m.x = 0;
    if (m.y < 0) m.y = 120;
    if (m.y > 130) m.y = 0;
  }
}

export function drawGame(ctx, state) {
  initMotes();
  if (!state.paused && !state.frozen) updateParticles(state.dt || 0.016);
  drawArena(ctx, state.time, state.settings ? state.settings.quality : 'high');
  drawScoreboard(ctx, state);
  drawSheet(ctx, state);
  drawTrails(ctx, state);
  if (state.phase === 'aim' || state.phase === 'charging') drawAimPreview(ctx, state);
  drawStones(ctx, state);
  if (state.sweeping) drawBrush(ctx, state);
  drawParticles(ctx, 'chips');
  drawControlBar(ctx, state);
  drawShotHint(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'modeSelect') drawModeSelect(ctx, state);
  if (state.phase === 'settings') drawSettings(ctx, state);
  if (state.phase === 'endSummary') drawEndSummary(ctx, state);
  if (state.phase === 'matchEnd') drawMatchEnd(ctx, state);
  if (state.phase === 'challengeResult') drawChallengeResult(ctx, state);
  if (state.phase === 'tournamentBracket') drawTournamentBracket(ctx, state);
  if (state.showHelp) drawHelp(ctx);
  if (state.showTutorial) drawTutorial(ctx);
  if (state.showAchievements) drawAchievements(ctx, state);
  if (state.paused) drawPaused(ctx);
}

// ---- arena ---------------------------------------------------------------

function drawArena(ctx, time, quality = 'high') {
  // Deep night-sky backdrop.
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0b1e33');
  grad.addColorStop(0.4, '#081627');
  grad.addColorStop(1, '#050e1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Spectator stands: tiered rows of dots on both sides above the boards.
  if (quality !== 'low') drawStands(ctx);

  // Arena spotlights: four cones of light from the rafters onto the sheet.
  if (quality === 'high') drawSpotlights(ctx, time);

  // Aurora ribbons over the far boards — the rink's namesake.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const ribbons = [
    { y: 22, amp: 18, colour: 'rgba(64, 224, 160, 0.18)', speed: 0.00021 },
    { y: 46, amp: 26, colour: 'rgba(80, 160, 255, 0.14)', speed: 0.00016 },
    { y: 10, amp: 12, colour: 'rgba(180, 110, 255, 0.11)', speed: 0.00027 },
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

  // Floating aurora motes for depth.
  if (quality !== 'low') drawParticles(ctx, 'motes');
}

function drawStands(ctx) {
  ctx.save();
  ctx.fillStyle = getStandPattern(ctx);
  // Left and right stands as tiered blocks.
  for (const side of [{ x: 4, w: 38 }, { x: VIEW.width - 42, w: 38 }]) {
    ctx.globalAlpha = 0.7;
    ctx.fillRect(side.x, 4, side.w, 154);
  }
  ctx.globalAlpha = 1;
  // Tiered rows with subtle highlights.
  for (const baseX of [4, VIEW.width - 42]) {
    for (let row = 0; row < 5; row++) {
      const y = 8 + row * 30;
      ctx.fillStyle = `rgba(20,40,60,${0.6 - row * 0.06})`;
      ctx.fillRect(baseX, y, 38, 26);
      // Faint spectator dots.
      for (let i = 0; i < 8; i++) {
        const dotX = baseX + 4 + ((i * 5 + row * 3) % 30);
        const dotY = y + 6 + ((i * 7 + row * 2) % 16);
        ctx.fillStyle = `rgba(${100 + (i * 37) % 80},${130 + (i * 53) % 60},${160 + (i * 29) % 40},${0.35 + (i % 3) * 0.1})`;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Far-side stands behind the top board.
  ctx.fillStyle = 'rgba(15,28,44,0.85)';
  ctx.fillRect(46, 4, VIEW.width - 92, 40);
  for (let i = 0; i < 60; i++) {
    const x = 56 + i * 20;
    if (x > VIEW.width - 56) break;
    for (let row = 0; row < 2; row++) {
      const y = 10 + row * 16;
      ctx.fillStyle = `rgba(${120 + (i * 31) % 70},${150 + (i * 47) % 50},${180 + (i * 23) % 30},${0.3 + (i % 3) * 0.08})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSpotlights(ctx, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const spots = [
    { x: 300, intensity: 0.06 },
    { x: 640, intensity: 0.08 },
    { x: 980, intensity: 0.06 },
  ];
  for (const s of spots) {
    const breathe = 1 + Math.sin(time * 0.0005 + s.x) * 0.1;
    const r = 220 * breathe;
    const g = ctx.createRadialGradient(s.x, SHEET.top + 100, 0, s.x, SHEET.top + 100, r);
    g.addColorStop(0, `rgba(255, 248, 220, ${s.intensity * breathe})`);
    g.addColorStop(0.5, `rgba(200, 220, 255, ${s.intensity * 0.4 * breathe})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(s.x - r, 0, r * 2, SHEET.bottom);
  }
  ctx.restore();
}

// ---- scoreboard ----------------------------------------------------------

function drawScoreboard(ctx, state) {
  panel(ctx, 46, 58, VIEW.width - 92, 98, 14);
  const midX = VIEW.width / 2;

  drawTeamBlock(ctx, state, 0, 78, 'left');
  drawTeamBlock(ctx, state, 1, VIEW.width - 78, 'right');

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
  // Team colour chip with glow.
  ctx.save();
  ctx.shadowColor = team.stone;
  ctx.shadowBlur = 8;
  ctx.fillStyle = team.stone;
  roundRect(ctx, align === 'left' ? x : x - 26, 76, 26, 26, 7);
  ctx.fill();
  ctx.restore();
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

function drawSheet(ctx, state) {
  const { left, right, top, bottom, centreY, teeX } = SHEET;
  // Boards: dark band with gold accent stripe.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, left - 14, top - 18, right - left + 28, bottom - top + 32, 18);
  ctx.fill();
  const boardGrad = ctx.createLinearGradient(0, top - 14, 0, bottom + 14);
  boardGrad.addColorStop(0, '#2a5072');
  boardGrad.addColorStop(0.5, '#1d3e5e');
  boardGrad.addColorStop(1, '#0f2840');
  ctx.fillStyle = boardGrad;
  roundRect(ctx, left - 14, top - 14, right - left + 28, bottom - top + 28, 18);
  ctx.fill();

  // Advertising / sponsor boards along the side.
  ctx.save();
  ctx.fillStyle = 'rgba(244,197,66,0.85)';
  ctx.fillRect(left - 14, bottom + 6, right - left + 28, 5);
  ctx.fillStyle = 'rgba(8,20,35,0.7)';
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = 'center';
  const sponsorText = 'AURORA  CURLING  —  LAST  ROCK  CHAMPIONSHIP';
  ctx.fillText(sponsorText, (left + right) / 2, bottom + 3);
  ctx.restore();

  // Ice surface with subtle gradient and pebble texture.
  const iceGrad = ctx.createLinearGradient(left, top, right, bottom);
  iceGrad.addColorStop(0, '#eef7fc');
  iceGrad.addColorStop(0.5, '#dceef8');
  iceGrad.addColorStop(1, '#e8f4fb');
  ctx.fillStyle = iceGrad;
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.fillStyle = getIcePattern(ctx);
  ctx.fillRect(left, top, right - left, bottom - top);

  // Ice scratch marks: faint streaks from thousands of thrown stones.
  ctx.save();
  ctx.globalAlpha = state.settings && state.settings.quality === 'low' ? 0 : 0.4;
  ctx.fillStyle = getScratchPattern(ctx);
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.restore();

  // Subtle ice reflection sheen across the top of the sheet.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sheen = ctx.createLinearGradient(0, top, 0, top + 80);
  sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(left, top, right - left, 80);
  ctx.restore();

  // Painted lines under the ice.
  ctx.strokeStyle = 'rgba(70, 130, 180, 0.55)';
  ctx.lineWidth = 2;
  line(ctx, left, centreY, right, centreY);
  line(ctx, teeX, top, teeX, bottom);
  // Hog lines, wide and red, with labels.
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
  // Concentric rings with subtle radial shading for depth.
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
  // Inner glow on the button.
  const glow = ctx.createRadialGradient(teeX, centreY, 0, teeX, centreY, houseRadius * 0.3);
  glow.addColorStop(0, 'rgba(255,255,255,0.3)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(teeX, centreY, houseRadius * 0.3, 0, Math.PI * 2);
  ctx.fill();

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

function getScratchPattern(ctx) {
  if (scratchPattern) return scratchPattern;
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const tctx = tile.getContext('2d');
  let seed = 9876543;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 40; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const len = 20 + rand() * 80;
    const angle = rand() * 0.4 - 0.2; // mostly along the sheet
    tctx.strokeStyle = `rgba(180,210,235,${0.06 + rand() * 0.1})`;
    tctx.lineWidth = 0.5 + rand();
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    tctx.stroke();
  }
  scratchPattern = ctx.createPattern(tile, 'repeat');
  return scratchPattern;
}

function getStandPattern(ctx) {
  if (standPattern) return standPattern;
  const tile = document.createElement('canvas');
  tile.width = 4;
  tile.height = 4;
  const tctx = tile.getContext('2d');
  tctx.fillStyle = '#0e1f30';
  tctx.fillRect(0, 0, 4, 4);
  tctx.fillStyle = 'rgba(40,70,100,0.3)';
  tctx.fillRect(0, 0, 2, 2);
  standPattern = ctx.createPattern(tile, 'repeat');
  return standPattern;
}

// ---- stones, trails, brush ------------------------------------------------

function drawTrails(ctx, state) {
  for (const stone of state.stones) {
    if (stone.out || stone.trail.length < 2) continue;
    // The polished streak a stone leaves; swept stretches shine brighter.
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
  const team = TEAMS[stone.team] || { stone: '#888', stoneDark: '#444', stoneLight: '#aaa', accent: '#999' };
  const r = SHEET.stoneRadius;
  ctx.save();
  ctx.translate(stone.x, stone.y);

  // Soft drop shadow.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(3, 6, r * 1.1, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 40, 65, 0.35)';
  ctx.filter = 'blur(3px)';
  ctx.fill();
  ctx.filter = 'none';
  ctx.restore();

  // Granite body with radial highlight.
  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r);
  body.addColorStop(0, '#f4f7f9');
  body.addColorStop(0.45, '#c8d0d6');
  body.addColorStop(0.85, '#939ea7');
  body.addColorStop(1, '#6b7680');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 60, 75, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Running band.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(90, 110, 125, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Specular highlight.
  ctx.beginPath();
  ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.4, r * 0.25, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fill();

  // Coloured handle, turning with the stone's rotation.
  ctx.rotate(stone.angle || 0);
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

  // Spawn ice-chip particles at the brush head.
  if (!state.frozen && Math.random() < 0.5) {
    spawnChips(bx, by, 2);
  }

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(angle);
  // Brush head with bristles.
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
  // Shaft.
  ctx.strokeStyle = '#5b4632';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  line(ctx, -8, 0, -58, 26);
  ctx.fillStyle = TEAMS[stone.team] ? TEAMS[stone.team].stone : '#888';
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
  // Glowing dotted path showing the predicted trajectory including curl.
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
  const restLabel = preview.hogged ? 'SHORT — HOGGED' : 'RESTS HERE';
  const labelW = ctx.measureText(restLabel).width + 18;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  roundRect(ctx, rest.x - labelW / 2, rest.y - SHEET.stoneRadius - 28, labelW, 21, 10);
  ctx.fill();
  ctx.fillStyle = preview.hogged ? '#c0392b' : '#0d5c38';
  ctx.fillText(restLabel, rest.x, rest.y - SHEET.stoneRadius - 13);
  ctx.restore();
  void spin;
}

// ---- particle drawing -----------------------------------------------------

function drawParticles(ctx, kind) {
  if (kind === 'chips') {
    for (const p of particles.chips) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (kind === 'confetti') {
    for (const p of particles.confetti) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.colour;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
  } else if (kind === 'motes') {
    for (const m of particles.motes) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = m.colour;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ---- shot hint -----------------------------------------------------------

function drawShotHint(ctx, state) {
  if (!state.shotHint || state.phase !== 'aim') return;
  ctx.save();
  ctx.textAlign = 'center';
  const hint = state.shotHint;
  const x = VIEW.width / 2;
  const y = SHEET.bottom - 18;
  ctx.font = `800 14px ${FONT}`;
  const text = `${hint.label} — ${hint.desc}`;
  const w = ctx.measureText(text).width + 36;
  panel(ctx, x - w / 2, y - 15, w, 30, 15);
  ctx.fillStyle = '#f4c542';
  ctx.fillText(text, x, y + 5);
  ctx.restore();
}

// ---- control bar ----------------------------------------------------------

function drawControlBar(ctx, state) {
  panel(ctx, 46, 660, VIEW.width - 92, 48, 12);
  ctx.textAlign = 'left';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = '#eaf5fd';
  let msg = state.message;
  while (ctx.measureText(msg).width > 545 && msg.length > 4) msg = msg.slice(0, -2);
  if (msg !== state.message) msg += '…';
  ctx.fillText(msg, 68, 690);
  if (state.slowMo) {
    ctx.font = `800 12px ${FONT}`;
    ctx.fillStyle = '#f4c542';
    ctx.fillText('SLOW-MO', 68, 672);
  }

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

// ---- title screen --------------------------------------------------------

function drawTitle(ctx, state) {
  ctx.save();
  // Darken with a hero gradient.
  const dim = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  dim.addColorStop(0, 'rgba(4,14,26,0.78)');
  dim.addColorStop(0.5, 'rgba(4,14,26,0.55)');
  dim.addColorStop(1, 'rgba(4,14,26,0.72)');
  ctx.fillStyle = dim;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Hero: a stylized stone and house behind the title text.
  drawHeroStone(ctx, VIEW.width / 2, 200);

  panel(ctx, 250, 110, 780, 500, 22);
  ctx.textAlign = 'center';
  // Title with glow.
  ctx.save();
  ctx.shadowColor = '#f4c542';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 68px ${FONT}`;
  ctx.fillText('LAST ROCK', VIEW.width / 2, 210);
  ctx.restore();

  ctx.fillStyle = '#eaf5fd';
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText('Aurora Curling', VIEW.width / 2, 244);
  ctx.fillStyle = '#9fc3dd';
  ctx.font = `500 16px ${FONT}`;
  ctx.fillText('Four ends · six stones a side · sweep to hold the line', VIEW.width / 2, 266);

  // Mode selection cards.
  const modes = state.modes || [];
  const cardW = 142;
  const cardH = 86;
  const gap = 10;
  const totalW = modes.length * cardW + (modes.length - 1) * gap;
  const startX = (VIEW.width - totalW) / 2;
  const cardY = 292;
  modes.forEach((mode, i) => {
    const cx = startX + i * (cardW + gap);
    const selected = state.selectedMode === i;
    drawModeCard(ctx, cx, cardY, cardW, cardH, mode, selected);
  });

  // Difficulty selector.
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = '#9fc3dd';
  ctx.fillText('AI LEVEL', VIEW.width / 2, 406);
  const diffs = ['Club', 'Provincial', 'World'];
  diffs.forEach((d, i) => {
    const dx = VIEW.width / 2 - 130 + i * 130;
    const sel = state.difficultyIndex === i;
    ctx.fillStyle = sel ? '#f4c542' : 'rgba(120,180,225,0.2)';
    roundRect(ctx, dx - 50, 416, 100, 30, 8);
    ctx.fill();
    if (!sel) {
      ctx.strokeStyle = 'rgba(120,180,225,0.4)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.fillStyle = sel ? '#0b1e33' : '#dcebf7';
    ctx.font = `800 15px ${FONT}`;
    ctx.fillText(d, dx, 436);
  });

  ctx.font = `500 14px ${FONT}`;
  ctx.fillStyle = '#7fa5c0';
  ctx.fillText('← →  choose mode     1 2 3  AI level     ENTER  start     S  settings     A  achievements', VIEW.width / 2, 478);
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 22px ${FONT}`;
  ctx.fillText('PRESS ENTER OR CLICK TO BEGIN', VIEW.width / 2, 552);
  ctx.restore();
}

function drawHeroStone(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  // Faint house rings.
  for (const ring of [
    { r: 90, c: 'rgba(43,108,176,0.15)' },
    { r: 60, c: 'rgba(255,255,255,0.08)' },
    { r: 34, c: 'rgba(214,69,65,0.12)' },
  ]) {
    ctx.beginPath();
    ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.c;
    ctx.fill();
  }
  // A stone.
  const r = 30;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 6;
  const body = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.2, 0, 0, r);
  body.addColorStop(0, '#f4f7f9');
  body.addColorStop(0.5, '#c8d0d6');
  body.addColorStop(1, '#6b7680');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.restore();
  // Red handle.
  const handle = ctx.createLinearGradient(-r, 0, r, 0);
  handle.addColorStop(0, '#9c2a18');
  handle.addColorStop(0.5, '#ff8a66');
  handle.addColorStop(1, '#e5482e');
  ctx.fillStyle = handle;
  roundRect(ctx, -r * 0.82, -r * 0.30, r * 1.64, r * 0.60, r * 0.30);
  ctx.fill();
  ctx.restore();
}

function drawModeCard(ctx, x, y, w, h, mode, selected) {
  ctx.save();
  if (selected) {
    ctx.shadowColor = '#f4c542';
    ctx.shadowBlur = 16;
  }
  ctx.fillStyle = selected ? 'rgba(244,197,66,0.18)' : 'rgba(20,45,70,0.85)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = selected ? '#f4c542' : 'rgba(120,180,225,0.3)';
  ctx.lineWidth = selected ? 2.5 : 1.5;
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = selected ? '#f4c542' : '#eaf5fd';
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText(mode.label, x + w / 2, y + 24);
  ctx.font = `500 11px ${FONT}`;
  ctx.fillStyle = '#9fc3dd';
  // Wrap the description to at most three short lines inside the card.
  const words = mode.desc.split(' ');
  const lines = [''];
  for (const word of words) {
    const cur = lines[lines.length - 1];
    if ((cur + ' ' + word).trim().length <= 21) lines[lines.length - 1] = (cur + ' ' + word).trim();
    else if (lines.length < 3) lines.push(word);
  }
  lines.forEach((text, i) => ctx.fillText(text, x + w / 2, y + 42 + i * 14));
}

// ---- mode select (alias of title with focus on the cards) ----------------

function drawModeSelect(ctx, state) {
  drawTitle(ctx, state);
}

// ---- settings ------------------------------------------------------------

function drawSettings(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,26,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 140, 600, 440, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText('SETTINGS', VIEW.width / 2, 196);

  const s = state.settings;
  let y = 250;
  let rowIndex = 0;
  const drawRow = (label, value, valueColour) => {
    if (state.settingsCursor === rowIndex) {
      ctx.fillStyle = 'rgba(244,197,66,0.16)';
      roundRect(ctx, 384, y - 26, 512, 36, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(244,197,66,0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    rowIndex++;
    ctx.textAlign = 'left';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = '#eaf5fd';
    ctx.fillText(label, 400, y);
    ctx.textAlign = 'right';
    ctx.font = `800 18px ${FONT}`;
    ctx.fillStyle = valueColour || '#f4c542';
    ctx.fillText(value, 880, y);
    y += 42;
  };

  drawRow('Volume', `${Math.round(s.volume * 100)}%`, '#a8dcff');
  drawRow('Quality', s.quality, '#a8dcff');
  drawRow('Aim line', s.aimLine ? 'ON' : 'OFF', s.aimLine ? '#2e9e6b' : '#c2452d');
  drawRow('Shot hints', s.shotHints ? 'ON' : 'OFF', s.shotHints ? '#2e9e6b' : '#c2452d');

  ctx.textAlign = 'center';
  ctx.font = `500 15px ${FONT}`;
  ctx.fillStyle = '#7fa5c0';
  ctx.fillText('↑ ↓ navigate    ← → adjust    ESC / ENTER back', VIEW.width / 2, 490);
  ctx.font = `800 18px ${FONT}`;
  ctx.fillStyle = '#f4c542';
  ctx.fillText('PRESS ENTER TO RETURN', VIEW.width / 2, 540);
  ctx.restore();
}

// ---- end summary ---------------------------------------------------------

function drawEndSummary(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 14, 26, 0.5)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 362, 186, 556, 350, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eaf5fd';
  ctx.font = `900 36px ${FONT}`;
  ctx.fillText(`END ${state.end} COMPLETE`, VIEW.width / 2, 242);
  const result = state.lastEndResult;
  ctx.font = `800 24px ${FONT}`;
  if (result && result.team !== -1) {
    ctx.fillStyle = TEAMS[result.team].accent;
    ctx.fillText(`${TEAMS[result.team].name} SCORES ${result.points}`, VIEW.width / 2, 282);
  } else {
    ctx.fillStyle = '#c7deee';
    ctx.fillText('BLANK END — NO SCORE', VIEW.width / 2, 282);
  }
  drawScoreTable(ctx, state, VIEW.width / 2, 320);
  ctx.font = `700 19px ${FONT}`;
  ctx.fillStyle = '#c7deee';
  const nextHammer = TEAMS[state.nextHammer].name;
  ctx.fillText(state.end >= state.totalEnds && state.scores[0] !== state.scores[1]
    ? 'That settles the match.'
    : `${nextHammer} throws last next end.`, VIEW.width / 2, 452);
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 22px ${FONT}`;
  ctx.fillText('CLICK OR PRESS ENTER TO CONTINUE', VIEW.width / 2, 500);
  ctx.restore();
}

// ---- match end with ceremony ---------------------------------------------

function drawMatchEnd(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 14, 26, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Draw confetti for player win.
  if (!state.frozen && state.winner === 0 && particles.confetti.length < 20) {
    spawnConfetti(60);
  }
  drawParticles(ctx, 'confetti');

  panel(ctx, 322, 168, 636, 384, 22);
  ctx.textAlign = 'center';
  const winner = state.winner;

  // Trophy icon for the winner.
  drawTrophy(ctx, VIEW.width / 2, 210, winner === 0);

  ctx.fillStyle = winner === 0 ? '#f4c542' : '#a8dcff';
  ctx.font = `900 48px ${FONT}`;
  const headline = state.mode === 'practice' ? 'PRACTICE COMPLETE'
    : state.mode === 'challenge' ? 'ALL CHALLENGES DONE'
    : `${TEAMS[winner] ? TEAMS[winner].name : 'EMBER'} WINS!`;
  ctx.fillText(headline, VIEW.width / 2, 280);
  ctx.fillStyle = '#eaf5fd';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(`EMBER ${state.scores[0]} — ${state.scores[1]} ${TEAMS[1].name}`, VIEW.width / 2, 322);
  drawScoreTable(ctx, state, VIEW.width / 2, 358);

  drawScoreCurve(ctx, state, 470);
  // Post-match stats.
  drawMatchStats(ctx, state, 520);

  ctx.fillStyle = '#f4c542';
  ctx.font = `900 22px ${FONT}`;
  ctx.fillText('PRESS R FOR A REMATCH · ESC FOR MENU', VIEW.width / 2, 536);
  ctx.restore();
}

function drawTrophy(ctx, x, y, gold) {
  ctx.save();
  ctx.translate(x, y);
  const colour = gold ? '#f4c542' : '#a8dcff';
  ctx.shadowColor = colour;
  ctx.shadowBlur = 12;
  // Cup.
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.lineTo(18, -8);
  ctx.lineTo(14, 14);
  ctx.lineTo(-14, 14);
  ctx.closePath();
  ctx.fill();
  // Handles.
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-18, 0, 8, Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(18, 0, 8, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  // Base.
  ctx.fillRect(-10, 14, 20, 8);
  ctx.fillRect(-18, 22, 36, 6);
  ctx.restore();
}

function drawMatchStats(ctx, state, y) {
  if (!state.stats) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = '#9fc3dd';
  const stats = state.stats;
  const items = [
    { label: 'ACCURACY', value: `${stats.accuracy}%` },
    { label: 'TAKE-OUTS', value: String(stats.takeouts) },
    { label: 'DRAWS', value: String(stats.draws) },
    { label: 'SWEEP SEC', value: stats.sweepTime.toFixed(1) },
  ];
  const spacing = 130;
  const startX = VIEW.width / 2 - (items.length - 1) * spacing / 2;
  items.forEach((item, i) => {
    const x = startX + i * spacing;
    ctx.fillStyle = '#7fa5c0';
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText(item.label, x, y - 14);
    ctx.fillStyle = '#f4c542';
    ctx.font = `900 20px ${FONT}`;
    ctx.fillText(item.value, x, y + 4);
  });
  ctx.restore();
}

// ---- challenge result ----------------------------------------------------

function drawChallengeResult(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,26,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 362, 200, 556, 320, 20);
  ctx.textAlign = 'center';
  const result = state.lastChallengeResult;
  if (!result) { ctx.restore(); return; }
  ctx.fillStyle = result.passed ? '#f4c542' : '#a8dcff';
  ctx.font = `900 42px ${FONT}`;
  ctx.fillText(result.passed ? 'CHALLENGE COMPLETE' : 'TRY AGAIN', VIEW.width / 2, 264);
  ctx.fillStyle = '#eaf5fd';
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(result.name, VIEW.width / 2, 300);
  ctx.font = `500 17px ${FONT}`;
  ctx.fillStyle = '#c7deee';
  ctx.fillText(result.detail, VIEW.width / 2, 334);
  if (result.score != null) {
    ctx.fillStyle = '#f4c542';
    ctx.font = `900 28px ${FONT}`;
    ctx.fillText(`Score: ${result.score}`, VIEW.width / 2, 380);
  }
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 20px ${FONT}`;
  ctx.fillText('ENTER next challenge · R retry · ESC menu', VIEW.width / 2, 470);
  ctx.restore();
}

// ---- tournament bracket ---------------------------------------------------

function drawTournamentBracket(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,26,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 210, 130, 860, 460, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 36px ${FONT}`;
  ctx.fillText('AURORA CUP — TOURNAMENT', VIEW.width / 2, 186);

  const rounds = state.tournamentRounds || [];
  const roundNames = ['Quarter-final', 'Semi-final', 'AURORA CUP FINAL'];
  rounds.forEach((round, ri) => {
    const y = 226 + ri * 84;
    const isNext = round.won == null && ri === state.tournamentRound;
    ctx.fillStyle = isNext ? 'rgba(244,197,66,0.14)' : 'rgba(20,45,70,0.7)';
    roundRect(ctx, 250, y - 34, 780, 68, 12);
    ctx.fill();
    ctx.strokeStyle = isNext ? '#f4c542' : 'rgba(120,180,225,0.3)';
    ctx.lineWidth = isNext ? 2.5 : 1.5;
    ctx.stroke();
    // Opponent stone chip.
    const opp = round.opponent || {};
    ctx.beginPath();
    ctx.arc(292, y, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#c8d0d6';
    ctx.fill();
    ctx.fillStyle = opp.stone || '#888';
    roundRect(ctx, 292 - 14, y - 5, 28, 10, 5);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = `700 14px ${FONT}`;
    ctx.fillStyle = '#9fc3dd';
    ctx.fillText(roundNames[ri] || `Round ${ri + 1}`, 328, y - 8);
    ctx.font = `900 24px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`EMBER  vs  ${opp.name || '—'}`, 328, y + 20);
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = '#9fc3dd';
    const level = DIFFICULTIES[opp.difficulty] ? DIFFICULTIES[opp.difficulty].name : '';
    ctx.fillText(`AI level: ${level}`, 640, y + 20);
    const result = round.won != null ? (round.won ? 'WON' : 'LOST') : (isNext ? 'UP NEXT' : 'PENDING');
    ctx.textAlign = 'right';
    ctx.font = `900 22px ${FONT}`;
    ctx.fillStyle = round.won ? '#2e9e6b' : (round.won == null ? '#f4c542' : '#c2452d');
    ctx.fillText(result, 1000, y + 2);
    if (round.score) {
      ctx.fillStyle = '#eaf5fd';
      ctx.font = `800 18px ${FONT}`;
      ctx.fillText(round.score, 1000, y + 26);
    }
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 22px ${FONT}`;
  const next = rounds.some((r) => r.won === false)
    ? 'Tournament over — ENTER for menu'
    : 'ENTER to play the next round';
  ctx.fillText(next, VIEW.width / 2, 530);
  ctx.restore();
}

function drawScoreTable(ctx, state, centreX, topY) {
  const ends = state.endScores.length;
  if (ends === 0) return;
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

function drawAchievements(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,26,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 300, 96, 680, 528, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText('ACHIEVEMENTS', VIEW.width / 2, 150);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = '#9fc3dd';
  ctx.fillText(`${state.achievements.size} of ${ACHIEVEMENTS.length} unlocked`, VIEW.width / 2, 176);
  ACHIEVEMENTS.forEach((ach, i) => {
    const y = 216 + i * 46;
    const unlocked = state.achievements.has(ach.id);
    ctx.fillStyle = unlocked ? 'rgba(244,197,66,0.14)' : 'rgba(20,45,70,0.6)';
    roundRect(ctx, 340, y - 28, 600, 40, 9);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = `900 17px ${FONT}`;
    ctx.fillStyle = unlocked ? '#f4c542' : '#7fa5c0';
    ctx.fillText(unlocked ? '★' : '☆', 360, y);
    ctx.fillText(ach.name, 392, y);
    ctx.font = `500 14px ${FONT}`;
    ctx.fillStyle = unlocked ? '#dcebf7' : '#7fa5c0';
    ctx.fillText(ach.desc, 560, y);
  });
  ctx.textAlign = 'center';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = '#7fa5c0';
  ctx.fillText('Press A or ESC to close', VIEW.width / 2, 600);
  ctx.restore();
}

function drawScoreCurve(ctx, state, baseY) {
  if (!state.endScores || state.endScores.length === 0) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `700 11px ${FONT}`;
  ctx.fillStyle = '#7fa5c0';
  ctx.fillText('POINTS BY END', VIEW.width / 2, baseY - 44);
  const ends = state.endScores.length;
  const groupW = 64;
  const startX = VIEW.width / 2 - (ends * groupW) / 2;
  state.endScores.forEach((endScore, i) => {
    const gx = startX + i * groupW;
    endScore.forEach((pts, team) => {
      const h = Math.max(3, pts * 11);
      ctx.fillStyle = TEAMS[team].stone;
      roundRect(ctx, gx + 8 + team * 24, baseY - h, 20, h, 3);
      ctx.fill();
      ctx.font = `800 12px ${FONT}`;
      ctx.fillStyle = '#eaf5fd';
      ctx.fillText(String(pts), gx + 18 + team * 24, baseY - h - 5);
    });
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = '#7fa5c0';
    ctx.fillText(`E${i + 1}`, gx + groupW / 2, baseY + 15);
  });
  ctx.restore();
}

function drawHelp(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 14, 26, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 300, 110, 680, 500, 20);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText('HOW TO PLAY', 346, 166);
  ctx.font = `500 18px ${FONT}`;
  ctx.fillStyle = '#dcebf7';
  const lines = [
    'Mouse — aim line (the dotted path includes curl)',
    'A / D or Q / E — counter-clockwise / clockwise turn',
    'Hold mouse or SPACE — build weight; release to deliver',
    'Hold SPACE or mouse while sliding — sweep the stone',
    'Arrow keys — fine aim',
    '1 / 2 / 3 — AI level    M — mute    P — pause',
    'R — restart    H — this help    T — tutorial',
    'ESC — back to menu',
    '',
    'Modes: Quick Match · Tournament · Challenge',
    '       Hot Seat (2-player) · Practice',
    '',
    'Six stones each per end, four ends. Closest stone',
    'to the button scores one per stone nearer than the',
    "rival best. Scoring hands the hammer over; a blank",
    'end keeps it. Tied after four? Extra end.',
  ];
  lines.forEach((text, i) => ctx.fillText(text, 346, 210 + i * 28));
  ctx.restore();
}

function drawTutorial(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,26,0.75)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 320, 120, 640, 480, 20);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4c542';
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText('TUTORIAL', 366, 176);
  ctx.font = `500 18px ${FONT}`;
  ctx.fillStyle = '#dcebf7';
  const steps = [
    '',
    '1. AIM — Move the mouse left or right to point the',
    '   stone. The dotted line shows where it will curl to.',
    '',
    '2. TURN — Press A (counter-clockwise) or D (clockwise)',
    '   to set the handle. Curl is strongest as the stone slows.',
    '',
    '3. WEIGHT — Hold the mouse button or SPACE to build',
    '   power. The meter shows GUARD / DRAW / TEE / TAKE-OUT.',
    '   Release to deliver the stone.',
    '',
    '4. SWEEP — While the stone runs, hold SPACE to sweep.',
    '   Sweeping reduces friction and straightens the curl,',
    '   so the stone runs farther and holds its line.',
    '',
    '5. SCORE — Closest stone to the button wins the end.',
    '   Hammer (last stone) passes to the team that did',
    '   not score.',
    '',
    'Press T or H to close this overlay.',
  ];
  steps.forEach((text, i) => ctx.fillText(text, 366, 210 + i * 24));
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
