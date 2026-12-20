// Only for isolated browser tests against a temporary room server.
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "vite";
import bs58 from "bs58";

export function testWallet() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const address = bs58.encode(Buffer.from(publicKey.export({ format: "jwk" }).x, "base64url"));
  return { address, privateKey };
}

export async function prepareClient(outDir, url, root = process.cwd()) {
  process.env.VITE_SOCKET_URL = url;
  const bundle = await build({
    root,
    build: { outDir, emptyOutDir: false, copyPublicDir: false },
    // Vite merges the configured HTML inputs into inline arrays. Replace
    // them after the merge so this probe never rewrites the production site.
    plugins: [{
      name: "isolated-editor-test",
      config(config) {
        config.build.rollupOptions.input = join(root, "scripts/testing/editor.jsx");
      },
    }],
    logLevel: "error",
  });
  const entry = bundle.output.find(item => item.isEntry && item.facadeModuleId.endsWith("/editor.jsx"));
  assert.ok(entry);
  await writeFile(join(outDir, "editor.html"),
    '<div id="app"></div><script type="module" src="/' + entry.fileName + '"></script>');
}

export async function editor(context, url, wallet, errors) {
  const page = await context.newPage();
  await page.addInitScript(address => { window.testAddress = address; }, wallet.address);
  await page.exposeFunction("signNonce", data => {
    const nonce = Buffer.from(data);
    assert.match(nonce.toString(), /^ekza-space:auth:[1-9A-HJ-NP-Za-km-z]{24,33}$/);
    return [...sign(null, nonce, wallet.privateKey)];
  });
  page.on("console", message => {
    if (["error", "warning"].includes(message.type())) console.log(message.text().slice(0,160));
  });
  page.on("pageerror", e => errors.push(e.message));
  const writes = [];
  let dropNextState = false;
  let dropNextChatAck = false;
  await page.routeWebSocket("**/*", socket => {
    if (new URL(socket.url()).origin !== url.replace("http:", "ws:")) return socket.close();
    const server = socket.connectToServer();
    function transmit(to, data) {
      setTimeout(() => to.send(data), 150);
    }
    socket.onMessage(data => {
      if (typeof data === "string" && data.startsWith('42["room program update"')) {
        writes.push(JSON.parse(data.slice(2))[1]);
      }
      transmit(server, data);
    });
    server.onMessage(data => {
      if (dropNextState && typeof data === "string" && data.startsWith('42["room program state"')) {
        dropNextState = false;
        return;
      }
      if (dropNextChatAck && typeof data === "string" && data.startsWith("43") && data.includes('"messageId"')) {
        dropNextChatAck = false;
        return;
      }
      transmit(socket, data);
    });
  });
  await page.goto(url + "/editor.html", { waitUntil: "domcontentloaded" });
  const wait = async (expected) => {
    try {
      await page.waitForFunction(want => window.editor && Object.entries(want)
        .every(([key, value]) => window.editor[key] === value), expected, { timeout: 8_000 });
    } catch (e) {
      console.error("Expected", expected, "got", await page.evaluate(() => window.editor), errors);
      throw e;
    }
  };
  return {
    page, wait, writes,
    loseChatAck: () => { dropNextChatAck = true; },
    loseAck: () => { dropNextState = true; },
    saved: (revision, x) => wait({ allowed: true, status: "saved", count: 200, revision, x }),
    act: (method, arg) => page.evaluate(([name, x]) => { window.editor[name](x); }, [method, arg]),
  };
}
