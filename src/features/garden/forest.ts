import {
  appendTurn,
  createTree,
  forkTree,
  path,
  readTree,
  stringifyTree,
  type TreeDocument,
  type Exchange,
} from "./kepos/document.mjs";

export type Plant = {
  key: string;
  doc: TreeDocument;
  branch: string;
  sourceAuthor?: string;
  imported?: boolean;
};
export type Grove = { plants: Plant[]; active: string };
export const initial: Grove = { plants: [], active: "" };
const shorten = (s: string, n: number) => Array.from(s).slice(0, n).join("");

export function selectPath(doc: TreeDocument, branch: string) {
  return path(doc, branch);
}

// Keep the illuminated node in sync with the reader, even on a newly forked branch.
export function readingCursor(plant: Plant, selected?: string) {
  const entries = selectPath(plant.doc, plant.branch);
  const start = entries.findIndex((t) => t.branch === plant.branch);
  const index = entries.findIndex((t) => t.id === selected);
  const current = index >= 0 ? index : start < 0 ? entries.length - 1 : start;
  return { entries, start, current, turn: entries[current] };
}

export function importPlant(doc: TreeDocument, sourceAuthor?: string): Plant {
  return { key: crypto.randomUUID(), doc: readTree(doc), branch: "root", sourceAuthor };
}

export function fork(plant: Plant, turn: Exchange, quote: string) {
  const start = quote ? turn.answer.indexOf(quote) : -1;
  const excerpt = start >= 0 ? quote : turn.answer.trim() ? turn.answer : turn.question;
  const branch = crypto.randomUUID();
  const doc = forkTree(plant.doc, {
    id: branch,
    title: shorten(excerpt.trim(), 46),
    at: turn.id,
    side: start >= 0 || turn.answer.trim() ? "answer" : "question",
    start: Math.max(0, start),
    quote: shorten(excerpt, 900),
  });
  return { ...plant, branch, doc };
}

export function grow(plant: Plant | undefined, question: string, answer: string): Plant {
  const exchange = { id: crypto.randomUUID(), question, answer };
  if (!plant) return importPlant(createTree(shorten(question, 48), exchange));
  return { ...plant, doc: appendTurn(plant.doc, { ...exchange, branch: plant.branch }) };
}

// No IDs, titles, unrelated branches, device notes or system prompts leave this browser.
export function readingPath(plant?: Plant) {
  if (!plant) return [];
  const { doc, branch } = plant;
  const pairs = path(doc, branch)
    .slice(-2)
    .map((t) => ({ question: shorten(t.question, 500), answer: shorten(t.answer, 650) }));
  const anchor = doc.branches.find((b) => b.id === branch);
  const last = pairs.slice(-1)[0];
  if (anchor && last && !doc.turns.some((t) => t.branch === branch)) {
    if (anchor.side === "answer") last.answer = shorten(anchor.quote, 650);
    else last.question = shorten(anchor.quote, 500);
  }
  return pairs;
}

export function canGrow(plant?: Plant) {
  // Leave room for the provider's maximum answer, JSON escapes and the new ID.
  return (
    !plant ||
    (plant.doc.turns.length < 200 &&
      new TextEncoder().encode(stringifyTree(plant.doc)).length <= 4 * 1024 * 1024 - 25000)
  );
}

export function commit(grove: Grove, next: Plant): Grove {
  return { active: next.key, plants: [next, ...grove.plants.filter((p) => p.key !== next.key)] };
}
