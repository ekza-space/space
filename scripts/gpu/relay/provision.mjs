// Run on the GPU computer. Only the public key and a verifier go to Ekza.
import { randomBytes, createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { generateKey, publicName } from "./channel.mjs";
import { personalBuild } from "../local.mjs";
const [path, label, requestedModel] = process.argv.slice(2);
if (!path || !label) throw Error("Pass a new device file and a display name.");
const { model } = personalBuild(requestedModel);
const keys = generateKey();
const secret = randomBytes(32).toString("hex");
writeFileSync(path, JSON.stringify({ model, secret, key: Buffer.from(keys.secretKey).toString("hex") }), {
  mode: 0o600,
  flag: "wx",
});
console.log(
  JSON.stringify({
    id: randomBytes(16).toString("hex"),
    label,
    model,
    publicKey: publicName(keys),
    secretHash: createHash("sha256").update(secret).digest("hex"),
  }),
);
