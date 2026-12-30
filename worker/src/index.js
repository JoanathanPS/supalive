import { ping, parseProjects } from "./ping.js";

export default {
  async scheduled(_event, env) {
    const results = await Promise.all(parseProjects(env.PROJECTS).map((p) => ping(p)));
    for (const r of results) console.log(r.ok ? `OK ${r.name}` : `FAILED ${r.name}: ${r.error}`);
    const failed = results.filter((r) => !r.ok);
    // Throwing marks the run as failed in the Cloudflare dashboard.
    if (failed.length) throw new Error(`${failed.length} failed: ${failed.map((r) => r.name).join(", ")}`);
  },
};
