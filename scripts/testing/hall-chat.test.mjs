import { test } from "node:test";
import assert from "node:assert/strict";
import { addressedToGuide, stripAddress } from "../../src/features/chat/guideAddress.mjs";
import { localReply } from "../../src/features/chat/guideTips.mjs";
import {
  addressedDraft,
  hasPublicMessage,
  playerTag,
  splitMention,
} from "../../src/features/chat/mentions.mjs";

test("addressing a player never opts them into Guide inference, even under a reserved name", () => {
  for (const name of ["Kitten", "Котик", "小猫", "Orbit Kitten", "Котик, привет", "Kitten JR", "@Kitten"]) {
    const tag = playerTag(name);
    const draft = addressedDraft("Hello", tag);
    assert.equal(addressedToGuide(draft), false);
    assert.deepEqual(splitMention(draft), { tag, body: "Hello" });
  }
});

test("replies preserve the public draft when switching targets and respect the chat limit", () => {
  assert.deepEqual(splitMention("@Котик привет, как дела?"), { tag: "@Котик", body: "привет, как дела?" });
  assert.deepEqual(splitMention("@Orbit Kitten how do I play?"), {
    tag: "@Orbit Kitten",
    body: "how do I play?",
  });
  const draft = addressedDraft("Привет!", playerTag("Аня М."));
  assert.equal(draft, "@Аня М., Привет!");
  assert.equal(addressedDraft(draft, "@Котик"), "@Котик, Привет!");
  assert.equal(addressedDraft("@А", playerTag("Аня М."), "@А"), "@Аня М., ");
  assert.equal(addressedDraft("x".repeat(200), "@Max"), null);
  for (const tag of ["@Котик", "@Kitten", "@小猫"]) {
    const ask = addressedDraft("Hi", tag);
    assert.ok(addressedToGuide(ask));
    assert.equal(stripAddress(ask), "Hi");
    assert.equal(addressedDraft(ask, "@Ada"), "@Ada, Hi");
  }
});

test("selecting a recipient alone is not a public message", () => {
  for (const tag of ["@", "@Котик, ", "@Guest 10, ", "@«Kitten», "]) {
    assert.equal(hasPublicMessage(tag), false);
    assert.ok(hasPublicMessage(tag + "Hello!"));
  }
});

test("on-device tips remember the last destination and do not claim public visibility", () => {
  for (const [lang, question, followup, history] of [
    ["ru", "Где собирать грибы?", "Как туда попасть?", "История чата"],
    ["en", "Where are the mushrooms?", "Take me there", "Chat history"],
    ["zh", "在哪里采蘑菇？", "怎么去", "聊天记录"],
  ]) {
    const tip = localReply(question, lang);
    assert.equal(tip.action, "forest");
    assert.equal(localReply(followup, lang, tip.topic).action, "forest");
    assert.doesNotMatch(localReply(history, lang).message, /30|всему залу|public|大厅/);
    assert.equal(localReply("https://example.invalid", lang).topic, "unknown");
  }
  assert.equal(localReply("Пошути", "ru").topic, "joke");
});
