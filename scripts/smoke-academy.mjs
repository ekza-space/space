// Run from Core with Playwright available. No account, external assets or real device required.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import "./academy-preview.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: process.env.ACADEMY_VULKAN
    ? ["--enable-gpu", "--use-gl=angle", "--use-angle=vulkan", "--disable-vulkan-surface", "--enable-features=Vulkan"]
    : ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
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
  await page.goto(pathToFileURL(process.argv[2] || "dist/academy.html").href);
  await page.getByLabel("Точка на графике").fill("-1.5");
  await page.getByText("f′(−1,5) = −3").waitFor();
  for (const answer of ["7", "−1", "8"]) {
    await button("К задаче").click();
    await button(answer).click();
    await page.locator(".ac-lesson .ac-ok").waitFor();
    await button(answer === "8" ? "К началу" : "Дальше").click();
  }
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
  await page.getByLabel("Инвенция", { exact: true }).selectOption("14");
  await button("Ноты").click();
  await page.locator(".ac-sheet canvas").waitFor();
  await button("Демо").click();
  await button("Пауза").click();

  // Exercise VexFlow in a browser with real canvas metrics, isolated from the 3D renderer.
  const engraving = await build({
    bundle: true,
    format: "iife",
    write: false,
    stdin: {
      contents: `
    import { pieces } from "./src/features/academy/piano/practice";
    import { engrave } from "./src/features/academy/piano/score";
    window.checkScores=()=>{
      let bars=0,steps=0;
      for(const piece of pieces){
        for(let i=0;i<Math.ceil(piece.length/piece.bar);i++){
          const score=engrave(piece,i);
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
  assert.deepEqual(await tab.evaluate(() => window.checkScores()), { bars: 489, steps: 5721 });
  assert.deepEqual(errors, []);
  console.log(
    "Academy offline preview, three exercises, BLE and system MIDI doubles, 489 bars and 5721 cursors passed.",
  );
} finally {
  await browser.close();
}
