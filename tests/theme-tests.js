// Automatic tests for the light and dark theme (js/theme.js, js/theme-start.js).
// The store tests briefly write to localStorage and ALWAYS put everything back.

import { THEME_KEY, chooseTheme, otherTheme, readSavedTheme, setUpThemeToggle } from "../js/theme.js";
import { isInkRunning } from "../js/ink.js";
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
