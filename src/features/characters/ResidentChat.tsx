import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { language, tr } from "../../i18n";
import { post } from "./api";
import {
  discoveries,
  powerLabel,
  type Power,
  talkToResident,
  useResidents,
  useSelected,
  type Profile,
} from "./world";
import "./residentChat.css";

const intents = {
  ask: tr("Спросить"),
  help: tr("Помочь"),
  resist: tr("Возразить"),
  press: tr("Настоять"),
  reconcile: tr("Помириться"),
};
const engines = { kepos: "Kepos", local: tr("Локальная модель"), rules: tr("По шаблону") };
type Reply = {
  answer: string;
  action: keyof typeof intents;
  trust: number;
  tension: number;
  engine: keyof typeof engines;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
};
type Turn = Reply & { id: number; message: string; intent: keyof typeof intents; name: string };
type History = { turns: Turn[]; more: boolean };

export function problem(error: unknown) {
  switch (error instanceof Error ? error.message : "") {
    case "node-full":
      return tr("Все места на этом узле заняты. Выберите другой компьютер или готовые реплики.");
    case "node-offline":
      return tr("Узел изменился или отключился. Выберите компьютер ещё раз.");
    case "hall-full":
      return tr("Все места в зале заняты. Сохраните героя и попробуйте позже.");
    case "recall-first":
      return tr("В зале уже два ваших героя. Верните одного из них в мастерскую.");
    case "outdated":
      return tr("Герой изменился или покинул зал. Обновите страницу.");
    case "invalid-profile":
      return tr("Проверьте длину полей. Используйте обычный текст без переносов строк.");
    case "busy":
      return tr("Разговор ещё продолжается. Попробуйте через минуту.");
    case "Workshop offline.":
      return tr("Мастерская доступна при запуске студии с комнатами.");
    default:
      return tr("Не удалось выполнить запрос.");
  }
}

function ReplyInfo({ turn }: { turn: Reply }) {
  return (
    <div className="resident-facts">
      <strong>
        {tr("Доверие")} {turn.trust}
      </strong>
      <span>
        {tr("Напряжение")} {turn.tension}
      </span>
      <span>
        {engines[turn.engine]}
        {turn.model && " · " + turn.model}
        {turn.inputTokens != null &&
          turn.outputTokens != null &&
          " · " + tr("{0} токенов", turn.inputTokens + turn.outputTokens)}
      </span>
    </div>
  );
}

type ChatProps = {
  name: string;
  close: () => void;
  onClear?: () => void;
  power?: Power;
  discovery?: keyof typeof discoveries;
  follow?: (action: string) => void;
} & ({ profile: Profile; id?: never; revision?: never } | { profile?: never; id: string; revision?: number });

