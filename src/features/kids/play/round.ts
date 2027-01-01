export const creatures = ["fish", "turtle", "crab", "jelly", "shell"] as const;
export type Creature = (typeof creatures)[number];
export const shapes = ["circle", "triangle", "square", "heart"] as const;
export type Shape = (typeof shapes)[number];

export type Puzzle =
  | { kind: "math"; groups: Creature[][]; answer: number; choices: number[] }
  | { kind: "patterns"; sequence: Shape[]; answer: Shape; choices: Shape[] };
type Random = () => number;

function shuffle<T>(values: readonly T[], random: Random): T[] {
  const result = values.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function mathRound(random: Random = Math.random): Puzzle[] {
  const friends = shuffle(creatures, random);
  const pick = (n: number) => 1 + Math.floor(random() * n);
  // Start with two counting cards. Each addend fits on one hand.
  const quantities = [
    [pick(3)],
    [3 + pick(2)],
    [pick(3), pick(2)],
    [3, 2 + pick(3)],
    [3 + pick(2), 3 + pick(2)],
  ];
  return quantities.map((numbers, index) => {
    const answer = numbers.reduce((a, b) => a + b);
    const low = Math.max(1, Math.min(8, answer - Math.floor(random() * 3)));
    return {
      kind: "math",
      groups: numbers.map((n, i) => Array<Creature>(n).fill(friends[(index + i) % friends.length])),
      answer,
      choices: shuffle([low, low + 1, low + 2], random),
    };
  });
}

// Show two full repetitions before asking for the next shape.
// Colour and silhouette both identify a piece.
export function patternRound(random: Random = Math.random): Puzzle[] {
  const motifs = [
    [0, 1],
    [0, 1],
    [0, 0, 1],
    [0, 1, 2],
    [0, 1, 1],
  ];
  return motifs.map((motif, index) => {
    const options = shuffle(shapes, random).slice(0, 3);
    const unit = motif.map((i) => options[i]);
    const length = 2 * unit.length + (index === 1 ? 1 : 0);
    return {
      kind: "patterns",
      sequence: Array.from({ length }, (_, i) => unit[i % unit.length]),
      answer: unit[length % unit.length],
      choices: shuffle(options, random),
    };
  });
}

export type Memory = { deck: Creature[]; found: Creature[]; open: number[] };

export function memoryRound(random: Random = Math.random): Memory {
  const faces = shuffle(creatures, random).slice(0, 4);
  return { deck: shuffle([...faces, ...faces], random), found: [], open: [] };
}

export function flip(state: Memory, index: number): Memory {
  const { deck, found, open } = state;
  if (!Number.isInteger(index) || !deck[index] || found.includes(deck[index])) return state;
  // Keep a missed pair visible until the child chooses a card again.
  if (open.length !== 1) return { ...state, open: [index] };
  if (open[0] === index) return state;
  if (deck[open[0]] === deck[index]) return { deck, found: [...found, deck[index]], open: [] };
  return { ...state, open: [open[0], index] };
}
