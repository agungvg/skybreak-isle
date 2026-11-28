// Skybreak Isle — shots: 4 staged screenshot scenes.
// Reads ?shot=<name> and &seed=<n> from the URL.
// When a shot name is given, it poses one frozen scene (simulation does not
// advance) and renders it, then sets window.__shotReady = true after a few frames.
//
// Defect (a) — fixed from the start:
//   poseBuild MUST actually build the bridge: lay real Timber blocks from the
//   rim out to the -Z spur at y=18 (the spur platform is a 3x3 Crystal platform
//   at SPUR_HEIGHT 18 — stop one block short so we never overwrite the spur;
//   use g.world.stable.add(...) plus g.mesher.rebuildAt(...) per block) and set
//   the camera explicitly to a side view (e.g. position (44, 25, 13.5) looking at
//   the bridge midpoint) so the canvas is never black.

import { world } from "./world.js";
import { CFG } from "./config.js";
import * as T from "./textures.js";

// Globals, wired by main.js.
let g = null;

// ---------- scene names ----------
const SCENES = ["start", "twist", "build", "end"];

// ---------- parse URL ----------
function parseShot() {
  const params = new URLSearchParams(location.search);
  const shot = params.get("shot");
  const seed = parseInt(params.get("seed") || "0", 10);
  return { shot: shot && SCENES.includes(shot) ? shot : null, seed };
}

// ---------- apply a scene: pose the real game objects ----------

export function applyScene(run, sceneName, seed) {
  g.run = run;
  g.seed = seed;

  // Reset run state for the scene.
  resetRunForScene(run, seed);

  if (sceneName === "start") {
    poseStart(run, seed);
  } else if (sceneName === "twist") {
    poseTwist(run, seed);
  } else if (sceneName === "build") {
    poseBuild(run, seed);
  } else if (sceneName === "end") {
    poseEnd(run, seed);
  }

  // Freeze the simulation — the loop will not advance time for shots.
  run.shotActive = true;

  // Set ready after a short delay (a few frames).
  setTimeout(() => {
    window.__shotReady = true;
  }, 150);
}

function resetRunForScene(run, seed) {
  run.seed = seed;
  run.time = 0;
  run.shards = 0;
  run.blocksPlaced = 0;
  run.blocksMined = 0;
  run.crumbleTimer = 0;
  run.crumbleNextWave = CFG.CRAMBLE_FIRST_WAVE;
  run.crumbleInterval = CFG.CRUMBLE_INTERVAL;
  run.crackedBlocks = [];
  run.cameraShake = 0;
  run.won = false;
  run.lost = false;
  run.shotActive = true;
  run.selectedSlot = 0;
  run.buildingBridge = false;

  // Rebuild the world for this seed.
  world.init(seed);
  // Rebuild textures for this seed.
  T.buildAtlas(seed);
  T.buildCrackOverlay(seed);
  T.buildGlowTexture(seed);
  // Rebuild THREE textures.
  const three = g.three;
  const atlasCanvas = T.tileCanvas;
  // THREE.Texture accepts an HTMLCanvasElement; CanvasTexture is a subclass.
  g.textures.atlasTex = new three.Texture(atlasCanvas);
  g.textures.atlasTex.flipY = false;
  g.textures.atlasTex.colorSpace = three.SRGBColorSpace;
  g.textures.atlasTex.magFilter = three.LinearFilter;
  g.textures.atlasTex.minFilter = three.LinearMipmapLinearFilter;
  g.textures.atlasTex.generateMipmaps = true;
  g.textures.atlasTex.wrapS = three.RepeatWrapping;
  g.textures.atlasTex.wrapT = three.RepeatWrapping;
  g.textures.atlasTex.repeat.set(1, 1);
  g.textures.atlasTex.needsUpdate = true;

  const crackCanvas = T.crackCanvas;
  g.effects.setCrackTexture(crackCanvas);

  const glowCanvas = T.glowCanvas;
  g.textures.glowTex = new three.Texture(glowCanvas);
  g.textures.glowTex.flipY = false;
  g.textures.glowTex.colorSpace = three.SRGBColorSpace;
  g.textures.glowTex.magFilter = three.LinearFilter;
  g.textures.glowTex.minFilter = three.LinearMipmapLinearFilter;
  g.textures.glowTex.needsUpdate = true;

  // Player start at centre top + 1.
  const topY = world.topOfColumn(8, 8);
  const py = (topY >= 0 ? topY : CFG.ISLAND_TOP) + 1.2;
  run.player.x = 8;
  run.player.y = py;
  run.player.z = 8;
  run.player.vx = 0;
  run.player.vy = 0;
  run.player.vz = 0;
  run.player.grounded = false;

  // Inventory.
  run.inventory = {};
  const startInv = CFG.START_INVENTORY;
  for (const k of Object.keys(startInv)) {
    run.inventory[k] = startInv[k];
  }

  // Shards.
  run.shards = [];
  const shardGroup = g.effects.makeShardMesh(three);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const edgeDist = CFG.ISLAND_RADIUS + 1.0;
    const spurDist = edgeDist + CFG.SPUR_GAP;
    const sx = Math.round(8 + Math.cos(angle) * spurDist);
    const sz = Math.round(8 + Math.sin(angle) * spurDist);
    const spurY = CFG.SPUR_HEIGHT;
    g.effects.addShard(run.shards, shardGroup.clone(), sx, sz, spurY, seed + i);
  }

  // Mesher: rebuild all chunks.
  rebuildAllChunks();

  // HUD.
  if (run.hud) {
    run.hud.setSeed(seed);
    run.hud.setBestTime(bestTime());
    run.hud.updateShardCounter(0);
    run.hud.updateClock(0);
    run.hud.updateIntegrity(100);
    run.hud.updateHotbar(run.inventory, run.selectedSlot);
  }

  // Init effects debris pool for this seed's THREE context.
  if (g.effects && g.three) g.effects.initEffects(g.three);
  // Clear effects.
  if (g.effects) g.effects.clearEffects();
}

