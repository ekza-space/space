import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { build, preview } from "vite";
import { ComputePool } from "./compute.mjs";
import { createWorker } from "./worker.mjs";
import { createGateway } from "./gateway.mjs";
import { HallGuide, listenForRoom } from "./guide.mjs";
import { createGuideBrain } from "./guide-brain.mjs";
import { Residents } from "./residents.mjs";
import { createEncounter } from "./encounter.mjs";
import { Studio } from "./studio.mjs";

const host = "127.0.0.1";
const port = Number(process.env.EKZA_STUDIO_PORT || 7195);
const origin = "http://" + host + ":" + port;
const root = process.env.EKZA_STUDIO_DATA || join(homedir(), ".ekza", "character-studio");
const options = {
  mode: "characters",
  envDir: false,
  define: { "import.meta.env.VITE_SOLANA_RPC_URL_DEVNET": JSON.stringify(origin + "/local-rpc") },
  plugins: [
    {
      name: "character-local-fonts",
      enforce: "pre",
      transform(css, id) {
        // The wallet UI imports a hosted font. Keep the whole pilot usable offline.
        if (id.endsWith(".css") && css.includes("fonts.googleapis.com")) {
          return css.replace(/@import[^;]*?https:\/\/fonts\.googleapis\.com[^"']*["']\)?;/g, "");
        }
      },
    },
  ],
  build: { outDir: port === 7195 ? "build/characters" : "build/characters-" + port },
  logLevel: "error",
};
const withRooms = process.argv.includes("--rooms");
const withOllama = process.argv.includes("--local");

// The pilot has no blockchain state. Return a missing account for the game
// client's read-only supply lookup. Never forward a wallet operation.
async function localRpc(req, res) {
  try {
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 4096) return res.writeHead(413).end();
    }
    const { id, method } = JSON.parse(raw);
    const data =
      method === "getAccountInfo"
        ? { result: { context: { slot: 0 }, value: null } }
        : { error: { code: -32601, message: "Local studio has no chain" } };
    res
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify({ jsonrpc: "2.0", id, ...data }));
  } catch {
    res.writeHead(400).end();
  }
}

const model = process.env.EKZA_MODEL || "gemma3:4b";
// Optional, administrator-configured loopback tunnel. Browsers cannot set
// its port or model, and contribution is restricted to opted-in NPC turns.
const station =
  process.env.EKZA_NPC_HOST_PORT && withRooms
    ? {
        id: "host-" + process.env.EKZA_NPC_HOST_PORT,
        name: process.env.EKZA_NPC_HOST_NAME || "Studio GPU",
        port: process.env.EKZA_NPC_HOST_PORT,
        model: process.env.EKZA_NPC_HOST_MODEL || model,
        slots: Number(process.env.EKZA_NPC_HOST_SLOTS || "2"),
      }
    : undefined;

if (
  station &&
  (!Number.isInteger(station.slots) ||
    station.slots < 1 ||
    station.slots > 3 ||
    !/^[1-9]\d{0,4}$/.test(station.port) ||
    Number(station.port) > 65535 ||
    (withOllama && station.port === "11434") ||
    station.port === String(port))
)
  throw new Error("Choose a distinct forwarded Ollama port and one to three slots.");

async function serve({ url } = {}, guide) {
  const pool = new ComputePool();
  let gateway;
  const server = await preview({
    ...options,
    preview: {
      host,
      port,
      strictPort: true,
      cors: false,
      open: false,
      proxy: url
        ? { "/socket.io": { target: url, ws: true, changeOrigin: true, rewriteWsOrigin: true } }
        : {},
    },
    plugins: [
      {
        name: "ekza-character-gateway",
        configurePreviewServer(app) {
          app.middlewares.use((req, res, next) => {
            if (!gateway) return res.writeHead(503).end();
            if (req.url === "/") return res.writeHead(302, { Location: "/characters.html" }).end();
            if (req.url === "/local-rpc") return localRpc(req, res);
            gateway.middleware(req, res, next);
          });
        },
      },
    ],
  });
  const studio = new Studio({ filename: join(root, "studio.sqlite"), pool });
  const residents = url
    ? new Residents({
        filename: join(root, "residents.sqlite"),
        encounter: createEncounter({ model: withOllama ? model : undefined }),
        pool,
        hosts: station ? [station] : [],
      })
    : undefined;
  gateway = createGateway({ studio, pool, origin, guide, residents, roomsEnabled: Boolean(url) });
  console.log("Ekza Space · " + origin + "/characters.html");
  if (url) {
    console.log("Character workshop · " + origin + "/characters.html?room=workshop");
    console.log("Meet Orbit Kitten · " + origin + "/space/1");
    console.log("Local planets · " + origin + "/space/1#planets");
  }
  let stopping = false;
  async function operate(remote) {
    const poll = createWorker({
      EKZA_URL: origin,
      EKZA_NODE_KEY: gateway.pair(remote?.id ?? "local-operator"),
      EKZA_NODE_NAME: remote?.name ?? (process.platform === "darwin" ? "Studio Mac" : "Studio PC"),
      EKZA_MODEL: remote?.model ?? model,
      EKZA_OLLAMA_PORT: remote?.port,
      EKZA_NPC_SLOTS: remote?.slots ?? (withRooms ? (process.env.EKZA_NPC_SLOTS ?? "2") : "0"),
      EKZA_NPC_ONLY: remote ? "1" : "0",
    });
    let last = "";
    while (!stopping) {
      let status;
      try {
        await poll();
        status = "Local model online.";
      } catch {
        status = "Local model unavailable. Check Ollama. Free templates remain available.";
      }
      if (status !== last && !stopping) console.log(remote ? remote.name + " · " + status : status);
      last = status;
      await sleep(remote && status.includes("unavailable") ? 5000 : 700);
    }
  }
  const worker =
    withOllama &&
    operate().catch(() => {
      console.error("Could not start the local model. Check EKZA_MODEL and the installed Ollama models.");
    });
  const external =
    station &&
    operate(station).catch(() => console.error("Check the NPC host model, capacity and local port."));
  await new Promise((resolve) => {
    process.once("SIGINT", resolve);
    process.once("SIGTERM", resolve);
  });
  stopping = true;
  await Promise.all([worker, external]);
  await server.close();
  residents?.close();
  studio.close();
}

mkdirSync(root, { mode: 0o700, recursive: true });
if (!process.argv.includes("--skip-build")) await build(options);
if (withRooms) {
  const { withRoomServer } = await import("../testing/room-server.mjs");
  const guide = new HallGuide({
    filename: join(root, "hall.sqlite"),
    brain: createGuideBrain({ model: withOllama ? model : undefined }),
  });
  const listener = await listenForRoom(guide);
  try {
    await withRoomServer((room) => serve(room, guide), { allowEmpty: true, guide: listener });
  } finally {
    await listener.close();
    guide.close();
  }
} else {
  await serve();
}
