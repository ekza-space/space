import { tr } from "../../i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useWallet } from "@solana/wallet-adapter-react";
import bs58 from "bs58";
import { PassportApiError, PassportClient, downloadVerifiedRendition, type PurchasedAvatar, type ProjectSupport } from "@ekza/ts-sdk/passport";
import { subscribeAvatarChange } from "./defaultAvatars";
import { assertSpaceGrant, isSpaceSupport } from "./purchasedAvatarPolicy";

type Session = { accessToken: string; expiresAt: string; wallet: string };
type Selection = { wallet: string; avatar: PurchasedAvatar; support: ProjectSupport; objectUrl: string };
type RenderStatus = "idle" | "rendering" | "ready" | "error";

export function usePurchasedAvatar(enabled = true) {
  const { publicKey, signMessage } = useWallet();
  const { search } = useLocation();
  const connectedWallet = publicKey?.toBase58() || "";
  const [pairedWallet, setPairedWallet] = useState("");
  const wallet = connectedWallet || pairedWallet;
  const activeWallet = useRef(wallet);
  activeWallet.current = wallet;
  const origin = (import.meta.env.VITE_PASSPORT_ORIGIN || "https://avatar.ekza.io").replace(/\/$/, "");
  const client = useMemo(() => new PassportClient(`${origin}/api/passport`, { allowLocalhost: import.meta.env.DEV }), [origin]);
  const [session, setSession] = useState<Session | null>(null);
  const [library, setLibrary] = useState<{ wallet: string; items: PurchasedAvatar[] }>({ wallet: "", items: [] });
  const [selection, setSelection] = useState<Selection | null>(null);
  const currentSession = useRef(session);
  currentSession.current = session;
  const currentSelection = useRef(selection);
  currentSelection.current = selection;
  const [renderStatus, setRenderStatus] = useState<RenderStatus>("idle");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [pairing, setPairing] = useState<{ deviceCode: string; userCode: string; verificationUrl: string; expiresAt: string } | null>(null);
  const operation = useRef(0);
  const identityGeneration = useRef(0);
  const pairingGeneration = useRef(0);
  const download = useRef<AbortController | null>(null);
  const objectUrl = useRef("");
  const autoSelected = useRef("");

  const clear = useCallback(() => {
    operation.current += 1;
    download.current?.abort();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = "";
    setSelection(null); setRenderStatus("idle"); setBusy(false); setProgress("");
  }, []);

  useEffect(() => {
    identityGeneration.current += 1;
    pairingGeneration.current += 1;
    clear(); setSession(null); setPairing(null); setPairedWallet(""); setLibrary({ wallet: "", items: [] }); setError("");
    autoSelected.current = "";
    return () => { identityGeneration.current += 1; pairingGeneration.current += 1; clear(); };
  }, [connectedWallet, enabled, clear]);

  // Choosing a guest/custom avatar explicitly replaces the paid selection.
  useEffect(() => subscribeAvatarChange(clear), [clear]);

  const refresh = useCallback(async () => {
    if (!session || session.wallet !== activeWallet.current || !enabled) return;
    const expectedWallet = session.wallet;
    const generation = identityGeneration.current;
    const current = () => generation === identityGeneration.current && activeWallet.current === expectedWallet && currentSession.current === session;
    setBusy(true); setError("");
    try {
      const value = await client.library(session.accessToken);
      if (!current()) return;
      if (value.wallet !== expectedWallet) throw new Error(tr("The library belongs to another wallet. Verify your wallet again."));
      const items = value.items.filter((avatar) => avatar.support.some(isSpaceSupport));
      setLibrary({ wallet: expectedWallet, items });
      const selected = currentSelection.current;
      if (selected && !items.some((avatar) => avatar.avatarId === selected.avatar.avatarId && avatar.mint === selected.avatar.mint && avatar.support.some((support) => isSpaceSupport(support) && support.rendition.sha256 === selected.support.rendition.sha256))) {
        clear(); setError(tr("This avatar is no longer owned or its Space version changed. Choose an avatar again."));
      }
    } catch (reason) {
      if (!current()) return;
      clear();
      if (reason instanceof PassportApiError && reason.status === 401) { setSession(null); setPairedWallet(""); setLibrary({ wallet: "", items: [] }); }
      setError(reason instanceof Error ? reason.message : tr("Your purchased avatars could not be checked."));
    }
    finally { if (current()) setBusy(false); }
  }, [client, session, enabled, clear]);

  useEffect(() => {
    if (!session) return;
    void refresh();
    const expiry = window.setTimeout(() => { clear(); setSession(null); setPairedWallet(""); setLibrary({ wallet: "", items: [] }); setError(tr("Your wallet session expired. Verify it again to continue.")); }, Math.max(0, Date.parse(session.expiresAt) - Date.now()));
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 60_000);
    return () => { window.clearTimeout(expiry); window.clearInterval(interval); };
  }, [session, refresh, clear]);

  const authenticate = useCallback(async () => {
    if (!wallet || !signMessage || !enabled) return;
    clear(); const attempt = ++operation.current;
    setBusy(true); setError(""); setProgress(tr("Confirm the sign-in message in your wallet."));
    try {
      const challenge = await client.challenge(wallet);
      if (attempt !== operation.current || activeWallet.current !== wallet) return;
      const signature = bs58.encode(await signMessage(new TextEncoder().encode(challenge.message)));
      if (attempt !== operation.current || activeWallet.current !== wallet) return;
      const value = await client.createSession(challenge.challengeId, signature);
      if (attempt === operation.current && activeWallet.current === wallet && value.wallet === wallet) setSession(value);
    } catch (reason) { if (attempt === operation.current) setError(reason instanceof Error ? reason.message : tr("Wallet verification failed.")); }
    finally { if (attempt === operation.current) { setBusy(false); setProgress(""); } }
  }, [wallet, signMessage, client, enabled, clear]);

  const pair = useCallback(async () => {
    if (!enabled) return;
    pairingGeneration.current += 1; setPairing(null);
    clear(); const attempt = ++operation.current;
    setBusy(true); setError("");
    try { const value = await client.device("ekza-space"); if (attempt === operation.current) setPairing(value); }
    catch (reason) { if (attempt === operation.current) setError(reason instanceof Error ? reason.message : tr("Could not connect to the avatar store.")); }
    finally { if (attempt === operation.current) setBusy(false); }
  }, [client, enabled, clear]);

  useEffect(() => {
    if (!pairing) return;
    const generation = pairingGeneration.current;
    let active = true;
    let timer: number | undefined;
    const poll = async () => {
      if (!active || generation !== pairingGeneration.current) return;
      if (Date.parse(pairing.expiresAt) <= Date.now()) { setPairing(null); setError(tr("The connection code expired. Get a new code.")); return; }
      try {
        const value = await client.pollDevice(pairing.deviceCode);
        if (!active || generation !== pairingGeneration.current) return;
        if (value.status === "approved") { setPairedWallet(value.wallet); setSession(value); setPairing(null); return; }
        timer = window.setTimeout(() => void poll(), 3000);
      } catch (reason) { if (active && generation === pairingGeneration.current) { setPairing(null); setError(reason instanceof Error ? reason.message : tr("The store connection failed. Get a new code.")); } }
    };
    void poll();
    return () => { active = false; window.clearTimeout(timer); };
  }, [pairing, client]);

  const equip = useCallback(async (avatar: PurchasedAvatar) => {
    if (!session || session.wallet !== wallet || !enabled) return;
    clear(); const attempt = ++operation.current;
    const controller = new AbortController(); download.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 60_000);
    setBusy(true); setError(""); setProgress(tr("Checking ownership of {0}…", avatar.name));
    try {
      const sessionId = crypto.randomUUID();
      const grant = await client.ticket(session.accessToken, { projectId: "ekza-space", avatarId: avatar.avatarId, mint: avatar.mint, sessionId });
      const approved = await client.consumeTicket({ ticket: grant.ticket, projectId: "ekza-space", sessionId });
      assertSpaceGrant(approved, { wallet, avatarId: avatar.avatarId, mint: avatar.mint });
      if (attempt !== operation.current || controller.signal.aborted) return;
      setProgress(tr("Downloading and verifying {0}…", avatar.name));
      const bytes = await downloadVerifiedRendition(approved.support.rendition, { allowLocalhost: import.meta.env.DEV, signal: controller.signal });
      const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (bytes.length < 20 || header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== bytes.length) throw new Error(tr("The approved model is not a valid GLB/VRM container."));
      if (attempt !== operation.current || activeWallet.current !== wallet || controller.signal.aborted) return;
      objectUrl.current = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "model/gltf-binary" }));
      setSelection({ wallet, avatar, support: approved.support, objectUrl: objectUrl.current });
      setRenderStatus("rendering");
    } catch (reason) { if (attempt === operation.current) setError(controller.signal.aborted ? tr("The avatar download timed out. Please retry.") : reason instanceof Error ? reason.message : tr("The avatar could not be equipped.")); }
    finally { window.clearTimeout(timer); if (attempt === operation.current) { setBusy(false); setProgress(""); } }
  }, [client, session, wallet, enabled, clear]);

  const items = enabled && library.wallet === wallet ? library.items : [];
  useEffect(() => {
    const requestedId = new URLSearchParams(search).get("passportAvatar");
    if (!session || !requestedId || autoSelected.current === `${wallet}:${requestedId}`) return;
    const avatar = items.find((item) => item.avatarId === requestedId);
    if (avatar) { autoSelected.current = `${wallet}:${requestedId}`; void equip(avatar); }
  }, [search, session, wallet, items, equip]);

  const onRenderReady = useCallback((url: string) => { if (objectUrl.current === url) setRenderStatus("ready"); }, []);
  const onRenderError = useCallback((url: string) => { if (objectUrl.current === url) { setRenderStatus("error"); setError(tr("The model was verified but could not be rendered. Choose another avatar or retry.")); } }, []);
  return { wallet, origin, authenticated: enabled && session?.wallet === wallet, canSign: Boolean(signMessage), items,
    selected: enabled && selection?.wallet === wallet ? selection : null,
    renderStatus, busy, progress, error, authenticate, refresh, equip, clear, onRenderReady, onRenderError,
    pair, pairing: pairing ? { userCode: pairing.userCode, verificationUrl: pairing.verificationUrl } : null };
}
