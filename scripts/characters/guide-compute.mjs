import { createHash, randomUUID } from "node:crypto";
import { computeClient, id, inRange, profile } from "./compute-client.mjs";

const validMessage = (s) => typeof s === "string" && /^[a-f0-9]{32}$/.test(s);
const reject = (status) => Object.assign(new Error("Guide pilot unavailable"), { status });
const assert = (ok) => {
  if (!ok) throw reject(409);
};
const reserve = (body) =>
  createHash("sha256")
    .update(JSON.stringify([body.turn_id, body.reply_id, body.ticket, body.lang, body.message]))
    .digest("hex");

export function pilotConnection({ port, key, callbackPort, roomKey, model }) {
  const send = computeClient({ port, key });
  if (!inRange(callbackPort, 1, 65535) || !roomKey || key === roomKey) throw reject(400);
  const publish = async (payload) => {
    const response = await fetch("http://127.0.0.1:" + callbackPort + "/internal/guide/replies", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + roomKey },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(1200),
    });
    if (response.status !== 204) throw reject(response.status);
  };
  return { send, model, publish };
}

// A single-use generation closure per turn. The DB never receives a prompt or model draft.
export async function generateTurn(turn, { prompt, system }, parent) {
  assert(turn && !turn.submitted);
  turn.submitted = true;
  const budget_ms = Math.min(15000, turn.deadline - Date.now() - 2500);
  assert(budget_ms >= 1000);
  const signal = AbortSignal.any([parent, turn.controller.signal, AbortSignal.timeout(budget_ms)]);
  const body = {
    turn_id: turn.id,
    profile,
    policy_version: 7,
    subject_ref: "orbit-kitten",
    author_ref: "studio-1",
    budget_ms,
    expires_at: new Date(Date.now() + budget_ms).toISOString(),
    input: { prompt, system },
  };
  const submit = () => turn.send("jobs", body, { signal, turn: turn.id, timeout: 1000 });
  let job;
  try {
    job = await submit();
  } catch (e) {
    if (signal.aborted || e.status < 500) throw e;
    job = await submit();
  }
  assert(id(job.job_id));
  turn.job = job.job_id;
  for (;;) {
    signal.throwIfAborted();
    const view = await turn.send("jobs/" + turn.job + "?wait_ms=5000", undefined, { signal, timeout: 6200 });
    assert(view.job_id === turn.job);
    if (["queued", "offered", "running"].includes(view.state)) continue;
    assert(view.state === "candidate" && id(view.attempt_id));
    turn.attempt = view.attempt_id;
    return {
      model: turn.model,
      done: true,
      response: JSON.stringify(view.model_result),
      prompt_eval_count: view.input_tokens,
      eval_count: view.output_tokens,
    };
  }
}

export function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// The journal shares the Guide SQLite transaction with turns. It carries references only.
// Delivery to Room and delivery of Compute receipts are independent and idempotent.
export class GuideJournal {
  #db;
  #connection;
  #timer;
  #busy = new Set();
  #closed = false;
  constructor(db, connection) {
    this.#db = db;
    this.#connection = connection;
    db.exec(`
      CREATE TABLE IF NOT EXISTS memory_heads(owner TEXT PRIMARY KEY, version INTEGER NOT NULL, changed INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS guide_outbox(
        turn_id TEXT PRIMARY KEY, reply_id TEXT UNIQUE NOT NULL, owner TEXT NOT NULL, version INTEGER NOT NULL,
        reservation TEXT NOT NULL, created INTEGER NOT NULL, ready INTEGER NOT NULL DEFAULT 0,
        job TEXT, attempt TEXT, operator TEXT, decision TEXT, sent INTEGER NOT NULL DEFAULT 0,
        ack INTEGER NOT NULL DEFAULT 0, stage INTEGER NOT NULL DEFAULT 0,
        next_send INTEGER NOT NULL DEFAULT 0, retries INTEGER NOT NULL DEFAULT 0,
        decided_event TEXT NOT NULL, published_event TEXT NOT NULL, ack_event TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS pending_guide ON guide_outbox(ready,next_send,created);
      CREATE INDEX IF NOT EXISTS owner_guide ON guide_outbox(owner);
    `);
    this.#timer = setInterval(() => this.drain(), 300).unref();
  }

  seen(body) {
    assert(validMessage(body.turn_id) && validMessage(body.reply_id));
    const prior = this.#db.prepare("SELECT reservation FROM guide_outbox WHERE turn_id=?").get(body.turn_id);
    if (prior) assert(prior.reservation === reserve(body));
    return !!prior;
  }

  begin(body, owner) {
    const db = this.#db;
    db.prepare("INSERT OR IGNORE INTO memory_heads VALUES(?,1,?)").run(owner, Date.now());
    const { version } = db.prepare("SELECT version FROM memory_heads WHERE owner=?").get(owner);
    const created = Date.now();
    db.prepare(
      `INSERT INTO guide_outbox(turn_id,reply_id,owner,version,reservation,created,decided_event,published_event,ack_event)
      VALUES(?,?,?,?,?,?,?,?,?)`
    ).run(
      body.turn_id,
      body.reply_id,
      owner,
      version,
      reserve(body),
      created,
      randomUUID(),
      randomUUID(),
      randomUUID()
    );
    return {
      ...this.#connection,
      id: body.turn_id,
      owner,
      version,
      controller: new AbortController(),
      deadline: created + 18000,
    };
  }

