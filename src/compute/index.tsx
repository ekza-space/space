import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LanguagePicker } from "../i18n/LanguagePicker";
import { language } from "../i18n";
import { EkzaLogo } from "../features/tour/Brand";
import { computeRequest, useComputeSession } from "../features/ekza/compute";
import { DevicePanel } from "./DevicePanel";
import { Setup } from "./Setup";
import { Orbit } from "./Orbit";
import { phase, upsert, type Device, type Control } from "./connect";
import { Icon, issue, now, Scope, t } from "./ui";
import "@fontsource-variable/manrope";
import "./compute.css";

function reveal(id: string) {
  requestAnimationFrame(() => {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  });
}

function Workspace({
  accountId,
  connected,
  pair,
  showPair,
}: {
  accountId?: string;
  connected: boolean;
  pair: boolean;
  showPair: (pair: boolean) => void;
}) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [adding, add] = useState(pair);
  const [selected, select] = useState("");
  const [attempt, retry] = useState(0);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!accountId);
  const current = useRef<AbortController | undefined>(undefined);
  const mutation = useRef<AbortController | undefined>(undefined);
  const refresh = () => retry((n) => n + 1);

  useEffect(() => () => mutation.current?.abort(), []);
  useEffect(() => {
    if (!accountId || !connected || busy) return;
    let timer: number;
    const load = async () => {
      clearTimeout(timer);
      if (document.hidden || mutation.current) return;
      current.current?.abort();
      const controller = new AbortController();
      current.current = controller;
      try {
        const data = await computeRequest<{ devices: Device[] }>(accountId, { action: "list" }, controller.signal);
        if (!controller.signal.aborted) {
          setDevices(data.devices.filter((d) => d.state !== "revoked" && d.state !== "pending"));
          setProblem("");
        }
      } catch (e) {
        if (!controller.signal.aborted) setProblem(issue(e));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          timer = window.setTimeout(load, 15000);
        }
      }
    };
    void load();
    document.addEventListener("visibilitychange", load);
    return () => {
      clearTimeout(timer);
      current.current?.abort();
      document.removeEventListener("visibilitychange", load);
    };
  }, [accountId, attempt, busy, connected]);

  async function control(id: string, action: Control) {
    if (!accountId || !connected || mutation.current) return;
    const controller = new AbortController();
    current.current?.abort();
    mutation.current = controller;
    setBusy(true);
    setNotice("");
    try {
      const { device } = await computeRequest<{ device: Device }>(accountId, { action, id }, controller.signal);
      if (controller.signal.aborted) return;
      setDevices((old) => upsert(old, device));
      if (action === "resume") select(id);
      if (action === "revoke")
        setNotice(
          t(
            "Устройство отвязано. Выполните node ekza-compute.mjs disconnect и на компьютере.",
            "Device unlinked. Also run node ekza-compute.mjs disconnect on the computer.",
            "设备已解绑。请在电脑上再运行 node ekza-compute.mjs disconnect。",
          ),
        );
    } catch (e) {
      if (!controller.signal.aborted) setNotice(issue(e));
    } finally {
      mutation.current = undefined;
      setBusy(false);
    }
  }

  function linked(device: Device) {
    current.current?.abort();
    setDevices((old) => upsert(old, device));
    select(device.id);
    add(false);
    showPair(false);
    setNotice("");
    refresh();
    reveal("setup");
  }

  const hasDevices = !!devices.length;
  const needsSetup = (d: Device) => ["test", "review", "offline"].includes(phase(d, now()));
  const active = devices.find((d) => d.id === selected && needsSetup(d)) || devices.find(needsSetup);
  const isNew = !hasDevices || adding;
  const change = (next: boolean) => {
    showPair(next);
    reveal("setup");
  };

  return (
    <main>
      {!hasDevices && (
        <section className="hero">
          <div>
            <span className="kicker">
              <i />
              Orbit Kitten
            </span>
            <h1>
              {t("Поделитесь", "Share your", "共享你的")} <em>GPU</em>
            </h1>
            <p>
              {t(
                "Помогите котёнку отвечать в общем чате Ekza Space. Модель работает на вашем компьютере, а вы решаете, когда её включать.",
                "Help Orbit Kitten reply in the Ekza Space public chat. Run the model on your computer, on your schedule.",
                "帮助 Orbit Kitten 在 Ekza Space 公共聊天中回复消息。模型在你的电脑上运行，运行时间由你决定。",
              )}
            </p>
            <button className="jump" onClick={() => change(true)}>
              {t("У меня есть код", "I have a device code", "我已有设备码")}
              <Icon name="next" />
            </button>
          </div>
          <Orbit />
        </section>
      )}
      {accountId && (
        <section className="inventory" aria-label={t("Мои устройства", "My devices", "我的设备")}>
          {(hasDevices || loading || problem || !connected) && (
            <div className="line">
              <h1>
                {hasDevices
                  ? t("Мои устройства", "My devices", "我的设备")
                  : loading && connected
                    ? t("Проверяем устройства…", "Checking devices…", "正在检查设备…")
                    : t("Устройства", "Devices", "设备")}
              </h1>
              <div className="actions">
                <button type="button" className="secondary" disabled={busy || !connected} onClick={refresh}>
                  <Icon name="refresh" />
                  {t("Обновить", "Refresh", "刷新")}
                </button>
                {hasDevices && (
                  <button
                    className="primary"
                    onClick={() => {
                      add(!adding);
                      showPair(false);
                      if (!adding) reveal("setup");
                    }}
                  >
                    <Icon name={adding ? "close" : "plus"} />
                    {adding ? t("Закрыть", "Close", "关闭") : t("Добавить GPU", "Add GPU", "添加 GPU")}
                  </button>
                )}
              </div>
            </div>
          )}
          {!connected ? (
            <p role="alert">
              {t(
                "Нет связи с Ekza. Переподключаемся…",
                "Disconnected from Ekza. Reconnecting…",
                "与 Ekza 连接中断，正在重连…",
              )}
            </p>
          ) : (
            problem && <p role="alert">{problem}</p>
          )}
          {notice && <p role="status">{notice}</p>}
          {devices.map((d) => (
            <DevicePanel
              key={d.id}
              device={d}
              busy={busy || !connected}
              selected={!adding && d === active}
              control={(action) => void control(d.id, action)}
              configure={() => {
                select(d.id);
                add(false);
                showPair(false);
                reveal("setup");
              }}
            />
          ))}
        </section>
      )}
      {(isNew || active) && (
        <Setup
          key={isNew ? "new" : active?.id}
          accountId={accountId}
          device={isNew ? undefined : active}
          pair={pair}
          change={change}
          paired={linked}
          refresh={refresh}
        />
      )}
      <Scope />
    </main>
  );
}

