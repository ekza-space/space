import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { checkedResult } from "./compute.mjs";
import catalog from "../../src/features/props/catalog.json" with { type: "json" };

// Non-transferable pilot credits. Only the server assigns amounts and recipients.
const START = 100;
const GPU = 6;
const AUTHOR = 4;
const RESERVE = GPU + AUTHOR;
const free = catalog.items.filter(item => item.priceMinor === 0 && item.license === "CC0-1.0").map(item => item.id);
const templates = {
  jazz: {
    say: "A piano by the palm, a warm light and front-row seats. Ready for the first set?",
    props: ["tidal-piano", "banana-palm", "sunset-lamp", "apricot-chair", "solstice-rug"],
  },
  garden: {
    say: "Pull up a chair under the palm. I left a table for your tea and a lamp for dusk.",
    props: ["banana-palm", "apricot-chair", "sunday-table", "sunset-lamp"],
  },
  lounge: {
    say: "A soft sofa, a stack of records and a pool of warm light. Settle in.",
    props: ["cloud-sofa", "orbit-shelf", "sunset-lamp", "sunday-table", "solstice-rug"],
  },
};

class StudioError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function text(value, label, max) {
  const clean = typeof value === "string" ? value.trim() : "";
  if (!clean || clean.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(clean)) {
    throw new StudioError(400, label + " must be 1–" + max + " characters.");
  }
  return clean;
}

const schema = `
  PRAGMA foreign_keys = ON;
  PRAGMA locking_mode = EXCLUSIVE;
  PRAGMA busy_timeout = 500;
  CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, name TEXT NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS characters(
    id TEXT PRIMARY KEY, ownerId TEXT NOT NULL REFERENCES profiles(id), author TEXT NOT NULL,
    name TEXT NOT NULL, personality TEXT NOT NULL, style TEXT NOT NULL, avatar TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS preferences(
    characterId TEXT PRIMARY KEY REFERENCES characters(id), preferredNodeId TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS designs(
    id TEXT PRIMARY KEY, requestId TEXT NOT NULL, fingerprint TEXT NOT NULL,
    characterId TEXT NOT NULL REFERENCES characters(id), characterName TEXT NOT NULL,
    authorId TEXT NOT NULL REFERENCES profiles(id), author TEXT NOT NULL,
    playerId TEXT NOT NULL REFERENCES profiles(id), player TEXT NOT NULL,
    nodeId TEXT NOT NULL, nodeName TEXT NOT NULL, model TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending','failed','ready','saved','declined')),
    createdAt INTEGER NOT NULL, inputTokens INTEGER NOT NULL DEFAULT 0, outputTokens INTEGER NOT NULL DEFAULT 0,
    say TEXT NOT NULL DEFAULT '', props TEXT NOT NULL DEFAULT '[]',
    UNIQUE(playerId,requestId)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS credits(
    design TEXT NOT NULL REFERENCES designs(id),
    kind TEXT NOT NULL CHECK(kind IN ('reserve','gpu','author','refund')),
    participant TEXT NOT NULL REFERENCES profiles(id), amount INTEGER NOT NULL, at INTEGER NOT NULL,
    PRIMARY KEY(design,kind)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS account_history ON credits(participant,kind);
  CREATE INDEX IF NOT EXISTS creator_history ON designs(authorId);
  CREATE INDEX IF NOT EXISTS node_history ON designs(nodeId);
  CREATE VIEW IF NOT EXISTS receipts AS
    SELECT d.*, coalesce(g.amount,0) gpuCredits, coalesce(a.amount,0) authorCredits
    FROM designs d
    LEFT JOIN credits g ON g.design=d.id AND g.kind='gpu'
    LEFT JOIN credits a ON a.design=d.id AND a.kind='author';

  -- Additive migration. Prior designs were always self-funded. Open pledges reduce
  -- spendable balance until withdrawn or atomically converted to a design debit.
  CREATE TABLE IF NOT EXISTS sponsorships(
    id INTEGER PRIMARY KEY,
    characterId TEXT NOT NULL REFERENCES characters(id), payerId TEXT NOT NULL REFERENCES profiles(id),
    amount INTEGER NOT NULL CHECK(amount>0), openedAt INTEGER NOT NULL, closedAt INTEGER,
    design TEXT UNIQUE REFERENCES designs(id), payer TEXT,
    CHECK((design IS NULL AND payer IS NULL) OR (design IS NOT NULL AND payer IS NOT NULL AND closedAt IS NOT NULL))
  ) STRICT;
  CREATE UNIQUE INDEX IF NOT EXISTS one_open_per_sponsor
    ON sponsorships(characterId,payerId) WHERE closedAt IS NULL;
  CREATE INDEX IF NOT EXISTS payer_history ON sponsorships(payerId);
  CREATE VIEW IF NOT EXISTS fundedReceipts AS
    SELECT r.*, coalesce(s.payerId,r.playerId) payerId, coalesce(s.payer,r.player) payer
    FROM receipts r LEFT JOIN sponsorships s ON s.design=r.id;
`;

