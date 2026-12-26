import { tr } from "../../i18n";
import { getSocketUrl } from "../../config/appConfig";
import { nightInvite } from "../multiplayer/invite";
import { Squads } from "./squads/session";
import { Lobby, Objective } from "./squads/Lobby";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { blocks, dist, relay } from "./layout";
import { gear, roundSeconds, type Nightshift } from "./session";
import { useInput } from "./input";
import "./nightshift.css";

const icons = {
  fire: "M4 4h5M4 4v5m16-5h-5m5 0v5M4 20h5m-5 0v-5m16 5h-5m5 0v-5M12 6v12M6 12h12",
  aim: "M2 12h6m8 0h6M12 2v6m0 8v6M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  reload: "M19 10a7.5 7.5 0 1 0 0 5M19 4v6h-6",
  grenade: "M6 9a7 7 0 1 0 10 0l-1-3H7Zm3-3V3h6l6 5M5 13h12M5 17h12M11 9v11",
  swap: "M3 8h17l-5-5M21 16H4l5 5",
  jump: "M5 11l7-7 7 7m-7-6v14M5 21h14",
  pause: "M9 5v14m6-14v14",
  back: "M20 12H4m7-7-7 7 7 7",
  sound: "M3 9h4l6-5v16l-6-5H3Zm14 0q3 3 0 6m2-10q6 7 0 14",
  mute: "M3 9h4l6-5v16l-6-5H3Zm14 0 5 6m-5 0 5-6",
};
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      width="22"
      height="22"
      stroke="currentColor"
      fill="none"
      strokeWidth={name === "pause" ? 3 : 1.8}
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
const seconds = (n: number) => Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");

function Radar({ s }: { s: Nightshift }) {
  return (
    <svg className="ns-radar" viewBox="-25 -25 50 50" aria-label={tr("Pier 09 radar")}>
      <path d="M0 -25V25M-25 0H25" stroke="#ffffff30" strokeWidth=".27" />
      {blocks.map((b, i) => (
        <rect key={i} x={b.x - b.w * 0.5} y={b.z - b.d * 0.5} width={b.w} height={b.d} fill="#ced6d454" />
      ))}
      <circle cx={relay.x} cy={relay.z} r="2.2" stroke="#ffc35a" fill="#ffac3955" strokeWidth=".62" />
      {s.bots.map((b) =>
        b.health && b.seen && (b.friend || b.flash > 0 || b.hurt > 0 || dist(s.p, b) < 14) ? (
          <circle key={b.index} cx={b.x} cy={b.z} r="1.24" fill={b.friend ? "#67fbee" : "#ff6b43"} />
        ) : null,
      )}
      {!s.online && (
        <circle
          aria-label={tr("Orbit Kitten")}
          cx={s.kitten.x}
          cy={s.kitten.z}
          r="1.35"
          stroke="#0d2725"
          strokeWidth=".34"
          fill="#6dffe1"
        />
      )}
      {s.kitten.mark > 0 && s.kitten.target?.health ? (
        <circle
          cx={s.kitten.target.x}
          cy={s.kitten.target.z}
          r="2.1"
          fill="#f36548"
          stroke="#6dffe1"
          strokeWidth=".49"
        />
      ) : null}
      <g transform={`translate(${s.p.x} ${s.p.z}) rotate(${(s.yaw * 180) / Math.PI})`}>
        <path d="M0 0L-8 -11H8Z" fill="#d8faf135" />
        <path d="M0-3L2.2 2 0 1-2.2 2Z" fill="#fff" />
      </g>
    </svg>
  );
}

