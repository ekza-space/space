import { useState, useEffect, useMemo, useRef, type ReactNode, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { LanguagePicker } from "../../i18n/LanguagePicker";
import { summary, type Report } from "./data";
import { date, duration, number, pct, t, time, world } from "./labels";
import "@fontsource-variable/manrope";
import "./pulse.css";
import { ActivityPanel } from "./ActivityPanel";
import { ComputePanel } from "./ComputePanel";
import { JourneyPanel } from "./JourneyPanel";

type Summary = ReturnType<typeof summary>;
const words = {
  sessions: t("Сессии", "Sessions", "会话"),
  entries: t("Входы", "Entries", "进入次数"),
  minutes: t("Минуты", "Minutes", "分钟"),
  peak: t("Пик онлайн", "Peak online", "最高在线"),
};
type Measure = keyof typeof words;
const colors = ["#76e4c2", "#94afff", "#d4a3ff", "#ffcb8f"];
const empty = t("За этот период данных пока нет", "No data in this period yet", "本时段暂无数据");
function Logo() {
  return (
    <div className="brand">
      <svg viewBox="0 0 42 42" width="38" height="38" fill="none" aria-hidden="true">
        <g transform="rotate(-32 21 21)" stroke="currentColor" strokeWidth="2.2">
          <circle cx="21" cy="21" r="13" />
          <ellipse cx="21" cy="21" rx="20" ry="5.6" />
        </g>
        <circle cx="34" cy="9" r="3" fill="currentColor" />
      </svg>
      Ekza Space <span>Pulse</span>
    </div>
  );
}
function Icon({ kind }: { kind: "logout" | "refresh" | "key" | "copy" | "arrow" }) {
  const d = {
    logout: "M10 4H4v16h6 M9 12h12 M16 7l5 5-5 5",
    refresh: "M20 6v5h-5 M20 11a8 8 0 1 0-1.6 6",
    key: "M7 10V7a5 5 0 0 1 10 0v3 M4 10h16v11H4z M12 14v3",
    copy: "M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5",
    arrow: "M3 12h17 M14 6l6 6-6 6",
  };
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d[kind]} />
    </svg>
  );
}

function Planet({ id }: { id: string }) {
  const [name, sign, color] = world(id);
  return (
    <span className="planet">
      <i style={{ color, backgroundColor: color + "18" }} aria-hidden="true">
        {sign}
      </i>
      {name}
    </span>
  );
}

