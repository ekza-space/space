/// <reference path="./sql-inline.d.ts" />
// Query the same stable game_id and SAN fields as Chess Pocket. Never open
// arbitrary database content: both the repository file and SQLite export are pinned.
import init from "sql.js/dist/sql-wasm-inline.js";
import type { Game } from "./stories";
const snapshot = "694186432032dc2184f58881889944d8c70fc471";
const url = "https://raw.githubusercontent.com/wotori/chess-pocket/" + snapshot + "/data/archive.sqlite.gz";
const gzip = "990deaf51166511576fb7d8f4599a0fea6bdc581080725fbfaa20531aa46f0b6";
const sqlite = "0a7b5f6cda9e93f1b9ced26ee5d6f1e3584cee31bf4977e59ff1e3f884fbaea8";

export type Library = Awaited<ReturnType<typeof loadLibrary>>;
export async function loadLibrary(file?: File) {
  const source =
    file ??
    (await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(30000),
    }));
  if (source instanceof Response && !source.ok) throw Error("offline");
  if (file && file.size !== 13264350 && file.size !== 36802560) throw Error("version");
  const buffer = await source.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
  const hex = Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("");
  if (hex !== gzip && hex !== sqlite) throw Error("version");
  const bytes =
    hex === gzip
      ? await new Response(
          new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip")),
        ).arrayBuffer()
      : buffer;
  const SQL = await init();
  const db = new SQL.Database(new Uint8Array(bytes));
  // Keep the 79k rows in SQLite. Only the displayed matches cross the JS boundary.
  return {
    close: () => db.close(),
    search(query: string, offset: number) {
      const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0, 6);
      const where = terms
        .map(() => "instr(lower(w||' '||b||' '||event||' '||day),?)>0 OR game_id=?")
        .join(") AND (");
      const rows = db.exec(
        "SELECT game_id,day,w,b,event FROM games" +
          (where ? " WHERE (" + where + ")" : "") +
          " ORDER BY day DESC,game_id LIMIT 21 OFFSET ?",
        [...terms.flatMap((t) => [t, t]), offset],
      )[0];
      return (rows?.values ?? []).map(([id, day, w, b, event]) => ({
        id: Number(id),
        day: String(day),
        w: String(w),
        b: String(b),
        event: String(event),
      }));
    },
    game(id: number): Game {
      const [d, w, b, r, e, n, m] = db
        .exec("SELECT day,w,b,result,event,round,moves FROM games WHERE game_id=?", [id])[0]
        .values[0].map(String);
      return { id, day: d, w, b, result: r, event: e, round: n, moves: m };
    },
  };
}
