// A trusted practice node. The separate public lecture worker still requires presenter pairing.
import { readFile, mkdir, writeFile, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { resolve, dirname } from "node:path";
import { contribute } from "./pool.mjs";

const [, , topic = "agora", file = resolve(homedir(), ".config/ekza-teachers/settings.json")] = process.argv;
if (!["agora", "math", "piano", "garden"].includes(topic)) throw Error("Unknown subject");
const dir = dirname(resolve(file));
const settings = JSON.parse(await readFile(file, "utf8"));
const config = { ...settings.defaults, ...settings[topic], grantFile: resolve(dir, topic + ".grant") };
const key = (await readFile(resolve(dir, topic + ".key"), "utf8")).trim();
// One socket and one lease per device even when several classrooms are enabled.
const extra = {},
  focuses = {};
for (const name of settings.sharedSubjects ?? []) {
  if (name === topic) continue;
  if (!["agora", "math", "piano", "garden"].includes(name)) throw Error("Unknown subject");
  extra[name] = (await readFile(resolve(dir, name + ".key"), "utf8")).trim();
  focuses[name] = settings[name]?.focus;
}
const runtime = resolve(dir, "runtime");
await mkdir(runtime, { recursive: true, mode: 0o700 });
const pinFile = resolve(runtime, topic + ".code");
const clean = () => rm(pinFile, { force: true });
await clean();
const socket = await contribute(topic, config, {
  key,
  extra,
  focuses,
  code: (pin) => writeFile(pinFile, pin + "\n", { mode: 0o600 }),
  linked: clean,
  closed: () => {
    process.exitCode = 1;
    clean();
  },
});
socket.on("disconnect", clean);
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => socket.disconnect());
