import { useEffect, useState } from "react";
import { language, locale, tr } from "../../i18n";
import { post } from "./api";
import "./nodeStats.css";

type Counters = { messages: number; visitors: number; inputTokens: number; outputTokens: number };
type Report = Counters & {
  residents: number;
  failed: number;
  discarded: number;
  busy: number;
  avgMs: number | null;
  p95Ms: number | null;
  load: number;
  eligible: number;
  byResident: (Counters & { id: string; name: string })[];
};
type Machine = {
  id: string;
  name: string;
  model: string;
  slots: number;
  used: number;
  busy: boolean;
  online: boolean;
  retryMs?: number;
  vramBytes: number | null;
  gpuPercent?: number;
  mine: boolean;
  shared: boolean;
  stats?: Report;
};

const count = new Intl.NumberFormat(locale);
const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
const seconds = (ms: number | null) => (ms == null ? "—" : tr("{0} с", decimal.format(ms / 1000)));

function Usage({ stats }: { stats: Report }) {
  return (
    <>
      <div className="ns-period">{tr("За 30 дней")}</div>
      <dl className="ns-totals">
        <div>
          <dt>{tr("Ответы")}</dt>
          <dd>{count.format(stats.messages)}</dd>
        </div>
        <div>
          <dt>{tr("Профили гостей")}</dt>
          <dd>{count.format(stats.visitors)}</dd>
        </div>
        <div>
          <dt>{tr("Герои")}</dt>
          <dd>{count.format(stats.residents)}</dd>
        </div>
      </dl>
      <details>
        <summary>{tr("Время ответа и вклад")}</summary>
        <dl className="bill">
          <div>
            <dt>{tr("В среднем")}</dt>
            <dd>{seconds(stats.messages ? stats.avgMs : null)}</dd>
          </div>
          <div>
            <dt>{tr("95% ответов за")}</dt>
            <dd>{seconds(stats.messages ? stats.p95Ms : null)}</dd>
          </div>
          <div>
            <dt>{tr("Токены на входе")}</dt>
            <dd>{count.format(stats.inputTokens)}</dd>
          </div>
          <div>
            <dt>{tr("Токены на выходе")}</dt>
            <dd>{count.format(stats.outputTokens)}</dd>
          </div>
          <div>
            <dt>{tr("Пропущено из-за нагрузки")}</dt>
            <dd>{count.format(stats.busy)}</dd>
          </div>
          <div>
            <dt>{tr("Ошибки генерации")}</dt>
            <dd>{count.format(stats.failed)}</dd>
          </div>
          <div>
            <dt>{tr("Ответы без доставки")}</dt>
            <dd>{count.format(stats.discarded)}</dd>
          </div>
          <div>
            <dt>{tr("Зачтённые встречи")}</dt>
            <dd>{count.format(stats.eligible)}</dd>
          </div>
        </dl>
        <small>
          {tr("За сутки по UTC учитывается одна встреча героя с каждым сторонним профилем. Выплат пока нет.")}
        </small>
        {!!stats.byResident.length && (
          <table>
            <thead>
              <tr>
                <th>{tr("Персонаж")}</th>
                <th>{tr("Ответы")}</th>
                <th>{tr("Профили")}</th>
                <th>{tr("Токены")}</th>
              </tr>
            </thead>
            <tbody>
              {stats.byResident.map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    <bdi>{row.name}</bdi>
                  </th>
                  <td>{count.format(row.messages)}</td>
                  <td>{count.format(row.visitors)}</td>
                  <td>{count.format(row.inputTokens + row.outputTokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <small>
          {tr(
            "Считаем доставленные ответы и разные профили браузера. Токены включают все замеренные попытки."
          )}
        </small>
      </details>
    </>
  );
}

function NodeCard({ node }: { node: Machine }) {
  const { name, model, online, busy, retryMs, slots, used, stats, vramBytes } = node;
  const resting = (retryMs ?? 0) > 0;
  const state = !online ? "offline" : busy || resting ? "waiting" : "ready";
  return (
    <article data-state={state}>
      <div className="ns-line">
        <div>
          <h3>
            <bdi>{name}</bdi>
          </h3>
          <small>
            {node.mine ? tr("Мой узел") : node.shared ? tr("Узел участника") : tr("Локальная студия")} ·{" "}
            <bdi>{online ? model : tr("Модель · {0}", model)}</bdi>
          </small>
        </div>
        <span className="ns-status">
          {!online
            ? tr("Нет связи")
            : busy
              ? tr("В работе")
              : resting
                ? tr("Пауза · {0} с", Math.ceil((retryMs ?? 0) / 1000))
                : tr("В сети")}
        </span>
      </div>
      <div className="ns-meters">
        <div>
          <div className="ns-line">
            <span>{tr("Места героев")}</span>
            <b>
              {used} / {slots || "—"}
            </b>
          </div>
          <div className="ns-track" aria-hidden>
            {Array.from({ length: slots || 1 }, (_, i) => (
              <i key={i} data-used={i < used} />
            ))}
          </div>
        </div>
        {stats && (
          <div>
            <div className="ns-line">
              <span>{tr("Занятость · 60 с")}</span>
              <b>{stats.load}%</b>
            </div>
            <div className="ns-track" aria-hidden>
              <i style={{ width: stats.load + "%" }} />
            </div>
          </div>
        )}
      </div>
      {online && node.gpuPercent != null && (
        <small>{tr("Загрузка видеокарты · {0}%", node.gpuPercent)}</small>
      )}
      {online && vramBytes != null && (
        <small>{tr("Видеопамять модели · {0} ГиБ", decimal.format(vramBytes / 2 ** 30))}</small>
      )}
      {stats && <Usage stats={stats} />}
    </article>
  );
}

export default function NodeStats() {
  const [nodes, update] = useState<Machine[]>();
  const [offline, fail] = useState(false);
  useEffect(() => {
    let active = true;
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const data = await post<{ nodes: Machine[] }>("resident/fleet");
        if (active) {
          update(data.nodes);
          fail(false);
        }
      } catch {
        if (active) fail(true);
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 4500);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return (
    <section className="node-stats" aria-labelledby="ns-title">
      <div className="ns-line ns-heading">
        <div>
          <div className="kicker">{tr("Portal Hall")}</div>
          <h1 id="ns-title">{tr("GPU для героев")}</h1>
        </div>
        <a className="soft" href={"/characters.html?room=workshop&lang=" + language}>
          {tr("Мастерская")} ↗
        </a>
      </div>
      {offline ? (
        <p role="status">{tr("Нет связи. Проверяем подключение…")}</p>
      ) : !nodes ? (
        <p role="status">{tr("Загрузка…")}</p>
      ) : nodes.length ? (
        <>
          {nodes.map((node) => (
            <NodeCard key={node.id} node={node} />
          ))}
          <p>
            {tr(
              "Занятость показывает, какую часть последней минуты узел потратил на завершённые запросы героев. Аппаратная загрузка GPU может отличаться."
            )}
          </p>
        </>
      ) : (
        <p>
          {tr("Подключите компьютер для разговоров с героями. Здесь появятся нагрузка и история ответов.")}
        </p>
      )}
    </section>
  );
}
