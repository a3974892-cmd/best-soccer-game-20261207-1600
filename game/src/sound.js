// Comet Cup Soccer — tiny synthesized sounds via WebAudio. No audio
// files, no network: every sound is an oscillator blip. One job: beeps.

export function createSound() {
  const s = { ctx: null, enabled: true };
  return s;
}

function ensure(s) {
  if (!s.enabled) return null;
  try {
    if (!s.ctx) s.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (s.ctx.state === 'suspended') void s.ctx.resume();
    return s.ctx;
  } catch {
    s.enabled = false;
    return null;
  }
}

function blip(s, freq, dur, type, gain) {
  const ctx = ensure(s);
  if (!ctx) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch { /* sound is decoration; never break the game */ }
}

export function kickSound(s) { blip(s, 180, 0.08, 'triangle', 0.12); }
export function passSound(s) { blip(s, 320, 0.06, 'sine', 0.07); }
export function goalSound(s) {
  blip(s, 523, 0.16, 'sine', 0.12);
  setTimeout(() => blip(s, 659, 0.16, 'sine', 0.12), 130);
  setTimeout(() => blip(s, 784, 0.3, 'sine', 0.14), 260);
}
export function whistleSound(s) {
  blip(s, 2100, 0.12, 'square', 0.05);
  setTimeout(() => blip(s, 2100, 0.22, 'square', 0.05), 160);
}
