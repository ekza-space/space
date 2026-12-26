import { tr } from "../../../i18n";
import { Chess, type Move, type Square, type PieceSymbol } from "chess.js";
import type { Academy } from "../session";
import type { Library } from "./library";
import { moments, type Game } from "./stories";

type Position = { board: ReturnType<Chess["board"]>; fen: string; move?: Move; check?: Square };
export function positionOf(chess: Chess, move?: Move): Position {
  const board = chess.board();
  const check = chess.inCheck()
    ? board.flat().find((p) => p?.color === chess.turn() && p.type === "k")?.square
    : undefined;
  return { board, check, move, fen: chess.fen() };
}
// Chess Pocket stores SAN, not a series of independent diagrams. Reconstruct the
// positions once so scrubbing, castling, promotions and en passant agree.
export function positions(game: Game) {
  const chess = new Chess();
  const frames: Position[] = [];
  const append = (move?: Move) => frames.push(positionOf(chess, move));
  append();
  for (const san of game.moves.split(" ")) append(chess.move(san));
  return frames;
}

type State = {
  index: number;
  ply: number;
  mode: "puzzle" | "reply" | "solved" | "replay" | "guess" | "found";
  playing: boolean;
  blind: boolean;
  flipped: boolean;
  passed: number[];
  selected?: Square;
  options: Move[];
  promotion?: Square;
  hint: number;
  feedback: string;
};
const clear = { selected: undefined, options: [], hint: 0, feedback: "", promotion: undefined };
const replay = { ...clear, playing: false, blind: false, mode: "replay" as const };
export const pieceName: Record<PieceSymbol, string> = {
  k: tr("король"),
  q: tr("ферзь"),
  n: tr("конь"),
  p: tr("пешка"),
  b: tr("слон"),
  r: tr("ладья"),
};
export const moveText = (m?: Move) =>
  m ? m.before.split(" ")[5] + (m.color === "w" ? ". " : "… ") + m.san : tr("Начало партии");
