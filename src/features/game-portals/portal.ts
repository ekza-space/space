/** Only reviewed games are listed here. Neither room programs nor invitation
 * links can select a frame URL, a return URL or a message recipient. */
export const omoba = {
  id: "omoba",
  title: "OMOBA",
  entry: "/games/omoba/index.html?portal=ekza",
  stage: "/games/omoba/assets/hud/stage.jpg",
  credits: "/games/omoba/assets/LICENSE.txt",
  subtitle: "5v5 · Bot practice",
  standalone: "https://app.omoba.io/play",
  returnGate: "Omoba",
} as const;

export type PortalGame = {
  id: string;
  entry: string;
  title: string;
  stage: string;
  credits: string;
  subtitle: string;
  standalone: string;
};

export function portalEvent(value: unknown) {
  if (!value || typeof value !== "object" || !("type" in value)) return;
  if (value.type === "exit" || value.type === "error") return { type: value.type };
  if (value.type === "ready" && "avatar" in value && typeof value.avatar === "boolean")
    return { type: "ready" as const, avatar: value.avatar };
}

// One channel per visit. A window message, including one from another
// same-origin iframe, cannot signal success or navigate Space.
export function connectGame(
  game: PortalGame,
  target: Window,
  avatar: ArrayBuffer | null,
  receive: (event: NonNullable<ReturnType<typeof portalEvent>>) => void
) {
  const { port1, port2 } = new MessageChannel();
  const origin = new URL(game.entry, location.href).origin;
  port1.onmessage = ({ data }) => {
    const event = portalEvent(data);
    if (event) receive(event);
  };
  target.postMessage(
    { type: "ekza.game.start", game: game.id, version: 1, avatar },
    origin,
    avatar ? [port2, avatar] : [port2]
  );
  return () => port1.close();
}
