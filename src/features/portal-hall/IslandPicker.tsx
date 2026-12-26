import { tr } from "../../i18n";
import { useLayoutEffect, useRef } from "react";
import { materials, THEMES } from "../orbit-isles/model";
import { personalWorldPath, SANDBOX } from "../orbit-isles/session";

// Small seed illustrations, independent of local drafts and cloud access.
// Each column is a stack of palette indices, from the ground up.
const islands = [
  [[1, 1], [1], [1, 7], [1, 1], [3], [1], [1], [3], [3]],
  [[4, 4, 7], [4], [4, 7], [4], [7], [4, 7], [4, 7], [4], [4]],
  [[3], [3], [3], [3], [5], [3], [3], [3], [3]],
];

function IslandIcon({ index }: { index: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 96 80">
      {islands[index]?.map((stack, i) => {
        const col = i % 3,
          row = Math.floor(i / 3);
        const x = 48 + (col - row) * 14,
          y = 32 + (col + row) * 7;
        return stack.map((id, h) => (
          <g key={i + "-" + h} transform={`translate(${x} ${y - 12 * h})`}>
            <path fill={materials[id].wall} d="M-14 0L0 -7 14 0v12L0 19l-14 -7Z" />
            <path fill="#192857" opacity=".31" d="M0 7L14 0v12L0 19Z" />
            <path fill={materials[id].cap} d="M0 -7L14 0 0 7 -14 0Z" />
          </g>
        ));
      })}
    </svg>
  );
}

export function IslandPicker({ go, close }: { go: (hash: string) => void; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className="hall-isles" aria-label={tr("Orbit Isles")} aria-modal="true" onCancel={close}>
      <button className="hall-close" aria-label={tr("Close")} onClick={close}>
        ×
      </button>
      <h2>{tr("Orbit Isles")}</h2>
      <h3>
        {tr("My worlds")} <span>{tr("Only you can edit")}</span>
      </h3>
      <div className="hall-islands">
        {THEMES.map((name, index) => (
          <button key={name} onClick={() => go(personalWorldPath(index + 1))}>
            <IslandIcon index={index} />
            {name}
          </button>
        ))}
      </div>
      <button
        className="hall-shared"
        aria-label={tr("Public Sandbox")}
        aria-describedby="sandbox-access"
        onClick={() => go(SANDBOX)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 32 32"
          width="32"
          height="32"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        >
          <circle cx="12" cy="10" r="5" />
          <path d="M3 26a9 9 0 0 1 18 0M21 6a5 5 0 0 1 0 10m2 2q6 1 6 8" />
        </svg>
        <span>
          {tr("Public Sandbox")} <small id="sandbox-access">{tr("Anyone can add or remove blocks.")}</small>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="22"
          height="22"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M4 12h15m-6-6 6 6-6 6" />
        </svg>
      </button>
    </dialog>
  );
}
