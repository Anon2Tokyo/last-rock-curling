// Last Rock — end scoring and the Aurora AI skip.
// The AI does not cheat: it plans like a skip, by simulating candidate
// deliveries on cloned stones with the same physics the player faces, then
// grading each resulting house. Difficulty only widens its execution error.

import { SHEET, PHYSICS } from './config.js';
import {
  makeStone, cloneStones, stepStones, anyMoving,
  distanceToButton, inHouse, clamp,
} from './physics.js';

// Who is counting, and for how many? Only stones in the house count; the
// team with the closest stone scores one for each of theirs nearer than the
// opponent's best.
export function scoreEnd(stones) {
  const live = stones.filter((s) => !s.out && inHouse(s));
  if (live.length === 0) return { team: -1, points: 0, shot: null };
  const sorted = [...live].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const shot = sorted[0];
  const rivalBest = sorted.find((s) => s.team !== shot.team);
  const limit = rivalBest ? distanceToButton(rivalBest) : Infinity;
  const points = sorted.filter((s) => s.team === shot.team && distanceToButton(s) < limit).length;
  return { team: shot.team, points, shot };
}

export function shotStone(stones) {
  return scoreEnd(stones).shot;
}

// Grade a house from `team`'s point of view. Counting stones dominate; a
// guard in front of the house and a buried shot stone are worth a little.
// The grading also rewards strategic position: centre guards that shield
// a future draw, and stones that are buried behind guards.
function gradeHouse(stones, team) {
  const result = scoreEnd(stones);
  let grade = 0;
  if (result.team === team) grade += result.points * 12;
  else if (result.team !== -1) grade -= result.points * 12;
  for (const stone of stones) {
    if (stone.out) continue;
    const dist = distanceToButton(stone);
    const mine = stone.team === team;
    if (inHouse(stone)) grade += (mine ? 1.2 : -1.2) * Math.max(0, 3.4 - dist / 42);
    // A centre guard protects whatever sits behind it — worth more when
    // we have a shot stone to hide.
    const isGuard = stone.x > SHEET.hogX && stone.x < SHEET.teeX - SHEET.houseRadius * 0.55 &&
      Math.abs(stone.y - SHEET.centreY) < 55;
    if (isGuard) {
      // A guard is more valuable if there's a friendly stone behind it.
      const protecting = stones.some((s) => !s.out && s.team === stone.team &&
        s.x > stone.x + 30 && s.x < SHEET.teeX + 60 &&
        Math.abs(s.y - stone.y) < 50);
      grade += mine ? (protecting ? 1.8 : 1.0) : (protecting ? -1.8 : -1.0);
    }
  }
  if (result.shot && result.shot.team === team) {
    const buried = stones.some((s) => !s.out && s.team === team && s !== result.shot &&
      s.x < result.shot.x - 18 && Math.abs(s.y - result.shot.y) < 38);
    if (buried) grade += 2.2;  // a buried shot stone is hard to remove
  }
  // Stones in play are options later in the end; a take-out that also
  // removes your own stone trades one-for-one and should not always win.
  for (const stone of stones) {
    if (stone.out) continue;
    grade += stone.team === team ? 0.35 : -0.35;
  }
  // Penalize leaving opponent stones in scoring position.
  const oppInHouse = stones.filter((s) => !s.out && s.team !== team && inHouse(s));
  for (const opp of oppInHouse) {
    const dist = distanceToButton(opp);
    grade -= Math.max(0, 2.5 - dist / 50);
  }
  return grade;
}

// Simulate one delivery to rest on a clone and grade the result.
function simulate(stones, team, angle, speed, spin) {
  const sim = cloneStones(stones);
  const thrown = makeStone(team, SHEET.hackX, SHEET.centreY);
  thrown.vx = Math.cos(angle) * speed;
  thrown.vy = Math.sin(angle) * speed;
  thrown.spin = spin;
  thrown.moving = true;
  thrown.delivered = true;
  sim.push(thrown);
  for (let t = 0; t < 16 && anyMoving(sim); t += 1 / 60) {
    stepStones(sim, 1 / 60, false);
  }
  if (!thrown.touched && thrown.x + SHEET.stoneRadius < SHEET.hogX) thrown.out = true;
  let grade = gradeHouse(sim, team);
  if (thrown.out) grade -= 2.5;             // wasted stone: hogged or run through
  else if (inHouse(thrown)) grade += 0.8;   // finished where it counts
  return grade;
}

// Pick a shot: search a fan of lines, weights and both turns, keep the best
// few, then add human error. Returns the delivery plus a skip's call name.
// Strategy context (hammer, stonesLeft, score situation) shapes the search:
// without the hammer the AI plays to steal or limit damage; with it, to
// score two or blank rather than settle for one.
export function planShot(stones, team, stonesLeft, hammer, difficulty, random = Math.random) {
  const before = scoreEnd(stones);
  const candidates = [];
  const aimPoints = candidateAimPoints(stones, team, before, hammer, stonesLeft);
  for (const aim of aimPoints) {
    for (const spin of [-1, 1]) {
      for (const speed of aim.speeds) {
        // Offset the line so the curl brings the stone back to the aim point.
        const angle = Math.atan2(aim.y - SHEET.centreY, aim.x - SHEET.hackX) - spin * aim.curlAllowance;
        const grade = simulate(stones, team, angle, speed, spin)
          + strategyBonus(aim.kind, before, team, stonesLeft, hammer);
        candidates.push({ angle, speed, spin, grade, kind: aim.kind });
      }
    }
  }
  candidates.sort((a, b) => b.grade - a.grade);
  const best = candidates[0];

  const aimError = (random() * 2 - 1) * difficulty.aimError;
  const weightError = 1 + (random() * 2 - 1) * difficulty.weightError;
  return {
    angle: best.angle + aimError,
    speed: clamp(best.speed * weightError, PHYSICS.minSpeed, PHYSICS.maxSpeed),
    spin: best.spin,
    kind: best.kind,
    stonesLeft,
    hammer,
  };
}

