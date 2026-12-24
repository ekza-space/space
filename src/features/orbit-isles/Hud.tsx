import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { GamePresence } from "../scenes/useSpaceGame";
import MobileControls from "../../components/MobileControls";
import { useEngineInputStore } from "../../engine/input";
import { releaseMovementInput } from "../../utils/useReleaseMovementInputOnHidden";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { ekza, requestSpaceWorld, useEkza } from "../ekza/store";
import { Icon } from "../sky-trail/TrailIcons";
import { liveId, openPublished, TrailCloud } from "../sky-trail/cloud";
import { decode, LIMIT, materials, THEMES } from "./model";
import { parseWorld, PERSONAL_CANVAS, personalWorldPath, SANDBOX, worldFormat, worldPath, WorldSession } from "./session";
import "./isles.css";

type Sync = TrailCloud<WorldSession>;
type Panel = "sandbox" | "worlds" | "share" | "remix" | "reset" | "leave";
const caption = {
  device: "On device",
  pending: "Saving…",
  ready: "Cloud saved",
  offline: "Offline",
  saving: "Saving…",
  loading: "Checking…",
  conflict: "Choose version",
  error: "Retry sync",
};

function Tile({ value }: { value: number }) {
  const { cap, wall } = materials[value];
  return (
    <svg aria-hidden="true" width="34" height="34" viewBox="0 0 40 40">
      {value === 0 ? (
        <g fill="none" stroke="#ffaaa9" strokeWidth="2.6" strokeLinejoin="round">
          <path d="M5 24 23 5l12 12-17 18h-3L5 24Zm9-10 12 12M15 35h20" />
        </g>
      ) : (
        <>
          <path fill={wall} d="M3 11 20 4l17 7v18l-17 8L3 29Z" />
          <path fill="#292450" opacity=".29" d="m3 11 17 8v18L3 29Z" />
          <path fill={cap} d="m3 11 17-8 17 8v3l-17 8-17-8Z" />
          <path stroke="white" strokeOpacity=".42" fill="none" d="m4 11 16 8 16-8M20 20v14" />
          {value === 7 && (
            <path fill="#fff7dd" d="M20 3q5 1 3 6 9-1 6 5-3 2-7 0-1 7-5 3-2-2 0-4-9 3-7-3 2-3 7-1-2-5 3-6" />
          )}
          {value === 6 && <path fill="white" d="m20 3 2 6 7 2-7 2-2 6-2-6-7-2 7-2Z" />}
        </>
      )}
    </svg>
  );
}

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="oi-dialog"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close panel" onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function CopyLink({ url, label }: { url: string; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [text, set] = useState("Copy");
  return (
    <div className="oi-link">
      <input ref={input} readOnly aria-label={label} value={url} onFocus={(e) => e.target.select()} />
      <button
        className="mint"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            set("Copied");
          } catch {
            input.current?.focus();
            input.current?.select();
            set("Select link");
          }
        }}
      >
        {text}
      </button>
    </div>
  );
}

