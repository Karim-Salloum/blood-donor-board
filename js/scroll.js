// Slides the page smoothly to an element, still slowly enough to follow with your eyes.
// Nothing here knows about requests. It stops at once if the visitor scrolls or
// presses a key themselves, and it jumps (no animation) for people whose device
// asks for reduced motion, or while the ink of the theme switch is spreading.

import { canAnimate } from "./motion.js";

const SLIDE_MILLISECONDS = 600;

let stopCurrent = null;

export function slideTo(element, { offset = 8 } = {}) {
  stopCurrent?.();
  const target = Math.max(0, element.getBoundingClientRect().top + window.scrollY - offset);
  if (!canAnimate()) {
    window.scrollTo(0, target);
    return;
  }

  const start = window.scrollY;
  const distance = target - start;
  const began = performance.now();
  let frame = 0;

  const events = ["wheel", "touchstart", "keydown", "mousedown"];
  const stop = () => {
    cancelAnimationFrame(frame);
    events.forEach((name) => window.removeEventListener(name, stop));
    stopCurrent = null;
  };
  stopCurrent = stop;
  events.forEach((name) => window.addEventListener(name, stop, { passive: true }));

  const step = (now) => {
    const progress = Math.min(1, (now - began) / SLIDE_MILLISECONDS);
    const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2; // slow start and end
    window.scrollTo(0, start + distance * eased);
    if (progress < 1) {
      frame = requestAnimationFrame(step);
    } else {
      stop();
    }
  };
  frame = requestAnimationFrame(step);
}
