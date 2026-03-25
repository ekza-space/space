import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { getOrCreateVisitorKey } from "./visitor-id";
import { trackPageView } from "./track-page-view";

/**
 * Mirrors landing-v2 `packages/analytics` AnalyticsTracker (Next usePathname → react-router).
 */
export function FirstPartyAnalyticsTracker() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (typeof window === "undefined") return;

    const domain = window.location.hostname;
    const path = pathname || "/";
    const visitorKey = getOrCreateVisitorKey();
    if (!visitorKey) return;

    trackPageView(domain, path, visitorKey).catch((error) => {
      console.error("[analytics] track page view failed", error);
    });
  }, [pathname]);

  return null;
}
