// STARDRIFT — audio.js
// Tiny synthesized sounds through WebAudio: no audio files, no network.
// A scan ping, a pickup chime, a jump whoosh, an alarm and a win motif.
// Sound starts on the first user gesture (browsers block autoplay) and
// N toggles mute. Every call is safe before the context exists.

let ctx = null;
let muted = false;
let alarmTimer = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  } catch {
    ctx = null;
  }
}

export function setMuted(m) {
  muted = m;
}

export function isMuted() {
  return muted;
}

function tone(freq, durMs, type, vol, slideTo = null, delayMs = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + durMs / 1000);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durMs / 1000 + 0.05);
}

export function playScan() {
  tone(880, 320, 'sine', 0.12, 1320);
  tone(1760, 200, 'sine', 0.05, 2200, 60);
}

export function playPickup() {
  tone(523, 140, 'triangle', 0.14);
  tone(659, 140, 'triangle', 0.14, null, 90);
  tone(784, 220, 'triangle', 0.16, null, 180);
}

export function playJump() {
  tone(180, 500, 'sawtooth', 0.08, 720);
  tone(90, 500, 'sine', 0.12, 40);
}

export function playDock() {
  tone(392, 120, 'square', 0.06);
  tone(523, 160, 'square', 0.06, null, 100);
}

export function playAlarm() {
  if (!ctx || muted) return;
  tone(220, 180, 'square', 0.07, 180);
  tone(220, 180, 'square', 0.07, 180, 240);
}

export function playWin() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((n, i) => tone(n, 260, 'triangle', 0.15, null, i * 150));
}

export function playLose() {
  tone(330, 400, 'sawtooth', 0.1, 110);
  tone(220, 600, 'sawtooth', 0.1, 70, 300);
}

// A repeating low-fuel alarm while fuel is critical; call each frame.
export function alarmTick(lowFuel, lowHull, nowMs) {
  if ((!lowFuel && !lowHull) || !ctx || muted) return;
  if (alarmTimer === null) alarmTimer = 0;
  if (nowMs - alarmTimer > 1600) {
    alarmTimer = nowMs;
    playAlarm();
  }
}
