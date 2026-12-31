// Deliberately loopback-only for the trusted local pilot. The browser never holds these keys.
export const profile = "guide.gemma4.v1";
export const id = (value) =>
  typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value);
export const validDigest = (value) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
export const inRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function computeClient({ port, key, request = fetch }) {
  if (!inRange(port, 1, 65535) || !validDigest(key)) throw new Error("Invalid Compute configuration");
  const base = "http://127.0.0.1:" + port + "/v1/";
  return async (path, body, { signal, timeout = 2500, turn } = {}) => {
    const timer = AbortSignal.timeout(timeout);
    const response = await request(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: "Bearer " + key,
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(turn && { "Idempotency-Key": turn }),
      },
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timer]) : timer,
    });
    if (!response.ok) throw Object.assign(new Error("Compute unavailable"), { status: response.status });
    if (response.status === 204) return null;
    return response.json();
  };
}
