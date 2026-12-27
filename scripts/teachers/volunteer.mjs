import { MODEL } from "./model.mjs";
import { registrationFile } from "./registration.mjs";
// Distribution entry point bundled into ekza-education.cjs. No account credentials required.
import { contribute } from "./pool.mjs";

async function main() {
  const args = process.argv.slice(2);
  const [topic, model, duration = "60"] = args.filter((arg) => arg !== "--gpu");
  const minutes = Number(duration);
  if (
    !["agora", "math", "piano", "garden", "all"].includes(topic) ||
    model !== MODEL ||
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 480
  ) {
    console.log("Node 22+ · node ekza-education.cjs all " + MODEL + " [minutes, 1–480] [--gpu]");
    console.log(
      "Optional --gpu counts visible NVIDIA cards using per-server device tags. Raw hardware IDs stay local.",
    );
    console.log("Topics: agora, math, piano, garden or all. Only the approved Gemma 26B build is supported.");
    return;
  }
  const config = {
    model,
    grantFile: registrationFile("volunteer"),
    reportGpu: args.includes("--gpu"),
    baseURL: "http://127.0.0.1:11434",
    provider: "ollama",
    relay: "https://wss.ekza.io",
    maxTokens: 420,
    contextSize: 4096,
  };
  let timer,
    total = 0;
  const socket = await contribute(topic === "all" ? "agora" : topic, config, {
    extra: topic === "all" ? { math: "", piano: "", garden: "" } : {},
    code(pin) {
      console.log(
        "Ekza Education · " + topic + " · " + minutes + " min · one task at a time. Ctrl+C to stop.",
      );
      if (topic === "all" || topic === "agora")
        console.log("Sign in at https://space.ekza.io/space/1#compute-guide");
      console.log("Keep this code private. Link this machine inside a selected room within 5 minutes:", pin);
    },
    linked() {
      console.log("Linked. Your username and accepted contributions can appear on the public leaderboard.");
    },
    done() {
      console.log("Delivered:", ++total);
    },
    closed() {
      clearTimeout(timer);
      console.log("Session closed. Run again to reconnect.");
    },
  });
  socket.on("eduAdmission", (approved) =>
    console.log(
      approved
        ? "Approved for draft generation. Ekza reviews every answer."
        : "Operator review required. No learner questions will be sent until approval.",
    ),
  );
  const stop = () => socket.disconnect();
  timer = setTimeout(stop, minutes * 60000);
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
main().catch(() => {
  console.error(
    "Check that Ollama is running locally on 127.0.0.1:11434 and the approved gemma4:26b-a4b-it-q4_K_M build is installed. No models are downloaded automatically.",
  );
  process.exitCode = 1;
});
