// Skybreak Isle — all art drawn from code on canvases.
// One 16px tile per block face, plus a crack overlay and a soft radial glow.
// Also paints small isometric hotbar icons from a block's own colour.

import { CFG } from "./config.js";

const TILE = 16;
const ATLAS_SIZE = 128; // 8 tiles across: grass-top, grass-side, dirt, stone, moss, wood-side, wood-top, leaf, crystal

const atlasCanvas = document.createElement("canvas");
atlasCanvas.width = ATLAS_SIZE;
atlasCanvas.height = ATLAS_SIZE;
const atx = atlasCanvas.getContext("2d");

export const atlas = atx;     // 2D context for the atlas (used by mesher to make textures)
export const tileCanvas = atlasCanvas; // full atlas canvas

// Colour helpers.
function rgb(r, g, b) {
  return `rgb(${r},${g},${b})`;
}

function intoAtlas(dx, dy) {
  return { x: dx * TILE, y: dy * TILE };
}

// Seeded speckle — used for dirt, grass sides, etc.
function speckle(ctx, x, y, seed, count, r, g, b, alpha) {
  // deterministic pseudo-random from seed+counter
  let s = (seed + Math.imul(count | 0, 0x9e3779b1)) | 0;
  s = (s + 0x6d2b79f5) | 0;
  for (let i = 0; i < count; i++) {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const v = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    const px = ((v * 7.252) | 0) % TILE;
    const py = ((v * 13.371) | 0) % TILE;
    ctx.fillStyle = alpha != null ? `rgba(${r},${g},${b},${alpha})` : `rgba(${r},${g},${b},0.5)`;
    ctx.fillRect(x + px, y + py, 1, 1);
  }
}

