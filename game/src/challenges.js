// challenges.js - LAST STONE CHALLENGE: six clutch hammer shots.
//
// Each scenario drops the player into a real late-end house with exactly
// one stone in hand. The objective is checked against the same scoring
// the match uses, plus one scenario rule that forces the named shot
// (a draw must stay in the house, a double must clear both counters).
// Every scenario was verified solvable against the shipped physics by
// grid-searching angle, power and curl before release. Retry is instant:
// the preset is rebuilt exactly, so a miss costs one keypress, not a match.

import { SHEET, distToButton, inHouse } from './physics.js';

const T = SHEET.teeY;

export const CHALLENGES = [
  {
    name: 'BUTTON DRAW',
    brief: 'AI sits shot behind a centre guard. Draw inside it and stay in the house.',
    goal: 'Score 1 with your stone in the house',
    points: 1,
    stones: [['ai', 36, T + 28], ['ai', 0, T - 230], ['you', -96, T + 62]],
    check: (r, stones, delivered) =>
      r.team === 'you' && r.points >= 1 && !delivered.removed &&
      distToButton(delivered) < 45 && stones.some((s) => s.team === 'ai' && !s.removed && inHouse(s)),
  },
  {
    name: 'TAKEOUT FOR TWO',
    brief: 'AI is shot, you hold second. Remove the counter and count two.',
    goal: 'Score 2',
    points: 2,
    stones: [['ai', 0, T + 6], ['ai', 70, T - 50], ['you', -64, T + 44]],
    check: (r) => r.team === 'you' && r.points >= 2,
  },
  {
    name: 'THE FREEZE',
    brief: 'Guards both sides, AI buried near the button. Freeze onto it, do not blast it.',
    goal: 'Score 1, your stone in the house, AI counter still there',
    points: 1,
    stones: [['ai', 24, T - 10], ['you', -16, T - 242], ['ai', 64, T - 196]],
    check: (r, stones, delivered) =>
      r.team === 'you' && r.points >= 1 && !delivered.removed &&
      distToButton(delivered) < 70 && stones.some((s) => s.team === 'ai' && !s.removed && inHouse(s)),
  },
  {
    name: 'DOUBLE TAKEOUT',
    brief: 'Two AI counters, one hammer stone. Clear the house completely.',
    goal: 'Score 1 and no AI stone left in the house',
    points: 1,
    stones: [['ai', -20, T + 10], ['ai', 24, T + 34], ['you', 66, T - 30]],
    check: (r, stones) =>
      r.team === 'you' && r.points >= 1 &&
      !stones.some((s) => s.team === 'ai' && !s.removed && inHouse(s)),
  },
  {
    name: 'AROUND THE GUARD',
    brief: 'The direct line is blocked. Bend around the guard and sit shot.',
    goal: 'Score 1 with your stone in the house',
    points: 1,
    stones: [['ai', -44, T + 18], ['ai', -8, T - 228], ['you', 88, T + 52]],
    check: (r, stones, delivered) =>
      r.team === 'you' && r.points >= 1 && !delivered.removed && inHouse(delivered),
  },
  {
    name: 'HAMMER FOR TWO',
    brief: 'Last stone of the match. You hold one counter; make it two.',
    goal: 'Score 2',
    points: 2,
    stones: [['ai', 52, T + 30], ['you', -38, T - 16], ['ai', -84, T - 70]],
    check: (r) => r.team === 'you' && r.points >= 2,
  },
];

// One line of shot feedback for the result banner: what the house says now,
// in plain broadcast language, whether the objective landed or not.
export function challengeFeedback(scenario, result, passed) {
  if (passed) return `${scenario.name} made. Counting ${result.points} - clutch.`;
  if (result.team === 'you') return `Counting ${result.points}, but the objective needed more. Run it back.`;
  if (result.team === 'ai') return `AI still counts ${result.points}. Adjust and throw it again.`;
  return 'Blank house. The shot was there - take it again.';
}
