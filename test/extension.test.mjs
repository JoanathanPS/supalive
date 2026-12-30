import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { cleanProject, parseList, merge, dashboardUrl, ago, check, verdict } from "../extension/projects.js";

const good = { name: " a ", url: "https://abcdefghijklmnopqrst.supabase.co/", key: " sb_publishable_1 " };
const jwt = (role) => `eyJh.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.x`;
const answers = async (status, body) => {
  const real = globalThis.fetch;
  let call;
  globalThis.fetch = async (...a) => { call = a; if (status === 0) throw new TypeError("Failed to fetch"); return Response.json(body ?? {}, { status }); };
  try { return { ...(await check({ url: "https://x.supabase.co", key: "sb_publishable_1" })), call }; } finally { globalThis.fetch = real; }
};
const last = (h) => ({ last: new Date(Date.now() - h * 3600000).toISOString(), now: new Date().toISOString() });

test("projects are tidied, and secret keys refused", () => {
  assert.deepEqual(cleanProject(good), { name: "a", url: "https://abcdefghijklmnopqrst.supabase.co", key: "sb_publishable_1" });
  assert.ok(cleanProject({ ...good, key: jwt("anon") }));
  for (const bad of [{ key: "sb_secret_1" }, { key: jwt("service_role") }, { key: "" }, { name: "" }, { url: "nope" }, { url: "http://x.co" }])
    assert.throws(() => cleanProject({ ...good, ...bad }));
  for (const bad of ["", "{}", "[]", "[null]"]) assert.throws(() => parseList(bad), Error);
  assert.equal(merge([cleanProject(good)], [{ ...cleanProject(good), name: "b" }]).length, 1);
});
test("it reads and never pings", async () => {
  const r = await answers(200, last(3));
  assert.match(r.call[0], /rpc\/keepalive_status$/);
  assert.equal(r.call[1].method, undefined); // GET, which Supabase runs read-only
  for (const f of ["projects.js", "popup.js", "options.js"]) assert.doesNotMatch(readFileSync(`extension/${f}`, "utf8"), /keepalive_ping|POST/);
});
test("every answer gets the right state", async () => {
  const s = async (...a) => (await answers(...a)).state;
  assert.equal(await s(200, last(3)), "ok");
  assert.equal(await s(200, last(30)), "late");
  assert.equal(await s(200, { last: null, now: new Date() }), "late");
  assert.equal(await s(404, { code: "PGRST202" }), "awake");
  assert.equal(await s(404), "down");
  assert.equal(await s(401), "key");
  assert.equal(await s(540), "down");
  assert.equal(await s(0), "down");
});
test("the headline names the worst problem", () => {
  const v = (...s) => verdict(s.map((state) => ({ state }))).text;
  assert.equal(v("ok", "ok"), "Everything is up to date");
  assert.equal(v("ok", "awake"), "Everything is awake");
  assert.equal(v("late", "down", "down"), "2 projects are not answering");
  assert.equal(v("ok", "late"), "1 project is missing its pings");
});
test("times and links read well", () => {
  assert.deepEqual([0, 0.5, 1, 47, 72].map(ago), ["just now", "30 minutes ago", "1 hour ago", "47 hours ago", "3 days ago"]);
  assert.equal(dashboardUrl(cleanProject(good)), "https://supabase.com/dashboard/project/abcdefghijklmnopqrst");
  assert.equal(dashboardUrl({ url: "https://db.example.com" }), "https://supabase.com/dashboard/projects");
});
test("the manifest asks for storage only, and its files exist", () => {
  const m = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
  assert.deepEqual(m.permissions, ["storage"]);
  assert.equal(m.host_permissions, undefined);
  for (const [size, f] of Object.entries(m.icons)) assert.equal(readFileSync(`extension/${f}`).readUInt32BE(16), Number(size));
  for (const f of [m.action.default_popup, m.options_ui.page]) assert.ok(existsSync(`extension/${f}`));
});
