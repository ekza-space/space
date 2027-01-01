export const ranges = [5, 10, 20] as const;
export type Limit = (typeof ranges)[number];
export const topics = ["count", "compare", "add", "subtract"] as const;
export type Topic = (typeof topics)[number];
export const lessons = ranges.flatMap((limit) =>
  topics.map((topic) => ({ id: topic + "-" + limit, topic, limit }))
);
export type Lesson = (typeof lessons)[number];
export const steps = 5;

export type Round = { seed: number; step: number };
export type Progress = {
  mastered: string[];
  // Keep the most recently opened lesson last. Switching topics doesn't discard practice.
  rounds: Partial<Record<string, Round>>;
};

export function recommended(p: Progress, limit?: Limit) {
  const choices = limit ? lessons.filter((l) => l.limit === limit) : lessons;
  const active = Object.keys(p.rounds)
    .filter((id) => choices.some((l) => l.id === id))
    .pop();
  return (
    choices.find((l) => l.id === active) ?? choices.find((l) => !p.mastered.includes(l.id)) ?? choices[0]
  );
}

export function start(p: Progress, id: string, seed: number): Progress {
  const rounds = { ...p.rounds };
  const existing = rounds[id];
  delete rounds[id];
  rounds[id] = existing ?? { seed, step: 0 };
  return { ...p, rounds };
}

export function advance(p: Progress, id: string): Progress {
  const round = p.rounds[id];
  if (!round) return p;
  const rounds = { ...p.rounds };
  if (round.step + 1 < steps) {
    rounds[id] = { ...round, step: round.step + 1 };
    return { ...p, rounds };
  }
  delete rounds[id];
  return { rounds, mastered: p.mastered.includes(id) ? p.mastered : [...p.mastered, id] };
}

// A seed preserves the same question and answer order after leaving the island.
function generator(seed: number) {
  let n = seed >>> 0;
  return (size: number) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return Math.floor((n / 4294967296) * size);
  };
}
function shuffle<T>(list: T[], rand: (size: number) => number) {
  for (let i = list.length - 1; i > 0; --i) {
    const j = rand(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
export type Sign = "<" | "=" | ">";
export type Answer = number | Sign;
export type Problem = { left: number; right: number; answer: Answer; options: Answer[] };

// Each band introduces numbers above the previous one. In comparison and
// subtraction the second quantity can still be small. Include equal groups and zero.
export function problems({ topic, limit }: Lesson, seed: number): Problem[] {
  const rand = generator(seed);
  const min = limit === 5 ? 1 : limit / 2 + 1;
  const pool = shuffle(
    Array.from({ length: limit - min + 1 }, (_, i) => min + i),
    rand
  );
  const signs: Sign[] = shuffle<Sign>(["<", ">", "=", "<", ">"], rand);
  const zero = rand(steps);
  return pool.slice(0, steps).map((amount, i): Problem => {
    if (topic === "compare") {
      const sign = signs[i];
      const larger = Math.max(2, amount);
      const smaller = 1 + rand(larger - 1);
      const left = sign === "<" ? smaller : larger;
      const right = sign === ">" ? smaller : larger;
      return { left, right, answer: sign, options: ["<", "=", ">"] };
    }
    const take = topic === "subtract";
    const right =
      topic === "count" ? 0 : take && i === zero ? amount : amount === 1 ? 0 : 1 + rand(amount - 1);
    const left = topic === "add" ? amount - right : amount;
    const answer = take ? left - right : amount;
    const low = Math.max(take ? 0 : 1, Math.min(limit - 2, answer - rand(3)));
    return { left, right, answer, options: shuffle([low, low + 1, low + 2], rand) };
  });
}
