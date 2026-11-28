// The DOM overlay: shard counter, island-integrity bar, clock, six-slot hotbar with isometric
// block icons, crosshair, short toasts, and the title / paused / win / lose cards. The HUD owns no
// game state; the game pushes numbers in and shows or hides whole screens.
import { GOAL, BLOCKS } from './config.js';
import { paintIcon } from './textures.js';

const formatTime = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export function createHud(root) {
  root.innerHTML = `
    <div class="brand">Skybreak <span>Isle</span></div>
    <div class="status">
      <div class="shardline"><span>Sky-shards</span><b id="shards">0</b></div>
      <div class="timer" id="timer">00:00</div>
      <div class="integrity">
        <div class="row"><span>Island integrity</span><b id="integrity">100%</b></div>
        <div class="bar"><i id="bar"></i></div>
      </div>
    </div>
    <div class="crosshair"></div>
    <div class="hotbar" id="hotbar"></div>
    <div class="toast" id="toast"></div>
    <div class="overlay hidden" id="overlay"></div>
  `;

  const shardsEl = root.querySelector('#shards');
  const integrityEl = root.querySelector('#integrity');
  const barEl = root.querySelector('#bar');
  const timerEl = root.querySelector('#timer');
  const hotbarEl = root.querySelector('#hotbar');
  const toastEl = root.querySelector('#toast');
  const overlayEl = root.querySelector('#overlay');
  const statusEl = root.querySelector('.status');
  const brandEl = root.querySelector('.brand');
  const crossEl = root.querySelector('.crosshair');
  let toastTimer = 0;
  let slots = [];
  let lastShards = -1;

  function buildHotbar() {
    hotbarEl.innerHTML = '';
    slots = [];
    for (let i = 0; i < 6; i += 1) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = `<span class="key">${i + 1}</span><span class="n">0</span>`;
      hotbarEl.appendChild(slot);
      slots.push({ el: slot, icon: null, count: slot.querySelector('.n') });
    }
  }
  buildHotbar();

  function setShards(count) {
    if (count === lastShards) return;
    lastShards = count;
    shardsEl.textContent = `${count}/${GOAL}`;
    if (count > 0) {
      shardsEl.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }],
        { duration: 360, easing: 'ease-out' },
      );
    }
  }

  function setIntegrity(value) {
    const pct = Math.round(value * 100);
    integrityEl.textContent = `${pct}%`;
    barEl.style.width = `${Math.max(1.5, value * 100)}%`;
    barEl.style.background = pct > 65
      ? 'linear-gradient(90deg, #8fe28a, #ffd27a)'
      : pct > 35
        ? 'linear-gradient(90deg, #ffd27a, #ff9d5c)'
        : 'linear-gradient(90deg, #ff7a5c, #ff4f4f)';
  }

  function setTime(seconds) {
    timerEl.textContent = formatTime(seconds);
  }

  function setHotbar(types, counts, selected) {
    types.forEach((type, i) => {
      const slot = slots[i];
      if (!slot) return;
      if (slot.icon !== type) {
        slot.icon = type;
        const old = slot.el.querySelector('canvas');
        if (old) old.remove();
        slot.el.insertBefore(paintIcon(type, 44), slot.el.firstChild);
      }
      slot.count.textContent = counts[type] ?? 0;
      slot.el.classList.toggle('on', i === selected);
      slot.el.classList.toggle('empty', (counts[type] ?? 0) <= 0);
    });
  }

  function toast(text, seconds = 2.6) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), seconds * 1000);
  }

  function hidePlayUi(hidden) {
    const display = hidden ? 'none' : '';
    statusEl.style.display = display;
    brandEl.style.display = display;
    hotbarEl.style.display = display;
    crossEl.style.display = display;
  }

  function overlay(html) {
    if (!html) {
      overlayEl.classList.add('hidden');
      overlayEl.innerHTML = '';
      return;
    }
    overlayEl.classList.remove('hidden');
    overlayEl.innerHTML = html;
  }

  function title({ seed, best }) {
    hidePlayUi(true);
    overlay(`
      <div class="card">
        <div class="kicker">A floating voxel isle</div>
        <h1>SKYBREAK<br><em>ISLE</em></h1>
        <p class="tag">Mine the sky-rock, bridge out across the void, and gather eight sky-shards.
          Your blocks hold. The isle's rim is already cracking.</p>
        <div class="cta">Click to drop in</div>
        <div class="keys">
          <span><kbd>WASD</kbd>move</span>
          <span><kbd>Mouse</kbd>look</span>
          <span><kbd>LMB</kbd>break</span>
          <span><kbd>RMB</kbd>place</span>
          <span><kbd>1-6</kbd>block</span>
          <span><kbd>Space</kbd>jump</span>
          <span><kbd>Shift</kbd>sprint</span>
          <span><kbd>R</kbd>restart</span>
        </div>
        <div class="timer" style="margin-top:18px">Seed ${seed}${best ? ` &middot; best ${formatTime(best)}` : ''}</div>
      </div>
    `);
  }

  function paused() {
    hidePlayUi(false);
    overlay(`
      <div class="card">
        <div class="kicker">The isle waits</div>
        <h2>Paused</h2>
        <div class="cta">Click to resume</div>
      </div>
    `);
  }

  function won({ time, best, placed, integrity }) {
    hidePlayUi(false);
    overlay(`
      <div class="card">
        <div class="kicker">All eight shards</div>
        <h2>Isle Complete</h2>
        <div class="stats">
          <div class="good">Time<b>${formatTime(time)}</b></div>
          <div>Best<b>${formatTime(best || time)}</b></div>
          <div>Blocks placed<b>${placed}</b></div>
          <div>Rim left<b>${Math.round(integrity * 100)}%</b></div>
        </div>
        <div class="cta">Press R to run it again</div>
      </div>
    `);
  }

  function lost({ time, shards, placed, reason }) {
    hidePlayUi(false);
    overlay(`
      <div class="card">
        <div class="kicker">${reason}</div>
        <h2>You Fell</h2>
        <div class="stats">
          <div>Shards<b>${shards}/${GOAL}</b></div>
          <div>Time<b>${formatTime(time)}</b></div>
          <div>Blocks placed<b>${placed}</b></div>
        </div>
        <div class="cta">Press R to try again</div>
      </div>
    `);
  }

  function play() {
    hidePlayUi(false);
    overlay(null);
  }

  function setVisible(visible) {
    root.style.visibility = visible ? 'visible' : 'hidden';
  }

  return {
    setShards,
    setIntegrity,
    setTime,
    setHotbar,
    toast,
    title,
    paused,
    won,
    lost,
    play,
    setVisible,
    blockName: (type) => (BLOCKS[type] ? BLOCKS[type].name : 'Air'),
  };
}
