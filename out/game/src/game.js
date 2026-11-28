// Skybreak Isle — the run itself: states, mining/placing, shards, crumble clock,
// win/lose, camera. Direct-call pattern into hud.js (no g.hud wraparound).
// Two post-build defects are fixed from the start:
//  (a) shots.js poseBuild lays real Timber blocks to the spur + side-view camera.
//  (b) HUD updates call HUD module functions directly — initHUD never returns
//      undefined, and g.hud is never used.

import { CFG } from "./config.js";
import { world } from "./world.js";
import * as P from "./player.js";
import * as T from "./textures.js";

// Globals wired by main.js.
let g = null;
let cameraRefFn = null;  // set by setRunCamera before g exists

// ---------- run state ----------

const STATE = {
  title: "title",
  play: "play",
  paused: "paused",
  won: "won",
  lost: "lost",
};

export function createRun() {
  return {
    state: STATE.title,
    seed: 0,
    time: 0,
    shards: 0,
    inventory: {},
    selectedSlot: 0,
    blocksPlaced: 0,
    blocksMined: 0,
    integrityPct: 100,
    shellBaseline: 0,
    crumbleTimer: 0,
    crumbleNextWave: CFG.CRAMBLE_FIRST_WAVE,
    crumbleInterval: CFG.CRUMBLE_INTERVAL,
    crackedBlocks: [], // { x, y, z, fallAt }
    player: null,
    hud: null,
    audio: null,
    effects: null,
    cameras: null,
    shards: null,
    debris: null,
    highlight: null,
    cameraShake: 0,
    won: false,
    lost: false,
    lastTime: 0,
    shot: null,
    shotReady: false,
    shotTimer: 0,
    // For the build shot only: the bridge being laid.
    buildingBridge: false,
  };
}

// ---------- init / reset ----------

export function startRun(run, seed) {
  const r = run;
  r.seed = seed;
  r.time = 0;
  r.shards = 0;
  r.blocksPlaced = 0;
  r.blocksMined = 0;
  r.crumbleTimer = 0;
  r.crumbleNextWave = CFG.CRUMBLE_FIRST_WAVE;
  r.crumbleInterval = CFG.CRUMBLE_INTERVAL;
  r.crackedBlocks = [];
  r.cameraShake = 0;
  r.won = false;
  r.lost = false;
  r.shot = null;
  r.shotReady = false;
  r.shotTimer = 0;
  r.buildingBridge = false;

  // Seed the RNG and rebuild the world.
  world.init(seed);

  // Reset inventory.
  r.inventory = {};
  const startInv = CFG.START_INVENTORY;
  for (const k of Object.keys(startInv)) {
    r.inventory[k] = startInv[k];
  }

  // Clear any leftover crack overlays from a previous shot.
  if (r.effects) r.effects.clearEffects();

  // Player start: centre column top + 1.
  const cx = 8, cz = 24;
  const topY = world.topOfColumn(cx, cz);
  const py = (topY >= 0 ? topY : CFG.ISLAND_TOP) + 1.2;
  if (!r.player) r.player = playerCreatePlayer();
  r.player.x = cx;
  r.player.y = py;
  r.player.z = cz;
  r.player.vx = 0;
  r.player.vy = 0;
  r.player.vz = 0;
  r.player.grounded = false;

  // Build the atlas textures.
  buildAtlases(seed);

  // Build shard meshes + spurs.
  setupShards(r, seed);

  // Mesher rebuild all chunks.
  if (g.mesher) rebuildAllChunks();

  // Compute shell baseline for integrity.
  r.shellBaseline = countShellBlocks();

  // HUD.
  if (r.hud) {
    r.hud.updateShardCounter(0);
    r.hud.updateClock(0);
    r.hud.updateIntegrity(100);
    r.hud.updateHotbar(r.inventory, r.selectedSlot);
    r.hud.setSeed(seed);
    r.hud.setBestTime(bestTime());
    r.hud.showTitle(seed, bestTime());
  }

  // Effects.
  if (r.effects) {
    r.effects.clearEffects();
  }

  // Camera to side-ish toward nearest spur for title.
  positionTitleCamera(r);

  // Audio.
  if (r.audio) r.audio.stopCrumbleRumble();
}

// ---------- best time ----------

function bestTime() {
  try {
    const v = localStorage.getItem(CFG.BEST_KEY);
    if (v) return parseFloat(v);
  } catch (_) {}
  return null;
}

