// Skybreak Isle — voxel world + island generation.
// Builds a 64x40x64 grid; the island is a lumpy dome with strata, moss, crystal
// veins, trees, 8 crystal spurs, and a spawn point.

import { CFG } from "./config.js";
import { mulberry32 } from "./random.js";

// Local implementations of noise helpers to avoid import chain issues.
function fractalNoise2D(x, y, octaves, lacunarity, gain) {
  octaves = octaves || 3;
  lacunarity = lacunarity || 2;
  gain = gain || 0.5;
  let value = 0;
  let amplitude = gain;
  let frequency = 1;
  for (let i = 0; i < octaves; i++) {
    const n = Math.sin(x * frequency * 1.7 + y * frequency * 3.2) * 0.5 + 0.5;
    value += amplitude * n;
    amplitude *= gain;
    frequency *= lacunarity;
  }
  return value;
}

function dice(seed, index) {
  const rnd = mulberry32(seed + Math.imul(index | 0, 0x9e3779b1));
  return rnd();
}

// Global for convenience (the run wires these); world uses them.
let g = null;

// ---------- helpers ----------

function isInside(x, y, z) {
  return x >= 0 && x < CFG.GRID_W && y >= 0 && y < CFG.GRID_H && z >= 0 && z < CFG.GRID_D;
}

function inCircle(cx, cz, radius, x, z) {
  return ((x - cx) * (x - cx) + (z - cz) * (z - cz)) <= radius * radius;
}

// Distance from island centre (8, 8) — not the grid centre.
function islandDist(x, z) {
  const cx = 8, cz = 24;
  return Math.hypot(x - cx, z - cz);
}

// Hex headings — 8 evenly spaced directions.
function hexHeading(i) {
  const angle = (i / 8) * Math.PI * 2 - Math.PI / 2; // start "north-ish"
  return { dx: Math.cos(angle), dz: Math.sin(angle) };
}

// ---------- world object ----------

