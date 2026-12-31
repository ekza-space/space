import { useEffect, useRef, useState, type CSSProperties, type ComponentType, type ReactNode } from "react";
import { language, tr, locale } from "../../i18n";
import { LanguagePicker } from "../../i18n/LanguagePicker";
import { post, type Designer, type Snapshot } from "./api";
import { profile, readCast } from "./profile.mjs";
import { driveColors, type Profile, type Meeting, type ResidentSummary } from "./world";
import { Conversation, problem } from "./ResidentChat";
import { PowerChoice, type Machine, type NodeChoice } from "./PowerChoice";
import LifeDiary from "./LifeDiary";
import { WorkshopStage } from "./WorkshopStage";
import "./workshop.css";

const hall = "/space/1?lang=" + language;
const drives = { learn: tr("Исследовать"), bond: tr("Подружиться"), lead: tr("Вести за собой") };
const icons = {
  learn: "M4 20l5-11 11-5-5 11z M11 12h2 M12 11v2",
  bond: "M12 20 4 12C-2 5 8 0 12 7c4-7 14-2 8 5z",
  lead: "M5 21V4c6-4 9 4 15 0v10c-6 4-9-4-15 0",
};
const traits = { empathy: tr("Эмпатия"), resolve: tr("Решительность"), curiosity: tr("Любопытство") };
const styles = {
  expressive: tr("Эмоционально"),
  reflective: tr("Вдумчиво"),
  concise: tr("Кратко"),
  storyteller: tr("Как рассказчик"),
};
const initial: Profile = {
  avatar: "kitten",
  name: tr("Луми"),
  role: tr("Собиратель звёздных карт"),
  goal: tr("Найти попутчика и разгадать, куда ведёт самый тихий портал."),
  drive: "learn",
  style: "expressive",
  empathy: 78,
  resolve: 46,
  curiosity: 92,
};
type Saved = {
  id: string;
  revision: number;
  slot: number | null;
  power?: ResidentSummary["power"];
  until: number | null;
  profile: Profile;
};
type State = { nodes: Machine[]; mine: Saved[]; hall: ResidentSummary[]; met: Meeting[]; selected?: string };
type Boundary = ComponentType<{ children: ReactNode }>;
function keys<T extends object>(obj: T) {
  return Object.keys(obj) as (keyof T)[];
}

