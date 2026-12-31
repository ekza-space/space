import { randomUUID } from "node:crypto";
import { NpcMeter } from "./npc-meter.mjs";

const minute = 60_000;
const error = (message) => Object.assign(new Error(message), { status: 409 });
const local = "local-operator";

// The studio chooses the local worker. Only authors can opt their characters
// into a different computer. Pin the model and label the visitor actually saw.
export class ResidentPower {
  #db;
  #pool;
  #clock;
  #meter;
  #limits = new Map();
  #hosts;
  constructor(db, pool, clock, hosts = []) {
    this.#db = db;
    this.#pool = pool;
    this.#clock = clock;
    this.#hosts = new Map(hosts.map(({ id, name, model, slots }) => [id, { id, name, model, slots }]));
    this.#meter = new NpcMeter(db);
    db.exec(`CREATE TABLE IF NOT EXISTS resident_power(
      resident TEXT PRIMARY KEY, node TEXT, name TEXT, model TEXT, capacity INTEGER, binding TEXT NOT NULL
    ) STRICT;`);
  }

  prune(now) {
    this.#meter.prune(now);
    this.#db
      .prepare("DELETE FROM resident_power WHERE resident NOT IN (SELECT id FROM residents WHERE until>?)")
      .run(now);
    for (const [id, limit] of this.#limits) {
      if (limit.until <= now && limit.last <= now - minute) this.#limits.delete(id);
    }
  }

  #cast() {
    return this.#db
      .prepare(
        `SELECT r.id,p.node,p.name,p.model,p.capacity,p.binding
      FROM residents r LEFT JOIN resident_power p ON r.id=p.resident
      WHERE r.until>? ORDER BY r.slot`
      )
      .all(this.#clock())
      .map((row) => (row.binding ? row : { ...row, node: local }));
  }

