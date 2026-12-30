import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { ago, check, cleanProject, dashboard, merge, parseList, parseRepo, projectUrl, secretText, verdict } from "../extension/projects.js";
import { parseProjects } from "../worker/src/ping.js";

const ref = "abcdefghijklmnopqrst", url = `https://${ref}.supabase.co`;
const good = { name: " a ", url: `${url}/`, key: " sb_publishable_1 " };
const jwt = (role) => `eyJh.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.x`;
const last = (h) => ({ last: new Date(Date.now() - h * 3600000).toISOString(), now: new Date().toISOString() });
async function answers(...replies) {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async (...a) => {
    calls.push(a);
    const [status, body] = replies[Math.min(calls.length, replies.length) - 1];
    if (status === 0) throw new TypeError("Failed to fetch");
    return Response.json(body ?? {}, { status });
  };
  try { return { ...(await check({ url, key: "sb_publishable_1" }, { retryMs: 1 })), calls }; } finally { globalThis.fetch = real; }
}

test("a project can be pasted as a URL, a dashboard link or an ID", () => {
  for (const text of [ref, url, `${url}/rest/v1/`, `${ref}.supabase.co`, `https://supabase.com/dashboard/project/${ref}/settings/api-keys?x=1`, ` ${url} `])
    assert.equal(projectUrl(text), url, text);
  assert.equal(projectUrl("https://db.example.com/x"), "https://db.example.com");
  for (const text of ["", "nope", "http://x.co", "https://supabase.com/dashboard/projects", undefined]) assert.equal(projectUrl(text), undefined, text);
});
test("projects are tidied, and secret keys refused", () => {
  assert.deepEqual(cleanProject(good), { name: "a", url, key: "sb_publishable_1" });
  assert.ok(cleanProject({ ...good, key: jwt("anon") }));
  for (const bad of [{ key: "sb_secret_1" }, { key: jwt("service_role") }, { key: "" }, { name: "" }, { url: "nope" }])
    assert.throws(() => cleanProject({ ...good, ...bad }));
  for (const bad of ["", "{}", "[]", "[null]"]) assert.throws(() => parseList(bad), (e) => e.constructor === Error);
  assert.deepEqual(merge([cleanProject(good)], [{ ...cleanProject(good), name: "b" }]).map((p) => p.name), ["b"]);
});
test("the copied list is exactly what the pinger reads", () => {
  const list = [cleanProject(good)];
  assert.deepEqual(parseProjects(secretText(list)), list);
  assert.deepEqual(parseList(secretText(list)), list);
});
test("a repo can be pasted in the usual ways, but not the original", () => {
  for (const t of ["me/my-supalive", "https://github.com/me/my-supalive", "https://github.com/me/my-supalive.git", "github.com/me/my-supalive/settings/secrets/actions?x"])
    assert.equal(parseRepo(t), "me/my-supalive", t);
  for (const t of ["", "me", "https://github.com/me", "https://example.com/a/b", "https://github.com/JoanathanPS/supalive"]) assert.throws(() => parseRepo(t), undefined, t);
});
test("it reads and never pings", async () => {
  const r = await answers([200, last(3)]);
  assert.match(r.calls[0][0], /rpc\/keepalive_status$/);
  assert.equal(r.calls[0][1].method, undefined); // GET, which Supabase runs read-only
  for (const f of readdirSync("extension").filter((f) => f.endsWith(".js"))) assert.doesNotMatch(readFileSync(`extension/${f}`, "utf8"), /rpc\/keepalive_ping|POST/, f);
});
test("every answer gets the right state", async () => {
  const s = async (...a) => (await answers(...a)).state;
  assert.equal(await s([200, last(3)]), "ok");
  assert.equal(await s([200, last(30)]), "late");
  assert.equal(await s([200, { last: null, now: new Date() }]), "late");
  assert.equal(await s([404, { code: "PGRST202" }]), "awake");
  assert.equal(await s([404]), "down");
  assert.equal(await s([401]), "key");
  assert.equal(await s([540]), "down");
  assert.equal(await s([0]), "down");
  assert.equal(await s([0], [200, last(1)]), "ok"); // one network hiccup is forgiven
});
test("the headline names the worst problem", () => {
  const v = (...s) => verdict(s.map((state, i) => ({ state, project: { name: "abc"[i] } })));
  assert.deepEqual(v("ok", "awake"), { sky: "day", text: "Everyone's awake" });
  assert.deepEqual(v("ok"), { sky: "day", text: "a is awake" });
  assert.deepEqual(v("ok", "late"), { sky: "dusk", text: "b is getting sleepy" });
  assert.deepEqual(v("late", "down", "down"), { sky: "night", text: "2 projects are asleep" });
});
test("times and links read well", () => {
  assert.deepEqual([0, 0.5, 1, 47, 72].map(ago), ["just now", "30 minutes ago", "1 hour ago", "47 hours ago", "3 days ago"]);
  assert.equal(dashboard(url, "sql/new"), `https://supabase.com/dashboard/project/${ref}/sql/new`);
  assert.equal(dashboard(undefined, "settings/api-keys"), "https://supabase.com/dashboard/project/_/settings/api-keys");
});
test("the manifest asks for little, and its files exist", () => {
  const m = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
  assert.deepEqual(m.permissions, ["storage", "alarms"]);
  assert.equal(m.host_permissions, undefined);
  assert.ok(m.name.length <= 75 && m.description.length <= 132, `${m.description.length}`);
  for (const [size, f] of Object.entries(m.icons)) assert.equal(readFileSync(`extension/${f}`).readUInt32BE(16), Number(size));
  for (const f of [m.action.default_popup, m.options_ui.page, m.background.service_worker]) assert.ok(existsSync(`extension/${f}`), f);
});
test("the extension carries the current SQL", () => {
  assert.equal(readFileSync("extension/keepalive_ping.sql", "utf8"), readFileSync("sql/keepalive_ping.sql", "utf8"));
});
