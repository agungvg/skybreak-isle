// Skybreak Isle — tiny static server for `game/` on port 8080.
// Node standard library only. Refuses paths outside `game/`.

import { createServer } from "node:http";
import { readFileSync, statSync, existsSync } from "node:fs";
import { resolve, normalize, relative, isAbsolute } from "node:path";
import { dirname } from "node:path";

const GAME_DIR = resolve("/home/hatch/workspace/makefun/skybreak-isle", "game");
const PORT = 8080;

const server = createServer((req, res) => {
  // Only GET.
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    res.end("Method Not Allowed");
    return;
  }

  // Build a safe path inside game/.
  const decoded = decodeURIComponent(req.url || "/");
  const trimmed = decoded.split("?")[0].split("#")[0];
  // Strip any leading slashes so resolve() keeps us inside game/.
  let path = trimmed.replace(/^\/+/g, "");
  if (path === "" || path === "/") path = "index.html";

  // Normalize and resolve against game/.
  const base = GAME_DIR;
  const joined = resolve(base, path);
  const rel = relative(base, joined);

  // Refuse if the resolved path escapes game/.
  if (rel.startsWith("..") || rel === "") {
    res.statusCode = 403;
    res.end("Forbidden");
    return;
  }

  // Stat the file; refuse directories.
  let filePath = joined;
  try {
    const st = statSync(filePath);
    if (st.isDirectory()) {
      // Try index.html inside.
      filePath = resolve(filePath, "index.html");
      statSync(filePath);
    }
  } catch (_) {
    res.statusCode = 404;
    res.end("Not Found");
    return;
  }

  // Serve with a simple content-type map.
  const ext = filePath.split(".").pop();
  const mime = {
    html: "text/html; charset=utf-8",
    js: "application/javascript; charset=utf-8",
    mjs: "application/javascript; charset=utf-8",
    css: "text/css; charset=utf-8",
    json: "application/json",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    svg: "image/svg+xml",
    ico: "image/x-icon",
    wasm: "application/wasm",
    otf: "font/otf",
    ttf: "font/ttf",
    woff: "font/woff",
    woff2: "font/woff2",
  };
  const contentType = mime[ext] || "application/octet-stream";

  res.statusCode = 200;
  res.setHeader("Content-Type", contentType);
  res.setHeader("Cache-Control", "no-cache");
  readFile(filePath, (err, buf) => {
    if (err) {
      res.statusCode = 500;
      res.end("Internal Server Error");
      return;
    }
    res.end(buf);
  });
});

function readFile(path, cb) {
  try {
    const buf = readFileSync(path);
    cb(null, buf);
  } catch (e) {
    cb(e);
  }
}

server.listen(PORT, () => {
  console.log(`Skybreak Isle serving game/ on http://localhost:${PORT}`);
});

