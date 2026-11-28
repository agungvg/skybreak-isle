// All of the game's art, drawn from code: a small pixel-art atlas (one 16 px tile per block face),
// a transparent crack overlay, a soft glow for the shards, and isometric hotbar icons. Nothing is
// loaded from a file or the network; the textures are canvases turned into three.js textures.
import { BLOCKS, B } from './config.js';
import { createRandom } from './random.js';

const THREE = window.THREE;

const TILE = 16;
const PAD = 1;
const CELL = TILE + PAD * 2;
const GRID = 4;
const ATLAS = CELL * GRID;

/** Write one pixel of the current tile. */
function px(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

/** Scatter `count` single pixels from a palette across a tile. */
function speckle(ctx, rng, palette, count) {
  for (let i = 0; i < count; i += 1) {
    px(ctx, rng.int(0, TILE - 1), rng.int(0, TILE - 1), rng.pick(palette));
  }
}

/** A short run of pixels, for grass blades, grain and cracks. */
function stroke(ctx, x, y, dx, dy, length, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < length; i += 1) ctx.fillRect(Math.round(x + dx * i), Math.round(y + dy * i), 1, 1);
}

function drawGrassTop(ctx, rng) {
  ctx.fillStyle = '#62a94b';
  ctx.fillRect(0, 0, TILE, TILE);
  speckle(ctx, rng, ['#579a41', '#6fbb55', '#74c25b', '#4e8f3b'], 60);
  for (let i = 0; i < 7; i += 1) stroke(ctx, rng.int(1, 14), rng.int(2, 13), 0, -1, rng.int(1, 3), '#83cf66');
}

function drawGrassSide(ctx, rng) {
  ctx.fillStyle = '#7c5334';
  ctx.fillRect(0, 0, TILE, TILE);
  speckle(ctx, rng, ['#6d472b', '#8b6242', '#5f3d25'], 55);
  for (let x = 0; x < TILE; x += 1) {
    const lip = 3 + (rng.chance(0.35) ? 1 : 0) + (rng.chance(0.18) ? 1 : 0);
    for (let y = 0; y < lip; y += 1) px(ctx, x, y, y === lip - 1 ? '#4c8939' : rng.pick(['#5fa147', '#69ae50', '#559440']));
  }
  for (let i = 0; i < 4; i += 1) px(ctx, rng.int(0, 15), 4, '#4c8939');
}

function drawDirt(ctx, rng) {
  ctx.fillStyle = '#7d5335';
  ctx.fillRect(0, 0, TILE, TILE);
  speckle(ctx, rng, ['#6d472b', '#8c6241', '#5e3d25', '#946b47'], 70);
  for (let i = 0; i < 5; i += 1) {
    const x = rng.int(1, 13);
    const y = rng.int(1, 14);
    px(ctx, x, y, '#a07a53');
    px(ctx, x + 1, y, '#6a4529');
  }
}

function drawStone(ctx, rng) {
  ctx.fillStyle = '#82868d';
  ctx.fillRect(0, 0, TILE, TILE);
  speckle(ctx, rng, ['#75797f', '#8e9298', '#9a9ea4', '#6b6f75'], 80);
  for (let i = 0; i < 3; i += 1) {
    let x = rng.int(2, 13);
    let y = rng.int(2, 12);
    for (let s = 0; s < rng.int(3, 6); s += 1) {
      px(ctx, x, y, '#5f636a');
      x += rng.int(-1, 1);
      y += 1;
    }
  }
}

function drawMoss(ctx, rng) {
  ctx.fillStyle = '#4c7350';
  ctx.fillRect(0, 0, TILE, TILE);
  for (let i = 0; i < 9; i += 1) {
    const x = rng.int(0, 13);
    const y = rng.int(0, 13);
    ctx.fillStyle = rng.pick(['#3f6445', '#587f5a', '#436b48', '#628a63']);
    ctx.fillRect(x, y, rng.int(1, 3), rng.int(1, 2));
  }
  speckle(ctx, rng, ['#6f9a6e', '#365a3b', '#527a54'], 40);
}

