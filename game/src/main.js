// Last Rock — match flow and input.
// Four ends, six stones a side, hammer passing to the team that did not
// score. You are Ember (red); the Aurora AI skip throws Frost (blue).

import { SHEET, TEAMS, MATCH, PHYSICS, DIFFICULTIES } from './config.js';
import {
  makeStone, stepStones, anyMoving, speedOf, previewPath, hoggedOut, clamp,
} from './physics.js';
import { scoreEnd, planShot } from './ai.js';
import { drawGame } from './render.js';
import { initAudio, updateStoneAudio, playHit, playRelease, playScore, toggleMute } from './audio.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
document.body.classList.add('ready');

const state = {
  phase: 'title',           // title | aim | charging | sliding | aiThink | endSummary | matchEnd
  time: 0,
  stones: [],
  end: 1,
  totalEnds: MATCH.ends,
  stonesPerEnd: MATCH.stonesPerEnd,
  scores: [0, 0],
  endScores: [],
  hammer: 0,
  nextHammer: 0,
  turnTeam: 1,
  stonesLeft: [MATCH.stonesPerEnd, MATCH.stonesPerEnd],
  counting: { team: -1, points: 0, shot: null },
  message: 'Welcome to the Aurora Sheet.',
  aim: { angle: 0, fine: 0, spin: 1, weightFraction: 0.21, preview: null },
  chargeStartedAt: 0,
  lastWeightFraction: null,
  sweeping: false,
  sweepHeld: false,
  aiSweepPlan: false,
  aiTimer: 0,
  aiShot: null,
  difficultyIndex: 1,
  difficultyName: DIFFICULTIES[1].name,
  lastEndResult: null,
  winner: -1,
  showHelp: false,
  paused: false,
  frozen: false,            // screenshot scenes hold still
  muted: false,
};

function speedForWeight(fraction) {
  return PHYSICS.minSpeed + fraction * (PHYSICS.maxSpeed - PHYSICS.minSpeed);
}

function refreshPreview() {
  const speed = speedForWeight(state.aim.weightFraction);
  state.aim.preview = previewPath(state.aim.angle + state.aim.fine, speed, state.aim.spin);
}

function refreshCounting() {
  state.counting = scoreEnd(state.stones);
}

function startMatch() {
  state.scores = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.totalEnds = MATCH.ends;
  state.hammer = 0;               // you throw last in the first end
  state.winner = -1;
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.stonesLeft = [MATCH.stonesPerEnd, MATCH.stonesPerEnd];
  state.turnTeam = 1 - state.hammer;   // non-hammer throws first
  state.lastWeightFraction = null;
  refreshCounting();
  beginTurn(`End ${state.end}. ${TEAMS[state.hammer].name} has the hammer.`);
}

function beginTurn(prefix = '') {
  state.sweeping = false;
  state.sweepHeld = false;
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.aim.weightFraction = 0.21;
    state.aim.fine = 0;
    refreshPreview();
    state.message = prefix || 'Your stone — aim, then hold to set weight.';
  } else {
    state.phase = 'aiThink';
    state.aiTimer = 950;
    state.aiShot = null;
    state.message = prefix || 'Aurora skip is reading the house…';
  }
}

function deliver(team, angle, speed, spin, callName) {
  const stone = makeStone(team, SHEET.hackX, SHEET.centreY);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
  stone.angle = spin > 0 ? -0.5 : 0.5;
  state.stones.push(stone);
  state.stonesLeft[team] -= 1;
  state.lastWeightFraction = (speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed);
  state.phase = 'sliding';
  state.message = team === 0
    ? 'Stone away — hold SPACE to sweep!'
    : `Frost plays: ${callName}.`;
  playRelease();
}

function finishDelivery() {
  const delivered = state.stones.find((s) => s.delivered);
  let note = '';
  if (delivered) {
    if (hoggedOut(delivered)) {
      delivered.out = true;
      note = 'Hogged — short of the hog line, stone removed.';
    } else if (delivered.out) {
      note = 'That one ran through and out.';
    }
    delivered.delivered = false;
  }
  state.stones = state.stones.filter((s) => !s.out);
  state.sweeping = false;
  state.sweepHeld = false;
  refreshCounting();

  if (state.stonesLeft[0] === 0 && state.stonesLeft[1] === 0) {
    finishEnd();
    return;
  }
  state.turnTeam = 1 - state.turnTeam;
  beginTurn(note);
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.lastEndResult = result;
  const endScore = [0, 0];
  if (result.team !== -1) {
    endScore[result.team] = result.points;
    state.scores[result.team] += result.points;
    state.nextHammer = 1 - result.team;   // scoring hands the hammer over
  } else {
    state.nextHammer = state.hammer;      // blank end: hammer stays
  }
  state.endScores.push(endScore);
  state.phase = 'endSummary';
  state.message = result.team === -1
    ? 'Blank end.'
    : `${TEAMS[result.team].name} scores ${result.points}.`;
  playScore(result.team === 0);
}

