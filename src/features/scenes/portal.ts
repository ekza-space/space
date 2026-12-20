/** A portal is supplied by the room author. Always display the parsed host. */
export function resolveLinkUrl(value: string): URL | null {
  const text = value.trim();
  if (!text || text.length > 512 || /[\s\\\u0000-\u001f\u007f]/u.test(text)) return null;
  const hasScheme = /^[a-z][a-z0-9+.\-]*:/i.test(text);
  try {
    const url = new URL(hasScheme ? text : `https://${text}`);
    if (url.username || url.password) return null;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol === "https:" || (local && url.protocol === "http:")) return url;
  } catch {
    return null;
  }
  return null;
}
