import type { ApprovedGame } from "./registry";

// Only this reviewed update can import the two-species journal from BirdVerse 0.3.
// All writes still go to the sandbox's own release slot.
export const birdRelease = "096baa7507c438542d01869a44d5f0ef5a8f105272e38b3727ff51fe80471552";
const previous = "d459df14fa8c37d1fc60d193cd60227d0893d4a36f3cfe17fb7b9d2698397851";
export const birdIds = ["aquila-chrysaetos", "corvus-corax", "pica-pica", "falco-tinnunculus"] as const;
export type BirdId = typeof birdIds[number];
type Journal = Partial<Record<BirdId, { at: number; photo: string }>>;
type Entry = Pick<ApprovedGame, "id" | "source" | "releaseId" | "app">;

export function isBirdVerse(entry: Entry) {
  return entry.id === "birdverse" && entry.source === "bird-verse/birdverse" &&
    entry.releaseId === birdRelease && !entry.app;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function snapshot(value: unknown): value is Record<string, unknown> {
  return record(value) && value.version === 1 && value.species === "aquila-chrysaetos";
}

// Only accept bounded, inline JPEG thumbnails from the simulation. Never let a
// frame supply a remote URL, a species label or arbitrary markup for the shelf.
function thumbnail(value: unknown): value is string {
  const prefix = "data:image/jpeg;base64,";
  if (typeof value !== "string" || value.length >= 24_000 || !value.startsWith(prefix)) return false;
  const encoded = value.slice(prefix.length);
  if (encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
  const bytes = atob(encoded);
  if (!bytes.startsWith("\xff\xd8") || !bytes.endsWith("\xff\xd9")) return false;
  // Bound decoded dimensions too. Skip JPEG metadata to the frame header.
  const word = (at: number) => bytes.charCodeAt(at) * 256 + bytes.charCodeAt(at + 1);
  for (let offset = 2; offset + 4 < bytes.length;) {
    const marker = word(offset);
    const length = word(offset + 2);
    if (marker < 0xff00 || marker === 0xffda || length < 2 || offset + 2 + length > bytes.length) return false;
    if (marker >= 0xffc0 && marker <= 0xffc2) {
      const height = word(offset + 5), width = word(offset + 7);
      return length >= 11 && width > 0 && width <= 288 && height * 3 === width * 2;
    }
    offset += 2 + length;
  }
  return false;
}

function observations(journal: unknown, ids: readonly BirdId[]): Journal {
  const valid: Journal = {};
  if (!record(journal)) return valid;
  for (const id of ids) {
    const row = journal[id];
    if (!record(row)) continue;
    const { at, photo } = row;
    if (typeof at === "number" && Number.isSafeInteger(at) && at > 0 && at < 8e15 && thumbnail(photo))
      valid[id] = { at, photo };
  }
  return valid;
}

const stages = ["chick", "ledge", "lesson", "hunt", "pair", "dance", "home", "eggs",
  "hatch", "brood", "forage", "carry", "feed", "legacy", "free"];

function importPrevious(data: unknown) {
  if (!snapshot(data)) return null;
  const life: Record<string, unknown> = {};
  const old = data.life;
  if (record(old) && typeof old.stage === "string" && stages.includes(old.stage)) {
    life.stage = old.stage;
    for (const key of ["age", "practice", "fed", "generation", "x", "y", "z", "yaw", "energy", "lesson", "time"]) {
      if (Number.isFinite(old[key])) life[key] = old[key];
    }
    for (const key of ["exhausted", "assist"]) {
      if (typeof old[key] === "boolean") life[key] = old[key];
    }
  }
  // The simulator applies its own stage and flight limits on restore. Two
  // thumbnails and the fixed scalar fields fit within the 64 KiB bridge.
  return {
    version: 1, species: "aquila-chrysaetos", started: data.started === true, life,
    journal: observations(data.journal, ["aquila-chrysaetos", "corvus-corax"]),
  };
}

const readLocal = (key: string) => localStorage.getItem(key);

export function readBirdSave(entry: Entry, read = readLocal): unknown {
  if (!isBirdVerse(entry)) return null;
  try {
    const current = read("ekza.portal.v1:" + birdRelease);
    const raw = current ?? read("ekza.portal.v1:" + previous);
    if (!raw || raw.length > 65_536 || new TextEncoder().encode(raw).length > 65_536) return null;
    const data: unknown = JSON.parse(raw);
    return current === null ? importPrevious(data) : data;
  } catch {
    return null;
  }
}

export function readBirdJournal(entry: Entry, read = readLocal): Journal {
  const data = readBirdSave(entry, read);
  return snapshot(data) ? observations(data.journal, birdIds) : {};
}
