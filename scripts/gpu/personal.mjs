// Direct Tailscale listener. Derive peer identity from the accepted socket,
// never from request headers. No Serve, Funnel or machine-wide settings.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { isIPv4 } from "node:net";

const run = promisify(execFile);
async function tailscale(command, ...args) {
  const { stdout } = await run("tailscale", [command, "--json", ...args], {
    timeout: 4000,
    maxBuffer: 8 * 1024 * 1024,
  });
  return JSON.parse(stdout);
}

export async function personalAddress() {
  const state = await tailscale("status");
  const self = state.Self;
  const ip = self?.TailscaleIPs?.find(isIPv4);
  const dns = self?.DNSName?.replace(/\.$/, "");
  if (
    state.BackendState !== "Running" ||
    !self?.Online ||
    self.Tags?.length ||
    !Number.isSafeInteger(self.UserID) ||
    !self.UserID ||
    !ip ||
    !state.CurrentTailnet?.MagicDNSEnabled ||
    !/^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/i.test(dns)
  )
    throw Error("A personal Tailscale node with MagicDNS is required.");
  return { ip, owner: self.UserID, host: dns + ":8787" };
}

export function personalAccess(
  { ip, owner, host },
  { now = Date.now, lookup = (address) => tailscale("whois", address) } = {},
) {
  const sockets = new WeakMap();
  const sessions = new Map();
  let pin,
    expires = 0,
    attempts = 0,
    inflight = 0;
  async function identify(socket) {
    if (inflight >= 16 || !isIPv4(socket.remoteAddress) || socket.localAddress !== ip) return;
    inflight++;
    try {
      const { Node: node, UserProfile: user } = await lookup(socket.remoteAddress + ":" + socket.remotePort);
      if (
        // Peer records normally omit the machine flag present on Self.
        node?.StableID &&
        node.MachineAuthorized !== false &&
        !node.Tags?.length &&
        node.User === owner &&
        user?.ID === owner &&
        node.Addresses?.includes(socket.remoteAddress + "/32")
      )
        return node.StableID;
    } catch {
      /* Deny if the local daemon cannot identify this connection. */
    } finally {
      inflight--;
    }
  }
  const peers = new WeakMap();
  const origin = "http://" + host;
  const access = {
    origin,
    restricted: true,
    async accepts(req) {
      if (
        req.headers.host !== host ||
        req.headers.forwarded !== undefined ||
        Object.keys(req.headers).some((key) => key.startsWith("x-forwarded-") || key.startsWith("tailscale-"))
      )
        return false;
      const socket = req.socket;
      if (!sockets.has(socket)) sockets.set(socket, identify(socket));
      const peer = await sockets.get(socket);
      if (!peer) return false;
      peers.set(req, peer);
      return true;
    },
    pair(value, req) {
      const peer = peers.get(req);
      if (!peer || !pin || now() >= expires) return { status: 403 };
      if (attempts >= 5) return { status: 429 };
      attempts++;
      if (
        typeof value !== "string" ||
        !/^\d{12}$/.test(value) ||
        !timingSafeEqual(Buffer.from(value), Buffer.from(pin))
      )
        return { status: 403 };
      pin = undefined;
      const token = randomBytes(32).toString("hex");
      sessions.set(peer, { token, expires: now() + 12 * 3600_000 });
      return { status: 200, token };
    },
    authenticated(req) {
      const session = sessions.get(peers.get(req));
      return !!session && now() < session.expires && req.headers["x-session"] === session.token;
    },
  };
  // Only the local control socket receives this function.
  function issue() {
    pin = String(randomInt(1_000_000_000_000)).padStart(12, "0");
    expires = now() + 300_000;
    attempts = 0;
    return pin;
  }
  return { access, issue };
}
