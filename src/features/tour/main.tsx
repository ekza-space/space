import { Component, useState, useRef, useCallback, useEffect, type ReactNode, type MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import { EkzaLogo } from "./Brand";
import { words, directory, extra, spaceLink, signup, githubStop, resourceTarget, type Lang } from "./content";
import mark from "./github.svg";
import { WalkHud, useWalkControl } from "./Walk";
import { useGuide, classic, enterFromHost, post, initialStop, useArrival, embedded, scrollArrival } from "./bridge";
import { returnSwipe } from "./embed";
import { World } from "./World";
import { Chat, Icon, Portrait } from "./Controls";
import "./tour.css";

class SceneBoundary extends Component<{ children: ReactNode; onFail: () => void }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
const langs: Record<Lang, string> = { en: "English", ru: "Русский", zh: "中文" };
function supports3D() {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
}
const gpu = supports3D();
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const number = (n: number) => String(n).padStart(2, "0");

function Tour() {
  const [index, visit] = useState(initialStop);
  const [revealed, setRevealed] = useState(false);
  const [loaded, show] = useState(false);
  const [failed, fail] = useState(!gpu);
  const [panel, open] = useState<"lang" | "menu" | "chat" | null>(null);
  const control = useWalkControl();
  const [walking, walk] = useState(false);
  const { progress, reading, story } = useArrival();
  const paused = !!panel || reading || progress < 1;
  const onRead = () => story(index);
  const exit = useCallback(() => walk(false), []);
  const guide = useGuide(index, loaded);
  const { lang, select } = guide;
  const t = words[lang];
  const kitten = failed ? index > 0 : revealed;
  const askLabel = kitten ? t.ask : t.askOrbit;
  const last = t.steps.length - 1;
  const github = index === githubStop;
  const resource = index ? extra(lang)[index - 1] : spaceLink(lang);
  const [title, highlight, body] = t.steps[index];
  const onEntry = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (enterFromHost(lang, e.currentTarget.href)) e.preventDefault();
  };
  const resourceLink = (
    <a className={github ? "primary" : "secondary"} href={resource} onClick={onEntry} {...resourceTarget(resource)}>
      {index ? t.resources[index - 1] : t.enter}
      <Icon name="out" size={17} />
    </a>
  );
  const look = useRef({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | undefined>(undefined);
  const ready = useCallback(() => show(true), []);
  const error = useCallback(() => {
    fail(true);
    post({ type: "ekza:error" });
  }, []);
  useEffect(() => {
    if (!gpu) error();
  }, [error]);
  const close = () => open(null);
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!panel || !surface.current) return;
    const previous = document.activeElement;
    const area = surface.current;
    area.setAttribute("inert", "");
    const first = document.querySelector<HTMLElement>(".glass button");
    first?.focus({ preventScroll: true });
    return () => {
      area.removeAttribute("inert");
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [panel]);
  const talk = () => open("chat");
  const enter = () => {
    if (!enterFromHost(lang, spaceLink(lang))) window.open(spaceLink(lang), "_top");
  };
  function go(n: number) {
    exit();
    close();
    visit(Math.min(last, Math.max(0, n)));
  }
  function release() {
    drag.current = undefined;
    look.current = { x: 0, y: 0 };
  }
  useEffect(() => {
    const atEntrance = scrollArrival && index === 0 && !paused && !walking;
    function back() {
      release();
      post({ type: "ekza:return" });
    }
    let start: Touch | undefined;
    function touch(e: TouchEvent) {
      start = e.type === "touchstart" && e.touches.length === 1 && e.target instanceof Element && e.target.closest(".scene")
        ? e.touches[0] : undefined;
    }
    function finish(e: TouchEvent) {
      const end = e.changedTouches[0];
      if (start && end && !e.touches.length && returnSwipe(end.clientX - start.clientX, end.clientY - start.clientY))
        back();
      start = undefined;
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (paused || walking || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (atEntrance && (e.code === "PageUp" || e.code === "ArrowUp")) {
        e.preventDefault();
        return back();
      }
      if (["ArrowRight", "KeyD", "KeyW"].includes(e.code)) go(index + 1);
      if (["ArrowLeft", "KeyA", "KeyS"].includes(e.code)) go(index - 1);
    }
    window.addEventListener("keydown", key);
    window.addEventListener("blur", release);
    let pulse = 0;
    let last = performance.now();
    function scroll(e: WheelEvent) {
      if (paused || walking || e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      const now = performance.now();
      if (now - last > 150) pulse = 0;
      last = now;
      const delta = e.deltaY * (e.deltaMode === 1 ? 19 : 1);
      if (!Number.isFinite(pulse)) return;
      pulse += delta;
      if (Math.abs(pulse) > 50) {
        if (pulse < 0 && atEntrance) back();
        else go(index + Math.sign(pulse));
        pulse = Infinity;
      }
    }
    const timer = window.setTimeout(() => {
      window.addEventListener("wheel", scroll, { passive: true });
      if (atEntrance) {
        window.addEventListener("touchstart", touch, { passive: true });
        window.addEventListener("touchend", finish);
        window.addEventListener("touchcancel", touch);
      }
    }, 540);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("wheel", scroll);
      window.removeEventListener("touchstart", touch);
      window.removeEventListener("touchend", finish);
      window.removeEventListener("touchcancel", touch);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", release);
    };
  }, [index, panel, paused, walking]);

  return (
    <main
      className={
        "tour " +
        (loaded ? "visible" : "") +
        (panel === "chat" ? " talking" : "") +
        (walking ? " walking" : "") +
        (progress < 1 ? " arriving" : "")
      }
      style={{ "--reveal": Math.max(0, (progress - 0.8) * 5) } as React.CSSProperties}
    >
      <div
        className="scene"
        onPointerDown={(e) => {
          if (walking) return;
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const clamp = (n: number) => Math.max(-1, Math.min(1, n));
          look.current = {
            x: clamp((drag.current.x - e.clientX) / 150),
            y: clamp((e.clientY - drag.current.y) / 130),
          };
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
      >
        {!failed && (
          <SceneBoundary onFail={error}>
            <World
              {...{ index, look, reduced, enter, ready, error, progress, paused, reading, onRead }}
              walk={walking ? control : null}
              onReach={visit}
              talking={panel === "chat"}
              onTalk={talk}
              onKitten={setRevealed}
            />
          </SceneBoundary>
        )}
      </div>
      <div className="shade" />
      <div className="overlay" ref={surface}>
        <header>
          <button className="brand" aria-label="Ekza" onClick={() => go(0)}>
            <EkzaLogo width={134} />
          </button>
          {!walking && !failed && (
            <button
              className="pill walk"
              onClick={() => {
                release();
                walk(true);
              }}
            >
              <Icon name="drag" size={17} />
              {t.walk}
            </button>
          )}
          <button
            className="language"
            aria-label={t.lang}
            aria-expanded={panel === "lang"}
            onClick={() => open(panel === "lang" ? null : "lang")}
          >
            <Icon name="globe" />
            {lang.toUpperCase()}
            <Icon name="down" size={14} />
          </button>
          <button className="pill classic" onClick={() => classic(lang)}>
            <Icon name="layers" />
            <span>{t.classic}</span>
          </button>
          <button
            className="circle"
            aria-label={t.menu}
            aria-expanded={panel === "menu"}
            onClick={() => open(panel === "menu" ? null : "menu")}
          >
            <Icon name={panel === "menu" ? "close" : "menu"} />
          </button>
        </header>
        {walking ? (
          <WalkHud {...{ control, lang, index, paused, onRead }} onExit={exit} />
        ) : (
          <>
            <article
              key={index}
              className={github ? "github" : undefined}
              aria-hidden={panel === "chat"}
              aria-live="polite"
            >
              <div className="eyebrow">
                {github ? <img src={mark} width={21} height={21} alt="" /> : <Icon name="cube" size={21} />}
                {index === 0 ? t.tour : t.nav[index]}
              </div>
              <h1>
                {title}
                <span>{highlight}</span>
              </h1>
              <p>{body}</p>
              {embedded && (
                <button className="read" onClick={onRead}>
                  {t.read}
                  <Icon name="right" size={15} />
                </button>
              )}
              {failed && <small role="status">{t.unavailable}</small>}
              <div className="actions">
                {github && resourceLink}
                {index === last ? (
                  <a className="primary" href={spaceLink(lang)} onClick={onEntry} target="_top">
                    {t.enter}
                    <Icon name="out" />
                  </a>
                ) : (
                  <button className={github ? "secondary" : "primary"} onClick={() => go(index + 1)}>
                    {index ? t.next : t.intro}
                    <Icon name="right" size={22} />
                  </button>
                )}
                {!github && resourceLink}
              </div>
            </article>
            <footer>
              <nav className="steps" aria-label={t.tour}>
                <button
                  className="circle"
                  aria-label={t.prev}
                  disabled={!index}
                  onClick={() => go(index - 1)}
                >
                  <Icon name="left" />
                </button>
                <span>{number(index + 1)}</span>
                <div className="track">
                  {t.nav.map((name, i) => (
                    <button
                      key={i}
                      title={name}
                      aria-label={name}
                      aria-current={index === i ? "step" : undefined}
                      className={i === githubStop ? "mapStop" : index >= i ? "active" : ""}
                      onClick={() => go(i)}
                    >
                      {i === githubStop && <img src={mark} alt="" width={18} height={18} />}
                    </button>
                  ))}
                </div>
                <span>{number(last + 1)}</span>
                <button
                  className="circle"
                  aria-label={t.next}
                  disabled={index === last}
                  onClick={() => go(index + 1)}
                >
                  <Icon name="right" />
                </button>
              </nav>
              {!reduced && !failed && (
                <span className="hint">
                  <Icon name="drag" size={16} />
                  {t.jump}
                </span>
              )}
              <button
                className="pill ask"
                aria-label={askLabel}
                aria-expanded={panel === "chat"}
                onClick={() => open(panel === "chat" ? null : "chat")}
              >
                <Portrait kitten={kitten} />
                <span>{askLabel}</span>
                <Icon name="chat" />
              </button>
            </footer>
          </>
        )}
      </div>
      {panel && <div className="dismiss" onClick={close} />}
      {panel === "lang" && (
        <div className="glass languages">
          {(Object.keys(langs) as Lang[]).map((l) => (
            <button
              key={l}
              aria-pressed={lang === l}
              onClick={() => {
                select(l);
                close();
              }}
            >
              {langs[l]}
            </button>
          ))}
        </div>
      )}
      {panel === "menu" && (
        <nav className="glass menu" aria-label={t.menu}>
          <strong>{t.tour}</strong>
          {t.nav.map((name, i) => (
            <button key={i} aria-current={index === i ? "step" : undefined} onClick={() => go(i)}>
              <span>{number(i + 1)}</span>
              {name}
              <Icon name="right" size={16} />
            </button>
          ))}
          <div>
            {directory(lang).map((href, i) => (
              <a key={i} {...resourceTarget(href)} href={href}>
                {t.links[i]}
                <Icon name="out" size={13} />
              </a>
            ))}
          </div>
          <a target="_top" href={signup(lang)} className="primary">
            {t.signin}
            <Icon name="out" />
          </a>
        </nav>
      )}
      {panel === "chat" && <Chat {...{ index, guide, close, go, kitten }} />}
    </main>
  );
}
createRoot(document.getElementById("tour")!).render(<Tour />);
