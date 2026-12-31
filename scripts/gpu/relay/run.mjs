import { online } from "./host.mjs";
const [root, port, configFile, historyOption, ...extra] = process.argv.slice(2);
if (!root || !port || !configFile || extra.length)
  throw Error("Usage: node run.mjs KEPOS_ROOT PORT DEVICE_FILE [--desktop-history]");
await online(root, port, configFile, { historyOption });
