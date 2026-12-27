// Ekza authenticates the two public keys. The relay forwards opaque frames.
// A fresh browser key and a new connection ID separate each visit.
import nacl from "tweetnacl";
const encode = new TextEncoder();
const decode = new TextDecoder();
export const generateKey = () => nacl.box.keyPair();
export const publicName = (key) => Array.from(key.publicKey, (b) => b.toString(16).padStart(2, "0")).join("");
export function channel(keys, peer, id, worker = false) {
  if (!/^[a-f0-9]{64}$/.test(peer)) throw Error("Missing public key");
  const pub = Uint8Array.from(peer.match(/../g), (s) => parseInt(s, 16));
  const shared = nacl.box.before(pub, keys.secretKey);
  let written = 0,
    read = 0;
  return {
    seal(message) {
      const nonce = nacl.randomBytes(nacl.box.nonceLength);
      const bytes = encode.encode(JSON.stringify([id, worker, written++, message]));
      const cipher = nacl.box.after(bytes, nonce, shared);
      const frame = new Uint8Array(nonce.length + cipher.length);
      frame.set(nonce);
      frame.set(cipher, nonce.length);
      return frame;
    },
    open(frame) {
      const n = nacl.box.nonceLength;
      const plain = nacl.box.open.after(frame.subarray(n), frame.subarray(0, n), shared);
      if (!plain) throw Error("Invalid packet");
      const [session, side, index, message] = JSON.parse(decode.decode(plain));
      if (session !== id || side !== !worker || index !== read) throw Error("Unexpected packet");
      read++;
      return message;
    },
  };
}
