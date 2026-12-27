import {
  Accidental,
  Beam,
  CanvasContext,
  Dot,
  Formatter,
  Fraction,
  Stave,
  StaveConnector,
  StaveNote,
  StaveTie,
  Tuplet,
  Voice,
} from "vexflow/bravura";
import { barAccidentalFilter, keyAlterations, spellInKey } from "./notation";
import { unpack, type Piece } from "./practice";

const WIDTH = 720,
  HEIGHT = 230;
type Beat = { tick: number; duration: number; keys: number[] };
const durations: [number, string][] = [
  [1536, "w"],
  [1152, "hd"],
  [768, "h"],
  [576, "qd"],
  [384, "q"],
  [288, "8d"],
  [192, "8"],
  [144, "16d"],
  [96, "16"],
  [48, "32"],
  [32, "32"],
];

// Ribbon tiles share a staff line. The first tile introduces the key and meter.
export function engrave(piece: Piece, bar: number, join = false) {
  const sheet = document.createElement("canvas");
  sheet.width = WIDTH * 2;
  sheet.height = HEIGHT * 2;
  const raw = sheet.getContext("2d")!,
    context = new CanvasContext(raw);
  context.scale(2, 2);
  raw.fillStyle = "#fff6de";
  raw.fillRect(0, 0, WIDTH, HEIGHT);
  context.setFillStyle("#171b2b").setStrokeStyle("#171b2b");
  const start = bar * piece.bar,
    end = start + piece.bar;
  const alter = keyAlterations(piece.key),
    formatter = new Formatter();
  const anchors = new Map<number, StaveNote>();
  const [numerator, denominator] = piece.meter.split("/").map(Number);
  const staves = (["right", "left"] as const).map((hand, i) => {
    const clef = i ? "bass" : "treble";
    const stave = new Stave(join && bar ? 0 : 25, 4 + 100 * i, WIDTH - (join ? (bar ? 0 : 25) : 45));
    if (!join || !bar) stave.addClef(clef).addKeySignature(piece.key).addTimeSignature(piece.meter);
    const printed = barAccidentalFilter(alter);
    const beats: Beat[] = [];
    for (const row of piece.rows) {
      if (row[0] >= end) break;
      const notes = unpack(row, hand);
      if (!notes.length) continue;
      const duration = notes[0].duration;
      if (row[0] + duration <= start) continue;
      // Preserve the original attack tick for the cursor. Quantise only the two short mordents for print.
      beats.push({
        tick: row[0],
        duration: duration === 43 ? 48 : duration === 148 ? 144 : duration,
        keys: notes.map((n) => n.midi).sort((a, b) => a - b),
      });
    }
    const notes: StaveNote[] = [],
      ties: StaveTie[] = [],
      tuplets: Tuplet[] = [];
    let cursor = start;
    function append(beat: Beat, length: number, continued = false, continues = false) {
      const rest = !beat.keys.length;
      let first = true;
      while (length >= 32) {
        const triplet = length === 128 || (length === 512 && cursor % 384 === 256);
        const [ticks, symbol] = triplet ? ([128, "8"] as const) : durations.find(([ticks]) => ticks <= length)!;
        const spellings = beat.keys.map((n) => spellInKey(n, alter, piece.key)).map(printed);
        const keys = rest ? [i ? "d/3" : "b/4"] : spellings.map((s) => s.key);
        const note = new StaveNote({ clef, keys, duration: symbol + (rest ? "r" : ""), auto_stem: true });
        if (symbol.endsWith("d")) Dot.buildAndAttach([note], { all: true });
        spellings.forEach(({ accidental }, j) => {
          if (accidental) note.addModifier(new Accidental(accidental), j);
        });
        const indices = keys.map((_, n) => n);
        if (!rest) {
          if (first) anchors.set(beat.tick, note);
          if (!first || continued)
            ties.push(
              new StaveTie({
                first_note: first ? undefined : notes[notes.length - 1],
                last_note: note,
                first_indices: indices,
                last_indices: indices,
              }),
            );
          if (continues && length === ticks)
            ties.push(new StaveTie({ first_note: note, first_indices: indices, last_indices: indices }));
        }
        notes.push(note);
        if ((triplet && cursor % 384 === 256) || (ticks === 32 && cursor % 96 === 64))
          tuplets.push(new Tuplet(notes.slice(-3)));
        first = false;
        length -= ticks;
        cursor += ticks;
      }
    }
    for (const [j, beat] of beats.entries()) {
      const tick = beat.duration === 48 ? Math.round(beat.tick / 48) * 48 : beat.tick;
      if (tick > cursor) append({ tick: cursor, duration: tick - cursor, keys: [] }, tick - cursor);
      const stop = Math.min(end, tick + beat.duration, beats[j + 1]?.tick ?? end);
      append(beat, stop - cursor, tick < start, tick + beat.duration > end);
    }
    if (cursor < end) append({ tick: cursor, duration: end - cursor, keys: [] }, end - cursor);
    const voice = new Voice({ num_beats: numerator, beat_value: denominator })
      .setStrict(false)
      .addTickables(notes);
    const beams = Beam.generateBeams(notes, {
      groups: [denominator === 8 ? new Fraction(3, 8) : new Fraction(1, 4)],
    });
    voice.setStave(stave);
    formatter.joinVoices([voice]);
    return { stave, voice, beams, ties, tuplets };
  });
  const top = staves[0].stave,
    bottom = staves[1].stave;
  const edge = Math.max(top.getNoteStartX(), bottom.getNoteStartX());
  staves.forEach(({ stave }) => stave.setNoteStartX(edge).setContext(context).draw());
  formatter.formatToStave(
    staves.map((s) => s.voice),
    top,
  );
  if (!join || !bar) new StaveConnector(top, bottom).setType("brace").setContext(context).draw();
  new StaveConnector(top, bottom).setType("singleLeft").setContext(context).draw();
  for (const { stave, voice, beams, ties, tuplets } of staves) {
    voice.draw(context, stave);
    for (const shape of [...beams, ...ties, ...tuplets]) shape.setContext(context).draw();
  }
  return { sheet, cursor: (tick: number) => anchors.get(tick)?.getAbsoluteX() };
}
export function paintScore(canvas: HTMLCanvasElement, score: ReturnType<typeof engrave>, tick: number) {
  const x = score.cursor(tick);
  if (canvas.width !== WIDTH * 2) {
    canvas.width = WIDTH * 2;
    canvas.height = HEIGHT * 2;
  }
  const c = canvas.getContext("2d")!;
  c.drawImage(score.sheet, 0, 0);
  if (x === undefined) return;
  c.fillStyle = "rgba(13,188,153,.28)";
  c.fillRect(2 * x - 9, 24, 40, 399);
  c.fillStyle = "#008c7b";
  c.fillRect(2 * x - 9, 24, 4, 399);
}
