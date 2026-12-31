import { useEffect, useRef, useState, type RefObject } from "react";
import { language, tr } from "../../i18n";
import ChatComposer from "./ChatComposer";
import { localReply } from "./guideTips.mjs";

type Turn = { question: string; topic: string; message: string; action?: string };

// Keep drafts and turns in this view only. There is deliberately no socket,
// guide API, public composer callback or persistence in this component.
export default function QuietGuide({
  inputRef,
  focus,
  destination,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  focus: (active: boolean) => void;
  destination: (action?: string) => React.ReactNode;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, update] = useState("");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.scrollTo(0, list.current.scrollHeight);
  }, [turns]);
  const ask = (text: string) => {
    const question = text.trim();
    if (!question) return;
    const reply = localReply(question, language, turns[turns.length - 1]?.topic);
    setTurns([...turns, { question, ...reply }].slice(-50));
    update("");
  };
  return (
    <>
      <div className="chat-scroll" role="log" ref={list}>
        {!turns.length && (
          <div className="guide-intro">
            <p>{tr("Мяу! Спросишь про миры или рассказать шутку?")}</p>
            <div>
              {[tr("Где собирать грибы?"), tr("Пошути")].map((text) => (
                <button type="button" key={text} className="guide-chip" onClick={() => ask(text)}>
                  {text}
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((turn, index) => (
          <article key={index} className="quiet-turn">
            <p>
              <b>{tr("Вы")}</b> <bdi>{turn.question}</bdi>
            </p>
            <strong>{tr("Orbit Kitten")}</strong> <bdi>{turn.message}</bdi>
            {destination(turn.action)}
          </article>
        ))}
      </div>
      <p className="guide-note">{tr("Подсказки на устройстве, без ИИ. При выходе переписка исчезнет.")}</p>
      <ChatComposer
        inputRef={inputRef}
        focus={focus}
        draft={draft}
        update={update}
        submit={() => ask(draft)}
        canSend={!!draft.trim()}
      />
    </>
  );
}
