import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAdminServer } from "../../scripts/admin-server.mjs";

async function start() {
  const lookDir = mkdtempSync(join(tmpdir(), "be-look-"));
  writeFileSync(join(lookDir, "look.css"), "/* old */\n");
  const server = createAdminServer({ lookDir });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const base = "http://127.0.0.1:" + port;
  const post = (body, headers = {}) => fetch(base + "/save", {
    method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "Content-Type": "application/json", Origin: base, ...headers },
  });
  return { server, lookDir, base, post };
}

test("publish writes look.css and look.json", async () => {
  const s = await start();
  const r = await s.post({ files: { "look.css": ":root{--fr-bg:#fff}", "look.json": "{\"a\":\"b\"}" } });
  assert.equal(r.status, 200);
  assert.equal(readFileSync(join(s.lookDir, "look.css"), "utf8"), ":root{--fr-bg:#fff}");
  assert.equal(readFileSync(join(s.lookDir, "look.json"), "utf8"), "{\"a\":\"b\"}");
  s.server.close();
});

test("any other file name is refused and nothing is written", async () => {
  const s = await start();
  for (const name of ["index.html", "../look.css", "..\\x.css", "regions.json", "look.css/../../x", "admin/x.js"]) {
    const r = await s.post({ files: { "look.css": "bad", [name]: "x" } });
    assert.equal(r.status, 400, name);
  }
  assert.equal(readFileSync(join(s.lookDir, "look.css"), "utf8"), "/* old */\n");
  assert.deepEqual(readdirSync(s.lookDir).sort(), ["look.css"]);
  s.server.close();
});

test("a request that does not come from the local page is refused", async () => {
  const s = await start();
  const files = { "look.css": "bad" };
  for (const headers of [{ Origin: "https://example.com" }, { Origin: "http://localhost:" + s.server.address().port }, { Origin: "http://127.0.0.1:1" }, { Origin: "null" }]) {
    assert.equal((await s.post({ files }, headers)).status, 403, JSON.stringify(headers));
  }
  const noOrigin = await fetch(s.base + "/save", { method: "POST", body: JSON.stringify({ files }), headers: { "Content-Type": "application/json" } });
  assert.equal(noOrigin.status, 403);
  const form = await s.post("files=1", { "Content-Type": "text/plain" });
  assert.equal(form.status, 415);
  assert.equal(readFileSync(join(s.lookDir, "look.css"), "utf8"), "/* old */\n");
  s.server.close();
});

test("look files are served, other writes are not possible", async () => {
  const s = await start();
  assert.equal((await fetch(s.base + "/look.css")).status, 200);
  assert.equal((await fetch(s.base + "/save")).status, 404);
  assert.equal((await fetch(s.base + "/..%2f..%2fpackage.json")).status, 404);
  s.server.close();
});
