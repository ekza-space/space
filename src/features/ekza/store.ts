import type {Usage} from "../teachers/usage";
import { validInvite } from "../my-space/model";
import { REALTIME_EVENTS } from "../../realtime/protocol";
import { language, tr } from "../../i18n";
import { useSyncExternalStore } from "react";
import type { Socket } from "socket.io-client";
import {
  avatarReference,
  type SpaceAvatar,
  type AccountSession,
  type AccountDevice,
  type AccountPoll,
} from "@ekza/ts-sdk/catalog";
import { sameRelease, type AvatarModel } from "@ekza/ts-sdk/web";
import { avatarLibrary, replaceCatalogue } from "./avatarLibrary";
import { hubReference, isHubReference } from "../avatar/hubCatalogue";
import {
  DEFAULT_AVATARS,
  getCustomAvatarUrl,
  getDefaultAvatarUrl,
  getSessionAvatarOverride,
  selectDefaultAvatar,
  setAvatarOwner,
  setCustomAvatarUrl,
  shareableAvatarUrl,
  subscribeAvatarChange,
} from "../avatar/defaultAvatars";

export type Selection = {
  avatar: SpaceAvatar;
  networkAvatar: string;
  objectUrl: string;
};
type State = {
  connected: boolean;
  wardrobe: "idle" | "saving" | "saved" | "local";
  catalogue: SpaceAvatar[];
  library: SpaceAvatar[];
  account: (AccountSession & { account: AccountSession["account"] & Partial<PlayerIdentity> }) | null;
  selected: Selection | null;
  pairing: AccountDevice | null;
  busy: boolean;
  error: string;
  renderStatus: "idle" | "rendering" | "ready" | "error";
};
const initial: State = {
  connected: false,
  wardrobe: "idle",
  catalogue: [],
  library: [],
  account: null,
  selected: null,
  pairing: null,
  busy: false,
  error: "",
  renderStatus: "idle",
};
let state: State = initial;
let socket: Socket | null = null;
let generation = 0;
let download: AbortController | null = null;
let wearing: AvatarModel | undefined;
let pollTimer: ReturnType<typeof setTimeout> | undefined;
let refreshTimer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();
let tokenKey = "ekza.space.account.session.v2";
const selectionKey = () =>
  `ekza.space.avatar.v2:${state.account?.account.id ?? "guest"}`;
