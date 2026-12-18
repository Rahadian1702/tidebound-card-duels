// Tiny synthesized sound kit: no audio files, everything is WebAudio oscillators.

let context = null;
let muted = false;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) context = new AudioCtor();
  }
  if (context && context.state === "suspended") context.resume();
  return context;
}

function tone(freq, start, length, type, volume, slideTo) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const at = ctx.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export const sounds = {
  deal() { tone(520, 0, 0.09, "triangle", 0.12, 760); },
  play() { tone(660, 0, 0.1, "triangle", 0.16, 990); },
  hit() { tone(190, 0, 0.18, "sawtooth", 0.2, 70); tone(90, 0, 0.22, "square", 0.12, 50); },
  guard() { tone(340, 0, 0.16, "sine", 0.18, 520); },
  heal() { tone(523, 0, 0.16, "sine", 0.14); tone(659, 0.09, 0.16, "sine", 0.14); tone(784, 0.18, 0.24, "sine", 0.14); },
  combo() { tone(880, 0, 0.12, "triangle", 0.18); tone(1175, 0.08, 0.2, "triangle", 0.18); },
  spectrum() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.22, "triangle", 0.18)); },
  hurt() { tone(240, 0, 0.2, "sawtooth", 0.18, 110); },
  draft() { tone(698, 0, 0.14, "sine", 0.16); tone(932, 0.1, 0.24, "sine", 0.16); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.13, 0.34, "triangle", 0.2)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.18, 0.36, "triangle", 0.18)); },
  denied() { tone(160, 0, 0.14, "square", 0.1, 130); },
};
