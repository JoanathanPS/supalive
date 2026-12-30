// Each project is a little face. Awake: eyes open. Late: half shut. Paused: asleep.
const NS = "http://www.w3.org/2000/svg";
const COLORS = ["#7cc6fe", "#ff9fb2", "#8fdcb0", "#c3a6ff", "#ffb86b", "#7fdcd6"];
const INK = "#2b2140";

function add(parent, tag, attrs) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  parent.append(el);
  return el;
}

/** Draws the eyes and mouth for a state, on a 40 by 40 grid. */
function features(svg, state) {
  const line = { fill: "none", stroke: INK, "stroke-width": 2.4, "stroke-linecap": "round" };
  if (state === "down") {
    add(svg, "path", { d: "M10 19q3 3 6 0M24 19q3 3 6 0", ...line });
    add(svg, "ellipse", { cx: 20, cy: 27, rx: 1.8, ry: 2.2, fill: INK });
    return;
  }
  const eyes = add(svg, "g", { class: "eyes" });
  for (const x of [13, 27]) {
    if (state === "late") add(eyes, "path", { d: `M${x - 3.4} 17.5h6.8a3.4 3.4 0 0 1-6.8 0z`, fill: INK });
    else add(eyes, "ellipse", { cx: x, cy: 18, rx: 2.8, ry: 3.6, fill: INK });
    if (state !== "late") add(eyes, "circle", { cx: x + 1, cy: 16.6, r: 1, fill: "#fff" });
  }
  const mouth = { ok: "M14.5 25q5.5 5 11 0", late: "M17 27h6", key: "M16 28q4-3.5 8 0", awake: "M16 26.5q4 2 8 0", wait: "M18 27h4" };
  add(svg, "path", { d: mouth[state] ?? mouth.wait, ...line });
}

export function face(name, state) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 40 40");
  svg.setAttribute("class", `face ${state}`);
  svg.setAttribute("aria-hidden", "true");
  const n = [...name].reduce((sum, c) => (sum * 31 + c.codePointAt(0)) % 9973, 7);
  add(svg, "rect", { width: 40, height: 40, rx: 12, fill: COLORS[n % COLORS.length], class: "skin" });
  features(svg, state);
  return svg;
}

/** The sun, or the moon at night. */
export function sun(sky) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 40 40");
  svg.setAttribute("aria-hidden", "true");
  add(svg, "circle", { cx: 20, cy: 20, r: 19, fill: { day: "#fff6d6", dusk: "#ffe0a3", night: "#cfcaf7" }[sky] });
  if (sky === "night") for (const [cx, cy, r] of [[29, 9, 2.6], [8, 27, 2], [31, 30, 1.6]]) add(svg, "circle", { cx, cy, r, fill: "#b4adea" });
  features(svg, { day: "ok", dusk: "late", night: "down" }[sky]);
  return svg;
}
