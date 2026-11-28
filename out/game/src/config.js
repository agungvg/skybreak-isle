// Every tuning number and block definition for Skybreak Isle in one place: the island's size,
// the block kinds with their atlas tiles and colours, the player's body and speed, the shard goal,
// and how fast the rim cracks and falls away. Blocks are the unit of length, seconds of time.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** The voxel grid: a 64 x 64 footprint, 40 blocks tall. The island floats inside it. */
export const WORLD = { x: 64, y: 40, z: 64 };
/** A rendered mesh covers this many columns in x and z. */
export const CHUNK = 8;

/** Island generation. The top sits near TOP, thinning to a point under the middle. */
export const ISLE = {
  radius: 16.5,
  top: 23,
  rimDrop: 4.5,
  // Wide enough that a sprint-jump cannot clear it: the spurs are reached by building.
  spurGap: 7,
  spurY: 18,
};

/** Block ids. Air is empty; every other id is a solid, mineable block. */
export const B = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  MOSS: 4,
  WOOD: 5,
  LEAF: 6,
  CRYSTAL: 7,
};

/**
 * Each block kind: its display name, its three atlas tiles (top, side, bottom), the colour its
 * debris and HUD icon use, and the block it drops when mined.
 */
export const BLOCKS = [
  null,
  { name: 'Grass', tiles: [0, 1, 2], color: 0x74b95a, drop: B.DIRT },
  { name: 'Dirt', tiles: [2, 2, 2], color: 0x8a5c3b, drop: B.DIRT },
  { name: 'Stone', tiles: [3, 3, 3], color: 0x8b8f96, drop: B.STONE },
  { name: 'Moss', tiles: [4, 4, 4], color: 0x4f7d55, drop: B.MOSS },
  { name: 'Timber', tiles: [6, 5, 6], color: 0x7d5a39, drop: B.WOOD },
  { name: 'Frond', tiles: [7, 7, 7], color: 0x4b9152, drop: B.LEAF },
  { name: 'Crystal', tiles: [8, 8, 8], color: 0x63dbea, drop: B.CRYSTAL },
];

/** The six blocks on the hotbar, in key order 1 to 6, and what a fresh run carries. */
export const HOTBAR = [B.DIRT, B.STONE, B.MOSS, B.WOOD, B.LEAF, B.CRYSTAL];
export const START_COUNTS = { [B.DIRT]: 32, [B.STONE]: 14, [B.MOSS]: 10, [B.WOOD]: 10, [B.LEAF]: 8, [B.CRYSTAL]: 4 };

/** How many sky-shards a run asks for. */
export const GOAL = 8;

/** The player: body size, speeds, jump, gravity and reach. */
export const PLAYER = {
  width: 0.6,
  height: 1.8,
  eye: 1.62,
  walk: 5.2,
  sprint: 8.2,
  accel: 46,
  friction: 12,
  jump: 8.9,
  gravity: 27,
  terminal: 34,
  reach: 6.2,
  breakEvery: 0.2,
  placeEvery: 0.16,
};

/**
 * The twist: natural rim blocks crack, shake, then fall away. Your own blocks never do. A wave
 * carves the top `cluster` blocks off a few rim columns, so the silhouette steps back each time.
 */
export const CRUMBLE = {
  first: 7,
  interval: 2.6,
  minInterval: 0.9,
  crackTime: 1.9,
  perShard: 0.88,
  maxPerWave: 4,
  cluster: 3,
};

/** The shards: how high they hover over a spur, how close counts as collected, and their spin. */
export const SHARD = { hover: 1.25, collect: 1.7, spin: 1.4, bob: 0.18 };

/** Sky and camera. */
export const SKY = {
  top: 0x2f78c4,
  horizon: 0xb9e2f2,
  glow: 0xffe1b0,
  fog: 0xbdddea,
  fogNear: 62,
  fogFar: 190,
  sun: 0xfff0d2,
  fov: 74,
  far: 420,
};

/** localStorage key for the best (fastest) completed run. */
export const BEST_KEY = 'skybreak-isle-best';
