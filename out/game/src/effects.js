// Everything that moves but is not the terrain: the spinning sky-shards and their glow, the shaking
// crack overlay on rim blocks about to fall, the debris of crumbled and mined blocks, and the
// wireframe highlight on the block under the crosshair. Meshes are pooled and reused.
import { BLOCKS, SHARD } from './config.js';

const THREE = window.THREE;

export function createEffects(scene, textures) {
  const group = new THREE.Group();
  scene.add(group);

  const shardGeo = new THREE.OctahedronGeometry(0.34, 0);
  const shardMat = new THREE.MeshBasicMaterial({ color: 0xcdfbff });
  const ringGeo = new THREE.TorusGeometry(0.52, 0.028, 5, 22);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x89f3ff, transparent: true, opacity: 0.55, depthWrite: false });
  const glowMat = new THREE.SpriteMaterial({
    map: textures.glow,
    color: 0x9df6ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const shardViews = [];

  /** One glowing shard per uncollected entry in world.shards. */
  function addShards(world) {
    world.shards.forEach((shard, i) => {
      const holder = new THREE.Group();
      holder.position.set(shard.x, shard.y, shard.z);
      const body = new THREE.Mesh(shardGeo, shardMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = 1.15;
      const glow = new THREE.Sprite(glowMat);
      glow.scale.set(2.6, 2.6, 1);
      holder.add(body);
      holder.add(ring);
      holder.add(glow);
      group.add(holder);
      shardViews.push({ holder, body, ring, shard, index: i, collected: false });
    });
  }

  const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
  const debrisMats = new Map();
  const debris = [];

  function materialFor(type) {
    if (!debrisMats.has(type)) {
      const color = BLOCKS[type] ? BLOCKS[type].color : 0xffffff;
      debrisMats.set(type, new THREE.MeshLambertMaterial({ color }));
    }
    return debrisMats.get(type);
  }

  function spawnChip(x, y, z, type, size, vx, vy, vz, life) {
    let piece = debris.find((d) => !d.alive);
    if (!piece) {
      const mesh = new THREE.Mesh(debrisGeo, materialFor(type));
      group.add(mesh);
      piece = { mesh, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size, spin: 0 };
      debris.push(piece);
    }
    piece.mesh.material = materialFor(type);
    piece.mesh.position.set(x, y, z);
    piece.mesh.scale.setScalar(size);
    piece.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    piece.vx = vx;
    piece.vy = vy;
    piece.vz = vz;
    piece.life = life;
    piece.max = life;
    piece.size = size;
    piece.spin = 2 + Math.random() * 4;
    piece.alive = true;
    piece.mesh.visible = true;
  }

  /** A block crumbled off the rim: a handful of chunks tumbling into the void. */
  function spawnCrumble(x, y, z, type) {
    for (let i = 0; i < 5; i += 1) {
      spawnChip(
        x + 0.2 + Math.random() * 0.6,
        y + 0.2 + Math.random() * 0.6,
        z + 0.2 + Math.random() * 0.6,
        type,
        0.22 + Math.random() * 0.18,
        (Math.random() - 0.5) * 2.4,
        0.4 + Math.random() * 1.2,
        (Math.random() - 0.5) * 2.4,
        1.6 + Math.random() * 0.8,
      );
    }
  }

  /** A mined block: a quick burst around the hole. */
  function spawnBreak(x, y, z, type) {
    for (let i = 0; i < 8; i += 1) {
      spawnChip(
        x + 0.5,
        y + 0.5,
        z + 0.5,
        type,
        0.14 + Math.random() * 0.1,
        (Math.random() - 0.5) * 4.2,
        Math.random() * 3.2,
        (Math.random() - 0.5) * 4.2,
        0.6 + Math.random() * 0.3,
      );
    }
  }

  /** A collected shard: a bright, slow burst that reads as a reward. */
  function collectShard(index) {
    const view = shardViews[index];
    if (!view) return;
    view.collected = true;
    view.holder.visible = false;
    const p = view.holder.position;
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2;
      spawnChip(
        p.x,
        p.y,
        p.z,
        7,
        0.12 + Math.random() * 0.1,
        Math.cos(angle) * (1.5 + Math.random() * 2),
        0.8 + Math.random() * 2.6,
        Math.sin(angle) * (1.5 + Math.random() * 2),
        1.1,
      );
    }
  }

  const crackGeo = new THREE.BoxGeometry(1.004, 1.004, 1.004);
  const crackViews = new Map();

  /** Keep the shake-and-crack overlay in step with the world's cracking blocks. */
  function syncCracks(world, now) {
    for (const [index, crack] of world.cracks) {
      let view = crackViews.get(index);
      if (!view) {
        const material = new THREE.MeshBasicMaterial({
          map: textures.crack,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          color: 0x11161a,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        const mesh = new THREE.Mesh(crackGeo, material);
        group.add(mesh);
        view = { mesh, material };
        crackViews.set(index, view);
      }
      const x = index % world.sx;
      const z = Math.floor(index / world.sx) % world.sz;
      const y = Math.floor(index / (world.sx * world.sz));
      const progress = Math.min(1, (now - crack.start) / 1.9);
      const shake = Math.min(1, progress * 1.4) * 0.045;
      view.mesh.position.set(
        x + 0.5 + Math.sin(now * 46 + crack.seed) * shake,
        y + 0.5 + Math.cos(now * 39 + crack.seed) * shake,
        z + 0.5 + Math.sin(now * 51 + crack.seed * 2) * shake,
      );
      view.material.opacity = 0.25 + progress * 0.7;
    }
    for (const [index, view] of crackViews) {
      if (world.cracks.has(index)) continue;
      group.remove(view.mesh);
      view.material.dispose();
      crackViews.delete(index);
    }
  }

  const highlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)),
    new THREE.LineBasicMaterial({ color: 0xfdfff2, transparent: true, opacity: 0.55 }),
  );
  highlight.visible = false;
  group.add(highlight);

  function setTarget(hit) {
    if (!hit) {
      highlight.visible = false;
      return;
    }
    highlight.visible = true;
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  }

  function update(dt, now) {
    for (const view of shardViews) {
      if (view.collected) continue;
      view.holder.position.y = view.shard.y + Math.sin(now * 1.7 + view.shard.phase) * SHARD.bob;
      view.body.rotation.y = now * SHARD.spin + view.shard.phase;
      view.body.rotation.x = Math.sin(now * 0.9 + view.shard.phase) * 0.35;
      view.ring.rotation.z = now * 0.8 + view.shard.phase;
      view.ring.rotation.y = now * 0.5;
    }
    for (const piece of debris) {
      if (!piece.alive) continue;
      piece.life -= dt;
      if (piece.life <= 0) {
        piece.alive = false;
        piece.mesh.visible = false;
        continue;
      }
      piece.vy -= 21 * dt;
      piece.mesh.position.x += piece.vx * dt;
      piece.mesh.position.y += piece.vy * dt;
      piece.mesh.position.z += piece.vz * dt;
      piece.mesh.rotation.x += piece.spin * dt;
      piece.mesh.rotation.z += piece.spin * 0.7 * dt;
      const fade = piece.life < 0.35 ? piece.life / 0.35 : 1;
      piece.mesh.scale.setScalar(piece.size * fade);
    }
  }

  function clear() {
    scene.remove(group);
    for (const piece of debris) piece.mesh.geometry.dispose();
    debrisGeo.dispose();
    shardGeo.dispose();
    ringGeo.dispose();
    for (const view of crackViews.values()) view.material.dispose();
    crackViews.clear();
    for (const mat of debrisMats.values()) mat.dispose();
    debrisMats.clear();
    shardMat.dispose();
    ringMat.dispose();
    glowMat.dispose();
  }

  return { addShards, syncCracks, spawnCrumble, spawnBreak, collectShard, setTarget, update, clear };
}
