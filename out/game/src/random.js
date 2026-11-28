// Seeded randomness and smooth value noise, so a ?seed=N always grows the same island and the
// same procedural textures. No global Math.random anywhere in the game.

/** Mulberry32: a small, fast, seeded generator returning floats in [0, 1). */
export function createRandom(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (min, max) => min + next() * (max - min);
  next.int = (min, max) => Math.floor(next.range(min, max + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.chance = (p) => next() < p;
  return next;
}

/** A stable hash of three integers to [0, 1), used as the lattice of the value noise. */
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const fade = (t) => t * t * (3 - 2 * t);

/** Smooth 2D value noise in [0, 1) with the given lattice scale; octaves stack detail on it. */
export function noise2(seed, x, z, scale = 8, octaves = 2) {
  let value = 0;
  let weight = 0;
  let amp = 1;
  let freq = 1 / scale;
  for (let o = 0; o < octaves; o += 1) {
    const fx = x * freq;
    const fz = z * freq;
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const tx = fade(fx - x0);
    const tz = fade(fz - z0);
    const a = hash3(x0, z0, seed + o * 97);
    const b = hash3(x0 + 1, z0, seed + o * 97);
    const c = hash3(x0, z0 + 1, seed + o * 97);
    const d = hash3(x0 + 1, z0 + 1, seed + o * 97);
    const top = a + (b - a) * tx;
    const bottom = c + (d - c) * tx;
    value += (top + (bottom - top) * tz) * amp;
    weight += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / weight;
}
