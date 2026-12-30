import { cleanProject, parseList, merge } from "./projects.js";

const $ = (id) => document.getElementById(id);
const load = async () => (await chrome.storage.local.get("projects")).projects ?? [];

function say(state, text) {
  $("message").dataset.state = state;
  $("message").textContent = text;
  $("message").scrollIntoView({ block: "nearest" });
}

async function show() {
  $("saved").replaceChildren(...(await load()).map((p) => {
    const li = document.createElement("li");
    const about = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = p.name;
    const url = document.createElement("p");
    url.className = "quiet";
    url.textContent = p.url;
    about.append(name, url);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.ariaLabel = `Remove ${p.name}`;
    remove.addEventListener("click", async () => {
      await chrome.storage.local.set({ projects: (await load()).filter((o) => o.url !== p.url) });
      await show();
      say("ok", `Removed ${p.name} from this list. GitHub still pings it.`);
    });
    li.append(about, remove);
    return li;
  }));
}

function onSubmit(id, read) {
  $(id).addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const added = read(new FormData(form));
      await chrome.storage.local.set({ projects: merge(await load(), added) });
      form.reset();
      await show();
      say("ok", added.length === 1 ? `Added ${added[0].name}` : `Added ${added.length} projects`);
    } catch (e) {
      say("down", e.message);
    }
  });
}

onSubmit("one", (data) => [cleanProject(Object.fromEntries(data))]);
onSubmit("many", (data) => parseList(data.get("list")));
await show();
