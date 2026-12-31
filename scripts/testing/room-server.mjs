import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../../", import.meta.url));

const host = "127.0.0.1";
const require = createRequire(import.meta.url);

export async function until(label, condition, timeout = 5000) {
  const stop = Date.now() + timeout;
  while (!condition()) {
    if (Date.now() >= stop) throw new Error("Timed out waiting for " + label);
    await delay(10);
  }
}

// Use the production presence, roster and movement modules without running Vite
// or reading its environment. The only browser surfaces needed are event targets.
export async function loadClient(dir) {
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), { visibilityState: "hidden" });
  const base = "features/realtime/";
  for (const name of ["realtime/protocol", base + "roster", base + "roomPresence", base + "movementPublisher"]) {
    const source = await readFile(join(root, "src", name + ".ts"), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const path = join(dir, name + ".js");
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, outputText);
  }
  return {
    ...require(join(dir, base + "roomPresence.js")),
    ...require(join(dir, base + "movementPublisher.js")),
    events: require(join(dir, "realtime/protocol.js")).REALTIME_EVENTS,
  };
}

async function listen(server) {
  server.listen(0, host);
  await once(server, "listening");
  return server.address().port;
}

// A fresh data directory, local mock RPC and optional throwaway moderator keys.
// The program runs outside the checkout with no inherited credentials.
export async function withRoomServer(run, { executable, moderators = [], guestRooms, prepareData, registryPort, guide, solo = false, allowEmpty = false } = {}) {
  if (registryPort !== undefined) assert.ok(Number.isInteger(registryPort) && registryPort > 0 && registryPort < 65536);
  const binary = resolve(executable ?? join(root, "../ekza-rust-server/target/debug/server"));
  await access(binary);
  const dir = await mkdtemp(join(tmpdir(), "ekza-presence-"));
  const methods = [];
  // The server reads total supply after the 8-byte discriminator and four public keys.
  const config = Buffer.alloc(8 + 4 * 32 + 8);
  config.writeUInt32LE(4, 8 + 4 * 32);
  const rpc = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    const { id, method } = JSON.parse(body);
    methods.push(method);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ jsonrpc: "2.0", id, result: {
      value: { data: [config.toString("base64"), "base64"] },
    } }));
  });
  let server;
  let logs = "";
  const stop = () => server?.kill("SIGTERM");
  async function shutdown() {
    if (!server?.pid || server.exitCode !== null || server.signalCode !== null) return;
    const exited = once(server, "exit");
    stop();
    const timeout = setTimeout(() => server.kill("SIGKILL"), 2000);
    await exited;
    clearTimeout(timeout);
  }
  try {
    const rpcPort = await listen(rpc);
    const origin = "http://" + host + ":" + rpcPort;
    const reservation = createServer();
    const port = await listen(reservation);
    await new Promise(resolve => reservation.close(resolve));
    const url = "http://" + host + ":" + port;
    await writeFile(join(dir, ".env"), ""); // Stop dotenvy walking up to parent directories.
    if (prepareData) await prepareData(dir);
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    async function launch() {
      logs = "";
      server = spawn(binary, [], {
        cwd: dir, stdio: ["ignore", "pipe", "pipe"],
        env: {
          HOST: host, PORT: String(port), CORS_ALLOWED_ORIGINS: [origin, url].join(","),
          DATA_DIR: join(dir, "data"), STATIC_DIR: join(dir, "static"),
          SOLANA_RPC_URL: "http://" + host + ":" + rpcPort,
          SPACE_PROGRAM_ID: "11111111111111111111111111111111",
          ...(guestRooms === undefined ? {} : { EKZA_GUEST_ROOMS: guestRooms }),
          ...(guide && { EKZA_HALL_GUIDE_PORT: String(guide.port), EKZA_HALL_GUIDE_KEY: guide.key }),
          MODERATOR_WALLETS: moderators.join(","), RUST_LOG: "info",
          EKZA_REGISTRY_URL: registryPort ? "http://" + host + ":" + registryPort : "",
        },
      });
      for (const stream of [server.stdout, server.stderr]) stream.on("data", part => { logs += part; });
      await once(server, "spawn");
      await until("Rust server", () => logs.includes("server listening"));
    }
    await launch();
    await run({ dir, url, origin, restart: async () => {
      await shutdown();
      await launch();
    } });
    // Solo games can still restore account data without joining a public room.
    if (!allowEmpty || methods.length) assert.deepEqual([...new Set(methods)], solo ? [] : ["getAccountInfo"]);
  } catch (error) {
    if (logs) console.error(logs.slice(-1500));
    throw error;
  } finally {
    await shutdown();
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    rpc.close();
    rpc.closeAllConnections();
    await rm(dir, { recursive: true, force: true });
  }
}
