// The look of a switch ("Available now" and the theme switch) when it changes.
//
// style.css slides the knob: both of its edges move with the same timing, so its
// width can't change, however often the slide is interrupted. The stretch on the way
// is one short animation on top of that. A new one replaces the old one and starts
// from the width the knob has then, so nothing ever adds up.

import { duration, mayAnimate } from "./motion.js";

export const STRETCH_PX = 3; // on each side, halfway

// Pure: the knob's side margins during one stretch. Negative makes it wider.
// `from` is the margin it has now: between -STRETCH_PX and 0, whatever came before.
export function stretchFrames(from) {
  const start = Math.max(-STRETCH_PX, Math.min(0, Number.isFinite(from) ? from : 0));
  return [start, -STRETCH_PX, 0].map((margin) => ({ marginInline: `${margin}px` }));
}

const stretches = new WeakMap(); // knob -> its running stretch

function stretch(knob) {
  // Also while the ink is spreading: the theme switch itself starts the ink.
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!knob?.animate || !mayAnimate({ reducedMotion, inkRunning: false })) {
    return;
  }
  const from = parseFloat(getComputedStyle(knob).marginInlineStart);
  stretches.get(knob)?.cancel();
  stretches.set(knob, knob.animate(stretchFrames(from), { duration: duration("--time-switch"), easing: "ease-out" }));
}

// Shows a switch as on or off. Only a real change moves the knob.
export function setSwitch(button, on) {
  const before = button.getAttribute("aria-checked");
  button.setAttribute("aria-checked", String(on));
  if (before !== String(on)) {
    stretch(button.querySelector(".switch-knob"));
  }
}
