// Pings every project in PROJECTS. Exits with 1 if one does not answer.
// With USE_WORKER=true it also fails when the last write is too old, because then
// the Cloudflare Worker (every 6 hours) has missed at least two runs.
import { ping, parseProjects } from "../worker/src/ping.js";

const MAX_HOURS = 13;
const ci = process.env.GITHUB_ACTIONS === "true";
const fail = (text) => console.log(ci ? `::error::${text}` : `FAILED ${text}`);
const waitMs = Number(process.env.WAIT_MS ?? 5000);

let projects;
try {
  projects = parseProjects(process.env.PROJECTS);
} catch (e) {
  // Never print the value itself.
  fail(e instanceof SyntaxError ? "PROJECTS is not valid JSON" : e.message);
  process.exit(1);
}

let bad = 0;
for (const r of await Promise.all(projects.map((p) => ping(p, { waitMs })))) {
  if (!r.ok) {
    bad++;
    const hint = r.error === "HTTP 404" ? "Is sql/keepalive_ping.sql installed there?"
      : r.error === "HTTP 401" ? "Is the key right?" : "It may be paused.";
    fail(`${r.name}: ${r.error}. ${hint}`);
  } else if (process.env.USE_WORKER === "true" && r.ageHours > MAX_HOURS) {
    bad++;
    fail(`${r.name}: last write was ${r.ageHours.toFixed(1)} hours ago. The Cloudflare Worker may have stopped.`);
  } else console.log(`OK ${r.name}: previous write ${r.ageHours.toFixed(1)} hours ago`);
}
process.exit(bad ? 1 : 0);
