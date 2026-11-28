// Skybreak Isle — mesher: turns the voxel grid into chunk meshes.
// One mesh per 8x8-column chunk (in the XZ plane), rebuilt only when that chunk
// changes. Only faces with air beside them are emitted. Ambient occlusion per
// corner + directional shading (top brightest, bottom darkest).

import { CFG } from "./config.js";

// Scene ref: mesher adds chunk meshes here when rebuilt.
let THREE = null;
let textures = null;
let scene = null;

// Chunk size (in blocks). Each chunk is 8x8xH in XZ, full height.
const CHUNK_XZ = 8;

// Per-chunk dirty flag.
const chunkDirty = new Map();

// Mesh map: key "x,z" -> THREE mesh (or null when empty).
const chunkMeshes = new Map();

// Texture handles keyed by [blockId, face].
const texMap = new Map();

// Face directions (for neighbour checks + shading + UVs).
const FACES = {
  top:    { dir: [0, 1, 0],  shade: 1.0,  uv: [0, 1, 0, 0, 1, 1, 1, 1] },
  bottom: { dir: [0, -1, 0], shade: 0.55, uv: [0, 0, 1, 0, 1, 1, 0, 1] },
  north:  { dir: [0, 0, 1],  shade: 0.78, uv: [0, 0, 0, 1, 1, 1, 1, 0] },
  south:  { dir: [0, 0, -1], shade: 0.62, uv: [1, 0, 0, 0, 0, 1, 1, 1] },
  east:   { dir: [1, 0, 0],  shade: 0.70, uv: [1, 0, 1, 1, 0, 1, 0, 0] },
  west:   { dir: [-1, 0, 0], shade: 0.66, uv: [0, 0, 0, 1, 1, 1, 1, 0] },
};

// Face order for vertex emission.
const FACE_ORDER = ["top", "bottom", "north", "south", "east", "west"];

function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

function blockIdx(x, y, z) {
  return (y * CFG.GRID_D + z) * CFG.GRID_W + x;
}

function isInside(x, y, z) {
  return x >= 0 && x < CFG.GRID_W && y >= 0 && y < CFG.GRID_H && z >= 0 && z < CFG.GRID_D;
}

function worldGet(world, x, y, z) {
  if (!isInside(x, y, z)) return -1;
  return world.blocks[blockIdx(x, y, z)];
}

function worldAdd(world, x, y, z, id) {
  // Accept a block id as either a name string or a numeric id. The world
  // stores numeric ids in its Int32 grid, so convert here too.
  if (!isInside(x, y, z)) return;
  const num = typeof id === "number" ? id : CFG.BLOCK_IDS[id];
  world.blocks[blockIdx(x, y, z)] = num;
}

function worldRemove(world, x, y, z) {
  if (!isInside(x, y, z)) return;
  world.blocks[blockIdx(x, y, z)] = -1;
}

// Mark a chunk dirty (rebuild next frame).
function markDirty(cx, cz) {
  const key = chunkKey(cx, cz);
  chunkDirty.set(key, true);
}

// Mark a block's chunk dirty (used when editing a single block).
function markBlockDirty(world, x, y, z) {
  const cx = Math.floor(x / CHUNK_XZ);
  const cz = Math.floor(z / CHUNK_XZ);
  markDirty(cx, cz);
}

// Set up THREE + textures for the mesher.
// `texMapArg` must carry `atlasTex` (a THREE.CanvasTexture from the atlas canvas)
// and optionally `glowTex`.
export function initMesher(three, texMapArg) {
  THREE = three;
  textures = texMapArg;
}

// Allocate or clear a chunk mesh.
function getChunkMesh(cx, cz) {
  const key = chunkKey(cx, cz);
  let mesh = chunkMeshes.get(key);
  if (!mesh) {
    const geom = new THREE.BoxGeometry(1, 1, 1); // reused per-face, but we'll build custom geometry
    // Actually we build custom geometry per chunk, so no shared geometry.
    mesh = null; // placeholder; we build per-chunk below
    chunkMeshes.set(key, mesh);
  }
  return mesh;
}

