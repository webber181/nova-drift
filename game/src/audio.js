// Every sound is synthesized live with WebAudio: engine hum, scan ping, pickup chimes, warnings, impacts, fanfare.
export function createAudio() {
  let ctx = null, master = null, hum = null, noiseBuf = null, muted = false;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let x = 22222;
    for (let i = 0; i < d.length; i++) d[i] = ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), osc = ctx.createOscillator(), og = ctx.createGain(), g = ctx.createGain();
    src.buffer = noiseBuf;
    src.loop = true;
    lp.type = 'lowpass';
    lp.frequency.value = 300;
    osc.type = 'sawtooth';
    osc.frequency.value = 45;
    og.gain.value = 0.12;
    g.gain.value = 0;
    src.connect(lp);
    osc.connect(og).connect(lp);
    lp.connect(g).connect(master);
    src.start();
    osc.start();
    hum = { g, lp, osc };
  }

  function tone(freq, dur, type = 'sine', vol = 0.3, when = 0, slide = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise(dur, freq, vol) {
    if (!ctx) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(60, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t);
    s.stop(t + dur);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Thruster hum: louder while burning, pitch rising with speed. */
    engine(thrust, speed, boost) {
      if (!hum) return;
      const t = ctx.currentTime;
      hum.g.gain.setTargetAtTime(thrust ? (boost ? 0.32 : 0.2) : 0.03 + Math.min(speed / 900, 1) * 0.04, t, 0.08);
      hum.lp.frequency.setTargetAtTime(200 + speed * 1.3 + (boost ? 700 : 0), t, 0.1);
      hum.osc.frequency.setTargetAtTime(38 + speed * 0.08, t, 0.1);
    },
    silence() {
      if (hum) hum.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
    scanTick: (p) => tone(500 + p * 900, 0.07, 'triangle', 0.08),
    ping() {
      tone(880, 0.6, 'sine', 0.3, 0, 1760);
      tone(1320, 0.7, 'sine', 0.18, 0.12);
      tone(1980, 0.8, 'sine', 0.1, 0.24);
    },
    chime(kind) {
      const b = kind === 'relic' ? 523 : kind === 'gas' ? 784 : 988;
      tone(b, 0.18, 'triangle', 0.2);
      tone(b * 1.5, 0.26, 'triangle', 0.16, 0.07);
      if (kind === 'relic') tone(b * 2, 0.5, 'sine', 0.14, 0.15);
    },
    warn() {
      tone(220, 0.22, 'square', 0.1);
      tone(165, 0.3, 'square', 0.1, 0.26);
    },
    thud(p) {
      noise(0.35, 500, 0.5 * p + 0.15);
      tone(110, 0.3, 'sine', 0.4 * p + 0.1, 0, 40);
    },
    flare() {
      noise(1.6, 1200, 0.3);
      tone(90, 1.4, 'sawtooth', 0.1, 0, 45);
    },
    dock() {
      tone(392, 0.2, 'sine', 0.2);
      tone(587, 0.35, 'sine', 0.2, 0.15);
    },
    refine: () => tone(300, 0.3, 'sawtooth', 0.08, 0, 900),
    count: (go) => tone(go ? 880 : 440, go ? 0.5 : 0.15, 'square', 0.1),
    fanfare() {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i > 4 ? 0.7 : 0.22, 'triangle', 0.2, i * 0.13));
    },
    boom() {
      noise(1.4, 700, 0.8);
      tone(80, 1.1, 'sine', 0.5, 0, 25);
    },
  };
}
