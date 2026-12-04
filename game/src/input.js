// Keyboard and mouse: held keys steer the ship, pressed keys become one-shot actions, clicks become screen points.
const PRESS = {
  Enter: 'confirm', Space: 'confirm', KeyP: 'pause', Escape: 'pause', KeyR: 'restart', KeyM: 'mute',
  KeyF: 'refine', KeyH: 'rescue', KeyT: 'course', KeyG: 'home', KeyN: 'newSector',
};
const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

export function createInput(canvas) {
  const held = new Set();
  let actions = new Set(), clicks = [];
  window.addEventListener('keydown', (e) => {
    if (BLOCK.has(e.code)) e.preventDefault();
    if (!e.repeat && PRESS[e.code]) actions.add(PRESS[e.code]);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    clicks.push({ x: e.clientX - r.left, y: e.clientY - r.top });
  });
  const any = (...codes) => codes.some((c) => held.has(c));
  return {
    controls: () => ({
      thrust: (any('KeyW', 'ArrowUp') ? 1 : 0) - (any('KeyS', 'ArrowDown') ? 1 : 0),
      turn: (any('KeyD', 'ArrowRight') ? 1 : 0) - (any('KeyA', 'ArrowLeft') ? 1 : 0),
      boost: any('ShiftLeft', 'ShiftRight'),
      scan: held.has('KeyE'),
    }),
    take() {
      const out = { actions, clicks };
      actions = new Set();
      clicks = [];
      return out;
    },
  };
}
