// Light and dark theme. The colours are in style.css (:root[data-theme="dark"]).
//
// The choice is a preference of this browser, not personal data. It has its own
// localStorage key, so "Delete my data" and "Reset demo data" leave it alone.

import { createIcon } from "./icons.js";
import { canSpreadInk, isInkRunning, spreadInk } from "./ink.js";
import { duration } from "./motion.js";
import { stopExpanding } from "./expand.js";
import { setSwitch } from "./switch.js";

export const THEME_KEY = "bloodDonorBoard.theme";

// --- Pure functions ---

// The visitor's own choice wins. Without one (or with a damaged value) the theme
// follows the device.
export function chooseTheme(saved, prefersDark) {
  if (saved === "light" || saved === "dark") {
    return saved;
  }
  return prefersDark ? "dark" : "light";
}

export function otherTheme(theme) {
  return theme === "dark" ? "light" : "dark";
}

// What a press on the switch does: the new theme, or null when it is ignored. While
// the ink is spreading every press is ignored, on every device, so the ink always
// finishes. Without ink (reduced motion, an old browser) nothing is ever ignored.
export function pressTheme(theme, inkRunning) {
  return inkRunning ? null : otherTheme(theme);
}

// --- Saving ---

export function readSavedTheme(storage = localStorage) {
  try {
    return storage.getItem(THEME_KEY);
  } catch (error) {
    return null;
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (error) {
    console.warn("Could not save the theme in this browser.", error);
  }
}

// --- The switch in the header ---

export function setUpThemeToggle(button) {
  const root = document.documentElement;
  const device = window.matchMedia("(prefers-color-scheme: dark)");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let theme = chooseTheme(readSavedTheme(), device.matches);
  let chosen = theme === readSavedTheme(); // also remembers the choice when storage is blocked
  let timer = 0;
  const knob = button.querySelector(".switch-knob");

  function apply() {
    root.dataset.theme = theme;
    setSwitch(button, theme === "dark");
    knob.replaceChildren(createIcon(theme === "dark" ? "moon" : "sun"));
  }

  // For browsers without clip-path: path(): the colours change at once and the content fades in.
  function fade() {
    root.classList.add("theme-fade");
    clearTimeout(timer);
    timer = setTimeout(() => root.classList.remove("theme-fade"), duration("--time-theme-fade"));
  }

  button.addEventListener("click", () => {
    const newTheme = pressTheme(theme, isInkRunning());
    if (newTheme === null) {
      return;
    }
    const oldTheme = theme;
    theme = newTheme;
    chosen = true;
    saveTheme(theme); // saved first: nothing waits for the animation
    if (calm.matches) {
      apply();
    } else if (canSpreadInk()) {
      stopExpanding(); // a form that is opening or closing is finished first
      const box = knob.parentElement.getBoundingClientRect();
      try {
        spreadInk({ x: box.left + box.width / 2, y: box.top + box.height / 2, oldTheme }); // copies the old look first
      } catch (error) {
        console.warn("The ink could not be drawn.", error);
      }
      apply(); // always, so the page matches what was saved
    } else {
      apply();
      fade();
    }
  });

  // Until the visitor chooses, follow the device when its setting changes.
  device.addEventListener("change", () => {
    if (!chosen) {
      theme = chooseTheme(null, device.matches);
      apply();
    }
  });

  apply();
}
