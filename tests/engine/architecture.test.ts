import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { describe, it } from "node:test";

const engineRoot = join(process.cwd(), "src", "engine");
const forbiddenDependencies = [
  /from\s+["'][^"']*(?:\/|^)chain(?:\/|["'])/,
  /from\s+["'][^"']*(?:\/|^)features(?:\/|["'])/,
  /from\s+["'][^"']*(?:\/|^)realtime(?:\/|["'])/,
  /from\s+["'][^"']*(?:\/|^)components(?:\/|["'])/,
  /from\s+["'](?:socket\.io-client|react-router(?:-dom)?|@solana\/)/,
];

function engineSources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return engineSources(path);
    if (![".ts", ".tsx"].includes(extname(entry.name))) return [];
    return [path];
  });
}

describe("engine dependency boundary", () => {
  it("does not import Space application or transport layers", () => {
    for (const path of engineSources(engineRoot)) {
      const source = readFileSync(path, "utf8");
      for (const forbidden of forbiddenDependencies) {
        assert.doesNotMatch(
          source,
          forbidden,
          `${path} imports a host-only dependency`
        );
      }
    }
  });
});
