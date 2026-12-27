import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { tr, locale } from "../../i18n";
import { HubSignIn } from "../ekza/HubSignIn";
import type { Education } from "./education";
import "./practice.css";

const errors: Record<string, string> = {
  auth: tr("Войдите в Ekza, чтобы продолжить."),
  busy: tr("Уже есть активный запрос или очередь заполнена."),
  rate: tr("Слишком много запросов. Подождите немного."),
  code: tr("Проверьте код, срок действия и выбранный мир."),
  offline: tr("Сейчас нет подходящих компьютеров."),
  expired: tr("Время ожидания истекло. Попробуйте ещё раз."),
};
const activity = {
  queued: tr("В очереди"),
  running: tr("Учитель обдумывает ответ…"),
  retry: tr("Передаём вопрос другому компьютеру…"),
  idle: "",
};
const fmt = (n: number) => n.toLocaleString(locale);
export function Practice({
  pool,
  starters,
  support,
}: {
  pool: Education;
  starters: string[];
  support: boolean;
}) {
  const { stats, turns, community, progress, draft, error, notice } = useSyncExternalStore(
    pool.subscribe,
    pool.snapshot,
  );
  const last = useRef<HTMLElement>(null);
  const [show, setShow] = useState(false);
  const busy = progress !== "idle";
  useEffect(() => {
    if (notice) setShow(false);
  }, [notice]);
  useEffect(() => {
    last.current?.scrollIntoView({ block: "start" });
  }, [turns.length, turns[turns.length - 1]?.id, support]);
  if (!stats) return <div className="teacher-history">{tr("Подключаемся к сети обучения…")}</div>;
  const mine = stats.mine;
  const available = stats.official + (community ? stats.community : 0);
  const failure = error && <p role="alert">{errors[error] ?? tr("Ответ не получен. Попробуйте ещё раз.")}</p>;
  const login = !mine && (
    <div className="edu-login">
      <p>{tr("Войдите в Ekza, чтобы задавать вопросы или подключить свой компьютер.")}</p>
      <HubSignIn />
    </div>
  );
  const network = (
    <div className="edu-network">
      <div>
        <b>{stats.official}</b>
        {tr("Компьютеры Ekza")}
      </div>
      <div>
        <b>{stats.community}</b>
        {tr("Добровольцы")}
      </div>
      <div>
        <b>{stats.waiting}</b>
        {tr("В очереди")}
      </div>
    </div>
  );
  if (support)
    return (
      <div className="teacher-history edu-support">
        <h3>{tr("Очки просветления")}</h3>
        {mine && (
          <div className="edu-score">
            <b>✧ {fmt(mine.points)}</b>
            <span>{tr("{0} токенов", fmt(mine.tokens))}</span>
          </div>
        )}
        <p>
          {tr(
            "Каждый ответ, который другой ученик отметил полезным, даёт одно очко. От одного ученика можно получить до 10 очков в день.",
          )}
        </p>
        {network}
        {login}
        {mine && (
          <>
            <button className="primary edu-connect" onClick={() => setShow(!show)} aria-expanded={show}>
              {show ? tr("Скрыть инструкцию") : tr("Поделиться мощностью")}
            </button>
            {show && (
              <div className="edu-link">
                <p>
                  {tr(
                    "На компьютере с Node.js 22 и запущенной Ollama скачайте программу и откройте терминал в папке загрузки.",
                  )}
                </p>
                <a href="/ekza-education.cjs" download="ekza-education.cjs">
                  {tr("Скачать программу для компьютера")} ↓
                </a>
                <code>node ekza-education.cjs {pool.topic} MODEL 60</code>
                <p>
                  {tr(
                    "Вместо MODEL укажите локальную модель из ollama list. Один запрос за раз, до 60 минут. Ctrl+C останавливает сеанс.",
                  )}
                </p>
                <p>
                  {tr(
                    "Вводите код только со своего ПК. Ваш ник и вклад попадут в открытый рейтинг. Компьютер будет тратить электроэнергию и получать учебные вопросы.",
                  )}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = e.currentTarget;
                    const field = f.elements.namedItem("code") as HTMLInputElement;
                    pool.link(field.value);
                    field.value = "";
                  }}
                >
                  <input
                    name="code"
                    type="password"
                    autoComplete="off"
                    placeholder={tr("Код из терминала")}
                    required
                    minLength={16}
                    maxLength={16}
                  />
                  <button className="primary">{tr("Подключить")}</button>
                </form>
              </div>
            )}
            {notice !== undefined && (
              <p role="status">{notice ? tr("Компьютер привязан к профилю.") : tr("Компьютеры отвязаны.")}</p>
            )}
            {stats.owned > 0 && (
              <button
                className="edu-withdraw"
                onClick={() => {
                  if (confirm(tr("Отключить все добровольные подключения и отвязать свой профиль?")))
                    pool.withdraw();
                }}
              >
                {tr("Отвязать все компьютеры ({0})", stats.owned)}
              </button>
            )}
            {failure}
          </>
        )}
        <h3>{tr("Вклад сообщества")}</h3>
        {!stats.top.length ? (
          <p>{tr("Рейтинг появится после первой благодарности.")}</p>
        ) : (
          <ol>
            {stats.top.map((entry, i) => (
              <li key={i}>
                <b>{i + 1}</b>
                <span>
                  {entry.name}
                  <small>{tr("{0} токенов", fmt(entry.tokens))}</small>
                </span>
                <strong>✧ {fmt(entry.points)}</strong>
              </li>
            ))}
          </ol>
        )}
        <small>
          {tr(
            "Учтены токены ответов другим ученикам по данным компьютеров. Вопросы и проверки темы не учитываются.",
          )}
        </small>
      </div>
    );
  return (
    <>
      <div className="teacher-history edu-practice" role="log">
        {!turns.length && (
          <>
            {network}
            <p>
              {tr(
                "Разговор не виден залу. Компьютер, который отвечает, получает вопрос и до двух последних реплик с ответами. Не указывайте личные данные.",
              )}
            </p>
            {login}
            {mine && (
              <div className="teacher-prompts">
                {starters.map((q) => (
                  <button key={q} disabled={busy} onClick={() => pool.edit(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {turns.map((t, i) => (
          <article key={t.id} ref={i === turns.length - 1 ? last : null}>
            <strong>{t.question}</strong>
            <small>
              {t.official ? tr("Узел Ekza") : tr("Ответ добровольца")} · {tr("ИИ может ошибаться")}
            </small>
            <p>{t.answer}</p>
            {t.eligible && i === turns.length - 1 && (
              <button className="edu-thank" onClick={() => pool.thank(t.id)}>
                ✧ {tr("Полезно · поблагодарить")}
              </button>
            )}
            {t.credited !== undefined && (
              <small>
                {t.credited
                  ? tr("Спасибо! Автору начислено одно очко.")
                  : tr("Дневной лимит благодарностей достигнут.")}
              </small>
            )}
          </article>
        ))}
      </div>
      {mine && (
        <footer>
          <label className="edu-opt">
            <input
              type="checkbox"
              checked={community}
              disabled={busy}
              onChange={(e) => {
                if (!turns.length || confirm(tr("При смене сети начнётся новый разговор. Продолжить?")))
                  pool.consent(e.target.checked);
              }}
            />
            {tr("Разрешаю передавать беседу компьютерам добровольцев")}
          </label>
          {busy ? (
            <div>
              <small role="status">{activity[progress]}</small>
              <button onClick={pool.cancel}>{tr("Отменить")}</button>
            </div>
          ) : (
            <>
              {available === 0 && <small>{errors.offline}</small>}
              <textarea
                placeholder={tr("Задайте вопрос по теме")}
                rows={2}
                maxLength={500}
                value={draft}
                onChange={(e) => pool.edit(e.target.value)}
                onKeyDown={(e) => {
                  if (available && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.blur();
                    pool.ask();
                  }
                }}
              />
              <div>
                <button onClick={pool.forget} disabled={!turns.length && !draft}>
                  {tr("Новая беседа")}
                </button>
                <button className="primary" onClick={pool.ask} disabled={!available || !draft.trim()}>
                  {tr("Спросить")}
                </button>
              </div>
            </>
          )}
          {failure}
        </footer>
      )}
    </>
  );
}
