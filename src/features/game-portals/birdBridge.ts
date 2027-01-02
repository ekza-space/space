import { hasBirdWorkshop, type BirdEntry } from "./birdJournal";

type Send = (payload: object) => void;
type Stream = (send: Send, signal: AbortSignal) => Promise<void>;

// Only a single event can start the host's curated stream. The frame gets
// no network capability and cannot specify a source, filter or asset URL.
export function birdBridge(entry: BirdEntry, kids: boolean, stream: Stream) {
  if (kids || !hasBirdWorkshop(entry)) return undefined;
  return (send: Send) => {
    const controller = new AbortController();
    const { signal } = controller;
    let requested = false;
    return {
      receive(payload: unknown) {
        if (requested || signal.aborted || !payload || typeof payload !== "object" || Array.isArray(payload) ||
            !("type" in payload) || payload.type !== "birdverse:trails" || Object.keys(payload).length !== 1) return;
        requested = true;
        void stream(message => {
          if (!signal.aborted) send(message);
        }, signal).catch(() => {
          // Unavailable community assets leave the built-in expedition intact.
        });
      },
      close: () => controller.abort(),
    };
  };
}
