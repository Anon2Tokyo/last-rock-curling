// Last Rock — match flow, game modes and input.
// You are Ember (red). The Aurora AI skip throws Frost (blue).
// Modes: Quick Match, Tournament, Challenge, Hot Seat, Practice.

import { VIEW, SHEET, TEAMS, MATCH, PHYSICS, DIFFICULTIES, MODES, OPPONENTS, CHALLENGES, SHOT_TYPES, DEFAULT_SETTINGS, ACHIEVEMENTS } from './config.js';
import {
  makeStone, stepStones, anyMoving, speedOf, previewPath, hoggedOut, clamp,
  distanceToButton,
} from './physics.js';
import { scoreEnd, planShot } from './ai.js';
import { drawGame, spawnConfetti, spawnChips, resetParticles } from './render.js';
import { initAudio, updateStoneAudio, playHit, playRelease, playScore, playWin, toggleMute, setVolume } from './audio.js';

const DEFAULT_TEAM1 = { ...TEAMS[1] };
const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
document.body.classList.add('ready');

// ---- Settings & achievements persistence ---------------------------------

function loadSettings() {
  try {
    const raw = localStorage.getItem('lastrock_settings');
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (e) { /* ignore */ }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings() {
  try { localStorage.setItem('lastrock_settings', JSON.stringify(state.settings)); } catch (e) { /* ignore */ }
}

function loadAchievements() {
  try {
    const raw = localStorage.getItem('lastrock_achievements');
    if (raw) return new Set(JSON.parse(raw));
  } catch (e) { /* ignore */ }
  return new Set();
}

function unlockAchievement(id) {
  if (state.achievements.has(id)) return;
  state.achievements.add(id);
  try { localStorage.setItem('lastrock_achievements', JSON.stringify([...state.achievements])); } catch (e) { /* ignore */ }
  const ach = ACHIEVEMENTS.find((a) => a.id === id);
  if (ach) state.achievementQueue.push(ach);
}

// ---- State ----------------------------------------------------------------

const state = {
  phase: 'title',           // title | modeSelect | settings | aim | charging | sliding | aiThink | endSummary | matchEnd | challengeResult | tournamentBracket
  mode: 'match',
  modes: Object.entries(MODES).map(([key, m]) => ({ key, ...m })),
  selectedMode: 0,
  time: 0,
  dt: 0.016,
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
  sweepTime: 0,
  aiSweepPlan: false,
  aiTimer: 0,
  aiShot: null,
  difficultyIndex: 1,
  difficultyName: DIFFICULTIES[1].name,
  lastEndResult: null,
  winner: -1,
  showHelp: false,
  showTutorial: false,
  showAchievements: false,
  slowMo: false,
  paused: false,
  frozen: false,
  muted: false,
  shotHint: null,
  settings: loadSettings(),
  achievements: loadAchievements(),
  achievementQueue: [],
  // Tournament state.
  tournamentRound: 0,
  tournamentRounds: [],
  // Challenge state.
  challengeIndex: 0,
  challengeShotsUsed: 0,
  lastChallengeResult: null,
  // Stats.
  stats: null,
  shotLog: [],
  // Settings cursor.
  settingsCursor: 0,
};

function speedForWeight(fraction) {
  return PHYSICS.minSpeed + fraction * (PHYSICS.maxSpeed - PHYSICS.minSpeed);
}

function refreshPreview() {
  if (!state.settings.aimLine) {
    state.aim.preview = null;
    return;
  }
  const speed = speedForWeight(state.aim.weightFraction);
  state.aim.preview = previewPath(state.aim.angle + state.aim.fine, speed, state.aim.spin);
}

function refreshCounting() {
  state.counting = scoreEnd(state.stones);
}

// ---- Shot hint: infer the shot type from the aim and house state ----------

function inferShotHint() {
  if (!state.settings.shotHints) { state.shotHint = null; return; }
  const rest = state.aim.preview ? state.aim.preview.rest : null;
  if (!rest) { state.shotHint = null; return; }
  const distToButton = rest ? Math.hypot(rest.x - SHEET.teeX, rest.y - SHEET.centreY) : 999;
  // Check if aiming at a rival stone.
  const aimedAt = state.stones.find((s) => !s.out && s.x > SHEET.hogX &&
    Math.hypot(s.x - rest.x, s.y - rest.y) < SHEET.stoneRadius * 2.5);
  if (aimedAt && aimedAt.team !== state.turnTeam) {
    if (state.aim.weightFraction > 0.4) {
      state.shotHint = SHOT_TYPES.find((t) => t.id === 'takeout');
    } else {
      state.shotHint = SHOT_TYPES.find((t) => t.id === 'freeze');
    }
    return;
  }
  if (aimedAt && aimedAt.team === state.turnTeam && state.aim.weightFraction >= 0.3) {
    state.shotHint = SHOT_TYPES.find((t) => t.id === 'raise');
    return;
  }
  if (state.aim.weightFraction < 0.15) {
    state.shotHint = SHOT_TYPES.find((t) => t.id === 'guard');
  } else if (distToButton < SHEET.houseRadius * 0.7) {
    state.shotHint = SHOT_TYPES.find((t) => t.id === 'draw');
  } else if (distToButton < SHEET.houseRadius + 20) {
    state.shotHint = SHOT_TYPES.find((t) => t.id === 'draw');
  } else {
    state.shotHint = null;
  }
}

// ---- Match lifecycle ------------------------------------------------------

function startMatch() {
  const modeConfig = MODES[state.mode];
  TEAMS[1] = { ...DEFAULT_TEAM1 };
  TEAMS[0].label = state.mode === 'hotseat' ? 'Player 1' : 'You';
  TEAMS[1].label = state.mode === 'hotseat' ? 'Player 2' : 'Aurora AI';
  state.scores = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.totalEnds = modeConfig.ends || MATCH.ends;
  state.stonesPerEnd = MATCH.stonesPerEnd;
  state.hammer = 0;
  state.winner = -1;
  state.shotLog = [];
  state.sweepTime = 0;
  state.stats = null;
  resetParticles();
  if (state.mode === 'practice') {
    startPractice();
    return;
  }
  if (state.mode === 'challenge') {
    startChallenge();
    return;
  }
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.stonesLeft = [state.stonesPerEnd, state.stonesPerEnd];
  state.turnTeam = 1 - state.hammer;
  state.lastWeightFraction = null;
  refreshCounting();
  beginTurn(`End ${state.end}. ${TEAMS[state.hammer].name} has the hammer.`);
}

function beginTurn(prefix = '') {
  state.sweeping = false;
  state.sweepHeld = false;
  // In hot-seat, the turn team is whoever's up — both are human.
  // In match/tournament, team 0 is human, team 1 is AI.
  // In practice, it's always the player's turn.
  const isAITurn = state.mode !== 'hotseat' && state.mode !== 'practice' &&
    state.turnTeam === 1;
  if (!isAITurn) {
    state.phase = 'aim';
    state.aim.weightFraction = 0.21;
    state.aim.fine = 0;
    state.aim.spin = state.turnTeam === 0 ? 1 : -1;
    refreshPreview();
    inferShotHint();
    const teamName = TEAMS[state.turnTeam] ? TEAMS[state.turnTeam].name : 'EMBER';
    state.message = prefix || `${teamName} — aim, then hold to set weight.`;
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
  // Log the shot for stats.
  state.shotLog.push({
    team, kind: callName,
    weight: state.lastWeightFraction,
    takeout: state.lastWeightFraction > 0.4,
  });
  state.message = team === 0 || state.mode === 'hotseat'
    ? 'Stone away — hold SPACE to sweep!'
    : `${TEAMS[1].name} plays: ${callName}.`;
  playRelease();
}

function finishDelivery() {
  const delivered = state.stones.find((s) => s.delivered);
  let note = '';
  if (delivered) {
    const lastShot = state.shotLog[state.shotLog.length - 1];
    if (lastShot) {
      lastShot.hogged = hoggedOut(delivered);
      lastShot.ranOut = delivered.out;
      lastShot.touched = delivered.touched;
    }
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

  if (state.mode === 'practice') {
    // Practice: keep going until stones run out, then offer reset.
    if (state.stonesLeft[0] === 0) {
      state.message = 'Practice complete. Press R to reset.';
      state.phase = 'matchEnd';
      state.winner = 0;
      return;
    }
    state.turnTeam = 0;
    beginTurn(note);
    return;
  }

  if (state.mode === 'challenge') {
    finishChallengeShot(note);
    return;
  }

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
    state.nextHammer = 1 - result.team;
    // Achievement checks.
    if (result.team === 0 && state.hammer !== 0) unlockAchievement('steal');
    if (result.points >= 3) unlockAchievement('three_spot');
  } else {
    state.nextHammer = state.hammer;
    if (state.hammer === 0) unlockAchievement('blank_end');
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
    computeStats();
    // Achievements.
    if (state.winner === 0) {
      unlockAchievement('first_win');
      if (state.scores[1] === 0) unlockAchievement('shutout');
    }
    if (state.sweepTime > 5) unlockAchievement('sweeper');
    if (state.mode === 'tournament') {
      handleTournamentResult();
    } else {
      playWin();
      spawnConfetti(80);
    }
    return;
  }
  if (state.end >= state.totalEnds) state.totalEnds += 1;
  state.end += 1;
  state.hammer = state.nextHammer;
  startEnd();
}

// ---- Stats ----------------------------------------------------------------

function computeStats() {
  const playerShots = state.shotLog.filter((s) => s.team === 0);
  const takeouts = playerShots.filter((s) => s.takeout).length;
  const draws = playerShots.filter((s) => !s.takeout).length;
  // Accuracy: fraction of shots that weren't hogged or run through.
  const good = playerShots.filter((s) => !s.hogged && !s.ranOut).length;
  const accuracy = playerShots.length > 0 ? Math.round((good / playerShots.length) * 100) : 0;
  state.stats = { takeouts, draws, accuracy, sweepTime: state.sweepTime };
}

// ---- Tournament -----------------------------------------------------------

function startTournament() {
  state.scores = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.totalEnds = MODES.tournament.ends;
  state.hammer = 0;
  state.winner = -1;
  state.shotLog = [];
  state.sweepTime = 0;
  state.stats = null;
  TEAMS[0].label = 'You';
  resetParticles();
  state.tournamentRound = 0;
  state.tournamentRounds = OPPONENTS.map((opp) => ({
    opponent: opp,
    won: null,
    score: null,
  }));
  state.difficultyIndex = OPPONENTS[0].difficulty;
  state.difficultyName = DIFFICULTIES[state.difficultyIndex].name;
  // Override team 1 for the current opponent.
  TEAMS[1] = { ...TEAMS[1], name: OPPONENTS[0].name, ...OPPONENTS[0] };
  startEnd();
}

function handleTournamentResult() {
  const round = state.tournamentRounds[state.tournamentRound];
  if (round) {
    round.won = state.winner === 0;
    round.score = `${state.scores[0]}–${state.scores[1]}`;
  }
  if (state.winner === 0 && state.tournamentRound < OPPONENTS.length - 1) {
    state.tournamentRound++;
    const opp = OPPONENTS[state.tournamentRound];
    state.difficultyIndex = opp.difficulty;
    state.difficultyName = DIFFICULTIES[opp.difficulty].name;
    TEAMS[1] = { ...TEAMS[1], name: opp.name, ...opp };
    state.phase = 'tournamentBracket';
  } else if (state.winner === 0) {
    unlockAchievement('champ');
    playWin();
    spawnConfetti(120);
  } else {
    state.phase = 'tournamentBracket';
  }
}

// ---- Challenge mode -------------------------------------------------------

function startChallenge() {
  state.challengeIndex = 0;
  state.challengeShotsUsed = 0;
  loadChallengeLevel();
}

function loadChallengeLevel() {
  const challenge = CHALLENGES[state.challengeIndex];
  if (!challenge) {
    state.phase = 'matchEnd';
    state.winner = 0;
    state.message = 'All challenges complete!';
    unlockAchievement('surgical');
    playWin();
    spawnConfetti(100);
    return;
  }
  state.stones = [];
  for (const s of challenge.stones) {
    const stone = makeStone(s.team, s.x, s.y);
    stone.angle = s.angle;
    state.stones.push(stone);
  }
  state.stonesLeft = [challenge.shotsAllowed, 0];
  state.stonesPerEnd = challenge.shotsAllowed;
  state.end = state.challengeIndex + 1;
  state.totalEnds = CHALLENGES.length;
  state.scores = [0, 0];
  state.endScores = [];
  state.hammer = 0;
  state.turnTeam = 0;
  state.phase = 'aim';
  state.aim.weightFraction = 0.21;
  state.aim.fine = 0;
  state.aim.spin = 1;
  state.lastWeightFraction = null;
  refreshCounting();
  refreshPreview();
  inferShotHint();
  state.message = `${challenge.name}: ${challenge.brief}`;
}

function finishChallengeShot(note) {
  const challenge = CHALLENGES[state.challengeIndex];
  state.challengeShotsUsed++;
  const result = evaluateChallenge(challenge);
  state.lastChallengeResult = {
    name: challenge.name,
    passed: result.passed,
    detail: result.detail,
    score: result.score,
  };
  state.phase = 'challengeResult';
  state.message = result.passed ? 'Challenge complete!' : 'Try again.';
  if (result.passed) playScore(true);
}

function evaluateChallenge(challenge) {
  const stones = state.stones.filter((s) => !s.out);
  const goal = challenge.goal;
  if (goal === 'button') {
    const mine = stones.filter((s) => s.team === 0);
    if (mine.length === 0) return { passed: false, detail: 'No stone in play.', score: 0 };
    const best = mine.sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
    const dist = distanceToButton(best);
    const passed = dist < SHEET.houseRadius;
    const score = Math.max(0, Math.round(1000 - dist * 4));
    if (dist < 10) unlockAchievement('surgical');
    return {
      passed,
      detail: `Your stone is ${Math.round(dist)}px from the button.`,
      score,
    };
  }
  if (goal === 'peel') {
    const guards = stones.filter((s) => s.team !== 0 && s.x < SHEET.teeX - SHEET.houseRadius && s.x > SHEET.hogX);
    const passed = guards.length === 0;
    return {
      passed,
      detail: passed ? 'Guard peeled cleanly.' : `${guards.length} guard(s) remain.`,
      score: passed ? 500 : 0,
    };
  }
  if (goal === 'double') {
    const opp = stones.filter((s) => s.team !== 0);
    const passed = opp.length === 0;
    return {
      passed,
      detail: passed ? 'Double cleared — both rival stones gone!' : `${opp.length} rival stone(s) remain. Clear both.`,
      score: passed ? 700 : 0,
    };
  }
  if (goal === 'tap') {
    const opp = stones.filter((s) => s.team !== 0);
    const mine = stones.filter((s) => s.team === 0);
    if (opp.length === 0 || mine.length === 0) return { passed: false, detail: 'Need both stones in play.', score: 0 };
    const oppDist = distanceToButton(opp[0]);
    const myDist = distanceToButton(mine[0]);
    const passed = myDist < SHEET.houseRadius && oppDist > 40;
    return {
      passed,
      detail: `Your stone ${Math.round(myDist)}px, rival ${Math.round(oppDist)}px.`,
      score: passed ? 600 : 0,
    };
  }
  if (goal === 'comearound') {
    const mine = stones.filter((s) => s.team === 0).sort((a, b) => distanceToButton(a) - distanceToButton(b));
    if (mine.length === 0) return { passed: false, detail: 'No stone in play.', score: 0 };
    const dist = distanceToButton(mine[0]);
    const shot = scoreEnd(stones);
    const passed = shot.team === 0 && dist < SHEET.houseRadius;
    return {
      passed,
      detail: `Shot stone ${Math.round(dist)}px from button, ${shot.team === 0 ? 'you are shot' : 'rival is shot'}.`,
      score: passed ? 800 : 0,
    };
  }
  return { passed: false, detail: 'Unknown challenge.', score: 0 };
}

function nextChallenge() {
  state.challengeIndex++;
  state.challengeShotsUsed = 0;
  loadChallengeLevel();
}

// ---- Practice mode --------------------------------------------------------

function startPractice() {
  state.stones = [];
  state.stonesLeft = [8, 0];
  state.stonesPerEnd = 8;
  state.turnTeam = 0;
  state.end = 1;
  state.totalEnds = 1;
  state.scores = [0, 0];
  state.endScores = [];
  state.hammer = 0;
  state.phase = 'aim';
  state.aim.weightFraction = 0.21;
  state.aim.fine = 0;
  state.aim.spin = 1;
  state.lastWeightFraction = null;
  refreshCounting();
  refreshPreview();
  inferShotHint();
  state.message = 'Practice — experiment freely. Press R to reset stones.';
}

// ---- Input ----------------------------------------------------------------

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
  inferShotHint();
});

canvas.addEventListener('mousedown', (event) => {
  initAudio();
  event.preventDefault();
  if (state.phase === 'title' && titleClick(canvasPoint(event))) return;
  pressAction();
});

// Hit-test the title screen cards and AI-level pills (geometry mirrors render.js).
function titleClick(point) {
  const cardW = 142, cardH = 86, gap = 10, cardY = 292;
  const totalW = state.modes.length * cardW + (state.modes.length - 1) * gap;
  const startX = (VIEW.width - totalW) / 2;
  for (let i = 0; i < state.modes.length; i++) {
    const cx = startX + i * (cardW + gap);
    if (point.x >= cx && point.x <= cx + cardW && point.y >= cardY && point.y <= cardY + cardH) {
      if (state.selectedMode === i) { startSelectedMode(); }
      else state.selectedMode = i;
      return true;
    }
  }
  for (let i = 0; i < 3; i++) {
    const dx = VIEW.width / 2 - 130 + i * 130;
    if (point.x >= dx - 50 && point.x <= dx + 50 && point.y >= 416 && point.y <= 446) {
      state.difficultyIndex = i;
      state.difficultyName = DIFFICULTIES[i].name;
      return true;
    }
  }
  return false;
}
window.addEventListener('mouseup', () => releaseAction());

// Touch support: treat touch like mouse.
canvas.addEventListener('touchstart', (event) => {
  event.preventDefault();
  initAudio();
  if (event.touches.length > 0) {
    const touch = event.touches[0];
    const fakeEvent = { clientX: touch.clientX, clientY: touch.clientY };
    if (state.phase === 'aim' || state.phase === 'charging') {
      const point = canvasPoint(fakeEvent);
      const angle = Math.atan2(point.y - SHEET.centreY, Math.max(60, point.x - SHEET.hackX));
      state.aim.angle = clamp(angle, -0.17, 0.17);
      refreshPreview();
      inferShotHint();
    }
  }
  pressAction();
}, { passive: false });

canvas.addEventListener('touchmove', (event) => {
  event.preventDefault();
  if (event.touches.length > 0 && (state.phase === 'aim' || state.phase === 'charging')) {
    const touch = event.touches[0];
    const point = canvasPoint({ clientX: touch.clientX, clientY: touch.clientY });
    const angle = Math.atan2(point.y - SHEET.centreY, Math.max(60, point.x - SHEET.hackX));
    state.aim.angle = clamp(angle, -0.17, 0.17);
    refreshPreview();
    inferShotHint();
  }
}, { passive: false });

canvas.addEventListener('touchend', (event) => {
  event.preventDefault();
  releaseAction();
}, { passive: false });

function pressAction() {
  setVolume(state.settings.volume);
  if (state.phase === 'title') {
    state.selectedMode = state.selectedMode || 0;
    startSelectedMode();
    return;
  }
  if (state.phase === 'endSummary') { continueAfterEnd(); return; }
  if (state.phase === 'matchEnd') {
    if (state.mode === 'challenge' && state.challengeIndex < CHALLENGES.length - 1) {
      nextChallenge();
    } else {
      startSelectedMode();
    }
    return;
  }
  if (state.phase === 'challengeResult') {
    if (state.lastChallengeResult && state.lastChallengeResult.passed) {
      nextChallenge();
    } else {
      loadChallengeLevel();
    }
    return;
  }
  if (state.phase === 'tournamentBracket') {
    if (state.winner === 0 && state.tournamentRound < OPPONENTS.length) {
      state.scores = [0, 0];
      state.endScores = [];
      state.end = 1;
      state.totalEnds = MODES.tournament.ends;
      state.hammer = 0;
      state.winner = -1;
      startEnd();
    } else {
      state.phase = 'title';
    }
    return;
  }
  if (state.phase === 'settings') { state.phase = 'title'; return; }
  const isPlayerTurn = state.phase === 'aim' &&
    (state.mode === 'hotseat' || state.mode === 'practice' || state.turnTeam === 0);
  if (state.phase === 'aim' && isPlayerTurn) {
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
  if (state.phase === 'charging') {
    const isPlayerTurn = state.mode === 'hotseat' || state.mode === 'practice' || state.turnTeam === 0;
    if (isPlayerTurn) {
      const speed = speedForWeight(state.aim.weightFraction);
      deliver(state.turnTeam, state.aim.angle + state.aim.fine, speed, state.aim.spin, 'your call');
      return;
    }
  }
  state.sweepHeld = false;
}

function startSelectedMode() {
  state.mode = state.modes[state.selectedMode].key;
  if (state.mode === 'tournament') {
    startTournament();
  } else {
    startMatch();
  }
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ' || key.startsWith('arrow')) event.preventDefault();
  initAudio();
  if (key === 'h') { state.showHelp = !state.showHelp; return; }
  if (key === 't') { state.showTutorial = !state.showTutorial; return; }
  if (key === 'a' && state.phase === 'title') { state.showAchievements = !state.showAchievements; return; }
  if (key === 'l') { state.slowMo = !state.slowMo; state.message = state.slowMo ? 'Slow motion on.' : 'Slow motion off.'; return; }
  if (key === 'm') { state.muted = toggleMute(); return; }
  if (key === 'p') { state.paused = !state.paused; return; }
  if (key === 'r') {
    if (state.mode === 'practice') { startPractice(); return; }
    if (state.mode === 'challenge' && state.phase !== 'title') { loadChallengeLevel(); return; }
    startSelectedMode();
    return;
  }
  if (key === 'escape') {
    if (state.showAchievements || state.showHelp || state.showTutorial) {
      state.showAchievements = false; state.showHelp = false; state.showTutorial = false; return;
    }
    if (state.phase === 'settings') { state.phase = 'title'; return; }
    if (state.phase !== 'title') { state.phase = 'title'; return; }
  }
  if (key === 's' && state.phase === 'title') { state.phase = 'settings'; return; }
  if (key === '1' || key === '2' || key === '3') {
    if (state.phase === 'title' || state.phase === 'settings') {
      state.difficultyIndex = Number(key) - 1;
      state.difficultyName = DIFFICULTIES[state.difficultyIndex].name;
      state.message = `AI level: ${state.difficultyName}.`;
      return;
    }
  }
  // Mode selection on title screen.
  if (state.phase === 'title') {
    if (key === 'arrowleft') {
      state.selectedMode = (state.selectedMode - 1 + state.modes.length) % state.modes.length;
      return;
    }
    if (key === 'arrowright') {
      state.selectedMode = (state.selectedMode + 1) % state.modes.length;
      return;
    }
  }
  if (state.phase === 'settings') {
    handleSettingsInput(key);
    return;
  }
  if (key === 'enter') {
    if (state.phase === 'title') { startSelectedMode(); return; }
    if (state.phase === 'endSummary') { continueAfterEnd(); return; }
    if (state.phase === 'matchEnd') {
      if (state.mode === 'challenge' && state.challengeIndex < CHALLENGES.length - 1) {
        nextChallenge();
      } else {
        startSelectedMode();
      }
      return;
    }
    if (state.phase === 'challengeResult') {
      if (state.lastChallengeResult && state.lastChallengeResult.passed) {
        nextChallenge();
      } else {
        loadChallengeLevel();
      }
      return;
    }
    if (state.phase === 'tournamentBracket') {
      if (state.winner === 0 && state.tournamentRound < OPPONENTS.length) {
        state.scores = [0, 0];
        state.endScores = [];
        state.end = 1;
        state.totalEnds = MODES.tournament.ends;
        state.hammer = 0;
        state.winner = -1;
        startEnd();
      } else {
        state.phase = 'title';
      }
      return;
    }
    if (state.phase === 'settings') { state.phase = 'title'; return; }
    return;
  }
  if (state.phase === 'aim' || state.phase === 'charging') {
    if (key === 'a' || key === 'q') { state.aim.spin = -1; refreshPreview(); inferShotHint(); }
    if (key === 'd' || key === 'e') { state.aim.spin = 1; refreshPreview(); inferShotHint(); }
    if (key === 'arrowup') { state.aim.fine = clamp(state.aim.fine - 0.0016, -0.03, 0.03); refreshPreview(); inferShotHint(); }
    if (key === 'arrowdown') { state.aim.fine = clamp(state.aim.fine + 0.0016, -0.03, 0.03); refreshPreview(); inferShotHint(); }
  }
  if (key === ' ' && !event.repeat) pressAction();
});

window.addEventListener('keyup', (event) => {
  if (event.key === ' ') releaseAction();
});

function handleSettingsInput(key) {
  const s = state.settings;
  const keys = ['volume', 'quality', 'aimLine', 'shotHints'];
  if (key === 'arrowup') { state.settingsCursor = (state.settingsCursor - 1 + keys.length) % keys.length; return; }
  if (key === 'arrowdown') { state.settingsCursor = (state.settingsCursor + 1) % keys.length; return; }
  if (key === 'arrowleft' || key === 'arrowright') {
    const dir = key === 'arrowright' ? 1 : -1;
    const k = keys[state.settingsCursor];
    if (k === 'volume') {
      s.volume = clamp(s.volume + dir * 0.1, 0, 1);
      setVolume(s.volume);
    } else if (k === 'quality') {
      const opts = ['low', 'medium', 'high'];
      const idx = opts.indexOf(s.quality);
      s.quality = opts[(idx + dir + 3) % 3];
    } else if (k === 'aimLine') {
      s.aimLine = !s.aimLine;
      refreshPreview();
    } else if (k === 'shotHints') {
      s.shotHints = !s.shotHints;
      inferShotHint();
    }
    saveSettings();
  }
}

// ---- main loop -------------------------------------------------------------

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  state.dt = dt;
  if (!state.paused && !state.frozen) update(state.slowMo && state.phase === 'sliding' ? dt * 0.35 : dt, now);
  state.time = now;
  // Process achievement queue: show one at a time briefly.
  if (state.achievementQueue.length > 0 && !state.achievementToast) {
    state.achievementToast = { ...state.achievementQueue.shift(), shownAt: now };
  }
  if (state.achievementToast && now - state.achievementToast.shownAt > 3500) {
    state.achievementToast = null;
  }
  drawGame(ctx, state);
  drawAchievementToast(ctx, state);
  requestAnimationFrame(frame);
}