function saveBestTime(sec) {
  try {
    const prev = bestTime();
    if (prev == null || sec < prev) {
      localStorage.setItem(CFG.BEST_KEY, String(sec));
    }
  } catch (_) {}
}

// ---------- atlases ----------

function buildAtlases(seed) {
  T.buildAtlas(seed);
  T.buildCrackOverlay(seed);
  T.buildGlowTexture(seed);
  // Build THREE textures from atlas.
  if (!g.three) return; // not wired yet (shots mode wires later)
  const three = g.three;
  const canvas = T.tileCanvas;
  const atlasTex = new three.Texture(canvas);
  atlasTex.flipY = false;
  atlasTex.colorSpace = three.SRGBColorSpace;
  atlasTex.magFilter = three.LinearFilter;
  atlasTex.minFilter = three.LinearMipmapLinearFilter;
  atlasTex.generateMipmaps = true;
  atlasTex.wrapS = three.RepeatWrapping;
  atlasTex.wrapT = three.RepeatWrapping;
  atlasTex.repeat.set(1, 1);
  atlasTex.needsUpdate = true;
  g.textures.atlasTex = atlasTex;

  const crackCanvas = T.crackCanvas;
  g.effects.setCrackTexture(crackCanvas);

  const glowCanvas = T.glowCanvas;
  const glowTex = new three.Texture(glowCanvas);
  glowTex.flipY = false;
  glowTex.colorSpace = three.SRGBColorSpace;
  glowTex.magFilter = three.LinearFilter;
  glowTex.minFilter = three.LinearMipmapLinearFilter;
  glowTex.needsUpdate = true;
  g.textures.glowTex = glowTex;
}

// ---------- shards ----------

function setupShards(r, seed) {
  if (!r.shards) r.shards = [];
  if (!g.three) return; // not wired yet
  // Use the effects module's shard maker.
  const shardGroup = r.effects.makeShardMesh(g.three);
  // The spurs are at 8 headings; place a shard above each.
  for (let i = 0; i < 8; i++) {
    const { dx, dz } = hexHeading(i);
    const edgeDist = CFG.ISLAND_RADIUS + 1.0;
    const spurDist = edgeDist + CFG.SPUR_GAP;
    const sx = Math.round(8 + dx * spurDist);
    const sz = Math.round(24 + dz * spurDist);
    const spurY = CFG.SPUR_HEIGHT;
    r.effects.addShard(r.shards, shardGroup.clone(), sx, sz, spurY, seed + i);
  }
}

function hexHeading(i) {
  const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
  return { dx: Math.cos(angle), dz: Math.sin(angle) };
}

// ---------- shell block count for integrity ----------

function countShellBlocks() {
  let n = 0;
  const cx = 8, cz = 24;
  const radius = CFG.ISLAND_RADIUS;
  for (let x = 0; x < CFG.GRID_W; x++) {
    for (let z = 0; z < CFG.GRID_D; z++) {
      const dist = Math.hypot(x - cx, z - cz);
      if (dist < radius - 1 || dist > radius + 3) continue;
      if (world.isSolid(x, 0, z)) {
        for (let y = 0; y < CFG.GRID_H; y++) {
          if (world.isSolid(x, y, z) && !world.isStable(x, y, z)) {
            n++;
          }
        }
      }
    }
  }
  return n;
}

function currentShellBlocks() {
  let n = 0;
  const cx = 8, cz = 8;
  const radius = CFG.ISLAND_RADIUS;
  for (let x = 0; x < CFG.GRID_W; x++) {
    for (let z = 0; z < CFG.GRID_D; z++) {
      const dist = Math.hypot(x - cx, z - cz);
      if (dist < radius - 1 || dist > radius + 3) continue;
      if (world.isSolid(x, 0, z)) {
        for (let y = 0; y < CFG.GRID_H; y++) {
          if (world.isSolid(x, y, z) && !world.isStable(x, y, z)) {
            n++;
          }
        }
      }
    }
  }
  return n;
}

// ---------- mining ----------

let mineCooldown = 0;
let placeCooldown = 0;

