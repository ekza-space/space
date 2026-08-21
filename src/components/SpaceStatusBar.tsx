import { useMemo } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { SpaceView } from "../chain/space/useSpaceProgram";
import type { RealtimeAuthState } from "../features/realtime/useRealtimeSession";
import type { RoomAccessPayload, RoomErrorPayload } from "../realtime/protocol";

type SpaceStatusBarProps = {
  spaceId: string;
  space: SpaceView | null;
  minted: boolean | null;
  authState: RealtimeAuthState;
  roomAccess: RoomAccessPayload | null;
  canEdit: boolean;
  editorOpen: boolean;
  lastRoomError: RoomErrorPayload | null;
  onDismissError: () => void;
  onSignIn: () => void;
  onOpenEditor: () => void;
  onMint: () => void;
};

const short = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;

const ROOM_ERROR_TEXT: Record<RoomErrorPayload["code"], string> = {
  invalid_room: "This space id does not exist.",
  chain_unavailable: "Solana RPC is unreachable — ownership can't be verified right now.",
  auth_required: "Sign in with your wallet to edit.",
  forbidden: "Only the holder of this space's NFT (or an editor) can change it.",
  stale_revision: "Someone else changed this space — synced to the latest version.",
  invalid_state: "The server refused that change.",
  rate_limited: "Slow down — too many changes per second.",
  storage_failed: "The server could not save. Try again.",
};

/**
 * Bottom-left card on a space: who owns it, whether you're signed in, and the
 * single call-to-action that makes sense right now (mint / sign / edit).
 */
export default function SpaceStatusBar({
  spaceId,
  space,
  minted,
  authState,
  roomAccess,
  canEdit,
  editorOpen,
  lastRoomError,
  onDismissError,
  onSignIn,
  onOpenEditor,
  onMint,
}: SpaceStatusBarProps) {
  const { connected, publicKey } = useWallet();

  const holder = roomAccess?.holder ?? space?.owner.toBase58() ?? null;
  const isHolder = Boolean(publicKey && holder && publicKey.toBase58() === holder);
  const title = space?.name?.trim() || `Space #${spaceId}`;

  const action = useMemo(() => {
    if (minted === false) {
      return { label: "Mint this space", onClick: onMint, tone: "primary" as const };
    }
    if (canEdit) {
      if (editorOpen) return null;
      return { label: "Edit space", onClick: onOpenEditor, tone: "primary" as const };
    }
    if (!connected) return null;
    if (authState.status === "authenticated") return null;
    if (authState.status === "signing") {
      return { label: "Confirm in wallet…", onClick: () => {}, tone: "muted" as const };
    }
    return { label: "Sign in to edit", onClick: onSignIn, tone: "secondary" as const };
  }, [authState.status, canEdit, connected, editorOpen, minted, onMint, onOpenEditor, onSignIn]);

  if (editorOpen && !lastRoomError) return null;

  return (
    <div
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] max-w-[min(92vw,22rem)] rounded-xl border border-white/10 bg-black/60 p-3 text-white shadow-lg backdrop-blur"
      style={{ zIndex: 1500 }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{title}</div>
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
