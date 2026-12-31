import { randomUUID } from "node:crypto";

const ONLINE_MS = 6_000;
const JOB_MS = 55_000;
const NPC_JOB_MS = 26_000;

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

// Only the studio builds prompts. In particular, keep the visitor identity,
// delivery policy and model options out of the worker protocol.
export function npcPayload({ jobId, system, prompt }) {
  return {
    kind: "npc",
    jobId: text(jobId, 256),
    system: text(system, 4096),
    prompt: text(prompt, 8192),
  };
}

// The host checks the NPC's choice and dialogue policy before accepting a
// turn. Here only validate the envelope, bound usage and strip extra fields.
export function checkedNpcResult(result) {
  const { response, prompt_eval_count, eval_count } = result ?? {};
  if (
    typeof response !== "string" ||
    Buffer.byteLength(response) > 4096 ||
    !Number.isInteger(prompt_eval_count) ||
    prompt_eval_count < 1 ||
    prompt_eval_count > 8192 ||
    !Number.isInteger(eval_count) ||
    eval_count < 1 ||
    eval_count > 320
  )
    throw fault(422, "Invalid NPC result or token counts.");
  let data;
  try {
    data = JSON.parse(response);
  } catch {
    // All invalid replies produce the same public error.
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw fault(422, "Invalid NPC result.");
  return { response, prompt_eval_count, eval_count };
}

// Slots count resident assignments. Even a worker with three assignments
// executes only one job at a time, shared with the existing designer pool.
function capabilities({ nodeId, npcSlots = 0, npcOnly = false, vramBytes = null, gpuPercent }) {
  if (
    !Number.isInteger(npcSlots) ||
    npcSlots < 0 ||
    npcSlots > 3 ||
    typeof npcOnly !== "boolean" ||
    (npcOnly && !npcSlots)
  )
    throw fault(400, "Invalid NPC capacity.");
  return {
    slots: npcSlots,
    npcOnly,
    vramBytes: Number.isSafeInteger(vramBytes) && vramBytes >= 0 ? vramBytes : null,
    // Built-in workers may be serving a loopback tunnel on a different host.
    gpuPercent:
      nodeId !== "local-operator" &&
      !nodeId.startsWith("host-") &&
      Number.isInteger(gpuPercent) &&
      gpuPercent >= 0 &&
      gpuPercent <= 100
        ? gpuPercent
        : undefined,
  };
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
    node.slots = 0; // Wait for a fresh announcement before routing another NPC.
  }

  disconnect(id) {
    const node = this.#operators.get(id);
    if (node?.task) this.#expire(node);
    this.#operators.delete(id);
  }

  nodes() {
    this.#prune();
    return [...this.#operators.values()]
      .filter((node) => !node.npcOnly)
      .map(({ id, name, model, task }) => ({
        id,
        name,
        model,
        busy: Boolean(task),
      }));
  }

  npcNodes() {
    this.#prune();
    return [...this.#operators.values()]
      .filter((node) => node.slots)
      .map(({ id, name, model, slots, task, vramBytes, gpuPercent }) => ({
        id,
        name,
        model,
        slots,
        busy: Boolean(task),
        vramBytes,
        ...(gpuPercent !== undefined && { gpuPercent }),
      }));
  }

  async infer({ nodeId, ...request }) {
    return this.#reserve(nodeId, request, false);
  }

  async inferNpc({ nodeId, system, prompt, valid }) {
    if (valid !== undefined && typeof valid !== "function") throw fault(400, "Invalid delivery policy.");
    return this.#reserve(nodeId, { jobId: randomUUID(), system, prompt }, true, valid);
  }

  #reserve(nodeId, request, npc, valid) {
    this.#prune();
    const node = this.#operators.get(nodeId);
    if (!node || (npc ? !node.slots : node.npcOnly)) throw fault(503, "This operator is offline.");
    if (node.task) throw fault(409, "This operator is busy.");
    const payload = npc ? npcPayload(request) : taskPayload(request);
    return new Promise((resolve, reject) => {
      node.task = {
        payload,
        valid,
        resolve,
        reject,
        lease: null,
        deadline: Date.now() + (npc ? NPC_JOB_MS : JOB_MS),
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
      const caps = capabilities(body);
      // A late sample from the previous lease must never pick up another job.
      if (
        body.lease !== undefined &&
        (!task?.lease || task.lease !== body.lease || task.payload.jobId !== body.jobId)
      )
        return { job: null };
      if (!task) {
        this.#operators.set(id, { id, name, model, ...caps, lastSeen: Date.now(), task: null });
        return { job: null };
      }
      if (
        model !== node.model ||
        name !== node.name ||
        caps.slots !== node.slots ||
        caps.npcOnly !== node.npcOnly
      )
        throw fault(409, "Operator changed during a job.");
      node.vramBytes = caps.vramBytes;
      node.gpuPercent = caps.gpuPercent;
      node.lastSeen = Date.now();
      if (task.lease) return { job: null };
      // The visitor may have cleared their chat or the author changed the
      // assignment between reservation and pickup. Check immediately before
      // disclosure, without awaiting or passing the predicate to the worker.
      if (task.valid) {
        let deliver = false;
        try {
          deliver = task.valid() === true;
        } catch {
          // A failed authorization check must never release the prompt.
        }
        if (node.task !== task) return { job: null };
        if (!deliver) {
          clearTimeout(task.timer);
          node.task = null;
          task.reject(Object.assign(fault(409, "NPC request withdrawn."), { code: "npc-cancelled" }));
          return { job: null };
        }
      }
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
      node.slots = 0;
      task.reject(fault(502, "The operator could not complete this request."));
    } else {
      try {
        task.resolve(
          task.payload.kind === "npc"
            ? checkedNpcResult(body.result)
            : checkedResult(body.result, task.payload.available)
        );
      } catch (error) {
        node.slots = 0;
        task.reject(error);
        throw error;
      }
    }
    return { ok: true };
  }
}
