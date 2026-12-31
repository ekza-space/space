import { exchange } from "./social.mjs";

const week = 7 * 86400000;
const schema = `
  CREATE TABLE IF NOT EXISTS plaza(id INTEGER PRIMARY KEY CHECK(id=1), plan TEXT NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS daybook(
    id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, resident TEXT NOT NULL,
    persona INTEGER NOT NULL, activity TEXT NOT NULL, place TEXT NOT NULL,
    peer TEXT, peerPersona INTEGER, peerName TEXT, encounter TEXT
  ) STRICT;
  CREATE INDEX IF NOT EXISTS diary ON daybook(resident,persona,at DESC);
  CREATE INDEX IF NOT EXISTS last_encounter ON daybook(resident,persona,peer,peerPersona,at DESC);
  CREATE INDEX IF NOT EXISTS old_entries ON daybook(at);
`;

// Paths stay on the walkable left arc. The waiting guide uses the right
// side. Each resident has a lane, with shared stops for a conversation.
const lanes = [
  [
    [-2.72, 11.55],
    [-5.15, 9.23],
    [-2.25, 10.18],
    [-3.72, 9.6],
  ],
  [
    [-7.6, 8.35],
    [-9.65, 5.92],
    [-6.65, 8.4],
    [-8.75, 7.35],
  ],
  [
    [-11.2, 4.0],
    [-11.3, -0.5],
    [-10.85, 3.55],
    [-11.65, 1.42],
  ],
];
const front = [
  [-0.85, 10.25],
  [-3.48, 10.18],
];
const side = [
  [-6.9, 8.3],
  [-9.2, 6.12],
];
const places = ["forest", "stars", "stage", "plaza"];

function position(leg, now) {
  const t = Math.max(0, Math.min(1, (now - leg.start) / Math.max(1, leg.arrival - leg.start)));
  return leg.from.map((n, i) => n + t * (leg.to[i] - n));
}

function duty(person, round) {
  const { drive, curiosity, empathy, resolve } = person;
  const preferred = { learn: "explore", bond: "welcome", lead: "lead" }[drive];
  // Every third job follows the strongest secondary interest.
  if (round % 3 !== 2) return preferred;
  const options = [
    ["explore", curiosity],
    ["welcome", empathy],
    ["lead", resolve],
  ];
  return options.filter(([key]) => key !== preferred).sort((a, b) => b[1] - a[1])[0][0];
}

function planShift(cast, old, now, round) {
  // Meet soon after arrival. Thereafter alternate tasks and conversations,
  // letting every pair meet before a repeat. Idle rounds break up the patrol.
  const appointment = cast.length > 1 && round % 4 === 0;
  const pairs =
    cast.length === 3
      ? [
          [0, 1],
          [1, 2],
          [0, 2],
        ]
      : [[0, 1]];
  const pair = appointment ? pairs[(round / 4) % pairs.length] : [];
  const rendezvous = pair[1] === 2 ? side : front;
  const legs = cast.map(({ id, profile, revision }, i) => {
    const lane = lanes[i];
    const last = old?.legs.find((l) => l.id === id && l.revision === revision);
    const from = last ? position(last, now) : lane[0];
    const partner = pair.indexOf(i);
    const resting = round % 8 === 7;
    // Leave the middle lane clear when the outside pair comes together.
    const passing = pair[0] === 0 && pair[1] === 2 && i === 1;
    const activity = partner !== -1 ? "meet" : resting || passing ? "rest" : duty(profile, round);
    const to =
      partner !== -1
        ? rendezvous[partner]
        : passing
          ? [-8.8, 9.72]
          : resting
            ? lane[0]
            : lane[(round + 1) % lane.length];
    const start = now + 2600 + i * 320;
    const speed = 1.5 + profile.resolve / 300;
    const arrival = start + Math.ceil((1000 * Math.hypot(to[0] - from[0], to[1] - from[1])) / speed);
    // Rotate the starting point so the four-round meeting rhythm doesn't
    // permanently exclude one of the four destinations.
    const startPlace = Math.floor(round / 4) + i + Math.floor(profile.curiosity / 26);
    const place = appointment ? "plaza" : places[(startPlace + round) % places.length];
    return {
      id,
      revision,
      from,
      to,
      start,
      arrival,
      activity,
      place,
      ...(partner !== -1 && { look: rendezvous[1 - partner] }),
    };
  });
  const at = Math.max(...legs.map((l) => l.arrival)) + 1200;
  return {
    round,
    legs,
    pair,
    at,
    end: at + (appointment ? 12000 : round % 8 === 7 ? 5500 : 9300),
    done: false,
  };
}

