// Skybreak Isle — player body + voxel collision.
// A box body (0.6 wide, 1.8 tall), accelerated toward the wished velocity,
// gravity + jump, axis-separated collision (move x, resolve, move z, resolve,
// move y, resolve). Grounded tracked for jumping + footsteps.

import { CFG } from "./config.js";

export function createPlayer() {
  return {
    // position is in block units (the body centre).
    x: 8,
    y: CFG.ISLAND_TOP + 1,
    z: 8,
    // velocity (block units per second).
    vx: 0,
    vy: 0,
    vz: 0,
    // wished direction (input), before acceleration.
    wx: 0,
    wz: 0,
    // grounded flag.
    grounded: false,
    // footstep accumulator.
    footStepTimer: 0,
    // bob phase.
    bobPhase: 0,
  };
}

// Half-extents.
const HW = CFG.PLAYER_WIDTH / 2;
const HH = CFG.PLAYER_HEIGHT / 2;

// Move the body and resolve collisions against the voxel world.
// Returns { grounded } and updates player.x/y/z and velocity.
export function physicsStep(player, world, dt) {
  // Gravity.
  player.vy -= CFG.GRAVITY * dt;
  if (player.vy < -CFG.TERMINAL_VEL) player.vy = -CFG.TERMINAL_VEL;

  // Accelerate toward wished velocity (horizontal only; vertical handled by jump/ground).
  const wishX = player.wx;
  const wishZ = player.wz;
  const accel = 16.0; // tune for snappy control
  if (Math.abs(player.vx - wishX) > 0.001) {
    player.vx += (wishX - player.vx) * Math.min(1, accel * dt);
  }
  if (Math.abs(player.vz - wishZ) > 0.001) {
    player.vz += (wishZ - player.vz) * Math.min(1, accel * dt);
  }

  // Clamp horizontal speed to sprint/walk depending on shift.
  const maxSpeed = (player.sprinting ? CFG.PLAYER_SPRINT : CFG.PLAYER_WALK) * (player.wx !== 0 || player.wz !== 0 ? 1 : 0);
  // We'll apply sprint flag externally; here just clamp to maxSpeed.
  const sp = Math.hypot(player.vx, player.vz);
  if (sp > maxSpeed) {
    player.vx = (player.vx / sp) * maxSpeed;
    player.vz = (player.vz / sp) * maxSpeed;
  }
  player.maxSpeed = maxSpeed;

  // Axis-separated collision: move X, resolve; move Z, resolve; move Y, resolve.
  // X.
  player.x += player.vx * dt;
  resolveAxis(player, world, "x");
  // Z.
  player.z += player.vz * dt;
  resolveAxis(player, world, "z");
  // Y.
  player.y += player.vy * dt;
  player.grounded = false;
  resolveAxis(player, world, "y");

  // Clamp to world bounds + margin so body can't fly to infinity.
  const margin = 2;
  player.x = Math.max(margin, Math.min(CFG.GRID_W - margin, player.x));
  player.z = Math.max(margin, Math.min(CFG.GRID_D - margin, player.z));
  if (player.y < -16) player.y = -16;

  // Footstep timer when grounded and moving.
  const hSpeed = Math.hypot(player.vx, player.vz);
  if (player.grounded && hSpeed > 0.6) {
    player.footStepTimer -= dt;
    if (player.footStepTimer <= 0) {
      player.footStepTimer = 0.5 / (hSpeed / 5 + 0.6);
      player.bobPhase = (player.bobPhase + 1) % 4;
    }
  } else if (player.grounded) {
    player.footStepTimer = 0;
  }
}

