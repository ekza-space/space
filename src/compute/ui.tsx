import { useRef, useState } from "react";
import { language, locale } from "../i18n";

export const t = (ru: string, en: string, zh: string) => (language === "ru" ? ru : language === "zh" ? zh : en);
export const date = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export const now = () => Math.floor(Date.now() / 1000);

const paths = {
  copy: "M9 9h11v12H9z M5 15H3V3h11v2",
  check: "M4 13l5 5L20 6",
  next: "M3 12h17m-7-7 7 7-7 7",
  download: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  close: "M5 5l14 14m0-14L5 19",
  refresh: "M20 5v6h-6m6 0a8 8 0 1 0-1 6",
  chip: "M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
  plus: "M12 4v16M4 12h16",
  exit: "M11 4H4v16h7m-2-8h12m-5-5 5 5-5 5",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Copy({ value, label }: { value: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, set] = useState<"ok" | "select" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      set("ok");
    } catch {
      input.current?.focus();
      input.current?.select();
      set("select");
    }
    setTimeout(() => set(null), 3000);
  };
  return (
    <div className="snippet">
      <input
        ref={input}
        value={value}
        readOnly
        aria-label={label || t("Команда", "Command", "命令")}
        onFocus={(e) => e.currentTarget.select()}
      />
      <button type="button" onClick={copy} aria-live="polite">
        <Icon name={status === "ok" ? "check" : "copy"} />
        {status === "ok"
          ? t("Скопировано", "Copied", "已复制")
          : status === "select"
            ? t("Ctrl / ⌘ + C", "Ctrl / ⌘ + C", "Ctrl / ⌘ + C")
            : t("Копировать", "Copy", "复制")}
      </button>
    </div>
  );
}

export function issue(error: unknown) {
  switch ((error as { status?: number })?.status) {
    case 401:
      return t("Войдите в Ekza ещё раз.", "Sign in to Ekza again.", "请重新登录 Ekza。");
    case 403:
      return t(
        "У аккаунта нет доступа к устройству.",
        "This account cannot manage the device.",
        "此账号无法管理该设备。",
      );
    case 400:
    case 404:
    case 410:
      return t(
        "Код или устройство недоступны. Проверьте код или получите новый в локальной панели.",
        "Code or device unavailable. Check the code or get a new one in the local panel.",
        "验证码或设备不可用。请检查验证码或重新运行 connect。",
      );
    case 409:
      return t(
        "Устройство уже изменилось. Обновите список.",
        "The device changed. Refresh the list.",
        "设备状态已改变，请刷新。",
      );
    case 429:
      return t(
        "Слишком много попыток. Попробуйте чуть позже.",
        "Too many attempts. Try again shortly.",
        "尝试次数过多。请稍后再试。",
      );
    default:
      return t(
        "Нет связи с Compute. Попробуйте ещё раз.",
        "Cannot reach Compute. Please try again.",
        "无法连接 Compute。请重试。",
      );
  }
}

export function Scope() {
  return (
    <p className="scope">
      {t(
        "Только ответы Orbit Kitten в общем чате. Личные задачи, платные запросы и выплаты не входят в этот режим.",
        "Only Orbit Kitten’s public chat replies. This mode excludes personal jobs, paid requests and payouts.",
        "仅用于 Orbit Kitten 的公共聊天回复。本模式不包含私人任务、付费请求或报酬。",
      )}
    </p>
  );
}