  async verify(turn) {
    if (!turn.attempt) return;
    const meta = await turn.send("turns/" + turn.id, undefined, {
      signal: turn.controller.signal,
      timeout: 850,
    });
    assert(meta.turn_id === turn.id && meta.job_id === turn.job && meta.winner_attempt_id === turn.attempt);
    assert(meta.use_allowed && meta.outcome === "none" && meta.state === "candidate");
    turn.operator = meta.operator_ref;
  }

  complete(turn, accepted) {
    const current = this.#db.prepare("SELECT version FROM memory_heads WHERE owner=?").get(turn.owner);
    assert(!this.#closed && !turn.controller.signal.aborted && current?.version === turn.version);
    assert(!accepted || (turn.attempt && turn.operator));
    this.#db
      .prepare(`UPDATE guide_outbox SET ready=1, job=?,attempt=?,operator=?,decision=? WHERE turn_id=?`)
      .run(
        turn.job ?? null,
        turn.attempt ?? null,
        turn.operator ?? null,
        turn.attempt ? (accepted ? "committed" : "discarded") : null,
        turn.id
      );
  }

  forget(owner, turn) {
    this.#db
      .prepare("UPDATE memory_heads SET version=version+1,changed=? WHERE owner=?")
      .run(Date.now(), owner);
    this.#db.prepare("DELETE FROM guide_outbox WHERE owner=?").run(owner);
    if (turn) {
      turn.controller.abort();
      void this.cancel(turn);
    }
  }

  async cancel(turn) {
    try {
      if (!turn.submitted) return;
      const job = turn.job ?? (await turn.send("turns/" + turn.id)).job_id;
      if (id(job)) await turn.send("jobs/" + job + "/cancel", { reason: "forgotten" });
    } catch {
      /* The original Compute deadline remains in force. */
    }
  }

  acknowledge({ turn_id, reply_id }) {
    assert(validMessage(turn_id) && validMessage(reply_id));
    const changed = this.#db
      .prepare("UPDATE guide_outbox SET ack=1 WHERE turn_id=? AND reply_id=? AND ready=1")
      .run(turn_id, reply_id);
    if (!changed.changes) throw reject(410);
  }

  prune(before) {
    this.#db.prepare("DELETE FROM guide_outbox WHERE created<?").run(before);
    this.#db
      .prepare(
        "DELETE FROM memory_heads WHERE changed<? AND NOT EXISTS (SELECT 1 FROM guide_outbox o WHERE o.owner=memory_heads.owner)"
      )
      .run(before);
  }

  drain() {
    if (this.#closed || this.#busy.size >= 12) return;
    const now = Date.now();
    const rows = this.#db
      .prepare(
        `SELECT turn_id FROM guide_outbox WHERE ready=1 AND next_send<=? AND
      ((sent=0 AND created>?) OR (decision IS NOT NULL AND created>? AND
       (stage=0 OR (decision='committed' AND ((stage=1 AND sent=1) OR (stage=2 AND ack=1)))))) ORDER BY (sent=0 AND created>?) DESC, next_send,created LIMIT 24`
      )
      .all(now, now - 24500, now - 86400000, now - 24500);
    for (const { turn_id } of rows) {
      if (this.#busy.size >= 12) break;
      if (this.#busy.has(turn_id)) continue;
      this.#busy.add(turn_id);
      this.#deliver(turn_id)
        .catch(() => {
          if (this.#closed) return;
          const item = this.#db.prepare("SELECT sent,retries FROM guide_outbox WHERE turn_id=?").get(turn_id);
          if (!item) return;
          const delay = Math.min(item.sent === 0 ? 1500 : 60000, 300 * 2 ** Math.min(8, item.retries));
          this.#db
            .prepare("UPDATE guide_outbox SET retries=retries+1,next_send=? WHERE turn_id=?")
            .run(Date.now() + delay, turn_id);
        })
        .finally(() => this.#busy.delete(turn_id));
    }
  }

  async #deliver(turn_id) {
    for (let i = 0; i < 4 && !this.#closed; i++) {
      const row = this.#db.prepare("SELECT * FROM guide_outbox WHERE turn_id=?").get(turn_id);
      if (!row) return;
      const { reply_id, stage, decision, sent, ack } = row;
      if (!sent && Date.now() - row.created < 24500) {
        const response = this.#db.prepare("SELECT answer,action FROM turns WHERE messageId=?").get(turn_id);
        if (!response) return;
        try {
          await this.#connection.publish({
            turn_id,
            reply_id,
            message: response.answer,
            ...(response.action && { action: response.action }),
          });
          if (this.#closed) return;
          this.#db
            .prepare("UPDATE guide_outbox SET sent=1,retries=0,next_send=0 WHERE turn_id=?")
            .run(turn_id);
          continue;
        } catch (e) {
          if (e.status !== 410 || this.#closed) throw e;
          this.#db.prepare("UPDATE guide_outbox SET sent=-1 WHERE turn_id=?").run(turn_id);
        }
      }
      if (
        !decision ||
        (stage && decision === "discarded") ||
        stage === 3 ||
        (stage === 1 && sent !== 1) ||
        (stage === 2 && !ack)
      )
        return;
      const kind = [decision, "published", "acknowledged"][stage];
      const event_id = [row.decided_event, row.published_event, row.ack_event][stage];
      await this.#connection.send("jobs/" + row.job + "/events", {
        kind,
        event_id,
        attempt_id: row.attempt,
        reply_id,
      });
      if (this.#closed) return;
      this.#db
        .prepare("UPDATE guide_outbox SET stage=stage+1,retries=0,next_send=0 WHERE turn_id=? AND stage=?")
        .run(turn_id, stage);
    }
  }
  close() {
    this.#closed = true;
    clearInterval(this.#timer);
  }
}
