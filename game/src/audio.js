// The game's own sound, made with the browser's audio oscillators: no sound files, nothing to load.
// Every cue is a short shaped tone, so a step ticks, a key chimes, a flare whooshes and the exit
// gate opens on a rising chord. The context is created on the first key press, as browsers require.

let context = null;
let master = null;

function ensureContext() {
  if (context !== null) return context;
  const Ctor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (Ctor === undefined) return null;
  context = new Ctor();
  master = context.createGain();
  master.gain.value = 0.22;
  master.connect(context.destination);
  return context;
}

function tone({ frequency, endFrequency, duration, type = 'sine', gain = 0.5, delay = 0 }) {
  const ctx = ensureContext();
  if (ctx === null || ctx.state === 'suspended') return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  if (endFrequency !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.03, duration * 0.3));
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp);
  amp.connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noise({ duration, gain = 0.25, delay = 0 }) {
  const ctx = ensureContext();
  if (ctx === null || ctx.state === 'suspended') return;
  const frames = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < frames; index += 1) {
    data[index] = (Math.random() * 2 - 1) * (1 - index / frames) ** 2;
  }
  const source = ctx.createBufferSource();
  const amp = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  amp.gain.value = gain;
  source.buffer = buffer;
  source.connect(filter);
  filter.connect(amp);
  amp.connect(master);
  source.start(ctx.currentTime + delay);
}

export function wakeAudio() {
  const ctx = ensureContext();
  if (ctx !== null && ctx.state === 'suspended') ctx.resume();
}

export function playStep() {
  tone({ frequency: 210, endFrequency: 150, duration: 0.07, type: 'triangle', gain: 0.16 });
}

export function playBump() {
  tone({ frequency: 96, endFrequency: 60, duration: 0.12, type: 'sawtooth', gain: 0.2 });
}

export function playKey() {
  tone({ frequency: 880, duration: 0.1, type: 'sine', gain: 0.3 });
  tone({ frequency: 1320, duration: 0.16, type: 'sine', gain: 0.22, delay: 0.07 });
  tone({ frequency: 1760, duration: 0.22, type: 'sine', gain: 0.16, delay: 0.14 });
}

export function playFlare() {
  noise({ duration: 0.45, gain: 0.22 });
  tone({ frequency: 320, endFrequency: 1400, duration: 0.35, type: 'sawtooth', gain: 0.14 });
}

export function playGate() {
  tone({ frequency: 420, duration: 0.3, type: 'triangle', gain: 0.24 });
  tone({ frequency: 630, duration: 0.34, type: 'triangle', gain: 0.2, delay: 0.1 });
  tone({ frequency: 840, duration: 0.5, type: 'sine', gain: 0.2, delay: 0.22 });
}

export function playCaught() {
  tone({ frequency: 220, endFrequency: 70, duration: 0.5, type: 'square', gain: 0.18 });
  noise({ duration: 0.3, gain: 0.18 });
}

export function playWin() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((frequency, index) => {
    tone({ frequency, duration: 0.55, type: 'sine', gain: 0.22, delay: index * 0.13 });
  });
}

export function playLose() {
  const notes = [392, 311.13, 246.94, 196];
  notes.forEach((frequency, index) => {
    tone({ frequency, duration: 0.6, type: 'triangle', gain: 0.2, delay: index * 0.16 });
  });
}
