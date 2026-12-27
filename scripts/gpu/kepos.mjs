// Ekza Space host for the Kepos adapter. The local control socket lives in
// a private directory. Neither session keys nor codes go to the service log.
import { createServer, createConnection } from "node:net";
import { once } from "node:events";
import { mkdirSync, lstatSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { privateGpu } from "./local.mjs";
import { personalAccess, personalAddress } from "./personal.mjs";

export { privateGpu, personalAccess, personalAddress };
const dir = join(homedir(), ".local/share/ekza-kepos");
const socketPath = join(dir, "pair.sock");

async function getCode() {
  const client = createConnection(socketPath);
  client.setTimeout(3000, () => client.destroy(Error("Pairing timed out.")));
  client.pipe(process.stdout);
  await once(client, "end");
}

async function start(root, port) {
  process.umask(0o077);
  if (!root) throw Error("Pass the local path of a built Kepos checkout.");
  const { ekzaServer } = await import(pathToFileURL(resolve(root, "tools/qwen-runner/kepos/ekza.mjs")));
  const gpu = privateGpu({ port: Number(port ?? 11434) });
  await gpu.check();
  const address = await personalAddress();
  const { access, issue } = personalAccess(address);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const data = lstatSync(dir);
  if (!data.isDirectory() || data.uid !== process.getuid() || data.mode & 0o077)
    throw Error("Check owner and mode 0700 on " + dir);
  const app = ekzaServer(join(dir, "history"), gpu, access);
  app.server.maxConnections = 32;
  app.server.listen(8787, address.ip);
  await once(app.server, "listening");
  // Only after the exclusive listener succeeds can a previous socket be stale.
  const stale = lstatSync(socketPath, { throwIfNoEntry: false });
  if (stale?.isSocket()) unlinkSync(socketPath);
  const control = createServer((client) => {
    client.on("error", () => {});
    client.end(access.origin + "/\nKepos · 5 min · " + issue().match(/.{4}/g).join(" ") + "\n");
  });
  control.listen(socketPath);
  await once(control, "listening");
  const stop = () => {
    control.close();
    app.stop();
    app.server.close();
    app.server.closeAllConnections();
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  console.log("Kepos ready. Run npm run gpu:code locally to pair.");
}

// Importing the distributed ESM file does not start a listener or set a process policy.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv[2] === "--help" || !process.argv[2])
      console.log("node ekza-gpu.mjs <trusted Kepos checkout> [Ollama port] | --code");
    else if (process.argv[2] === "--code") await getCode();
    else await start(process.argv[2], process.argv[3]);
  } catch (error) {
    console.error(process.argv[2] === "--code" ? "Start the Ekza Kepos host first." : error.message);
    // A listener may already be open if control socket creation failed.
    process.exit(1);
  }
}
