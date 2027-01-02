import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "../../i18n";
import { HubSignIn } from "../ekza/HubSignIn";
import { saveIdentity, useEkza } from "../ekza/store";
import { PlayerSearch } from "../profile/PlayerSearch";
import { FriendsIcon, useFriends, type Section } from "./Friends";
import { onlineFirst, relation, type Person } from "./session";
import "./friends.css";

const errors: Record<string, string> = {
  conflict: tr("This request changed. Check the updated list."),
  login_required: tr("Sign in again to see your friends."),
  rate_limited: tr("Please wait a moment and try again."),
  limit: tr("The friends or requests list is full."),
  visit_unavailable: tr("This island is closed to visits."),
  not_found: tr("This player is no longer available."),
  self: tr("You cannot add yourself."),
};

function Toggle({ label, checked, disabled, update }: {
  label: string; checked: boolean; disabled: boolean; update: (value: boolean) => void;
}) {
  return <label className="sf-toggle">
    <span>{label}</span>
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e => update(e.target.checked)} />
  </label>;
}

function Discovery() {
  const { account } = useEkza();
  const [saving, setSaving] = useState(false);
  const [error, fail] = useState("");
  const profile = account?.account;
  if (!profile?.tag || !profile.handle || !profile.displayName) return null;
  const { id, handle, displayName } = profile;
  return <div className="sf-discovery">
    <Toggle label={tr("Show my name, handle and number in search")} checked={!!profile.listed} disabled={saving}
      update={async listed => {
        setSaving(true);
        fail("");
        try { await saveIdentity(id, { handle, displayName, listed }); }
        catch (e) { fail((e as Error).message); }
        finally { setSaving(false); }
      }}/>
    {error && <p role="alert">{error}</p>}
  </div>;
}

function Row({ player, online, children }: { player: Person; online?: boolean; children: ReactNode }) {
  return <li className="sf-person">
    <div className="sf-who">
      <span className="sf-face" aria-hidden="true" data-color={Number(player.tag.slice(-2)) % 4}>
        {Array.from(player.displayName)[0]?.toUpperCase()}
        {online !== undefined && <i data-online={online}/>}
      </span>
      <div>
        <bdi>{player.displayName}</bdi>
        <small dir="ltr">@{player.handle} · #{player.tag}</small>
        {online !== undefined && <small className="sf-status" data-online={online}>{online ? tr("Online") : tr("Offline")}</small>}
      </div>
    </div>
    <div className="sf-actions">{children}</div>
  </li>;
}

