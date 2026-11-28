// Keyboard and mouse. Tracks held keys and buttons, accumulates mouse-look deltas under pointer
// lock, and remembers one-shot key presses for the frame they happened. The game reads wishes from
// here; nothing in this file reaches into the simulation.
export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const buttons = { left: false, right: false };
  let dx = 0;
  let dy = 0;
  let slotPressed = -1;

  const isPlaying = () => document.pointerLockElement === canvas;

  function onKeyDown(event) {
    if (event.repeat) {
      held.add(event.code);
      return;
    }
    held.add(event.code);
    pressed.add(event.code);
    if (event.code === 'Space') event.preventDefault();
    if (event.code.startsWith('Digit')) {
      const n = Number(event.code.slice(5));
      if (n >= 1 && n <= 6) slotPressed = n - 1;
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onMouseMove(event) {
    if (!isPlaying()) return;
    dx += event.movementX || 0;
    dy += event.movementY || 0;
  }

  function onMouseDown(event) {
    if (event.button === 0) buttons.left = true;
    if (event.button === 2) buttons.right = true;
  }

  function onMouseUp(event) {
    if (event.button === 0) buttons.left = false;
    if (event.button === 2) buttons.right = false;
  }

  function requestLock() {
    if (isPlaying()) return;
    const result = canvas.requestPointerLock?.();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  }

  function releaseLock() {
    if (isPlaying()) document.exitPointerLock?.();
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', () => {
    held.clear();
    buttons.left = false;
    buttons.right = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    isPlaying,
    requestLock,
    releaseLock,
    /** Take the accumulated look deltas, in pixels. */
    takeLook() {
      const look = { dx, dy };
      dx = 0;
      dy = 0;
      return look;
    },
    /** Take the selected hotbar slot since the last frame, or -1. */
    takeSlot() {
      const slot = slotPressed;
      slotPressed = -1;
      return slot;
    },
    isDown(code) {
      return held.has(code);
    },
    /** One-shot press test; presses are cleared at the end of a frame by `endFrame`. */
    wasPressed(code) {
      return pressed.has(code);
    },
    buttons,
    endFrame() {
      pressed.clear();
    },
    /** Movement wish in local space: x strafes right, z walks forward. */
    move() {
      let x = 0;
      let z = 0;
      if (held.has('KeyW') || held.has('ArrowUp')) z += 1;
      if (held.has('KeyS') || held.has('ArrowDown')) z -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      const len = Math.hypot(x, z);
      return len > 0 ? { x: x / len, z: z / len } : { x: 0, z: 0 };
    },
    sprinting() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    jumping() {
      return held.has('Space');
    },
  };
}