function drawWoodSide(ctx, rng) {
  ctx.fillStyle = '#6c4b2f';
  ctx.fillRect(0, 0, TILE, TILE);
  for (let x = 0; x < TILE; x += 1) {
    if (rng.chance(0.3)) {
      const tone = rng.pick(['#5b3e26', '#7a5837', '#84613d']);
      for (let y = 0; y < TILE; y += 1) if (rng.chance(0.8)) px(ctx, x, y, tone);
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const x = rng.int(1, 14);
    const y = rng.int(2, 13);
    ctx.fillStyle = '#4a311d';
    ctx.fillRect(x, y, 2, 1);
    px(ctx, x, y + 1, '#8b6a45');
  }
}

function drawWoodTop(ctx, rng) {
  ctx.fillStyle = '#a9824f';
  ctx.fillRect(0, 0, TILE, TILE);
  const cx = 7.5;
  const cy = 7.5;
  for (let x = 0; x < TILE; x += 1) {
    for (let y = 0; y < TILE; y += 1) {
      const d = Math.hypot(x - cx, y - cy);
      if (Math.abs((d % 3) - 1.2) < 0.55) px(ctx, x, y, '#8a6a40');
      else if (rng.chance(0.12)) px(ctx, x, y, '#b8905b');
    }
  }
  px(ctx, 7, 7, '#6d5232');
  px(ctx, 8, 8, '#6d5232');
}

function drawLeaf(ctx, rng) {
  ctx.fillStyle = '#3f8247';
  ctx.fillRect(0, 0, TILE, TILE);
  speckle(ctx, rng, ['#376f3d', '#4b9452', '#57a35c', '#2f6235'], 90);
  for (let i = 0; i < 6; i += 1) stroke(ctx, rng.int(1, 14), rng.int(1, 13), 0, 1, rng.int(1, 3), '#64b168');
  for (let i = 0; i < 5; i += 1) {
    const x = rng.int(1, 13);
    const y = rng.int(1, 13);
    px(ctx, x, y, '#264f2c');
    px(ctx, x + 1, y, '#264f2c');
  }
}

function drawCrystal(ctx, rng) {
  ctx.fillStyle = '#43b9cf';
  ctx.fillRect(0, 0, TILE, TILE);
  for (let i = 0; i < 8; i += 1) {
    const x = rng.int(0, 10);
    const y = rng.int(0, 12);
    const w = rng.int(2, 5);
    const tone = rng.pick(['#61d9e9', '#2f9db6', '#8df1fb', '#3fb4c8']);
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(x, y + w);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w + 2, y + 3);
    ctx.lineTo(x + 2, y + w + 2);
    ctx.closePath();
    ctx.fill();
  }
  speckle(ctx, rng, ['#a5f6ff', '#2a8ea6', '#7be6f3'], 26);
  px(ctx, 5, 5, '#d8ffff');
  px(ctx, 6, 6, '#d8ffff');
}

const TILE_PAINTERS = [
  drawGrassTop,
  drawGrassSide,
  drawDirt,
  drawStone,
  drawMoss,
  drawWoodSide,
  drawWoodTop,
  drawLeaf,
  drawCrystal,
];

/** Paint the atlas canvas: every tile in its padded cell, with the edge pixel repeated as padding. */
function paintAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS;
  canvas.height = ATLAS;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  TILE_PAINTERS.forEach((paint, index) => {
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = TILE;
    tileCanvas.height = TILE;
    const tileCtx = tileCanvas.getContext('2d');
    paint(tileCtx, createRandom(9001 + index * 131));
    const cx = (index % GRID) * CELL + PAD;
    const cy = Math.floor(index / GRID) * CELL + PAD;
    ctx.drawImage(tileCanvas, cx, cy);
    // Repeat the tile's border into the padding so mipmaps do not bleed a neighbour's colour.
    ctx.drawImage(tileCanvas, 0, 0, TILE, 1, cx, cy - PAD, TILE, PAD);
    ctx.drawImage(tileCanvas, 0, TILE - 1, TILE, 1, cx, cy + TILE, TILE, PAD);
    ctx.drawImage(tileCanvas, 0, 0, 1, TILE, cx - PAD, cy, PAD, TILE);
    ctx.drawImage(tileCanvas, TILE - 1, 0, 1, TILE, cx + TILE, cy, PAD, TILE);
    ctx.drawImage(tileCanvas, 0, 0, 1, 1, cx - PAD, cy - PAD, PAD, PAD);
    ctx.drawImage(tileCanvas, TILE - 1, 0, 1, 1, cx + TILE, cy - PAD, PAD, PAD);
    ctx.drawImage(tileCanvas, 0, TILE - 1, 1, 1, cx - PAD, cy + TILE, PAD, PAD);
    ctx.drawImage(tileCanvas, TILE - 1, TILE - 1, 1, 1, cx + TILE, cy + TILE, PAD, PAD);
  });
  return canvas;
}

