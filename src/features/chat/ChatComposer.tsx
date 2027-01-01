import { useState, type RefObject } from "react";
import { tr } from "../../i18n";
import { KITTEN_AVATAR } from "../avatar/defaultAvatars";
import { addressedDraft } from "./mentions.mjs";

type Props = {
  draft: string;
  update: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  focus: (value: boolean) => void;
  submit: () => void;
  disabled?: boolean;
  sending?: boolean;
  canSend: boolean;
  tags?: string[];
  guideShortcut?: boolean;
};

export default function ChatComposer({
  draft,
  update,
  inputRef,
  focus,
  submit,
  disabled,
  sending,
  canSend,
  tags,
  guideShortcut,
}: Props) {
  const [picker, show] = useState<"search" | "all" | null>(null);
  const [highlight, select] = useState(0);
  const query = /^@[^,，\s]*$/u.test(draft) ? draft : "";
  const matches =
    !tags || !picker
      ? []
      : picker === "all"
        ? tags
        : query
          ? tags.filter((tag) => tag.toLowerCase().startsWith(query.toLowerCase()))
          : [];
  const visible = matches.length > 0;
  const active = Math.min(highlight, matches.length - 1);
  const kitten = tr("@Котик");

  function choose(tag: string) {
    const next = addressedDraft(draft, tag, query);
    if (next === null) return;
    update(next);
    show(null);
    inputRef.current?.focus();
  }

  return (
    <>
      {visible && (
        <div className="chat-mentions" aria-label={tr("Кому ответить в общем чате")} role="group">
          {matches.map((tag, index) => (
            <button
              type="button"
              key={tag}
              data-current={index === active}
              onMouseDown={(event) => event.preventDefault()}
              disabled={addressedDraft(draft, tag, query) === null}
              onClick={() => choose(tag)}
            >
              {tag === kitten && <img alt="" src={KITTEN_AVATAR.thumbnail} />}
              <bdi>{tag}</bdi>
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSend) return;
          show(null);
          submit();
          inputRef.current?.blur();
        }}
      >
        {!!tags?.length && (
          <button
            type="button"
            className="chat-at"
            aria-label={tr("Кому ответить в общем чате")}
            disabled={sending}
            aria-expanded={visible}
            onClick={() => {
              select(0);
              show(visible ? null : "all");
              inputRef.current?.focus();
            }}
          >
            @
          </button>
        )}
        {guideShortcut && !visible && !draft.trimStart().startsWith("@") && (
          <button
            type="button"
            className="chat-kitten"
            aria-label={tr("Упомянуть котика в общем чате")}
            title={tr("Упомянуть котика в общем чате")}
            disabled={disabled || sending || addressedDraft(draft, kitten) === null}
            onClick={() => choose(kitten)}
          >
            <img alt="" src={KITTEN_AVATAR.thumbnail} />
          </button>
        )}
        <input
          ref={inputRef}
          value={draft}
          type="text"
          maxLength={200}
          disabled={disabled}
          readOnly={sending}
          autoComplete="off"
          placeholder={
            disabled ? tr("Connecting...") : tags ? tr("Сообщение для всех") : tr("Спросить наедине")
          }
          aria-label={tags ? tr("Сообщение для всех") : tr("Спросить наедине")}
          onChange={(event) => {
            const text = event.currentTarget.value;
            update(text);
            select(0);
            show(text.startsWith("@") ? "search" : null);
          }}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              event.preventDefault();
              if (visible) show(null);
              else event.currentTarget.blur();
            }
            if (!visible) return;
            if (event.key === "Enter") {
              event.preventDefault();
              choose(matches[active]);
            }
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              const next = (active + (event.key === "ArrowUp" ? -1 : 1) + matches.length) % matches.length;
              select(next);
              event.currentTarget.form?.previousElementSibling?.children[next]?.scrollIntoView({
                block: "nearest",
              });
            }
          }}
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label={sending ? tr("Sending…") : tr("Send")}
          onPointerDown={(event) => event.preventDefault()}
        >
          {sending ? (
            "…"
          ) : (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M3 3 22 12 3 21l3-9zm3 9h15" />
            </svg>
          )}
        </button>
      </form>
    </>
  );
}
