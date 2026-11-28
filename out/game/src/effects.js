// Skybreak Isle — effects: shards, debris pool, crack overlays, crosshair highlight.
// Each uncollected shard is a glowing octahedron with a ring and a glow sprite,
// spinning and bobbing. Collecting bursts bright chips. Mined blocks burst into
// small chips; crumbled rim blocks tumble away as chunks. Debris is pooled and
// reused, falling with gravity, fading out. Cracking rim blocks get a shaking
// dark crack overlay that grows more opaque as the fall approaches. The block
// under the crosshair gets a wireframe highlight box.

import { CFG } from "./config.js";

let THREE = null;
let scene = null;

// ---------- shards ----------

export function makeShardMesh(three) {
  THREE = three;
  const group = new THREE.Group();

  // Core octahedron.
  const geo = new THREE.OctahedronGeometry(0.6, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xc8e0ff,
    emissive: 0x80b0ff,
    emissiveIntensity: 0.8,
    roughness: 0.2,
    metalness: 0.3,
    transparent: true,
    opacity: 1,
  });
  const core = new THREE.Mesh(geo, mat);
  core.castShadow = false;
  group.add(core);

  // Ring.
  const ringGeo = new THREE.TorusGeometry(0.9, 0.06, 8, 24);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xffd89a,
    emissive: 0xffb86a,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.9,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  // Glow sprite.
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 64;
  glowCanvas.height = 64;
  const ctx = glowCanvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,250,220,1)");
  g.addColorStop(0.25, "rgba(255,220,150,0.8)");
  g.addColorStop(0.6, "rgba(255,180,80,0.25)");
  g.addColorStop(1, "rgba(255,160,60,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(glowCanvas);
  tex.needsUpdate = true;
  const glowMat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.8,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.set(3.2, 3.2, 1);
  group.add(glow);

  return group;
}

// Shard state — one per crystal spur.
export function makeShardsStorage() {
  return [];
}

// Add a shard above a spur; the game calls this at init.
export function addShard(shards, meshGroup, x, z, yTop, seed) {
  const g = meshGroup || makeShardMesh(THREE);
  const sx = x;
  const sz = z;
  const sy = yTop + CFG.SHARD_HOVER;
  g.position.set(sx, sy, sz);
  scene.add(g);
  shards.push({
    mesh: g,
    x: sx,
    y: sy,
    z: sz,
    collected: false,
    phase: seed * 1.7 + 0.3,
    bobPhase: seed * 2.1,
    spinSpeed: 1.2 + (seed % 3) * 0.3,
  });
}

// Update shards (bob + spin). Collect if player is close.
export function updateShards(shards, player, dt, collectFn) {
  for (const s of shards) {
    if (s.collected) continue;
    s.bobPhase += dt * 1.6;
    s.phase += dt * s.spinSpeed;
    const bob = Math.sin(s.bobPhase) * 0.18;
    s.mesh.position.y = s.y + bob;
    s.mesh.rotation.y = s.phase;
    s.mesh.rotation.x = Math.sin(s.phase * 0.7) * 0.15;
    // Glow pulse.
    const pulse = 0.7 + Math.sin(s.bobPhase * 1.3) * 0.3;
    s.mesh.children[2].material.opacity = 0.5 + pulse * 0.4;
    // Collect check.
    const dx = player.x - s.x;
    const dz = player.z - s.z;
    const dy = (player.y + CFG.PLAYER_EYE) - s.mesh.position.y;
    if (Math.hypot(dx, dy, dz) < CFG.SHARD_COLLECT_RADIUS) {
      s.collected = true;
      collectFn(s);
    }
  }
}

// Burst effect when a shard is collected.
export function burstChunks(position, color, count) {
  debrisBurst(position, color, count, 5.0, 2.0);
}

// ---------- debris pool ----------

const DEBRIS_POOL_MAX = 400;
const debrisPool = [];

// Lazy geometry + material so we can create the pool after THREE is wired.
let _boxGeo = null;
let _debrisMat = null;

function ensureDebrisGeo(three) {
  if (_boxGeo) return;
  _boxGeo = new three.BoxGeometry(0.2, 0.2, 0.2);
  _debrisMat = new three.MeshStandardMaterial({
    color: 0xcccccc,
    roughness: 0.9,
    metalness: 0,
    transparent: true,
    opacity: 1,
  });
}

function makeDebris(three) {
  ensureDebrisGeo(three);
  const mesh = new three.Mesh(_boxGeo, _debrisMat);
  mesh.visible = false;
  mesh.castShadow = true;
  scene.add(mesh);
  return {
    mesh,
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0,
    rotVx: 0,
    rotVy: 0,
    rotVz: 0,
    size: 1,
  };
}

export function initEffects(three) {
  // Pre-warm the debris pool once THREE is wired.
  for (let i = 0; i < DEBRIS_POOL_MAX; i++) {
    debrisPool.push(makeDebris(three));
  }
}

