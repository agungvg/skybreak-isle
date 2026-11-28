// The player's body and its collision with the voxel grid: a vertical capsule approximated by an
// axis-aligned box, accelerated toward the wished velocity, with gravity, jumping and axis-separated
// resolution against solid blocks. Falling out of the world is the lose condition the game watches.
import { PLAYER } from './config.js';

const HALF = PLAYER.width / 2;
const HEIGHT = PLAYER.height;
const EPS = 0.0004;

export function createBody(x, y, z) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, onGround: false, wading: 0 };
}

/** Is any solid block inside the body's box at this position? */
function overlaps(world, x, y, z) {
  const x0 = Math.floor(x - HALF + EPS);
  const x1 = Math.floor(x + HALF - EPS);
  const y0 = Math.floor(y + EPS);
  const y1 = Math.floor(y + HEIGHT - EPS);
  const z0 = Math.floor(z - HALF + EPS);
  const z1 = Math.floor(z + HALF - EPS);
  for (let bx = x0; bx <= x1; bx += 1) {
    for (let by = y0; by <= y1; by += 1) {
      for (let bz = z0; bz <= z1; bz += 1) {
        if (world.solid(bx, by, bz)) return true;
      }
    }
  }
  return false;
}

/** Clamp one axis after a move; returns the corrected position for that axis. */
function resolveAxis(world, body, axis, delta) {
  const x = body.x;
  const y = body.y;
  const z = body.z;
  if (axis === 'x') {
    if (!overlaps(world, x, y, z)) return null;
    let limit = delta > 0 ? Infinity : -Infinity;
    const x0 = Math.floor(x - HALF + EPS);
    const x1 = Math.floor(x + HALF - EPS);
    const y0 = Math.floor(y + EPS);
    const y1 = Math.floor(y + HEIGHT - EPS);
    const z0 = Math.floor(z - HALF + EPS);
    const z1 = Math.floor(z + HALF - EPS);
    for (let bx = x0; bx <= x1; bx += 1) {
      for (let by = y0; by <= y1; by += 1) {
        for (let bz = z0; bz <= z1; bz += 1) {
          if (!world.solid(bx, by, bz)) continue;
          if (delta > 0) limit = Math.min(limit, bx - HALF - EPS);
          else limit = Math.max(limit, bx + 1 + HALF + EPS);
        }
      }
    }
    return Number.isFinite(limit) ? limit : x;
  }
  if (axis === 'z') {
    if (!overlaps(world, x, y, z)) return null;
    let limit = delta > 0 ? Infinity : -Infinity;
    const x0 = Math.floor(x - HALF + EPS);
    const x1 = Math.floor(x + HALF - EPS);
    const y0 = Math.floor(y + EPS);
    const y1 = Math.floor(y + HEIGHT - EPS);
    const z0 = Math.floor(z - HALF + EPS);
    const z1 = Math.floor(z + HALF - EPS);
    for (let bx = x0; bx <= x1; bx += 1) {
      for (let by = y0; by <= y1; by += 1) {
        for (let bz = z0; bz <= z1; bz += 1) {
          if (!world.solid(bx, by, bz)) continue;
          if (delta > 0) limit = Math.min(limit, bz - HALF - EPS);
          else limit = Math.max(limit, bz + 1 + HALF + EPS);
        }
      }
    }
    return Number.isFinite(limit) ? limit : z;
  }
  if (!overlaps(world, x, y, z)) return null;
  let limit = delta > 0 ? Infinity : -Infinity;
  const x0 = Math.floor(x - HALF + EPS);
  const x1 = Math.floor(x + HALF - EPS);
  const y0 = Math.floor(y + EPS);
  const y1 = Math.floor(y + HEIGHT - EPS);
  const z0 = Math.floor(z - HALF + EPS);
  const z1 = Math.floor(z + HALF - EPS);
  for (let bx = x0; bx <= x1; bx += 1) {
    for (let by = y0; by <= y1; by += 1) {
      for (let bz = z0; bz <= z1; bz += 1) {
        if (!world.solid(bx, by, bz)) continue;
        if (delta > 0) limit = Math.min(limit, by - HEIGHT - EPS);
        else limit = Math.max(limit, by + 1 + EPS);
      }
    }
  }
  return Number.isFinite(limit) ? limit : y;
}

/**
 * One fixed step: steer horizontal velocity toward `wish`, apply gravity and jump, move and resolve
 * each axis in turn. `wish` is already a velocity in blocks per second.
 */
export function stepBody(body, world, wish, jump, dt) {
  const response = body.onGround ? 16 : 5.5;
  const k = 1 - Math.exp(-response * dt);
  body.vx += (wish.x - body.vx) * k;
  body.vz += (wish.z - body.vz) * k;

  if (jump && body.onGround) {
    body.vy = PLAYER.jump;
    body.onGround = false;
  }
  body.vy -= PLAYER.gravity * dt;
  if (body.vy < -PLAYER.terminal) body.vy = -PLAYER.terminal;

  const dx = body.vx * dt;
  body.x += dx;
  const clampX = resolveAxis(world, body, 'x', dx);
  if (clampX !== null) {
    body.x = clampX;
    body.vx = 0;
  }

  const dz = body.vz * dt;
  body.z += dz;
  const clampZ = resolveAxis(world, body, 'z', dz);
  if (clampZ !== null) {
    body.z = clampZ;
    body.vz = 0;
  }

  const dy = body.vy * dt;
  body.y += dy;
  body.onGround = false;
  const clampY = resolveAxis(world, body, 'y', dy);
  if (clampY !== null) {
    body.y = clampY;
    if (dy < 0) body.onGround = true;
    body.vy = 0;
  }
  body.x = Math.max(-40, Math.min(world.sx + 40, body.x));
  body.z = Math.max(-40, Math.min(world.sz + 40, body.z));
  return body;
}

/** The camera's eye height above the feet. */
export function eyeHeight() {
  return PLAYER.eye;
}

/** Does a block cover the body's centre at this position? Used to refuse placements inside the player. */
export function bodyOverlapsBlock(body, bx, by, bz) {
  const x0 = body.x - HALF;
  const x1 = body.x + HALF;
  const y0 = body.y;
  const y1 = body.y + HEIGHT;
  const z0 = body.z - HALF;
  const z1 = body.z + HALF;
  return bx < x1 && bx + 1 > x0 && by < y1 && by + 1 > y0 && bz < z1 && bz + 1 > z0;
}
