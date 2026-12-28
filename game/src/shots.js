// shots.js - deterministic screenshot scenes (?shot=1..5&seed=1).
//
// Each scene builds a real mid-match state with the game's own stones,
// trails, HUD and physics, then freezes it so a headless browser can capture
// exactly the same frame every time. Every scene shows the sheet from above,
// the house, stones from both teams, a polished brush trail, and the end /
// hammer / score bug - the four things the brief asks screenshots to prove.

import { SHEET } from './physics.js';

export function applyShot(state, shot, api) {
  const { placeStone, paintTrail, refreshPreview } = api;
  state.frozen = true;
  state.stones = []; state.trails = []; state.particles = [];
  state.message = ''; state.messageUntil = 0;

  const houseStones = () => {
    placeStone('you', 26, SHEET.teeY - 20);          // sitting shot, red
    placeStone('ai', -54, SHEET.teeY + 38);          // yellow second
    placeStone('ai', 88, SHEET.teeY - 64);           // yellow on the 8-foot
    placeStone('you', -102, SHEET.teeY + 58);        // red wide
    placeStone('you', -16, SHEET.teeY - 242);        // red centre guard
    placeStone('ai', 64, SHEET.teeY - 196);          // yellow guard
  };
  const spray = (x, y, n) => {
    for (let i = 0; i < n; i++) {
      state.particles.push({
        x: x + (api.rand() - 0.5) * 70, y: y + (api.rand() - 0.5) * 30,
        vx: 0, vy: 0, r: 1.4 + api.rand() * 2.6, life: 0.45 + api.rand() * 0.55,
      });
    }
  };

  if (shot === '1') {
    // Cover: your stone running into the house, sweepers working, trail
    // shining behind it, both teams already in the rings.
    state.end = 2; state.extraEnd = false;
    state.score = { you: 2, ai: 1 };
    state.endScores = [{ you: 2, ai: 0, hammer: 'ai' }];
    state.hammer = 'ai'; state.turn = 'you';
    state.stonesLeft = { you: 3, ai: 3 };
    houseStones();
    paintTrail(SHEET.hackY, SHEET.teeY - 330, -52, 'ai');
    const trail = paintTrail(SHEET.hackY, SHEET.teeY - 318, 44, 'you');
    const stone = placeStone('you', 34, SHEET.teeY - 318);
    stone.vx = 14; stone.vy = 262; stone.moving = true; stone.spin = -1;
    state.delivered = stone;
    state.currentTrail = trail;
    state.phase = 'slide';
    state.sweep = 0.96; state.sweepEnergy = 0.96;
    state.aim = { angle: 0.02, power: 0.56, curl: 1 };
    state.commentary = 'Sweepers are all over it - draw weight for shot stone!';
    state.camera = { scale: 1.04, cy: 1062 };
    spray(34, SHEET.teeY - 282, 34);
  } else if (shot === '2') {
    // Aim phase: honest dotted preview bending with the curl, power and
    // curl meters set, guards and house stones waiting.
    state.end = 3; state.extraEnd = false;
    state.score = { you: 3, ai: 2 };
    state.endScores = [{ you: 2, ai: 0, hammer: 'ai' }, { you: 1, ai: 2, hammer: 'you' }];
    state.hammer = 'you'; state.turn = 'you';
    state.stonesLeft = { you: 2, ai: 1 };
    houseStones();
    paintTrail(SHEET.hackY, SHEET.teeY - 210, 58, 'you');
    paintTrail(SHEET.hackY, SHEET.teeY - 150, -64, 'ai');
    state.phase = 'aim';
    state.aim = { angle: 0.04, power: 0.56, curl: -2 };
    state.aimPoint = { x: 48, y: SHEET.teeY };
    refreshPreview();
    state.commentary = 'Around the guard, curl two, draw to the four-foot.';
    state.camera = { scale: 0.55, cy: 745 };
  } else if (shot === '3') {
    // House close-up at the end of an end: counting stones glowing under
    // the banner, trails still polished into the ice.
    state.end = 2; state.extraEnd = false;
    state.score = { you: 4, ai: 1 };
    state.endScores = [{ you: 2, ai: 0, hammer: 'ai' }, { you: 2, ai: 0, hammer: 'you' }];
    state.hammer = 'ai'; state.turn = 'ai';
    state.stonesLeft = { you: 0, ai: 0 };
    const a = placeStone('you', 18, SHEET.teeY - 14);
    const b = placeStone('you', -44, SHEET.teeY + 30);
    placeStone('ai', 72, SHEET.teeY - 52);
    placeStone('ai', -88, SHEET.teeY - 30);
    placeStone('you', 104, SHEET.teeY + 44);
    placeStone('ai', -20, SHEET.teeY - 150);
    a.highlight = 1; b.highlight = 1;
    paintTrail(SHEET.hackY, SHEET.teeY - 120, 40, 'you');
    paintTrail(SHEET.hackY, SHEET.teeY - 170, -48, 'ai');
    state.phase = 'endBanner';
    state.banner = 'END 2: YOU +2';
    state.bannerSub = 'Score 4 - 1 · hammer to AI';
    state.bannerColor = 'rgba(255,110,95,.95)';
    state.aim = { angle: 0, power: 0.62, curl: -1 };
    state.sweep = 0.35;
    state.commentary = 'Two red counters buried in the four-foot.';
    state.camera = { scale: 1.30, cy: SHEET.teeY - 16 };
    spray(18, SHEET.teeY - 60, 16);
  } else if (shot === '5') {
    // Shot 5: Last Stone Challenge, the double takeout preset with the
    // hammer stone in hand and the objective in the commentary rail.
    state.mode = 'challenge';
    state.challenge = { index: 3, results: [true, true, false], passed: false };
    state.end = 4; state.totalEnds = 6;
    state.score = { you: 2, ai: 1 };
    state.endScores = [];
    state.hammer = 'you'; state.turn = 'you';
    state.stonesLeft = { you: 1, ai: 0 };
    placeStone('ai', -20, SHEET.teeY + 10);
    placeStone('ai', 24, SHEET.teeY + 34);
    placeStone('you', 66, SHEET.teeY - 30);
    paintTrail(SHEET.hackY, SHEET.teeY - 200, 40);
    paintTrail(SHEET.hackY, SHEET.teeY - 150, -48, 'ai');
    state.phase = 'aim';
    state.aim = { angle: 0.01, power: 0.82, curl: -1 };
    state.aimPoint = { x: 0, y: SHEET.teeY };
    refreshPreview();
    state.message = 'LAST STONE 4/6 - DOUBLE TAKEOUT';
    state.messageUntil = Number.POSITIVE_INFINITY;
    state.commentary = 'DOUBLE TAKEOUT: clear the house completely. Goal: score 1, no AI stone left in the house.';
    state.camera = { scale: 0.86, cy: 955 };
  } else {
    // Shot 4: the decider. End 4, tied, your hammer stone in hand, the
    // whole match on one draw through the guards.
    state.end = 4; state.extraEnd = false;
    state.score = { you: 4, ai: 4 };
    state.endScores = [
      { you: 2, ai: 0, hammer: 'ai' },
      { you: 0, ai: 2, hammer: 'you' },
      { you: 2, ai: 2, hammer: 'ai' },
    ];
    state.hammer = 'you'; state.turn = 'you';
    state.stonesLeft = { you: 1, ai: 0 };
    placeStone('ai', -30, SHEET.teeY + 22);          // yellow shot stone
    placeStone('you', 58, SHEET.teeY - 46);
    placeStone('ai', 96, SHEET.teeY + 30);
    placeStone('you', -84, SHEET.teeY - 70);
    placeStone('you', 8, SHEET.teeY - 228);          // centre guard
    placeStone('ai', -58, SHEET.teeY - 178);
    paintTrail(SHEET.hackY, SHEET.teeY - 190, 52, 'you');
    paintTrail(SHEET.hackY, SHEET.teeY - 140, -56, 'ai');
    state.phase = 'aim';
    state.aim = { angle: 0.06, power: 0.60, curl: -2 };
    state.aimPoint = { x: 72, y: SHEET.teeY };
    refreshPreview();
    state.message = 'HAMMER STONE - FOR THE MATCH';
    state.messageUntil = Number.POSITIVE_INFINITY;
    state.commentary = 'Tied in the fourth. One stone, hammer in hand.';
    state.camera = { scale: 0.86, cy: 955 };
  }
}
