import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  DEFAULT_AVATAR_ATTRIBUTION,
  DEFAULT_AVATARS,
  getAvatarSourcePreference,
  getCustomAvatarUrl,
  getSelectedDefaultAvatarId,
  getSessionAvatarOverride,
  normalizeAvatarUrl,
  selectDefaultAvatar,
  setCustomAvatarUrl,
  setAvatarSourcePreference,
  setSessionAvatarOverride,
} from "./defaultAvatars";

type DefaultAvatarPickerProps = {
  open: boolean;
  onClose: () => void;
};

// Deterministic accent color per avatar id, used behind the thumbnail and as
// a fallback tile if the thumbnail image fails to load.
const ACCENTS = [
  "#38bdf8",
  "#a78bfa",
  "#fb7185",
  "#34d399",
  "#fbbf24",
  "#f472b6",
  "#60a5fa",
  "#4ade80",
  "#f97316",
  "#22d3ee",
];

const accentFor = (index: number) => ACCENTS[index % ACCENTS.length];

/**
 * Modal grid of bundled free avatars. Picking one saves it to localStorage;
 * useUserProfile subscribes to the avatar store and applies the model live.
 *
 * The dialog is portalled to document.body so header backdrop filters and
 * mobile-menu stacking contexts cannot crop or reposition its fixed overlay.
 */
