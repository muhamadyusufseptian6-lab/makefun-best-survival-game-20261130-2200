// audio.js — synthesized sounds only: no audio files, no network, no assets.
// One job: tiny WebAudio blips, guarded so headless play-tests never crash.
import { makeRng } from './rng.js';

const noiseRng = makeRng(99);
let ctx = null;

function ac() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  const c = ac();
  if (!c) return;
  try {
    if (c.state === 'suspended') void c.resume();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur);
  } catch {
    // Headless or muted: silence is fine.
  }
}

function noiseBurst(dur, gain) {
  const c = ac();
  if (!c) return;
  try {
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (noiseRng.next() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(g);
    g.connect(c.destination);
    src.start();
  } catch {
    // Silence is fine.
  }
}

// name -> sound. Every call is fire-and-forget.
export function sfx(name) {
  if (name === 'chop') noiseBurst(0.09, 0.25);
  else if (name === 'mine') tone(190, 0.12, 'square', 0.12, 90);
  else if (name === 'pick') tone(660, 0.1, 'sine', 0.15, 880);
  else if (name === 'craft') { tone(440, 0.08, 'triangle', 0.15); setTimeout(() => tone(587, 0.1, 'triangle', 0.15), 80); }
  else if (name === 'fire') noiseBurst(0.35, 0.2);
  else if (name === 'growl') tone(70, 0.5, 'sawtooth', 0.14, 48);
  else if (name === 'fence') tone(140, 0.15, 'square', 0.15, 90);
  else if (name === 'bite') { tone(110, 0.2, 'sawtooth', 0.2, 60); noiseBurst(0.12, 0.2); }
  else if (name === 'win') { tone(523, 0.2, 'triangle', 0.15); setTimeout(() => tone(659, 0.25, 'triangle', 0.15), 180); setTimeout(() => tone(784, 0.4, 'triangle', 0.15), 360); }
  else if (name === 'lose') tone(220, 0.7, 'sawtooth', 0.14, 55);
}