function continueAfterEnd() {
  const matchDone = state.end >= state.totalEnds && state.scores[0] !== state.scores[1];
  if (matchDone) {
    state.winner = state.scores[0] > state.scores[1] ? 0 : 1;
    state.phase = 'matchEnd';
    state.message = `${TEAMS[state.winner].name} takes the match.`;
    return;
  }
  if (state.end >= state.totalEnds) state.totalEnds += 1;  // tied: extra end
  state.end += 1;
  state.hammer = state.nextHammer;
  startEnd();
}

// ---- input ----------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  if (state.phase !== 'aim' && state.phase !== 'charging') return;
  const point = canvasPoint(event);
  const angle = Math.atan2(point.y - SHEET.centreY, Math.max(60, point.x - SHEET.hackX));
  state.aim.angle = clamp(angle, -0.17, 0.17);
  refreshPreview();
});

canvas.addEventListener('mousedown', (event) => {
  initAudio();
  event.preventDefault();
  pressAction();
});
window.addEventListener('mouseup', () => releaseAction());

function pressAction() {
  if (state.phase === 'title') { startMatch(); return; }
  if (state.phase === 'endSummary') { continueAfterEnd(); return; }
  if (state.phase === 'matchEnd') { startMatch(); return; }
  if (state.phase === 'aim' && state.turnTeam === 0) {
    state.phase = 'charging';
    state.chargeStartedAt = performance.now();
    state.aim.weightFraction = 0;
    refreshPreview();
    state.message = 'Building weight — release to deliver!';
    return;
  }
  if (state.phase === 'sliding') state.sweepHeld = true;
}

function releaseAction() {
  if (state.phase === 'charging' && state.turnTeam === 0) {
    const speed = speedForWeight(state.aim.weightFraction);
    deliver(0, state.aim.angle + state.aim.fine, speed, state.aim.spin, 'your call');
    return;
  }
  state.sweepHeld = false;
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ' || key.startsWith('arrow')) event.preventDefault();
  initAudio();
  if (key === 'h') { state.showHelp = !state.showHelp; return; }
  if (key === 'm') { state.muted = toggleMute(); return; }
  if (key === 'p') { state.paused = !state.paused; return; }
  if (key === 'r') { startMatch(); return; }
  if (key === '1' || key === '2' || key === '3') {
    state.difficultyIndex = Number(key) - 1;
    state.difficultyName = DIFFICULTIES[state.difficultyIndex].name;
    state.message = `AI level: ${state.difficultyName}.`;
    return;
  }
  if (key === 'enter') {
    if (state.phase === 'title') startMatch();
    else if (state.phase === 'endSummary') continueAfterEnd();
    else if (state.phase === 'matchEnd') startMatch();
    return;
  }
  if (state.phase === 'aim' || state.phase === 'charging') {
    if (key === 'a' || key === 'q') { state.aim.spin = -1; refreshPreview(); }
    if (key === 'd' || key === 'e') { state.aim.spin = 1; refreshPreview(); }
    if (key === 'arrowup') { state.aim.fine = clamp(state.aim.fine - 0.0016, -0.03, 0.03); refreshPreview(); }
    if (key === 'arrowdown') { state.aim.fine = clamp(state.aim.fine + 0.0016, -0.03, 0.03); refreshPreview(); }
  }
  if (key === ' ' && !event.repeat) pressAction();
});

window.addEventListener('keyup', (event) => {
  if (event.key === ' ') releaseAction();
});

// ---- main loop --------------------------------------------------------------

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!state.paused && !state.frozen) update(dt, now);
  state.time = now;
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}

