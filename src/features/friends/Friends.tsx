import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { tr } from "../../i18n";
import type { RealtimeSocket } from "../../realtime/protocol";
import { useEkza } from "../ekza/store";
import { FriendSession, relation, type Person } from "./session";

const FriendsDialog = lazy(() => import("./FriendsDialog"));
export type Section = "list" | "requests" | "find" | "privacy";
type Start = { tab: Section; person?: Person };
type Social = {
  start: (tab: Section, person?: Person) => void;
  session?: FriendSession;
};
const SocialContext = createContext<Social | null>(null);
const empty = () => undefined;
const noop = () => () => {};

export function useFriends() {
  const social = useContext(SocialContext);
  const session = social?.session;
  const state = useSyncExternalStore(session?.subscribe ?? noop, session?.snapshot ?? empty);
  return { ...social, ...state };
}

type Props = {
  socket: RealtimeSocket | null;
  active: boolean;
  location: string;
  visit: (hash: string) => void;
  children: ReactNode;
};
export function FriendsProvider({ socket, active, location, visit, children }: Props) {
  const { account } = useEkza();
  const id = account?.account.id;
  const [dialog, show] = useState<Start>();
  const visible = active || !!dialog;
  const session = useMemo(() => socket && id && visible && import.meta.env.MODE !== "guest"
    ? new FriendSession(socket, id) : undefined, [socket, id, visible]);
  const context = useMemo<Social>(() => ({
    session,
    start(tab, person) { session?.clearError(); show({ tab, person }); },
  }), [session]);
  useEffect(() => session?.bind(), [session]);
  useEffect(() => { show(undefined); }, [location]);
  useEffect(() => {
    if (!session || !dialog) return;
    const update = () => { if (!document.hidden) session.refresh(); };
    update();
    const timer = window.setInterval(update, 10000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [session, dialog]);

  return <SocialContext.Provider value={context}>
    {children}
    {dialog && <Suspense fallback={null}>
      <FriendsDialog key={id ?? "guest"} initial={dialog.tab} person={dialog.person}
        close={() => show(undefined)} visit={code => { show(undefined); visit("#visit=" + code); }} />
    </Suspense>}
  </SocialContext.Provider>;
}

export function FriendsIcon() {
  return <svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-1a6.5 5 0 0113 0v1M16 5a3.3 3.3 0 010 6.4M18 14a5 5 0 013.5 5v1"/>
  </svg>;
}

export function FriendsButton({ hall = false }: { hall?: boolean }) {
  const { data, start } = useFriends();
  if (!start || import.meta.env.MODE === "guest") return null;
  const count = data?.incoming.length ?? 0;
  return <button type="button" className={hall ? "hall-pill hall-social" : "pr-social"}
    aria-haspopup="dialog" aria-label={tr("Friends")} title={tr("Friends")}
    onClick={() => start(count ? "requests" : "list")}>
    <FriendsIcon/>{hall && <span>{tr("Friends")}</span>}
    {!!count && <strong aria-label={tr("{0} friend requests", count)}>{count}</strong>}
  </button>;
}

export function ProfileFriends({ close, peer }: { close: () => void; peer?: Person }) {
  const { start, session, data } = useFriends();
  if (!start || !session) return null;
  if (!peer) return <div className="pc-social">
    <button onClick={() => { close(); start("list"); }}>{tr("Friends")}{data ? " · " + data.friends.length : ""}</button>
    <button onClick={() => { close(); start("find"); }}>{tr("Поиск людей")}</button>
  </div>;
  const state = data && relation(data, peer.tag);
  return <button type="button" className="pc-primary" onClick={() => {
    close();
    if (state === "friend") start("list");
    else if (state === "incoming" || state === "outgoing") start("requests");
    else start("find", peer);
  }}>{state === "friend" ? tr("Friends") : state === "incoming" ? tr("Respond to request")
    : state === "outgoing" ? tr("Request sent") : tr("Add friend")}</button>;
}
