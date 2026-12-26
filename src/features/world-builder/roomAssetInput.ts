import { tr } from "../../i18n";
// Match the Rust room protocol. Limits are UTF-8 bytes on the wire.
export const ROOM_OBJECT_LIMIT = 200;
const encoder = new TextEncoder();

export function roomLabel(title: string): string {
  let label = "";
  let remaining = 64;
  for (const character of title) {
    remaining -= encoder.encode(character).length;
    if (remaining < 0) break;
    label += character;
  }
  return label;
}

// Preserve the case of IPFS CIDs, including CIDv0. HTTPS paths may grow
// when serialized, so check the actual URL that will be sent to the server.
export function normalizeModelUrl(value: string): string | null {
  const raw = value.trim();
  if (raw.length > 512 || /[\p{Cc}\\]/u.test(raw) || !/^(https|ipfs):\/\//i.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (!url.hostname || url.username || url.password) return null;
    if (url.protocol === "ipfs:" && (!/^[a-z0-9]+$/i.test(url.hostname) || url.port)) return null;
    return encoder.encode(url.href).length <= 512 ? url.href : null;
  } catch {
    return null;
  }
}

export function modelLabelFromUrl(value: string): string {
  const url = new URL(value);
  const filename = url.pathname.split("/").pop() || (url.protocol === "ipfs:" ? url.hostname : "");
  let label = filename;
  try {
    label = decodeURIComponent(filename);
  } catch {
    // A literal percent sign may be part of the file name.
  }
  return roomLabel(label.replace(/\.(glb|gltf)$/i, "").replace(/\p{Cc}/gu, "").trim()) || tr("Model");
}