const publish = (patch: Partial<State>) => {
  if ("account" in patch && patch.account?.account.id !== state.account?.account.id) {
    setAvatarOwner(patch.account?.account.id);
    patch.wardrobe = "idle";
  }
  state = { ...state, ...patch };
  for (const f of listeners) f();
};
function storage(
  kind: "sessionStorage" | "localStorage",
  key: string,
  value?: string | null,
): string | null {
  try {
    if (value === undefined) return window[kind].getItem(key);
    if (value === null) window[kind].removeItem(key);
    else window[kind].setItem(key, value);
  } catch {
    /* Storage is optional; current session still works. */
  }
  return null;
}
class RequestError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
function request<T>(body: object): Promise<T> {
  const active = socket;
  if (!active?.connected)
    return Promise.reject(
      new RequestError(503, tr("Space is reconnecting. Please retry.")),
    );
  return new Promise((resolve, reject) =>
    active
      .timeout(20_000)
      .emit(
        "ekza request",
        body,
        (
          error: Error | null,
          response: { ok: boolean; data: T; status: number; error: string },
        ) => {
          if (error || socket !== active || !active.connected)
            reject(
              new RequestError(503, tr("Space did not respond. Please retry.")),
            );
          else if (!response?.ok)
            reject(
              new RequestError(
                response?.status ?? 502,
                response?.error || tr("The request failed."),
              ),
            );
          else resolve(response.data);
        },
      ),
  );
}
function discardSelection() {
  download?.abort();
  download = null;
  wearing?.release();
  wearing = undefined;
  publish({ selected: null, renderStatus: "idle" });
}
function fail(error: unknown) {
  if (error instanceof RequestError && [401, 403].includes(error.status)) {
    generation++;
    clearTimeout(pollTimer);
    storage("localStorage", tokenKey, null);
    discardSelection();
    publish({ account: null, library: [], pairing: null });
  }
  publish({
    error: error instanceof Error ? error.message : tr("Ekza is unavailable."),
    busy: false,
  });
}
async function equip(avatar: SpaceAvatar, expected = generation) {
  if (!state.account) throw new Error(tr("Sign in to Ekza to wear this avatar."));
  download?.abort();
  const controller = new AbortController();
  download = controller;
  let model: AvatarModel | undefined;
  try {
    model = await avatarLibrary.acquire(avatar, controller.signal);
    if (expected !== generation || controller.signal.aborted) return;
    const granted = await request<{
      avatar: SpaceAvatar;
      networkAvatar: string;
    }>({
      op: "equip",
      id: avatar.id,
      revisionId: avatar.revisionId,
      sha256: avatar.rendition.sha256,
    });
    if (expected !== generation || controller.signal.aborted) return;
    const approved = avatarLibrary.find(avatar.id);
    const network = avatarLibrary.resolveReference(granted.networkAvatar);
    if (
      !approved || !sameRelease(approved, avatar) ||
      !sameRelease(granted.avatar, avatar) ||
      !network || network !== avatarLibrary.resolveReference(avatarReference(avatar.rendition))
    ) {
      throw new Error(tr("Space approved a different version. Refresh and try again."));
    }
    const previous = wearing;
    wearing = model;
    model = undefined;
    publish({
      selected: { ...granted, objectUrl: wearing.objectUrl },
      renderStatus: previous?.objectUrl === wearing.objectUrl && state.renderStatus === "ready"
        ? "ready" : "rendering",
      error: "",
    });
    previous?.release();
    storage("localStorage", selectionKey(), avatar.id);
  } finally {
    model?.release();
    if (download === controller) download = null;
  }
}
async function refresh(expected = generation) {
  const value = await request<{ items: SpaceAvatar[] }>({ op: "catalogue" });
  if (expected !== generation) return;
  const catalogue = replaceCatalogue(value.items);
  const allowed = (item: SpaceAvatar) => {
    const approved = avatarLibrary.find(item.id);
    return !!approved && sameRelease(approved, item);
  };
  publish({ catalogue, library: state.library.filter(allowed) });
  if (state.selected && !allowed(state.selected.avatar)) {
    discardSelection();
    publish({
      error:
        tr("This avatar version is no longer approved for Space. Choose another avatar."),
    });
  }
  if (state.account) {
    const library = await request<{ items: SpaceAvatar[] }>({ op: "library" });
    if (expected === generation) publish({ library: library.items.filter(allowed) });
  }
}
// Only explicit choices write. A reconnect, another tab receiving a storage
// event, or an offline cache must never write over a newer device's choice.
let applyingChoice = false;
let writes: Promise<void> = Promise.resolve();
function saveChoice(avatar: string) {
  const account = state.account;
  if (!account || !state.connected) return;
  publish({ wardrobe: "saving" });
  writes = writes.then(async () => {
    if (state.account !== account) return;
    try {
      const result = await request<{ avatar: string }>({
        op: "spaceWardrobe", operation: { action: "save", accountId: account.account.id, avatar },
      });
      if (state.account === account) publish({ wardrobe: result.avatar === avatar ? "saved" : "local" });
    } catch (error) {
      if (state.account !== account) return;
      if (error instanceof RequestError && [401, 403].includes(error.status)) fail(error);
      else publish({ wardrobe: "local" });
    }
  });
}

async function restoreChoice(expected: number) {
  if (!state.account || expected !== generation) return;
  let id = storage("localStorage", selectionKey());
  const custom = getCustomAvatarUrl();
  // A private file or imported URL was explicitly chosen on this device.
  if (!id && (getSessionAvatarOverride() || (custom && !isHubReference(custom)))) return;
  try {
    const saved = await request<{ avatar: string | null }>({
      op: "spaceWardrobe", operation: { action: "load", accountId: state.account.account.id },
    });
    if (expected !== generation) return;
    if (typeof saved.avatar === "string") {
      const builtin = DEFAULT_AVATARS.find(item => "builtin:" + item.id === saved.avatar);
      const hub = hubReference(saved.avatar);
      if (builtin || hub) {
        applyingChoice = true;
        try {
          storage("localStorage", selectionKey(), null);
          if (builtin) selectDefaultAvatar(builtin.id);
          else setCustomAvatarUrl(hub!);
        } finally {
          applyingChoice = false;
        }
        publish({ wardrobe: "saved" });
        return;
      }
      id = saved.avatar;
    }
  } catch (error) {
    if (expected !== generation) return;
    if (error instanceof RequestError && [401, 403].includes(error.status)) throw error;
    // Older room servers and a temporary outage must not block sign-in.
    publish({ wardrobe: "local" });
  }
  const avatar = state.catalogue.find((a) => a.id === id);
  if (avatar && expected === generation) await equip(avatar, expected);
}
let identityOnly = false;

