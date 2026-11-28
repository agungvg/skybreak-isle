// The run itself: title, play, pause, win and fall. It reads the player's wishes, mines and places
// blocks, counts shards, feeds the crumble clock, and is the only place that decides when the isle
// breaks and when the run ends. The twist is scheduled here: natural rim blocks crack, then fall.
import {
  B, BEST_KEY, CRUMBLE, GOAL, HOTBAR, ISLE, PLAYER, SHARD, START_COUNTS,
} from './config.js';
import { createBody, bodyOverlapsBlock, stepBody } from './player.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBest(seconds) {
  try {
    window.localStorage.setItem(BEST_KEY, String(Math.floor(seconds)));
  } catch {
    // Storage can be off; the best time then lives only in this visit.
  }
}

export function createGame({ world, mesher, effects, hud, audio, input, stage, onRestart }) {
  const spawn = world.spawn;
  const center = { x: world.sx / 2, y: ISLE.top - 4, z: world.sz / 2 };
  const firstSpur = world.spurs[0] ?? { x: center.x, z: center.z - 10 };

  const run = {
    mode: 'title',
    time: 0,
    finalTime: 0,
    shards: 0,
    placed: 0,
    inventory: { ...START_COUNTS },
    slot: 0,
    yaw: Math.atan2(-(firstSpur.x - spawn.x), -(firstSpur.z - spawn.z)),
    pitch: -0.06,
    body: createBody(spawn.x, spawn.y, spawn.z),
    breakCd: 0,
    placeCd: 0,
    crumbleClock: CRUMBLE.first,
    shake: 0,
    walkPhase: 0,
    walked: 0,
    best: readBest(),
    reason: 'The void has no floor',
    warned: new Set(),
    hit: null,
    orbit: 0,
  };

  effects.addShards(world);

  const keys = {
    forward: () => input.isDown('KeyW') || input.isDown('ArrowUp'),
  };

  function aimDirection() {
    const cosP = Math.cos(run.pitch);
    return {
      x: -Math.sin(run.yaw) * cosP,
      y: Math.sin(run.pitch),
      z: -Math.cos(run.yaw) * cosP,
    };
  }

  function eye() {
    return { x: run.body.x, y: run.body.y + PLAYER.eye, z: run.body.z };
  }

  function refreshHud() {
    hud.setShards(run.shards);
    hud.setIntegrity(world.integrity());
    hud.setHotbar(HOTBAR, run.inventory, run.slot);
    hud.setTime(run.time);
  }

  function begin() {
    run.mode = 'play';
    run.time = 0;
    run.finalTime = 0;
    run.shards = 0;
    run.placed = 0;
    run.inventory = { ...START_COUNTS };
    run.slot = 0;
    run.body = createBody(spawn.x, spawn.y, spawn.z);
    run.crumbleClock = CRUMBLE.first;
    run.breakCd = 0;
    run.placeCd = 0;
    run.shake = 0;
    run.walked = 0;
    run.warned.clear();
    run.yaw = Math.atan2(-(firstSpur.x - spawn.x), -(firstSpur.z - spawn.z));
    run.pitch = -0.06;
    hud.play();
    refreshHud();
    hud.toast('Bridge the void. Eight sky-shards are out there.', 3.4);
    effects.setTarget(null);
    audio.ensure();
  }

  function pause() {
    if (run.mode !== 'play') return;
    run.mode = 'paused';
    hud.paused();
    effects.setTarget(null);
  }

  function resume() {
    if (run.mode !== 'paused') return;
    run.mode = 'play';
    hud.play();
  }

  function finishRun(outcome, reason) {
    run.mode = outcome;
    effects.setTarget(null);
    if (outcome === 'won') {
      run.finalTime = run.time;
      if (!run.best || run.finalTime < run.best) {
        run.best = run.finalTime;
        writeBest(run.finalTime);
      }
      hud.won({ time: run.finalTime, best: run.best, placed: run.placed, integrity: world.integrity() });
      hud.setTime(run.finalTime);
      audio.win();
    } else {
      run.reason = reason;
      hud.lost({ time: run.time, shards: run.shards, placed: run.placed, reason });
      audio.fall();
    }
    input.releaseLock();
  }

  function collectShards() {
    for (let i = 0; i < world.shards.length; i += 1) {
      const shard = world.shards[i];
      if (shard.collected) continue;
      const dx = shard.x - run.body.x;
      const dy = shard.y - (run.body.y + 0.9);
      const dz = shard.z - run.body.z;
      if (Math.hypot(dx, dy, dz) > SHARD.collect) continue;
      shard.collected = true;
      run.shards += 1;
      effects.collectShard(i);
      audio.shard();
      refreshHud();
      hud.toast(`Sky-shard ${run.shards} of ${GOAL}${run.shards === GOAL ? ' — the isle is yours' : ''}`, 2.8);
      if (run.shards >= GOAL) {
        finishRun('won');
        return;
      }
    }
  }

  function mineAt(hit) {
    const type = world.mine(hit.x, hit.y, hit.z);
    if (type === B.AIR) return;
    run.inventory[type] = (run.inventory[type] ?? 0) + 1;
    effects.spawnBreak(hit.x, hit.y, hit.z, type);
    audio.breakBlock(type);
    run.breakCd = PLAYER.breakEvery;
    refreshHud();
  }

  function placeAt(hit) {
    const type = HOTBAR[run.slot];
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (y < 0 || y >= world.sy) return;
    if (world.get(x, y, z) !== B.AIR) return;
    if (bodyOverlapsBlock(run.body, x, y, z)) return;
    if ((run.inventory[type] ?? 0) <= 0) {
      audio.deny();
      hud.toast(`No ${hud.blockName(type)} left — mine some first.`, 1.4);
      run.placeCd = 0.3;
      return;
    }
    if (!world.place(x, y, z, type)) return;
    run.inventory[type] -= 1;
    run.placed += 1;
    effects.spawnBreak(x, y, z, type);
    audio.place();
    run.placeCd = PLAYER.placeEvery;
    refreshHud();
  }

  function wave(nearX, nearZ, now) {
    const count = Math.min(CRUMBLE.maxPerWave, 2 + Math.floor(run.time / 42));
    for (let i = 0; i < count; i += 1) {
      const pick = world.pickRim(nearX, nearZ);
      if (!pick) return;
      world.startCollapse(pick.i, now);
    }
  }

  function updateCrumble(dt) {
    if (run.time > CRUMBLE.first) {
      run.crumbleClock -= dt;
      if (run.crumbleClock <= 0) {
        wave(run.body.x, run.body.z, run.time);
        const speedup = Math.pow(CRUMBLE.perShard, run.shards) * Math.max(0.6, 1 - run.time / 260);
        run.crumbleClock = Math.max(CRUMBLE.minInterval, CRUMBLE.interval * speedup);
      }
    }
    const broken = world.tickCracks(run.time);
    if (broken.length > 0) {
      let near = false;
      for (const block of broken) {
        effects.spawnCrumble(block.x, block.y, block.z, block.type);
        if (Math.hypot(block.x - run.body.x, block.z - run.body.z) < 12) near = true;
      }
      if (near) {
        run.shake = Math.min(0.35, run.shake + 0.12);
        audio.crumble();
      }
    }
    const integrity = world.integrity();
    if (integrity < 0.7 && !run.warned.has(70)) {
      run.warned.add(70);
      hud.toast('The rim is giving way — keep moving outward.', 3);
    }
    if (integrity < 0.45 && !run.warned.has(45)) {
      run.warned.add(45);
      hud.toast('Half the rim is gone. Your own blocks still hold.', 3.2);
    }
    if (integrity < 0.25 && !run.warned.has(25)) {
      run.warned.add(25);
      hud.toast('The isle is breaking apart. Reach the shards!', 3.2);
    }
    effects.syncCracks(world, run.time);
  }

  function updatePlay(dt) {
    const look = input.takeLook();
    if (look.dx !== 0 || look.dy !== 0) {
      run.yaw -= look.dx * 0.0022;
      run.pitch = clamp(run.pitch - look.dy * 0.0022, -1.52, 1.52);
    }
    const slot = input.takeSlot();
    if (slot >= 0) {
      run.slot = slot;
      hud.setHotbar(HOTBAR, run.inventory, run.slot);
    }

    const move = input.move();
    const speed = input.sprinting() ? PLAYER.sprint : PLAYER.walk;
    const forward = { x: -Math.sin(run.yaw), z: -Math.cos(run.yaw) };
    const right = { x: Math.cos(run.yaw), z: -Math.sin(run.yaw) };
    const wish = {
      x: (forward.x * move.z + right.x * move.x) * speed,
      z: (forward.z * move.z + right.z * move.x) * speed,
    };
    const walking = move.z !== 0 || move.x !== 0;
    const wasGrounded = run.body.onGround;
    stepBody(run.body, world, wish, input.jumping(), dt);
    if (run.body.onGround && walking) {
      run.walked += Math.hypot(run.body.vx, run.body.vz) * dt;
      run.walkPhase += dt * (input.sprinting() ? 11 : 7.5);
      if (run.walked > 2.1) {
        run.walked = 0;
        audio.step();
      }
    }
    if (!wasGrounded && run.body.onGround) run.shake = Math.min(0.3, run.shake + 0.05);

    // The block under the crosshair.
    const e = eye();
    const dir = aimDirection();
    run.hit = world.raycast(e.x, e.y, e.z, dir.x, dir.y, dir.z, PLAYER.reach);
    effects.setTarget(run.hit);

    run.breakCd = Math.max(0, run.breakCd - dt);
    run.placeCd = Math.max(0, run.placeCd - dt);
    if (input.buttons.left && run.breakCd <= 0 && run.hit) mineAt(run.hit);
    else if (input.buttons.right && run.placeCd <= 0 && run.hit) placeAt(run.hit);

    collectShards();
    if (run.mode !== 'play') return;

    updateCrumble(dt);
    run.time += dt;
    hud.setTime(run.time);

    if (run.body.y < -14) finishRun('lost', 'The void has no floor');
  }

  function updateLost(dt) {
    stepBody(run.body, world, { x: 0, z: 0 }, false, dt);
    run.shake = Math.max(0, run.shake - dt);
  }

  function orbitCamera(now, radius, height, speed) {
    run.orbit += 0.0;
    const angle = now * speed + 0.7;
    stage.camera.position.set(
      center.x + Math.cos(angle) * radius,
      center.y + height,
      center.z + Math.sin(angle) * radius,
    );
    stage.camera.lookAt(center.x, center.y + 1.5, center.z);
  }

  function updateCamera(now) {
    const camera = stage.camera;
    if (run.mode === 'title') {
      orbitCamera(now, 46, 15, 0.075);
      return;
    }
    if (run.mode === 'won') {
      orbitCamera(now, 34, 13, 0.12);
      return;
    }
    const speed = Math.hypot(run.body.vx, run.body.vz);
    const bob = run.body.onGround ? Math.sin(run.walkPhase) * Math.min(0.035, speed * 0.006) : 0;
    const shake = run.shake;
    const sx = shake > 0 ? Math.sin(now * 63) * shake * 0.16 : 0;
    const sy = shake > 0 ? Math.cos(now * 71) * shake * 0.12 : 0;
    camera.position.set(run.body.x + sx, run.body.y + PLAYER.eye + bob + sy, run.body.z);
    camera.rotation.set(run.pitch + (shake > 0 ? Math.sin(now * 47) * shake * 0.02 : 0), run.yaw, 0);
    run.shake = Math.max(0, run.shake - 0.9 * 0.016);
  }

  /** One frame of the game. `now` is wall-clock seconds, used only for animation phase. */
  function update(dt, now) {
    if (run.mode === 'play') updatePlay(dt);
    else if (run.mode === 'lost') updateLost(dt);

    if (run.mode !== 'paused') {
      effects.update(dt, now);
      updateCamera(now);
    }

    if (run.mode === 'title' || run.mode === 'paused') {
      // Keep the title scene alive without touching the run.
      if (run.mode === 'paused') updateCamera(now);
    }

    if (input.wasPressed('KeyR') && (run.mode === 'won' || run.mode === 'lost')) {
      onRestart?.();
    }
  }

  /** Aim the camera at a point (used by the staged screenshot scenes and by shots). */
  function lookToward(x, y, z) {
    const e = eye();
    const dx = x - e.x;
    const dy = y - e.y;
    const dz = z - e.z;
    run.yaw = Math.atan2(-dx, -dz);
    run.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.5, 1.5);
  }

  function lookTargetBlock() {
    const e = eye();
    const dir = aimDirection();
    return world.raycast(e.x, e.y, e.z, dir.x, dir.y, dir.z, PLAYER.reach);
  }

  return {
    run,
    world,
    begin,
    pause,
    resume,
    update,
    refreshHud,
    lookToward,
    lookTargetBlock,
    updateCamera,
    get mode() {
      return run.mode;
    },
    /** The scene used by the title screen. */
    setTitleView() {
      run.mode = 'title';
      hud.title({ seed: world.seed, best: run.best });
    },
  };
}
