// Tumbleworks sound: tiny synthesized effects through WebAudio, no assets.
// The context is created on the first user gesture; every call is guarded,
// so a browser with audio off simply stays silent.

export function createSound() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      osc.connect(g).connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + dur);
    } catch { /* audio is best-effort */ }
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    click() { tone(660, 0.06, 'square', 0.05); },
    place() { tone(330, 0.09, 'triangle', 0.09, 520); },
    erase() { tone(220, 0.12, 'sawtooth', 0.06, 90); },
    impact(hard) {
      const v = Math.min(0.16, hard / 4000);
      tone(90 + Math.min(80, hard / 12), 0.12, 'sine', v, 55);
    },
    explode() {
      tone(160, 0.5, 'sawtooth', 0.16, 32);
      tone(70, 0.6, 'sine', 0.2, 28);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => tone(f, 0.22, 'triangle', 0.11), i * 110);
      });
    },
  };
}
