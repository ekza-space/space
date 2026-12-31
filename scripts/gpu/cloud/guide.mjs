import { manifestDigest } from "../../characters/guide-device.mjs";
import { MODEL, BUILD } from "../../teachers/model.mjs";
import { inRange, profile } from "../../characters/compute-client.mjs";

export const guideManifest = manifestDigest(MODEL, BUILD);
const invalid = () => Error("Invalid cloud Guide response");

// The cloud endpoint has one pinned model and one response schema. No model
// options, caller URL, local identity, budget, or registration key in the job.
function payload(job) {
  if (
    job?.model !== MODEL ||
    typeof job.system !== "string" ||
    !job.system ||
    typeof job.prompt !== "string" ||
    !job.prompt ||
    Buffer.byteLength(job.system) > 5000 ||
    Buffer.byteLength(job.prompt) > 16000
  )
    throw invalid();
  return { profile, manifest: guideManifest, system: job.system, prompt: job.prompt };
}

function checked({ manifest, result } = {}) {
  if (
    manifest !== guideManifest ||
    result?.model !== MODEL ||
    result.done !== true ||
    !inRange(result.prompt_eval_count, 1, 4096) ||
    !inRange(result.eval_count, 1, 192) ||
    typeof result.response !== "string" ||
    Buffer.byteLength(result.response) > 8192
  )
    throw invalid();
  // The common Compute agent validates the actual NPC decision before /finish.
  const { model, done, response, prompt_eval_count, eval_count } = result;
  return { result: { model, done, response, prompt_eval_count, eval_count } };
}

// Handler contract for a pre-warmed Guide device. The hosting runtime must
// independently check the installed build using the same pinned guide device.
export async function handleGuideInput(input, device, signal) {
  if (input?.profile !== profile || input.manifest !== guideManifest) throw invalid();
  const { system, prompt } = payload({ model: MODEL, system: input.system, prompt: input.prompt });
  const { result } = await device.run({ model: MODEL, system, prompt }, signal);
  return { manifest: guideManifest, ...checked({ manifest: guideManifest, result }) };
}

// This pilot permits only an isolated synthetic workload. A permit is consumed
// before submission even if the request times out and its billing is unknown.
export function cloudGuide({ provider, maxAttempts, workload }) {
  if (
    workload !== "synthetic-kitten" ||
    !inRange(maxAttempts, 1, 10) ||
    typeof provider?.generate !== "function"
  )
    throw Error("Cloud pilot not authorized");
  let busy = false;
  let submitted = 0;
  let completed = 0;
  const available = () => !busy && submitted < maxAttempts;
  return {
    available,
    async warm() {
      if (!available()) throw Object.assign(Error("No cloud slot"), { code: "EBUSY" });
    },
    usage: () => ({ submitted, completed, remaining: maxAttempts - submitted }),
    async run(job, signal) {
      signal.throwIfAborted();
      const input = payload(job);
      if (!available()) throw Error("No cloud slot");
      busy = true;
      submitted++;
      try {
        const deadline = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
        const response = await provider.generate(input, deadline);
        deadline.throwIfAborted();
        const value = checked(response);
        completed++;
        return value;
      } finally {
        busy = false;
      }
    },
  };
}
