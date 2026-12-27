import { memo, useLayoutEffect, useRef, type ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

// Render data, never imported HTML. Bound both macro work and layout size.
function Formula({ source, block }: { source: string; block: boolean }) {
  const node = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const target = node.current!;
    try {
      katex.render(source, target, {
        displayMode: block,
        trust: false,
        maxExpand: 150,
        maxSize: 8,
        strict: "ignore",
        throwOnError: true,
      });
    } catch {
      target.textContent = source;
    }
  }, [source, block]);
  return <span className={block ? "kg-equation" : "kg-inline"} ref={node} />;
}

// The original string stays intact for exported files and fork offsets.
function inline(text: string, offset: number, budget: { math: number }, bold = true): ReactNode[] {
  const parts: ReactNode[] = [];
  let at = 0;
  const plain = (start: number, end: number) => {
    if (start < end)
      parts.push(
        <span key={start} data-pos={offset + start}>
          {text.slice(start, end)}
        </span>,
      );
  };
  const tokens = /\\\(([^\n]{1,2048}?)\\\)|\$([^$\n]{1,2048})\$|\*\*([^\n]{1,2048}?)\*\*|`([^`\n]+)`/g;
  for (const match of text.matchAll(tokens)) {
    const index = match.index!;
    plain(at, index);
    at = index + match[0].length;
    if (match[3] && bold)
      parts.push(<strong key={index}>{inline(match[3], offset + index + 2, budget, false)}</strong>);
    else if (match[4])
      parts.push(
        <code key={index} data-pos={offset + index + 1}>
          {match[4]}
        </code>,
      );
    else if ((match[1] || match[2]) && budget.math-- > 0)
      parts.push(
        <span key={index} data-pos={offset + index} data-end={offset + at}>
          <Formula block={false} source={match[1] || match[2]} />
        </span>,
      );
    else plain(index, at);
  }
  plain(at, text.length);
  return parts;
}

function blocks(text: string) {
  const budget = { math: 100 };
  const parts: ReactNode[] = [];
  let at = 0;
  function prose(end: number) {
    for (const line of text.slice(at, end).matchAll(/[^\n]+/g)) {
      const offset = at + line.index!;
      const value = line[0].trim();
      if (!value) continue;
      if (/^---+$/.test(value)) {
        parts.push(<hr key={offset} />);
        continue;
      }
      const heading = /^#{1,6}\s+/.exec(value);
      const bullet = /^(?:[-*]|\d+\.)\s+/.exec(value);
      const content = value.slice((heading ?? bullet)?.[0].length ?? 0);
      const body = inline(content, offset + line[0].indexOf(content), budget);
      if (heading) parts.push(<h4 key={offset}>{body}</h4>);
      else if (bullet)
        parts.push(
          <p className="kg-bullet" key={offset}>
            <b>{/^\d/.test(value) ? bullet[0] : "·"}</b>
            {body}
          </p>,
        );
      else parts.push(<p key={offset}>{body}</p>);
    }
  }
  for (const m of text.matchAll(/```[^\n]*\n([\s\S]*?)```|\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$/g)) {
    const index = m.index!;
    prose(index);
    at = index + m[0].length;
    const source = m[2] ?? m[3];
    if (m[1] !== undefined)
      parts.push(
        <pre key={index} data-pos={index + m[0].indexOf("\n") + 1}>
          {m[1]}
        </pre>,
      );
    else if (source.length <= 2048 && budget.math-- > 0)
      parts.push(
        <div key={index} data-pos={index} data-end={at}>
          <Formula source={source} block />
        </div>,
      );
    else
      parts.push(
        <pre key={index} data-pos={index}>
          {m[0]}
        </pre>,
      );
  }
  prose(text.length);
  return parts;
}

export const Answer = memo(({ text }: { text: string }) => <div className="kg-answer">{blocks(text)}</div>);

export function selectedQuote(container: HTMLElement | null, answer: string) {
  const selection = window.getSelection();
  if (!container || !selection?.rangeCount || selection.isCollapsed) return "";
  const range = selection.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return "";
  function position(node: Node, offset: number, end = false) {
    const token = (node.nodeType === 3 ? node.parentElement : (node as Element))?.closest<HTMLElement>(
      "[data-pos]",
    );
    if (!token) return NaN;
    if (token.dataset.end) return Number(end ? token.dataset.end : token.dataset.pos);
    return (
      Number(token.dataset.pos) +
      (node.nodeType === 3 ? offset : offset ? (token.textContent?.length ?? 0) : 0)
    );
  }
  const start = position(range.startContainer, range.startOffset);
  const end = position(range.endContainer, range.endOffset, true);
  return end > start ? answer.slice(start, end).trim() : selection.toString().trim();
}
