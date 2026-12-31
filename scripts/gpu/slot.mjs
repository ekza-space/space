import { mkdirSync, rmdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Both Guide transports target a single local resource group per OS user.
// This prevents competing agents, it does not reserve unrelated Ollama clients.
export const slotDirectory = () => join(homedir(), ".ekza", "compute");

// The directory survives a hard kill. A second process may enter only after
// the operator checks the local backend and clears the abandoned reservation.
export async function withSlot(directory, operation) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const lock = join(directory, "slot-0.lock");
  mkdirSync(lock, { mode: 0o700 });
  let uncertain = false;
  try {
    return await operation(() => {
      uncertain = true;
    });
  } finally {
    if (!uncertain) rmdirSync(lock);
  }
}
