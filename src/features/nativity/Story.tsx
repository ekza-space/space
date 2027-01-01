import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { language } from "../../i18n";
import { dialogue } from "./dialogues";
import { words } from "./script";
import { film, prologue, speakers, type Screening, type Speaker } from "./model";
import "./story.css";

const { text, name, caption } = words(language);
function Star() {
  return <svg viewBox="0 0 32 32" width="27" height="27" fill="currentColor" aria-hidden="true">
    <path d="M16 0l2 11 7-5-5 8 12 2-12 2 5 8-7-5-2 11-2-11-7 5 5-8-12-2 12-2-5-8 7 5z"/>
  </svg>;
}

export function Invitation({ born, open }: { born: boolean; open: () => void }) {
  return <button className="noel-invite" onClick={open}>
    <Star/><span>{text(born ? "title" : "vigil")}<small>{text("film")} · {text("talk")}</small></span>
    <svg viewBox="0 0 16 16" aria-hidden="true" width="13" height="13" fill="currentColor"><path d="M3 1l11 7-11 7z"/></svg>
  </button>;
}

function Conversation({ speaker, born }: { speaker: Speaker; born: boolean }) {
  const { questions, greeting } = dialogue(speaker, born, language);
  const [picked, choose] = useState<number>();
  const current = picked === undefined ? undefined : questions[picked];
  return <div className="noel-conversation">
    <div aria-live="polite">
      <div className="noel-by">{speaker === "child" ? text("narrator") : name(speaker, born)}
        {current && <em>{current.reference}</em>}</div>
      <p>{current?.answer ?? greeting}</p>
    </div>
    <div className="noel-questions">{questions.map((q, i) =>
      <button key={i} aria-pressed={i === picked} onClick={() => choose(i)}>{q.ask}</button>)}
    </div>
  </div>;
}

export function Story({ story, close }: { story: Screening; close: () => void }) {
  const { panel, speaker, born, paused, index } = useSyncExternalStore(story.subscribe, story.snapshot);
  const modal = useRef<HTMLDialogElement>(null!);
  const awaitingBirth = useRef(!born);
  useLayoutEffect(() => {
    if (born && panel === "film" && index >= prologue.length) awaitingBirth.current = false;
  }, [born, panel, index]);
  useLayoutEffect(() => {
    const node = modal.current;
    node.showModal();
    return () => node.close();
  }, []);
  const cut = film[index];
  const { line, source } = caption(cut.id);
  const voice = cut.id === "angel" ? text("angel") :
    cut.voice && cut.voice !== "child" ? name(cut.voice, born) : text("narrator");
  const browsing = panel === "cast" || panel === "talk";
  const title = text(born ? "title" : "vigil");
  const midnight = new Date().getUTCMonth() === 11 ? "december" : "january";
  return <dialog ref={modal} className="noel" data-panel={panel} aria-label={title} aria-modal="true"
    onCancel={event => { event.preventDefault(); close(); }}
    onKeyDown={event => {
      event.stopPropagation();
      if (panel !== "film" || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (event.key === "ArrowRight") story.next();
      if (event.key === "ArrowLeft") story.jump(index - 1);
      if (event.code === "KeyK") story.toggle();
    }}>
    <header>
      <div><Star/><span>{title}<small>{text("source")}</small></span></div>
      <nav>
        {browsing && <button onClick={() => story.resume()}>{text("resume")}</button>}
        {panel === "film" && <button onClick={() => story.inspect()}>{text("talk")}</button>}
        <button className="noel-circle" aria-label={text("exit")} title={text("exit")} onClick={close}>×</button>
      </nav>
    </header>
    <section key={panel}>
      {panel === "film" && <>
        <div className="noel-caption" aria-live="polite" aria-atomic="true">
          <div className="noel-by">{voice}<em>{source}</em></div>
          <p>{line}</p>
        </div>
        <div className="noel-transport">
          <button className="noel-circle" aria-label={text("previous")} onClick={() => story.jump(index - 1)} disabled={index === 0}>‹</button>
          <button className="noel-circle noel-gold" aria-label={text(paused ? "play" : "pause")} onClick={() => story.toggle()}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d={paused ? "M4 2l13 8L4 18z" : "M4 3h4v14H4z M12 3h4v14h-4z"}/>
            </svg>
          </button>
          <button className="noel-circle" aria-label={text("next")} onClick={() => story.next()}>›</button>
          <div className="noel-reel">{film.slice(0, story.count).map(({ id }, n) =>
            <button type="button" key={id} title={caption(id).line} aria-label={(n + 1) + " · " + caption(id).source}
              aria-current={index === n ? "step" : undefined} data-seen={index > n} onClick={() => story.jump(n)} />)}
          </div>
          <output>{index + 1} / {story.count}</output>
        </div>
      </>}
      {panel === "cast" && <>
        <h2>{text("speak")}</h2>
        <div className="noel-people">{speakers.map(who =>
          <button key={who} onClick={() => story.inspect(who)}>{name(who, born)}</button>)}</div>
      </>}
      {panel === "talk" && speaker && <>
        <Conversation key={speaker + born} speaker={speaker} born={born} />
        <button className="noel-link" aria-label={text("another")} onClick={() => story.inspect()}>‹ {text("another")}</button>
      </>}
      {browsing && (awaitingBirth.current && born ?
        <button className="noel-gold" onClick={() => story.jump(prologue.length)}>{text("newborn")}</button> :
        <small>{text("inspired")}</small>)}
      {panel === "end" && <>
        <h2>{text(born ? "greeting" : "waiting")}</h2>
        <p>{born ? text("source") : text(midnight)}</p>
        <div className="noel-choices">
          <button className="noel-gold" onClick={() => story.inspect()}>{text("talk")}</button>
          <button onClick={() => story.jump(0)}>{text("start")}</button>
          <button onClick={close}>{text("exit")}</button>
        </div>
      </>}
    </section>
  </dialog>;
}
