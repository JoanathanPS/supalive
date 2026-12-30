import { check, verdict, dashboardUrl, PAUSE_DAYS } from "./projects.js";

const $ = (id) => document.getElementById(id);
const order = ["down", "key", "late", "awake", "ok"];

function head(state, title, detail) {
  $("header").dataset.state = state;
  $("verdict").textContent = title;
  $("detail").textContent = detail;
}

function row(project, result) {
  const li = document.createElement("li");
  li.dataset.state = result.state;
  const top = document.createElement("div");
  top.className = "top";
  const link = document.createElement("a");
  link.href = dashboardUrl(project);
  link.target = "_blank";
  link.rel = "noreferrer";
  link.title = "Open in the Supabase dashboard";
  link.textContent = project.name;
  top.append(link);
  if (result.hours !== undefined) {
    const left = Math.max(0, Math.ceil(PAUSE_DAYS - result.hours / 24));
    const week = document.createElement("span");
    week.className = "week";
    week.role = "img";
    week.ariaLabel = week.title = `${left} of ${PAUSE_DAYS} days left before Supabase may see it as inactive`;
    for (let d = 0; d < PAUSE_DAYS; d++) week.append(Object.assign(document.createElement("i"), { className: d < left ? "left" : "" }));
    top.append(week);
  }
  const text = document.createElement("p");
  text.textContent = result.text;
  li.append(top, text);
  return li;
}

async function refresh() {
  const { projects = [] } = await chrome.storage.local.get("projects");
  $("refresh").hidden = projects.length === 0;
  $("edit").textContent = projects.length ? "Edit projects" : "Add projects";
  $("edit").classList.toggle("main", projects.length === 0);
  $("rows").replaceChildren();
  if (!projects.length) return head("", "No projects yet", "Add the projects you keep awake with supalive.");
  if (!navigator.onLine) return head("late", "You're offline", "Connect to the internet, then check again.");

  head("", "Checking…", "");
  $("refresh").disabled = true;
  const results = await Promise.all(projects.map(async (project) => ({ project, ...(await check(project)) })));
  results.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || a.project.name.localeCompare(b.project.name));
  const { state, text } = verdict(results);
  head(state, text, `${projects.length} ${projects.length === 1 ? "project" : "projects"}, checked at ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`);
  $("rows").replaceChildren(...results.map((r) => row(r.project, r)));
  $("refresh").disabled = false;
}

$("refresh").addEventListener("click", refresh);
$("edit").addEventListener("click", () => chrome.runtime.openOptionsPage());
await refresh();
