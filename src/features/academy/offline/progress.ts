import { Academy, lessons } from "../session";
import { moments } from "../chess/stories";
import { study } from "../chess/study";
import { practice, pieces } from "../piano/practice";

const key = "ekza.local-worlds.v1";
export function localWorlds(storage: Pick<Storage, "getItem" | "setItem"> | undefined) {
  const session = new Academy(),
    chess = study(session),
    piano = practice(session);
  try {
    const data = JSON.parse(storage?.getItem(key) || "{}");
    const { lesson, passed, piece, hand, bar, tempo, game, ply, replay, solved } = data;
    if (Number.isInteger(lesson) && lessons[lesson]) session.select(lesson);
    if (Array.isArray(passed))
      session.change({ passed: lessons.flatMap((_, i) => (passed.includes(i) ? [i] : [])) });
    if (Number.isInteger(piece) && pieces[piece]) {
      piano.choose(piece, hand === "left" || hand === "right" ? hand : "both");
      if (Number.isInteger(bar)) piano.jump(bar);
      if ([0.4, 0.6, 0.8, 1].includes(tempo)) piano.tempo(tempo);
    }
    chess.restore(game, ply, replay === true, Array.isArray(solved) ? solved : []);
  } catch {
    /* Storage can be disabled or carry an older version. */
  }
  let last = "";
  const save = () => {
    const { lesson, passed } = session.snapshot();
    const { piece, tempo, hand } = piano.snapshot();
    const { ply, mode, passed: completed } = chess.snapshot();
    const raw = JSON.stringify({
      lesson,
      passed,
      piece,
      tempo,
      hand,
      bar: piano.bar,
      game: chess.game.id,
      ply,
      replay: ["replay", "guess", "found"].includes(mode),
      solved: completed.map((i) => moments[i].game.id),
    });
    if (raw === last) return;
    try {
      storage?.setItem(key, raw);
      last = raw;
    } catch {
      /* Continue in memory. */
    }
  };
  session.subscribe(save);
  chess.subscribe(save);
  piano.subscribe(save);
  return session;
}
