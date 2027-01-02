import { useState } from "react";
import { locale } from "../i18n";
import { levelName } from "./Levels";
import { type Ranking as Board } from "./contributions";
import { t } from "./ui";
import { useContribution } from "./useContribution";

function Membership({
  board,
  total,
  saving,
  change,
}: {
  board: Board;
  total: number;
  saving: boolean;
  change: (listed: boolean) => void;
}) {
  const [confirming, confirm] = useState(false);
  const { username, listed, rank } = board;
  if (listed)
    return (
      <div className="line member">
        <strong data-testid="ranking-mine">
          {t("Ваше место", "Your rank", "你的排名")} · #{rank?.toLocaleString(locale)} <bdi>@{username}</bdi>
        </strong>
        <button
          className="secondary"
          type="button"
          disabled={saving}
          data-testid="ranking-toggle"
          onClick={() => change(false)}
        >
          {t("Выйти из рейтинга", "Leave leaderboard", "退出排行榜")}
        </button>
      </div>
    );
  if (!total)
    return (
      <p>
        {t(
          "После первого очка вы сможете присоединиться. Пока ваш профиль скрыт.",
          "You can join after your first point. Your profile is private.",
          "获得首个积分后即可加入，目前你的资料不公开。",
        )}
      </p>
    );
  if (!username)
    return (
      <p>
        {t(
          "Для участия нужен ник Ekza из 3–31 символа латиницей. Сейчас профиль скрыт.",
          "You need a valid Ekza username (3–31 Latin characters). Your profile is private.",
          "参加需要 3–31 个拉丁字符的有效 Ekza 用户名。目前你的资料不公开。",
        )}
      </p>
    );
  if (confirming)
    return (
      <div className="confirm-rank">
        <strong>
          {t("Вступить как", "Join as", "加入时使用")} <bdi>@{username}</bdi>?
        </strong>
        <p>
          {t(
            "Другие участники Ekza увидят этот ник, уровень и общую сумму очков. История по дням и устройства останутся видны только вам. Выйти можно в любой момент.",
            "Other Ekza members will see this username, your level and lifetime points. Your daily history and devices stay private. You can leave at any time.",
            "其他 Ekza 用户将看到该用户名、等级和累计积分。每日明细和设备仅自己可见，随时可退出。",
          )}
        </p>
        <div className="actions">
          <button
            type="button"
            disabled={saving}
            className="primary"
            data-testid="ranking-confirm"
            onClick={() => {
              confirm(false);
              change(true);
            }}
          >
            {t("Показать меня", "Show my profile", "公开我的排名")}
          </button>
          <button type="button" disabled={saving} className="secondary" onClick={() => confirm(false)}>
            {t("Отмена", "Cancel", "取消")}
          </button>
        </div>
      </div>
    );
  return (
    <div className="line member">
      <span>{t("Ваш профиль скрыт", "Your profile is private", "你的资料不公开")}</span>
      <button
        className="primary"
        disabled={saving}
        type="button"
        data-testid="ranking-toggle"
        onClick={() => confirm(true)}
      >
        {t("Войти в рейтинг", "Join leaderboard", "加入排行榜")}
      </button>
    </div>
  );
}

export function Ranking({
  accountId,
  total,
  refreshKey,
}: {
  accountId: string;
  total: number;
  refreshKey: string;
}) {
  const { ranking, failure, refresh, setListed, saving } = useContribution(
    accountId,
    { action: "ranking" },
    refreshKey,
  );
  return (
    <>
      <div className="line">
        <h3>{t("Топ-100 за всё время", "All-time top 100", "累计积分前 100 名")}</h3>
        <button type="button" className="muted" disabled={saving} onClick={refresh}>
          {t("Обновить рейтинг", "Refresh leaderboard", "刷新排行榜")} ↻
        </button>
      </div>
      {failure && <div role="alert">{failure}</div>}
      {!ranking && !failure && (
        <p role="status">{t("Загружаем рейтинг…", "Loading leaderboard…", "载入排行榜…")}</p>
      )}
      {ranking && (
        <>
          <Membership key={ranking.username} board={ranking} total={total} saving={saving} change={setListed} />
          {saving && <p role="status">{t("Сохраняем…", "Saving…", "保存中…")}</p>}
          {ranking.entries.length === 0 ? (
            <p className="muted">
              {t(
                "Пока никто не опубликовал свой результат.",
                "No one has shared a score yet.",
                "目前还没有人公开自己的积分。",
              )}
            </p>
          ) : (
            <div
              className="ranking-scroll"
              tabIndex={0}
              role="region"
              aria-label={t("Рейтинг", "Leaderboard", "排行榜")}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">{t("Участник", "Contributor", "参与者")}</th>
                    <th scope="col">{t("Очки", "Points", "积分")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ranking.entries.map((entry, i) => (
                    <tr data-testid="ranking-entry" className={entry.me ? "my-place" : undefined} key={i}>
                      <td>{entry.rank}</td>
                      <th scope="row">
                        <bdi>@{entry.username}</bdi>
                        {entry.me && <em> · {t("Вы", "You", "你")}</em>}
                        <small>{levelName(entry.total)}</small>
                      </th>
                      <td>{entry.total.toLocaleString(locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {ranking.participants > 0 && (
            <p className="muted">
              {t("Участников", "Contributors", "参与人数")} · {ranking.participants.toLocaleString(locale)}.{" "}
              {t("При равных очках место общее.", "Equal scores share a rank.", "积分相同则并列。")}
            </p>
          )}
        </>
      )}
    </>
  );
}