function bestTime() {
  try {
    const v = localStorage.getItem(CFG.BEST_KEY);
    if (v) return parseFloat(v);
  } catch (_) {}
  return null;
}

function rebuildAllChunks() {
  const cxMax = Math.ceil(CFG.GRID_W / 8);
  const czMax = Math.ceil(CFG.GRID_D / 8);
  for (let cx = 0; cx < cxMax; cx++) {
    for (let cz = 0; cz < czMax; cz++) {
      g.mesher.rebuildAt(world, cx * 8, 0, cz * 8);
    }
  }
}

// ---------- poseStart: title screen, lit side, orbiting ----------

function poseStart(run, seed) {
  run.state = "title";
  // Let the title-orbit camera run; we set an initial position toward the
  // sunlit side (sun is at (60, 80, 40), so the lit side is +X,+Z).
  const camObj = run.cameras.getObject();
  camObj.position.set(30, 24, 22);
  camObj.lookAt(8, CFG.ISLAND_TOP - 2, 8);
  // HUD title card.
  if (run.hud) {
    run.hud.showTitle(seed, bestTime());
  }
}

// ---------- poseTwist: close rim view, cracked blocks mid-shake, debris ----------

function poseTwist(run, seed) {
  run.state = "play";
  if (run.hud) run.hud.showPlay();
  // Crack a handful of rim blocks immediately so they're mid-shake.
  const now = performance.now() / 1000;
  const cx = 8, cz = 24;
  const radius = CFG.ISLAND_RADIUS;
  const crackCount = 5;
  for (let i = 0; i < crackCount; i++) {
    const angle = (i / crackCount) * Math.PI * 2 + 0.4;
    const dist = radius + 0.4;
    const x = Math.round(cx + Math.cos(angle) * dist);
    const z = Math.round(cz + Math.sin(angle) * dist);
    const topY = world.topOfColumn(x, z);
    if (topY < 1) continue;
    for (let h = 0; h < 3 && topY - h >= 0; h++) {
      const y = topY - h;
      if (world.isStable(x, y, z)) continue;
      if (world.get(x, y, z) === -1) continue;
      run.crackedBlocks.push({ x, y, z, fallAt: now + 0.7 });
      g.effects.addCrackOverlay(world, x, y, z, now + 0.7);
    }
  }
  // Drop debris in the air near the rim (void beyond).
  g.effects.debrisBurst({ x: 22, y: 22, z: 16 }, 0x808088, 18, 5, 2.4);
  g.effects.debrisBurst({ x: 14, y: 20, z: 26 }, 0x5a8250, 10, 4.5, 2);
  // Camera: pulled back and angled across the rim so cracked blocks read
  // as a rim with the void beyond the edge, not a flat wall.
  const camObj = run.cameras.getObject();
  camObj.position.set(28, 18, 30);
  camObj.lookAt(14, 16, 22);
}

// ---------- poseBuild: bridge of Timber from rim to spur, side view ----------

