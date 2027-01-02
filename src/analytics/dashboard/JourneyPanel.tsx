import type { Report } from "./data";
import { journeySummary, retention, share, type Cohort } from "./journey";
import { date, number, t } from "./labels";
import "./journey.css";

type Summary = NonNullable<ReturnType<typeof journeySummary>>;

const labels = {
  open: t("Открыли ekza.io", "Opened ekza.io", "打开 ekza.io"),
  depart: t("Перешли в Space", "Followed Space link", "点击进入 Space"),
  arrive: t("Открыли Space", "Opened Space", "打开 Space"),
  ready: t("Мир загружен", "World ready", "世界已就绪"),
  minute: t("60 с активности", "60 s active", "活跃 60 秒"),
};
const empty = t("За этот период данных пока нет", "No data for this period yet", "本时段暂无数据");
function percent(n?: number) {
  if (n === undefined) return "—";
  return (n > 0 && n < 0.1 ? "<" + number(0.1) : number(n)) + "%";
}

function Funnel({ stats }: { stats: Summary }) {
  return (
    <>
      {stats.open ? (
        <table className="journey-table">
          <thead>
            <tr>
              <th>{t("Шаг", "Step", "步骤")}</th>
              <th>{t("Визиты", "Visits", "访问")}</th>
              <th>{t("От старта", "Of opens", "占打开量")}</th>
              <th>{t("Не дошли", "Drop-off", "流失")}</th>
            </tr>
          </thead>
          <tbody>
            {stats.steps.map(({ key, count, retained, lost, loss }) => (
              <tr key={key}>
                <td>
                  {labels[key]}
                  <div className="track" aria-hidden="true">
                    <i style={{ width: Math.min(100, retained ?? 0) + "%" }} />
                  </div>
                </td>
                <td>{number(count)}</td>
                <td>{percent(retained)}</td>
                <td className={lost && lost === stats.largestLoss ? "journey-loss" : undefined}>
                  {lost === undefined ? "—" : <>{number(lost)} <small>{percent(loss)}</small></>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p>{t("Открытий ekza.io пока нет", "No ekza.io visits recorded yet", "尚未记录到 ekza.io 访问")}</p>}
      <div className="journey-modes">
        <span>{t("3D-тур", "3D tour", "3D 导览")} <b>{number(stats.tour)}</b></span>
        <span>{t("Классический сайт", "Classic site", "经典网站")} <b>{number(stats.classic)}</b></span>
      </div>
      <p>{t(
        "Один визит может включать оба режима. Шаги связываем в течение 30 минут. Потери считаем от предыдущего шага, последние визиты ещё в процессе.",
        "Visits can include both modes. We match steps for 30 minutes. Drop-off is relative to the previous step and includes visits still in progress.",
        "一次访问可包含两种模式。步骤匹配窗口为 30 分钟，流失相对上一步计算，包含尚未完成的访问。",
      )}</p>
    </>
  );
}

function Launches({ stats }: { stats: Summary }) {
  const ms = stats.averageMs;
  const mean = ms === undefined ? "—" : ms < 1000
    ? number(Math.round(ms)) + t(" мс", " ms", " 毫秒")
    : number(ms / 1000) + t(" с", " s", " 秒");
  return (
    <div className="journey-cut">
      <h3>{t("Все запуски Space", "All Space launches", "所有 Space 启动")}</h3>
      <dl className="journey-launch">
        <div>
          <dt>{t("Запуски", "Starts", "启动")}</dt>
          <dd>{number(stats.starts)}</dd>
        </div>
        <div>
          <dt>{t("Мир готов", "Playable", "已就绪")}</dt>
          <dd>{number(stats.playable)} <small>{percent(share(stats.playable, stats.starts))}</small></dd>
        </div>
        <div>
          <dt>{t("С ошибкой", "Had errors", "出现错误")}</dt>
          <dd>{number(stats.errors)}</dd>
        </div>
        <div>
          <dt>{t("В среднем", "Mean load", "平均加载")}</dt>
          <dd>{mean}</dd>
        </div>
        <div>
          <dt>{t("Дольше 10 с", "Over 10 s", "超过 10 秒")}</dt>
          <dd>{number(stats.slow)} <small>{percent(stats.slowShare)}</small></dd>
        </div>
      </dl>
      <p>{t(
        "Включая прямые входы. Время и доля медленных загрузок — среди успешных запусков.",
        "Includes direct visits. Load time and slow share use playable launches only.",
        "包含直接访问。加载时间和慢启动比例仅统计成功启动。",
      )}</p>
    </div>
  );
}

function Returns({ rows }: { rows: Cohort[] }) {
  return (
    <div className="journey-cut">
      <h3>{t("Возвращаемость", "Retention", "留存率")} <small>{t("30 дней · UTC", "30 days · UTC", "30 天 · UTC")}</small></h3>
      <div className="journey-rates">
        {(["d1", "d7"] as const).map(key => {
          const { first, returned, percent: rate } = retention(rows, key);
          return (
            <div key={key}>
              <b>{key.toUpperCase()}</b>
              <strong>{percent(rate)}</strong>
              <small>{first ? number(returned) + " / " + number(first)
                : t("Ждём данных", "Awaiting data", "等待数据")}</small>
            </div>
          );
        })}
      </div>
      <p>{t(
        "Вернулись ровно через 1 или 7 дней после первого визита. Используем полные пары дней за 30 дней независимо от фильтра. Пропуски не считаем нулями.",
        "Returned exactly 1 or 7 days after a first visit. Only complete pairs of days in the last 30 days count, regardless of filter. Missing data is excluded.",
        "首次访问后的第 1 天或第 7 天再次访问。仅统计最近 30 天内数据完整的日期对，不受时间筛选影响，缺失数据不计为零。",
      )}</p>
      {rows.length > 0 && (
        <details>
          <summary>{t("По дате первого визита", "By first visit date", "按首次访问日期")}</summary>
          <table className="journey-table">
            <thead>
              <tr>
                <th>{t("Дата", "Date", "日期")}</th>
                <th>{t("Новые", "New", "新增")}</th>
                <th>D1</th><th>D7</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].sort((a, b) => b.day - a.day).map(row => (
                <tr key={row.day}>
                  <td>{date(row.day * 86400000)}</td>
                  <td>{number(row.first)}</td>
                  <td>{row.d1 == null ? "—" : percent(share(row.d1, row.first))}</td>
                  <td>{row.d7 == null ? "—" : percent(share(row.d7, row.first))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

export function JourneyPanel({ report }: { report: Report }) {
  const stats = journeySummary(report.hours);
  return (
    <div className="journey-grid">
      <section className="card">
        <div className="line">
          <h2>ekza.io → Space</h2>
          {stats && <small>{number(stats.observed)} {t("ч с данными", "h with data", "个小时有数据")}</small>}
        </div>
        {stats ? <><Funnel stats={stats} /><Launches stats={stats} /></> : <p>{empty}</p>}
      </section>
      <section className="card">
        <h2>{t("Активность браузеров", "Browser activity", "浏览器活跃度")}</h2>
        {stats ? (
          <dl className="journey-days">
            <div>
              <dt>{t("Впервые", "New", "首次")}</dt>
              <dd>{number(stats.first)}</dd>
            </div>
            <div>
              <dt>{t("Повторно", "Returning", "回访")}</dt>
              <dd>{number(stats.back)}</dd>
            </div>
          </dl>
        ) : <p>{empty}</p>}
        <p>{t(
          "Считаем активные браузеры по дням UTC. Один браузер может попасть в отчёт в разные дни. Число людей по этим данным определить нельзя.",
          "Each active browser counts once per UTC day. The same browser may appear on multiple days. These counts cannot identify unique people.",
          "活跃浏览器按 UTC 日计数，同一浏览器可在不同日期重复统计。无法据此确定独立人数。",
        )}</p>
        <Returns rows={report.cohorts ?? []} />
      </section>
    </div>
  );
}
