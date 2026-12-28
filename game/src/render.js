// render.js - broadcast-style drawing of the rink.
//
// The camera looks straight down the sheet and glides with the delivered
// stone; a mini-sheet inset always shows the whole sheet so the house is
// never a mystery. The right rail carries the score bug a TV viewer would
// expect: end, hammer, total score, stones remaining and the per-end table.

import { SHEET, TEAMS, distToButton } from './physics.js';

export const VIEW = { w: 1280, h: 720, sheetCx: 478 };
const PANEL_X = 786;

// Small deterministic hash so ice pebble and crowd never flicker.
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

export function worldToScreen(state, x, y) {
  const s = state.camera.scale;
  return { x: VIEW.sheetCx + x * s, y: VIEW.h / 2 - (y - state.camera.cy) * s };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700, font = 'Arial, sans-serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function draw(ctx, state) {
  drawArena(ctx, state);
  drawSheet(ctx, state);
  drawTrails(ctx, state);
  if (state.phase === 'aim' && state.preview) drawPreview(ctx, state);
  for (const s of state.stones) if (!s.removed) drawStone(ctx, state, s);
  if (state.delivered && state.phase === 'slide' && !state.delivered.removed) drawSweepers(ctx, state);
  drawParticles(ctx, state);
  drawInset(ctx, state);
  drawPanel(ctx, state);
  drawMessage(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'endBanner' || state.phase === 'challengeResult') drawBanner(ctx, state);
  if (state.phase === 'over') drawGameOver(ctx, state);
  if (state.paused) {
    ctx.fillStyle = 'rgba(3,12,24,.55)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    text(ctx, 'PAUSED', VIEW.w / 2, VIEW.h / 2, 54, '#ffffff', 'center', 900);
    text(ctx, 'P to resume', VIEW.w / 2, VIEW.h / 2 + 46, 20, '#bcd9f5', 'center');
  }
}

function drawArena(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#0d2c4e'); g.addColorStop(0.55, '#081d36'); g.addColorStop(1, '#050f1f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Crowd: rows of dim dots with the odd phone light, deterministic.
  for (let i = 0; i < 520; i++) {
    const x = hash(i * 3 + 1) * VIEW.w;
    const y = hash(i * 3 + 2) * 120 + (hash(i * 3 + 3) < 0.5 ? 0 : VIEW.h - 120);
    if (x > 150 && x < 800 && y > 90 && y < VIEW.h - 90) continue;
    const tw = 0.25 + 0.55 * Math.abs(Math.sin(state.time * 1.7 + i));
    ctx.fillStyle = hash(i * 7) > 0.93 ? `rgba(255,240,190,${tw})` : `rgba(120,165,215,${0.16 + tw * 0.2})`;
    ctx.beginPath(); ctx.arc(x, y, hash(i * 11) > 0.93 ? 2.2 : 2.8, 0, 7); ctx.fill();
  }
  // Advertising boards flanking the sheet.
  for (const bx of [168, 748]) {
    ctx.fillStyle = '#0a2a4a';
    ctx.fillRect(bx, 0, 30, VIEW.h);
    ctx.fillStyle = 'rgba(90,180,255,.5)';
    ctx.fillRect(bx, 0, 2, VIEW.h); ctx.fillRect(bx + 28, 0, 2, VIEW.h);
    ctx.save();
    ctx.translate(bx + 15, VIEW.h / 2);
    ctx.rotate(-Math.PI / 2);
    text(ctx, 'HAMMER & HOUSE  ·  GRAND SLAM OF CURLING  ·  HAMMER & HOUSE', 0, 0, 15, 'rgba(190,225,255,.75)', 'center', 800);
    ctx.restore();
  }
}

