import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LanguagePicker } from "../i18n/LanguagePicker";
import { language } from "../i18n";
import { EkzaLogo } from "../features/tour/Brand";
import { computeRequest, useComputeSession } from "../features/ekza/compute";
import { Points } from "./Points";
import { DevicePanel } from "./DevicePanel";
import { Setup } from "./Setup";
import { Orbit } from "./Orbit";
import { accountScore, type Score, phase, upsert, type Device, type Control } from "./connect";
import { Icon, issue, now, Scope, t } from "./ui";
import "@fontsource-variable/manrope";
import "./compute.css";
import "./contributions.css";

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
  const [score, setScore] = useState<Score | null>(null);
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
        const data = await computeRequest<{ devices: Device[]; points?: unknown }>(
          accountId,
          { action: "list" },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setScore(accountScore(data.points));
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
            "Очки сохранены. Завершите отвязку в локальной панели на компьютере.",
            "Points kept. Finish unlinking in the computer’s local panel.",
            "积分已保留。请在本机面板中完成解绑。",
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
      {!hasDevices && !pair && !score?.total && (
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
                "Помогите котёнку отвечать в общем чате Ekza Space. За каждый принятый результат вы получаете 1 очко Compute.",
                "Help Orbit Kitten reply in the Ekza Space public chat. Earn 1 Compute point for each accepted result.",
                "帮助 Orbit Kitten 在 Ekza Space 公共聊天中回复消息。每个已接受结果可获得 1 个 Compute 积分。",
              )}
            </p>
            <p className="pilot">
              {t(
                "Сейчас задачи получает один одобренный компьютер. Новые устройства проходят проверку.",
                "One approved computer handles jobs during this pilot. New devices require review.",
                "试点期间只有一台已批准的电脑接收任务。新设备需审核。",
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
          {(hasDevices || !!score?.total || loading || problem || !connected) && (
            <div className="line">
              <h1>
                {!hasDevices && score?.total
                  ? t("Мой вклад", "My contribution", "我的贡献")
                  : hasDevices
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
          {!loading && (
            <Points accountId={accountId} attempt={attempt} score={score} stale={!!problem || !connected} />
          )}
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
      <details className="scope">
        <summary>{t("Библиотека моделей", "Model library", "模型库")}</summary>
        <p>
          {t(
            "Локальная панель проверит модели Ollama и предложит скачать недостающие. Gemma 3 · 4B подходит для локальных персонажей, Gemma 4 · 26B MLX — для личного Kepos на Apple Silicon. Для общего чата нужна Gemma 4 · 26B Q4.",
            "The local panel checks Ollama and offers missing models. Use Gemma 3 · 4B for local characters or Gemma 4 · 26B MLX for personal Kepos on Apple Silicon. Public chat requires Gemma 4 · 26B Q4.",
            "本机面板检查 Ollama 并提供缺失模型的下载。Gemma 3 · 4B 适用于本地角色，Gemma 4 · 26B MLX 适用于 Apple Silicon 上的个人 Kepos。公共聊天需要 Gemma 4 · 26B Q4。",
          )}
        </p>
        <a href="/ekza-compute.zip" download="ekza-compute.zip">
          {t("Скачать панель", "Download panel", "下载面板")} · ZIP ↓
        </a>
      </details>
      <Scope />
    </main>
  );
}

function App() {
  const { connected, accountId, displayName, signOut } = useComputeSession();
  const [intent, setIntent] = useState<"score" | "pair" | "setup">(() =>
    location.hash === "#pair" ? "pair" : "setup",
  );
  const pair = intent === "pair" || (intent === "score" && !accountId);
  const showPair = (open: boolean) => {
    if (!open && location.hash === "#pair") history.replaceState(null, "", location.pathname + location.search);
    setIntent(open ? "pair" : "setup");
  };
  useEffect(() => {
    if (pair) reveal("setup");
    else if (accountId && intent === "score") window.scrollTo(0, 0);
  }, [accountId, pair, intent]);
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
                if (!pair) setIntent("score");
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
        <a
          href="https://docs.ekza.io/infrastructure/compute"
          target="_blank"
          rel="noreferrer"
        >
          {t("Документация", "Documentation", "文档")} ↗
        </a>
      </footer>
    </>
  );
}

createRoot(document.getElementById("compute")!).render(<App />);
