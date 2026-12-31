import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { language, locale, tr } from "../../i18n";
import { post } from "./api";
import { socialLine } from "./socialLines";
import "./lifeDiary.css";

const doing = {
  explore: tr("Изучает сигналы порталов"),
  welcome: tr("Готовит подсказки для гостей"),
  lead: tr("Планирует экспедицию"),
  meet: tr("Беседует с другим жителем"),
  rest: tr("Отдыхает"),
};
const completed = {
  explore: tr("Сигнал портала изучен"),
  welcome: tr("Подсказка для гостей готова"),
  lead: tr("Маршрут экспедиции готов"),
  meet: tr("Встреча"),
};
const places = { forest: tr("Лес"), stars: tr("Звёзды"), stage: tr("Музыка"), plaza: tr("Площадь") };
const icons = {
  explore: "M4 20l5-11 11-5-5 11z M11 12h2 M12 11v2",
  welcome: "M5 4h14q2 0 2 2v9q0 2-2 2h-8l-6 4v-4q-2 0-2-2V6q0-2 2-2Z M8 9h8 M8 13h5",
  lead: "M5 21V4c6-4 9 4 15 0v10c-6 4-9-4-15 0",
  meet: "M12 20 4 12C-2 5 8 0 12 7c4-7 14-2 8 5z",
};
type Bond = { name: string; trust: number; tension: number; count: number; at: number };
type Entry = {
  id: number;
  at: number;
  activity: keyof typeof completed;
  place: keyof typeof places;
  peer?: string;
  line?: string;
  reply?: string;
  peerFirst?: boolean;
};
type Diary = {
  activity: keyof typeof doing | null;
  usage?: { messages: number; visitors: number; inputTokens: number; outputTokens: number };
  jobs: number;
  encounters: number;
  bonds: Bond[];
  events: Entry[];
};
type Props = { id: string; name: string; close: () => void };

const stamp = new Intl.DateTimeFormat(locale, {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function Time({ at }: { at: number }) {
  return <time dateTime={new Date(at).toISOString()}>{stamp.format(at)}</time>;
}

function Relationship({ bond }: { bond: Bond }) {
  const { name, trust, tension, count, at } = bond;
  const strain = tension >= 55 || trust < 35;
  const friend = trust >= 70 && tension < 40;
  return (
    <li>
      <div>
        <strong>
          <bdi>{name}</bdi>
        </strong>
        <span className={strain ? "ld-strain" : friend ? "ld-friend" : undefined}>
          {strain ? tr("Разлад") : friend ? tr("Дружба") : tr("Знакомство")}
        </span>
      </div>
      <div className="ld-value">
        <span>{tr("Доверие")}</span>
        <i aria-hidden>
          <i style={{ width: trust + "%" }} />
        </i>
        <span>{trust}</span>
      </div>
      <div className="ld-value">
        <span>{tr("Напряжение")}</span>
        <i aria-hidden>
          <i style={{ width: tension + "%" }} />
        </i>
        <span>{tension}</span>
      </div>
      <div>
        {tr("Встречи")} {count} <Time at={at} />
      </div>
    </li>
  );
}

function Moment({ entry, name }: { entry: Entry; name: string }) {
  const { activity, place, at, peer, line, reply, peerFirst } = entry;
  const ownText = line && socialLine(line, language);
  const peerText = reply && socialLine(reply, language);
  const own = ownText && (
    <p>
      <bdi>{name}</bdi> {ownText}
    </p>
  );
  const other = peerText && (
    <p className="ld-peer">
      <bdi>{peer}</bdi> {peerText}
    </p>
  );
  return (
    <li data-activity={activity}>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={icons[activity]} />
      </svg>
      <div>
        <div className="ld-meta">
          <span>{places[place]}</span>
          <Time at={at} />
        </div>
        <strong>
          {completed[activity]}
          {peer && (
            <>
              {" "}
              · <bdi>{peer}</bdi>
            </>
          )}
        </strong>
        {peerFirst ? other : own}
        {peerFirst ? own : other}
      </div>
    </li>
  );
}

export default function LifeDiary({ id, name, close }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [diary, setDiary] = useState<Diary>();
  const [offline, setOffline] = useState(false);
  useLayoutEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    let active = true;
    let pending = false;
    let timer: number;
    setDiary(undefined);
    setOffline(false);
    async function refresh() {
      if (document.hidden || pending || !active) return;
      pending = true;
      window.clearTimeout(timer);
      try {
        const data = await post<Diary>("resident/diary", { id });
        if (active) {
          setDiary(data);
          setOffline(false);
        }
      } catch {
        if (active) setOffline(true);
      } finally {
        pending = false;
        if (active) timer = window.setTimeout(refresh, 6000);
      }
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [id]);
  return (
    <dialog
      ref={modal}
      className="life-diary"
      aria-label={tr("Жизнь в зале") + " · " + name}
      onCancel={close}
    >
      <header>
        <div>
          <small>{tr("Жизнь в зале")}</small>
          <h2>
            <bdi>{name}</bdi>
          </h2>
        </div>
        <button type="button" onClick={close} aria-label={tr("Close")}>
          ×
        </button>
      </header>
      <section>
        {offline && <p role="status">{tr("Не удалось обновить дневник. Пробуем снова…")}</p>}
        {!diary && !offline && <p role="status">{tr("Загрузка…")}</p>}
        {diary && (
          <>
            <div className="ld-overview">
              <strong data-live={!!diary.activity && !offline} aria-live="polite">
                {diary.activity ? doing[diary.activity] : tr("В мастерской")}
              </strong>
              <dl>
                <div>
                  <dt>{tr("Завершённые дела")}</dt>
                  <dd>{diary.jobs}</dd>
                </div>
                <div>
                  <dt>{tr("Встречи")}</dt>
                  <dd>{diary.encounters}</dd>
                </div>
              </dl>
            </div>
            {diary.usage && (diary.usage.messages > 0 || diary.usage.inputTokens > 0) && (
              <div className="ld-compute">
                <h3>
                  {tr("Разговоры с моделью")} <span>{tr("За 30 дней")}</span>
                </h3>
                <dl>
                  {[
                    [tr("Ответы"), diary.usage.messages],
                    [tr("Профили гостей"), diary.usage.visitors],
                    [tr("Токены"), diary.usage.inputTokens + diary.usage.outputTokens],
                  ].map(([label, n]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{n.toLocaleString(locale)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            {!!diary.bonds.length && (
              <>
                <h3>{tr("Отношения")}</h3>
                <ul className="ld-bonds">
                  {diary.bonds.map((bond, i) => (
                    <Relationship key={i} bond={bond} />
                  ))}
                </ul>
              </>
            )}
            <h3>
              {tr("События")} <span>{tr("За 7 дней")}</span>
            </h3>
            {diary.events.length ? (
              <ol className="ld-moments">
                {diary.events.map((entry) => (
                  <Moment key={entry.id} entry={entry} name={name} />
                ))}
              </ol>
            ) : (
              <p>{tr("Здесь появятся дела и встречи героя.")}</p>
            )}
          </>
        )}
      </section>
    </dialog>
  );
}
