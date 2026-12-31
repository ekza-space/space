import { MODEL } from "../../../scripts/teachers/model.mjs";
import { Contribution, Admission } from "../teachers/Contribution";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { tr, locale } from "../../i18n";
import { useEkza } from "../ekza/store";
import { HubSignIn } from "../ekza/HubSignIn";
import type { Education } from "../teachers/education";
import "./guide.css";

function Command() {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const command = "node ekza-education.cjs all " + MODEL + " 60 --gpu";
  return (
    <>
      <div className="cr-command">
        <code>{command}</code>
        <button
          type="button"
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
        <details className="cr-private">
          <summary>{tr("Личный GPU для Kepos")}</summary>
          <p>{tr("Войдите в Kepos через Ekza и нажмите «Подключить GPU». Запустите kepos-gpu.mjs на своём компьютере с Ollama и Node.js 22.13+. Код действует пять минут. Введите его в Kepos и подтвердите свой аккаунт в терминале.")}</p>
          <p>{tr("По умолчанию доступ есть только у вас. Можно пригласить друзей или открыть временный чат для сообщества Kepos. Владелец компьютера может видеть сообщения. Для образовательных миров нужна отдельная регистрация ниже.")}</p>
          <a className="cr-download" href="https://kepos.ekza.io/" target="_blank" rel="noopener noreferrer">
            {tr("Открыть Kepos")} ↗
          </a>
          <h3>{tr("Другой вариант · Tailscale")}</h3>
          <p>{tr("Откройте Kepos с телефона через Tailscale. Вопросы обрабатывает только ваш компьютер. Они не попадают в общий пул и не приносят очков.")}</p>
          <p>{tr("На Linux с Node.js 22.13+ запустите Ollama с Gemma 4 26B и соберите Kepos. Войдите в Tailscale на обоих устройствах под одной учётной записью с MagicDNS.")}</p>
          <a className="cr-download" download="ekza-gpu.mjs" href="/ekza-gpu.mjs">
            ↓　{tr("Скачать")} ekza-gpu.mjs
          </a>
          <p>{tr("В папке загрузки укажите путь к собранному Kepos. Оставьте процесс запущенным.")}</p>
          <code>node ekza-gpu.mjs /path/to/vibe-reactor-console</code>
          <p>{tr("Во втором терминале получите адрес и одноразовый код на пять минут. Откройте адрес на телефоне. Для отключения всех устройств остановите первый процесс.")}</p>
          <code>node ekza-gpu.mjs --code</code>
          <a href="https://github.com/wotori/vibe-reactor-console#ekza-gpu" target="_blank" rel="noopener noreferrer">
            {tr("Сборка Kepos и подключение")} ↗
          </a>
        </details>
        <section className="cr-reward">
          <h3>{tr("Вклад в обучение")}</h3>
          <p>
            {tr(
              "Рейтинг учитывает выходные токены принятых ответов другим ученикам. По каждой модели видны число ответов и токены. Благодарности считаются отдельно.",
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
          {mine && <Contribution score={mine} />}
        </section>
        <Admission pending={stats?.pending ?? 0} />
        <div className="cr-owner">
          {mine ? (
            <button type="button" onClick={() => pairing.current?.scrollIntoView({ block: "start" })}>
              <span>@{account?.account.handle || account?.account.username}</span>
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
                "Установите Node.js 22 или новее и Ollama. Сейчас поддерживается только одна сборка Gemma 4 26B. Установите её командой",
              )}
            </p>
            <code style={{ userSelect: "all", overflowWrap: "anywhere" }}>ollama pull {MODEL}</code>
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
              {tr("Выполните команду в папке загрузки. Сеанс длится 60 минут. Для остановки нажмите Ctrl+C.")}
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
                "После допуска компьютер сможет получать вопросы учеников и расходовать электроэнергию. Ник и вклад видны в рейтинге.",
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
