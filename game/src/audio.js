// WebAudio synth sound: every effect is an oscillator (or a noise burst)
// shaped by an envelope — no audio files, nothing to download. The context
// is created lazily on the first user gesture, so the title screen stays
// silent until the player presses something; `M` toggles mute.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const t = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Audio is decoration: never let a sound break the game.
    }
  }

  function noise(dur, vol, filterFreq) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const t = c.currentTime;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buffer = c.createBuffer(1, len, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = c.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t);
    } catch {
      // Audio is decoration: never let a sound break the game.
    }
  }

  return {
    /** Call on the first user gesture so the browser unlocks audio. */
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    swing() {
      noise(0.12, 0.25, 2400);
      tone(320, 0.1, 'sine', 0.08, 140);
    },
    hit(damage) {
      const base = damage >= 9 ? 150 : 190;
      tone(base, 0.14, 'square', 0.22, 60);
      noise(0.1, 0.3, 900);
    },
    block() {
      tone(880, 0.08, 'triangle', 0.18, 660);
      noise(0.06, 0.16, 5200);
    },
    special() {
      tone(180, 0.4, 'sawtooth', 0.2, 720);
      noise(0.35, 0.22, 1800);
    },
    jump() {
      tone(280, 0.12, 'sine', 0.1, 520);
    },
    ko() {
      tone(90, 0.7, 'sawtooth', 0.3, 40);
      noise(0.6, 0.35, 500);
      tone(520, 0.25, 'triangle', 0.16, 780);
    },
    roundStart() {
      tone(392, 0.12, 'triangle', 0.2);
      setTimeout(() => tone(523, 0.16, 'triangle', 0.2), 110);
      setTimeout(() => tone(659, 0.22, 'triangle', 0.22), 220);
    },
    matchWin() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, i) => setTimeout(() => tone(n, 0.3, 'triangle', 0.2), i * 130));
    },
  };
}
