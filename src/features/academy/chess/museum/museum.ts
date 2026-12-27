import { Chess } from "chess.js";
import type { Socket } from "socket.io-client";
import { locale, tr } from "../../../../i18n";
import type { Academy } from "../../session";
import { moments } from "../stories";
import { Study } from "../study";

export const exhibits = [...moments].sort((a, b) => a.game.day.localeCompare(b.game.day));
const introductions: Record<number, string> = {
  47538: tr("Париж, 1858. Морфи выводит фигуры с темпом. Следите за открытой линией d и тем, кто мешает ладье."),
  25263: tr(
    "Нью-Йорк, 1956. Фишер оставляет ферзя под боем. Посмотрите, как лёгкие фигуры постепенно отрезают королю пути отхода.",
  ),
  37523: tr(
    "Лондон, 1993. У Шорта есть укрытие за пешками. Присмотритесь, как Каспаров подводит к нему ферзя и коня.",
  ),
  63921: tr(
    "Франкфурт, 1999. Полгар вынуждает короля покинуть дом уже на седьмом ходу. Проследите его путь к центру.",
  ),
  12716: tr(
    "Буллет, 2021. Карлсен оставляет коня в самом сердце обороны. Посмотрите, какие поля у короля забирают свои же фигуры.",
  ),
};
const notes: Record<number, [number, string][]> = {
  47538: [
    [23, tr("Длинная рокировка сразу выводит ладью на d1. Теперь она давит на связанного коня d7.")],
    [13, tr("После 7. Qb3 белые нападают сразу на b7 и f7. На f7 уже смотрит слон с c4.")],
  ],
  25263: [
    [70, tr("С 35… Bc5+ начинается погоня. Сравните, сколько полей у белого короля после каждого шаха.")],
    [34, tr("После 17… Be6 чёрный ферзь на b6 остался под ударом слона c5. За взятием следует серия шахов.")],
  ],
  37523: [
    [54, tr("После 27… Qh3 ферзь стоит в двух шагах от короля. Ему ещё нужна поддержка коня.")],
    [32, tr("После 16… e5 центр оживает. Смотрите, как чёрные продвигают пешки по линиям f и g.")],
  ],
  63921: [
    [19, tr("Шах на c7 лишил чёрных рокировки. Полгар оставляет ладью на a8 и продолжает атаку в центре.")],
    [15, tr("Конь с b5 нацелился на c7. Оттуда он сможет дать шах и одновременно напасть на ладью a8.")],
  ],
  12716: [
    [27, tr("Конь на d5 готов прыгнуть на f6 с шахом. Следите за тем, как мало места остаётся у чёрного короля.")],
    [23, tr("Путь ферзя e1–h4 стал возможен после ухода пешки f2. Теперь к атаке может присоединиться слон.")],
  ],
};
export const endings = {
  whiteMate: tr("Мат · победа белых"),
  blackMate: tr("Мат · победа чёрных"),
  whiteLeft: tr("Белые вышли · победа чёрных"),
  blackLeft: tr("Чёрные вышли · победа белых"),
  draw: tr("Ничья"),
  whiteTime: tr("Время белых истекло · победили чёрные"),
  blackTime: tr("Время чёрных истекло · победили белые"),
  interrupted: tr("Партия прервана"),
};
export type Archived = {
  id: number;
  white: string;
  black: string;
  time: number;
  ply: number;
  result: keyof typeof endings;
  delta: number | null;
};
export type RecordGame = Archived & { moves: string };
type Leader = { name: string; rating: number; wins: number; draws: number; losses: number };
type Listing = { games: Archived[]; leaders: Leader[]; more: boolean; mine: boolean };
type Screen = { code: string; game: number; ply: number; members: string[]; playing: boolean; revision: number };
type Page = "gallery" | "archive" | "top" | "viewer";
type State = {
  page: Page;
  index: number;
  game?: number;
  record?: Archived;
  list?: Listing;
  screen?: Screen;
  online: boolean;
  error?: string;
  busy: boolean;
};
export const date = (g: Archived) => new Date(g.time * 1000).toLocaleDateString(locale);
export const score = (g: Archived) =>
  g.result === "interrupted"
    ? "*"
    : g.result === "draw"
      ? "½–½"
      : g.result === "whiteMate" || g.result === "blackLeft" || g.result === "blackTime"
        ? "1–0"
        : "0–1";

export function replay(record: RecordGame) {
  const chess = new Chess();
  const moves = record.moves.split(" ").map((uci) => chess.move(uci).san);
  if (moves.length !== record.ply) throw new Error("Incomplete chess record");
  return {
    id: record.id,
    w: record.white,
    b: record.black,
    day: date(record),
    event: "Ekza",
    round: String(record.id),
    result: score(record),
    moves: moves.join(" "),
  };
}

const failure: Record<string, string> = {
  full: tr("Все места заняты."),
  auth: tr("Войдите в Ekza, чтобы увидеть свои партии."),
  missing: tr("Партия или совместный показ уже недоступны."),
  rate: tr("Слишком часто. Подождите секунду."),
  host: tr("Сейчас показом управляет ведущий."),
};

