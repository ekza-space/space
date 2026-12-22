/** Coin-like double blip when picking up an item. */
export function playCollectSound(ctx: AudioContext, audioOut: AudioNode) {
  const now = ctx.currentTime;
  const transpose = Math.pow(2, Math.floor(Math.random() * 3) / 12);
  const notes = [660 * transpose, 990 * transpose];
  notes.forEach((freq, i) => {
    const start = now + i * 0.07;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
    osc.connect(gain).connect(audioOut);
    osc.start(start);
    osc.stop(start + 0.14);
  });
}

/** Soft rising slide when a plant sprouts. */
export function playSproutSound(ctx: AudioContext, audioOut: AudioNode) {
  const now = ctx.currentTime;
  const vary = 0.92 + Math.random() * 0.16;

  const slide = ctx.createOscillator();
  slide.type = "sine";
  slide.frequency.setValueAtTime(180 * vary, now);
  slide.frequency.exponentialRampToValueAtTime(540 * vary, now + 0.24);
  const slideGain = ctx.createGain();
  slideGain.gain.setValueAtTime(0.09, now);
  slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
  slide.connect(slideGain).connect(audioOut);
  slide.start(now);
  slide.stop(now + 0.32);

  const blip = ctx.createOscillator();
  blip.type = "triangle";
  blip.frequency.setValueAtTime(760 * vary, now + 0.2);
  const blipGain = ctx.createGain();
  blipGain.gain.setValueAtTime(0.06, now + 0.2);
  blipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
  blip.connect(blipGain).connect(audioOut);
  blip.start(now + 0.2);
  blip.stop(now + 0.36);
}
