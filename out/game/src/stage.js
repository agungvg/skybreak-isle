// The stage: three.js renderer, camera, sky dome, sun, fog, drifting voxel clouds and the shadow
// rig. It knows nothing about the island; the game adds and removes its world meshes here.
import { SKY } from './config.js';

const THREE = window.THREE;
const SUN_DIR = new THREE.Vector3(0.52, 0.72, 0.31).normalize();

/** Create the WebGL renderer with the game's colour and shadow settings. */
export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  else renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  return renderer;
}

function createSkyDome() {
  const geometry = new THREE.SphereGeometry(320, 32, 18);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(SKY.top) },
      horizon: { value: new THREE.Color(SKY.horizon) },
      glow: { value: new THREE.Color(SKY.glow) },
      sunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 outPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = outPos.xyww;
      }
    `,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 glow;
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 1.35 + 0.08, 0.0, 1.0);
        vec3 col = mix(horizon, top, pow(h, 0.72));
        float band = exp(-pow((vDir.y - 0.02) * 5.0, 2.0));
        col += glow * band * 0.24;
        float sun = pow(max(dot(vDir, normalize(sunDir)), 0.0), 40.0);
        col += glow * sun * 0.9;
        col += glow * pow(max(dot(vDir, normalize(sunDir)), 0.0), 5.0) * 0.1;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(geometry, material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

/** Soft, blocky cloud clusters that drift slowly around the isle. */
function createClouds(glowTexture) {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    emissive: 0xdcefff,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const clouds = [];
  const rngSeed = [
    [38, 8, 22, 7.5], [-44, 3, -18, 6.2], [14, -4, -52, 8.4], [-26, 11, 46, 5.6],
    [58, 14, -34, 9.0], [-62, 6, 20, 6.8], [4, 16, 64, 7.2], [-12, -8, 58, 5.2],
    [36, -6, -64, 6.4], [-58, 18, -46, 7.8], [68, 1, 12, 6.6], [-4, 5, -30, 5.4],
  ];
  for (const [x, y, z, size] of rngSeed) {
    const cluster = new THREE.Group();
    const lobes = 3 + Math.floor((Math.abs(x) + Math.abs(z)) % 3);
    for (let i = 0; i < lobes; i += 1) {
      const w = size * (0.45 + ((i * 37) % 10) / 16);
      const h = Math.max(1.8, size * 0.24);
      const d = size * (0.4 + ((i * 53) % 10) / 18);
      const lobe = new THREE.Mesh(box, material);
      lobe.scale.set(w, h, d);
      lobe.position.set((i - lobes / 2) * size * 0.33, ((i * 29) % 7) * 0.22, ((i * 41) % 9 - 4) * 0.28);
      cluster.add(lobe);
    }
    cluster.position.set(x, y, z);
    group.add(cluster);
    clouds.push({ cluster, speed: 0.16 + (size % 3) * 0.05 });
  }
  return { group, clouds };
}

/** Build the stage around a renderer, then keep it in sync with the window. */
export function createStage(renderer, textures) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY.fog, SKY.fogNear, SKY.fogFar);

  const camera = new THREE.PerspectiveCamera(SKY.fov, window.innerWidth / window.innerHeight, 0.08, SKY.far);
  camera.rotation.order = 'YXZ';

  const dome = createSkyDome();
  scene.add(dome);

  const hemisphere = new THREE.HemisphereLight(0xd4ecff, 0x53604b, 0.92);
  scene.add(hemisphere);

  const sun = new THREE.DirectionalLight(SKY.sun, 1.65);
  sun.position.copy(SUN_DIR).multiplyScalar(70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -42;
  sun.shadow.camera.right = 42;
  sun.shadow.camera.top = 42;
  sun.shadow.camera.bottom = -42;
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 170;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);
  scene.add(sun.target);

  const { group: clouds, clouds: cloudList } = createClouds(textures.glow);
  scene.add(clouds);

  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: textures.glow,
    color: 0xffedc4,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  }));
  sunSprite.position.copy(SUN_DIR).multiplyScalar(250);
  sunSprite.scale.set(110, 110, 1);
  scene.add(sunSprite);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function update(dt) {
    for (const cloud of cloudList) {
      cloud.cluster.position.x += cloud.speed * dt;
      if (cloud.cluster.position.x > 95) cloud.cluster.position.x = -95;
    }
  }

  window.addEventListener('resize', resize);
  resize();

  return { renderer, scene, camera, sun, hemisphere, dome, clouds, update, resize, sunDir: SUN_DIR };
}
