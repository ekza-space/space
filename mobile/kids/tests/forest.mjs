// Run against the generated library. Exercise both native transports and fail on any external request.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const { chromium, webkit } = await import(process.env.EKZA_PLAYWRIGHT || "playwright");
const base = "https://kids.invalid/";
for (const engine of [chromium, webkit]) {
  const b = await engine.launch(engine === chromium ? { executablePath: process.env.EKZA_CHROME, args: ["--enable-unsafe-swiftshader"] } : {});
  const errors = [];
  try {
    const page = await b.newPage({ viewport: { width: 390, height: 794 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(6500);
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await page.route("**/*", route => {
      const url = route.request().url();
      if (!url.startsWith(base)) {
        errors.push("external " + url);
        return route.abort();
      }
      return route.fulfill({ path: fileURLToPath(new URL("../www/" + url.slice(base.length), import.meta.url)) });
    });
    await page.addInitScript(ios => {
      window.commands = [];
      const bridge = { postMessage(command) {
        window.commands.push(command);
        if (command === "start") window.dispatchEvent(new CustomEvent("ekza-midi",
          { detail: { type: "status", inputs: 1 } }));
      } };
      if (ios) Object.defineProperty(window, "webkit", { value: { messageHandlers: { ekzaMidi: bridge } } });
      else window.ekzaMidi = bridge;
    }, engine === webkit);
    const open = async () => {
      await page.locator('.course[data-start="piano"]').tap();
      await page.locator('[data-kids="home"]').waitFor();
    };
    const back = async () => {
      const prev = await page.locator("[data-kids]").getAttribute("data-kids");
      assert.ok(await page.evaluate(() => window.kidsBack()));
      await page.waitForFunction(prev => document.querySelector("[data-kids]")?.dataset.kids !== prev, prev);
    };
    const visit = async place => page.locator('[data-place="' + place + '"]').tap();
    const send = async (type, midi, velocity = 96) => page.evaluate(detail =>
      window.dispatchEvent(new CustomEvent("ekza-midi", { detail })),
      { type, midi, velocity, source: "usb1", channel: 0 });
    await page.goto(base + "index.html");
    assert.equal(await page.locator("script[src*=forest]").count(), 0);
    await open();
    if (process.env.KIDS_QA) await page.screenshot({path: process.env.KIDS_QA + "/" + engine.name() + "-forest.png"});
    assert.equal(await page.locator("[data-place]").count(), 6);
    await page.getByRole("button", { name: "К играм", exact: true }).waitFor();
    assert.equal(await page.locator("[data-open-parents]").count(), 0);
    assert.equal(await page.locator("a").count(), 0);
    assert.equal(await page.evaluate(() => window.ForestPiano.songs), 24);
    await page.locator("button[data-connected]").tap();
    await page.locator('button[data-connected="true"]').waitFor();
    await visit("free");
    await send("on", 48);
    await send("on", 64);
    await page.locator('[data-explored="2"]').waitFor();
    await send("off", 48, 0);
    await send("on", 64, 0);
    for (const n of [50, 53, 55, 57, 59]) {
      await send("on", n);
      await send("off", n, 0);
    }
    await page.locator('[data-explored="7"]').waitFor();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("ekza.kids.local.v1/piano"))?.stars === 1);
    await back();
    await visit("songs");
    const seen = new Set();
    const button = name => page.getByRole("button", { name, exact: true });
    for (const range of ["1 октава", "2 октавы"]) {
      const wide = range === "2 октавы";
      await button(range).tap();
      while (true) {
        const ids = await page.locator("[data-song]").evaluateAll(cards => cards.map(c => c.dataset.song));
        assert.ok(ids.length, "each page contains lessons");
        for (const id of ids) {
          assert.ok(!seen.has(id), "unique lesson and working pagination");
          seen.add(id);
          await page.locator('[data-song="' + id + '"]').tap();
          if (wide && page.viewportSize().width < 600) {
            await page.getByText("Поверни телефон", {exact: true}).waitFor();
            await page.setViewportSize({width: 844, height: 390});
            await page.locator("[data-midi]").nth(23).waitFor();
            if (process.env.KIDS_QA) await page.screenshot({path: process.env.KIDS_QA + "/" + engine.name() + "-lesson.png"});
          }
          const goal = page.locator('[data-midi][aria-current="step"]');
          await goal.waitFor();
          if (seen.size === 1) {
            const note = Number(await goal.getAttribute("data-midi"));
            await send("on", note - 12);
            await send("off", note - 12, 0);
            await page.locator('[role="progressbar"][aria-valuenow="1"]').waitFor();
          }
          await button("Послушать").tap();
          await button("Стоп").tap();
          await back();
        }
        const next = button("Следующая страница");
        if (!await next.count() || !await next.isEnabled()) break;
        await next.tap();
      }
    }
    assert.equal(seen.size, await page.evaluate(() => window.ForestPiano.songs));
    await back();
    for (const [section, games] of [
      ["hearing", ["guess", "higher"]], ["memory", ["repeat", "pairs"]],
      ["rhythm", ["jump", "length", "strength"]], ["home", ["alphabet"]],
    ]) {
      if (section !== "home") await visit(section);
      for (const game of games) {
        await visit(game);
        await page.locator('[data-game="' + game + '"]').waitFor();
        await back();
      }
      if (section !== "home") await back();
    }
    await visit("rhythm");
    await visit("echo");
    await page.locator('[data-pad="echo"]').tap();
    await page.locator('[data-pad="echo"]:disabled').waitFor();
    await page.locator('[data-pad="echo"]:enabled').waitFor({timeout:11000});
    await back();
    await back();
    await back();
    await page.locator("#home").waitFor();
    assert.deepEqual(await page.evaluate(() => window.commands), ["start","stop"]);
    await page.reload();
    await open();
    await visit("free");
    await page.locator("[data-game=free]").waitFor();
    await back();
    await back();
    assert.equal((await page.locator("#progress").innerText()).trim(), "1");
    // Replace the test session with a v1.0 checkpoint, as if updating in place.
    const previous = {version: 1, stars: 2, steps: [3, 3, 1]};
    await page.evaluate(value => localStorage.setItem("ekza.kids.local.v1/piano", JSON.stringify(value)), previous);
    await page.reload();
    await open();
    await visit("free");
    for (const n of [60, 62, 64, 65, 67, 69, 71]) await page.locator('[data-midi="' + n + '"]').tap();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("ekza.kids.local.v1/piano"))?.forest?.earned.length === 1);
    await back();
    await back();
    await page.reload();
    const updated = await page.evaluate(() => JSON.parse(localStorage.getItem("ekza.kids.local.v1/piano")));
    assert.equal(updated.stars, previous.stars);
    assert.deepEqual(updated.steps, previous.steps);
    assert.deepEqual(updated.forest.earned, ["free"]);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "PASS offline Forest, MIDI, all lessons and games, rotation, v1.0 progress, lifecycle");
  } finally {
    if (errors.length) console.log(errors.slice(0,6));
    await b.close();
  }
}
