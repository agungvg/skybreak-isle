// The four staged scenes behind ?shot=start|twist|build|end. Each one drives the real game objects
// (world, mesher, effects, HUD) into a precise state with the given seed, so the screenshots are
// real renders of the game, laid out to show the title, the crumble, a bridge, and a finished isle.
import { B, ISLE } from './config.js';

const SHARD_COUNT = 8;

/** A run's centre column, in block coordinates. */
function centreOf(world) {
  return { x: world.sx / 2, z: world.sz / 2 };
}

/** Mark the first `count` shards (skipping `keep`) collected, with their burst. */
function gatherShards(session, count, keep) {
  const { world, effects, game } = session;
  let gathered = 0;
  for (let i = 0; i < world.shards.length && gathered < count; i += 1) {
    if (i === keep) continue;
    world.shards[i].collected = true;
    effects.collectShard(i);
    gathered += 1;
  }
  game.run.shards = gathered;
}

/**
 * Walk out from the island centre toward a spur and take the outermost column that still stands,
 * choosing the one whose top sits nearest the spur's own level: the place you would step off.
 */
function rimToward(world, spur) {
  const centre = centreOf(world);
  const dx = spur.x + 0.5 - centre.x;
  const dz = spur.z + 0.5 - centre.z;
  const dist = Math.hypot(dx, dz);
  const ux = dx / dist;
  const uz = dz / dist;
  for (let r = dist; r > 0; r -= 0.35) {
    const x = Math.floor(centre.x + ux * r);
    const z = Math.floor(centre.z + uz * r);
    const top = world.topAt(x, z);
    if (top < 6) continue;
    // The spur's own crystal platform is the first solid thing out here; the island is behind it.
    if (world.isStable(x, top, z)) continue;
    return { x, z, ux, uz, top };
  }
  return null;
}

/** Lay a straight bridge of player blocks from the rim out to a spur platform. */
function bridgeTo(session, spur, rim, type) {
  const { world } = session;
  const start = { x: rim.x + 0.5, z: rim.z + 0.5 };
  const end = { x: spur.x + 0.5, z: spur.z + 0.5 };
  const dist = Math.hypot(end.x - start.x, end.z - start.z);
  let placed = 0;
  for (let d = 0; d <= dist; d += 0.5) {
    const x = Math.round(start.x + ((end.x - start.x) / dist) * d - 0.5);
    const z = Math.round(start.z + ((end.z - start.z) / dist) * d - 0.5);
    if (world.get(x, spur.y, z) === B.AIR && world.place(x, spur.y, z, type)) placed += 1;
  }
  return placed;
}

/** Chip away the rim near a point, leaving a ragged edge, and leave some cracks mid-fall. */
function breakRim(session, px, pz, count, keep) {
  const { world, effects, game } = session;
  const candidates = world.rimCandidates(px, pz)
    .filter((c) => Math.hypot(c.x + 0.5 - keep.x, c.z + 0.5 - keep.z) > 2.6)
    .sort((a, b) => a.d - b.d);
  let removed = 0;
  for (let i = 0; i < candidates.length && removed < count; i += 2) {
    const c = candidates[i];
    if (world.get(c.x, c.y, c.z) === B.AIR) continue;
    const type = world.mine(c.x, c.y, c.z);
    if (type === B.AIR) continue;
    effects.spawnCrumble(c.x, c.y, c.z, type);
    removed += 1;
  }
  // Cracks caught well into their shake, so the telegraph reads at a glance.
  const cracking = world.rimCandidates(px, pz)
    .filter((c) => Math.hypot(c.x + 0.5 - keep.x, c.z + 0.5 - keep.z) > 1.8)
    .sort((a, b) => a.d - b.d)
    .slice(0, 9);
  cracking.forEach((c, i) => {
    world.startCrack(c.i, game.run.time - 1.25 - (i % 4) * 0.14);
  });
  return removed;
}

