import test from "node:test";
import assert from "node:assert/strict";
import { createMidi } from "../midi.mjs";

function setup(kind, request) {
  const commands = [], events = [], statuses = [];
  const host = new EventTarget();
  host.top = host;
  host.navigator = { requestMIDIAccess: request };
  host.document = new EventTarget();
  const postMessage = command => commands.push(command);
  if (kind === "ios") host.webkit = { messageHandlers: { ekzaMidi: { postMessage } } };
  if (kind === "android") host.ekzaMidi = { postMessage };
  if (kind === "frame") host.top = {};
  const midi = createMidi(host);
  const off = midi.onEvent(event => events.push(event));
  midi.onStatus(status => statuses.push(status));
  const emit = detail => host.dispatchEvent(new CustomEvent("ekza-midi", { detail }));
  const hidden = value => {
    host.document.hidden = value;
    host.document.dispatchEvent(new Event("visibilitychange"));
  };
  return { host, commands, events, statuses, emit, hidden, midi, off };
}

function note(midi, velocity = 80, source = "ios-1", channel = 0) {
  return { type: "on", midi, velocity, source, channel };
}

for (const kind of ["ios", "android"]) {
  test(kind + ": native opt-in, hot plug and note releases by source and channel", async () => {
    const { midi, emit, commands, events, off } = setup(kind, () => assert.fail("Web MIDI requested"));
    assert.deepEqual(midi.getStatus(), { supported: true, enabled: false, inputs: [], error: null });
    assert.deepEqual(commands, []);
    const first = midi.enable();
    assert.equal(first, midi.enable());
    assert.deepEqual(commands, ["start"]);
    emit({ type: "status", inputs: 0 });
    assert.equal((await first).enabled, true);
    emit(note(60));
    assert.deepEqual(events, []);
    emit({ type: "status", inputs: 2 });
    assert.deepEqual(midi.getStatus().inputs, ["MIDI 1", "MIDI 2"]);
    emit(note(60, 127));
    emit(note(60, 32, "ios-1", 1));
    emit(note(60, 51, "ios-2"));
    emit(note(60, 0));
    emit({ ...note(60, 11, "ios-2"), type: "off" });
    assert.deepEqual(events.map(e => [e.type, e.source, e.velocity]), [
      ["on", "midi-1", 127], ["on", "midi-1", 32], ["on", "midi-2", 51],
      ["off", "midi-1", 0], ["off", "midi-2", 11],
    ]);
    emit({ type: "reset" });
    assert.deepEqual(events.at(-1), { ...note(60, 0, "midi-1", 1), type: "off" });
    emit({ type: "status", inputs: 1 });
    assert.equal(events.length, 6);
    off();
    emit(note(65));
    midi.dispose();
    midi.dispose();
    assert.deepEqual(commands, ["start", "stop"]);
    assert.equal(events.length, 6);
    assert.equal((await midi.enable()).enabled, false);
  });
}

test("native bridge accepts a synchronous reply, ignores malformed and out-of-scope messages", async () => {
  const { host, midi, emit, events } = setup("android");
  host.ekzaMidi.postMessage = () => emit({ type: "status", inputs: 1 });
  assert.equal((await midi.enable()).inputs.length, 1);
  for (const payload of [null, {}, note(-1), note(3.1), note(128), note(1, -3), note(1, 128),
    note(4, 99, "a", 16), note(3, 10, ""), { ...note(60), type: "unknown" },
    { type: "cc", channel: 0, source: "k1", controller: 2, value: 55 },
    { type: "status", inputs: 1e9 }]) emit(payload);
  assert.deepEqual(events, []);
  assert.equal(midi.getStatus().inputs.length, 1);
  midi.dispose();
  assert.equal(midi.getStatus().enabled, false);
});