// Resolve collisions for a single axis. Adjusts player position and velocity.
function resolveAxis(player, world, axis) {
  const isX = axis === "x";
  const isY = axis === "y";
  const isZ = !isX && !isY;

  // The body is a box from (x - HW) to (x + HW) in X, etc.
  // We check the four corners of the cross-section perpendicular to the axis.
  const step = 0.05; // small step for robust resolution
  const sign = isX ? player.vx : isY ? player.vy : player.vz;
  if (sign === 0) return;

  const dir = Math.sign(sign);
  const speed = Math.abs(sign);
  let remaining = speed * isY ? (player.maxSpeed * 0.016) : 0; // Y handled separately

  // For horizontal axes, we push out until no overlap.
  if (isX || isZ) {
    const a = isX ? "x" : "z";
    const b = isX ? "z" : "x";
    const baseA = player[a];
    const baseB = player[b];
    // Sweep along the axis in small steps to avoid tunneling.
    let seg = Math.min(speed * 0.016, 0.2);
    if (seg <= 0) return;
    let moved = 0;
    while (moved < speed * 0.016) {
      const next = baseA + dir * seg;
      if (collidesAt(player, world, isX ? next : baseA, isZ ? next : baseB, player.y)) {
        // Resolve: snap to the edge of the solid block.
        // Compute penetration.
        const pen = computePenetration(player, world, isX ? next : baseA, isZ ? next : baseB, player.y, isX, isZ);
        if (pen !== null) {
          if (isX) player.x = pen;
          else player.z = pen;
          if (isX) player.vx = 0;
          else player.vz = 0;
          break;
        }
      }
      if (isX) player.x = next;
      else player.z = next;
      moved += seg;
    }
  }

  // Y axis — handle gravity + jump resolution.
  if (isY) {
    // Move down in small steps.
    const seg = 0.05;
    let moved = 0;
    const target = player.y + player.vy * 0.016;
    while (moved < Math.abs(player.vy * 0.016)) {
      const next = player.y + Math.sign(player.vy === 0 ? 0 : player.vy) * seg;
      if (!collidesAt(player, world, player.x, player.z, next)) {
        player.y = next;
        player.grounded = false;
        moved += seg;
      } else {
        // Collided — resolve to top of block if moving down, or floor if moving up.
        const top = blockTopAt(world, player.x, player.z, player.y);
        const bottom = blockBottomAt(world, player.x, player.z, player.y);
        if (player.vy < 0) {
          // Land on top.
          player.y = top;
          player.vy = 0;
          player.grounded = true;
        } else {
          // Hit ceiling.
          player.y = bottom - 0.01;
          player.vy = 0;
        }
        break;
      }
    }
    // If we didn't move at all and velocity is downward, snap to top.
    if (Math.abs(player.vy * 0.016) < 0.0001 && !player.grounded) {
      const top = blockTopAt(world, player.x, player.z, player.y - 0.1);
      if (top > player.y - 1.0) {
        player.y = top;
        player.vy = 0;
        player.grounded = true;
      }
    }
  }
}

// Does the player's box intersect a solid block at the given cross-section position?
function collidesAt(player, world, a, b, y) {
  // a = x or z depending, b = the other.
  const x = player.x;
  const z = player.z;
  // Check 4 corners of the box at the given y-slice.
  const corners = [
    [x - HW, y - HH, z - HW],
    [x - HW, y - HH, z + HW],
    [x + HW, y - HH, z - HW],
    [x + HW, y - HH, z + HW],
    [x - HW, y + HH, z - HW],
    [x - HW, y + HH, z + HW],
    [x + HW, y + HH, z - HW],
    [x + HW, y + HH, z + HW],
  ];
  for (const [cx, cy, cz] of corners) {
    if (world.isSolid(Math.floor(cx), Math.floor(cy), Math.floor(cz))) return true;
  }
  return false;
}

// Compute penetration depth along axis so we can push out.
function computePenetration(player, world, a, b, y, isX, isZ) {
  // Find the nearest solid block face in the movement direction.
  const sign = isX ? Math.sign(player.vx) : Math.sign(player.vz);
  if (sign === 0) return null;
  // Check along the axis from current to next, find first overlap.
  const sweepLen = Math.abs(a - (isX ? player.x : player.z)) + 0.01;
  for (let t = 0; t < sweepLen; t += 0.05) {
    const cand = (isX ? player.x : player.z) + sign * t;
    const pos = isX ? [cand, player.z, player.y] : [player.x, player.z, cand];
    if (!collidesAt(player, world, ...pos)) continue;
    // Found overlap — the edge is just before this.
    return (isX ? player.x : player.z) + sign * (t - 0.02);
  }
  return null;
}

// Top of the topmost solid block under (x,z) at or below y.
function blockTopAt(world, x, z, y) {
  let yy = Math.floor(y);
  for (; yy >= 0; yy--) {
    if (world.isSolid(Math.floor(x), yy, Math.floor(z))) return yy + 1;
  }
  return -999;
}

// Bottom of the solid block at (x,z) at/above y.
function blockBottomAt(world, x, z, y) {
  let yy = Math.floor(y);
  for (; yy < CFG.GRID_H; yy++) {
    if (world.isSolid(Math.floor(x), yy, Math.floor(z))) return yy - 1;
  }
  return 999;
}

// Jump.
export function jump(player) {
  if (!player.grounded) return false;
  player.vy = CFG.PLAYER_JUMP;
  player.grounded = false;
  return true;
}

// Set wished horizontal velocity from input.
export function setWish(player, wx, wz, sprinting) {
  player.wx = wx;
  player.wz = wz;
  player.sprinting = sprinting;
}

// Clamp player position to world bounds (safety after edits).
export function clampPlayer(player) {
  const margin = 2;
  player.x = Math.max(margin, Math.min(CFG.GRID_W - margin, player.x));
  player.z = Math.max(margin, Math.min(CFG.GRID_D - margin, player.z));
  if (player.y < -16) player.y = -16;
}
