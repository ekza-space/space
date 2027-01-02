// One adapter per lesson. The host chooses when to request MIDI access.
// Device names, port IDs and SysEx never reach the game.
const dataByte = n => Number.isInteger(n) && n >= 0 && n < 128;

function subscribe(set, fn) {
  set.add(fn);
  return () => set.delete(fn);
}

// Web MIDI ports also exist in hosts exposing only onmidimessage / onstatechange.
function listen(target, event, fn) {
  if (target.addEventListener) {
    target.addEventListener(event, fn);
    return () => target.removeEventListener(event, fn);
  }
  const key = "on" + event;
  const previous = target[key];
  target[key] = fn;
  return () => { if (target[key] === fn) target[key] = previous; };
}

export function createMidi(host = globalThis.window) {
  const page = host && host.top === host ? host : null;
  const bridge = page?.webkit?.messageHandlers?.ekzaMidi ?? page?.ekzaMidi;
  const native = typeof bridge?.postMessage === "function";
  const supported = native || typeof page?.navigator?.requestMIDIAccess === "function";
  const listeners = new Set(), observers = new Set();
  const notes = new Map(), pedals = new Map();
  const ports = new Map(), sources = new Map();
  let nextSource = 0;
  let status = { supported, enabled: false, inputs: [], error: null };
  let pending, access, offState, offNative;
  let wanted = false, disposed = false, pageHidden = false;

  function publish(enabled, count = 0, error = null) {
    const inputs = Array.from({ length: count }, (_, i) => "MIDI " + (i + 1));
    status = { supported, enabled, inputs, error };
    if (pending) {
      clearTimeout(pending.timer);
      pending.resolve(status);
      pending = null;
    }
    for (const fn of observers) fn(status);
    return status;
  }

  function send(event) {
    for (const fn of listeners) fn(event);
  }

  // Every down event needs a matching release, even if a cable was pulled.
  function release(source, channel) {
    for (const held of [pedals, notes]) {
      for (const [id, event] of held) {
        if (source !== undefined && source !== event.source) continue;
        if (channel !== undefined && channel !== event.channel) continue;
        held.delete(id);
        send(event.type === "cc" ? { ...event, value: 0 } : { ...event, type: "off", velocity: 0 });
      }
    }
  }

  function input(source, channel, type, key, value) {
    if (!status.enabled || !status.inputs.length || page.document.hidden || pageHidden) return;
    if (!Number.isInteger(channel) || channel < 0 || channel > 15 || !dataByte(key) || !dataByte(value)) return;
    const id = source + "/" + channel;
    if (type === "cc") {
      if (key === 120 || key === 123) return release(source, channel);
      if (key !== 64) return;
      const event = { type, controller: key, value, channel, source };
      if (value >= 64) pedals.set(id, event);
      else pedals.delete(id);
      send(event);
    } else if (type === "on" || type === "off") {
      const note = id + "/" + key;
      if (value === 0) type = "off";
      const event = { type, midi: key, velocity: value, channel, source };
      if (type === "on") notes.set(note, event);
      else if (!notes.delete(note)) return;
      send(event);
    }
  }

  function nativeEvent({ detail }) {
    if (!detail || !offNative) return;
    const { type, inputs, source, channel } = detail;
    if (type === "error") return fail("unavailable");
    if (type === "reset") return release();
    if (type === "status") {
      if (!Number.isInteger(inputs) || inputs < 0 || inputs > 256) return;
      if (inputs < status.inputs.length) release();
      publish(true, inputs);
      return;
    }
    if (!status.enabled || typeof source !== "string" || !source.length || source.length > 128) return;
    if (!sources.has(source)) sources.set(source, "midi-" + (++nextSource));
    input(sources.get(source), channel, type, detail.midi ?? detail.controller, detail.velocity ?? detail.value);
  }

  function webEvent(source, data) {
    if (data?.length !== 3 || !Number.isInteger(data[0]) || data[0] > 255) return;
    const [byte, key, value] = data;
    const type = { 8: "off", 9: "on", 11: "cc" }[byte >> 4];
    if (type) input(source, byte & 15, type, key, value);
  }

  function refresh() {
    if (!access || !offState) return;
    const active = new Set();
    access.inputs.forEach(port => {
      if (port.state !== "disconnected") active.add(port);
    });
    for (const [port, { source, unsubscribe }] of ports) {
      if (active.has(port)) continue;
      unsubscribe();
      ports.delete(port);
      release(source);
    }
    for (const port of active) {
      if (ports.has(port)) continue;
      const source = "midi-" + (++nextSource);
      const unsubscribe = listen(port, "midimessage", event => webEvent(source, event.data));
      ports.set(port, { source, unsubscribe });
    }
    publish(true, active.size);
  }

  function disconnect(error = null) {
    if (offNative) {
      offNative();
      offNative = null;
      try { bridge.postMessage("stop"); } catch { /* The host may already be closing. */ }
    }
    offState?.();
    offState = null;
    for (const { unsubscribe } of ports.values()) unsubscribe();
    ports.clear();
    sources.clear();
    release();
    return publish(false, 0, error);
  }

  function fail(error) {
    wanted = false;
    return disconnect(error);
  }

  function enable() {
    if (disposed) return Promise.resolve(status);
    if (!supported) return Promise.resolve(publish(false, 0, "unsupported"));
    wanted = true;
    if (pending) return pending.promise;
    if (pageHidden || page.document.hidden || status.enabled) return Promise.resolve(status);

    // Permission prompts and native bridges can outlive a lesson or never reply.
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    const timer = setTimeout(() => fail("timeout"), 10000);
    const attempt = pending = { promise, resolve, timer };
    try {
      if (native) {
        offNative = listen(page, "ekza-midi", nativeEvent);
        bridge.postMessage("start");
      } else {
        const request = access ?? page.navigator.requestMIDIAccess({ sysex: false });
        Promise.resolve(request).then(result => {
          if (pending !== attempt) return;
          access = result;
          offState = listen(access, "statechange", refresh);
          refresh();
        }).catch(error => {
          if (pending === attempt) fail(error?.name === "NotAllowedError" ? "denied" : "unavailable");
        });
      }
    } catch { fail("unavailable"); }
    return promise;
  }

  function visibility() {
    if (!wanted || disposed) return;
    if (pageHidden || page.document.hidden) disconnect();
    else void enable();
  }

  const cleanup = supported ? [
    listen(page.document, "visibilitychange", visibility),
    listen(page, "pagehide", () => { pageHidden = true; visibility(); }),
    listen(page, "pageshow", () => { pageHidden = false; visibility(); }),
  ] : [];

  return {
    getStatus: () => status,
    enable,
    onStatus: fn => subscribe(observers, fn),
    onEvent: fn => subscribe(listeners, fn),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const off of cleanup) off();
      disconnect();
      access = null;
      listeners.clear();
      observers.clear();
    },
  };
}
