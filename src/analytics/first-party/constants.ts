/**
 * Must stay identical to landing-v2 `packages/analytics` when copying between repos.
 * @see SYNC.md in this folder
 */
export const ANALYTICS_VISITOR_STORAGE_KEY = "repo_analytics_vid";

/** Mixed into SHA-256 input (not secret); same string as @repo/analytics track.ts */
export const VISITOR_HASH_PREFIX = "repo_analytics_visitor_v2|";

/** Same as landing `VISITOR_KEY_RE` */
export const VISITOR_KEY_RE = /^[\w.-]{8,256}$/;