function Collection({
  sync,
  close,
  open,
  change,
  joinSandbox,
}: {
  sync: Sync;
  joinSandbox: () => void;
  close: () => void;
  open: (panel: Panel) => void;
  change: (slot: number) => void;
}) {
  const { account, pairing, busy, error, connected } = useEkza();
  const status = useSyncExternalStore(sync.subscribe, sync.snapshot);
  const { session, remote } = sync;
  const [choice, choose] = useState<"device" | "cloud" | "publish" | "unpublish">();
  const ready = status.phase === "ready";
  const published = remote?.shareId;
  const changed = remote?.publishedCode !== remote?.code;
  const local = session.snapshot();
  const comparison = (ready && !status.linked) || status.phase === "conflict";
  if (choice && (ready || status.phase === "conflict")) {
    const [title, help, action] = {
      device: [
        "Replace cloud save?",
        "Use the world on this device for future saves. The current published version stays the same.",
        "Replace save",
      ],
      cloud: [
        "Use cloud version?",
        status.linked
          ? "Unsynced edits here will be lost. Copy a snapshot first to keep both."
          : "Your guest draft will be here when you sign out.",
        "Use cloud",
      ],
      publish: [
        published ? "Update published world?" : "Publish this world?",
        "Anyone with the link can explore and remix this version. Later edits stay private until you publish again.",
        "Publish",
      ],
      unpublish: [
        "Turn off sharing?",
        "This link will stop working. Copies already saved by friends will still work.",
        "Disable link",
      ],
    }[choice];
    return (
      <Dialog title={title} close={() => choose(undefined)}>
        <p>{help}</p>
        <button
          className="mint"
          onClick={() => {
            if (choice === "device" || choice === "cloud") sync.choose(choice);
            else void sync.flush(choice);
            choose(undefined);
          }}
        >
          {action}
        </button>
      </Dialog>
    );
  }
  return (
    <Dialog title="My worlds" close={close}>
      <div className="oi-slots">
        {THEMES.map((name, i) => {
          const saved = status.items.find((it) => it.room === i + 1);
          return (
            <button
              key={name}
              aria-pressed={i + 1 === session.slot}
              onClick={() => (i + 1 === session.slot ? close() : change(i + 1))}
            >
              <Tile value={[1, 7, 3][i]} />
              {name}
              <small>{i + 1 === session.slot ? "Here" : saved ? "Cloud" : "Open"}</small>
            </button>
          );
        })}
      </div>
      <button onClick={joinSandbox}>Join public Sandbox</button>
      <h3>
        {THEMES[session.slot - 1]} · {local.changes} / {LIMIT} edits
      </h3>
      {!account ? (
        <>
          <p>
            Keep building on another device with your Ekza account. Guest worlds stay here until you save
            them.
          </p>
          {pairing ? (
            <>
              <strong className="oi-pair">{pairing.userCode}</strong>
              <p>Confirm this code in Ekza Hub and come back.</p>
              <a className="mint" target="_blank" rel="noopener noreferrer" href={pairing.verificationUrl}>
                Open Ekza Hub
              </a>
            </>
          ) : (
            <button disabled={busy || !connected} className="mint" onClick={() => void ekza.connect()}>
              <Icon name="cloud" />
              {!connected ? "Connecting…" : busy ? "Please wait…" : "Connect Ekza"}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      ) : (
        <>
          <p>
            {account.account.username} · {status.linked ? caption[status.phase] : "On this device"}
          </p>
          {comparison ? (
            <>
              {remote ? (
                <>
                  <p role="alert">
                    Two versions. This device has {local.changes} edits. Cloud v{remote.revision} has{" "}
                    {(remote.code.length - 5) / 3}. Choose the one to keep.
                  </p>
                  <div className="oi-row">
                    <button onClick={() => choose("device")}>Use device</button>
                    <button className="mint" onClick={() => choose("cloud")}>
                      Open cloud
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>Save a private copy. New edits will sync automatically.</p>
                  <button className="mint" onClick={() => sync.choose("device")}>
                    Save to account
                  </button>
                </>
              )}
            </>
          ) : ready && status.linked ? (
            <>
              <p role="status">
                {!published
                  ? "Only you can see this world."
                  : changed
                    ? "Your latest edits are private."
                    : "Published link is up to date."}
              </p>
              {published && (
                <CopyLink
                  label="Published world link"
                  url={location.origin + "/space/1" + worldPath(session.slot, "live-" + published)}
                />
              )}
              <div className="oi-row">
                {(!published || changed) && (
                  <button className="mint" onClick={() => choose("publish")}>
                    <Icon name="share" />
                    {published ? "Update link" : "Publish world"}
                  </button>
                )}
                {published && <button onClick={() => choose("unpublish")}>Disable link</button>}
              </div>
            </>
          ) : (
            <p role="status">{status.error || caption[status.phase]}</p>
          )}
          {(ready || status.phase === "error") && (
            <button className="quiet" onClick={() => void sync.refresh()}>
              Refresh saves
            </button>
          )}
        </>
      )}
      <div className="oi-row">
        <button onClick={() => open("share")}>
          <Icon name="share" />
          Share or open
        </button>
        <button disabled={!local.changes} onClick={() => open("reset")}>
          Reset world
        </button>
      </div>
    </Dialog>
  );
}

function Presence({ status, players, retry, sandbox }: GamePresence & { sandbox: boolean }) {
  if (status === "online") {
    return (
      <span className="oi-presence">
        <span>{players} online</span> · {sandbox ? "Anyone can build or remove blocks" : "Builds stay private"}
      </span>
    );
  }
  if (status === "connecting" || status === "joining") {
    return <span className="oi-presence">Connecting to players…</span>;
  }
  return <button className="oi-retry" onClick={retry}>{sandbox ? "Read only" : "Playing solo"} · Reconnect</button>;
}

export default function IslesHud({
  session,
  presence,
  leave,
  enabled,
}: {
  session: WorldSession;
  presence: GamePresence;
  leave: () => void;
  enabled: boolean;
}) {
  const { account, connected } = useEkza();
  const id = account?.account.id;
  const sync = useMemo(() => new TrailCloud(session, requestSpaceWorld, worldFormat), [session]);
  const state = useSyncExternalStore(sync.subscribe, sync.snapshot);
  const view = useSyncExternalStore(session.subscribe, session.snapshot);
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const { slot } = session;
  const incoming = parseWorld(hash)?.link;
  const [problem, setProblem] = useState("");
  const [attempt, retry] = useState(0);
  const [panel, setPanel] = useState<Panel>();
  const [paste, setPaste] = useState("");
  const [hint, setHint] = useState(true);
  const mobile = useIsMobileUi();
  const store = useEngineInputStore();
  const close = () => setPanel(undefined);
  const sandbox = view.sandbox;
  const personal = hash === PERSONAL_CANVAS;
  const change = (n: number, link = "") => {
    if (!sandbox) void sync.flush();
    close();
    navigate({ pathname, search, hash: personalWorldPath(n, link) }, { replace: true });
  };
  const back = () => {
    if (sandbox) leave();
    else if (view.shared) session.mine();
    else if (view.save === "failed" && !(state.linked && state.phase === "ready")) setPanel("leave");
    else {
      void sync.flush();
      leave();
    }
  };
  useLayoutEffect(() => {
    if (!session.publicSandbox) return sync.connect(id, connected);
  }, [session, sync, id, connected]);
  useEffect(() => {
    if (session.publicSandbox) return;
    const save = () => void sync.flush();
    const visible = () => (document.hidden ? save() : void sync.refresh());
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pagehide", save);
      void sync.flush();
      sync.stop();
    };
  }, [session, sync]);
  useEffect(() => {
    setProblem("");
    if (!incoming) return;
    let alive = true;
    const live = liveId(incoming);
    if (live && !connected) return;
    const load = async () => {
      try {
        const code = live ? await openPublished(requestSpaceWorld, live, worldFormat) : incoming;
        if (!alive) return;
        if (!session.preview(code)) {
          setProblem("This world link is invalid.");
          return;
        }
        navigate({ pathname, search, hash: personalWorldPath(slot) }, { replace: true });
      } catch (e) {
        if (alive)
          setProblem(
            (e as { status?: number })?.status === 404
              ? "This link has been disabled."
              : "Could not open this world.",
          );
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [incoming, connected, session, attempt, pathname, search, slot, navigate]);
  const blocked = !!panel || !!incoming || !enabled;
  useLayoutEffect(() => {
    session.paused = blocked;
    releaseMovementInput(store);
    return () => {
      session.paused = false;
      releaseMovementInput(store);
    };
  }, [session, store, blocked]);
  useEffect(() => {
    const timer = setTimeout(() => setHint(false), 7500);
    return () => clearTimeout(timer);
  }, [session]);
  useEffect(() => {
    if (!view.message) return;
    const timer = setTimeout(() => session.message(""), 2300);
    return () => clearTimeout(timer);
  }, [view.message, session]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (blocked || e.defaultPrevented || e.repeat) return;
      if (e.key === "Escape") back();
      if (view.shared) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (sandbox) return;
        if (e.shiftKey) session.redo();
        else session.undo();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (/^[1-7]$/.test(e.key)) session.select(Number(e.key));
        if (e.key.toLowerCase() === "x") session.select(0);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const status =
    view.save === "failed"
      ? "No local backup"
      : state.linked
        ? caption[state.phase]
        : sync.remote
          ? "Choose save"
          : view.save === "new"
            ? "My worlds"
            : "Saved on device";
  const sandboxStatus = !sandbox ? "" : presence.status === "offline" || presence.status === "failed"
    ? "Read only"
    : { loading: "Joining…", ready: "Saved on server", saving: "Saving…", unavailable: "Read only" }[sandbox.phase];
  const info = materials[view.selected];
  const pasted = parseWorld(paste.trim().slice(paste.indexOf("#") < 0 ? 0 : paste.trim().indexOf("#")));
  const valid = pasted && pasted.link && (liveId(pasted.link) || decode(pasted.link, pasted.slot));

  return (
    <section aria-label="Orbit Isles" className={"oi-ui" + (mobile ? " mobile" : "")}>
      <div className="oi-top">
        <button
          aria-label={view.shared ? "Back to my world" : "Leave Orbit Isles"}
          title="Back"
          onClick={back}
        >
          <Icon name="back" />
        </button>
        {view.shared ? (
          <strong>Guest world</strong>
        ) : (
          <button className="oi-title" aria-label={sandbox ? "Sandbox details" : "My worlds"}
            onClick={() => setPanel(sandbox ? "sandbox" : "worlds")}>
            <span>
              {sandbox ? "Public Sandbox" : THEMES[slot - 1]}
              <small>{sandbox ? sandboxStatus : status}</small>
            </span>
            <span aria-hidden>⌄</span>
          </button>
        )}
        <div style={{ flex: 1 }} />
        {!view.shared && !sandbox && (
          <>
            <button aria-label="Undo" title="Undo" disabled={!view.canUndo} onClick={() => session.undo()}>
              <Icon name="undo" />
            </button>
            <button aria-label="Redo" title="Redo" disabled={!view.canRedo} onClick={() => session.redo()}>
              <Icon name="redo" />
            </button>
          </>
        )}
        <button
          aria-label="Return to landing pad"
          title="Return to landing pad"
          onClick={() => session.home()}
        >
          <svg
            aria-hidden
            width="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <path d="m2 11 10-9 10 9h-2v10h-6v-7h-4v7H4V11Z" />
          </svg>
        </button>
        {!view.shared && (
          <button aria-label={sandbox ? "Invite friends" : "Share or open world"} title="Share or open"
            onClick={() => setPanel(sandbox ? "sandbox" : "share")}>
            <Icon name="share" />
          </button>
        )}
      </div>
      <div className="oi-tip" role="status">
        {!personal && !view.shared && !incoming && <Presence {...presence} sandbox={!!sandbox} />}
        {personal && !view.shared && <span className="oi-presence">Private world</span>}
        {sandbox?.phase === "unavailable" && presence.status === "online" && (
          <button className="oi-retry" onClick={sandbox.retry}>World unavailable · Retry</button>
        )}
        {view.message ||
          (view.shared
            ? "Explore freely · Your world is safe"
            : hint && !view.canUndo
              ? mobile
                ? "Tap to build · Drag to look · Pinch to zoom"
                : "Click to build · Right-click to remove · Drag to look"
              : info.name + " · " + view.changes + " / " + LIMIT)}
      </div>
      {view.shared ? (
        <div className="oi-palette">
          <button onClick={() => session.mine()}>My world</button>
          <button className="mint" onClick={() => setPanel("remix")}>
            Remix
          </button>
        </div>
      ) : (
        <div className="oi-palette" role="group" aria-label="Building materials">
          {[1, 2, 3, 4, 5, 6, 7, 0].map((n) => (
            <button
              key={n}
              aria-pressed={view.selected === n}
              aria-label={materials[n].name}
              title={materials[n].name + " (" + (n || "X") + ")"}
              onClick={() => {
                setHint(false);
                session.select(n);
              }}
            >
              <Tile value={n} />
              <small>{materials[n].name}</small>
            </button>
          ))}
        </div>
      )}
      {mobile && <MobileControls controlsEnabled={!blocked} />}
      {!mobile && (
        <div className="oi-controls">
          WASD · Move &nbsp; / &nbsp; Space · Jump &nbsp; / &nbsp; 1–7 · Material &nbsp; / &nbsp; X · Remove
        </div>
      )}

      {incoming && (
        <Dialog title="Shared world" close={() => change(slot)}>
          <p>{problem || (connected ? "Opening world…" : "Waiting for a connection…")}</p>
          {problem && <button onClick={() => retry(attempt + 1)}>Retry</button>}
          <button className="mint" onClick={() => change(slot)}>
            My world
          </button>
        </Dialog>
      )}
      {panel === "sandbox" && sandbox && (
        <Dialog title="Public Sandbox" close={close}>
          <p>Build together without signing in. Anyone can change or remove blocks. The server saves the world after each edit.</p>
          <CopyLink label="Shared Sandbox link" url={location.origin + "/space/1" + SANDBOX} />
          <h3>Your own world</h3>
          <p>Your personal Blank canvas and its saves stay separate.</p>
          <button className="mint" onClick={() => change(3)}>Open my Blank canvas</button>
        </Dialog>
      )}
      {panel === "worlds" && !sandbox && (
        <Collection
          key={id + "/" + sync.remote?.revision}
          sync={sync}
          close={close}
          open={setPanel}
          change={change}
          joinSandbox={() => {
            void sync.flush();
            navigate({ pathname: "/space/1", hash: SANDBOX }, { replace: true });
          }}
        />
      )}
      {panel === "share" && (
        <Dialog title="Share a world" close={close}>
          <p>Anyone with this snapshot can play and remix it. It stays the same when you edit.</p>
          <CopyLink
            label="World snapshot"
            url={location.origin + "/space/1" + worldPath(slot, session.draft)}
          />
          <button className="quiet" onClick={() => setPanel("worlds")}>
            Manage a permanent link
          </button>
          <h3>Visit a world</h3>
          <input
            aria-label="World link"
            placeholder="Paste a world link"
            maxLength={6600}
            autoCapitalize="off"
            spellCheck={false}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
          />
          {paste && !valid && <p role="alert">This link is invalid.</p>}
          <button
            className="mint"
            disabled={!valid}
            onClick={() => {
              if (pasted && valid) {
                change(pasted.slot, pasted.link);
                setPaste("");
              }
            }}
          >
            Open world
          </button>
        </Dialog>
      )}
      {(panel === "remix" || panel === "reset") && (
        <Dialog title={panel === "reset" ? "Restore terrain?" : "Remix this world?"} close={close}>
          <p>
            This replaces your {state.linked ? "account" : "local"} draft in {THEMES[slot - 1]}. You can undo
            it before leaving. Your published version stays the same.
          </p>
          <button
            className="mint"
            onClick={() => {
              if (panel === "reset") session.reset();
              else session.remix();
              close();
            }}
          >
            Replace my world
          </button>
        </Dialog>
      )}
      {panel === "leave" && (
        <Dialog title="Leave without saving?" close={close}>
          <p>Storage is unavailable. Copy a snapshot first to keep your world.</p>
          <div className="oi-row">
            <button className="mint" onClick={() => setPanel("share")}>
              Share
            </button>
            <button onClick={leave}>Leave</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