/** A couple of crystal stacks on the island, so the staged bridge reads as built by hand. */
function stackCrystals(session, x, z, height) {
  const { world } = session;
  for (let y = 0; y < height; y += 1) {
    const bx = x + (y % 2);
    const bz = z - (y % 2);
    const top = world.topAt(bx, bz);
    if (top < 0) continue;
    if (world.get(bx, top + 1, bz) === B.AIR) world.place(bx, top + 1, bz, B.CRYSTAL);
  }
}

/**
 * Stand the player on the top of the island a couple of blocks back from the rim, so the shot looks
 * out over the edge instead of being buried in the cliff face.
 */
function standAtEdge(session, rim) {
  const { world, game } = session;
  const x = Math.round(rim.x - rim.ux * 2);
  const z = Math.round(rim.z - rim.uz * 2);
  const top = world.topAt(x, z);
  if (top < 0) return null;
  const run = game.run;
  run.body.x = x + 0.5;
  run.body.z = z + 0.5;
  run.body.y = top + 1.02;
  run.body.vx = 0;
  run.body.vy = 0;
  run.body.vz = 0;
  run.body.onGround = true;
  return { x: x + 0.5, y: top + 1.02, z: z + 0.5 };
}

/** Look at the cracked blocks a few paces out, so the telegraph fills the middle of the frame. */
function aimAtCracks(session) {
  const { world, game } = session;
  const body = game.run.body;
  let best = null;
  for (const index of world.cracks.keys()) {
    const x = index % world.sx;
    const z = Math.floor(index / world.sx) % world.sz;
    const y = Math.floor(index / (world.sx * world.sz));
    const d = Math.hypot(x + 0.5 - body.x, z + 0.5 - body.z);
    const score = Math.abs(d - 4.5);
    if (!best || score < best.score) best = { x, y, z, score };
  }
  if (best) game.lookToward(best.x + 0.5, best.y + 0.5, best.z + 0.5);
  else game.lookToward(body.x, body.y - 4, body.z);
}

/**
 * The cracked block nearest a point that sits on the lip of the rim (open sky above it), as a block
 * centre, or null. Lips read as cracks; a crack inside the cliff just reads as shade.
 */
function lipCrack(world, near) {
  let best = null;
  for (const index of world.cracks.keys()) {
    const x = index % world.sx;
    const z = Math.floor(index / world.sx) % world.sz;
    const y = Math.floor(index / (world.sx * world.sz));
    if (world.get(x, y + 1, z) !== B.AIR) continue;
    const d = Math.hypot(x + 0.5 - near.x, z + 0.5 - near.z);
    if (!best || d < best.d) best = { d, at: { x: x + 0.5, y: y + 0.5, z: z + 0.5 } };
  }
  return best ? best.at : null;
}

/**
 * Hang the camera out over the void along the bridge axis, looking back in. A first-person eye at
 * the edge looks at its own feet; from the void the cracked top edge, the bridge and the drop read.
 */
function lookFromVoid(session, stage, rim, out, up, side, target) {
  const { effects, world } = session;
  effects.setTarget(null);
  const top = world.topAt(rim.x, rim.z);
  stage.camera.position.set(
    rim.x + 0.5 + rim.ux * out + rim.uz * side,
    top + up,
    rim.z + 0.5 + rim.uz * out - rim.ux * side,
  );
  stage.camera.lookAt(target.x, target.y, target.z);
}

