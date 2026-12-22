// A local Space binary, production web bundle, browser contexts with no
// shared storage and a disposable account. No real identities or network.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "vite";
import { withRoomServer } from "./testing/room-server.mjs";
import { exerciseWorld } from "./testing/orbit-isles.mjs";

const worlds = process.argv.includes("--worlds");
const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const who = { id: "33333333-3333-4333-8333-333333333333", username: "Player" };
const token = "local-test-only-".repeat(4);
const shareId = "44444444-4444-4444-8444-444444444444";
let save;
const registry = createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  const send = (obj, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj));
  };
  if (req.url.startsWith("/v2/avatars")) return send({schema:"ekza.avatar.catalog.v2",count:0,items:[]});
  if (req.url === "/v1/account/device") return send({
    userCode: "ABCDEFGH", deviceCode: "x".repeat(48), interval: 3,
    verificationUrl: "http://127.0.0.1/confirm", expiresAt: new Date(Date.now()+600000).toISOString(),
  });
  if (req.url === "/v1/account/device/poll") return send({
    projectId: "ekza-space", scope: "space-session", status: "approved", accessToken: token,
  });
  const auth = req.headers.authorization === "Bearer " + token;
  if (req.url === "/v1/account/session" && auth) return send({
    projectId: "ekza-space", account: who, expiresAt: new Date(Date.now()+600000).toISOString(),
  });
  if (req.url === "/v1/account/library" && auth) return send({
    schema:"ekza.account.library.v1",projectId:"ekza-space",items:[],
  });
  if (req.url !== (worlds ? "/v1/account/space/worlds" : "/v1/account/space/trails")) return send({},404);
  if (body.action !== "open" && (!auth || body.accountId !== who.id)) return send({},401);
  // Optional real Registry / PostgreSQL fixture bound exclusively to loopback.
  const port = Number(process.env.TRAIL_TEST_REGISTRY_PORT);
  if (port) {
    const response = await fetch("http://127.0.0.1:" + port + req.url, {
      method:"POST", body:raw, redirect:"error",
      headers:{"Content-Type":"application/json", ...(auth && { Authorization:req.headers.authorization })},
    });
    return send(await response.json(),response.status);
  }
  if (body.action === "open") return save?.shareId && body.shareId === save.shareId
    ? send({room: save.room, code: save.publishedCode}) : send({},404);
  if (body.action === "list") return send({ items: save ? [save] : [] });
  if (body.revision !== (save?.revision ?? 0)) return send({},409);
  if (body.action === "save") save = {
    shareId:null, publishedCode:null, ...save, room:body.room, code:body.code, revision:body.revision + 1,
  };
  else if (body.action === "publish") save = { ...save, shareId, publishedCode:save.code, revision:body.revision+1 };
  else if (body.action === "unpublish") save = { ...save, shareId:null, publishedCode:null, revision:body.revision+1 };
  else return send({},400);
  send({ item:save });
});
await new Promise(resolve => registry.listen(0,"127.0.0.1",resolve));

