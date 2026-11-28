// Skybreak Isle — HUD: DOM overlay (counters, hotbar, cards, toasts, integrity bar).
// Top-left brand, top-right panel: sky-shard counter (n/8), clock (MM:SS),
// island-integrity bar (percent of the side shell that stood at run start;
// green→amber→red as it drops). Bottom-centre hotbar: 6 slots with key number,
// isometric icon + count; selected slot highlighted; empty slots dimmed.
// Centre crosshair. Short toast messages near bottom.
// Full-screen cards for title, paused, win, lose.

import { CFG } from "./config.js";

let root = null;
let shardEl = null;
let clockEl = null;
let integrityEl = null;
let integrityFill = null;
let hotbarEl = null;
let slotEls = [];
let crosshairEl = null;
let toastEl = null;
let toastRoot = null;
let titleCard = null;
let pauseCard = null;
let winCard = null;
let loseCard = null;
let bestTimeEl = null;
let seedEl = null;
let taglineEl = null;
let controlsEl = null;
let clickToDropEl = null;
let winTimeEl = null;
let winBestEl = null;
let winPlacedEl = null;
let winRimEl = null;
let winPressREl = null;
let loseShardsEl = null;
let loseTimeEl = null;
let losePlacedEl = null;
let loseReasonEl = null;
let losePressREl = null;

// Toasts queue.
const toastQueue = [];
let toastTimer = 0;
let toastShowing = false;