export const world = {
  // Block storage: a flat Int32 array. -1 = air, 0..6 = block kind (see CFG.BLOCK_IDS).
  blocks: null,
  // "Stable" blocks: player-placed OR crystal-spur blocks (never crumble).
  stable: new Set(),

  init(seed) {
    this.blocks = new Int32Array(CFG.GRID_W * CFG.GRID_H * CFG.GRID_D);
    this.blocks.fill(-1);
    this.stable = new Set();
    this.buildIsland(seed);
    this.buildSpurs(seed);
    this.buildTrees(seed);
    this.bestTime = null;
    try {
      const saved = localStorage.getItem(CFG.BEST_KEY);
      if (saved) this.bestTime = parseFloat(saved);
    } catch (_) { /* localStorage may be unavailable */ }
  },

  blockIdx(x, y, z) {
    return (y * CFG.GRID_D + z) * CFG.GRID_W + x;
  },

  // Return the block kind as a NAME string (backward-compatible with CFG.BLOCKS[id]
  // lookups in game.js/hud.js/audio.js). Returns -1 for air.
  get(x, y, z) {
    if (!isInside(x, y, z)) return -1;
    const num = this.blocks[this.blockIdx(x, y, z)];
    return num < 0 ? -1 : CFG.BLOCK_NAMES[num];
  },

  // Store a block kind. `id` may be a name string (converted to a numeric id
  // for the compact grid) or a numeric id directly.
  set(x, y, z, id) {
    if (!isInside(x, y, z)) return;
    const num = typeof id === "number" ? id : CFG.BLOCK_IDS[id];
    this.blocks[this.blockIdx(x, y, z)] = num;
  },

  isSolid(x, y, z) {
    return this.get(x, y, z) !== -1;
  },

  isStable(x, y, z) {
    return this.stable.has(this.blockIdx(x, y, z));
  },

  add(x, y, z, id) {
    if (!isInside(x, y, z)) return;
    const num = typeof id === "number" ? id : CFG.BLOCK_IDS[id];
    const idx = this.blockIdx(x, y, z);
    this.blocks[idx] = num;
    this.stable.add(idx);
  },

  remove(x, y, z) {
    if (!isInside(x, y, z)) return;
    const idx = this.blockIdx(x, y, z);
    this.blocks[idx] = -1;
    this.stable.delete(idx);
  },

  // Sweep solid blocks in a column from the top down, returning the topmost y.
  topOfColumn(x, z) {
    for (let y = CFG.GRID_H - 1; y >= 0; y--) {
      if (this.isSolid(x, y, z)) return y;
    }
    return -1;
  },

  // Number of solid blocks in a column (for integrity counting).
  columnHeight(x, z) {
    let n = 0;
    for (let y = 0; y < CFG.GRID_H; y++) {
      if (this.isSolid(x, y, z)) n++;
    }
    return n;
  },

  // Total solid blocks on the "side shell" used for integrity. The spec says
  // "percent of the side shell that stood when the run began". We track the
  // initial shell count in the game and compare here.
  shellBlockCount() {
    // Side shell = all solid blocks that are NOT the topmost exposed top surface
    // and not buried underground? Keep it simple: count solid blocks in the ring
    // columns that form the rim. We'll compute initial vs current in game.js.
    // For now, return a stable baseline computed at init time.
    return this.shellBaseline;
  },

  // Build the island from the seed.
  buildIsland(seed) {
    const rnd = mulberry32(seed);

    // Island centre at (8, 24) so all 8 spurs fit inside the 64-deep grid.
    // (8, 8) would push the -Z spur out of bounds. The spec's shot builds a
    // bridge to the -Z spur at y=18, so we keep that spur in-bounds.
    const cx = 8;
    const cz = 24;
    const radius = CFG.ISLAND_RADIUS;

    // Precompute a stable seed-derived baseline for the shell.
    // We'll count shell blocks after building the island.

    // Determine the top of the island — grass top near y=23.
    const topY = CFG.ISLAND_TOP;

    // Lay down the dome.
    for (let x = 0; x < CFG.GRID_W; x++) {
      for (let z = 0; z < CFG.GRID_D; z++) {
        const dist = islandDist(x, z);
        if (dist > radius + 2) continue; // outside the island body

        // Noise-driven radius wobble — the dome is lumpy.
        const noiseVal = fractalNoise2D(x * 0.08 + seed * 0.01, z * 0.08 + seed * 0.01, 3, 2, 0.5);
        const wobble = (noiseVal - 0.5) * 3.0; // ±1.5 blocks

        const effectiveRadius = radius + wobble;

        if (dist > effectiveRadius) continue;

        // Height profile: grass top near centre, dropping toward the rim.
        const t = Math.min(dist / (radius + 0.01), 1.0);
        // Top is near y=23; rim drops 4.5 blocks toward the edge.
        const rimDrop = CFG.RIM_DROP;
        const baseHeight = topY - t * rimDrop;

        // Add gentle hills on the top.
        const hillNoise = fractalNoise2D(x * 0.15 + seed * 7.3, z * 0.15 + seed * 11.1, 2, 2, 0.5);
        const hill = (hillNoise - 0.5) * 1.2;
        let yTop = Math.floor(baseHeight + hill);

        // Clamp to grid.
        yTop = Math.max(1, Math.min(CFG.GRID_H - 1, yTop));

        // Build the column from bedrock up.
        // Underside tapers to a point with rocky teeth.
        const undersideY = Math.max(0, Math.floor((1 - t) * (yTop + 2)));
        for (let y = undersideY; y <= yTop; y++) {
          if (y < 0 || y >= CFG.GRID_H) continue;

          // Determine block kind by layer (names, converted to numeric ids by set).
          const depthFromTop = yTop - y;

          if (depthFromTop === 0) {
            // Grass top.
            this.set(x, y, z, "grass");
          } else if (depthFromTop <= 3) {
            // Dirt under grass, 3 deep.
            this.set(x, y, z, "dirt");
          } else {
            // Stone below.
            this.set(x, y, z, "stone");
          }

          // Moss patches on the grass mid-rim (around t=0.4..0.7).
          if (t > 0.35 && t < 0.75 && depthFromTop === 0) {
            const mossNoise = fractalNoise2D(x * 0.2 + seed * 5.1, z * 0.2 + seed * 9.7, 2, 2, 0.5);
            if (mossNoise > 0.55) {
              this.set(x, y, z, "moss");
            }
          }

          // Crystal veins deep in the stone, below the dirt layer.
          if (depthFromTop > 3) {
            const veinNoise = fractalNoise2D(x * 0.3 + seed * 3.3, z * 0.3 + seed * 17.9, 2, 2, 0.5);
            if (veinNoise > 0.62 && y < yTop - 4) {
              this.set(x, y, z, "crystal");
            }
          }

          // Crystal teeth hanging under the rim — jagged bits under the edge.
          if (t > 0.85 && t < 0.98 && depthFromTop > 2) {
            const teethNoise = fractalNoise2D(x * 0.25 + seed * 2.7, z * 0.25 + seed * 31.1, 1, 2, 0.5);
            if (teethNoise > 0.5) {
              const toothY = Math.max(0, yTop - 2 - Math.floor(teethNoise * 3));
              for (let ty = toothY; ty <= yTop - 1; ty++) {
                if (ty >= 0 && ty < CFG.GRID_H) {
                  this.set(x, ty, z, "crystal");
                }
              }
            }
          }
        }
      }
    }

    // Baseline shell count for integrity tracking — count solid blocks in the
    // outer ring that can crumble (grass/dirt/stone/moss/frond, not player-built).
    this.shellBaseline = this.countShell();
  },

  // 8 crystal spurs — small 3x3 crystal platforms past the island's edge.
  buildSpurs(seed) {
    const cx = 8, cz = 24;
    const radius = CFG.ISLAND_RADIUS;

    for (let i = 0; i < 8; i++) {
      const { dx, dz } = hexHeading(i);

      // Edge of the island (approx) plus the gap.
      const edgeDist = radius + 1.0;
      const spurDist = edgeDist + CFG.SPUR_GAP;

      const sx = Math.round(cx + dx * spurDist);
      const sz = Math.round(cz + dz * spurDist);

      // Build a 3x3 crystal platform at SPUR_HEIGHT.
      const spurY = CFG.SPUR_HEIGHT;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const px = sx + ox;
          const pz = sz + oz;
          if (!isInside(px, spurY, pz)) continue;
          this.add(px, spurY, pz, "crystal");
        }
      }
    }
  },

  // A few trees away from the centre.
  buildTrees(seed) {
    const rnd = mulberry32(seed + 12345);
    const cx = 8, cz = 24;
    const radius = CFG.ISLAND_RADIUS;

    // Up to 5 trees, away from centre (t > 0.4) so spawn stays open.
    const candidates = [];
    for (let attempt = 0; attempt < 40; attempt++) {
      const angle = rnd() * Math.PI * 2;
      const dist = 6 + rnd() * (radius - 6);
      const tx = Math.round(cx + Math.cos(angle) * dist);
      const tz = Math.round(cz + Math.sin(angle) * dist);
      if (!isInside(tx, 0, tz)) continue;
      const d = islandDist(tx, tz);
      if (d < 5) continue; // keep centre open
      candidates.push({ tx, tz });
    }

    // Take up to 5, in random order.
    candidates.sort(() => rnd() - 0.5);
    const toBuild = candidates.slice(0, 5);

    for (const { tx, tz } of toBuild) {
      const topY = this.topOfColumn(tx, tz);
      if (topY < 1) continue;

      // Timber trunk 4-6 high.
      const height = 4 + Math.floor(rnd() * 3);
      for (let h = 0; h < height; h++) {
        const y = topY + 1 + h;
        if (y >= CFG.GRID_H) break;
        this.add(tx, y, tz, "timber");
      }

      // Leaf crown — a small cluster of fronds around the top.
      const crownY = topY + 1 + height;
      for (let lx = -2; lx <= 2; lx++) {
        for (let lz = -2; lz <= 2; lz++) {
          if (Math.abs(lx) + Math.abs(lz) > 3) continue;
          const fy = crownY + Math.floor(rnd() * 2);
          if (fy >= CFG.GRID_H) continue;
          if (!this.isSolid(tx + lx, fy, tz + lz)) {
            this.add(tx + lx, fy, tz + lz, "frond");
          }
        }
      }
    }
  },

  // Count solid blocks in the outer rim that are NOT stable (player/crystal).
  countShell() {
    let n = 0;
    const cx = 8, cz = 24;
    const radius = CFG.ISLAND_RADIUS;
    for (let x = 0; x < CFG.GRID_W; x++) {
      for (let z = 0; z < CFG.GRID_D; z++) {
        const dist = islandDist(x, z);
        // Only count rim ring: just outside the main body but still near.
        if (dist < radius - 1 || dist > radius + 3) continue;
        if (this.isSolid(x, 0, z)) {
          // Count this column's solid blocks that are NOT stable.
          for (let y = 0; y < CFG.GRID_H; y++) {
            if (this.isSolid(x, y, z) && !this.isStable(x, y, z)) {
              n++;
            }
          }
        }
      }
    }
    return n;
  },

  // Update shell baseline is called after a run to recompute; for now we keep
  // the initial count.
  recomputeShellBaseline() {
    this.shellBaseline = this.countShell();
  },
};