  #retry(id) {
    const now = this.#clock();
    const limit = this.#limits.get(id);
    if (!limit) return 0;
    limit.times = limit.times.filter((at) => at > now - minute);
    return Math.max(0, limit.until - now, limit.times.length >= 8 ? limit.times[0] + minute - now : 0);
  }

  // Never wait behind a running model. Protect interactive games when a slow
  // worker is struggling or the same node is asked to respond in a burst.
  #start(id) {
    const now = this.#clock();
    const limit = this.#limits.get(id) ?? { times: [], strikes: 0, until: 0 };
    limit.times.push(now);
    limit.last = now;
    this.#limits.set(id, limit);
    return (failed, ms) => {
      if (failed === null) {
        // No prompt left the studio. Give back this admission, including
        // its rate-limit slot, with no error or latency penalty.
        const index = limit.times.lastIndexOf(now);
        if (index !== -1) limit.times.splice(index, 1);
        return;
      }
      limit.strikes = failed || ms >= 12_000 ? limit.strikes + 1 : 0;
      if (limit.strikes >= 2) {
        limit.until = this.#clock() + 30_000;
        limit.strikes = 0;
      }
    };
  }

  authorReport(author, id) {
    return this.#meter.authorReport(author, id, this.#clock());
  }

  // Rehearsals use only the trusted studio worker. They share the generation
  // slot and admission budget, but can never count as a visitor interaction.
  preview() {
    const node = this.#pool.npcNodes().find((n) => n.id === local);
    if (!node) return null;
    return {
      model: node.model,
      shared: false,
      generate: async ({ system, prompt }) => {
        if (this.#retry(local) || this.#pool.npcNodes().find((n) => n.id === local)?.busy)
          throw error("busy");
        const start = this.#clock();
        const finish = this.#start(local);
        let failed = true;
        try {
          const data = await this.#pool.inferNpc({ nodeId: local, system, prompt });
          failed = false;
          return data;
        } finally {
          finish(failed, this.#clock() - start);
        }
      },
    };
  }

  fleet(user, statistics = false) {
    const live = this.#pool.npcNodes();
    const cast = this.#cast();
    const now = this.#clock();
    const rows = new Map();
    const privateStats = (id) => id === local || this.#hosts.has(id) || id === user;
    if (statistics)
      for (const node of this.#meter.list(now)) {
        if (privateStats(node.id)) rows.set(node.id, node);
      }
    for (const row of cast)
      if (row.node && row.name) {
        rows.set(row.node, { id: row.node, name: row.name, model: row.model, slots: row.capacity });
      }
    // A configured tunnel remains visibly offline until the exact local
    // model is verified and its first authenticated heartbeat arrives.
    for (const [id, host] of this.#hosts) rows.set(id, host);
    for (const node of live) rows.set(node.id, node);
    return [...rows.values()].map(
      ({ id, name, model, slots = 0, busy = false, vramBytes = null, gpuPercent }) => ({
        id,
        name,
        model,
        slots,
        busy,
        vramBytes,
        ...(privateStats(id) && gpuPercent != null && { gpuPercent }),
        online: live.some((n) => n.id === id),
        used: cast.filter((p) => p.node === id).length,
        retryMs: this.#retry(id),
        shared: id !== local,
        mine: id === user,
        ...(statistics && privateStats(id) && { stats: this.#meter.report(id, now) }),
      })
    );
  }

  states() {
    const cast = this.#cast();
    const live = this.#pool.npcNodes();
    const order = new Map();
    return new Map(
      cast.map((row) => {
        const node = live.find((n) => n.id === row.node);
        const slot = order.get(row.node) ?? 0;
        order.set(row.node, slot + 1);
        const status = !row.node
          ? "off"
          : !node || (row.model && (node.model !== row.model || node.name !== row.name))
            ? "offline"
            : slot >= node.slots
              ? "full"
              : node.busy
                ? "busy"
                : this.#retry(node.id)
                  ? "cooling"
                  : "online";
        return [
          row.id,
          {
            nodeId: row.node,
            status,
            shared: !!row.node && row.node !== local,
            name: row.name ?? node?.name ?? null,
            model: row.model ?? node?.model ?? null,
            binding: row.binding,
          },
        ];
      })
    );
  }

  // Check before changing a profile. No awaits are permitted between this
  // validation and placing the resident in the same SQLite transaction.
  prepare(id, choice) {
    if (choice === null) return null;
    const target = choice === undefined ? local : choice?.id;
    const node = this.#pool.npcNodes().find((n) => n.id === target);
    if (!node || (choice !== undefined && (choice.name !== node.name || choice.model !== node.model))) {
      if (choice === undefined) return null;
      throw error("node-offline");
    }
    const used = this.#cast().filter((p) => p.id !== id && p.node === node.id).length;
    if (used >= node.slots) {
      if (choice === undefined) return null;
      throw error("node-full");
    }
    return node;
  }

  assign(id, node) {
    this.#db
      .prepare(
        "INSERT OR REPLACE INTO resident_power(resident,node,name,model,capacity,binding) VALUES(?,?,?,?,?,?)"
      )
      .run(id, node?.id ?? null, node?.name ?? null, node?.model ?? null, node?.slots ?? 0, randomUUID());
  }

  release(id) {
    this.#db.prepare("DELETE FROM resident_power WHERE resident=?").run(id);
  }

  // The model receives no author, visitor, session, receipt or job identity.
  // Optional external providers require consent to this specific assignment.
  turn({ id, visitor, author, name, consent, cancelled }) {
    const selected = this.states().get(id);
    if (!selected?.nodeId || !selected.model || (selected.shared && consent !== selected.binding)) return;
    const { nodeId, model, shared, binding } = selected;
    const current = () => this.states().get(id);
    const valid = () => !cancelled() && current()?.binding === binding;
    let event;
    const generate = async ({ system, prompt }) => {
      const power = current();
      if (!valid() || power.status === "offline" || power.model !== model) throw error("node-offline");
      const start = this.#clock();
      event = {
        id: randomUUID(),
        nodeId,
        nodeName: selected.name,
        model,
        residentId: id,
        residentName: name,
        author,
        visitor,
        at: start,
        ms: 0,
        status: "busy",
        inputTokens: null,
        outputTokens: null,
      };
      if (power.status !== "online") throw error("busy");
      const finish = this.#start(nodeId);
      event.status = "failed";
      try {
        const data = await this.#pool.inferNpc({ nodeId, system, prompt, valid });
        event.inputTokens = data.prompt_eval_count;
        event.outputTokens = data.eval_count;
        event.status = "discarded";
        return data;
      } catch (cause) {
        if (cause.code === "npc-cancelled") event = undefined;
        throw cause;
      } finally {
        if (event) {
          event.at = this.#clock();
          event.ms = Math.max(0, event.at - start);
          finish(event.status === "failed", event.ms);
        } else finish(null, 0);
      }
    };
    return {
      model,
      shared,
      generate,
      valid,
      // A delivered row commits with the private transcript. If it rolls
      // back, retain just the discarded work, without text or conversation.
      record: (accepted) => {
        if (event)
          this.#meter.record({
            ...event,
            status: accepted && event.status === "discarded" ? "delivered" : event.status,
          });
      },
    };
  }
}
