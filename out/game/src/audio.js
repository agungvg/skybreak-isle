// Skybreak Isle — audio: all WebAudio, no samples.
// Mining chips + thuds (pitch varies by block), soft placement thud,
// footsteps while walking, low rumble when rim blocks crumble nearby,
// rising chime arpeggio per shard, little fanfare on win,
// falling tone on losing, dull deny buzz when placing with an empty slot.
// Audio context starts on first click.

let actx = null;
let masterGain = null;
let started = false;

function ensure() {
  if (actx) return actx;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = actx.createGain();
    masterGain.gain.value = 0.5;
    masterGain.connect(actx.destination);
  } catch (_) {
    // No audio available.
    return null;
  }
  return actx;
}

export function ensureStarted() {
  const ctx = ensure();
  if (ctx && ctx.state === "suspended") {
    ctx.resume();
  }
  started = true;
}

function tone(freq, start, dur, type, gainVal, rampTo) {
  if (!actx) return;
  const osc = actx.createOscillator();
  const g = actx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gainVal, start + 0.006);
  if (rampTo != null) {
    g.gain.linearRampToValueAtTime(rampTo, start + dur);
  } else {
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  }
  osc.connect(g);
  g.connect(masterGain);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function noiseBurst(start, dur, gainVal, highpass) {
  if (!actx) return;
  const bufSize = actx.sampleRate * dur;
  const buf = actx.createBuffer(1, bufSize, actx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) {
    data[i] = (Math.random() * 2 - 1);
  }
  const src = actx.createBufferSource();
  src.buffer = buf;
  const g = actx.createGain();
  g.gain.setValueAtTime(gainVal, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  const filt = actx.createBiquadFilter();
  filt.type = "highpass";
  filt.frequency.value = highpass || 1200;
  src.connect(filt);
  filt.connect(g);
  g.connect(masterGain);
  src.start(start);
  src.stop(start + dur + 0.02);
}

// ---------- mining ----------

export function playMine(blockId, nearPlayer) {
  if (!actx) return;
  const now = actx.currentTime;
  const basePitch = ({
    grass: 220,
    dirt: 170,
    stone: 120,
    moss: 260,
    timber: 150,
    frond: 320,
    crystal: 620,
  })[blockId] || 200;
  // Pitch varies by block + a little randomness from the click position.
  const pitch = basePitch * (0.92 + Math.random() * 0.16);
  tone(pitch, now, 0.08, "square", 0.18, 0.01);
  // Thud layer.
  tone(basePitch * 0.5, now, 0.1, "sine", 0.12, 0.005);
  // Noise burst for chop.
  noiseBurst(now, 0.05, 0.1, 2000);
  if (nearPlayer) {
    // Add a little extra low thump if close.
    tone(basePitch * 0.35, now, 0.06, "sine", 0.1, 0.002);
  }
}

// ---------- placement ----------

export function playPlace() {
  if (!actx) return;
  const now = actx.currentTime;
  tone(110, now, 0.08, "sine", 0.16, 0.005);
  tone(70, now, 0.1, "triangle", 0.1, 0.002);
}

export function playPlaceDeny() {
  if (!actx) return;
  const now = actx.currentTime;
  tone(160, now, 0.12, "sawtooth", 0.12, 0.002);
  tone(120, now, 0.12, "square", 0.08, 0.002);
}

// ---------- footsteps ----------

let footstepIndex = 0;
const footstepSamples = [0, 1];

export function playFootstep() {
  if (!actx) return;
  const now = actx.currentTime;
  // Soft low thump, alternating pitch.
  const base = footstepIndex % 2 === 0 ? 90 : 105;
  tone(base, now, 0.05, "sine", 0.08, 0.001);
  tone(base * 0.5, now, 0.05, "sine", 0.05, 0.001);
  footstepIndex++;
}

// ---------- crumble rumble ----------

let rumbleNode = null;
let rumbleGain = null;
let rumblePlaying = false;

export function playCrumbleRumble(intensity) {
  if (!actx) return;
  const now = actx.currentTime;
  if (!rumblePlaying) {
    const bufSize = actx.sampleRate * 2;
    const buf = actx.createBuffer(1, bufSize, actx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }
    rumbleNode = actx.createBufferSource();
    rumbleNode.buffer = buf;
    rumbleNode.loop = true;
    rumbleGain = actx.createGain();
    rumbleGain.gain.value = 0;
    const filt = actx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 280;
    rumbleNode.connect(filt);
    filt.connect(rumbleGain);
    rumbleGain.connect(masterGain);
    rumbleNode.start(now);
    rumblePlaying = true;
  }
  rumbleGain.gain.setTargetAtTime(Math.min(0.6, intensity * 0.4), now, 0.08);
}

export function stopCrumbleRumble() {
  if (!rumblePlaying || !actx) return;
  const now = actx.currentTime;
  rumbleGain.gain.setTargetAtTime(0, now, 0.12);
  // Stop after fade.
  setTimeout(() => {
    if (rumbleNode) {
      try { rumbleNode.stop(); } catch (_) {}
      rumblePlaying = false;
      rumbleNode = null;
      rumbleGain = null;
    }
  }, 280);
}

// ---------- shard chime (rising arpeggio) ----------

const shardChimeNotes = [523.25, 659.25, 783.99, 1046.5]; // C5,C#5,D#5,E5-ish

export function playShardChime(index) {
  if (!actx) return;
  const now = actx.currentTime;
  const notes = shardChimeNotes;
  const base = notes[index % notes.length];
  // Rising arpeggio of 3 notes.
  const seq = [base, base * 1.25, base * 1.5];
  seq.forEach((f, i) => {
    tone(f, now + i * 0.07, 0.25, "sine", 0.14, 0.002);
    tone(f * 0.5, now + i * 0.07, 0.25, "triangle", 0.06, 0.001);
  });
  // Sparkle.
  noiseBurst(now, 0.04, 0.05, 4000);
}

// ---------- win fanfare ----------

export function playWinFanfare() {
  if (!actx) return;
  const now = actx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
  notes.forEach((f, i) => {
    tone(f, now + i * 0.12, 0.3, "sine", 0.15, 0.003);
    tone(f * 2, now + i * 0.12, 0.3, "sine", 0.05, 0.001);
  });
  // Cheerful noise sparkle at the end.
  noiseBurst(now + notes.length * 0.12 + 0.1, 0.15, 0.06, 5000);
}

// ---------- lose fall ----------

export function playLoseFall() {
  if (!actx) return;
  const now = actx.currentTime;
  // Falling tone — pitch drops.
  const osc = actx.createOscillator();
  const g = actx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(320, now);
  osc.frequency.exponentialRampToValueAtTime(60, now + 1.2);
  g.gain.setValueAtTime(0.18, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(now);
  osc.stop(now + 1.5);
  // Low thud on "land" (we just play it at end).
  tone(50, now + 1.2, 0.3, "sine", 0.2, 0.001);
}

// ---------- master volume control ----------

export function setMasterGain(val) {
  if (masterGain) masterGain.gain.value = Math.max(0, Math.min(1, val));
}

export function isStarted() {
  return started;
}