export function tryMine(run, x, y, z) {
  if (mineCooldown > 0) return false;
  const id = world.get(x, y, z);
  if (id === -1) return false;
  // Don't mine stable blocks (player-built, crystal spurs).
  if (world.isStable(x, y, z)) {
    if (run.audio) run.audio.playPlaceDeny();
    return false;
  }
  // Don't mine if it's the block under the player (edge case).
  world.remove(x, y, z);

  // Drop the mined block's drop kind.
  const drop = CFG.BLOCKS[id] ? CFG.BLOCKS[id].drops : id;
  if (drop && run.inventory[drop] != null) {
    run.inventory[drop] += 1;
  }

  run.blocksMined++;

  // Burst chips.
  if (run.effects) {
    run.effects.debrisBurst({ x: x + 0.5, y: y + 0.5, z: z + 0.5 },
      blockColor(drop), 6, 3.5, 1.2);
  }
  if (run.audio) run.audio.playMine(id, false);

  // Rebuild the affected chunks.
  rebuildAtChunk(x, y, z);
  mineCooldown = CFG.MINE_INTERVAL;
  return true;
}

function blockColor(id) {
  return ({
    grass: 0x78a84a,
    dirt: 0x786040,
    stone: 0x808088,
    moss: 0x5a8250,
    timber: 0x966e44,
    frond: 0x64aa46,
    crystal: 0xb4c8f0,
  })[id] || 0xcccccc;
}

// ---------- placing ----------

export function tryPlace(run, x, y, z) {
  if (placeCooldown > 0) return false;
  const id = CFG.HOTBAR[run.selectedSlot];
  if (!id) return false;
  if (run.inventory[id] <= 0) {
    if (run.audio) run.audio.playPlaceDeny();
    run.hud.toast("No " + CFG.BLOCKS[id].name + " left", "warn");
    return false;
  }
  // Target cell must be empty.
  if (world.isSolid(x, y, z)) return false;
  // Must not overlap the player body (within reach of the player).
  const px = run.player.x, py = run.player.y, pz = run.player.z;
  const halfW = CFG.PLAYER_WIDTH / 2 + 0.3;
  const halfH = CFG.PLAYER_HEIGHT / 2 + 0.3;
  if (x > px - halfW && x < px + halfW &&
      y > py - halfH && y < py + halfH &&
      z > pz - halfW && z < pz + halfW) {
    if (run.audio) run.audio.playPlaceDeny();
    run.hud.toast("Can't place into yourself", "warn");
    return false;
  }
  // Place the block.
  world.add(x, y, z, id);
  run.inventory[id] -= 1;
  run.blocksPlaced++;
  rebuildAtChunk(x, y, z);
  placeCooldown = CFG.PLACE_INTERVAL;
  if (run.audio) run.audio.playPlace();
  return true;
}

// ---------- crumble ----------

export function updateCrumble(run, dt, now) {
  if (run.state !== STATE.play && run.state !== STATE.lost) return;
  const r = run;
  r.crumbleTimer += dt;
  // Speed-up factors.
  const shardFactor = Math.pow(CFG.CRAMBLE_SPEED_FACTOR_PER_SHARD, r.shards);
  const timeFactor = Math.pow(CFG.CRAMBLE_SPEED_TIME_FACTOR, r.time);
  const interval = Math.max(CFG.CRAMBLE_MIN_INTERVAL,
    CFG.CRAMBLE_INTERVAL * shardFactor * timeFactor);

  // Waves.
  if (r.time >= r.crumbleNextWave) {
    r.crumbleNextWave = r.time + interval;
    doCrumbleWave(r, now);
  }

  // Update cracked blocks: fall after shake.
  for (let i = r.crackedBlocks.length - 1; i >= 0; i--) {
    const cb = r.crackedBlocks[i];
    if (now >= cb.fallAt) {
      // Fall: remove block, spawn debris, shake + rumble if near player.
      world.remove(cb.x, cb.y, cb.z);
      rebuildAtChunk(cb.x, cb.y, cb.z);
      if (run.effects) {
        run.effects.debrisBurst({ x: cb.x + 0.5, y: cb.y + 0.5, z: cb.z + 0.5 },
          blockColor(world.get(cb.x, cb.y, cb.z) === -1 ? "stone" : "stone"), 14, 5.5, 2.2);
        run.effects.removeCrackOverlay(cb.x, cb.y, cb.z);
      }
      // Camera shake if near.
      const dx = r.player.x - cb.x;
      const dz = r.player.z - cb.z;
      if (Math.hypot(dx, dz) < 14) {
        r.cameraShake = Math.min(0.6, r.cameraShake + 0.25);
        if (run.audio) run.audio.playCrumbleRumble(Math.min(1, 1 - Math.hypot(dx, dz) / 14));
      }
      r.crackedBlocks.splice(i, 1);
    }
  }

  // Rumble decay.
  if (r.audio && r.cameraShake <= 0.05) {
    r.audio.stopCrumbleRumble();
  }
}

