// Optional local smoke. Requires the Kepos CLI and an installed Ollama model.
// No network beyond loopback. Each turn uses a new process and server checkpoint.
import assert from "node:assert/strict";
import { createEncounter } from "./encounter.mjs";

const profile = {
  name: "Лира",
  role: "Слушает песни ветра",
  goal: "Найти волшебный лес и отыскать фонарь",
  style: "storyteller",
  drive: "learn",
  empathy: 65,
  resolve: 70,
  curiosity: 90,
  avatar: "kitten",
};
const run = createEncounter({ model: process.env.EKZA_MODEL || "gemma3:4b" });
let snapshot;
for (const [action, message, revision, trust, tension] of [
  ["help", "Привет! Меня зовут Ветерок. У меня есть карта тропы в лес.", 2, 62, 12],
  ["ask", "Как меня зовут?", 4, 67, 10],
]) {
  const reply = await run({ profile, lang: "ru", action, message, snapshot });
  assert.equal(reply.engine, "kepos", "Check the local kepos-npc path, Ollama model and reply format.");
  assert.deepEqual([reply.trust, reply.tension], [trust, tension]);
  assert.ok(reply.inputTokens > 0 && reply.outputTokens > 0);
  snapshot = reply.snapshot;
  const state = JSON.parse(snapshot);
  assert.equal(state.format, "kepos.npc/1");
  assert.equal(state.revision, revision);
  assert.equal(state.recent.at(-2).reply, message);
  assert.equal(state.recent.at(-1).reply, reply.answer);
  console.log(profile.name, reply.answer, reply.model, reply.inputTokens, reply.outputTokens);
}
