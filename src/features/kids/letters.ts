// The two pre-cloud builds used hashes as local storage keys. Do not iterate
// over other apps' slots or send unrecognized fields on a guest import.
const firstCourse = "3993aaf43eb6ed12f209126628ee8768d8f7ba51edad06edb0e650a7c2ca032e";
const oldCards = "07a7b5695f21d73ce5d926dfbf01ccd580eab6cc3cd3e78f4714fad87d266cfe";
const alphabets = { ru: "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ", en: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" };
type Alphabet = keyof typeof alphabets;
const integer = (n: unknown, size: number): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= 0 && n < size;
const record = (data: unknown): Record<string, unknown> =>
  data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : {};

export function legacyLetters(read: (key: string) => unknown, previous?: Record<string, unknown>) {
  for (const hash of [firstCourse, oldCards]) {
    const data = record(read("ekza.portal.v1:" + hash));
    if (data.version !== 1 || (data.lang !== "ru" && data.lang !== "en")) continue;
    // A client from before the cloud rollout may also have opened the new
    // release as an ordinary iframe. Keep earned stars and the furthest step.
    const recent =
      previous?.version === 1 && (previous.lang === "en" || previous.lang === "ru") ? previous : null;
    const active =
      recent &&
      (["ru", "en"] as const).some((lang) => {
        const current = record(recent[lang]);
        return (
          [
            current.book,
            current.match,
            current.listen,
            current.resume,
            current.matchRound,
            current.listenRound,
          ].some((v) => v === 0 || !!v) ||
          (Array.isArray(current.path) && current.path.some((n) => integer(n, 5) && n > 0))
        );
      });
    function cards(lang: Alphabet) {
      const group = record(data[lang]);
      const current = record(recent?.[lang]);
      const chars = alphabets[lang];
      const stars = (key: string) =>
        [...chars]
          .filter((ch) =>
            [group[key], current[key]].some((value) => typeof value === "string" && value.includes(ch))
          )
          .join("");
      const page = active ? current.page : group.page;
      const step = (values: unknown, i: number): number =>
        Array.isArray(values) && integer(values[i], 5) ? values[i] : 0;
      const path = Array.from(chars, (_, i) =>
        Math.max(hash === firstCourse ? step(group.path, i) : 0, step(current.path, i))
      );
      const resume =
        [current.resume, hash === firstCourse ? group.resume : null].find((n) => integer(n, chars.length) && path[n] < 4) ?? null;
      return {
        page: integer(page, chars.length) ? page : 0,
        book: stars("book"),
        match: stars("match"),
        listen: stars("listen"),
        path,
        resume,
        ...((current.matchRound && { matchRound: current.matchRound }) || {}),
        ...((current.listenRound && { listenRound: current.listenRound }) || {}),
      };
    }
    const selected = active && recent ? recent : data;
    return {
      version: 1,
      lang: selected.lang,
      sound: selected.sound !== false,
      ru: cards("ru"),
      en: cards("en"),
    };
  }
  return previous ?? null;
}

// A small read-only projection preserves the two alphabet counters. Never
// display arbitrary text or use a guest's counts on another player's account.
export function letterSummary(snapshot: unknown) {
  const data = record(snapshot);
  if (data.version !== 1 || (data.lang !== "ru" && data.lang !== "en")) return;
  function course(lang: Alphabet) {
    const path = record(data[lang]).path;
    if (Array.isArray(path) && path.length === alphabets[lang].length && path.every((n) => integer(n, 5)))
      return path as number[];
  }
  const ru = course("ru"),
    en = course("en");
  if (!ru || !en) return;
  const { resume } = record(data[data.lang]);
  const chars = alphabets[data.lang];
  const path = data.lang === "ru" ? ru : en;
  return {
    ru: ru.filter((n) => n === 4).length,
    en: en.filter((n) => n === 4).length,
    resume: integer(resume, chars.length) && path[resume] < 4 ? chars[resume] : "",
  };
}