function Touch({ s }: { s: Nightshift }) {
  const knob = useRef<HTMLSpanElement>(null);
  const stick = useRef<number | undefined>(undefined),
    finger = useRef<{ id: number; x: number; y: number } | undefined>(undefined);
  const steer = (e: PointerEvent<HTMLDivElement>) => {
    if (stick.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width * 0.5,
      dy = e.clientY - rect.top - rect.height * 0.5;
    const r = rect.width * 0.34,
      length = Math.max(r, Math.hypot(dx, dy));
    s.strafe = dx / length;
    s.walk = -dy / length;
    s.sprint = dy < -r * 1.26;
    knob.current!.style.transform = `translate(${r * s.strafe}px,${-r * s.walk}px)`;
  };
  const aim = {
    onPointerDown: (e: PointerEvent) => {
      if (finger.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: PointerEvent) => {
      const p = finger.current;
      if (!p || p.id !== e.pointerId) return;
      s.look((e.clientX - p.x) * 0.0054, (e.clientY - p.y) * 0.0046);
      p.x = e.clientX;
      p.y = e.clientY;
    },
    onLostPointerCapture: (e: PointerEvent) => {
      if (finger.current?.id === e.pointerId) finger.current = undefined;
    },
  };
  return (
    <div className="ns-touch">
      <div className="ns-sweep" {...aim} />
      <div
        aria-label={tr("Move")}
        className="ns-stick"
        onPointerDown={(e) => {
          if (stick.current !== undefined) return;
          stick.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          steer(e);
        }}
        onPointerMove={steer}
        onLostPointerCapture={(e) => {
          if (stick.current !== e.pointerId) return;
          stick.current = undefined;
          s.walk = s.strafe = 0;
          s.sprint = false;
          if (knob.current) knob.current.style.transform = "";
        }}
      >
        <span ref={knob} />
      </div>
      <button
        className="ns-fire"
        aria-label={tr("Fire")}
        {...aim}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          aim.onPointerDown(e);
          s.trigger = true;
          s.fire();
        }}
        onLostPointerCapture={(e) => {
          aim.onLostPointerCapture(e);
          s.trigger = false;
        }}
      >
        <Icon name="fire" />
      </button>
      <button
        className="ns-aim"
        aria-label={tr("Aim")}
        aria-pressed={s.aiming}
        onClick={() => {
          s.aiming = !s.aiming;
          s.update();
        }}
      >
        <Icon name="aim" />
      </button>
      <button className="ns-jump" aria-label={tr("Jump")} onPointerDown={() => s.jump()}>
        <Icon name="jump" />
      </button>
      <button className="ns-swap" aria-label={tr("Switch weapon")} onClick={() => s.select(s.active ? 0 : 1)}>
        <Icon name="swap" />
      </button>
      <button className="ns-load" aria-label={tr("Reload")} onClick={() => s.load()}>
        <Icon name="reload" />
      </button>
      <button
        className="ns-grenade"
        aria-label={tr("Throw grenade")}
        disabled={!s.grenades}
        onClick={() => s.toss()}
      >
        <Icon name="grenade" />
        <strong>{s.grenades}</strong>
      </button>
    </div>
  );
}

