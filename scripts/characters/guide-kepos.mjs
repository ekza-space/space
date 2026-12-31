import { withKepos } from "./encounter.mjs";

// The public guide remembers only the transcript selected by HallGuide for
// this visitor and this visit. Replay it in a fresh scene so forgetting,
// expiry, disconnects and restarts need no second copy of the conversation.
const settings = {
  ru: [
    "Зал порталов Ekza Space. Открытый разговор с гостем.",
    "Гость",
    "Ответь гостю по-русски одной-двумя фразами. Если просит историю или шутку, сразу расскажи её.",
  ],
  en: [
    "Ekza Space Portal Hall. Public conversation with a visitor.",
    "Visitor",
    "Answer visitorMessage in one or two short sentences in English. Tell a requested story or joke right away.",
  ],
  zh: [
    "Ekza Space 传送门大厅。与访客公开聊天。",
    "访客",
    "请用一两句简体中文回复访客的最新留言。直接讲出所要求的故事或笑话，限五十字。",
  ],
};
const kitten = {
  name: "Orbit Kitten",
  role: "A playful cat welcoming visitors to Ekza Space",
  goal: "Help the visitor feel at home and discover the worlds they would enjoy",
  style: "concise",
  behavior: { drive: "bond", empathy: 95, resolve: 55, curiosity: 88 },
};

export function playGuide(binary, lang, job, infer) {
  const [setting, name, language] = settings[lang];
  const scene = { setting, participants: [kitten, { name, role: name }] };
  const { history, question } = JSON.parse(job.prompt);
  const clean = (text) => text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ").trim();
  return withKepos(
    binary,
    async (call, signal) => {
      await call({ op: "open", scene });
      const observe = (actor, reply) =>
        call({
          op: "observe",
          actor,
          target: 1 - actor,
          action: actor ? "ask" : "help",
          reply,
        });
      for (const pair of history) {
        const asked = clean(pair.question);
        const answered = clean(pair.answer);
        if (!asked || !answered) continue;
        await observe(1, asked);
        await observe(0, answered);
      }
      await observe(1, clean(question));
      const { ticket, prompt } = await call({ op: "prepare", actor: 0, stimulus: "" });
      const { self, others, recent } = JSON.parse(prompt.user);
      const { reply, action, target } = prompt.schema.properties;
      const raw = await infer(
        {
          system: [prompt.system, job.system, language].join(" "),
          prompt: JSON.stringify({
            setting,
            self,
            visitor: others[0],
            dialogue: recent
              .slice(0, -1)
              .map(({ interaction, reply }) =>
                interaction.actor === 1 ? { visitor: reply } : { you: reply }
              ),
            visitorMessage: recent.at(-1).reply,
            language,
          }),
          // Small models give more relevant answers when they select speech
          // before deciding on the social action.
          format: {
            ...prompt.schema,
            properties: { reply: { ...reply, maxLength: 240 }, action, target },
            required: ["reply", "action", "target"],
          },
          options: job.options,
        },
        signal
      );
      if (typeof raw !== "string" || Buffer.byteLength(raw) > 8192) return;
      const { event } = await call({ op: "commit", ticket, raw });
      // The Rust engine validates the choice. A social action is never an
      // actionable link to a world or a command in the public room.
      if (event.interaction.actor === 0 && event.interaction.target === 1) return event.reply;
    },
    18_000
  );
}
