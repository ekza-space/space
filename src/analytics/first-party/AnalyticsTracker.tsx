import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { language, tr } from "../../i18n";
import { SessionClock, worldFor } from "./session";

import { daysKey, observeDay, privateCourse } from "./returns";

const host = window as Window & { __ekzaPulseHandoff?: string; doNotTrack?: string };
let firstLaunch: string | undefined;
const preference = "ekza.analytics.disabled";
const change = "ekza-privacy-change";
const endpoint = "/api/pulse/visit";

function restricted() {
  const hints = navigator as Navigator & { globalPrivacyControl?: boolean };
  return hints.globalPrivacyControl === true || hints.doNotTrack === "1" || host.doNotTrack === "1";
}

function enabled() {
  try {
    return !restricted() && localStorage.getItem(preference) !== "1";
  } catch {
    return false;
  }
}

function listen(update: () => void) {
  const storage = (e: StorageEvent) => {
    if (!e.key || e.key === preference) update();
  };
  window.addEventListener(change, update);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(change, update);
    window.removeEventListener("storage", storage);
  };
}

export function AnalyticsChoice() {
  const [allowed, set] = useState(enabled);
  const [failed, setFailed] = useState(false);
  useEffect(() => listen(() => set(enabled())), []);
  return (
    <label className="mt-4 flex items-center gap-3 text-sm text-cyan-100">
      <input
        type="checkbox"
        checked={allowed}
        disabled={restricted() || failed}
        onChange={(event) => {
          try {
            localStorage.setItem(preference, event.target.checked ? "0" : "1");
            if (!event.target.checked) localStorage.removeItem(daysKey);
            window.dispatchEvent(new Event(change));
          } catch {
            setFailed(true);
          }
        }}
      />
      {tr("Allow anonymous usage statistics on this device")}
      {restricted() && <span>{tr("The browser has disabled analytics.")}</span>}
      {failed && <span role="alert">{tr("Could not save your preference.")}</span>}
    </label>
  );
}

function createClock() {
  const device = /OculusBrowser|Wolvic/i.test(navigator.userAgent)
    ? "xr"
    : matchMedia("(pointer: coarse)").matches
      ? "mobile"
      : "desktop";
  // A fresh tab uses a fresh ID. Neither storage nor login state participates.
  return new SessionClock(
    () => crypto.randomUUID().replace(/-/g, ""),
    (sample) => {
      if (!enabled() || privateCourse(location.hash)) return;
      const space = /^\/space\/[1-9]\d{0,6}\/?$/.test(location.pathname);
      if (space) firstLaunch ??= sample.id;
      const launch = space && firstLaunch === sample.id;
      const phase = document.documentElement.dataset.ekzaScene;
      const entry = launch && phase === "ready" ? performance.getEntriesByName("ekza:playable")[0] : undefined;
      const metrics = {
        launch: launch || undefined,
        journey: launch ? host.__ekzaPulseHandoff : undefined,
        day: sample.active && space ? observeDay(localStorage, Date.now()) : undefined,
        boot: entry ? Math.min(300_000, Math.round(entry.startTime)) : undefined,
        failed: launch && phase === "error" ? true : undefined,
      };
      void fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "origin",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...sample, device, lang: language, ...metrics }),
      }).catch(() => {
        /* Never block gameplay or queue a history for later upload. */
      });
    },
  );
}

let currentWorld = "site";
let overlay: string | null = null;
let signal: (() => void) | undefined;

export function useExperienceTracking(active: boolean, game: string | null) {
  useEffect(() => {
    if (!active) return;
    overlay = game === "computronium" ? "computronium" : "experience";
    signal?.();
    return () => {
      overlay = null;
      signal?.();
    };
  }, [active, game]);
}

export function useUsage(world: string, paused = false) {
  useEffect(() => {
    currentWorld = world;
    signal?.();
  }, [world]);

  useEffect(() => {
    if (paused || location.origin !== "https://space.ekza.io" || !crypto.randomUUID) return;
    try {
      localStorage.removeItem("repo_analytics_vid");
    } catch {
      /* No storage. */
    }
    let clock: SessionClock | undefined;
    let interval: number | undefined;
    let pending = 0;
    const send = (why: "tick" | "input" | "resume" | "navigate" | "scene", visible = !document.hidden) =>
      clock?.update(performance.now(), overlay ?? currentWorld, visible, why);
    const input = () => send("input");
    const focus = () => send("resume");
    const hide = () => send("tick", false);
    const schedule = () => {
      window.clearTimeout(pending);
      pending = window.setTimeout(() => send("navigate"), 0);
    };
    signal = schedule;
    function refresh() {
      if (enabled()) {
        if (clock) return;
        clock = createClock();
        interval = window.setInterval(() => send("tick"), 5000);
        schedule();
      } else {
        delete host.__ekzaPulseHandoff;
        try { localStorage.removeItem(daysKey); } catch { /* Storage blocked */ }
        window.clearInterval(interval);
        clock = undefined;
      }
    }
    const scene = new MutationObserver(() => {
      if (document.documentElement.dataset.ekzaScene !== "loading") send("scene");
    });
    scene.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ekza-scene"] });
    const unlisten = listen(refresh);
    refresh();
    const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "touchmove"];
    for (const type of events) window.addEventListener(type, input, { passive: true, capture: true });
    document.addEventListener("visibilitychange", focus);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", focus);
    return () => {
      scene.disconnect();
      signal = undefined;
      window.clearTimeout(pending);
      window.clearInterval(interval);
      unlisten();
      for (const type of events) window.removeEventListener(type, input, true);
      document.removeEventListener("visibilitychange", focus);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", focus);
    };
  }, [paused]);
}

export function FirstPartyAnalyticsTracker() {
  const { pathname, hash } = useLocation();
  useUsage(worldFor(pathname, hash), privateCourse(hash));
  return null;
}
