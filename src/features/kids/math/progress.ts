import { language } from "../../../i18n";
import { lessons, recommended, steps, type Progress, type Lesson } from "./course";

export const words = {
  ru: { count: "Счёт", compare: "Сравнение", add: "Сложение", subtract: "Вычитание", upTo: "до" },
  en: { count: "Counting", compare: "Comparing", add: "Addition", subtract: "Subtraction", upTo: "to" },
  zh: { count: "数一数", compare: "比大小", add: "加法", subtract: "减法", upTo: "以内" },
}[language];

export function lessonName({ topic, limit }: Lesson) {
  return language === "zh" ? limit + words.upTo + words[topic] : [words[topic], words.upTo, limit].join(" ");
}

const key = "ekza.kids.math.v1";
export function restore(raw: unknown): Progress {
  const clean: Progress = { mastered: [], rounds: {} };
  if (!raw || typeof raw !== "object") return clean;
  const { mastered, rounds } = raw as Partial<Progress>;
  if (Array.isArray(mastered))
    clean.mastered = lessons.map((l) => l.id).filter((id) => mastered.includes(id));
  if (rounds && typeof rounds === "object") {
    for (const [id, r] of Object.entries(rounds)) {
      if (!lessons.some((l) => l.id === id) || !r) continue;
      const { seed, step } = r;
      if (
        Number.isInteger(seed) &&
        seed >= 0 &&
        seed <= 0xffffffff &&
        Number.isInteger(step) &&
        step >= 0 &&
        step < steps
      )
        clean.rounds[id] = { seed, step };
    }
  }
  return clean;
}
export function readProgress(): Progress {
  try {
    return restore(JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    return restore(null);
  }
}
export function saveProgress(value: Progress) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Keep the course playable with storage disabled. */
  }
}
export function mathSummary() {
  const p = readProgress();
  const next = recommended(p);
  const completed = p.mastered.length;
  const active = !!p.rounds[next.id];
  return {
    completed,
    total: lessons.length,
    active,
    resume: active || completed < lessons.length ? lessonName(next) : "",
  };
}