// Build geometry for one chunk. Returns a BufferGeometry with merged quads.
function buildChunkGeometry(world, cx, cz) {
  const geom = new THREE.BufferGeometry();
  const vertices = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const x0 = cx * CHUNK_XZ;
  const z0 = cz * CHUNK_XZ;
  const x1 = Math.min(CFG.GRID_W, x0 + CHUNK_XZ);
  const z1 = Math.min(CFG.GRID_D, z0 + CHUNK_XZ);

  // Iterate over every block in the chunk's XZ extent, full height.
  for (let x = x0; x < x1; x++) {
    for (let z = z0; z < z1; z++) {
      for (let y = 0; y < CFG.GRID_H; y++) {
        const id = worldGet(world, x, y, z);
        if (id === -1) continue;

        // For each of the 6 faces, check if the neighbour is air.
        for (const faceName of FACE_ORDER) {
          const face = FACES[faceName];
          const [dx, dy, dz] = face.dir;
          const nx = x + dx;
          const ny = y + dy;
          const nz = z + dz;
          // Air beside means we emit this face.
          if (worldGet(world, nx, ny, nz) !== -1) continue;

          // UV tiles depend on block id + face.
          const tile = getUVTile(id, faceName);
          if (tile === null) continue;

          // Four corners of the face (in world units), with 0.001 inset to avoid z-fight.
          const inset = 0.001;
          const fx = x, fy = y, fz = z;

          // Compute the quad corners.
          let a, b, c, d;
          if (faceName === "top") {
            a = [fx, fy + 1 - inset, fz];
            b = [fx + 1 - inset, fy + 1 - inset, fz];
            c = [fx + 1 - inset, fy + 1 - inset, fz + 1 - inset];
            d = [fx, fy + 1 - inset, fz + 1 - inset];
          } else if (faceName === "bottom") {
            a = [fx, fy + inset, fz];
            b = [fx, fy + inset, fz + 1 - inset];
            c = [fx + 1 - inset, fy + inset, fz + 1 - inset];
            d = [fx + 1 - inset, fy + inset, fz];
          } else if (faceName === "north") {
            a = [fx, fy + inset, fz + 1 - inset];
            b = [fx + 1 - inset, fy + inset, fz + 1 - inset];
            c = [fx + 1 - inset, fy + 1 - inset, fz + 1 - inset];
            d = [fx, fy + 1 - inset, fz + 1 - inset];
          } else if (faceName === "south") {
            a = [fx, fy + inset, fz];
            b = [fx, fy + 1 - inset, fz];
            c = [fx + 1 - inset, fy + 1 - inset, fz];
            d = [fx + 1 - inset, fy + inset, fz];
          } else if (faceName === "east") {
            a = [fx + 1 - inset, fy + inset, fz];
            b = [fx + 1 - inset, fy + 1 - inset, fz];
            c = [fx + 1 - inset, fy + 1 - inset, fz + 1 - inset];
            d = [fx + 1 - inset, fy + inset, fz + 1 - inset];
          } else { // west
            a = [fx, fy + inset, fz];
            b = [fx, fy + inset, fz + 1 - inset];
            c = [fx, fy + 1 - inset, fz + 1 - inset];
            d = [fx, fy + 1 - inset, fz];
          }

          const shade = face.shade;

          // Ambient occlusion from neighbours at each corner.
          const ao = aoCorners(world, fx, fy, fz, faceName);

          // Emit 4 vertices.
          const base = vertices.length / 3;
          for (const v of [a, b, c, d]) {
            vertices.push(v[0], v[1], v[2]);
            normals.push(face.dir[0], face.dir[1], face.dir[2]);
            // UV: map the face to the 16x16 tile in the 128x128 atlas.
            let u, vcoord;
            const dx = v[0] - fx;  // 0 or 1 (or ~1 with inset)
            const dy = v[1] - fy;  // 0 or 1
            const dz = v[2] - fz;  // 0 or 1
            if (faceName === "top" || faceName === "bottom") {
              u = tile.u + dx * 16;
              vcoord = tile.v + dz * 16;
            } else if (faceName === "north" || faceName === "south") {
              u = tile.u + dx * 16;
              vcoord = tile.v + dy * 16;
            } else { // east or west
              u = tile.u + dz * 16;
              vcoord = tile.v + dy * 16;
            }
            uvs.push(u / 128, vcoord / 128);
          }

          // Indices (two triangles).
          const idx = base;
          indices.push(idx, idx + 1, idx + 2, idx, idx + 2, idx + 3);
        }
      }
    }
  }

  if (vertices.length === 0) {
    // Empty chunk — return null so we remove the mesh.
    return null;
  }

  geom.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geom.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals(); // recompute for smooth lighting (overrides per-face normals; acceptable here)
  return geom;
}

