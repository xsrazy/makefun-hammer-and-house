// ai.js - the opposing skip.
//
// The AI reads the house the way a skip does: if you are sitting shot it
// tries to take your stone out (or freeze onto it when the angle is bad);
// if it is sitting shot it guards; on an empty house it draws to the button
// or throws a centre guard. To execute, it searches release angle and power
// against the same physics the player gets, then adds a human error that
// shrinks as the match goes on - early ends are forgiving, the last end is
// a knife fight.

import { SHEET, distToButton, inHouse, other, powerForDistance, simulatePath } from './physics.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Pick the shot. `ctx` carries the match situation; stones are the live ones.
export function chooseShot(stones, ctx, rand) {
  const live = stones.filter((s) => !s.removed);
  const mine = live.filter((s) => s.team === 'ai');
  const theirs = live.filter((s) => s.team === 'you');
  const inPlay = live.filter((s) => inHouse(s)).sort((a, b) => distToButton(a) - distToButton(b));
  const shot = inPlay[0] || null;
  const guards = live.filter((s) => !inHouse(s) && s.y > SHEET.farHogY && Math.abs(s.x) < 90);
  const lastStone = ctx.stonesLeft.ai === 1;
  const desperate = ctx.end >= ctx.totalEnds && ctx.score.ai <= ctx.score.you;

  // You are counting: remove your best stone if it is reachable.
  if (shot && shot.team === 'you') {
    const blocked = guards.some((g) => g.team === 'you' && Math.abs(g.x - shot.x) < 40 && g.y < shot.y - 30);
    if (blocked && !desperate && rand() < 0.65) {
      // Freeze: draw in and rest against the shot stone.
      return { kind: 'freeze', label: 'AI: freeze!', target: { x: shot.x * 0.92, y: shot.y - SHEET.stoneR * 2.05 }, curl: shot.x >= 0 ? -1 : 1 };
    }
    return { kind: 'takeout', label: 'AI: takeout!', target: { x: shot.x, y: shot.y }, hit: shot, curl: shot.x >= 0 ? -1 : 1 };
  }

  // AI is counting: protect it with a guard, unless it is the last stone.
  if (shot && shot.team === 'ai' && !lastStone && guards.filter((g) => g.team === 'ai').length < 2) {
    const gx = clamp(shot.x * 0.85, -70, 70);
    return { kind: 'guard', label: 'AI: guard up', target: { x: gx, y: SHEET.teeY - 235 }, curl: gx >= 0 ? -1 : 1 };
  }

  // Empty or open house: draw. With hammer late, play for two: offset draw.
  if (ctx.hammer === 'ai' && ctx.end >= 3 && mine.length === 0 && rand() < 0.5) {
    const side = rand() < 0.5 ? -1 : 1;
    return { kind: 'draw', label: 'AI: draw for two', target: { x: side * 52, y: SHEET.teeY + 18 }, curl: -side };
  }
  if (!shot && ctx.stonesLeft.ai > 5 && rand() < 0.35) {
    return { kind: 'guard', label: 'AI: centre guard', target: { x: (rand() - 0.5) * 30, y: SHEET.teeY - 250 }, curl: rand() < 0.5 ? -1 : 1 };
  }
  const jitterX = (rand() - 0.5) * 36;
  return { kind: 'draw', label: 'AI: draw to the button', target: { x: jitterX, y: SHEET.teeY + (rand() - 0.5) * 30 }, curl: jitterX >= 0 ? -1 : 1 };
}

// Turn a chosen shot into release parameters by searching the simulator.
// Takeouts aim through the target stone with extra weight; draws and guards
// stop at the target. Human error is applied afterwards.
export function solveShot(stones, shot, ctx, rand) {
  const target = shot.target;
  const travel = Math.hypot(target.x, target.y - SHEET.hackY);
  let basePower = powerForDistance(travel);
  if (shot.kind === 'takeout') basePower = clamp(basePower + 0.20, 0, 1); // hit weight
  if (shot.kind === 'freeze') basePower = clamp(basePower + 0.015, 0, 1);

  let best = null;
  for (let ai = -14; ai <= 14; ai++) {
    const angle = Math.atan2(target.x, target.y - SHEET.hackY) + ai * 0.0042;
    for (let pi = -4; pi <= 4; pi++) {
      const power = clamp(basePower + pi * 0.008, 0.05, 1);
      const sim = simulatePath(stones, 'ai', angle, power, shot.curl);
      let cost;
      if (shot.kind === 'takeout') {
        // Reward contact with the target and the target leaving the house.
        const endDist = Math.hypot(sim.end.x - target.x, sim.end.y - target.y);
        cost = endDist - (sim.end.touched ? 260 : 0);
      } else {
        cost = Math.hypot(sim.end.x - target.x, sim.end.y - target.y) + (sim.end.removed ? 500 : 0);
      }
      if (!best || cost < best.cost) best = { angle, power, cost };
    }
  }

  // Human error: generous in end 1, tight by the decider. The AI is good,
  // never perfect - a well-swept draw can still steal the end.
  const skill = clamp(0.35 + ctx.end * 0.16, 0, 1); // 0.51 .. 0.99
  const angleErr = (rand() + rand() - 1) * 0.011 * (1.15 - skill);
  const powerErr = (rand() + rand() - 1) * 0.030 * (1.15 - skill);
  return {
    angle: best.angle + angleErr,
    power: clamp(best.power + powerErr, 0.05, 1),
    curl: shot.curl,
    kind: shot.kind,
    label: shot.label,
  };
}

// Should the AI's sweepers be working right now? They sweep a draw that is
// running light or curling away, and leave takeouts alone.
export function aiSweepWanted(stone, shotKind) {
  if (!stone || shotKind === 'takeout') return 0;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 40 || stone.y < SHEET.nearHogY) return 0;
  const remaining = SHEET.teeY - stone.y;
  const stopping = (speed * speed) / (2 * 75);
  if (shotKind === 'guard') return stopping < remaining - 240 ? 0.9 : 0;
  return stopping < remaining + 30 ? 0.95 : 0.15;
}

// One line of broadcast commentary after a stone comes to rest.
export function commentary(stones, delivered, removedReason) {
  if (removedReason === 'hog') return 'Hogged! It never crossed the far hog line.';
  if (removedReason === 'out') return delivered.team === 'you' ? 'Through the house and gone.' : 'AI puts it through the house!';
  const live = stones.filter((s) => !s.removed && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  const shot = live[0];
  const who = delivered.team === 'you' ? 'You' : 'AI';
  if (shot && shot.id === delivered.id && distToButton(shot) < 26) return `${who} buried it on the button!`;
  if (shot && shot.id === delivered.id) return `${who} sitting shot.`;
  if (delivered.touched && shot && shot.team === delivered.team) return 'House cleaned up nicely.';
  if (!inHouse(delivered) && delivered.y > SHEET.farHogY && Math.abs(delivered.x) < 80) return 'Guard is up in front.';
  if (delivered.y < SHEET.farHogY) return 'Light... it dies in front.';
  if (shot && shot.team !== delivered.team) return other(delivered.team) === 'you' ? 'You still hold shot.' : 'AI still counting.';
  return 'Stone comes to rest.';
}