export class Museum {
  readonly study = new Study();
  private state: State = { index: 0, page: "gallery", online: false, busy: false };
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
  private socket?: Socket;
  private pending?: number;
  private joining?: string;
  private creating = false;
  private before = 0;
  private send(req: object) {
    if (this.socket?.connected) this.socket.emit("museum", req);
  }
  get host() {
    return !!this.state.screen && this.state.screen.members[0] === this.socket?.id;
  }
  get story() {
    return exhibits[this.state.index];
  }
  get narration() {
    const ply = this.study.snapshot().ply;
    const left = this.study.end - ply;
    const note = notes[this.story.game.id].find(([start]) => start <= ply);
    return left === 0
      ? this.story.finish
      : left === 1
        ? this.story.reply
        : left === 2
          ? this.story.clues[1]
          : left === 3
            ? this.story.question
            : (note?.[1] ?? introductions[this.story.game.id]);
  }
  select = (index: number) => {
    this.set({ index: (index + exhibits.length) % exhibits.length });
  };
  private show = (index: number, ply = 0) => {
    const story = exhibits[index];
    this.study.open(story.game);
    this.study.seek(ply);
    this.set({ page: "viewer", game: -story.game.id, index, record: undefined, error: undefined, busy: false });
  };
  view = () => this.show(this.state.index);
  stopSharing = () => {
    if (this.state.screen || this.joining || this.creating) this.send({ kind: "exit" });
    this.creating = false;
    this.joining = undefined;
    this.set({ screen: undefined, busy: false });
  };
  page = (page: Exclude<Page, "viewer">) => {
    this.stopSharing();
    this.pending = undefined;
    this.study.pause();
    this.set({ page, error: undefined, game: undefined, record: undefined });
    if (page !== "gallery") this.list(false);
  };
  list = (mine: boolean, before = 0) => {
    this.before = before;
    this.set({ busy: true, error: undefined, ...(before ? {} : { list: undefined }) });
    this.send({ kind: "list", mine, before });
  };
  load = (game: number) => {
    this.pending = game;
    this.set({ busy: true, error: undefined });
    this.send({ kind: "record", game });
  };
  share = () => {
    this.creating = true;
    this.study.pause();
    this.set({ busy: true, error: undefined });
    this.send({ kind: "create", game: this.state.game, ply: this.study.snapshot().ply });
  };
  seek = (ply: number, playing = false) => {
    if (!this.state.screen) return this.study.seek(ply);
    if (this.host) this.send({ kind: "seek", code: this.state.screen.code, ply, playing });
  };
  play = () => {
    const ply = this.study.snapshot().ply;
    if (!this.state.screen) return this.study.autoplay();
    this.seek(ply === this.study.end ? 0 : ply, !this.state.screen.playing);
  };
  dismiss = () => this.set({ error: undefined });
  private fail = (reason: string) => {
    if (this.pending !== undefined && this.state.screen) this.stopSharing();
    this.pending = undefined;
    this.creating = false;
    this.joining = this.state.screen?.code;
    this.set({ busy: false, error: failure[reason] ?? tr("Архив временно недоступен.") });
  };
  private screen = (screen: Screen | null) => {
    // Leave is applied locally first. An already queued tick or membership
    // update must not reopen the board after the visitor returns to the hall.
    if (!screen) return;
    if (this.creating) {
      if (screen.game !== this.state.game || screen.members[0] !== this.socket?.id) return;
      this.creating = false;
    } else if (screen.code !== this.joining) return;
    if (this.state.screen?.code === screen.code && this.state.screen.revision >= screen.revision) return;
    this.joining = screen.code;
    this.set({ screen, busy: false, error: undefined });
    if (screen.game === this.state.game) this.study.seek(screen.ply);
    else if (screen.game > 0) {
      if (this.pending !== screen.game) this.load(screen.game);
    } else {
      const i = exhibits.findIndex((x) => -x.game.id === screen.game);
      if (i < 0) return this.fail("missing");
      this.show(i, screen.ply);
    }
  };
  private record = (game: RecordGame) => {
    if (this.pending !== game.id) return;
    try {
      this.study.open(replay(game));
      this.pending = undefined;
      this.study.seek(this.state.screen?.ply ?? 0);
      this.set({ page: "viewer", game: game.id, record: game, busy: false, error: undefined });
    } catch {
      this.fail("missing");
    }
  };
  bind(connect: () => Socket, hash: string) {
    const s = (this.socket = connect());
    const route = hash.split("=")[1];
    if (route === "archive" || route === "top") this.set({ page: route });
    else if (route?.startsWith("game-")) this.pending = Number(route.slice(5));
    else if (route?.length === 16) this.joining = route;
    const ready = () => {
      this.set({ online: true, error: undefined });
      if (this.joining) {
        this.set({ busy: true });
        this.send({ kind: "join", code: this.joining });
      } else if (this.pending) this.load(this.pending);
      else if (this.state.page === "archive" || this.state.page === "top") this.list(false);
    };
    const offline = () => {
      this.creating = false;
      this.set({ screen: undefined, online: false, busy: false, error: tr("Нет связи") });
    };
    s.on("connect", ready).on("disconnect", offline).on("connect_error", offline);
    s.on("museum error", this.fail).on("screen", this.screen).on("record", this.record);
    s.on("archive", (list: Listing) => {
      if (this.before && this.state.list) list = { ...list, games: [...this.state.list.games, ...list.games] };
      this.set({ list, busy: false });
    });
    if (s.connected) ready();
    else s.connect();
    return () => {
      this.study.pause();
      s.removeAllListeners();
      s.disconnect();
      this.pending = undefined;
      this.joining = undefined;
      this.creating = false;
      this.socket = undefined;
      this.set({
        index: this.state.index,
        page: "gallery",
        online: false,
        screen: undefined,
        list: undefined,
        game: undefined,
        record: undefined,
        busy: false,
        error: undefined,
      });
    };
  }
}
const sessions = new WeakMap<Academy, Museum>();
export function museum(s: Academy) {
  let m = sessions.get(s);
  if (!m) sessions.set(s, (m = new Museum()));
  return m;
}
