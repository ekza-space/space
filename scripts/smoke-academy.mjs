// Run from the Space repository root with Playwright available. No account, external assets or real device required.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import "./academy-preview.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: process.env.ACADEMY_VULKAN
    ? [
        "--enable-gpu",
        "--use-gl=angle",
        "--use-angle=vulkan",
        "--disable-vulkan-surface",
        "--enable-features=Vulkan",
      ]
    : ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ locale: "ru-RU", viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/^https?:/, (r) => {
    errors.push(r.request().url());
    return r.abort();
  });
  await page.addInitScript(() => {
    const characteristic = new EventTarget();
    characteristic.startNotifications = async () => {};
    characteristic.stopNotifications = async () => {};
    const device = new EventTarget();
    device.name = "BLE test";
    device.gatt = {
      connected: true,
      connect: async () => ({
        getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }),
      }),
      disconnect() {
        this.connected = false;
      },
    };
    Object.defineProperty(navigator, "bluetooth", { value: { requestDevice: async () => device } });
    window.packet = (...bytes) => {
      characteristic.value = new DataView(Uint8Array.from(bytes).buffer);
      characteristic.dispatchEvent(new Event("characteristicvaluechanged"));
    };
    const input = { id: "test", state: "connected", name: "USB test", close: async () => {} };
    Object.defineProperty(navigator, "requestMIDIAccess", {
      value: async () => ({ inputs: new Map([["test", input]]) }),
    });
    window.midi = (...bytes) => input.onmidimessage({ data: new Uint8Array(bytes) });
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(pathToFileURL(process.argv[2] || "dist/academy.html").href + "#academy");
  await page.getByLabel("Точка на графике").fill("-1.5");
  await page.getByText("f′(−1,5) = −3").waitFor();
  for (const answer of ["7", "−1", "8", "9"]) {
    await button("К задаче").click();
    await button(answer).click();
    await page.locator(".ac-lesson .ac-ok").waitFor();
    await button(answer === "9" ? "К началу" : "Дальше").click();
  }
  await button("Выбрать тему").click();
  assert.equal(await page.locator(".sm-topic").count(), 28);
  await page.getByRole("searchbox").fill("Дискриминант");
  await page.locator(".sm-topic").first().click();
  await page.getByLabel("Точка на графике").fill("1.5");
  await page.getByText("y = 0,75").waitFor();
  await button("Рояль").click();
  await button("За клавиши").click();
  await button("MIDI").click();
  await button("Bluetooth MIDI").click();
  await page.getByText("BLE test").waitFor();
  await page.evaluate(() => window.packet(128, 128, 144, 60, 78, 129, 60, 0));
  await page.getByText("Сыграйте Ре4").waitFor();
  await button("Системный MIDI").click();
  await page.getByText("USB test").waitFor();
  await page.evaluate(() => {
    window.midi(145, 62, 90);
    window.midi(145, 62, 0);
  });
  await page.getByText("Сыграйте Ми4").waitFor();
  await button("Отключить").click();
  await button("Закрыть").click();
  await page.keyboard.press("KeyE");
  await page.getByText("Сыграйте Фа4").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Библиотека").click();
  await page.getByRole("searchbox").fill("BWV 786");
  await page.locator(".vp-results button").first().click();
  await button("Свернуть ноты").click();
  await button("Ноты").click();
  await page.locator(".vp-paper canvas.is-ribbon").waitFor();
  await button("Демо").click();
  await button("Пауза").click();
  // Switch from the mobile piano, then play both white moves on the actual board.
  await button("Шахматы").click();
  await button("Подсказка").click();
  await button("Показать ход").click();
  await page.getByText(/Сыграйте 16\. Qb8/).waitFor();
  await button("Скрыть").click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
  );
  // Click d8 while the black knight may still be passing above it.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.mouse.click(535, 425);
  await page.getByText(/Выбрано поле b3/).waitFor();
  await page.mouse.click(566, 226);
  await page.getByText("17. Ход белых").waitFor();
  await page.mouse.click(678, 558);
  await page.getByText(/Выбрано поле d1/).waitFor();
  await page.mouse.click(688, 225);
  await page.getByText("Мат · 17. Rd8#").waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button("Дальше").click();
  await button("Вся партия").click();
  await button("Вслепую").click();
  await button("Следующий ход").click();
  await page.getByText("1. Nf3").waitFor();
  await button("Угадать ход").click();
  await page.keyboard.type("g8f6");
  await page.getByText("Ход найден").waitFor();
  if (process.env.CHESS_POCKET_FILE) {
    await button("Партии").click();
    await button("Весь архив").click();
    await page.locator(".ch-collection input[type=file]").setInputFiles(process.env.CHESS_POCKET_FILE);
    await page.getByLabel("Поиск по архиву").fill("26031");
    await page.getByRole("button", { name: /Spassky.*Fischer.*26031/ }).click();
    await button("Следующий ход").click();
    await page.getByText("1. e4").waitFor();
  }
  await button("Лекторий").click();
  await page.getByLabel("Точка на графике").waitFor();

  // Exercise VexFlow in a browser with real canvas metrics, isolated from the 3D renderer.
  const engraving = await build({
    bundle: true,
    format: "iife",
    write: false,
    stdin: {
      contents: `
    import { pieces } from "./src/features/academy/piano/practice";
    import { engrave } from "./src/features/academy/piano/score";
    import { lessons } from "./public/vibe/v1/practice.json";
    window.checkScores=()=>{
      let bars=0,steps=0;
      for(const piece of [...pieces,...Object.values(lessons)]){
        for(let i=0;i<Math.ceil(piece.length/piece.bar);i++){
          const score=engrave(piece,i,true);
          let previous=0;
          for(const [tick] of piece.rows){
            if(Math.floor(tick/piece.bar)!==i)continue;
            const x=score.cursor(tick);
            if(!Number.isFinite(x)||x<=previous||x>=score.sheet.width/2)throw Error(piece.bwv+" at tick "+tick);
            previous=x;
            steps++;
          }
          score.sheet.width=1;
          bars++;
        }
      }
      return {bars,steps};
    }
  `,
      resolveDir: process.cwd(),
    },
  });
  const tab = await browser.newPage();
  await tab.addScriptTag({ content: engraving.outputFiles[0].text });
  assert.deepEqual(await tab.evaluate(() => window.checkScores()), { bars: 1512, steps: 12803 });
  assert.deepEqual(errors, []);
  console.log(
    "Academy offline preview, 28 topics, four exercises, chess mate and replay, BLE and system MIDI doubles, 1512 bars and 12803 cursors passed.",
  );
} finally {
  await browser.close();
}
