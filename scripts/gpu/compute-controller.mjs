import { lstatSync } from "node:fs";
import { ComputeError, deviceClient } from "./compute-client.mjs";
import { config, validSettings } from "./compute-config.mjs";
import { benchmark, inspect, start } from "./compute-run.mjs";
import { slotDirectory } from "./slot.mjs";

const actions = ["status", "connect", "test", "start", "stop", "pause", "resume", "disconnect"];
const count = (value) => Number.isSafeInteger(value) && value >= 0;
const unavailable = (error) => [401, 410].includes(error?.status);

function failure(error, action) {
  if (error?.code === "EEXIST") return "occupied";
  if (!(error instanceof ComputeError)) return "worker";
  if (error.status === 403 && ["resume", "pause"].includes(action)) return "owner";
  if (unavailable(error) || error.status === 403) return "access";
  if (error.status === 409) return "state";
  if (/busy|GPU manager/.test(error.message)) return "occupied";
  if (/Ollama/.test(error.message)) return "model";
  return "network";
}

// The browser receives a fixed set of fields. Never expose the local credential,
// worker payloads, response bodies, or diagnostics from the OS or model.
function publicView(d, settings) {
  const online = d.online === true;
  return {
    name: settings.name,
    digest: settings.digest,
    state: d.state,
    approved: d.approved === true,
    testMs: d.testMs ?? null,
    replies: count(d.replies) ? d.replies : null,
    gpuPercent: online && count(d.gpuPercent) && d.gpuPercent <= 100 ? d.gpuPercent : null,
    online,
  };
}

export function createController({
  directory = slotDirectory(),
  request = fetch,
  now = Date.now,
  read,
  signal,
} = {}) {
  const lifetime = new AbortController();
  const context = { directory, request, read, signal: lifetime.signal, log: () => {} };
  let settings, pairing, worker, workerError, pending, busy, refreshing;
  let device = null;
  let initialized = false;

  function snapshot(error) {
    if (pairing && (lifetime.signal.aborted || pairing.expiresAt <= Math.floor(now() / 1000)))
      pairing = undefined;
    return {
      configured: !!settings,
      device,
      running: !!worker,
      ...pairing,
      ...(busy && { busy }),
      ...((error || workerError) && { error: error || workerError }),
    };
  }

  function update(d) {
    if (d.state !== "pending") pairing = undefined;
    device = publicView(d, settings);
  }

  async function stop() {
    worker?.controller.abort();
    await worker?.done;
    workerError = undefined;
  }

  function launch(client) {
    const controller = new AbortController();
    const stopped = AbortSignal.any([controller.signal, lifetime.signal]);
    worker = {
      controller,
      done: start(settings, client, { ...context, signal: stopped })
        .catch((error) => {
          if (!stopped.aborted) workerError = failure(error, "start");
        })
        .finally(() => {
          worker = undefined;
        }),
    };
  }

  function localStore() {
    const store = config(directory);
    const current = store.load();
    // A stale tab must never control a replacement installation created by
    // the CLI or another window. Reopen this panel to read a new binding.
    if (initialized && current?.key !== settings?.key) throw Error();
    settings = current;
    initialized = true;
    return store;
  }

  async function run({ action, name, index }) {
    if (action === "stop") return stop();
    let store;
    try {
      // Viewing the setup screen must not even create the GPU directory.
      if (action === "status" && !settings && !lstatSync(directory, { throwIfNoEntry: false })) {
        initialized = true;
        return;
      }
      store = localStore();
    } catch {
      pairing = undefined;
      device = null;
      await stop();
      return "config";
    }

    if (action === "connect") {
      if (worker) return "state";
      const proposed = { name: name === undefined ? "My GPU" : name, port: 11434, index };
      if (!validSettings(proposed)) return "invalid";
      if (
        settings &&
        ((name !== undefined && name !== settings.name) || (index !== undefined && index !== settings.index))
      )
        return "state";
      const digest = await inspect(settings ?? proposed, request);
      if (lifetime.signal.aborted) return "closed";
      if (!settings) {
        try {
          settings = store.create(proposed, digest);
        } catch {
          return "config";
        }
      }
    }
    if (!settings) return ["status", "disconnect"].includes(action) ? undefined : "state";
    const client = deviceClient(settings.key, request, now);
    if (action === "connect") {
      try {
        pairing = await client.pair(settings);
        update({ state: "pending" });
        return;
      } catch (error) {
        if (error.status !== 409) throw error;
        // Already claimed. Recover its state without rotating credentials.
      }
    }
    if (action === "disconnect") {
      await stop();
      try {
        if ((await client.device("revoke")).state !== "revoked") return "state";
      } catch (error) {
        if (!unavailable(error)) throw error;
      }
      try {
        store.forget(settings.key);
      } catch {
        return "config";
      }
      settings = pairing = undefined;
      device = null;
      return;
    }
    if (action === "pause" || action === "resume") {
      update(await client.device(action));
      return;
    }
    update(await client.device("status"));
    if (action === "start" || action === "test") {
      if (lifetime.signal.aborted) return "closed";
      if (worker) return "state";
      workerError = undefined;
      if (action === "test") {
        if (!["paired", "review", "active"].includes(device.state)) return "state";
        const ms = await benchmark(settings, context);
        if (lifetime.signal.aborted || !ms) return "closed";
        update(await client.device("test", ms));
      } else {
        if (device.testMs === null || !["review", "active"].includes(device.state)) return "state";
        launch(client);
      }
    }
  }

  async function perform(input) {
    try {
      return await run(input);
    } catch (error) {
      if (unavailable(error)) {
        pairing = undefined;
        device = null;
        await stop();
      }
      return failure(error, input.action);
    }
  }

  async function act(input) {
    if (lifetime.signal.aborted) return snapshot("closed");
    const action = input?.action;
    const allowed = action === "connect" ? ["action", "name", "index"] : ["action"];
    if (!actions.includes(action) || Object.keys(input).some((key) => !allowed.includes(key)))
      return snapshot("invalid");
    // Coalesce refreshes. A button can wait for a read, but two button
    // presses can never queue two benchmarks, workers or revocations.
    if (action === "status") {
      if (busy) return snapshot();
      refreshing ??= perform(input).finally(() => {
        refreshing = undefined;
      });
      return snapshot(await refreshing);
    }
    if (busy) return snapshot("busy");
    busy = action;
    pending = Promise.resolve(refreshing)
      .then(() => (lifetime.signal.aborted ? "closed" : perform(input)))
      .finally(() => {
        busy = pending = undefined;
      });
    return snapshot(await pending);
  }

  async function close() {
    lifetime.abort();
    signal?.removeEventListener("abort", close);
    await Promise.all([pending, refreshing]);
    await stop();
    pairing = undefined;
  }
  if (signal?.aborted) lifetime.abort();
  else signal?.addEventListener("abort", close, { once: true });
  // The model library shares the installation's loopback port and pinned
  // digest. Progress polls need only local state, never a remote heartbeat.
  const modelTarget = () => ({ port: settings?.port, digest: settings?.digest });
  return { act, close, snapshot, modelTarget };
}
