// main.js - match state machine for HAMMER & HOUSE.
//
// A real four-end curling match: eight stones per team per end, alternating
// delivery, the hammer team throwing last, hog-line rule enforced, hammer
// passing to the team that did not score, and an extra end if it is tied.
// The player aims with the mouse, dials curl and power, releases, then
// sweeps their own stone home. The AI skip does the same on its turns.

import { SHEET, TEAMS, other, makeStone, stepStones, releaseVelocity, simulatePath, scoreEnd } from './physics.js';
import { chooseShot, solveShot, aiSweepWanted, commentary } from './ai.js';
import { draw, VIEW, worldToScreen } from './render.js';
import { attachInput } from './input.js';
import { RinkAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new RinkAudio();

// Seeded RNG so ?shot= scenes and AI error are reproducible when asked.
const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed') || 20261229) >>> 0;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

const state = {
  phase: 'title', paused: false, muted: false, frozen: false,
  time: 0, stones: [], trails: [], particles: [], delivered: null,
  end: 1, totalEnds: 4, extraEnd: false,
  score: { you: 0, ai: 0 }, endScores: [], hammer: 'you', turn: 'ai',
  stonesLeft: { you: 8, ai: 8 },
  aim: { angle: 0, power: 0.52, curl: 1 }, aimPoint: null, preview: null,
  sweep: 0, sweepEnergy: 0, currentTrail: null, aiPlan: null, shotLabel: '',
  message: '', messageUntil: 0, commentary: 'Welcome to the rink. Four ends, hammer decides it.',
  banner: '', bannerSub: '', bannerColor: '', phaseTimer: 0,
  camera: { scale: 0.55, cy: 745 }, shake: 0,
};

function say(message, seconds = 2.6) {
  state.message = message;
  state.messageUntil = state.time + seconds;
  statusEl.textContent = message;
}

function placeStone(team, x, y) {
  const s = makeStone(team, x, y);
  s.angle = rand() * Math.PI * 2;
  state.stones.push(s);
  return s;
}

// A polished brush streak along a gentle curve - used for the title backdrop
// and the deterministic screenshot scenes; live trails are recorded the same way.
function paintTrail(fromY, toY, bend, team = 'you') {
  const points = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    points.push({ x: Math.sin(t * Math.PI * 0.62) * bend, y: fromY + (toY - fromY) * t });
  }
  const trail = { points, alpha: 0.95, seed: rand() * 100, team };
  state.trails.push(trail);
  return trail;
}

function demoSheet() {
  state.stones = []; state.trails = []; state.particles = [];
  placeStone('you', 30, SHEET.teeY - 24);
  placeStone('ai', -52, SHEET.teeY + 34);
  placeStone('ai', 84, SHEET.teeY - 58);
  placeStone('you', -18, SHEET.teeY - 238);
  placeStone('you', -96, SHEET.teeY + 62);
  paintTrail(SHEET.hackY, SHEET.teeY - 60, 46);
  paintTrail(SHEET.hackY, SHEET.teeY - 190, -58, 'ai');
}

function startMatch() {
  state.score = { you: 0, ai: 0 };
  state.endScores = [];
  state.end = 1; state.extraEnd = false;
  state.hammer = rand() < 0.5 ? 'you' : 'ai';
  state.commentary = `${TEAMS[state.hammer].name} won the coin toss and takes the hammer.`;
  startEnd();
}

function startEnd() {
  state.stones = []; state.trails = []; state.particles = [];
  state.delivered = null; state.currentTrail = null;
  state.stonesLeft = { you: 8, ai: 8 };
  state.turn = other(state.hammer); // hammer team throws last
  say(state.extraEnd ? 'EXTRA END - winner takes the match' : `END ${state.end} - ${TEAMS[state.hammer].name} has the hammer`, 3);
  beginTurn();
}