function Library({ close, children }: { close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={dialog} onCancel={close} className="wk-library" aria-label={tr("Мои герои")}>
      <div>
        <h2>{tr("Мои герои")}</h2>
        <button onClick={close} aria-label={tr("Close")}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}

export default function Workshop({ boundary: Boundary }: { boundary: Boundary }) {
  const [state, set] = useState<State>();
  const [current, select] = useState<Saved>();
  const [draft, edit] = useState(initial);
  const [preview, test] = useState(false);
  const [node, chooseNode] = useState<NodeChoice | null>();
  const [diary, read] = useState(false);
  const [meeting, open] = useState<Meeting>();
  const [library, show] = useState(false);
  const [designers, studio] = useState<Designer[]>([]);
  const [cast, imported] = useState<Profile[]>([]);
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const [saved, mark] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const assigned = state?.mine.find((item) => item.id === current?.id)?.power;
  const live = current?.slot != null;
  const active = state?.mine.filter((p) => p.slot !== null).length ?? 0;
  const valid = [draft.name, draft.role, draft.goal].every((s) => s.trim());
  const dirty = keys(draft).some((key) => draft[key] !== (current?.profile ?? initial)[key]);
  const accent = driveColors[draft.drive];

  function load(item?: Saved, data: Profile = item?.profile ?? initial) {
    select(item);
    chooseNode(undefined);
    edit(data);
    show(false);
    imported([]);
    mark(false);
    warn("");
  }
  useEffect(() => {
    document.title = tr("Мастерская персонажей") + " · Ekza Space";
    post<State>("resident/state")
      .then((data) => {
        set(data);
        load(data.mine.find((item) => item.slot !== null) ?? data.mine[0]);
      })
      .catch((e) => warn(problem(e)));
  }, []);
  useEffect(() => {
    if (!state || busy || library) return;
    let active = true;
    let timer: number;
    const refresh = async () => {
      if (!document.hidden) {
        try {
          const next = await post<State>("resident/state");
          if (active) set(next);
        } catch {
          if (active)
            set(
              (prev) =>
                prev && {
                  ...prev,
                  nodes: prev.nodes.map((n) => ({ ...n, online: false })),
                  mine: prev.mine.map((item) =>
                    item.power?.nodeId ? { ...item, power: { ...item.power, status: "offline" } } : item
                  ),
                }
            );
        }
      }
      if (active) timer = window.setTimeout(refresh, 5000);
    };
    timer = window.setTimeout(refresh, 5000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [!!state, busy, library]);
  useEffect(() => {
    if (!dirty || busy) return;
    const prevent = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty, busy]);

  useEffect(() => {
    if (!library) return;
    let active = true;
    // Keep saved designers as independent copies. Their furniture jobs and
    // preferred operator are never used as instructions or identity for a resident.
    post<Snapshot>("state")
      .then(({ characters, me }) => {
        if (active) studio(characters.filter((person) => person.ownerId === me.id));
      })
      .catch(() => {
        if (active) studio([]);
      });
    post<State>("resident/state")
      .then((data) => {
        if (active) set(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [library]);

  function fromDesigner(person: Designer) {
    const shorten = (text: string, n: number) =>
      Array.from(text.trim().replace(/\s+/gu, " ")).slice(0, n).join("");
    choose(undefined, {
      ...initial,
      avatar: person.avatar,
      name: shorten(person.name, 24),
      role: shorten(person.personality, 120),
      goal: tr("Помочь гостю придумать комнату мечты."),
      drive: "bond",
    });
  }

  function change(part: Partial<Profile>) {
    edit({ ...draft, ...part });
    mark(false);
    warn("");
  }
  function choose(item?: Saved, data?: Profile) {
    if (dirty && !window.confirm(tr("Отбросить несохранённые изменения?"))) return;
    load(item, data);
  }
  function companion() {
    const kitten = draft.avatar === "orbit";
    choose(undefined, {
      ...initial,
      avatar: kitten ? "kitten" : "orbit",
      name: draft.name === tr("Кай") ? tr("Луми") : tr("Кай"),
      role: tr("Дружелюбный проводник по музыкальным мирам"),
      goal: tr("Собрать друзей в зале и устроить первый концерт."),
      drive: "bond",
      style: "reflective",
      empathy: 92,
      resolve: 60,
      curiosity: 58,
    });
  }
  async function save(path: "send" | "save" | "recall" | "power", selectedNode = node) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const data = await post<State>("resident/" + path, {
        id: current?.id,
        revision: current?.revision,
        profile: profile(draft),
        ...(path === "send" || path === "power" ? { node: selectedNode, binding: assigned?.binding } : {}),
      });
      set(data);
      load(data.mine.find((item) => item.id === data.selected));
      if (path === "save") chooseNode(selectedNode);
      if (path === "send") location.assign(hall + "&resident=" + data.selected);
      else mark(path === "save");
    } catch (e) {
      warn(problem(e));
    } finally {
      wait(false);
    }
  }
  async function importFile(chosen?: File) {
    if (!chosen) return;
    imported([]);
    warn("");
    try {
      if (chosen.size > 65536) throw new Error();
      const scene = JSON.parse(await chosen.text());
      imported(readCast(scene, draft.avatar, initial.goal));
    } catch {
      warn(tr("Проверьте файл «Сцена JSON» из Kepos. Нужны от двух до четырёх героев."));
    }
  }

  if (!state)
    return (
      <div className="empty">
        {error || tr("Открываем студию…")}
        {error && <a href={"/characters.html?lang=" + language}> ← {tr("Студия")}</a>}
      </div>
    );

  return (
    <main className="workshop" style={{ "--accent": accent } as CSSProperties}>
      <section className="wk-stage" aria-label={tr("Предпросмотр")}>
        <Boundary>
          <WorkshopStage avatar={draft.avatar} drive={draft.drive} />
        </Boundary>
        <div className="wk-hud">
          <a href={hall}>← {tr("Portal Hall")}</a>
          <a className="wordmark" href={"/characters.html?lang=" + language}>
            ekza<span>space</span>
          </a>
        </div>
        <div className="wk-caption">
          <div>
            <small>NPC　/　{live ? tr("В зале") : tr("Предпросмотр")}</small>
            <h1>
              <bdi>{draft.name.trim() || tr("Новый герой")}</bdi>
            </h1>
          </div>
          <button
            type="button"
            disabled={!valid || busy}
            onClick={() => {
              try {
                profile(draft);
                test(true);
              } catch (e) {
                warn(problem(e));
              }
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path d="M7 4h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H9l-6 3V8a4 4 0 0 1 4-4Z" />
              <path d="M8 11h1m3 0h1m3 0h1" />
            </svg>
            {tr("Пробная реплика")}
          </button>
        </div>
      </section>
      <section className="wk-panel">
        <div className="wk-top">
          <button type="button" disabled={busy} onClick={() => show(true)}>
            {tr("Мои герои")} {state.mine.length > 0 && <b>{state.mine.length}</b>} 　⌄
          </button>
          {current && (
            <button type="button" className="wk-life" onClick={() => read(true)} disabled={busy}>
              {tr("Жизнь в зале")}
            </button>
          )}
          <LanguagePicker />
        </div>
        <div className="wk-title">
          <h2>{tr("Мастерская персонажей")}</h2>
          <button type="button" disabled={busy} onClick={() => show(true)} title={tr("Импорт из Kepos")}>
            Kepos ↗
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!live && valid) void save("save");
          }}
        >
          <PowerChoice
            nodes={state.nodes}
            selected={node}
            assigned={live ? assigned : undefined}
            busy={busy || (live && !assigned)}
            choose={(n) => (live ? void save("power", n) : chooseNode(n))}
          />
          <fieldset disabled={busy || live}>
            <div className="wk-pair">
              <label>
                {tr("Имя")}
                <input
                  required
                  value={draft.name}
                  maxLength={24}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>
              <label>
                {tr("Облик")}
                <select
                  value={draft.avatar}
                  onChange={(e) => change({ avatar: e.target.value as Profile["avatar"] })}
                >
                  <option value="kitten">Orbit Kitten</option>
                  <option value="orbit">Orbit</option>
                </select>
              </label>
            </div>
            <label>
              {tr("Роль и характер")}
              <input
                required
                value={draft.role}
                maxLength={120}
                onChange={(e) => change({ role: e.target.value })}
              />
            </label>
            <label>
              {tr("Цель в мире")}
              <textarea
                required
                rows={2}
                maxLength={120}
                value={draft.goal}
                onChange={(e) => change({ goal: e.target.value.replace(/[\r\n]/g, " ") })}
              />
            </label>
            <div className="wk-drive" role="group" aria-label={tr("Мотивация")}>
              {keys(drives).map((drive) => (
                <button
                  type="button"
                  key={drive}
                  aria-pressed={draft.drive === drive}
                  onClick={() => change({ drive })}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d={icons[drive]} />
                  </svg>
                  {drives[drive]}
                </button>
              ))}
            </div>
            <div className="wk-traits">
              {keys(traits).map((trait) => (
                <label key={trait}>
                  {traits[trait]}
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={draft[trait]}
                    style={{ "--level": draft[trait] + "%" } as CSSProperties}
                    onChange={(e) => change({ [trait]: Number(e.target.value) })}
                  />
                  <output>{draft[trait]}</output>
                </label>
              ))}
            </div>
            <label className="wk-speech">
              {tr("Манера речи")}
              <select
                value={draft.style}
                onChange={(e) => change({ style: e.target.value as Profile["style"] })}
              >
                {keys(styles).map((k) => (
                  <option key={k} value={k}>
                    {styles[k]}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
          <div className="wk-footer">
            {live && active === 1 && (
              <button className="wk-companion" type="button" disabled={busy} onClick={companion}>
                <span>＋ {tr("Создать напарника")}</span>
                <small>{tr("Герои смогут познакомиться")}</small>
              </button>
            )}
            <p role="status">
              {error ? (
                <span role="alert">{error}</span>
              ) : live && current?.until ? (
                tr(
                  "Герой в зале до {0}. Чтобы изменить его, верните в мастерскую.",
                  new Date(current.until).toLocaleDateString(locale)
                )
              ) : active >= 2 ? (
                tr("В зале уже два ваших героя. Верните одного из них в мастерскую.")
              ) : (
                tr(
                  "Герой будет гулять и знакомиться в зале 7 дней, даже когда вы выйдете. Вернуть его можно в любой момент."
                )
              )}
            </p>
            <div>
              {live ? (
                <>
                  <button type="button" disabled={busy} onClick={() => save("recall")}>
                    {tr("Вернуть")}
                  </button>
                  <a href={hall + "&resident=" + current?.id}>{tr("Встретиться в зале")} →</a>
                </>
              ) : (
                <>
                  <button type="submit" disabled={busy || !valid}>
                    {saved ? tr("Сохранено") : tr("Сохранить")}
                  </button>
                  <button type="button" disabled={busy || !valid || active >= 2} onClick={() => save("send")}>
                    {tr("Отправить в зал")} →
                  </button>
                </>
              )}
            </div>
          </div>
        </form>
      </section>
      {diary && current && (
        <LifeDiary id={current.id} name={current.profile.name} close={() => read(false)} />
      )}
      {library && (
        <Library
          close={() => {
            show(false);
            imported([]);
            warn("");
          }}
        >
          <button onClick={() => choose()}>＋ {tr("Новый герой")}</button>
          {state.mine.map((item) => (
            <button key={item.id} onClick={() => choose(item)}>
              <bdi>{item.profile.name}</bdi>{" "}
              <small>{item.slot !== null ? tr("В зале") : item.profile.role}</small>
            </button>
          ))}
          <h3>{tr("Импорт из Kepos")}</h3>
          <p>
            {tr(
              "Выберите «Сцена JSON» и одного участника. Его характер и цель перенесутся в новый черновик."
            )}
          </p>
          <input
            hidden
            ref={file}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              void importFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button onClick={() => file.current?.click()}>{tr("Открыть файл")} ↗</button>
          {error && <p role="alert">{error}</p>}
          {cast.map((person, i) => (
            <button key={i} onClick={() => choose(undefined, person)}>
              <bdi>{person.name}</bdi>
              <small>{person.role}</small>
            </button>
          ))}
          {designers.length > 0 && (
            <>
              <h3>{tr("Из студии декораторов")}</h3>
              <p>
                {tr("Создайте копию со своим обликом, именем до 24 знаков и началом описания до 120 знаков.")}
              </p>
              {designers.map((person) => (
                <button key={person.id} onClick={() => fromDesigner(person)}>
                  <bdi>{person.name}</bdi>
                  <small>{person.avatar === "kitten" ? "Orbit Kitten" : "Orbit"}</small>
                </button>
              ))}
            </>
          )}
          {state.met.length > 0 && (
            <>
              <h3>{tr("Мои разговоры")}</h3>
              {state.met.map((person) => (
                <button
                  key={person.id}
                  onClick={() => {
                    show(false);
                    open(person);
                  }}
                >
                  {person.name} →
                </button>
              ))}
            </>
          )}
        </Library>
      )}
      {preview && <Conversation name={draft.name} profile={draft} close={() => test(false)} />}
      {meeting && (
        <Conversation
          name={meeting.name}
          id={meeting.id}
          revision={state.hall.find((r) => r.id === meeting.id)?.revision}
          close={() => open(undefined)}
          onClear={() => set({ ...state, met: state.met.filter((m) => m.id !== meeting.id) })}
        />
      )}
    </main>
  );
}
