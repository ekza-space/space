import { createHash, randomBytes } from "node:crypto";
import { generateKey, publicName } from "./channel.mjs";
import { MODEL } from "../../teachers/model.mjs";

export function pair({ label, url, display, approve, save }) {
  const keys = generateKey(),
    secret = randomBytes(32).toString("hex");
  const enroll = {
    label,
    model: MODEL,
    publicKey: publicName(keys),
    secretHash: createHash("sha256").update(secret).digest("hex"),
  };
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timer = setTimeout(() => socket.close(), 305000);
    let confirmed = false,
      requested = false;
    socket.onopen = () => socket.send(JSON.stringify({ enroll }));
    socket.onclose = () => {
      clearTimeout(timer);
      reject(Error("Не удалось привязать компьютер. Проверьте код и запустите программу снова."));
    };
    socket.onerror = () => socket.close();
    socket.onmessage = async (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.code) return display(msg.code);
        if (msg.confirm && !requested) {
          requested = true;
          if (!(await approve(msg.confirm, msg.mode))) return socket.close();
          confirmed = true;
          return socket.send(JSON.stringify({ confirm: true }));
        }
        if (!confirmed || !/^[a-f0-9]{32}$/.test(msg.registered)) throw Error();
        save({ secret, key: Buffer.from(keys.secretKey).toString("hex"), id: msg.registered });
        resolve(msg.registered);
      } catch (error) {
        reject(error);
        socket.close();
      }
    };
  });
}