function update(dt, now) {
  if (state.phase === 'charging') {
    const held = (now - state.chargeStartedAt) / 1000;
    state.aim.weightFraction = clamp(held / 2.6, 0, 1);
    refreshPreview();
  }

  if (state.phase === 'aiThink') {
    state.aiTimer -= dt * 1000;
    if (state.aiTimer <= 0 && !state.aiShot) {
      state.aiShot = planShot(
        state.stones, 1, state.stonesLeft[1], state.hammer === 1,
        DIFFICULTIES[state.difficultyIndex],
      );
      state.aiTimer = 420;
    } else if (state.aiTimer <= 0 && state.aiShot) {
      const shot = state.aiShot;
      state.aiShot = null;
      state.aiSweepPlan = shot.speed < 430;
      deliver(1, shot.angle, shot.speed, shot.spin, shot.kind);
    }
  }

  if (state.phase === 'sliding') {
    const delivered = state.stones.find((s) => s.delivered);
    if (delivered && delivered.team === 0) {
      state.sweeping = state.sweepHeld && speedOf(delivered) > 45;
    } else if (delivered && delivered.team === 1) {
      // The AI sweeps its draws only when the stone looks light: projected
      // rest point short of the tee, never on a stone already running deep.
      const speed = speedOf(delivered);
      const projectedRest = delivered.x + (speed * speed) / (2 * PHYSICS.friction);
      state.sweeping = state.aiSweepPlan && !delivered.touched &&
        speed < 210 && projectedRest < SHEET.teeX - 26;
    } else {
      state.sweeping = false;
    }
    const events = stepStones(state.stones, dt, state.sweeping);
    for (const event of events) playHit(event.strength);
    refreshCounting();
    updateStoneAudio(delivered ? speedOf(delivered) : 0, state.sweeping);
    if (!anyMoving(state.stones)) {
      updateStoneAudio(0, false);
      finishDelivery();
    }
  } else {
    updateStoneAudio(0, false);
  }
}

// ---- screenshot scenes --------------------------------------------------------
// Deterministic, frozen scenes so the entry screenshots are real renders of
// this code at its most complete: mid-end with sweeping, aiming, and the
// end summary. Reachable as #demo, #aim and #score; normal play is untouched.

function placeStone(team, x, y, angle = 0.4) {
  const stone = makeStone(team, x, y);
  stone.angle = angle;
  state.stones.push(stone);
  return stone;
}

function setupScene(name) {
  state.frozen = true;
  state.endScores = [[2, 0], [2, 3]];
  state.scores = [4, 3];
  state.end = 3;
  state.hammer = 0;
  state.nextHammer = 1;
  state.stones = [];
  // A live house: Ember shot stone, Frost biting, guards out front.
  placeStone(0, SHEET.teeX - 18, SHEET.centreY - 26, 0.5);
  placeStone(1, SHEET.teeX + 44, SHEET.centreY + 38, -0.7);
  placeStone(0, SHEET.teeX + 78, SHEET.centreY - 64, 1.1);
  placeStone(1, SHEET.teeX - 96, SHEET.centreY + 72, 0.2);
  placeStone(1, SHEET.teeX - 212, SHEET.centreY - 8, -0.3);   // centre guard
  placeStone(0, SHEET.teeX - 178, SHEET.centreY + 88, 0.9);   // corner guard
  refreshCounting();

  if (name === 'demo') {
    state.phase = 'sliding';
    state.turnTeam = 0;
    state.stonesLeft = [2, 3];
    const running = placeStone(0, SHEET.hogX + 118, SHEET.centreY - 44, 0.8);
    running.delivered = true;
    running.moving = true;
    running.vx = 210;
    running.vy = 14;
    running.spin = 1;
    for (let i = 0; i < 26; i++) {
      running.trail.push({
        x: running.x - i * 13,
        y: running.y - Math.sin(i / 5) * 7 - i * 0.7,
        swept: i < 17,
      });
    }
    running.trail.reverse();
    state.sweeping = true;
    state.lastWeightFraction = 0.22;
    state.message = 'Sweeping the draw — hold the line!';
  } else if (name === 'aim') {
    state.phase = 'aim';
    state.turnTeam = 0;
    state.stonesLeft = [3, 3];
    state.aim.angle = 0.012;
    state.aim.spin = 1;
    state.aim.weightFraction = 0.21;
    refreshPreview();
    state.message = 'Your stone — draw around the guard.';
  } else if (name === 'score') {
    state.phase = 'endSummary';
    state.turnTeam = 1;
    state.stonesLeft = [0, 0];
    state.endScores = [[2, 0], [0, 3], [2, 0]];
    state.scores = [4, 3];
    state.lastEndResult = { team: 0, points: 2 };
    state.message = 'Ember scores 2.';
  } else if (name === 'title') {
    state.phase = 'title';
    state.stones = [];
    state.scores = [0, 0];
    state.endScores = [];
    state.end = 1;
    state.stonesLeft = [6, 6];
    refreshCounting();
    state.message = 'Welcome to the Aurora Sheet.';
  }
}

const scene = (location.hash || '').replace('#', '');
if (['demo', 'aim', 'score', 'title'].includes(scene)) setupScene(scene);
else refreshCounting();

requestAnimationFrame(frame);
