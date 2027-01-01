import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { tr } from "../../i18n";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import MobileControls from "../../components/MobileControls";
import { activities, linkTo, medals, type KidsSession } from "./session";
import { hint, paint, title } from "./labels";
import { LanguagePicker } from "../../i18n/LanguagePicker";
import { letterSummary } from "./letters";
import { maths, loadLocal, type Course, type Progress } from "../game-portals/learning";
import { lessonRequest } from "../game-portals/lessonRequest";
import { useEkza } from "../ekza/store";
import { listGames } from "../game-portals/registry";
import { gameFetch } from "../game-portals/source";
import "./kids.css";

type Props = { session: KidsSession; go: (to: string) => void; enabled: boolean };

const glyphs = {
  back: "M20 12H4m7-7-7 7 7 7",
  menu: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  close: "m5 5 14 14M5 19 19 5",
  letters: "M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  math: "M2 7h8M6 3v8m8-4h8M3 15l6 6m-6 0 6-6m5 1h8m-8 4h8",
  memory: "M4 16 2 4l12-2 .4 2 M8 8h13v13H8z M12 14l2 2 3-3",
  patterns: "M8 3 2 13h12z M15 12h7v8h-7z M9 19a3 3 0 1 0-6 0 3 3 0 1 0 6 0",
};
function Icon({ name }: { name: keyof typeof glyphs }) {
  return (
    <svg
      aria-hidden="true"
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.2"
    >
      <path d={glyphs[name]} />
    </svg>
  );
}

function Menu({ session, go }: Pick<Props, "session" | "go">) {
  const ref = useRef<HTMLDialogElement>(null);
  const completed = medals();
  const account = useEkza().account?.account.id;
  const [remote, setRemote] = useState<{ owner: string; progress: Progress }>();
  const [extra, setExtra] = useState<(Course & { title: string })[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void listGames(controller.signal, gameFetch).then(entries => {
      if (controller.signal.aborted) return;
      const app = entries.find(e => e.id === maths.id && e.source === maths.source);
      if (app?.app && account) {
        void lessonRequest({ ...app, app: app.app }, account)().then(save => {
          if (!controller.signal.aborted && save.progress) setRemote({ owner: account, progress: save.progress });
        }).catch(() => { /* Keep the last local checkpoint. */ });
      }
      setExtra(entries.flatMap(e => e.app && e.id !== maths.id && e.id !== "letter-isles" ?
          [{ ...e, app: e.app }] : []));
    }).catch(() => { /* Keep the island usable when the public catalog is offline. */ });
    return () => controller.abort();
  }, [account]);
  const local = loadLocal(maths, account);
  const math = !local.pending.length && remote && remote.owner === account ? remote.progress : local.progress;
  const letters = letterSummary() ?? { ru: 0, en: 0, resume: "" };
  const courses = {
    math: math ? {
      text: math.resume || hint.math,
      score: tr("Уроки · {0} из {1}", math.completed, math.total),
      value: math.completed,
      total: math.total,
    } : undefined,
    letters: {
      text: letters.resume ? tr("Буква {0} · продолжить", letters.resume) : hint.letters,
      score: `А–Я ${letters.ru}/33　·　A–Z ${letters.en}/26`,
      value: letters.ru + letters.en,
      total: 59,
    },
  };

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const close = () => session.showMenu(false);
  return (
    <dialog
      className="kids-menu"
      ref={ref}
      aria-labelledby="kids-choose"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <article>
        <div>
          <h2 id="kids-choose">{tr("Мои занятия")}</h2>
          <LanguagePicker />
          <button type="button" onClick={close} aria-label={tr("Close")}>
            <Icon name="close" />
          </button>
        </div>
        <ul>
          {activities.map((id) => {
            const course = id === "letters" || id === "math" ? courses[id] : undefined;
            return (
              <li key={id}>
                <button type="button" data-play={id} onClick={() => session.open(id)}>
                  <span style={{ background: paint[id] }}>
                    <Icon name={id} />
                  </span>
                  <div>
                    <b>{title[id]}</b>
                    <small>{course?.text || (id === "math" && local.value ? tr("Продолжить") : hint[id])}</small>
                    {course && (
                      <>
                        <small className="kids-score">{course.score}</small>
                        <progress max={course.total} value={course.value} aria-label={course.score} />
                      </>
                    )}
                    {(id === "memory" || id === "patterns") && !!completed[id] && (
                      <small className="kids-score">{tr("Завершено раундов: {0}", completed[id])}</small>
                    )}
                  </div>
                  <Icon name="back" />
                </button>
              </li>
            );
          })}
          {extra.map(course => {
            const progress = loadLocal(course, account).progress;
            return <li key={course.id}>
              <button type="button" data-play={course.id} onClick={() => {
                session.returning = true;
                go("#kids/app/" + course.id);
              }}>
                <span style={{ background: paint.math }}><Icon name="letters" /></span>
                <div>
                  <b>{course.title}</b>
                  <small>{progress?.resume || tr("Уроки · {0} из {1}", progress?.completed ?? 0, course.app.units)}</small>
                  <progress max={course.app.units} value={progress?.completed ?? 0} aria-label={course.title} />
                </div>
                <Icon name="back" />
              </button>
            </li>;
          })}
        </ul>
        <p className="kids-local">{account ? tr("Математика в профиле · остальные игры на устройстве") : tr("Прогресс на этом устройстве")}</p>
      </article>
    </dialog>
  );
}

export default function Hud({ session, go, enabled }: Props) {
  const menu = useSyncExternalStore(session.subscribe, session.snapshot);
  const input = useEngineInputStore();
  const mobile = useIsMobileUi();
  useLayoutEffect(() => {
    session.arrive();
  }, [session]);
  useLayoutEffect(() => {
    session.open = (id) => {
      // The global gameplay lock also pauses walking for this island’s own picker.
      if (!enabled && !menu) return;
      session.returning = true;
      releaseMovementInput(input);
      go(linkTo(id));
    };
    return () => {
      session.open = () => {};
    };
  }, [session, enabled, menu, go, input]);
  useEffect(() => {
    if (menu) releaseMovementInput(input);
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || !enabled || menu) return;
      if (event.key === "Escape") session.open("hall");
      if (event.code === "KeyE") session.showMenu(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, menu, enabled, input]);

  return (
    <>
      <nav className="kids-head" aria-label="Ekza Kids">
        <button type="button" onClick={() => session.open("hall")} disabled={!enabled} data-kids-exit="">
          <Icon name="back" />
          {title.hall}
        </button>
        <div className="kids-logo" aria-label="Ekza Kids">
          <strong>Ekza</strong> <i>K</i>
          <i>i</i>
          <i>d</i>
          <i>s</i>
        </div>
        <button type="button" onClick={() => session.showMenu(true)} disabled={!enabled} data-kids-games="">
          <Icon name="menu" />
          {tr("Занятия")}
        </button>
      </nav>
      {menu && <Menu session={session} go={go} />}
      {mobile ? (
        <MobileControls controlsEnabled={enabled && !menu} />
      ) : (
        <p className="kids-help">
          {tr("Иди к воротам или нажми на них")} <kbd>E</kbd> {tr("Занятия")}
        </p>
      )}
    </>
  );
}
