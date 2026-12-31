import { useEffect, useRef, useState } from "react";
import { locale, tr } from "../../i18n";
import { post } from "../characters/api";

type Turn = { id: number; at: number; question: string; answer: string };
type Archive = { turns: Turn[]; more: boolean };

export default function GuideHistory({ back }: { back: () => void }) {
  const [page, setPage] = useState<Archive>();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  async function load(before?: number) {
    setFailed(false);
    setBusy(true);
    try {
      const result = await post<Archive>("guide/history", { before });
      setPage(result);
      requestAnimationFrame(() => list.current?.scrollTo(0, list.current.scrollHeight));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function clear() {
    setBusy(true);
    setConfirm(false);
    setFailed(false);
    try {
      await post("guide/forget");
      setPage({ turns: [], more: false });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="chat-scroll" ref={list} aria-busy={busy}>
        {page?.more && (
          <button className="guide-chip" disabled={busy} onClick={() => load(page.turns[0].id)}>
            {tr("Предыдущие вопросы")}
          </button>
        )}
        {page?.turns.map((turn) => (
          <article key={turn.id}>
            <time>
              {new Date(turn.at).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" })}
            </time>
            <b>{tr("Вы")}</b> · <bdi>{turn.question}</bdi>
            <div className="guide-reply">
              <strong>{tr("Orbit Kitten")}</strong> · <bdi>{turn.answer}</bdi>
            </div>
          </article>
        ))}
        {!page?.turns.length && !busy && !failed && (
          <p>{tr("Здесь появятся ваши вопросы котику и его ответы.")}</p>
        )}
        {failed && (
          <button className="guide-chip" onClick={() => load()}>
            {tr("Повторить")}
          </button>
        )}
      </div>
      {confirm && (
        <p className="guide-note">
          {tr("Очистить всю вашу историю с котиком? Сообщения в открытом чате останутся.")}
        </p>
      )}
      <div className="guide-actions">
        <button onClick={confirm ? () => setConfirm(false) : back}>
          {confirm ? tr("Отмена") : "← " + tr("Chat")}
        </button>
        {page && page.turns.length > 0 && (
          <button disabled={busy} onClick={confirm ? clear : () => setConfirm(true)}>
            {confirm ? tr("Удалить") : tr("Очистить историю")}
          </button>
        )}
      </div>
    </>
  );
}
