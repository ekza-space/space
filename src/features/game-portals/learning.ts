// Reviewed, declarative grants. A URL, frame message or app id alone never grants access.
export type Grant = { schemaVersion: 1; units: number; steps: number };
export type Course = { id: string; source: string; app: Grant };
export type Progress = { completed: number; total: number; active: boolean; resume: string };
export type Practice = { attemptId: string; lesson: string; correct: number };
export type Activity = { progress: Progress; practice?: Practice };
export type Checkpoint = { revision: number; value: unknown; progress: Progress | null };
export type Save = Activity & { value: unknown };
export type Request = (write?: Save & { expectedRevision: number }) => Promise<Checkpoint>;

function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function within(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}
export function readGrant(data: unknown): Grant | undefined {
  if (data === undefined) return;
  if (
    !object(data) ||
    Object.keys(data).length !== 5 ||
    data.schemaVersion !== 1 ||
    !within(data.units, 1, 1000) ||
    !within(data.steps, 1, 100) ||
    !Array.isArray(data.placements) ||
    data.placements.length !== 1 ||
    data.placements[0] !== "kids" ||
    !Array.isArray(data.permissions) ||
    data.permissions.length !== 3 ||
    !["save.self", "progress.self", "practice.append"].every(
      (scope, i) => (data.permissions as unknown[])[i] === scope
    )
  )
    throw new Error("Unrecognized app grant");
  return { schemaVersion: 1, units: data.units, steps: data.steps };
}

export function readActivity(app: Grant, data: unknown): Activity {
  if (!object(data) || !object(data.progress)) throw new Error("Missing progress");
  const { completed, total, active, resume } = data.progress;
  if (
    total !== app.units ||
    !within(completed, 0, total) ||
    typeof active !== "boolean" ||
    typeof resume !== "string" ||
    resume.length > 80 ||
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(resume)
  )
    throw new Error("Invalid progress");
  const progress = { completed, total, active, resume };
  if (data.practice === undefined) return { progress };
  if (!object(data.practice)) throw new Error("Invalid attempt");
  const { attemptId, lesson, correct } = data.practice;
  if (
    typeof attemptId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attemptId) ||
    typeof lesson !== "string" ||
    !/^[a-z0-9][a-z0-9-]{0,39}$/.test(lesson) ||
    !within(correct, 0, app.steps)
  )
    throw new Error("Invalid attempt");
  return { progress, practice: { attemptId, lesson, correct } };
}

// Release hashes authenticate builds. Profile, publisher, stable id and schema own the data.
export function courseKey(course: Course, account?: string) {
  return [
    "ekza.learning",
    course.app.schemaVersion,
    course.source,
    course.id,
    account ? "member:" + encodeURIComponent(account) : "guest",
  ].join("/");
}
export const maths: Course = {
  source: "ekza-space/counting-islands",
  id: "counting-islands",
  app: { schemaVersion: 1, units: 12, steps: 5 },
};
export type Local = Checkpoint & { pending: Save[] };
function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") as unknown;
  } catch {
    return null;
  }
}

export function loadLocal(course: Course & { releaseId?: string }, account?: string): Local {
  const local = read(courseKey(course, account));
  if (object(local) && within(local.revision, 0, Number.MAX_SAFE_INTEGER)) {
    try {
      const { progress } = readActivity(course.app, local);
      const pending = Array.isArray(local.pending)
        ? local.pending.map((entry) => ({
            ...readActivity(course.app, entry),
            value: entry.value,
          }))
        : [];
      return { value: local.value, progress, revision: local.revision, pending };
    } catch {
      /* Corrupt device data must never overwrite a cloud copy. */
    }
  }
  // One-way import of the former built-in activity. The app sanitizes its own snapshot.
  // Older Space clients treated this same verified release as an ordinary
  // catalog game during the rollout. Accept only the exact current build.
  const prior = !account && course.releaseId ? read("ekza.portal.v1:" + course.releaseId) : null;
  const legacy = object(prior)
    ? prior
    : !account && course.id === maths.id && course.source === maths.source && course.app.schemaVersion === 1
      ? read("ekza.kids.math.v1")
      : null;
  const value =
    object(legacy) && new TextEncoder().encode(JSON.stringify(legacy)).length <= 65536 ? legacy : null;
  return { value, progress: null, revision: 0, pending: [] };
}

// Only replay a queued write if the server can prove it already committed that
// exact payload. Never infer that two attempts are the same from the score.
export async function reconcile(local: Local, cloud: Checkpoint, request: Request) {
  if (!local.pending.length || local.revision === cloud.revision) return;
  if (cloud.revision !== local.revision + 1) throw new RevisionConflict();
  const result = await request({ ...local.pending[0], expectedRevision: local.revision });
  if (result.revision !== cloud.revision) throw new RevisionConflict();
  local.pending.shift();
  local.revision = result.revision;
}

export type SyncStatus = "local" | "saving" | "synced" | "offline" | "conflict" | "storage";
export class RevisionConflict extends Error {}

// Serialize writes per launch. Keep completed attempts, coalesce intermediate answers.
// A retry uses the original attempt id and never silently replaces another device's work.
export class LearningSlot {
  private sending = false;
  private blocked = false;
  private writable = true;
  constructor(
    readonly course: Course,
    readonly key: string,
    readonly data: Local,
    private request: Request | undefined,
    private notify: (state: SyncStatus) => void
  ) {}

  private lastWrite?: string;
  persist(acknowledging = false) {
    try {
      // A slow response from an earlier visit must not erase a newer local edit.
      if (acknowledging && this.lastWrite && localStorage.getItem(this.key) !== this.lastWrite) return;
      this.lastWrite = JSON.stringify(this.data);
      localStorage.setItem(this.key, this.lastWrite);
      this.writable = true;
    } catch {
      this.writable = false;
      this.notify("storage");
    }
  }

  save = (snapshot: unknown, activity: unknown) => {
    const { progress, practice } = readActivity(this.course.app, activity);
    if (!object(snapshot)) throw new Error("A course save must be a JSON object");
    const value = JSON.parse(JSON.stringify(snapshot)) as unknown;
    if (!object(value)) throw new Error("Invalid snapshot");
    if (
      !practice &&
      JSON.stringify(value) === JSON.stringify(this.data.value) &&
      JSON.stringify(progress) === JSON.stringify(this.data.progress)
    )
      return;
    Object.assign(this.data, { value, progress });
    if (this.request) {
      const list = this.data.pending;
      if (list.length > 1 && !list[list.length - 1].practice) list.pop();
      if (list.length >= 32) {
        // Keep the latest checkpoint even if a long outage exhausts the offline history.
        list[list.length - 1] = { value, progress, practice };
        this.notify("storage");
      } else list.push({ value, progress, practice });
    }
    this.persist();
    void this.flush();
  };

  flush = async () => {
    if (this.sending || this.blocked || !this.request || !this.data.pending.length) return;
    this.sending = true;
    this.notify("saving");
    try {
      while (this.data.pending.length) {
        const first = this.data.pending[0];
        const result = await this.request({ ...first, expectedRevision: this.data.revision });
        if (result.revision !== this.data.revision + 1) throw new RevisionConflict();
        this.data.revision = result.revision;
        this.data.pending.shift();
        this.persist(true);
      }
      this.notify(this.writable ? "synced" : "storage");
    } catch (e) {
      this.blocked = e instanceof RevisionConflict;
      this.notify(this.blocked ? "conflict" : "offline");
    } finally {
      this.sending = false;
    }
  };
}
