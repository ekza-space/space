import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { tr, locale } from "../../i18n";
import { LanguagePicker } from "../../i18n/LanguagePicker";
import { PlayerNameLink } from "../profile/PlayerLinks";
import { useWorldChat } from "../chat/useWorldChat";
import { REALTIME_EVENTS } from "../../realtime/protocol";
import { Icon } from "./Icon";
import { embedded } from "./embedded";
import { lessons, syllabus, byModule, boardFor, fmt, type Academy } from "./session";
import { startGuide } from "./guide";
import "./study.css";

export type Panel = "list" | "notes" | "people" | "chat" | null;
const sections = [
  [1, 5, tr("Числа и дроби")],
  [6, 10, tr("Уравнения и выражения")],
  [11, 17, tr("Функции и неравенства")],
  [18, 20, tr("Степени и тригонометрия")],
  [21, 24, tr("Статистика и рост")],
  [25, 28, tr("Анализ и приложения")],
] as const;
const pad = (n: number) => String(n).padStart(2, "0");
const empty = {};
const privacyKey = "ekza.math.hideBoard.v1";
function isSharing() {
  try {
    return localStorage.getItem(privacyKey) !== "yes";
  } catch {
    return true;
  }
}

function Topics({ s, close }: { s: Academy; close: () => void }) {
  const { lesson, passed } = s.snapshot();
  const [query, search] = useState("");
  const clean = (v: string) =>
    v.toLowerCase().replace(/\s/g, "").replace(/−/g, "-").replace(/²/g, "2").replace(/³/g, "3").replace(/\^/g, "");
  const filter = clean(query);
  const matches = syllabus.filter((i) => {
    const l = lessons[i];
    return clean([l.title, l.formula, l.rule, pad(l.module), l.talk].join(" ")).includes(filter);
  });
  return (
    <>
      <div className="sm-progress">
        <span>{tr("Решено на устройстве")}</span>
        <b>
          {passed.length} / {lessons.length}
        </b>
      </div>
      <progress max={lessons.length} value={passed.length} />
      <input
        type="search"
        value={query}
        onChange={(e) => search(e.target.value)}
        aria-label={tr("Найти тему или формулу")}
        placeholder={tr("Найти тему или формулу")}
      />
      <div className="sm-list">
        {!matches.length && <p>{tr("Тем не найдено")}</p>}
        {sections.map(([first, last, title]) => {
          const ids = matches.filter((i) => lessons[i].module >= first && lessons[i].module <= last);
          if (!ids.length) return null;
          return (
            <section key={first}>
              <h3>{title}</h3>
              {ids.map((i) => {
                const l = lessons[i];
                return (
                  <button
                    key={i}
                    className="sm-topic"
                    aria-pressed={i === lesson}
                    onClick={() => {
                      if (lesson !== i) s.select(i);
                      close();
                    }}
                  >
                    <span>{pad(l.module)}</span>
                    <div>
                      <strong>{l.title}</strong>
                      <small>{l.formula}</small>
                    </div>
                    <Icon id={passed.includes(i) ? "check" : i === lesson ? "math" : "next"} />
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>
    </>
  );
}

type Props = { s: Academy; panel: Panel; set: (p: Panel) => void };
export default function StudyHall({ s, panel, set }: Props) {
  const state = useSyncExternalStore(s.subscribe, s.snapshot);
  const { lesson, roster, x, volume, quiz } = state;
  const current = lessons[lesson];
  const [share, sharing] = useState(isSharing);
  const [link, setLink] = useState("");
  const [copied, mark] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    log = useRef<HTMLDivElement>(null);
  const socket = s.academySocket;
  const online = !!(roster?.online && socket?.connected);
  const peers = roster?.peers ?? empty;
  const others = Object.entries(roster?.peers ?? {}).filter(([id]) => id !== roster?.id);
  const chat = useWorldChat({
    socketClient: socket ?? null,
    clients: peers,
    charName: s.nickname,
    roomId: "1/academy/math",
    enabled: online,
  });
  const latest = chat.chatLog[chat.chatLog.length - 1]?.messageKey;
  const [read, seen] = useState(latest);
  const close = () => set(null);
  useEffect(() => {
    if (!online || !socket || !share) return;
    // Publish settled snapshots, never a stream of cursor movements or answers.
    const send = () =>
      socket.connected && socket.emit(REALTIME_EVENTS.mathStudy, { study: boardFor(s.snapshot()) });
    const id = setTimeout(send, 300);
    return () => clearTimeout(id);
  }, [online, socket, roster?.id, share, lesson, x, volume, quiz, s]);
  useEffect(
    () => () => {
      if (share && online && socket?.connected) socket.emit(REALTIME_EVENTS.mathStudy, { study: null });
    },
    [online, socket, share],
  );
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el || !panel) return;
    el.showModal();
    return () => el.close();
  }, [panel]);
  useEffect(() => {
    if (panel === "chat") {
      seen(latest);
      if (log.current) log.current.scrollTop = log.current.scrollHeight;
    }
  }, [panel, latest]);
  const count = online ? others.length + 1 : 0;
  const name =
    panel === "list"
      ? tr("Темы курса")
      : panel === "chat"
        ? tr("Чат зала")
        : panel === "people"
          ? tr("Кто в зале")
          : current.title;
  return (
    <>
      {roster && (
        <nav className="sm-nav ac-glass" aria-label={tr("Лекторий")}>
          <button onClick={() => set("list")}>
            <Icon id="book" />
            {tr("Темы")}
            <b>{lessons.length}</b>
          </button>
          <button
            data-online={online}
            onClick={() => set("people")}
            aria-label={online ? tr("Сейчас в зале · {0}", count) : tr("Нет связи")}
          >
            <i />
            <span>{online ? tr("В аудитории") : tr("Нет связи")}</span>
            {online ? count : "–"}
          </button>
          <button onClick={() => set("chat")} aria-label={tr("Чат зала")} data-unread={latest !== read}>
            <Icon id="chat" />
            <span>{tr("Чат")}</span>
          </button>
        </nav>
      )}
      {panel && (
        <dialog
          className="sm-dialog"
          ref={dialog}
          onCancel={close}
          aria-label={name}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <section className="sm-card">
            <header>
              <div>
                <small>
                  SIMPLE MATH　/　{panel === "notes" ? tr("Модуль {0}", current.module) : tr("Лекторий")}
                </small>
                <h2>{name}</h2>
              </div>
              {panel === "list" && <LanguagePicker />}
              <button className="sm-x" aria-label={tr("Закрыть")} onClick={close}>
                <Icon id="close" />
              </button>
            </header>
            {panel === "list" ? (
              <Topics s={s} close={close} />
            ) : panel === "notes" ? (
              <div className="sm-notes">
                <div className="sm-formula">
                  {current.formula}
                  <em>{current.rule}</em>
                </div>
                <p>{current.notes}</p>
                <button
                  className="sm-main"
                  onClick={() => {
                    close();
                    s.cancelGuide?.();
                    s.change({ quiz: false, answer: null });
                    startGuide(s);
                  }}
                >
                  <Icon id="play" />
                  {tr("Разобрать пример")}
                </button>
                <button
                  onClick={() => {
                    close();
                    s.cancelGuide?.();
                    s.change({ quiz: true, answer: null });
                  }}
                >
                  {tr("Открыть задачу")}
                  <Icon id="next" />
                </button>
                {!embedded && (
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href={
                      "https://math.wotori.io/learning/algebra-5-11/module-" +
                      current.module +
                      "/" +
                      current.exercise.lesson
                    }
                  >
                    {tr("Полный урок в «Счётно» · нужен вход ↗")}
                  </a>
                )}
              </div>
            ) : panel === "people" ? (
              <div className="sm-people">
                <div className="sm-progress">
                  <span>{online ? tr("Сейчас в зале · {0}", count) : tr("Нет связи")}</span>
                  <button onClick={() => set("chat")}>
                    <Icon id="chat" />
                    {tr("Чат")}
                  </button>
                </div>
                <div className="sm-person">
                  <bdi>
                    {s.nickname} · {tr("Вы здесь")}
                  </bdi>
                  <small>{share ? current.title : tr("Ваша доска скрыта")}</small>
                </div>
                <label className="sm-privacy">
                  <input
                    type="checkbox"
                    checked={share}
                    onChange={(e) => {
                      const on = e.target.checked;
                      sharing(on);
                      try {
                        localStorage.setItem(privacyKey, on ? "no" : "yes");
                      } catch {
                        /* session only */
                      }
                    }}
                  />
                  {tr("Показывать мою доску в зале")}
                </label>
                <p>{tr("Видны тема, график и режим занятия. Ответы видите только вы.")}</p>
                {online && (
                  <p>
                    {others.length
                      ? tr("Можно взять копию доски. Дальнейшие изменения у каждого свои.")
                      : tr("В зале сейчас никого кроме вас. Пригласите друзей по ссылке.")}
                  </p>
                )}
                {online &&
                  others.map(([id, peer]) => {
                    const board = peer.study;
                    const item = board && lessons[byModule(board.module)];
                    return (
                      <div key={id} className="sm-person">
                        <PlayerNameLink id={id} name={peer.nickname || tr("Гость")} />
                        {item && board ? (
                          <>
                            <small>
                              {pad(item.module)} · {item.title} ·{" "}
                              {board.quiz
                                ? tr("Задача")
                                : (item.module === 27 ? "b" : "x") + " = " + fmt(board.x10 / 10)}
                              {board.volume ? " · 3D" : ""}
                            </small>
                            <button
                              onClick={() => {
                                if (s.copyBoard(board)) {
                                  close();
                                  s.change({ notice: tr("Доска скопирована. Дальше вы учитесь в своём темпе.") });
                                }
                              }}
                            >
                              {tr("Повторить на своей доске")}
                              <Icon id="next" />
                            </button>
                          </>
                        ) : (
                          <small>{tr("В аудитории")}</small>
                        )}
                      </div>
                    );
                  })}
                <button
                  className="sm-main"
                  onClick={async () => {
                    const url = location.origin + location.pathname + "#academy";
                    try {
                      await navigator.clipboard.writeText(url);
                      mark(true);
                    } catch {
                      setLink(url);
                    }
                  }}
                >
                  {copied ? tr("Copied") : tr("Скопировать ссылку на зал")}
                </button>
                {link && <input readOnly value={link} onFocus={(e) => e.target.select()} />}
              </div>
            ) : (
              <>
                <button className="sm-back" onClick={() => set("people")}>
                  <i />
                  {online ? tr("Сейчас в зале · {0}", count) : tr("Нет связи")}
                  <Icon id="next" />
                </button>
                <div role="log" ref={log} className="sm-log">
                  {!chat.chatLog.length && (
                    <div className="sm-empty">
                      <Icon id="chat" />
                      <p>{tr("Задайте вопрос или обсудите решение с теми, кто сейчас в зале.")}</p>
                    </div>
                  )}
                  {chat.chatLog.map((entry) => (
                    <article key={entry.messageKey} data-self={entry.id === roster?.id}>
                      <small>
                        <PlayerNameLink id={entry.id} name={entry.nickname} />　
                        {new Date(entry.receivedAt).toLocaleTimeString(locale, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </small>
                      <div dir="auto">{entry.message}</div>
                    </article>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    chat.handleSendChat();
                  }}
                >
                  <input
                    maxLength={200}
                    disabled={!online}
                    value={chat.chatInput}
                    onChange={(e) => chat.setChatInput(e.target.value)}
                    aria-label={tr("Сообщение в общий чат")}
                    placeholder={tr("Сообщение в общий чат")}
                  />
                  <button
                    className="sm-main"
                    aria-label={tr("Отправить сообщение")}
                    disabled={!online || chat.sending || !chat.chatInput.trim()}
                  >
                    <Icon id="next" />
                  </button>
                </form>
                <small role="status">
                  {chat.chatFailure ||
                    (!online
                      ? tr("Для общения нужно подключение к залу.")
                      : tr("Сообщения видны всем в зале и не сохраняются после выхода."))}
                </small>
              </>
            )}
          </section>
        </dialog>
      )}
    </>
  );
}