type Props = { initial: Section; person?: Person; close: () => void; visit: (code: string) => void };
export default function FriendsDialog({ initial, person, close, visit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { account } = useEkza();
  const profile = account?.account;
  const { session, data, error, pending, stale } = useFriends();
  const [section, setSection] = useState(initial);
  const [remove, confirm] = useState("");
  const [feedback, notify] = useState("");
  const people = onlineFirst(data?.friends ?? []);
  const onlineCount = people.filter(p => p.online).length;
  const disabled = !!pending || !!stale;
  const select = (tab: Section) => {
    session?.clearError();
    notify("");
    setSection(tab);
    confirm("");
    dialog.current?.querySelector(".sf-body")?.scrollTo(0, 0);
  };
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const request = (p: Person) => {
    const state = data && relation(data, p.tag);
    if (!data || !session) return null;
    if (p.tag === profile?.tag) return <small>{tr("Вы")}</small>;
    if (state === "friend") return <button onClick={() => select("list")}>{tr("Already friends")}</button>;
    if (state === "outgoing") return <button disabled={disabled} onClick={() =>
      session.act({ op: "cancel", tag: p.tag }, () => notify(tr("Request cancelled")))}>{tr("Cancel request")}</button>;
    if (state === "incoming") return <>
      <button className="sf-primary" disabled={disabled} onClick={() =>
        session.act({ op: "accept", tag: p.tag }, () => select("list"))}>{tr("Accept")}</button>
      <button disabled={disabled} onClick={() =>
        session.act({ op: "decline", tag: p.tag }, () => notify(tr("Request declined")))}>{tr("Decline")}</button>
    </>;
    return <button className="sf-primary" disabled={disabled} onClick={() =>
      session.act({ op: "request", tag: p.tag }, () => notify(tr("Request sent to @{0}", p.handle)))}>{tr("Add friend")}</button>;
  };
  const nav = (tab: Section, text: string, count = 0) => <button type="button" aria-pressed={section === tab}
    onClick={() => select(tab)}>{text}{count > 0 && <em>{count}</em>}</button>;
  const policy = <p className="sf-note">{tr("After you both agree, friends can see when you’re online and visit your island. You can change both in Privacy.")}</p>;
  return <dialog ref={dialog} className="sf-dialog" aria-labelledby="sf-title" onCancel={close}
    onKeyDown={e => e.stopPropagation()} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <section>
      <header>
        <div className="sf-symbol"><FriendsIcon/></div>
        <div className="sf-title">
          <h2 id="sf-title">{tr("Friends")}</h2>
          {profile?.tag && <small dir="ltr">@{profile.handle} · #{profile.tag}</small>}
        </div>
        {account && <button className="sf-tool" aria-pressed={section === "privacy"}
          aria-label={tr("Privacy")} title={tr("Privacy")} onClick={() => select(section === "privacy" ? "list" : "privacy")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0110 0v3M12 14v3"/>
          </svg>
        </button>}
        <button className="sf-tool" type="button" aria-label={tr("Close")} onClick={close}>×</button>
      </header>
      {account && <nav>
        {nav("list", tr("Friends"), people.length)}
        {nav("requests", tr("Requests"), data?.incoming.length)}
        {nav("find", tr("Find people"))}
      </nav>}
      <div className="sf-body">
        {!account ? <>
          <p className="sf-note">{tr("Sign in to find people, see friends online and visit their islands.")}</p>
          <HubSignIn/>
        </> : <>
          {error && <div role="alert" className="sf-feedback">{errors[error] || tr("Friends are unavailable. Try again.")}
            <button type="button" onClick={() => { session?.clearError(); session?.refresh(); }}>{tr("Retry")}</button></div>}
          {feedback && !error && <p role="status" className="sf-feedback">{feedback}</p>}
          {!data && !error && <p role="status">{tr("Loading friends…")}</p>}
          {session && data && section === "list" && (
            people.length ? <>
              <div className="sf-summary">
                <strong>{stale ? tr("Reconnecting…") : tr("{0} online", onlineCount)}</strong>
                <button onClick={() => select("find")}>＋ {tr("Add friend")}</button>
              </div>
              <ul>{people.map(p =>
                <Row player={p} key={p.tag} online={stale ? undefined : p.online}>
                  {remove === p.tag ? <>
                    <span>{tr("Remove @{0}?", p.handle)}</span>
                    <button className="sf-danger" disabled={disabled} onClick={() =>
                      session.act({ op: "remove", tag: p.tag }, () => { confirm(""); notify(tr("Friend removed")); })}>{tr("Remove")}</button>
                    <button onClick={() => confirm("")}>{tr("Cancel")}</button>
                  </> : <>
                    {p.canVisit ? <button className="sf-primary" disabled={disabled}
                      onClick={() => session.act({ op: "visit", tag: p.tag }, code => { if (code && dialog.current?.open) visit(code); })}>
                      {pending?.op === "visit" && pending.tag === p.tag ? "…" : tr("Visit")} ↗
                    </button> : <small>{tr("No visits")}</small>}
                    <button className="sf-tool" aria-label={tr("Remove @{0}?", p.handle)}
                      title={tr("Remove friend")} onClick={() => confirm(p.tag)}>•••</button>
                  </>}
                </Row>
              )}</ul>
            </> : <div className="sf-empty">
              <div className="sf-constellation" aria-hidden="true"><FriendsIcon/></div>
              <h3>{tr("Who will you visit first?")}</h3>
              <p>{tr("Find a friend by name or @handle. Once they accept, you can visit each other here.")}</p>
              <button className="sf-primary" onClick={() => select("find")}>＋ {tr("Find people")}</button>
              {!!(data.incoming.length + data.outgoing.length) &&
                <button onClick={() => select("requests")}>{tr("Requests")} →</button>}
            </div>
          )}
          {session && data && section === "requests" && <>
            {!data.incoming.length && !data.outgoing.length && <div className="sf-empty">
              <h3>{tr("No pending requests")}</h3>
              <button onClick={() => select("find")}>{tr("Find people")}</button>
            </div>}
            {!!data.incoming.length && <><h3>{tr("Received")}</h3>
              <ul>{data.incoming.map(p => <Row player={p} key={p.tag}>{request(p)}</Row>)}</ul></>}
            {!!data.outgoing.length && <><h3>{tr("Sent")}</h3>
              <ul>{data.outgoing.map(p => <Row player={p} key={p.tag}>{request(p)}</Row>)}</ul></>}
            {policy}
          </>}
          {section === "find" && data && <>
            <PlayerSearch accountId={account.account.id} initial={person} close={close}
              row={(p, profileLink) => <Row player={p} key={p.tag}>{profileLink}{request(p)}</Row>} />
            <Discovery/>
            {policy}
          </>}
          {section === "privacy" && session && data && <>
            <h3>{tr("Privacy")}</h3>
            <Discovery/>
            <Toggle checked={data.settings.online} disabled={disabled} label={tr("Show friends when I’m online")}
              update={online => session.act({ op: "settings", ...data.settings, online })} />
            <Toggle checked={data.settings.visits} disabled={disabled} label={tr("Let friends visit My Space")}
              update={visits => session.act({ op: "settings", ...data.settings, visits })} />
            <p className="sf-note">{tr("Friends can visit while you’re away. Only you can edit. Guest links you shared separately keep working.")}</p>
          </>}
        </>}
      </div>
    </section>
  </dialog>;
}
