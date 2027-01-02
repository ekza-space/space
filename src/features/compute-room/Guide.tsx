import { ComputerLink, UnlinkComputers, volunteerCommand } from "../teachers/ComputerLink";
import { MODEL } from "../../../scripts/teachers/model.mjs";
import { Contribution, Admission } from "../teachers/Contribution";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { tr, locale, language } from "../../i18n";
import { useEkza } from "../ekza/store";
import { HubSignIn } from "../ekza/HubSignIn";
import type { Education } from "../teachers/education";
import "./guide.css";

function Command({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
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

function SharedGpu() {
  const options = [
    ["education", tr("Учебные миры")],
    ["studio", tr("Мастерская персонажей")],
    ["guide", "Orbit Kitten · Compute"],
    ["guest", tr("Гости Kepos")],
  ];
  const [selected, setSelected] = useState<string[]>([]);
  const start = ["node ekza-gpu-manager.mjs start", ...selected].join(" ");
  return (
    <details className="cr-private cr-sharing">
      <summary>{tr("Одна GPU для нескольких приложений")}</summary>
      <p>{tr("macOS и Linux · Node.js 22.13+. Менеджер запускает одну генерацию за раз. Личный Kepos получает следующий свободный слот.")}</p>
      <a className="cr-download" download="ekza-gpu-manager.mjs" href="/ekza-gpu-manager.mjs">
        ↓　{tr("Скачать")} ekza-gpu-manager.mjs
      </a>
      <fieldset>
        <legend>{tr("Кому ещё разрешить вычисления на этом ПК")}</legend>
        {options.map(([kind, label]) => (
          <label key={kind}>
            <input
              type="checkbox"
              checked={selected.includes(kind)}
              onChange={(event) => {
                const checked = event.currentTarget.checked;
                setSelected((items) => checked ? [...items, kind] : items.filter((item) => item !== kind));
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <p>{tr("Выбор меняет команду запуска. Привязка в каждом приложении остаётся отдельной. Остановите прежние программы и запустите менеджер в папке загрузки.")}</p>
      <Command key={start} command={start} />
      <p>{tr("В каждом другом терминале перед запуском обновлённой программы выполните команду ниже. Старые версии не соблюдают лимит.")}</p>
      <Command command="export EKZA_GPU_SHARED=1" />
      <p>{tr("Проверить занятость и очередь можно локально. Для паузы замените status на pause, для продолжения — на resume.")}</p>
      <Command command="node ekza-gpu-manager.mjs status" />
      <a href="https://github.com/ekza-space/space/blob/main/docs/compute/shared-gpu.md" target="_blank" rel="noopener noreferrer">
        {tr("Настройка и восстановление")} ↗
      </a>
    </details>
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
        <a className="cr-download" href={"/compute?lang=" + language} target="_blank" rel="noopener noreferrer">
          Ekza Compute · {tr("Connect a GPU to Orbit Kitten")} ↗
        </a>
        <SharedGpu />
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
            <Command command={volunteerCommand("all", true)} />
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
                <ComputerLink pool={pool} label={tr("Привязать")} />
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
                <UnlinkComputers pool={pool} />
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
