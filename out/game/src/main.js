// Skybreak Isle — bootstrap: wires everything and runs the fixed-step loop.
// Loads three.js globally from vendor/three.min.js (plain script tag in index.html),
// then this ES module wires config, random, world, textures, mesher, stage,
// hud, audio, input, player, game, effects, shots, and starts the loop.

import { CFG } from "./config.js";
import { world } from "./world.js";
import { initHUD, updateToasts } from "./hud.js";
import * as stage from "./stage.js";
import * as effects from "./effects.js";
import * as audio from "./audio.js";
import * as input from "./input.js";
import * as game from "./game.js";
import * as shots from "./shots.js";
import * as T from "./textures.js";
import { createPlayer as playerCreatePlayer } from "./player.js";
import * as mesherMod from "./mesher.js";

// three.js is a global `THREE` from the script tag.
const THREE = window.THREE;

// ---------- bootstrap ----------

export function main() {
  // 1. Stage (renderer + scene + camera + sky + sun + clouds).
  stage.initStage(THREE);

  // 2. Textures — build atlas from a default seed (will be rebuilt per-run).
  T.buildAtlas(CFG.GRID_W);
  T.buildCrackOverlay(CFG.GRID_H);
  T.buildGlowTexture(CFG.GRID_D);

  // 3. Mesher init (needs THREE + the real atlas texture so blocks render textured).
  const atlasCanvas = T.tileCanvas;
  const atlasTex = new THREE.CanvasTexture(atlasCanvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.flipY = false;
  atlasTex.magFilter = THREE.NearestFilter;
  atlasTex.minFilter = THREE.NearestFilter;
  atlasTex.generateMipmaps = false;
  const glowTex = T.glowCanvas ? (() => { const t = new THREE.CanvasTexture(T.glowCanvas); t.flipY = false; return t; })() : null;
  const textures = {
    atlasTex,
    glowTex,
  };
  mesherMod.initMesher(THREE, textures);
  mesherMod.setScene(stage.sceneRef());

  // 4. Effects: set scene ref so it can add meshes, then init the debris pool.
  effects.setScene(stage.sceneRef());
  effects.setHighlightMesh(THREE);
  effects.initEffects(THREE);

  // 5. Mount voxel chunk meshes into the scene (spec defect: stage never did this).
  stage.addToScene(mesherMod.allMeshes());

  // 6. HUD.
  const hud = initHUD();

  // 6. Audio (starts on first click — we ensure on canvas click).
  audio.ensureStarted();

  // 7. Input.
  const inp = input.default;
  input.setRendererElement(stage.rendererRef().domElement);
  input.setGameState("title");

  // 8. Game's camera ref.
  game.setRunCamera(stage.cameraRef());

  // 9. Wire up window global for shots.
  const g = {
    three: THREE,
    run: null,
    seed: 0,
    shot: null,
    shotReady: false,
    shotTimer: 0,
    textures,
    mesher: mesherMod,
    effects,
    audio,
    hud,
    input: inp,
    cameras: {
      getObject: () => stage.cameraRef(),
      setRunCamera: (cam) => gameMod.setRunCamera(cam),
    },
    world,
    setRunCamera: (cam) => gameMod.setRunCamera(cam),
  };
  game.setGlobals(g);
  game.setRun({ player: null, hud, audio, effects, cameras: g.cameras });
  shots.setGlobals(g);

  // 10. Parse URL for shot/seed.
  const params = new URLSearchParams(location.search);
  const shotName = params.get("shot");
  const seed = parseInt(params.get("seed") || "0", 10);

  // 11. Create the run and start.
  const run = game.createRun();
  run.player = playerCreatePlayer();
  run.hud = hud;
  run.audio = audio;
  run.effects = effects;
  run.cameras = g.cameras;
  run.shards = [];
  run.shotActive = false;
  run.state = "title";
  window.__run = run;
  window.__stage = { scene: stage.sceneRef(), renderer: stage.rendererRef(), camera: stage.cameraRef() };
  window.__mesher = mesherMod;
  window.__world = world;
  window.gameMod = game;

  if (shotName && ["start", "twist", "build", "end", "high"].includes(shotName)) {
    if (shotName === "high") {
      // High-vantage ground-truth probe: camera (8,45,60) looking at (8,20,24).
      // Build the world so the island renders, then pose the high camera.
      game.startRun(run, seed);
      game.setRun(run);
      const cam = stage.cameraRef();
      cam.position.set(8, 45, 60);
      cam.lookAt(8, 20, 24);
      run.shotActive = true;
      run.shards = [];
    } else {
    // Shots mode: pose the scene and freeze.
    game.startRun(run, seed);
    game.applyShot(run, shotName, seed);
    game.setRun(run);
    run.shotActive = true;
    run.shards = [];
    }
  } else {
    // Normal mode: title screen.
    stage.setCamera(stage.cameraRef());
    game.startRun(run, seed);
    game.setRun(run);

    // Click on canvas to start play + pointer lock.
    const canvas = stage.rendererRef().domElement;
    canvas.addEventListener("click", () => {
      if (run.state === "title" && !inp.pointerLocked()) {
        inp.setPointerLockTarget(true);
        document.body.requestPointerLock();
      }
      audio.ensureStarted();
    });
    // Esc releases pointer lock -> paused.
    document.addEventListener("pointerlockchange", () => {
      if (document.pointerLockElement !== document.body) {
        if (run.state === "play") {
          run.state = "paused";
          if (hud) hud.showPause();
        }
      } else {
        if (run.state === "paused") {
          run.state = "play";
          if (hud) hud.hidePause();
        }
      }
    });
  }

  // 12. Fixed-step loop.
  let accumulator = 0;
  let lastTime = performance.now();
  window.__gameStarted = true;
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (!run.shotActive) {
      accumulator += dt;
      while (accumulator >= CFG.STEP) {
        game.update(run, CFG.STEP, now / 1000);
        accumulator -= CFG.STEP;
      }
    } else {
      // Shots: still update effects (shard spin, debris, crack overlays) but
      // not the game simulation. We run a lightweight update.
      effects.updateDebris(CFG.STEP);
      effects.updateCrackOverlays(world, now / 1000, (x, y, z) => {});
      if (Array.isArray(run.shards)) {
        effects.updateShards(run.shards, run.player, CFG.STEP, (s) => {});
      }
      // Camera holds the pose camera while a shot is active. Orbit only for
      // title/won non-pose shots (start/end).
      if ((run.state === "title" || run.state === "won") && run.shot !== "twist" && run.shot !== "build" && run.shot !== "start" && run.shot !== "end") {
        const camObj = stage.cameraRef();
        const t = now * 0.12;
        const radius = 28;
        const height = 22 + Math.sin(t * 0.3) * 2;
        camObj.position.set(
          8 + Math.cos(t + Math.PI * 0.25) * radius,
          height,
          8 + Math.sin(t + Math.PI * 0.25) * radius
        );
        camObj.lookAt(8, CFG.ISLAND_TOP - 2, 8);
      }
    }

    // Clouds.
    stage.stepClouds(dt);

    // HUD toasts.
    updateToasts(now);

    // Render.
    stage.render();

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ---------- resize ----------

window.addEventListener("resize", () => {
  stage.onResize();
});
window.addEventListener("error", (e) => {
  try { document.body.appendChild(document.createTextNode("JS_ERROR: " + (e.message || e))); } catch(_) {}
});

// ---------- kick off ----------

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", main);
} else {
  try { main(); } catch (e) {
    document.body.appendChild(document.createTextNode("MAIN_ERROR: " + e.message));
    throw e;
  }
}