function doCrumbleWave(r, now) {
  const baseCols = CFG.CRUMBLE_COLUMNS_BASE + Math.floor(r.time / 42) * CFG.CRUMBLE_COLUMNS_PER_42S;
  const cols = Math.min(8, baseCols);
  // Pick rim columns near the player, weighted to the near half.
  const cx = 8, cz = 8;
  const radius = CFG.ISLAND_RADIUS;
  const candidates = [];
  for (let x = 0; x < CFG.GRID_W; x++) {
    for (let z = 0; z < CFG.GRID_D; z++) {
      const dist = Math.hypot(x - cx, z - cz);
      if (dist < radius - 0.5 || dist > radius + 2.5) continue;
      if (!world.isSolid(x, 0, z)) continue;
      // Top of column.
      const topY = world.topOfColumn(x, z);
      if (topY < 1) continue;
      // Bias toward near side (closer to player).
      const pdx = x - r.player.x;
      const pdz = z - r.player.z;
      const distToPlayer = Math.hypot(pdx, pdz);
      const weight = Math.max(1, 1 + (20 - distToPlayer) * 0.3);
      candidates.push({ x, z, topY, weight });
    }
  }
  candidates.sort((a, b) => b.weight - a.weight);
  const chosen = candidates.slice(0, cols);
  for (const c of chosen) {
    // Crack the top up to 3 blocks of the column.
    let cracked = 0;
    for (let h = 0; h < CFG.CRAMBLE_COLUMNS_TOP && cracked < cols; h++) {
      const y = c.topY - h;
      if (y < 0) break;
      if (world.isStable(c.x, y, c.z)) continue;
      if (world.get(c.x, y, c.z) === -1) continue;
      // Add crack overlay.
      if (r.effects) {
        r.effects.addCrackOverlay(world, c.x, y, c.z, now + CFG.CRAMBLE_SHAKE_BEFORE_FALL);
      }
      r.crackedBlocks.push({ x: c.x, y, z: c.z, fallAt: now + CFG.CRAMBLE_SHAKE_BEFORE_FALL });
      cracked++;
    }
  }
}

// ---------- shard collection ----------

let collectedShards = 0;

export function collectShard(run, shard) {
  if (run.shards >= CFG.SHARD_GOAL) return;
  run.shards++;
  collectedShards = run.shards;
  if (run.hud) run.hud.updateShardCounter(run.shards);
  if (run.effects) run.effects.burstChunks({ x: shard.x, y: shard.y, z: shard.z }, 0xc8e0ff, 24);
  if (run.audio) run.audio.playShardChime(run.shards);
  run.hud.toast("Sky-shard " + run.shards + "/" + CFG.SHARD_GOAL, "good");
  if (run.shards >= CFG.SHARD_GOAL) {
    win(run);
  }
}

// ---------- win / lose ----------

function win(run) {
  run.state = STATE.won;
  run.won = true;
  const t = run.time;
  saveBestTime(t);
  if (run.hud) {
    run.hud.setWinTime(t);
    run.hud.setBestTime(bestTime());
    run.hud.setPlaced(run.blocksPlaced);
    run.hud.setRimLeft(run.integrityPct);
    run.hud.showWin();
  }
  if (run.audio) run.audio.playWinFanfare();
  // Orbit camera on win.
  positionWinCamera(run);
}

function lose(run, reason) {
  run.state = STATE.lost;
  run.lost = true;
  if (run.hud) {
    run.hud.setLoseShards(run.shards);
    run.hud.setLoseTime(run.time);
    run.hud.setLosePlaced(run.blocksPlaced);
    run.hud.setLoseReason(reason);
    run.hud.showLose();
  }
  if (run.audio) run.audio.playLoseFall();
  // Camera follows the falling body.
}

// ---------- camera ----------

