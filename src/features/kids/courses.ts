import type { Course } from "../game-portals/learning";
import { legacyLetters } from "./letters";
import { activities, type Activity } from "./session";

// Doors are permanent. Manifests, approval and release hashes still come from the catalog.
export const courses: Record<Activity, Course> = {
  letters: {
    id: "letter-isles",
    source: "ekza-space/letter-isles",
    app: { schemaVersion: 1, units: 59, steps: 4 },
  },
  math: {
    id: "counting-islands",
    source: "ekza-space/counting-islands",
    app: { schemaVersion: 1, units: 12, steps: 5 },
  },
  memory: {
    id: "memory-islands",
    source: "ekza-space/logic-islands",
    app: { schemaVersion: 1, units: 999, steps: 4 },
  },
  patterns: {
    id: "pattern-islands",
    source: "ekza-space/logic-islands",
    app: { schemaVersion: 1, units: 999, steps: 5 },
  },
};

export function doorFor(id: string) {
  return activities.find((key) => courses[key].id === id);
}

export function acceptsCourse(entry: Pick<Course, "id" | "source"> & Partial<Pick<Course, "app">>) {
  const door = doorFor(entry.id);
  if (!door) return true;
  const expected = courses[door];
  return (
    entry.source === expected.source &&
    (!entry.app ||
      (entry.app.schemaVersion === expected.app.schemaVersion &&
        entry.app.units === expected.app.units &&
        entry.app.steps === expected.app.steps))
  );
}

// Read only the fields belonging to this approved course. Never move a guest
// checkpoint into a profile without the explicit import step in LearningGame.
export function legacyGuest(
  course: Course,
  read: (key: string) => unknown,
  previous?: Record<string, unknown>
) {
  const door = doorFor(course.id);
  if (!door) return previous ?? null;
  if (!acceptsCourse(course)) return null;
  switch (door) {
    case "math":
      return previous ?? read("ekza.kids.math.v1");
    case "letters":
      return legacyLetters(read, previous);
    case "memory":
    case "patterns": {
      const old = read("ekza.kids.rounds.v1");
      const count =
        old && typeof old === "object" && !Array.isArray(old)
          ? (old as Record<string, unknown>)[door]
          : undefined;
      const clean = (n: unknown) =>
        typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? Math.min(999, n) : 0;
      const rounds = Math.max(clean(count), clean(previous?.rounds));
      if (previous?.game === door) return { version: 1, game: door, board: previous.board, rounds };
      return rounds ? { rounds } : null;
    }
  }
}
