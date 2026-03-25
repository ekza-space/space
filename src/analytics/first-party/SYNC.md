# First-party analytics (mirror of landing-v2)

Keep this pack in sync with **`wotori/landing-v2/packages/analytics`** when changing hashing, storage keys, or DB columns.

| landing-v2 | ekza `core` |
|------------|-------------|
| `packages/analytics/src/track.ts` (`trackEvent` Server Action) | `api/analytics/track.ts` (Vercel Node handler — same Supabase insert + `VISITOR_HASH_PREFIX` + geo headers) |
| `packages/analytics/src/analytics-tracker.tsx` | `AnalyticsTracker.tsx` + `visitor-id.ts` + `track-page-view.ts` |
| `packages/analytics/src/track.ts` constants | `constants.ts` |

**Supabase:** use the same `analytics_events` migration as `landing-v2/apps/ekza/supabase/migrations/002_create_analytics_events.sql` (copy in `core/supabase/migrations/`).

**Vercel env:** `SUPABASE_URL`, `SUPABASE_ANON_KEY` (same as landing).

**Vercel Web Analytics:** `@vercel/analytics/react` in `App.tsx` (parallel to landing’s `<Analytics />`).

When editing, update **both** repos or paste the changed blocks listed above.
