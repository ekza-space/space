import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { win32 } from "node:path";
import { once } from "node:events";
import { createController } from "./compute-controller.mjs";
import { modelSetup } from "./compute-model.mjs";
import { modelLibrary, libraryStyles } from "./compute-library.mjs";
import { dashboard, browser, styles } from "./compute-screen.mjs";

function openBrowser(url) {
  // Always print a fallback link for headless machines. No shell is involved.
  const run = (binary, args) => execFile(binary, args, { windowsHide: true, timeout: 10000 }, () => {});
  if (process.platform === "win32") {
    const root = process.env.SystemRoot;
    if (/^[a-z]:\\Windows\\?$/i.test(root)) run(win32.join(root, "explorer.exe"), [url]);
  } else if (process.platform === "darwin") run("/usr/bin/open", [url]);
  else if (process.env.DISPLAY || process.env.WAYLAND_DISPLAY) run("/usr/bin/xdg-open", [url]);
}

// Loopback only. The site has no bridge to this process. A random capability
// travels in a local fragment, never a request URL or a remote pairing link.
export async function launchGui(context, open = openBrowser) {
  const { signal, request = fetch, log = console.log } = context;
  const controller = createController(context);
  const model = modelSetup(request, signal);
  const token = randomBytes(32).toString("hex");
  let host, closing, resolveClosed, rejectClosed;
  const closed = new Promise((resolve, reject) => {
    resolveClosed = resolve;
    rejectClosed = reject;
  });

  async function dispatch(data) {
    const read = () => controller.act({ action: "status" });
    if (data.action === "cancel") {
      await model.cancel();
      return controller.snapshot();
    }
    if (model.snapshot().fetching) {
      if (data.action === "status") return controller.snapshot();
      return controller.snapshot(data.action === "pull" ? "state" : "busy");
    }
    if (data.action === "check") {
      const current = await read();
      if (current.error === "config") return current;
      await model.check(controller.modelTarget());
      return controller.snapshot(current.error);
    }
    if (data.action === "pull") {
      // Synchronous reservation prevents a simultaneous test/start in another tab.
      const current = controller.snapshot();
      if (current.running || current.busy || data.confirm !== true ||
          !model.pull(data.item, controller.modelTarget())) return controller.snapshot("state");
      return current;
    }
    if (data.action === "disconnect" && data.confirm !== true) return controller.snapshot("state");
    return controller.act(data.action === "disconnect" ? { action: "disconnect" } : data);
  }

  const server = createServer({ requestTimeout: 10000, headersTimeout: 6000 }, async (req, res) => {
    const send = (status, type = "text/plain", body = "") => {
      res.writeHead(status, {
        "Content-Type": type + "; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        "Cache-Control": "no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Cross-Origin-Opener-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      });
      res.end(body);
    };
    if (closing || !host || req.headers.host !== host) return send(403);
    if (req.method === "GET") {
      if (req.url === "/") return send(200, "text/html", dashboard);
      if (req.url === "/panel.css") return send(200, "text/css", styles + libraryStyles);
      if (req.url === "/panel.js") return send(200, "text/javascript", "(" + browser.toString() + ")(" + modelLibrary.toString() + ")");
      return send(404);
    }
    if (
      req.method !== "POST" ||
      req.url !== "/control" ||
      req.headers.origin !== "http://" + host ||
      req.headers["x-ekza-local"] !== token ||
      req.headers["content-type"] !== "application/json" ||
      (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
    )
      return send(403);
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 512) return send(413);
      }
      const data = JSON.parse(body);
      if (
        !data ||
        ![
          "status",
          "connect",
          "start",
          "stop",
          "pause",
          "resume",
          "disconnect",
          "test",
          "check",
          "pull",
          "cancel",
          "quit",
        ].includes(data.action) ||
        (data.item !== undefined && (data.action !== "pull" || typeof data.item !== "string")) ||
        Object.keys(data).some((key) => !["action", "name", "index", "confirm", "item"].includes(key))
      )
        return send(400);
      if (data.action === "quit") {
        res.on("finish", close);
        return send(200, "application/json", '{"closing":true}');
      }
      const result = await dispatch(data);
      send(200, "application/json", JSON.stringify({ ...result, ...model.snapshot() }));
    } catch {
      send(400);
    }
  });
  function close() {
    if (closing) return;
    closing = true;
    signal.removeEventListener("abort", close);
    const stopped = new Promise((resolve) => server.close(resolve));
    Promise.all([model.cancel(), controller.close(), stopped]).then(() => resolveClosed(), rejectClosed);
  }
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  host = "127.0.0.1:" + server.address().port;
  const url = "http://" + host + "/#" + token;
  signal.addEventListener("abort", close, { once: true });
  if (signal.aborted) close();
  else {
    log(
      "Ekza Compute · Private local link. Do not share it.\n" +
        url +
        "\nKeep this window open. Press Ctrl+C to stop."
    );
    open(url);
  }
  return closed;
}
