/**
 * Vercel Node handler — logic aligned with landing-v2
 * `packages/analytics/src/track.ts` (`trackEvent` Server Action).
 *
 * Route: POST /api/analytics/track
 *
 * Types: avoid `@vercel/node` devDependency (engine conflicts on some Node versions);
 * Vercel still runs this as a Node function.
 */
// @ts-nocheck
import { createHash } from "crypto";
import { createClient } from "@supabase/supabase-js";

const VISITOR_KEY_RE = /^[\w.-]{8,256}$/;

const VISITOR_HASH_PREFIX = "repo_analytics_visitor_v2|";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      console.warn("[Analytics] Supabase not configured, skipping event tracking");
      res.status(204).end();
      return;
    }

    const raw =
      typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const domain = typeof raw.domain === "string" ? raw.domain : "";
    const path = typeof raw.path === "string" ? raw.path : "";
    const visitorKey = typeof raw.visitorKey === "string" ? raw.visitorKey : "";

    if (!domain || !path || !visitorKey || !VISITOR_KEY_RE.test(visitorKey)) {
      res.status(400).json({ error: "Invalid payload" });
      return;
    }

    const countryRaw = req.headers["x-vercel-ip-country"] || null;
    const cityRaw = req.headers["x-vercel-ip-city"] || null;
    const continentRaw = req.headers["x-vercel-ip-continent"] || null;
    const userAgent = (req.headers["user-agent"] as string) || null;

    const country = countryRaw
      ? decodeURIComponent(String(countryRaw))
      : null;
    const city = cityRaw ? decodeURIComponent(String(cityRaw)) : null;
    const continent = continentRaw
      ? decodeURIComponent(String(continentRaw))
      : null;

    const visitorHash = createHash("sha256")
      .update(`${VISITOR_HASH_PREFIX}${visitorKey}`, "utf8")
      .digest("hex");

    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const { error } = await supabase.from("analytics_events").insert({
      domain,
      path,
      visitor_hash: visitorHash,
      user_agent: userAgent,
      continent,
      country,
      city,
    });

    if (error) {
      console.error("[Analytics] Failed to track event:", error.message);
      res.status(500).json({ error: "Insert failed" });
      return;
    }

    res.status(204).end();
  } catch (error) {
    console.error("[Analytics] Unexpected error in track handler:", error);
    res.status(500).json({ error: "Internal error" });
  }
}
