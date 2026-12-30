// Looks at the projects a few times a day, so the icon can show a number when something is wrong.
import { checkAll } from "./projects.js";

async function look() {
  const { projects = [] } = await chrome.storage.local.get("projects");
  if (navigator.onLine) await checkAll(projects);
}
const schedule = () => chrome.alarms.create("look", { delayInMinutes: 1, periodInMinutes: 360 });

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await schedule();
  if (reason === "install") await chrome.runtime.openOptionsPage();
});
chrome.runtime.onStartup.addListener(schedule);
chrome.alarms.onAlarm.addListener(look);
chrome.storage.onChanged.addListener((changes) => { if (changes.projects) look(); });