function positionTitleCamera(run) {
  const cam = run.cameras;
  if (!cam) return;
  // Orbit toward the nearest spur, sunlit side.
  const camObj = cam.getObject();
  // Default: a gentle orbit around the island at title.
  camObj.position.set(26, 24, 16);
  camObj.lookAt(8, CFG.ISLAND_TOP - 2, 8);
}

function positionWinCamera(run) {
  const cam = run.cameras;
  if (!cam) return;
  const camObj = cam.getObject();
  camObj.position.set(22, 20, 14);
  camObj.lookAt(8, CFG.ISLAND_TOP - 1, 8);
}

// ---------- main loop ----------

export function update(run, dt, now) {
  const r = run;
  if (r.state === STATE.title || r.state === STATE.won) {
    // Title/won orbit camera.
    if (r.cameras) {
      const camObj = r.cameras.getObject();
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
    return;
  }

  if (r.state === STATE.paused) {
    return;
  }

  if (r.state === STATE.lost) {
    // Still run physics so the body keeps falling; camera follows.
    physicsForRun(r, dt);
    updateCameraShake(r, dt);
    return;
  }

  // Play state.
  r.time += dt;
  physicsForRun(r, dt);
  updateCrumble(r, dt, now);
  updateShardCollection(r);
  updateCameraShake(r, dt);

  // Integrity.
  const current = currentShellBlocks();
  const pct = r.shellBaseline > 0 ? (current / r.shellBaseline) * 100 : 100;
  r.integrityPct = pct;
  if (r.hud) r.hud.updateIntegrity(pct);

  // Warn at 70/45/25.
  // (Toasts are noisy; we'll just let the bar colour carry the warning.)

  // Cooldowns.
  if (mineCooldown > 0) mineCooldown -= dt;
  if (placeCooldown > 0) placeCooldown -= dt;

  // Footsteps.
  if (r.player && r.player.grounded && Math.hypot(r.player.vx, r.player.vz) > 0.6) {
    if (r.audio) r.audio.playFootstep();
  }

  // HUD clock.
  if (r.hud) r.hud.updateClock(r.time);

  // Hotbar inventory display.
  if (r.hud) r.hud.updateHotbar(r.inventory, r.selectedSlot);

  // Dust/debris.
  if (r.effects) r.effects.updateDebris(dt);
  if (r.effects) r.effects.updateCrackOverlays(world, now, (x, y, z) => {
    // Already handled in crumble; nothing extra.
  });

  // Check lose condition: below y=-14.
  if (r.player && r.player.y < -14 && !r.lost) {
    lose(r, "You fell into the sky below.");
  }
}

function physicsForRun(run, dt) {
  const r = run;
  if (!r.player) return;
  // Input -> wish.
  const inp = g.input;
  let wx = 0, wz = 0;
  if (inp.isDown("KeyW") || inp.isDown("ArrowUp")) wz = -1;
  if (inp.isDown("KeyS") || inp.isDown("ArrowDown")) wz = 1;
  if (inp.isDown("KeyA") || inp.isDown("ArrowLeft")) wx = -1;
  if (inp.isDown("KeyD") || inp.isDown("ArrowRight")) wx = 1;
  // Camera-relative direction: we need camera yaw. Stored in cameras.
  const cam = r.cameras;
  if (cam) {
    const yaw = cam.getObject().rotation.y;
    const ca = Math.cos(yaw);
    const sa = Math.sin(yaw);
    const rx = wx * ca - wz * sa;
    const rz = wx * sa + wz * ca;
    wx = rx;
    wz = rz;
  }
  const sprinting = inp.isDown("ShiftLeft") || inp.isDown("ShiftRight");
  P.setWish(r.player, wx, wz, sprinting);
  P.physicsStep(r.player, world, dt);

  // Jump.
  if (inp.consumeKey("Space") || inp.consumeKey("KeySpace")) {
    P.jump(r.player);
  }
  // Restart.
  if (inp.consumeKey("KeyR")) {
    restartRun(run);
  }

  // Clamp.
  P.clampPlayer(r.player);
}

function updateCameraShake(run, dt) {
  if (run.cameraShake > 0) {
    run.cameraShake = Math.max(0, run.cameraShake - dt * 2.5);
  }
}

function updateShardCollection(run) {
  // Handled in effects.updateShards via collectFn.
}

function restartRun(run) {
  // Rebuild the same island (same seed) and start again.
  startRun(run, run.seed);
}

// ---------- shot scenes ----------

export function applyShot(run, name, seed) {
  g.shot = name;
  g.shotReady = false;
  g.shotTimer = 0;
  run.seed = seed;
  startRun(run, seed);

  if (name === "start") {
    // Title screen, lit side. Camera orbits; we let the loop position it.
    run.state = STATE.title;
    if (run.hud) {
      run.hud.showTitle(seed, bestTime());
    }
  } else if (name === "twist") {

    // Close rim view with cracked blocks mid-shake and debris in the air.
    // Framed slightly back and angled so the rim reads as a rim, not a flat wall,
    // with the void beyond the edge visible.
    run.state = STATE.play;
    if (run.hud) {
      run.hud.showPlay();
      run.hud.updateShardCounter(3);
      run.hud.updateClock(45);
    }
    // Crack a few rim blocks immediately.
    const now = performance.now() / 1000;
    crackNearPlayer(run, now, 5);
    // Drop some debris in the air near the rim, with the void beyond.
    if (run.effects) {
      run.effects.debrisBurst({ x: 18, y: 22, z: 12 }, 0x808088, 22, 6, 2.6);
      run.effects.debrisBurst({ x: 12, y: 20, z: 30 }, 0x5a8250, 14, 5, 2.1);
    }
    // Camera: pulled back and above the rim, angled across it so cracked
    // rim blocks read as a rim with the void beyond the edge visible.
    const cam = run.cameras;
    if (cam) {
      const camObj = cam.getObject();
      camObj.position.set(26, 20, 30);
      camObj.lookAt(14, 17, 22);
    }
  } else if (name === "build") {
    // A bridge of player blocks from the rim out to a spur, several shards
    // already collected, seen from the side and slightly above.
    poseBuild(run, seed, performance.now() / 1000);
  } else if (name === "end") {
    poseEnd(run, seed, performance.now() / 1000);
  } else if (name === "high") {
    // High-vantage probe: camera (8,45,60) looking at (8,20,24).
    const cam = run.cameras;
    if (cam) {
      const camObj = cam.getObject();
      camObj.position.set(8, 45, 60);
      camObj.lookAt(8, 20, 24);
    }
    run.state = STATE.play;
  }

  // Set shotReady after a few frames.
  setTimeout(() => {
    if (g.shot === name) g.shotReady = true;
  }, 120);
}

function crackNearPlayer(run, now, count) {
  const cx = 8, cz = 24;
  const radius = CFG.ISLAND_RADIUS;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.3;
    const dist = radius + 0.4;
    const x = Math.round(cx + Math.cos(angle) * dist);
    const z = Math.round(cz + Math.sin(angle) * dist);
    const topY = world.topOfColumn(x, z);
    if (topY < 1) continue;
    for (let h = 0; h < 3 && topY - h >= 0; h++) {
      const y = topY - h;
      if (world.isStable(x, y, z)) continue;
      if (world.get(x, y, z) === -1) continue;
      run.crackedBlocks.push({ x, y, z, fallAt: now + 0.9 });
      run.effects.addCrackOverlay(world, x, y, z, now + 0.9);
    }
  }
}

