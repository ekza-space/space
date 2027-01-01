// Trusted local clones only. Game code is read as data from pinned git objects.
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { withPortalServer } from "./testing/portal-server.mjs";

const { values } = parseArgs({ options: { repo: { type: "string", multiple: true } } });
await withPortalServer(async ({ url, mirror }) => {
  console.log("Open", url + "/space/1#games");
  console.log("Press Enter to refresh the mirror after a review. Press Ctrl+C to stop.");
  await new Promise(resolve => {
    const input = createInterface({ input: process.stdin });
    const stop = () => { input.close(); resolve(); };
    input.on("line", () => {
      try { mirror(); }
      catch { console.warn("Refresh failed. Keeping the last verified catalog."); }
    });
    input.once("SIGINT", stop);
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
}, { repos: values.repo, allowEmpty: true });
