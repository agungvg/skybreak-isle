// Skybreak Isle — seeded RNG (mulberry32) + smooth 2D value noise.
// No Math.random anywhere in game logic.

// mulberry32 — a small, fast, well-behaved seeded PRNG.
export function mulberry32(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// integer hash for value noise — wrap a 32-bit hash into 0..1.
function hash2D(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ (y | 0);
  h = Math.imul(h ^ (h >>> 13), 1274328723);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

// smoothstep
function smooth(t) {
  return t * t * (3 - 2 * t);
}

// 2D value noise — continuous, 0..1, deterministic for integer coords.
// Samples at the four corners of the unit cell and bilinearly blends.
export function valueNoise2D(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  const n00 = hash2D(ix, iy);
  const n10 = hash2D(ix + 1, iy);
  const n01 = hash2D(ix, iy + 1);
  const n11 = hash2D(ix + 1, iy + 1);

  const sx = smooth(fx);
  const sy = smooth(fy);

  const top = n00 + (n10 - n00) * sx;
  const bot = n01 + (n11 - n01) * sx;
  return top + (bot - top) * sy;
}

// fractal value noise — a few octaves, each halved in amplitude and doubled in frequency.
export function fractalNoise2D(x, y, octaves = 3, lacunarity = 2, gain = 0.5) {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxAmp = 0;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise2D(x * frequency, y * frequency);
    maxAmp += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }
  return value / maxAmp;
}

// A helper that derives a deterministic float from a seed+index for "dice" rolls
// that need to be stable for a given seed but varied across the island.
export function dice(seed, index) {
  const rnd = mulberry32(seed + Math.imul(index | 0, 0x9e3779b1));
  return rnd();
}
