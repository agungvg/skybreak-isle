// Skybreak Isle — stage: three.js renderer, sky, sun, fog, clouds, resize.
// WebGL renderer, antialiased, soft shadows (2048 shadow map over the island),
// ACES tone mapping, a gradient sky dome, directional sun + hemisphere light,
// fog, a dozen blocky cloud clusters, a glowing sun sprite, resize handling.

import { CFG } from "./config.js";

let THREE = null;
let renderer = null;
let scene = null;
let camera = null;
let skyDome = null;
let sunLight = null;
let hemiLight = null;
let cloudGroup = null;
let sunSprite = null;
let fog = null;

// Exposed for game to move the camera.
export function setCamera(cameraArg) {
  camera = cameraArg;
}

// Called once at bootstrap with the THREE global.
export function initStage(three) {
  THREE = three;

  // Renderer.
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.id = "view";

  // Scene.
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(CFG.SKY_HORIZON, CFG.FOG_NEAR, CFG.FOG_FAR);

  // Camera.
  camera = new THREE.PerspectiveCamera(CFG.FOV, window.innerWidth / window.innerHeight, 0.1, CFG.FAR_PLANE);
  camera.position.set(0, CFG.ISLAND_TOP + 4, 14);
  camera.lookAt(0, CFG.ISLAND_TOP - 2, 0);

  // Lights.
  sunLight = new THREE.DirectionalLight(0xffeedd, 1.4);
  sunLight.position.set(60, 80, 40);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 220;
  sunLight.shadow.camera.left = -80;
  sunLight.shadow.camera.right = 80;
  sunLight.shadow.camera.top = 80;
  sunLight.shadow.camera.bottom = -80;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x3a2a1a, 0.6);
  scene.add(hemiLight);

  // Sky dome — a big sphere with a gradient shader.
  buildSkyDome();

  // Sun sprite.
  buildSunSprite();

  // Clouds.
  buildClouds();

  // Ground fog sprite? Keep as part of sky.
  // Add the renderer's canvas to the document body — but the HTML already has
  // a #view canvas. We'll reuse that: set the renderer's domElement to it.
  // Actually the spec says index.html has a <canvas id="view">. We'll attach
  // renderer.domElement to #view in main.js. Here we just create it.
  // For simplicity, append to body if not already in DOM.
  const existing = document.getElementById("view");
  if (existing && existing.tagName === "CANVAS") {
    // Replace the existing canvas with the renderer's.
    existing.replaceWith(renderer.domElement);
  } else {
    document.body.appendChild(renderer.domElement);
  }
}

// Build the gradient sky dome.
function buildSkyDome() {
  const verts = `
    varying vec3 vWorldPos;
    void main() {
      vWorldPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const frag = `
    uniform vec3 topColor;
    uniform vec3 horizonColor;
    uniform vec3 glowColor;
    uniform float glowStrength;
    varying vec3 vWorldPos;
    void main() {
      float h = normalize(vWorldPos).y;
      vec3 col = mix(horizonColor, topColor, smoothstep(-0.1, 0.6, h));
      // warm glow band near horizon
      float glow = exp(-abs(h - 0.0) * 6.0) * glowStrength;
      col += glowColor * glow;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const skyGeo = new THREE.SphereGeometry(380, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: verts,
    fragmentShader: frag,
    uniforms: {
      topColor: { value: CFG.SKY_TOP },
      horizonColor: { value: CFG.SKY_HORIZON },
      glowColor: { value: CFG.SKY_GLOW },
      glowStrength: { value: CFG.SUNGLARE_STRENGTH },
    },
    side: THREE.BackSide,
    depthWrite: false,
  });
  skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);
}

// Build a glowing sun sprite.
function buildSunSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,240,200,1)");
  g.addColorStop(0.15, "rgba(255,220,150,0.9)");
  g.addColorStop(0.4, "rgba(255,190,90,0.4");
  g.addColorStop(1, "rgba(255,160,60,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.9,
  });
  sunSprite = new THREE.Sprite(mat);
  sunSprite.position.copy(sunLight.position);
  sunSprite.scale.set(40, 40, 1);
  scene.add(sunSprite);
}

// Build a dozen blocky cloud clusters.
function buildClouds() {
  cloudGroup = new THREE.Group();
  const rnd = mulberry32(77777);
  const geo = new THREE.BoxGeometry(2, 0.6, 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf0f4ff,
    roughness: 1.0,
    metalness: 0,
    transparent: true,
    opacity: 0.55,
  });
  for (let i = 0; i < 12; i++) {
    const cluster = new THREE.Group();
    const count = 3 + (rnd() * 3) | 0;
    for (let j = 0; j < count; j++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(
        (rnd() - 0.5) * 6,
        (rnd() * 1.5) | 0,
        (rnd() - 0.5) * 6
      );
      m.scale.set(1 + rnd() * 1.5, 0.6 + rnd() * 0.4, 1 + rnd() * 1.5);
      cluster.add(m);
    }
    cluster.position.set(
      (rnd() - 0.5) * 120,
      30 + rnd() * 18,
      (rnd() - 0.5) * 120
    );
    cloudGroup.add(cluster);
  }
  scene.add(cloudGroup);
}

function mulberry32(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Resize.
export function onResize() {
  if (!renderer || !camera) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// Step clouds slowly.
export function stepClouds(dt) {
  if (!cloudGroup) return;
  cloudGroup.children.forEach((c) => {
    c.position.x += dt * 2.2;
    if (c.position.x > 140) c.position.x = -140;
  });
}

// Update sun sprite to follow light.
export function updateSun() {
  if (sunSprite) sunSprite.position.copy(sunLight.position);
}

// Render.
export function render() {
  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

// Add pieces to scene — called after world meshes are built.
export function addToScene(objects) {
  if (!scene) return;
  objects.forEach((o) => {
    if (o) scene.add(o);
  });
}

// Expose scene / renderer / camera for outside use.
export function sceneRef() { return scene; }
export function rendererRef() { return renderer; }
export function cameraRef() { return camera; }
export function skyDomeRef() { return skyDome; }
export function sunLightRef() { return sunLight; }
export function hemiLightRef() { return hemiLight; }
