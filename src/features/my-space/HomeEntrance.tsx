import { useEffect, useState } from "react";
import { tr } from "../../i18n";
import { HubSignIn } from "../ekza/HubSignIn";
import { resolveMySpace, useEkza } from "../ekza/store";
import { homeHash } from "./model";
import "./entrance.css";

type Props = {
  go: (hash: string) => void;
  invalid: boolean;
  friend: boolean;
  report: (phase: "ready" | "loading") => void;
};

function Island() {
  return (
    <svg aria-hidden="true" className="home-island" viewBox="0 0 360 174" fill="none">
      <defs>
        <linearGradient id="island-sky" x2="0" y2="1">
          <stop stopColor="#92b6ff" /><stop offset="1" stopColor="#ffba99" />
        </linearGradient>
        <linearGradient id="island-rock">
          <stop stopColor="#8079ae"/><stop offset="1" stopColor="#354a7d"/>
        </linearGradient>
      </defs>
      <circle cx="180" cy="85" r="73" fill="url(#island-sky)"/>
      <circle cx="206" cy="58" r="25" fill="#ffefc0"/>
      <g stroke="#e0ebff" strokeLinecap="round" strokeWidth="2">
        <path d="M75 41h12m-6-6v12m174-21h8m-4-4v8m36 48h8m-4-4v8M49 85h4"/>
        <ellipse cx="180" cy="100" rx="149" ry="27" transform="rotate(-12 180 100)" opacity=".37"/>
      </g>
      <path d="M79 105l23 32 40 14 29 17 58-19 32-16 20-28" fill="url(#island-rock)"/>
      <ellipse cx="180" cy="105" rx="102" ry="21" fill="#56b5aa"/>
      <ellipse cx="180" cy="102" rx="94" ry="16" fill="#a5f2cb"/>
      <path d="M138 102V69l31-26 31 26v33z" fill="#fff5df"/>
      <path d="M200 102V69h30v33" fill="#e1c4cb"/>
      <path d="M129 72l40-35h30l39 35h-41l-28-24-28 24z" fill="#53518c"/>
      <path d="M158 102V85a11 11 0 0122 0v17M208 81h13v12h-13z" fill="#495188"/>
      <circle cx="174" cy="92" r="2" fill="#ffcf7e"/>
      <path d="M165 102l-31 13 27 3 12-16" fill="#ffefcd"/>
      <path d="M114 104V76m137 30V81" stroke="#674369" strokeWidth="4"/>
      <ellipse cx="114" cy="71" rx="15" ry="24" fill="#298e88"/>
      <ellipse cx="251" cy="75" rx="12" ry="22" fill="#45b797"/>
    </svg>
  );
}

export default function HomeEntrance({ go, invalid, report, friend }: Props) {
  const { account, connected, busy } = useEkza();
  const id = account?.account.id;
  const [attempt, retry] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => { report("ready"); }, [report]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") go(""); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [go]);
  useEffect(() => {
    if (!id || !connected || invalid || friend) return;
    let active = true;
    setError("");
    void resolveMySpace(id).then(
      invite => { if (active) go(homeHash(invite)); },
      reason => { if (active) setError(reason.message === "login_required"
        ? tr("Sign in again to edit your space.")
        : tr("Could not open your space. Try again in a moment.")); },
    );
    return () => { active = false; };
  }, [go, id, connected, invalid, attempt, friend]);

  return (
    <main className="home-entrance">
      <section>
        <button className="home-return" onClick={() => go("")}>← {tr("Portal Hall")}</button>
        <Island />
        <h1>{friend ? tr("Visit a friend") : tr("My Space")}</h1>
        {invalid ? (
          <p role="alert">{tr("This invitation is unavailable. Ask your friend for the link again.")}</p>
        ) : id ? (
          error ? <>
            <p role="alert">{error}</p>
            <button className="home-retry" onClick={() => retry(n => n + 1)}>{tr("Retry")}</button>
          </> : <p role="status">{tr("Opening your space…")}</p>
        ) : <>
          <p>{friend ? tr("Sign in with the account your friend added.") : tr("Decorate your island, paint the wall and invite friends. Your space stays with your Ekza profile.")}</p>
          <HubSignIn />
          {!busy && !friend && <button className="home-demo" onClick={() => go("#planets")}>{tr("Try a one-hour planet as a guest")} →</button>}
        </>}
      </section>
    </main>
  );
}
