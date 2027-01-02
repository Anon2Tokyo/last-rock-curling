// Last Rock — generated sound: stone rumble, brush swish, granite clicks.
// Everything is synthesised with WebAudio; the game ships no audio files.

let ctx = null;
let master = null;
let rumbleGain = null;
let sweepGain = null;
let muted = false;
let volume = 0.5;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  ctx = new AudioCtor();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : volume;
  master.connect(ctx.destination);
  rumbleGain = loopedNoise(220, 'lowpass');
  sweepGain = loopedNoise(2600, 'bandpass');
}

export function setVolume(v) {
  volume = v;
  if (master) master.gain.value = muted ? 0 : volume;
}

function loopedNoise(frequency, type) {
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(master);
  source.start();
  return gain;
}

// Called every frame with the delivered stone's speed and sweeping state.
export function updateStoneAudio(speed, sweeping) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rumble = Math.min(0.32, Math.max(0, (speed - 30) / 1500));
  rumbleGain.gain.setTargetAtTime(rumble, t, 0.08);
  sweepGain.gain.setTargetAtTime(sweeping && speed > 40 ? 0.16 : 0, t, 0.05);
}

export function playHit(strength) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1900 + strength * 900, t);
  osc.frequency.exponentialRampToValueAtTime(620, t + 0.07);
  gain.gain.setValueAtTime(0.05 + strength * 0.30, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.12);
}

export function playRelease() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(330, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.12);
  gain.gain.setValueAtTime(0.08, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.18);
}

export function playScore(good) {
  if (!ctx) return;
  const notes = good ? [523, 659, 784] : [392, 330, 262];
  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.13;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.36);
  });
}

export function playWin() {
  if (!ctx) return;
  const notes = [523, 659, 784, 1047];
  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.15;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.42);
  });
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : volume;
  return muted;
}