function event(row) {
  const { id, at, activity, place } = row;
  const entry = { id, at, activity, place };
  if (!row.encounter) return entry;
  const { self, other, peerFirst } = JSON.parse(row.encounter);
  return {
    ...entry,
    peer: row.peerName,
    peerFirst,
    line: self.line,
    reply: other.line,
    trust: self.trust,
    tension: self.tension,
  };
}

// Single writer, driven by the host timer even with no connected clients.
// A persisted plan and its resulting actions advance in the same transaction.
// The private visitor transcript is intentionally never queried here.
export class HallLife {
  #db;
  #plan;
  #cast = [];
  #next = Infinity;

  constructor(db) {
    this.#db = db;
    db.exec(schema);
    const saved = db.prepare("SELECT plan FROM plaza").get();
    this.#plan = saved ? JSON.parse(saved.plan) : null;
  }

  prune(now) {
    this.#db.prepare("DELETE FROM daybook WHERE at<=?").run(now - week);
  }

  #last(a, b, at) {
    return this.#db
      .prepare(
        `SELECT encounter FROM daybook
      WHERE resident=? AND persona=? AND peer=? AND peerPersona=? AND at>?
      ORDER BY at DESC,id DESC LIMIT 1`
      )
      .get(a.id, a.persona, b.id, b.persona, at - week);
  }

  #finish(plan, cast) {
    const insert = this.#db
      .prepare(`INSERT INTO daybook(at,resident,persona,activity,place,peer,peerPersona,peerName,encounter)
      VALUES (?,?,?,?,?,?,?,?,?)`);
    const { at, pair, legs } = plan;
    if (pair.length) {
      const [i, j] = pair;
      const a = cast[i],
        b = cast[j];
      const last = this.#last(a, b, at);
      const prior = last && JSON.parse(last.encounter);
      const next = exchange(
        a.profile,
        b.profile,
        prior ? { count: prior.count, a: prior.self, b: prior.other } : undefined
      );
      for (const [index, actor, peer, self, other] of [
        [i, a, b, next.a, next.b],
        [j, b, a, next.b, next.a],
      ]) {
        const peerFirst = index === j;
        insert.run(
          at,
          actor.id,
          actor.persona,
          "meet",
          "plaza",
          peer.id,
          peer.persona,
          peer.profile.name,
          JSON.stringify({ self, other, count: next.count, peerFirst })
        );
        legs[index].line = self.line;
        legs[index].sayAt = at + (peerFirst ? 6000 : 0);
      }
    }
    legs.forEach(({ activity, place }, i) => {
      if (activity === "rest" || activity === "meet") return;
      insert.run(at, cast[i].id, cast[i].persona, activity, place, null, null, null, null);
    });
    plan.done = true;
  }

  advance(now, refresh = false) {
    if (!refresh && now < this.#next) return;
    const cast = this.#db
      .prepare("SELECT id,revision,slot,persona,profile,until FROM residents WHERE until>? ORDER BY slot")
      .all(now)
      .map((row) => ({ ...row, profile: JSON.parse(row.profile) }));
    const old = this.#plan;
    const changed =
      old?.legs.length !== cast.length ||
      cast.some((row, i) => row.id !== old.legs[i].id || row.revision !== old.legs[i].revision);
    let plan = old;
    if (!cast.length) {
      plan = null;
    } else if (changed || now < old.at - 30000 || now >= old.end) {
      // Never replay unattended time while the server was stopped. Timers
      // suspended during sleep must not fabricate a backlog of friendships.
      plan = planShift(cast, old, now, changed ? 0 : old.round + 1);
    }
    const finish = plan && !plan.done && now >= plan.at;
    if (plan !== old || finish) {
      this.#db.exec("BEGIN IMMEDIATE");
      try {
        if (finish) {
          plan = structuredClone(plan);
          this.#finish(plan, cast);
        }
        if (!plan) this.#db.exec("DELETE FROM plaza");
        else this.#db.prepare("INSERT OR REPLACE INTO plaza(id,plan) VALUES(1,?)").run(JSON.stringify(plan));
        this.#db.exec("COMMIT");
      } catch (error) {
        this.#db.exec("ROLLBACK");
        throw error;
      }
    }
    // A completed task unlocks a real, allowlisted destination. It remains
    // stable through the next walk and subsequent social encounters.
    for (const person of cast) {
      person.discovery = this.#db
        .prepare(
          "SELECT place FROM daybook WHERE resident=? AND persona=? AND peer IS NULL AND at>? ORDER BY at DESC,id DESC LIMIT 1"
        )
        .get(person.id, person.persona, now - week)?.place;
    }
    this.#cast = cast;
    this.#plan = plan;
    this.#next = plan ? Math.min(plan.done ? plan.end : plan.at, ...cast.map((row) => row.until)) : Infinity;
  }

  world(now) {
    this.advance(now);
    const plan = this.#plan;
    const actors = this.#cast.map(({ id, revision, slot, profile, discovery }, i) => {
      const { name, avatar, drive } = profile;
      const { from, to, start, arrival, activity, look, line, sayAt, place } = plan.legs[i];
      return {
        id,
        revision,
        slot,
        name,
        avatar,
        drive,
        discovery,
        life: {
          from,
          to,
          start,
          arrival,
          activity,
          place,
          look,
          end: plan.end,
          ...(line && { line, sayAt, sayUntil: sayAt + 5600 }),
          ...(plan.done &&
            !plan.pair.length &&
            i === plan.round % this.#cast.length &&
            activity !== "rest" && { line: "duty", sayAt: plan.at, sayUntil: plan.at + 5000 }),
        },
      };
    });
    return { now, actors };
  }

  news(id, now) {
    this.advance(now);
    const actor = this.#cast.find((person) => person.id === id);
    if (!actor) return;
    const peer = this.#db
      .prepare(
        `SELECT d.peerName FROM daybook d
      JOIN residents r ON r.id=d.peer AND r.persona=d.peerPersona
      WHERE d.resident=? AND d.persona=? AND d.at>? AND r.until>?
      ORDER BY d.at DESC LIMIT 1`
      )
      .get(id, actor.persona, now - week, now);
    // Mention a public display name only while that participant is still
    // in the hall. Never insert arbitrary profile text into another chat.
    const name = peer?.peerName;
    return {
      activity: this.#plan.legs.find((leg) => leg.id === id).activity,
      place: actor.discovery,
      peer: name && /^[\p{L}\p{M}\p{N} -]{1,24}$/u.test(name) ? name : undefined,
    };
  }

  diary(id, persona, now) {
    this.advance(now);
    const activity = this.#plan?.legs.find((leg) => leg.id === id)?.activity ?? null;
    const params = [id, persona, now - week];
    const totals = this.#db
      .prepare(
        `SELECT COUNT(*) AS n, COUNT(peer) AS encounters FROM daybook
      WHERE resident=? AND persona=? AND at>?`
      )
      .get(...params);
    const events = this.#db
      .prepare(
        `SELECT * FROM daybook WHERE resident=? AND persona=? AND at>?
      ORDER BY at DESC,id DESC LIMIT 25`
      )
      .all(...params)
      .map(event);
    const bonds = this.#db
      .prepare(
        `SELECT d.at,d.peerName,d.encounter FROM daybook d JOIN (
      SELECT MAX(id) id FROM daybook WHERE resident=? AND persona=? AND at>? AND peer IS NOT NULL GROUP BY peer
    ) latest ON d.id=latest.id ORDER BY d.at DESC LIMIT 12`
      )
      .all(...params)
      .map((row) => {
        const {
          count,
          self: { trust, tension },
        } = JSON.parse(row.encounter);
        return { name: row.peerName, at: row.at, count, trust, tension };
      });
    return { activity, events, bonds, encounters: totals.encounters, jobs: totals.n - totals.encounters };
  }
}
