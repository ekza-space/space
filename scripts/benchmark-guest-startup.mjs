// Synthetic page-navigation benchmark, not a native or hardware GPU measurement.
// Keep HTTP caching enabled. Playwright request routing would disable the cache.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { io } from "socket.io-client";
import { withGuestCourse } from "./testing/guest-course.mjs";
import { until } from "./testing/room-server.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const runs = Number(process.argv[2] ?? 5);
assert.ok(Number.isInteger(runs) && runs >= 1 && runs <= 20, "expected 1–20 pairs");
const profile = { offline: false, latency: 100, downloadThroughput: 1_250_000, uploadThroughput: 1_250_000 };
const median = values => {
  const sorted = values.toSorted((a, b) => a - b);
  return (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2;
};

async function sample(context, url, observer, verbose) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  let pose;
  const move = event => { pose = event.position; };
  observer.on("move", move);
  try {
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      const target = new URL(request.url());
      if (target.origin !== url && !["blob:", "data:"].includes(target.protocol)) errors.push(target.origin);
    });
    page.setDefaultTimeout(30_000);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", profile);
    await page.addInitScript(() => {
      const times = [];
      window.sampleFrames = times;
      function frame(time) {
        if (times.length || performance.getEntriesByName("ekza:playable").length) times.push(time);
        if (!times.length || time - times[0] < 2000) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    await page.goto(url + "/space/1", { waitUntil: "domcontentloaded" });
    await page.waitForSelector('html[data-ekza-room="1"][data-ekza-scene="ready"]');
    await until("confirmed start", () => pose && Math.hypot(pose[0] - 8, pose[2] + 4) < 0.15);
    const pad = await page.getByRole("group", { name: "Movement joystick" }).boundingBox();
    const inputMs = await page.evaluate(() => Math.round(performance.now()));
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ id: 1, x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 - 34 }],
    });
    await until("observer sees stick movement", () => pose[2] < -4.4);
    const movementMs = await page.evaluate(() => Math.round(performance.now()));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForFunction(() => {
      const frames = window.sampleFrames;
      return frames.at(-1) - frames[0] >= 2000 && performance.getEntriesByName("ekza:avatar").length > 0;
    });
    const { timings, resources } = await page.evaluate(() => {
      const mark = name => Math.round(performance.getEntriesByName("ekza:" + name, "mark")[0].startTime);
      const times = window.sampleFrames;
      const intervals = times.slice(1).map((end, i) => end - times[i]).sort((a, b) => a - b);
      const percentile = q => Math.round(intervals[Math.ceil(q * intervals.length) - 1] * 10) / 10;
      const resources = [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")]
        .filter(r => r.name.startsWith(location.origin + "/"))
        .map(r => [new URL(r.name).pathname, r.transferSize, r.encodedBodySize, Math.round(r.startTime), Math.round(r.responseEnd)]);
      return {
        timings: {
          onlineMs: mark("online"), playableMs: mark("playable"), avatarMs: mark("avatar"),
          frameP50Ms: percentile(0.5), frameP95Ms: percentile(0.95), pauses: intervals.filter(n => n > 100).length,
          transferBytes: resources.reduce((sum, r) => sum + r[1], 0),
        },
        resources,
      };
    });
    if (verbose) console.log(JSON.stringify({ resources }));
    assert.deepEqual(errors, []);
    assert.ok(timings.onlineMs > 0 && timings.playableMs <= inputMs && inputMs <= movementMs);
    assert.ok(timings.avatarMs > 0 && timings.frameP95Ms > 0);
    assert.ok(resources.some(([path]) => path.endsWith("/orbit.glb")));
    return { ...timings, inputMs, movementMs };
  } finally {
    observer.off("move", move);
    await page.close();
  }
}

await withGuestCourse(async ({ url }) => {
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
  const observer = io(url, { path: "/guest/socket.io", transports: ["websocket"], extraHeaders: { Origin: url } });
  const results = { cold: [], warm: [] };
  try {
    let revision;
    observer.on("room program state", data => { revision = data.serverRevision; });
    observer.emit("join-space", "1");
    await until("observer joins First Jump", () => revision === 1);
    console.log(JSON.stringify({ chromium: browser.version(), profile, runs }));
    for (let run = 1; run <= runs; run++) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 810 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1,
      });
      try {
        for (const cache of ["cold", "warm"]) {
          const result = await sample(context, url, observer, run === 1);
          if (cache === "warm") {
            assert.ok(result.transferBytes < results.cold.at(-1).transferBytes, "check browser caching");
          }
          results[cache].push(result);
          console.log(JSON.stringify({ run, cache, ...result }));
        }
      } finally {
        await context.close();
      }
    }
    for (const [cache, samples] of Object.entries(results)) {
      const medians = Object.fromEntries(Object.keys(samples[0]).map(k => [k, median(samples.map(s => s[k]))]));
      console.log(JSON.stringify({ cache, medians }));
    }
  } finally {
    observer.disconnect();
    await browser.close();
  }
});
