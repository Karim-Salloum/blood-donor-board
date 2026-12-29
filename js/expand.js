// Lets a box open from the size and place of the button inside it.
//
// The page gets its final layout at once. Only a clip on the box grows, from the
// button's outline to the whole box, so nothing below moves twice. A browser that
// doesn't know the clip just shows the open box.

import { canAnimate } from "./motion.js";

export const EXPAND_MS = 280;

let stopCurrent = null;

// Pure: how far the button is from each side of the opened box. `boxBefore` is the
// box while it was closed: its top left corner stays where it is.
export function insetsFor(button, boxBefore, boxAfter) {
  const top = Math.max(0, button.top - boxBefore.top);
  const left = Math.max(0, button.left - boxBefore.left);
  return {
    top,
    left,
    right: Math.max(0, boxAfter.width - left - button.width),
    bottom: Math.max(0, boxAfter.height - top - button.height),
  };
}

export function stopExpanding() {
  stopCurrent?.();
}

// `open()` shows the content (and moves the focus). It always runs at once.
export function expandFrom(button, box, open) {
  stopExpanding();
  const buttonSize = button.getBoundingClientRect();
  const before = box.getBoundingClientRect();
  open();
  if (!canAnimate()) {
    return;
  }

  const insets = insetsFor(buttonSize, before, box.getBoundingClientRect());
  const values = { "--expand-time": `${EXPAND_MS}ms` };
  for (const [side, distance] of Object.entries(insets)) {
    values[`--from-${side}`] = `${distance}px`;
  }
  Object.entries(values).forEach(([name, value]) => box.style.setProperty(name, value));
  box.classList.add("is-expanding");
  const timer = setTimeout(stopExpanding, EXPAND_MS);
  stopCurrent = () => {
    clearTimeout(timer);
    box.classList.remove("is-expanding");
    Object.keys(values).forEach((name) => box.style.removeProperty(name));
    stopCurrent = null;
  };
}
