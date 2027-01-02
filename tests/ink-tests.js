// Automatic tests for the ink blot of the theme switch (js/ink.js): that it is
// ink and not a circle, and that the copy of the old page never gets in the way.

import { INK_MS, blobOutline, canSpreadInk, createInk, dropletOutline, edgePoints, edgeRadius, dropletScale, isInkRunning, outlineAround, spreadInk, windowSides, withoutOverlaps } from "../js/ink.js";
import { mayAnimate, canAnimate, prepareFade } from "../js/motion.js";
import { createRequestCard } from "../js/board.js";
import { $, DONOR, RECIPIENT, SAFE, answerCheck, fillProfile, fillRequest, finishCheck, next, type, withForms } from "./form-fixture.js";

const WINDOWS = [{ x: 1180, y: 80, width: 1280, height: 800 }, { x: 60, y: 130, width: 360, height: 740 }];
const SEEDS = [1, 2, 3, 42, 99, 12345, 777777, 4000000000];
const everyInk = (check) => WINDOWS.every((size) => SEEDS.every((seed) => check(createInk({ ...size, seed }), size)));
const TIMES = [0.1, 0.3, 0.5, 0.8];

// 1 for a perfect circle, lower for anything with lobes: 4 x pi x area / outline squared.
export function roundness(points) {
  let area = 0;
  let outline = 0;
  points.forEach(([ax, ay], index) => {
    const [bx, by] = points[(index + 1) % points.length];
    area += (ax * by - bx * ay) / 2;
    outline += Math.hypot(bx - ax, by - ay);
  });
  return (4 * Math.PI * Math.abs(area)) / outline ** 2;
}

function lobes(ink, progress) {
  const radii = Array.from({ length: 360 }, (_, degree) => edgeRadius(ink, (degree * Math.PI) / 180, progress));
  return radii.filter((radius, i) => radius > radii.at(i - 1) && radius >= radii[(i + 1) % 360]).length;
}

const angleTo = (ink, { x, y }) => Math.atan2(y - ink.y, x - ink.x);
const distanceTo = (ink, { x, y }) => Math.hypot(x - ink.x, y - ink.y);