function beginTurn() {
  state.sweep = 0; state.sweepEnergy = 0; state.delivered = null;
  state.aim = { angle: 0, power: 0.52, curl: state.turn === 'you' ? 1 : -1 };
  state.aimPoint = { x: 0, y: SHEET.teeY };
  if (state.turn === 'you') {
    state.phase = 'aim';
    refreshPreview();
  } else {
    state.phase = 'aiAim';
    state.phaseTimer = 1.5;
    const ctxInfo = {
      end: state.end, totalEnds: state.totalEnds, hammer: state.hammer,
      score: state.score, stonesLeft: state.stonesLeft,
    };
    const shot = chooseShot(state.stones, ctxInfo, rand);
    state.aiPlan = solveShot(state.stones, shot, ctxInfo, rand);
    state.shotLabel = state.aiPlan.label;
    state.aim.power = state.aiPlan.power;
    state.aim.curl = state.aiPlan.curl;
    state.aim.angle = state.aiPlan.angle;
  }
}

function refreshPreview() {
  state.preview = simulatePath(state.stones, 'you', state.aim.angle, state.aim.power, state.aim.curl);
}

function release(team, angle, power, curl) {
  const stone = placeStone(team, 0, SHEET.hackY);
  const v = releaseVelocity(angle, power);
  stone.vx = v.vx; stone.vy = v.vy;
  stone.spin = -curl; // positive curl in the UI bends the stone to the right
  stone.moving = true;
  state.delivered = stone;
  state.stonesLeft[team] = Math.max(0, state.stonesLeft[team] - 1);
  state.phase = 'slide';
  state.sweep = 0; state.sweepEnergy = 0;
  state.currentTrail = { points: [{ x: 0, y: SHEET.hackY }], alpha: 1, seed: rand() * 100, team };
  state.trails.push(state.currentTrail);
  audio.ensure(); audio.release();
  statusEl.textContent = `${TEAMS[team].name} delivers a stone.`;
}

function spawnChips(x, y, strength) {
  const n = Math.min(26, 6 + strength / 14);
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, sp = 30 + rand() * strength * 0.55;
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      r: 1.4 + rand() * 2.6, life: 0.55 + rand() * 0.5,
    });
  }
}

function settleStone() {
  const stone = state.delivered;
  let removedReason = null;
  if (stone.removed) {
    removedReason = 'out';
  } else if (!stone.touched && stone.y - SHEET.stoneR < SHEET.farHogY) {
    // Hog-line rule: a stone that neither crosses the far hog line nor
    // touches another stone is removed from play.
    stone.removed = true;
    removedReason = 'hog';
    say('HOGGED! Stone removed', 2.4);
    audio.thud();
  }
  state.commentary = commentary(state.stones, stone, removedReason);
  statusEl.textContent = state.commentary;
  state.phase = 'settle';
  state.phaseTimer = 1.15;
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  for (const s of result.counting) s.highlight = 1;
  const rec = { you: 0, ai: 0, hammer: state.hammer };
  if (result.team) {
    rec[result.team] = result.points;
    state.score[result.team] += result.points;
    state.hammer = other(result.team); // hammer passes to the team that did not score
  }
  state.endScores.push(rec);
  const endName = state.extraEnd ? 'EXTRA END' : `END ${state.end}`;
  state.banner = result.team
    ? `${endName}: ${TEAMS[result.team].name} +${result.points}`
    : `${endName}: BLANKED`;
  state.bannerSub = result.team
    ? `Score ${state.score.you} - ${state.score.ai} · hammer to ${TEAMS[state.hammer].name}`
    : `No score · ${TEAMS[state.hammer].name} keeps the hammer`;
  state.bannerColor = result.team === 'you' ? 'rgba(255,110,95,.95)' : result.team === 'ai' ? 'rgba(255,213,79,.95)' : 'rgba(140,200,255,.9)';
  state.commentary = result.team
    ? `${TEAMS[result.team].name} takes ${result.points} in the ${endName.toLowerCase()}.`
    : 'A blank end - the hammer stays put.';
  state.phase = 'endBanner';
  state.phaseTimer = 3.4;
  if (result.team) { audio.chime(result.points); audio.cheer(result.points >= 2); }
}

