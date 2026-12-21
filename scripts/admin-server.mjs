// SPDX-License-Identifier: Apache-2.0
// Tiny local server for the private look page (admin/index.html). It never runs on the public site.
// - Listens on 127.0.0.1 only (default port 4781).
// - Serves the built page (dist/) at /, the admin page at /admin/, the published look at /look.css and /look.json,
//   and the full font library at /look-fonts/ (so a look can be previewed before its fonts are copied into dist).
// - Has ONE write endpoint, POST /save, that writes look.css and look.json and nothing else.
// Usage: node scripts/admin-server.mjs        (builds dist/ first, then serves until stopped or idle for 2 hours)
import http from "node:http";
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve, sep, extname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const REPO = join(here, "..");
export const PORT = 4781;
export const LOOK_FILES = ["look.css", "look.json"];
const MAX_BODY = 2 * 1024 * 1024;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".txt": "text/plain", ".md": "text/plain" };

function within(base, rel) {
  const f = resolve(base, "." + sep + rel);
  return f === base || f.startsWith(base + sep) ? f : null;
}

export function createAdminServer({ root = REPO, lookDir = root, onRequest = () => {} } = {}) {
  const dist = join(root, "dist"), admin = join(root, "admin");
  const server = http.createServer((req, res) => {
    onRequest();
    const send = (code, body, type = "text/plain; charset=utf-8") => { res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }); res.end(body); };
    let path;
    try { path = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return send(400, "bad path"); }
    const port = server.address()?.port;
    const origin = "http://127.0.0.1:" + port;

    if (req.method === "POST" && path === "/save") {
      // Only the page we served may write: same Host, same Origin, JSON body, two known file names.
      if (req.headers.host !== "127.0.0.1:" + port || req.headers.origin !== origin) return send(403, "not allowed");
      if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return send(415, "JSON only");
      const chunks = []; let size = 0, dead = false;
      req.on("data", (c) => { size += c.length; if (size > MAX_BODY) { dead = true; send(413, "too big"); req.destroy(); } else chunks.push(c); });
      req.on("end", () => {
        if (dead) return;
        let files;
        try { files = JSON.parse(Buffer.concat(chunks).toString("utf8")).files; } catch { return send(400, "bad JSON"); }
        const names = files && typeof files === "object" && !Array.isArray(files) ? Object.keys(files) : [];
        if (!names.length || !names.every((n) => LOOK_FILES.includes(n) && typeof files[n] === "string")) return send(400, "only look.css and look.json can be saved");
        mkdirSync(lookDir, { recursive: true });
        for (const n of names) writeFileSync(join(lookDir, n), files[n]);
        send(200, JSON.stringify({ saved: names }), "application/json");
      });
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(405, "no");
    if (req.headers.host !== "127.0.0.1:" + port) return send(403, "not allowed");

    let file;
    if (path === "/") file = join(dist, "index.html");
    else if (LOOK_FILES.includes(path.slice(1))) file = join(lookDir, path.slice(1));
    else if (path.startsWith("/look-fonts/")) file = within(join(admin, "fonts"), path.slice("/look-fonts/".length));
    else if (path === "/admin/") file = join(admin, "index.html");
    else if (path.startsWith("/admin/")) {
      // The admin page loads the real explorer; its relative files (worker.js, labels.json ...) live in dist/.
      const rel = path.slice("/admin/".length);
      file = within(admin, rel);
      if (!file || !existsSync(file)) file = within(dist, rel);
    }
    else file = within(dist, path.slice(1));
    if (!file || !existsSync(file) || !statSync(file).isFile()) return send(404, "not found");
    send(200, req.method === "HEAD" ? "" : readFileSync(file), MIME[extname(file)] || "application/octet-stream");
  });
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const b = spawnSync(process.execPath, [join(REPO, "build.mjs")], { cwd: REPO, windowsHide: true, encoding: "utf8" });
  if (b.status !== 0) { console.error("Build failed:\n" + b.stdout + b.stderr); process.exit(1); }
  let idle;
  const bump = () => { clearTimeout(idle); idle = setTimeout(() => process.exit(0), 2 * 60 * 60 * 1000); };
  const srv = createAdminServer({ onRequest: bump });
  srv.on("error", (e) => { console.error(e.code === "EADDRINUSE" ? "Already running on port " + PORT : String(e)); process.exit(e.code === "EADDRINUSE" ? 0 : 1); });
  srv.listen(PORT, "127.0.0.1", () => { bump(); mkdirSync(join(REPO, "tmp"), { recursive: true }); writeFileSync(join(REPO, "tmp", "admin-server.pid"), String(process.pid)); console.log("Look page at http://127.0.0.1:" + PORT + "/admin/ (pid " + process.pid + ")"); });
}
