import { ArenaLink } from "../multiplayer/link";
import { parseInvite } from "../multiplayer/invite";

// The public SDK transports a message. The host chooses the game, directory,
// program and socket, and keeps reconnection tickets outside the iframe.
function record(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && !!input && !Array.isArray(input);
}

export function arenaIntent(input: unknown) {
  if (!record(input)) return;
  const { seq, yaw, pitch, weapon, aim, sprint, walk, strafe, fire, jump, toss, load } = input;
  if (!Number.isSafeInteger(seq) || Number(seq) < 1 || (weapon !== 0 && weapon !== 1) ||
      ![yaw, pitch, walk, strafe].every(Number.isFinite) || Math.abs(Number(walk)) > 1 ||
      Math.abs(Number(strafe)) > 1 || Math.abs(Number(yaw)) > 7 || Math.abs(Number(pitch)) > 2 ||
      ![aim, sprint, fire, jump, toss, load].every(value => typeof value === "boolean")) return;
  return { seq, yaw, pitch, weapon, aim, sprint, walk, strafe, fire, jump, toss, load };
}

export function arenaSession(directory: string, send: (value: object) => void) {
  const link: ArenaLink<unknown> = new ArenaLink({
    directory,
    game: "nightshift",
    program: "nightshift-v1",
    notify: () => send({
      type: "arena:status", status: link.status, error: link.error,
      slot: link.slot, invite: link.invite, room: link.room,
    }),
    onRoom: () => {}, // The link notifies after it accepts a room revision.
    onFrame: state => send({ type: "arena:frame", state }),
    onDrop: () => send({ type: "arena:drop" }),
  });
  return {
    close: () => link.close(),
    receive(data: unknown) {
      if (!record(data)) return;
      if (data.type === "arena:close") return link.close();
      if (data.type === "arena:open") {
        const { mode, name, invite } = data;
        if ((mode !== "private" && mode !== "quick" && mode !== "join") ||
            typeof name !== "string" || name.length > 96) return;
        const target = mode === "join" && typeof invite === "string" ? parseInvite(invite) : null;
        if (mode === "join" && !target) return;
        link.open(mode, name, target ?? undefined);
      } else if (data.type === "arena:control") {
        const { kind } = data;
        if (kind === "ready" || kind === "switch" || kind === "again") link.control(kind);
      } else if (data.type === "arena:input") {
        const intent = arenaIntent(data.intent);
        if (intent) link.input(intent);
      }
    },
  };
}
