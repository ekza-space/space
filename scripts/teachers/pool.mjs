import { MODEL, BUILD } from "./model.mjs";
import { savedGrant, storeGrant } from "./registration.mjs";
import { inventory } from "./inventory.mjs";
// Fixed local inference only. Neither commands nor network addresses come from a job.
import { io } from "socket.io-client";
import { subjects, completion, endpoint, reviewAnswer } from "./inference.mjs";

export async function verifyLocal(config) {
  const base = endpoint(config.baseURL);
  const url = new URL(base);
  if (
    config.provider !== "ollama" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/" ||
    config.apiKeyEnv
  )
    throw Error("Use a local Ollama daemon.");
  const res = await fetch(base + "/api/tags", { redirect: "error", signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw Error("Local Ollama unavailable.");
  const data = await res.json();
  const found = data.models?.find((m) => m.name === config.model);
  if (
    config.model !== MODEL ||
    found?.digest !== BUILD ||
    !found ||
    !found.size ||
    found.remote_model ||
    found.remote_host ||
    /cloud/i.test(found.name)
  )
    throw Error("Install the approved local Gemma 26B build.");
}

export async function contribute(
  topic,
  config,
  { key, code, linked, closed, done, extra = {}, focuses = {} } = {},
) {
  if (!Object.hasOwn(subjects, topic)) throw Error("Choose agora, math, piano or garden.");
  const supported = new Set([topic, ...Object.keys(extra)]);
  for (const name of supported) if (!Object.hasOwn(subjects, name)) throw Error("Unknown tutor");
  config = { ...config, pinned: true };
  await verifyLocal(config);
  const s = io(endpoint(config.relay) + "/education", {
    transports: ["websocket"],
    forceNew: true,
    autoConnect: false,
    reconnection: !!key,
  });
  let active;
  const file = config.grantFile;
  let writing = Promise.resolve();
  const send = (data) => {
    if (s.connected) s.emit("education", data);
  };
  const cancel = () => {
    active?.control.abort();
    active = null;
  };
  const stop = () => {
    cancel();
    s.disconnect();
    closed?.();
  };
  s.on("eduReady", async () => {
    const connection = s.id;
    try {
      await writing;
      const grant = await savedGrant(file);
      if (connection === s.id)
        send({ op: "offer", model: MODEL, build: BUILD, topic, key, extra, persistent: !!file, grant });
    } catch {
      console.error("Cannot read device registration.");
      stop();
    }
  });
  s.on("eduGrant", (grant) => {
    writing = storeGrant(file, grant).catch(() =>
      console.error("Could not save registration. Re-link after restarting."),
    );
  });
  s.on("eduInventory", async (salt) => {
    if (!config.reportGpu) return;
    const connection = s.id;
    const devices = await inventory(salt);
    if (devices && connection === s.id) send({ op: "inventory", devices });
  });
  s.on("eduCode", (pin) => {
    if (/^[a-f0-9]{16}$/.test(pin)) code?.(pin);
  });
  s.on("eduLinked", () => writing.then(() => linked?.()));
  s.on("eduRevoked", stop);
  s.on("eduJob", async (job) => {
    if (
      active ||
      !job ||
      !supported.has(job.topic ?? topic) ||
      !/^[a-f0-9]{32}$/.test(job.id) ||
      !["ru", "en", "zh"].includes(job.language) ||
      typeof job.question !== "string" ||
      job.question.length > 1000 ||
      !Array.isArray(job.context) ||
      job.context.length > 2
    )
      return;
    const run = (active = { id: job.id, control: new AbortController() });
    try {
      const subject = job.topic ?? topic;
      await verifyLocal(config);
      const signal = AbortSignal.any([run.control.signal, AbortSignal.timeout(100000)]);
      if (job.draft !== undefined) {
        if (!key) throw Error("Reviewer authorization required");
        const allowed = await reviewAnswer(subject, config, job, job.draft, signal);
        await verifyLocal(config);
        if (active === run) send({ op: "verdict", id: job.id, allowed });
        return;
      }
      const reply = await completion(
        subject,
        { ...config, moderate: !!key, focus: subject === topic ? config.focus : focuses[subject] },
        job,
        signal,
      );
      await verifyLocal(config);
      if (active === run) send({ op: "answer", id: job.id, ...reply });
    } catch {
      if (active === run) send({ op: "fail", id: job.id });
    } finally {
      if (active === run) active = null;
    }
  });
  s.on("eduDone", () => done?.());
  s.on("eduCancel", (id) => {
    if (active?.id === id) cancel();
  });
  s.on("disconnect", () => {
    cancel();
    if (!key) closed?.();
  });
  s.on("connect_error", () => {
    if (!key) stop();
  });
  s.on("eduError", (reason) => {
    if (reason !== "expired") stop();
  });
  return s.connect();
}