// Build the atlas. Called once at bootstrap.
export function buildAtlas(seed) {
  atx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  const rnd = mulberry32(seed + 777);

  // ---- grass top ----
  {
    const p = intoAtlas(0, 0);
    atx.fillStyle = rgb(120, 168, 74);
    atx.fillRect(p.x, p.y, TILE, TILE);
    // green speckle variation
    for (let i = 0; i < 40; i++) {
      const v = rnd();
      const shade = 90 + v * 50;
      atx.fillStyle = rgb(shade, shade + 40, 50 + v * 30);
      const px = (v * 12.13) | 0;
      const py = (v * 19.71) | 0;
      atx.fillRect(p.x + px, p.y + py, 1, 1);
    }
    // a few lighter blades
    atx.fillStyle = rgb(150, 200, 90);
    for (let i = 0; i < 12; i++) {
      const px = (rnd() * 14) | 0;
      const py = (rnd() * 14) | 0;
      atx.fillRect(p.x + px, p.y + py, 1, 2);
    }
    // faint noise
    atx.fillStyle = "rgba(0,0,0,0.06)";
    for (let i = 0; i < 6; i++) {
      atx.fillRect(p.x + (rnd() * 14) | 0, p.y + (rnd() * 14) | 0, 2, 2);
    }
  }

  // ---- grass side (same as dirt but greenish) ----
  {
    const p = intoAtlas(1, 0);
    atx.fillStyle = rgb(158, 124, 78);
    atx.fillRect(p.x, p.y, TILE, TILE);
    // darker streaks
    atx.fillStyle = rgb(120, 96, 60);
    for (let i = 0; i < 6; i++) {
      const py = (i * 2.4) | 0;
      atx.fillRect(p.x, p.y + py, TILE, 1);
    }
    // speckle
    atx.fillStyle = "rgba(80,60,30,0.35)";
    speckle(atx, p.x, p.y, 0, 30, 60, 40, 20);
  }

  // ---- dirt ----
  {
    const p = intoAtlas(2, 0);
    atx.fillStyle = rgb(120, 96, 64);
    atx.fillRect(p.x, p.y, TILE, TILE);
    speckle(atx, p.x, p.y, 0, 50, 80, 56, 36);
    atx.fillStyle = "rgba(60,40,20,0.25)";
    for (let i = 0; i < 8; i++) {
      atx.fillRect(p.x + (rnd() * 13) | 0, p.y + (rnd() * 13) | 0, 3, 2);
    }
    atx.fillStyle = "rgba(160,130,90,0.2)";
    for (let i = 0; i < 6; i++) {
      atx.fillRect(p.x + (rnd() * 14) | 0, p.y + (rnd() * 14) | 0, 2, 2);
    }
  }

  // ---- stone ----
  {
    const p = intoAtlas(3, 0);
    atx.fillStyle = rgb(128, 128, 136);
    atx.fillRect(p.x, p.y, TILE, TILE);
    atx.fillStyle = rgb(104, 104, 112);
    for (let i = 0; i < 10; i++) {
      const px = (rnd() * 14) | 0;
      const py = (rnd() * 14) | 0;
      atx.fillRect(p.x + px, p.y + py, 3 + (rnd() * 3) | 0, 2 + (rnd() * 2) | 0);
    }
    atx.fillStyle = rgb(150, 150, 158);
    for (let i = 0; i < 6; i++) {
      const px = (rnd() * 14) | 0;
      const py = (rnd() * 14) | 0;
      atx.fillRect(p.x + px, p.y + py, 2, 2);
    }
  }

  // ---- moss ----
  {
    const p = intoAtlas(4, 0);
    atx.fillStyle = rgb(90, 130, 80);
    atx.fillRect(p.x, p.y, TILE, TILE);
    atx.fillStyle = rgb(120, 160, 100);
    for (let i = 0; i < 30; i++) {
      const v = rnd();
      const px = (v * 13.11) | 0;
      const py = (v * 7.73) | 0;
      atx.fillRect(p.x + px, p.y + py, 2, 1);
    }
    atx.fillStyle = rgb(60, 90, 50);
    for (let i = 0; i < 14; i++) {
      const v = rnd();
      const px = (v * 11.43) | 0;
      const py = (v * 16.29) | 0;
      atx.fillRect(p.x + px, p.y + py, 1, 2);
    }
  }

  // ---- wood side (timber) ----
  {
    const p = intoAtlas(5, 0);
    atx.fillStyle = rgb(150, 110, 68);
    atx.fillRect(p.x, p.y, TILE, TILE);
    // planks
    atx.fillStyle = rgb(120, 88, 52);
    for (let i = 0; i < 6; i++) {
      const py = 1 + i * 2;
      atx.fillRect(p.x, p.y + py, TILE, 1);
    }
    atx.fillStyle = rgb(170, 130, 80);
    for (let i = 0; i < 3; i++) {
      const py = 2 + i * 4;
      atx.fillRect(p.x, p.y + py, TILE, 1);
    }
    // grain strokes
    atx.strokeStyle = rgb(100, 72, 44);
    atx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const py = (rnd() * 14) | 0;
      atx.beginPath();
      atx.moveTo(p.x + 1, p.y + py);
      atx.bezierCurveTo(
        p.x + 5, p.y + py + (rnd() * 2) | 0,
        p.x + 10, p.y + py - (rnd() * 2) | 0,
        p.x + 15, p.y + py + (rnd() * 2) | 0
      );
      atx.stroke();
    }
  }

  // ---- wood top ----
  {
    const p = intoAtlas(6, 0);
    atx.fillStyle = rgb(150, 110, 68);
    atx.fillRect(p.x, p.y, TILE, TILE);
    // tree rings (faint)
    atx.strokeStyle = rgb(120, 88, 52);
    atx.lineWidth = 1;
    for (let r = 3; r < 9; r++) {
      atx.beginPath();
      atx.arc(p.x + 8, p.y + 8, r, 0, Math.PI * 2);
      atx.stroke();
    }
    // a knot
    atx.fillStyle = rgb(100, 72, 44);
    atx.beginPath();
    atx.arc(p.x + 9, p.y + 7, 2, 0, Math.PI * 2);
    atx.fill();
  }

  // ---- leaf (frond) ----
  {
    const p = intoAtlas(7, 0);
    atx.fillStyle = rgb(100, 170, 70);
    atx.fillRect(p.x, p.y, TILE, TILE);
    // lighter patches
    atx.fillStyle = rgb(130, 190, 95);
    for (let i = 0; i < 14; i++) {
      const px = (rnd() * 13) | 0;
      const py = (rnd() * 13) | 0;
      atx.fillRect(p.x + px, p.y + py, 2, 2);
    }
    // darker veins
    atx.fillStyle = rgb(60, 110, 40);
    for (let i = 0; i < 6; i++) {
      const py = (rnd() * 14) | 0;
      atx.fillRect(p.x, p.y + py, TILE, 1);
    }
  }

  // ---- crystal ----
  {
    const p = intoAtlas(8, 0);
    atx.fillStyle = rgb(180, 200, 240);
    atx.fillRect(p.x, p.y, TILE, TILE);
    // faceted look
    atx.fillStyle = rgb(140, 160, 210);
    atx.beginPath();
    atx.moveTo(p.x, p.y + 3);
    atx.lineTo(p.x + 8, p.y + 8);
    atx.lineTo(p.x, p.y + 13);
    atx.fill();
    atx.fillStyle = rgb(210, 225, 250);
    atx.beginPath();
    atx.moveTo(p.x + 16, p.y + 3);
    atx.lineTo(p.x + 8, p.y + 8);
    atx.lineTo(p.x + 16, p.y + 13);
    atx.fill();
    // bright speckle
    atx.fillStyle = rgb(240, 250, 255);
    for (let i = 0; i < 5; i++) {
      const px = (rnd() * 14) | 0;
      const py = (rnd() * 14) | 0;
      atx.fillRect(p.x + px, p.y + py, 1, 1);
    }
  }
}

