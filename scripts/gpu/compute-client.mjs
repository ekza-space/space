export const website = "https://compute.ekza.io";

// Device credentials go only to this origin. There are deliberately no
// endpoint overrides, browser cookies, service credentials or redirects.
const origin = "https://wss.ekza.io/api/v1/compute/";
const states = ["pending", "paired", "review", "active", "paused", "revoked"];
export const deviceName = (name) =>
  typeof name === "string" && /^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,39}$/.test(name);
export const hex = (text) => typeof text === "string" && /^[0-9a-f]{64}$/.test(text);
const id = (text) => typeof text === "string" && /^[0-9a-f]{32}$/.test(text);
const milliseconds = (value) => Number.isInteger(value) && value >= 1 && value <= 300000;

export class ComputeError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function check(valid) {
  if (!valid) throw new ComputeError("Unexpected Compute response. No work was accepted.");
}

export function deviceClient(key, request = fetch, now = Date.now) {
  check(hex(key));
  async function send(path, body, signal) {
    const timeout = AbortSignal.timeout(body.action === "poll" ? 17000 : 6000);
    try {
      const response = await request(origin + path, {
        method: "POST",
        redirect: "error",
        credentials: "omit",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (!response.ok) {
        await response.body?.cancel();
        const message = [401, 403, 410].includes(response.status)
          ? "Device access denied or expired. Check your connection at " + website + "."
          : response.status === 409
            ? "Already linked or not ready. Run status to check the device."
            : "Compute unavailable. Try again later.";
        throw new ComputeError(message, response.status);
      }
      return await response.json();
    } catch (error) {
      // Neither transport errors, bodies nor model output belong in terminal errors.
      if (error instanceof ComputeError) throw error;
      throw new ComputeError("Cannot reach Compute. Check your network and try again.");
    }
  }

  return {
    async pair({ name, digest }) {
      check(deviceName(name) && hex(digest));
      const data = await send("device", { action: "pair", name, digest });
      const remaining = data?.expiresAt - Math.floor(now() / 1000);
      check(
        id(data?.id) &&
          typeof data.code === "string" &&
          /^[0-9A-F]{12}$/.test(data.code) &&
          Number.isSafeInteger(data.expiresAt) &&
          remaining > 0 &&
          remaining <= 600
      );
      return { code: data.code.match(/.{4}/g).join("-"), expiresAt: data.expiresAt };
    },
    async device(action, ms) {
      check(["status", "heartbeat", "pause", "resume", "revoke", "test"].includes(action));
      if (action === "test") check(milliseconds(ms));
      const data = await send("device", action === "test" ? { action, ms } : { action });
      const d = data?.device;
      check(
        id(d?.id) &&
          deviceName(d.name) &&
          states.includes(d.state) &&
          typeof d.approved === "boolean" &&
          (d.testMs === null || milliseconds(d.testMs)) &&
          Number.isSafeInteger(d.expiresAt)
      );
      return d;
    },
    worker(body, signal) {
      check(["poll", "result", "gpuLoad"].includes(body.action));
      return send("worker", body, signal);
    },
  };
}
