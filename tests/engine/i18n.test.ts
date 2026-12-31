import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { languages, resolveLanguage, translate } from "../../src/i18n";
import catalog from "../../src/i18n/messages.json";

describe("language selection and messages", () => {
  it("uses the first supported language, including regional device tags", () => {
    assert.equal(resolveLanguage("en", ["zh-CN"]), "en");
    assert.equal(resolveLanguage(null, ["fr-FR", "zh-Hans-CN", "ru"]), "zh");
    assert.equal(resolveLanguage("unsupported", ["RU_ru"]), "ru");
    assert.equal(resolveLanguage(null, []), "en");
  });

  it("keeps dynamic values intact across languages", () => {
    assert.equal(translate("en", "Битва башен"), "Tower Duel");
    assert.equal(translate("zh", "Битва башен"), "双塔对决");
    assert.equal(translate("ru", "Битва башен"), "Битва башен");
    assert.equal(translate("zh", "Space #{0} · {1}", 15, "玩家 $& {0}"), "空间 #15 · 玩家 $& {0}");
    assert.equal(translate("zh", "x²"), "x²");
  });

  it("has both translations for each source and preserves all placeholders", () => {
    const slots = (text: string) => (text.match(/\{\d+\}/g) ?? []).sort();
    for (const [source, translations] of Object.entries(catalog)) {
      const expected = Object.keys(languages).filter(lang => lang !== (/[а-яё]/i.test(source) ? "ru" : "en"));
      assert.deepEqual(Object.keys(translations).sort(), expected.sort(), source);
      for (const text of Object.values(translations)) {
        assert.ok(text.trim().length, source);
        assert.deepEqual(slots(text), slots(source), source);
      }
    }
  });
});
