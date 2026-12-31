import { useState } from "react";
import { tr } from "../../i18n";
import { post, type Snapshot } from "./api";

type Props = {
  state: Snapshot;
  run: (fn: () => Promise<void>) => void;
};

export default function Connect({ state, run }: Props) {
  const [npc, choose] = useState(state.roomsEnabled);
  const [nvidia, report] = useState(false);
  const [slots, limit] = useState(2);
  const [name, setName] = useState(state.me.name);
  const [token, setToken] = useState("");
  const [copied, setCopied] = useState(false);
  return (
    <section className="flow">
      <div>
        <div className="kicker">{tr("Локальная студия")}</div>
        <h2>{tr("Мой вклад")}</h2>
      </div>
      <section className="gpu-setup flow">
        <h3>{tr("Подключить свой компьютер")}</h3>
        {state.roomsEnabled && (
          <div className="choices" role="group" aria-label={tr("Тип задач")}>
            <button aria-pressed={npc} onClick={() => choose(true)}>
              {tr("Герои")}
            </button>
            <button aria-pressed={!npc} onClick={() => choose(false)}>
              {tr("Эскизы")}
            </button>
          </div>
        )}
        {npc ? (
          <>
            <div className="slots">
              <b>{tr("Лимит героев")}</b>
              <div className="choices" role="group" aria-label={tr("Лимит героев")}>
                {[1, 2, 3].map((n) => (
                  <button key={n} aria-pressed={slots === n} onClick={() => limit(n)}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <label className="gpu-opt-in">
              <input type="checkbox" checked={nvidia} onChange={(e) => report(e.target.checked)} />
              {tr("Показывать загрузку NVIDIA GPU 0")}
            </label>
            <p>
              {tr(
                "Узел обрабатывает один запрос за раз. Чтобы изменить лимит, перезапустите программу с новой командой."
              )}
            </p>
            <p>
              {tr(
                "С согласия гостя вы увидите текущий вопрос и публичный профиль героя. История чата останется в студии. Имя узла и модель видны участникам."
              )}
            </p>
          </>
        ) : (
          <p>
            {tr(
              "За каждый проверенный эскиз ваш узел получает 6 тестовых кредитов. Участники увидят имя узла и модель."
            )}
          </p>
        )}
        <p>
          {tr(
            "В каталоге проекта на компьютере с Ollama и gemma3:4b запустите команду. Вставьте ключ в терминал. Для остановки нажмите Ctrl+C."
          )}
        </p>
        <code>
          {npc && `EKZA_NPC_SLOTS=${slots} EKZA_NPC_ONLY=1 ${nvidia ? "EKZA_NPC_GPU_INDEX=0 " : ""}`}npm run
          characters:worker -- --pair
        </code>
        {token ? (
          <button
            className="primary"
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(token);
                setCopied(true);
              })
            }
          >
            {copied ? tr("Ключ скопирован") : tr("Скопировать ключ")}
          </button>
        ) : (
          <button
            className="primary"
            onClick={() =>
              run(async () => {
                const result = await post<{ key: string }>("pair");
                setToken(result.key);
                setCopied(false);
              })
            }
          >
            {state.paired ? tr("Заменить ключ") : tr("Создать ключ подключения")}
          </button>
        )}
        {state.paired && (
          <button
            onClick={() =>
              run(async () => {
                await post("unpair");
                setToken("");
              })
            }
          >
            {tr("Отключить узел")}
          </button>
        )}
        <small>
          {tr(
            "Ключ действует до отключения или перезапуска студии. Держите его в секрете. Для другого ПК нужен защищённый туннель к этой студии."
          )}
        </small>
      </section>
      <h3>{tr("Мой профиль")}</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await post("profile", { name });
          });
        }}
      >
        <label>
          {tr("Имя для новых работ")}
          <span className="inline">
            <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={32} />
            <button disabled={!name.trim() || name.trim() === state.me.name}>{tr("Сохранить")}</button>
          </span>
        </label>
      </form>
      <p>{tr("Профиль привязан к этому браузеру. Имя будет видно другим участникам студии.")}</p>
      <h3>{tr("Узлы для эскизов")}</h3>
      {state.nodes.map((n) => (
        <div key={n.id} className="node">
          <span>
            <b>{n.name}</b>
            <small>
              {n.model} · {n.busy ? tr("В работе") : tr("В сети")}
            </small>
          </span>
          <strong>+{n.earned}</strong>
        </div>
      ))}
      {!state.nodes.length && <p>{tr("Пока нет подключённых компьютеров.")}</p>}
    </section>
  );
}