async function resume() {
  const expected = ++generation;
  publish({ connected: true, pairing: null, busy: true, error: "" });
  clearTimeout(pollTimer);
  try {
    const token = storage("localStorage", tokenKey);
    if (token) {
      const account = await request<AccountSession>({ op: "session", token });
      if (expected !== generation) return;
      publish({ account });
    }
    if (!identityOnly) {
      await refresh(expected);
      if (expected === generation) await restoreChoice(expected);
    }
  } catch (error) {
    if (expected === generation) fail(error);
  } finally {
    if (expected === generation) publish({ busy: false });
  }
}
export function attachEkzaSocket(value: Socket, server = window.location.origin, options?: { identityOnly?: boolean }): () => void {
  identityOnly = options?.identityOnly ?? false;
  if (!identityOnly && new URLSearchParams(window.location.search).has("studioAvatar"))
    return () => {};
  socket = value;
  // Scope the catalogue and all model leases to this server attachment.
  publish({ account: null, library: [], catalogue: replaceCatalogue([]) });
  tokenKey = `ekza.space.account.session.v2:${new URL(server || window.location.origin, window.location.href).href}`;
  // Remove the old tab-only credential; its server scope was not recorded.
  storage("sessionStorage", "ekza.space.account.session.v1", null);
  const onConnect = () => void resume();
  const onDisconnect = () => {
    generation++;
    discardSelection();
    clearTimeout(pollTimer);
    publish({ connected: false, account: null, library: [], pairing: null, busy: false });
  };
  const onRevoked = ({ kind }: { kind: string }) => {
    generation++;
    clearTimeout(pollTimer);
    const revoked = kind === "avatar" && state.selected?.avatar;
    discardSelection();
    if (revoked) {
      storage("localStorage", selectionKey(), null);
      const keep = (item: SpaceAvatar) => !sameRelease(item, revoked);
      publish({
        catalogue: replaceCatalogue(state.catalogue.filter(keep)),
        library: state.library.filter(keep),
      });
    }
    publish({ pairing: null });
    if (kind === "account") {
      storage("localStorage", tokenKey, null);
      publish({ account: null, library: [], pairing: null });
    }
    publish({
      busy: false,
      error:
        kind === "account"
          ? tr("Your Ekza connection expired or was disconnected. Connect again.")
          : tr("This avatar version is no longer approved for Space."),
    });
  };
  const resetSession = () => {
    generation++;
    discardSelection();
    publish({ account: null, library: [], pairing: null });
    // Reconnect clears the previous server-side identity before another tab's login.
    value.disconnect().connect();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.storageArea && event.storageArea !== window.localStorage) return;
    if (event.key === tokenKey) resetSession();
  };
  window.addEventListener("storage", onStorage);
  value.on("connect", onConnect);
  value.on("disconnect", onDisconnect);
  value.on("ekza identity", applyIdentity);
  value.on("ekza revoked", onRevoked);
  if (value.connected) onConnect();
  refreshTimer = setInterval(() => {
    if (value.connected && !state.busy) {
      if (!state.account && !state.pairing && storage("localStorage", tokenKey)) {
        void resume();
        return;
      }
      if (identityOnly) return;
      const expected = generation;
      void refresh(expected).catch((e) => {
        if (expected === generation) fail(e);
      });
    }
  }, 65_000);
  const unsubscribe = identityOnly ? () => {} : subscribeAvatarChange(() => {
    if (applyingChoice || !state.account) return;
    const expected = ++generation;
    const hadSelection = Boolean(state.selected || download);
    clearTimeout(pollTimer);
    storage("localStorage", selectionKey(), null);
    discardSelection();
    publish({ busy: false, pairing: null });
    if (hadSelection) {
      void request({ op: "clear", avatar: shareableAvatarUrl(getDefaultAvatarUrl()) }).catch((error) => {
        if (expected !== generation) return;
        fail(error);
        // A busy server or lost acknowledgement must not leave an old equip
        // pinned while this browser has already switched to a default avatar.
        socket?.disconnect().connect();
      });
    }
  }, resetSession);
  return () => {
    generation++;
    download?.abort();
    clearTimeout(pollTimer);
    clearInterval(refreshTimer);
    unsubscribe();
    window.removeEventListener("storage", onStorage);
    value.off("connect", onConnect);
    value.off("disconnect", onDisconnect);
    value.off("ekza identity", applyIdentity);
    value.off("ekza revoked", onRevoked);
    if (socket === value) socket = null;
    discardSelection();
    publish({ connected: false, catalogue: replaceCatalogue([]), account: null, library: [] });
  };
}
export const ekza = {
  saveChoice,
  async refresh() {
    if (!state.account && !state.pairing && storage("localStorage", tokenKey)) {
      await resume();
      return;
    }
    const expected = generation;
    publish({ busy: true, error: "" });
    try {
      await refresh(expected);
    } catch (e) {
      if (expected === generation) fail(e);
    } finally {
      if (expected === generation) publish({ busy: false });
    }
  },
  async equip(avatar: SpaceAvatar) {
    const expected = ++generation;
    clearTimeout(pollTimer);
    publish({ busy: true, error: "", pairing: null });
    try {
      await equip(avatar, expected);
      if (expected === generation && state.selected?.avatar.id === avatar.id) saveChoice(avatar.id);
    } catch (e) {
      if (expected === generation) fail(e);
    } finally {
      if (expected === generation) publish({ busy: false });
    }
  },
  async connect() {
    const expected = ++generation;
    clearTimeout(pollTimer);
    publish({ busy: true, error: "", pairing: null });
    try {
      const pairing = await request<AccountDevice>({ op: "device" });
      if (expected !== generation) return;
      const url = new URL(pairing.verificationUrl);
      if (
        url.username ||
        url.password ||
        !(
          url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(url.hostname))
        )
      )
        throw new Error(tr("Invalid Ekza Hub connection link."));
      // Only production Hub approvals use Ekza SSO. Forward the public code,
      // never the poll secret or a URL supplied by the relay.
      if (
        url.origin === "https://hub.ekza.io" && url.pathname === "/account" &&
        url.searchParams.get("view") === "connect" && url.searchParams.get("code") === pairing.userCode &&
        /^[A-HJ-NP-Z2-9]{8}$/.test(pairing.userCode)
      ) {
        const login = new URL("https://www.ekza.io/login");
        login.search = new URLSearchParams({ app: "space", lang: language, code: pairing.userCode }).toString();
        publish({ pairing: { ...pairing, verificationUrl: login.href }, busy: false });
      } else {
        publish({ pairing, busy: false });
      }
      const poll = async () => {
        if (expected !== generation) return;
        if (Date.parse(pairing.expiresAt) <= Date.now()) {
          publish({
            pairing: null,
            error: tr("The connection code expired. Start again."),
          });
          return;
        }
        try {
          const result = await request<AccountPoll>({
            op: "poll",
            deviceCode: pairing.deviceCode,
          });
          if (expected !== generation) return;
          if (result.status === "pending") {
            pollTimer = setTimeout(
              () => void poll(),
              Math.max(3000, pairing.interval * 1000),
            );
            return;
          }
          if (
            result.scope !== "space-session" ||
            result.projectId !== "ekza-space"
          )
            throw new Error(tr("This connection does not permit Space sign-in."));
          const account = await request<AccountSession>({
            op: "session",
            token: result.accessToken,
          });
          if (expected !== generation) return;
          storage("localStorage", tokenKey, result.accessToken);
          discardSelection();
          publish({ account, pairing: null, busy: true, library: [] });
          if (!identityOnly) {
            await refresh(expected);
            if (expected === generation) await restoreChoice(expected);
          }
          if (expected === generation) publish({ busy: false });
        } catch (e) {
          if (expected === generation) {
            publish({ pairing: null });
            fail(e);
          }
        }
      };
      pollTimer = setTimeout(() => void poll(), 3000);
    } catch (e) {
      if (expected === generation) fail(e);
    }
  },
  async logout() {
    generation++;
    clearTimeout(pollTimer);
    storage("localStorage", tokenKey, null);
    discardSelection();
    publish({
      account: null,
      library: [],
      pairing: null,
      busy: false,
      error: "",
    });
    try {
      await request({ op: "logout" });
    } catch {
      /* Reconnect drops the server's old identity even if the acknowledgement is lost. */ socket
        ?.disconnect()
        .connect();
    }
  },
  ready(url: string) {
    if (state.selected?.objectUrl === url) publish({ renderStatus: "ready" });
  },
  renderError(url: string) {
    if (state.selected?.objectUrl === url)
      publish({
        renderStatus: "error",
        error:
          tr("The verified model could not be displayed. Choose another avatar."),
      });
  },
};
export function useEkza() {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    () => state,
  );
}

