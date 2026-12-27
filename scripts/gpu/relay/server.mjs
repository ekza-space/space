import { readFileSync } from "node:fs";
import { relay } from "./relay.mjs";
import { createReadStream, statSync } from "node:fs";
import { join } from "node:path";
const types = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  mjs: "application/octet-stream",
  css: "text/css",
  svg: "image/svg+xml",
};
export function staticFiles(req, res) {
  const pathname = req.url.split("?")[0].slice("/kepos/".length) || "index.html";
  if (
    !/^(?:assets\/)?[a-zA-Z0-9_-][\w.-]*\.(html|js|css|svg|mjs)$/.test(pathname) ||
    !["GET", "HEAD"].includes(req.method)
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  const path = join("/app/public", pathname);
  const file = statSync(path, { throwIfNoEntry: false });
  if (!file?.isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }
  if (pathname === "kepos-gpu.mjs")
    res.setHeader("content-disposition", 'attachment; filename="kepos-gpu.mjs"');
  res.setHeader("content-type", types[pathname.split(".").at(-1)]);
  res.setHeader("referrer-policy", "no-referrer");
  res.setHeader(
    "content-security-policy",
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src https://hub.ekza.io wss://hub.ekza.io; img-src 'self' data:; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  res.setHeader("content-length", file.size);
  createReadStream(path)
    .on("error", () => res.destroy())
    .pipe(res);
}
const devices = JSON.parse(readFileSync("/data/devices.json"));
for (const d of devices)
  if (!d.owner || !d.id || !d.publicKey || !d.secretHash) throw Error("Incomplete enrollment");
relay({ devices, file: "/state/devices.sqlite", staticFiles }).listen(8791, "0.0.0.0");
