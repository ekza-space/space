import { tr, locale } from "../../i18n";
import type { Study } from "./chess/study";
import type { Practice } from "./piano/practice";
import { course } from "./course";
import type { StudyBoard } from "../../world/types";
import exercises from "./exercises.json";

const calculus = [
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
    notes: tr(
      "Возьмём две точки на параболе. При смещении на h наклон секущей равен ((x + h)² − x²) / h = 2x + h. Когда h стремится к нулю, остаётся 2x. Попробуйте перейти через вершину и посмотрите, как наклон меняет знак.",
    ),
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
    notes: tr(
      "В точках −1 и 1 производная равна нулю. Проведите точку слева направо. При смене знака производной с плюса на минус возникает локальный максимум, с минуса на плюс получается минимум. Одной горизонтальной касательной для вывода мало.",
    ),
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
    notes: tr(
      "Функция 2x положительна на этом отрезке. Её интеграл от 1 до b равен площади трапеции. Первообразная x² даёт тот же результат по формуле Ньютона и Лейбница. Поставьте b = 1 и постепенно расширяйте область.",
    ),
    options: [6, 8, 9],
    solution: tr("Из значения первообразной на правой границе вычитаем значение на левой. Получаем 3² − 1² = 8."),
  },
].map((lesson, i) => ({
  ...lesson,
  module: 25 + i,
  step: 0.1,
  exercise: { ...exercises[i], text: tr(exercises[i].text), hint: tr(exercises[i].hint) },
}));

// Keep the familiar calculus starting point. Navigation and sharing use
// curriculum numbers so reordering the local array cannot change a link.
export const lessons = [
  ...calculus,
  ...course.map((item) => ({
    ...item,
    slope: (x: number) => (item.f(x + 0.001) - item.f(x - 0.001)) / 0.002,
  })),
];
export const syllabus = lessons.map((_, i) => i).sort((a, b) => lessons[a].module - lessons[b].module);
export const byModule = (id: number) => lessons.findIndex((l) => l.module === id);
export function nextLesson(i: number) {
  const module = lessons[i].module;
  return byModule(module === 28 ? 1 : module + 1);
}
function coordinate(i: number, x: number) {
  const l = lessons[i];
  return Math.max(l.min, Math.min(l.max, Number((Math.round(x / l.step) * l.step).toFixed(1))));
}
const progressKey = "ekza.math.completed.v1";
function completed() {
  try {
    const data = JSON.parse(localStorage.getItem(progressKey) ?? "[]");
    return syllabus.filter((i) => Array.isArray(data) && data.includes(lessons[i].module));
  } catch {
    return [];
  }
}
export const boardFor = ({
  lesson,
  x,
  quiz,
  volume,
}: Pick<State, "lesson" | "x" | "quiz" | "volume">): StudyBoard => ({
  module: lessons[lesson].module,
  x10: Math.round(x * 10),
  quiz,
  volume,
});

export const fmt = (v: number) =>
  String(Math.round(v * 100) / 100)
    .replace(".", locale === "ru-RU" ? "," : ".")
    .replace("-", "−");
export function reading(index: number, x: number) {
  if (index >= calculus.length) return "y = " + fmt(lessons[index].f(x));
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
  listening?:string;
  sharingPiano?:boolean;
  mutedPiano?:boolean;
  chessName?: string;
  roster?: { id?: string; peers: import("../../world/types").RemoteClients; online: boolean };
  lesson: number;
  x: number;
  draw: number;
  quiz: boolean;
  answer: number | null;
  passed: number[];
  focus: boolean;
  pianoRoom: "conservatory" | "orbit";
  volume: boolean;
  xr: boolean;
  caption: string;
  notice: string;
};
const interiorKey = "ekza.piano.interior.v1";
function savedInterior(): State["pianoRoom"] {
  try {
    if (localStorage.getItem(interiorKey) === "orbit") return "orbit";
  } catch { /* Storage is optional in embedded browsers. */ }
  return "conservatory";
}

export class Academy {
  private state: State = {
    lesson: 0,
    x: 1,
    draw: 0,
    quiz: false,
    answer: null,
    passed: completed(),
    focus: false,
    pianoRoom: savedInterior(),
    volume: false,
    xr: false,
    caption: "",
    notice: "",
  };
  setPianoRoom(pianoRoom: State["pianoRoom"]) {
    this.change({ pianoRoom });
    try {
      localStorage.setItem(interiorKey, pianoRoom);
    } catch { /* Retain the choice for this session. */ }
  }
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
  academySocket?: import("../../realtime/protocol").RealtimeSocket;
  chess?: Study;
  match?: import("./chess/match").Match;
  partyKey?: string;
  connectDuel?: () => import("socket.io-client").Socket;
  ChessLogin?: import("react").ComponentType;
  connectClub?: () => import("socket.io-client").Socket;
  nickname = "";
  piano?: Practice;
  gallery?:import("./piano/gallery").Gallery;
  cancelGuide?: () => void;
  enterVR?: () => Promise<void>;
  // The standalone club and native document have no Space route.
  toChess = () => this.go(this.connectClub && this.state.roster ? "#club" : "#chess");
  go: (hash: string) => void = () => {};
  // Copy only the visible board, once. Never copy a peer's answers or subscribe to their controls.
  copyBoard = (board: StudyBoard) => {
    const lesson = byModule(board.module);
    if (
      lesson < 0 ||
      !Number.isInteger(board.x10) ||
      typeof board.volume !== "boolean" ||
      typeof board.quiz !== "boolean"
    )
      return false;
    this.cancelGuide?.();
    this.change({
      lesson,
      x: coordinate(lesson, board.x10 / 10),
      quiz: board.quiz,
      volume: board.volume,
      answer: null,
      draw: this.state.draw + 1,
    });
    return true;
  };
  select = (index: number) => {
    if (!lessons[index]) return;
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
    this.change({ x: coordinate(this.state.lesson, value) });
  };
  answer = (value: number) => {
    const { lesson, passed } = this.state;
    const correct = lessons[lesson].exercise.answer === value;
    const next = correct && !passed.includes(lesson) ? [...passed, lesson] : passed;
    if (next !== passed) {
      try {
        localStorage.setItem(progressKey, JSON.stringify(next.map((i) => lessons[i].module)));
      } catch {
        /* Optional device progress. */
      }
    }
    this.change({ answer: value, passed: next });
  };
}
