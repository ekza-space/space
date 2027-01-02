// Optional smoke test with an existing Playwright installation. No server,
// accounts, platform keys, network access or device permissions required.
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { prepare } from "../prepare.mjs";
import { courses } from "../courses.mjs";

const { chromium, webkit } = await import(process.env.EKZA_PLAYWRIGHT || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const dir = await mkdtemp(join(root, ".smoke-"));
try {
  const { scriptHashes } = await prepare(dir);
  const csp = "default-src 'none'; script-src 'self' " + scriptHashes.join(" ") +
    "; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-src 'self'; connect-src 'none'";
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { executablePath: process.env.EKZA_CHROME } : {});
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 720 }, hasTouch: true });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
      await page.route("**/*", async r => {
        const url = new URL(r.request().url());
        if (url.origin === "https://kids.invalid") {
          if (url.pathname === "/") {
            return r.fulfill({ contentType: "text/html", body:
              '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
              csp + '"><main style="position:fixed;inset:0"></main>' });
          }
          if (["/index.js", "/courses.mjs"].includes(url.pathname) ||
              Array.from(courses.keys()).some(id => url.pathname === "/islands/" + id + ".js")) {
            return r.fulfill({ contentType: "application/javascript; charset=utf-8",
              body: await readFile(join(url.pathname.startsWith("/islands/") ? dir : root, url.pathname)) });
          }
        }
        errors.push("Unexpected request " + url.href);
        return r.abort();
      });
      const open = async (id, lang = "ru") => {
        await page.evaluate(async ({ id, lang }) => {
          window.cleanup?.();
          const { mount } = await import("/index.js");
          window.cleanup = mount(document.querySelector("main"), {
            id, lang, progress: JSON.parse(localStorage.getItem(id)),
            save(data) { localStorage.setItem(id, JSON.stringify(data)); },
            exit() { window.cleanup(); },
          });
        }, { id, lang });
        const lesson = page.frameLocator("iframe");
        await lesson.locator("button").first().waitFor({ state: "attached" });
        assert.equal(await lesson.locator("html").getAttribute("lang"), lang);
        assert.equal(await page.locator("iframe").getAttribute("sandbox"), "allow-scripts");
        return lesson;
      };
      try {
        await page.goto("https://kids.invalid/");
        for (const id of courses.keys()) {
          await open(id);
          console.log(engine.name(), id, "loaded");
        }
        const frame = page.frameLocator("iframe");
        for (const index of [7, 8, 5]) await frame.locator('[data-cell="' + index + '"]').tap();
        await frame.locator('[data-action="run"]').last().tap();
        await frame.locator('[data-action="next"]').waitFor();
        await page.waitForFunction(() => JSON.parse(localStorage.getItem("moon-mail"))?.stars === 1);
        await page.reload();
        await open("moon-mail", "en");
        await frame.locator('[data-action="next"]').waitFor();
        await open("counting-islands", "zh");
        await page.evaluate(() => window.cleanup());
        assert.equal(await page.locator("iframe").count(), 0);
        assert.deepEqual(errors, []);
        console.log(engine.name(), "passed completion, reload, language switch, dismissal");
      } catch (e) {
        console.error(errors.slice(0, 3));
        throw e;
      }
    } finally { await browser.close(); }
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
