// Space stores games by verified release, never by a user-provided game ID alone.
// Only these two reviewed Letter Isles releases share the legacy card schema.
export const firstCourse = "3993aaf43eb6ed12f209126628ee8768d8f7ba51edad06edb0e650a7c2ca032e";
const oldCards = "07a7b5695f21d73ce5d926dfbf01ccd580eab6cc3cd3e78f4714fad87d266cfe";
const alphabets = { ru: "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ", en: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" };
type Alphabet = keyof typeof alphabets;
type Entry = { id: string; source: string; releaseId: string };
const pair = (entry: Entry) => entry.id === "letter-isles" && entry.source === "ekza-space/letter-isles";
const summaryKey = "ekza.kids.letters.v1";
const integer = (n: unknown, size: number): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= 0 && n < size;
const record = (data: unknown): Record<string, unknown> =>
  data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : {};

export function priorCards(entry: Entry, read: (id: string) => unknown) {
  if (!pair(entry) || entry.releaseId !== firstCourse) return null;
  const data = record(read(oldCards));
  if (data.version !== 1 || (data.lang !== "ru" && data.lang !== "en")) return null;
  function cards(lang: Alphabet) {
    const group = record(data[lang]);
    const chars = alphabets[lang];
    const filter = (value: unknown) =>
      typeof value === "string" ? [...chars].filter((ch) => value.includes(ch)).join("") : "";
    return {
      page: integer(group.page, chars.length) ? group.page : 0,
      book: filter(group.book),
      match: filter(group.match),
      listen: filter(group.listen),
    };
  }
  return { version: 1, lang: data.lang, sound: data.sound !== false, ru: cards("ru"), en: cards("en") };
}

export function projectLetters(snapshot: unknown) {
  const data = record(snapshot);
  if (data.version !== 1 || (data.lang !== "ru" && data.lang !== "en")) return;
  function course(lang: Alphabet) {
    const path = record(data[lang]).path;
    if (Array.isArray(path) && path.length === alphabets[lang].length && path.every((n) => integer(n, 5))) {
      return path as number[];
    }
  }
  const ru = course("ru"),
    en = course("en");
  if (!ru || !en) return;
  const group = record(data[data.lang]);
  const alphabet = alphabets[data.lang];
  const path = data.lang === "ru" ? ru : en;
  const active = integer(group.resume, alphabet.length) && path[group.resume] < 4 ? group.resume : null;
  return {
    alphabet: data.lang,
    ru: ru.filter((n) => n === 4).length,
    en: en.filter((n) => n === 4).length,
    active,
  };
}

// The island only needs a count and the current letter, never the frame's free text.
export function updateLetters(entry: Entry, snapshot: unknown) {
  if (!pair(entry)) return;
  const summary = projectLetters(snapshot);
  if (summary) {
    try {
      localStorage.setItem(summaryKey, JSON.stringify(summary));
    } catch {
      /* Optional. */
    }
  }
}

export function letterSummary() {
  try {
    const data = record(JSON.parse(localStorage.getItem(summaryKey) ?? "null"));
    if (data.alphabet !== "ru" && data.alphabet !== "en") return;
    const chars = alphabets[data.alphabet];
    if (!integer(data.ru, 34) || !integer(data.en, 27)) return;
    return {
      ru: data.ru,
      en: data.en,
      resume: integer(data.active, chars.length) ? chars[data.active] : "",
    };
  } catch {
    return;
  }
}
