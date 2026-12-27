import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { tr, locale } from "../../i18n";
import { useEkza } from "../ekza/store";
import { HubSignIn } from "../ekza/HubSignIn";
import type { Education } from "../teachers/education";
import "./guide.css";

function Command() {
  const [model, edit] = useState("");
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const name = model.trim();
  // Only a model name goes into the command. Do not copy shell syntax from pasted text.
  const valid = /^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,179}$/.test(name);
  const command = "node ekza-education.cjs all " + (valid ? name : "MODEL") + " 60 --gpu";
  return (
    <>
      <label htmlFor="cr-model">{tr("Имя модели из ollama list")}</label>
      <input
        id="cr-model"
        autoCapitalize="none"
        spellCheck={false}
        value={model}
        placeholder="MODEL"
        maxLength={180}
        onChange={(e) => {
          edit(e.target.value);
          setCopied(false);
          setManual(false);
        }}
      />
      {name && !valid && (
        <p role="alert">{tr("Укажите только имя модели, без пробелов и команды запуска.")}</p>
      )}
      <div className="cr-command">
        <code>{command}</code>
        <button
          type="button"
          disabled={!valid}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(command);
              setCopied(true);
            } catch {
              setManual(true);
            }
          }}
        >
          {copied ? tr("Скопировано") : tr("Копировать")}
        </button>
      </div>
      {manual && <p>{tr("Выделите команду и скопируйте вручную.")}</p>}
    </>
  );
}

export default function Guide({ pool, close }: { pool: Education; close: () => void }) {
  const { stats, notice, error, online } = useSyncExternalStore(pool.subscribe, pool.snapshot);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    if (!online) return;
    const timer = setInterval(pool.refresh, 6000);
    return () => clearInterval(timer);
  }, [pool, online]);
  const mine = stats?.mine;
  const { account } = useEkza();
  const pairing = useRef<HTMLLIElement>(null);
  return (
    <dialog
      className="cr-guide"
      ref={ref}
      aria-labelledby="cr-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <div>
            <span>EKZA / COMPUTE</span>
            <h2 id="cr-title">{tr("Как подключить GPU")}</h2>
          </div>
          <button onClick={close} aria-label={tr("Закрыть")}>
            ×
          </button>
        </header>
        <section className="cr-reward">
          <h3>{tr("Очки просветления")}</h3>
          <p>
            {tr(
              "За ответы другим ученикам учитываются токены. Отметка «Полезно» даёт +1 очко в рейтинге, до 10 очков от одного ученика за сутки. За подключение и свои вопросы очков нет.",
            )}
          </p>
          {mine && (
            <div className="cr-totals" role="status">
              <span>{tr("Мой вклад")}</span>
              <b data-points={mine.points}>
                {tr("Очки")} {mine.points.toLocaleString(locale)}
              </b>
              <b data-tokens={mine.tokens}>{tr("{0} токенов", mine.tokens.toLocaleString(locale))}</b>
            </div>
          )}
        </section>
        <div className="cr-owner">
          {mine ? (
            <button type="button" onClick={() => pairing.current?.scrollIntoView({ block: "start" })}>
              <span>@{account?.account.username}</span>
              <b>{tr("Привязать компьютер")} ↓</b>
            </button>
          ) : stats ? (
            <HubSignIn />
          ) : (
            <p role="status">{tr("Подключаемся к сети обучения…")}</p>
          )}
        </div>
        <ol>
          <li>
            <h3>{tr("Подготовьте компьютер")}</h3>
            <p>
              {tr(
                "Установите Node.js 22 или новее и Ollama. Запустите Ollama с локальной моделью для чата. В терминале проверьте список моделей командой ollama list.",
              )}
            </p>
            <div className="cr-resources">
              <a href="https://nodejs.org/en/download" target="_blank" rel="noopener noreferrer">
                Node.js ↗
              </a>
              <a href="https://ollama.com/download" target="_blank" rel="noopener noreferrer">
                Ollama ↗
              </a>
            </div>
          </li>
          <li>
            <h3>{tr("Запустите программу Ekza")}</h3>
            <a className="cr-download" download="ekza-education.cjs" href="/ekza-education.cjs">
              ↓　{tr("Скачать")} ekza-education.cjs
            </a>
            <p>
              {tr(
                "Введите имя модели ниже и выполните команду в папке загрузки. Сеанс длится 60 минут. Для остановки нажмите Ctrl+C.",
              )}
            </p>
            <Command />
            <p>
              {tr(
                "Флаг --gpu включает подсчёт карт NVIDIA через nvidia-smi. Без него можно помогать и получать очки, но карта не появится на табло.",
              )}
            </p>
          </li>
          <li ref={pairing}>
            <h3>{tr("Привяжите компьютер к профилю")}</h3>
            <p>
              {tr(
                "Если служба Ekza уже установлена, выполните ekza-education login на этом ПК или ekza-education login --ssh в SSH-терминале. Подтвердите вход в браузере. Вводить код здесь не потребуется.",
              )}
            </p>
            <p>
              {tr(
                "Войдите в Ekza и введите код из своего терминала в течение 5 минут. Не передавайте код другим. Привязка действует 90 дней, в том числе после перезапуска программы.",
              )}
            </p>
            <p>
              {tr(
                "Компьютер будет получать вопросы учеников и расходовать электроэнергию. Ник и вклад видны в рейтинге.",
              )}
            </p>
            {mine ? (
              <div className="cr-pair">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const field = e.currentTarget.elements.namedItem("code") as HTMLInputElement;
                    pool.link(field.value, true);
                    field.value = "";
                  }}
                >
                  <input
                    type="password"
                    autoComplete="off"
                    name="code"
                    aria-label={tr("Код из терминала")}
                    placeholder={tr("Код из терминала")}
                    minLength={16}
                    maxLength={16}
                    pattern="[0-9a-fA-F]{16}"
                    required
                  />
                  <button type="submit">{tr("Привязать")}</button>
                </form>
                {error && (
                  <p role="alert">
                    {error === "code"
                      ? tr("Проверьте код, срок действия и выбранный мир.")
                      : error === "registry_full"
                        ? tr(
                            "Достигнут лимит в три устройства. Отвяжите компьютеры перед новой регистрацией.",
                          )
                        : error === "busy"
                          ? tr("Уже подключено три компьютера.")
                          : tr("Не удалось подключиться. Попробуйте ещё раз.")}
                  </p>
                )}
                <p role="status">
                  {stats.owned
                    ? tr("Подключено компьютеров · {0}", String(stats.owned))
                    : notice
                      ? tr("Сеанс завершён.")
                      : tr("Пока нет подключённых компьютеров.")}
                </p>
              </div>
            ) : (
              <button type="button" className="cr-jump" onClick={() => ref.current?.scrollTo({ top: 0 })}>
                {tr("Sign in with email")} ↑
              </button>
            )}
            {stats && stats.registered > 0 && (
              <div className="cr-registered">
                <span>{tr("Зарегистрировано устройств · {0}", String(stats.registered))}</span>
                <button
                  onClick={() => {
                    if (confirm(tr("Отключить все добровольные подключения и отвязать свой профиль?")))
                      pool.withdraw();
                  }}
                >
                  {tr("Отвязать все компьютеры")}
                </button>
              </div>
            )}
            <p>
              {tr(
                "Задания поступают, когда ученики разрешают помощь добровольцев. Вклад обновляется автоматически.",
              )}
            </p>
          </li>
        </ol>
      </div>
    </dialog>
  );
}
