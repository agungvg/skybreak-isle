// Skybreak Isle — input: keyboard + mouse + pointer lock.
// WASD/arrows move, mouse looks under pointer lock, Shift sprints,
// Space jumps, left click breaks, right click places, 1-6 select hotbar,
// R restarts after win/fall. Clicking the canvas starts play from title
// and takes pointer lock; losing pointer lock while playing pauses.

export function initInput() {
  const keys = Object.create(null);
  let mouseX = 0;
  let mouseY = 0;
  let pointerLocked = false;
  let pointerLockTarget = false;
  let pointerLockAsk = false;

  const onKeyDown = (e) => {
    keys[e.code] = true;
    if (e.code === "KeyR") {
      // Restart is handled by game.js via keydown hook.
      return;
    }
    if (e.code === "Digit1") selectSlot(0);
    if (e.code === "Digit2") selectSlot(1);
    if (e.code === "Digit3") selectSlot(2);
    if (e.code === "Digit4") selectSlot(3);
    if (e.code === "Digit5") selectSlot(4);
    if (e.code === "Digit6") selectSlot(5);
  };
  const onKeyUp = (e) => {
    keys[e.code] = false;
  };
  const onMouseMove = (e) => {
    if (pointerLocked) {
      mouseX += e.movementX;
      mouseY += e.movementY;
    } else {
      mouseX = e.clientX;
      mouseY = e.clientY;
    }
  };
  const onPointerLockChange = () => {
    pointerLocked = document.pointerLockElement === document.body;
    if (!pointerLocked) {
      // Losing pointer lock while playing pauses.
      pointerLockTarget = false;
    }
  };
  const onClick = (e) => {
    // If we're on the title card and the canvas is clicked, request pointer lock.
    if (!pointerLocked && e.target === rendererCanvas()) {
      // Only if game is in title state and not paused.
      if (gameState() === "title") {
        document.body.requestPointerLock();
        pointerLockAsk = true;
      }
    }
  };

  document.addEventListener("keydown", onKeyDown, { passive: true });
  document.addEventListener("keyup", onKeyUp, { passive: true });
  document.addEventListener("mousemove", onMouseMove, { passive: true });
  document.addEventListener("pointerlockchange", onPointerLockChange);
  document.addEventListener("pointerlockerror", () => {
    pointerLocked = false;
    pointerLockTarget = false;
  });
  document.addEventListener("click", onClick, { passive: true });

  return {
    keys,
    mouseX,
    mouseY,
    pointerLocked: () => pointerLocked,
    pointerLockTarget: () => pointerLockTarget,
    setPointerLockTarget: (v) => { pointerLockTarget = v; },
    consumeMouseDelta: () => {
      const dx = mouseX;
      const dy = mouseY;
      mouseX = 0;
      mouseY = 0;
      return { dx, dy };
    },
    consumeKey: (code) => {
      if (keys[code]) {
        keys[code] = false;
        return true;
      }
      return false;
    },
    isDown: (code) => !!keys[code],
    selectSlot,
    setSelectSlot: (i) => { slotIndex = i; },
    onClick: () => {
      // left click
      if (e.button === 0) return;
    },
    // Expose renderer canvas for click target.
    rendererCanvas: () => document.getElementById("view") || rendererDomElement(),
    rendererDomElement,
    gameState,
    onGameStateChanged,
  };
}

// Mutable state the input module reads from the game.
let _gameState = "title";
let _selectedSlot = 0;
let _rendererDomElement = null;

function gameState() { return _gameState; }
function rendererDomElement() { return _rendererDomElement; }

function onGameStateChanged(state) {
  _gameState = state;
  // When entering play from title, we want pointer lock; this is handled by
  // the game calling input.setPointerLockTarget(true).
}

function rendererDomElementSetter(el) {
  _rendererDomElement = el;
}

// Hotbar slot selection.
let slotIndex = 0;
function selectSlot(i) {
  slotIndex = i;
  // Signal to game/hud.
  if (onSlotChange) onSlotChange(i);
}

function onSlotChange(i) {
  // Hook set by game.
}

export function setGameState(state) {
  _gameState = state;
  if (state === "play") {
    // request pointer lock if target set
  }
}

export function setRendererElement(el) {
  _rendererDomElement = el;
}

export function selectedSlot() {
  return slotIndex;
}

// The input module returns an object; the above is the object shape.
// We restructure: initInput returns the live input state object.
const input = initInput();
export default input;