function Display({ s, mobile }: { s: Nightshift; mobile: boolean }) {
  const clock = Math.max(0, Math.ceil(roundSeconds - s.elapsed));
  const action =
    s.reload > 0
      ? tr("Reloading")
      : s.swap > 0
        ? ""
        : s.active && s.cooldown > 0.2
          ? tr("Cycling bolt")
          : s.capture
            ? tr("Connecting")
            : s.mag[s.active] === 0
              ? tr("Empty")
              : "";
  const percent =
    s.reload > 0
      ? 1 - s.reload / s.weapon.reload
      : s.active && s.cooldown > 0.2
        ? 1 - s.cooldown / s.weapon.cooldown
        : s.capture / 3;
  return (
    <>
      {s.zoom ? (
        <div className="ns-optic">
          <i />
          <b />
        </div>
      ) : (
        <div className="ns-reticle" style={{ transform: `scale(${1 + s.kick * 0.62 + s.moving * 0.21})` }} />
      )}
      {s.hurt > 0 && (
        <div className="ns-hurt" style={{ opacity: s.hurt / 0.35 }}>
          <i style={{ transform: `rotate(${s.hurtYaw - s.yaw}rad)` }} />
        </div>
      )}
      {s.hit > 0 && <div className="ns-marker" style={{ color: s.headshot ? "#ff8443" : "white" }} />}
      <Radar s={s} />
      <div className="ns-clock">
        <b>{seconds(clock)}</b>
        {!s.online && (
          <span>
            {s.kills} / {s.bots.length} {tr("DOWN")}
          </span>
        )}
      </div>
      {s.online && <Objective game={s.online} />}
      <div className="ns-target">
        {s.online ? (s.online.attacking ? tr("Capture") : tr("Defend")) : tr("◆ UPLINK")}　
        {Math.round(dist(s.p, relay))} {tr("m")}
      </div>
      {s.kitten.mark > 1.18 && s.kitten.target?.health ? (
        <div className="ns-covered">{tr("Orbit Kitten / Cover fire")}</div>
      ) : null}
      {action && (
        <div className="ns-progress">
          {action}
          <span style={{ width: percent * 100 + "%" }} />
        </div>
      )}
      {!!s.killTime && <div className="ns-kill">{s.lastKill}　/　+1</div>}
      <div className="ns-hp" data-low={s.health < 32}>
        <strong>+</strong> {s.health}
        <span>
          <i style={{ width: s.health + "%" }} />
        </span>
      </div>
      <div className="ns-ammo">
        <div>
          <b>{s.weapon.name}</b>
          <small>{s.weapon.type}</small>
        </div>
        <strong>{s.mag[s.active]}</strong> / {s.reserve[s.active]}
      </div>
      {!mobile && (
        <div className="ns-loadout">
          {gear.map((g, i) => (
            <span key={g.name} data-selected={i === s.active}>
              <kbd>{i + 1}</kbd> {g.name}
            </span>
          ))}
          <span>
            <kbd>{tr("G")}</kbd> {tr("Frag ×")} {s.grenades}
          </span>
        </div>
      )}
      {mobile && !!s.health && <Touch s={s} />}
      <button className="ns-pause" aria-label={tr("Pause")} onClick={() => s.pause()}>
        <Icon name="pause" />
      </button>
    </>
  );
}

