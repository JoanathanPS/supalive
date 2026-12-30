// Runs the real command with a fake Supabase API. Nothing here goes online.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const home = mkdtempSync(join(tmpdir(), "supalive-"));
test.after(() => rmSync(home, { recursive: true }));
const conf = join(home, "conf"), bin = join(home, "bin"), log = join(home, "log");
mkdirSync(bin); mkdirSync(conf);

writeFileSync(join(bin, "curl"), `#!/usr/bin/env bash
auth=$(cat); url="\${@: -1}"; body=""; while [ $# -gt 0 ]; do [ "$1" = --data-raw ] && body=$2; shift; done
echo "$url $body" | tr '\\n' ' ' >> "${log}"; echo >> "${log}"
case "$auth" in *sbp_good*) ;; *) echo "curl: (22) error: 401" >&2; exit 22;; esac
case "$url" in
  */v1/projects) echo '[{"name":"My App","ref":"aaaa","status":"ACTIVE_HEALTHY","region":"x","database":{"version":"17"}},{"name":"Sleepy","ref":"bbbb","status":"INACTIVE","region":"x","database":{"version":"17"}}]';;
  */api-keys) echo '[{"name":"service_role","type":"legacy","api_key":"SECRET1"},{"name":"anon","type":"legacy","api_key":"eyJanon"},{"name":"default","type":"secret","api_key":"SECRET2"},{"name":"default","type":"publishable","api_key":"sb_publishable_1"}]';;
  */read-only) echo '[{"y":false}]';;
  *) echo '[]';;
esac
`, { mode: 0o755 });
writeFileSync(join(home, "stub.mjs"), `globalThis.fetch = async () => process.env.DEAD ? new Response("", { status: 540 })
  : Response.json({ previous: new Date(Date.now() - 3600000), now: new Date() });`);
writeFileSync(join(bin, "gh"), `#!/usr/bin/env bash
if [ "$1" = repo ]; then echo PRIVATE; else echo "gh $*" >> "${log}"; cat > "${home}/secret"; fi
`, { mode: 0o755 });

const env = { ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}`, SUPALIVE_CONFIG: conf, WAIT_MS: "1", NODE_OPTIONS: `--import=${join(home, "stub.mjs")}` };
const cmd = resolve("bin/supalive");
const run = (...args) => {
  const r = spawnSync(cmd, args, { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { code: r.status, out: r.stdout + r.stderr };
};
// "script" gives the command a real terminal, so its questions can be answered.
const answer = (input, line, extra = {}) => {
  const r = spawnSync("script", ["-qec", `${cmd} ${line}`, "/dev/null"], { env: { ...env, ...extra }, encoding: "utf8", input });
  return { code: r.status, out: r.stdout };
};
const token = (t) => writeFileSync(join(conf, "env"), `SUPABASE_ACCESS_TOKEN=${t}\n`);
const list = () => JSON.parse(readFileSync(join(conf, "projects.json"), "utf8"));

test("help works without any setup, and login is asked for first", () => {
  assert.equal(run().code, 0);
  assert.equal(run("nonsense").code, 1);
  assert.match(run("list").out, /supalive login/);
});
test("login refuses a bad token and keeps the old one", () => {
  token("sbp_good1");
  const bad = answer("sbp_bad\n", "login");
  assert.equal(bad.code, 1);
  assert.match(readFileSync(join(conf, "env"), "utf8"), /sbp_good1/);
  assert.ok(!existsSync(join(conf, "env.try")));
  const good = answer("sbp_good2\n", "login");
  assert.equal(good.code, 0, good.out);
  assert.doesNotMatch(good.out, /\n.*Logged.*sbp_good2/);
  assert.match(readFileSync(join(conf, "env"), "utf8"), /sbp_good2/);
  assert.equal(statSync(join(conf, "env")).mode & 0o777, 0o600);
});
test("list shows paused projects", () => assert.match(run("list").out, /Sleepy\s+bbbb\s+INACTIVE/));
test("add changes nothing without a yes", () => {
  assert.equal(run("add", "my app").code, 1);
  assert.equal(answer("n\n", "add aaaa").code, 1);
  assert.doesNotMatch(readFileSync(log, "utf8"), /database\/query \{/);
  assert.ok(!existsSync(join(conf, "projects.json")));
});
test("add does not list a project that does not answer", () => {
  assert.equal(answer("y\n", "add aaaa", { DEAD: "1" }).code, 1);
  assert.ok(!existsSync(join(conf, "projects.json")));
});
test("add installs the SQL and saves only the public key, once", () => {
  for (let i = 0; i < 2; i++) assert.equal(answer("y\n", "add aaaa").code, 0);
  assert.match(readFileSync(log, "utf8"), /database\/query \{.*keepalive_ping/);
  assert.deepEqual(list(), [{ name: "My App", url: "https://aaaa.supabase.co", key: "sb_publishable_1" }]);
  assert.equal(statSync(join(conf, "projects.json")).mode & 0o777, 0o600);
  assert.equal(run("ping").code, 0);
});
test("paused projects are refused", () => assert.match(run("add", "Sleepy").out, /INACTIVE/));
test("deploy github sends the list as the secret", () => {
  assert.equal(run("deploy", "github", "me/x").code, 1);
  assert.equal(answer("y\n", "deploy github me/x").code, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(home, "secret"), "utf8")), list());
});
test("writes and restores need the project name typed", () => {
  assert.equal(run("restore", "Sleepy").code, 1);
  assert.equal(answer("wrong\n", "restore Sleepy").code, 1);
  assert.doesNotMatch(readFileSync(log, "utf8"), /restore/);
});
test("link remembers a folder", () => {
  mkdirSync(join(home, "repo/supabase"), { recursive: true });
  assert.equal(run("link", "aaaa", home).code, 1);
  assert.equal(run("link", "aaaa", join(home, "repo")).code, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(conf, "repos.json"), "utf8")), { aaaa: join(home, "repo") });
});
test("remove takes a project off the list", () => {
  assert.equal(run("remove", "aaaa").code, 0);
  assert.deepEqual(list(), []);
  assert.equal(run("ping").code, 1);
});
