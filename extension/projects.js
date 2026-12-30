// Everything the popup, setup page and badge share. It only reads: pinging is GitHub's job.
export const LATE_HOURS = 24; // GitHub pings every 6 hours, so this is several missed runs
export const TEMPLATE_URL = "https://github.com/new?template_owner=JoanathanPS&template_name=supalive&name=my-supalive&visibility=private";

const REF = /^[a-z0-9]{20}$/;

function role(key) {
  try {
    return JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role;
  } catch {
    return undefined;
  }
}

/** Accepts a project URL, a dashboard link or a bare project ID. Returns the project URL, or undefined. */
export function projectUrl(text) {
  text = String(text ?? "").trim();
  if (REF.test(text)) return `https://${text}.supabase.co`;
  let url;
  try {
    url = new URL(text.includes("://") ? text : `https://${text}`);
  } catch {
    return undefined;
  }
  if (url.hostname === "supabase.com") {
    const ref = url.pathname.split("/").find((part) => REF.test(part));
    return ref && `https://${ref}.supabase.co`;
  }
  return url.protocol === "https:" && url.hostname.includes(".") ? url.origin : undefined;
}

export const refOf = (url) => /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(url ?? "")?.[1];

/** A page of the Supabase dashboard. Without a known project, Supabase asks which one. */
export function dashboard(url, page = "") {
  return `https://supabase.com/dashboard/project/${refOf(url) ?? "_"}${page && `/${page}`}`;
}

/** Checks one project and tidies it. Throws a message meant for the user. */
export function cleanProject({ name, url, key } = {}) {
  const clean = { name: String(name ?? "").trim(), url: projectUrl(url), key: String(key ?? "").trim() };
  if (!clean.name) throw new Error("Give the project a name.");
  if (!clean.url) throw new Error("That link doesn't look right. Copy the address of your project in Supabase.");
  if (!clean.key) throw new Error("Add the publishable key.");
  if (clean.key.startsWith("sb_secret_") || role(clean.key) === "service_role")
    throw new Error("That is a secret key, so it wasn't saved. Use the publishable key.");
  return clean;
}

export function parseList(text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    throw new Error("That is not a valid list. It should start with [ and end with ].");
  }
  if (!Array.isArray(list) || list.length === 0) throw new Error("The list is empty.");
  return list.map((p) => cleanProject(p ?? {}));
}

/** Adds projects. One with the same URL is replaced. */
export function merge(old, added) {
  const byUrl = new Map(old.map((p) => [p.url, p]));
  for (const p of added) byUrl.set(p.url, p);
  return [...byUrl.values()];
}

/** "https://github.com/me/my-supalive" or "me/my-supalive" becomes "me/my-supalive". */
export function parseRepo(text) {
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/.exec(String(text ?? "").trim());
  if (!m || m[1] === "github") throw new Error("Paste the address of your repo, like https://github.com/you/my-supalive");
  if (`${m[1]}/${m[2]}`.toLowerCase() === "joanathanps/supalive") throw new Error("That is the original. Make your own copy first, then paste its address.");
  return `${m[1]}/${m[2]}`;
}

export const github = {
  secrets: (repo) => `https://github.com/${repo}/settings/secrets/actions`,
  newSecret: (repo) => `https://github.com/${repo}/settings/secrets/actions/new`,
  runs: (repo) => `https://github.com/${repo}/actions/workflows/keepalive.yml`,
};

/** What goes into the PROJECTS secret. */
export const secretText = (projects) => JSON.stringify(projects.map(({ name, url, key }) => ({ name, url, key })), null, 2);

export function ago(hours) {
  if (hours < 1 / 60) return "just now";
  const [n, unit] = hours < 1 ? [Math.floor(hours * 60), "minute"] : hours < 48 ? [Math.floor(hours), "hour"] : [Math.floor(hours / 24), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

/** Asks one project when it was last pinged. State: ok, late, awake (no SQL yet), key or down. */
export async function check({ url, key }, { timeout = 15000, retryMs = 1500 } = {}) {
  const headers = { apikey: key };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`; // old anon keys
  const ask = () => fetch(`${url}/rest/v1/rpc/keepalive_status`, { headers, cache: "no-store", signal: AbortSignal.timeout(timeout) });
  try {
    let res;
    try {
      res = await ask();
    } catch {
      await new Promise((r) => setTimeout(r, retryMs)); // one hiccup is not a paused project
      res = await ask();
    }
    if (res.status === 401) return { state: "key", text: "Its key was refused" };
    if (res.status === 404 && (await res.json().catch(() => ({}))).code === "PGRST202") return { state: "awake", text: "Awake, needs the setup SQL" };
    if (!res.ok) return { state: "down", text: "Probably paused" };
    const { last, now } = await res.json();
    const hours = (Date.parse(now) - Date.parse(last)) / 3600000;
    if (!Number.isFinite(hours)) return { state: "late", text: "Never pinged yet" };
    return { state: hours >= LATE_HOURS ? "late" : "ok", hours, text: `Pinged ${ago(hours)}` };
  } catch {
    return { state: "down", text: "Probably paused" };
  }
}

/** The headline, and the sky behind it: day, dusk or night. */
export function verdict(results) {
  const names = (s) => results.filter((r) => r.state === s).map((r) => r.project.name);
  const say = (list, one, many) => (list.length === 1 ? `${list[0]} ${one}` : `${list.length} projects ${many}`);
  const [down, key, late] = ["down", "key", "late"].map(names);
  if (down.length) return { sky: "night", text: say(down, "is asleep", "are asleep") };
  if (key.length) return { sky: "dusk", text: say(key, "needs a new key", "need new keys") };
  if (late.length) return { sky: "dusk", text: say(late, "is getting sleepy", "are getting sleepy") };
  return { sky: "day", text: results.length === 1 ? `${results[0].project.name} is awake` : "Everyone's awake" };
}

export async function checkAll(projects) {
  const results = await Promise.all(projects.map(async (project) => ({ project, ...(await check(project)) })));
  await badge(results);
  return results;
}

async function badge(results) {
  const down = results.filter((r) => r.state === "down").length;
  const all = down + results.filter((r) => r.state === "late" || r.state === "key").length;
  await chrome.action.setBadgeBackgroundColor({ color: down ? "#d1304f" : "#ff9a5c" });
  await chrome.action.setBadgeText({ text: all ? String(all) : "" });
}
