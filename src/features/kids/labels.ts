import { tr } from "../../i18n";
import type { Activity, Door } from "./session";

export const title: Record<Door, string> = {
  letters: tr("Острова букв"),
  math: tr("Математика"),
  memory: tr("Найди пары"),
  patterns: tr("Узоры"),
  hall: tr("Hall"),
};
export const hint: Record<Activity, string> = {
  letters: tr("Буквы и слова на русском и английском"),
  math: tr("Счёт, сравнение, плюс и минус до 20"),
  memory: tr("Открой одинаковые картинки"),
  patterns: tr("Продолжи ряд фигур"),
};

export const paint: Record<Door, string> = {
  letters: "#f45545",
  math: "#078bb0",
  memory: "#934fcb",
  patterns: "#de791f",
  hall: "#217d69",
};
