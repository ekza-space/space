import { ANALYTICS_VISITOR_STORAGE_KEY } from "./constants";

export function getOrCreateVisitorKey(): string {
  if (typeof window === "undefined") return "";
  try {
    let k = localStorage.getItem(ANALYTICS_VISITOR_STORAGE_KEY);
    if (!k || k.length < 16) {
      k =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `v_${Date.now()}_${Math.random().toString(36).slice(2, 18)}`;
      localStorage.setItem(ANALYTICS_VISITOR_STORAGE_KEY, k);
    }
    return k;
  } catch {
    return `ephemeral_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  }
}
