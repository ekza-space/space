import { strict as assert } from "node:assert";
import { it } from "node:test";
import { resolveLinkUrl } from "../../src/features/scenes/portal";
import { saveRoomBuilderSettings, saveRoomLocationPresets } from "../../src/features/world-builder/storage";

it("previews the actual portal host and rejects credentials or non-web targets", () => {
  assert.equal(resolveLinkUrl("example.test/room/4")?.host, "example.test");
  assert.equal(resolveLinkUrl("https://example.test:8443/a?b=9")?.host, "example.test:8443");
  assert.equal(resolveLinkUrl("http://localhost:7103")?.host, "localhost:7103");
  for (const text of ["javascript:alert(1)", "data:text/plain,hi", "https://a:b@example.test",
    "file:///tmp", "http://example.test", "https://example.\ntest", ""]) {
    assert.equal(resolveLinkUrl(text), null);
  }
});

it("the guest scene can start when WebView preferences cannot be written", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: { setItem() { throw new Error("QuotaExceededError"); } } },
  });
  try {
    assert.doesNotThrow(() => saveRoomBuilderSettings({ undoSteps: 10 }));
    assert.doesNotThrow(() => saveRoomLocationPresets([]));
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