/** Stage a named scene on this session. */
export function stageShot(name, session, stage, hud) {
  const { game, world, mesher, effects } = session;
  // ?shot=play is the brief's name for the mid-play scene; the crumble pose is that scene.
  if (name === 'play') name = 'twist';
  const now = 14;
  const run = game.run;

  if (name === 'start') {
    game.setTitleView();
    // Orbit on the sun's side of the isle, so the cover is lit instead of a silhouette.
    const cx = world.sx / 2;
    const cz = world.sz / 2;
    const flat = Math.hypot(stage.sunDir.x, stage.sunDir.z) || 1;
    stage.camera.position.set(
      cx + (stage.sunDir.x / flat) * 42,
      ISLE.top + 13,
      cz + (stage.sunDir.z / flat) * 42,
    );
    stage.camera.lookAt(cx, ISLE.top - 3, cz);
    return;
  }

  if (name === 'end') {
    game.begin();
    run.mode = 'won';
    run.time = 214;
    for (let i = 0; i < SHARD_COUNT; i += 1) {
      if (!world.shards[i]) continue;
      world.shards[i].collected = true;
      effects.collectShard(i);
    }
    breakRim(session, world.sx / 2, world.sz / 2, 74, { x: world.sx / 2, z: world.sz / 2 });
    mesher.update();
    run.shards = SHARD_COUNT;
    run.placed = 68;
    hud.setIntegrity(0.62);
    hud.setTime(214);
    hud.setShards(SHARD_COUNT);
    hud.won({ time: 214, best: 214, placed: 68, integrity: 0.62 });
    game.updateCamera(now);
    stage.update(0.1);
    effects.update(0.1, now);
    return;
  }

  game.begin();
  const bridgeType = name === 'build' ? B.MOSS : B.DIRT;
  const spurIndex = name === 'build' ? 2 : 0;
  const spur = world.spurs[spurIndex] ?? world.spurs[0];
  run.time = name === 'build' ? 84 : 46;

  const rim = spur ? rimToward(world, spur) : null;
  if (rim && spur) bridgeTo(session, spur, rim, bridgeType);
  const stand = rim ? standAtEdge(session, rim) : null;
  const near = stand ?? run.body;

  if (name === 'build') {
    gatherShards(session, 5, spurIndex);
    if (rim) {
      stackCrystals(session, rim.x + 2, rim.z + 2, 3);
      stackCrystals(session, rim.x - 2, rim.z - 1, 2);
    }
    run.inventory[B.DIRT] = 17;
    run.inventory[B.MOSS] = 9;
    run.inventory[B.CRYSTAL] = 6;
    run.placed = 41;
    breakRim(session, near.x, near.z, 62, near);
  } else {
    gatherShards(session, 3, spurIndex);
    run.inventory[B.DIRT] = 21;
    run.inventory[B.STONE] = 9;
    run.inventory[B.CRYSTAL] = 5;
    run.placed = 26;
    breakRim(session, near.x, near.z, 50, near);
    aimAtCracks(session);
  }

  mesher.update();
  run.hit = game.lookTargetBlock();
  game.refreshHud();
  effects.syncCracks(world, run.time);
  // Let the crumble debris fall a moment so the chips hang in the air below the edge.
  effects.update(name === 'twist' ? 0.5 : 0.12, run.time);
  game.updateCamera(now);
  if (name === 'build' && rim && spur) {
    // From the side of the span, high enough that the spur platform cannot hide its own bridge.
    const span = Math.hypot(spur.x - rim.x, spur.z - rim.z);
    lookFromVoid(session, stage, rim, span * 0.5 + 6, 7, 6, {
      x: (rim.x + spur.x) / 2 + 0.5,
      y: spur.y + 1.2,
      z: (rim.z + spur.z) / 2 + 0.5,
    });
  }
  if (name === 'twist' && rim) {
    // Across the broken lip: cracked blocks on the edge, rubble in the air, the void beyond.
    const crack = lipCrack(world, { x: rim.x + 0.5, z: rim.z + 0.5 });
    const lip = crack ?? {
      x: rim.x + 0.5,
      y: world.topAt(rim.x, rim.z) + 0.5,
      z: rim.z + 0.5,
    };
    lookFromVoid(session, stage, rim, 8, 5, -5, lip);
  }
  stage.update(0.1);
  run.shake = 0.12;
  hud.toast(name === 'build' ? 'Your blocks hold. The rim does not.' : 'The rim is giving way.', 6);
}

/** Names the server can stage, in the order the scene file lists them. */
export const SHOT_NAMES = ['start', 'play', 'twist', 'build', 'end'];