function drawSheet(ctx, state) {
  const s = state.camera.scale;
  const tl = worldToScreen(state, -SHEET.halfWidth, SHEET.length);
  const br = worldToScreen(state, SHEET.halfWidth, -70);
  const w = br.x - tl.x, h = br.y - tl.y;
  // Ice slab with a soft drop shadow on the arena floor.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 10;
  const ice = ctx.createLinearGradient(tl.x, 0, br.x, 0);
  ice.addColorStop(0, '#cfe6f7'); ice.addColorStop(0.18, '#eef7ff');
  ice.addColorStop(0.5, '#f7fcff'); ice.addColorStop(0.82, '#e8f3fd'); ice.addColorStop(1, '#c4def2');
  ctx.fillStyle = ice;
  ctx.fillRect(tl.x, tl.y, w, h);
  ctx.restore();

  ctx.save();
  ctx.beginPath(); ctx.rect(tl.x, tl.y, w, h); ctx.clip();
  // Pebbled ice texture: a fixed grid of faint bumps in world space.
  const step = 34;
  const y0 = Math.floor((state.camera.cy - 500 / s) / step) * step;
  for (let gy = y0; gy < state.camera.cy + 520 / s; gy += step) {
    for (let gx = -SHEET.halfWidth; gx <= SHEET.halfWidth; gx += step) {
      const jx = (hash(gx * 0.37 + gy * 1.13) - 0.5) * 16;
      const jy = (hash(gx * 1.71 + gy * 0.43) - 0.5) * 16;
      const p = worldToScreen(state, gx + jx, gy + jy);
      ctx.fillStyle = hash(gx + gy * 3) > 0.5 ? 'rgba(160,195,230,.20)' : 'rgba(255,255,255,.5)';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, 1.7 * s), 0, 7); ctx.fill();
    }
  }
  // Faint skate scuffs down the middle.
  ctx.strokeStyle = 'rgba(150,185,220,.16)';
  ctx.lineWidth = Math.max(1, 2 * s);
  for (let i = 0; i < 9; i++) {
    const x = -150 + i * 37 + hash(i * 5) * 14;
    const a = worldToScreen(state, x, -40), b = worldToScreen(state, x + (hash(i * 9) - 0.5) * 60, SHEET.length);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  const line = (y, color, width, dash) => {
    const a = worldToScreen(state, -SHEET.halfWidth, y), b = worldToScreen(state, SHEET.halfWidth, y);
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, width * s);
    ctx.setLineDash(dash ? dash.map((d) => d * s) : []);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
  };
  // Centre line and side lines.
  const cTop = worldToScreen(state, 0, SHEET.length), cBot = worldToScreen(state, 0, -70);
  ctx.strokeStyle = 'rgba(70,120,175,.45)'; ctx.lineWidth = Math.max(1.5, 2.5 * s);
  ctx.beginPath(); ctx.moveTo(cTop.x, cTop.y); ctx.lineTo(cBot.x, cBot.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,90,150,.8)'; ctx.lineWidth = Math.max(2, 4 * s);
  ctx.strokeRect(tl.x, tl.y, w, h);

  // The house: blue 12-foot, white 8-foot, red 4-foot, white button.
  const tee = worldToScreen(state, 0, SHEET.teeY);
  const ring = (r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(tee.x, tee.y, r * s, 0, 7); ctx.fill();
  };
  ring(SHEET.houseR, '#1c5fa8');
  ring(SHEET.houseR * 0.68, '#f4f9ff');
  ring(SHEET.houseR * 0.38, '#d42a24');
  ring(SHEET.houseR * 0.145, '#ffffff');
  ctx.strokeStyle = 'rgba(20,60,110,.55)'; ctx.lineWidth = Math.max(1, 2 * s);
  for (const r of [SHEET.houseR, SHEET.houseR * 0.68, SHEET.houseR * 0.38]) {
    ctx.beginPath(); ctx.arc(tee.x, tee.y, r * s, 0, 7); ctx.stroke();
  }
  // Button cross.
  ctx.strokeStyle = '#1c5fa8'; ctx.lineWidth = Math.max(1.5, 3 * s);
  const brad = SHEET.houseR * 0.145 * s;
  ctx.beginPath();
  ctx.moveTo(tee.x - brad, tee.y); ctx.lineTo(tee.x + brad, tee.y);
  ctx.moveTo(tee.x, tee.y - brad); ctx.lineTo(tee.x, tee.y + brad);
  ctx.stroke();

  line(SHEET.teeY, 'rgba(30,80,140,.55)', 3);
  line(SHEET.backY, '#d42a24', 5);
  line(SHEET.farHogY, '#d42a24', 9);
  line(SHEET.nearHogY, '#d42a24', 9);
  // Hack: the foothold stones are delivered from.
  const hack = worldToScreen(state, 0, SHEET.hackY - 26);
  ctx.fillStyle = '#33475e';
  rr(ctx, hack.x - 26 * s, hack.y - 7 * s, 52 * s, 14 * s, 4 * s); ctx.fill();
  ctx.fillStyle = '#8fb6d8';
  rr(ctx, hack.x - 20 * s, hack.y - 3.5 * s, 40 * s, 3 * s, 2 * s); ctx.fill();

  // Line labels, small and broadcast-like.
  if (s > 0.55) {
    const label = (y, str) => {
      const p = worldToScreen(state, -SHEET.halfWidth + 10, y);
      if (p.y > 8 && p.y < VIEW.h - 8) text(ctx, str, p.x, p.y - 13 * s, Math.max(10, 13 * s), 'rgba(160,40,35,.85)', 'left', 800);
    };
    label(SHEET.farHogY, 'HOG LINE');
    label(SHEET.nearHogY, 'HOG LINE');
    label(SHEET.backY, 'BACK LINE');
  }
  ctx.restore();
}

