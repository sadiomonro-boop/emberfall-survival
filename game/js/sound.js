// sound.js — tiny synthesised sound effects, no audio files needed.
// One clear job: short WebAudio blips for chop, pickup, bite, howl and craft.

export function makeSound() {
  return { ctx: null, muted: false, enabled: false };
}

function ensure(sound) {
  if (sound.ctx) return sound.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    sound.ctx = new AC();
    sound.enabled = true;
  } catch (e) {
    sound.enabled = false;
  }
  return sound.ctx;
}

function blip(sound, freq, dur, type, vol, slideTo) {
  if (sound.muted) return;
  const ctx = ensure(sound);
  if (!ctx || ctx.state === 'suspended') {
    if (ctx) ctx.resume().catch(() => {});
    return;
  }
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch (e) { /* audio is garnish; never break the game */ }
}

export function playChop(sound) { blip(sound, 180, 0.09, 'square', 0.08, 90); }
export function playMine(sound) { blip(sound, 320, 0.07, 'square', 0.07, 160); }
export function playPick(sound) { blip(sound, 660, 0.12, 'sine', 0.10, 880); }
export function playEat(sound) { blip(sound, 440, 0.14, 'sine', 0.10, 300); }
export function playBuild(sound) {
  blip(sound, 220, 0.10, 'triangle', 0.12, 330);
  setTimeout(() => blip(sound, 330, 0.12, 'triangle', 0.12, 440), 90);
}
export function playClick(sound) { blip(sound, 520, 0.06, 'sine', 0.08, 640); }
export function playBite(sound) { blip(sound, 140, 0.18, 'sawtooth', 0.14, 60); }
export function playWolfDown(sound) { blip(sound, 300, 0.3, 'triangle', 0.12, 90); }
export function playHowl(sound) { blip(sound, 520, 0.9, 'sine', 0.05, 760); }
export function playDawn(sound) {
  blip(sound, 392, 0.25, 'sine', 0.09, 523);
  setTimeout(() => blip(sound, 523, 0.3, 'sine', 0.09, 659), 180);
}
export function toggleMute(sound) {
  sound.muted = !sound.muted;
  return sound.muted;
}

// Call once from a user gesture so the browser lets audio start at all.
export function unlockAudio(sound) {
  const ctx = ensure(sound);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}
