import { tr } from "../../../i18n";
import { gallery } from "./gallery";
import { GalleryHud } from "./GalleryHud";
import { embedded } from "../embedded";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Academy } from "../session";
import { Icon } from "../Icon";
import { PIANO_KEYBOARD } from "./keyboard";
import { applyLink, loadScore, practiceLink } from "./catalog";
import { Reading } from "./Reading";
import { Library } from "./Library";
import "./piano.css";
import { practice, noteName, type Hand } from "./practice";

export default function PianoHud({ session, enabled }: { session: Academy; enabled: boolean }) {
  const p = practice(session);
  const view = useSyncExternalStore(p.subscribe, p.snapshot);
  const { focus, roster, listening } = useSyncExternalStore(session.subscribe, session.snapshot);
  const { piece, hand, needed, active, free, done, wrong, device, transport, audible, demo, tempo } = view;
  const [panel, setPanel] = useState<"midi" | "info" | "score" | "library" | null>(null);
  const toggle = (mode: typeof panel) => {
    if (mode === "library") p.stop();
    if (mode === "score" && panel !== "score") p.ribbon(true);
    setPanel(mode === panel ? null : mode);
  };
  useEffect(() => p.dispose, [p]);
  const socket = session.academySocket;
  useEffect(() => {
    if (roster?.online && socket?.connected) return gallery(session).bind(socket);
  }, [socket, roster?.online, roster?.id, session]);
  useEffect(() => {
    if (listening) setPanel(null);
  }, [listening]);
  useEffect(() => {
    if (embedded || location.hash !== "#piano") return;
    const params = new URLSearchParams(location.search);
    const id = params.get("piece");
    if (!id) return;
    let live = true;
    const initial = p.piece;
    loadScore(id)
      .then((piece) => {
        if (!live || session.snapshot().listening || p.piece !== initial) return;
        applyLink(p, piece, params);
        session.change({ focus: true });
        setPanel("score");
      })
      .catch(() => {
        if (live) session.change({ notice: tr("Не удалось загрузить ноты. Попробуйте ещё раз.") });
      });
    return () => {
      live = false;
    };
  }, [p, session]);
  async function share() {
    const link = practiceLink(p);
    try {
      await navigator.clipboard.writeText(link);
      session.change({ notice: tr("Copied!") });
    } catch {
      window.prompt(tr("Copy link"), link);
    }
  }
  useEffect(() => {
    const held = new Set<string>();
    const press = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (session.snapshot().listening && !document.querySelector(".pg-directory[open]"))
          gallery(session).tune();
        setPanel(null);
        p.stop();
        return;
      }
      if (
        document.querySelector(".vp-library[open]") ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        !enabled ||
        (e.target as HTMLElement)?.closest?.("select,input,textarea,[contenteditable=true]")
      )
        return;
      const midi = PIANO_KEYBOARD[e.code];
      if (midi === undefined || e.repeat || held.has(e.code)) return;
      e.stopPropagation();
      e.preventDefault();
      held.add(e.code);
      p.press(midi, "pc:" + e.code);
    };
    const up = (e: KeyboardEvent) => {
      if (held.delete(e.code)) p.release("pc:" + e.code);
    };
    const release = (e: PointerEvent) => p.release("pointer:" + e.pointerId);
    const stop = () => {
      held.clear();
      p.stop();
    };
    window.addEventListener("keydown", press, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      window.removeEventListener("keydown", press, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
      stop();
    };
  }, [p, enabled]);
  if (listening) return <GalleryHud s={session} />;
  const played = [...new Set(active.map((n) => noteName(n.midi)))].join(" · ");
  const { title, bwv, license, credit, url } = p.piece;
  return (
    <>
      <div className={"ac-float ac-glass " + (roster ? "vp-head" : "vp-local")}>
        <button aria-label={tr("Библиотека")} className="vp-open" onClick={() => toggle("library")}>
          <Icon id="book" />
          <span>{tr("Библиотека")}</span>
        </button>
        <button aria-label={tr("Об инструменте")} onClick={() => toggle("info")}>
          <Icon id="info" />
        </button>
        <button
          title={audible ? tr("Выключить звук") : tr("Включить звук")}
          aria-label={tr("Звук")}
          aria-pressed={audible}
          onClick={p.sound}
        >
          <Icon id={audible ? "volume" : "mute"} />
        </button>
        {(!embedded || "requestMIDIAccess" in navigator || "bluetooth" in navigator) && (
          <button aria-pressed={panel === "midi" || !!transport} onClick={() => toggle("midi")}>
            <Icon id="bluetooth" />
            MIDI
          </button>
        )}
      </div>
      {panel === "library" && (
        <Library
          p={p}
          close={() => setPanel(null)}
          selected={() => {
            p.ribbon(true);
            setPanel("score");
            session.change({ focus: true });
          }}
        />
      )}
      {panel === "score" && <Reading p={p} share={roster ? share : undefined} hide={() => setPanel(null)} />}
      {(panel === "midi" || panel === "info") && (
        <aside className="ac-pop ac-glass">
          <header>
            <small>{tr("Vibe Piano · 88 клавиш")}</small>
            <button aria-label={tr("Закрыть")} onClick={() => setPanel(null)}>
              <Icon id="close" />
            </button>
          </header>
          {panel === "midi" ? (
            <>
              <h2>{tr("Подключить пианино")}</h2>
              <p>
                {tr(
                  "Включите BLE MIDI на инструменте либо подключите его к системе по USB или Bluetooth. Выберите один источник.",
                )}
              </p>
              <button className="ac-row" onClick={() => p.connect("Bluetooth")}>
                <Icon id="bluetooth" />
                Bluetooth MIDI
                <Icon id="next" />
              </button>
              <button className="ac-row" onClick={() => p.connect("MIDI")}>
                <Icon id="keys" />
                {tr("Системный MIDI")}
                <Icon id="next" />
              </button>
              {device && <p role="status">{device}</p>}
              {transport && (
                <button className="ac-row" onClick={p.input.close}>
                  {tr("Отключить")}
                </button>
              )}
              <p>
                {tr("Если инструмент звучит сам, отключите звук в зале. Для VR подключитесь до входа в шлем.")}
              </p>
            </>
          ) : (
            <>
              <h2>{tr("Как играть")}</h2>
              <p>
                {tr(
                  "Переключите вид, чтобы сесть за клавиши. Играйте мышью, на инструменте или на клавиатуре компьютера. Нижний ряд начинается с Z, верхний с Q. Чёрные клавиши находятся рядом, в рядах S и 2.",
                )}
              </p>
              <p>
                {tr(
                  "Мятным отмечены нужные клавиши, золотым те, что вы нажали. В разборе ноты ждут вас. Аккорд можно сыграть по звуку. Для импровизации выберите свободную игру.",
                )}
              </p>
              <p>
                {tr(
                  "В ленте коснитесь ноты или потяните лист. Нажмите IN в первом такте и OUT в последнем. Крестик рядом с OUT снимает повтор.",
                )}
              </p>
              {bwv === undefined ? (
                <p>
                  Vibe Piano · {title} · {license}
                </p>
              ) : (
                <>
                  <p>
                    {tr("И. С. Бах, BWV")} {bwv}
                    {tr(". Набор")} {credit}. {license}
                    {tr(". Данные Vibe Piano преобразованы для показа по тактам.")}
                  </p>
                  {embedded ? (
                    <p style={{ overflowWrap: "anywhere" }}>
                      Mutopia · {url}
                      {license !== "Public Domain" && " · https://creativecommons.org/licenses/by-sa/3.0/"}
                    </p>
                  ) : (
                    <>
                      <a href={url} target="_blank" rel="noreferrer">
                        {tr("Источник Mutopia ↗")}
                      </a>
                      {license !== "Public Domain" && (
                        <>
                          {" "}
                          ·{" "}
                          <a
                            href="https://creativecommons.org/licenses/by-sa/3.0/"
                            target="_blank"
                            rel="noreferrer"
                          >
                            CC BY-SA 3.0 ↗
                          </a>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </aside>
      )}
      <section className="ac-panel ac-glass">
        {roster && (
          <GalleryHud
            s={session}
            seat={() => {
              session.change({ focus: true });
              if (panel !== "score") toggle("score");
            }}
          />
        )}
        <div className="ac-song">
          <button className="ac-title" onClick={() => toggle("library")}>
            <small>{bwv ? tr("И. С. Бах · BWV") + " " + bwv : "VIBE PIANO"}</small>
            <strong>
              <span>{bwv ? tr("Инвенция № {0}", piece + 1) : title}</span> <Icon id="down" />
            </strong>
          </button>
          <div className="ac-status">
            <b className={wrong && !free ? "ac-warn" : ""}>
              {free
                ? played || tr("Свободная игра")
                : done
                  ? tr("Сыграно до конца")
                  : demo
                    ? played || title
                    : (wrong ? tr("Попробуйте") + " " : tr("Сыграйте") + " ") + needed.map(noteName).join(" + ")}
            </b>
            <span>
              {view.loop
                ? "↻ " + (view.loop.start + 1) + " – " + (view.loop.end + 1) + " · " + view.cycles + "×"
                : bwv
                  ? title
                  : p.piece.key}{" "}
              · {p.piece.meter}
            </span>
          </div>
          <div className="ac-modes">
            <select
              aria-label={tr("Режим игры")}
              value={free ? "free" : hand}
              onChange={(e) => {
                if (e.target.value === "free") p.mode();
                else p.hands(e.target.value as Hand);
                e.target.blur();
              }}
            >
              <option value="both" disabled={!p.available("left") || !p.available("right")}>
                {tr("Обе руки")}
              </option>
              <option value="right" disabled={!p.available("right")}>
                {tr("Правая")}
              </option>
              <option value="left" disabled={!p.available("left")}>
                {tr("Левая")}
              </option>
              <option value="free">{tr("Свободная игра")}</option>
            </select>
            <button onClick={() => toggle("score")} aria-pressed={panel === "score"}>
              <Icon id="music" />
              {tr("Ноты")}
            </button>
          </div>
        </div>
        <div className="ac-tools">
          <button title={tr("С начала")} aria-label={tr("С начала")} onClick={p.restart}>
            <Icon id="again" />
          </button>
          <div className="ac-bars">
            <button aria-label={tr("Назад на такт")} disabled={!p.bar} onClick={() => p.jump(p.bar - 1)}>
              <Icon id="prev" />
            </button>
            <span>
              {p.bar + 1} / {p.count}
            </span>
            <button
              aria-label={tr("Вперёд на такт")}
              disabled={p.bar + 1 === p.count}
              onClick={() => p.jump(p.bar + 1)}
            >
              <Icon id="next" />
            </button>
          </div>
          <input
            type="range"
            aria-label={tr("Bar")}
            min="0"
            max={p.count - 1}
            value={p.bar}
            onChange={(e) => p.jump(+e.target.value)}
            onPointerUp={(e) => e.currentTarget.blur()}
          />
          <select
            aria-label={tr("Темп")}
            value={tempo}
            onChange={(e) => {
              p.tempo(+e.target.value);
              e.target.blur();
            }}
          >
            {[0.4, 0.6, 0.8, 1].map((t) => (
              <option key={t} value={t}>
                {Math.round(p.piece.bpm * t)} BPM
              </option>
            ))}
          </select>
          <button className="ac-primary" onClick={p.demo}>
            <Icon id={demo ? "pause" : "play"} />
            {demo ? tr("Пауза") : tr("Демо")}
          </button>
        </div>
      </section>
      {!focus && !roster && (
        <button
          className="ac-seat ac-glass"
          onClick={() => {
            session.change({ focus: true });
          }}
        >
          {tr("За клавиши")}
          <Icon id="next" />
        </button>
      )}
    </>
  );
}
