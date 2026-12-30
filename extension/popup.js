import { checkAll, verdict, dashboard, github, secretText } from "./projects.js";
import { face, sun } from "./face.js";

const $ = (id) => document.getElementById(id);
const order = ["down", "key", "late", "awake", "ok"];
const { projects = [], repo, sent } = await chrome.storage.local.get(["projects", "repo", "sent"]);

function setSky(sky, title, detail = "") {
  $("sky").dataset.sky = sky;
  $("sky").querySelector(".sun")?.remove();
  if (sky !== "wait") {
    const s = sun(sky);
    s.classList.add("sun");
    $("sky").append(s);
  }
  $("verdict").textContent = title;
  $("detail").textContent = detail;
}

async function setup(part = "") {
  await chrome.tabs.create({ url: chrome.runtime.getURL(`setup.html${part}`) });
  window.close();
}

function fix({ state, project }) {
  if (state === "down") return ["Wake up", dashboard(project.url)];
  if (state === "late") return repo ? ["Fix pings", github.runs(repo)] : ["Set up pings", "setup.html#github"];
  if (state === "key") return ["Fix key", "setup.html#projects"];
  if (state === "awake") return ["Finish", "setup.html#projects"];
}

function row(result) {
  const { project, state, text } = result;
  const li = document.createElement("li");
  li.className = "who";
  li.dataset.state = state;
  const about = document.createElement("div");
  const strong = document.createElement("strong");
  const link = Object.assign(document.createElement("a"), { href: dashboard(project.url), target: "_blank", rel: "noreferrer", title: `Open ${project.name} in Supabase`, textContent: project.name });
  strong.append(link);
  about.append(strong, Object.assign(document.createElement("p"), { textContent: text }));
  li.append(face(project.name, state), about);
  const todo = fix(result);
  if (todo) li.append(Object.assign(document.createElement("a"), { className: "button", textContent: todo[0], href: todo[1], target: "_blank", ariaLabel: `${todo[0]}: ${project.name}` }));
  return li;
}

function note() {
  const text = !projects.length ? "" : !repo ? "Nothing is pinging these yet." : sent !== secretText(projects) ? "GitHub doesn't have your latest list." : "";
  $("note").hidden = !text;
  $("note").firstElementChild.textContent = text;
  $("note").lastElementChild.textContent = repo ? "Send it" : "Set it up";
}

async function look() {
  if (!projects.length) return setSky("day", "Let's wake up your projects");
  if (!navigator.onLine) return setSky("dusk", "You're offline", "Connect, then look again.");
  setSky("wait", "Looking…");
  $("rows").replaceChildren(...projects.map((project) => row({ project, state: "wait", text: "Looking…" })));
  $("again").disabled = true;
  const results = await checkAll(projects);
  results.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || a.project.name.localeCompare(b.project.name));
  const { sky, text } = verdict(results);
  const awake = results.filter((r) => r.state !== "down").length;
  setSky(sky, text, results.length === 1 ? "" : sky === "day" ? `${results.length} projects, all answering` : `${awake} of ${results.length} are answering`);
  $("rows").replaceChildren(...results.map(row));
  $("again").disabled = false;
}

$("again").hidden = !projects.length;
$("add").textContent = projects.length ? "Edit projects" : "Get started";
$("add").classList.toggle("main", !projects.length);
$("add").addEventListener("click", () => setup(projects.length ? "#projects" : ""));
$("note").lastElementChild.addEventListener("click", () => setup(repo ? "#send" : "#github"));
$("again").addEventListener("click", look);
if (repo) { $("runs").hidden = false; $("runs").href = github.runs(repo); }
note();
await look();
