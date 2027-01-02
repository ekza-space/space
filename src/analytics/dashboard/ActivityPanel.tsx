import { activitySummary, type Inventory } from "./activity";
import type { Report } from "./data";
import { date, number, pct, t, time } from "./labels";
import "./activity.css";

function Current({ inventory }: { inventory: Inventory }) {
  const { created, saved, saves, friendships } = inventory;
  return (
    <dl className="island-current">
      <div>
        <dt>{t("Личные миры", "Personal worlds", "个人空间")}</dt>
        <dd>{number(created)}</dd>
      </div>
      <div>
        <dt>{t("Хотя бы одно сохранение", "Worlds saved at least once", "至少保存过一次的空间")}</dt>
        <dd>
          {number(saved)}
          {created > 0 && <span>{pct(saved, created)}%</span>}
        </dd>
      </div>
      <div>
        <dt>{t("Всего сохранений", "Total saves", "累计保存次数")}</dt>
        <dd>{number(saves)}</dd>
      </div>
      <div>
        <dt>{t("Пары друзей", "Friend pairs", "好友关系")}</dt>
        <dd>{number(friendships)}</dd>
      </div>
    </dl>
  );
}

function Group({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <div>
      <h3>{title}</h3>
      <dl>
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{number(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ActivityPanel({ report }: { report: Report }) {
  const stats = activitySummary(report.hours);
  return (
    <section className="card island-pulse">
      <div className="line">
        <h2>{t("Мой мир и друзья", "My Space and friends", "我的空间与好友")}</h2>
        <small>{t("Сейчас на сервере", "Current server totals", "当前服务器总数")}</small>
      </div>
      {report.inventory ? <Current inventory={report.inventory} /> : (
        <p>{t("Итоги по личным мирам недоступны", "Personal world totals unavailable", "暂时无法获取个人空间总数")}</p>
      )}
      <div className="line island-window">
        <b>{t("За выбранный период", "Selected period", "所选时段")}</b>
        {stats && (
          <small>
            {t("Наблюдения с", "Observed from", "数据始于")} {date(stats.firstAt * 1000)}{" "}
            {time(stats.firstAt * 1000)} UTC · {number(stats.measured)} {t("ч с данными", "h with data", "个小时有数据")}
          </small>
        )}
      </div>
      {stats ? (
        <>
          <div className="island-events">
            <Group title={t("Создание и визиты", "Creation and visits", "创建与来访")} rows={[
              [t("Создано миров", "Worlds created", "新建空间"), stats.created],
              [t("Из них при визите друга", "Created on a friend’s visit", "由好友访问触发创建"), stats.viaFriend],
              [t("Входы в личные миры", "World visits", "进入空间次数"), stats.arrivals],
              [t("Из них через «Друзей»", "Via Friends", "通过好友进入"), stats.friendArrivals],
            ]} />
            <Group title={t("Обустройство", "Decorating", "布置")} rows={[
              [t("Успешные сохранения", "Successful saves", "保存成功"), stats.saves],
              [t("Из них впервые", "First saves", "首次保存"), stats.firstSaves],
              [t("Конфликты версий", "Version conflicts", "版本冲突"), stats.conflicts],
              [t("Сбои сервисов", "Service failures", "服务故障"), stats.failures],
            ]} />
            <Group title={t("Игра вместе", "Playing together", "一起玩")} rows={[
              [t("Новые пары друзей", "New friendships", "新增好友关系"), stats.friends],
              [t("Отправлено приглашений", "Game invitations sent", "发出游戏邀请"), stats.invitations],
              [t("Принято приглашений", "Game invitations accepted", "接受游戏邀请"), stats.accepted],
            ]} />
          </div>
          <p className="caption">{t(
            "Считаем также входы владельцев и переподключения. Принятое приглашение не гарантирует начало матча.",
            "Visits include owners and reconnects. A player may accept an invitation without starting a match.",
            "进入次数包括空间主人和重新连接。接受邀请后，对局可能尚未开始。",
          )}</p>
        </>
      ) : <p>{t("За этот период данных пока нет", "No activity data for this period yet", "本时段暂无活动数据")}</p>}
    </section>
  );
}