export function debrisBurst(position, color, count, speed, life) {
  for (let i = 0; i < count; i++) {
    const d = debrisPool.find((p) => !p.active);
    if (!d) break;
    d.active = true;
    d.mesh.visible = true;
    d.x = position.x + (Math.random() - 0.5) * 0.3;
    d.y = position.y + (Math.random() - 0.5) * 0.3;
    d.z = position.z + (Math.random() - 0.5) * 0.3;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.5;
    const sp = speed * (0.6 + Math.random() * 0.6);
    d.vx = Math.cos(theta) * Math.cos(phi) * sp;
    d.vy = Math.sin(phi) * sp + 1.5;
    d.vz = Math.sin(theta) * Math.cos(phi) * sp;
    d.maxLife = life * (0.6 + Math.random() * 0.6);
    d.life = d.maxLife;
    d.rotVx = (Math.random() - 0.5) * 12;
    d.rotVy = (Math.random() - 0.5) * 12;
    d.rotVz = (Math.random() - 0.5) * 12;
    d.size = 0.4 + Math.random() * 0.6;
    d.mesh.scale.set(d.size, d.size, d.size);
    d.mesh.position.set(d.x, d.y, d.z);
    d.mesh.material.color.setHex(color);
    d.mesh.material.opacity = 1;
  }
}

export function updateDebris(dt) {
  for (const d of debrisPool) {
    if (!d.active) continue;
    d.vy -= CFG.GRAVITY * 0.6 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
    d.rotX = (d.rotX || 0) + d.rotVx * dt;
    d.rotY = (d.rotY || 0) + d.rotVy * dt;
    d.rotZ = (d.rotZ || 0) + d.rotVz * dt;
    d.mesh.position.set(d.x, d.y, d.z);
    d.mesh.rotation.set(d.rotX || 0, d.rotY || 0, d.rotZ || 0);
    d.life -= dt;
    d.mesh.material.opacity = Math.max(0, d.life / d.maxLife);
    if (d.life <= 0 || d.y < -20) {
      d.active = false;
      d.mesh.visible = false;
    }
  }
}

// ---------- crack overlay ----------

// Each cracking block gets a small dark plane with the crack texture that shakes.
// We store a map: "x,y,z" -> { mesh, startTime, fallAt, uid }.
const crackOverlays = new Map();

let crackTex = null;
export function setCrackTexture(tex) {
  crackTex = tex;
}

export function addCrackOverlay(world, x, y, z, fallTime) {
  if (!crackTex) return;
  const key = `${x},${y},${z}`;
  if (crackOverlays.has(key)) return;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(crackTex, 0, 0, 16, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    blending: THREE.MultiplyBlending,
    side: THREE.DoubleSide,
  });
  const geo = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.Mesh(geo, mat);
  // Orient toward the face that is cracking — assume top face for rim blocks.
  mesh.position.set(x + 0.5, y + 1.5, z + 0.5);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = 0;
  scene.add(mesh);
  crackOverlays.set(key, {
    mesh,
    start: performance.now() / 1000,
    fallAt: fallTime,
    x,
    y,
    z,
  });
}

export function updateCrackOverlays(world, now, onFall) {
  for (const [key, co] of crackOverlays) {
    const elapsed = now - co.start;
    const remaining = co.fallAt - now;
    // Opacity grows as fall approaches.
    const t = Math.max(0, 1 - remaining / 1.9);
    co.mesh.material.opacity = 0.2 + t * 0.7;
    // Shake.
    const shake = t * 0.12;
    co.mesh.position.x = co.x + 0.5 + (Math.random() - 0.5) * shake;
    co.mesh.position.z = co.z + 0.5 + (Math.random() - 0.5) * shake;
    co.mesh.position.y = co.y + 1.5 + (Math.random() - 0.5) * shake * 0.3;
    if (remaining <= 0) {
      // Remove overlay and notify fall.
      scene.remove(co.mesh);
      co.mesh.geometry.dispose();
      co.mesh.material.dispose();
      crackOverlays.delete(key);
      onFall(co.x, co.y, co.z, world);
    }
  }
}

export function removeCrackOverlay(x, y, z) {
  const key = `${x},${y},${z}`;
  const co = crackOverlays.get(key);
  if (co) {
    scene.remove(co.mesh);
    co.mesh.geometry.dispose();
    co.mesh.material.dispose();
    crackOverlays.delete(key);
  }
}

// ---------- crosshair highlight ----------

let highlightBox = null;
export function setHighlightMesh(threeArg) {
  THREE = threeArg;
}

export function showHighlight(x, y, z) {
  if (!THREE) return;
  if (!highlightBox) {
    const geo = new THREE.BoxGeometry(1.005, 1.005, 1.005);
    const edges = new THREE.EdgesGeometry(geo);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffd89a,
      transparent: true,
      opacity: 0.9,
    });
    highlightBox = new THREE.LineSegments(edges, mat);
    highlightBox.visible = false;
    scene.add(highlightBox);
  }
  highlightBox.position.set(x + 0.5, y + 0.5, z + 0.5);
  highlightBox.visible = true;
}

export function hideHighlight() {
  if (highlightBox) highlightBox.visible = false;
}

export function clearEffects() {
  // Remove all crack overlays.
  for (const [, co] of crackOverlays) {
    scene.remove(co.mesh);
    co.mesh.geometry.dispose();
    co.mesh.material.dispose();
  }
  crackOverlays.clear();
  // Hide highlight.
  if (highlightBox) highlightBox.visible = false;
}

// Set scene ref.
export function setScene(s) {
  scene = s;
}
