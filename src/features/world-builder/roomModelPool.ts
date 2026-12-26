import { tr } from "../../i18n";
// A pool lives exactly as long as its RoomObjects. Only duplicated placements in
// this room share a source. Each placement pays for geometry submitted per frame.
const MiB = 1024 * 1024;
export const MODEL_LIMITS = {
  parallel: 3,
  timeoutMs: 20_000,
  download: 16 * MiB,
  resources: 32,
  textureSide: 2048,
  triangles: 100_000,
  memory: 48 * MiB,
  draws: 128,
  roomTriangles: 400_000,
  roomMemory: 128 * MiB,
  roomDraws: 512,
};

export type ModelSource<T> = {
  scene: T;
  memory: number;
  triangles: number;
  draws: number;
  dispose: () => void;
};

type Job<T> = {
  users: number;
  controller: AbortController;
  ready: Promise<ModelSource<T>>;
  source?: ModelSource<T>;
};

// Share only execution slots across room changes. GLTFLoader can keep
// decoding after fetch has been aborted and the old room has disappeared.
export class ModelLoadQueue {
  private readonly queue = new Set<() => void>();
  private active = 0;

  schedule(signal: AbortSignal, task: () => Promise<void>) {
    const cancel = () => this.queue.delete(start);
    const start = () => {
      this.queue.delete(start);
      signal.removeEventListener("abort", cancel);
      this.active++;
      void task().finally(() => {
        this.active--;
        this.queue.values().next().value?.();
      });
    };
    if (signal.aborted) return;
    if (this.active < MODEL_LIMITS.parallel) start();
    else {
      this.queue.add(start);
      signal.addEventListener("abort", cancel, { once: true });
    }
  }
}

export class RoomModelPool<T> {
  private readonly jobs = new Map<string, Job<T>>();
  private triangles = 0;
  private draws = 0;
  private memory = 0;

  constructor(
    private readonly load: (url: string, signal: AbortSignal) => Promise<ModelSource<T>>,
    private readonly timeoutMs = MODEL_LIMITS.timeoutMs,
    private readonly loads = new ModelLoadQueue(),
  ) {}

  private schedule(url: string): Job<T> {
    const controller = new AbortController();
    const { signal } = controller;
    // Reject the caller promptly even for an uninterruptible decoder. The
    // queue releases its slot only once the underlying task actually stops.
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    const ready = new Promise<ModelSource<T>>((resolve, reject) => {
      const cancel = () => reject(new Error(tr("Room model cancelled or timed out")));
      signal.addEventListener("abort", cancel, { once: true });
      this.loads.schedule(signal, async () => {
        try {
          const model = await this.load(url, signal);
          if (signal.aborted) return model.dispose();
          if (this.memory + model.memory > MODEL_LIMITS.roomMemory) {
            model.dispose();
            throw new Error(tr("Room model memory limit"));
          }
          this.memory += model.memory;
          job.source = model;
          resolve(model);
        } catch (error) {
          reject(error);
        } finally {
          signal.removeEventListener("abort", cancel);
        }
      });
    }).finally(() => clearTimeout(timeout));
    const job: Job<T> = { controller, users: 0, ready };
    this.jobs.set(url, job);
    return job;
  }

  acquire(url: string) {
    const entry = this.jobs.get(url) ?? this.schedule(url);
    entry.users++;
    let released = false;
    let admitted = false;
    const ready = entry.ready.then((model) => {
      if (released) throw new Error(tr("Room model removed"));
      if (this.triangles + model.triangles > MODEL_LIMITS.roomTriangles ||
          this.draws + model.draws > MODEL_LIMITS.roomDraws) {
        throw new Error(tr("Room geometry limit"));
      }
      this.triangles += model.triangles;
      this.draws += model.draws;
      admitted = true;
      return model.scene;
    });
    const release = () => {
      if (released) return;
      released = true;
      const source = entry.source;
      if (admitted && source) {
        this.triangles -= source.triangles;
        this.draws -= source.draws;
      }
      if (--entry.users > 0) return;
      this.jobs.delete(url);
      entry.controller.abort();
      if (source) {
        this.memory -= source.memory;
        source.dispose();
      }
    };
    return { ready, release };
  }
}
