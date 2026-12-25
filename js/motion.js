// May the app start an animation of its own right now? Asked by everything that
// moves or fades: the slide after accepting, messages and notices.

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

// Call this just before new content is put in `element`: the content then
// appears with its fade, or plainly. It stays plain after the ink has finished.
export function prepareFade(element) {
  element.classList.toggle("no-fade", !canAnimate());
}