// A small deterministic PRNG just for texture speckle (keeps Math.random out).
function mulberry32(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- crack overlay ----------
export const crackCanvas = document.createElement("canvas");
crackCanvas.width = TILE;
crackCanvas.height = TILE;
const crackCtx = crackCanvas.getContext("2d");

export function buildCrackOverlay(seed) {
  const rnd = mulberry32(seed + 999);
  crackCtx.clearRect(0, 0, TILE, TILE);
  crackCtx.fillStyle = "rgba(0,0,0,0)";
  crackCtx.fillRect(0, 0, TILE, TILE);
  // a jagged dark line across
  crackCtx.strokeStyle = "rgba(20,20,20,0.85)";
  crackCtx.lineWidth = 1.2;
  crackCtx.beginPath();
  let cx = 2 + rnd() * 3;
  let cy = 2 + rnd() * 12;
  crackCtx.moveTo(cx, cy);
  while (cx < TILE - 2) {
    cx += 2 + rnd() * 4;
    cy += (rnd() - 0.5) * 3;
    crackCtx.lineTo(cx, cy);
  }
  crackCtx.stroke();
  // a few small cracks
  crackCtx.strokeStyle = "rgba(40,40,40,0.6)";
  for (let i = 0; i < 3; i++) {
    const sx = 3 + rnd() * 8;
    const sy = 3 + rnd() * 10;
    crackCtx.beginPath();
    crackCtx.moveTo(sx, sy);
    for (let j = 0; j < 3; j++) {
      crackCtx.lineTo(sx + (rnd() - 0.5) * 5, sy + (rnd() - 0.5) * 5);
    }
    crackCtx.stroke();
  }
}

// ---------- glow texture (radial) ----------
export const glowCanvas = document.createElement("canvas");
glowCanvas.width = TILE;
glowCanvas.height = TILE;
const glowCtx = glowCanvas.getContext("2d");

export function buildGlowTexture(seed) {
  const rnd = mulberry32(seed + 111);
  glowCtx.clearRect(0, 0, TILE, TILE);
  const cx = TILE / 2;
  const cy = TILE / 2;
  const r = TILE / 2;
  const grad = glowCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
  grad.addColorStop(0, "rgba(255,250,220,1)");
  grad.addColorStop(0.3, "rgba(255,220,140,0.7)");
  grad.addColorStop(0.7, "rgba(255,180,80,0.2)");
  grad.addColorStop(1, "rgba(255,160,60,0)");
  glowCtx.fillStyle = grad;
  glowCtx.fillRect(0, 0, TILE, TILE);
}

// ---------- hotbar icons ----------
export const hotbarIconCanvas = document.createElement("canvas");
hotbarIconCanvas.width = 32;
hotbarIconCanvas.height = 32;
const hbX = hotbarIconCanvas.getContext("2d");

// Block colours (used for isometric icon painting).
const BLOCK_COLOURS = {
  dirt: { top: "#b87a4a", side: "#8b5e38", bottom: "#5e3d22" },
  stone: { top: "#a8a8b0", side: "#7c7c84", bottom: "#56565c" },
  moss: { top: "#7a9a66", side: "#58764a", bottom: "#3a5030" },
  timber: { top: "#b08856", side: "#946c3e", bottom: "#6a4c28" },
  frond: { top: "#88c25a", side: "#5e943a", bottom: "#3e6a26" },
  crystal: { top: "#d8e0f0", side: "#a0b0d0", bottom: "#7080a0" },
};

export function paintHotbarIcon(blockId) {
  hbX.clearRect(0, 0, 32, 32);
  const c = BLOCK_COLOURS[blockId];
  if (!c) return;
  // isometric cube 22px
  const cx = 16, cy = 18;
  const s = 8;
  // top face
  hbX.fillStyle = c.top;
  hbX.beginPath();
  hbX.moveTo(cx, cy - s);
  hbX.lineTo(cx + s, cy - s / 2);
  hbX.lineTo(cx, cy);
  hbX.lineTo(cx - s, cy - s / 2);
  hbX.closePath();
  hbX.fill();
  // left face
  hbX.fillStyle = c.side;
  hbX.beginPath();
  hbX.moveTo(cx - s, cy - s / 2);
  hbX.lineTo(cx, cy);
  hbX.lineTo(cx, cy + s / 2);
  hbX.lineTo(cx - s, cy);
  hbX.closePath();
  hbX.fill();
  // right face
  hbX.fillStyle = c.bottom;
  hbX.beginPath();
  hbX.moveTo(cx, cy);
  hbX.lineTo(cx + s, cy - s / 2);
  hbX.lineTo(cx + s, cy + s / 2);
  hbX.lineTo(cx, cy + s / 2);
  hbX.closePath();
  hbX.fill();
  // outline
  hbX.strokeStyle = "rgba(0,0,0,0.35)";
  hbX.lineWidth = 1;
  hbX.beginPath();
  hbX.moveTo(cx, cy - s);
  hbX.lineTo(cx + s, cy - s / 2);
  hbX.lineTo(cx + s, cy + s / 2);
  hbX.lineTo(cx, cy + s / 2);
  hbX.lineTo(cx - s, cy);
  hbX.lineTo(cx - s, cy - s / 2);
  hbX.closePath();
  hbX.stroke();
}

// Output map: block id -> THREE texture from the atlas.
export function atlasTextures(atlas2D) {
  // This function runs after the world builds the atlas. It reads blocks from CFG.
  // Kept here so the mesher can ask for a texture per face.
  const map = {};
  const blockKeys = Object.keys(CFG.BLOCKS);
  blockKeys.forEach((key) => {
    map[key] = {};
  });
  return map;
}