export function initHUD() {
  // Build DOM. Returns an object with the live elements + update functions.
  root = document.createElement("div");
  root.id = "hud";
  root.style.cssText = "position:fixed;inset:0;pointer-events:none;font-family:ui-monospace,'Cascadia Code','SF Mono',Menlo,Consolas,monospace;user-select:none;";

  // ----- brand (top-left) -----
  const brand = document.createElement("div");
  brand.id = "brand";
  brand.style.cssText = "position:absolute;top:18px;left:20px;color:#f2d49a;font-weight:700;letter-spacing:0.08em;font-size:15px;text-shadow:0 2px 8px rgba(0,0,0,0.5);";
  brand.innerHTML = `<span style="color:#ffb67a">SKY</span><span style="color:#8ad4ff">BREAK</span> <span style="color:#cdd8e6;font-weight:400;letter-spacing:0.14em;font-size:11px;margin-left:8px">ISLE</span>`;
  root.appendChild(brand);

  // ----- top-right panel -----
  const panel = document.createElement("div");
  panel.id = "topPanel";
  panel.style.cssText = "position:absolute;top:16px;right:20px;display:flex;gap:14px;align-items:stretch;";
  panel.innerHTML = `
    <div class="hud-cell" style="background:rgba(10,14,22,0.62);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px 16px;min-width:96px;text-align:center;">
      <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;margin-bottom:4px;">SHARDS</div>
      <div style="font-size:26px;font-weight:700;color:#8ad4ff;line-height:1;" id="shardN">0<span style="font-size:14px;color:#5d6b80;margin-left:2px;">/8</span></div>
    </div>
    <div class="hud-cell" style="background:rgba(10,14,22,0.62);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px 16px;min-width:92px;text-align:center;">
      <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;margin-bottom:4px;">TIME</div>
      <div style="font-size:22px;font-weight:600;color:#f2d49a;line-height:1;" id="clock">00:00</div>
    </div>
    <div class="hud-cell" style="background:rgba(10,14,22,0.62);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px 16px;min-width:128px;">
      <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;margin-bottom:6px;">ISLAND</div>
      <div style="height:8px;border-radius:6px;background:rgba(255,255,255,0.08);overflow:hidden;border:1px solid rgba(255,255,255,0.05);">
        <div id="integrityFill" style="height:100%;width:100%;border-radius:6px;transition:width 0.4s ease, background 0.4s ease;"></div>
      </div>
      <div style="font-size:10px;color:#9aa6b8;margin-top:5px;letter-spacing:0.1em;" id="integrityPct">100%</div>
    </div>
  `;
  root.appendChild(panel);

  shardEl = panel.querySelector("#shardN");
  clockEl = panel.querySelector("#clock");
  integrityFill = panel.querySelector("#integrityFill");
  integrityEl = panel.querySelector("#integrityPct");

  // ----- crosshair (centre) -----
  crosshairEl = document.createElement("div");
  crosshairEl.id = "crosshair";
  crosshairEl.style.cssText = "position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);pointer-events:none;opacity:0;";
  crosshairEl.innerHTML = `
    <div style="width:6px;height:6px;background:rgba(255,255,255,0.85);border-radius:50%;box-shadow:0 0 8px rgba(255,220,150,0.6);"></div>
    <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:22px;height:22px;border:1.5px solid rgba(255,255,255,0.25);border-radius:50%;"></div>
    <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:34px;height:34px;border:1px solid rgba(255,255,255,0.12);border-radius:50%;"></div>
  `;
  root.appendChild(crosshairEl);

  // ----- hotbar (bottom-centre) -----
  hotbarEl = document.createElement("div");
  hotbarEl.id = "hotbar";
  hotbarEl.style.cssText = "position:absolute;bottom:26px;left:50%;transform:translateX(-50%);display:flex;gap:8px;pointer-events:none;";
  for (let i = 0; i < 6; i++) {
    const slot = document.createElement("div");
    slot.className = "hotbar-slot";
    slot.style.cssText = "width:56px;height:56px;background:rgba(10,14,22,0.7);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.1);border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;transition:transform 0.08s, box-shadow 0.08s, border-color 0.08s, background 0.12s;padding:4px;position:relative;";
    slot.dataset.index = i;
    // key number
    const key = document.createElement("div");
    key.style.cssText = "position:absolute;top:3px;left:5px;font-size:9px;color:#6f7a8a;font-weight:700;";
    key.textContent = i + 1;
    slot.appendChild(key);
    // icon
    const icon = document.createElement("canvas");
    icon.width = 32;
    icon.height = 32;
    icon.style.cssText = "width:32px;height:32px;image-rendering:pixelated;";
    slot.appendChild(icon);
    // count
    const count = document.createElement("div");
    count.className = "slot-count";
    count.style.cssText = "font-size:12px;font-weight:600;color:#cdd8e6;";
    count.textContent = "0";
    slot.appendChild(count);
    hotbarEl.appendChild(slot);
    slotEls.push({ slot, icon, count });
  }
  root.appendChild(hotbarEl);

  // ----- toast (bottom) -----
  toastEl = document.createElement("div");
  toastEl.id = "toast";
  toastEl.style.cssText = "position:absolute;left:50%;bottom:108px;transform:translateX(-50%);pointer-events:none;opacity:0;transition:opacity 0.25s, transform 0.25s;";
  toastEl.style.maxWidth = "380px";
  toastEl.style.textAlign = "center";
  toastRoot = toastEl;
  root.appendChild(toastEl);

  // ----- cards (full-screen overlays) -----
  // Title card.
  titleCard = document.createElement("div");
  titleCard.id = "card-title";
  titleCard.style.cssText = "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,8,14,0.62);backdrop-filter:blur(10px);pointer-events:auto;z-index:50;";
  titleCard.innerHTML = `
    <div style="max-width:560px;text-align:center;color:#f2d49a;padding:30px 34px;background:rgba(10,14,22,0.7);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.08);border-radius:18px;box-shadow:0 30px 80px rgba(0,0,0,0.6);">
      <div style="font-size:46px;font-weight:800;letter-spacing:0.02em;line-height:1.1;margin-bottom:6px;text-shadow:0 4px 18px rgba(0,0,0,0.5);">
        <span style="color:#ffb67a">SKY</span><span style="color:#8ad4ff">BREAK</span> <span style="color:#cdd8e6">ISLE</span>
      </div>
      <div id="tagline" style="font-size:15px;color:#9aa6b8;letter-spacing:0.04em;margin-bottom:22px;font-style:italic;">Mine the rim. Bridge the void. Collect the sky.</div>
      <div style="font-size:13px;color:#9aa6b8;letter-spacing:0.04em;line-height:1.7;margin-bottom:18px;text-align:left;display:inline-block;">
        <div style="margin-bottom:6px;color:#cdd8e6;font-weight:600;">Controls</div>
        <div><span style="color:#f2d49a;">WASD</span> / arrows — move</div>
        <div><span style="color:#f2d49a;">Mouse</span> — look (click to lock)</div>
        <div><span style="color:#f2d49a;">Shift</span> — sprint</div>
        <div><span style="color:#f2d49a;">Space</span> — jump</div>
        <div><span style="color:#f2d49a;">Left click</span> — mine</div>
        <div><span style="color:#f2d49a;">Right click</span> — place</div>
        <div><span style="color:#f2d49a;">1–6</span> — select block</div>
        <div><span style="color:#f2d49a;">R</span> — restart after win or fall</div>
      </div>
      <div style="font-size:12px;color:#6f7a8a;letter-spacing:0.06em;margin-bottom:18px;display:flex;justify-content:center;gap:24px;">
        <div>Seed <span id="seedLabel" style="color:#cdd8e6;">—</span></div>
        <div>Best <span id="bestLabel" style="color:#cdd8e6;">—</span></div>
      </div>
      <div id="clickToDrop" style="font-size:15px;font-weight:600;color:#ffb67a;letter-spacing:0.08em;pointer-events:auto;cursor:pointer;background:rgba(255,182,122,0.12);border:1px solid rgba(255,182,122,0.3);border-radius:10px;padding:12px 28px;transition:background 0.15s, border-color 0.15s;">Click to drop in</div>
    </div>
  `;
  root.appendChild(titleCard);

  taglineEl = titleCard.querySelector("#tagline");
  seedEl = titleCard.querySelector("#seedLabel");
  bestTimeEl = titleCard.querySelector("#bestLabel");
  clickToDropEl = titleCard.querySelector("#clickToDrop");

  // Pause card.
  pauseCard = document.createElement("div");
  pauseCard.id = "card-pause";
  pauseCard.style.cssText = "position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(6,8,14,0.5);backdrop-filter:blur(6px);pointer-events:auto;z-index:40;";
  pauseCard.innerHTML = `
    <div style="text-align:center;color:#f2d49a;padding:24px 30px;background:rgba(10,14,22,0.7);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.08);border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,0.5);">
      <div style="font-size:30px;font-weight:700;letter-spacing:0.04em;color:#ffb67a;">Paused</div>
      <div style="font-size:13px;color:#9aa6b8;margin-top:8px;letter-spacing:0.04em;">Press <span style="color:#ffb67a">Esc</span> to resume · <span style="color:#ffb67a">R</span> to restart</div>
    </div>
  `;
  root.appendChild(pauseCard);

  // Win card.
  winCard = document.createElement("div");
  winCard.id = "card-win";
  winCard.style.cssText = "position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(6,8,14,0.55);backdrop-filter:blur(10px);pointer-events:auto;z-index:45;";
  winCard.innerHTML = `
    <div style="max-width:460px;text-align:center;color:#f2d49a;padding:30px 34px;background:rgba(10,14,22,0.72);backdrop-filter:blur(8px);border:1px solid rgba(255,215,150,0.2);border-radius:18px;box-shadow:0 30px 80px rgba(0,0,0,0.6);">
      <div style="font-size:38px;font-weight:800;letter-spacing:0.02em;color:#ffb67a;text-shadow:0 0 24px rgba(255,182,122,0.4);margin-bottom:4px;">Sky shattered</div>
      <div style="font-size:14px;color:#9aa6b8;margin-bottom:20px;letter-spacing:0.04em;">All 8 sky-shards collected</div>
      <div style="display:flex;justify-content:center;gap:28px;margin-bottom:18px;flex-wrap:wrap;">
        <div style="text-align:center;">
          <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;">TIME</div>
          <div id="winTime" style="font-size:24px;font-weight:700;color:#f2d49a;">00:00</div>
        </div>
        <div style="text-align:center;">
          <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;">BEST</div>
          <div id="winBest" style="font-size:24px;font-weight:700;color:#8ad4ff;">—</div>
        </div>
        <div style="text-align:center;">
          <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;">PLACED</div>
          <div id="winPlaced" style="font-size:24px;font-weight:700;color:#a8c89a;">0</div>
        </div>
        <div style="text-align:center;">
          <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;">RIM LEFT</div>
          <div id="winRim" style="font-size:24px;font-weight:700;color:#cdd8e6;">100%</div>
        </div>
      </div>
      <div id="winPressR" style="font-size:14px;font-weight:600;color:#ffb67a;letter-spacing:0.08em;cursor:pointer;background:rgba(255,182,122,0.12);border:1px solid rgba(255,182,122,0.3);border-radius:10px;padding:10px 24px;display:inline-block;transition:background 0.15s, border-color 0.15s;margin-top:4px;">Press R to run it again</div>
    </div>
  `;
  root.appendChild(winCard);

  winTimeEl = winCard.querySelector("#winTime");
  winBestEl = winCard.querySelector("#winBest");
  winPlacedEl = winCard.querySelector("#winPlaced");
  winRimEl = winCard.querySelector("#winRim");
  winPressREl = winCard.querySelector("#winPressR");

  // Lose card.
  loseCard = document.createElement("div");
  loseCard.id = "card-lose";
  loseCard.style.cssText = "position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(6,8,14,0.55);backdrop-filter:blur(10px);pointer-events:auto;z-index:45;";
  loseCard.innerHTML = `
    <div style="max-width:460px;text-align:center;color:#f2d49a;padding:30px 34px;background:rgba(10,14,22,0.72);backdrop-filter:blur(8px);border:1px solid rgba(255,100,100,0.15);border-radius:18px;box-shadow:0 30px 80px rgba(0,0,0,0.6);">
      <div style="font-size:34px;font-weight:800;letter-spacing:0.02em;color:#e88a8a;text-shadow:0 0 20px rgba(232,138,138,0.3);margin-bottom:4px;">The void got you</div>
      <div style="font-size:14px;color:#9aa6b8;margin-bottom:20px;letter-spacing:0.04em;" id="loseReason">You fell into the sky below.</div>
      <div style="display:flex;justify-content:center;gap:28px;margin-bottom:18px;flex-wrap:wrap;">
        <div style="text-align:center;">
          <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;">SHARDS</div>
          <div id="loseShards" style="font-size:24px;font-weight:700;color:#8ad4ff;">0/8</div>
        </div>
        <div style="text-align:center;">
          <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;">TIME</div>
          <div id="loseTime" style="font-size:24px;font-weight:700;color:#f2d49a;">00:00</div>
        </div>
        <div style="text-align:center;">
          <div style="font-size:10px;letter-spacing:0.18em;color:#9aa6b8;">PLACED</div>
          <div id="losePlaced" style="font-size:24px;font-weight:700;color:#a8c89a;">0</div>
        </div>
      </div>
      <div id="losePressR" style="font-size:14px;font-weight:600;color:#ffb67a;letter-spacing:0.08em;cursor:pointer;background:rgba(255,182,122,0.12);border:1px solid rgba(255,182,122,0.3);border-radius:10px;padding:10px 24px;display:inline-block;transition:background 0.15s, border-color 0.15s;">Press R to try again</div>
    </div>
  `;
  root.appendChild(loseCard);

  loseShardsEl = loseCard.querySelector("#loseShards");
  loseTimeEl = loseCard.querySelector("#loseTime");
  losePlacedEl = loseCard.querySelector("#losePlaced");
  loseReasonEl = loseCard.querySelector("#loseReason");
  losePressREl = loseCard.querySelector("#losePressR");

  // Attach to body.
  document.body.appendChild(root);

  return {
    root,
    // Update functions (direct-call pattern).
    updateShardCounter: (n) => {
      if (shardEl) {
        shardEl.innerHTML = `${n}<span style="font-size:14px;color:#5d6b80;margin-left:2px;">/8</span>`;
      }
    },
    updateClock: (sec) => {
      if (clockEl) {
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        clockEl.textContent = `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
      }
    },
    updateIntegrity: (pct) => {
      if (integrityFill && integrityEl) {
        const clamped = Math.max(0, Math.min(100, pct));
        integrityFill.style.width = clamped + "%";
        integrityFill.style.background = integrityColor(clamped);
        integrityEl.textContent = Math.round(clamped) + "%";
      }
    },
    setWinTime: (sec) => {
      if (winTimeEl) {
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        winTimeEl.textContent = `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
      }
    },
    setBestTime: (sec) => {
      if (bestTimeEl && winBestEl) {
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        const txt = sec != null ? `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}` : "—";
        bestTimeEl.textContent = txt;
        winBestEl.textContent = txt;
      }
    },
    setPlaced: (n) => {
      if (winPlacedEl) winPlacedEl.textContent = n;
    },
    setRimLeft: (pct) => {
      if (winRimEl) winRimEl.textContent = Math.round(pct) + "%";
    },
    setLoseShards: (n) => {
      if (loseShardsEl) loseShardsEl.textContent = n + "/8";
    },
    setLoseTime: (sec) => {
      if (loseTimeEl) {
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        loseTimeEl.textContent = `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
      }
    },
    setLosePlaced: (n) => {
      if (losePlacedEl) losePlacedEl.textContent = n;
    },
    setLoseReason: (reason) => {
      if (loseReasonEl) loseReasonEl.textContent = reason;
    },
    showTitle: (seed, best) => {
      if (seedEl) seedEl.textContent = seed;
      if (bestTimeEl) bestTimeEl.textContent = best != null ? fmtTime(best) : "—";
      if (titleCard) titleCard.style.display = "flex";
      if (winCard) winCard.style.display = "none";
      if (loseCard) loseCard.style.display = "none";
      if (pauseCard) pauseCard.style.display = "none";
      if (crosshairEl) crosshairEl.style.opacity = "0";
      if (hotbarEl) hotbarEl.style.opacity = "0.35";
    },
    showPlay: () => {
      if (titleCard) titleCard.style.display = "none";
      if (winCard) winCard.style.display = "none";
      if (loseCard) loseCard.style.display = "none";
      if (pauseCard) pauseCard.style.display = "none";
      if (crosshairEl) crosshairEl.style.opacity = "1";
      if (hotbarEl) hotbarEl.style.opacity = "1";
    },
    showPause: () => {
      if (pauseCard) pauseCard.style.display = "flex";
      if (crosshairEl) crosshairEl.style.opacity = "0.25";
    },
    hidePause: () => {
      if (pauseCard) pauseCard.style.display = "none";
      if (crosshairEl) crosshairEl.style.opacity = "1";
    },
    showWin: () => {
      if (winCard) winCard.style.display = "flex";
      if (titleCard) titleCard.style.display = "none";
      if (loseCard) loseCard.style.display = "none";
      if (pauseCard) pauseCard.style.display = "none";
      if (crosshairEl) crosshairEl.style.opacity = "0";
      if (hotbarEl) hotbarEl.style.opacity = "0.35";
    },
    showLose: () => {
      if (loseCard) loseCard.style.display = "flex";
      if (titleCard) titleCard.style.display = "none";
      if (winCard) winCard.style.display = "none";
      if (pauseCard) pauseCard.style.display = "none";
      if (crosshairEl) crosshairEl.style.opacity = "0";
      if (hotbarEl) hotbarEl.style.opacity = "0.35";
    },
    toast: (msg, kind) => {
      toastQueue.push({ msg, kind, at: performance.now() });
      if (!toastShowing) showNextToast();
    },
    setSeed: (seed) => {
      if (seedEl) seedEl.textContent = seed;
    },
    updateHotbar: (inventory, selected) => {
      const order = CFG.HOTBAR;
      for (let i = 0; i < 6; i++) {
        const id = order[i];
        const count = inventory && inventory[id] != null ? inventory[id] : 0;
        const el = slotEls[i];
        if (!el) continue;
        // Paint icon.
        paintHotbarIcon(el.icon, id);
        // Count.
        el.count.textContent = count;
        // Dim empty.
        if (count === 0) {
          el.slot.style.opacity = "0.32";
        } else {
          el.slot.style.opacity = "1";
        }
        // Highlight selected.
        if (i === selected) {
          el.slot.style.boxShadow = "0 0 0 2px rgba(255,215,150,0.7), 0 0 18px rgba(255,215,150,0.25)";
          el.slot.style.borderColor = "rgba(255,215,150,0.7)";
          el.slot.style.transform = "translateY(-2px)";
        } else {
          el.slot.style.boxShadow = "none";
          el.slot.style.borderColor = "rgba(255,255,255,0.1)";
          el.slot.style.transform = "translateY(0)";
        }
      }
    },
  };
}

function integrityColor(pct) {
  if (pct > 70) return "linear-gradient(90deg,#6fcf8a,#4caf50)";
  if (pct > 45) return "linear-gradient(90deg,#f2c98a,#ffb67a)";
  if (pct > 25) return "linear-gradient(90deg,#ffb67a,#ff8a6a)";
  return "linear-gradient(90deg,#ff8a6a,#e85a5a)";
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}

// Paint an isometric hotbar icon for a block id onto a canvas.
function paintHotbarIcon(canvas, blockId) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 32, 32);
  const c = BLOCK_COLOURS[blockId];
  if (!c) return;
  const cx = 16, cy = 18, s = 8;
  // top
  ctx.fillStyle = c.top;
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s, cy - s / 2);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx - s, cy - s / 2);
  ctx.closePath();
  ctx.fill();
  // left
  ctx.fillStyle = c.side;
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - s / 2);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx, cy + s / 2);
  ctx.lineTo(cx - s, cy);
  ctx.closePath();
  ctx.fill();
  // right
  ctx.fillStyle = c.bottom;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + s, cy - s / 2);
  ctx.lineTo(cx + s, cy + s / 2);
  ctx.lineTo(cx, cy + s / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s, cy - s / 2);
  ctx.lineTo(cx + s, cy + s / 2);
  ctx.lineTo(cx, cy + s / 2);
  ctx.lineTo(cx - s, cy);
  ctx.lineTo(cx - s, cy - s / 2);
  ctx.closePath();
  ctx.stroke();
}

const BLOCK_COLOURS = {
  dirt: { top: "#b87a4a", side: "#8b5e38", bottom: "#5e3d22" },
  stone: { top: "#a8a8b0", side: "#7c7c84", bottom: "#56565c" },
  moss: { top: "#7a9a66", side: "#58764a", bottom: "#3a5030" },
  timber: { top: "#b08856", side: "#946c3e", bottom: "#6a4c28" },
  frond: { top: "#88c25a", side: "#5e943a", bottom: "#3e6a26" },
  crystal: { top: "#d8e0f0", side: "#a0b0d0", bottom: "#7080a0" },
};

function showNextToast() {
  if (toastQueue.length === 0) {
    toastShowing = false;
    if (toastEl) toastEl.style.opacity = "0";
    return;
  }
  const t = toastQueue.shift();
  if (toastEl) {
    toastEl.textContent = t.msg;
    toastEl.style.opacity = "1";
    toastEl.style.transform = "translateX(-50%) translateY(-6px)";
    toastShowing = true;
    toastTimer = performance.now() + 1800;
  }
}

export function updateToasts(now) {
  if (toastShowing && now > toastTimer) {
    if (toastEl) {
      toastEl.style.opacity = "0";
      toastEl.style.transform = "translateX(-50%) translateY(6px)";
    }
    toastShowing = false;
    setTimeout(showNextToast, 260);
  }
}

// Expose internals for shots to wire up best/seed at init.
export function setVisible(v) {
  if (root) root.style.opacity = v ? "1" : "0";
}
