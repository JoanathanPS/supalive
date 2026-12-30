import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { ping, parseProjects } from "../worker/src/ping.js";
import worker from "../worker/src/index.js";

const hours = (n) => new Date(Date.now() - n * 3600000).toISOString();
let seen;
const server = createServer((req, res) => {
  seen = req;
  const [, kind] = req.url.split("/");
  if (kind === "paused") { res.writeHead(540).end(); return; }
  if (kind === "missing") { res.writeHead(404).end("{}"); return; }
  if (kind === "odd") { res.end("{}"); return; }
  res.end(JSON.stringify({ previous: hours(kind === "old" ? 20 : 6), now: hours(0) }));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
test.after(() => server.close());
const at = (kind, key = "sb_publishable_x") => ({ name: kind, url: `http://127.0.0.1:${server.address().port}/${kind}/`, key });
const fast = { tries: 2, waitMs: 1 };

function check(projects, env = {}) {
  return new Promise((done) => {
    const c = spawn(process.execPath, ["scripts/check.mjs"], {
      env: { PATH: process.env.PATH, WAIT_MS: "1", PROJECTS: typeof projects === "string" ? projects : JSON.stringify(projects), ...env },
    });
    let out = "";
    c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", (d) => (out += d));
    c.on("close", (code) => done({ code, out }));
  });
}

test("a good project answers with the age of the last write", async () => {
  const r = await ping(at("good"), fast);
  assert.ok(r.ok && Math.abs(r.ageHours - 6) < 0.1);
  assert.equal(seen.url, "/good/rest/v1/rpc/keepalive_ping");
  assert.equal(seen.headers.authorization, undefined);
});
test("old anon keys are also sent as a bearer token", async () => {
  await ping(at("good", "eyJabc"), fast);
  assert.equal(seen.headers.authorization, "Bearer eyJabc");
});
test("paused, missing, odd and unreachable projects fail", async () => {
  assert.equal((await ping(at("paused"), fast)).error, "HTTP 540");
  assert.equal((await ping(at("missing"), fast)).error, "HTTP 404");
  assert.equal((await ping(at("odd"), fast)).error, "unexpected reply");
  assert.equal((await ping({ name: "x", url: "http://127.0.0.1:1", key: "k" }, fast)).error, "could not connect");
});
test("a broken list is refused", () => {
  for (const bad of ["", "[]", "{}", '[{"name":"a"}]']) assert.throws(() => parseProjects(bad));
});
test("the check passes, fails and explains, without showing keys", async () => {
  assert.equal((await check([at("good"), at("old")])).code, 0);
  const missing = await check([at("good"), at("missing", "KEY123")]);
  assert.equal(missing.code, 1);
  assert.match(missing.out, /OK good[\s\S]*FAILED missing: HTTP 404.*installed/);
  assert.doesNotMatch(missing.out, /KEY123/);
  const broken = await check('[{"key":"KEY123"');
  assert.equal(broken.code, 1);
  assert.match(broken.out, /not valid JSON/);
  assert.doesNotMatch(broken.out, /KEY123/);
});
test("a stopped Worker is noticed only when you use one", async () => {
  assert.equal((await check([at("old")], { USE_WORKER: "true" })).code, 1);
  assert.equal((await check([at("good")], { USE_WORKER: "true" })).code, 0);
});
test("the Worker run is marked as failed when a project fails", async () => {
  const env = (...l) => ({ PROJECTS: JSON.stringify(l) });
  await worker.scheduled({}, env(at("good")));
  const real = globalThis.setTimeout; // skip the waits between tries
  globalThis.setTimeout = (f, ms, ...rest) => real(f, ms === 5000 ? 1 : ms, ...rest);
  try { await assert.rejects(worker.scheduled({}, env(at("good"), at("paused"))), /1 failed: paused/); }
  finally { globalThis.setTimeout = real; }
});
