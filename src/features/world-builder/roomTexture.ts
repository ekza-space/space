import { tr } from "../../i18n";
import { MODEL_LIMITS } from "./roomModelPool";

// Common glTF raster headers. This is a cheap admission check before
// createImageBitmap, not an image decoder. Other formats and long JPEG
// metadata still go through the post-decode limits in inspectScene.
export const HEADER_BYTES = 256 * 1024;

export function textureDimensions(bytes: Uint8Array): [number, number] | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a &&
      view.getUint32(12) === 0x49484452) {
    return [view.getUint32(16), view.getUint32(20)]; // PNG IHDR
  }
  if (bytes.length >= 30 && view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) {
    // https://developers.google.com/speed/webp/docs/riff_container
    // https://developers.google.com/speed/webp/docs/webp_lossless_bitstream_specification
    const kind = view.getUint32(12);
    if (kind === 0x56503858) { // VP8X
      const side = (i: number) => 1 + view.getUint16(i, true) + bytes[i + 2] * 65536;
      return [side(24), side(27)];
    }
    if (kind === 0x5650384c && bytes[20] === 0x2f) { // VP8L
      const size = view.getUint32(21, true);
      return [(size & 0x3fff) + 1, ((size >>> 14) & 0x3fff) + 1];
    }
    if (kind === 0x56503820) { // VP8 keyframe
      return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff];
    }
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return;
  let i = 2;
  const end = Math.min(bytes.length, HEADER_BYTES);
  while (i < end && bytes[i] === 0xff) {
    while (i < end && bytes[i] === 0xff) i++;
    if (i + 3 > end) return;
    const marker = bytes[i++];
    if (marker === 0xda || marker === 0xd9) return;
    const length = view.getUint16(i);
    if (length < 2) return;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (length < 7 || i + 7 > end) return;
      return [view.getUint16(i + 5), view.getUint16(i + 3)];
    }
    i += length;
  }
}

// A single inline buffer can contain many images. Normalize it once and
// decode only each header, starting at the nearest three-byte Base64 group.
export function inlineHeaders() {
  const cache = new Map<string, string | null>();
  return (uri: string, offset: number, length: number) => {
    let encoded = cache.get(uri);
    if (encoded === undefined) {
      const comma = uri.indexOf(",");
      encoded = comma >= 0 && /;base64$/i.test(uri.slice(0, comma)) && !uri.includes("%", comma)
        ? uri.slice(comma + 1).replace(/[ \t\r\n]/g, "")
        : null;
      cache.set(uri, encoded);
    }
    if (!encoded) return;
    const first = Math.floor(offset / 3) * 4;
    const last = Math.ceil((offset + length) / 3) * 4;
    const header = atob(encoded.slice(first, last)).slice(offset % 3, offset % 3 + length);
    const bytes = new Uint8Array(header.length);
    for (let i = 0; i < header.length; i++) bytes[i] = header.charCodeAt(i);
    return bytes;
  };
}

export function textureBudget() {
  let memory = 0;
  return (bytes: Uint8Array) => {
    const size = textureDimensions(bytes);
    if (!size) return;
    const [width, height] = size;
    if (!width || !height || Math.max(width, height) > MODEL_LIMITS.textureSide) {
      throw new Error(tr("Room texture exceeds dimension limit"));
    }
    memory += Math.ceil(width * height * 4 * 4 / 3);
    if (memory > MODEL_LIMITS.memory) throw new Error(tr("Room textures exceed memory limit"));
  };
}
