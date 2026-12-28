// physics.js - the sheet, the stones, and how ice treats them.
//
// World units are "sheet pixels": x runs across the sheet (0 = centre line),
// y runs from the hack (0) up toward the far house. The renderer flips y.
// A stone is a circle with a velocity, a handle colour (its team) and a
// rotation that matches the curl the player dialled in at release.

export const SHEET = {
  halfWidth: 205,        // side lines at x = +/-205
  hackY: 40,             // where stones are released
  nearHogY: 300,         // near hog line
  farHogY: 985,          // far hog line: a stone must fully cross it
  teeY: 1265,            // centre of the house (the button)
  backY: 1410,           // back line: past this a stone is out
  houseR: 118,           // outer (12-foot) ring radius
  stoneR: 17,
  length: 1480,          // drawn length of the sheet
};

export const TEAMS = {
  you: { id: 'you', name: 'YOU', handle: '#e5322d', handleDark: '#9c1712', glow: 'rgba(255,90,70,.55)' },
  ai:  { id: 'ai',  name: 'AI',  handle: '#f5b301', handleDark: '#a87800', glow: 'rgba(255,200,60,.55)' },
};

export const other = (team) => (team === 'you' ? 'ai' : 'you');
export const distToButton = (s) => Math.hypot(s.x, s.y - SHEET.teeY);
export const inHouse = (s) => distToButton(s) <= SHEET.houseR + SHEET.stoneR * 0.55;

// Ice constants. Friction is a constant deceleration, so stopping distance
// grows with the square of release speed - exactly what makes draw weight
// a skill. Curl is a sideways acceleration that grows as the stone slows,
// which is why a real stone bends most at the end of its run.
export const ICE = {
  friction: 75,          // px/s^2 of deceleration on clean ice
  sweptFriction: 0.42,   // friction multiplier while sweeping hard
  curlBase: 11,          // sideways accel at full turn, before speed shaping
  restitution: 0.92,     // stone-on-stone bounciness (granite is lively)
  stopSpeed: 4,          // below this a stone is considered at rest
};

let nextId = 1;
export function makeStone(team, x, y) {
  return {
    id: nextId++, team, x, y, vx: 0, vy: 0,
    angle: Math.random() * Math.PI * 2, spin: 0,
    moving: false, removed: false, touched: false, // touched = hit another stone
    fade: 1, highlight: 0,
  };
}

// Advance every moving stone by dt seconds. `sweep` is 0..1 (how hard the
// brushes are working on the delivered stone) and `onClack` reports impacts
// so the caller can play sound and spawn ice chips. Returns true while any
// stone is still moving.
export function stepStones(stones, dt, sweep, delivered, onClack) {
  let anyMoving = false;
  // Sub-step so fast takeouts cannot tunnel through a stone.
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let n = 0; n < steps; n++) {
    for (const s of stones) {
      if (s.removed || !s.moving) continue;
      const speed = Math.hypot(s.vx, s.vy);
      if (speed <= ICE.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
      anyMoving = true;
      const ux = s.vx / speed, uy = s.vy / speed;
      const sweeping = s === delivered ? sweep : 0;
      const fric = ICE.friction * (1 - sweeping * (1 - ICE.sweptFriction));
      // Curl: perpendicular to travel, stronger as speed falls, calmed by sweeping.
      const curlAccel = s.spin * ICE.curlBase * (120 / (speed + 80)) * (1 - sweeping * 0.65);
      s.vx += (-ux * fric - uy * curlAccel) * h;
      s.vy += (-uy * fric + ux * curlAccel) * h;
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h * 1.6;
      // Out of play: side lines and the back line swallow stones.
      if (Math.abs(s.x) > SHEET.halfWidth + SHEET.stoneR || s.y > SHEET.backY + SHEET.stoneR || s.y < -60) {
        s.removed = true; s.moving = false; s.outReason = 'out';
      }
    }
    // Pairwise elastic collisions between equal masses: exchange the
    // velocity components along the line of centres, scaled by restitution.
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (a.removed) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (b.removed) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy, min = SHEET.stoneR * 2;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const overlap = (min - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const impulse = (rel * (1 + ICE.restitution)) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = Math.hypot(a.vx, a.vy) > ICE.stopSpeed;
        b.moving = Math.hypot(b.vx, b.vy) > ICE.stopSpeed;
        a.touched = b.touched = true;
        if (onClack && rel > 18) onClack((a.x + b.x) / 2, (a.y + b.y) / 2, rel);
      }
    }
  }
  return anyMoving || stones.some((s) => s.moving && !s.removed);
}

// Release velocity for a given aim angle (radians from straight up-sheet)
// and power 0..1. Power is mapped so 0.55 is a draw to the button.
export function releaseVelocity(angle, power) {
  const speed = 190 + power * 460; // 190 .. 650 px/s; 0.52 stops on the button
  return { vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed, speed };
}

// The power that stops a stone after travelling `distance` on clean ice,
// ignoring curl - the AI's starting point and the draw-weight reference.
export function powerForDistance(distance) {
  const speed = Math.sqrt(2 * ICE.friction * Math.max(0, distance));
  return Math.min(1, Math.max(0, (speed - 190) / 460));
}

// Ghost simulation for the aim preview: clone the sheet, throw the stone,
// record its path. Uses the exact same stepper as the real delivery, so the
// dotted line never lies (sweeping aside).
export function simulatePath(stones, team, angle, power, curl) {
  const clones = stones.filter((s) => !s.removed).map((s) => ({ ...s, moving: false, vx: 0, vy: 0 }));
  const ghost = makeStone(team, 0, SHEET.hackY);
  const v = releaseVelocity(angle, power);
  ghost.vx = v.vx; ghost.vy = v.vy; ghost.spin = -curl; ghost.moving = true; // UI curl + bends right
  clones.push(ghost);
  const points = [{ x: ghost.x, y: ghost.y }];
  let t = 0;
  while (t < 14 && !ghost.removed) {
    const moving = stepStones(clones, 1 / 60, 0, ghost, null);
    t += 1 / 60;
    if (points.length === 0 || Math.hypot(ghost.x - points[points.length - 1].x, ghost.y - points[points.length - 1].y) > 26) {
      points.push({ x: ghost.x, y: ghost.y });
    }
    if (!moving) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return { points, end: { x: ghost.x, y: ghost.y, removed: ghost.removed, touched: ghost.touched } };
}

// End scoring: only the team with the stone closest to the button scores,
// one point per stone closer than the opponent's best.
export function scoreEnd(stones) {
  const live = stones.filter((s) => !s.removed && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (live.length === 0) return { team: null, points: 0, counting: [] };
  const winner = live[0].team;
  const counting = [];
  for (const s of live) {
    if (s.team !== winner) break;
    counting.push(s);
  }
  return { team: winner, points: counting.length, counting };
}

// Who is sitting shot right now (for commentary and the AI's brain).
export function shotStone(stones) {
  const live = stones.filter((s) => !s.removed && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  return live[0] || null;
}