test("hidden view releases sustain and notes, resumes only after opt-in and stops on disposal", async () => {
  const { host, midi, commands, emit, events, hidden } = setup("ios");
  hidden(true);
  hidden(false);
  assert.deepEqual(commands, []);
  const first = midi.enable();
  emit({ type: "status", inputs: 1 });
  await first;
  emit({ type: "cc", source: "ios-1", channel: 0, controller: 64, value: 127 });
  emit(note(48));
  hidden(true);
  assert.deepEqual(events.map(e => [e.type, e.velocity ?? e.value]), [
    ["cc", 127], ["on", 80], ["cc", 0], ["off", 0],
  ]);
  host.dispatchEvent(new Event("pagehide"));
  hidden(false);
  assert.deepEqual(commands, ["start", "stop"]);
  emit(note(65));
  host.dispatchEvent(new Event("pageshow"));
  emit({ type: "status", inputs: 1 });
  emit(note(67));
  midi.dispose();
  emit(note(72));
  hidden(true);
  hidden(false);
  assert.deepEqual(commands, ["start", "stop", "start", "stop"]);
  assert.deepEqual(events.slice(4).map(e => [e.type, e.midi]), [["on", 67], ["off", 67]]);
});

test("native errors, suspend and close settle pending requests and allow clean retry", async () => {
  const { midi, emit, hidden, commands } = setup("android");
  const pending = midi.enable();
  emit({ type: "error" });
  assert.equal((await pending).error, "unavailable");
  const retry = midi.enable();
  hidden(true);
  assert.equal((await retry).enabled, false);
  hidden(false);
  const resumed = midi.enable();
  midi.dispose();
  assert.equal((await resumed).enabled, false);
  assert.deepEqual(commands, ["start", "stop", "start", "stop", "start", "stop"]);
});

test("Web MIDI reads anonymous inputs, filters messages, disconnects a single keyboard and cleans up", async () => {
  const one = { name: "private device", state: "connected", onmidimessage: null };
  const two = new EventTarget();
  const access = { inputs: new Map([["a", one]]), onstatechange: null };
  const { midi, events, statuses } = setup("browser", async options => {
    assert.deepEqual(options, { sysex: false });
    return access;
  });
  assert.deepEqual((await midi.enable()).inputs, ["MIDI 1"]);
  for (const data of [[0x90], [0xf8], [0xf0, 0, 0xf7], [0x90, 60, 1, 2], [0x90, 200, 1]]) one.onmidimessage({ data });
  assert.equal(events.length, 0);
  one.onmidimessage({ data: new Uint8Array([0x92, 63, 72]) });
  access.inputs.set("b", two);
  access.onstatechange();
  assert.equal(statuses.at(-1).inputs.length, 2);
  assert.equal(events.length, 1);
  const emit = (...data) => two.dispatchEvent(new MessageEvent("midimessage", { data }));
  emit(0x9f, 64, 34);
  one.state = "disconnected";
  access.onstatechange();
  assert.equal(one.onmidimessage, null);
  assert.deepEqual(events.at(-1), { ...note(63, 0, "midi-1", 2), type: "off" });
  emit(0x9f, 64, 0);
  assert.deepEqual(events.at(-1), { ...note(64, 0, "midi-2", 15), type: "off" });
  emit(0x9f, 49, 42);
  emit(0xbf, 123, 0);
  assert.equal(events.at(-1).type, "off");
  midi.dispose();
  emit(0x90, 74, 98);
  assert.equal(events.length, 6);
  assert.equal(access.onstatechange, null);
});

test("denial, timeout and a late browser grant never leave a request or listener behind", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let attempts = 0, grant;
  const { midi } = setup("browser", () => {
    if (++attempts === 1) return Promise.reject(new DOMException("denied", "NotAllowedError"));
    return new Promise(resolve => { grant = resolve; });
  });
  assert.equal((await midi.enable()).error, "denied");
  const next = midi.enable();
  t.mock.timers.tick(10001);
  assert.equal((await next).error, "timeout");
  const access = { inputs: new Map(), onstatechange: null };
  grant(access);
  await Promise.resolve();
  assert.equal(access.onstatechange, null);
  assert.equal(midi.getStatus().enabled, false);
  midi.dispose();
});

test("a subframe and an unsupported device cannot access MIDI", async () => {
  for (const kind of ["frame", "unsupported"]) {
    const { midi } = setup(kind, kind === "frame" ? () => assert.fail() : undefined);
    assert.equal(midi.getStatus().supported, false);
    assert.equal((await midi.enable()).error, "unsupported");
    midi.dispose();
  }
});
