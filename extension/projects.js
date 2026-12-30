// Everything the popup and the project list page share. It only reads: pinging is GitHub's job.
export const LATE_HOURS = 24; // GitHub pings every 6 hours, so this is several missed runs
export const PAUSE_DAYS = 7;

function role(key) {
  try {
    return JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role;
  } catch {
    return undefined;
  }
}

/** Checks one project and tidies it. Throws a message meant for the user. */
export function cleanProject({ name, url, key } = {}) {
  name = String(name ?? "").trim();
  key = String(key ?? "").trim();
  if (!name) throw new Error("Give the project a name.");
  let parsed;
  try {
    parsed = new URL(String(url ?? "").trim());
  } catch {
    throw new Error(`${name}: the URL should look like https://your-ref.supabase.co`);
  }
  if (parsed.protocol !== "https:") throw new Error(`${name}: the URL has to start with https://`);
  if (!key) throw new Error(`${name}: add its publishable key.`);
  if (key.startsWith("sb_secret_") || role(key) === "service_role")
    throw new Error(`${name}: that is a secret key. Use the publishable key, and don't put a secret key in a browser.`);
  return { name, url: parsed.origin, key };
}

export function parseList(text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    throw new Error("That is not a valid list. It should start with [ and end with ].");
  }
  if (!Array.isArray(list) || list.length === 0) throw new Error("The list is empty.");
  return list.map(cleanProject);
}

/** Adds projects. One with the same URL is replaced. */
export function merge(old, added) {
  const byUrl = new Map(old.map((p) => [p.url, p]));
  for (const p of added) byUrl.set(p.url, p);
  return [...byUrl.values()];
}

export function dashboardUrl({ url }) {
  const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(url)?.[1];
  return ref ? `https://supabase.com/dashboard/project/${ref}` : "https://supabase.com/dashboard/projects";
}

export function ago(hours) {
  if (hours < 1 / 60) return "just now";
  const [n, unit] = hours < 1 ? [Math.floor(hours * 60), "minute"] : hours < 48 ? [Math.floor(hours), "hour"] : [Math.floor(hours / 24), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

/** Asks one project when it was last pinged. State: ok, late, awake, key or down. */
export async function check({ url, key }, { timeout = 15000 } = {}) {
  const headers = { apikey: key };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`; // old anon keys
  try {
    const res = await fetch(`${url}/rest/v1/rpc/keepalive_status`, { headers, cache: "no-store", signal: AbortSignal.timeout(timeout) });
    if (res.status === 401) return { state: "key", text: "Its key was refused. Update it in your list." };
    if (res.status === 404) {
      const code = (await res.json().catch(() => ({}))).code;
      if (code === "PGRST202") return { state: "awake", text: "Awake. Run the latest ping SQL to see its last ping." };
    }
    if (!res.ok) return { state: "down", text: `Not answering (${res.status}). It may be paused.` };
    const { last, now } = await res.json();
    const hours = (Date.parse(now) - Date.parse(last)) / 3600000;
    if (!Number.isFinite(hours)) return { state: "late", text: "Awake, but never pinged." };
    if (hours >= LATE_HOURS) return { state: "late", hours, text: `Last ping ${ago(hours)}. Check your GitHub Actions.` };
    return { state: "ok", hours, text: `Last ping ${ago(hours)}` };
  } catch {
    return { state: "down", text: "Not answering. It may be paused." };
  }
}

/** The one line at the top. */
export function verdict(results) {
  const count = (s) => results.filter((r) => r.state === s).length;
  const some = (n, one, many) => (n === 1 ? `1 project ${one}` : `${n} projects ${many}`);
  if (count("down")) return { state: "down", text: some(count("down"), "is not answering", "are not answering") };
  if (count("key")) return { state: "late", text: some(count("key"), "has a wrong key", "have a wrong key") };
  if (count("late")) return { state: "late", text: some(count("late"), "is missing its pings", "are missing their pings") };
  if (count("awake")) return { state: "ok", text: "Everything is awake" };
  return { state: "ok", text: "Everything is up to date" };
}