// A skip builds an end before clearing it: early stones guard and draw,
// take-outs come when the house is crowded or the end is running out.
function strategyBonus(kind, before, team, stonesLeft, hammer) {
  const oppCounting = before.team !== -1 && before.team !== team ? before.points : 0;
  const early = stonesLeft >= 4;
  if (kind.includes('guard') && !kind.includes('raise')) return early ? 10 : 2;
  if (kind.startsWith('draw')) return early ? 5 : 2.5;
  if (kind.startsWith('freeze')) return 3;
  if (kind.includes('take-out') || kind.includes('double')) {
    if (oppCounting >= 2) return 4;          // damage control
    if (early) return -6;                    // do not empty a young house
    return hammer ? 1.5 : 0.5;
  }
  if (kind.includes('raise')) return 2;
  if (kind.includes('hit and roll')) return early ? -2 : 1;
  return 0;
}

function candidateAimPoints(stones, team, before, hammer, stonesLeft) {
  const points = [];
  const drawSpeeds = [306, 318, 330, 342];
  const guardSpeeds = [260, 274, 288];
  const takeoutSpeeds = [420, 470, 530, 600];

  // Draws: to the button, and to either side of it for a freeze or a bite.
  points.push({ x: SHEET.teeX, y: SHEET.centreY, speeds: drawSpeeds, curlAllowance: 0.042, kind: 'draw to the button' });
  points.push({ x: SHEET.teeX - 34, y: SHEET.centreY - 58, speeds: drawSpeeds, curlAllowance: 0.042, kind: 'draw to the four-foot' });
  points.push({ x: SHEET.teeX - 34, y: SHEET.centreY + 58, speeds: drawSpeeds, curlAllowance: 0.042, kind: 'draw to the four-foot' });
  points.push({ x: SHEET.teeX + 52, y: SHEET.centreY, speeds: [336, 350, 364], curlAllowance: 0.040, kind: 'draw behind the tee' });

  // Freeze: nudge up to an opponent's shot stone to neutralize it.
  if (before.shot && before.shot.team !== team) {
    const target = before.shot;
    points.push({
      x: target.x - 32, y: target.y, speeds: [328, 340], curlAllowance: 0.030, kind: 'freeze on the shot stone',
    });
  }

  // Guards: centre and corner, to protect a counting stone or build an end.
  // Early in the end, the AI builds guards; with the hammer it may blank.
  if (stonesLeft >= 3 || !hammer) {
    points.push({ x: SHEET.teeX - 205, y: SHEET.centreY, speeds: guardSpeeds, curlAllowance: 0.044, kind: 'centre guard' });
    points.push({ x: SHEET.teeX - 185, y: SHEET.centreY - 74, speeds: guardSpeeds, curlAllowance: 0.044, kind: 'corner guard' });
    points.push({ x: SHEET.teeX - 185, y: SHEET.centreY + 74, speeds: guardSpeeds, curlAllowance: 0.044, kind: 'corner guard' });
  }

  // Take-outs and raises on every stone that matters: the shot stone first,
  // then any opponent stone in the house, then a guard worth peeling.
  const targets = stones
    .filter((s) => !s.out && s.team !== team && s.x > SHEET.hogX)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))
    .slice(0, 4);
  for (const target of targets) {
    const isShot = before.shot === target;
    points.push({
      x: target.x, y: target.y,
      speeds: isShot ? takeoutSpeeds : takeoutSpeeds.slice(0, 3),
      curlAllowance: 0.013,
      kind: isShot ? 'take-out on the shot stone' : 'clearing take-out',
    });
    // Hit and roll: thinner contact, stone stays in play.
    points.push({
      x: target.x, y: target.y + (target.y <= SHEET.centreY ? 20 : -20),
      speeds: [408, 472],
      curlAllowance: 0.013,
      kind: 'hit and roll',
    });
    // Double: aim to take out two stones in one shot if they're aligned.
    const nearby = stones.find((s) => !s.out && s !== target &&
      s.team !== team && s.x > SHEET.hogX &&
      Math.hypot(s.x - target.x, s.y - target.y) < SHEET.stoneRadius * 3.5);
    if (nearby) {
      points.push({
        x: target.x, y: target.y, speeds: [512, 578, 640],
        curlAllowance: 0.010, kind: 'double take-out',
      });
    }
  }

  // Raises: drive our own guard back into the house.
  const ownGuards = stones.filter((s) => !s.out && s.team === team &&
    s.x > SHEET.hogX && s.x < SHEET.teeX - 90 && Math.abs(s.y - SHEET.centreY) < 80);
  for (const guard of ownGuards.slice(0, 2)) {
    points.push({ x: guard.x, y: guard.y, speeds: [398, 452], curlAllowance: 0.016, kind: 'raise the guard' });
  }
  return points;
}
