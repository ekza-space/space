import { useState } from "react";
import { locale } from "../i18n";
import { calendar, type History as Page } from "./contributions";
import { t } from "./ui";
import { useContribution } from "./useContribution";

function stamp(date: string, full = false) {
  return new Date(date).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: full ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

function Days({
  data,
  span,
  older,
  newer,
}: {
  data: Page;
  span: 7 | 30;
  older: (before: string) => void;
  newer?: () => void;
}) {
  const [picked, pick] = useState("");
  const { days, peak, sum, more } = calendar(data, span);
  const selected = days.find((d) => d.date === picked) ?? days[days.length - 1];
  const start = days[0].date;
  const single = days.length === 1;
  const label = single
    ? stamp(start, true)
    : stamp(start, start.slice(0, 4) !== data.through.slice(0, 4)) + " – " + stamp(data.through, true);
  return (
    <>
      <div className="period">
        <button
          type="button"
          data-testid="history-previous"
          className="secondary"
          disabled={!more}
          aria-label={t("Предыдущий период", "Previous period", "上一时段")}
          onClick={() => older(start)}
        >
          ←
        </button>
        <span>{label}</span>
        <button
          type="button"
          data-testid="history-next"
          className="secondary"
          disabled={!newer}
          aria-label={t("Следующий период", "Next period", "下一时段")}
          onClick={newer}
        >
          →
        </button>
      </div>
      {single ? (
        <div className="daily-first">
          <span data-testid="history-selected">{t("Начислено за день", "Daily credits", "当日获得")}</span>
          <b>+{selected.points.toLocaleString(locale)}</b>
          {!newer && (
            <small>
              {t(
                "График появится со второго дня учёта.",
                "Your chart starts on the second tracked day.",
                "从记录的第二天开始显示图表。",
              )}
            </small>
          )}
        </div>
      ) : (
        <>
          <div
            className={"daily-chart" + (span === 30 ? " month" : "")}
            role="group"
            aria-label={t("Начисления за каждый день по UTC", "Daily credits in UTC", "每日积分（UTC）")}
          >
            {days.map(({ date, points }) => (
              <button
                type="button"
                key={date}
                data-date={date}
                data-testid="history-day"
                aria-pressed={selected.date === date}
                aria-label={stamp(date, true) + " · +" + points.toLocaleString(locale)}
                title={stamp(date, true) + " · +" + points.toLocaleString(locale)}
                onClick={() => pick(date)}
              >
                <span className="column" aria-hidden="true">
                  <i style={{ height: (points / peak) * 100 + "%" }} data-empty={!points || undefined} />
                </span>
                <span>{Number(date.slice(-2))}</span>
              </button>
            ))}
          </div>
          <div className="credit-sums">
            <span data-testid="history-selected" role="status">
              {stamp(selected.date)} <b>+{selected.points.toLocaleString(locale)}</b>
            </span>
            <span>
              {t("За период", "Period total", "本时段")} <b>+{sum.toLocaleString(locale)}</b>
            </span>
          </div>
        </>
      )}
      {data.undated > 0 && (
        <p className="undated">
          {t("Без даты", "Undated credits", "无日期积分")} · <b>+{data.undated.toLocaleString(locale)}</b>.{" "}
          {t("Уже включены в общий итог.", "Included in your lifetime total.", "已计入累计积分。")}
        </p>
      )}
    </>
  );
}

export function History({ accountId, refreshKey }: { accountId: string; refreshKey: string }) {
  const [span, setSpan] = useState<7 | 30>(7);
  const [cursors, page] = useState<string[]>([]);
  const before = cursors[cursors.length - 1];
  const { history, failure, refresh } = useContribution(accountId, { action: "history", before }, refreshKey);
  const change = (n: 7 | 30) => {
    if (n !== span) {
      setSpan(n);
      page([]);
    }
  };
  return (
    <>
      <div className="line">
        <h3>{t("Начисления", "Point history", "积分记录")} · UTC</h3>
        <div className="platform">
          <button type="button" aria-pressed={span === 7} onClick={() => change(7)}>
            {t("7 дней", "7 days", "7 天")}
          </button>
          <button type="button" data-testid="history-month" aria-pressed={span === 30} onClick={() => change(30)}>
            {t("30 дней", "30 days", "30 天")}
          </button>
        </div>
      </div>
      {failure && (
        <div role="alert">
          {failure}
          <button onClick={refresh}>{t("Повторить", "Retry", "重试")}</button>
        </div>
      )}
      {!history && !failure && <p role="status">{t("Загружаем историю…", "Loading history…", "正在载入记录…")}</p>}
      {history && (
        <Days
          key={before || "current"}
          data={history}
          span={span}
          older={(date) => page((prev) => [...prev, date])}
          newer={before ? () => page((prev) => prev.slice(0, -1)) : undefined}
        />
      )}
      {!history && failure && before && (
        <button onClick={() => page([])}>{t("К последним дням", "Back to latest", "返回最近日期")}</button>
      )}
    </>
  );
}
