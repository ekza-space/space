import type { ApprovedGame } from "./registry";

// During catalog rollout Space may still receive an earlier reviewed build.
export const birdRelease = "4473f78d488c83689cda2097b5e0edc686863a2259c896607cb8338c09b9751e";
const trailRelease = "da73980c131f2c357f7a4b96cd742dce268c31f2614c22bd07eb5446fac44d10";
const riverRelease = "4c32ccf962e68738223b2e94ff02ff79c4e1f4575d900d3930d4b487f87eb975";
const regionalRelease = "20ba6aa9c7ea3b2599bbd926ce4ee0997dfd2c272c6b85aacd6c6238afa2a79b";
const multilingualRelease = "5d5586e02666ce8dfeec42dccf7c251f7cd29fa8b2d843f8f978f6d2d8ff19b7";
const altaiRelease = "096baa7507c438542d01869a44d5f0ef5a8f105272e38b3727ff51fe80471552";
const originalRelease = "d459df14fa8c37d1fc60d193cd60227d0893d4a36f3cfe17fb7b9d2698397851";
const originalIds = ["aquila-chrysaetos", "corvus-corax"] as const;
const altaiIds = [...originalIds, "pica-pica", "falco-tinnunculus"] as const;
export const birdIds = [...altaiIds, "grus-grus", "ardea-cinerea", "anas-platyrhynchos", "hirundo-rustica"] as const;
export type BirdId = typeof birdIds[number];
// Newest first. The original two-species slot is only a migration source.
const reviewedReleases = new Map<string, readonly BirdId[]>([
  [birdRelease, birdIds],
  [trailRelease, birdIds],
  [riverRelease, birdIds],
  [regionalRelease, altaiIds],
  [multilingualRelease, altaiIds],
  [altaiRelease, altaiIds],
]);
type Journal = Partial<Record<BirdId, { at: number; photo: string }>>;
export type BirdEntry = Pick<ApprovedGame, "id" | "source" | "releaseId" | "app">;

export function expeditionBirds(entry: BirdEntry): readonly BirdId[] {
  if (entry.id !== "birdverse" || entry.source !== "bird-verse/birdverse" || entry.app) return [];
  return reviewedReleases.get(entry.releaseId) ?? [];
}

export function isBirdVerse(entry: BirdEntry) {
  return expeditionBirds(entry).length > 0;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function snapshot(value: unknown): value is Record<string, unknown> {
  return record(value) && value.version === 1 && value.species === "aquila-chrysaetos";
}

export function hasBirdTrails(entry: BirdEntry) {
  return (entry.releaseId === trailRelease || entry.releaseId === birdRelease) && isBirdVerse(entry);
}

export function hasBirdWorkshop(entry: BirdEntry) {
  return entry.releaseId === birdRelease && isBirdVerse(entry);
}

// The frame SDK forwards a saved value and only its predefined context fields.
// Add the launch hint to a copy for this session, never to the browser checkpoint.
export function birdLaunchData(entry: BirdEntry, data: unknown, trails = false): unknown {
  if (!hasBirdTrails(entry)) return data;
  if (trails) return { ...(snapshot(data) ? data : {}), birdverseLaunch: "trail" };
  if (!record(data) || !("birdverseLaunch" in data)) return data;
  const { birdverseLaunch, ...saved } = data;
  return saved;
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
  // Match BirdVerse's shared budget, leaving room for story data in 64 KiB.
  let remaining = 63_000;
  for (const id of ids) {
    const row = journal[id];
    if (!record(row)) continue;
    const { at, photo } = row;
    if (typeof at === "number" && Number.isSafeInteger(at) && at > 0 && at < 8e15 &&
        thumbnail(photo) && photo.length <= remaining) {
      valid[id] = { at, photo };
      remaining -= photo.length;
    }
  }
  return valid;
}

const stages = ["chick", "ledge", "lesson", "hunt", "pair", "dance", "home", "eggs",
  "hatch", "brood", "forage", "carry", "feed", "legacy", "free"];

function trailDistance(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(60, Math.max(0, value)) : 0;
}

function importPrevious(data: unknown, release: string) {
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
  // Only 0.7 had trail checkpoints. Never import motion, launch flags or extra payloads.
  const trail = release === trailRelease && record(data.trail) ? {
    habitat: data.trail.habitat === "river" ? "river" : "ridge",
    river: trailDistance(data.trail.river),
    ridge: trailDistance(data.trail.ridge),
  } : null;
  // The simulator applies its own stage and flight limits on restore.
  return {
    version: 1, species: "aquila-chrysaetos", started: data.started === true, life,
    journal: observations(data.journal, reviewedReleases.get(release) ?? originalIds),
    ...(trail && { trail }),
  };
}

const readLocal = (key: string) => localStorage.getItem(key);

export function readBirdSave(entry: BirdEntry, read = readLocal): unknown {
  if (!isBirdVerse(entry)) return null;
  try {
    // Never let an older build read a later checkpoint.
    const releases = [...reviewedReleases.keys(), originalRelease];
    for (const release of releases.slice(releases.indexOf(entry.releaseId))) {
      const raw = read("ekza.portal.v1:" + release);
      if (raw === null) continue;
      if (!raw || raw.length > 65_536 || new TextEncoder().encode(raw).length > 65_536) return null;
      const data: unknown = JSON.parse(raw);
      if (release === entry.releaseId) return data;
      // Restrict field notes to the source build's species, even if the new
      // expedition knows more birds.
      return importPrevious(data, release);
    }
    return null;
  } catch {
    return null;
  }
}

export function readBirdJournal(entry: BirdEntry, read = readLocal): Journal {
  const data = readBirdSave(entry, read);
  return snapshot(data) ? observations(data.journal, expeditionBirds(entry)) : {};
}
