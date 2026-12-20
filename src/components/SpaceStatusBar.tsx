import { useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { SpaceView } from "../chain/space/useSpaceProgram";
import type { RoomStatus } from "../features/realtime/roomPresence";
import type { RealtimeAuthState } from "../features/realtime/useRealtimeSession";
import type { RoomAccessPayload, RoomErrorPayload } from "../realtime/protocol";

export type PublishState =
  | { status: "idle" }
  | { status: "publishing" }
  | { status: "done"; uri: string }
  | { status: "error"; message: string };

type SpaceStatusBarProps = {
  spaceId: string;
  space: SpaceView | null;
  minted: boolean | null;
  roomStatus: RoomStatus;
  onRetryRoom: () => void;
  authState: RealtimeAuthState;
  roomAccess: RoomAccessPayload | null;
  canEdit: boolean;
  /** Opens the local builder UI; does not grant server/on-chain write rights. */
  canOpenEditor: boolean;
  editorOpen: boolean;
  lastRoomError: RoomErrorPayload | null;
  onDismissError: () => void;
  onSignIn: () => void;
  onOpenEditor: () => void;
  onMint: () => void;
  onPublish: () => void;
  publishState: PublishState;
  placement?: "fixed" | "stack" | "mobile";
};

const CONNECTION: Record<RoomStatus, string> = {
  connecting: "Connecting…",
  joining: "Joining space…",
  online: "Online",
  offline: "Offline · exploring locally",
  failed: "Could not join · exploring locally",
  superseded: "Active in another tab",
};

const short = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;

const ROOM_ERROR_TEXT: Record<RoomErrorPayload["code"], string> = {
  invalid_room: "This space id does not exist.",
  chain_unavailable: "Solana RPC is unreachable — ownership can't be verified right now.",
  auth_required: "Sign in with your wallet to edit.",
  forbidden: "Only the holder of this space's NFT (or an editor) can change it.",
  stale_revision: "Someone else changed this space. Check your edits.",
  invalid_state: "The server refused that change.",
  rate_limited: "Slow down — too many changes per second.",
  storage_failed: "Room storage is unavailable. Try again.",
};

/**
 * Bottom-left card on a space: who owns it, whether you're signed in, and the
 * single call-to-action that makes sense right now (mint / sign / edit).
 */
export default function SpaceStatusBar({
  spaceId,
  space,
  minted,
  roomStatus,
  onRetryRoom,
  authState,
  roomAccess,
  canEdit,
  canOpenEditor,
  editorOpen,
  lastRoomError,
  onDismissError,
  onSignIn,
  onOpenEditor,
  onMint,
  onPublish,
  publishState,
  placement = "fixed",
}: SpaceStatusBarProps) {
  const { connected, publicKey } = useWallet();
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/s/${spaceId}` : "";
  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked (insecure context) — select-and-copy fallback
      window.prompt("Copy this space's link:", shareUrl);
    }
  };

  const holder = roomAccess?.holder ?? space?.owner.toBase58() ?? null;
  const isHolder = Boolean(publicKey && holder && publicKey.toBase58() === holder);
  const spaceName = space?.name?.trim();
  const title = spaceName ? `Space #${spaceId} · ${spaceName}` : `Space #${spaceId}`;

  const action = useMemo(() => {
    if (canOpenEditor && !editorOpen) {
      return {
        label: "Room Builder",
        onClick: onOpenEditor,
        tone: "primary" as const,
      };
    }
    if (minted === false) {
      return { label: "Mint this space", onClick: onMint, tone: "primary" as const };
    }
    if (!connected) return null;
    if (authState.status === "authenticated") return null;
    if (authState.status === "unavailable") {
      return {
        label: "Realtime offline",
        onClick: () => {},
        tone: "muted" as const,
      };
    }
    if (authState.status === "signing") {
      return { label: "Confirm in wallet…", onClick: () => {}, tone: "muted" as const };
    }
    return { label: "Sign in to edit", onClick: onSignIn, tone: "secondary" as const };
  }, [
    authState.status,
    canOpenEditor,
    connected,
    editorOpen,
    minted,
    onMint,
    onOpenEditor,
    onSignIn,
  ]);

  if (editorOpen && !lastRoomError && roomStatus === "online") return null;

  return (
    <div
      className={[
        "max-w-[min(92vw,22rem)] rounded-xl border border-white/10 bg-black/60 p-3 text-white shadow-lg backdrop-blur",
        placement === "fixed" &&
          "fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))]",
        placement === "stack" && "relative w-full",
        placement === "mobile" &&
          "fixed left-[max(0.75rem,env(safe-area-inset-left))] top-[calc(env(safe-area-inset-top)+3.75rem)]",
      ]
        .filter(Boolean)
        .join(" ")}
      style={placement === "stack" ? undefined : { zIndex: 1500 }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/35">
            Current space
          </div>
          <div className="truncate text-sm font-semibold">{title}</div>
          <div role="status" className="flex flex-wrap items-center gap-x-2 text-xs">
            <span className={roomStatus === "online" ? "text-emerald-300" : "text-amber-100"}>
              {CONNECTION[roomStatus]}
            </span>
            {["offline", "failed", "superseded"].includes(roomStatus) && (
              <button type="button" onClick={onRetryRoom} className="py-2 font-semibold underline">
                Retry
              </button>
            )}
          </div>
          <div className="mt-0.5 text-xs text-white/60">
            {minted === null && "Checking ownership…"}
            {minted === false && "Unclaimed — no owner yet."}
            {minted === true && holder && (
              <>
                Owner {short(holder)}
                {isHolder && <span className="ml-1 text-emerald-300">(you)</span>}
                {roomAccess?.isOpen === false && <span className="ml-1">· private</span>}
              </>
            )}
          </div>
          {authState.status === "authenticated" && (
            <div className="mt-0.5 text-[11px] text-emerald-300/80">
              Signed in as {short(authState.wallet)}
            </div>
          )}
          {authState.status === "rejected" && (
            <div className="mt-0.5 text-[11px] text-amber-200/80">
              Signature rejected — you can still look around.
            </div>
          )}
        </div>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            disabled={action.tone === "muted"}
            className={[
              "shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-white/40",
              action.tone === "primary" && "bg-cyan-400 text-black hover:bg-cyan-300",
              action.tone === "secondary" && "border border-white/20 bg-white/10 hover:bg-white/20",
              action.tone === "muted" && "border border-white/10 bg-white/5 text-white/50",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {action.label}
          </button>
        )}
      </div>

      {minted === true && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-white/85 transition-colors hover:bg-white/10"
          >
            {copied ? "Link copied ✓" : "Share space"}
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={onPublish}
              disabled={publishState.status === "publishing"}
              title="Snapshot this space to IPFS and anchor it on-chain"
              className="rounded-lg border border-violet-300/30 bg-violet-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-violet-100 transition-colors hover:bg-violet-400/20 disabled:opacity-50"
            >
              {publishState.status === "publishing" ? "Publishing…" : "Publish to chain"}
            </button>
          )}
          {publishState.status === "done" && (
            <span className="text-[11px] text-emerald-300/80">Published ✓</span>
          )}
          {publishState.status === "error" && (
            <span className="text-[11px] text-amber-200/80" title={publishState.message}>
              Publish failed
            </span>
          )}
        </div>
      )}

      {lastRoomError && (
        <div className="mt-2 flex items-start justify-between gap-2 rounded-lg border border-amber-300/30 bg-amber-300/10 px-2 py-1.5 text-[11px] leading-4 text-amber-100">
          <span>{ROOM_ERROR_TEXT[lastRoomError.code] ?? lastRoomError.code}</span>
          <button
            type="button"
            onClick={onDismissError}
            className="shrink-0 text-amber-100/70 hover:text-white"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