async function check(url) {
  const errors = [];
  const startChrome = () => chromium.launch({args:["--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader"]});
  const chrome = await startChrome();
  const visitor = worlds && !process.env.ISLES_SHARED_RENDERER ? await startChrome() : chrome;
  const safari = await webkit.launch({executablePath:process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE});
  const button = (page,name) => page.getByRole("button",{name,exact:true});
  const click = (page,name) => page === phone ? button(page,name).tap() : button(page,name).click();
  const status = (page,text) => page.getByText(text,{exact:true}).waitFor();
  const screenshot = async (page,name) => {
    if (process.env.EKZA_TRAIL_PREVIEW) await page.screenshot({path:join(process.env.EKZA_TRAIL_PREVIEW,"sync-"+name+".png")});
  };
  const phone = await safari.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:765}});
  const desktop = await chrome.newPage({viewport:{width:1080,height:750}});
  const guest = await visitor.newPage({viewport:{width:900,height:640}});
  const go = async (page,destination = url + "/space/1#build") => {
    await page.bringToFront();
    await page.goto(destination,{waitUntil:"domcontentloaded"});
    try {
      await page.waitForSelector('html[data-ekza-scene="ready"]');
    } catch (error) {
      console.error("Scene diagnostic",await page.evaluate(()=>({
        hidden:document.hidden, phase:document.documentElement.dataset.ekzaScene,
        canvas:document.querySelector("canvas")?.width, room:document.documentElement.dataset.ekzaRoom,
        avatar:performance.getEntriesByType("resource").some(r=>r.name.includes("orbit.glb")),
      })));
      throw error;
    }
  };
  const connect = async page => {
    await click(page,worlds ? "My worlds" : "My islands");
    await click(page,"Connect Ekza");
    await status(page,"ABCDEFGH");
    await screenshot(page,"pair");
  };
  try {
    for (const page of [phone,desktop,guest]) {
      page.setDefaultTimeout(25_000);
      page.on("pageerror",e => errors.push(e.message));
      await page.route("**/*",route => {
        const u=new URL(route.request().url());
        // Local preview lacks the hosting provider's analytics scripts.
        if (u.pathname.startsWith("/_vercel/")) return route.fulfill({status:204});
        return u.origin===url || ["blob:","data:"].includes(u.protocol) ? route.continue() : route.abort();
      });
      await page.routeWebSocket("**/*",socket=>{
        if (new URL(socket.url()).origin === url.replace("http:","ws:")) socket.connectToServer();
        else socket.close();
      });
    }
    if (worlds) {
      await exerciseWorld({phone,desktop,guest,button,click,go,status,connect,url,screenshot});
      assert.deepEqual(errors,[]);
      return;
    }
    await go(phone);
    await click(phone,"Row 6 column 4, empty");
    await connect(phone);
    await click(phone,"Save to account");
    await status(phone,"Cloud saved");
    await screenshot(phone,"saved");
    await click(phone,"Publish island");
    await click(phone,"Publish");
    const published = phone.getByLabel("Published island link");
    await published.waitFor();
    const urlToPlay = await published.inputValue();
    assert.ok(urlToPlay.startsWith(url+"/space/1#trail=live-"));
    await screenshot(phone,"published");
    await click(phone,"Close panel");
    await click(phone,"Layout");
    await phone.getByText(/Picking a layout replaces your account draft/).waitFor();
    await click(phone,"Close panel");
    await click(phone,"My islands");
    await click(phone,"Disable link");
    await phone.getByRole("heading",{name:"Turn off sharing?"}).waitFor();
    console.log("PASS phone guest migration and explicit publication");
    await go(desktop);
    await connect(desktop);
    await status(desktop,"Cloud saved");
    await click(desktop,"Close panel");
    await desktop.getByRole("button",{name:/Row 6 column 4, path/}).waitFor();
    await click(desktop,"Crystal");
    await click(desktop,"Row 1 column 1, empty");
    await status(desktop,"Cloud saved");
    await go(guest,urlToPlay);
    await status(guest,"Guest trail");
    await button(guest,"Row 1 column 1, empty").waitFor();
    assert.equal(await guest.evaluate(()=>localStorage.getItem("ekza.trail.v1.1")),null);
    console.log("PASS second device resume and private update absent from guest link");
    // Returning to the first device checks for changes. An old confirmation
    // must not affect the newer revision from the second device.
    await phone.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await button(phone,"Update link").waitFor();
    assert.equal(await phone.getByRole("heading",{name:"Turn off sharing?"}).count(),0);
    console.log("PASS second device change cancels outdated confirmation");
    await click(phone,"Update link");
    await click(phone,"Publish");
    await status(phone,"The shared link is up to date.");
    assert.equal(await published.inputValue(),urlToPlay);
    await go(guest,urlToPlay);
    await status(guest,"Guest trail");
    await guest.getByRole("button",{name:/Row 1 column 1, grass crystal/}).waitFor();
    await click(phone,"Disable link");
    await phone.getByRole("dialog").getByRole("button",{name:"Disable link",exact:true}).tap();
    await button(phone,"Publish island").waitFor();
    await go(guest,urlToPlay);
    await status(guest,"This link has been disabled.");
    assert.deepEqual(errors,[]);
    console.log("PASS publish new snapshot, same URL, revoke and guest rejection");
  } catch(e) {
    for (const [name,page] of Object.entries({phone,desktop,guest})) {
      console.error(name, (await page.locator("body").innerText()).slice(-350));
      await screenshot(page,"failed-"+name);
    }
    console.error(errors); throw e;
  } finally {
    if (visitor !== chrome) await visitor.close();
    await chrome.close(); await safari.close();
  }
}
try {
  await withRoomServer(async ({dir,url}) => {
    process.env.VITE_SOCKET_URL=url;
    await build({build:{outDir:join(dir,"static")},logLevel:"error"});
    await check(url);
  },{registryPort:registry.address().port, solo:!worlds});
} finally { registry.close(); }
