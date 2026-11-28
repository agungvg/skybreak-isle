// Every sound in the game is synthesised with WebAudio: no samples, no files. Blocks chip and thud,
// the rim rumbles, shards chime, and win and fall get their own little phrases. The context is made
// on the first click so browsers allow it.
export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.42;
    master.connect(ctx.destination);
    const length = Math.floor(ctx.sampleRate * 1.2);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      last = (last + (Math.random() * 2 - 1) * 0.35) * 0.86;
      data[i] = last;
    }
  }

  function tone({ freq, to = freq, duration = 0.15, type = 'sine', gain = 0.2, delay = 0, attack = 0.005 }) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + duration);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp);
    amp.connect(master);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  function noise({ duration = 0.2, gain = 0.2, freq = 900, q = 0.9, delay = 0, type = 'bandpass' }) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  const api = {
    ensure,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.42;
      return muted;
    },
    isMuted: () => muted,
    breakBlock(type) {
      noise({ duration: 0.16, gain: 0.22, freq: 620 + (type % 5) * 160, q: 0.7 });
      tone({ freq: 210 + type * 22, to: 120, duration: 0.12, type: 'triangle', gain: 0.1 });
    },
    place() {
      noise({ duration: 0.08, gain: 0.16, freq: 400, q: 0.9 });
      tone({ freq: 140, to: 85, duration: 0.14, type: 'sine', gain: 0.16 });
    },
    step() {
      noise({ duration: 0.05, gain: 0.05, freq: 300 + Math.random() * 120, q: 0.5 });
    },
    crumble() {
      noise({ duration: 0.7, gain: 0.24, freq: 170, q: 0.4, type: 'lowpass' });
      noise({ duration: 0.35, gain: 0.12, freq: 900, q: 0.5, delay: 0.05 });
    },
    shard() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => tone({ freq, duration: 0.42, type: 'sine', gain: 0.12, delay: i * 0.06 }));
      tone({ freq: 1568, duration: 0.8, type: 'triangle', gain: 0.05, delay: 0.2 });
    },
    win() {
      const notes = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, i) => tone({ freq, duration: 0.9, type: 'triangle', gain: 0.1, delay: i * 0.11 }));
    },
    fall() {
      tone({ freq: 420, to: 55, duration: 1.1, type: 'sawtooth', gain: 0.1 });
      noise({ duration: 1.0, gain: 0.08, freq: 500, q: 0.3, type: 'lowpass' });
    },
    deny() {
      tone({ freq: 160, to: 120, duration: 0.08, type: 'square', gain: 0.05 });
    },
  };
  return api;
}
