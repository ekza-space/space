import assert from "node:assert/strict";

// Isolated mobile, desktop and guest profiles from smoke-trail-cloud.mjs.
export async function exerciseWorld({
  phone,
  desktop,
  guest,
  button,
  click,
  go,
  status,
  connect,
  url,
  screenshot,
}) {
  const home = url + "/space/1";
  const map = home + "#world=1";
  const local = (p) => p.evaluate(() => localStorage.getItem("ekza.isles.local.v1.1"));
  const account = (p) =>
    p.evaluate(() =>
      JSON.parse(
        localStorage.getItem("ekza.isles.account.v1.33333333-3333-4333-8333-333333333333.1") || "null",
      ),
    );
  const place = (p, x, y) => (p === phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
  await go(phone, home);
  await click(phone, "Portal map");
  await click(phone, "Orbit Isles");
  await click(phone, "Mint lagoon");
  await button(phone, "My worlds").waitFor();
  await phone.waitForTimeout(1600);
  await screenshot(phone, "isles-portrait");
  const stick = phone.getByRole("group", { name: "Movement joystick" });
  const box = await stick.boundingBox();
  assert.ok(Math.abs(box.x + box.width / 2 - 195) < 2);
  await click(phone, "Orchid");
  await place(phone, 310, 430);
  await status(phone, "Saved on device");
  const code = await local(phone);
  assert.match(code, /^oi1-1...$/);
  await click(phone, "Undo");
  assert.equal(await local(phone), "oi1-1");
  await click(phone, "Redo");
  assert.equal(await local(phone), code);
  await phone.setViewportSize({ width: 812, height: 358 });
  await phone.waitForTimeout(480);
  await screenshot(phone, "isles-wide");
  assert.ok((await stick.boundingBox()).x < 50);
  await phone.setViewportSize({ width: 390, height: 765 });
  await phone.reload({ waitUntil: "domcontentloaded" });
  await button(phone, "My worlds").waitFor();
  assert.equal(await local(phone), code);
  await connect(phone);
  await click(phone, "Save to account");
  await status(phone, "Cloud saved");
  assert.equal((await account(phone)).code, code);
  await click(phone, "Publish world");
  await click(phone, "Publish");
  const output = phone.getByLabel("Published world link");
  await output.waitFor();
  const link = await output.inputValue();
  assert.ok(link.startsWith(map + ".live-"));
  await screenshot(phone, "isles-cloud");
  await click(phone, "Close panel");
  console.log("PASS phone block edit, undo/redo, reload, cloud import and publish");

  await go(desktop, map);
  await connect(desktop);
  await status(desktop, "Cloud saved");
  await click(desktop, "Close panel");
  assert.equal((await account(desktop)).code, code);
  await click(desktop, "Glow");
  await place(desktop, 405, 450);
  await status(desktop, "Cloud saved");
  const next = (await account(desktop)).code;
  assert.equal(next.length, 11);
  await screenshot(desktop, "isles-build");
  await desktop.mouse.click(405, 450, { button: "right" });
  await status(desktop, "Cloud saved");
  assert.equal((await account(desktop)).code, code);
  await click(desktop, "Undo");
  await status(desktop, "Cloud saved");
  assert.equal((await account(desktop)).code, next);
  await desktop.mouse.move(530, 395);
  await desktop.mouse.down();
  await desktop.mouse.move(610, 437, { steps: 5 });
  await desktop.mouse.up();
  await desktop.keyboard.down("w");
  await desktop.waitForTimeout(460);
  await desktop.keyboard.up("w");
  await desktop.keyboard.press("Space");
  await desktop.waitForTimeout(410);
  await screenshot(desktop, "isles-jump");
  assert.equal((await account(desktop)).code, next);
  console.log("PASS second device, placement, right-click removal, orbit and movement");

  if (process.env.ISLES_CLOSE_DESKTOP) await desktop.goto("about:blank");
  const users = process.env.ISLES_CLOSE_DESKTOP ? 1 : 2;
  await status(phone, users + " online");
  await go(guest, link);
  await status(guest, "Guest world");
  await status(phone, users + " online");
  assert.equal(await guest.locator(".oi-presence").count(), 0);
  await place(guest, 320, 410);
  assert.equal(await local(guest), null);
  await click(guest, "Remix");
  await click(guest, "Replace my world");
  await Promise.all([phone, guest].map(p => status(p, (users + 1) + " online")));
  assert.equal(await local(guest), code);
  assert.equal((await account(phone)).code, code);
  console.log("PASS mobile Hub player and desktop guest share presence after remix, with independent drafts");
  await click(guest, "Share or open world");
  const copy = await guest.getByLabel("World snapshot").inputValue();
  assert.equal(copy, map + "." + code);
  await click(guest, "Close panel");
  await click(phone, "My worlds");
  await click(phone, "Refresh saves");
  await click(phone, "Update link");
  await click(phone, "Publish");
  await status(phone, "Published link is up to date.");
  assert.equal(await output.inputValue(), link);
  await go(guest, link);
  await status(guest, "Guest world");
  await click(guest, "Remix");
  await click(guest, "Replace my world");
  assert.equal(await local(guest), next);
  await click(phone, "Disable link");
  await phone.getByRole("dialog").getByRole("button", { name: "Disable link", exact: true }).tap();
  await button(phone, "Publish world").waitFor();
  await go(guest, link);
  await status(guest, "This link has been disabled.");
  assert.equal(await local(guest), next);
  await click(guest, "My world");
  await click(guest, "My worlds");
  await guest.getByRole("button", { name: /Blank canvas/ }).click();
  await guest.waitForURL(home + "#world=3.mine");
  await status(guest, "Private world");
  await guest.waitForTimeout(1000);
  await screenshot(guest, "isles-flat");
  assert.equal(await local(guest), next);
  console.log("PASS safe preview, remix, frozen publication, update, revocation and world slots");
}
