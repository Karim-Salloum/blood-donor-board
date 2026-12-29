// Automatic tests for the light and dark theme (js/theme.js, js/theme-start.js).
// The store tests briefly write to localStorage and ALWAYS put everything back.

import { THEME_KEY, chooseTheme, otherTheme, pressTheme, readSavedTheme, setUpThemeToggle } from "../js/theme.js";
import { INK_MS, isInkRunning } from "../js/ink.js";
import { createIcon } from "../js/icons.js";
import { loadData, addUser, deleteMyData, resetDemoData, setCurrentUser } from "../js/store.js";

// Runs `run`, then puts localStorage and the page's theme back.
async function withStorage(run) {
  const before = { ...localStorage };
  const theme = document.documentElement.dataset.theme;
  try {
    return await run();
  } finally {
    localStorage.clear();
    Object.entries(before).forEach(([key, value]) => localStorage.setItem(key, value));
    document.documentElement.dataset.theme = theme;
    while (isInkRunning()) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }
}

// A theme switch of its own on the page, starting in light.
const withSwitch = (run) => withStorage(async () => {
  localStorage.setItem(THEME_KEY, "light");
  const button = document.createElement("button");
  button.innerHTML = '<span class="switch-track"><span class="switch-knob"></span></span>';
  document.body.append(button);
  // Saved, page and switch: all three must say the same.
  const shows = (theme) => localStorage.getItem(THEME_KEY) === theme && document.documentElement.dataset.theme === theme &&
    button.getAttribute("aria-checked") === String(theme === "dark");
  try {
    setUpThemeToggle(button);
    return await run({ button, shows });
  } finally {
    button.remove();
  }
});
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Runs the real theme-start.js with a pretend storage, device and page.
async function startTheme(getItem, prefersDark) {
  const code = await (await fetch("js/theme-start.js")).text();
  const root = { dataset: {} };
  new Function("localStorage", "matchMedia", "document", code)(
    { getItem }, () => ({ matches: prefersDark }), { documentElement: root });
  return root.dataset.theme;
}

export const tests = [
  ["Theme: a saved choice wins over the device", () => chooseTheme("light", true) === "light" && chooseTheme("dark", false) === "dark"],
  ["Theme: without a choice it follows the device", () => chooseTheme(null, true) === "dark" && chooseTheme(null, false) === "light"],
  ["Theme: a damaged saved value is ignored",
    () => ["", "DARK", "purple", "{}", "<b>"].every((value) => chooseTheme(value, true) === "dark" && chooseTheme(value, false) === "light")],
  ["Theme: the toggle goes back and forth", () => otherTheme("light") === "dark" && otherTheme("dark") === "light"],
  ["Theme: blocked storage counts as no choice", () => readSavedTheme({ getItem() { throw new Error("blocked"); } }) === null],
  ["Theme: the preference has its own key", () => THEME_KEY === "bloodDonorBoard.theme"],
  ["Theme: theme-start.js always picks the same theme as theme.js", async () => {
    for (const saved of ["light", "dark", null, "purple", ""]) {
      for (const prefersDark of [true, false]) {
        if (await startTheme(() => saved, prefersDark) !== chooseTheme(saved, prefersDark)) {
          return false;
        }
      }
    }
    return true;
  }],
  ["Theme: theme-start.js survives blocked storage", async () => await startTheme(() => { throw new Error("blocked"); }, true) === "dark"],
  ["Theme: pressing the button saves at once, changes the page and shows a sun or a moon", () => withStorage(() => {
    localStorage.setItem(THEME_KEY, "light");
    const button = document.createElement("button");
    const knob = document.createElement("span");
    knob.className = "switch-knob";
    button.append(knob);
    document.body.append(button);
    const icon = () => knob.querySelector("path").getAttribute("d");
    const path = (name) => createIcon(name).querySelector("path").getAttribute("d");
    try {
      setUpThemeToggle(button);
      const before = button.getAttribute("aria-checked") === "false" && icon() === path("sun");
      button.click();
      const after = localStorage.getItem(THEME_KEY) === "dark" && document.documentElement.dataset.theme === "dark" &&
        button.getAttribute("aria-checked") === "true" && icon() === path("moon");
      return before && after;
    } finally {
      button.remove();
    }
  })],
  ["Theme lock: a press is ignored while the ink runs, and only then",
    () => pressTheme("light", true) === null && pressTheme("dark", true) === null && pressTheme("light", false) === "dark" && pressTheme("dark", false) === "light"],
  ["Theme lock: spamming during the ink changes nothing and doesn't restart it", () => withSwitch(async ({ button, shows }) => {
    button.click();
    if (calm()) {
      return shows("dark") && !isInkRunning();
    }
    const ink = document.querySelector(".ink");
    for (let press = 0; press < 5; press += 1) {
      button.click();
      await wait(40);
    }
    return ink !== null && document.querySelector(".ink") === ink && shows("dark");
  })],
  ["Theme lock: the first press after the ink works again", () => withSwitch(async ({ button, shows }) => {
    button.click();
    while (isInkRunning()) {
      button.click();
      await wait(50);
    }
    const kept = shows("dark");
    button.click();
    return kept && shows("light");
  })],
  ["Theme lock: under reduced motion every press counts", () => withSwitch(({ button }) => {
    const real = window.matchMedia;
    window.matchMedia = (query) => (query.includes("reduced-motion") ? { matches: true, addEventListener() {} } : real.call(window, query));
    try {
      const own = button.cloneNode(true); // a switch that is set up with this setting
      setUpThemeToggle(own);
      own.click();
      own.click();
      own.click();
      return !isInkRunning() && localStorage.getItem(THEME_KEY) === "dark" && own.getAttribute("aria-checked") === "true";
    } finally {
      window.matchMedia = real;
    }
  })],
  ["Theme lock: it opens by itself when the browser draws no more frames", () => withSwitch(async ({ button, shows }) => {
    const real = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0; // like a hidden tab
    try {
      button.click();
      const locked = isInkRunning() || calm();
      await wait(INK_MS + 1200);
      return locked && !isInkRunning() && document.querySelector(".ink") === null && shows("dark");
    } finally {
      window.requestAnimationFrame = real;
    }
  })],
  ["Theme lock: if the ink can't be drawn, the page still matches what was saved, and the lock opens", () => withSwitch(async ({ button, shows }) => {
    const real = document.body.append;
    document.body.append = () => { throw new Error("no ink today"); };
    try {
      button.click();
    } finally {
      delete document.body.append;
    }
    const matches = shows("dark") && document.body.append === real;
    await wait(INK_MS + 1200);
    return matches && !isInkRunning();
  })],
  ["Theme: 'Delete my data' and 'Reset demo data' keep the preference", () => withStorage(() => {
    localStorage.setItem(THEME_KEY, "dark");
    loadData();
    const user = addUser({ role: "requester", firstName: "Dana Demo", bloodType: "B+", city: "Beirut", contactMethod: "email",
      contactValue: "dana@example.com", available: false, eligibility: null, lastDonated: "" });
    setCurrentUser(user.id);
    const deleted = deleteMyData(user.id).ok && localStorage.getItem(THEME_KEY) === "dark";
    resetDemoData();
    return deleted && localStorage.getItem(THEME_KEY) === "dark";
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