function drawAchievementToast(ctx, st) {
  if (!st.achievementToast) return;
  const toast = st.achievementToast;
  const elapsed = st.time - toast.shownAt;
  const alpha = elapsed < 300 ? elapsed / 300 : (elapsed > 3200 ? Math.max(0, (3500 - elapsed) / 300) : 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  const w = 320;
  const x = VIEW.width - w - 20;
  const y = 160;
  ctx.fillStyle = 'rgba(10,30,50,0.92)';
  ctx.strokeStyle = '#f4c542';
  ctx.lineWidth = 2;
  roundRectPath(ctx, x, y, w, 60, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4c542';
  ctx.font = '800 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ACHIEVEMENT UNLOCKED', x + 16, y + 24);
  ctx.fillStyle = '#eaf5fd';
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(toast.name, x + 16, y + 44);
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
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
      const diff = DIFFICULTIES[state.difficultyIndex] || DIFFICULTIES[1];
      state.aiShot = planShot(
        state.stones, 1, state.stonesLeft[1], state.hammer === 1,
        diff,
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
    // Player sweep control.
    const isPlayerDelivering = delivered && (delivered.team === 0 || state.mode === 'hotseat');
    if (isPlayerDelivering) {
      state.sweeping = state.sweepHeld && speedOf(delivered) > 45;
      if (state.sweeping) state.sweepTime += dt;
    } else if (delivered && delivered.team === 1) {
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
// this code at its most complete: mid-end with sweeping, aiming, the end
// summary, and the title screen. Reachable as #demo, #aim, #score, #title.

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
  state.totalEnds = 4;
  state.hammer = 0;
  state.nextHammer = 1;
  state.stones = [];
  state.stonesPerEnd = 6;
  state.stonesLeft = [4, 3];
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
    spawnChips(running.x + 42, running.y - 6, 26);
    state.lastWeightFraction = 0.22;
    state.message = 'Sweeping the draw — hold the line!';
  } else if (name === 'aim') {
    state.phase = 'aim';
    state.turnTeam = 0;
    state.stonesLeft = [3, 3];
    state.aim.angle = -0.015;
    state.aim.spin = 1;
    state.aim.weightFraction = 0.185;
    refreshPreview();
    inferShotHint();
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
    state.totalEnds = 4;
    state.stonesLeft = [6, 6];
    refreshCounting();
    state.message = 'Welcome to the Aurora Sheet.';
  } else if (name === 'tournament') {
    state.phase = 'tournamentBracket';
    state.tournamentRound = 2;
    state.tournamentRounds = [
      { opponent: OPPONENTS[0], won: true, score: '5–2' },
      { opponent: OPPONENTS[1], won: true, score: '4–3' },
      { opponent: OPPONENTS[2], won: null, score: null },
    ];
    state.winner = 0;
    state.end = 1;
    state.scores = [0, 0];
    state.endScores = [];
    state.message = 'Aurora Cup Final — AURORA awaits.';
  }
}

// Detect scene from hash for screenshot capture.
const scene = (location.hash || '').replace('#', '');
if (['demo', 'aim', 'score', 'title', 'tournament'].includes(scene)) {
  setupScene(scene);
} else {
  refreshCounting();
}

// Test hook: lets an automated harness read the live game state.
window.__lastrock = () => ({
  phase: state.phase,
  mode: state.mode,
  end: state.end,
  totalEnds: state.totalEnds,
  scores: state.scores.slice(),
  stones: state.stones.length,
  stonesLeft: state.stonesLeft.slice(),
  turnTeam: state.turnTeam,
  hammer: state.hammer,
  counting: { team: state.counting.team, points: state.counting.points },
  difficulty: state.difficultyName,
  settings: { ...state.settings },
  achievements: [...state.achievements],
  stats: state.stats,
  challengeIndex: state.challengeIndex,
  tournamentRound: state.tournamentRound,
  error: state.lastError || null,
});

requestAnimationFrame(frame);