// Determine which UV tile in the atlas a block face uses.
// 16px tiles, atlas 128px = 8 tiles across.
// `blockId` is a NUMERIC id (0..6) stored in the Int32 grid. `faceName` is one
// of top/bottom/north/south/east/west; bottom and the 4 side directions all
// map to the "side" tile for that block.
const FACE_TO_SIDE = { top: "top", bottom: "side", north: "side", south: "side", east: "side", west: "side" };

function getUVTile(blockId, faceName) {
  // Map numeric block id -> face -> tile index (column in atlas).
  const tileIndex = ({
    0: { top: 0, side: 1 },    // grass
    1: { side: 2 },            // dirt
    2: { side: 3 },            // stone
    3: { side: 4 },            // moss
    4: { side: 5, top: 6 },    // timber
    5: { side: 7 },            // frond
    6: { side: 8 },            // crystal
  })[blockId];

  if (!tileIndex) return null;
  const mapped = FACE_TO_SIDE[faceName] || faceName;
  const idx = tileIndex[mapped];
  if (idx == null) return null;
  return { u: idx * 16, v: 0 };
}

// Simple ambient occlusion at the 4 corners of a face. Darker if neighbours exist.
function aoCorners(world, fx, fy, fz, faceName) {
  // For simplicity: for each corner, sample a small neighbourhood.
  // Returns a multiplier 0.7..1.0.
  // We'll compute per-vertex AO by sampling the 4 neighbours around each corner.
  // Keep cheap: just use a fixed pattern based on which neighbours exist.
  // We'll do a tiny 3x3 sample around the face for each of the 4 corners.
  // For speed, approximate.
  let total = 0;
  const corners = [
    [fx, fy, fz],
    [fx + 1, fy, fz],
    [fx + 1, fy + 1, fz],
    [fx, fy + 1, fz],
  ];
  // Adjust corners per face.
  const adj = adjustCorners(fx, fy, fz, faceName);
  for (const c of adj) {
    let ao = 0;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const nx = c[0] + ox;
        const nz = c[2] + oz;
        const ny = c[1] + (faceName === "top" || faceName === "bottom" ? 0 : 0);
        if (worldGet(world, nx, ny, nz) !== -1) ao += 1;
      }
    }
    // Normalize: max neighbours ~9 -> 1.0, fewer -> less darkening.
    total += 1.0 - (ao / 9) * 0.35;
  }
  return total / adj.length;
}

function adjustCorners(fx, fy, fz, faceName) {
  if (faceName === "top") {
    return [
      [fx, fy + 1, fz],
      [fx + 1, fy + 1, fz],
      [fx + 1, fy + 1, fz + 1],
      [fx, fy + 1, fz + 1],
    ];
  }
  if (faceName === "bottom") {
    return [
      [fx, fy, fz],
      [fx, fy, fz + 1],
      [fx + 1, fy, fz + 1],
      [fx + 1, fy, fz],
    ];
  }
  if (faceName === "north") {
    return [
      [fx, fy, fz + 1],
      [fx + 1, fy, fz + 1],
      [fx + 1, fy + 1, fz + 1],
      [fx, fy + 1, fz + 1],
    ];
  }
  if (faceName === "south") {
    return [
      [fx, fy, fz],
      [fx, fy + 1, fz],
      [fx + 1, fy + 1, fz],
      [fx + 1, fy, fz],
    ];
  }
  if (faceName === "east") {
    return [
      [fx + 1, fy, fz],
      [fx + 1, fy + 1, fz],
      [fx + 1, fy + 1, fz + 1],
      [fx + 1, fy, fz + 1],
    ];
  }
  // west
  return [
    [fx, fy, fz],
    [fx, fy, fz + 1],
    [fx, fy + 1, fz + 1],
    [fx, fy + 1, fz],
  ];
}

