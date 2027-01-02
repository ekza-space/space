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
    await page.locator("[data-song]").first().tap();
    const goal = page.locator('[data-midi][aria-current="step"]');
    const note = Number(await goal.getAttribute("data-midi"));
    await send("on", note - 12);
    await send("off", note - 12, 0);
    await page.locator('[role="progressbar"][aria-valuenow="1"]').waitFor();
    await page.getByRole("button", {name:"Послушать",exact:true}).tap();
    await page.getByRole("button", {name:"Стоп",exact:true}).tap();
    await back();
    await page.setViewportSize({width: 844, height: 390});
    await page.getByRole("button", {name:"2 октавы",exact:true}).tap();
    await page.locator("[data-song]").first().tap();
    await page.locator("[data-midi]").nth(23).waitFor();
    if (process.env.KIDS_QA) await page.screenshot({path: process.env.KIDS_QA + "/" + engine.name() + "-lesson.png"});
    await back();
    await back();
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
    assert.deepEqual(errors, []);
    console.log(engine.name(), "PASS offline Forest, MIDI, two octaves, echo, playlist, saves, lifecycle");
  } finally {
    if (errors.length) console.log(errors.slice(0,6));
    await b.close();
  }
}
