import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { retention } from "./guide.mjs";

// Read locally without stopping the pilot. Only an explicit export includes
// public messages. Never include a profile, socket, ticket or visit identifier.
const root = process.env.EKZA_STUDIO_DATA || join(homedir(), ".ekza", "character-studio");
const db = new DatabaseSync(join(root, "hall.sqlite"), { readOnly: true });
const cutoff = Date.now() - retention;
try {
  if (process.argv.includes("--compute")) {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='guide_outbox'").get()) {
      console.log("No Compute pilot history");
    } else {
      console.table(
        db
          .prepare(
            `
        SELECT date(o.created/1000,'unixepoch') as dayUTC, o.operator,
          count(DISTINCT o.owner) as browsers, count(*) as committed,
          sum(o.sent=1) as published, sum(o.ack=1 AND o.sent=1) as acknowledged,
          sum(t.inputTokens) as inputTokens, sum(t.outputTokens) as outputTokens,
          sum(o.stage<1 OR (o.sent=1 AND o.stage<2) OR (o.ack=1 AND o.stage<3)) as pending
        FROM guide_outbox o JOIN turns t ON t.messageId=o.turn_id
        WHERE o.created>? AND o.decision='committed'
        GROUP BY dayUTC,o.operator ORDER BY dayUTC DESC,o.operator`
          )
          .all(cutoff)
      );
    }
  } else if (process.argv.includes("--jsonl")) {
    for (const row of db
      .prepare(
        `
      SELECT at, lang, question, answer, topic, action, model, inputTokens, outputTokens, latencyMs
      FROM turns WHERE at > ? ORDER BY id
    `
      )
      .iterate(cutoff))
      console.log(JSON.stringify(row));
  } else {
    console.table(
      db
        .prepare(
          `
      SELECT topic, lang, count(*) AS turns, count(DISTINCT owner) AS browsers,
        count(model) AS generations, sum(inputTokens) AS inputTokens,
        sum(outputTokens) AS outputTokens, round(avg(latencyMs)) AS avgMs
      FROM turns WHERE at > ? GROUP BY topic, lang ORDER BY turns DESC, topic
    `
        )
        .all(cutoff)
    );
  }
} finally {
  db.close();
}
