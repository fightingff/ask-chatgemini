// Original score for the two orbits. All signals, including the room response,
// are synthesized locally. The sole AudioContext is created by enable().
function createDuelScore() {
  let live = null;
  let disposed = false;
  const unit = (n) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);
  const hz = (key) => 440 * 2 ** ((key - 69) / 12);
  const beat = 60 / 76;

  function build(ctx) {
    function gain(level, out) {
      const node = ctx.createGain();
      node.gain.value = level;
      node.connect(out);
      return node;
    }
    function filter(type, hz, out) {
      const node = ctx.createBiquadFilter();
      node.type = type;
      node.frequency.value = hz;
      node.Q.value = 0.65;
      node.connect(out);
      return node;
    }
    function pan(side, out) {
      if (!ctx.createStereoPanner) return out;
      const node = ctx.createStereoPanner();
      node.pan.value = side;
      node.connect(out);
      return node;
    }
    function osc(type, frequency, out, time = ctx.currentTime) {
      const node = ctx.createOscillator();
      node.type = type;
      node.frequency.value = frequency;
      node.connect(out);
      node.start(time);
      return node;
    }

    // Keep headroom after the compressor, with a bounded transfer curve even
    // when several hits coincide. The master also fades on shutdown.
    const master = gain(0, ctx.destination);
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => 0.3 * Math.tanh((i - 512) / 190));
    ceiling.connect(master);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 9;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.26;
    limiter.connect(ceiling);
    const mix = filter("highpass", 32, filter("lowpass", 6100, limiter));
    const air = gain(1, mix);
    master.gain.setTargetAtTime(0.57, ctx.currentTime, 0.12);

    // Independent stereo reflections with a dark decaying tail. Reuse the
    // same texture for the brief, filtered air sound at each camera cut.
    const room = ctx.createConvolver();
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.95), ctx.sampleRate);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const wind = noise.getChannelData(0);
    let seed = 62419;
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2147483648 - 1;
    for (let i = 0; i < wind.length; i++) wind[i] = random();
    for (let channel = 0; channel < 2; channel++) {
      const data = ir.getChannelData(channel);
      let color = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate;
        color += 0.37 * (random() - color);
        if (t > 0.024) data[i] = color * Math.exp(-3.9 * t);
      }
    }
    room.buffer = ir;
    room.connect(gain(0.28, mix));
    air.connect(filter("highpass", 190, room));
    for (const side of [-1, 1]) {
      const delay = ctx.createDelay(1);
      delay.delayTime.value = beat * (side < 0 ? 0.375 : 0.5);
      const echo = filter("lowpass", 2700, delay);
      air.connect(echo);
      delay.connect(gain(0.19, echo));
      delay.connect(gain(0.17, pan(side * 0.78, mix)));
    }

    // A D/A pedal and slowly breathing upper voices. The four voicings share
    // common tones so a skipped step can settle without a hard key change.
    const voicings = [
      [50, 53, 57, 64],
      [50, 55, 57, 60],
      [48, 53, 57, 64],
      [50, 55, 60, 64],
    ];
    const pad = filter("lowpass", 760, gain(0.68, air));
    const voices = [38, 45, ...voicings[0]].map((key, i) => {
      const volume = [0.08, 0.044, 0.041, 0.026, 0.027, 0.022][i];
      const envelope = gain(volume, pan([0, 0.04, -0.44, 0.55, -0.24, 0.28][i], pad));
      osc("sine", 0.042 + i * 0.019, gain(volume * 0.34, envelope.gain));
      const tone = osc(i === 2 || i === 4 ? "triangle" : "sine", hz(key), envelope);
      tone.detune.value = [0, 0, -3, 4, 2, -5][i];
      return tone;
    });

    // Keep the rising fifth alive but silent between holds. Per-frame input
    // touches AudioParams only, without allocating nodes or timers.
    const swell = gain(0, air);
    const lift = filter("lowpass", 460, gain(0.78, swell));
    const tension = [1, 1.5, 2.002].map((ratio, i) =>
      osc(
        i === 1 ? "triangle" : "sine",
        hz(50) * ratio,
        gain([0.09, 0.07, 0.032][i], pan((i - 1) * 0.55, lift)),
      ),
    );
    let pressure = 0;
    function charge(value) {
      const v = unit(value);
      if (v === pressure) return;
      pressure = v;
      const now = ctx.currentTime;
      swell.gain.setTargetAtTime(v ** 1.35, now, v ? 0.048 : 0.035);
      lift.frequency.setTargetAtTime(460 + v * 1750, now, 0.08);
      for (const tone of tension) tone.detune.setTargetAtTime(1200 * v * v, now, 0.06);
    }
    function note(key, t, length, volume, side, lastKey = key) {
      const envelope = gain(0, pan(side, air));
      const tone = osc("sine", hz(key), envelope, t);
      if (lastKey !== key) tone.frequency.exponentialRampToValueAtTime(hz(lastKey), t + length * 0.56);
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(volume, t + 0.018);
      envelope.gain.exponentialRampToValueAtTime(0.00008, t + length);
      tone.stop(t + length + 0.02);
    }
    function sweep(time, side, level) {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      const envelope = gain(0, pan(side * 0.4, air));
      const breeze = filter("bandpass", 360, envelope);
      source.connect(breeze);
      breeze.frequency.setValueAtTime(360, time);
      breeze.frequency.exponentialRampToValueAtTime(2100, time + 0.21);
      breeze.frequency.exponentialRampToValueAtTime(450, time + 0.7);
      envelope.gain.setValueAtTime(0, time);
      envelope.gain.linearRampToValueAtTime(level, time + 0.18);
      envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.72);
      source.start(time, 0, 0.74);
    }
    let lastCue = -Infinity,
      lastBurst = -Infinity;
    function cue({ index = 0, web = false, final = false } = {}) {
      const t = ctx.currentTime;
      if (t - lastCue < 0.15) return;
      lastCue = t;
      const chord = final ? [50, 57, 62, 64] : voicings[(index >>> 0) % voicings.length];
      chord.forEach((key, i) => voices[i + 2].frequency.setTargetAtTime(hz(key), t, 0.125));
      const side = web ? 1 : -1;
      sweep(t, side, 0.046);
      // Local rises through a fifth, web answers downwards. At resolution
      // their notes meet in the centre and leave the add9 ringing.
      const theme = final ? [57, 64, 69, 74] : web ? [76, 72, 69] : [62, 69, 74];
      theme.forEach((key, i) => {
        const at = t + 0.12 + i * beat * 0.375;
        const x = side * (0.62 - i * 0.2);
        note(key, at, 2.3, 0.093 - i * 0.014, x);
        note(key + 12, at + 0.008, 0.9, 0.013, x * 0.5);
      });
    }
    function burst(power) {
      charge(0);
      const t = ctx.currentTime,
        v = unit(power);
      if (!v || t - lastBurst < 0.32) return;
      lastBurst = t;
      note(50, t, 1.25, 0.19 * v, 0, 33);
      sweep(t, 0, 0.109 * v);
      [62, 69, 74, 76, 81].forEach((key, i) => note(key, t + 0.045 * i, 2.5, 0.055 * v, (i - 2) * 0.38));
    }
    return { master, charge, cue, burst };
  }

  // A stale permission/resume promise must not restart a muted session.
  function disable() {
    const session = live;
    if (!session) return;
    live = null;
    document.removeEventListener("visibilitychange", visibility);
    const { ctx, engine } = session;
    const close = () => ctx.close().catch(() => {});
    if (!engine || ctx.state !== "running") return close();
    const volume = engine.master.gain;
    volume.cancelScheduledValues(ctx.currentTime);
    volume.setTargetAtTime(0, ctx.currentTime, 0.009);
    setTimeout(close, 65);
  }
  async function visibility() {
    const session = live;
    if (!session) return;
    try {
      if (document.hidden) {
        session.engine?.charge(0);
        await session.ctx.suspend();
      } else await session.ctx.resume();
    } catch {
      if (live === session) disable();
    }
  }
  async function enable() {
    if (disposed || document.hidden) return false;
    if (live) return live.ready;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    let ctx;
    try {
      ctx = new Audio();
    } catch {
      return false;
    }
    const session = (live = { ctx });
    document.addEventListener("visibilitychange", visibility);
    session.ready = (async () => {
      try {
        await ctx.resume();
        if (live !== session) return false;
        if (document.hidden || ctx.state !== "running") {
          disable();
          return false;
        }
        session.engine = build(ctx);
        return true;
      } catch {
        if (live === session) disable();
        return false;
      }
    })();
    return session.ready;
  }
  function current() {
    return !document.hidden && live?.ctx.state === "running" ? live.engine : null;
  }
  return {
    enable,
    disable,
    cue: (step) => current()?.cue(step),
    charge: (value) => current()?.charge(value),
    burst: (power) => current()?.burst(power),
    dispose() {
      disposed = true;
      disable();
    },
  };
}
