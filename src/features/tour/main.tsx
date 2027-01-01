import { Component, useState, useRef, useCallback, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { EkzaLogo } from "./Brand";
import { words, directory, extra, spaceLink, signup, githubStop, resourceTarget, type Lang } from "./content";
import mark from "./github.svg";
import { useGuide, classic, post, initialStop } from "./bridge";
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
  const [loaded, show] = useState(false);
  const [failed, fail] = useState(!gpu);
  const [panel, open] = useState<"lang" | "menu" | "chat" | null>(null);
  const guide = useGuide(index, loaded);
  const { lang, select } = guide;
  const t = words[lang];
  const last = t.steps.length - 1;
  const github = index === githubStop;
  const resource = index ? extra(lang)[index - 1] : spaceLink(lang);
  const [title, highlight, body] = t.steps[index];
  const resourceLink = (
    <a className={github ? "primary" : "secondary"} href={resource} {...resourceTarget(resource)}>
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
  const enter = () => window.open(spaceLink(lang), "_top");
  function go(n: number) {
    close();
    visit(Math.min(last, Math.max(0, n)));
  }
  function release() {
    drag.current = undefined;
    look.current = { x: 0, y: 0 };
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (panel || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (["ArrowRight", "KeyD", "KeyW"].includes(e.code)) go(index + 1);
      if (["ArrowLeft", "KeyA", "KeyS"].includes(e.code)) go(index - 1);
    }
    window.addEventListener("keydown", key);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", release);
    };
  }, [index, panel]);

  return (
    <main className={"tour " + (loaded ? "visible" : "") + (panel === "chat" ? " talking" : "")}>
      <div
        className="scene"
        onPointerDown={(e) => {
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
              {...{ index, look, reduced, enter, ready, error }}
              talking={panel === "chat"}
              onTalk={talk}
            />
          </SceneBoundary>
        )}
      </div>
      <div className="shade" />
      <div ref={surface}>
        <header>
          <button className="brand" aria-label="Ekza" onClick={() => go(0)}>
            <EkzaLogo width={134} />
          </button>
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
            {t.classic}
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
          {failed && <small role="status">{t.unavailable}</small>}
          <div className="actions">
            {github && resourceLink}
            {index === last ? (
              <a className="primary" href={spaceLink(lang)} target="_top">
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
            <button className="circle" aria-label={t.prev} disabled={!index} onClick={() => go(index - 1)}>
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
            aria-label={t.ask}
            aria-expanded={panel === "chat"}
            onClick={() => open(panel === "chat" ? null : "chat")}
          >
            <Portrait />
            <span>{t.ask}</span>
            <Icon name="chat" />
          </button>
        </footer>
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
      {panel === "chat" && <Chat {...{ index, guide, close, go }} />}
    </main>
  );
}
createRoot(document.getElementById("tour")!).render(<Tour />);
