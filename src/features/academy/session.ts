import { tr, locale } from "../../i18n";
import type { Study } from "./chess/study";
import type { Practice } from "./piano/practice";
import exercises from "./exercises.json";

export const lessons = [
  {
    title: tr("Производная"),
    formula: "f(x) = x²",
    rule: "f′(x) = 2x",
    min: -2,
    max: 2,
    start: 1,
    f: (x: number) => x * x,
    slope: (x: number) => 2 * x,
    talk: tr("Двигайте точку по параболе. Наклон золотой касательной в этой точке и есть производная."),
    notes:
      tr("Возьмём две точки на параболе. При смещении на h наклон секущей равен ((x + h)² − x²) / h = 2x + h. Когда h стремится к нулю, остаётся 2x. Попробуйте перейти через вершину и посмотрите, как наклон меняет знак."),
    options: [4, 7, 10],
    solution: tr("Производная суммы равна 2x + 3. При x = 2 получаем 4 + 3 = 7."),
  },
  {
    title: tr("Экстремумы"),
    formula: "f(x) = x³ − 3x",
    rule: "f′(x) = 3x² − 3",
    min: -2,
    max: 2,
    start: -1,
    f: (x: number) => x * x * x - 3 * x,
    slope: (x: number) => 3 * x * x - 3,
    talk: tr("Найдите две горизонтальные касательные. Где кривая переходит от роста к убыванию?"),
    notes:
      tr("В точках −1 и 1 производная равна нулю. Проведите точку слева направо. При смене знака производной с плюса на минус возникает локальный максимум, с минуса на плюс получается минимум. Одной горизонтальной касательной для вывода мало."),
    options: [1, 2, -1],
    solution: tr("Только в точке x = −1 знак производной меняется с плюса на минус. Высота вершины равна 2."),
  },
  {
    title: tr("Интеграл"),
    formula: "f(x) = 2x",
    rule: "F(x) = x²",
    min: 1,
    max: 4,
    start: 2,
    f: (x: number) => 2 * x,
    slope: () => 2,
    talk: tr("Меняйте правую границу. Площадь под прямой от 1 до b равна разности значений первообразной."),
    notes:
      tr("Функция 2x положительна на этом отрезке. Её интеграл от 1 до b равен площади трапеции. Первообразная x² даёт тот же результат по формуле Ньютона и Лейбница. Поставьте b = 1 и постепенно расширяйте область."),
    options: [6, 8, 9],
    solution: tr("Из значения первообразной на правой границе вычитаем значение на левой. Получаем 3² − 1² = 8."),
  },
].map((lesson, i) => ({ ...lesson, exercise: { ...exercises[i], text: tr(exercises[i].text), hint: tr(exercises[i].hint) } }));

export const fmt = (v: number) =>
  String(Math.round(v * 100) / 100)
    .replace(".", locale === "ru-RU" ? "," : ".")
    .replace("-", "−");
export function reading(index: number, x: number) {
  return index === 2 ? "S = " + fmt(x * x - 1) : "f′(" + fmt(x) + ") = " + fmt(lessons[index].slope(x));
}
export type Room = "museum" | "math" | "piano" | "chess" | "radar" | "duel";
export function academyRoom(room: string | undefined, hash: string): Room | null {
  if (room !== "1") return null;
  if (/^#museum(?:=(?:[a-zA-Z0-9]{16}|archive|top|game-[1-9]\d{0,14}))?$/.test(hash)) return "museum";
  if (hash === "#duel") return "duel";
  if (hash === "#radar") return "radar";
  return hash === "#academy"
    ? "math"
    : hash === "#piano"
      ? "piano"
      : hash === "#chess" || hash === "#club"
        ? "chess"
        : null;
}
type State = {
  chessName?: string;
  roster?: { id?: string; peers: import("../../world/types").RemoteClients; online: boolean };
  lesson: number;
  x: number;
  draw: number;
  quiz: boolean;
  answer: number | null;
  passed: number[];
  focus: boolean;
  volume: boolean;
  xr: boolean;
  caption: string;
  notice: string;
};
export class Academy {
  private state: State = {
    lesson: 0,
    x: 1,
    draw: 0,
    quiz: false,
    answer: null,
    passed: [],
    focus: false,
    volume: false,
    xr: false,
    caption: "",
    notice: "",
  };
  private listeners = new Set<() => void>();
  snapshot = () => this.state;
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  change = (patch: Partial<State>) => {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((cb) => cb());
  };
  chess?: Study;
  match?: import("./chess/match").Match;
  connectDuel?: () => import("socket.io-client").Socket;
  ChessLogin?: import("react").ComponentType;
  connectClub?: () => import("socket.io-client").Socket;
  nickname = "";
  piano?: Practice;
  cancelGuide?: () => void;
  enterVR?: () => Promise<void>;
  // The standalone club and native document have no Space route.
  toChess = () => this.go(this.connectClub && this.state.roster ? "#club" : "#chess");
  go: (hash: string) => void = () => {};
  select = (index: number) => {
    this.cancelGuide?.();
    this.change({
      lesson: index,
      x: lessons[index].start,
      draw: this.state.draw + 1,
      quiz: false,
      answer: null,
    });
  };
  move = (value: number) => {
    this.cancelGuide?.();
    const l = lessons[this.state.lesson];
    this.change({ x: Math.max(l.min, Math.min(l.max, Math.round(value * 10) / 10)) });
  };
  answer = (value: number) => {
    const { lesson, passed } = this.state;
    const correct = lessons[lesson].exercise.answer === value;
    this.change({
      answer: value,
      passed: correct && !passed.includes(lesson) ? [...passed, lesson] : passed,
    });
  };
}
