// The voxel world: a seeded floating island, its rim-block cracking bookkeeping, the sky-shard
// spurs ringing the void, and the block lookups and ray march the rest of the game uses. The twist
// lives here: natural blocks can be marked as cracking and then removed, while blocks the player
// placed (or the crystal spurs) are flagged stable and never crumble.
import { B, BLOCKS, CHUNK, CRUMBLE, ISLE, SHARD, WORLD } from './config.js';
import { createRandom, noise2 } from './random.js';

const { x: SX, y: SY, z: SZ } = WORLD;

/** Flat index into the voxel arrays. */
export function indexOf(x, y, z) {
  return (y * SZ + z) * SX + x;
}

/** World coordinates from a flat index. */
export function coordsOf(index) {
  const x = index % SX;
  const z = Math.floor(index / SX) % SZ;
  const y = Math.floor(index / (SX * SZ));
  return { x, y, z };
}

export function createWorld(seed) {
  const rng = createRandom(seed >>> 0);
  const data = new Uint8Array(SX * SY * SZ);
  const stable = new Uint8Array(SX * SY * SZ);
  const cracks = new Map();
  const dirty = new Set();
  const shards = [];
  const spurs = [];
  let naturalInitial = 0;
  let rimInitial = 0;
  let rimRemaining = 0;
  const spawn = { x: SX / 2 + 0.5, y: ISLE.top + 2, z: SZ / 2 + 0.5 };

  const inside = (x, y, z) => x >= 0 && x < SX && y >= 0 && y < SY && z >= 0 && z < SZ;

  function get(x, y, z) {
    if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) return B.AIR;
    return data[indexOf(x, y, z)];
  }

  function isStable(x, y, z) {
    return inside(x, y, z) && stable[indexOf(x, y, z)] === 1;
  }

  function markDirty(x, z) {
    if (x < 0 || x >= SX || z < 0 || z >= SZ) return;
    const span = Math.ceil(SX / CHUNK);
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    dirty.add(cz * span + cx);
  }

  function set(x, y, z, type, isStable) {
    if (!inside(x, y, z)) return false;
    const i = indexOf(x, y, z);
    const before = data[i];
    data[i] = type;
    stable[i] = isStable ? 1 : 0;
    cracks.delete(i);
    if (type !== B.AIR) naturalInitial += before === B.AIR ? 1 : 0;
    markDirty(x, z);
    if (x % CHUNK === 0) markDirty(x - 1, z);
    if (x % CHUNK === CHUNK - 1) markDirty(x + 1, z);
    if (z % CHUNK === 0) markDirty(x, z - 1);
    if (z % CHUNK === CHUNK - 1) markDirty(x, z + 1);
    return true;
  }

  function hasAirNeighbour(x, y, z) {
    return (
      get(x + 1, y, z) === B.AIR || get(x - 1, y, z) === B.AIR ||
      get(x, y + 1, z) === B.AIR || get(x, y - 1, z) === B.AIR ||
      get(x, y, z + 1) === B.AIR || get(x, y, z - 1) === B.AIR
    );
  }

  function isRim(x, y, z) {
    if (get(x, y, z) === B.AIR || isStable(x, y, z)) return false;
    return (
      get(x + 1, y, z) === B.AIR || get(x - 1, y, z) === B.AIR ||
      get(x, y, z + 1) === B.AIR || get(x, y, z - 1) === B.AIR
    );
  }

  /** The highest solid block in a column, or -1. */
  function topAt(x, z) {
    for (let y = SY - 1; y >= 0; y -= 1) if (get(x, y, z) !== B.AIR) return y;
    return -1;
  }

  /** Grow the island: a lumpy dome with a tapered underside, trees, moss and crystal. */
  function growIsland() {
    const cx = SX / 2;
    const cz = SZ / 2;
    for (let x = 0; x < SX; x += 1) {
      for (let z = 0; z < SZ; z += 1) {
        const dx = x + 0.5 - cx;
        const dz = z + 0.5 - cz;
        const r = Math.hypot(dx, dz);
        const wobble = (noise2(seed + 3, x, z, 9, 2) - 0.5) * 4.4;
        const radius = ISLE.radius + wobble;
        if (r > radius) continue;
        const t = Math.min(1, r / radius);
        const hill = (noise2(seed + 17, x, z, 5.5, 3) - 0.5) * 4.2;
        const top = Math.round(ISLE.top - t * t * ISLE.rimDrop + hill);
        const deep = 3 + 12 * Math.pow(1 - t, 1.3);
        const teeth = t < 0.72 ? Math.pow(1 - t, 2) * noise2(seed + 41, x, z, 3.5, 2) * 10 : 0;
        const bottom = Math.max(3, Math.round(top - deep - teeth));
        for (let y = bottom; y <= top; y += 1) {
          const depth = top - y;
          let type = B.STONE;
          if (depth === 0) type = B.GRASS;
          else if (depth <= 3) type = B.DIRT;
          if (depth === 0 && t > 0.42 && t < 0.97 && noise2(seed + 61, x, z, 4, 2) > 0.7) type = B.MOSS;
          if (depth > 4) {
            const vein = noise2(seed + 77, x * 1.7, z * 1.7, 3.2, 2);
            if (vein > 0.79 && rng.chance(0.5)) type = B.CRYSTAL;
          }
          data[indexOf(x, y, z)] = type;
        }
        // Hanging crystal teeth under the rim make the underside read as a broken island.
        if (t > 0.45 && t < 0.95 && noise2(seed + 91, x, z, 3, 2) > 0.78 && rng.chance(0.55)) {
          const hang = Math.max(1, Math.round((1 - t) * 5 + rng.range(0, 2)));
          for (let k = 1; k <= hang; k += 1) {
            if (bottom - k < 2) break;
            data[indexOf(x, bottom - k, z)] = B.CRYSTAL;
          }
        }
      }
    }

    // A few trees, kept away from the very centre so the spawn stays open.
    let trees = 0;
    for (let attempt = 0; attempt < 90 && trees < 5; attempt += 1) {
      const ax = rng.int(4, SX - 5);
      const az = rng.int(4, SZ - 5);
      const r = Math.hypot(ax + 0.5 - cx, az + 0.5 - cz);
      if (r < 3.2 || r > ISLE.radius * 0.72) continue;
      const ground = topAt(ax, az);
      if (ground < 0 || get(ax, ground, az) !== B.GRASS) continue;
      const height = rng.int(4, 6);
      for (let k = 1; k <= height; k += 1) data[indexOf(ax, ground + k, az)] = B.WOOD;
      const crown = ground + height;
      for (let ox = -2; ox <= 2; ox += 1) {
        for (let oz = -2; oz <= 2; oz += 1) {
          for (let oy = -1; oy <= 2; oy += 1) {
            const d = Math.abs(ox) + Math.abs(oz) + Math.abs(oy);
            if (d > 3 || (d === 3 && rng.chance(0.35))) continue;
            const x = ax + ox;
            const z = az + oz;
            const y = crown + oy;
            if (inside(x, y, z) && get(x, y, z) === B.AIR) data[indexOf(x, y, z)] = B.LEAF;
          }
        }
      }
      trees += 1;
    }
  }

  /** Place a 3x3 crystal spur past the island's edge on one of eight headings, with its shard. */
  function growSpurs() {
    const cx = SX / 2;
    const cz = SZ / 2;
    const start = rng.range(0, Math.PI * 2);
    for (let s = 0; s < 8; s += 1) {
      const angle = start + (s / 8) * Math.PI * 2;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      let edge = 0;
      let edgeTop = ISLE.spurY;
      for (let r = 2; r < 30; r += 0.4) {
        const x = Math.floor(cx + dx * r);
        const z = Math.floor(cz + dz * r);
        const top = topAt(x, z);
        if (top > 8) {
          edge = r;
          edgeTop = top;
        }
      }
      const reach = edge + ISLE.spurGap + 1.4;
      const px = Math.round(cx + dx * reach);
      const pz = Math.round(cz + dz * reach);
      if (px < 2 || px > SX - 3 || pz < 2 || pz > SZ - 3) continue;
      const py = Math.max(5, Math.min(ISLE.spurY + 2, edgeTop));
      for (let ox = -1; ox <= 1; ox += 1) {
        for (let oz = -1; oz <= 1; oz += 1) {
          const i = indexOf(px + ox, py, pz + oz);
          if (data[i] === B.AIR) {
            data[i] = B.CRYSTAL;
            stable[i] = 1;
          }
        }
      }
      // A little raised crystal on the seaward corner frames the platform.
      const ox = Math.round(dx * 1.35);
      const oz = Math.round(dz * 1.35);
      for (let k = 1; k <= 2; k += 1) {
        if (inside(px + ox, py + k, pz + oz) && data[indexOf(px + ox, py + k, pz + oz)] === B.AIR) {
          data[indexOf(px + ox, py + k, pz + oz)] = B.CRYSTAL;
          stable[indexOf(px + ox, py + k, pz + oz)] = 1;
        }
      }
      const shard = {
        x: px + 0.5,
        y: py + 1 + SHARD.hover,
        z: pz + 0.5,
        collected: false,
        phase: s * 0.9,
      };
      shards.push(shard);
      spurs.push({ x: px, y: py, z: pz, angle, top: edgeTop });
    }
  }

  function settleSpawn() {
    const x = Math.floor(SX / 2);
    const z = Math.floor(SZ / 2);
    spawn.x = x + 0.5;
    spawn.z = z + 0.5;
    const top = topAt(x, z);
    spawn.y = (top < 0 ? ISLE.top : top) + 1.02;
  }

  /** Counted once, after generation: the visible side shell is the "rim" the HUD measures. */
  function measureRim() {
    naturalInitial = 0;
    rimInitial = 0;
    for (let y = 0; y < SY; y += 1) {
      for (let z = 0; z < SZ; z += 1) {
        for (let x = 0; x < SX; x += 1) {
          const i = indexOf(x, y, z);
          if (data[i] === B.AIR) continue;
          naturalInitial += 1;
          if (isRim(x, y, z)) rimInitial += 1;
        }
      }
    }
    rimRemaining = rimInitial;
  }

  growIsland();
  growSpurs();
  settleSpawn();
  measureRim();

  /** Remaining share of the side shell that stood when the run began. */
  function integrity() {
    return rimInitial === 0 ? 0 : Math.max(0, Math.min(1, rimRemaining / rimInitial));
  }

  /** Every natural, uncracked block with open sky-facing sides: where the island is wearing thin. */
  function rimCandidates(nearX, nearZ) {
    const found = [];
    for (let y = 0; y < SY; y += 1) {
      for (let z = 0; z < SZ; z += 1) {
        for (let x = 0; x < SX; x += 1) {
          const i = indexOf(x, y, z);
          if (cracks.has(i) || !isRim(x, y, z)) continue;
          if (y === 0) continue;
          const d = Math.hypot(x + 0.5 - nearX, z + 0.5 - nearZ);
          found.push({ i, x, y, z, d });
        }
      }
    }
    return found;
  }

  function pickRim(nearX, nearZ) {
    const candidates = rimCandidates(nearX, nearZ);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.d - b.d);
    // Weight the near half of the list so the player sees the isle break under their own feet.
    const pool = candidates.slice(0, Math.max(8, Math.ceil(candidates.length * 0.35)));
    const weight = () => pool[Math.floor(Math.pow(rng(), 1.7) * pool.length)];
    return weight();
  }

  function startCrack(index, now) {
    if (cracks.has(index)) return false;
    cracks.set(index, { start: now, seed: rng.range(0, 10) });
    return true;
  }

  /**
   * Crack the top `layers` natural blocks of the picked block's column, so when they fall the edge
   * visibly steps back instead of pitting. Player-placed blocks and crystal spurs are skipped.
   */
  function startCollapse(index, now, layers = CRUMBLE.cluster) {
    const { x, y, z } = coordsOf(index);
    let top = y;
    while (top + 1 < SY && data[indexOf(x, top + 1, z)] !== B.AIR) top += 1;
    let cracked = 0;
    for (let k = 0; k < layers && top - k >= 0; k += 1) {
      const yy = top - k;
      const i = indexOf(x, yy, z);
      if (data[i] === B.AIR || isStable(x, yy, z) || cracks.has(i)) continue;
      cracks.set(i, { start: now, seed: rng.range(0, 10) });
      cracked += 1;
    }
    return cracked;
  }

  /** Advance every crack; return the blocks that just fell away, with their kind. */
  function tickCracks(now) {
    const broken = [];
    for (const [i, crack] of cracks) {
      if (now - crack.start < CRUMBLE.crackTime) continue;
      const { x, y, z } = coordsOf(i);
      const type = data[i];
      if (type !== B.AIR) broken.push({ x, y, z, type });
      if (isRim(x, y, z)) rimRemaining = Math.max(0, rimRemaining - 1);
      data[i] = B.AIR;
      stable[i] = 0;
      cracks.delete(i);
      markDirty(x, z);
    }
    return broken;
  }

  /** Clear a block the player mined. Player-placed and natural blocks both go. */
  function mine(x, y, z) {
    const i = indexOf(x, y, z);
    const type = data[i];
    if (type === B.AIR) return B.AIR;
    if (isRim(x, y, z)) rimRemaining = Math.max(0, rimRemaining - 1);
    data[i] = B.AIR;
    stable[i] = 0;
    cracks.delete(i);
    markDirty(x, z);
    if (type === B.GRASS) return B.DIRT;
    return type;
  }

  /** Place a player block; it is flagged stable, so the rim rule never touches it. */
  function place(x, y, z, type) {
    if (get(x, y, z) !== B.AIR) return false;
    return set(x, y, z, type, true);
  }

  /** Solid test used by the physics and the mesher. */
  function solid(x, y, z) {
    return get(x, y, z) !== B.AIR;
  }

  /** Walk the voxel grid from an eye position along a direction; first solid block within reach. */
  function raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    const stepZ = Math.sign(dz);
    const invX = dx === 0 ? Infinity : 1 / Math.abs(dx);
    const invY = dy === 0 ? Infinity : 1 / Math.abs(dy);
    const invZ = dz === 0 ? Infinity : 1 / Math.abs(dz);
    let tMaxX = dx === 0 ? Infinity : ((stepX > 0 ? x + 1 - ox : ox - x) * invX);
    let tMaxY = dy === 0 ? Infinity : ((stepY > 0 ? y + 1 - oy : oy - y) * invY);
    let tMaxZ = dz === 0 ? Infinity : ((stepZ > 0 ? z + 1 - oz : oz - z) * invZ);
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let t = 0;
    for (let guard = 0; guard < 128; guard += 1) {
      if (solid(x, y, z)) {
        if (inside(x, y, z)) return { x, y, z, nx, ny, nz, t };
        return null;
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += invX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += invY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += invZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
      if (t > maxDist) return null;
    }
    return null;
  }

  function takeDirty() {
    const list = Array.from(dirty);
    dirty.clear();
    return list;
  }

  function remainingShards() {
    return shards.filter((s) => !s.collected).length;
  }

  return {
    seed,
    sx: SX,
    sy: SY,
    sz: SZ,
    spawn,
    shards,
    spurs,
    cracks,
    get,
    set,
    solid,
    isStable,
    topAt,
    integrity,
    remainingShards,
    rimCandidates,
    pickRim,
    startCrack,
    startCollapse,
    tickCracks,
    mine,
    place,
    raycast,
    takeDirty,
    blockName: (type) => (BLOCKS[type] ? BLOCKS[type].name : 'Air'),
    counts: () => ({ naturalInitial, rimInitial, rimRemaining }),
  };
}
