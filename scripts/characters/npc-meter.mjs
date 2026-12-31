const retention = 30 * 86_400_000;
const minute = 60_000;

const schema = `
  CREATE TABLE IF NOT EXISTS npc_usage(
    id TEXT PRIMARY KEY, at INTEGER NOT NULL,
    nodeId TEXT NOT NULL, nodeName TEXT NOT NULL, model TEXT NOT NULL,
    residentId TEXT NOT NULL, residentName TEXT NOT NULL,
    author TEXT NOT NULL, visitor TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('delivered','failed','discarded','busy')),
    ms INTEGER NOT NULL CHECK(ms>=0),
    inputTokens INTEGER CHECK(inputTokens>=0), outputTokens INTEGER CHECK(outputTokens>=0)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS npc_usage_expiry ON npc_usage(at);
  CREATE INDEX IF NOT EXISTS npc_usage_node ON npc_usage(nodeId,at);
  CREATE INDEX IF NOT EXISTS npc_usage_resident ON npc_usage(nodeId,residentId,at);
  CREATE INDEX IF NOT EXISTS npc_usage_author ON npc_usage(author,residentId,at);
`;

const volume = `
  COUNT(*) FILTER (WHERE status='delivered') AS messages,
  COUNT(DISTINCT visitor) FILTER (WHERE status='delivered') AS visitors,
  COALESCE(SUM(inputTokens),0) AS inputTokens,
  COALESCE(SUM(outputTokens),0) AS outputTokens`;

// One receipt per host-issued request. The caller can commit it alongside
// a visitor turn. No messages, prompts or model snapshots enter this table.
export class NpcMeter {
  #db;
  #insert;
  #reports = new Map();

  constructor(db) {
    this.#db = db;
    db.exec(schema);
    this.#insert = db.prepare(`
      INSERT INTO npc_usage(id,at,nodeId,nodeName,model,residentId,residentName,
                            author,visitor,status,ms,inputTokens,outputTokens)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`);
  }

  record({
    id,
    at,
    nodeId,
    nodeName,
    model,
    residentId,
    residentName,
    author,
    visitor,
    status,
    ms,
    inputTokens,
    outputTokens,
  }) {
    const busy = status === "busy";
    const saved =
      this.#insert.run(
        id,
        at,
        nodeId,
        nodeName,
        model,
        residentId,
        residentName,
        author,
        visitor,
        status,
        busy ? 0 : Math.round(ms),
        busy ? null : (inputTokens ?? null),
        busy ? null : (outputTokens ?? null)
      ).changes === 1;
    if (saved) this.#reports.delete(nodeId);
    return saved;
  }

  prune(now) {
    const { changes } = this.#db.prepare("DELETE FROM npc_usage WHERE at<=?").run(now - retention);
    if (changes) this.#reports.clear();
  }

  list(now) {
    return this.#db
      .prepare(
        `
      SELECT nodeId AS id,nodeName AS name,model FROM npc_usage
      WHERE rowid IN (
        SELECT (SELECT rowid FROM npc_usage WHERE nodeId=u.nodeId AND at<=?
          ORDER BY at DESC,rowid DESC LIMIT 1)
        FROM (SELECT DISTINCT nodeId FROM npc_usage) AS u
      ) AND at>? ORDER BY at DESC,rowid DESC`
      )
      .all(now, now - retention)
      .map((row) => ({ ...row }));
  }

  // Time covered by completed jobs in the last minute. Merge any overlap
  // (e.g. after reconnects) and clip a job that started before the window.
  #load(nodeId, now) {
    const from = now - minute;
    const intervals = this.#db.prepare(`
      SELECT at-ms AS start, at FROM npc_usage
      WHERE nodeId=? AND at>? AND at<=? AND ms>0 ORDER BY start`);
    let end = from;
    let covered = 0;
    for (const row of intervals.iterate(nodeId, from, now)) {
      covered += Math.max(0, row.at - Math.max(row.start, end));
      end = Math.max(end, row.at);
    }
    return Math.round((100 * covered) / minute);
  }

  // A character may move computers. Count a returning visitor once across
  // providers, and never expose individual visitor or operator identifiers.
  authorReport(author, residentId, now) {
    return {
      ...this.#db
        .prepare(
          `SELECT ${volume} FROM npc_usage
      WHERE author=? AND residentId=? AND at>? AND at<=?`
        )
        .get(author, residentId, now - retention, now),
    };
  }

  report(nodeId, now) {
    // The host is the sole writer. Reuse 30-day totals across dashboard polls,
    // but never cache a transaction that may still roll back. Older SQLite
    // bindings without isTransaction simply recalculate.
    const committed = this.#db.isTransaction === false;
    const cached = committed && this.#reports.get(nodeId);
    if (cached && now >= cached.at && now < cached.until) {
      return { ...structuredClone(cached.summary), load: this.#load(nodeId, now) };
    }
    const args = [nodeId, now - retention, now];
    const { first, ...totals } = this.#db
      .prepare(
        `
      SELECT MIN(at) AS first, ${volume},
        COUNT(DISTINCT residentId) FILTER (WHERE status='delivered') AS residents,
        COUNT(*) FILTER (WHERE status='failed') AS failed,
        COUNT(*) FILTER (WHERE status='discarded') AS discarded,
        COUNT(*) FILTER (WHERE status='busy') AS busy,
        COALESCE(ROUND(AVG(ms) FILTER (WHERE status='delivered')),0) AS avgMs
      FROM npc_usage WHERE nodeId=? AND at>? AND at<=?`
      )
      .get(...args);
    const p95Ms = totals.messages
      ? this.#db
          .prepare(
            `
      SELECT ms FROM npc_usage WHERE nodeId=? AND at>? AND at<=? AND status='delivered'
      ORDER BY ms LIMIT 1 OFFSET ?`
          )
          .get(...args, Math.ceil(totals.messages * 0.95) - 1).ms
      : 0;

    // One external profile per resident per UTC day. This is a signal for
    // analysis only. A browser profile does not prove a unique human.
    const { eligible } = this.#db
      .prepare(
        `
      SELECT COUNT(*) AS eligible FROM (
        SELECT 1 FROM npc_usage WHERE nodeId=? AND at>? AND at<=? AND status='delivered'
          AND visitor<>author AND visitor<>nodeId GROUP BY visitor,residentId,at/86400000
      )`
      )
      .get(...args);
    const byResident = this.#db
      .prepare(
        `
      SELECT residentId AS id, (
        SELECT residentName FROM npc_usage WHERE nodeId=u.nodeId AND residentId=u.residentId AND at<=?
        ORDER BY at DESC,rowid DESC LIMIT 1
      ) AS name, ${volume}
      FROM npc_usage AS u WHERE nodeId=? AND at>? AND at<=?
      GROUP BY residentId ORDER BY MAX(at) DESC,MAX(rowid) DESC LIMIT 12`
      )
      .all(now, ...args)
      .map((row) => ({ ...row }));
    const summary = { ...totals, eligible, p95Ms, byResident };
    if (committed && first != null) {
      const { next } = this.#db
        .prepare("SELECT MIN(at) AS next FROM npc_usage WHERE nodeId=? AND at>?")
        .get(nodeId, now);
      const until = Math.min(first + retention, next ?? Infinity);
      this.#reports.set(nodeId, { at: now, until, summary: structuredClone(summary) });
    } else {
      this.#reports.delete(nodeId);
    }
    return { ...summary, load: this.#load(nodeId, now) };
  }
}
