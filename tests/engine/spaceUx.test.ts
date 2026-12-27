import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { spaceCollectionLoadErrorMessage } from "../../src/chain/space/loadError";
import { loadSpaceCollection } from "../../src/chain/space/loadCollection";

const source = (relativePath: string) =>
  readFileSync(join(process.cwd(), relativePath), "utf8");

describe("Space UI failure and HUD states", () => {
  it("does not mislabel an RPC refusal as a missing collection", async () => {
    const message = spaceCollectionLoadErrorMessage(
      '403 : {"error":{"message":"Access forbidden"}}'
    );
    assert.match(message, /Solana Devnet refused/i);
    assert.match(message, /not a collection initialisation result/i);
    assert.doesNotMatch(message, /\{"error"/);

    let spacesRequested = false;
    const missing = await loadSpaceCollection(
      async () => null,
      async () => {
        spacesRequested = true;
        throw new Error("403 Access forbidden");
      }
    );
    assert.deepEqual(missing, { config: null, spaces: [] });
    assert.equal(spacesRequested, false, "must skip getProgramAccounts without config");

    const mintSource = source("src/components/mint/MintPage.tsx");
    assert.match(mintSource, /config === null && !loadError/);
    assert.match(mintSource, />\s*\{tr\("Retry"\)\}\s*</);
    assert.match(mintSource, /role="alert"/);
  });

  it("keeps chat and current-space status in one non-overlapping stack", () => {
    const appSource = source("src/components/ekza.tsx");
    const chatSource = source("src/components/ChatPanel.tsx");
    const statusSource = source("src/components/SpaceStatusBar.tsx");

    assert.match(
      appSource,
      /data-ekza-hud-stack[\s\S]*?\{chatPanel\}[\s\S]*?\{spaceStatusBar\}/
    );
    assert.match(chatSource, /embedded \? "w-full" : "fixed bottom-4 left-4/);
    assert.match(statusSource, /placement === "stack" && "relative w-full"/);
    assert.match(statusSource, /Current space/);
    assert.match(statusSource, /tr\("Space #\{0\} · \{1\}", spaceId, spaceName\)/);
    assert.match(appSource, /mobileUi && !roomDesignerOpen && !gameplayBlocked && \(\s*<MobileControls/);
    assert.match(appSource, /!gameplayBlocked && !chatTyping && !roomDesignerOpen/);
    assert.doesNotMatch(chatSource, /autoFocus/);
    assert.match(appSource, /useBuilderPanel\(roomDesignerOpen\)/);
    assert.match(appSource, /editingRoom = roomDesignerOpen && !!RoomDesignerPanel/);
    assert.match(
      appSource,
      /mobileUi && !roomDesignerOpen &&[\s\S]*bottom-\[calc\(env\(safe-area-inset-bottom\)\+9rem\)\]/
    );
    assert.match(
      appSource,
      /mobileUi && roomDesignerOpen &&[\s\S]*top-\[calc\(env\(safe-area-inset-top\)\+0\.75rem\)\]/
    );
  });
});
