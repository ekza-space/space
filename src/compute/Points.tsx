import { useState } from "react";
import { History } from "./History";
import { Levels, Progress } from "./Levels";
import { Ranking } from "./Ranking";
import { locale } from "../i18n";
import type { Score } from "./connect";
import { t } from "./ui";

const sections = [
  ["history", t("История", "History", "记录")],
  ["ranking", t("Рейтинг", "Leaderboard", "排行榜")],
  ["levels", t("Уровни", "Levels", "等级")],
] as const;
type Section = (typeof sections)[number][0];

export function Points({
  accountId,
  score,
  stale,
  attempt,
}: {
  accountId: string;
  score: Score | null;
  stale: boolean;
  attempt: number;
}) {
  const [section, open] = useState<Section>();
  const refreshKey = [attempt, score?.total, score?.today].join("/");

  return (
    <section className="panel score" aria-label={t("Мой вклад", "My contribution", "我的贡献")}>
      <div className="totals">
        <div className="medal" aria-hidden="true">
          <img alt="" width="90" height="90" src="/avatars/defaults/thumbs/orbit-kitten.webp" />
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
            <circle cx="20" cy="20" r="18" fill="#163529" stroke="#90e4c1" />
            <path fill="#8dfaca" d="M20 6Q22 18 34 20Q22 22 20 34Q18 22 6 20Q18 18 20 6" />
          </svg>
        </div>
        <dl aria-live="polite">
          <div>
            <dt>{t("Очки Compute", "Compute points", "Compute 积分")}</dt>
            <dd>{score?.total.toLocaleString(locale) ?? "—"}</dd>
          </div>
          <div>
            <dt>{t("Сегодня", "Today", "今日")} · UTC</dt>
            <dd>{score ? "+" + score.today.toLocaleString(locale) : "—"}</dd>
          </div>
        </dl>
        {score && <Progress total={score.total} />}
      </div>
      {score && (
        <>
          <div
            className="contribution-menu"
            role="group"
            aria-label={t("Мой вклад", "My contribution", "我的贡献")}
          >
            {sections.map(([key, label]) => (
              <button
                type="button"
                key={key}
                data-testid={"show-" + key}
                aria-expanded={section === key}
                aria-controls="contribution-panel"
                onClick={() => open(section === key ? undefined : key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="contribution-view" id="contribution-panel" hidden={!section}>
            {section === "history" && <History accountId={accountId} refreshKey={refreshKey} />}
            {section === "ranking" && <Ranking accountId={accountId} total={score.total} refreshKey={refreshKey} />}
            {section === "levels" && <Levels total={score.total} />}
          </div>
        </>
      )}
      {stale && score && <p>{t("Последние доступные данные", "Last known values", "上次获取的数值")}</p>}
      <details>
        <summary>{t("Как заработать очки", "How to earn points", "如何获取积分")}</summary>
        <p>
          {t(
            "За каждый результат Orbit Kitten, принятый сервером, вы получаете 1 очко. Учитываются и запросы оператора. Локальный тест, ошибки и время в сети очков не дают.",
            "Each Orbit Kitten result accepted by the server earns 1 point, including operator probes. Local tests, errors and time online earn nothing.",
            "服务器每接受一条 Orbit Kitten 结果（含运营方测试）即可获得 1 积分。本地测试、错误和在线时长不计分。",
          )}
        </p>
        <p>
          {t(
            "Допуск к задачам выдаёт команда Ekza. Очки остаются на аккаунте после отвязки. Ранее принятые результаты входят только в общий итог. Обмен на деньги или токены не предусмотрен.",
            "Ekza reviews devices before assigning work. Points stay with your account after unlinking. Older replies count toward the total only. Points cannot be redeemed for money or tokens.",
            "设备须经 Ekza 审核才能接收任务。解绑后积分保留在账户中。历史回复只计入总数。积分不能兑换现金或代币。",
          )}
        </p>
      </details>
    </section>
  );
}