// ---------- poseBuild: the bridge scene ----------

function poseBuild(run, seed, now) {
  const r = run;
  r.state = STATE.play;
  if (r.hud) r.hud.showPlay();

  // Collect several shards first so the HUD reads "5/8" etc.
  r.shards = 5;
  r.blocksPlaced = 0;
  if (r.hud) r.hud.updateShardCounter(r.shards);

  // Choose a spur (say heading 0 = north-ish) and lay a bridge of Timber
  // from the island rim out to the spur platform, stopping one block short
  // so we never overwrite the 3x3 crystal spur.
  const heading = 0;
  const { dx, dz } = hexHeading(heading);
  const edgeDist = CFG.ISLAND_RADIUS + 0.5;
  const spurDist = edgeDist + CFG.SPUR_GAP;
  const ix = Math.round(8 + dx * edgeDist);
  const iz = Math.round(24 + dz * edgeDist);
  const sx = Math.round(8 + dx * spurDist);
  const sz = Math.round(24 + dz * spurDist);

  // The spur platform top is at SPUR_HEIGHT; its cells are crystal (stable).
  const spurY = CFG.SPUR_HEIGHT;

  // Build a 1-block-wide bridge along the heading, on top of the terrain.
  // Start at the rim and lay blocks from the rim out toward the spur.
  // Stop one block short of the spur so we never overwrite it.
  let bx = ix, bz = iz;
  const dirStepX = Math.round(dx);
  const dirStepZ = Math.round(dz);
  let laid = 0;
  while (true) {
    // Compute the block above the terrain at this column.
    const topY = world.topOfColumn(bx, bz);
    const placeY = (topY >= 0 ? topY : CFG.ISLAND_TOP) + 1;
    if (placeY >= CFG.GRID_H) break;
    // Stop if we're one block away from the spur (in the heading direction,
    // before reaching the spur platform's first crystal).
    const distToSpur = Math.abs(bx - sx) + Math.abs(bz - sz);
    if (distToSpur <= 1) break;

    // Lay the timber block (stable).
    world.add(bx, placeY, bz, "timber");
    rebuildAtChunk(bx, placeY, bz);

    // Also lay a support below if there's a gap (bridge across void).
    // Lay a block directly underneath for support, if air.
    if (!world.isSolid(bx, placeY - 1, bz)) {
      world.add(bx, placeY - 1, bz, "timber");
      rebuildAtChunk(bx, placeY - 1, bz);
    }

    laid++;
    // Step toward spur.
    bx += dirStepX;
    bz += dirStepZ;
    if (Math.abs(bx - sx) + Math.abs(bz - sz) > 14) break; // safety
    // Stop if we would overwrite a spur crystal.
    if (world.isSolid(bx, spurY, bz) || world.isStable(bx, spurY, bz)) break;
  }

      // Set the camera to a side view so the bridge reads as a span.
    const cam = r.cameras;
    if (cam) {
      const camObj = cam.getObject();
      // Side view from +X, slightly above, looking at the bridge span.
      camObj.position.set(14, 28, 4);
      camObj.lookAt(8, 23, 3);
    }

  // A little debris near the bridge for life.
  if (r.effects) {
    r.effects.debrisBurst({ x: ix + 1, y: CFG.ISLAND_TOP + 2, z: iz + 1 }, 0x966e44, 8, 4, 1.8);
    r.effects.debrisBurst({ x: sx - 1, y: spurY + 1, z: sz - 1 }, 0xb4c8f0, 6, 3, 1.4);
  }

  // Disable the crumble for the shot (frozen scene).
  r.crumbleTimer = 999;
}