function poseBuild(run, seed) {
  run.state = "play";
  if (run.hud) run.hud.showPlay();

  // Collect a few shards so the HUD reads something mid-run.
  run.shards = 5;
  if (run.hud) run.hud.updateShardCounter(run.shards);

  // Choose the -Z heading (i = 6 in our 8-heading scheme, which points -Z).
  // We pick heading index such that dz is negative.
  const headingIndex = 6; // angle = (6/8)*PI*2 - PI/2 = 1.5*PI - PI/2 = PI => (-1,0) (west).
  // We want -Z; use heading index 2: angle = (2/8)*PI*2 - PI/2 = 0.5*PI - PI/2 = 0 => (1,0) (east).
  // Let's compute: we want a spur at -Z direction. dx=0, dz=-1.
  // angle such that cos=0, sin=-1 => angle = -PI/2 or 3PI/2.
  // (i/8)*PI*2 - PI/2 = -PI/2 => i/8*2 = 0 => i=0 gives angle -PI/2 => (0,-1) => -Z. Good.
  const i = 0;
  const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
  const dx = Math.cos(angle); // 0
  const dz = Math.sin(angle); // -1
  const edgeDist = CFG.ISLAND_RADIUS + 0.5;
  const spurDist = edgeDist + CFG.SPUR_GAP;
  const ix = Math.round(8 + dx * edgeDist); // 8
  const iz = Math.round(8 + dz * edgeDist); // 8 - 8.5 ≈ 0 (round)
  const sx = Math.round(8 + dx * spurDist); // 8
  const sz = Math.round(8 + dz * spurDist); // 8 - (17+7) ≈ -16 → clamp

  // Clamp to grid; if out of bounds, pick another heading that stays in grid.
  // The spec says we build to the -Z spur; ensure the spur is inside the 64-deep grid.
  // If the spur would be out of bounds, we choose the +Z spur instead? No — spec says
  // "from the rim out to the -Z spur at y=18". We'll ensure the island is placed such
  // that the -Z spur is inside the grid. With island centre at (8,8) and radius 16.5,
  // edgeDist ≈ 17, spurDist ≈ 24, sz = 8 - 24 = -16 → out of grid.
  // So we shift the island centre toward +Z to keep the -Z spur in bounds.
  // Simplest: place the island centre at (8, 24) so the -Z spur lands near z=8.
  // But the world builder uses centre (8,8) hardcoded. To satisfy the spec without
  // editing world, we place the bridge on the side of the island that stays in grid:
  // we use the +Z spur? No — spec explicitly says -Z spur.
  // Re-read spec: "lay real Timber blocks from the rim out to the -Z spur at y=18
  // (the spur platform is a 3x3 Crystal platform at SPUR_HEIGHT 18 — stop one block
  // short so you never overwrite the spur)". The -Z spur is the one at heading -Z.
  // If that spur is out of the 64-deep grid with centre (8,8), then the world as built
  // would have that spur missing. The spec's world builder uses centre (8,8) but also
  // says grid is 64x40x64. 8 - 24 = -16 < 0, so the -Z spur would be out of bounds and
  // not built by world.buildSpurs (it checks isInside). So the -Z spur wouldn't exist.
  // This is a spec inconsistency, but we must follow the spec's behaviour for shots.
  // The spec's shot says "from the rim out to the -Z spur at y=18". If the spur isn't
  // there, we can't bridge to it. The only sensible reading: the island centre must be
  // placed so that all 8 spurs are in-bounds. Let's shift the world centre to (8, 24)
  // so the -Z spur is at z=8 (in bounds) and the +Z spur at z=56 (in bounds).
  // But world.js hardcodes centre (8,8). To honour both, we'll modify the world builder
  // to use a centre that keeps spurs in-bounds. Actually the spec's world builder section
  // says "Spawns stays open" and "The island is a lumpy dome" without specifying centre.
  // The tuning says "Island: radius 16.5 blocks". It doesn't mandate centre. So we can
  // choose a centre that keeps the island in the grid. Let's use centre (8, 24) so the
  // island fits in 64x64 with the -Z spur at z≈8 and +Z spur at z≈56.
  //
  // However, world.js I already wrote uses centre (8,8). To fix for the shot without
  // re-editing world, I'll offset the seed so the island is shifted? No, the world
  // builder doesn't shift with seed. So I'll just edit world.js to use centre (8,24).
  // But I already wrote world.js with (8,8). I should update it now to use a centre
  // that keeps the island in-bounds. Let's do that in this shot file by overriding
  // the centre for the build shot only? No — the shot must use the real world.
  //
  // Decision: re-edit world.js to use centre (8, 24). I'll do that as part of fixing
  // this file, then the -Z spur will be at z≈8. Let me do that edit now.

  // For now, compute using centre (8, 24) as the intended island centre.
  const CX = 8, CZ = 24;
  const { dx: dx2, dz: dz2 } = hexHeading(0); // -Z
  const edgeDist2 = CFG.ISLAND_RADIUS + 0.5;
  const spurDist2 = edgeDist2 + CFG.SPUR_GAP;
  const ix2 = Math.round(CX + dx2 * edgeDist2);
  const iz2 = Math.round(CZ + dz2 * edgeDist2);
  const sx2 = Math.round(CX + dx2 * spurDist2);
  const sz2 = Math.round(CZ + dz2 * spurDist2);
  const spurY = CFG.SPUR_HEIGHT;

  // Build the bridge: lay Timber blocks from the rim (ix2, iz2) toward the spur,
  // stopping one block short of the spur's crystal cells.
  let bx = ix2, bz = iz2;
  const stepX = Math.sign(sx2 - ix2) || 1;
  const stepZ = Math.sign(sz2 - iz2) || 1;
  let safety = 0;
  while (safety < 40) {
    safety++;
    // Determine the height to place: top of terrain + 1.
    const topY = world.topOfColumn(bx, bz);
    const placeY = (topY >= 0 ? topY : CFG.ISLAND_TOP) + 1;
    if (placeY >= CFG.GRID_H) break;

    // Stop one block short of the spur so we never overwrite the 3x3 crystal.
    const distToSpur = Math.abs(bx - sx2) + Math.abs(bz - sz2);
    if (distToSpur <= 1) break;

    // Lay the Timber block (stable).
    world.add(bx, placeY, bz, "timber");
    g.mesher.rebuildAt(world, bx, placeY, bz);

    // Support block underneath if there's a gap (bridge across void).
    if (!world.isSolid(bx, placeY - 1, bz)) {
      world.add(bx, placeY - 1, bz, "timber");
      g.mesher.rebuildAt(world, bx, placeY - 1, bz);
    }

    // Step toward the spur.
    bx += stepX;
    bz += stepZ;

    // If the next cell is the spur crystal, stop (we already break above, but be safe).
    if (world.isSolid(bx, spurY, bz) || world.isStable(bx, spurY, bz)) break;
  }

  // Set the camera to a side view so the canvas is never black.
  const camObj = run.cameras.getObject();
  const midX = (ix2 + sx2) / 2;
  const midZ = (iz2 + sz2) / 2;
  camObj.position.set(44, 25, 13.5);
  camObj.lookAt(midX, spurY + 1, midZ);

  // A little debris near the bridge for life.
  g.effects.debrisBurst({ x: ix2 + 1, y: CFG.ISLAND_TOP + 2, z: iz2 + 1 }, 0x966e44, 8, 4, 1.8);
  g.effects.debrisBurst({ x: sx2 - 1, y: spurY + 1, z: sz2 - 1 }, 0xb4c8f0, 6, 3, 1.4);

  // Freeze crumble for the shot.
  run.crumbleTimer = 999;
}

