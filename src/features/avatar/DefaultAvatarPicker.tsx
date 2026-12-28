import { tr } from "../../i18n";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  DEFAULT_AVATAR_ATTRIBUTION,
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
import { HubSignIn } from "../ekza/HubSignIn";
import { ekza, useEkza } from "../ekza/store";
import { AvatarWardrobe } from "./AvatarWardrobe";
import { WardrobeIcon as Icon } from "./WardrobeIcon";
import "./wardrobe.css";
import { PurchasedAvatarPanel } from "./PurchasedAvatarPanel";
import type { usePurchasedAvatar } from "./usePurchasedAvatar";

export type AvatarTab = "Ekza Hub" | "Import" | "Purchased";

type DefaultAvatarPickerProps = {
  tab: AvatarTab;
  onTab: (tab: AvatarTab) => void;
  current: string;
  passport?: ReturnType<typeof usePurchasedAvatar>;
  onClose: () => void;
};

export default function DefaultAvatarPicker({ tab, onTab, current, passport, onClose }: DefaultAvatarPickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { visible: walletOpen } = useWalletModal();
  useEffect(() => {
    // The wallet picker is a separate portal outside the native dialog.
    if (walletOpen) return;
    const node = dialog.current!;
    node.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => node.close();
  }, [walletOpen]);

  const { account, connected, busy, pairing, wardrobe } = useEkza();
  const [accountView, setAccountView] = useState<"login" | "profile">();
  const browsing = tab === "Ekza Hub";
  const gate = !account && !browsing;
  const authOpen = gate || (!!accountView && (accountView === "profile") === !!account);
  const panel = useRef<HTMLElement>(null);
  const library = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (library.current) library.current.inert = authOpen;
    if (authOpen) panel.current?.focus({ preventScroll: true });
    else {
      if (accountView) setAccountView(undefined);
      if (dialog.current?.open) heading.current?.focus({ preventScroll: true });
    }
  }, [authOpen, accountView]);
  const back = () => {
    setAccountView(undefined);
    if (gate) onTab("Ekza Hub");
  };
  const signIn = () => {
    setAccountView("login");
    if (connected && !busy && !pairing) void ekza.connect();
  };
  return createPortal(
    <dialog
      ref={dialog}
      role="dialog"
      onCancel={event => {
        if (authOpen) { event.preventDefault(); back(); }
        else onClose();
      }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="avatar-dialog"
      aria-modal="true"
      aria-label={tr("Choose your avatar")}
    >
      <div className="av-window">
        <div style={{ display: "contents" }} ref={library} aria-hidden={authOpen || undefined}>
          <header className="av-header">
            {browsing ? <Icon name="orbit" size={28} /> :
              <button type="button" aria-label={tr("Back to avatars")} onClick={() => onTab("Ekza Hub")}><Icon name="left" /></button>}
            <h2 ref={heading} tabIndex={-1} className="outline-none">{browsing ? tr("Avatars") : tab === "Import" ? tr("Your VRM") : tr("Purchased")}</h2>
            {browsing && <>
              <button type="button" className="av-account" onClick={() => account ? setAccountView("profile") : signIn()}>
                {account ? tr("Account") : tr("Sign in")}
              </button>
              <button type="button" aria-label={tr("Import")} title={tr("Import your VRM")} onClick={() => onTab("Import")}>
                <Icon name="upload" /><span>{tr("Import")}</span>
              </button>
              {passport && <button type="button" aria-label={tr("Purchased")} title={tr("Purchased avatars")} onClick={() => onTab("Purchased")}>
                <Icon name="bag" /><span>{tr("Purchased")}</span>
              </button>}
            </>}
            <button type="button" className="av-close" aria-label={tr("Close")} onClick={onClose}><Icon name="close" size={23} /></button>
          </header>
          {browsing && <AvatarWardrobe current={current} onClose={onClose} signIn={signIn} />}
        </div>
        {authOpen && <div className="av-auth">
          <section ref={panel} tabIndex={-1} aria-label={tr("Ekza Hub")} className="outline-none">
            <Icon name="orbit" size={48} />
            <h3>{account ? account.account.displayName || account.account.username : tr("One Ekza account")}</h3>
            {account ? <>
              <p role="status">{wardrobe === "saving" ? tr("Saving avatar…") : wardrobe === "saved"
                ? tr("Avatar saved to your Ekza account.") : wardrobe === "local"
                ? tr("Avatar sync is unavailable. Your current choice is on this device.")
                : tr("Choose a built-in or Hub avatar to save it to your account.")}</p>
              <button className="av-out" type="button" onClick={() => void ekza.logout()}>{tr("Sign out of Space")}</button>
            </> : <>
              {!pairing && <p>{tr("Play as a guest with any built-in avatar. Sign in to wear Hub models, import your own or use a purchased avatar.")}</p>}
              <HubSignIn />
            </>}
            <button type="button" className="av-back" onClick={back}>{tr("Back to avatars")}</button>
          </section>
        </div>}
        {!browsing && account && <div className="av-extra">
          {tab === "Purchased" && passport && <PurchasedAvatarPanel passport={passport} />}
          {tab === "Import" && <DevicePicker onClose={onClose} />}
        </div>}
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

  const handleUseCustomUrl = () => {
    const normalized = normalizeAvatarUrl(customUrlInput);
    if (!normalized) {
      setCustomUrlError(
        tr("Enter an https:// or ipfs:// link to a .vrm/.glb/.gltf file.")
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
      <div className="mb-5 rounded-xl border border-dashed border-white/15 bg-white/5 p-3">
        <div className="text-xs font-semibold text-white/70">
          {tr("Use your own VRM")}
        </div>
        <p className="mt-1 text-xs leading-5 text-white/55">
          {tr("Get free VRM avatars from")}{" "}
          <a
            href="https://hub.vroid.com/"
            target="_blank"
            rel="noreferrer"
            className="text-cyan-200 underline hover:text-cyan-100"
          >
            {tr("VRoid Hub")}
          </a>{" "}
          {tr("or another source you have permission to use. Other players receive the link.")}{filePickerAvailable ? (" " + tr("You can also pick a local file that stays on this device.")) : ""}
        </p>

        {hasCustomAvatar && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-xs text-cyan-100">
            <span className="truncate">
              {activeSessionFile
                ? tr("Custom avatar active (this device/session only)")
                : tr("Custom avatar active (saved)")}
            </span>
            <button
              type="button"
              onClick={() => { selectDefaultAvatar(selectedId); ekza.saveChoice("builtin:" + selectedId); }}
              className="shrink-0 rounded-md border border-cyan-300/40 px-2 py-1 font-semibold hover:bg-cyan-400/20"
            >
              {tr("Reset")}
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
            placeholder={tr("https://… or ipfs://… (.vrm)")}
            className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-3 text-sm text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-cyan-300/50"
          />
          <button
            type="button"
            onClick={handleUseCustomUrl}
            disabled={!customUrlInput.trim()}
            className="min-h-[44px] shrink-0 rounded-lg border border-cyan-300/35 px-3 text-sm font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/15 disabled:opacity-50"
          >
            {tr("Use link")}
          </button>
        </div>
        {customUrlError && (
          <p className="mt-1.5 text-xs text-rose-300">{customUrlError}</p>
        )}

        {filePickerAvailable && (
          <div className="mt-2 flex items-center gap-2">
            <label className="relative flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/80 hover:bg-white/10 focus-within:ring-2 focus-within:ring-cyan-300">
              {tr("Choose a .vrm file…")}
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
              {tr("Only you see this file. Other players see a built-in avatar.")}
            </span>
          </div>
        )}
      </div>
      <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-violet-300/25 bg-violet-400/10 p-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-violet-100">
            {tr("Wallet avatar")}
          </div>
          <div className="mt-1 text-xs leading-5 text-white/55">
            {connected && publicKey
              ? tr("Wallet {0}…{1}", publicKey.toBase58().slice(0, 4), publicKey.toBase58().slice(-4))
              : tr("Connect Phantom to use the avatar saved in your wallet.")}
          </div>
        </div>
        <button
          type="button"
          onClick={handleUseProfileAvatar}
          className="shrink-0 rounded-lg border border-violet-200/35 bg-violet-300/10 px-3 py-2 text-xs font-semibold text-violet-100 transition-colors hover:bg-violet-300/20"
        >
          {avatarSource === "profile" ? tr("Profile preferred") : tr("Use profile NFT")}
        </button>
      </div>

      <div className="mb-3 text-[11px] leading-5 text-white/60">
        {tr("Orbit, Orbit Kitten and their animations by Ekza.")}{" "}
        {DEFAULT_AVATAR_ATTRIBUTION.collection} {tr("by")}{" "}
        {DEFAULT_AVATAR_ATTRIBUTION.author} ({DEFAULT_AVATAR_ATTRIBUTION.license}) ·{" "}
        <a
          href={DEFAULT_AVATAR_ATTRIBUTION.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="text-cyan-200 underline underline-offset-2 hover:text-cyan-100"
        >
          {tr("source")}
        </a>
      </div>

      <div className="mt-3 text-[11px] leading-5 text-white/60">
        {DEFAULT_AVATAR_ATTRIBUTION.collection} {tr("animations by Quaternius")}{" "}
        <a
          href="https://quaternius.com/packs/universalanimationlibrary.html"
          target="_blank"
          rel="noreferrer"
          className="text-cyan-200 underline underline-offset-2 hover:text-cyan-100"
        >
          {tr("Universal Animation Library")}
        </a>{" "}
        {tr("(CC0).")}
      </div>
    </div>
  );
}
