// Shareable link-preview page for a space.
//
//   GET /s/<n>   (rewritten to /api/og/<n>)
//
// Crawlers (Twitter, Telegram, Discord, iMessage) don't run JS, so a Vite SPA
// serves the same OG tags for every route. This function returns per-space
// HTML with og:image (the generated space art) and og:title, then redirects a
// human browser to the interactive /space/<n>.
const SITE = process.env.SPACES_SITE_URL || "https://space.ekza.io";

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

module.exports = function handler(req, res) {
  try {
    const raw = String((req.query && req.query.id) || "");
    const m = raw.match(/^([1-9]\d{0,6})$/);
    if (!m) {
      res.status(404).setHeader("content-type", "text/plain");
      res.send("Not found");
      return;
    }
    const id = m[1];
    const title = "Ekza Space #" + id;
    const desc = "A numbered 3D space on Solana — its holder builds it, opens it and shares it. Step inside.";
    const image = SITE + "/api/meta/" + id + ".svg";
    const target = SITE + "/space/" + id;

    res.setHeader("content-type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
    res.status(200).send(
      "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"/>" +
      "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"/>" +
      "<title>" + esc(title) + "</title>" +
      "<meta name=\"description\" content=\"" + esc(desc) + "\"/>" +
      "<meta property=\"og:type\" content=\"website\"/>" +
      "<meta property=\"og:site_name\" content=\"Ekza Space\"/>" +
      "<meta property=\"og:title\" content=\"" + esc(title) + "\"/>" +
      "<meta property=\"og:description\" content=\"" + esc(desc) + "\"/>" +
      "<meta property=\"og:image\" content=\"" + esc(image) + "\"/>" +
      "<meta property=\"og:url\" content=\"" + esc(target) + "\"/>" +
      "<meta name=\"twitter:card\" content=\"summary_large_image\"/>" +
      "<meta name=\"twitter:title\" content=\"" + esc(title) + "\"/>" +
      "<meta name=\"twitter:description\" content=\"" + esc(desc) + "\"/>" +
      "<meta name=\"twitter:image\" content=\"" + esc(image) + "\"/>" +
      "<link rel=\"canonical\" href=\"" + esc(target) + "\"/>" +
      "<meta http-equiv=\"refresh\" content=\"0; url=" + esc(target) + "\"/>" +
      "<style>body{margin:0;background:#05060a;color:#e2e8f0;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center}a{color:#22d3ee}</style>" +
      "</head><body><div><img src=\"" + esc(image) + "\" width=\"256\" height=\"256\" alt=\"" + esc(title) + "\" style=\"border-radius:16px\"/>" +
      "<p><strong>" + esc(title) + "</strong></p>" +
      "<p><a href=\"" + esc(target) + "\">Enter the space →</a></p>" +
      "<script>location.replace(" + JSON.stringify(target) + ")</script>" +
      "</div></body></html>"
    );
  } catch (err) {
    res.status(500).setHeader("content-type", "text/plain");
    res.send("og failed: " + String((err && err.message) || err));
  }
};
