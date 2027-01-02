// Last Rock — stone physics: ice friction, rotation curl, sweeping and collisions.
// Pure functions over plain stone objects, so the AI can simulate candidate
// shots on clones and the aim preview can trace a delivery before it is thrown.

import { SHEET, PHYSICS } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x, y,
    vx: 0, vy: 0,
    spin: 0,            // -1 counter-clockwise .. +1 clockwise, seen from above
    angle: 0,           // handle orientation, radians
    moving: false,
    delivered: false,   // the stone currently being played
    touched: false,     // has struck another stone this delivery
    out: false,
    trail: [],          // recent positions, for the polished-ice streak
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY);
}

export function inHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius * 0.6;
}

// Advance every stone by dt seconds. `sweeping` applies to the delivered
// stone only: it cuts friction and straightens the curl, which is exactly
// what a brush does to pebbled ice. Returns collision events for sound.
export function stepStones(stones, dt, sweeping) {
  const events = [];
  const substeps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / substeps;
  for (let i = 0; i < substeps; i++) {
    for (const stone of stones) {
      if (stone.out || !stone.moving) continue;
      integrate(stone, h, sweeping && stone.delivered);
    }
    collide(stones, events);
  }
  for (const stone of stones) {
    if (stone.moving && speedOf(stone) <= PHYSICS.stopSpeed) {
      stone.vx = 0;
      stone.vy = 0;
      stone.moving = false;
    }
    if (!stone.out && isOutOfPlay(stone)) stone.out = true;
  }
  return events;
}

function integrate(stone, h, swept) {
  const speed = speedOf(stone);
  if (speed <= 0) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;

  // Curl: rotation drags the running band sideways. The pull is gentle at
  // delivery speed and bites as the stone slows — the classic late break.
  const curlPull = PHYSICS.curl * Math.min(1.7, 150 / (speed + 55));
  const curl = stone.spin * curlPull * (swept ? PHYSICS.sweptCurlFactor : 1);
  // Clockwise rotation (from above) curls the stone to its right.
  const rightX = -uy;
  const rightY = ux;
  stone.vx += rightX * curl * h;
  stone.vy += rightY * curl * h;

  const friction = swept ? PHYSICS.sweptFriction : PHYSICS.friction;
  const newSpeed = Math.max(0, speed - friction * h);
  const scale = speed > 0 ? newSpeed / speed : 0;
  stone.vx *= scale;
  stone.vy *= scale;

  stone.x += stone.vx * h;
  stone.y += stone.vy * h;
  stone.angle += stone.spin * h * (0.55 + speed / 420);
  // The handle settles as the stone slows — a real stone's rotation eases.
  stone.spin *= Math.pow(PHYSICS.spinDecay, h);

  const last = stone.trail[stone.trail.length - 1];
  if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 7) {
    stone.trail.push({ x: stone.x, y: stone.y, swept });
    if (stone.trail.length > 90) stone.trail.shift();
  }
}

function collide(stones, events) {
  const diameter = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.out) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.out) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= diameter) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap so stones never interpenetrate.
      const push = (diameter - dist) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      // Equal masses: exchange the normal component of velocity, with a
      // whisper of energy loss and a little spin passed across.
      const relNormal = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (relNormal <= 0) continue;
      const impulse = relNormal * PHYSICS.restitution;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      b.spin = clamp(b.spin + a.spin * 0.25, -1, 1);
      a.spin *= 0.72;
      a.moving = speedOf(a) > PHYSICS.stopSpeed;
      b.moving = speedOf(b) > PHYSICS.stopSpeed;
      a.touched = true;
      b.touched = true;
      events.push({ type: 'hit', strength: Math.min(1, relNormal / 380), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
  }
}

export function isOutOfPlay(stone) {
  const r = SHEET.stoneRadius;
  if (stone.x - r > SHEET.backX) return true;
  if (stone.y - r < SHEET.top || stone.y + r > SHEET.bottom) return true;
  if (stone.x + r < SHEET.left) return true;
  return false;
}

// A delivered stone that stops short of the far hog line without touching
// anything is "hogged" and comes off. Stones it set moving stay.
export function hoggedOut(stone) {
  return stone.delivered && !stone.touched && !stone.moving &&
    stone.x + SHEET.stoneRadius < SHEET.hogX;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.out && s.moving);
}

// Trace where a delivery would run with no other stones in the way; used for
// the player's dotted aim preview. Returns sampled points and the rest spot.
export function previewPath(angle, speed, spin) {
  const ghost = makeStone(0, SHEET.hackX, SHEET.centreY);
  ghost.vx = Math.cos(angle) * speed;
  ghost.vy = Math.sin(angle) * speed;
  ghost.spin = spin;
  ghost.moving = true;
  ghost.delivered = true;
  const points = [];
  for (let t = 0; t < 14 && ghost.moving && !ghost.out; t += 1 / 30) {
    stepStones([ghost], 1 / 30, false);
    if (points.length === 0 || Math.hypot(ghost.x - points[points.length - 1].x, ghost.y - points[points.length - 1].y) > 26) {
      points.push({ x: ghost.x, y: ghost.y });
    }
  }
  return { points, rest: { x: ghost.x, y: ghost.y }, hogged: hoggedOut(ghost) };
}

export function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}
