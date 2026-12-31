import assert from "node:assert/strict";
import { test } from "node:test";
import { createGuideBrain } from "../characters/guide-brain.mjs";

const model = "gemma3:4b";
const installed = { name: model, size: 1024, digest: "a".repeat(64) };
const completed = {
  model,
  done: true,
  prompt_eval_count: 81,
  eval_count: 25,
  response: JSON.stringify({ say: "Мур! Назовём его Сатурн?", action: "map", inputTokens: 111 }),
};

function local({ tag, info, reply } = {}) {
  const calls = [];
  const brain = createGuideBrain({
    model,
    request: async (url, options) => {
      calls.push({ url, options });
      if (url.pathname === "/api/tags") return Response.json({ models: [{ ...installed, ...tag }] });
      if (url.pathname === "/api/show") return Response.json({ capabilities: ["completion"], ...info });
      return Response.json({ ...completed, ...reply });
    },
  });
  return { calls, brain };
}

test("hall onboarding is localized, grounded in existing destinations and independent of a GPU", async () => {
  const { brain, calls } = local();
  const topics = [
    ["hello", "planets", "Привет!", "Who are you?", "你好"],
    ["start", "map", "Что тут делать?", "I'm new!", "新手帮助"],
    ["map", "map", "Куда идти?", "Where is the map?", "地图在哪？"],
    ["planets", "planets", "Как зайти в комнату?", "Where can I rent?", "我想租房间"],
    ["furnish", "planets", "Как обустроить комнату?", "Where can I place furniture?", "怎么布置房间？"],
    ["servers", "servers", "Как зайти к другу?", "How do I join a friend?", "怎么用邀请码？"],
    ["games", "games", "Во что поиграть?", "What games are there?", "玩什么？"],
    ["forest", "forest", "Где собирать грибы?", "How do I visit Fablewood?", "去哪里采蘑菇？"],
    ["piano", "piano", "Где рояль?", "Can I play piano?", "钢琴在哪里？"],
    ["chess", "chess", "Как играть в шахматы?", "Chess club?", "国际象棋"],
    ["nightshift", "nightshift", "Кот с винтовкой?", "Nightshift?", "射击游戏"],
    ["garden", "garden", "Как вырастить дерево?", "Where is the garden?", "我想种树"],
    ["characters", "characters", "Как создать героя?", "How do I make a character?", "创建角色"],
    ["compute", "compute", "Где подключить видеокарту?", "Where is the server room?", "怎么接入显卡"],
    ["credits", "characters", "Как получить кредиты?", "Can I earn credits?", "如何获得积分？"],
    ["chat", undefined, "Как тут общаться в чате?", "How do I talk to you?", "怎么发消息？"],
    ["history", undefined, "Ты сохраняешь сообщения?", "Do you save chat history?", "保存聊天记录吗？"],
    ["controls", undefined, "Как ходить?", "How do I move?", "怎么移动？"],
    ["avatar", undefined, "Как сменить аватар?", "Where are skins?", "怎么换角色？"],
  ];
  for (const [topic, action, ru, en, zh] of topics) {
    for (const [lang, message] of [
      ["ru", "Котик, " + ru],
      ["en", "@Kitten " + en],
      ["zh", "@小猫，" + zh],
    ]) {
      const row = await brain({ message, lang });
      assert.equal(row.topic, topic, message);
      assert.equal(row.action, action, message);
      assert.match(row.message, { ru: /[а-яё]/i, en: /[a-z]/i, zh: /[\p{Script=Han}]/u }[lang]);
      assert.ok(row.message.length <= 260);
      assert.equal(row.model, undefined);
    }
  }
  assert.equal(calls.length, 0);
});

test("short follow-ups use this visitor's last topic without keeping state in the shared brain", async () => {
  const brain = createGuideBrain();
  const history = [{ topic: "planets" }, { topic: "forest" }];
  const question = { message: "@Котик Как туда попасть?", lang: "ru" };
  assert.equal((await brain({ ...question, history })).action, "forest");
  assert.equal((await brain(question)).action, "map");
  assert.equal((await brain({ lang: "ru", message: "@Котик А ещё?", history })).action, "garden");
  assert.equal(
    (await brain({ lang: "en", message: "@Kitten What next?", history: history.slice(0, 1) })).topic,
    "furnish"
  );
});

test("free conversation uses local checked Ollama, scoped history and trusted usage only", async () => {
  const { brain, calls } = local();
  const history = Array.from({ length: 5 }, (_, i) => ({
    question: "@Котик вопрос " + i,
    answer: "ответ " + i,
    visit: "private",
    ticket: "secret",
  }));
  const result = await brain({ lang: "ru", message: "@Котик Придумай имя для тигра", history });
  assert.deepEqual(result, {
    topic: "conversation",
    message: "Мур! Назовём его Сатурн?",
    model,
    inputTokens: 81,
    outputTokens: 25,
  });
  assert.deepEqual(
    calls.map((c) => c.url.pathname),
    ["/api/tags", "/api/show", "/api/generate"]
  );
  for (const { url, options } of calls) {
    assert.equal(url.origin, "http://127.0.0.1:11434");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.headers?.Authorization, undefined);
  }
  const task = JSON.parse(calls.at(-1).options.body);
  assert.equal(task.model, model);
  assert.equal(task.stream, false);
  assert.deepEqual(JSON.parse(task.prompt), {
    question: "Придумай имя для тигра",
    history: [1, 2, 3, 4].map((i) => ({ question: "вопрос " + i, answer: "ответ " + i })),
  });
});

test("no cloud substitutions, fabricated usage or links in the public room", async () => {
  const turn = { lang: "en", message: "@Kitten How are you?" };
  assert.throws(() => createGuideBrain({ model: "gemma3:cloud" }), /Invalid/);
  const offline = await createGuideBrain()(turn);
  assert.equal(offline.topic, "offline");
  for (const config of [{ tag: { remote_host: "remote" } }, { info: { cloud: true } }]) {
    const { brain, calls } = local(config);
    assert.deepEqual(await brain(turn), offline);
    assert.ok(!calls.some((c) => c.url.pathname === "/api/generate"));
  }
  for (const reply of [
    { done: false },
    { model: "unexpected" },
    { done_reason: "length" },
    { prompt_eval_count: 4100 },
    { eval_count: 2000 },
    { eval_count: 0.1 },
  ])
    assert.deepEqual(await local({ reply }).brain(turn), offline);
  for (const say of [
    "https://example.com",
    "example.org",
    "1.2.3.4",
    "a@b",
    "<script>",
    "go\u202enow",
    "密码",
    "a".repeat(261),
    "Я арендовал тебе студию",
    "I already sent 1000 coins",
    "我已经打开房间",
  ]) {
    const { brain } = local({ reply: { response: JSON.stringify({ say }) } });
    const row = await brain(turn);
    assert.equal(row.topic, "filtered");
    assert.equal(row.action, undefined);
    assert.ok(!row.message.includes(say));
    assert.equal(row.inputTokens, completed.prompt_eval_count);
  }
});
