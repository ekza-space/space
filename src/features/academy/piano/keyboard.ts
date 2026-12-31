/** Adapted from Vibe Piano lib/noteMap.ts + lib/math.ts.
 * Same 88 MIDI pitches and continuous white-key ordinal: sharps nest between
 * adjacent white keys, with no imaginary black keys at E/F or B/C boundaries.
 */
const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
export const WHITE_PITCH = 0.058;
export const WHITE_WIDTH = 0.054;
export const BLACK_WIDTH = 0.034;
export const WHITE_LENGTH = 0.58;
export const BLACK_LENGTH = 0.36;
export const KEY_BACK_Z = 1.46;
export const KEY_TOP_Y = 1.685;
let ordinal = 0;
export const PIANO_KEYS = Array.from({ length: 88 }, (_, index) => {
  const midi = 21 + index;
  const white = WHITE.has(midi % 12);
  const u = white ? ordinal++ : ordinal - 0.5;
  return {
    midi,
    white,
    x: (u - 25.5) * WHITE_PITCH,
    width: white ? WHITE_WIDTH : BLACK_WIDTH,
    length: white ? WHITE_LENGTH : BLACK_LENGTH,
  };
});
export const PIANO_KEYBOARD: Record<string, number> = {
  KeyZ: 48,
  KeyS: 49,
  KeyX: 50,
  KeyD: 51,
  KeyC: 52,
  KeyV: 53,
  KeyG: 54,
  KeyB: 55,
  KeyH: 56,
  KeyN: 57,
  KeyJ: 58,
  KeyM: 59,
  Comma: 60,
  KeyL: 61,
  Period: 62,
  Semicolon: 63,
  Slash: 64,
  KeyQ: 60,
  Digit2: 61,
  KeyW: 62,
  Digit3: 63,
  KeyE: 64,
  KeyR: 65,
  Digit5: 66,
  KeyT: 67,
  Digit6: 68,
  KeyY: 69,
  Digit7: 70,
  KeyU: 71,
  KeyI: 72,
  Digit9: 73,
  KeyO: 74,
  Digit0: 75,
  KeyP: 76,
  BracketLeft: 77,
  Equal: 78,
  BracketRight: 79,
  Backslash: 81,
};
