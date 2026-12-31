// Short interface effects generated after an explicit gesture. No samples or network.
export function scanner() {
  let ctx: AudioContext | undefined;
  const close = () => {
    void ctx?.close().catch(() => {});
    ctx = undefined;
  };
  function ping(kind: "scan" | "ok" | "no" | "fly" | "hit") {
    try {
      ctx ??= new AudioContext();
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        t = ctx.currentTime;
      const [from, to, duration] = {
        scan: [1140, 730, 0.45],
        ok: [340, 620, 0.14],
        no: [260, 135, 0.19],
        fly: [120, 870, 0.52],
        hit: [460, 1600, 0.56],
      }[kind];
      osc.type = kind === "fly" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + duration);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.07, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.01);
    } catch {
      /* Sound is optional in embedded browsers. */
    }
  }
  return { close, ping };
}