export function getEkzaSnapshot(): Readonly<State> {
  return state;
}

export type PlayerIdentity = { displayName: string; handle: string; tag: string; listed: boolean };
export type SearchPlayer = Omit<PlayerIdentity, "listed"> & { target?: string };

function applyIdentity({ accountId, identity }: { accountId: string; identity: PlayerIdentity }) {
  const session = state.account;
  if (!session || session.account.id !== accountId) return;
  const { displayName, handle, tag, listed } = identity;
  publish({ account: { ...session, account: { ...session.account, displayName, handle, tag, listed } } });
}

export async function saveIdentity(accountId: string, fields: Omit<PlayerIdentity, "tag">) {
  try {
    const identity = await request<PlayerIdentity>({ op: "editIdentity", accountId, ...fields });
    applyIdentity({ accountId, identity });
  } catch (error) {
    if (error instanceof RequestError && error.status === 409) throw new Error(tr("Этот @username уже занят."));
    if (error instanceof RequestError && error.status === 422) throw new Error(tr("Проверьте имя и @username."));
    throw new Error(tr("Не удалось сохранить профиль. Попробуйте ещё раз."));
  }
}

export function findPlayers(accountId: string, query: string) {
  return request<{ items: SearchPlayer[] }>({ op: "findPlayers", accountId, query });
}

