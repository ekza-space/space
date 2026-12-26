// From wotori/piano lib/music/notation.ts
// Pure spelling helpers shared by score rendering and music regression tests.
const SHARP_NAMES = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];

type AccidentalGlyph = "#" | "b" | "n" | "##" | "bb";
export type VexSpelling = { key: string; accidental: AccidentalGlyph | null };
const glyphFor = (value: number): AccidentalGlyph =>
  value === 2 ? "##" : value === -2 ? "bb" : value === 1 ? "#" : value === -1 ? "b" : "n";

export function midiToVexKey(midi: number): VexSpelling {
  const name = SHARP_NAMES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return { key: `${name}/${octave}`, accidental: name.includes("#") ? "#" : null };
}

// ── key-signature-aware spelling (used when composition.sheetKeySignature is set) ──

export const KEY_SIG_FIFTHS: Record<string, number> = {
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  "F#": 6,
  "C#": 7,
  F: -1,
  Bb: -2,
  Eb: -3,
  Ab: -4,
  Db: -5,
  Gb: -6,
  Cb: -7,
  Am: 0,
  Em: 1,
  Bm: 2,
  "F#m": 3,
  "C#m": 4,
  "G#m": 5,
  "D#m": 6,
  "A#m": 7,
  Dm: -1,
  Gm: -2,
  Cm: -3,
  Fm: -4,
  Bbm: -5,
  Ebm: -6,
  Abm: -7,
};
const LETTER_PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const LETTERS = ["c", "d", "e", "f", "g", "a", "b"];
const SHARP_ORDER = ["f", "c", "g", "d", "a", "e", "b"];
const FLAT_ORDER = ["b", "e", "a", "d", "g", "c", "f"];

export function keyAlterations(spec: string): Record<string, number> {
  const fifths = KEY_SIG_FIFTHS[spec] ?? 0;
  const map: Record<string, number> = { c: 0, d: 0, e: 0, f: 0, g: 0, a: 0, b: 0 };
  if (fifths > 0) SHARP_ORDER.slice(0, fifths).forEach((l) => (map[l] = 1));
  else FLAT_ORDER.slice(0, -fifths).forEach((l) => (map[l] = -1));
  return map;
}

function vexKeyName(letter: string, alter: number, midi: number): string {
  const pc = midi % 12;
  const octave = Math.floor(midi / 12) - 1;
  const diff = pc - LETTER_PC[letter];
  // Cb4 is midi 59 (letter octave above), B#3 is midi 60 (letter octave below)
  const letterOctave = diff > 6 ? octave + 1 : diff < -6 ? octave - 1 : octave;
  const suffix = alter === 0 ? "" : glyphFor(alter);
  return `${letter}${suffix}/${letterOctave}`;
}

/**
 * Spell a midi note inside a key: diatonic notes carry no accidental glyph
 * (the signature covers them); chromatic ones get ♮/♯/♭ - e.g. the raised
 * seventh of a harmonic minor.
 */
export function spellInKey(midi: number, alter: Record<string, number>, keySig?: string | null): VexSpelling {
  const pc = midi % 12;
  for (const letter of LETTERS) {
    if ((LETTER_PC[letter] + alter[letter] + 12) % 12 === pc) {
      return { key: vexKeyName(letter, alter[letter], midi), accidental: null };
    }
  }
  // A minor key's raised VI/VII must keep their diatonic letter. For
  // example G# harmonic minor uses F##, and C melodic minor uses A natural.
  // A pitch-only preference for sharps would instead print G / G# here.
  if (keySig?.endsWith("m")) {
    const tonic = LETTERS.indexOf(keySig[0].toLowerCase());
    for (const offset of [5, 6]) {
      const letter = LETTERS[(tonic + offset) % 7];
      const raised = alter[letter] + 1;
      if ((LETTER_PC[letter] + raised + 12) % 12 === pc) {
        return { key: vexKeyName(letter, raised, midi), accidental: glyphFor(raised) };
      }
    }
  }
  const candidates: Array<[number, "#" | "b" | "n"]> = [
    [1, "#"],
    [0, "n"],
    [-1, "b"],
  ];
  for (const [needed, glyph] of candidates) {
    for (const letter of LETTERS) {
      if ((LETTER_PC[letter] + needed + 12) % 12 === pc && alter[letter] !== needed) {
        return { key: vexKeyName(letter, needed, midi), accidental: glyph };
      }
    }
  }
  return midiToVexKey(midi); // unreachable with ±1 alterations
}

/**
 * Bar-scoped accidental memory (one instance per staff per bar): a printed
 * accidental stays in force for that letter+octave until the bar line, so
 * repeated notes aren't re-marked, and a later return to the key's own
 * spelling gets a cancelling ♮/♯/♭ - standard engraving practice.
 */
export function barAccidentalFilter(alter: Record<string, number>) {
  const inForce = new Map<string, number>(); // "letter/octave" → alteration
  return (spelled: VexSpelling): VexSpelling => {
    const [name, octave] = spelled.key.split("/");
    const letter = name[0];
    const suffix = name.slice(1);
    const alterVal = suffix === "##" ? 2 : suffix === "bb" ? -2 : suffix === "#" ? 1 : suffix === "b" ? -1 : 0;
    const id = `${letter}/${octave}`;
    const current = inForce.has(id) ? inForce.get(id)! : (alter[letter] ?? 0);
    inForce.set(id, alterVal);
    if (alterVal === current) return { key: spelled.key, accidental: null };
    return {
      key: spelled.key,
      accidental: glyphFor(alterVal),
    };
  };
}