function advanceAfterEnd() {
  const tied = state.score.you === state.score.ai;
  if (state.end >= state.totalEnds && !tied) {
    state.phase = 'over';
    state.commentary = state.score.you > state.score.ai ? 'You win the match!' : 'The AI skip takes the match.';
    audio.cheer(state.score.you > state.score.ai);
    return;
  }
  state.end += 1;
  state.extraEnd = state.end > state.totalEnds;
  startEnd();
}

function nextTurn() {
  if (state.stonesLeft.you === 0 && state.stonesLeft.ai === 0) { finishEnd(); return; }
  state.turn = other(state.turn);
  if (state.stonesLeft[state.turn] === 0) state.turn = other(state.turn);
  beginTurn();
}

// --- per-frame update -------------------------------------------------------

function cameraTarget() {
  switch (state.phase) {
    case 'title': return { scale: 0.55, cy: 745 };
    case 'aim': return { scale: 0.55, cy: 745 };
    case 'aiAim': return { scale: 0.74, cy: 830 };
    case 'slide': case 'settle': {
      const y = state.delivered ? state.delivered.y : 700;
      return { scale: 1.12, cy: Math.max(430, Math.min(1085, y + 185)) };
    }
    case 'endBanner': return { scale: 1.28, cy: SHEET.teeY - 12 };
    case 'over': return { scale: 0.82, cy: 980 };
    default: return { scale: 0.8, cy: 800 };
  }
}

function update(dt) {
  state.time += dt;
  const target = cameraTarget();
  const k = 1 - Math.exp(-2.4 * dt);
  state.camera.scale += (target.scale - state.camera.scale) * k;
  state.camera.cy += (target.cy - state.camera.cy) * k;

  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92; p.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  if (state.phase === 'aim') {
    let changed = false;
    if (input.held.has('w') || input.held.has('arrowup')) { state.aim.power = Math.min(1, state.aim.power + dt * 0.42); changed = true; }
    if (input.held.has('s') || input.held.has('arrowdown')) { state.aim.power = Math.max(0, state.aim.power - dt * 0.42); changed = true; }
    if (changed) refreshPreview();
  } else if (state.phase === 'aiAim') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      release('ai', state.aiPlan.angle, state.aiPlan.power, state.aiPlan.curl);
    }
  } else if (state.phase === 'slide') {
    const stone = state.delivered;
    if (stone.team === 'ai') {
      state.sweepEnergy = Math.max(state.sweepEnergy * Math.exp(-2.2 * dt), aiSweepWanted(stone, state.aiPlan ? state.aiPlan.kind : 'draw'));
    } else {
      state.sweepEnergy *= Math.exp(-2.6 * dt);
    }
    state.sweep += (Math.min(1, state.sweepEnergy) - state.sweep) * Math.min(1, dt * 10);
    const moving = stepStones(state.stones, dt, state.sweep, stone, (x, y, strength) => {
      audio.clack(strength);
      spawnChips(x, y, strength);
      if (strength > 150) state.shake = Math.min(6, strength / 60);
    });
    // Record the brush trail while the sweepers are working.
    if (state.sweep > 0.22 && !stone.removed && state.currentTrail) {
      const speed = Math.hypot(stone.vx, stone.vy);
      if (speed > 20) {
        const px = stone.x + (stone.vx / speed) * 30;
        const py = stone.y + (stone.vy / speed) * 30;
        const last = state.currentTrail.points[state.currentTrail.points.length - 1];
        if (Math.hypot(px - last.x, py - last.y) > 13) state.currentTrail.points.push({ x: px, y: py });
        if (rand() < 0.75) {
          state.particles.push({
            x: px + (rand() - 0.5) * 34, y: py + (rand() - 0.5) * 14,
            vx: (rand() - 0.5) * 60, vy: 30 + rand() * 60,
            r: 1.2 + rand() * 2.2, life: 0.5 + rand() * 0.4,
          });
        }
      }
    }
    const speed = stone.removed ? 0 : Math.hypot(stone.vx, stone.vy);
    audio.update(speed, state.sweep);
    if (!moving) { audio.update(0, 0); settleStone(); }
  } else if (state.phase === 'settle') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) nextTurn();
  } else if (state.phase === 'endBanner') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) advanceAfterEnd();
  }
}

