import { useRef } from "react";
import { locale } from "../i18n";
import { cli, phase, type Device, type Control } from "./connect";
import { Copy, date, Icon, now, t } from "./ui";

const states = {
  test: t("Нужен тест", "Test required", "需要测试"),
  pending: t("Нужен код", "Code required", "需要验证码"),
  paused: t("Пауза", "Paused", "已暂停"),
  expired: t("Доступ истёк", "Access expired", "已过期"),
  review: t("На проверке", "In review", "审核中"),
  offline: t("Не в сети", "Offline", "离线"),
  revoked: t("Отключено", "Unlinked", "已解绑"),
  online: t("В сети", "Online", "在线"),
};
export function DevicePanel({
  device,
  busy,
  control,
  configure,
  selected,
}: {
  device: Device;
  busy: boolean;
  control: (action: Control) => void;
  configure: () => void;
  selected: boolean;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const state = phase(device, now());
  const pause = state !== "paused";
  const actionable = state !== "expired" && state !== "revoked";
  const fields = [
    [
      t("Очки устройства", "Device points", "设备积分"),
      Number.isSafeInteger(device.replies) && device.replies >= 0 ? device.replies.toLocaleString(locale) : "—",
    ],
    [
      t("Нагрузка GPU", "GPU load", "GPU 负载"),
      device.gpuPercent === null || !device.online ? "—" : device.gpuPercent.toLocaleString(locale) + "%",
    ],
    [
      t("Тест", "Local test", "本地测试"),
      device.testMs === null ? "—" : device.testMs.toLocaleString(locale) + t(" мс", " ms", " 毫秒"),
    ],
    [t("Последняя связь", "Last seen", "最近在线"), device.lastSeen ? date(device.lastSeen) : "—"],
  ];
  return (
    <article className="panel device">
      <div className="line">
        <h2>
          <Icon name="chip" />
          {device.name}
        </h2>
        <span className={"status " + state}>{states[state]}</span>
      </div>
      <dl className="metrics">
        {fields.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="actions">
        {actionable && (
          <button className="secondary" disabled={busy} onClick={() => control(pause ? "pause" : "resume")}>
            {pause ? t("Пауза", "Pause", "暂停") : t("Возобновить", "Resume", "恢复")}
          </button>
        )}
        {actionable && pause && state !== "online" && !selected && (
          <button className="primary" onClick={configure}>
            {t("Продолжить настройку", "Continue setup", "继续设置")}
          </button>
        )}
        <button className="remove" disabled={busy} onClick={() => modal.current?.showModal()}>
          {t("Отвязать", "Unlink", "解绑")}
        </button>
      </div>
      <details>
        <summary>{t("Устройство и команды", "Device and commands", "设备和命令")}</summary>
        <dl className="specs">
          <dt>{t("Принято ответов", "Accepted results", "已接受的结果")}</dt>
          <dd>{device.replies?.toLocaleString(locale) ?? "—"}</dd>
          <dt>ID</dt>
          <dd>{device.id}</dd>
          <dt>{t("Отпечаток", "Model digest", "模型摘要")}</dt>
          <dd>{device.digest}</dd>
          <dt>{t("Доступ до", "Access until", "访问有效期")}</dt>
          <dd>{date(device.expiresAt)}</dd>
        </dl>
        <p>
          {t(
            "Доступ продлевается при активности на 30 дней. Прочерк означает, что измерений нет.",
            "Activity renews access for 30 days. A dash means no reading is available.",
            "活动后访问权限延长 30 天。破折号表示暂无数据。",
          )}
        </p>
        <p>
          {t(
            "Общая загрузка NVIDIA доступна, только если при подключении указан параметр --gpu.",
            "Total NVIDIA utilization is available only if you opted in with --gpu when connecting.",
            "仅在连接时通过 --gpu 选择上报，才会显示 NVIDIA 显卡总负载。",
          )}
        </p>
        <Copy value={cli + " status"} />
        {device.testMs !== null && <Copy value={cli + " start"} />}
        <p>
          {t(
            "Чтобы удалить локальную привязку, выполните",
            "To remove the local pairing, run",
            "如需移除本地绑定，请运行",
          )}
        </p>
        <Copy value={cli + " disconnect"} />
      </details>
      <dialog ref={modal} aria-labelledby={"unlink-" + device.id}>
        <h2 id={"unlink-" + device.id}>
          {t("Отвязать устройство", "Unlink device", "解除设备绑定")} · {device.name}?
        </h2>
        <p>
          {t(
            "Доступ к новым задачам будет отозван. Для повторного подключения понадобится новый код.",
            "This revokes access to new jobs. Pairing again requires a new code.",
            "此操作将撤销对新任务的访问权限。重新连接需要新的设备码。",
          )}
        </p>
        <div className="actions">
          <button className="secondary" onClick={() => modal.current?.close()}>
            {t("Отмена", "Cancel", "取消")}
          </button>
          <button
            className="danger"
            disabled={busy}
            onClick={() => {
              modal.current?.close();
              control("revoke");
            }}
          >
            {t("Отвязать", "Unlink", "解绑")}
          </button>
        </div>
      </dialog>
    </article>
  );
}
