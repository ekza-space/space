// Run from the Space repository root after npm run mobile:offline. No web server or cached profile.
import assert from "node:assert/strict";
import { playRadar } from "./testing/radar.mjs";
import { playTowers } from "./testing/towers.mjs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const { chromium, webkit } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright-core",
);
const isWebKit = process.argv.includes("--webkit");
const browser = await (isWebKit ? webkit : chromium).launch(
  isWebKit
    ? {}
    : {
        executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
        args: process.env.ACADEMY_VULKAN
          ? ["--enable-gpu", "--use-gl=angle", "--use-angle=vulkan", "--disable-vulkan-surface", "--enable-features=Vulkan"]
          : ["--enable-unsafe-swiftshader"],
      },
);
try {
  // WebKit's offline flag also blocks file URLs. Intercept every HTTP request.
  const page = await browser.newPage({
    offline: !isWebKit,
    locale: "ru-RU",
    hasTouch: true,
    viewport: { width: 393, height: 852 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("websocket", (socket) => errors.push(socket.url()));
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url());
    return route.abort();
  });
  const app = pathToFileURL("mobile/offline/worlds.html").href;
  const tap = (name) => page.getByRole("button", { name, exact: true }).tap();
  const ready = async () => {
    await page.locator("canvas").first().waitFor();
    await page.locator(".local-opening").waitFor({ state: "detached" });
    assert.equal(
      await page
        .locator("canvas")
        .first()
        .evaluate((c) => !!c.getContext("webgl2")),
      true,
    );
  };
  await page.goto(app);
  await page.getByText("Шахматы", { exact: true }).tap();
  await ready();
  assert.equal(await page.getByText("Клуб", { exact: true }).count(), 0);
  await tap("Партии");
  assert.equal(await page.getByText("Весь архив", { exact: true }).count(), 0);
  await tap("Закрыть");
  await tap("Музей");
  await tap("2021");
  await tap("Смотреть партию");
  await tap("Ключевой момент");
  await page.getByText("17… Kf8").waitFor();
  await tap("Финал");
  await page.getByText("19. Nh7#").waitFor();
  assert.equal(await page.locator(".mu-invite, .mu-root nav").count(), 0);
  await tap("В зал");
  await tap("К задачам");
  await tap("Вдвоём");
  for (const key of "e2e4e7e5") await page.keyboard.press(key);
  await page.getByText("1… e5").waitFor();
  await tap("К задачам");
  await tap("Вдвоём");
  await tap("Блиц");
  await page.getByText("5 мин без добавления").tap();
  await tap("Ближе");
  assert.equal(await page.locator(".ch-voice").count(), 0);
  await page.getByRole("timer").waitFor();
  for (const key of "d2d4") await page.keyboard.press(key);
  await page.locator('.ch-clocks span:nth-child(2)[data-active="true"]').waitFor();
  await tap("К задачам");
  await tap("Рояль");
  await tap("Библиотека");
  await page.getByRole("searchbox").fill("Гамма До мажор");
  await page.locator(".vp-results button").first().tap();
  await page.locator(".vp-paper canvas.is-ribbon").waitFor();
  await page.locator(".vp-loop button").first().tap();
  await page.locator(".ac-tools input").fill("1");
  await page.locator(".vp-loop button").nth(1).tap();
  await page.locator(".ac-modes select").selectOption("left");
  await page.reload();
  await ready();
  await page.getByText("Гамма До мажор", {exact:true}).first().waitFor();
  assert.equal(await page.locator(".ac-modes select").inputValue(), "left");
  await tap("Ноты");
  assert.match(await page.locator(".vp-loop").innerText(),/OUT\s*2/);
  await tap("Лекторий");
  await tap("К задаче");
  await tap("7");
  await page.locator(".ac-lesson .ac-ok").waitFor();
  await playRadar(page, tap);
  await playTowers(page, tap);
  await tap("К мирам");
  await page.getByText("Мои миры").waitFor();
  await page.goto(app + "#academy");
  await page.reload();
  await ready();
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem("ekza.local-worlds.v1")).passed),
    [0],
  );
  // Switch languages in a fresh offline WebView and reopen the same saved lesson.
  await page.goto(app + "#home");
  for (const [code, shelf, lesson] of [["zh", "我的世界", "导数"], ["en", "My worlds", "Derivative"]]) {
    await page.locator(".local-home .ek-language select").selectOption(code);
    await page.getByText(shelf, { exact: true }).waitFor();
    await page.goto(app + "#academy");
    await ready();
    await page.getByText(lesson, { exact: true }).first().waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.lang.split("-")[0]), code);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("ekza.local-worlds.v1")).passed), [0]);
    await page.goto(app + "#home");
  }
  assert.deepEqual(errors, []);
  console.log("Bundled chess, museum, hot seat, piano, calculus, local restore and offline isolation passed.");
} finally {
  await browser.close();
}