function App() {
  const { connected, accountId, displayName, signOut } = useComputeSession();
  const [pair, showPair] = useState(false);
  const space = "https://space.ekza.io/space/1?lang=" + language;
  return (
    <>
      <header>
        <a className="brand" href={space} aria-label="Ekza Space">
          <EkzaLogo width={106} />
          <span>Compute</span>
        </a>
        <nav>
          <a className="space" href={space}>
            Space ↗
          </a>
          <LanguagePicker />
          {accountId ? (
            <button
              className="secondary auth"
              title={displayName}
              onClick={() => {
                showPair(false);
                signOut();
              }}
            >
              <span>{displayName}</span>
              <Icon name="exit" />
              {t("Выйти", "Sign out", "退出")}
            </button>
          ) : (
            <button
              className="secondary auth"
              onClick={() => {
                showPair(true);
                reveal("setup");
              }}
            >
              {t("Войти", "Sign in", "登录")}
            </button>
          )}
        </nav>
      </header>
      <Workspace
        key={accountId || "guest"}
        accountId={accountId}
        connected={connected}
        pair={pair}
        showPair={showPair}
      />
      <footer>
        <a href={space}>← Ekza Space</a>
        <a href="https://github.com/ekza-space/space/blob/main/docs/compute/connect.md" target="_blank" rel="noreferrer">
          {t("Документация", "Documentation", "文档")} ↗
        </a>
      </footer>
    </>
  );
}

createRoot(document.getElementById("compute")!).render(<App />);
