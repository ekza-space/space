import test from "node:test";
import assert from "node:assert/strict";
import { decodeVoice, localWhisper } from "./voice.mjs";

test("voice only accepts complete PCM16 samples between half a second and 90 seconds", () => {
  const body = (size, suffix = "") => JSON.stringify({ pcm: Buffer.alloc(size).toString("base64") + suffix });
  for (const size of [16000, 90 * 32000]) assert.equal(decodeVoice(body(size)).length, size);
  for (const value of ["", "null", "{}", body(15998), body(16001), body(16000, "?"), body(90 * 32000 + 2)])
    assert.equal(decodeVoice(value), undefined);
});

test("hosts without installed local Whisper stay text only", () => {
  assert.equal(localWhisper("no-such-fixture-environment"), undefined);
});
