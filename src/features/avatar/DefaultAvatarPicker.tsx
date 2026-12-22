import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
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
  subscribeAvatarChange,
} from "./defaultAvatars";
import { HubPicker } from "./HubPicker";
import { PurchasedAvatarPanel } from "./PurchasedAvatarPanel";
import type { usePurchasedAvatar } from "./usePurchasedAvatar";

const tabs = ["Ekza Hub", "Built-in", "Purchased"] as const;
export type AvatarTab = typeof tabs[number];

type DefaultAvatarPickerProps = {
  tab: AvatarTab;
  onTab: (tab: AvatarTab) => void;
  current: string;
  passport?: ReturnType<typeof usePurchasedAvatar>;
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

export default function DefaultAvatarPicker({ tab, onTab, current, passport, onClose }: DefaultAvatarPickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { visible: walletOpen } = useWalletModal();
  useEffect(() => {
    // The wallet picker is a separate portal outside the native dialog.
    if (walletOpen) return;
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, [walletOpen]);

  return createPortal(
    <dialog
      ref={dialog}
      role="dialog"
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-0 w-full max-w-none max-h-none bg-transparent text-white backdrop:bg-black/80"
      style={{
        top: "var(--app-top, 0px)",
        height: "var(--app-height, 100dvh)",
        paddingTop: "max(8px, env(safe-area-inset-top))",
        paddingBottom: "max(8px, env(safe-area-inset-bottom))",
        paddingLeft: "max(8px, env(safe-area-inset-left))",
        paddingRight: "max(8px, env(safe-area-inset-right))",
      }}
      aria-modal="true"
      aria-label="Choose your avatar"
    >
      <div className="pointer-events-none flex h-full items-center justify-center">
        <div className="pointer-events-auto flex h-full max-h-[44rem] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b101b] shadow-2xl">
          <div className="flex shrink-0 items-center justify-between pl-4 pr-2 sm:pl-6">
            <h2 className="text-lg font-semibold">Choose your avatar</h2>
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg px-3 text-sm text-white/75 hover:text-white focus-visible:outline-cyan-200">
              Close
            </button>
          </div>
          <div className="mx-3 flex shrink-0 rounded-xl bg-black/40 p-1 sm:mx-5" role="group" aria-label="Avatar source">
            {tabs.map(label => (label !== "Purchased" || passport) && (
              <button
                key={label}
                type="button"
                onClick={() => onTab(label)}
                aria-pressed={tab === label}
                className="min-h-[44px] flex-1 rounded-lg text-sm font-semibold text-white/70 hover:text-white aria-pressed:bg-cyan-200 aria-pressed:text-slate-950"
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "Ekza Hub" && <HubPicker current={current} onClose={onClose} />}
          {tab === "Purchased" && passport && <PurchasedAvatarPanel passport={passport} />}
          {tab === "Built-in" && <DevicePicker onClose={onClose} />}
        </div>
      </div>
    </dialog>,
    document.body
  );
}

function DevicePicker({ onClose }: { onClose: () => void }) {
  const { connected, publicKey } = useWallet();
  const selectedId = useSyncExternalStore(subscribeAvatarChange, getSelectedDefaultAvatarId, getSelectedDefaultAvatarId);
  const avatarSource = useSyncExternalStore(subscribeAvatarChange, getAvatarSourcePreference, getAvatarSourcePreference);
  const activeCustomUrl = useSyncExternalStore(subscribeAvatarChange, getCustomAvatarUrl, getCustomAvatarUrl);
  const activeSessionFile = useSyncExternalStore(subscribeAvatarChange, getSessionAvatarOverride, getSessionAvatarOverride);
  const [customUrlInput, setCustomUrlInput] = useState("");
  const [customUrlError, setCustomUrlError] = useState<string | null>(null);

  const handlePick = (id: string) => {
    selectDefaultAvatar(id);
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
    setCustomUrlInput("");
  };

  const handleFileChosen = (file: File | null) => {
    if (!file) return;
    setCustomUrlError(null);
    setSessionAvatarOverride(URL.createObjectURL(file));
  };

  const handleUseProfileAvatar = () => {
    // Switching sources is reversible: keep the user's local/custom choice so
    // choosing it again later does not destroy their saved preference.
    setAvatarSourcePreference("profile");
    onClose();
  };

  // The Android wrapper does not implement WebChromeClient.onShowFileChooser.
  // Keep the browser flow available in Chrome and on other platforms.
  const filePickerAvailable = !(/Android/i.test(navigator.userAgent) && /;\s*wv\b/i.test(navigator.userAgent));
  const hasCustomAvatar = Boolean(activeSessionFile || activeCustomUrl);

  return (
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
                const isSelected = !hasCustomAvatar && avatar.id === selectedId;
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
                or another source you have permission to use. Paste a link{filePickerAvailable ? " or pick a local file" : ""}.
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
                    onClick={() => selectDefaultAvatar(selectedId)}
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
                  className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-3 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-cyan-300/50"
                />
                <button
                  type="button"
                  onClick={handleUseCustomUrl}
                  disabled={!customUrlInput.trim()}
                  className="min-h-[44px] shrink-0 rounded-lg border border-cyan-300/35 px-3 text-sm font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  Use link
                </button>
              </div>
              {customUrlError && (
                <p className="mt-1.5 text-xs text-rose-300">{customUrlError}</p>
              )}

              {filePickerAvailable && (
                <div className="mt-2 flex items-center gap-2">
                  <label className="relative flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/80 hover:bg-white/10 focus-within:ring-2 focus-within:ring-cyan-300">
                    Choose a .vrm file…
                    <input
                      type="file"
                      accept=".vrm"
                      className="absolute inset-0 w-full cursor-pointer opacity-0"
                      onChange={(event) => {
                        handleFileChosen(event.target.files?.[0] ?? null);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  <span className="text-[11px] text-white/55">
                    Only you see this file. Other players see a built-in avatar.
                  </span>
                </div>
              )}
            </div>
          </div>
  );
}
