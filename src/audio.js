let context, ambient;
export function unlock() {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch {}
}
export function background(on, volume) {
  if (!context) return;
  if (ambient) {
    ambient.forEach((o) => {
      try {
        o.stop();
      } catch {}
    });
    ambient = null;
  }
  if (on && volume > 0)
    ambient = [146.83, 220, 293.66].map((hz, i) => {
      const o = context.createOscillator(),
        g = context.createGain();
      o.frequency.value = hz;
      g.gain.value = (0.0018 * volume) / (i + 1);
      o.connect(g).connect(context.destination);
      o.start();
      return o;
    });
}
export function sound(kind, opt) {
  if (!context || !opt.volume) return;
  const t = context.currentTime,
    v = opt.volume / 100;
  const tones = {
    tsumogiri: [
      [1040, 0.024, 0],
      [420, 0.042, 0.012],
    ],
    discard: [
      [880, 0.035, 0],
      [310, 0.065, 0.018],
    ],
    draw: [[510, 0.045, 0]],
    select: [[750, 0.03, 0]],
    call: [
      [460, 0.1, 0],
      [680, 0.13, 0.07],
    ],
    riichi: [
      [320, 0.1, 0],
      [1000, 0.16, 0.12],
    ],
    ready: [
      [740, 0.12, 0],
      [990, 0.13, 0.08],
    ],
    win: [
      [150, 0.28, 0],
      [554, 0.26, 0.04],
      [831, 0.4, 0.16],
    ],
    limit: [
      [110, 0.5, 0],
      [440, 0.35, 0.06],
      [554, 0.43, 0.13],
      [659, 0.54, 0.22],
    ],
    dora: [
      [880, 0.12, 0],
      [1108, 0.17, 0.05],
    ],
    drawgame: [
      [350, 0.16, 0],
      [290, 0.22, 0.12],
    ],
  };
  for (const [hz, dur, delay] of tones[kind] || tones.select) {
    const o = context.createOscillator(),
      g = context.createGain();
    o.type = kind === "discard" ? "triangle" : "sine";
    o.frequency.setValueAtTime(hz, t + delay);
    if (kind === "discard")
      o.frequency.exponentialRampToValueAtTime(hz * 0.5, t + delay + dur);
    g.gain.setValueAtTime(0.00001, t + delay);
    g.gain.exponentialRampToValueAtTime(0.13 * v, t + delay + 0.004);
    g.gain.exponentialRampToValueAtTime(0.00001, t + delay + dur);
    o.connect(g).connect(context.destination);
    o.start(t + delay);
    o.stop(t + delay + dur + 0.02);
  }
}
export function voice(word, opt) {
  if (!opt.voice || !opt.volume || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(word);
  u.lang = "ja-JP";
  u.volume = opt.volume / 100;
  u.rate = 1.18;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
