// Automatic tests for the ink blot of the theme switch (js/ink.js): that it is
// ink and not a circle, and that the copy of the old page never gets in the way.

import { INK_MS, createInk, edgePoints, edgeRadius, dropletScale, isInkRunning, maskId, spreadInk, windowSides } from "../js/ink.js";
import { mayAnimate, canAnimate, prepareFade } from "../js/motion.js";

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

const copyOf = (part) => document.querySelector(`.ink-page #${part.id}`);

// Starts the ink over a small piece of page, and ends it afterwards.
async function withInk(run) {
  const part = document.createElement("div");
  part.id = "ink-test-part";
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
  ["Ink: the mask's id is a new one in every frame", () => {
    const ids = Array.from({ length: 200 }, (_, frame) => maskId(frame));
    return new Set(ids).size === ids.length && ids.every((id) => /^ink-mask-\d+$/.test(id));
  }],
  ["Ink: the picture always uses the current mask, and changes its style so Safari repaints it", () => withInk(async () => {
    const mask = document.querySelector(".ink mask");
    const used = () => getComputedStyle(document.querySelector(".ink-view")).maskImage;
    const first = used();
    const firstFits = first.includes(`#${mask.id}"`);
    await frames(3);
    return firstFits && used() !== first && used().includes(`#${mask.id}"`);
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
