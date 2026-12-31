import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { PlayerNameLink } from "../../profile/PlayerLinks";
import { tr } from "../../../i18n";
import { Icon } from "../Icon";
import type { Academy } from "../session";
import type { PianoStage } from "../../../world/types";
import { PIANO_KEYS, WHITE_PITCH } from "./keyboard";
import { noteName } from "./practice";
import { gallery, row, type Feed } from "./gallery";
import "./gallery.css";

const part = { left: tr("Левая"), right: tr("Правая"), both: tr("Обе руки"), free: "" };
function description(stage?: PianoStage | null) {
  return stage
    ? [stage.title, part[stage.hand], stage.demo ? tr("Демо") : ""].filter(Boolean).join(" · ")
    : tr("Тихая практика");
}
function Notes({ feed }: { feed: Feed }) {
  const { active } = useSyncExternalStore(feed.subscribe, feed.snapshot);
  return (
    <div className="pg-notes" data-count={active.length}>
      <span>{active.length ? active.map((v) => noteName(v.midi)).join(" · ") : tr("Пауза")}</span>
      <div aria-hidden="true">
        {PIANO_KEYS.map((key) => (
          <i
            key={key.midi}
            data-black={!key.white}
            data-hand={active.find((note) => note.midi === key.midi)?.side}
            style={{ left: 50 + (100 * key.x) / (52 * WHITE_PITCH) + "%" }}
          />
        ))}
      </div>
    </div>
  );
}
function Directory({ s, close }: { s: Academy; close: () => void }) {
  const state = useSyncExternalStore(s.subscribe, s.snapshot);
  const { me, ids } = row(state);
  const ref = useRef<HTMLDialogElement>(null);
  const [search, filter] = useState("");
  const { roster, listening, sharingPiano } = state;
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const peers = roster?.peers ?? {};
  return (
    <dialog
      ref={ref}
      className="pg-directory vp-library"
      aria-label={tr("Рояли в зале")}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section>
        <header>
          <div>
            <small>PIANO ROOM · {ids.length}</small>
            <h2>{tr("Рояли в зале")}</h2>
          </div>
          <button aria-label={tr("Закрыть")} onClick={close}>
            <Icon id="close" />
          </button>
        </header>
        <p>{tr("Выберите рояль, чтобы подойти к нему. Звучит только выбранный инструмент.")}</p>
        <input
          type="search"
          value={search}
          onChange={(e) => filter(e.target.value)}
          aria-label={tr("Имя или произведение")}
          placeholder={tr("Имя или произведение")}
        />
        <div className="vp-results">
          {ids
            .map((id, i) => ({ id, i }))
            .sort((a, b) => Number(!!peers[b.id]?.piano) - Number(!!peers[a.id]?.piano))
            .map(({ id, i }) => {
              const mine = id === me,
                peer = peers[id],
                stage = peer?.piano;
              const name = (mine ? s.nickname : peer?.nickname) || tr("Гость");
              const caption = mine ? (sharingPiano ? tr("В эфире") : tr("Мой рояль")) : description(stage);
              if (![name, caption, i + 1].join(" ").toLowerCase().includes(search.toLowerCase().trim()))
                return null;
              return (
                <button
                  key={id}
                  className="pg-person"
                  data-live={!!stage}
                  aria-pressed={id === (listening ?? me)}
                  onClick={() => {
                    if (!mine || listening) gallery(s).tune(mine ? undefined : id);
                    close();
                  }}
                >
                  <em>{String(i + 1).padStart(2, "0")}</em>
                  <span>
                    <strong>
                      <bdi>{name}</bdi>
                      {mine ? " · " + tr("Вы здесь") : ""}
                    </strong>
                    <small>{caption}</small>
                  </span>
                  {stage ? (
                    <b>
                      <Icon id="volume" />
                      {tr("Слушать")}
                    </b>
                  ) : (
                    <Icon id="next" />
                  )}
                </button>
              );
            })}
        </div>
        <small>
          {tr("«Играть для зала» передаёт нажатия клавиш и название пьесы. Микрофон не используется. Записи нет.")}
        </small>
      </section>
    </dialog>
  );
}
export function GalleryHud({ s, seat }: { s: Academy; seat?: () => void }) {
  const state = useSyncExternalStore(s.subscribe, s.snapshot);
  const { roster, focus, listening, sharingPiano, mutedPiano } = state;
  const { ids, me, index } = row(state);
  const [open, show] = useState(false);
  const hall = gallery(s);
  const online = !!(roster?.online && s.academySocket?.connected);
  const peer = listening ? roster?.peers[listening] : undefined;
  const people = ids.filter((id) => id !== me);
  const visit = (dir: number) =>
    hall.tune(people[(people.indexOf(listening!) + dir + people.length) % people.length]);
  const directory = (
    <button className="pg-list" onClick={() => show(true)} disabled={!online} aria-label={tr("Рояли в зале")}>
      <i />
      {tr("Зал")} {online ? ids.length : "–"}
    </button>
  );
  return (
    <>
      {open && <Directory s={s} close={() => show(false)} />}
      {listening && peer ? (
        <section className="ac-panel ac-glass pg-listener">
          <div className="pg-listening">
            <button aria-label={tr("Предыдущий рояль")} disabled={people.length < 2} onClick={() => visit(-1)}>
              <Icon id="prev" />
            </button>
            <div>
              <small>
                {tr("Рояль № {0}", index + 1)}
                {peer.piano ? " · " + tr("В эфире") : ""}
              </small>
              <strong><PlayerNameLink id={listening} name={peer.nickname || tr("Гость")} /></strong>
              <span>{description(peer.piano)}</span>
            </div>
            <button aria-label={tr("Следующий рояль")} disabled={people.length < 2} onClick={() => visit(1)}>
              <Icon id="next" />
            </button>
          </div>
          {peer.piano ? (
            <Notes feed={hall.feed(listening)} />
          ) : (
            <p>{tr("Исполнитель пока не включил звук для зала.")}</p>
          )}
          <div className="pg-controls">
            {directory}
            <button
              className="pg-mute"
              disabled={!peer.piano}
              aria-label={tr("Звук")}
              aria-pressed={!mutedPiano}
              onClick={hall.mute}
            >
              <Icon id={mutedPiano ? "mute" : "volume"} />
            </button>
            <button className="pg-home" onClick={() => hall.tune()}>
              <Icon id="keys" />
              {tr("Мой рояль")}
            </button>
          </div>
        </section>
      ) : (
        <div className="pg-controls pg-actions ac-glass">
          {directory}
          {!focus && (
            <button onClick={seat}>
              {tr("За клавиши")}
              <Icon id="next" />
            </button>
          )}
          <button
            className="pg-open"
            disabled={!online}
            aria-pressed={!!sharingPiano}
            onClick={() => s.change({ sharingPiano: !sharingPiano })}
            title={tr("Участники услышат только рояль. Нажмите ещё раз, чтобы выключить.")}
          >
            <Icon id={sharingPiano ? "mute" : "volume"} />
            {sharingPiano ? tr("Завершить эфир") : tr("Играть для зала")}
          </button>
        </div>
      )}
    </>
  );
}
