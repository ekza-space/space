import { VISITOR_KEY_RE } from "./constants";

const DEFAULT_ENDPOINT = "/api/analytics/track";

/**
 * POST page view to Vercel serverless handler (same DB row shape as landing-v2 Server Action).
 */
export async function trackPageView(
  domain: string,
  path: string,
  visitorKey: string,
  endpoint: string = DEFAULT_ENDPOINT
): Promise<void> {
  if (!visitorKey || !VISITOR_KEY_RE.test(visitorKey)) {
    if (import.meta.env.DEV) {
      console.warn("[analytics] invalid visitor key, skip");
    }
    return;
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain, path, visitorKey }),
    });

    if (!res.ok && import.meta.env.DEV) {
      console.warn("[analytics] track request failed", res.status, await res.text());
    }
  } catch (e) {
    if (import.meta.env.DEV) {
      console.warn("[analytics] track request error (expected offline without /api)", e);
    }
  }
}
