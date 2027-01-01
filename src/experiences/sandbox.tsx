import { tr } from "../i18n";
import { useCallback, useEffect, useRef, useState } from "react";

const PROTOCOL = "ekza.experience/v1";
const TIMEOUT_MS = 12_000;

type SessionBridge = { receive: (payload: unknown) => void; close: () => void };
type SandboxGameProps = {
  context?: object;
  pointerLock?: boolean;
  connectBridge?: (send: (payload: object) => void) => SessionBridge;
  onStatus?: (status: "ready" | "error") => void;
  html: string;
  saved: unknown;
  save: (data: unknown, activity?: unknown) => void;
  onExit: () => void;
};

function validSave(value: unknown): boolean {
  try {
    // postMessage also accepts cyclic and non-JSON objects. The host stores JSON.
    const json = JSON.stringify(value);
    return typeof json === "string" && json.length <= 65_536 &&
      new TextEncoder().encode(json).length <= 65_536;
  } catch {
    return false;
  }
}

// The parent host keeps its close button outside the document, even if it never boots.
export function SandboxGame(props: SandboxGameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const bridge = useRef<SessionBridge | null>(null);
  const port = useRef<MessagePort | null>(null);
  const pendingPaint = useRef(0);
  const started = useRef(false);
  const callbacks = useRef(props);
  callbacks.current = props;
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const disconnect = useCallback(() => {
    cancelAnimationFrame(pendingPaint.current);
    bridge.current?.close();
    bridge.current = null;
    port.current?.close();
    port.current = null;
  }, []);
  useEffect(() => disconnect, [disconnect]);

  useEffect(() => {
    if (status !== "loading") callbacks.current.onStatus?.(status);
  }, [status]);

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(() => {
      disconnect();
      setStatus("error");
    }, TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [status, disconnect]);

  function connect() {
    // Refuse subsequent navigation or reload within this session.
    if (started.current) {
      disconnect();
      setStatus("error");
      return;
    }
    const target = frame.current?.contentWindow;
    if (!target || status === "error") return;
    started.current = true;
    const channel = new MessageChannel();
    port.current = channel.port1;
    let phase: "connecting" | "presenting" | "playing" = "connecting";
    channel.port1.onmessage = ({ data }) => {
      if (data?.protocol !== PROTOCOL) return;
      if (data.type === "error") {
        disconnect();
        setStatus("error");
      } else if (phase === "connecting" && data.type === "ready") {
        phase = "presenting";
        // Give the browser a presented iframe surface. An opaque frame can
        // complete its handshake before its first pointer target is installed.
        pendingPaint.current = requestAnimationFrame(() => {
          pendingPaint.current = requestAnimationFrame(() => {
            frame.current?.focus({ preventScroll: true });
            phase = "playing";
            setStatus("ready");
            bridge.current = callbacks.current.connectBridge?.(payload => {
              if (port.current === channel.port1)
                channel.port1.postMessage({ protocol: PROTOCOL, type: "host", payload });
            }) ?? null;
            channel.port1.postMessage({
              protocol: PROTOCOL, type: "start", saved: callbacks.current.saved ?? null,
              context: callbacks.current.context,
            });
          });
        });
      } else if (phase === "playing" && data.type === "game") {
        bridge.current?.receive(data.payload);
      } else if (phase === "playing" && data.type === "exit") {
        callbacks.current.onExit();
      } else if (phase === "playing" && data.type === "save" && validSave(data.value)) {
        try {
          callbacks.current.save(data.value, data.activity);
        } catch {
          channel.port1.postMessage({ protocol: PROTOCOL, type: "save-error" });
        }
      }
    };
    // target has an opaque sandbox origin. Transfer a fresh, dedicated port;
    // subsequent messages never go through the global window message handler.
    target.postMessage({ protocol: PROTOCOL, type: "connect" }, "*", [channel.port2]);
  }

  return <section aria-label={tr("Игровое окно")} style={{ position: "absolute", inset: 0, background: "#080b0d", color: "white", pointerEvents: "auto" }}>
    {status !== "error" && <iframe
      ref={frame} srcDoc={props.html} onLoad={connect}
      allow="camera 'none'; microphone 'none'; geolocation 'none'"
      sandbox={props.pointerLock ? "allow-scripts allow-pointer-lock" : "allow-scripts"}
      referrerPolicy="no-referrer" title={tr("Игра пространства")}
      style={{ display: "block", width: "100%", height: "100%", border: 0 }}
    />}
    {!props.onStatus && status !== "ready" && <p role="status" style={{ position: "absolute", left: "1rem", top: "1rem" }}>
      {status === "loading" ? tr("Подключаем игру…") : tr("Игра не смогла запуститься.")}
    </p>}
  </section>;
}
