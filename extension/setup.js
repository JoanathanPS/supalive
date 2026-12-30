import { TEMPLATE_URL, checkAll, cleanProject, dashboard, github, merge, parseList, parseRepo, projectUrl, secretText } from "./projects.js";
import { face, sun } from "./face.js";

const $ = (id) => document.getElementById(id);
const sql = await (await fetch("keepalive_ping.sql")).text();
let state = {}; // projects, repo, sent
let results = new Map(); // project url -> last check

function say(id, kind, text) {
  $(id).className = `say ${kind}`;
  $(id).textContent = text;
}
async function save(changes) {
  await chrome.storage.local.set(changes);
  await load();
}
async function load() {
  state = { projects: [], ...(await chrome.storage.local.get(["projects", "repo", "sent"])) };
  show();
}
async function copyAndOpen(text, url) {
  await navigator.clipboard.writeText(text);
  await chrome.tabs.create({ url });
}
function button(text, label, onClick, className = "") {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: text, ariaLabel: label, className });
  b.addEventListener("click", onClick);
  return b;
}

function row(project) {
  const result = results.get(project.url) ?? { state: "wait", text: "Looking…" };
  const li = document.createElement("li");
  li.className = "who";
  li.dataset.state = result.state;
  const about = document.createElement("div");
  about.append(Object.assign(document.createElement("strong"), { textContent: project.name }), Object.assign(document.createElement("p"), { textContent: result.text }));
  li.append(face(project.name, result.state), about);
  if (result.state === "awake") li.append(button("Copy SQL and open editor", `Copy the setup SQL and open the editor for ${project.name}`, async () => {
    await copyAndOpen(sql, dashboard(project.url, "sql/new"));
    say("project-say", "good", `Paste it into the editor for ${project.name} and click Run. Then come back here.`);
  }, "main"));
  if (result.state === "down") li.append(button("Wake up", `Open ${project.name} in Supabase`, () => chrome.tabs.create({ url: dashboard(project.url) }), "main"));
  li.append(
    button("Edit", `Edit ${project.name}`, () => {
      const form = $("project-form");
      for (const field of ["name", "url", "key"]) form.elements[field].value = project[field];
      showKeyLink();
      form.elements.key.focus();
    }, "plain"),
    button("Remove", `Remove ${project.name}`, async () => {
      await save({ projects: state.projects.filter((p) => p.url !== project.url) });
      say("project-say", "good", `Removed ${project.name}. Send the new list to GitHub to stop its pings.`);
    }, "plain"),
  );
  return li;
}

function show() {
  const { projects, repo, sent } = state;
  const isSent = Boolean(repo && projects.length && sent === secretText(projects));
  $("list").replaceChildren(...projects.map(row));

  const done = { github: Boolean(repo), projects: projects.length > 0 && projects.every((p) => ["ok", "late"].includes(results.get(p.url)?.state)), send: isSent };
  for (const [i, id] of ["github", "projects", "send"].entries()) {
    $(id).classList.toggle("done", done[id]);
    $(id).querySelector(".n").textContent = done[id] ? "✓" : i + 1;
    $(id).querySelector(".n").ariaLabel = done[id] ? "Done" : `Step ${i + 1}`;
  }
  $("make").hidden = Boolean(repo);
  const input = $("repo-form").elements.repo;
  if (repo && document.activeElement !== input) input.value = `https://github.com/${repo}`;

  const ready = Boolean(repo && projects.length);
  $("copy-list").disabled = $("saved").disabled = !ready;
  $("send-buttons").hidden = !ready || isSent;
  $("run").hidden = !isSent;
  if (repo) $("run").href = github.runs(repo);
  $("send-text").textContent = !ready ? "Finish the first two steps, then this copies your list for you."
    : isSent ? "GitHub has your list. On the next page, click Run workflow to start the first ping. After that it runs by itself."
    : sent ? "Your list has changed. On GitHub, open PROJECTS, paste the new list and save it."
    : "On GitHub, type PROJECTS as the name, paste into Secret, and click Add secret.";
}

let looking = false;
async function look() {
  if (looking || !state.projects.length || !navigator.onLine) return;
  looking = true;
  const found = await checkAll(state.projects);
  results = new Map(found.map((r) => [r.project.url, r]));
  looking = false;
  show();
}

function onSubmit(id, sayId, work) {
  $(id).addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await work(event.currentTarget, new FormData(event.currentTarget));
    } catch (e) {
      say(sayId, "bad", e.message);
    }
  });
}
async function addProjects(added, form) {
  await save({ projects: merge(state.projects, added) });
  form.reset();
  showKeyLink();
  say("project-say", "", "Checking…");
  await look();
  const problem = added.map((p) => [p, results.get(p.url)?.state]).find(([, s]) => s !== "ok" && s !== "late");
  const who = added.length === 1 ? added[0].name : `${added.length} projects`;
  if (!problem) return say("project-say", "good", `${who} added and working.`);
  const next = { awake: "One thing left: run the setup SQL.", key: "The key was refused. Click Edit and check it.", down: "It isn't answering, so check the link or wake it up." };
  say("project-say", problem[1] === "awake" ? "good" : "bad", `Added ${who}. ${added.length > 1 ? `${problem[0].name}: ` : ""}${next[problem[1]] ?? ""}`);
}

function showKeyLink() {
  $("get-key").href = dashboard(projectUrl($("project-form").elements.url.value), "settings/api-keys");
}

onSubmit("repo-form", "repo-say", async (_form, data) => {
  const repo = parseRepo(data.get("repo"));
  await save(repo === state.repo ? { repo } : { repo, sent: "" }); // a different repo has no list yet
  say("repo-say", "good", "Saved.");
});
onSubmit("project-form", "project-say", (form, data) => addProjects([cleanProject(Object.fromEntries(data))], form));
onSubmit("list-form", "project-say", (form, data) => addProjects(parseList(data.get("list")), form));
$("project-form").elements.url.addEventListener("input", showKeyLink);
$("copy-list").addEventListener("click", async () => {
  await copyAndOpen(secretText(state.projects), state.sent ? github.secrets(state.repo) : github.newSecret(state.repo));
  say("send-say", "good", "Copied. Save it on GitHub, then come back and click \"I've saved it there\".");
});
$("saved").addEventListener("click", async () => {
  await save({ sent: secretText(state.projects) });
  say("send-say", "", "");
});
window.addEventListener("focus", look); // for example, back from the SQL editor

$("make").href = TEMPLATE_URL;
showKeyLink();
const s = sun("day");
s.classList.add("sun");
$("sky").firstElementChild.append(s);
await load();
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
await look();
