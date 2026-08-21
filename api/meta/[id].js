// Metaplex-compatible metadata + share art for Ekza Spaces.
//   GET /api/meta/collection.json | <n>.json  → JSON metadata
//   GET /api/meta/collection.svg  | <n>.svg   → deterministic SVG art
// Pure function of the id — no RPC, no DB. CommonJS for maximum Vercel-Node
// compatibility (the earlier TS/ESM function failed at invocation).

const SITE = process.env.SPACES_SITE_URL || "https://space.ekza.io";
const SYMBOL = "SPACE";
const ROYALTY_BPS = Number(process.env.SPACES_ROYALTY_BPS || 500);

const PALETTES = [
  ["#0ea5e9", "#a78bfa", "#020617"],
  ["#22d3ee", "#f472b6", "#0f172a"],
  ["#34d399", "#fbbf24", "#052e16"],
  ["#f97316", "#7c3aed", "#1c1917"],
  ["#e879f9", "#2dd4bf", "#1e1b4b"],
  ["#60a5fa", "#f43f5e", "#0c0a09"],
];

function hashId(n) {
  let h = (2166136261 ^ n) >>> 0;
  h = Math.imul(h, 16777619) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995) >>> 0;
  return h >>> 0;
}

function traits(id) {
  const h = hashId(id);
  return {
    palette: PALETTES[h % PALETTES.length],
    rings: 2 + ((h >> 4) % 4),
    orbit: ["Inner", "Middle", "Outer"][Math.min(2, Math.floor((id - 1) / 1024))],
    sector: ["North", "East", "South", "West"][(h >> 8) % 4],
    seed: h,
  };
}

function svg(id) {
  const t = traits(id);
  const a = t.palette[0], b = t.palette[1], bg = t.palette[2];
  let circles = "";
  for (let i = 0; i < t.rings; i++) {
    const r = 70 + i * 38;
    const dash = 20 + ((t.seed >> (i * 3)) % 90);
    const rot = (t.seed >> (i * 5)) % 360;
    circles +=
      '<circle cx="256" cy="256" r="' + r + '" fill="none" stroke="' +
      (i % 2 ? a : b) + '" stroke-width="' + (6 - i) + '" stroke-dasharray="' +
      dash + " " + dash / 2 + '" transform="rotate(' + rot + ' 256 256)" opacity="0.9"/>';
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">' +
    '<defs><radialGradient id="g" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="' +
    a + '" stop-opacity="0.35"/><stop offset="1" stop-color="' + bg + '"/></radialGradient></defs>' +
    '<rect width="512" height="512" fill="url(#g)"/>' + circles +
    '<circle cx="256" cy="256" r="34" fill="' + a + '"/>' +
    '<text x="256" y="468" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="28" fill="#e2e8f0" letter-spacing="4">SPACE #' +
    id + "</text></svg>"
  );
}

function spaceJson(id) {
  const t = traits(id);
  return {
    name: "Ekza Space #" + id,
    symbol: SYMBOL,
    description:
      "Space #" + id + " in the Ekza multiverse — a numbered 3D world on Solana. " +
      "The holder of this NFT controls its layout, editors and visibility at " + SITE + "/space/" + id + ".",
    image: SITE + "/api/meta/" + id + ".svg",
    external_url: SITE + "/space/" + id,
    seller_fee_basis_points: ROYALTY_BPS,
    attributes: [
      { trait_type: "Space ID", value: id, display_type: "number" },
      { trait_type: "Orbit", value: t.orbit },
      { trait_type: "Sector", value: t.sector },
      { trait_type: "Rings", value: t.rings, display_type: "number" },
    ],
    properties: { category: "image", files: [{ uri: SITE + "/api/meta/" + id + ".svg", type: "image/svg+xml" }] },
  };
}

function collectionJson() {
  return {
    name: "Ekza Spaces",
    symbol: SYMBOL,
    description:
      "Numbered 3D spaces of the Ekza multiverse. Each NFT is a world its holder can build, open to visitors and share.",
    image: SITE + "/api/meta/collection.svg",
    external_url: SITE + "/mint",
    seller_fee_basis_points: ROYALTY_BPS,
    properties: { category: "image", files: [{ uri: SITE + "/api/meta/collection.svg", type: "image/svg+xml" }] },
  };
}

module.exports = function handler(req, res) {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.status(405).json({ error: "Method not allowed" });
      return;
    }
    const raw = String((req.query && req.query.id) || "");
    const match = raw.match(/^(collection|[1-9]\d{0,6})\.(json|svg)$/);
    if (!match) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    const key = match[1];
    const ext = match[2];
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800");
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (ext === "svg") {
      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.status(200).send(key === "collection" ? svg(0) : svg(Number(key)));
      return;
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.status(200).send(JSON.stringify(key === "collection" ? collectionJson() : spaceJson(Number(key)), null, 2));
  } catch (err) {
    res.status(500).json({ error: "meta failed", detail: String((err && err.message) || err) });
  }
};
