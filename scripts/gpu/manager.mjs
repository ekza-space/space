import { createServer } from "node:net";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { withSlot, slotDirectory } from "./slot.mjs";
import { control, localSocket, workloads } from "./capacity.mjs";

// A single POSIX user and one capacity group. The local scheduler never
// authenticates a remote user or deserializes a job.
export async function manage({ directory = slotDirectory(), signal, ready, allow = [] } = {}) {
  if (process.platform === "win32") throw Error("Shared GPU mode requires macOS or Linux.");
  if (allow.some((item) => !workloads.includes(item))) throw Error("Unknown GPU workload.");
  const enabled = new Set(["owner", ...allow]);
  return withSlot(directory, async (uncertain) => {
    let active,
      paused = false,
      blocked = false,
      stopping = false;
    const queue = [];
    const peers = new Set();
    const counts = Object.fromEntries(workloads.map((name) => [name, { runs: 0, busyMs: 0 }]));
    const allowed = (kind) => !stopping && !blocked && enabled.has(kind) && (!paused || kind === "owner");
    const status = () => ({
      capacity: 1,
      active: active?.kind ?? null,
      waiting: queue.length,
      paused,
      blocked,
      enabled: [...enabled],
      totals: counts,
    });
    function deny(peer) {
      peer.state = "closed";
      peer.socket.end("busy\n");
    }
    function dispatch() {
      for (let i = queue.length - 1; i >= 0; i--) if (!allowed(queue[i].kind)) deny(queue.splice(i, 1)[0]);
      if (active || !queue.length) return;
      const owner = queue.findIndex((peer) => peer.kind === "owner");
      active = queue.splice(Math.max(0, owner), 1)[0];
      active.state = "offered";
      active.socket.setTimeout(3000);
      active.socket.write("ready\n");
    }
    function finish(peer, unknown, used = false) {
      if (active !== peer) return;
      if (unknown) {
        uncertain();
        blocked = true;
      }
      if (peer.state === "running") {
        counts[peer.kind].busyMs += Math.max(0, Math.round(performance.now() - peer.start));
        if (used && !unknown) counts[peer.kind].runs++;
      }
      active = undefined;
      peer.state = "closed";
      dispatch();
    }
    function command(peer, line) {
      const { socket } = peer;
      if (peer.state === "new") {
        const toggle = /^(disable|enable) ([a-z]+)$/.exec(line);
        if (toggle && (toggle[2] === "owner" || !allow.includes(toggle[2]))) return deny(peer);
        if (toggle || ["status", "pause", "resume"].includes(line)) {
          if (toggle) {
            if (toggle[1] === "disable") enabled.delete(toggle[2]);
            else enabled.add(toggle[2]);
          } else if (line !== "status") paused = line === "pause";
          dispatch();
          peer.state = "closed";
          return socket.end(JSON.stringify(status()) + "\n");
        }
        const match = /^(wait|try) ([a-z]+)$/.exec(line);
        if (
          !match ||
          !allowed(match[2]) ||
          queue.length >= 64 ||
          (match[1] === "try" && (active || queue.length))
        )
          return deny(peer);
        peer.kind = match[2];
        peer.state = "queued";
        socket.setTimeout(32000);
        queue.push(peer);
        return dispatch();
      }
      if (active === peer && peer.state === "offered" && line === "begin") {
        if (!allowed(peer.kind)) {
          finish(peer, false);
          return deny(peer);
        }
        peer.state = "running";
        peer.start = performance.now();
        socket.setTimeout(0);
        return socket.write("go\n");
      }
      if (active === peer && peer.state === "running" && ["done", "unknown", "unused"].includes(line)) {
        finish(peer, line === "unknown", line === "done");
        return socket.end("ok\n");
      }
      socket.destroy();
    }
    const server = createServer((socket) => {
      const peer = { state: "new", socket };
      peers.add(peer);
      socket.setTimeout(3000, () => socket.destroy());
      socket.on("error", () => socket.destroy());
      socket.on("close", () => {
        peers.delete(peer);
        const i = queue.indexOf(peer);
        if (i !== -1) queue.splice(i, 1);
        finish(peer, peer.state === "running");
      });
      let text = "";
      socket.setEncoding("utf8");
      socket.on("data", (chunk) => {
        text += chunk;
        if (text.length > 64) return socket.destroy();
        if (!text.endsWith("\n")) return;
        const line = text.slice(0, -1);
        text = "";
        command(peer, line);
      });
    });
    server.maxConnections = 96;
    server.listen(localSocket(directory));
    await once(server, "listening");
    const stop = () => {
      stopping = true;
      server.close();
      for (const peer of peers) if (peer !== active || peer.state !== "running") peer.socket.destroy();
    };
    const closed = once(server, "close");
    signal?.addEventListener("abort", stop, { once: true });
    try {
      if (signal?.aborted) stop();
      else ready?.();
      await closed;
    } finally {
      signal?.removeEventListener("abort", stop);
      if (active?.state === "running") uncertain();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  const [action = "status", ...allow] = process.argv.slice(2);
  if (action === "start") {
    const stop = new AbortController();
    for (const event of ["SIGINT", "SIGTERM"]) process.once(event, () => stop.abort());
    await manage({ signal: stop.signal, allow, ready: () => console.log("Local GPU manager ready") });
  } else console.log(JSON.stringify(await control([action, ...allow].join(" ")), null, 2));
}
