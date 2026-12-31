import { randomUUID } from "node:crypto";

const ONLINE_MS = 6_000;
const JOB_MS = 55_000;

function fault(status, message) {
  return Object.assign(new Error(message), { status });
}

const INVALID_CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function text(value, max) {
  if (typeof value !== "string" || !value.trim() || value.length > max || INVALID_CONTROL.test(value)) {
    throw fault(400, "Invalid character task or operator details.");
  }
  return value;
}

// Only forward the explicitly public part of a character and this turn's brief.
// In particular, never pass through the full character, account or room document.
export function taskPayload({ jobId, character, brief, available }) {
  if (
    !Array.isArray(available) ||
    new Set(available).size < 3 ||
    available.length > 64 ||
    available.some((id) => typeof id !== "string" || !/^[\w.:-]{1,96}$/.test(id))
  ) {
    throw fault(400, "Invalid prop list.");
  }
  return {
    jobId: text(jobId, 256),
    character: {
      name: text(character?.name, 128),
      personality: text(character?.personality, 2048),
      style: text(character?.style, 1024),
    },
    brief: text(brief, 2048),
    available: [...new Set(available)],
  };
}

export function checkedResult(result, available) {
  const { say, props, inputTokens, outputTokens } = result ?? {};
  if (
    typeof say !== "string" ||
    !say.trim() ||
    say.length > 240 ||
    INVALID_CONTROL.test(say) ||
    !Array.isArray(props) ||
    props.length < 3 ||
    props.length > 5 ||
    new Set(props).size !== props.length ||
    props.some((id) => !available.includes(id)) ||
    !Number.isInteger(inputTokens) ||
    inputTokens < 1 ||
    inputTokens > 8192 ||
    !Number.isInteger(outputTokens) ||
    outputTokens < 1 ||
    outputTokens > 512
  ) {
    throw fault(422, "Invalid operator result or token counts.");
  }
  return { say: say.trim(), props: [...props], inputTokens, outputTokens };
}

// One operator has one slot. A random lease binds a single delivery attempt to
// that slot, even if a later request happens to reuse the same logical job ID.
export class ComputePool {
  #operators = new Map();

  #prune() {
    const now = Date.now();
    for (const [id, node] of this.#operators) {
      const offline = now - node.lastSeen >= ONLINE_MS;
      if (node.task && (now >= node.task.deadline || (!node.task.lease && offline))) this.#expire(node);
      if (!node.task && offline) this.#operators.delete(id);
    }
  }

  #expire(node) {
    clearTimeout(node.task.timer);
    node.task.reject(fault(504, "The operator timed out."));
    node.task = null;
  }

  disconnect(id) {
    const node = this.#operators.get(id);
    if (node?.task) this.#expire(node);
    this.#operators.delete(id);
  }

  nodes() {
    this.#prune();
    return [...this.#operators.values()].map(({ id, name, model, task }) => ({
      id,
      name,
      model,
      busy: Boolean(task),
    }));
  }

  async infer({ nodeId, ...request }) {
    this.#prune();
    const node = this.#operators.get(nodeId);
    if (!node) throw fault(503, "This operator is offline.");
    if (node.task) throw fault(409, "This operator is busy.");
    const payload = taskPayload(request);
    return new Promise((resolve, reject) => {
      node.task = {
        payload,
        resolve,
        reject,
        lease: null,
        deadline: Date.now() + JOB_MS,
        // An operator that vanished before pickup should not hold the full reservation.
        timer: setTimeout(() => this.#expire(node), ONLINE_MS - (Date.now() - node.lastSeen)),
      };
    });
  }

  // The gateway must authenticate the operator and inject nodeId itself.
  async handle(path, body) {
    this.#prune();
    const id = text(body?.nodeId, 128);
    const node = this.#operators.get(id);
    const task = node?.task;
    if (path === "/worker/poll") {
      const name = text(body.name, 96);
      const model = text(body.model, 128);
      if (!task) {
        this.#operators.set(id, { id, name, model, lastSeen: Date.now(), task: null });
        return { job: null };
      }
      if (model !== node.model || name !== node.name) throw fault(409, "Operator changed during a job.");
      node.lastSeen = Date.now();
      if (task.lease) return { job: null };
      task.lease = randomUUID();
      clearTimeout(task.timer);
      task.timer = setTimeout(() => this.#expire(node), task.deadline - Date.now());
      return { job: { ...structuredClone(task.payload), lease: task.lease } };
    }

    if (path !== "/worker/result") throw fault(404, "Unknown worker endpoint.");
    if (!task?.lease || task.lease !== body.lease || task.payload.jobId !== body.jobId) {
      throw fault(409, "Invalid or expired job lease.");
    }
    clearTimeout(task.timer);
    node.task = null;
    node.lastSeen = Date.now();
    if (body.error) {
      task.reject(fault(502, "The operator could not complete this request."));
    } else {
      try {
        task.resolve(checkedResult(body.result, task.payload.available));
      } catch (error) {
        task.reject(error);
        throw error;
      }
    }
    return { ok: true };
  }
}