/** The UV rectangle of a tile, inset a hair so filtering never samples the padding. */
export function tileUV(index) {
  const pad = 0.35 / ATLAS;
  const x = (index % GRID) * CELL + PAD;
  const y = Math.floor(index / GRID) * CELL + PAD;
  return {
    u0: x / ATLAS + pad,
    v0: 1 - (y + TILE) / ATLAS + pad,
    u1: (x + TILE) / ATLAS - pad,
    v1: 1 - y / ATLAS - pad,
  };
}

function paintCracks() {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = createRandom(4242);
  ctx.strokeStyle = 'rgba(20, 24, 28, 0.92)';
  ctx.lineCap = 'round';
  const branch = (x, y, angle, length, width) => {
    let px0 = x;
    let py0 = y;
    ctx.beginPath();
    ctx.moveTo(px0, py0);
    for (let i = 0; i < length; i += 1) {
      angle += rng.range(-0.45, 0.45);
      px0 += Math.cos(angle) * 2.2;
      py0 += Math.sin(angle) * 2.2;
      ctx.lineTo(px0, py0);
      if (i > 2 && rng.chance(0.2)) branch(px0, py0, angle + rng.range(-1.2, 1.2), Math.floor(length * 0.4), width * 0.6);
    }
    ctx.lineWidth = width;
    ctx.stroke();
  };
  for (let i = 0; i < 4; i += 1) branch(16, 16, (i / 4) * Math.PI * 2 + rng.range(-0.4, 0.4), 7, 2.2);
  return canvas;
}

function paintGlow() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(220, 255, 255, 0.95)');
  grad.addColorStop(0.25, 'rgba(130, 240, 255, 0.55)');
  grad.addColorStop(0.6, 'rgba(70, 200, 230, 0.18)');
  grad.addColorStop(1, 'rgba(40, 140, 190, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function shade(hex, amount) {
  const r = Math.max(0, Math.min(255, Math.round(((hex >> 16) & 255) * amount)));
  const g = Math.max(0, Math.min(255, Math.round(((hex >> 8) & 255) * amount)));
  const b = Math.max(0, Math.min(255, Math.round((hex & 255) * amount)));
  return `rgb(${r}, ${g}, ${b})`;
}

/** A small isometric cube for a hotbar slot, shaded by the block's own colour. */
export function paintIcon(type, size = 40) {
  const block = BLOCKS[type];
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const s = size;
  const top = [s * 0.5, s * 0.06];
  const right = [s * 0.94, s * 0.29];
  const mid = [s * 0.5, s * 0.52];
  const left = [s * 0.06, s * 0.29];
  const lowLeft = [s * 0.06, s * 0.73];
  const lowMid = [s * 0.5, s * 0.96];
  const lowRight = [s * 0.94, s * 0.73];
  const face = (points, fill) => {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 18, 22, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  if (!block) return canvas;
  face([top, right, mid, left], shade(block.color, 1.14));
  face([left, mid, lowMid, lowLeft], shade(block.color, 0.86));
  face([mid, right, lowRight, lowMid], shade(block.color, 0.64));
  const rng = createRandom(type * 77 + 5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  for (let i = 0; i < 8; i += 1) ctx.fillRect(Math.round(rng.range(s * 0.18, s * 0.82)), Math.round(rng.range(s * 0.18, s * 0.78)), 2, 2);
  return canvas;
}

/** Build every texture once. */
export function createTextures(renderer) {
  const atlasCanvas = paintAtlas();
  const atlas = new THREE.CanvasTexture(atlasCanvas);
  atlas.magFilter = THREE.NearestFilter;
  atlas.minFilter = THREE.NearestMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if ('colorSpace' in atlas) atlas.colorSpace = THREE.SRGBColorSpace;
  else atlas.encoding = THREE.sRGBEncoding;

  const crackCanvas = paintCracks();
  const crack = new THREE.CanvasTexture(crackCanvas);
  crack.magFilter = THREE.NearestFilter;
  crack.minFilter = THREE.NearestFilter;
  if ('colorSpace' in crack) crack.colorSpace = THREE.SRGBColorSpace;
  else crack.encoding = THREE.sRGBEncoding;

  const glow = new THREE.CanvasTexture(paintGlow());
  if ('colorSpace' in glow) glow.colorSpace = THREE.SRGBColorSpace;
  else glow.encoding = THREE.sRGBEncoding;

  return { atlas, atlasCanvas, crack, glow };
}

export { B };