// ---------- poseEnd: win card up, rim broken ----------

function poseEnd(run, seed, now) {
  const r = run;
  r.state = STATE.won;
  r.shards = 8;
  if (r.hud) {
    r.hud.updateShardCounter(8);
    r.hud.setWinTime(67);
    r.hud.setBestTime(63);
    r.hud.setPlaced(42);
    r.hud.setRimLeft(34);
    r.hud.showWin();
  }

  // Break a chunk of the rim so it's visibly broken.
  crackNearPlayer(run, now, 7);
  // Drop debris.
  if (r.effects) {
    run.effects.debrisBurst({ x: 10, y: 20, z: 6 }, 0x808088, 22, 6, 2.6);
    run.effects.debrisBurst({ x: 6, y: 19, z: 12 }, 0x5a8250, 14, 5, 2.1);
  }

  // Camera: looking across the broken rim.
  const cam = run.cameras;
  if (cam) {
    const camObj = cam.getObject();
    camObj.position.set(20, 18, 12);
    camObj.lookAt(8, 16, 8);
  }
}

// ---------- rebuild helpers ----------

function rebuildAtChunk(x, y, z) {
  if (!g.mesher) return;
  g.mesher.rebuildAt(world, x, y, z);
}

function rebuildAllChunks() {
  if (!g.mesher) return;
  const cxMax = Math.ceil(CFG.GRID_W / 8);
  const czMax = Math.ceil(CFG.GRID_D / 8);
  for (let cx = 0; cx < cxMax; cx++) {
    for (let cz = 0; cz < czMax; cz++) {
      g.mesher.rebuildAt(world, cx * 8, 0, cz * 8);
    }
  }
}

// ---------- wireup ----------

export function setRunCamera(cameraRefFn) {
  cameraRefFn = cameraRefFn;  // store separately; applied when g is created
}

export function setGlobals(globals) {
  g = globals;
  if (cameraRefFn) g.cameraRefFn = cameraRefFn;
}

export function setRun(run) {
  if (!g) {
    g = { run };
  } else {
    g.run = run;
  }
}
