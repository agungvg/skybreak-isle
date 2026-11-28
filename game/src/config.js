// Skybreak Isle — tuning numbers and block definitions
// Plain static game; no build step. All behaviour lives in spec.

const CFG = {
  // Fixed-step loop
  STEP: 1 / 60,

  // Voxel grid (world units, block-sized)
  GRID_W: 64,
  GRID_H: 40,
  GRID_D: 64,

  // Rendered chunk columns (each column = 8x8 blocks by default)
  CHUNK_COLS: 8,

  // Island geometry (in block units)
  ISLAND_RADIUS: 16.5,
  ISLAND_TOP: 23,
  RIM_DROP: 4.5,          // how far the rim drops toward the edge
  SPUR_GAP: 7,            // blocks between island edge and a spur
  SPUR_HEIGHT: 18,        // top of the 3x3 crystal spur platform

  // Block kinds (definitions + drops + stable flag)
  // Block kind definitions. id is the human-readable name (also used as the
  // string key everywhere in game logic). The mesher stores a compact numeric
  // id in the Int32 grid; BLOCK_IDS maps name -> number, BLOCK_NAMES maps
  // number -> name.
  BLOCKS: {
    grass: {
      id: "grass",
      name: "Grass",
      drops: "dirt",     // mined grass drops dirt
      stable: false,
    },
    dirt: {
      id: "dirt",
      name: "Dirt",
      drops: "dirt",
      stable: false,
    },
    stone: {
      id: "stone",
      name: "Stone",
      drops: "stone",
      stable: false,
    },
    moss: {
      id: "moss",
      name: "Moss",
      drops: "moss",
      stable: false,
    },
    timber: {
      id: "timber",
      name: "Timber",
      drops: "timber",
      stable: true,     // player-placed timber is stable (spec: placed blocks never crumble)
    },
    frond: {
      id: "frond",
      name: "Frond",
      drops: "frond",
      stable: false,
    },
    crystal: {
      id: "crystal",
      name: "Crystal",
      drops: "crystal",
      stable: true,     // crystal spurs never crumble
    },
  },
  // Compact numeric ids for the Int32 voxel grid (mesher-facing).
  BLOCK_IDS: {
    grass: 0,
    dirt: 1,
    stone: 2,
    moss: 3,
    timber: 4,
    frond: 5,
    crystal: 6,
  },
  // Reverse map: numeric id -> name. Index 0..6.
  BLOCK_NAMES: ["grass", "dirt", "stone", "moss", "timber", "frond", "crystal"],

  // Hotbar order (keys 1-6) and starting inventories
  // Hotbar order (block names, used as CFG.BLOCKS keys everywhere).
  HOTBAR: ["dirt", "stone", "moss", "timber", "frond", "crystal"],
  START_INVENTORY: {
    dirt: 32,
    stone: 14,
    moss: 10,
    timber: 10,
    frond: 8,
    crystal: 4,
  },

  // Goal
  SHARD_GOAL: 8,

  // Player physics
  PLAYER_WIDTH: 0.6,
  PLAYER_HEIGHT: 1.8,
  PLAYER_EYE: 1.62,
  PLAYER_WALK: 5.2,
  PLAYER_SPRINT: 8.2,
  PLAYER_JUMP: 8.9,
  GRAVITY: 27,
  TERMINAL_VEL: 34,
  PLAYER_REACH: 6.2,

  // Mining / placing cadence
  MINE_INTERVAL: 0.2,
  PLACE_INTERVAL: 0.16,

  // Crumble tuning
  CRUMBLE_FIRST_WAVE: 7,     // seconds until first wave
  CRUMBLE_INTERVAL: 2.6,     // base interval between waves
  CRUMBLE_MIN_INTERVAL: 0.9, // never faster than this
  CRUMBLE_SHAKE_BEFORE_FALL: 1.9, // seconds of shaking before a cracked block falls
  CRUMBLE_COLUMNS_BASE: 2,   // columns cracked per wave at t=0
  CRUMBLE_COLUMNS_PER_42S: 1, // extra columns per 42 s
  CRUMBLE_COLUMNS_TOP: 3,    // cracks up to this many blocks per column
  CRUMBLE_SPEED_FACTOR_PER_SHARD: 0.88, // interval multiplier per collected shard
  CRUMBLE_SPEED_TIME_FACTOR: 0.997,     // interval multiplier per second elapsed

  // Shard behaviour
  SHARD_HOVER: 1.25,      // height above its spur
  SHARD_COLLECT_RADIUS: 1.7,

  // Sky / atmosphere
  SKY_TOP: new THREE.Color(0x2a5b8f),    // deep blue overhead
  SKY_HORIZON: new THREE.Color(0xcdd8e6),// pale horizon
  SKY_GLOW: new THREE.Color(0xf2c98a),   // warm glow band
  SUNGLARE_STRENGTH: 1.6,
  FOG_NEAR: 62,
  FOG_FAR: 190,

  // Camera
  FOV: 74,
  FAR_PLANE: 420,

  // LocalStorage key for best (fastest) completed run
  BEST_KEY: "skybreak_isle_best_time",
};

export { CFG };