// --- input wiring -----------------------------------------------------------

function screenToWorld(px, py) {
  const s = state.camera.scale;
  return { x: (px - VIEW.sheetCx) / s, y: state.camera.cy + (VIEW.h / 2 - py) / s };
}

const game = {
  isSliding: () => state.phase === 'slide' && state.delivered && state.delivered.team === 'you',
  onMouseMove(px, py) {
    if (state.phase !== 'aim') return;
    const w = screenToWorld(px, py);
    state.aimPoint = { x: Math.max(-SHEET.halfWidth, Math.min(SHEET.halfWidth, w.x)), y: Math.max(200, Math.min(SHEET.backY, w.y)) };
    state.aim.angle = Math.max(-0.17, Math.min(0.17, Math.atan2(state.aimPoint.x, state.aimPoint.y - SHEET.hackY)));
    refreshPreview();
  },
  onMouseDown() {
    audio.ensure();
    if (state.paused) return;
    if (state.phase === 'title') { startMatch(); return; }
    if (state.phase === 'over') { startMatch(); return; }
    if (state.phase === 'endBanner') { advanceAfterEnd(); return; }
    if (state.phase === 'aim') { release('you', state.aim.angle, state.aim.power, state.aim.curl); return; }
    if (game.isSliding()) game.onSweepPulse(0.34);
  },
  onWheel(dir) {
    if (state.phase !== 'aim') return;
    state.aim.power = Math.max(0, Math.min(1, state.aim.power + dir * 0.022));
    refreshPreview();
  },
  onSweepPulse(amount) {
    if (game.isSliding()) state.sweepEnergy = Math.min(1.15, state.sweepEnergy + amount);
  },
  onKey(key, down) {
    if (!down) return;
    audio.ensure();
    if (key === 'm') { state.muted = !state.muted; audio.setMuted(state.muted); say(state.muted ? 'Sound off' : 'Sound on', 1.2); return; }
    if (key === 'p') { state.paused = !state.paused; return; }
    if (key === 'r') { startMatch(); return; }
    if (state.paused) return;
    if (key === 'enter') {
      if (state.phase === 'title' || state.phase === 'over') startMatch();
      else if (state.phase === 'endBanner') advanceAfterEnd();
      return;
    }
    if (key === ' ') {
      if (state.phase === 'title' || state.phase === 'over') startMatch();
      else if (state.phase === 'aim') release('you', state.aim.angle, state.aim.power, state.aim.curl);
      else if (game.isSliding()) game.onSweepPulse(0.24);
      return;
    }
    if (state.phase === 'aim') {
      if (key === 'a' || key === 'arrowleft') { state.aim.curl = Math.max(-2, state.aim.curl - 1); refreshPreview(); }
      if (key === 'd' || key === 'arrowright') { state.aim.curl = Math.min(2, state.aim.curl + 1); refreshPreview(); }
    }
  },
};
const input = attachInput(canvas, game);

// Fit the 1280x720 stage into the window, keeping the aspect ratio.
function fitStage() {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = `${Math.floor(VIEW.w * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.h * scale)}px`;
}
window.addEventListener('resize', fitStage);
fitStage();

// Boot: title backdrop, or a deterministic screenshot scene (?shot=1..4).
demoSheet();
const shotParam = params.get('shot');
if (shotParam) {
  applyShot(state, shotParam, { placeStone, paintTrail, release, refreshPreview, say, rand });
}
window.HAMMER_HOUSE = state; // handy for automated play-testing

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.paused && !state.frozen) update(dt);
  else state.time += dt * 0.25; // sparkles still twinkle when frozen/paused
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((rand() - 0.5) * state.shake, (rand() - 0.5) * state.shake);
    state.shake *= 0.82;
  }
  draw(ctx, state);
  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

export { worldToScreen };
