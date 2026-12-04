// Publish a space's room layout to IPFS and return its CID.
//
//   POST /api/publish  { spaceId, state, writerVersion?, prevUri? }
//     → { uri: "ipfs://<cid>", cid, gateway }
//
// Pins the room-state JSON to Pinata, then best-effort unpins the previous CID
// (prevUri) so updating a space does not accumulate dead pins. The client then
// writes `uri` into the space's on-chain `space_config_uri` (wallet-signed), so
// the canonical layout is decentralized + anchored on-chain, while the realtime
// server stays the live collaboration layer.
//
// Requires env PINATA_JWT. Abuse is bounded by strict schema validation + a
// hard size cap (the pinned blob must be a valid, small room state); a future
// version can add wallet-signature auth.
const PINATA_PIN_JSON = "https://api.pinata.cloud/pinning/pinJSONToIPFS";
const PINATA_UNPIN = "https://api.pinata.cloud/pinning/unpin/";
const MAX_OBJECTS = 200;
const MAX_BYTES = 262144; // 256 KB
const ALLOWED_KINDS = ["sphere", "cube", "torus", "cone", "link", "model", "experience"];

function isFiniteVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && isFinite(n) && Math.abs(n) <= 1e4);
}
function isHttp(u) {
  return typeof u === "string" && u.length <= 512 && (u.startsWith("https://") || u.startsWith("http://"));
}
function isModelUrl(u) {
  return typeof u === "string" && u.length <= 512 && (u.startsWith("https://") || u.startsWith("ipfs://"));
}

function isManifestUrl(value) {
  if (typeof value !== "string" || Buffer.byteLength(value, "utf8") > 512 ||
      !/^https?:\/\//.test(value) || /[\s\\\u0000-\u001f\u007f]/u.test(value)) return false;
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return !url.username && !url.password && !value.includes("#")
      && (url.protocol === "https:" || (url.protocol === "http:" && loopback));
  } catch {
    return false;
  }
}

// Same rules the realtime server enforces (validate::validate_room_state).
function validateState(s) {
  if (!s || typeof s !== "object") return "state missing";
  if (s.version !== 1 && s.version !== 2) return "bad version";
  if (typeof s.environmentId !== "string" || s.environmentId.length > 64) return "bad environmentId";
  if (!Array.isArray(s.objects)) return "objects not array";
  if (s.objects.length > MAX_OBJECTS) return "too many objects";
  const objectIds = new Set();
  for (let i = 0; i < s.objects.length; i++) {
    const o = s.objects[i];
    if (!o || typeof o.id !== "string" || !o.id || o.id.length > 64) return "obj " + i + ": bad id";
    if (!ALLOWED_KINDS.includes(o.kind)) return "obj " + i + ": bad kind";
    if (s.version === 2 && objectIds.has(o.id)) return "obj " + i + ": duplicate id";
    objectIds.add(o.id);
    if (o.kind === "experience") {
      if (s.version !== 2 || typeof o.releaseId !== "string" || !/^[0-9a-f]{64}$/.test(o.releaseId)) return "obj " + i + ": bad experience release";
      if (o.manifestUrl != null && !isManifestUrl(o.manifestUrl)) return "obj " + i + ": bad manifest URL";
    } else if (o.releaseId != null || o.manifestUrl != null) return "obj " + i + ": unexpected release";
    if (typeof o.label !== "string" || o.label.length > 64) return "obj " + i + ": bad label";
    if (typeof o.color !== "string" || o.color.length > 16) return "obj " + i + ": bad color";
    if (!isFiniteVec3(o.position) || !isFiniteVec3(o.rotation) || !isFiniteVec3(o.scale)) return "obj " + i + ": bad transform";
    if (o.linkUrl != null && o.linkUrl !== "" && !isHttp(o.linkUrl)) return "obj " + i + ": link must be http(s)";
    if (o.modelDataUrl != null && o.modelDataUrl !== "" && !isModelUrl(o.modelDataUrl)) return "obj " + i + ": model must be https/ipfs";
    if (o.modelFileName != null && String(o.modelFileName).length > 128) return "obj " + i + ": file name too long";
  }
  return null;
}

function cidFromUri(uri) {
  if (typeof uri !== "string") return "";
  return uri.replace(/^ipfs:\/\//, "").replace(/^\/+/, "").split("/")[0].trim();
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "POST") { res.status(405).json({ error: "POST only" }); return; }

  const jwt = process.env.PINATA_JWT;
  if (!jwt) { res.status(500).json({ error: "PINATA_JWT not configured" }); return; }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const spaceId = Number(body.spaceId);
    if (!Number.isInteger(spaceId) || spaceId < 1) { res.status(400).json({ error: "bad spaceId" }); return; }
    const state = body.state;
    const invalid = validateState(state);
    if (invalid) { res.status(400).json({ error: "invalid state: " + invalid }); return; }
    if (state.version === 2 && body.writerVersion !== 2) {
      res.status(409).json({ error: "Refresh Space to publish rooms with games." }); return;
    }

    const payload = { schema: `ekza.space.state.v${state.version}`, spaceId, state };
    const serialized = JSON.stringify(payload);
    if (Buffer.byteLength(serialized, "utf8") > MAX_BYTES) { res.status(413).json({ error: "state too large" }); return; }

    const pinResp = await fetch(PINATA_PIN_JSON, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + jwt },
      body: JSON.stringify({
        pinataContent: payload,
        pinataMetadata: { name: "ekza-space-" + spaceId + ".json", keyvalues: { spaceId: String(spaceId) } },
        pinataOptions: { cidVersion: 1 },
      }),
    });
    if (!pinResp.ok) {
      const text = await pinResp.text();
      res.status(502).json({ error: "pin failed", detail: text.slice(0, 300) });
      return;
    }
    const pinned = await pinResp.json();
    const cid = pinned.IpfsHash;

    // Best-effort unpin of the previous CID (different from the new one).
    const prevCid = cidFromUri(body.prevUri);
    let unpinned = null;
    if (prevCid && prevCid !== cid) {
      try {
        const del = await fetch(PINATA_UNPIN + prevCid, { method: "DELETE", headers: { authorization: "Bearer " + jwt } });
        unpinned = del.ok ? prevCid : null;
      } catch (_) { unpinned = null; }
    }

    res.status(200).json({ uri: "ipfs://" + cid, cid, gateway: "https://gateway.pinata.cloud/ipfs/" + cid, unpinned });
  } catch (err) {
    res.status(500).json({ error: "publish failed", detail: String((err && err.message) || err) });
  }
};