function Bars({ rows, total }: { rows: [string, number][]; total: number }) {
  return (
    <div className="bars">
      {rows.map(([name, n], i) => (
        <div key={name}>
          <div className="line">
            <span>{name}</span>
            <b>
              {number(n)} <em>{pct(n, total)}%</em>
            </b>
          </div>
          <div className="track">
            <i style={{ width: pct(n, total) + "%", background: colors[i % 4] }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Plot({ stats }: { stats: Summary }) {
  const [by, select] = useState<Measure>("sessions");
  const [hover, inspect] = useState<number | null>(null);
  const pts = stats.points;
  const max = Math.max(1, ...pts.map((p) => p[by]));
  const unit = Math.pow(10, Math.floor(Math.log10(max / 4)));
  const step = Math.max(by === "minutes" ? 0.1 : 1, Math.ceil(max / 4 / unit) * unit);
  const label = (i: number) => (pts.length === 24 ? time(pts[i].time) : date(pts[i].time));
  const items = Object.keys(words) as Measure[];
  return (
    <section className="card plot">
      <div className="line">
        <h2>{t("Активность", "Activity", "活跃趋势")}</h2>
        <select
          aria-label={t("Показатель", "Metric", "指标")}
          value={by}
          onChange={(event) => select(event.target.value as Measure)}
        >
          {items.map((id) => (
            <option key={id} value={id}>
              {words[id]}
            </option>
          ))}
        </select>
      </div>
      <div className="graph" onPointerLeave={() => inspect(null)}>
        {[4, 3, 2, 1, 0].map((n) => (
          <div key={n} className="gridline" style={{ bottom: n * 25 + "%" }}>
            <span>{number(n * step)}</span>
          </div>
        ))}
        {pts.map((p, i) => {
          const value = p[by];
          const stamp = date(p.time) + " · " + time(p.time) + " UTC";
          return (
            <button
              key={i}
              className={pts.length === 7 && i % 2 ? "column short-label" : "column"}
              onFocus={() => inspect(i)}
              onBlur={() => inspect(null)}
              onPointerEnter={() => inspect(i)}
              onClick={() => inspect(i)}
              aria-label={stamp + " · " + number(value)}
            >
              <span
                className="bar"
                style={{
                  height: (value / step) * 25 + "%",
                  minHeight: value ? 4 : 0,
                  backgroundColor: colors[items.indexOf(by)],
                }}
              />
              {i % (pts.length === 24 ? 4 : pts.length === 30 ? 6 : 1) === 0 && <small>{label(i)}</small>}
              {hover === i && (
                <span
                  className={
                    "tip " + (i < pts.length / 3 ? "first" : i >= (2 * pts.length) / 3 ? "last" : "")
                  }
                >
                  {stamp}
                  <strong>
                    {words[by]} · {number(value)}
                  </strong>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="chart-caption">
        {pts.length === 24
          ? t("По часам", "Hourly", "每小时")
          : t("Интервалы по 24 часа", "24-hour intervals", "每 24 小时")}{" "}
        · UTC
      </div>
    </section>
  );
}

function Card({ label, value, note, i }: { label: string; value: string; note: ReactNode; i: number }) {
  return (
    <section className="card kpi">
      <span>
        <i style={{ background: colors[i] }} />
        {label}
      </span>
      <strong>{value}</strong>
      <small>{note}</small>
    </section>
  );
}

function download(stats: Summary) {
  const lines = [["world", "entries", "active_ms", "online"].join(",")];
  for (const [id, row] of Object.entries(stats.worlds)) {
    lines.push([id, row.entries, row.ms, stats.live.find(([k]) => k === id)?.[1] || 0].join(","));
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }));
  link.download = "ekza-worlds-" + new Date().toISOString().slice(0, 10) + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Worlds({ stats, report }: { stats: Summary; report: Report }) {
  const [sort, set] = useState<"entries" | "ms" | "live">("entries");
  const [expanded, toggle] = useState(false);
  const rows = Object.entries(stats.worlds).sort(([a, x], [b, y]) =>
    sort === "live" ? (report.online[b] || 0) - (report.online[a] || 0) : y[sort] - x[sort],
  );
  const sortBy = (by: typeof sort, title: string) => (
    <th aria-sort={sort === by ? "descending" : "none"}>
      <button onClick={() => set(by)}>
        {title}
        {sort === by && " ↓"}
      </button>
    </th>
  );
  return (
    <section className="card worlds">
      <div className="line">
        <h2>
          {t("Посещения миров", "World visits", "世界访问量")} <em>{rows.length}</em>
        </h2>
        <button className="quiet" disabled={!rows.length} onClick={() => download(stats)}>
          <Icon kind="copy" />
          CSV
        </button>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>{t("Мир", "World", "世界")}</th>
              {sortBy("entries", words.entries)}
              {sortBy("live", t("Онлайн", "Online", "在线"))}
              {sortBy("ms", t("Активное время", "Active time", "活跃时长"))}
              <th>{t("Доля времени", "Time share", "时长占比")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, expanded ? rows.length : 8).map(([id, row]) => {
              const ratio = pct(row.ms, stats.activeMs);
              return (
                <tr key={id}>
                  <td>
                    <Planet id={id} />
                  </td>
                  <td>{number(row.entries)}</td>
                  <td className={report.online[id] ? "mint" : ""}>{report.online[id] || "—"}</td>
                  <td>{duration(row.ms)}</td>
                  <td>
                    <div className="share">
                      <div className="track">
                        <i style={{ width: ratio + "%", backgroundColor: world(id)[2] }} />
                      </div>
                      {ratio}%
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="empty">{empty}</p>}
      {rows.length > 8 && (
        <button className="expand" onClick={() => toggle(!expanded)}>
          {expanded
            ? t("Свернуть", "Show fewer", "收起")
            : t("Все миры", "All worlds", "全部世界") + " · " + rows.length}
        </button>
      )}
    </section>
  );
}
function Board({ report, hours }: { report: Report; hours: number }) {
  const stats = useMemo(() => summary(report, hours), [report, hours]);
  const { live, online, peak, languages, devices, sessions, engaged, entered, flows, lengths } = stats;
  const labels = [
    t("До минуты", "Under 1 min", "不足 1 分钟"),
    t("1–5 мин", "1–5 min", "1–5 分钟"),
    t("5–15 мин", "5–15 min", "5–15 分钟"),
    t("От 15 мин", "15+ min", "15 分钟以上"),
  ];
  const last = report.latest ? time(report.latest * 1000) : "—";
  return (
    <>
      <div className="kpis">
        <Card
          i={0}
          label={t("Сейчас онлайн", "Online now", "当前在线")}
          value={number(online)}
          note={words.peak + " · " + peak}
        />
        <Card
          i={1}
          label={words.sessions}
          value={number(sessions)}
          note={t("Входов в миры", "World entries", "世界进入次数") + " · " + number(entered)}
        />
        <Card
          i={2}
          label={t("Средняя сессия", "Average session", "平均会话时长")}
          value={sessions ? duration(stats.average) : "—"}
          note={t("Включая текущие", "Includes ongoing sessions", "含当前会话")}
        />
        <Card
          i={3}
          label={t("Активное время", "Active time", "活跃时长")}
          value={duration(stats.activeMs)}
          note={t("Без фоновых вкладок", "Foreground only", "仅前台时间")}
        />
      </div>
      <div className="split">
        <Plot stats={stats} />
        <section className="card live">
          <div className="line">
            <h2>{t("Сейчас в мирах", "Live worlds", "当前所在世界")}</h2>
            <i className="dot" />
          </div>
          <div className="stream">
            {!online && (
              <div className="empty">
                <div className="radar" />
                {t("Активных сессий нет", "No active sessions", "暂无活跃会话")}
              </div>
            )}
            {live.map(([id, n]) => (
              <div key={id} className="line">
                <Planet id={id} />
                <b>{number(n)}</b>
              </div>
            ))}
          </div>
          <div className="line caption">
            <span>{t("Последнее событие", "Latest event", "最近活动")}</span>
            {last} UTC
          </div>
        </section>
      </div>
      <Worlds stats={stats} report={report} />
      {report.education && (
        <section className="card worlds">
          <h2>{t("Спрос на занятия с ИИ", "AI tutoring demand", "AI 教学需求")}</h2>
          {report.education.length === 0 ? (
            <p>{empty}</p>
          ) : (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("Предмет", "Subject", "科目")}</th>
                    <th>{t("Запросы", "Requests", "请求")}</th>
                    <th>{t("Ответы", "Answers", "回答")}</th>
                    <th>{t("Из них публичных", "Of which public", "其中公开")}</th>
                    <th>{t("Не по теме", "Off topic", "偏题")}</th>
                    <th>{t("Токены", "Tokens", "词元")}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.education.map((r) => (
                    <tr key={r.topic}>
                      <td>
                        {r.topic === "math"
                          ? t("Математика", "Math", "数学")
                          : r.topic === "piano"
                            ? t("Фортепиано", "Piano", "钢琴")
                            : r.topic === "garden" ? "Kepos" : "Agora"}
                      </td>
                      <td>{number(r.asked)}</td>
                      <td>{number(r.answered)}</td>
                      <td>{number(r.shared)}</td>
                      <td>{number(r.flagged)}</td>
                      <td>{number(r.tokens)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      <div className="split">
        <section className="card flows">
          <div className="line">
            <h2>{t("Частые переходы", "Top transitions", "热门路线")}</h2>
            <small>{t("Переходы", "Count", "次数")}</small>
          </div>
          {!flows.length && <p className="empty">{empty}</p>}
          {flows.slice(0, 6).map(([route, n]) => {
            const [a, b] = route.split(":");
            return (
              <div key={route} className="flow">
                <Planet id={a} />
                <Icon kind="arrow" />
                <Planet id={b} />
                <b>{number(n)}</b>
              </div>
            );
          })}
        </section>
        <section className="card interest">
          <h2>{t("Дошли до мира", "Reached a world", "进入世界")}</h2>
          <div
            className="ring"
            style={{
              background: "conic-gradient(" + colors[0] + " " + pct(engaged, sessions) + "%, #263342 0)",
            }}
          >
            <strong>{sessions ? pct(engaged, sessions) + "%" : "—"}</strong>
          </div>
          <b>
            {number(engaged)} / {number(sessions)} {t("сессий", "sessions", "个会话")}
          </b>
          <p>
            {t(
              "Посетили игровой мир, включая вход по прямой ссылке. Зал и каталоги не учитываются.",
              "Sessions that opened a world, including direct links. Excludes the hall and catalogs.",
              "进入游戏世界的会话，含直接链接。大厅和目录不计入。",
            )}
          </p>
        </section>
      </div>
      <div className="mix">
        <section className="card">
          <h2>{t("Длина сессии", "Session length", "会话时长")}</h2>
          <Bars rows={lengths.map((n, i) => [labels[i], n])} total={sessions} />
        </section>
        <section className="card">
          <h2>{t("Устройства", "Devices", "设备")}</h2>
          <Bars
            rows={[
              [t("Компьютер", "Desktop", "电脑"), devices.desktop || 0],
              [t("Сенсорный экран", "Touchscreen", "触屏"), devices.mobile || 0],
              ["VR", devices.xr || 0],
            ]}
            total={sessions}
          />
        </section>
        <section className="card">
          <h2>{t("Язык интерфейса", "Interface language", "界面语言")}</h2>
          <Bars
            rows={[
              ["English", languages.en || 0],
              ["Русский", languages.ru || 0],
              ["简体中文", languages.zh || 0],
            ]}
            total={sessions}
          />
        </section>
      </div>
      <footer>
        <span>
          {t(
            "Сессия начинается при загрузке страницы или после 30 минут тишины. Время ставится на паузу после 2 минут без действий. Онлайн учитывает последние 50 секунд. Данные за 30 дней, без привязки к аккаунтам.",
            "A page load or 30 minutes away starts a session. Time pauses after 2 minutes of inactivity. Live counts use a 50-second window. Totals are retained for 30 days without account data.",
            "加载页面或离开 30 分钟后开始新会话。2 分钟无操作后暂停计时。在线统计覆盖最近 50 秒。汇总数据保留 30 天，不关联账号。",
          )}
        </span>
        <b>
          {t("Сервер работает", "Server uptime", "服务器运行时间")} · {duration(report.uptime * 1000)}
        </b>
      </footer>
    </>
  );
}

const ranges = [
  [24, t("24 часа", "24 hours", "24 小时")],
  [168, t("7 дней", "7 days", "7 天")],
  [720, t("30 дней", "30 days", "30 天")],
] as const;
const views = {
  overview: t("Обзор", "Overview", "概览"),
  journey: t("Воронка и возвраты", "Funnel & returns", "转化与留存"),
  activity: t("Миры и друзья", "Worlds & friends", "世界与好友"),
  compute: t("GPU и ответы", "GPU & responses", "GPU 与响应"),
};
type View = keyof typeof views;
function selectedView(): View {
  const name = location.hash.slice(1);
  return Object.prototype.hasOwnProperty.call(views, name) ? name as View : "overview";
}

function App() {
  const [view, setView] = useState<View>(selectedView);
  useEffect(() => {
    const change = () => setView(selectedView());
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const [hours, range] = useState(24);
  const [key, auth] = useState("");
  const [data, show] = useState<{ hours: number; report: Report } | null>(null);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [counter, refresh] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  function login(e: FormEvent) {
    e.preventDefault();
    const value = field.current?.value.trim();
    if (value) auth(value);
  }
  function logout() {
    show(null);
    auth("");
    warn("");
    wait(false);
  }
  useEffect(() => {
    if (!key) return;
    let active = true;
    let timer: number;
    const controller = new AbortController();
    async function read() {
      wait(true);
      const timeout = window.setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch("/api/pulse/report?hours=" + hours, {
          credentials: "omit",
          cache: "no-store",
          signal: controller.signal,
          headers: { Authorization: "Bearer " + key },
          redirect: "error",
        });
        if (!active) return;
        if (response.status === 401 || response.status === 403) {
          logout();
          warn(t("Проверьте ключ доступа.", "Check your access key.", "请检查访问密钥。"));
          return;
        }
        if (!response.ok) throw Error();
        const report: Report = await response.json();
        if (!report.now || !report.hours) throw Error();
        if (active) {
          show({ report, hours });
          warn("");
        }
      } catch {
        if (active) {
          warn(
            t(
              "Не удалось обновить отчёт. Повторите попытку.",
              "Unable to update the report. Try again.",
              "报告更新失败，请重试。",
            ),
          );
          if (!data) auth("");
        }
      } finally {
        clearTimeout(timeout);
        if (active) {
          wait(false);
          timer = window.setTimeout(() => refresh((v) => v + 1), 20000);
        }
      }
    }
    void read();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, hours, counter]);

  return (
    <main className={data ? "board" : "access"}>
      <header>
        <Logo />
        <div className="actions">
          {data && (
            <span className="sync">
              <i className={error ? "dot stale" : "dot"} />
              {time(data.report.now * 1000)} UTC
            </span>
          )}
          <LanguagePicker />
          {data && (
            <button className="quiet" aria-label={t("Выйти", "Sign out", "退出")} onClick={logout}>
              <Icon kind="logout" />
            </button>
          )}
        </div>
      </header>
      {!data ? (
        <div className="login">
          <div className="orbit" aria-hidden="true">
            <div className="orb" />
            <i />
            <i />
            <i />
            <span className="sat">♞</span>
            <span className="sat">♫</span>
            <span className="sat">∫</span>
          </div>
          <form className="card" onSubmit={login}>
            <div className="lock">
              <Icon kind="key" />
            </div>
            <h1>{t("Пульс миров", "World pulse", "世界动态")}</h1>
            <p>
              {t(
                "Закрытая статистика Ekza Space для команды проекта.",
                "Private Ekza Space analytics for the project team.",
                "仅限项目团队访问的 Ekza Space 统计数据。",
              )}
            </p>
            <label>
              {t("Ключ доступа", "Access key", "访问密钥")}
              <input
                ref={field}
                type="password"
                autoComplete="current-password"
                required
                maxLength={96}
                disabled={busy}
              />
            </label>
            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}
            <button type="submit" className="primary" disabled={busy}>
              {busy
                ? t("Проверяем…", "Checking…", "正在验证…")
                : t("Открыть отчёт", "Open report", "打开报告")}
              <Icon kind="arrow" />
            </button>
          </form>
        </div>
      ) : (
        <>
          <div className="hero">
            <div>
              <h1>{t("Активность миров", "World activity", "世界活跃度")}</h1>
              <p>
                {date((Math.floor(data.report.now / 3600) - data.hours + 1) * 3600000)} —{" "}
                {date(data.report.now * 1000)} ·{" "}
                {t("обновление каждые 20 сек", "refreshes every 20s", "每 20 秒刷新")}
              </p>
            </div>
            <div className="actions">
              <div className="tabs">
                {ranges.map(([h, label]) => (
                  <button key={h} onClick={() => range(h)} aria-pressed={hours === h}>
                    {label}
                  </button>
                ))}
              </div>
              <button
                className="quiet"
                aria-label={t("Обновить", "Refresh", "刷新")}
                disabled={busy}
                onClick={() => refresh(counter + 1)}
              >
                <Icon kind="refresh" />
              </button>
            </div>
          </div>
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          {!data.report.storage && (
            <div className="alert" role="alert">
              {t(
                "Ошибка сохранения статистики на сервере.",
                "Storage error on the server.",
                "服务器数据保存失败。",
              )}
            </div>
          )}
          <nav className="pulse-nav" aria-label="Pulse">
            {(Object.keys(views) as View[]).map((id) => (
              <a key={id} href={"#" + id} aria-current={id === view ? "page" : undefined}>
                {views[id]}
              </a>
            ))}
          </nav>
          {data.hours === hours ? (
            view === "journey" ? <JourneyPanel report={data.report} /> :
            view === "activity" ? <ActivityPanel report={data.report} /> :
            view === "compute" ? <ComputePanel report={data.report} /> :
            <Board report={data.report} hours={hours} />
          ) : (
            !error && <div className="empty">···</div>
          )}
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("pulse")!).render(<App />);
