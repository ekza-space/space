// The local steward needs one interactive Hub approval. The Space session
// lives only on this short-lived connection; the worker gets a scoped grant.
import { io } from "socket.io-client";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

export async function authorize(relay, open, currentCode) {
  const root = io(relay, {
    transports: ["websocket"],
    reconnection: false,
    autoConnect: false,
    forceNew: true,
  });
  const request = async (data) => {
    const response = await root.timeout(14000).emitWithAck("ekza request", data);
    if (!response?.ok) throw Error("Hub request failed.");
    return response.data;
  };
  const education = root.io.socket("/education");
  try {
    const connected = once(root, "connect", { signal: AbortSignal.timeout(15000) });
    root.connect();
    await connected;
    const pending = await request({ op: "device" });
    const url = new URL(pending.verificationUrl);
    if (
      url.searchParams.get("code") !== pending.userCode ||
      url.pathname !== "/account" ||
      url.username ||
      url.password ||
      url.searchParams.get("view") !== "connect"
    )
      throw Error("Invalid Hub URL");
    await open(url);
    const expires = Math.min(Date.parse(pending.expiresAt), Date.now() + 600000);
    while (Date.now() < expires && root.connected) {
      await delay(Math.max(3000, pending.interval * 1000));
      const result = await request({ op: "poll", deviceCode: pending.deviceCode });
      if (result.status === "pending") continue;
      if (
        result.status !== "approved" ||
        result.projectId !== "ekza-space" ||
        result.scope !== "space-session" ||
        !result.accessToken
      )
        throw Error("Approval required.");
      await request({ op: "session", token: result.accessToken });
      const signal = AbortSignal.timeout(12000);
      const ready = once(education, "eduReady", { signal });
      education.connect();
      await ready;
      const code = await currentCode();
      if (!/^[a-f0-9]{16}$/.test(code)) throw Error("No worker waiting for approval.");
      const linked = Promise.race([
        once(education, "eduLinked", { signal }),
        once(education, "eduError", { signal }).then(() => [false]),
      ]);
      education.emit("education", { op: "link", topic: "agora", code, remember: true });
      if (!(await linked)[0]) throw Error("Worker not linked.");
      return;
    }
    throw Error("Approval expired.");
  } finally {
    education.disconnect();
    root.disconnect();
  }
}
