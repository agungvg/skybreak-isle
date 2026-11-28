// Turns the voxel grid into chunk meshes: only faces with air beside them are emitted, each corner
// gets a little ambient occlusion, and every face is shaded by its direction so the blocky shapes
// read even at a distance. One mesh per 8 x 8 column chunk, rebuilt only when that chunk changes.
import { B, BLOCKS, CHUNK } from './config.js';
import { tileUV } from './textures.js';

const THREE = window.THREE;

// Corner offsets are counter-clockwise seen from outside, so the two triangles face outwards.
// ta / tb name the two axes of the face; shade darkens the faces away from the sun.
const FACES = [
  { n: [1, 0, 0], ta: 1, tb: 2, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.86 },
  { n: [-1, 0, 0], ta: 1, tb: 2, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.78 },
  { n: [0, 1, 0], ta: 0, tb: 2, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.0 },
  { n: [0, -1, 0], ta: 0, tb: 2, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.52 },
  { n: [0, 0, 1], ta: 0, tb: 1, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.94 },
  { n: [0, 0, -1], ta: 0, tb: 1, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.68 },
];

function vertexAO(sideA, sideB, corner) {
  if (sideA && sideB) return 0.34;
  return 1 - 0.2 * (sideA + sideB + corner);
}

/**
 * The mesher owns the chunk meshes. `update()` consumes the world's dirty chunks and rebuilds
 * them; call it once per frame. `dispose()` frees every geometry (used on restart).
 */
export function createMesher(scene, world, material) {
  const span = Math.ceil(world.sx / CHUNK);
  const meshes = [];
  const group = new THREE.Group();
  scene.add(group);

  function solidAt(x, y, z) {
    return world.solid(x, y, z) ? 1 : 0;
  }

  function buildChunk(cx, cz) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    const indices = [];
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    const x1 = Math.min(x0 + CHUNK, world.sx);
    const z1 = Math.min(z0 + CHUNK, world.sz);

    for (let x = x0; x < x1; x += 1) {
      for (let z = z0; z < z1; z += 1) {
        for (let y = 0; y < world.sy; y += 1) {
          const type = world.get(x, y, z);
          if (type === B.AIR) continue;
          const tiles = BLOCKS[type].tiles;
          for (const face of FACES) {
            const [nx, ny, nz] = face.n;
            if (world.solid(x + nx, y + ny, z + nz)) continue;
            const base = positions.length / 3;
            for (let c = 0; c < 4; c += 1) {
              const offset = face.corners[c];
              const wx = x + offset[0];
              const wy = y + offset[1];
              const wz = z + offset[2];
              positions.push(wx - x0, wy, wz - z0);
              normals.push(nx, ny, nz);
              // Ambient occlusion from the three blocks that meet this corner on the air side.
              const signA = offset[face.ta] ? 1 : -1;
              const signB = offset[face.tb] ? 1 : -1;
              const stepA = [0, 0, 0];
              stepA[face.ta] = signA;
              const stepB = [0, 0, 0];
              stepB[face.tb] = signB;
              const ax = x + nx + stepA[0];
              const ay = y + ny + stepA[1];
              const az = z + nz + stepA[2];
              const bx = x + nx + stepB[0];
              const by = y + ny + stepB[1];
              const bz = z + nz + stepB[2];
              const oc = vertexAO(
                solidAt(ax, ay, az),
                solidAt(bx, by, bz),
                solidAt(ax + stepB[0], ay + stepB[1], az + stepB[2]),
              );
              const shade = face.shade * oc;
              colors.push(shade, shade, shade);
              // Atlas tile: top / side / bottom, with the face's own axis as texture coordinates.
              const tile = ny > 0 ? tiles[0] : ny < 0 ? tiles[2] : tiles[1];
              const uv = tileUV(tile);
              const u = offset[face.ta] ? uv.u1 : uv.u0;
              const v = offset[face.tb] ? uv.v1 : uv.v0;
              uvs.push(u, v);
            }
            indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();

    const key = cz * span + cx;
    let mesh = meshes[key];
    if (!mesh) {
      mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x0, 0, z0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      meshes[key] = mesh;
      group.add(mesh);
    } else {
      mesh.geometry.dispose();
      mesh.geometry = geometry;
    }
  }

  function rebuildAll() {
    for (let cz = 0; cz < span; cz += 1) {
      for (let cx = 0; cx < span; cx += 1) buildChunk(cx, cz);
    }
  }

  function update() {
    const dirty = world.takeDirty();
    for (const key of dirty) {
      buildChunk(key % span, Math.floor(key / span));
    }
  }

  function dispose() {
    for (const mesh of meshes) {
      if (!mesh) continue;
      mesh.geometry.dispose();
      group.remove(mesh);
    }
    meshes.length = 0;
    scene.remove(group);
  }

  rebuildAll();
  return { group, update, dispose, rebuildAll };
}
