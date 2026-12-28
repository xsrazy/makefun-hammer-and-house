// input.js - keyboard and mouse, translated into game intentions.
//
// Aiming is mouse-led (the skip's broom), curl and power live on A/D and
// W/S or the wheel, Space or a click releases, and sweeping is deliberately
// physical: rapid clicks, hammered Space, or scrubbing the mouse back and
// forth all feed the same sweep energy the physics consumes.

export function attachInput(canvas, game) {
  const toCanvas = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
      y: ((ev.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  let lastMouse = null;
  let scrub = 0;       // accumulated sideways mouse travel while sliding
  let scrubDir = 0;

  canvas.addEventListener('mousemove', (ev) => {
    const p = toCanvas(ev);
    game.onMouseMove(p.x, p.y);
    if (lastMouse && game.isSliding()) {
      const dx = p.x - lastMouse.x;
      if (Math.abs(dx) > 6) {
        const dir = Math.sign(dx);
        if (dir !== scrubDir) { scrubDir = dir; scrub = 0; }
        scrub += Math.abs(dx);
        if (scrub > 55) { scrub = 0; game.onSweepPulse(0.35); }
      }
    }
    lastMouse = p;
  });

  canvas.addEventListener('mousedown', (ev) => {
    ev.preventDefault();
    const p = toCanvas(ev);
    game.onMouseDown(p.x, p.y);
  });

  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    game.onWheel(ev.deltaY < 0 ? 1 : -1);
  }, { passive: false });

  const held = new Set();
  window.addEventListener('keydown', (ev) => {
    const key = ev.key.toLowerCase();
    if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) ev.preventDefault();
    if (ev.repeat && key !== ' ') return;
    held.add(key);
    game.onKey(key, true);
  });
  window.addEventListener('keyup', (ev) => {
    const key = ev.key.toLowerCase();
    held.delete(key);
    game.onKey(key, false);
  });
  window.addEventListener('blur', () => held.clear());

  return { held };
}