export default function NightHud({
  session: s,
  hash,
  nickname,
  enabled,
  leave,
}: {
  session: Nightshift;
  hash: string;
  nickname: string;
  enabled: boolean;
  leave: () => void;
}) {
  useSyncExternalStore(s.subscribe, s.snapshot);
  const mobile = useIsMobileUi();
  const { area, start, sound } = useInput(s, mobile, enabled);
  const available = import.meta.env.MODE !== "guest";
  const game = useMemo(() => new Squads(s, getSocketUrl()), [s]);
  const [lobby, show] = useState(available && !!nightInvite(hash));
  const initialName = useRef(nickname);
  useEffect(() => {
    const invite = nightInvite(hash);
    if (available && invite) game.link.open("join", initialName.current, invite);
    return game.close;
  }, [available, game, hash]);
  const live = s.mode === "live",
    brief = s.mode === "briefing",
    paused = s.mode === "paused",
    won = s.mode === "won";
  const menu = lobby && (!live || game.link.status !== "online" || !game.frame);
  return (
    <section
      className="ns"
      ref={area}
      aria-label={tr("Nightshift")}
      data-live={live}
      data-showcase={brief || won}
      data-mobile={mobile}
      onContextMenu={(e) => e.preventDefault()}
    >
      {menu ? (
        <Lobby
          game={game}
          nickname={nickname}
          hash={hash}
          back={() => {
            game.close();
            show(false);
          }}
          start={start}
          sound={sound}
          paused={paused}
        />
      ) : live ? (
        <Display s={s} mobile={mobile} />
      ) : (
        <>
          <div className="ns-nav">
            <button onClick={leave} aria-label={tr("Back to Portal Hall")}>
              <Icon name="back" /> {tr("Portal Hall")}
            </button>
            <button
              onClick={() => {
                s.sound = !s.sound;
                sound();
                s.update();
              }}
              aria-label={s.sound ? tr("Mute sound") : tr("Enable sound")}
            >
              <Icon name={s.sound ? "sound" : "mute"} />
            </button>
          </div>
          {(brief || won) && (
            <button
              className="ns-kitten"
              aria-label={tr("Make Orbit Kitten jump")}
              onClick={() => {
                s.greetings++;
                s.update();
              }}
            >
              <span key={s.greetings} data-hop={s.greetings > 0 || won}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <ellipse cx="4" cy="10" rx="2.3" ry="3.1" />
                  <ellipse cx="9.2" cy="5.9" rx="2.35" ry="3.4" />
                  <ellipse cx="14.8" cy="5.9" rx="2.35" ry="3.4" />
                  <ellipse cx="20" cy="10" rx="2.3" ry="3.1" />
                  <path d="M12 10C8 10 3 17 6 20c2 2 4 0 6 0s4 2 6 0c3-3-2-10-6-10Z" />
                </svg>
                {tr("Orbit Kitten")}
              </span>
            </button>
          )}
          <div className="ns-brief">
            <div className="ns-kicker">
              <i /> {tr("PIER 09 / SOLO + ALLY")}
            </div>
            <h1>
              {brief
                ? tr("Nightshift")
                : paused
                  ? tr("Paused")
                  : won
                    ? tr("Secured")
                    : !s.health
                      ? tr("Eliminated")
                      : tr("Time up")}
            </h1>
            <p>
              {brief || paused
                ? tr("Clear five guards or hold the uplink for 3 seconds. Find the amber ring on your radar.")
                : won
                  ? s.wonByLink
                    ? tr("Uplink secured. The terminal is yours.")
                    : tr("All guards down. Terminal secured.")
                  : tr("Regroup and try a different route through the yard.")}
            </p>
            {brief ? (
              <div className="ns-meta">
                {gear.map((g) => (
                  <span key={g.name}>{g.name}</span>
                ))}
                <span>
                  {s.grenades} {tr("× FRAG")}
                </span>
              </div>
            ) : (
              <div className="ns-meta">
                <span>
                  {s.kills} / {s.bots.length} {tr("DOWN")}
                </span>
                <span>
                  {Math.round((s.hits / Math.max(1, s.shots)) * 100)}
                  {tr("% HITS")}
                </span>
                <span>{seconds(Math.floor(s.elapsed))}</span>
              </div>
            )}
            <div className="ns-deploy-row">
              <button className="ns-deploy" onClick={start} disabled={!enabled}>
                {brief ? tr("Deploy") : paused ? tr("Resume") : tr("Deploy again")}
                <b aria-hidden="true">↗</b>
              </button>
              {available && !paused && (
                <button
                  className="ns-squads"
                  disabled={!enabled}
                  aria-label={tr("Play 2v2")}
                  onClick={() => {
                    sound();
                    show(true);
                  }}
                >
                  <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <circle cx="10" cy="8" r="4" />
                    <path d="M2 21v-2a8 6 0 0 1 16 0v2M17 5a4 4 0 0 1 0 7m3 2q6 1 6 7" />
                  </svg>{" "}
                  2 × 2
                </button>
              )}
            </div>
          </div>
          <div className="ns-guide">
            {mobile ? (
              tr("Left stick to move / Swipe to look / Hold fire")
            ) : (
              <>
                {[
                  tr("WASD Move"),
                  "Shift Sprint",
                  tr("Space Jump"),
                  tr("LMB Fire"),
                  tr("RMB Aim"),
                  tr("1/2 Switch"),
                  tr("R Reload"),
                  tr("G Frag"),
                  tr("Esc Pause"),
                ].map((t) => {
                  const [key, label] = t.split(" ");
                  return (
                    <span key={key}>
                      <kbd>{key}</kbd> {label}
                    </span>
                  );
                })}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