// Request fingerprints enable safe retries without storing the player's prompt.
function receipt({ requestId, fingerprint, props, ...row }) {
  if (row.status === "pending" || row.status === "failed") {
    row.inputTokens = null;
    row.outputTokens = null;
  }
  return { ...row, props: JSON.parse(props) };
}

export class Studio {
  #db;
  #pool;

  constructor({ filename, pool }) {
    this.#pool = pool;
    this.#db = new DatabaseSync(filename);
    try {
      this.#db.exec(schema);
      this.#transaction(() => this.#initialize());
    } catch (error) {
      this.#db.close();
      if (error.errcode === 5) throw new StudioError(503, "This studio database is already in use.");
      throw error;
    }
  }

  #initialize() {
    this.#profile("ekza", "Ekza");
    this.#profile("local-operator", "Local operator");
    this.#sql("INSERT OR IGNORE INTO characters VALUES(?,?,?,?,?,?,?)").run(
      "orbit-kitten", "ekza", "Ekza", "Orbit Kitten",
      "A playful jazz cat who designs cozy rooms for friends. Give one vivid, practical suggestion.",
      "jazz", "kitten",
    );
    // One Studio process owns this file. Keep completed drafts available for the player's decision.
    for (const { id } of this.#sql("SELECT id FROM designs WHERE status='pending'").all()) {
      this.#finish(id, null);
    }
  }

  close() {
    this.#db.close();
  }

  #sql(query) {
    return this.#db.prepare(query);
  }

  // Never hold a SQLite transaction across the asynchronous inference call.
  #transaction(work) {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.#db.exec("COMMIT");
      return result;
    } catch (error) {
      this.#db.exec("ROLLBACK");
      throw error;
    }
  }

  #profile(id, name = "Guest " + id.slice(0, 5)) {
    this.#sql("INSERT OR IGNORE INTO profiles VALUES(?,?)").run(id, name);
    return this.#sql("SELECT name FROM profiles WHERE id=?").get(id).name;
  }

  #sum(id, kind = null) {
    return this.#sql("SELECT coalesce(sum(amount),0) total FROM credits WHERE participant=? AND (? IS NULL OR kind=?)")
      .get(id, kind, kind).total;
  }

  #post(id, kind, who, amount) {
    this.#sql("INSERT INTO credits VALUES(?,?,?,?,?)").run(id, kind, who, amount, Date.now());
  }

  #reserved(id) {
    return this.#sql("SELECT coalesce(sum(amount),0) total FROM sponsorships WHERE payerId=? AND closedAt IS NULL")
      .get(id).total;
  }

  #balance(id) {
    return START + this.#sum(id) - this.#reserved(id);
  }

  #sponsor(payerId, body, open) {
    const characterId = text(body.characterId, "Character ID", 64);
    if (!this.#sql("SELECT 1 FROM characters WHERE id=?").get(characterId)) {
      throw new StudioError(404, "Character not found.");
    }
    const current = this.#sql("SELECT id FROM sponsorships WHERE payerId=? AND characterId=? AND closedAt IS NULL")
      .get(payerId, characterId);
    if (open && !current) {
      if (this.#balance(payerId) < RESERVE) throw new StudioError(409, "Not enough credits to sponsor a design.");
      this.#sql("INSERT INTO sponsorships(characterId,payerId,amount,openedAt) VALUES(?,?,?,?)")
        .run(characterId, payerId, RESERVE, Date.now());
    } else if (!open && current) {
      this.#sql("UPDATE sponsorships SET closedAt=? WHERE id=?").run(Date.now(), current.id);
    }
    return { sponsoredByMe: open };
  }

  // First eligible pledge wins. A pending design blocks concurrent requests.
  // Failed jobs allow a new sponsor, while a delivered but declined job counts.
  #offer(playerId, characterId, nodeId = "") {
    if (playerId === nodeId) return;
    return this.#sql(`
      SELECT s.id, s.payerId, p.name payer
      FROM sponsorships s JOIN characters c ON c.id=s.characterId JOIN profiles p ON p.id=s.payerId
      WHERE s.characterId=? AND s.closedAt IS NULL AND c.ownerId<>? AND s.payerId<>? AND s.payerId<>?
        AND NOT EXISTS (
          SELECT 1 FROM designs d JOIN sponsorships used ON used.design=d.id
          WHERE d.playerId=? AND d.characterId=? AND d.status<>'failed'
        )
      ORDER BY s.id LIMIT 1
    `).get(characterId, playerId, playerId, nodeId, playerId, characterId);
  }

  #state(id, name) {
    return {
      me: {
        id, name, balance: this.#balance(id), reserved: this.#reserved(id),
        earnedAuthor: this.#sum(id, "author"), earnedGpu: this.#sum(id, "gpu"),
      },
      characters: this.#sql(
        `SELECT c.*, p.preferredNodeId, EXISTS(
            SELECT 1 FROM sponsorships s WHERE s.characterId=c.id AND s.payerId=? AND s.closedAt IS NULL
          ) sponsoredByMe
          FROM characters c LEFT JOIN preferences p ON p.characterId=c.id ORDER BY c.rowid`,
      ).all(id).map(row => ({
        ...row, sponsoredByMe: Boolean(row.sponsoredByMe), canUseSponsor: Boolean(this.#offer(id, row.id)),
      })),
      nodes: this.#pool.nodes().map(node => ({ ...node, earned: this.#sum(node.id, "gpu") })),
      history: this.#sql("SELECT * FROM fundedReceipts WHERE playerId=? OR authorId=? OR nodeId=? OR payerId=? ORDER BY createdAt DESC")
        .all(id, id, id, id).map(row => {
          const entry = receipt(row);
          if (row.playerId !== id) {
            delete entry.say;
            delete entry.props;
          }
          return entry;
        }),
      rooms: this.#sql("SELECT * FROM fundedReceipts WHERE playerId=? AND status='saved' ORDER BY createdAt DESC")
        .all(id).map(receipt),
    };
  }

  #create(ownerId, author, body) {
    const name = text(body.name, "Character name", 40);
    const personality = text(body.personality, "Personality", 400);
    const { style, avatar } = body;
    if (typeof style !== "string" || !Object.hasOwn(templates, style) || !["kitten", "orbit"].includes(avatar)) {
      throw new StudioError(400, "Choose a room style and an avatar.");
    }
    const id = randomUUID();
    this.#sql("INSERT INTO characters VALUES(?,?,?,?,?,?,?)").run(id, ownerId, author, name, personality, style, avatar);
    return { id, ownerId, author, name, personality, style, avatar, preferredNodeId: null, sponsoredByMe: false, canUseSponsor: false };
  }

  #bind(userId, body) {
    const characterId = text(body.characterId, "Character ID", 64);
    const character = this.#sql("SELECT ownerId FROM characters WHERE id=?").get(characterId);
    if (!character) throw new StudioError(404, "Character not found.");
    if (character.ownerId !== userId) throw new StudioError(403, "Only the author can recommend a node.");
    if (body.nodeId === null) {
      this.#sql("DELETE FROM preferences WHERE characterId=?").run(characterId);
      return { preferredNodeId: null };
    }
    const preferredNodeId = text(body.nodeId, "Node ID", 128);
    if (!this.#pool.nodes().some(item => item.id === preferredNodeId)) {
      throw new StudioError(409, "Select an online node.");
    }
    this.#sql("INSERT INTO preferences VALUES(?,?) ON CONFLICT(characterId) DO UPDATE SET preferredNodeId=excluded.preferredNodeId")
      .run(characterId, preferredNodeId);
    return { preferredNodeId };
  }

  #design(id) {
    const row = this.#sql("SELECT * FROM fundedReceipts WHERE id=?").get(id);
    if (!row) throw new StudioError(404, "Design not found.");
    return row;
  }

  #begin(playerId, player, body) {
    const requestId = text(body.requestId, "Request ID", 36).toLowerCase();
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(requestId)) {
      throw new StudioError(400, "A request UUID is required.");
    }
    const characterId = text(body.characterId, "Character ID", 64);
    const nodeId = text(body.nodeId, "Node ID", 128);
    const brief = text(body.brief, "Brief", 320);
    const { useSponsor = false } = body;
    if (typeof useSponsor !== "boolean") throw new StudioError(400, "Choose whether to use a sponsor.");
    // Preserve the request fingerprint for retries from older clients.
    const fields = useSponsor ? [characterId, nodeId, brief, true] : [characterId, nodeId, brief];
    const fingerprint = createHash("sha256").update(JSON.stringify(fields)).digest("hex");
    const previous = this.#sql("SELECT * FROM fundedReceipts WHERE playerId=? AND requestId=?").get(playerId, requestId);
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new StudioError(409, "Request ID already used for a different brief.");
      return { result: receipt(previous) };
    }
    const character = this.#sql("SELECT * FROM characters WHERE id=?").get(characterId);
    if (!character) throw new StudioError(404, "Character not found.");
    const { ownerId, author, name, personality, style } = character;
    const preset = nodeId === "preset";
    const node = preset ? { name: "Template", model: "Preset" } : this.#pool.nodes().find(item => item.id === nodeId);
    if (!node || node.busy) throw new StudioError(409, "Node unavailable. Select another node or try the template.");
    if (useSponsor && preset) throw new StudioError(409, "Sponsorship requires an online node.");
    const sponsor = useSponsor ? this.#offer(playerId, characterId, nodeId) : null;
    if (useSponsor && !sponsor) {
      throw new StudioError(409, "No sponsorship available for this player and node. Your credits were not used.");
    }
    if (!preset) {
      if (!sponsor && this.#balance(playerId) < RESERVE) throw new StudioError(409, "Not enough credits. Try the free template.");
      this.#profile(nodeId, text(node.name, "Node name", 96));
    }

    const id = randomUUID();
    const template = preset ? templates[style] : null;
    this.#sql("INSERT INTO designs(id,requestId,fingerprint,characterId,characterName,authorId,author,playerId,player," +
      "nodeId,nodeName,model,status,createdAt,say,props) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(id, requestId, fingerprint, characterId, name, ownerId, author, playerId, player,
        nodeId, node.name, text(node.model, "Model", 128), preset ? "ready" : "pending", Date.now(),
        template?.say ?? "", JSON.stringify(template?.props ?? []));
    if (preset) return { result: receipt(this.#design(id)) };
    if (sponsor) {
      this.#sql("UPDATE sponsorships SET closedAt=?,design=?,payer=? WHERE id=?")
        .run(Date.now(), id, sponsor.payer, sponsor.id);
    }
    this.#post(id, "reserve", sponsor?.payerId ?? playerId, -RESERVE);
    return { job: { nodeId, jobId: id, character: { name, personality, style }, brief, available: [...free] } };
  }

  #finish(id, answer) {
    const row = this.#design(id);
    if (row.status !== "pending") return receipt(row);
    if (answer) {
      const { say, props, inputTokens, outputTokens } = answer;
      this.#sql("UPDATE designs SET status='ready',say=?,props=?,inputTokens=?,outputTokens=? WHERE id=?")
        .run(say, JSON.stringify(props), inputTokens, outputTokens, id);
      this.#post(id, "gpu", row.nodeId, GPU);
    } else {
      this.#sql("UPDATE designs SET status='failed' WHERE id=?").run(id);
      this.#post(id, "refund", row.payerId, RESERVE);
    }
    return receipt(this.#design(id));
  }

  #resolve(playerId, body) {
    const id = text(body.id, "Design ID", 64);
    const row = this.#design(id);
    if (row.playerId !== playerId) throw new StudioError(403, "Only the player can save this design.");
    if (typeof body.accept !== "boolean") throw new StudioError(400, "Choose save or decline.");
    const status = body.accept ? "saved" : "declined";
    if (row.status === status) return receipt(row);
    if (row.status !== "ready") throw new StudioError(409, "This design cannot be changed.");
    if (row.nodeId !== "preset") {
      const bonus = body.accept && row.authorId !== playerId && !this.#sql(
        "SELECT 1 FROM receipts WHERE playerId=? AND characterId=? AND authorCredits>0 LIMIT 1",
      ).get(playerId, row.characterId);
      this.#post(id, bonus ? "author" : "refund", bonus ? row.authorId : row.payerId, AUTHOR);
    }
    this.#sql("UPDATE designs SET status=? WHERE id=?").run(status, id);
    return receipt(this.#design(id));
  }

  async handle(userId, path, body = {}) {
    try {
      if (!userId || typeof userId !== "string" || userId.length > 128 || userId === "preset") {
        throw new StudioError(401, "Session required.");
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new StudioError(400, "Invalid request.");
      const name = this.#profile(userId);
      switch (path) {
        case "/state": return this.#state(userId, name);
        case "/profile": {
          const next = text(body.name, "Name", 32);
          this.#sql("UPDATE profiles SET name=? WHERE id=?").run(next, userId);
          return { name: next };
        }
        case "/create": return this.#create(userId, name, body);
        case "/sponsor":
        case "/withdraw": return this.#transaction(() => this.#sponsor(userId, body, path === "/sponsor"));
        case "/bind": return this.#bind(userId, body);
        case "/resolve": return this.#transaction(() => this.#resolve(userId, body));
        case "/ask": {
          const { result, job } = this.#transaction(() => this.#begin(userId, name, body));
          if (result) return result;
          let answer = null;
          try {
            answer = checkedResult(await this.#pool.infer(job), free);
          } catch {
            // Neither worker messages nor details of a private prompt belong in error responses.
          }
          return this.#transaction(() => this.#finish(job.jobId, answer));
        }
        default: throw new StudioError(404, "Unknown studio action.");
      }
    } catch (error) {
      if (error instanceof StudioError) throw error;
      throw new StudioError(500, "Studio storage unavailable. Please try again.");
    }
  }
}
