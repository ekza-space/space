import { MODEL } from "../../teachers/model.mjs";

// Shared connections may submit only temporary messages. No local paths,
// model settings, usage telemetry or database operations cross this boundary.
export function temporary(body, model = MODEL) {
  if (typeof body !== "string" || body.length > 24000) return;
  try {
    const { question, turns } = JSON.parse(body);
    if (
      typeof question !== "string" ||
      !question.trim() ||
      question.length > 2000 ||
      !Array.isArray(turns) ||
      turns.length > 4
    )
      return;
    const context = [];
    for (const item of turns) {
      if (
        typeof item.question !== "string" ||
        typeof item.answer !== "string" ||
        item.question.length > 2000 ||
        item.answer.length > 3000
      )
        return;
      context.push({ question: item.question, answer: item.answer });
    }
    return JSON.stringify({
      question,
      turns: context,
      model: "ollama:" + model,
      power: "standard",
      replyLength: { mode: "auto", tokens: 512 },
    });
  } catch {
    return;
  }
}
export async function forwardReply(response, job, send, guest) {
  send({ status: response.status });
  let pending = "";
  for await (const text of response.body.pipeThrough(new TextDecoderStream())) {
    if (job.signal.aborted) return;
    if (!guest) {
      send({ text });
      continue;
    }
    if (!response.ok) continue;
    pending += text;
    const rows = pending.split("\n");
    pending = rows.pop();
    for (const line of rows) {
      const event = JSON.parse(line);
      if (typeof event.text === "string") send({ text: JSON.stringify({ text: event.text }) + "\n" });
      else if (event.id === "temporary") send({ text: '{"id":"temporary"}\n' });
      else if (event.error) throw Error("Generation failed");
    }
  }
  send({ done: true });
}
