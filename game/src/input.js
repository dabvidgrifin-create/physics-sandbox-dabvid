// Tumbleworks input: keyboard and pointer, with no game rules in it.
// Held keys are read every frame; one-shot presses are queued and taken once
// by the loop, so a press between two frames is never lost or counted twice.
// Mouse positions arrive already converted to field coordinates.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP']); // Escape is a real press, not a pause action:
// main.js handles it (play -> levels, levels -> title, win -> levels).

export function createInput(canvas, toField) {
  let actions = 0;
  const pressed = new Set();
  const held = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false, rightClicked: false, dragDX: 0, dragDY: 0 };

  function pos(event) {
    const rect = canvas.getBoundingClientRect();
    return toField(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
  }

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (!event.repeat) {
      pressed.add(event.code);
    }
    held.add(event.code);
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => { held.clear(); mouse.down = false; });

  canvas.addEventListener('pointerdown', (event) => {
    const p = pos(event);
    mouse.x = p.x; mouse.y = p.y;
    mouse.down = true;
    if (event.button === 2) mouse.rightClicked = true;
    else mouse.clicked = true;
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = pos(event);
    mouse.dragDX = p.x - mouse.x; mouse.dragDY = p.y - mouse.y;
    mouse.x = p.x; mouse.y = p.y;
  });
  canvas.addEventListener('pointerup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    mouse,
    held(code) { return held.has(code); },
    /** The one-shot action flags since the last call. */
    takeActions() { const taken = actions; actions = 0; return taken; },
    /** The one-shot key presses since the last call. */
    takePressed() { const taken = new Set(pressed); pressed.clear(); return taken; },
    /** Consume the click flags after the frame handled them. */
    takeClicks() {
      const c = { clicked: mouse.clicked, rightClicked: mouse.rightClicked };
      mouse.clicked = false; mouse.rightClicked = false;
      return c;
    },
  };
}
