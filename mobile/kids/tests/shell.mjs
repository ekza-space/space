// Run against the exact generated www directory with an existing Playwright installation.
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { courses } from "../modules/islands/courses.mjs";
const { chromium, webkit } = await import(process.env.EKZA_PLAYWRIGHT || "playwright");
const forest = existsSync(new URL("../www/kids/forest.js", import.meta.url));
const base = "https://kids.invalid/";
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium ? { executablePath: process.env.EKZA_CHROME, args:["--enable-unsafe-swiftshader"] } : {});
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(7500);
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await page.route("**/*", route => {
      const url = route.request().url();
      if (!url.startsWith(base)) {
        errors.push("unexpected request " + url);
        return route.abort();
      }
      const path = fileURLToPath(new URL("../www/" + url.slice(base.length), import.meta.url));
      return route.fulfill({ path });
    });
    const tap = selector => page.locator(selector).tap();
    const open = id => tap(".course[data-start=" + id + "]");
    const back = async () => {
      if (forest && await page.locator("#stage[data-forest]").count()) {
        const before = await page.locator("[data-kids]").getAttribute("data-kids");
        assert.ok(await page.evaluate(() => window.kidsBack()));
        await page.waitForFunction(prev => document.querySelector("[data-kids]")?.dataset.kids !== prev, before);
      } else await tap("#leave");
    };
    const language = async code => {
      await tap("#language");
      await tap("[data-lang=" + code + "]");
    };
    await page.goto(base + "index.html");
    assert.equal(await page.locator("html").getAttribute("lang"), "ru");
    await page.locator(".course").first().waitFor();
    assert.equal(await page.locator(".course").count(), 6);
    for (const button of ["#progress","#language"]) {
      await tap(button);
      await tap("#privacy");
      assert.match(await page.locator("#sheet").innerText(),/Конфиденциальность/);
      assert.equal(await page.locator("#sheet a").count(),0);
      await tap("#close");
    }
    for (const id of courses.keys()) {
      await open(id);
      const frame = page.frameLocator("iframe");
      await frame.locator("button").first().waitFor({ state:"attached" });
      assert.equal(await frame.locator("html").getAttribute("lang"), "ru");
      assert.equal(await page.locator("iframe").getAttribute("sandbox"), "allow-scripts");
      await back();
      assert.equal(await page.locator("iframe").count(), 0);
    }
    await open("piano");
    if (forest) {
      await tap('[data-place="free"]');
      for (const n of [60,62,64,65,67,69,71]) await tap('[data-midi="' + n + '"]');
      await page.waitForFunction(() => JSON.parse(localStorage.getItem("ekza.kids.local.v1/piano"))?.stars === 1);
      await back();
      await back();
      await page.reload();
      await tap(".resume");
      await page.locator('[data-kids="home"]').waitFor();
      await back();
    } else {
      await tap('[data-note="0"]');
      await back();
      await page.reload();
      await tap(".resume");
      assert.match(await page.locator(".piano-prompt").innerText(), /Ре/);
      await tap('[data-note="2"]');
      await page.locator(".piano-prompt strong").filter({hasText: "Ми"}).waitFor();
      await tap('[data-note="4"]');
      await page.locator(".piano-earned").waitFor();
      await back();
    }
    assert.equal((await page.locator("#progress").innerText()).trim(), "1");
    await language("zh");
    await open("counting-islands");
    const frame = page.frameLocator("iframe");
    await frame.locator("button").first().waitFor({ state: "attached" });
    assert.equal(await frame.locator("html").getAttribute("lang"), "zh");
    await back();
    await language("en");
    await page.reload();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    assert.equal((await page.locator("#progress").innerText()).trim(), "1");
    for (const [width, height] of [[320,550],[640,280],[820,1180],[1024,768]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(() => document.querySelectorAll(".course").length === 6);
      const fits = await page.evaluate(() => Array.from(document.querySelectorAll(".course")).every(c => {
        const r = c.getBoundingClientRect();
        return r.height > 55 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
      }));
      assert.ok(fits, "tiles fit " + width + "x" + height);
      await open("piano");
      if (forest) {
        await page.locator('[data-kids="home"]').waitFor();
        assert.equal(await page.locator("[data-place]").count(), 6);
      } else assert.equal(await page.locator(".piano-white").count(), 7);
      await back();
    }
    // No rendering or avatar assets on the flat library screen.
    assert.equal(await page.locator("script[src='world.js']").count(), 0);
    await page.setViewportSize({width:375,height:720});
    await tap("#explore");
    await page.locator('#world[aria-busy="false"]').waitFor();
    assert.equal(await page.locator(".island-gate").count(), 6);
    await page.locator(".island-gate").nth(2).tap();
    await page.locator(forest ? '[data-kids="home"]' : ".piano-lesson").waitFor();
    assert.equal(await page.locator("#earned .won").count(), 1);
    await back();
    await page.locator(".island-enter[data-game=piano]").waitFor();
    await page.setViewportSize({width:740,height:355});
    await page.locator(".island-gate").nth(1).tap();
    await frame.locator("button").first().waitFor({state:"attached"});
    await back();
    await page.locator(".island-enter[data-game=counting-islands]").waitFor();
    await tap(".island-back");
    assert.equal(await page.locator("canvas").count(), 0);
    await tap("#explore");
    await page.locator('#world[aria-busy="false"]').waitFor();
    await tap(".island-back");
    assert.equal(await page.locator(".course").count(), 6);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "all games, RU/EN/ZH, offline, rotation, piano checkpoint, 3D entry, return to portal and cleanup passed");
  } finally {
    if (errors.length) console.log(errors.slice(0,4));
    await browser.close();
  }
}
