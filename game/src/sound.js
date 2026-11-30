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

  // ---- Background music: a quiet pentatonic loop, best-effort. ----
  // A lookahead scheduler (every 250 ms, notes up to 0.6 s ahead) plays a
  // 16-step melody over a soft bass line. It only runs after the first
  // user gesture (unlock) and while the context is running; mute stops
  // it, unmute restarts it. Audio never touches game state or the
  // deterministic screenshots (shot mode never calls unlock).
  // Two 16-step phrases (A / B) alternate each loop so the background
  // music varies instead of repeating one phrase forever.
  const MELODY_A = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 523.25,
    587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25];
  const MELODY_B = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0,
    493.88, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33];
  const BASS = [130.81, 130.81, 130.81, 130.81, 98.0, 98.0, 98.0, 98.0,
    110.0, 110.0, 110.0, 110.0, 87.31, 87.31, 87.31, 87.31];
  const STEP_DUR = 60 / 112 / 2; // 8th notes at 112 bpm
  let musicTimer = null;
  let nextNoteTime = 0;
  let musicStep = 0;

  function musicNote(freq, when, dur, gainVal, type) {
    const c = ctx;
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gainVal, when + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, when + dur);
      osc.connect(g).connect(c.destination);
      osc.start(when);
      osc.stop(when + dur + 0.05);
    } catch { /* audio is best-effort */ }
  }

  function scheduleMusic() {
    if (muted || !ctx || ctx.state !== 'running') return;
    try {
      while (nextNoteTime < ctx.currentTime + 0.6) {
        const s = musicStep % 16;
        const phrase = Math.floor(musicStep / 16) % 2 === 0 ? MELODY_A : MELODY_B;
        musicNote(phrase[s], nextNoteTime, STEP_DUR * 1.8, 0.035, 'triangle');
        if (s % 4 === 0) musicNote(BASS[s], nextNoteTime, STEP_DUR * 3.6, 0.05, 'sine');
        nextNoteTime += STEP_DUR;
        musicStep += 1;
      }
    } catch { /* audio is best-effort */ }
  }

  function startMusic() {
    if (musicTimer || muted) return;
    const c = ensure();
    if (!c) return;
    try {
      nextNoteTime = c.currentTime + 0.1;
      musicStep = 0;
      musicTimer = setInterval(scheduleMusic, 250);
    } catch { musicTimer = null; }
  }

  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  return {
    unlock() { ensure(); startMusic(); },
    toggleMute() {
      muted = !muted;
      if (muted) stopMusic();
      else startMusic();
      return muted;
    },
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
