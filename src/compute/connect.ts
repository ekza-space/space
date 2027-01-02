export const model = "gemma4:26b-a4b-it-q4_K_M";
export const cli = "node ekza-compute.mjs";

// This only chooses the initial instructions. The same file runs on every supported OS.
export function prefersPowerShell(userAgent: string) {
  return /\bWindows NT\b/i.test(userAgent);
}

export type Device = {
  id: string;
  name: string;
  state: "pending" | "paired" | "review" | "active" | "paused" | "revoked";
  approved: boolean;
  testMs: number | null;
  expiresAt: number;
  online: boolean;
  lastSeen: number | null;
  gpuPercent: number | null;
  replies: number;
  digest: string;
};
export type Score = { total: number; today: number };

// Only the authenticated account response has a permanent balance. The device
// list is bounded and may no longer include unlinked computers.
export function accountScore(raw: unknown): Score | null {
  if (!raw || typeof raw !== "object" || !("total" in raw) || !("today" in raw)) return null;
  const { total, today } = raw;
  if (
    typeof total !== "number" ||
    typeof today !== "number" ||
    !Number.isSafeInteger(total) ||
    !Number.isSafeInteger(today) ||
    today < 0 ||
    total < today
  )
    return null;
  return { total, today };
}

export type Control = "pause" | "resume" | "revoke";

export function pairingCode(text: string) {
  const clean = text.replace(/[\s-]/g, "");
  return /^[a-fA-F0-9]{12}$/.test(clean) ? clean.toUpperCase() : "";
}

export function claimRequest(code: string, preview: Device, consent: boolean, now: number) {
  const token = pairingCode(code);
  if (
    !token ||
    !consent ||
    preview.state !== "pending" ||
    !(preview.expiresAt > now) ||
    !preview.id ||
    !preview.digest
  )
    return null;
  return { action: "claim", id: preview.id, code: token, allowGuide: true };
}

// Connectivity, review and permission are independent. In particular a
// connected worker waiting for review must never look like a live provider.
export function phase(device: Device, now: number) {
  if (device.state === "revoked") return "revoked";
  if (device.expiresAt <= now) return "expired";
  if (device.state === "pending") return "pending";
  if (device.state === "paused") return "paused";
  if (device.testMs === null) return "test";
  if (!device.approved || device.state === "review") return "review";
  if (device.state !== "active" || !device.online) return "offline";
  return "online";
}

export function upsert(devices: Device[], next: Device) {
  if (next.state === "revoked") return devices.filter((d) => d.id !== next.id);
  if (!devices.some((d) => d.id === next.id)) return [next, ...devices];
  return devices.map((d) => (d.id === next.id ? next : d));
}
