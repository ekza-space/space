import { tr, locale } from "../../i18n";
import type { Snapshot, Receipt } from "./api";

export function statusLabel(status: Receipt["status"]) {
  return {
    saved: tr("Сохранено"),
    ready: tr("На просмотре"),
    failed: tr("Возврат"),
    pending: tr("В работе"),
    declined: tr("Отклонено"),
  }[status];
}

export function Bill({ value }: { value: Receipt }) {
  if (value.nodeId === "preset") return <p>{tr("Шаблон без модели. Кредиты не списаны.")}</p>;
  const reserved = value.status === "pending" ? 10 : value.status === "ready" ? 4 : 0;
  const refund = 10 - value.gpuCredits - value.authorCredits - reserved;
  return (
    <dl className="bill">
      <div>
        <dt>{tr("Вход / выход")}</dt>
        <dd>{value.inputTokens === null ? "—" : value.inputTokens + " / " + value.outputTokens}</dd>
      </div>
      <div>
        <dt>
          {tr("Вычисления")} · {value.nodeName}
        </dt>
        <dd>+{value.gpuCredits}</dd>
      </div>
      <div>
        <dt>
          {tr("Автор")} · {value.author}
        </dt>
        <dd>+{value.authorCredits}</dd>
      </div>
      <div>
        <dt>{reserved ? tr("В резерве") : tr("Возврат плательщику")}</dt>
        <dd>{reserved || refund}</dd>
      </div>
    </dl>
  );
}

function exportLedger(state: Snapshot) {
  // Do not export the character output or any room contents with the accounting data.
  const entries = state.history.map(({ say, props, ...event }) => event);
  const data = {
    format: "ekza.studio.usage.v1",
    exportedAt: new Date().toISOString(),
    pilot: true,
    unit: "test-credit",
    account: state.me.id,
    entries,
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  link.download = "ekza-usage-" + data.exportedAt.slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

export default function History({ state, open }: { state: Snapshot; open: (r: Receipt) => void }) {
  const paid = new Map<string, { name: string; input: number; output: number; spent: number }>();
  for (const r of state.history) {
    if (r.payerId !== state.me.id || r.nodeId === "preset" || r.inputTokens == null || r.outputTokens == null)
      continue;
    const total = paid.get(r.characterId) ?? { name: r.characterName, input: 0, output: 0, spent: 0 };
    total.input += r.inputTokens;
    total.output += r.outputTokens;
    total.spent += r.gpuCredits + r.authorCredits;
    paid.set(r.characterId, total);
  }
  return (
    <section className="flow">
      <div>
        <span className="kicker">{tr("Тестовые кредиты")}</span>
        <h2>{tr("История")}</h2>
      </div>
      <div className="summary">
        <span>
          {tr("За героев")}
          <b>+{state.me.earnedAuthor}</b>
        </span>
        <span>
          {tr("За GPU")}
          <b>+{state.me.earnedGpu}</b>
        </span>
      </div>
      <small>
        {tr("На поддержку героев")} · {state.me.reserved}
      </small>
      <p>{tr("Кредиты можно тратить на новые эскизы в этой студии. Вывода и обмена нет.")}</p>
      {paid.size > 0 && (
        <div>
          <h3>{tr("Мои расходы по героям")}</h3>
          <small>{tr("Токены на входе и выходе по данным узлов")}</small>
          <dl className="bill">
            {[...paid].map(([id, t]) => (
              <div key={id}>
                <dt>
                  {t.name} · {id.slice(0, 6)}
                </dt>
                <dd>
                  {t.input} / {t.output} · {t.spent} {tr("кр.")}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {state.history.length > 0 && (
        <button onClick={() => exportLedger(state)}>{tr("Скачать историю без реплик")} · JSON</button>
      )}
      {!state.history.length && <h3>{tr("Здесь появятся первые запросы")}</h3>}
      {state.history.map((r) => (
        <details className="entry" key={r.id}>
          <summary>
            <b>{r.characterName}</b> · {statusLabel(r.status)}
            <small>
              {new Date(r.createdAt).toLocaleString(locale)} · {r.model}
            </small>
          </summary>
          <p>
            {tr("Игрок")} · {r.player}
          </p>
          {r.nodeId !== "preset" && (
            <p>
              {tr("Плательщик")} · {r.payer}
            </p>
          )}
          <Bill value={r} />
          {r.playerId === state.me.id && r.props?.length ? (
            <button onClick={() => open(r)}>{tr("Открыть эскиз")}</button>
          ) : null}
          <small>#{r.id}</small>
        </details>
      ))}
    </section>
  );
}
