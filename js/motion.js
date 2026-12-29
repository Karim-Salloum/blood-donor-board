// May the app start an animation of its own right now, and how long does it take?
// Asked by everything that moves or fades.

import { isInkRunning } from "./ink.js";

// Pure rule: not for people who asked for less motion, and not while the ink of
// the theme switch is spreading. The action itself always happens at once.
export function mayAnimate({ reducedMotion, inkRunning }) {
  return !reducedMotion && !inkRunning;
}

export function canAnimate() {
  return mayAnimate({
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    inkRunning: isInkRunning(),
  });
}

// "450ms" or "0.45s" -> 450. Anything else -> 0, so nothing ever waits for a typing mistake.
export function parseTime(text) {
  const [, number, unit] = text.trim().match(/^(\d*\.?\d+)(ms|s)$/) ?? [];
  return number ? Math.round(Number(number) * (unit === "s" ? 1000 : 1)) : 0;
}

// The durations are in the "Timing" block at the top of style.css, for the
// stylesheet and the scripts together. Example: duration("--time-fold").
export function duration(name) {
  return parseTime(getComputedStyle(document.documentElement).getPropertyValue(name));
}

// Call this just before new content is put in `element`: the content then
// appears with its fade, or plainly. It stays plain after the ink has finished.
export function prepareFade(element) {
  element.classList.toggle("no-fade", !canAnimate());
}