async function frames(count) {
  for (let i = 0; i < count; i += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

const copyOf = (part) => document.querySelector(`.ink-page .${part.className}`); // a copy has no ids

// Starts the ink over a small piece of page, and ends it afterwards.
async function withInk(run) {
  const part = document.createElement("div");
  part.id = "ink-test-part";
  part.className = "ink-test-part";
  const line = document.createElement("p");
  line.textContent = "sam@example.com";
  const select = document.createElement("select");
  select.append(new Option("A", "a"), new Option("B", "b"));
  part.append(line, select, document.createElement("button"));
  document.body.append(part);
  let stop = spreadInk({ x: 10, y: 10, oldTheme: "light" });
  const restart = () => {
    stop = spreadInk({ x: 10, y: 10, oldTheme: "dark" });
  };
  try {
    return await run({ part, restart });
  } finally {
    stop();
    part.remove();
  }
}

// Is this text anywhere in the copy: in its text, an attribute or a field?
const holds = (page, text) => page.outerHTML.includes(text) || [...page.querySelectorAll("input")].some(({ value }) => value.includes(text));

async function copyLacks(texts) {
  const stop = spreadInk({ x: 10, y: 10, oldTheme: "light" });
  try {
    const page = document.querySelector(".ink-page");
    const clean = () => page.children.length > 0 && texts.every((text) => !holds(page, text));
    const atOnce = clean();
    await frames(3);
    return atOnce && clean();
  } finally {
    stop();
  }
}

// The box around the blanked contact is still drawn, with its label.
async function copyKeepsContactBox() {
  const stop = spreadInk({ x: 10, y: 10, oldTheme: "light" });
  try {
    return document.querySelector(".ink-page .contact-line .contact-label").textContent === "Email";
  } finally {
    stop();
  }
}

// Starts the ink over the real forms, filled in as a donor, and ends it afterwards.
function withFormsAndInk(run) {
  return withForms(async () => {
    fillProfile(DONOR);
    answerCheck(SAFE);
    fillRequest();
    const stop = spreadInk({ x: 10, y: 10, oldTheme: "light" });
    try {
      return await run(document.querySelector(".ink-page"));
    } finally {
      stop();
    }
  });
}

// Is the old picture still there at this point? Asks the browser's own path code.
const pen = document.createElement("canvas").getContext("2d");
const keeps = (outline, { x, y }) => pen.isPointInPath(new Path2D(outline), x, y, "evenodd");

const circle = Array.from({ length: 360 }, (_, i) => [Math.cos((i * Math.PI) / 180), Math.sin((i * Math.PI) / 180)]);

export const tests = [
  ["Ink: it takes 900 to 1100 ms", () => INK_MS >= 900 && INK_MS <= 1100],
  ["Ink: the edge is not a circle (roundness under 0.8, a circle is 1)",
    () => roundness(circle) > 0.99 && everyInk((ink) => TIMES.every((time) => roundness(edgePoints(ink, time)) < 0.8))],
  ["Ink: the edge has at least 5 lobes", () => everyInk((ink) => TIMES.every((time) => lobes(ink, time) >= 5))],
  ["Ink: the edge wobbles, so its shape changes while it grows", () => everyInk((ink) => {
    const shape = (time) => edgeRadius(ink, 1, time) / edgeRadius(ink, 2, time);
    return Math.abs(shape(0.2) - shape(0.9)) > 0.001;
  })],
  ["Ink: at the end it covers the whole window, corners included", () => everyInk((ink, { width, height }) =>
    windowSides(width, height, 100).every(([x, y]) => distanceTo(ink, { x, y }) <= edgeRadius(ink, angleTo(ink, { x, y }), 1)))],
  ["Ink: it is still spreading at 75% of the time, so the whole second can be seen", () => everyInk((ink, { width, height }) =>
    windowSides(width, height).some(([x, y]) => distanceTo(ink, { x, y }) > edgeRadius(ink, angleTo(ink, { x, y }), 0.75)))],
  ["Ink: droplets have clearly different sizes", () => everyInk((ink) => {
    const sizes = ink.droplets.map((droplet) => droplet.size);
    return Math.max(...sizes) > 3 * Math.min(...sizes);
  })],
  ["Ink: most droplets land ahead of the edge", () => everyInk((ink) =>
    ink.droplets.filter((drop) => distanceTo(ink, drop) - drop.size > edgeRadius(ink, angleTo(ink, drop), drop.from)).length >= ink.droplets.length * 0.7)],
  ["Ink: the main blob has swallowed every droplet at the end", () => everyInk((ink) =>
    ink.droplets.every((drop) => distanceTo(ink, drop) < edgeRadius(ink, angleTo(ink, drop), 1)))],
  ["Ink: a droplet is not there before it lands, and fully there later",
    () => everyInk((ink) => ink.droplets.every((drop) => dropletScale(drop, drop.from) === 0 && dropletScale(drop, 1) === 1))],
  ["Ink: the same seed gives the same blot, another seed another one", () => {
    const shape = (seed) => JSON.stringify(createInk({ ...WINDOWS[0], seed }));
    return shape(5) === shape(5) && shape(5) !== shape(6);
  }],
  ["Ink: a hole is cut out of the window, the rest stays", () => {
    const outline = outlineAround(100, 80, ["M10 10H30V30H10Z"]);
    return !keeps(outline, { x: 20, y: 20 }) && keeps(outline, { x: 50, y: 50 }) && !keeps(outline, { x: 120, y: 50 });
  }],
  ["Ink: at the start the whole old picture is there", () => everyInk((ink, { width, height }) =>
    [[5, 5], [width - 5, height - 5], [width / 2, height / 2]].every(([x, y]) =>
      keeps(blobOutline(ink, 0, width, height), { x, y }) && keeps(dropletOutline(ink, 0, width, height), { x, y })))],
  ["Ink: the blob's hole starts at the switch and is everywhere at the end", () => everyInk((ink, { width, height }) =>
    !keeps(blobOutline(ink, 0.1, width, height), ink) &&
    [0.02, 0.25, 0.5, 0.75, 0.98].every((a) => [0.02, 0.25, 0.5, 0.75, 0.98].every((b) =>
      !keeps(blobOutline(ink, 1, width, height), { x: a * width, y: b * height }))))],
  ["Ink: every landed droplet is a hole of its own", () => everyInk((ink, { width, height }) => {
    const before = ink.droplets.every((drop) => keeps(dropletOutline(ink, 0, width, height), drop));
    const after = dropletOutline(ink, 1, width, height);
    return before && ink.droplets.every((drop) => !keeps(after, drop));
  })],
  ["Ink: droplets never overlap, and most of them are kept", () => everyInk((ink) => ink.droplets.length >= 16 &&
    ink.droplets.every((a, i) => ink.droplets.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) > 1.2 * (a.size + b.size))))],
  ["Ink: of two overlapping droplets the first one stays", () => {
    const [a, b, c] = [{ x: 0, y: 0, size: 10 }, { x: 15, y: 0, size: 10 }, { x: 40, y: 0, size: 10 }];
    const kept = withoutOverlaps([a, b, c]);
    return kept.length === 2 && kept[0] === a && kept[1] === c;
  }],
  ["Ink: this browser accepts the clip, and the page copy gets a new one while it spreads", () => withInk(async () => {
    const clips = () => [...document.querySelectorAll(".ink-view")].map((view) => getComputedStyle(view).clipPath);
    const first = clips();
    await frames(5);
    const later = clips();
    return canSpreadInk() && first.length === 2 && [...first, ...later].every((clip) => clip.startsWith("path(evenodd")) && later[0] !== first[0];
  })],
  ["Ink: the copy of the page can't be clicked, focused or read out", () => withInk(({ part }) => {
    const host = document.querySelector(".ink");
    return host.inert && host.getAttribute("aria-hidden") === "true" && getComputedStyle(host).pointerEvents === "none" &&
      document.getElementById(part.id) === part; // the live page's ids are found first
  })],
  ["Ink: clicks, keys and changed fields never end it", () => withInk(async ({ part }) => {
    const button = part.querySelector("button");
    document.body.click();
    button.click();
    button.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    part.querySelector("select").dispatchEvent(new Event("change", { bubbles: true }));
    await frames(3);
    return isInkRunning() && document.querySelectorAll(".ink").length === 1;
  })],
  ["Ink: a change to the page shows in the copy too, and removed text is gone from it", () => withInk(async ({ part }) => {
    await frames(2);
    const line = part.querySelector("p");
    const before = copyOf(part).textContent.includes("sam@example.com");
    line.textContent = "Something else";
    await frames(3);
    const copy = document.querySelector(".ink-page").textContent;
    return before && !copy.includes("sam@example.com") && copy.includes("Something else");
  })],
  ["Ink: the copy follows a dropdown's new choice", () => withInk(async ({ part }) => {
    await frames(2);
    const select = part.querySelector("select");
    select.value = "b";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await frames(3);
    return copyOf(part).querySelector("select").value === "b";
  })],

  // --- The copy is only a picture ---
  ["Ink copy: no id is on the page twice while the ink runs", () => withFormsAndInk((page) => {
    const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
    return ids.length > 50 && page.querySelector("form") !== null && new Set(ids).size === ids.length;
  })],
  ["Ink copy: it has no ids, names or links to other elements", () => withFormsAndInk((page) =>
    page.querySelectorAll("input").length > 20 &&
    page.querySelector("[id], [name], [for], [aria-labelledby], [aria-describedby], [aria-controls]") === null)],
  ["Ink copy: a live field keeps only its own label", () => withFormsAndInk((page) =>
    $("reg-contact-value").labels.length === 1 && !page.contains($("reg-contact-value").labels[0]))],
  ["Ink copy: it holds nothing typed, ticked or chosen in a form, and the live form keeps it all", () => withFormsAndInk((page) => {
    const empty = [...page.querySelectorAll("input")].every((input) => (["radio", "checkbox"].includes(input.type) ? !input.checked : input.value === "")) &&
      [...page.querySelectorAll("form select")].every((select) => select.selectedIndex <= 0);
    return empty && $("request-form").elements.forSomeoneElse.checked && $("reg-contact-value").value === DONOR.contactValue && $("req-city").value === "Beirut" &&
      $("register-form").querySelector('[name="weight"]:checked').value === "yes";
  })],
  ["Ink copy: the review's typed contact and name are not in it", () => withForms(async () => {
    fillProfile(RECIPIENT);
    next();
    next();
    const typed = [RECIPIENT.contactValue, RECIPIENT.firstName];
    const shown = typed.every((text) => $("register-review").textContent.includes(text));
    return shown && await copyLacks(typed) && typed.every((text) => $("register-review").textContent.includes(text));
  })],
  ["Ink copy: the reviewed self-check answers are not in it", () => withForms(async () => {
    fillProfile(DONOR);
    next();
    answerCheck(SAFE);
    finishCheck();
    $("register-form").querySelector("[data-step-back]").click(); // back to the answers
    const live = $("register-check-review").querySelectorAll("dd").length;
    const stop = spreadInk({ x: 10, y: 10, oldTheme: "light" });
    try {
      const lines = [...document.querySelectorAll(".ink-page .answer-review dd")];
      return live > 0 && lines.length === live && lines.every((line) => line.textContent.trim() === "");
    } finally {
      stop();
    }
  })],
  ["Ink copy: a contact typed while the ink runs stays out of it", () => withFormsAndInk(async (page) => {
    await frames(2);
    type($("reg-contact-value"), "00000999");
    await frames(3);
    return isInkRunning() && !holds(page, "00000999");
  })],
  ["Ink copy: a revealed donor contact on a card is not in it", async () => {
    const card = createRequestCard(
      { id: "r1", bloodType: "A+", hospital: "Cedar Demo Hospital", city: "Beirut", urgency: "low", deadline: "2099-01-01T10:00:00.000Z" },
      { view: { state: "owner", contact: { name: "Sam Smith", method: "email", value: "sam.card@example.com" } } });
    document.body.append(card);
    try {
      return card.textContent.includes("sam.card@example.com") && await copyLacks(["sam.card@example.com"]) && await copyKeepsContactBox();
    } finally {
      card.remove();
    }
  }],
  ["Ink copy: the app's styles use no ids, so the copy looks the same", () => {
    const selectors = (rules) => [...rules].flatMap((rule) => [rule.selectorText ?? "", ...selectors(rule.cssRules ?? [])]);
    const sheet = [...document.styleSheets].find(({ href }) => href?.includes("style.css"));
    const all = selectors(sheet.cssRules);
    return all.length > 100 && all.every((selector) => !selector.includes("#"));
  }],

  ["Ink: a second blot replaces the first", () => withInk(({ restart }) => {
    restart();
    return document.querySelectorAll(".ink").length === 1;
  })],
  ["Ink: it ends by itself after its time", () => withInk(async () => {
    await new Promise((resolve) => setTimeout(resolve, INK_MS + 500));
    return !isInkRunning() && document.querySelector(".ink") === null;
  })],

  // --- Other animations wait for the ink (js/motion.js) ---
  ["Motion: an action during the ink is told to skip its own animation", () => mayAnimate({ reducedMotion: false, inkRunning: true }) === false],
  ["Motion: without ink an action may animate", () => mayAnimate({ reducedMotion: false, inkRunning: false }) === true],
  ["Motion: reduced motion always skips it",
    () => [true, false].every((inkRunning) => mayAnimate({ reducedMotion: true, inkRunning }) === false)],
  ["Motion: a message shown during the ink stays plain, also once the ink is over", () => withInk(async ({ part }) => {
    const line = part.querySelector("p");
    prepareFade(line);
    const plain = canAnimate() === false && line.classList.contains("no-fade");
    await new Promise((resolve) => setTimeout(resolve, INK_MS + 500));
    return plain && line.classList.contains("no-fade");
  })],
];

// Runs every test and returns [{ name, passed }]. A test that crashes counts as failed.
export async function runTests() {
  const results = [];
  for (const [name, test] of tests) {
    let passed = false;
    try {
      passed = await test() === true;
    } catch (error) {
      console.error(`Test crashed: ${name}`, error);
    }
    results.push({ name, passed });
  }
  return results;
}
