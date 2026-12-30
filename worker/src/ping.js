// Calls public.keepalive_ping() in one project. Used by the Worker and by the GitHub check.
export async function ping({ name, url, key }, { tries = 3, waitMs = 5000 } = {}) {
  let error = "";
  for (let i = 1; i <= tries; i++) {
    try {
      const headers = { apikey: key, "Content-Type": "application/json" };
      // Old anon keys are JWTs and also go in Authorization. New publishable keys do not.
      if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
      const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/rpc/keepalive_ping`, {
        method: "POST", headers, body: "{}", signal: AbortSignal.timeout(20000),
      });
      if (res.ok) {
        const { previous, now } = await res.json();
        const ageHours = (Date.parse(now) - Date.parse(previous)) / 3600000;
        if (Number.isFinite(ageHours)) return { name, ok: true, ageHours };
        error = "unexpected reply";
      } else {
        error = `HTTP ${res.status}`;
        await res.body?.cancel();
      }
    } catch (e) {
      error = e.name === "TimeoutError" ? "timed out" : "could not connect";
    }
    if (i < tries) await new Promise((r) => setTimeout(r, waitMs));
  }
  return { name, ok: false, error };
}

export function parseProjects(json) {
  const list = JSON.parse(json || "[]");
  if (!Array.isArray(list) || list.length === 0) throw new Error("PROJECTS is empty");
  for (const p of list) if (!p.name || !p.url || !p.key) throw new Error("PROJECTS has an entry without name, url or key");
  return list;
}