export class Study {
  game = moments[0].game;
  frames = positions(this.game);
  library?: Library;
  get end() {
    return this.frames.length - 1;
  }
  private state: State = {
    ...clear,
    index: 0,
    ply: this.end - 3,
    mode: "puzzle",
    playing: false,
    blind: false,
    flipped: false,
    passed: [],
  };
  private listeners = new Set<() => void>();
  snapshot = () => this.state;
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((cb) => cb());
  }
  get story() {
    return moments[this.state.index];
  }
  get position() {
    return this.frames[this.state.ply];
  }
  get next() {
    return this.frames[this.state.ply + 1]?.move;
  }
  get turn() {
    return this.state.ply % 2 ? tr("чёрных") : tr("белых");
  }
  get instruction() {
    const { mode, ply, hint, feedback, selected, promotion } = this.state;
    if (promotion) return tr("Выберите фигуру для превращения.");
    if (feedback) return feedback;
    if (mode === "reply") return (tr("Верно!") + " ") + moveText(this.position.move) + tr(". Смотрите ответ соперника.");
    if (mode === "solved") return this.story.finish;
    if (mode === "found") return (tr("Верно! В партии сыграно") + " ") + moveText(this.position.move) + ".";
    if (mode === "replay")
      return moveText(this.position.move) + (ply === this.end ? "  ·  " + this.game.result : "");
    if (hint === 2) return (tr("Сыграйте") + " ") + moveText(this.next) + (" " + tr("по золотой дуге."));
    if (mode === "guess" && hint && selected)
      return (tr("Ищите ход с поля") + " ") + selected + tr(". Выберите одно из отмеченных полей.");
    if (mode === "puzzle" && hint) return this.story.clues[ply === this.end - 3 ? 0 : 1];
    if (selected)
      return (
        (tr("Выбрано поле") + " ") + selected + (tr(". Укажите, куда пойдёт") + " ") + pieceName[this.state.options[0].piece] + "."
      );
    if (mode === "guess") return tr("Найдите следующий ход из партии. Выберите фигуру, затем поле.");
    return ply === this.end - 3 ? this.story.question : this.story.reply;
  }
  choose = (index: number) => {
    const story = moments[index];
    const frames = positions(story.game);
    this.frames = frames;
    this.game = story.game;
    this.set({ ...replay, index, ply: this.end - 3, mode: "puzzle", flipped: !!((this.end - 3) % 2) });
  };
  // Only restore recorded positions. An interrupted automatic reply resumes
  // after the recorded opponent move, without replaying a timer on launch.
  restore(id: number, ply: number, replaying: boolean, completed: number[]) {
    const index = moments.findIndex((m) => m.game.id === id);
    if (index < 0) return;
    this.choose(index);
    this.set({ passed: moments.flatMap((m, i) => (completed.includes(m.game.id) ? [i] : [])) });
    if (!Number.isInteger(ply) || ply < 0 || ply > this.end) return;
    if (replaying) this.seek(ply);
    else if (ply === this.end) this.set({ mode: "solved", ply });
    else if (ply >= this.end - 2) this.set({ ply: this.end - 1 });
  }
  another = () => this.choose((this.state.index + 1) % moments.length);
  open = (game: Game) => {
    const frames = positions(game);
    this.frames = frames;
    this.game = game;
    this.set({ ...replay, index: -1, flipped: false, ply: 0 });
  };
  flip = () => this.set({ flipped: !this.state.flipped });
  see = () => this.set({ blind: !this.state.blind });
  seek = (ply: number) =>
    this.set({
      ...replay,
      blind: this.state.mode === "replay" && this.state.blind,
      ply: Math.max(0, Math.min(this.end, Math.round(ply))),
    });
  autoplay = () =>
    this.set({
      ...clear,
      mode: "replay",
      ply: this.state.ply === this.end ? 0 : this.state.ply,
      playing: !this.state.playing,
    });
  pause = () => {
    if (this.state.playing) this.set({ playing: false });
  };
  advance = () => {
    if (this.state.mode === "reply") this.set({ ...clear, ply: this.state.ply + 1, mode: "puzzle" });
    else if (this.state.playing)
      this.set({ ply: this.state.ply + 1, playing: this.state.ply + 1 < this.end });
  };
  guess = () => {
    if (this.next) this.set({ ...clear, mode: "guess", playing: false, blind: false });
  };
  clue = () => {
    const m = this.next;
    if (!m || !this.canPick) return;
    const hint = this.state.hint === 2 ? 0 : this.state.hint + 1;
    this.set({ ...clear, hint, ...(hint ? this.selection(m.from) : {}) });
  };
  get canPick() {
    return this.state.mode === "puzzle" || this.state.mode === "guess";
  }
  private selection(square: Square) {
    const options = new Chess(this.position.fen).moves({ square, verbose: true });
    return { options, selected: options.length ? square : undefined };
  }
  pick = (square: Square, promote?: PieceSymbol) => {
    if (!this.canPick || !this.next) return;
    const { selected, options, mode, ply, index, passed, hint } = this.state;
    if (selected === square) {
      this.set(hint ? { hint: 0, feedback: "" } : clear);
      return;
    }
    const matches = options.filter((m) => m.to === square);
    if (!matches.length) {
      const option = this.selection(square);
      if (option.selected) this.set({ ...clear, ...option });
      else
        this.set({
          feedback: selected
            ? tr("Сюда пойти нельзя. Выберите отмеченное поле.")
            : (tr("Выберите фигуру") + " ") + this.turn + tr(", у которой есть ход."),
        });
      return;
    }
    if (matches.length > 1 && !promote) {
      this.set({ promotion: square });
      return;
    }
    const played = matches.find((m) => m.promotion === promote);
    if (!played) return;
    const correct =
      played.from === this.next.from &&
      played.to === this.next.to &&
      played.promotion === this.next.promotion;
    if (!correct) {
      this.set({
        promotion: undefined,
        hint: Math.min(1, hint),
        feedback: played.san + (" " + tr("— допустимый ход. В партии сыграли иначе. Попробуйте ещё.")),
      });
      return;
    }
    if (mode === "guess") this.set({ ...clear, ply: ply + 1, mode: "found" });
    else if (ply + 1 === this.end)
      this.set({
        ...clear,
        ply: ply + 1,
        mode: "solved",
        passed: passed.includes(index) ? passed : [...passed, index],
      });
    else this.set({ ...clear, ply: ply + 1, mode: "reply" });
  };
}
export const study = (s: Academy) => s.chess ?? (s.chess = new Study());