export function Conversation({
  name,
  profile,
  id,
  revision,
  close,
  onClear,
  discovery,
  follow,
  power,
}: ChatProps) {
  const modal = useRef<HTMLDialogElement>(null);
  const [permission, allow] = useState<string>();
  const [route, setRoute] = useState<keyof typeof discoveries>();
  const destination = route ?? discovery;
  const suggestion = destination && discoveries[destination];
  const scroll = useRef<HTMLDivElement>(null);
  const [history, setHistory] = useState<History>({ turns: [], more: false });
  const [message, setMessage] = useState(profile ? tr("Привет! О чём ты мечтаешь?") : "");
  const [action, setAction] = useState<keyof typeof intents>("ask");
  const [pending, setPending] = useState("");
  const [busy, setBusy] = useState(!!id);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const canTalk = !!profile || revision !== undefined;
  useLayoutEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    if (!id) return;
    let active = true;
    post<History>("resident/history", { id })
      .then((page) => {
        if (active) setHistory(page);
      })
      .catch((e) => {
        if (active) setError(problem(e));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [id]);
  const last = history.turns[history.turns.length - 1]?.id;
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [last, pending]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(problem(e));
    } finally {
      setBusy(false);
      setPending("");
    }
  }
  async function send() {
    const body = { lang: language, action, message: message.trim() };
    if (!canTalk || !body.message) return;
    setPending(body.message);
    if (profile) {
      const answer = await post<Reply>("resident/preview", { profile, ...body });
      setHistory({
        turns: [{ ...answer, id: (last ?? 0) + 1, name, intent: action, message: body.message }],
        more: false,
      });
    } else {
      const data = await post<History & { discovery?: keyof typeof discoveries }>("resident/talk", {
        id,
        revision,
        ...(power?.shared && permission && permission === power.binding ? { consent: permission } : {}),
        ...body,
      });
      setRoute(data.discovery);
      setHistory(data);
    }
    setMessage("");
  }
  async function older() {
    const before = history.turns[0].id;
    const page = await post<History>("resident/history", { id, before });
    setHistory({ turns: [...page.turns, ...history.turns], more: page.more });
  }
  async function clear() {
    await post("resident/forget", { id });
    setHistory({ turns: [], more: false });
    setRoute(undefined);
    setConfirm(false);
    onClear?.();
  }
  return (
    <dialog ref={modal} className="resident-dialog" aria-label={name} onCancel={close}>
      <div className="resident-heading">
        <div>
          <small>{profile ? tr("Пробная реплика") : canTalk ? tr("Личный разговор") : tr("История")}</small>
          <h2>
            <bdi>{name}</bdi>
          </h2>
        </div>
        <button type="button" onClick={close} aria-label={tr("Close")}>
          ×
        </button>
      </div>
      <p>
        {profile
          ? tr("Каждая проба начинается с чистого листа. Диалог не сохраняется.")
          : tr("История доступна этому профилю браузера. Студия хранит её 30 дней.")}
      </p>
      {canTalk && power && (
        <div className="resident-power" data-power={power.status}>
          <bdi>{[powerLabel[power.status], power.name, power.model].filter(Boolean).join(" · ")}</bdi>
        </div>
      )}
      {power?.shared && power.binding && canTalk && (
        <label className="resident-consent">
          <input
            type="checkbox"
            checked={permission === power.binding}
            onChange={(event) => allow(event.target.checked ? (power.binding ?? undefined) : undefined)}
            disabled={busy}
          />
          {tr(
            "Разрешаю отправлять новые вопросы этому узлу, пока открыт чат. Владелец увидит текст. Без согласия герой отвечает по шаблону."
          )}
        </label>
      )}
      {suggestion && canTalk && follow && (
        <button
          type="button"
          className="resident-tip"
          disabled={busy}
          onClick={() => {
            close();
            follow(suggestion.action);
          }}
        >
          <span>{suggestion.tip}</span>
          <b>{tr("Перейти")} →</b>
        </button>
      )}
      <div className="resident-scroll" ref={scroll} aria-live="polite">
        {history.more && (
          <button disabled={busy} onClick={() => run(older)}>
            {tr("Раньше")}
          </button>
        )}
        {history.turns.map((turn) => (
          <article key={turn.id}>
            <small>
              {tr("Вы")} · {intents[turn.intent]}
            </small>
            <p>
              <bdi>{turn.message}</bdi>
            </p>
            <small>
              <bdi>{turn.name}</bdi>
            </small>
            <p>
              <bdi>{turn.answer}</bdi>
            </p>
            <ReplyInfo turn={turn} />
          </article>
        ))}
        {!history.turns.length && !busy && canTalk && (
          <div className="resident-example">
            <p>{tr("Выберите намерение. От того, как вы ведёте разговор, зависит отношение героя.")}</p>
            {!profile &&
              [tr("Привет! О чём ты мечтаешь?"), tr("Давай я тебе помогу!"), tr("Что нового в зале?")].map(
                (s, i) => (
                  <button
                    key={s}
                    onClick={() => {
                      setAction(i === 1 ? "help" : "ask");
                      setMessage(s);
                    }}
                  >
                    {s}
                  </button>
                )
              )}
          </div>
        )}
        {busy && (
          <p role="status">
            {pending ? (
              <>
                <bdi>{pending}</bdi>
                <br />
                {tr("Герой отвечает…")}
              </>
            ) : (
              "…"
            )}
          </p>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {confirm ? (
        <div className="resident-confirm">
          {tr("Стереть переписку и память героя о вас?")}
          <button onClick={() => setConfirm(false)}>{tr("Отмена")}</button>
          <button disabled={busy} onClick={() => run(clear)}>
            {tr("Удалить")}
          </button>
        </div>
      ) : (
        <>
          {canTalk && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(send);
              }}
            >
              <div className="resident-intents">
                {(Object.keys(intents) as (keyof typeof intents)[]).map((k) => (
                  <button
                    type="button"
                    key={k}
                    aria-pressed={action === k}
                    disabled={busy}
                    onClick={() => setAction(k)}
                  >
                    {intents[k]}
                  </button>
                ))}
              </div>
              <div className="resident-write">
                <input
                  required
                  maxLength={560}
                  aria-label={tr("Сообщение")}
                  placeholder={tr("Напишите герою…")}
                  value={message}
                  readOnly={busy}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <button disabled={busy || !message.trim()} aria-label={tr("Отправить")} type="submit">
                  ↑
                </button>
              </div>
            </form>
          )}
          {!!id && history.turns.length > 0 && (
            <button className="resident-clear" disabled={busy} onClick={() => setConfirm(true)}>
              {tr("Очистить историю")}
            </button>
          )}
        </>
      )}
    </dialog>
  );
}

export default function ResidentChat({
  enabled,
  follow,
}: {
  enabled: boolean;
  follow: (action: string) => void;
}) {
  const navigate = useNavigate();
  const { pathname, search, hash, state } = useLocation();
  const selected = useSelected();
  const hall = useResidents();
  const [arrival, dismiss] = useState(() => new URLSearchParams(search).get("resident"));
  const resident = hall.find((item) => item.id === arrival);
  useEffect(() => {
    const params = new URLSearchParams(search);
    if (!params.has("resident")) return;
    params.delete("resident");
    navigate({ pathname, search: params.toString(), hash }, { replace: true, state });
  }, [navigate, pathname, search, hash, state]);
  useEffect(() => {
    if (!resident) return;
    const timer = window.setTimeout(() => dismiss(null), 15000);
    return () => window.clearTimeout(timer);
  }, [resident?.id]);
  if (!selected)
    return resident && enabled ? (
      <button
        className="resident-arrival"
        onClick={() => {
          dismiss(null);
          talkToResident(resident.id);
        }}
      >
        {tr("Поговорить")} · <bdi>{resident.name}</bdi> →
      </button>
    ) : null;
  const current = hall.find((person) => person.id === selected.id && person.revision === selected.revision);
  return (
    <Conversation
      key={selected.id}
      id={selected.id}
      name={selected.name}
      revision={current?.revision}
      power={current?.power}
      discovery={current?.discovery}
      follow={follow}
      close={() => {
        dismiss(null);
        talkToResident();
      }}
    />
  );
}
