// Procedural sound with WebAudio: soft footsteps, coin chimes, an oil-flask
// glug, the key's sparkle, a shadow's thud, the locked door's clunk, and a
// small win arpeggio. No audio files ship with the game; every sound is
// synthesised from oscillators and filtered noise, and a mute toggle and
// the browser's autoplay rules are both respected (the context resumes on
// the first key press or click).

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let stepFlip = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, duration, type, gainValue, slideTo) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function noise(duration, gainValue, filterFreq) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  return {
    unlock() {
      ensure();
    },
    setMuted(value) {
      muted = value;
    },
    isMuted() {
      return muted;
    },
    step() {
      stepFlip = !stepFlip;
      noise(0.07, 0.05, stepFlip ? 420 : 360);
    },
    coin() {
      tone(1180, 0.12, 'sine', 0.16, 1560);
      tone(1760, 0.18, 'sine', 0.08);
    },
    flask() {
      tone(320, 0.16, 'sine', 0.14, 520);
      noise(0.12, 0.04, 900);
    },
    key() {
      tone(880, 0.14, 'triangle', 0.16);
      tone(1320, 0.2, 'triangle', 0.12);
      tone(1760, 0.28, 'sine', 0.1);
    },
    hurt() {
      tone(160, 0.25, 'sawtooth', 0.12, 70);
      noise(0.18, 0.08, 500);
    },
    locked() {
      tone(140, 0.12, 'square', 0.08);
      tone(110, 0.16, 'square', 0.07);
    },
    hint() {
      tone(660, 0.12, 'sine', 0.1, 990);
    },
    win() {
      const notes = [523, 659, 784, 1046, 1318];
      notes.forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.32, 'triangle', 0.14), i * 95);
      });
    },
    click() {
      tone(740, 0.06, 'sine', 0.08);
    },
  };
}