// Brush trails: the polished streak sweeping leaves behind. Stored as world
// points per delivered stone, they persist for the whole end.
function drawTrails(ctx, state) {
  const s = state.camera.scale;
  for (const trail of state.trails) {
    if (trail.points.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [width, alpha, color] of [[52, 0.28, '120,210,255'], [34, 0.45, '205,242,255'], [17, 0.65, '255,255,255']]) {
      ctx.strokeStyle = `rgba(${color},${alpha * trail.alpha})`;
      ctx.lineWidth = width * s;
      ctx.beginPath();
      trail.points.forEach((p, i) => {
        const sp = worldToScreen(state, p.x, p.y);
        if (i === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
      });
      ctx.stroke();
    }
    // Sparkle where the brushes polished the pebble flat.
    for (let i = 0; i < trail.points.length; i += 2) {
      const p = trail.points[i];
      const sp = worldToScreen(state, p.x + (hash(i * 3 + trail.seed) - 0.5) * 30, p.y + (hash(i * 7 + trail.seed) - 0.5) * 12);
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 3 + i * 1.3 + trail.seed));
      ctx.fillStyle = `rgba(255,255,255,${0.75 * tw * trail.alpha})`;
      const r = (2.4 + hash(i + trail.seed) * 2.4) * s;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y - r * 2); ctx.lineTo(sp.x + r * 0.6, sp.y);
      ctx.lineTo(sp.x, sp.y + r * 2); ctx.lineTo(sp.x - r * 0.6, sp.y);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawPreview(ctx, state) {
  const s = state.camera.scale;
  const pts = state.preview.points;
  ctx.save();
  pts.forEach((p, i) => {
    if (i === 0) return;
    const sp = worldToScreen(state, p.x, p.y);
    if (sp.y < -20 || sp.y > VIEW.h + 20) return;
    const fade = 1 - i / (pts.length + 4);
    ctx.fillStyle = `rgba(229,50,45,${0.25 + fade * 0.65})`;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, Math.max(2.5, (3 + fade * 3.5) * s), 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1;
    ctx.stroke();
  });
  // Ghost stone where the shot would finish, plus the skip's broom target.
  const end = state.preview.end;
  const ep = worldToScreen(state, end.x, end.y);
  if (ep.y > -40 && ep.y < VIEW.h + 40) {
    ctx.strokeStyle = end.removed ? 'rgba(160,40,35,.95)' : 'rgba(229,50,45,.95)';
    ctx.lineWidth = Math.max(2, 3 * s);
    ctx.setLineDash([7 * s, 6 * s]);
    ctx.beginPath(); ctx.arc(ep.x, ep.y, SHEET.stoneR * s, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    if (end.removed) text(ctx, 'OUT', ep.x, ep.y - SHEET.stoneR * s - 14, 15, '#b02020', 'center', 900);
  }
  // Broom target where the mouse is pointing.
  if (state.aimPoint) {
    const bp = worldToScreen(state, state.aimPoint.x, state.aimPoint.y);
    if (bp.y > 0 && bp.y < VIEW.h) {
      ctx.strokeStyle = 'rgba(20,80,150,.9)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(bp.x, bp.y, 13, 0, 7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bp.x - 19, bp.y); ctx.lineTo(bp.x - 7, bp.y);
      ctx.moveTo(bp.x + 7, bp.y); ctx.lineTo(bp.x + 19, bp.y);
      ctx.moveTo(bp.x, bp.y - 19); ctx.lineTo(bp.x, bp.y - 7);
      ctx.moveTo(bp.x, bp.y + 7); ctx.lineTo(bp.x, bp.y + 19);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStone(ctx, state, stone) {
  const s = state.camera.scale;
  const p = worldToScreen(state, stone.x, stone.y);
  if (p.y < -60 || p.y > VIEW.h + 60) return;
  const r = SHEET.stoneR * s;
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.globalAlpha = stone.fade;
  // Counting stones glow during the end banner.
  if (stone.highlight > 0) {
    const pulse = 0.55 + 0.45 * Math.sin(state.time * 6);
    ctx.strokeStyle = team.glow;
    ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.arc(p.x, p.y, r + (6 + pulse * 5) * s, 0, 7); ctx.stroke();
  }
  if (state.delivered === stone && state.phase === 'slide') {
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 7 * s, state.time * 2, state.time * 2 + 7); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Shadow, granite body, polished running band.
  ctx.fillStyle = 'rgba(25,55,90,.35)';
  ctx.beginPath(); ctx.ellipse(p.x + r * 0.16, p.y + r * 0.30, r * 1.02, r * 0.86, 0, 0, 7); ctx.fill();
  const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
  body.addColorStop(0, '#fdfefe'); body.addColorStop(0.55, '#d7dee6'); body.addColorStop(0.85, '#9fb0c0'); body.addColorStop(1, '#6d8095');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(60,80,100,.65)'; ctx.lineWidth = Math.max(1, 1.6 * s);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,140,160,.55)'; ctx.lineWidth = Math.max(1, 2.2 * s);
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.78, 0, 7); ctx.stroke();
  // Granite speckle, rotating with the stone.
  ctx.fillStyle = 'rgba(90,110,130,.5)';
  for (let i = 0; i < 12; i++) {
    const a = stone.angle + i * 2.399;
    const d = r * (0.25 + hash(stone.id * 31 + i) * 0.55);
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, Math.max(0.8, 1.3 * s), 0, 7);
    ctx.fill();
  }
  // Handle: coloured bar on two posts, turning with the curl.
  ctx.translate(p.x, p.y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = 'rgba(40,55,75,.55)';
  ctx.beginPath(); ctx.ellipse(0, r * 0.14, r * 0.72, r * 0.30, 0, 0, 7); ctx.fill();
  const hg = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.3);
  hg.addColorStop(0, team.handle); hg.addColorStop(1, team.handleDark);
  ctx.fillStyle = hg;
  rr(ctx, -r * 0.78, -r * 0.24, r * 1.56, r * 0.48, r * 0.24); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = Math.max(1, 1.4 * s); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  rr(ctx, -r * 0.66, -r * 0.17, r * 1.32, r * 0.13, r * 0.07); ctx.fill();
  ctx.fillStyle = '#e8eef4';
  for (const px of [-r * 0.55, r * 0.55]) {
    ctx.beginPath(); ctx.arc(px, 0, r * 0.13, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(60,80,100,.6)'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
}

// Two sweepers working the ice in front of the delivered stone.
function drawSweepers(ctx, state) {
  const stone = state.delivered;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 8) return;
  const s = state.camera.scale;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  const active = state.sweep > 0.12;
  for (const side of [-1, 1]) {
    const wobble = active ? Math.sin(state.time * 26 + side * 2) * 7 : Math.sin(state.time * 3 + side) * 2;
    const bx = stone.x + ux * 34 - uy * (side * 20 + wobble);
    const by = stone.y + uy * 34 + ux * (side * 20 + wobble);
    const p = worldToScreen(state, bx, by);
    const team = TEAMS[stone.team];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(-uy, ux) + Math.PI / 2 + side * 0.35);
    // Brush head.
    ctx.fillStyle = active ? '#ffffff' : '#dbe9f5';
    rr(ctx, -17 * s, -5 * s, 34 * s, 10 * s, 4 * s); ctx.fill();
    ctx.strokeStyle = 'rgba(70,110,150,.8)'; ctx.lineWidth = Math.max(1, 1.6 * s); ctx.stroke();
    ctx.fillStyle = team.handle;
    rr(ctx, -17 * s, -5 * s, 34 * s, 4 * s, 2 * s); ctx.fill();
    // Handle angling back toward the sweeper.
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = Math.max(2, 4 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(side * 16 * s, 62 * s); ctx.stroke();
    ctx.restore();
  }
  if (active) {
    const p = worldToScreen(state, stone.x, stone.y);
    ctx.font = `900 ${Math.max(16, 24 * s)}px Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    ctx.strokeText('SWEEP!', p.x, p.y - 52 * s);
    ctx.fillStyle = '#0b5fa5';
    ctx.fillText('SWEEP!', p.x, p.y - 52 * s);
  }
}

function drawParticles(ctx, state) {
  const s = state.camera.scale;
  for (const p of state.particles) {
    const sp = worldToScreen(state, p.x, p.y);
    ctx.fillStyle = `rgba(255,255,255,${Math.max(0, p.life)})`;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, p.r * s, 0, 7); ctx.fill();
  }
}

// Mini-sheet inset: whole sheet, house, every stone, camera window.
function drawInset(ctx, state) {
  const x = 22, y = 22, w = 118, h = 330;
  ctx.save();
  ctx.fillStyle = 'rgba(6,24,44,.88)';
  rr(ctx, x - 6, y - 6, w + 12, h + 34, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(120,190,255,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, 'SHEET', x + w / 2, y + h + 15, 13, '#9fd0ff', 'center', 800);
  const sx = (wx) => x + w / 2 + (wx / (SHEET.halfWidth * 2.35)) * w;
  const sy = (wy) => y + h - ((wy + 70) / (SHEET.length + 140)) * h;
  const ice = ctx.createLinearGradient(x, 0, x + w, 0);
  ice.addColorStop(0, '#cfe6f7'); ice.addColorStop(0.5, '#f7fcff'); ice.addColorStop(1, '#c4def2');
  ctx.fillStyle = ice;
  rr(ctx, sx(-SHEET.halfWidth), sy(SHEET.length), sx(SHEET.halfWidth) - sx(-SHEET.halfWidth), sy(-70) - sy(SHEET.length), 5);
  ctx.fill();
  const teeY = sy(SHEET.teeY);
  for (const [r, color] of [[SHEET.houseR, '#1c5fa8'], [SHEET.houseR * 0.68, '#f4f9ff'], [SHEET.houseR * 0.38, '#d42a24'], [SHEET.houseR * 0.145, '#ffffff']]) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x + w / 2, teeY, (r / (SHEET.halfWidth * 2.35)) * w, 0, 7); ctx.fill();
  }
  for (const ly of [SHEET.farHogY, SHEET.nearHogY]) {
    ctx.strokeStyle = '#d42a24'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx(-SHEET.halfWidth), sy(ly)); ctx.lineTo(sx(SHEET.halfWidth), sy(ly)); ctx.stroke();
  }
  // Brush trails show on the inset too.
  ctx.strokeStyle = 'rgba(90,190,255,.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const trail of state.trails) {
    if (trail.points.length < 2) continue;
    ctx.beginPath();
    trail.points.forEach((p, i) => { if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y)); });
    ctx.stroke();
  }
  for (const s of state.stones) {
    if (s.removed) continue;
    ctx.fillStyle = '#eef3f8';
    ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), 5.2, 0, 7); ctx.fill();
    ctx.fillStyle = TEAMS[s.team].handle;
    ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), 3.1, 0, 7); ctx.fill();
  }
  // Camera window.
  const viewH = VIEW.h / state.camera.scale;
  ctx.strokeStyle = 'rgba(255,190,60,.95)'; ctx.lineWidth = 2;
  ctx.strokeRect(sx(-SHEET.halfWidth) - 3, sy(state.camera.cy + viewH / 2),
    sx(SHEET.halfWidth) - sx(-SHEET.halfWidth) + 6, sy(state.camera.cy - viewH / 2) - sy(state.camera.cy + viewH / 2));
  ctx.restore();
}

function drawHammerIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(-0.6);
  ctx.fillStyle = color;
  rr(ctx, -size * 0.55, -size * 0.30, size * 1.1, size * 0.42, size * 0.12); ctx.fill();
  ctx.fillStyle = '#8a6238';
  rr(ctx, -size * 0.11, size * 0.05, size * 0.22, size * 0.95, size * 0.1); ctx.fill();
  ctx.restore();
}

function drawPanel(ctx, state) {
  const x = PANEL_X, w = VIEW.w - PANEL_X - 22;
  ctx.save();
  ctx.fillStyle = 'rgba(6,24,44,.88)';
  rr(ctx, x, 22, w, VIEW.h - 44, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(120,190,255,.45)'; ctx.lineWidth = 1.5; ctx.stroke();

  text(ctx, 'HAMMER & HOUSE', x + w / 2, 52, 27, '#ffffff', 'center', 900);
  const modeLabel = state.mode === 'quick' ? 'QUICK MATCH - ONE END, FOUR STONES'
    : state.mode === 'challenge' ? 'LAST STONE CHALLENGE - SIX CLUTCH SHOTS'
    : 'FOUR-END MATCH vs THE AI SKIP';
  text(ctx, modeLabel, x + w / 2, 78, 12.5, '#9fd0ff', 'center', 700);

  // End + hammer bug.
  const endLabel = state.mode === 'challenge' ? `SHOT ${state.end} / ${state.totalEnds}`
    : state.extraEnd ? 'EXTRA END' : `END ${Math.min(state.end, state.totalEnds)} / ${state.totalEnds}`;
  ctx.fillStyle = 'rgba(28,95,168,.85)';
  rr(ctx, x + 18, 96, 150, 42, 9); ctx.fill();
  text(ctx, endLabel, x + 93, 118, 21, '#ffffff', 'center', 900);
  ctx.fillStyle = state.hammer === 'you' ? 'rgba(229,50,45,.9)' : 'rgba(245,179,1,.92)';
  rr(ctx, x + 180, 96, w - 198, 42, 9); ctx.fill();
  drawHammerIcon(ctx, x + 206, 112, 22, '#ffffff');
  text(ctx, `HAMMER: ${TEAMS[state.hammer].name}`, x + 226, 118, 20, '#ffffff', 'left', 900);

  // Big score.
  text(ctx, state.mode === 'challenge' ? 'MADE' : 'YOU', x + 78, 168, 17, '#ff8a80', 'center', 900);
  text(ctx, state.mode === 'challenge' ? 'MISSED' : 'AI', x + w - 78, 168, 17, '#ffd54f', 'center', 900);
  text(ctx, String(state.score.you), x + 78, 212, 64, '#ffffff', 'center', 900);
  text(ctx, '-', x + w / 2, 212, 44, '#7fb2dd', 'center', 900);
  text(ctx, String(state.score.ai), x + w - 78, 212, 64, '#ffffff', 'center', 900);

  // Stones remaining as little granite icons.
  for (const [team, cy] of [['you', 262], ['ai', 294]]) {
    text(ctx, TEAMS[team].name, x + 24, cy, 14, team === 'you' ? '#ff8a80' : '#ffd54f', 'left', 900);
    const slots = state.mode === 'challenge' ? 1 : state.stonesPerTeam;
    for (let i = 0; i < slots; i++) {
      const cx = x + 86 + i * 40;
      const left = i < state.stonesLeft[team];
      ctx.fillStyle = left ? '#eef3f8' : 'rgba(140,170,200,.22)';
      ctx.beginPath(); ctx.arc(cx, cy, 13, 0, 7); ctx.fill();
      ctx.fillStyle = left ? TEAMS[team].handle : 'rgba(140,170,200,.25)';
      rr(ctx, cx - 9, cy - 3.5, 18, 7, 3.5); ctx.fill();
    }
  }

  // Whose turn / what is happening.
  const turnText = state.phase === 'aim' ? 'YOUR STONE - AIM & RELEASE'
    : state.phase === 'aiAim' ? (state.shotLabel || 'AI IS READING THE ICE...')
    : state.phase === 'slide' ? (state.delivered && state.delivered.team === 'you' ? 'YOUR STONE IS RUNNING - SWEEP!' : (state.shotLabel || 'AI STONE RUNNING'))
    : state.phase === 'challengeResult' ? (state.challenge.passed ? 'SHOT MADE - ENTER FOR NEXT' : 'MISSED - R FOR INSTANT RETRY')
    : state.phase === 'endBanner' ? 'END COMPLETE'
    : state.phase === 'over' ? 'MATCH COMPLETE' : 'WELCOME TO THE RINK';
  ctx.fillStyle = state.turn === 'you' && state.phase !== 'over' ? 'rgba(229,50,45,.85)' : 'rgba(245,179,1,.85)';
  rr(ctx, x + 18, 320, w - 36, 36, 9); ctx.fill();
  text(ctx, turnText, x + w / 2, 339, 16.5, '#ffffff', 'center', 900);

  drawMeters(ctx, state, x, w);
  drawScoreTable(ctx, state, x, w);

  // Commentary line.
  if (state.commentary) {
    ctx.fillStyle = 'rgba(10,40,70,.9)';
    rr(ctx, x + 18, 596, w - 36, 44, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(120,190,255,.35)'; ctx.lineWidth = 1; ctx.stroke();
    wrapText(ctx, state.commentary, x + w / 2, 619, w - 56, 16, '#dff1ff');
  }
  text(ctx, 'Mouse aim · A/D curl · W/S or wheel power · Space release', x + w / 2, 660, 12.5, '#8fb8dd', 'center', 600);
  text(ctx, 'Sweep: click fast / Space · R restart/retry · T menu · P pause · M mute', x + w / 2, 680, 12.5, '#8fb8dd', 'center', 600);
  ctx.restore();
}

function wrapText(ctx, str, cx, cy, maxW, size, color) {
  ctx.font = `italic 700 ${size}px Arial, sans-serif`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  lines.slice(0, 2).forEach((l, i) => text(ctx, l, cx, cy + (i - (Math.min(2, lines.length) - 1) / 2) * 19, size, color, 'center', 700));
}

function drawMeters(ctx, state, x, w) {
  const y = 372;
  // Power meter with a draw-weight sweet spot marked.
  text(ctx, 'POWER', x + 24, y, 13, '#9fd0ff', 'left', 900);
  const bx = x + 96, bw = w - 120;
  ctx.fillStyle = 'rgba(120,170,220,.25)';
  rr(ctx, bx, y - 9, bw, 18, 9); ctx.fill();
  const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  grad.addColorStop(0, '#35b6ff'); grad.addColorStop(0.55, '#37d67a'); grad.addColorStop(0.8, '#f5b301'); grad.addColorStop(1, '#e5322d');
  ctx.fillStyle = grad;
  if (state.aim.power > 0.01) { rr(ctx, bx, y - 9, bw * state.aim.power, 18, 9); ctx.fill(); }
  // Draw-weight tick: the power that stops on the button.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + bw * 0.52 - 1.5, y - 13, 3, 26);
  text(ctx, 'draw', bx + bw * 0.52, y + 24, 11, '#bcd9f5', 'center', 700);
  text(ctx, 'takeout', bx + bw * 0.86, y + 24, 11, '#bcd9f5', 'center', 700);

  // Curl selector: -2 .. +2 turn.
  const cy = y + 52;
  text(ctx, 'CURL', x + 24, cy, 13, '#9fd0ff', 'left', 900);
  for (let i = -2; i <= 2; i++) {
    const cx = x + w / 2 + i * 62;
    const active = state.aim.curl === i;
    ctx.fillStyle = active ? '#e5322d' : 'rgba(120,170,220,.22)';
    rr(ctx, cx - 26, cy - 15, 52, 30, 8); ctx.fill();
    const label = i === 0 ? 'STRAIGHT' : `${i < 0 ? '◀' : '▶'}${Math.abs(i) === 2 ? (i < 0 ? '◀' : '▶') : ''}`;
    text(ctx, label, cx, cy + 1, i === 0 ? 11 : 15, '#ffffff', 'center', 900);
  }

  // Sweep meter.
  const sy = cy + 44;
  text(ctx, 'SWEEP', x + 24, sy, 13, '#9fd0ff', 'left', 900);
  ctx.fillStyle = 'rgba(120,170,220,.25)';
  rr(ctx, bx, sy - 9, bw, 18, 9); ctx.fill();
  if (state.sweep > 0.01) {
    const sg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    sg.addColorStop(0, '#35b6ff'); sg.addColorStop(1, '#b6f2ff');
    ctx.fillStyle = sg;
    rr(ctx, bx, sy - 9, bw * Math.min(1, state.sweep), 18, 9); ctx.fill();
  }
  if (state.phase === 'slide' && state.delivered && state.delivered.team === 'you') {
    text(ctx, 'CLICK FAST!', bx + bw / 2, sy, 13, '#ffffff', 'center', 900);
  }
}

function drawScoreTable(ctx, state, x, w) {
  const y = 516;
  const cols = Math.max(state.totalEnds, state.endScores.length);
  const labelW = 64, colW = (w - 36 - labelW - 52) / cols;
  ctx.fillStyle = 'rgba(10,40,70,.9)';
  rr(ctx, x + 18, y - 16, w - 36, 62, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(120,190,255,.35)'; ctx.lineWidth = 1; ctx.stroke();
  text(ctx, state.mode === 'challenge' ? 'SHOT' : 'END', x + 18 + labelW / 2, y, 12, '#9fd0ff', 'center', 900);
  for (let i = 0; i < cols; i++) {
    const cx = x + 18 + labelW + colW * i + colW / 2;
    const isCurrent = i + 1 === state.end && state.phase !== 'over';
    if (isCurrent) { ctx.fillStyle = 'rgba(53,182,255,.28)'; rr(ctx, cx - colW / 2 + 2, y - 13, colW - 4, 56, 6); ctx.fill(); }
    text(ctx, i >= state.totalEnds ? 'X' : String(i + 1), cx, y, 13, '#9fd0ff', 'center', 900);
  }
  text(ctx, 'TOT', x + w - 18 - 26, y, 12, '#9fd0ff', 'center', 900);
  for (const [team, ry] of [['you', y + 20], ['ai', y + 38]]) {
    text(ctx, TEAMS[team].name, x + 18 + labelW / 2, ry, 14, team === 'you' ? '#ff8a80' : '#ffd54f', 'center', 900);
    for (let i = 0; i < cols; i++) {
      const cx = x + 18 + labelW + colW * i + colW / 2;
      const rec = state.endScores[i];
      const mark = state.mode === 'challenge'
        ? (team === 'you' ? (state.challenge.results[i] === true ? '✓' : state.challenge.results[i] === false ? '✗' : '·') : '·')
        : rec ? String(rec[team]) : '·';
      text(ctx, mark, cx, ry, 16, '#ffffff', 'center', 800);
    }
    text(ctx, String(state.score[team]), x + w - 18 - 26, ry, 17, '#ffffff', 'center', 900);
  }
}

function drawMessage(ctx, state) {
  if (!state.message || state.time > state.messageUntil) return;
  ctx.save();
  ctx.font = '900 26px Arial, sans-serif';
  const w = ctx.measureText(state.message).width + 56;
  const x = VIEW.sheetCx - w / 2, y = VIEW.h - 78;
  ctx.fillStyle = 'rgba(6,24,44,.92)';
  rr(ctx, x, y, w, 48, 24); ctx.fill();
  ctx.strokeStyle = 'rgba(255,213,79,.8)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, state.message, VIEW.sheetCx, y + 25, 26, '#ffe082', 'center', 900);
  ctx.restore();
}

function drawTitle(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,28,.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const cx = 478, w = 640, x = cx - w / 2, y = 62;
  ctx.fillStyle = 'rgba(6,24,44,.94)';
  rr(ctx, x, y, w, 596, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(120,190,255,.6)'; ctx.lineWidth = 2; ctx.stroke();
  drawHammerIcon(ctx, cx - 218, y + 58, 44, '#ffd54f');
  text(ctx, 'HAMMER & HOUSE', cx + 18, y + 58, 47, '#ffffff', 'center', 900);
  text(ctx, 'Real curling vs the AI skip - draw, freeze, take out, sweep it home', cx, y + 98, 18, '#9fd0ff', 'center', 700);
  const lines = [
    ['AIM', 'Move the mouse - the dotted line is the true path'],
    ['CURL', 'A / D sets the turn, -2 to +2. Stones bend late!'],
    ['POWER', 'W / S or the wheel. The white tick is draw weight'],
    ['RELEASE', 'Space or click. Cross the far hog line or it is removed'],
    ['SWEEP', 'Click fast / hammer Space to carry it further'],
    ['SCORE', 'Closest to the button counts. Hammer throws last'],
  ];
  lines.forEach(([k, v], i) => {
    const ly = y + 138 + i * 37;
    ctx.fillStyle = i % 2 ? 'rgba(245,179,1,.92)' : 'rgba(229,50,45,.92)';
    rr(ctx, x + 42, ly - 14, 104, 28, 8); ctx.fill();
    text(ctx, k, x + 94, ly + 1, 15, '#ffffff', 'center', 900);
    text(ctx, v, x + 164, ly + 1, 17.5, '#e6f3ff', 'left', 600);
  });
  // Mode cards. Rects mirror the hit test in main.js onMouseDown.
  const modes = [
    ['1', 'FULL MATCH', '4 ends · 8 stones', 'rgba(229,50,45,.95)'],
    ['2', 'QUICK MATCH', '1 end · 4 stones', 'rgba(28,120,200,.95)'],
    ['3', 'LAST STONE', '6 clutch shots · retry', 'rgba(245,179,1,.95)'],
  ];
  modes.forEach(([key, name, sub, color], i) => {
    const bx = 196 + i * 192;
    ctx.fillStyle = color;
    rr(ctx, bx, 452, 176, 76, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, name, bx + 88, 480, 19, '#ffffff', 'center', 900);
    text(ctx, sub, bx + 88, 504, 13.5, 'rgba(255,255,255,.92)', 'center', 700);
    text(ctx, key, bx + 18, 472, 14, 'rgba(255,255,255,.85)', 'center', 900);
  });
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 4);
  text(ctx, 'Click a mode, or press 1 / 2 / 3', cx, y + 506, 16, `rgba(188,217,245,${pulse})`, 'center', 800);
  text(ctx, 'Counting stones glow after every shot · T returns here anytime', cx, y + 534, 14, '#8fb8dd', 'center', 600);
  ctx.restore();
}

function drawBanner(ctx, state) {
  ctx.save();
  const w = 560, x = VIEW.sheetCx - w / 2, y = 84;
  ctx.fillStyle = 'rgba(6,24,44,.94)';
  rr(ctx, x, y, w, 118, 18); ctx.fill();
  ctx.strokeStyle = state.bannerColor || 'rgba(255,213,79,.9)'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, state.banner, VIEW.sheetCx, y + 42, 40, '#ffffff', 'center', 900);
  text(ctx, state.bannerSub || '', VIEW.sheetCx, y + 86, 19, '#bcd9f5', 'center', 700);
  ctx.restore();
}

function drawGameOver(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,28,.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const cx = VIEW.sheetCx, w = 600, x = cx - w / 2, y = 120;
  ctx.fillStyle = 'rgba(6,24,44,.95)';
  rr(ctx, x, y, w, 420, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,213,79,.85)'; ctx.lineWidth = 3; ctx.stroke();
  const won = state.score.you > state.score.ai;
  const overTitle = state.mode === 'quick'
    ? (won ? 'YOU WIN THE QUICK MATCH!' : 'AI TAKES THE QUICK MATCH')
    : won ? 'YOU WIN THE MATCH!' : 'AI TAKES THE MATCH';
  text(ctx, overTitle, cx, y + 58, 36, won ? '#7dffb0' : '#ffd54f', 'center', 900);
  text(ctx, `${state.score.you} - ${state.score.ai}`, cx, y + 122, 58, '#ffffff', 'center', 900);
  state.endScores.forEach((rec, i) => {
    const ry = y + 178 + i * 34;
    text(ctx, i >= state.totalEnds ? 'EXTRA END' : `END ${i + 1}`, cx - 150, ry, 17, '#9fd0ff', 'right', 800);
    text(ctx, `YOU ${rec.you}`, cx - 30, ry, 18, '#ff8a80', 'center', 900);
    text(ctx, `AI ${rec.ai}`, cx + 90, ry, 18, '#ffd54f', 'center', 900);
    if (rec.hammer) drawHammerIcon(ctx, cx + 168, ry - 8, 17, '#ffd54f');
  });
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 4);
  ctx.fillStyle = `rgba(55,214,122,${pulse})`;
  rr(ctx, cx - 180, y + 356, 360, 46, 23); ctx.fill();
  text(ctx, 'ENTER - PLAY AGAIN', cx, y + 380, 19, '#06240f', 'center', 900);
  ctx.restore();
}

// Distance helper re-exported for the inset legend in main.
export { distToButton };
