// The bootstrap: builds the renderer, textures and stage once, grows an island, wires every module
// together, and runs the fixed-step loop. It also owns the two things outside the game's rules:
// the click that takes pointer lock, and the ?shot= / &seed= staging the screenshots are taken from.
import { ISLE, STEP } from './config.js';
import { createTextures } from './textures.js';
import { createRenderer, createStage } from './stage.js';
import { createWorld } from './world.js';
import { createMesher } from './mesher.js';
import { createEffects } from './effects.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createGame } from './game.js';
import { stageShot, SHOT_NAMES } from './shots.js';

const THREE = window.THREE;
const canvas = document.getElementById('view');
const hudRoot = document.getElementById('hud');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot') ?? '';
const isShot = SHOT_NAMES.includes(shotName);
const seedArg = Number.parseInt(params.get('seed') ?? '', 10);
const chosenSeed = Number.isInteger(seedArg) ? seedArg : Math.floor(Math.random() * 900000) + 1000;

const hud = createHud(hudRoot);
const audio = createAudio();
const input = createInput(canvas);

let renderer;
try {
  renderer = createRenderer(canvas);
} catch (error) {
  hud.setVisible(false);
  hudRoot.appendChild(document.createElement('div'));
  hudRoot.lastChild.className = 'overlay';
  hudRoot.lastChild.innerHTML = '<div class="card"><h2>No WebGL</h2><p class="tag">This browser could not start a 3D canvas, so the isle cannot be drawn.</p></div>';
  throw error;
}

const textures = createTextures(renderer);
const stage = createStage(renderer, textures);
const material = new THREE.MeshLambertMaterial({ map: textures.atlas, vertexColors: true });

// One stable holder the modules and the staged scenes read; a restart swaps its contents.
const session = { world: null, mesher: null, effects: null, game: null };
let currentSeed = chosenSeed;
let frozen = isShot;
let frames = 0;

/** Grow a fresh island, point the sun at it, and hand back a game bound to it. */
function buildIsland(seed) {
  session.mesher?.dispose();
  session.effects?.clear();

  const world = createWorld(seed);
  const mesher = createMesher(stage.scene, world, material);
  const effects = createEffects(stage.scene, textures);

  // The shadow rig looks at the middle of the island, not the corner of the grid.
  const mid = new THREE.Vector3(world.sx / 2, ISLE.top - 9, world.sz / 2);
  stage.sun.target.position.copy(mid);
  stage.sun.position.copy(mid).addScaledVector(stage.sunDir, 70);
  stage.sun.target.updateMatrixWorld();

  const game = createGame({
    world,
    mesher,
    effects,
    hud,
    audio,
    input,
    stage,
    onRestart: restart,
  });

  session.world = world;
  session.mesher = mesher;
  session.effects = effects;
  session.game = game;
  return game;
}

/** R on the win or fall card: the same island again, straight into play. */
function restart() {
  const game = buildIsland(currentSeed);
  game.begin();
  input.requestLock();
}

buildIsland(currentSeed).setTitleView();

if (isShot) {
  // Staged scenes are posed once and left alone: the render loop stops stepping the simulation.
  stageShot(shotName, session, stage, hud);
  session.mesher.update();
  renderer.render(stage.scene, stage.camera);
} else {
  canvas.addEventListener('click', () => {
    const mode = session.game.mode;
    if (mode === 'title') session.game.begin();
    else if (mode === 'paused') session.game.resume();
    if (session.game.mode === 'play') input.requestLock();
  });
  document.addEventListener('pointerlockchange', () => {
    if (!input.isPlaying() && session.game.mode === 'play') session.game.pause();
  });
}

let last = performance.now() / 1000;
let accumulator = 0;

function frame() {
  const now = performance.now() / 1000;
  const dt = Math.min(0.25, Math.max(0, now - last));
  last = now;

  if (!frozen) {
    accumulator = Math.min(accumulator + dt, STEP * 8);
    while (accumulator >= STEP) {
      session.game.update(STEP, now);
      input.endFrame();
      accumulator -= STEP;
    }
    session.mesher.update();
    stage.update(dt);
  }

  renderer.render(stage.scene, stage.camera);
  frames += 1;
  if (isShot && frames === 4) window.__shotReady = true;
  window.requestAnimationFrame(frame);
}

window.requestAnimationFrame(frame);