export type PlayerSettings = { bio: string; showDate: boolean; showLibrary: boolean };
export type PublicPlayer = { member: false } | (PlayerSettings & Partial<PlayerIdentity> & {
  education?: { points: number; tokens: number; models?:Usage[] };
  member: true;
  username: string;
  registeredOn: string | null;
  avatars: { id: string; name: string }[] | null;
});

export function getPlayerCard(target: string) {
  return request<PublicPlayer>({ op: "playerCard", target });
}

export function savePlayerCard(accountId: string, settings: PlayerSettings) {
  return request({ op: "saveCard", accountId, settings });
}

// Use the currently authenticated connection. The browser supplies an
// expected account for stale-tab detection, never a credential in a trail.
export function requestSpaceTrail(operation: object): Promise<unknown> {
  return request({ op: "spaceTrail", operation });
}

export function requestSpaceWorld(operation: object): Promise<unknown> {
  return request({ op: "spaceWorld", operation });
}

export async function requestPropLibrary(): Promise<string[]> {
  const reply = await request<{ owned: string[] }>({ op: "spaceProps" });
  if (!Array.isArray(reply.owned)) throw new Error(tr("Invalid placement library"));
  return reply.owned;
}

// Only the first-party Compute console sends this request. The installation
// never sees a Registry session. Keep redirects and response caching disabled.
export async function computeRequest<T>(accountId: string, body: object, signal?: AbortSignal): Promise<T> {
  const token = storage("localStorage", tokenKey);
  const mismatch = () => Object.assign(new Error("Account changed"), { status: 401 });
  const actor = state.account?.account.id;
  if (!identityOnly || !token || !actor || accountId !== actor) throw mismatch();
  const response = await fetch("/api/v1/compute/owner", {
    method: "POST", cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "origin",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(body), signal,
  });
  if (state.account?.account.id !== actor || storage("localStorage", tokenKey) !== token) throw mismatch();
  if (!response.ok) throw Object.assign(new Error("Compute unavailable"), { status: response.status });
  return response.json();
}

// A verified app never receives an account token or chooses the network destination.
export async function requestLesson(accountId: string, operation: object, signal: AbortSignal) {
  const token = storage("localStorage", tokenKey);
  if (!token || state.account?.account.id !== accountId) throw new Error("Profile changed");
  return fetch("https://registry.ekza.io/v1/account/space/apps", {
    method: "POST", cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ ...operation, accountId }), signal,
  });
}

// The room server resolves the authenticated socket. The profile ID is
// only a local guard against completing a previous user's navigation.
export function resolveMySpace(accountId: string): Promise<string> {
  const active = socket;
  return new Promise((resolve, reject) => {
    const current = () => active === socket && active?.connected && state.account?.account.id === accountId;
    if (!active || !current()) return reject(new Error("offline"));
    active.timeout(8000).emit(REALTIME_EVENTS.homeRequest, { op: "mine" },
      (error: Error | null, reply?: { invite?: unknown; error?: string }) => {
        if (error || !current() || !validInvite(reply?.invite)) {
          reject(new Error(reply?.error || "offline"));
        } else resolve(reply.invite);
      });
  });
}

export function awaitingProfile() {
  return !state.account && !!storage("localStorage", tokenKey);
}
