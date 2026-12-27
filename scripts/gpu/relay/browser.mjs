import { generateKey, publicName, channel } from "./channel.mjs";
const base = "https://hub.ekza.io/api/studio/ekza/";
export async function account(action, body = {}) {
  const res = await fetch(base + action, {
    method: "POST",
    credentials: "include",
    redirect: "error",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw Object.assign(Error("Account unavailable"), { status: res.status });
  return res.json();
}

export async function session(device, disconnected) {
  const keys = generateKey();
  const ticket = () => account("ticket", { id: device.id, key: publicName(keys) });
  const first = await ticket();
  const socket = new WebSocket(base.replace("https:", "wss:") + "socket");
  socket.binaryType = "arraybuffer";
  let box,
    seq = 0,
    refresh;
  const jobs = new Map();
  function send(data) {
    if (socket.readyState !== 1 || socket.bufferedAmount > 7 * 1024 * 1024) throw Error("Disconnected");
    socket.send(box.seal(data));
  }
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => socket.close(), 17000);
    socket.onopen = () => socket.send(JSON.stringify(first));
    socket.onclose = () => {
      clearTimeout(timer);
      clearInterval(refresh);
      for (const call of jobs.values()) call.fail();
      jobs.clear();
      if (!box) reject(Error("GPU offline"));
      else disconnected();
    };
    socket.onmessage = (event) => {
      try {
        if (!box) {
          const { id, key } = JSON.parse(event.data);
          box = channel(keys, key, id);
          clearTimeout(timer);
          refresh = setInterval(async () => {
            try {
              socket.send(JSON.stringify(await ticket()));
            } catch {
              socket.close();
            }
          }, 60000);
          resolve();
          return;
        }
        const msg = box.open(new Uint8Array(event.data));
        jobs.get(msg.seq)?.receive(msg);
      } catch {
        socket.close();
      }
    };
  });
  const encode = new TextEncoder();
  return {
    leave() {
      socket.onclose = null;
      socket.close();
      location.replace("/");
    },
    request(path, data, signal) {
      return new Promise((resolve, reject) => {
        const id = ++seq;
        let stream;
        function clear() {
          signal?.removeEventListener("abort", cancel);
          jobs.delete(id);
        }
        function fail() {
          clear();
          const err = Error("Связь с компьютером потеряна.");
          if (stream) stream.error(err);
          else reject(err);
        }
        function cancel() {
          if (!jobs.has(id)) return;
          fail();
          try {
            send({ seq: id, stop: true });
          } catch {}
        }
        jobs.set(id, {
          fail,
          receive(msg) {
            if (msg.error) return fail();
            if (msg.status) {
              resolve(
                new Response(
                  new ReadableStream({
                    start(controller) {
                      stream = controller;
                    },
                    cancel,
                  }),
                  { status: msg.status },
                ),
              );
            } else if (msg.done) {
              clear();
              stream.close();
            } else stream.enqueue(encode.encode(msg.text));
          },
        });
        if (signal?.aborted) return fail();
        signal?.addEventListener("abort", cancel, { once: true });
        try {
          send({ seq: id, path, body: JSON.stringify(data) });
        } catch {
          fail();
        }
      });
    },
  };
}