export default function DefaultAvatarPicker({ open, onClose }: DefaultAvatarPickerProps) {
  const { connected, publicKey } = useWallet();
  const [selectedId, setSelectedId] = useState(() => getSelectedDefaultAvatarId());
  const [avatarSource, setAvatarSource] = useState(() =>
    getAvatarSourcePreference()
  );
  const [customUrlInput, setCustomUrlInput] = useState("");
  const [customUrlError, setCustomUrlError] = useState<string | null>(null);
  const [activeCustomUrl, setActiveCustomUrl] = useState(() => getCustomAvatarUrl());
  const [activeSessionFile, setActiveSessionFile] = useState<string | null>(
    () => getSessionAvatarOverride()
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!open || typeof document === "undefined") return null;

  const handlePick = (id: string) => {
    // A bundled choice must win over an older custom URL/blob override.
    // Clear those first; otherwise the card says "selected" while the world
    // keeps rendering the previous custom model.
    if (activeSessionFile) URL.revokeObjectURL(activeSessionFile);
    setActiveSessionFile(null);
    setActiveCustomUrl(null);
    setSelectedId(id);
    selectDefaultAvatar(id);
    setAvatarSource("local");
    if (fileInputRef.current) fileInputRef.current.value = "";
    onClose();
  };

  const handleUseCustomUrl = () => {
    const normalized = normalizeAvatarUrl(customUrlInput);
    if (!normalized) {
      setCustomUrlError(
        "Enter an https:// or ipfs:// link to a .vrm/.glb/.gltf file."
      );
      return;
    }
    setCustomUrlError(null);
    setCustomAvatarUrl(normalized);
    setAvatarSource("local");
    setActiveCustomUrl(normalized);
    setCustomUrlInput("");
  };

  const handleFileChosen = (file: File | null) => {
    if (!file) return;
    if (activeSessionFile) {
      URL.revokeObjectURL(activeSessionFile);
    }
    const blobUrl = URL.createObjectURL(file);
    setSessionAvatarOverride(blobUrl);
    setAvatarSource("local");
    setActiveSessionFile(blobUrl);
  };

  const handleResetToDefaults = () => {
    if (activeSessionFile) {
      URL.revokeObjectURL(activeSessionFile);
    }
    setActiveSessionFile(null);
    setActiveCustomUrl(null);
    selectDefaultAvatar(selectedId);
    setAvatarSource("local");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUseProfileAvatar = () => {
    // Switching sources is reversible: keep the user's local/custom choice so
    // choosing it again later does not destroy their saved preference.
    setAvatarSourcePreference("profile");
    setAvatarSource("profile");
    onClose();
  };

  const hasCustomAvatar = Boolean(activeSessionFile || activeCustomUrl);

  return createPortal(
    <div
      className="fixed left-0 top-0 w-full isolate"
      style={{
        zIndex: 9500,
        height: "var(--app-height, 100dvh)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Choose your avatar"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/80"
        onClick={onClose}
        aria-label="Close avatar picker"
      />

      <div className="pointer-events-none absolute inset-0 flex items-start justify-center p-4">
        <div
          className="pointer-events-auto flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-black/95 text-white shadow-2xl"
          style={{
            height: "calc(var(--app-height, 100dvh) - 2rem)",
            maxHeight: "44rem",
          }}
        >
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
            <div>
              <div className="text-lg font-semibold">Choose your avatar</div>
              <div className="mt-0.5 text-xs text-white/60">
                Free default look — no NFT needed. You can change it anytime.
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              Close
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-4 sm:px-6 sm:pb-6">
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-violet-300/25 bg-violet-400/10 p-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-violet-100">
                  Avatar from smart-contract profile
                </div>
                <div className="mt-1 text-xs leading-5 text-white/55">
                  {connected && publicKey
                    ? `Wallet ${publicKey.toBase58().slice(0, 4)}…${publicKey.toBase58().slice(-4)} · use its avatarMint`
                    : "Connect Phantom to resolve the avatarMint stored by that wallet's profile."}
                </div>
              </div>
              <button
                type="button"
                onClick={handleUseProfileAvatar}
                className="shrink-0 rounded-lg border border-violet-200/35 bg-violet-300/10 px-3 py-2 text-xs font-semibold text-violet-100 transition-colors hover:bg-violet-300/20"
              >
                {avatarSource === "profile" ? "Profile preferred" : "Use profile NFT"}
              </button>
            </div>

            <div className="mb-3 text-[11px] leading-5 text-white/60">
              Default models: {DEFAULT_AVATAR_ATTRIBUTION.collection} by{" "}
              {DEFAULT_AVATAR_ATTRIBUTION.author} ({DEFAULT_AVATAR_ATTRIBUTION.license}) ·{" "}
              <a
                href={DEFAULT_AVATAR_ATTRIBUTION.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-cyan-200 underline underline-offset-2 hover:text-cyan-100"
              >
                source
              </a>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {DEFAULT_AVATARS.map((avatar, index) => {
                const isSelected = avatar.id === selectedId;
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => handlePick(avatar.id)}
                    className={[
                      "group flex flex-col items-center gap-2 rounded-xl border p-2 text-center transition-colors",
                      isSelected
                        ? "border-cyan-300/70 bg-cyan-400/10"
                        : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10",
                    ].join(" ")}
                  >
                    <div
                      className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg sm:h-24 sm:w-24"
                      style={{ backgroundColor: `${accentFor(index)}22` }}
                    >
                      {avatar.thumbnail ? (
                        <img
                          src={avatar.thumbnail}
                          alt={avatar.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <span
                          className="text-2xl font-bold"
                          style={{ color: accentFor(index) }}
                        >
                          {avatar.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-white/85 group-hover:text-white">
                      {avatar.name}
                    </span>
                    {isSelected && (
                      <span
                        className="text-[10px] font-semibold uppercase tracking-wide text-cyan-200"
                      >
                        Selected
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 text-[11px] leading-5 text-white/60">
              Animations: Quaternius{" "}
              <a
                href="https://quaternius.com/packs/universalanimationlibrary.html"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-200 underline underline-offset-2 hover:text-cyan-100"
              >
                Universal Animation Library
              </a>{" "}
              (CC0).
            </div>

            <div className="mt-5 rounded-xl border border-dashed border-white/15 bg-white/5 p-3">
              <div className="text-xs font-semibold text-white/70">
                Use your own VRM
              </div>
              <p className="mt-1 text-xs leading-5 text-white/55">
                Get free VRM avatars from{" "}
                <a
                  href="https://hub.vroid.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-cyan-200 underline hover:text-cyan-100"
                >
                  VRoid Hub
                </a>{" "}
                or any other CC0 source, then paste a link or pick a local file.
              </p>

              {hasCustomAvatar && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-xs text-cyan-100">
                  <span className="truncate">
                    {activeSessionFile
                      ? "Custom avatar active (this device/session only)"
                      : "Custom avatar active (saved)"}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetToDefaults}
                    className="shrink-0 rounded-md border border-cyan-300/40 px-2 py-1 font-semibold hover:bg-cyan-400/20"
                  >
                    Reset
                  </button>
                </div>
              )}

              <div className="mt-2 flex gap-2">
                <input
                  type="url"
                  value={customUrlInput}
                  onChange={(event) => {
                    setCustomUrlInput(event.target.value);
                    setCustomUrlError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleUseCustomUrl();
                    }
                  }}
                  placeholder="https://… or ipfs://… (.vrm)"
                  className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-3 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-cyan-300/50"
                />
                <button
                  type="button"
                  onClick={handleUseCustomUrl}
                  disabled={!customUrlInput.trim()}
                  className="min-h-[40px] shrink-0 rounded-lg border border-cyan-300/35 px-3 text-sm font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  Use link
                </button>
              </div>
              {customUrlError && (
                <p className="mt-1.5 text-xs text-rose-300">{customUrlError}</p>
              )}

              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[36px] rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  Choose a .vrm file…
                </button>
                <span className="text-[11px] text-white/45">
                  Local file — only applies here, this session; not saved to
                  your profile or synced to other devices.
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".vrm"
                  className="hidden"
                  onChange={(event) =>
                    handleFileChosen(event.target.files?.[0] ?? null)
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