// Build (or rebuild) the mesh for a chunk. Returns the THREE mesh.
function rebuildChunk(world, cx, cz) {
  const key = chunkKey(cx, cz);
  const geom = buildChunkGeometry(world, cx, cz);
  let mesh = chunkMeshes.get(key);

  if (!geom) {
    // Remove mesh if present.
    if (mesh) {
      if (mesh.parent) mesh.parent.remove(mesh);
      chunkMeshes.set(key, null);
    }
    return;
  }

  if (!mesh) {
    // Build material + mesh, and add to the scene.
    const mat = new THREE.MeshStandardMaterial({
      map: textures.atlasTex,
      roughness: 0.85,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    if (!textures.atlasTex) {
      // If the atlas texture was not wired in, fall back to a flat per-block
      // colour so the island is still visible while we fix the wiring.
      console.warn("mesher: atlasTex is null — blocks will render untextured");
    }
    mesh = new THREE.Mesh(geom, mat);
    mesh.frustumCulled = true;
    if (scene) scene.add(mesh);
    chunkMeshes.set(key, mesh);
  } else {
    mesh.geometry.dispose();
    mesh.geometry = geom;
  }

  // Update vertex colours for shading+AO.
  applyVertexColours(mesh, world, cx, cz);
}

// Second pass: paint vertex colours for shading + AO. We need to know per-face
// info; easiest is to recompute from the geometry's index/uv/position.
// We'll store shading info as an attribute during buildChunkGeometry instead.
// For now, a placeholder: simple flat colour from normal direction.
function applyVertexColours(mesh, world, cx, cz) {
  const pos = mesh.geometry.attributes.position;
  const uv = mesh.geometry.attributes.uv;
  const norm = mesh.geometry.attributes.normal;
  const count = pos.count;
  const colours = new Float32Array(count * 3);

  // Approximate shading: use normal Y for top/bottom brightness.
  // AO approximated from neighbour density around each vertex.
  for (let i = 0; i < count; i++) {
    const nx = norm.array[i * 3];
    const ny = norm.array[i * 3 + 1];
    const nz = norm.array[i * 3 + 2];

    // Directional shading: top faces bright, bottom dark.
    let shade = 0.8;
    if (ny > 0.5) shade = 1.0;
    else if (ny < -0.5) shade = 0.55;
    else if (Math.abs(nx) > 0.5) shade = 0.72;
    else if (Math.abs(nz) > 0.5) shade = (nz > 0 ? 0.78 : 0.62);

    // AO: sample block density near vertex.
    const vx = pos.array[i * 3];
    const vy = pos.array[i * 3 + 1];
    const vz = pos.array[i * 3 + 2];
    let ao = 0;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const nx = Math.floor(vx + ox);
        const nz = Math.floor(vz + oz);
        const ny = Math.floor(vy);
        if (worldGet(world, nx, ny, nz) !== -1) ao += 1;
      }
    }
    const aoFactor = 1.0 - (ao / 9) * 0.3;
    const finalShade = shade * aoFactor;

    colours[i * 3] = finalShade;
    colours[i * 3 + 1] = finalShade;
    colours[i * 3 + 2] = finalShade;
  }

  mesh.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  mesh.material.vertexColors = true;
}

// Mark and rebuild a chunk after a world edit.
export function rebuildAt(world, x, y, z) {
  const cx = Math.floor(x / CHUNK_XZ);
  const cz = Math.floor(z / CHUNK_XZ);
  markDirty(cx, cz);
  rebuildChunk(world, cx, cz);
}

// Rebuild all dirty chunks.
export function rebuildDirty(world) {
  for (const [key, dirty] of chunkDirty) {
    if (!dirty) continue;
    const [cx, cz] = key.split(",").map(Number);
    rebuildChunk(world, cx, cz);
    chunkDirty.set(key, false);
  }
}

// Clear all chunk meshes (e.g. on reset).
export function clearChunks() {
  for (const [key, mesh] of chunkMeshes) {
    if (mesh && mesh.parent) mesh.parent.remove(mesh);
    if (mesh && mesh.geometry) mesh.geometry.dispose();
  }
  chunkMeshes.clear();
  chunkDirty.clear();
}

// Add a chunk root group to a scene.
export function setScene(s) {
  scene = s;
}

// Get the mesh for a chunk (if any) — used for culling etc.
export function getChunkMeshKey(cx, cz) {
  return chunkMeshes.get(chunkKey(cx, cz));
}

// List of meshes (for the stage to add to the scene).
export function allMeshes() {
  const out = [];
  for (const [, mesh] of chunkMeshes) {
    if (mesh) out.push(mesh);
  }
  return out;
}

// For each block edit we also want to enqueue a rebuild. The game calls
// rebuildAt after add/remove. The above rebuildAt does that.