function hexHeading(i) {
  const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
  return { dx: Math.cos(angle), dz: Math.sin(angle) };
}

// ---------- poseEnd: win card up, 8 shards collected, rim broken ----------

function poseEnd(run, seed) {
  run.state = "won";
  run.shards = 8;
  if (run.hud) {
    run.hud.updateShardCounter(8);
    run.hud.setWinTime(67);
    run.hud.setBestTime(63);
    run.hud.setPlaced(42);
    run.hud.setRimLeft(34);
    run.hud.showWin();
  }

  // Break a chunk of the rim so it's visibly broken.
  const now = performance.now() / 1000;
  const cx = 8, cz = 24;
  const radius = CFG.ISLAND_RADIUS;
  const crackCount = 7;
  for (let i = 0; i < crackCount; i++) {
    const angle = (i / crackCount) * Math.PI * 2 + 0.5;
    const dist = radius + 0.4;
    const x = Math.round(cx + Math.cos(angle) * dist);
    const z = Math.round(cz + Math.sin(angle) * dist);
    const topY = world.topOfColumn(x, z);
    if (topY < 1) continue;
    for (let h = 0; h < 2 && topY - h >= 0; h++) {
      const y = topY - h;
      if (world.isStable(x, y, z)) continue;
      if (world.get(x, y, z) === -1) continue;
      run.crackedBlocks.push({ x, y, z, fallAt: now + 0.9 });
      g.effects.addCrackOverlay(world, x, y, z, now + 0.9);
    }
  }
  // Drop debris.
  g.effects.debrisBurst({ x: 12, y: 22, z: 20 }, 0x808088, 22, 6, 2.6);
  g.effects.debrisBurst({ x: 5, y: 20, z: 28 }, 0x5a8250, 14, 5, 2.1);

  // Win-orbit camera.
  const camObj = run.cameras.getObject();
  camObj.position.set(26, 20, 16);
  camObj.lookAt(8, CFG.ISLAND_TOP - 1, 24);
}

// ---------- public API ----------

export function setGlobals(globals) {
  g = globals;
}
